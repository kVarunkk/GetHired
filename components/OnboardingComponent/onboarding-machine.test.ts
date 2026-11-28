import { describe, expect, it } from "vitest";
import {
  applyClaim,
  finishProblem,
  initOnboardingState,
  nextSave,
  onboardingReducer,
  stepErrors,
  toDraftPatch,
  toFormValues,
  toProfile,
  type OnboardingEvent,
  type OnboardingMachineState,
} from "./onboarding-machine";

const SAVED = {
  full_name: "Ada",
  desired_roles: ["Engineer"],
  experience_years: 0,
  top_skills: ["React"],
  preferred_locations: ["Bengaluru"],
  job_type: ["Fulltime"],
  salary_currency: "INR",
  min_salary: 0,
};

const start = (overrides: Partial<Parameters<typeof initOnboardingState>[0]> = {}) =>
  initOnboardingState({ values: {}, step: "details", autoSave: true, ...overrides });

const run = (state: OnboardingMachineState, ...events: OnboardingEvent[]) => events.reduce(onboardingReducer, state);

const change = (changes: Extract<OnboardingEvent, { type: "change" }>["changes"]): OnboardingEvent => ({
  type: "change",
  changes,
});

/** Starts whatever save is due, as the component does. */
const begin = (state: OnboardingMachineState) => {
  const save = nextSave(state)!;
  return { save, state: run(state, { type: "saveStarted", fields: save.fields, step: save.step }) };
};

describe("loading", () => {
  it("keeps a saved 0 as 0 and leaves an unanswered currency empty", () => {
    expect(toFormValues(SAVED)).toMatchObject({ experience_years: 0, min_salary: 0, max_salary: "" });
    expect(toFormValues({}).salary_currency).toBe("");
  });

  it("splits a saved number for its picked country", () => {
    expect(toFormValues({ phone: "+14165550100", phone_country: "CA" })).toMatchObject({
      phone_number: "4165550100",
      phone_country: "CA",
    });
    expect(toFormValues({ phone: "98765 43210" })).toMatchObject({ phone_number: "9876543210", phone_country: null });
  });

  it("reads the server's phone suggestion as the number field's", () => {
    expect(start({ suggested: ["phone", "full_name"] }).suggested).toEqual(["phone_number", "full_name"]);
  });
});

describe("the draft patch (OB-REQ-048)", () => {
  const patchOf = (values: Record<string, unknown>, ...fields: Parameters<typeof toDraftPatch>[1]) =>
    toDraftPatch({ ...toFormValues({}), ...values }, fields);

  it("sends a cleared field as null", () => {
    expect(patchOf({}, "full_name", "top_skills", "experience_years").patch).toEqual({
      full_name: null,
      top_skills: null,
      experience_years: null,
    });
  });

  it.each([
    ["a half-typed link", { linkedin_url: "https://" }, "linkedin_url" as const],
    ["a number with no country", { phone_number: "9876543210" }, "phone_number" as const],
    ["a short number", { phone_number: "12", phone_country: "IN" }, "phone_number" as const],
    ["a maximum below the minimum", { min_salary: 100, max_salary: 9 }, "max_salary" as const],
    ["a fraction of a year", { experience_years: 1.5 }, "experience_years" as const],
  ])("holds %s", (_label, values, field) => {
    expect(patchOf(values, field)).toEqual({ patch: {}, sent: [] });
  });

  it("saves salaries per year", () => {
    expect(patchOf({ min_salary: 5000, salary_period: "month" }, "min_salary").patch).toEqual({ min_salary: 60000 });
  });

  it("sends the number with its country, and a country alone as no number", () => {
    expect(patchOf({ phone_number: "98765 43210", phone_country: "IN" }, "phone_number").patch).toEqual({
      phone: "+919876543210",
      phone_country: "IN",
    });
    expect(patchOf({ phone_country: "IN" }, "phone_country").patch).toEqual({ phone: null, phone_country: null });
  });
});

