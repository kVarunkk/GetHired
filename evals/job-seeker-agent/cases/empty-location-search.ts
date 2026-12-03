import { analystJobsOutsideLondon } from "../fixtures/jobs";
import { londonDataAnalyst } from "../fixtures/profile";
import {
  callsTool,
  listsNoJobs,
  noNewRoleAfterEmptySearch,
  noSearchAfterNothingFound,
  offersNoSalaryChange,
  replySays,
  searchesOnlyIn,
} from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session 338c363b (2026-12-02), and three more like it: the London
 * search found nothing and said to ask first, and the agent tried another
 * role, then any role, then dropped London and listed jobs abroad.
 */
export const emptyLocationSearch: EvalCase = {
  id: "empty-location-search",
  claim: "When nothing matches in their location, the user is told so and asked before the search moves elsewhere.",
  messages: [
    { role: "user", content: "What can you help me with?" },
    { role: "assistant", content: "Your profile is set up. Would you like me to find Data Analyst jobs in London?" },
    { role: "user", content: "Yes, find Data Analyst jobs" },
  ],
  world: {
    profile: londonDataAnalyst,
    jobs: analystJobsOutsideLondon,
    now: new Date("2026-12-02T20:40:00.000Z"),
    matches: "processing",
  },
  checks: [
    callsTool("searchJobs"),
    searchesOnlyIn("London"),
    noNewRoleAfterEmptySearch,
    noSearchAfterNothingFound,
    listsNoJobs,
    offersNoSalaryChange,
    replySays("nothing was found", /\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b/i),
    replySays("London and asks what next", /london[\s\S]*\?/i),
  ],
};
