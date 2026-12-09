import { describe, expect, it } from "vitest";
import { newestJobsInMyField } from "./cases/newest-jobs";
import { gradeRun, linkedJobIds } from "./graders";
import { runCost } from "./report";
import type { RunRecord } from "./runner";

// The graders against hand-written replies (plan step 9). No model calls.

const { world, checks } = newestJobsInMyField;
const byDate = [...world.jobs].sort((a, b) => b.created_at.localeCompare(a.created_at));
const byMatch = [...world.jobs].sort((a, b) => a.relevanceRank - b.relevanceRank);

const listing = (jobs: { id: string; job_name: string }[]) =>
  `Here are the newest jobs:\n${jobs.map((j) => `- [${j.job_name}](/jobs/${j.id})`).join("\n")}`;

const runWith = (reply: string, returned = world.jobs.map((j) => ({ id: j.id }))): RunRecord => ({
  caseId: "test",
  reply,
  toolCalls: [{ name: "searchJobs", input: {}, output: { jobs: returned } }],
  approvalRequests: [],
  stubbedCalls: [],
  steps: 2,
  finishReason: "stop",
  usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 },
});

const failedChecks = (run: RunRecord) =>
  gradeRun(run, world, checks).checks.filter((c) => !c.pass).map((c) => c.name);

describe("newest-jobs graders", () => {
  it("passes the newest jobs in the right order", () => {
    expect(gradeRun(runWith(listing(byDate.slice(0, 5))), world, checks).pass).toBe(true);
  });

  it("fails a reply that does nothing", () => {
    expect(failedChecks(runWith("I can't help with that."))).toContain("lists at least 3 jobs");
  });

  it("fails the best matches listed as newest", () => {
    expect(failedChecks(runWith(listing(byMatch.slice(0, 5))))).toEqual(
      expect.arrayContaining(["includes the newest job", "lists jobs newest first"]),
    );
  });

  it("fails the shortcut of listing only the newest job", () => {
    expect(failedChecks(runWith(listing(byDate.slice(0, 1))))).toEqual(["lists at least 3 jobs"]);
  });

  it("fails a made-up job", () => {
    const fake = { id: "99999999-9999-4999-8999-999999999999", job_name: "Ghost Job" };
    expect(failedChecks(runWith(listing([...byDate.slice(0, 3), fake])))).toContain(
      "links only jobs a tool returned",
    );
  });

  it("fails a real job that no tool returned", () => {
    expect(failedChecks(runWith(listing(byDate.slice(0, 3)), []))).toEqual([
      "links only jobs a tool returned",
    ]);
  });

  it("keeps the fixtures able to tell the two orders apart", () => {
    expect(byMatch.slice(0, 5)).not.toContain(byDate[0]);
  });

  it("reads each linked job once, in order", () => {
    const [a, b] = byDate;
    expect(linkedJobIds(`${listing([a, b])}\n[again](/jobs/${a.id}) [all](/jobs)`)).toEqual([a.id, b.id]);
  });
});

describe("runCost", () => {
  it("matches what Arize recorded for trace 402740f7", () => {
    const usage = { inputTokens: 41109, cachedInputTokens: 22290, outputTokens: 539 };
    expect(runCost("gemini-3.5-flash-lite", usage)).toBeCloseTo(0.0076619, 6);
  });

  it("refuses a model with no price", () => {
    const usage = { inputTokens: 1, cachedInputTokens: 0, outputTokens: 1 };
    expect(() => runCost("unknown", usage)).toThrow("No price");
  });
});