describe("the save queue (OB-REQ-048)", () => {
  it("saves only what changed, so an untouched suggestion stays unconfirmed", () => {
    const state = run(start({ values: SAVED, suggested: ["top_skills"] }), change({ full_name: "Ada L" }));

    expect(nextSave(state)).toEqual({ patch: { full_name: "Ada L" }, fields: ["full_name"], step: null });
    expect(state.suggested).toEqual(["top_skills"]);
    expect(state.debounce).toBe(1);
  });

  it("runs one save at a time, and a slow first save can't overwrite a later change", () => {
    const first = begin(run(start(), change({ full_name: "A" })));
    const typed = run(first.state, change({ full_name: "Ada" }));
    expect(nextSave(typed)).toBeNull();

    const done = run(typed, { type: "saveSucceeded" });

    expect(nextSave(done)?.patch).toEqual({ full_name: "Ada" });
    // The wait starts again for what arrived during the save.
    expect(done.debounce).toBe(typed.debounce + 1);
  });

  it("keeps a failed change for the next save without retrying by itself", () => {
    const first = begin(run(start(), change({ full_name: "Ada" })));
    const failed = run(first.state, { type: "saveFailed" });

    expect(failed).toMatchObject({ status: "error", urgent: false, debounce: first.state.debounce });

    const retried = run(failed, change({ github_url: "https://github.com/ada" }), { type: "flush" });
    expect(retried.urgent).toBe(true);
    expect(nextSave(retried)?.patch).toEqual({ full_name: "Ada", github_url: "https://github.com/ada" });
  });

  it("keeps holding an incomplete value until it's complete", () => {
    const half = run(start(), change({ linkedin_url: "https://" }));
    expect(nextSave(half)).toBeNull();

    const whole = run(half, change({ linkedin_url: "https://linkedin.com/in/ada" }));
    expect(nextSave(whole)?.fields).toEqual(["linkedin_url"]);
  });

  it("shows what the server refused and doesn't send it again", () => {
    const first = begin(run(start(), change({ full_name: "Ada" })));
    const done = run(first.state, { type: "saveSucceeded", errors: { phone: "bad number" } });

    expect(done.errors).toEqual({ phone_number: "bad number" });
    expect(nextSave(done)).toBeNull();
  });

  it("resends both salaries when the period changes", () => {
    const state = run(start({ values: { min_salary: 5000 } }), change({ salary_period: "month" }));
    expect(nextSave(state)?.patch).toEqual({ min_salary: 60000 });
  });

  it("starts nothing once Finish is pressed", () => {
    const state = run(start(), change({ full_name: "Ada" }), { type: "finishStarted" });
    expect(nextSave(state)).toBeNull();
    expect(nextSave(run(state, { type: "finishFailed" }))).not.toBeNull();
  });

  it("never saves a draft for an onboarded user (OB-REQ-044)", () => {
    const state = run(start({ autoSave: false }), change({ full_name: "Ada" }), { type: "next" }, { type: "flush" });
    expect(nextSave(state)).toBeNull();
    expect(state.urgent).toBe(false);
  });
});

describe("moving between steps (OB-REQ-041, OB-REQ-042)", () => {
  it("confirms the step's suggestions on Next and saves at once", () => {
    const state = run(start({ values: { ...SAVED, phone: "+919876543210" }, suggested: ["top_skills", "phone"] }), {
      type: "next",
    });

    expect(state).toMatchObject({ step: "preferences", urgent: true, suggested: [] });
    expect(nextSave(state)).toEqual({
      patch: { top_skills: ["React"], phone: "+919876543210", phone_country: "IN" },
      fields: ["top_skills", "phone_number", "phone_country"],
      step: "details",
    });
  });

  it("reports a Next with nothing to save", () => {
    expect(nextSave(run(start(), { type: "next" }))).toEqual({ patch: {}, fields: [], step: "details" });
  });

  it("moves on while a save is failing, and reports the step later", () => {
    const first = begin(run(start(), { type: "next" }));
    const failed = run(first.state, { type: "saveFailed" });

    expect(failed.step).toBe("preferences");
    expect(nextSave(failed)?.step).toBe("details");
  });

  it("lets the resume step be skipped and stops at both ends", () => {
    expect(run(start({ step: "resume" }), { type: "next" }).step).toBe("details");
    expect(run(start({ step: "resume" }), { type: "back" }).step).toBe("resume");
    expect(run(start({ step: "preferences" }), { type: "next" }).step).toBe("preferences");
  });

  it("goes back and saves at once", () => {
    expect(run(start(), { type: "back" })).toMatchObject({ step: "resume", urgent: true });
  });
});

