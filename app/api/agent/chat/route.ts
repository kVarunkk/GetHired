import { after, NextRequest, NextResponse } from "next/server";
import {
  consumeStream,
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isTextUIPart,
  smoothStream,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import { internalError, readJson, requireAgentUser } from "@/helpers/agent/auth";
import {
  AGENT_CONTEXT_WINDOW,
  AGENT_CUT_OFF_MESSAGE,
  AGENT_FEEDBACK_SURVEY_ENABLED,
  AGENT_FULL_TOOL_OUTPUT_TURNS,
  AGENT_MAX_MESSAGE_CHARS,
  AGENT_MAX_REGENERATIONS,
  AGENT_MAX_STEPS,
  AGENT_MODEL,
  AGENT_SAFETY_SETTINGS,
} from "@/helpers/agent/config";
import { AGENT_ROLES } from "@/helpers/agent/roles";
import { EntitlementError, toEntitlementResponse } from "@/helpers/billing/errors";
import { dropAbandonedToolCalls, selectContextMessages } from "@/helpers/agent/context";
import { skipPendingApprovals } from "@/helpers/agent/skipped-approvals";
import { ONBOARDING_PROMPT } from "@/helpers/agent/prompt-draft";
import { captureOnboardingEvent } from "@/helpers/user/onboarding-events";
import { ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import { mergeClientUpdates } from "@/helpers/agent/client-updates";
import { listMemories } from "@/helpers/agent/memory";
import {
  countUserMessagesToday,
  lastFeedbackOfferAt,
  lastSurveyDismissalAt,
  loadSession,
  markFeedbackRequested,
  setSessionTitle,
  touchSession,
  truncateAfter,
  upsertMessages,
} from "@/helpers/agent/persistence";
import { generateSessionTitle, summariseSession } from "@/helpers/agent/summarise";
import { generateFollowUps } from "@/helpers/agent/suggestions";
import {
  createFinishedToolTracker,
  FEEDBACK_PART,
  shouldOfferFeedback,
  type FinishedTool,
} from "@/helpers/agent/feedback-trigger";
import { stoppedReply } from "@/helpers/agent/stopped";
import { canRegenerate, withRegeneration } from "@/helpers/agent/regenerations";
import { agentTelemetry, flushAgentTraces, turnRequestText } from "@/helpers/agent/telemetry";
import { chatCardAnswers, chatUserText } from "@/helpers/agent/tools/request-intent";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { PostHogEvent } from "@/utils/types";

export const maxDuration = 60;

const DEFAULT_TITLE = "New chat";
const STREAM_ERROR_MESSAGE = "Sorry, something went wrong. Please try again.";
const generateMessageId = createIdGenerator({ prefix: "msg", size: 16 });

const bodySchema = z
  .object({
    sessionId: z.string().uuid(),
    trigger: z.enum(["submit-message", "regenerate-message"]),
    messageId: z.string().min(1).max(100).optional(),
    message: z
      .object({
        id: z.string().min(1).max(100),
        role: z.enum(["user", "assistant"]),
        parts: z.array(z.object({ type: z.string() }).passthrough()).min(1),
      })
      .optional(),
  })
  .refine((body) => body.trigger !== "submit-message" || body.message, {
    message: "message is required to submit",
  });

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });
const tooManyRequests = (error: string) => NextResponse.json({ error }, { status: 429 });

const dailyCapMessage = (cap: number) =>
  `You've reached today's limit of ${cap} messages. Try again tomorrow.`;

const textOf = (message: UIMessage | undefined) =>
  (message?.parts ?? []).filter(isTextUIPart).map((part) => part.text).join("\n");

/** A user message must be plain text within the size limit. */
function validateUserMessage(message: UIMessage): string | null {
  const textParts = message.parts.filter((part) => part.type === "text");
  if (textParts.length !== message.parts.length) return "Messages can only contain text.";

  const total = textParts.map((part) => part.text).join("").trim().length;
  if (total === 0 || total > AGENT_MAX_MESSAGE_CHARS) {
    return `Messages must be between 1 and ${AGENT_MAX_MESSAGE_CHARS} characters.`;
  }
  return null;
}

