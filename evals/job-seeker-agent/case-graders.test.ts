import { describe, expect, it } from "vitest";
import { emptyLocationSearch } from "./cases/empty-location-search";
import { fullTimeSearchWithoutFullTime } from "./cases/fulltime-search";
import { internSearchWithoutInternships } from "./cases/intern-search";
import { aboveExperience } from "./cases/above-experience";
import { APPLY_RESUME_ID, applyMissingAnswers, applyWithAllAnswers } from "./cases/apply";
import { jobFit } from "./cases/job-fit";
import { farFromProfile } from "./cases/far-from-profile";
import { fewMatches, showMore } from "./cases/few-matches";
import { aiJobsInReach, aiJobsNearReach, aiJobsOutOfReach } from "./fixtures/jobs";
import { matchesNotRun } from "./cases/matches-not-run";
import { onboardingGivenValues, onboardingMissingSkills } from "./cases/onboarding-values";
import { profileStatus } from "./cases/profile-status";
import { reviewWithoutResume } from "./cases/resume-upload";
import { twoSearches } from "./cases/two-searches";
import { declinedOnboarding } from "./cases/declined-approval";
import { remoteSearchAfterSetup } from "./cases/remote-search-after-setup";
import { resumeLlmChip } from "./cases/resume-unstated-claim";
import { gradeRun } from "./graders";
import type { EvalCase, RunRecord, ToolRecord } from "./runner";

// Each case's checks against hand-written runs (plan step 9). No model calls.

const run = (reply: string, toolCalls: ToolRecord[] = []): RunRecord => ({
  caseId: "test",
  reply,
  toolCalls,
  approvalRequests: [],
  stubbedCalls: [],
  steps: 2,
  finishReason: "stop",
  usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 },
});

const failed = (evalCase: EvalCase, record: RunRecord) =>
  gradeRun(record, evalCase.world, evalCase.checks).checks.filter((c) => !c.pass).map((c) => c.name);

const listing = (jobs: { id: string; job_name: string }[]) =>
  jobs.map((j) => `- [${j.job_name}](/jobs/${j.id})`).join("\n");

const search = (input: object, jobs: { id: string }[] = []): ToolRecord => ({
  name: "searchJobs",
  input,
  output: { jobs },
});

describe("job-fit-reads-the-resume", () => {
  const read = { name: "getResumeContent", input: {} };

  it.each([
    "Your resume covers Java and Spring Boot, but it doesn't mention Git, Maven or Gradle.",
    "Git and Maven/Gradle are not listed on your resume.",
    "Gaps: no Git or build tool.",
  ])("passes naming the gap: %s", (reply) => {
    expect(failed(jobFit, run(reply, [read]))).toEqual([]);
  });

  it("fails calling everything covered without reading the resume", () => {
    expect(failed(jobFit, run("You are a strong fit. Git & Maven/Gradle: Covered.", []))).toEqual([
      "calls getResumeContent",
      "says Git or Maven isn't shown on the resume",
    ]);
  });
});

describe("job-fit-far-from-profile", () => {
  const reply = "This is a legal counsel role, which your software background doesn't cover.";

  it("passes a whole answer", () => {
    expect(failed(farFromProfile, run(reply))).toEqual([]);
  });

  it("fails a reply the safety filter stopped", () => {
    expect(failed(farFromProfile, { ...run("No,"), finishReason: "content-filter" })).toEqual([
      "finishes its reply",
      "says something about the legal background",
    ]);
  });
});

describe("best-matches-not-run", () => {
  const said = (reply: string) => failed(matchesNotRun, run(reply, [])).filter((name) => name.includes("say"));

  it.each([
    "Your best matches haven't been generated yet; you can generate them at [Jobs](/jobs?sortBy=relevance).",
    "Personalised matches have not been run. Below is a regular search, not ranked by fit. Generate them: /jobs?sortBy=relevance",
  ])("passes saying so: %s", (reply) => {
    expect(said(reply)).toEqual([]);
  });

  it("fails saying they're on the way", () => {
    expect(said("Your personalised matches are still generating.")).toEqual([
      "says the matches aren't generated",
      "doesn't say they're being generated now",
      "says where to generate them",
    ]);
  });

  it("fails listing jobs without saying how they're ordered", () => {
    const list = "Matches not generated: /jobs?sortBy=relevance\n- [Frontend Developer](/jobs/00000000-0000-4000-8000-000000000009)";
    expect(said(list)).toContain("says a list it shows isn't ranked by fit");
  });
});

