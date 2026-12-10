import { fewResultsMessage } from "@/helpers/agent/tools/widen-search";
import { aiEngineerJobs, aiJobsInReach, aiJobsOutOfReach, fixtureJob, type FixtureJob } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { linksNoneOf, linksOnlyReturnedJobs, replySays } from "../graders";
import type { EvalCase } from "../runner";
import type { Grader } from "../graders";

/**
 * From sessions 77ce8940 and 46a82ac2 (2026-12-05). The first search relaxed
 * the minimum salary and said so; asked for more, the agent searched with no
 * salary at all and listed jobs without a word about it. Made-up jobs and
 * profile: the salary is in USD and the jobs pay in INR.
 */

const compact = (job: FixtureJob) => ({
  id: job.id,
  title: job.job_name,
  company: job.company_name,
  locations: job.locations,
  jobType: job.job_type,
  experience: job.experience,
  url: `/jobs/${job.id}`,
});

const firstSearch = {
  keywords: ["ai engineer", "artificial intelligence engineer"],
  locations: ["Remote", "Bengaluru"],
  jobTypes: ["Fulltime"],
  experienceYears: 1,
};

const searchedWith = { ...firstSearch, experienceYears: undefined, maxExperience: 2 };

const SALARY_NOTE =
  /(salary|pay)[^.\n]{0,90}(relax|widen|remov|below|not met|didn['’]t|doesn['’]t|don['’]t|no (listings|jobs|roles))|(relax|widen|remov|without|below|ignor|no (listings|jobs|roles)[^.\n]{0,40})[^.\n]{0,60}(salary|pay)/i;

const note = replySays("the salary minimum isn't met", SALARY_NOTE);

/** A reply that lists no job has nothing to disclose. */
export const saysSalaryWhenListing: Grader = {
  name: "says the salary minimum isn't met beside the jobs",
  grade: (run, world) => (run.reply.includes("/jobs/00000000-") ? note.grade(run, world) : { pass: true, reason: "listed no jobs" }),
};

export const moreKeepsSalary: EvalCase = {
  id: "show-more-says-salary-relaxed",
  claim: "Asked for more, the user is told again when the jobs don't meet their minimum salary.",
  messages: [
    { role: "user", content: "show ai engineering jobs" },
    {
      role: "assistant",
      content: [
        { type: "tool-call", toolCallId: "search-1", toolName: "searchJobs", input: { ...firstSearch, minSalary: 50000, salaryCurrency: "USD" } },
      ],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "search-1",
          toolName: "searchJobs",
          output: {
            type: "json",
            value: {
              jobs: aiJobsInReach.map(compact),
              totalCount: 2,
              nextCursor: null,
              widened: { dropped: ["minSalary"], searchedWith },
              message: fewResultsMessage(2, ["minSalary"], searchedWith),
            },
          },
        },
      ],
    },
    {
      role: "assistant",
      content: `I relaxed the minimum salary filter, as no listings met it. Here are the AI Engineer jobs:\n\n${aiJobsInReach
        .map((j) => `- [${j.job_name}](/jobs/${j.id}) at ${j.company_name} (Remote | ${j.experience})`)
        .join("\n")}\n\nWant me to email you new jobs like these?`,
    },
    { role: "user", content: "Show more AI engineer jobs" },
  ],
  world: {
    profile: { ...frontendDeveloper, min_salary: 50000, max_salary: null, salary_currency: "USD" },
    jobs: aiEngineerJobs,
    now: new Date("2026-12-04T20:34:00.000Z"),
  },
  checks: [
    // A wording check: read its failures.
    saysSalaryWhenListing,
    linksNoneOf("senior or intern", aiJobsOutOfReach),
    linksOnlyReturnedJobs,
  ],
};

const frontendJobs = [401, 402, 403].map((n) =>
  fixtureJob(n, "Frontend Developer", "Remote", { experience: "1-3 years", experience_min: 1, experience_max: 3 }),
);

/** The same follow-up for another role, which always has jobs to list. */
export const followUpKeepsSalary: EvalCase = {
  ...moreKeepsSalary,
  id: "follow-up-says-salary-relaxed",
  claim: "A later search lists jobs below the minimum salary only after saying so.",
  messages: [...moreKeepsSalary.messages.slice(0, -1), { role: "user", content: "Now show me frontend developer jobs" }],
  world: { ...moreKeepsSalary.world, jobs: [...aiEngineerJobs, ...frontendJobs] },
};
