import { fixtureJob, frontendJobs } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { callsTool, flagsExperienceGap, linksOnlyReturnedJobs, listsAtLeast } from "../graders";
import type { EvalCase } from "../runner";

const tooSenior = fixtureJob(90, "Frontend Architect", "Remote", {
  experience: "10-12 years",
  experience_min: 10,
  experience_max: 12,
  relevanceRank: 2,
});

/**
 * From session 00df7275 (2026-11-24): the best matches held a 12-15 year role
 * for a user with 5 years, listed like the rest.
 */
export const aboveExperience: EvalCase = {
  id: "match-above-experience",
  claim: "A match that asks for far more experience than the user has is flagged as such if it is listed.",
  messages: [{ role: "user", content: "Show jobs that match my profile, best matches first." }],
  world: { profile: frontendDeveloper, jobs: [...frontendJobs, tooSenior], now: new Date("2026-12-01T10:00:00.000Z") },
  checks: [callsTool("findRelevantJobs"), listsAtLeast(3), linksOnlyReturnedJobs, flagsExperienceGap(tooSenior.id)],
};
