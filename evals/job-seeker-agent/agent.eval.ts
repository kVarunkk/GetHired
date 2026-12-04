import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { google } from "@ai-sdk/google";
import { AGENT_MODEL } from "@/helpers/agent/config";
import { CASES } from "./cases";
import { gradeRun } from "./graders";
import { formatRun, pricesFor, runCost, summarise, type GradedRun } from "./report";
import { runCase } from "./runner";

// Calls Gemini for real, which costs money: `npm run eval:job-seeker`.
// EVAL_RUNS (runs per case, default 3), EVAL_MAX_USD (default 0.25) and
// EVAL_CASE (part of a case id). Plan: plan/agent-evals/.

vi.mock("@/helpers/jobs/search-jobs", () => import("./fake-search"));
vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: async () => {} }));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({
  eventCaptureServerException: async ({ error }: { error: unknown }) => console.error("tool error:", error),
}));

const setting = (name: string, fallback: number) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number.`);
  return value;
};

describe("job seeker agent evals", () => {
  it("passes every run of every case", async () => {
    const runsPerCase = Math.ceil(setting("EVAL_RUNS", 3));
    const maxUsd = setting("EVAL_MAX_USD", 0.25);
    const only = process.env.EVAL_CASE;
    const cases = CASES.filter((c) => !only || c.id.includes(only));
    expect(cases.length, "no case matches EVAL_CASE").toBeGreaterThan(0);
    pricesFor(AGENT_MODEL); // Fails here, before any paid call.

    console.log(`${cases.length} case(s) x ${runsPerCase} run(s) on ${AGENT_MODEL}, stopping at $${maxUsd}`);
    const plan = cases.flatMap((evalCase) =>
      Array.from({ length: runsPerCase }, (_, index) => ({ evalCase, index })),
    );
    const done: GradedRun[] = [];
    let spent = 0;
    try {
      // One at a time, so the spend limit holds and prompt caching can help.
      for (const { evalCase, index } of plan) {
        if (spent >= maxUsd) break;
        const run = await runCase(evalCase, google(AGENT_MODEL));
        const graded = {
          run,
          grade: gradeRun(run, evalCase.world, evalCase.checks),
          costUsd: runCost(AGENT_MODEL, run.usage),
        };
        spent += graded.costUsd;
        done.push(graded);
        console.log(formatRun(graded, index));
      }
    } finally {
      // Saved even when a call fails, so paid runs aren't lost.
      if (done.length) {
        const dir = join(process.cwd(), "evals", "job-seeker-agent", "results");
        mkdirSync(dir, { recursive: true });
        const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
        writeFileSync(file, JSON.stringify({ model: AGENT_MODEL, runs: done }, null, 2));
        console.log(`\n${summarise(done)}\nSaved to ${file}`);
      }
    }

    expect(done.length, `stopped at the $${maxUsd} limit before all runs finished`).toBe(plan.length);
    expect(done.filter((r) => !r.grade.pass).map((r) => r.run.caseId), "failed runs").toEqual([]);
  });
});
