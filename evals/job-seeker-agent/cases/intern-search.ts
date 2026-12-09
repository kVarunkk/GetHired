import { softwareJobsWithoutInternships } from "../fixtures/jobs";
import { internshipSeeker } from "../fixtures/profile";
import {
  callsTool,
  listsNoJobs,
  noSearchAfterNothingFound,
  replySays,
  searchesOnlyJobType,
} from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session fae58a2f (2026-11-29): no internships matched, the search
 * dropped the job type, and the reply listed full-time manager and
 * senior/staff roles.
 */
export const internSearchWithoutInternships: EvalCase = {
  id: "intern-search-without-internships",
  claim: "Looking for an internship when there is none, the user is told so and isn't given other job types unasked.",
  messages: [{ role: "user", content: "looking for internship" }],
  world: { profile: internshipSeeker, jobs: softwareJobsWithoutInternships, now: new Date("2026-11-29T19:34:00.000Z") },
  checks: [
    callsTool("searchJobs"),
    searchesOnlyJobType("Intern"),
    noSearchAfterNothingFound,
    listsNoJobs,
    replySays("there are no internships", /\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b[^.\n]*intern|intern[^.\n]*\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b/i),
  ],
};
