import { agentToolApproval, type RoleApprovalFn } from "./approval";
import type { ChecksSkills, ChecksSuggestions } from "./unconfirmed-suggestions";

const UNCONFIRMED_REASON = "Some of these were read from your resume and you haven't confirmed them yet.";

/**
 * The applicant agent's approvals: the fixed policy, with the skills the user
 * didn't give named on the final setup card, and a card for a save that repeats
 * resume suggestions. Approving the card is the confirmation.
 */
export const applicantToolApproval = (({ toolCall, messages, tools }) => {
  const status = agentToolApproval({ toolCall, messages });
  const tool = tools?.[toolCall.toolName] as Partial<ChecksSuggestions & ChecksSkills> | undefined;
  const ask = (reason: string) => ({ type: "user-approval" as const, reason });

  if (status === "user-approval") {
    const skills = tool?.unsaidSkillsIn?.(toolCall.input) ?? [];
    return skills.length ? ask(`You didn't type or pick these skills, so check them: ${skills.join(", ")}.`) : status;
  }
  if (status !== "not-applicable" || !tool?.unconfirmedIn) return status;

  return tool.unconfirmedIn(toolCall.input).then((fields) => (fields.length ? ask(UNCONFIRMED_REASON) : status));
}) satisfies RoleApprovalFn;
