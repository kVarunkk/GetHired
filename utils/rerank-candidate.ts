import type { CandidateState, UserPreferences } from "./types";

// What the reranker is told about a candidate. A value the candidate never gave
// is left out, so the model can't read "undefined" or a made-up "No" as an
// answer. Pure.

const joined = (parts: (string | undefined | null)[], separator: string) =>
  parts.filter(Boolean).join(separator) || undefined;

/** "100 - 200 USD", "at least 100 USD", "up to 200 USD", or nothing. */
export function salaryText({
  min_salary: min,
  max_salary: max,
  salary_currency: currency,
}: Pick<UserPreferences, "min_salary" | "max_salary" | "salary_currency">) {
  const hasMin = min !== undefined && min !== null;
  const hasMax = max !== undefined && max !== null;
  if (!hasMin && !hasMax) return undefined;
  const amount = hasMin && hasMax ? `${min} - ${max}` : hasMin ? `at least ${min}` : `up to ${max}`;
  return joined([amount, currency], " ");
}

/** The resume's skills section, then the profile's skills. */
export const skillsOf = ({ skillsText, preferences }: CandidateState) =>
  joined([skillsText, preferences.top_skills?.join(", ")], "\n");

export function buildCandidateFields(candidate: CandidateState) {
  const { preferences } = candidate;
  const visa = preferences.visa_sponsorship_required;

  const fields = {
    desiredRoles: preferences.desired_roles,
    skills: skillsOf(candidate),
    experienceText: candidate.experienceText,
    yearsOfExperience: preferences.experience_years,
    preferredLocations: preferences.preferred_locations,
    salaryRange: salaryText(preferences),
    visaRequired: typeof visa === "boolean" ? (visa ? "Yes" : "No") : undefined,
    projects: candidate.projectsText,
    workStyle: preferences.work_style_preferences,
    jobType: preferences.job_type,
    companySizePref: preferences.company_size_preference,
    careerGoals: joined(
      [preferences.career_goals_short_term, preferences.career_goals_long_term],
      " | ",
    ),
  };

  // 0 is an answer (a fresher's years), so only absent and blank values go.
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  ) as Partial<typeof fields>;
}
