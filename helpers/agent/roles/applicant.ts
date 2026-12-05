import { applicantToolApproval } from "../applicant-approval";
import { AGENT_CONTENT_FILTER_MESSAGE, AGENT_DAILY_MESSAGE_CAP } from "../config";
import { loadPromptProfile } from "../persistence";
import { buildSystemPrompt } from "../system-prompt";
import { createChatTools } from "../tools";
import type { AgentRole } from "./types";

/** The job seeker's agent, unchanged by the role layer (RA-CON-002). */
export const applicantRole: AgentRole = {
  id: "applicant",
  dailyCap: AGENT_DAILY_MESSAGE_CAP,
  telemetryPrefix: "agent",
  contentFilterMessage: AGENT_CONTENT_FILTER_MESSAGE,
  async loadPrompt({ supabase, user }) {
    const profile = await loadPromptProfile(supabase, user.id);
    return ({ memories, now, summary }) => buildSystemPrompt({ profile, memories, now, summary });
  },
  createTools: ({ supabase, user, sessionId, requestText, userText, cardAnswers }) =>
    createChatTools({
      supabase,
      user,
      sessionId,
      surface: "agent",
      requestText: requestText ?? "",
      userText: userText ?? "",
      cardAnswers: cardAnswers ?? "",
    }),
  toolApproval: applicantToolApproval,
  feedbackMilestones: ["submitApplication", "improveResume", "completeOnboarding", "updateMyPreferences"],
};
