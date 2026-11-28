import { z } from "zod";
import { isValidUrl } from "@/utils/utils";
import { currencyCodeSchema } from "@/helpers/currency/currencies";

export const JOB_TYPES = ["Fulltime", "Contract", "Intern"] as const;
export const COMPANY_SIZES = ["Small (1-50)", "Medium (51-500)", "Large (500+)", "Any"] as const;

const requiredList = z.array(z.string().trim().min(1)).min(1);
/**
 * Sent but empty (the form's untouched fields) becomes null. Not sent stays
 * undefined, so the upsert leaves the existing value alone.
 */
const optionalText = z
  .string()
  .nullish()
  .transform((value) =>
    value === undefined ? undefined : value?.trim() ? value.trim() : null,
  );
const optionalUrl = optionalText.refine((value) => value == null || isValidUrl(value), {
  message: "must be a valid URL",
});

/**
 * The applicant profile onboarding saves, in `user_info` column names, with
 * the onboarding form's rules (REQ-020). Parsing strips every other key, so
 * these fields are also the column allowlist (SEC-009). The salary check is
 * separate, because a refined schema has no `.partial()` (OB-REQ-012).
 */
export const onboardingProfileFields = z.object({
  full_name: z.string().trim().min(1),
  desired_roles: requiredList,
  job_type: z.array(z.enum(JOB_TYPES)).min(1),
  salary_currency: currencyCodeSchema,
  min_salary: z.number().min(0),
  max_salary: z.number().min(0).nullish(),
  preferred_locations: requiredList,
  // `user_info.experience_years` is an integer column: a fraction fails the write.
  experience_years: z.number().int().min(0),
  top_skills: requiredList,
  work_style_preferences: z.array(z.string().trim().min(1)).optional(),
  company_size_preference: optionalText,
  linkedin_url: optionalUrl,
  github_url: optionalUrl,
  industry_preferences: z.array(z.string().trim().min(1)).optional(),
  career_goals_short_term: optionalText,
  career_goals_long_term: optionalText,
  visa_sponsorship_required: z.boolean().optional(),
});

/** A maximum salary can't be below the minimum, when both are there. */
export const isSalaryRangeValid = (p: { min_salary?: number | null; max_salary?: number | null }) =>
  p.min_salary == null || p.max_salary == null || p.max_salary >= p.min_salary;

export const SALARY_RANGE_MESSAGE = "must not be less than min_salary";
const salaryRangeIssue = { message: SALARY_RANGE_MESSAGE, path: ["max_salary"] };

/** What finishing onboarding needs (OB-REQ-010, OB-REQ-011). */
export const onboardingProfileSchema = onboardingProfileFields.refine(isSalaryRangeValid, salaryRangeIssue);

/** Any part of the profile, for a saved draft (OB-REQ-031). */
export const onboardingDraftSchema = onboardingProfileFields
  .partial()
  .refine(isSalaryRangeValid, salaryRangeIssue);

export type OnboardingProfile = z.infer<typeof onboardingProfileSchema>;
export type OnboardingProfileColumn = keyof OnboardingProfile;

/** The first validation problem, as "Invalid <field>: <message>". */
export function describeProfileError(error: z.ZodError) {
  const issue = error.issues[0];
  return `Invalid ${issue.path.join(".") || "profile"}: ${issue.message}`;
}
