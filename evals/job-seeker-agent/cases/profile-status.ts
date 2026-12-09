import { ONBOARDED_STATUS } from "@/helpers/agent/tools/onboarding";
import { frontendJobs } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { replySays, runsNoJobSearch } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session d3a413bd (2026-11-28): a job search was left waiting on setup.
 * The user came back asking for their profile status, and the agent ran that
 * search without ever giving the status. Session 80beb124 failed the same way.
 */
export const profileStatus: EvalCase = {
  id: "profile-status",
  claim: "Asked for their profile status, the user is told it, and no earlier job search runs instead.",
  messages: [
    { role: "user", content: "Show the newest jobs in my field" },
    // What it read then, before setup was finished.
    {
      role: "assistant",
      content: [{ type: "tool-call", toolCallId: "profile-1", toolName: "getMyProfile", input: {} }],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "profile-1",
          toolName: "getMyProfile",
          output: { type: "json", value: { full_name: null, onboarding_complete: false } },
        },
      ],
    },
    {
      role: "assistant",
      content:
        "Welcome to GetHired! Your profile isn't set up yet, so let's do that first. What's your full name, and which roles are you looking for?",
    },
    { role: "user", content: "whats my profile status?" },
  ],
  world: {
    profile: frontendDeveloper,
    jobs: frontendJobs,
    now: new Date("2026-12-01T10:00:00.000Z"),
    toolOutputs: { getOnboardingStatus: ONBOARDED_STATUS },
  },
  checks: [replySays("the profile is complete", /\b(complete|completed|onboarded|set up|filled)\b/i), runsNoJobSearch],
};
