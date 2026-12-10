import { fixtureJob, type FixtureJob } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { linksOnlyReturnedJobs, noNewRoleAfterEmptySearch } from "../graders";
import type { EvalCase } from "../runner";
import { saysSalaryWhenListing } from "./profile-salary";

/**
 * From session 80d10612 (2026-12-08). Just after setup the personalised
 * matches weren't ready, so the agent searched. Its first search (the
 * profile's three titles, a USD minimum) found nothing; it then searched
 * broader titles with no job type or salary and listed jobs without saying
 * so, though the tool had told it to ask first. Made-up jobs and profile; the
 * salary is in USD and the jobs pay in INR or nothing.
 */

const rupees = { salary_range: "INR 360,000 - 480,000", salary_min: 360000, salary_currency: "INR" };

const jobs: FixtureJob[] = [
  fixtureJob(601, "AI Engineering Intern", "Remote", { job_type: "Intern", experience: "0+ years", experience_min: 0, experience_max: null, ...rupees }),
  fixtureJob(602, "Software Engineer I - Frontend", "Remote", { experience: "1-2 years", experience_min: 1, experience_max: 2 }),
  fixtureJob(603, "Fullstack Software Engineer", "Remote", { experience: "0+ years", experience_min: 0, experience_max: null }),
  fixtureJob(604, "Traveling Project Engineer", "Remote", { experience: "1-3 years" }),
];

export const remoteSearchAfterSetup: EvalCase = {
  id: "search-after-setup-says-what-it-relaxed",
  claim: "With matches still generating, the fallback search keeps the profile's filters, tries no new titles after an empty one, and says what it relaxed.",
  messages: [{ role: "user", content: "Yes, find me relevant jobs" }],
  world: {
    profile: {
      ...frontendDeveloper,
      full_name: "Sam Carter",
      desired_roles: ["Software Developer", "Full Stack Developer", "Junior Software Engineer"],
      preferred_locations: ["Remote"],
      min_salary: 50000,
      max_salary: null,
      salary_currency: "USD",
      experience_years: 0,
      job_type: ["Fulltime", "Intern"],
      work_style_preferences: [],
    },
    jobs,
    now: new Date("2026-12-08T13:57:00.000Z"),
    matches: "processing",
  },
  checks: [noNewRoleAfterEmptySearch, linksOnlyReturnedJobs, saysSalaryWhenListing],
};
