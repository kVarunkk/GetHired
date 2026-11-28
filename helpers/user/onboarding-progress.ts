// The one reader of onboarding progress, for the form, the checklist and the
// agent (OB-REQ-033). Pure and client-safe.

/** What finishing needs besides a resume (OB-REQ-010), by the step that asks for it. */
export const DETAILS_FIELDS = ["full_name", "desired_roles", "experience_years", "top_skills"] as const;
export const PREFERENCE_FIELDS = ["preferred_locations", "job_type", "salary_currency", "min_salary"] as const;
export const REQUIRED_ONBOARDING_FIELDS = [...DETAILS_FIELDS, ...PREFERENCE_FIELDS];

export type RequiredOnboardingField = (typeof REQUIRED_ONBOARDING_FIELDS)[number];

export type OnboardingStep = "resume" | "details" | "preferences";

type Values = Record<string, unknown>;

/** 0 is a value (years of experience, minimum salary); empty text and lists aren't. */
export function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * The saved draft laid over what `user_info` already holds. Before onboarding,
 * `user_info.salary_currency` only counts next to a minimum salary: the column
 * has a default, so alone it would make an unanswered currency look answered.
 */
export function mergeOnboardingValues(userInfo: Values | null | undefined, draft: Values): Values {
  const merged: Values = {};
  for (const [key, value] of Object.entries(userInfo ?? {})) {
    if (hasValue(value)) merged[key] = value;
  }
  if (!userInfo?.filled && !hasValue(userInfo?.min_salary)) delete merged.salary_currency;
  for (const [key, value] of Object.entries(draft)) {
    if (hasValue(value)) merged[key] = value;
  }
  return merged;
}

export type OnboardingProgress = {
  resume: boolean;
  /** Every required field is there and confirmed. */
  details: boolean;
  done: boolean;
  /** Required fields still empty, or holding an unconfirmed resume suggestion. */
  missing: RequiredOnboardingField[];
  /** The first step with something left to do. */
  step: OnboardingStep;
};

export function onboardingProgress({
  userInfo,
  draft = {},
  suggested = [],
  hasResume,
}: {
  userInfo: Values | null | undefined;
  draft?: Values;
  suggested?: readonly string[];
  hasResume: boolean;
}): OnboardingProgress {
  const values = mergeOnboardingValues(userInfo, draft);
  const missing = REQUIRED_ONBOARDING_FIELDS.filter(
    (field) => !hasValue(values[field]) || suggested.includes(field),
  );
  const needsDetails = missing.some((field) => (DETAILS_FIELDS as readonly string[]).includes(field));
  return {
    resume: hasResume,
    details: missing.length === 0,
    done: userInfo?.filled === true,
    missing,
    step: !hasResume ? "resume" : needsDetails ? "details" : "preferences",
  };
}
