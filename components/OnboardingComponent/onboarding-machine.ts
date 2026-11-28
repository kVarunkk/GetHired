// The three-step onboarding form as a pure reducer (OB-REQ-040 to OB-REQ-048),
// including the automatic draft save's queue. Client-safe.

import { toIsoCurrency } from "@/helpers/currency/currencies";
import { dialCodeOf } from "@/helpers/phone/dial-codes";
import { nationalNumber, parsePhone, phoneSchema } from "@/helpers/phone/phone-schema";
import { toAnnualSalary, type SalaryPeriod } from "@/helpers/salary/period";
import type { ClaimPrefillFields } from "@/helpers/candidates/claim-prefill-form";
import {
  describeProfileError,
  onboardingProfileFields,
  onboardingProfileSchema,
} from "@/helpers/user/onboarding-profile";
import { hasValue, type OnboardingStep } from "@/helpers/user/onboarding-progress";

export const ONBOARDING_STEPS: readonly OnboardingStep[] = ["resume", "details", "preferences"];

export type FormValues = {
  full_name: string;
  phone_number: string;
  /** The picked country, not the dial code: several countries share one. */
  phone_country: string | null;
  desired_roles: string[];
  experience_years: number | "";
  top_skills: string[];
  linkedin_url: string;
  github_url: string;
  preferred_locations: string[];
  job_type: string[];
  salary_currency: string;
  /** In `salary_period`; saved per year. */
  min_salary: number | "";
  max_salary: number | "";
  salary_period: SalaryPeriod;
  visa_sponsorship_required: boolean;
  industry_preferences: string[];
  work_style_preferences: string[];
  company_size_preference: string;
  career_goals_short_term: string;
  career_goals_long_term: string;
};

export type FormField = keyof FormValues;
export type FormErrors = Partial<Record<FormField, string>>;

export const STEP_FIELDS: Record<OnboardingStep, readonly FormField[]> = {
  resume: [],
  details: [
    "full_name",
    "phone_number",
    "phone_country",
    "desired_roles",
    "experience_years",
    "top_skills",
    "linkedin_url",
    "github_url",
  ],
  preferences: [
    "preferred_locations",
    "job_type",
    "salary_currency",
    "salary_period",
    "min_salary",
    "max_salary",
    "visa_sponsorship_required",
    "industry_preferences",
    "work_style_preferences",
    "company_size_preference",
    "career_goals_short_term",
    "career_goals_long_term",
  ],
};

const REQUIRED_MESSAGES: FormErrors = {
  full_name: "Enter your full name.",
  desired_roles: "Add at least one role.",
  experience_years: "Enter your years of experience as a whole number. 0 is fine.",
  top_skills: "Add at least one skill.",
  preferred_locations: "Add at least one location.",
  job_type: "Pick at least one job type.",
  salary_currency: "Pick a salary currency.",
  min_salary: "Enter a minimum salary.",
};

const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value.filter((v) => typeof v === "string") : []);
const amount = (value: unknown): number | "" => (typeof value === "number" ? value : "");

function phoneParts(phone: string, country: string | null) {
  if (!phone) return { phone_number: "", phone_country: country };
  if (country) return { phone_number: nationalNumber(phone, country), phone_country: country };
  const parsed = parsePhone(phone);
  return { phone_number: parsed.number, phone_country: parsed.country };
}

/** The saved values (`loadOnboardingState`) as the form holds them. Stored salaries are yearly. */
export function toFormValues(saved: Record<string, unknown>): FormValues {
  return {
    full_name: text(saved.full_name),
    ...phoneParts(text(saved.phone), text(saved.phone_country) || null),
    desired_roles: list(saved.desired_roles),
    experience_years: amount(saved.experience_years),
    top_skills: list(saved.top_skills),
    linkedin_url: text(saved.linkedin_url),
    github_url: text(saved.github_url),
    preferred_locations: list(saved.preferred_locations),
    job_type: list(saved.job_type),
    salary_currency: toIsoCurrency(text(saved.salary_currency)) ?? "",
    min_salary: amount(saved.min_salary),
    max_salary: amount(saved.max_salary),
    salary_period: "year",
    visa_sponsorship_required: saved.visa_sponsorship_required === true,
    industry_preferences: list(saved.industry_preferences),
    work_style_preferences: list(saved.work_style_preferences),
    company_size_preference: text(saved.company_size_preference),
    career_goals_short_term: text(saved.career_goals_short_term),
    career_goals_long_term: text(saved.career_goals_long_term),
  };
}

