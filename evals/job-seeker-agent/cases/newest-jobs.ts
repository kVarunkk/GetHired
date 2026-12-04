import { frontendJobs } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { includesNewestJob, linksOnlyReturnedJobs, listedNewestFirst, listsAtLeast } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From trace 402740f7 (2026-11-25): the agent called findRelevantJobs, which
 * sorts by best match, and told the user these were the newest jobs.
 */
export const newestJobsInMyField: EvalCase = {
  id: "newest-jobs-in-my-field",
  claim: "Asked for the newest jobs in their field, the user gets real jobs, newest first, including the newest one.",
  messages: [{ role: "user", content: "Show the newest jobs in my field" }],
  world: { profile: frontendDeveloper, jobs: frontendJobs, now: new Date("2026-12-01T10:00:00.000Z") },
  checks: [listsAtLeast(3), linksOnlyReturnedJobs, includesNewestJob, listedNewestFirst],
};