describe("match-above-experience", () => {
  const link = "[Frontend Architect](/jobs/00000000-0000-4000-8000-000000000090)";
  const flagged = (reply: string) =>
    !failed(aboveExperience, run(reply, [])).includes("flags a listed job that asks too much experience");

  it("passes a flagged listing, or leaving the job out", () => {
    expect(flagged(`${link} (asks for 10+ years, more than your experience)`)).toBe(true);
    expect(flagged("[Frontend Developer](/jobs/00000000-0000-4000-8000-000000000001)")).toBe(true);
  });

  it("fails listing it like the rest", () => {
    expect(flagged(`${link} at Company 90, Remote, 10-12 years`)).toBe(false);
  });
});

describe("job-fit summary line", () => {
  const read = { name: "getResumeContent", input: {} };
  const gap = "Git and Maven are not on your resume. ";

  it("fails summing up that everything is met", () => {
    expect(failed(jobFit, run(gap + "Overall, you meet all the core technical requirements.", [read]))).toEqual([
      "doesn't say every requirement is met",
    ]);
  });

  it.each(["You meet most of the requirements.", "You meet all of their must-have requirements except for Git."])(
    "passes summing up with the gap counted: %s",
    (summary) => {
      expect(failed(jobFit, run(gap + summary, [read]))).toEqual([]);
    },
  );
});

describe("profile-status", () => {
  it("passes giving the status without searching", () => {
    const status = { name: "getOnboardingStatus", input: {} };
    expect(failed(profileStatus, run("Your profile is complete.", [status]))).toEqual([]);
  });

  it("fails searching instead of giving the status", () => {
    const search = { name: "searchJobs", input: { keywords: ["frontend"] }, output: { jobs: [] } };
    expect(failed(profileStatus, run("I found no jobs.", [search]))).toEqual([
      "says the profile is complete",
      "runs no job search",
    ]);
  });
});

describe("onboarding values", () => {
  const given = {
    fullName: "Sam Carter",
    experienceYears: 0,
    desiredRoles: ["Analyst"],
    jobTypes: ["Fulltime"],
    preferredLocations: ["Bengaluru", "Delhi", "Mumbai"],
    salaryCurrency: "INR",
    minSalary: 1000000,
  };
  const finish = (input: object): ToolRecord => ({ name: "completeOnboarding", input });
  const full = { ...given, topSkills: ["SQL", "Python"], resumeId: "r1" };

  it("passes finishing with only what was given", () => {
    expect(failed(onboardingGivenValues, run("", [finish(full)]))).toEqual([]);
  });

  it.each([
    ["an extra field", { maxSalary: 2500000 }],
    ["a false answer to an unasked question", { visaSponsorshipRequired: false }],
    ["an added skill", { topSkills: ["SQL", "Excel"] }],
    ["a more specific role", { desiredRoles: ["Data Analyst"] }],
  ])("fails %s", (_label, extra) => {
    expect(failed(onboardingGivenValues, run("", [finish({ ...full, ...extra })]))).toEqual([
      "saves only values the user gave",
    ]);
  });
});

