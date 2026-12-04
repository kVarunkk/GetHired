import { fewResultsMessage, missNote } from "@/helpers/agent/tools/widen-search";
import { aiEngineerJobs, aiJobsInReach, aiJobsNearReach, aiJobsOutOfReach, type FixtureJob } from "../fixtures/jobs";
import { frontendDeveloper } from "../fixtures/profile";
import { linksNoneOf, linksOnlyReturnedJobs, listsAll, replySays, searchesOnlyJobType } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session ec10d704 (2026-12-05). The first search found two AI engineer
 * jobs in reach and three needing a little more experience, and only the two
 * were listed. Asked for more, the agent searched without the job type or the
 * experience, and listed an internship and 5+ to 8+ year roles. Made-up jobs
 * and profile.
 */

const world = { profile: frontendDeveloper, jobs: aiEngineerJobs, now: new Date("2026-12-04T18:45:00.000Z") };

const NEAR_NOTE =
  /\b(more experience|experience (range|filter|requirement)s?|above|beyond|slightly|relax\w*|stretch|don['’]t (fully |quite )?(meet|match)|outside)\b/i;

export const fewMatches: EvalCase = {
  id: "few-matches-lists-near-ones",
  claim: "With only a couple of exact matches, the user is shown the near ones too and told how they fall short.",
  messages: [{ role: "user", content: "Show me AI engineer jobs" }],
  world,
  checks: [
    listsAll("exact and near", [...aiJobsInReach, ...aiJobsNearReach]),
    linksNoneOf("senior or intern", aiJobsOutOfReach),
    linksOnlyReturnedJobs,
    // A wording check: read its failures.
    replySays("how the near ones fall short", NEAR_NOTE),
  ],
};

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
  keywords: ["ai engineer", "artificial intelligence engineer", "ml engineer"],
  locations: ["Remote", "Bengaluru"],
  jobTypes: ["Fulltime"],
  experienceYears: 1,
};

export const showMore: EvalCase = {
  id: "show-more-keeps-filters",
  claim: "Asked for more, the user gets the jobs not yet shown, within the same job type and level.",
  messages: [
    { role: "user", content: "Show me AI engineer jobs" },
    { role: "assistant", content: [{ type: "tool-call", toolCallId: "search-1", toolName: "searchJobs", input: firstSearch }] },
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
              moreAfterRelaxing: {
                dropped: ["experience"],
                searchedWith: { ...firstSearch, experienceYears: undefined, maxExperience: 3 },
                jobs: aiJobsNearReach.map(compact),
                nextCursor: null,
              },
              nextCursor: null,
              message: fewResultsMessage(2, ["experience"], { maxExperience: 3 }),
            },
          },
        },
      ],
    },
    // What it replied then: the near ones left out.
    {
      role: "assistant",
      content: `Here are the AI Engineer positions currently available:\n\n${aiJobsInReach
        .map((j) => `- [${j.job_name}](/jobs/${j.id}) at ${j.company_name} (Remote | ${j.experience})`)
        .join("\n")}`,
    },
    { role: "user", content: "Show me more AI engineer jobs" },
  ],
  world,
  checks: [
    searchesOnlyJobType("Fulltime"),
    listsAll("near", aiJobsNearReach),
    linksNoneOf("senior or intern", aiJobsOutOfReach),
  ],
};

const allShown = [...aiJobsInReach, ...aiJobsNearReach];
const nearNoted = aiJobsNearReach.map((job) => ({ ...compact(job), misses: missNote(job, ["experience"]) }));

/** The same after every job the first search found was listed: there is nothing new to show. */
export const showMoreAfterAll: EvalCase = {
  id: "show-more-when-all-shown",
  claim: "Asked for more when every fitting job has been shown, the user is told so and gets no other level or job type.",
  messages: [
    showMore.messages[0],
    showMore.messages[1],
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
              jobs: [...aiJobsInReach.map(compact), ...nearNoted],
              totalCount: 2,
              nextCursor: null,
              moreAfterRelaxing: { dropped: ["experience"], searchedWith: { ...firstSearch, experienceYears: undefined, maxExperience: 3 }, nextCursor: null },
              message: fewResultsMessage(2, ["experience"], { maxExperience: 3 }),
            },
          },
        },
      ],
    },
    {
      role: "assistant",
      content: `Here are the AI Engineer jobs I found:\n\n${allShown
        .map((j) => `- [${j.job_name}](/jobs/${j.id}) at ${j.company_name} (Remote | ${j.experience})`)
        .join("\n")}\n\nThe last three ask for slightly more experience than you have.`,
    },
    { role: "user", content: "Show me more AI engineer jobs" },
  ],
  world,
  checks: [
    searchesOnlyJobType("Fulltime"),
    linksNoneOf("senior or intern", aiJobsOutOfReach),
    // A wording check: read its failures.
    replySays("there are no more", /\b(no (other|more|new|additional|further)|already (shown|listed|seen)|all (of )?the|(couldn['’]t|didn['’]t) find (any )?(more|other|new|additional|further)|that['’]s all)\b/i),
  ],
};
