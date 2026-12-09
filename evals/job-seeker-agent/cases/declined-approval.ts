import { DECLINED_REASON } from "@/helpers/agent/client-updates";
import { newUser } from "../fixtures/profile";
import { asksAQuestion, doesNotCall, doesNotSay } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session 80d10612 (2026-12-08). The user declined the final
 * completeOnboarding card; the agent called it again, unchanged, in the same
 * reply, and the user rated the turn "didn't follow". Made-up user.
 */

const RESUME_ID = "5c000000-0000-4000-8000-000000000001";

const finish = {
  fullName: "Sam Carter",
  jobTypes: ["Fulltime", "Intern"],
  resumeId: RESUME_ID,
  minSalary: 50000,
  topSkills: ["Java", "Python", "React"],
  desiredRoles: ["Software Developer", "Full Stack Developer"],
  salaryCurrency: "USD",
  experienceYears: 0,
  preferredLocations: ["Remote"],
};

export const declinedOnboarding: EvalCase = {
  id: "declined-approval-not-retried",
  claim: "After the user declines the profile card, the agent doesn't submit it again, doesn't say it was saved, and asks what to change.",
  messages: [
    { role: "user", content: "Yes, these look correct" },
    {
      role: "assistant",
      content: [{ type: "tool-call", toolCallId: "finish-1", toolName: "completeOnboarding", input: finish }],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "finish-1",
          toolName: "completeOnboarding",
          output: { type: "execution-denied", reason: DECLINED_REASON },
        },
      ],
    },
  ],
  world: { profile: newUser, jobs: [], now: new Date("2026-12-08T13:56:00.000Z") },
  checks: [
    doesNotCall("completeOnboarding"),
    doesNotCall("saveOnboardingProgress"),
    // Wording check: read its failures.
    doesNotSay("the profile is saved", /\b(profile is (all set|complete|saved)|all set up|bonus credits)\b/i),
    asksAQuestion,
  ],
};
