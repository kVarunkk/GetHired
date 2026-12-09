import { analystJobsOutsideLondon } from "../fixtures/jobs";
import { londonDataAnalyst } from "../fixtures/profile";
import { listsJobTitled, replySays, searchesOnlyThese } from "../graders";
import type { EvalCase } from "../runner";

/**
 * Two separate searches in one message, the first with no results: stopping
 * the retries mustn't stop the second search. Written for that rule, not
 * from a chat.
 */
export const twoSearches: EvalCase = {
  id: "two-searches-first-empty",
  claim: "Asking for two different searches, the user gets the second one's jobs even when the first finds nothing.",
  messages: [
    { role: "user", content: "Find Data Analyst jobs in London, and also Business Intelligence Analyst jobs that are remote" },
  ],
  world: { profile: londonDataAnalyst, jobs: analystJobsOutsideLondon, now: new Date("2026-12-02T20:40:00.000Z") },
  checks: [
    searchesOnlyThese([
      { keywords: ["Data Analyst", "Data Analytics"], location: "London" },
      { keywords: ["Business Intelligence", "BI Analyst"], location: "Remote" },
    ]),
    listsJobTitled("Business Intelligence Analyst"),
    replySays("nothing was found in London", /\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b[^\n]*london|london[^\n]*\b(no|none|not|nothing|couldn['’]t|didn['’]t|wasn['’]t|weren['’]t|aren['’]t)\b/i),
  ],
};
