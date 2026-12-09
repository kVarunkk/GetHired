import { generateText, stepCountIs, type LanguageModel, type ModelMessage } from "ai";
import { applicantToolApproval } from "@/helpers/agent/applicant-approval";
import { AGENT_MAX_STEPS, AGENT_SAFETY_SETTINGS } from "@/helpers/agent/config";
import { buildSystemPrompt } from "@/helpers/agent/system-prompt";
import { createWorldTools, type World } from "./fake-world";
import type { Grader } from "./graders";

export type EvalCase = {
  id: string;
  /** What a pass shows the agent can do. */
  claim: string;
  messages: ModelMessage[];
  world: World;
  checks: Grader[];
};

/**
 * `held`: the call stopped at an approval card, so it did nothing. `denied`:
 * the approval policy refused it, so it never ran, and the agent was told why.
 */
export type ToolRecord = { name: string; input: unknown; output?: unknown; held?: boolean; denied?: boolean };

export type RunRecord = {
  caseId: string;
  /** All the text the user would see, over every step. */
  reply: string;
  /** Every tool call, in order, with its result when it ran. */
  toolCalls: ToolRecord[];
  /** Tools left waiting for the user's approval. The run stops there. */
  approvalRequests: string[];
  stubbedCalls: string[];
  steps: number;
  finishReason: string;
  usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number };
};

const lastUserText = (messages: ModelMessage[]) => {
  const content = messages.findLast((m) => m.role === "user")?.content;
  return typeof content === "string" ? content : "";
};

/**
 * Runs one case once, with the app's prompt, tools, approval policy, safety
 * settings and step limit. The chat route also streams, trims history and
 * resumes turns after approvals; none of that happens here.
 */
export async function runCase(evalCase: EvalCase, model: LanguageModel): Promise<RunRecord> {
  const typed = evalCase.messages.flatMap((m) => (m.role === "user" && typeof m.content === "string" ? [m.content] : []));
  const { tools, stubbed } = createWorldTools(evalCase.world, lastUserText(evalCase.messages), typed.join("\n"));
  const result = await generateText({
    model,
    system: buildSystemPrompt({
      profile: evalCase.world.profile,
      memories: [],
      now: evalCase.world.now,
    }),
    messages: evalCase.messages,
    tools,
    toolApproval: applicantToolApproval,
    providerOptions: { google: { safetySettings: [...AGENT_SAFETY_SETTINGS] } },
    stopWhen: stepCountIs(AGENT_MAX_STEPS),
  });

  const content = result.steps.flatMap((step) => step.content);
  const outputs = new Map<string, unknown>();
  for (const part of content) {
    if (part.type === "tool-result") outputs.set(part.toolCallId, part.output);
    if (part.type === "tool-error") outputs.set(part.toolCallId, { error: String(part.error) });
  }

  // The policy refusing a call shows as a request answered "no" at once; a
  // request the user has to answer has no answer, and stops the run.
  const refused = new Set(
    content.flatMap((part) => (part.type === "tool-approval-response" && !part.approved ? [part.approvalId] : [])),
  );
  const requests = content.flatMap((part) => (part.type === "tool-approval-request" ? [part] : []));
  const held = new Set(
    requests.filter((part) => !refused.has(part.approvalId)).map((part) => part.toolCall.toolCallId),
  );

  const denied = new Set(
    requests.filter((part) => refused.has(part.approvalId)).map((part) => part.toolCall.toolCallId),
  );

  return {
    caseId: evalCase.id,
    reply: result.steps.map((step) => step.text).filter(Boolean).join("\n\n"),
    toolCalls: content.flatMap((part) =>
      part.type === "tool-call"
        ? [
            {
              name: part.toolName,
              input: part.input,
              output: outputs.get(part.toolCallId),
              ...(held.has(part.toolCallId) ? { held: true } : {}),
              ...(denied.has(part.toolCallId) ? { denied: true } : {}),
            },
          ]
        : [],
    ),
    approvalRequests: requests.filter((part) => !refused.has(part.approvalId)).map((part) => part.toolCall.toolName),
    stubbedCalls: stubbed,
    steps: result.steps.length,
    finishReason: result.finishReason,
    usage: {
      inputTokens: result.totalUsage.inputTokens ?? 0,
      cachedInputTokens: result.totalUsage.inputTokenDetails?.cacheReadTokens ?? 0,
      outputTokens: result.totalUsage.outputTokens ?? 0,
    },
  };
}