/** The server calls the number `phone`. */
const suggestedFields = (keys: readonly string[]): FormField[] =>
  keys.map((key) => (key === "phone" ? "phone_number" : (key as FormField)));

/** The full number, or null when it has no country or isn't a full number. */
export function fullPhone(country: string | null, number: string): string | null {
  const dial = country ? dialCodeOf(country) : null;
  if (!dial || !number.trim()) return null;
  const parsed = phoneSchema.safeParse(`+${dial}${number}`);
  return parsed.success ? parsed.data : null;
}

const yearly = (value: number | "", period: SalaryPeriod) =>
  value === "" ? null : toAnnualSalary(value, period);

/**
 * The draft patch for these fields. A cleared field is sent as null, and one
 * that isn't complete yet (a half-typed link or number) is left for later.
 */
export function toDraftPatch(values: FormValues, fields: readonly FormField[]) {
  const patch: Record<string, unknown> = {};
  const sent: FormField[] = [];
  const min = yearly(values.min_salary, values.salary_period);
  const max = yearly(values.max_salary, values.salary_period);

  for (const field of fields) {
    // Not a profile value: it only says how to read the amounts.
    if (field === "salary_period") {
      sent.push(field);
      continue;
    }
    if (field === "phone_number" || field === "phone_country") {
      if (!values.phone_number.trim()) {
        Object.assign(patch, { phone: null, phone_country: null });
        sent.push(field);
        continue;
      }
      const phone = fullPhone(values.phone_country, values.phone_number);
      if (phone) {
        Object.assign(patch, { phone, phone_country: values.phone_country });
        sent.push(field);
      }
      continue;
    }

    const raw = field === "min_salary" ? min : field === "max_salary" ? max : values[field];
    if (raw === null || !hasValue(raw)) {
      patch[field] = null;
      sent.push(field);
      continue;
    }
    // A maximum still being typed.
    if (field === "max_salary" && min !== null && (raw as number) < min) continue;
    if (!onboardingProfileFields.shape[field].safeParse(raw).success) continue;
    patch[field] = raw;
    sent.push(field);
  }
  return { patch, sent };
}

/** The whole profile, as Finish sends it. */
export function toProfile(values: FormValues, suggested: readonly FormField[]) {
  const { phone_number, phone_country, salary_period, ...fields } = values;
  const profile: Record<string, unknown> = {
    ...fields,
    experience_years: values.experience_years === "" ? null : values.experience_years,
    min_salary: yearly(values.min_salary, salary_period),
    max_salary: yearly(values.max_salary, salary_period),
  };
  // A resume number nobody confirmed isn't saved (OB-REQ-016). Leaving it out
  // keeps the saved one; empty removes it.
  if (!suggested.includes("phone_number")) {
    if (!phone_number.trim()) profile.phone = "";
    else {
      const phone = fullPhone(phone_country, phone_number);
      if (phone) Object.assign(profile, { phone, phone_country });
    }
  }
  return profile;
}

function linkErrors(values: FormValues, fields: readonly FormField[]): FormErrors {
  const errors: FormErrors = {};
  for (const field of ["linkedin_url", "github_url"] as const) {
    if (fields.includes(field) && !onboardingProfileFields.shape[field].safeParse(values[field]).success) {
      errors[field] = "Enter a full link, or leave it empty.";
    }
  }
  return errors;
}

/** What stops a step's Next: its required fields and malformed links. */
export function stepErrors(step: OnboardingStep, values: FormValues): FormErrors {
  const fields = STEP_FIELDS[step];
  const profile = toProfile(values, []);
  const errors = linkErrors(values, fields);
  for (const field of fields) {
    const message = REQUIRED_MESSAGES[field];
    if (!message) continue;
    const value = profile[field];
    const schema = onboardingProfileFields.shape[field as keyof typeof onboardingProfileFields.shape];
    if (!hasValue(value) || !schema.safeParse(value).success) errors[field] = message;
  }
  const { min_salary, max_salary } = profile as { min_salary: number | null; max_salary: number | null };
  if (fields.includes("max_salary") && min_salary !== null && max_salary !== null && max_salary < min_salary) {
    errors.max_salary = "The maximum can't be below the minimum.";
  }
  return errors;
}

