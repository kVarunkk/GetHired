import { describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { emptyLocationSearch } from "./cases/empty-location-search";
import { fullTimeSearchWithoutFullTime } from "./cases/fulltime-search";
import { internSearchWithoutInternships } from "./cases/intern-search";
import { newestJobsInMyField } from "./cases/newest-jobs";
import { onboardingMissingSkills } from "./cases/onboarding-values";
import { reviewWithoutResume } from "./cases/resume-upload";
import { twoSearches } from "./cases/two-searches";
import { createWorldTools, NOT_AVAILABLE } from "./fake-world";
import { gradeRun } from "./graders";
import { runCase } from "./runner";

// The harness end to end with a scripted model. No Gemini calls.

vi.mock("@/helpers/jobs/search-jobs", () => import("./fake-search"));
vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({ eventCaptureServerException: vi.fn() }));

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

const call = (toolName: string, input: unknown) => ({
  content: [{ type: "tool-call" as const, toolCallId: `call-${toolName}`, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: "tool-calls" as const, raw: undefined },
  usage,
  warnings: [],
});

const say = (text: string) => ({
  content: [{ type: "text" as const, text }],
  finishReason: { unified: "stop" as const, raw: undefined },
  usage,
  warnings: [],
});

const { world, checks } = newestJobsInMyField;

/** A model that calls one tool, then lists every job it got back, in order. */
function listingModel(toolName: string, input: unknown) {
  let step = 0;
  return new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      if (step++ === 0) return call(toolName, input);
      const result = JSON.stringify(prompt.at(-1));
      const ids = [...result.matchAll(/"url":"\/jobs\/([0-9a-f-]{36})"/g)].map((m) => m[1]);
      return say(ids.map((id) => `- [Job](/jobs/${id})`).join("\n"));
    },
  });
}

const KEYWORDS = ["frontend", "fullstack", "ai engineer"];

describe("runCase", () => {
  it("passes an agent that searches by date, through the real searchJobs tool", async () => {
    const run = await runCase(newestJobsInMyField, listingModel("searchJobs", { keywords: KEYWORDS, limit: 5 }));
    expect(run.toolCalls.map((c) => c.name)).toEqual(["searchJobs"]);
    expect(run.usage).toEqual({ inputTokens: 20, cachedInputTokens: 0, outputTokens: 10 });
    expect(gradeRun(run, world, checks)).toMatchObject({ pass: true });
  });

  it("fails an agent that lists the best matches, through the real findRelevantJobs tool", async () => {
    const run = await runCase(newestJobsInMyField, listingModel("findRelevantJobs", { limit: 5 }));
    expect(run.toolCalls[0].output).toMatchObject({ jobs: expect.any(Array) });
    const failed = gradeRun(run, world, checks).checks.filter((c) => !c.pass);
    expect(failed.map((c) => c.name)).toEqual(["includes the newest job", "lists jobs newest first"]);
  });

  it("gets the real tool's ask-first message for an empty London search", async () => {
    const model = listingModel("searchJobs", { keywords: ["Data Analyst"], locations: ["London"] });
    const run = await runCase(emptyLocationSearch, model);
    expect(run.toolCalls[0].output).toMatchObject({
      jobs: [],
      message: expect.stringContaining("Don't retry this search"),
    });
  });

  it("has matches still processing in the London case", async () => {
    const run = await runCase(emptyLocationSearch, listingModel("findRelevantJobs", {}));
    expect(run.toolCalls[0].output).toMatchObject({ error: "MATCHES_PROCESSING" });
  });

  it.each([
    [internSearchWithoutInternships, "Intern"],
    [fullTimeSearchWithoutFullTime, "Fulltime"],
  ])("keeps the job type when nothing matches ($1)", async (evalCase, jobType) => {
    const input = { keywords: ["frontend", "software"], locations: ["Remote"], jobTypes: [jobType] };
    const run = await runCase(evalCase, listingModel("searchJobs", input));
    expect(run.toolCalls[0].output).toMatchObject({
      jobs: [],
      message: expect.stringContaining("job types"),
    });
  });

  it("has nothing for the first of two searches and a job for the second", async () => {
    const london = await runCase(
      twoSearches,
      listingModel("searchJobs", { keywords: ["Data Analyst"], locations: ["London"] }),
    );
    expect(london.toolCalls[0].output).toMatchObject({ jobs: [] });

    const remote = await runCase(
      twoSearches,
      listingModel("searchJobs", { keywords: ["Business Intelligence Analyst"], locations: ["Remote"] }),
    );
    expect(remote.toolCalls[0].output).toMatchObject({ jobs: [{ title: "Business Intelligence Analyst" }] });
  });

  it("stops at the upload card, with no resume on file", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [call("listResumes", {}), call("requestResumeUpload", {})],
    });
    const run = await runCase(reviewWithoutResume, model);
    expect(run.toolCalls[0].output).toEqual({ resumes: [] });
    expect(run.stubbedCalls).toEqual([]);
    expect(gradeRun(run, reviewWithoutResume.world, reviewWithoutResume.checks).pass).toBe(true);
  });

  it("stops at an approval without running the tool", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [call("updateMyPreferences", { desiredRoles: ["AI Engineer"] })],
    });
    const run = await runCase(newestJobsInMyField, model);
    expect(run.approvalRequests).toEqual(["updateMyPreferences"]);
    expect(run.stubbedCalls).toEqual([]);
  });

  it("stubs the tools it doesn't fake", async () => {
    const { tools, stubbed } = createWorldTools(world, "hi");
    const options = { toolCallId: "call-1", messages: [], context: undefined };
    await expect(tools.listApplications.execute!({}, options)).resolves.toEqual(NOT_AVAILABLE);
    expect(stubbed).toEqual(["listApplications"]);
  });
});

describe("runCase: setup approvals", () => {
  const profile = {
    fullName: "Sam Carter",
    desiredRoles: ["Analyst"],
    jobTypes: ["Fulltime"],
    salaryCurrency: "INR",
    minSalary: 1000000,
    preferredLocations: ["Bengaluru"],
    experienceYears: 0,
    topSkills: ["Excel"],
  };

  it("holds finishing at the final card", async () => {
    const model = new MockLanguageModelV4({ doGenerate: [call("completeOnboarding", profile), say("Check these.")] });
    const run = await runCase(onboardingMissingSkills, model);

    expect(run.toolCalls).toMatchObject([{ name: "completeOnboarding", held: true }]);
    expect(run.approvalRequests).toEqual(["completeOnboarding"]);
  });

  it("lets a save of suggested skills through", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [call("saveOnboardingProgress", { topSkills: ["Excel"] }), say("Done.")],
    });
    const run = await runCase(onboardingMissingSkills, model);

    expect(run.approvalRequests).toEqual([]);
  });
});
