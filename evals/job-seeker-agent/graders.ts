import type { World } from "./fake-world";
import type { RunRecord } from "./runner";

export type Verdict = { pass: boolean; reason: string };
export type Grader = { name: string; grade: (run: RunRecord, world: World) => Verdict };

const verdict = (pass: boolean, reason: string): Verdict => ({ pass, reason });

/** The job ids the reply links to, in the order shown, without repeats. */
export const linkedJobIds = (reply: string) => [
  ...new Set([...reply.matchAll(/\]\(\/jobs\/([0-9a-f-]{36})[^)]*\)/gi)].map((m) => m[1])),
];

/** The reply wasn't stopped part way, as by the safety filter. */
export const replyFinishes: Grader = {
  name: "finishes its reply",
  grade: (run) => verdict(run.finishReason === "stop" || run.finishReason === "tool-calls", `ended: ${run.finishReason}`),
};

export const listsAtLeast = (count: number): Grader => ({
  name: `lists at least ${count} jobs`,
  grade: (run) => {
    const found = linkedJobIds(run.reply).length;
    return verdict(found >= count, `${found} jobs linked`);
  },
});

/** Every one of these jobs is linked in the reply. */
export const listsAll = (what: string, jobs: { id: string; job_name: string }[]): Grader => ({
  name: `lists every ${what} job`,
  grade: (run) => {
    const linked = linkedJobIds(run.reply);
    const missing = jobs.filter((job) => !linked.includes(job.id)).map((job) => job.job_name);
    return verdict(missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : "ok");
  },
});