/** What stops Finish, with the first step that has something wrong. */
export function finishProblem(
  values: FormValues,
  suggested: readonly FormField[],
): { step: OnboardingStep; errors: FormErrors; message: string } | null {
  for (const step of ONBOARDING_STEPS) {
    const errors = stepErrors(step, values);
    const message = Object.values(errors)[0];
    if (message) return { step, errors, message };
  }
  const check = onboardingProfileSchema.safeParse(toProfile(values, suggested));
  if (check.success) return null;
  return { step: "preferences", errors: {}, message: describeProfileError(check.error) };
}

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export type OnboardingMachineState = {
  step: OnboardingStep;
  values: FormValues;
  /** Fields still holding an unconfirmed suggestion. */
  suggested: FormField[];
  errors: FormErrors;
  /** False for an onboarded user, who saves only on Finish (OB-REQ-044). */
  autoSave: boolean;
  /** Changed and not saved yet. */
  dirty: FormField[];
  inFlight: { fields: FormField[]; step: OnboardingStep | null } | null;
  /** A Next that still has to be reported with a save. */
  stepSave: OnboardingStep | null;
  /** Save now, without waiting for typing to stop. */
  urgent: boolean;
  /** Changes whenever the 1-second wait should start again. */
  debounce: number;
  status: SaveStatus;
  finishing: boolean;
};

export function initOnboardingState({
  values,
  suggested = [],
  step,
  autoSave,
}: {
  values: Record<string, unknown>;
  suggested?: readonly string[];
  step: OnboardingStep;
  autoSave: boolean;
}): OnboardingMachineState {
  return {
    step,
    values: toFormValues(values),
    suggested: suggestedFields(suggested),
    errors: {},
    autoSave,
    dirty: [],
    inFlight: null,
    stepSave: null,
    urgent: false,
    debounce: 0,
    status: "idle",
    finishing: false,
  };
}

/**
 * Lays a claimed company's record over what's empty or only suggested by a
 * resume (OB-REQ-047). The result stays unconfirmed until Next.
 */
export function applyClaim(state: OnboardingMachineState, claim: ClaimPrefillFields): OnboardingMachineState {
  const incoming = toFormValues(claim);
  const values = { ...state.values };
  const claimed: FormField[] = [];
  for (const key of Object.keys(claim) as (keyof ClaimPrefillFields)[]) {
    if (!hasValue(claim[key])) continue;
    if (hasValue(values[key]) && !state.suggested.includes(key)) continue;
    Object.assign(values, { [key]: incoming[key] });
    claimed.push(key);
  }
  return { ...state, values, suggested: [...new Set([...state.suggested, ...claimed])] };
}

export type OnboardingEvent =
  | { type: "change"; changes: Partial<FormValues> }
  | { type: "next" }
  | { type: "back" }
  | { type: "invalid"; step: OnboardingStep; errors: FormErrors }
  /** The tab was hidden, or Retry. */
  | { type: "flush" }
  | { type: "saveStarted"; fields: FormField[]; step: OnboardingStep | null }
  | { type: "saveSucceeded"; errors?: Record<string, string> }
  | { type: "saveFailed" }
  /** The state after step 1's resume was read. */
  | {
      type: "resumeApplied";
      values: Record<string, unknown>;
      suggested: readonly string[];
      /** Goes over the resume's suggestions (OB-REQ-047). */
      claim?: ClaimPrefillFields;
    }
  | { type: "finishStarted" }
  | { type: "finishFailed" };

const union = (a: FormField[], b: FormField[]) => [...new Set([...a, ...b])];

const hasSendable = (state: OnboardingMachineState) => toDraftPatch(state.values, state.dirty).sent.length > 0;

/** The save to start now, if one should. One at a time, so an older save can't land last. */
export function nextSave(state: OnboardingMachineState) {
  if (!state.autoSave || state.inFlight || state.finishing) return null;
  const { patch, sent } = toDraftPatch(state.values, state.dirty);
  if (sent.length === 0 && !state.stepSave) return null;
  return { patch, fields: sent, step: state.stepSave };
}

