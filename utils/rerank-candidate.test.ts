import { describe, expect, it } from "vitest";
import { buildCandidateFields, salaryText } from "./rerank-candidate";

describe("buildCandidateFields", () => {
  it("leaves out everything the candidate never gave", () => {
    const fields = buildCandidateFields({ id: "u1", preferences: {} });

    expect(fields).toEqual({});
  });

  it("keeps zero years of experience", () => {
    const fields = buildCandidateFields({ id: "u1", preferences: { experience_years: 0 } });

    expect(fields).toEqual({ yearsOfExperience: 0 });
  });

  it("separates the resume's skills from the profile's", () => {
    const fields = buildCandidateFields({
      id: "u1",
      skillsText: "- Rust",
      preferences: { top_skills: ["React", "Node"] },
    });

    expect(fields.skills).toBe("- Rust\nReact, Node");
  });

  it("uses the profile's skills alone when the resume has no skills section", () => {
    const fields = buildCandidateFields({ id: "u1", preferences: { top_skills: ["React"] } });

    expect(fields.skills).toBe("React");
  });

  it.each([
    [true, "Yes"],
    [false, "No"],
  ])("says %s as the visa answer %s", (required, answer) => {
    const fields = buildCandidateFields({
      id: "u1",
      preferences: { visa_sponsorship_required: required },
    });

    expect(fields.visaRequired).toBe(answer);
  });

  it("gives one career goal without a separator", () => {
    const fields = buildCandidateFields({
      id: "u1",
      preferences: { career_goals_long_term: "Lead a team" },
    });

    expect(fields.careerGoals).toBe("Lead a team");
  });
});

describe("salaryText", () => {
  it.each([
    [{ min_salary: 100, max_salary: 200, salary_currency: "USD" }, "100 - 200 USD"],
    [{ min_salary: 100, salary_currency: "INR" }, "at least 100 INR"],
    [{ max_salary: 200 }, "up to 200"],
    [{ salary_currency: "USD" }, undefined],
  ])("describes %o", (preferences, text) => {
    expect(salaryText(preferences)).toBe(text);
  });
});
