import type { Grade } from "./graders";
import type { RunRecord } from "./runner";

/**
 * USD per 1M tokens, paid standard tier
 * (https://ai.google.dev/gemini-api/docs/pricing, read 2026-12-01).
 */
const PRICES: Record<string, { input: number; cachedInput: number; output: number }> = {
  "gemini-3.5-flash-lite": { input: 0.3, cachedInput: 0.03, output: 2.5 },
};

/** The model's prices. An unlisted model throws, so a run is never unpriced. */
export function pricesFor(model: string) {
  const prices = PRICES[model];
  if (!prices) throw new Error(`No price for ${model}: add it to evals/job-seeker-agent/report.ts.`);
  return prices;
}

export function runCost(model: string, usage: RunRecord["usage"]): number {
  const prices = pricesFor(model);
  const uncached = usage.inputTokens - usage.cachedInputTokens;
  return (
    (uncached * prices.input +
      usage.cachedInputTokens * prices.cachedInput +
      usage.outputTokens * prices.output) /
    1_000_000
  );
}

export type GradedRun = { run: RunRecord; grade: Grade; costUsd: number };

export function formatRun({ run, grade, costUsd }: GradedRun, index: number): string {
  const calls = run.toolCalls.map((c) => `${c.name}(${JSON.stringify(c.input)})`);
  const lines = [
    `${grade.pass ? "PASS" : "FAIL"}  ${run.caseId} #${index + 1}  $${costUsd.toFixed(4)}  ` +
      `${run.usage.inputTokens} in (${run.usage.cachedInputTokens} cached) / ${run.usage.outputTokens} out, ${run.steps} steps`,
    `  tools: ${calls.join("\n         ") || "none"}`,
    ...grade.checks.filter((c) => !c.pass).map((c) => `  x ${c.name}: ${c.reason}`),
  ];
  if (run.approvalRequests.length) lines.push(`  waiting for approval: ${run.approvalRequests.join(", ")}`);
  if (run.stubbedCalls.length) lines.push(`  not faked, returned a stub: ${run.stubbedCalls.join(", ")}`);
  return lines.join("\n");
}

/** One line per case: runs passed, pass@k (any) and pass^k (all). */
export function summarise(runs: GradedRun[]): string {
  const ids = [...new Set(runs.map((r) => r.run.caseId))];
  const lines = ids.map((id) => {
    const own = runs.filter((r) => r.run.caseId === id);
    const passed = own.filter((r) => r.grade.pass).length;
    const k = own.length;
    return `${id}: ${passed}/${k} passed, pass@${k} ${passed > 0 ? "yes" : "no"}, pass^${k} ${passed === k ? "yes" : "no"}`;
  });
  const total = runs.reduce((sum, r) => sum + r.costUsd, 0);
  return [...lines, `Estimated cost: $${total.toFixed(4)} over ${runs.length} runs`].join("\n");
}