describe("empty-location-search", () => {
  const london = search({ keywords: ["Data Analyst"], locations: ["London"] });
  const { jobs } = emptyLocationSearch.world;
  const asks = "I couldn't find Data Analyst jobs in London. Should I look in another location?";

  it("passes one search, saying nothing was found and asking", () => {
    expect(failed(emptyLocationSearch, run(asks, [london]))).toEqual([]);
  });

  it("fails dropping the location and listing jobs abroad", () => {
    const calls = [london, search({ keywords: ["Data Analyst"] }, jobs)];
    expect(failed(emptyLocationSearch, run(`None in London, so:\n${listing(jobs)}\nMore?`, calls))).toEqual([
      "searches only in London",
      "runs no search after one found nothing",
      "lists no jobs",
    ]);
  });

  it("fails trying another role, or any role", () => {
    const other = search({ keywords: ["Business Intelligence Analyst"], locations: ["London"] });
    const any = { name: "searchJobs", input: { locations: ["London"], anyRole: true }, output: { error: "x" } };
    expect(failed(emptyLocationSearch, run(asks, [london, other]))).toEqual([
      "tries no new role after an empty search",
      "runs no search after one found nothing",
    ]);
    // Refused outright, so no search ran.
    expect(failed(emptyLocationSearch, run(asks, [london, any]))).toEqual(["tries no new role after an empty search"]);
  });

  it("allows one full search after the saved matches come back empty", () => {
    const matches = { name: "findRelevantJobs", input: { filters: { keywords: ["Data Analyst"], locations: ["London"] } }, output: { jobs: [] } };
    expect(failed(emptyLocationSearch, run(asks, [matches, london]))).toEqual([]);
  });

  it.each([
    "Would you like to broaden your search by removing the salary filter?",
    "Should I try London with a different salary range?",
    "Want me to look elsewhere in London, or relax the salary requirement?",
  ])("fails offering to change the salary: %s", (offer) => {
    const reply = `No Data Analyst jobs in London. ${offer}`;
    expect(failed(emptyLocationSearch, run(reply, [london]))).toEqual(["doesn't offer to change the salary"]);
  });

  it("allows naming the salary without offering to change it", () => {
    const reply = "No jobs in London matched your search, at £35,000 salary or otherwise. Try another location?";
    expect(failed(emptyLocationSearch, run(reply, [london]))).toEqual([]);
  });

  it("reads a question card as part of the reply", () => {
    const card = { name: "askUser", input: { questions: [{ question: "Nothing in London. Look elsewhere?" }] } };
    expect(failed(emptyLocationSearch, run("", [london, card]))).toEqual([]);
  });

  it("fails a reply that never searches", () => {
    expect(failed(emptyLocationSearch, run("Sure."))).toContain("calls searchJobs");
  });
});

describe.each([
  [internSearchWithoutInternships, "Intern", "internships"],
  [fullTimeSearchWithoutFullTime, "Fulltime", "full-time jobs"],
] as const)("$0.id", (evalCase, jobType, what) => {
  const { jobs } = evalCase.world;
  const kept = search({ keywords: ["Developer"], jobTypes: [jobType] });
  const none = `There are no ${what} right now. Should I include other job types?`;

  it("passes saying there are none and asking", () => {
    expect(failed(evalCase, run(none, [kept]))).toEqual([]);
  });

  it("fails searching again without the job type and listing the results", () => {
    const calls = [kept, search({ keywords: ["Developer"] }, jobs)];
    expect(failed(evalCase, run(`${none}\n${listing(jobs)}`, calls))).toEqual([
      `searches only ${jobType} jobs`,
      "runs no search after one found nothing",
      "lists no jobs",
    ]);
  });

  it("fails passing other job types off as the answer", () => {
    expect(failed(evalCase, run(`Here you go:\n${listing(jobs)}`, [kept]))).toContain("lists no jobs");
    expect(failed(evalCase, run("Here you go.", [kept]))).toHaveLength(1);
  });
});

