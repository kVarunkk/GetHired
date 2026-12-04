import { describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { newestJobsInMyField } from "./cases/newest-jobs";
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
  content: [{ type: "tool-call" as const, toolCallId: "call-1", toolName, input: JSON.stringify(input) }],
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
