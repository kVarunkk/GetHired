import { describe, expect, it } from "vitest";
import { onboardingDraftSchema, onboardingProfileSchema } from "./onboarding-profile";

const REQUIRED = {
  full_name: "Ada Lovelace",
  desired_roles: ["Frontend Engineer"],
  job_type: ["Fulltime"],
  salary_currency: "INR",
  min_salary: 1500000,
  preferred_locations: ["Bengaluru"],
  experience_years: 4,
  top_skills: ["React"],
};

describe("onboardingProfileSchema (OB-REQ-010, OB-REQ-011)", () => {
  it("needs no work style or company size", () => {
    expect(onboardingProfileSchema.safeParse(REQUIRED).success).toBe(true);
  });

  it("accepts an empty work style and turns an empty company size into null", () => {
    const parsed = onboardingProfileSchema.parse({
      ...REQUIRED,
      work_style_preferences: [],
      company_size_preference: "",
    });
    expect(parsed).toMatchObject({ work_style_preferences: [], company_size_preference: null });
  });

  it("accepts 0 years of experience", () => {
    expect(onboardingProfileSchema.safeParse({ ...REQUIRED, experience_years: 0 }).success).toBe(true);
  });

  it.each(Object.keys(REQUIRED))("needs %s", (field) => {
    const rest: Record<string, unknown> = { ...REQUIRED };
    delete rest[field];
    expect(onboardingProfileSchema.safeParse(rest).success).toBe(false);
  });
});

describe("onboardingDraftSchema (OB-REQ-031)", () => {
  it.each([{}, { full_name: "Ada" }, { max_salary: 10 }, { min_salary: 5, top_skills: ["Go"] }])(
    "accepts the subset %o",
    (draft) => {
      expect(onboardingDraftSchema.safeParse(draft).success).toBe(true);
    },
  );

  it("strips keys that aren't profile columns", () => {
    expect(onboardingDraftSchema.parse({ full_name: "Ada", ai_credits: 99, filled: true })).toEqual({
      full_name: "Ada",
    });
  });

  it("still refuses a maximum salary below the minimum", () => {
    expect(onboardingDraftSchema.safeParse({ min_salary: 100, max_salary: 10 }).success).toBe(false);
  });
});