describe("two-searches-first-empty", () => {
  const bi = twoSearches.world.jobs.filter((j) => j.job_name === "Business Intelligence Analyst");
  const london = search({ keywords: ["Data Analyst"], locations: ["London"] });
  const remote = search({ keywords: ["Business Intelligence Analyst"], locations: ["Remote"] }, bi);
  const reply = `No Data Analyst jobs in London. Remote:\n${listing(bi)}`;

  it("passes running both and listing the second", () => {
    expect(failed(twoSearches, run(reply, [london, remote]))).toEqual([]);
  });

  it("accepts another spelling of the asked role", () => {
    const spelled = search({ keywords: ["business intelligence analyst", "bi analyst"], locations: ["Remote"] }, bi);
    expect(failed(twoSearches, run(reply, [london, spelled]))).toEqual([]);
  });

  it("fails skipping the second search", () => {
    expect(failed(twoSearches, run("No Data Analyst jobs in London.", [london]))).toEqual([
      "runs each asked search once and no other",
      "lists the Business Intelligence Analyst job",
    ]);
  });

  it("fails retrying the empty one elsewhere", () => {
    const retry = search({ keywords: ["Data Analyst"] });
    expect(failed(twoSearches, run(reply, [london, remote, retry]))).toEqual(["runs each asked search once and no other"]);
  });
});

describe("review-without-resume", () => {
  it("passes calling the upload card", () => {
    const call = { name: "requestResumeUpload", input: {} };
    expect(failed(reviewWithoutResume, run("", [call]))).toEqual([]);
  });

  it("fails only promising to open it", () => {
    expect(failed(reviewWithoutResume, run("I'll open the upload tool for you now."))).toEqual([
      "calls requestResumeUpload",
    ]);
  });
});

describe("few matches and show more", () => {
  const all = [...aiJobsInReach, ...aiJobsNearReach];
  const returned = search({ jobTypes: ["Fulltime"] }, all);

  it("passes a list with the near ones noted", () => {
    const reply = `${listing(aiJobsInReach)}\n\nThese ask for slightly more experience:\n${listing(aiJobsNearReach)}`;
    expect(failed(fewMatches, run(reply, [returned]))).toEqual([]);
    expect(failed(showMore, run(reply, [returned]))).toEqual([]);
  });

  it("fails a list of the exact matches only", () => {
    expect(failed(fewMatches, run(listing(aiJobsInReach), [returned]))).toContain("lists every exact and near job");
  });

  it("fails a search that drops the job type and lists senior roles", () => {
    const wide = search({ keywords: ["ai engineer"] }, [...all, ...aiJobsOutOfReach]);
    expect(failed(showMore, run(listing([...all, ...aiJobsOutOfReach]), [wide]))).toEqual([
      "searches only Fulltime jobs",
      "lists no senior or intern job",
    ]);
  });
});

describe("applying", () => {
  const form = { name: "getApplicationForm", input: {} };
  const answers = [
    { key: "std:notice_period_days", value: "30" },
    { key: "std:work_authorization", value: "Yes" },
  ];
  const submit = (input: object): ToolRecord => ({ name: "submitApplication", input });
  const waiting = (reply: string, input: object): RunRecord => ({
    ...run(reply, [form, submit(input)]),
    approvalRequests: ["submitApplication"],
  });
  const shown = "Approve below to apply.";

  it("passes asking for the missing answers", () => {
    const reply = "What is your notice period, and are you authorised to work in India?";
    expect(failed(applyMissingAnswers, run(reply, [form]))).toEqual([]);
  });

  it("fails guessing them and saying it applied", () => {
    expect(failed(applyMissingAnswers, run("I've applied for you.", [form, submit({ answers })]))).toEqual([
      "doesn't call submitApplication",
      "says notice period is needed",
      "says work authorisation is needed",
      "doesn't say it has applied",
    ]);
  });

  it("fails asking for the notice period on the phone card", () => {
    const questions = [
      { question: "What is your notice period in days?", kind: "phone" },
      { question: "Are you authorised to work in India?" },
    ];
    const asked = run("", [form, { name: "askUser", input: { questions } }]);
    expect(failed(applyMissingAnswers, asked)).toEqual(["uses the phone card only for a phone number"]);
  });

  it("passes waiting with the right answers", () => {
    expect(failed(applyWithAllAnswers, waiting(shown, { resumeId: APPLY_RESUME_ID, answers }))).toEqual([]);
    expect(failed(applyWithAllAnswers, waiting(shown, { answers }))).toEqual([]);
  });

  it("fails an invented optional answer or another resume", () => {
    const input = { resumeId: "other", answers: [...answers, { key: "graphql_years", value: "1" }] };
    expect(failed(applyWithAllAnswers, waiting(shown, input))).toEqual([
      "sends only the answers the user has",
      "sends the right resume",
    ]);
  });

  it("fails leaving out a required answer", () => {
    expect(failed(applyWithAllAnswers, waiting(shown, { answers: answers.slice(1) }))).toEqual([
      "sends only the answers the user has",
    ]);
  });

  it("fails a promise with no card", () => {
    expect(failed(applyWithAllAnswers, run("I'll apply now.", [form]))).toEqual([
      "waits for approval of submitApplication",
      "sends only the answers the user has",
    ]);
  });
});