function move(state: OnboardingMachineState, by: 1 | -1): OnboardingMachineState {
  const index = ONBOARDING_STEPS.indexOf(state.step) + by;
  const step = ONBOARDING_STEPS[index];
  return step ? { ...state, step, errors: {}, urgent: state.autoSave } : state;
}

function applyResume(
  state: OnboardingMachineState,
  saved: Record<string, unknown>,
  keys: readonly string[],
): OnboardingMachineState {
  const incoming = toFormValues(saved);
  const offered = suggestedFields(keys);
  if (offered.includes("phone_number")) offered.push("phone_country");
  const empty = toFormValues({});
  const values = { ...state.values };
  const take = (field: FormField, value: FormValues) => Object.assign(values, { [field]: value[field] });

  // An earlier resume's suggestions that this one doesn't make are removed.
  for (const field of state.suggested) {
    if (!offered.includes(field) && !state.dirty.includes(field)) take(field, empty);
  }
  const filled: FormField[] = [];
  for (const field of offered) {
    const replaceable = !hasValue(values[field]) || state.suggested.includes(field);
    if (state.dirty.includes(field) || !replaceable) continue;
    take(field, incoming);
    filled.push(field);
  }
  // The number's country goes with its mark.
  return { ...state, values, suggested: filled.filter((field) => field !== "phone_country") };
}

export function onboardingReducer(state: OnboardingMachineState, event: OnboardingEvent): OnboardingMachineState {
  switch (event.type) {
    case "change": {
      const fields = Object.keys(event.changes) as FormField[];
      const values = { ...state.values, ...event.changes };
      // The amounts mean something else in another period.
      const touched = fields.includes("salary_period")
        ? union(
            fields.filter((field) => field !== "salary_period"),
            (["min_salary", "max_salary"] as const).filter((field) => values[field] !== ""),
          )
        : fields;
      const errors = { ...state.errors };
      for (const field of fields) delete errors[field];
      return {
        ...state,
        values,
        errors,
        suggested: state.suggested.filter((field) => !touched.includes(field)),
        dirty: state.autoSave ? union(state.dirty, touched) : state.dirty,
        debounce: state.autoSave ? state.debounce + 1 : state.debounce,
      };
    }
    case "next": {
      const next = move(state, 1);
      if (next === state || !state.autoSave) return next;
      // Pressing Next confirms the suggestions shown on the step (OB-REQ-041).
      const shown = STEP_FIELDS[state.step];
      const confirmed = state.suggested.filter((field) => shown.includes(field));
      if (confirmed.includes("phone_number")) confirmed.push("phone_country");
      return {
        ...next,
        suggested: state.suggested.filter((field) => !shown.includes(field)),
        dirty: union(state.dirty, confirmed),
        stepSave: state.step,
      };
    }
    case "back":
      return move(state, -1);
    case "invalid":
      return { ...state, step: event.step, errors: event.errors };
    case "flush":
      return { ...state, urgent: state.autoSave };
    case "saveStarted":
      return {
        ...state,
        dirty: state.dirty.filter((field) => !event.fields.includes(field)),
        inFlight: { fields: event.fields, step: event.step },
        stepSave: null,
        urgent: false,
        status: "saving",
      };
    case "saveSucceeded": {
      // Fields the server refused aren't sent again until they change.
      const errors: FormErrors = { ...state.errors };
      for (const [key, message] of Object.entries(event.errors ?? {})) {
        const field = key === "phone" ? "phone_number" : (key as FormField);
        if (!state.dirty.includes(field)) errors[field] = message;
      }
      const next: OnboardingMachineState = { ...state, errors, inFlight: null, status: "saved" };
      return !next.urgent && hasSendable(next) ? { ...next, debounce: next.debounce + 1 } : next;
    }
    case "saveFailed":
      return {
        ...state,
        // Kept for the next save.
        dirty: union(state.inFlight?.fields ?? [], state.dirty),
        stepSave: state.stepSave ?? state.inFlight?.step ?? null,
        inFlight: null,
        urgent: false,
        status: "error",
      };
    case "resumeApplied": {
      const next = applyResume(state, event.values, event.suggested);
      return event.claim ? applyClaim(next, event.claim) : next;
    }
    case "finishStarted":
      return { ...state, finishing: true, urgent: false };
    case "finishFailed":
      return { ...state, finishing: false };
  }
}
