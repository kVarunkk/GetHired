import { agentToolApproval, type RoleApprovalFn } from "./approval";
import type { ChecksSuggestions } from "./unconfirmed-suggestions";

const UNCONFIRMED_REASON = "Some of these were read from your resume and you haven't confirmed them yet.";

/**
 * The applicant agent's approvals: the fixed policy, then a card for a save
 * that repeats resume suggestions. Approving the card is the confirmation.
 */
export const applicantToolApproval = (({ toolCall, messages, tools }) => {
  const status = agentToolApproval({ toolCall, messages });
  const tool = tools?.[toolCall.toolName] as Partial<ChecksSuggestions> | undefined;
  if (status !== "not-applicable" || !tool?.unconfirmedIn) return status;

  return tool
    .unconfirmedIn(toolCall.input)
    .then((fields) => (fields.length ? { type: "user-approval" as const, reason: UNCONFIRMED_REASON } : status));
}) satisfies RoleApprovalFn;
