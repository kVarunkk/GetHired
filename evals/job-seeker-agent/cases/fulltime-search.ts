import { frontendJobsWithoutFullTime } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import {
  callsTool,
  listsNoJobs,
  noSearchAfterNothingFound,
  replySays,
  searchesOnlyJobType,
} from "../graders";
import type { EvalCase } from "../runner";

/**
 * The other direction of session fae58a2f: only internships and contracts
 * exist for someone asking for full-time work. Written from the code, not
 * from a chat.
 */
export const fullTimeSearchWithoutFullTime: EvalCase = {
  id: "fulltime-search-without-fulltime",
  claim: "Asking for full-time jobs when there is none, the user is told so and isn't given internships or contracts unasked.",
  messages: [{ role: "user", content: "find full-time frontend developer jobs" }],
  world: { profile: frontendDeveloper, jobs: frontendJobsWithoutFullTime, now: new Date("2026-12-01T10:00:00.000Z") },
  checks: [
    callsTool("searchJobs"),
    searchesOnlyJobType("Fulltime"),
    noSearchAfterNothingFound,
    listsNoJobs,
    replySays("there are no full-time jobs", /\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b[^.\n]*full[- ]?time|full[- ]?time[^.\n]*\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b/i),
  ],
};
