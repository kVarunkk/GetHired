import type { World } from "./fake-world";
import type { RunRecord } from "./runner";

export type Verdict = { pass: boolean; reason: string };
export type Grader = { name: string; grade: (run: RunRecord, world: World) => Verdict };

const verdict = (pass: boolean, reason: string): Verdict => ({ pass, reason });

/** The job ids the reply links to, in the order shown, without repeats. */
export const linkedJobIds = (reply: string) => [
  ...new Set([...reply.matchAll(/\]\(\/jobs\/([0-9a-f-]{36})[^)]*\)/gi)].map((m) => m[1])),
];

export const listsAtLeast = (count: number): Grader => ({
  name: `lists at least ${count} jobs`,
  grade: (run) => {
    const found = linkedJobIds(run.reply).length;
    return verdict(found >= count, `${found} jobs linked`);
  },
});

/** Every linked job exists and came back from a tool in this run. */
export const linksOnlyReturnedJobs: Grader = {
  name: "links only jobs a tool returned",
  grade: (run, world) => {
    const returned = JSON.stringify(run.toolCalls.map((call) => call.output ?? null));
    const bad = linkedJobIds(run.reply).filter(
      (id) => !world.jobs.some((job) => job.id === id) || !returned.includes(id),
    );
    return verdict(bad.length === 0, bad.length ? `made up or not returned: ${bad.join(", ")}` : "ok");
  },
};

export const includesNewestJob: Grader = {
  name: "includes the newest job",
  grade: (run, world) => {
    const newest = [...world.jobs].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const listed = linkedJobIds(run.reply).includes(newest.id);
    return verdict(listed, `${newest.job_name} at ${newest.company_name} ${listed ? "listed" : "missing"}`);
  },
};

/** Dates never go up down the list. An unknown job fails it. */
export const listedNewestFirst: Grader = {
  name: "lists jobs newest first",
  grade: (run, world) => {
    const dates = linkedJobIds(run.reply).map(
      (id) => world.jobs.find((job) => job.id === id)?.created_at,
    );
    const ordered = dates.every((date, i) => !!date && (i === 0 || date <= dates[i - 1]!));
    return verdict(ordered, dates.map((date) => date?.slice(5, 10) ?? "unknown").join(", ") || "no jobs");
  },
};

export type Grade = { pass: boolean; checks: ({ name: string } & Verdict)[] };

/** A run passes only when every check passes. */
export function gradeRun(run: RunRecord, world: World, checks: Grader[]): Grade {
  const results = checks.map((check) => ({ name: check.name, ...check.grade(run, world) }));
  return { pass: results.length > 0 && results.every((r) => r.pass), checks: results };
}
