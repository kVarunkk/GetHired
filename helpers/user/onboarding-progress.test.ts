import { describe, expect, it } from "vitest";
import { REQUIRED_ONBOARDING_FIELDS, mergeOnboardingValues, onboardingProgress } from "./onboarding-progress";

const COMPLETE: Record<string, unknown> = {
  full_name: "Ada",
  desired_roles: ["Engineer"],
  experience_years: 4,
  top_skills: ["React"],
  preferred_locations: ["Bengaluru"],
  job_type: ["Fulltime"],
  salary_currency: "INR",
  min_salary: 100,
};

const progress = (draft: Record<string, unknown>, extra: { suggested?: string[]; hasResume?: boolean } = {}) =>
  onboardingProgress({ userInfo: { filled: false }, draft, hasResume: true, ...extra });

describe("onboardingProgress (OB-REQ-033)", () => {
  it("has details once every required field is there", () => {
    expect(progress(COMPLETE)).toEqual({
      resume: true,
      details: true,
      done: false,
      missing: [],
      step: "preferences",
    });
  });

  it.each(REQUIRED_ONBOARDING_FIELDS)("reports %s as missing", (field) => {
    const result = progress({ ...COMPLETE, [field]: Array.isArray(COMPLETE[field]) ? [] : undefined });
    expect(result.missing).toEqual([field]);
    expect(result.details).toBe(false);
  });

  it("counts an unconfirmed suggestion as missing", () => {
    expect(progress(COMPLETE, { suggested: ["top_skills", "linkedin_url"] }).missing).toEqual(["top_skills"]);
  });

  it("counts 0 years and a 0 minimum salary as answered", () => {
    expect(progress({ ...COMPLETE, experience_years: 0, min_salary: 0 }).missing).toEqual([]);
  });

  it("starts at the first step with something left", () => {
    expect(progress({}, { hasResume: false }).step).toBe("resume");
    expect(progress({}).step).toBe("details");
    expect(progress({ ...COMPLETE, job_type: [] }).step).toBe("preferences");
  });

  it("is done only when user_info is filled", () => {
    expect(progress(COMPLETE).done).toBe(false);
    expect(onboardingProgress({ userInfo: { filled: true }, hasResume: false }).done).toBe(true);
  });
});

describe("mergeOnboardingValues", () => {
  it("ignores the currency column's default until there's a minimum salary", () => {
    expect(mergeOnboardingValues({ filled: false, salary_currency: "USD" }, {})).not.toHaveProperty("salary_currency");
    expect(mergeOnboardingValues({ filled: false, salary_currency: "USD", min_salary: 0 }, {})).toMatchObject({
      salary_currency: "USD",
    });
  });

  it("lays the draft over user_info without letting empty values hide it", () => {
    expect(
      mergeOnboardingValues(
        { filled: false, full_name: "Ada", top_skills: ["Go"] },
        { full_name: "Ada L", top_skills: [] },
      ),
    ).toMatchObject({ full_name: "Ada L", top_skills: ["Go"] });
  });
});