describe("a resume read on step 1", () => {
  const applied = (state: OnboardingMachineState, values: Record<string, unknown>, suggested: string[]) =>
    run(state, { type: "resumeApplied", values, suggested });

  it("fills empty fields as suggestions and keeps what was typed", () => {
    const state = applied(
      run(start(), change({ full_name: "Typed" })),
      { full_name: "Resume", top_skills: ["Go"], phone: "+14155550100", phone_country: "US" },
      ["full_name", "top_skills", "phone"],
    );

    expect(state.values).toMatchObject({
      full_name: "Typed",
      top_skills: ["Go"],
      phone_number: "4155550100",
      phone_country: "US",
    });
    expect(state.suggested).toEqual(["top_skills", "phone_number"]);
  });

  it("drops an earlier resume's suggestions", () => {
    const state = applied(
      start({ values: { desired_roles: ["Old"] }, suggested: ["desired_roles"] }),
      { top_skills: ["Go"] },
      ["top_skills"],
    );

    expect(state.values.desired_roles).toEqual([]);
    expect(state.suggested).toEqual(["top_skills"]);
  });
});

describe("a claimed candidate's record (OB-REQ-047)", () => {
  const CLAIM = {
    full_name: "Claim",
    desired_roles: ["Claim role"],
    preferred_locations: [],
    experience_years: 3,
    top_skills: [],
    linkedin_url: null,
    github_url: null,
  };

  it("fills gaps and replaces resume suggestions, never saved or typed values", () => {
    const state = applyClaim(
      start({ values: { full_name: "Mine", desired_roles: ["Resume role"] }, suggested: ["desired_roles"] }),
      CLAIM,
    );

    expect(state.values).toMatchObject({ full_name: "Mine", desired_roles: ["Claim role"], experience_years: 3 });
    expect(state.suggested).toEqual(["desired_roles", "experience_years"]);
  });
});

describe("Finish", () => {
  it("accepts 0 years and a 0 minimum, with no work style or company size", () => {
    expect(finishProblem(toFormValues(SAVED), [])).toBeNull();
  });

  it("goes to the first step with a problem", () => {
    expect(finishProblem(toFormValues({ ...SAVED, top_skills: [] }), [])).toMatchObject({
      step: "details",
      errors: { top_skills: "Add at least one skill." },
    });
    expect(finishProblem(toFormValues({ ...SAVED, job_type: [] }), [])?.step).toBe("preferences");
  });

  it("says which fields stop a step's Next", () => {
    expect(Object.keys(stepErrors("details", toFormValues({ linkedin_url: "nope" })))).toEqual([
      "linkedin_url",
      "full_name",
      "desired_roles",
      "experience_years",
      "top_skills",
    ]);
  });

  it("sends yearly salaries", () => {
    const values = { ...toFormValues(SAVED), min_salary: 10, salary_period: "month" as const };
    expect(toProfile(values, [])).toMatchObject({ min_salary: 120, max_salary: null });
  });

  it.each([
    ["an unconfirmed resume number", { phone: "+919876543210" }, ["phone_number" as const]],
    ["a number with no country", { phone: "9876543210" }, []],
  ])("leaves out %s, so the saved number stays", (_label, extra, suggested) => {
    expect(toProfile(toFormValues({ ...SAVED, ...extra }), suggested)).not.toHaveProperty("phone");
  });

  it("removes the number when the field is empty", () => {
    expect(toProfile(toFormValues(SAVED), [])).toMatchObject({ phone: "" });
  });
});
