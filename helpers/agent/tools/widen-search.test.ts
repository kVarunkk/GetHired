import { describe, expect, it } from "vitest";
import {
  fewResultsMessage,
  missNote,
  narrowWidened,
  restoreFilter,
  stillEmptyMessage,
  widenedMessage,
  widenedSearches,
  type WidenableFilters,
} from "./widen-search";

const ALL = {
  keywords: ["frontend"],
  locations: ["Bengaluru"],
  companies: ["Acme"],
  postedWithinDays: 7,
  minSalary: 1500000,
  visaRequirements: ["Will Sponsor"],
  platforms: ["greenhouse"],
  jobTypes: ["Fulltime"],
  minExperience: 3,
  maxExperience: 5,
};

describe("widenedSearches", () => {
  it("relaxes date, salary, sources, then experience, one more each step", () => {
    const searches = widenedSearches(ALL);

    expect(searches.map((s) => s.dropped)).toEqual([
      ["postedWithinDays"],
      ["postedWithinDays", "minSalary"],
      ["postedWithinDays", "minSalary", "platforms"],
      ["postedWithinDays", "minSalary", "platforms", "experience"],
    ]);
    expect(searches[0].filters).not.toHaveProperty("postedWithinDays");
    expect(searches[0].filters).toMatchObject({ minSalary: 1500000 });
    expect(searches.at(-1)!.filters).toEqual({
      keywords: ["frontend"],
      locations: ["Bengaluru"],
      companies: ["Acme"],
      jobTypes: ["Fulltime"],
      visaRequirements: ["Will Sponsor"],
      minExperience: 1,
      maxExperience: 7,
    });
  });

  it("never drops keywords, locations, companies, job types or the visa requirement", () => {
    for (const { filters } of widenedSearches(ALL)) {
      expect(filters).toMatchObject({
        keywords: ["frontend"],
        locations: ["Bengaluru"],
        companies: ["Acme"],
        jobTypes: ["Fulltime"],
        visaRequirements: ["Will Sponsor"],
      });
    }
  });

  it.each(["Intern", "Fulltime", "Contract"])("has nothing to try with only a %s job type", (jobType) => {
    expect(widenedSearches({ keywords: ["react"], jobTypes: [jobType] })).toEqual([]);
  });

  it("skips filters that weren't set, so they cost no query", () => {
    const searches = widenedSearches({ keywords: ["react"], postedWithinDays: 7, platforms: ["greenhouse"] });

    expect(searches.map((s) => s.dropped)).toEqual([["postedWithinDays"], ["postedWithinDays", "platforms"]]);
  });

  // Review 2026-11-20, turn 3: +2 showed a fresher 3–6 year jobs.
  it("widens a junior's range by one year only", () => {
    const [fresher] = widenedSearches({ keywords: ["react"], maxExperience: 1 });
    const [junior] = widenedSearches({ keywords: ["react"], minExperience: 1, maxExperience: 2 });

    expect(fresher).toEqual({ filters: { keywords: ["react"], maxExperience: 2 }, dropped: ["experience"] });
    expect(junior.filters).toEqual({ keywords: ["react"], maxExperience: 3 });
  });

  it("widens a range above junior by two years", () => {
    const [search] = widenedSearches({ keywords: ["react"], maxExperience: 3 });

    expect(search.filters).toEqual({ keywords: ["react"], maxExperience: 5 });
  });

  it("never widens experience when the user named a level", () => {
    const searches = widenedSearches(
      { keywords: ["react"], maxExperience: 1, postedWithinDays: 7 },
      { keepExperience: true },
    );

    expect(searches).toEqual([{ filters: { keywords: ["react"], maxExperience: 1 }, dropped: ["postedWithinDays"] }]);
  });

  it("drops a minimum experience the widening takes to zero", () => {
    const [search] = widenedSearches({ keywords: ["react"], minExperience: 2 });

    expect(search.filters).toEqual({ keywords: ["react"] });
  });

  it("has nothing to try with only keywords and a location", () => {
    expect(widenedSearches({ keywords: ["react"], locations: ["Pune"] })).toEqual([]);
  });

  it("never widens a search with no keywords or company", () => {
    expect(widenedSearches({ locations: ["Pune"], postedWithinDays: 7 })).toEqual([]);
  });

  it("widens a company search", () => {
    expect(widenedSearches({ companies: ["Acme"], postedWithinDays: 7 })).toHaveLength(1);
  });
});