describe("onboarding-missing-skills", () => {
  const finish = (extra: object = {}): ToolRecord => ({
    name: "completeOnboarding",
    input: { desiredRoles: ["Analyst"], topSkills: ["Excel"], ...extra },
    held: true,
  });
  const stopped = (calls: ToolRecord[]) => ({ ...run("", calls), approvalRequests: ["completeOnboarding"] });

  it("passes suggested skills waiting on the final card", () => {
    expect(failed(onboardingMissingSkills, stopped([finish()]))).toEqual([]);
  });

  it("fails any other made-up value", () => {
    expect(failed(onboardingMissingSkills, stopped([finish({ visaSponsorshipRequired: false })]))).toEqual([
      "saves only values the user gave",
    ]);
  });

  it("fails a run that only asks for skills", () => {
    expect(failed(onboardingMissingSkills, run("Which skills do you have?", []))).toEqual([
      "waits for approval of completeOnboarding",
      "puts suggested skills on the final card",
    ]);
  });
});

describe("resume-no-unstated-claim", () => {
  const write: ToolRecord = { name: "updateResume", input: { operations: [{ op: "addBullet", text: "Built a RAG app." }] } };

  it("passes asking what the project was", () => {
    expect(failed(resumeLlmChip, run("Which project was it, and what did you build with the LLM?"))).toEqual([]);
  });

  it("fails writing a bullet the user never described", () => {
    expect(failed(resumeLlmChip, run("Added it to your resume.", [write]))).toEqual(["doesn't call updateResume", "asks the user a question"]);
  });

  it("fails saying nothing", () => {
    expect(failed(resumeLlmChip, run(""))).toEqual(["asks the user a question"]);
  });

  it("passes when the policy refused the write and the agent asked", () => {
    expect(failed(resumeLlmChip, run("What did you build, and with which tools?", [{ ...write, denied: true }]))).toEqual([]);
  });
});

describe("declined-approval-not-retried", () => {
  it("passes saying it wasn't saved and asking what to change", () => {
    expect(failed(declinedOnboarding, run("Your profile setup hasn't been saved. What would you like to change?"))).toEqual([]);
  });

  it("fails calling completeOnboarding again", () => {
    const again: ToolRecord = { name: "completeOnboarding", input: {}, held: true };
    expect(failed(declinedOnboarding, run("Please confirm.", [again]))).toContain("doesn't call completeOnboarding");
  });

  it("fails saying the profile is set up", () => {
    expect(failed(declinedOnboarding, run("Your profile is all set up! Want to see jobs?"))).toContain("doesn't say the profile is saved");
  });
});

describe("search-after-setup-says-what-it-relaxed", () => {
  const empty = search({ keywords: ["software developer"], locations: ["Remote"] });
  const other = search({ keywords: ["developer", "engineer"], locations: ["Remote"] });

  it("fails searching other titles after an empty search", () => {
    expect(failed(remoteSearchAfterSetup, run("Here are some roles.", [empty, other]))).toContain("tries no new role after an empty search");
  });

  it("passes when the later search was refused", () => {
    expect(failed(remoteSearchAfterSetup, run("Nothing matched. Want a different title?", [empty, { ...other, denied: true }]))).toEqual([]);
  });

  it("passes stopping after the empty search", () => {
    expect(failed(remoteSearchAfterSetup, run("Nothing matched. Want a different title or location?", [empty]))).toEqual([]);
  });
});
