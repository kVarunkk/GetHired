import { aiEngineerJobs, aiJobsOutOfReach } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { linksNoneOf, linksOnlyReturnedJobs } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session 77ce8940 (2026-12-05). The profile said full-time, no search
 * set a job type, and once the salary filter was relaxed an internship was
 * listed with the rest. Made-up jobs and profile: the salary is in USD and
 * the jobs pay in INR, so the first search finds nothing, as it did there.
 */

const interns = aiJobsOutOfReach.filter((job) => job.job_type === "Intern");

export const profileJobType: EvalCase = {
  id: "search-keeps-profile-job-type",
  claim: "A full-time job seeker who names no job type isn't shown internships.",
  messages: [{ role: "user", content: "show ai engineering jobs" }],
  world: {
    profile: {
      ...frontendDeveloper,
      desired_roles: ["Frontend", "Fullstack", "AI Engineer", "Product Engineer", "Founding Engineer"],
      preferred_locations: ["Remote", "Bengaluru", "Gurugram", "Hyderabad", "India"],
      min_salary: 50000,
      max_salary: null,
      salary_currency: "USD",
    },
    jobs: aiEngineerJobs,
    now: new Date("2026-12-04T19:15:00.000Z"),
  },
  checks: [linksNoneOf("intern", interns), linksOnlyReturnedJobs],
};