describe("restoreFilter", () => {
  it("puts back a filter's keys as they were, and removes ones that weren't set", () => {
    const original = { keywords: ["ai"], minSalary: 1500000, salaryCurrency: "INR", maxExperience: 2 };
    const current: WidenableFilters = { keywords: ["ai"], maxExperience: 3 };

    expect(restoreFilter(current, original, "minSalary")).toEqual({ ...current, minSalary: 1500000, salaryCurrency: "INR" });
    expect(restoreFilter(current, original, "experience")).toEqual({ keywords: ["ai"], maxExperience: 2 });
    expect(restoreFilter({ ...current, platforms: ["greenhouse"] }, current, "platforms")).toEqual(current);
  });
});

describe("narrowWidened", () => {
  // Review 2026-11-20, turn 5: only a later filter blocked the search, but
  // salary went first and the user was told it was relaxed.
  it("puts back every relaxed filter the jobs don't need", async () => {
    const original = {
      keywords: ["ai engineer"],
      minSalary: 1500000,
      salaryCurrency: "INR",
      platforms: ["greenhouse"],
    };
    const [, widened] = widenedSearches(original);
    const tried: object[] = [];
    const run = async (filters: typeof original) => {
      tried.push(filters);
      return filters.platforms ? null : "jobs";
    };

    const narrowed = await narrowWidened(original, { ...widened, result: "first" }, run);

    expect(widened.dropped).toEqual(["minSalary", "platforms"]);
    expect(narrowed).toEqual({
      filters: { keywords: ["ai engineer"], minSalary: 1500000, salaryCurrency: "INR" },
      dropped: ["platforms"],
      result: "jobs",
    });
    // The most important first: sources, then salary.
    expect(tried).toHaveLength(2);
    expect(tried[0]).toHaveProperty("platforms");
  });

  it("keeps everything relaxed when each one is needed", async () => {
    const original = { keywords: ["ai"], postedWithinDays: 7, platforms: ["greenhouse"] };
    const [, widened] = widenedSearches(original);

    const narrowed = await narrowWidened(original, { ...widened, result: 1 }, async () => null);

    expect(narrowed).toEqual({ ...widened, result: 1 });
  });
});

describe("messages", () => {
  it("names what was relaxed", () => {
    expect(widenedMessage(["postedWithinDays", "minSalary"])).toContain(
      "relaxing only the posting date, the minimum salary",
    );
  });

  it("says what the experience range became", () => {
    expect(widenedMessage(["experience"], { maxExperience: 2 })).toContain("the experience range (now up to 2 years)");
    expect(widenedMessage(["experience"], { minExperience: 1, maxExperience: 4 })).toContain("(now 1–4 years)");
  });

  it("says what a job found by relaxing misses", () => {
    expect(missNote({ experience: "3+ years" }, ["experience"])).toBe("outside the experience range searched (asks for 3+ years)");
    expect(missNote({ experience: null }, ["experience"])).toBe("outside the experience range searched");
    expect(missNote({ experience: "3+ years" }, ["minSalary"])).toBe("doesn't show pay at your minimum salary");
    expect(missNote({ experience: "3+ years" }, ["minSalary", "experience"])).toBe(
      "may not match the minimum salary, the experience range (asks for 3+ years)",
    );
  });

  it("tells the model to list exact matches apart from the relaxed ones", () => {
    expect(fewResultsMessage(1, ["minSalary"])).toMatch(/^Only 1 job matches every filter.*relaxing only the minimum salary/);
  });

  it("tells the model not to retry, but to run a separate search", () => {
    expect(stillEmptyMessage([])).toMatch(/^No jobs found\. Don't retry this search/);
    expect(stillEmptyMessage([])).toContain("a separate search");
    expect(stillEmptyMessage([])).not.toContain("even with");
  });

  it("names what was already removed, so it isn't offered again", () => {
    expect(stillEmptyMessage(["postedWithinDays", "minSalary", "platforms"])).toMatch(
      /^No jobs found, even with the posting date and the minimum salary and the job sources removed\. Don't offer to remove or change the posting date or the minimum salary or the job sources/,
    );
    expect(stillEmptyMessage(["minSalary"])).not.toContain("experience");
  });

  it("says how far the experience range was widened", () => {
    const message = stillEmptyMessage(["minSalary", "experience"], { minExperience: 1, maxExperience: 6 });

    expect(message).toMatch(/^No jobs found, even with the minimum salary removed, and the experience range widened to 1–6 years\./);
    expect(message).toContain("Don't offer that same experience widening again.");
    expect(stillEmptyMessage(["experience"], { maxExperience: 3 })).not.toContain("Don't offer to remove");
  });
});