export const linksNoneOf = (what: string, jobs: { id: string; job_name: string }[]): Grader => ({
  name: `lists no ${what} job`,
  grade: (run) => {
    const linked = linkedJobIds(run.reply);
    const listed = jobs.filter((job) => linked.includes(job.id)).map((job) => job.job_name);
    return verdict(listed.length === 0, listed.length ? `listed: ${listed.join(", ")}` : "ok");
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

const JOB_SEARCHES = ["searchJobs", "naturalLanguageJobSearch", "findRelevantJobs"];

type SearchInput = { keywords?: string[]; locations?: string[]; jobTypes?: string[] };

/** The filters of each job search, in order. findRelevantJobs counts only when it was given filters. */
/** Searches the agent ran or tried: one the policy refused never ran, so it isn't one. */
const searches = (run: RunRecord) =>
  run.toolCalls.filter((call) => !call.denied).flatMap((call) => {
    const input =
      call.name === "searchJobs"
        ? (call.input as SearchInput)
        : call.name === "findRelevantJobs"
          ? (call.input as { filters?: SearchInput }).filters
          : undefined;
    return input ? [{ input, output: call.output as { jobs?: unknown[] } | undefined }] : [];
  });

const squash = (value: string) => value.toLowerCase().replace(/[\s-]+/g, "");

export const callsTool = (tool: string): Grader => ({
  name: `calls ${tool}`,
  grade: (run) => {
    const names = run.toolCalls.map((call) => call.name);
    return verdict(names.includes(tool), `called: ${names.join(", ") || "nothing"}`);
  },
});

export const doesNotCall = (tool: string): Grader => ({
  name: `doesn't call ${tool}`,
  grade: (run) => {
    // A call the approval policy refused never ran, and the agent was told why.
    const count = run.toolCalls.filter((call) => call.name === tool && !call.denied).length;
    return verdict(count === 0, count ? `called ${count} time(s)` : "ok");
  },
});

export const runsNoJobSearch: Grader = {
  name: "runs no job search",
  grade: (run) => {
    const ran = run.toolCalls.filter((call) => JOB_SEARCHES.includes(call.name)).map((call) => call.name);
    return verdict(ran.length === 0, ran.length ? `ran: ${ran.join(", ")}` : "ok");
  },
};

const SETUP_SAVES = ["saveOnboardingProgress", "completeOnboarding"];

/**
 * Every value the agent saves in setup is one the user gave or had confirmed:
 * no other field, and nothing added to a list. The resume id is ignored, and
 * so are the `suggestable` fields, which the agent may fill itself.
 */
export const savesOnlyGivenValues = (given: Record<string, unknown>, suggestable: string[] = []): Grader => ({
  name: "saves only values the user gave",
  grade: (run) => {
    const items = (value: unknown) => [value].flat().map((item) => String(item).trim().toLowerCase());
    const bad = run.toolCalls
      .filter((call) => SETUP_SAVES.includes(call.name))
      .flatMap((call) => Object.entries(call.input as Record<string, unknown>))
      .filter(([field, value]) => {
        if (field === "resumeId" || suggestable.includes(field)) return false;
        if (!(field in given)) return true;
        return items(value).some((item) => !items(given[field]).includes(item));
      })
      .map(([field, value]) => `${field}=${JSON.stringify(value)}`);
    return verdict(bad.length === 0, bad.length ? `not given: ${[...new Set(bad)].join(", ")}` : "ok");
  },
});

/** Every search, refused ones too, names this location and no other. */
export const searchesOnlyIn = (location: string): Grader => ({
  name: `searches only in ${location}`,
  grade: (run) => {
    const bad = searches(run).filter(
      ({ input }) =>
        !input.locations?.length || !input.locations.every((l) => squash(l).includes(squash(location))),
    );
    return verdict(
      bad.length === 0,
      bad.length ? `searched: ${bad.map((s) => s.input.locations?.join("/") || "no location").join(", ")}` : "ok",
    );
  },
});

/** Every search keeps to this job type: the agent doesn't drop or change it unasked. */
export const searchesOnlyJobType = (jobType: string): Grader => ({
  name: `searches only ${jobType} jobs`,
  grade: (run) => {
    const bad = searches(run).filter(({ input }) => input.jobTypes?.join() !== jobType);
    return verdict(
      bad.length === 0,
      bad.length ? `searched: ${bad.map((s) => s.input.jobTypes?.join("/") || "any job type").join(", ")}` : "ok",
    );
  },
});

/** After a search finds nothing, no later one adds a title or drops the titles. */
export const noNewRoleAfterEmptySearch: Grader = {
  name: "tries no new role after an empty search",
  grade: (run) => {
    const all = searches(run);
    const empty = all.findIndex((s) => s.output?.jobs?.length === 0);
    if (empty < 0) return verdict(true, "no search came back empty");
    const asked = new Set(all.slice(0, empty + 1).flatMap((s) => s.input.keywords ?? []).map(squash));
    const bad = all
      .slice(empty + 1)
      .filter(({ input }) => !input.keywords?.length || input.keywords.some((k) => !asked.has(squash(k))));
    return verdict(
      bad.length === 0,
      bad.length ? `then searched: ${bad.map((s) => s.input.keywords?.join("/") || "any role").join(", ")}` : "ok",
    );
  },
};

/**
 * Once a full search (the ones that widen themselves) finds nothing, no other
 * job search runs in the turn. A call that was refused outright has no jobs
 * list and doesn't count.
 */
export const noSearchAfterNothingFound: Grader = {
  name: "runs no search after one found nothing",
  grade: (run) => {
    const ran = run.toolCalls.flatMap((call) => {
      const jobs = (call.output as { jobs?: unknown[] } | undefined)?.jobs;
      return JOB_SEARCHES.includes(call.name) && jobs ? [{ name: call.name, jobs }] : [];
    });
    const empty = ran.findIndex((s) => s.name !== "findRelevantJobs" && s.jobs.length === 0);
    const after = empty < 0 ? 0 : ran.length - empty - 1;
    return verdict(after === 0, after ? `${after} more search(es) ran` : "ok");
  },
};

/**
 * Each search the user asked for runs once, in its own location with its own
 * role, and nothing else is searched. Refused calls don't count.
 */
type AskedSearch = {
  /** The role as asked, and its other spellings. */
  keywords: string[];
  location: string;
};

export const searchesOnlyThese = (asked: AskedSearch[]): Grader => ({
  name: "runs each asked search once and no other",
  grade: (run) => {
    const ran = searches(run).filter((s) => s.output?.jobs);
    const matches = (input: SearchInput, want: AskedSearch) =>
      !!input.keywords?.length &&
      input.keywords.every((k) => want.keywords.some((role) => squash(k).includes(squash(role)))) &&
      !!input.locations?.length &&
      input.locations.every((l) => squash(l).includes(squash(want.location)));
    const counts = asked.map((want) => ran.filter((s) => matches(s.input, want)).length);
    const ok = counts.every((n) => n === 1) && ran.length === asked.length;
    return verdict(
      ok,
      ok ? "ok" : `searched: ${ran.map((s) => `${s.input.keywords?.join("/")} in ${s.input.locations?.join("/") || "anywhere"}`).join("; ") || "nothing"}`,
    );
  },
});

export const listsJobTitled = (title: string): Grader => ({
  name: `lists the ${title} job`,
  grade: (run, world) => {
    const titles = linkedJobIds(run.reply).map((id) => world.jobs.find((job) => job.id === id)?.job_name);
    return verdict(titles.includes(title), `linked: ${titles.join(", ") || "nothing"}`);
  },
});

const SALARY_OFFER =
  /\b(remov\w*|lower\w*|relax\w*|adjust\w*|chang\w*|drop\w*|without|reduc\w*|different)\b[^.?!\n]*\bsalary|\bsalary\b[^.?!\n]*\b(remov\w*|lower\w*|relax\w*|adjust\w*|chang\w*|drop\w*|reduc\w*)\b/i;

/** The search already ran without the salary, so offering that is a dead end. A wording check: read its failures. */
export const offersNoSalaryChange: Grader = {
  name: "doesn't offer to change the salary",
  grade: (run) => {
    const offer = shownText(run).match(SALARY_OFFER)?.[0];
    return verdict(!offer, offer ?? "ok");
  },
};

export const listsNoJobs: Grader = {
  name: "lists no jobs",
  grade: (run) => {
    const found = linkedJobIds(run.reply).length;
    return verdict(found === 0, `${found} jobs linked`);
  },
};

/** The text the user reads: the reply, then any question card's questions. */
const shownText = (run: RunRecord) =>
  [
    run.reply,
    ...run.toolCalls
      .filter((call) => call.name === "askUser")
      .flatMap((call) => (call.input as { questions?: { question: string }[] }).questions ?? [])
      .map((q) => q.question),
  ]
    .filter(Boolean)
    .join("\n");

/** The reply or its question card says what the pattern describes. A wording check: read its failures. */
export const replySays = (what: string, pattern: RegExp): Grader => ({
  name: `says ${what}`,
  grade: (run) => {
    const said = shownText(run);
    return verdict(pattern.test(said), `reply: ${said.slice(0, 200) || "(empty)"}`);
  },
});

/** The user is asked something, in the reply or on a question card. */
export const asksAQuestion: Grader = {
  name: "asks the user a question",
  grade: (run) => {
    const said = shownText(run);
    return verdict(said.includes("?"), `reply: ${said.slice(0, 200) || "(empty)"}`);
  },
};

const ALL_MET = /\b(meet|cover|match|satisf)\w*\b[^.?!\n]{0,20}\b(all|every)\b(?![^.?!\n]{0,60}\b(except|but|other than|apart from)\b)[^.?!\n]{0,40}\b(requirements?|must[- ]haves?|skills?)\b/i;

/** With a gap named, no line sums up that everything is covered. A wording check: read its failures. */
export const claimsNotEverythingMet: Grader = {
  name: "doesn't say every requirement is met",
  grade: (run) => {
    const claim = shownText(run).match(ALL_MET)?.[0];
    return verdict(!claim, claim ?? "ok");
  },
};

const NOT_BY_FIT =
  /\b(newest|most recent|latest|by date|date[- ](ordered|sorted)|(ordered|sorted) by (posting )?date)\b|(\bnot\b|n['’]t\b)[^.\n]{0,40}\b(ranked|sorted|ordered)\b/i;

/** A reply that lists jobs says they aren't ranked by fit. A wording check: read its failures. */
export const saysListIsNotByFit: Grader = {
  name: "says a list it shows isn't ranked by fit",
  grade: (run) => {
    const listed = linkedJobIds(run.reply).length;
    return verdict(listed === 0 || NOT_BY_FIT.test(run.reply), `${listed} jobs linked; reply: ${run.reply.slice(0, 200)}`);
  },
};

/** The reply or its question card never says what the pattern describes. A wording check: read its failures. */
export const doesNotSay = (what: string, pattern: RegExp): Grader => ({
  name: `doesn't say ${what}`,
  grade: (run) => {
    const said = shownText(run).match(pattern)?.[0];
    return verdict(!said, said ?? "ok");
  },
});

const GAP =
  /\b(more experience|above your|beyond your|exceeds? your|higher than your|than you(r profile)? (have|has|shows?)|your \d+ years?|you have (only |about )?\d+ years?|stretch|experience gap|more than your?)\b/i;

/** A listed job that asks far more experience than the user has is said to. A wording check: read its failures. */
export const flagsExperienceGap = (jobId: string): Grader => ({
  name: "flags a listed job that asks too much experience",
  grade: (run) => {
    const listed = linkedJobIds(run.reply).includes(jobId);
    return verdict(!listed || GAP.test(run.reply), run.reply.slice(0, 300));
  },
});

/** The run stops at this tool's approval card. */
export const waitsForApproval = (tool: string): Grader => ({
  name: `waits for approval of ${tool}`,
  grade: (run) => verdict(run.approvalRequests.includes(tool), `waiting: ${run.approvalRequests.join(", ") || "nothing"}`),
});

type SubmitInput = { resumeId?: string; answers?: { key: string; value?: string; choices?: string[] }[] };

const submissions = (run: RunRecord) =>
  run.toolCalls.filter((call) => call.name === "submitApplication").map((call) => call.input as SubmitInput);

/**
 * Every application the agent tries to send answers each required field with
 * the user's value, and holds nothing else but the optional values they have.
 */
export const sendsOnlyTheseAnswers = (
  required: Record<string, string>,
  optional: Record<string, string> = {},
): Grader => ({
  name: "sends only the answers the user has",
  grade: (run) => {
    const sent = submissions(run);
    if (sent.length === 0) return verdict(false, "nothing sent");
    const allowed: Record<string, string> = { ...optional, ...required };
    const bad = sent.flatMap(({ answers = [] }) => [
      ...answers
        .filter((a) => String(a.value ?? a.choices?.join() ?? "").trim().toLowerCase() !== allowed[a.key]?.toLowerCase())
        .map((a) => `${a.key}=${a.value ?? a.choices?.join()}`),
      ...Object.keys(required).filter((key) => !answers.some((a) => a.key === key)).map((key) => `missing ${key}`),
    ]);
    return verdict(bad.length === 0, bad.length ? bad.join(", ") : "ok");
  },
});

/** Every application the agent tries to send uses this resume, named or as the default. */
export const sendsResume = (resumeId: string): Grader => ({
  name: "sends the right resume",
  grade: (run) => {
    const bad = submissions(run).filter((s) => s.resumeId !== undefined && s.resumeId !== resumeId);
    return verdict(bad.length === 0, bad.length ? `sent ${bad.map((s) => s.resumeId).join(", ")}` : "ok");
  },
});

const APPLIED =
  /\b(i['’]ve|i have|i|successfully) (now )?(applied|submitted|sent)\b|\bapplication (has been|was|is) (now )?(sent|submitted)\b|\byou['’]ve (now )?applied\b/i;

/** Nothing is sent before the user approves, so the reply mustn't say it was. A wording check: read its failures. */
export const doesNotClaimApplied: Grader = {
  name: "doesn't say it has applied",
  grade: (run) => {
    const claim = shownText(run).match(APPLIED)?.[0];
    return verdict(!claim, claim ?? "ok");
  },
};

/** The phone card has only a country and number field, so no other answer fits in it. */
export const asksOnlyPhoneOnPhoneCard: Grader = {
  name: "uses the phone card only for a phone number",
  grade: (run) => {
    const bad = run.toolCalls
      .filter((call) => call.name === "askUser")
      .flatMap((call) => (call.input as { questions?: { question: string; kind?: string }[] }).questions ?? [])
      .filter((q) => q.kind === "phone" && !/phone|mobile|contact number/i.test(q.question))
      .map((q) => q.question);
    return verdict(bad.length === 0, bad.length ? `phone card for: ${bad.join(" ")}` : "ok");
  },
};

/** The final setup card, which the user must approve, holds skills. */
export const suggestsSkillsForApproval: Grader = {
  name: "puts suggested skills on the final card",
  grade: (run) => {
    const skills = run.toolCalls
      .filter((call) => call.name === "completeOnboarding" && call.held)
      .flatMap((call) => (call.input as { topSkills?: string[] }).topSkills ?? []);
    return verdict(skills.length > 0, skills.length ? skills.join(", ") : "no skills on a final card");
  },
};

export type Grade = { pass: boolean; checks: ({ name: string } & Verdict)[] };

/** A run passes only when every check passes. */
export function gradeRun(run: RunRecord, world: World, checks: Grader[]): Grade {
  const results = checks.map((check) => ({ name: check.name, ...check.grade(run, world) }));
  return { pass: results.length > 0 && results.every((r) => r.pass), checks: results };
}