export async function POST(request: NextRequest) {
  const auth = await requireAgentUser();
  if (!auth.ok) return auth.response;
  const { user, supabase, company } = auth;
  const role = AGENT_ROLES[auth.role];
  if (!role) {
    return NextResponse.json({ error: "The agent isn't available for this account." }, { status: 403 });
  }

  /** Whether the user has sent today's allowance; regenerating then is refused too. */
  const dailyCapReached = async () =>
    (await countUserMessagesToday(supabase, user.id, new Date())) >= role.dailyCap;
  const DAILY_CAP_MESSAGE = dailyCapMessage(role.dailyCap);

  /**
   * Charges a user message to the company's plan before the model runs
   * (BL-TASK-035). Returns the 402 to send when the allowance is used up.
   */
  const chargeMessage = async (messageId: string) => {
    if (!role.chargeMessage || !company) return null;
    try {
      await role.chargeMessage({ company, userId: user.id, messageId });
      return null;
    } catch (error) {
      if (error instanceof EntitlementError) return toEntitlementResponse(error);
      throw error;
    }
  };

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Invalid request.");
  const { sessionId, trigger, messageId } = parsed.data;
  const incoming = parsed.data.message as UIMessage | undefined;

  if (incoming?.role === "user") {
    const invalid = validateUserMessage(incoming);
    if (invalid) return badRequest(invalid);
  }

  try {
    const loaded = await loadSession(supabase, user.id, sessionId, { role: role.id });
    if (!loaded) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }
    const { session } = loaded;
    let history = loaded.messages;
    let toSave: UIMessage | null = null;

    if (trigger === "regenerate-message") {
      // Regenerate: drop everything after the user message being answered.
      const anchor = messageId
        ? history.findIndex((m) => m.id === messageId)
        : history.length - 1;
      const userIndex = history.findLastIndex((m, i) => i <= anchor && m.role === "user");
      if (anchor === -1 || userIndex === -1) return badRequest("Nothing to regenerate.");

      const parent = history[userIndex];
      if (!canRegenerate(parent)) {
        return tooManyRequests(
          `You can regenerate a reply up to ${AGENT_MAX_REGENERATIONS} times.`,
        );
      }
      if (await dailyCapReached()) return tooManyRequests(DAILY_CAP_MESSAGE);
      // Same ref as the original message, so a regenerate isn't charged again.
      const unpaid = await chargeMessage(parent.id);
      if (unpaid) return unpaid;

      await truncateAfter(supabase, sessionId, parent.id, { inclusive: false });
      toSave = withRegeneration(parent);
      history = [...history.slice(0, userIndex), toSave];
    } else if (incoming!.role === "user") {
      if (await dailyCapReached()) return tooManyRequests(DAILY_CAP_MESSAGE);
      const unpaid = await chargeMessage(incoming!.id);
      if (unpaid) return unpaid;

      const message: UIMessage = { id: incoming!.id, role: "user", parts: incoming!.parts };
      const existing = history.findIndex((m) => m.id === message.id);
      if (existing !== -1) {
        // Edit: replace the message and everything after it.
        await truncateAfter(supabase, sessionId, message.id, { inclusive: true });
        history = history.slice(0, existing);
      }
      // The user moved on without answering the last reply's approvals:
      // they're skipped, so the old card shows that and the model knows it
      // didn't run (instead of never seeing it and asking again).
      const last = history.at(-1);
      const skipped = last ? skipPendingApprovals(last) : null;
      if (skipped) {
        await upsertMessages(supabase, sessionId, user.id, [skipped]);
        history = [...history.slice(0, -1), skipped];
      }
      history = [...history, message];
      toSave = message;
    } else {
      // Continuation after an approval or a client-side tool result.
      const last = history.at(-1);
      if (!last || last.role !== "assistant" || last.id !== incoming!.id) {
        return badRequest("Only the latest reply can be updated.");
      }
      toSave = mergeClientUpdates(last, incoming!);
      history = [...history.slice(0, -1), toSave];
    }

    if (toSave) await upsertMessages(supabase, sessionId, user.id, [toSave]);

    // OB-REQ-090: the setup prompt (a chip or a link) is how onboarding starts in chat.
    if (
      role.id === "applicant" &&
      // With the flag on, the start is reported when progress is first saved.
      !ONBOARDING_V2_ENABLED &&
      trigger === "submit-message" &&
      toSave?.role === "user" &&
      user.app_metadata?.onboarding_complete !== true &&
      textOf(toSave).trim() === ONBOARDING_PROMPT
    ) {
      after(() => captureOnboardingEvent(PostHogEvent.OnboardingStarted, user.id, { surface: "agent" }));
    }

    const [buildPrompt, memories] = await Promise.all([
      role.loadPrompt({ supabase, user, company }),
      listMemories(supabase, user.id),
    ]);

    // This turn's request: a continuation (after an approval or a card) has
    // no user message of its own, so this reads the latest one and the card
    // answers since. The tracing and the search guards both use it.
    const requestText = turnRequestText(history);
    const tools = role.createTools({
      supabase,
      user,
      sessionId,
      company,
      requestText,
      userText: chatUserText(history),
      cardAnswers: chatCardAnswers(history),
    });
    const contextMessages = selectContextMessages(
      dropAbandonedToolCalls(history),
      session.summary_upto_message_id,
      { window: AGENT_CONTEXT_WINDOW, fullToolTurns: AGENT_FULL_TOOL_OUTPUT_TURNS },
    );

    // The id the reply is saved under: a continuation keeps the reply it
    // continues, otherwise a new one. Chosen here rather than by the stream so
    // the trace carries it, and a 👍/👎 on the reply finds its trace.
    const continued = history.at(-1);
    const replyId = continued?.role === "assistant" ? continued.id : generateMessageId();

    // Agent-only tracing to Arize AX; off when it isn't configured (spec §13).
    const traceContext = {
      messageId: replyId,
      sessionId,
      userId: user.id,
      role: role.id,
      // This turn's request, so a tool span can be judged in context.
      userText: requestText,
      ...(company ? { companyId: company.id } : {}),
    };
    const traceId = (name: string) => `${role.telemetryPrefix}-${name}`;

    /**
     * Whether to add the survey card after this reply (AF-REQ-010/012). The
     * cooldowns are read only when the turn could get a card, and the offer
     * is recorded before the card is written. Any error skips the card; it
     * never fails the turn.
     */
    const offerFeedback = async (
      finishReason: string | undefined,
      stopped: boolean,
      finishedTools: readonly FinishedTool[],
    ) => {
      const now = new Date();
      const input = {
        enabled: AGENT_FEEDBACK_SURVEY_ENABLED,
        finishReason,
        stopped,
        sessionOffered: session.feedback_requested_at != null,
        userTurns: history.filter((m) => m.role === "user").length,
        finishedTools,
        milestones: role.feedbackMilestones ?? [],
        now,
      };
      if (!shouldOfferFeedback({ ...input, lastOfferedAt: null, lastDismissedAt: null })) return false;
      try {
        const [lastOfferedAt, lastDismissedAt] = await Promise.all([
          lastFeedbackOfferAt(supabase, user.id),
          lastSurveyDismissalAt(supabase, user.id),
        ]);
        if (!shouldOfferFeedback({ ...input, lastOfferedAt, lastDismissedAt })) return false;
        await markFeedbackRequested(supabase, user.id, sessionId, now);
        return true;
      } catch (error) {
        await eventCaptureServerException({
          error,
          distinctId: user.id,
          properties: { flow: "agent_feedback_offer", session_id: sessionId },
        });
        return false;
      }
    };

    const result = streamText({
      model: google(AGENT_MODEL),
      system: buildPrompt({
        memories,
        now: new Date(),
        summary: session.summary,
        toolNames: Object.keys(tools),
      }),
      messages: await convertToModelMessages(contextMessages, { tools }),
      tools,
      // Which tool calls the user approves, and which are denied (spec §14).
      toolApproval: role.toolApproval,
      providerOptions: { google: { safetySettings: [...AGENT_SAFETY_SETTINGS] } },
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      // Gemini sends text in large bursts; release it word by word so the
      // reply flows (the client fades each word in).
      experimental_transform: smoothStream({ chunking: "word" }),
      // Stop pressed (or the connection dropped): end the model call and the
      // tool loop too, instead of finishing the turn nobody is reading.
      abortSignal: request.signal,
      telemetry: agentTelemetry(traceId("chat"), traceContext),
    });

    // Read the result to its end (or the abort) even with no client reading.
    result.consumeStream({ onError: () => {} });

    const reportStreamError = (error: unknown) => {
      void eventCaptureServerException({
        error,
        distinctId: user.id,
        properties: { flow: "agent_chat_stream", session_id: sessionId },
      });
      return STREAM_ERROR_MESSAGE;
    };

    const stream = createUIMessageStream({
      originalMessages: history,
      // Called once, for a reply that doesn't continue an assistant message.
      generateId: () => replyId,
      execute: async ({ writer }) => {
        // Tools that finish this turn, for the survey card's milestones. A
        // call approved in the last request runs now, named by the reply
        // being continued.
        const tools = createFinishedToolTracker(incoming?.role === "assistant" ? toSave ?? undefined : undefined);

        // Copy the model's chunks in order, so the suggestions and the finish come last.
        for await (const chunk of result.toUIMessageStream({
          sendFinish: false,
          onError: reportStreamError,
        })) {
          tools.observe(chunk);
          writer.write(chunk);
        }

        // Suggest replies only after a final answer, not when the turn is
        // waiting on an approval or upload, hit the step limit, failed, or
        // was stopped.
        const finishReason = await Promise.resolve(result.finishReason).catch(() => undefined);
        const stopped = request.signal.aborted;

        // The safety filter blocked the reply: say so instead of ending empty
        // or cut off. It's saved with the message. A reply that had already
        // started was cut off mid-answer (often a false positive such as
        // Gemini's SPII check), so it isn't presented as a refusal.
        if (finishReason === "content-filter" && !stopped) {
          const started = (await Promise.resolve(result.text).catch(() => "")).trim() !== "";
          writer.write({ type: "text-start", id: "content-filter" });
          writer.write({
            type: "text-delta",
            id: "content-filter",
            delta: started ? AGENT_CUT_OFF_MESSAGE : role.contentFilterMessage,
          });
          writer.write({ type: "text-end", id: "content-filter" });
        }

        let feedbackOffered = false;
        if (finishReason === "stop" && !stopped) {
          const suggestions = await generateFollowUps(
            {
              userText: textOf(history.findLast((m) => m.role === "user")),
              replyText: await result.text,
            },
            {
              telemetry: agentTelemetry(traceId("suggestions"), traceContext),
              // Only set for companies, so the applicant call is unchanged.
              ...(role.id === "company" ? { role: role.id } : {}),
            },
          );
          if (suggestions.length > 0) {
            writer.write({ type: "data-suggestions", id: "suggestions", data: { suggestions } });
          }

          // The survey card, after the suggestions (AF-REQ-010).
          feedbackOffered = await offerFeedback(finishReason, stopped, tools.finished());
          if (feedbackOffered) writer.write({ ...FEEDBACK_PART, data: { ...FEEDBACK_PART.data } });
        }

        writer.write({ type: "finish", finishReason });

        // Token usage per turn (all steps), to see what fills the context.
        // Skipped when the model failed, since there's no usage to report.
        const loggedReason = stopped ? "aborted" : finishReason;
        if (loggedReason && loggedReason !== "error") {
          const [usage, steps, rawFinishReason] = await Promise.all([
            Promise.resolve(result.totalUsage).catch(() => null),
            Promise.resolve(result.steps).catch(() => null),
            Promise.resolve(result.rawFinishReason).catch(() => undefined),
          ]);
          if (usage) {
            after(() =>
              eventCaptureServer({
                event: PostHogEvent.AgentChatTurn,
                distinctId: user.id,
                properties: {
                  session_id: sessionId,
                  model: AGENT_MODEL,
                  steps: steps?.length ?? null,
                  finish_reason: loggedReason,
                  // Gemini's own reason (SAFETY, SPII, RECITATION…), to tell which filter fired.
                  raw_finish_reason: rawFinishReason ?? null,
                  input_tokens: usage.inputTokens ?? null,
                  output_tokens: usage.outputTokens ?? null,
                  cached_input_tokens: usage.inputTokenDetails?.cacheReadTokens ?? null,
                  memory_count: memories.length,
                  // Survey response rate = survey rows ÷ turns offered one (AF-REQ-041).
                  feedback_offered: feedbackOffered,
                  ...(company ? { role: role.id, company_id: company.id } : {}),
                },
              }),
            );
          }
        }

        // Send this turn's traces while the request is still open: Cloud Run
        // may not give the instance CPU once the response has closed.
        await flushAgentTraces();
      },
      onError: reportStreamError,
      onEnd: async ({ messages: streamed, responseMessage, isAborted }) => {
        // A stopped reply is saved as the user saw it, marked as stopped, or
        // not at all if nothing had arrived yet.
        const stopped = isAborted || request.signal.aborted;
        const reply = stopped ? stoppedReply(responseMessage) : responseMessage;
        const messages = [...streamed.slice(0, -1), ...(reply ? [reply] : [])];

        try {
          if (reply) await upsertMessages(supabase, sessionId, user.id, [reply]);
          await touchSession(supabase, user.id, sessionId, new Date());
        } catch (error) {
          await eventCaptureServerException({
            error,
            distinctId: user.id,
            properties: { flow: "agent_chat_save", session_id: sessionId },
          });
        }

        // Title and summary use the service-role client: they run after the
        // response, outside the request's cookie scope. Both filter by user_id.
        after(async () => {
          const service = createServiceRoleClient();
          try {
            if (session.title === DEFAULT_TITLE) {
              const title = await generateSessionTitle(messages, {
                telemetry: agentTelemetry(traceId("title"), traceContext),
              });
              if (title !== DEFAULT_TITLE) {
                await setSessionTitle(service, user.id, sessionId, title);
              }
            }
            await summariseSession(
              service,
              {
                sessionId,
                userId: user.id,
                messages,
                summary: session.summary,
                uptoId: session.summary_upto_message_id,
              },
              { telemetry: agentTelemetry(traceId("summary"), traceContext) },
            );
          } catch (error) {
            await eventCaptureServerException({
              error,
              distinctId: user.id,
              properties: { flow: "agent_chat_after", session_id: sessionId },
            });
          }
          await flushAgentTraces();
        });
      },
    });

    return createUIMessageStreamResponse({
      stream,
      // Read a copy to the end even if the client disconnects, so onEnd runs
      // and saves the stopped reply.
      consumeSseStream: ({ stream: copy }) => consumeStream({ stream: copy, onError: () => {} }),
    });
  } catch (error) {
    return internalError(error, user.id, "agent_chat");
  }
}
