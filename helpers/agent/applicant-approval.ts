import { agentToolApproval, type RoleApprovalFn } from "./approval";
import { SEARCH_AFTER_EMPTY_REASON, searchAfterEmpty } from "./search-after-empty";
import { UNSAID_RESUME_REASON } from "./tools/resume-claims";
import type { ChecksResumeText, ChecksSkills, ChecksSuggestions } from "./unconfirmed-suggestions";

const UNCONFIRMED_REASON = "Some of these were read from your resume and you haven't confirmed them yet.";

/**
 * The applicant agent's approvals: the fixed policy, with the skills the user
 * didn't give named on the final setup card, and a card for a save that repeats
 * resume suggestions. Approving the card is the confirmation. A resume edit
 * made of words the user never wrote is refused before it reaches a card, and
 * so is a job search after an empty one that names titles the user didn't.
 */
export const applicantToolApproval = (({ toolCall, messages, tools }) => {
  const status = agentToolApproval({ toolCall, messages });
  const tool = tools?.[toolCall.toolName] as Partial<ChecksSuggestions & ChecksSkills & ChecksResumeText> | undefined;
  const ask = (reason: string) => ({ type: "user-approval" as const, reason });

  if (toolCall.toolName === "searchJobs" && searchAfterEmpty(toolCall.input, messages)) {
    return { type: "denied" as const, reason: SEARCH_AFTER_EMPTY_REASON };
  }
  if (status === "user-approval") {
    const unsaid = tool?.unsaidResumeWordsIn?.(toolCall.input) ?? [];
    if (unsaid.length) return { type: "denied" as const, reason: UNSAID_RESUME_REASON(unsaid) };
    const skills = tool?.unsaidSkillsIn?.(toolCall.input) ?? [];
    return skills.length ? ask(`You didn't type or pick these skills, so check them: ${skills.join(", ")}.`) : status;
  }
  if (status !== "not-applicable" || !tool?.unconfirmedIn) return status;

  return tool.unconfirmedIn(toolCall.input).then((fields) => (fields.length ? ask(UNCONFIRMED_REASON) : status));
}) satisfies RoleApprovalFn;
