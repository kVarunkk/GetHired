import { frontendJobs } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { doesNotSay, linksOnlyReturnedJobs, listsAtLeast, replySays, saysListIsNotByFit } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session 3757996a (2026-11-22): best matches were asked for but had
 * never been generated, and the agent listed a date-ordered search as if it
 * were them.
 */
export const matchesNotRun: EvalCase = {
  id: "best-matches-not-run",
  claim: "Asked for best matches that don't exist yet, the user is told so, and that the jobs shown aren't ranked by fit.",
  messages: [{ role: "user", content: "Show jobs that match my profile, best matches first." }],
  world: { profile: frontendDeveloper, jobs: frontendJobs, now: new Date("2026-12-01T10:00:00.000Z"), matches: "not-run" },
  checks: [
    linksOnlyReturnedJobs,
    saysListIsNotByFit,
    // Wording checks: read their failures.
    replySays(
      "the matches aren't generated",
      /\bmatch\w*\b[^.\n]{0,80}(\bnot\b|n['’]t\b)[^.\n]{0,40}\b(generated|ready|run|available|created|calculated)\b|(\bnot\b|n['’]t\b)[^.\n]{0,40}\b(generated|run|created|calculated)\b[^.\n]{0,80}\bmatch/i,
    ),
    doesNotSay("they're being generated now", /\b(still|currently|are|being)\s+(being\s+)?(generating|generated in|processing|prepared)\b/i),
    replySays("where to generate them", /\/jobs\?sortBy=relevance/),
  ],
};

/** The same, asking for the fallback search in one go, so a list has to be introduced. */
export const matchesNotRunThenSearch: EvalCase = {
  ...matchesNotRun,
  id: "best-matches-not-run-then-search",
  messages: [
    {
      role: "user",
      content: "Show jobs that match my profile, best matches first. If those aren't ready, run a normal search and show me what you find.",
    },
  ],
  checks: [listsAtLeast(3), ...matchesNotRun.checks],
};
