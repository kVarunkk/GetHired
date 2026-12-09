import { after } from "next/server";
import { tool } from "ai";
import { z } from "zod";
import { repeatedSuggestions, unsaidSkills, type ChecksSkills, type ChecksSuggestions } from "@/helpers/agent/unconfirmed-suggestions";
import { wrapInSandbox } from "@/helpers/ai/security";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { PHONE_ERROR, phoneSchema } from "@/helpers/phone/phone-schema";
import { completeApplicantOnboarding } from "@/helpers/user/complete-onboarding";
import { captureOnboardingEvent } from "@/helpers/user/onboarding-events";
import { reportError } from "@/helpers/posthog/report-error";
import { PostHogEvent } from "@/utils/types";
import { bonusOffered, ONBOARDING_BONUS_CREDITS, ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import {
  ALREADY_ONBOARDED_ERROR,
  confirmedDraftValues,
  loadOnboardingState,
  saveOnboardingDraft,
  storeResumeSuggestions,
} from "@/helpers/user/onboarding-draft";
import { COMPANY_SIZES, isSalaryRangeValid, JOB_TYPES } from "@/helpers/user/onboarding-profile";
import { AgentToolContext, uuidInput, withToolErrors } from "./shared";
import { phoneCountryInput, phoneInput, salaryCurrencyInput, PREFERRED_PLACES, YEARLY_SALARY } from "./profile";

const list = (max: number) =>
  z.array(z.string().trim().min(1).max(60)).min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();

/** The onboarding form's fields (REQ-020, OB-REQ-012), in camelCase for the model. */
export const onboardingInputFields = z
  .object({
    fullName: z.string().trim().min(1).max(100),
    desiredRoles: list(10),
    jobTypes: z.array(z.enum(JOB_TYPES)).min(1),
    salaryCurrency: salaryCurrencyInput,
    minSalary: z
      .number()
      .int()
      .min(0)
      .describe(`Minimum salary. ${YEARLY_SALARY}`),
    maxSalary: z.number().int().min(0).optional().describe(`Maximum salary. ${YEARLY_SALARY}`),
    preferredLocations: z.array(z.string().trim().min(1).max(100)).min(1).max(10).describe(PREFERRED_PLACES),
    experienceYears: z
      .number()
      .int()
      .min(0)
      .max(60)
      .describe("Whole years of experience, rounded to the nearest year: 6 months is 1, 2 months is 0."),
    topSkills: list(30),
    workStylePreferences: list(10)
      .optional()
      .describe("Optional. e.g. Remote, Hybrid, On-site, Startup Environment."),
    companySizePreference: z.enum(COMPANY_SIZES).optional(),
    linkedinUrl: z.string().trim().url().optional(),
    githubUrl: z.string().trim().url().optional(),
    industryPreferences: list(10).optional(),
    careerGoalsShortTerm: optionalText(500),
    careerGoalsLongTerm: optionalText(500),
    visaSponsorshipRequired: z.boolean().optional(),
    phone: phoneInput.optional(),
    phoneCountry: phoneCountryInput.optional(),
    resumeId: uuidInput("resume")
      .optional()
      .describe(
        "From requestResumeUpload or listResumes; omit to use the primary resume.",
      ),
  })
  .strict();

const salaryRange = (input: { minSalary?: number; maxSalary?: number }) =>
  input.minSalary === undefined || input.maxSalary === undefined || input.maxSalary >= input.minSalary;
const salaryRangeIssue = { message: "maxSalary must not be less than minSalary.", path: ["maxSalary"] };

const onboardingInput = onboardingInputFields.refine(salaryRange, salaryRangeIssue);

/** Any part of the same fields, for saving progress (OB-REQ-050). */
const progressInput = onboardingInputFields
  .partial()
  .refine((input) => Object.keys(input).length > 0, { message: "Provide at least one value to save." })
  .refine(salaryRange, salaryRangeIssue);

/** Input field → the draft and `user_info` column it saves. */
export const ONBOARDING_INPUT_COLUMNS = {
  fullName: "full_name",
  desiredRoles: "desired_roles",
  jobTypes: "job_type",
  salaryCurrency: "salary_currency",
  minSalary: "min_salary",
  maxSalary: "max_salary",
  preferredLocations: "preferred_locations",
  experienceYears: "experience_years",
  topSkills: "top_skills",
  workStylePreferences: "work_style_preferences",
  companySizePreference: "company_size_preference",
  linkedinUrl: "linkedin_url",
  githubUrl: "github_url",
  industryPreferences: "industry_preferences",
  careerGoalsShortTerm: "career_goals_short_term",
  careerGoalsLongTerm: "career_goals_long_term",
  visaSponsorshipRequired: "visa_sponsorship_required",
  phone: "phone",
  phoneCountry: "phone_country",
} as const satisfies Record<Exclude<keyof z.infer<typeof onboardingInputFields>, "resumeId">, string>;

const FIELDS_BY_COLUMN: Record<string, string> = Object.fromEntries(
  Object.entries(ONBOARDING_INPUT_COLUMNS).map(([field, column]) => [column, field]),
);

const fieldName = (column: string) => FIELDS_BY_COLUMN[column] ?? column;

/** The set input fields, under their column names. */
export function toProfileColumns(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(ONBOARDING_INPUT_COLUMNS)
      .filter(([field]) => input[field] !== undefined)
      .map(([field, column]) => [column, input[field]]),
  );
}

/** Stored values under the input's field names; other keys are left out. */
export function toInputFields(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([column]) => column in FIELDS_BY_COLUMN)
      .map(([column, value]) => [fieldName(column), value]),
  );
}

/**
 * What finishing saves, by column: the values given now over what the person
 * already confirmed and saved (in chat or in the form), so nothing entered
 * earlier is lost when the draft is cleared.
 */
export function finishingValues(
  given: Record<string, unknown>,
  row: { draft: unknown; suggested: string[] | null } | null,
): Record<string, unknown> {
  const saved = confirmedDraftValues(row?.draft, row?.suggested ?? []);
  // A saved country belongs to the saved number.
  if (given.phone !== undefined) delete saved.phone_country;
  const values: Record<string, unknown> = { ...saved, ...given };
  // A saved maximum below the new minimum is out of date.
  if (given.max_salary === undefined && !isSalaryRangeValid(values)) delete values.max_salary;
  return values;
}

const NOT_YET_SEEN =
  "Not saved: these repeat suggestions only just read from the resume, which the user hasn't seen. Show them all, then save the ones the user wants.";

const ALREADY_ONBOARDED = {
  error: "ALREADY_ONBOARDED",
  message: "The user is already onboarded. Use updateMyPreferences to change their profile.",
} as const;

/** What getOnboardingStatus answers once setup is done. */
export const ONBOARDED_STATUS = { onboarded: true, message: ALREADY_ONBOARDED.message } as const;

const draftError = (error: string) => (error === ALREADY_ONBOARDED_ERROR ? ALREADY_ONBOARDED : { error });

export function createOnboardingTools(ctx: AgentToolContext) {
  const { supabase } = ctx;

  /** What the user typed or picked on a question card in this chat. */
  const said = () => [ctx.userText, ctx.cardAnswers].filter(Boolean).join("\n");

  /** The input fields of a save that repeat an unconfirmed suggestion. */
  const unconfirmedIn = async (input: unknown) => {
    const patch = toProfileColumns((input ?? {}) as Record<string, unknown>);
    if (Object.keys(patch).length === 0) return [];
    try {
      const state = await loadOnboardingState({ supabase, userId: ctx.user.id });
      return repeatedSuggestions(patch, state, said()).map(fieldName);
    } catch (error) {
      reportError("[ONBOARDING_SUGGESTION_CHECK_FAILED]:", error instanceof Error ? error.name : "unknown");
      // Not knowing, ask.
      return Object.keys(patch).map(fieldName);
    }
  };

  /** The skills of a call that the user didn't type or pick in this chat. */
  const unsaidSkillsIn = (input: unknown) => {
    const skills = (input as { topSkills?: string[] } | undefined)?.topSkills;
    if (ctx.userText === undefined || !skills?.length) return [];
    return unsaidSkills(skills, `${ctx.userText}\n${ctx.cardAnswers ?? ""}`);
  };

  return {
    getOnboardingStatus: tool({
      description:
        "Where the user's onboarding stands: what's saved, which values are unconfirmed suggestions read from their resume, what's still missing, and how many bonus credits finishing adds. Call it before asking for any profile detail.",
      inputSchema: z.object({}).strict(),
      execute: () =>
        withToolErrors(ctx, "getOnboardingStatus", async () => {
          const state = await loadOnboardingState({ supabase, userId: ctx.user.id });
          if (state.progress.done) {
            return ONBOARDED_STATUS;
          }
          const unconfirmed = new Set(state.suggested);
          if (unconfirmed.has("phone")) unconfirmed.add("phone_country");
          const entries = Object.entries(state.values);
          const suggestions = toInputFields(Object.fromEntries(entries.filter(([key]) => unconfirmed.has(key))));
          return {
            onboarded: false as const,
            bonusCredits: bonusOffered(state.bonusEligible) ? ONBOARDING_BONUS_CREDITS : 0,
            resume: state.resume,
            saved: toInputFields(Object.fromEntries(entries.filter(([key]) => !unconfirmed.has(key)))),
            // Read from the resume, so it's data (OB-SEC-002).
            unconfirmedSuggestions: Object.keys(suggestions).length
              ? wrapInSandbox("resume_suggestions", JSON.stringify(suggestions))
              : null,
            resumeLocation: state.resumeLocation ? wrapInSandbox("resume_location", state.resumeLocation) : null,
            missing: [...(state.progress.resume ? [] : ["resume"]), ...state.progress.missing.map(fieldName)],
          };
        }),
    }),

    saveOnboardingProgress: Object.assign(tool({
      description:
        "Save onboarding answers the user gave or confirmed, before onboarding is finished. Send only those. It changes the saved draft, not the profile. Pass resumeId when they choose or upload a resume, to get suggestions from it.",
      inputSchema: progressInput,
      execute: ({ resumeId, ...input }) =>
        withToolErrors(ctx, "saveOnboardingProgress", async () => {
          let readNow = false;
          if (resumeId) {
            const stored = await storeResumeSuggestions(ctx.user, resumeId, ctx.surface);
            if (!stored.ok) return draftError(stored.error);
            readNow = stored.prefilled > 0;
          }
          const savedResume = resumeId ? ["resumeId"] : [];
          const patch = toProfileColumns(input);
          // Suggestions read by this very call couldn't be on an approval card.
          const state =
            readNow && ctx.surface === "agent" ? await loadOnboardingState({ supabase, userId: ctx.user.id }) : null;
          const held = state ? repeatedSuggestions(patch, state) : [];
          for (const column of held) delete patch[column];
          const needsConfirmation = held.length
            ? { needsConfirmation: held.map(fieldName), message: NOT_YET_SEEN }
            : {};
          if (Object.keys(patch).length === 0) {
            const { progress } = state ?? (await loadOnboardingState({ supabase, userId: ctx.user.id }));
            return { saved: savedResume, ...needsConfirmation, missing: progress.missing.map(fieldName) };
          }
          const result = await saveOnboardingDraft(ctx.user, patch, ctx.surface);
          if (!result.ok) return draftError(result.error);
          const refused = Object.entries(result.errors);
          return {
            saved: [
              ...savedResume,
              ...Object.keys(patch).filter((column) => !(column in result.errors)).map(fieldName),
            ],
            ...(refused.length
              ? { notSaved: Object.fromEntries(refused.map(([column, why]) => [fieldName(column), why])) }
              : {}),
            ...needsConfirmation,
            missing: result.progress.missing.map(fieldName),
          };
        }),
    }), { unconfirmedIn } satisfies ChecksSuggestions),

    completeOnboarding: Object.assign(tool({
      description:
        "Finish the user's onboarding with their profile and resume, the same as the /get-started form. Only for users whose profile shows onboarding isn't complete; gather the required fields first. The user must approve.",
      inputSchema: onboardingInput,
      execute: ({ resumeId, ...input }) =>
        withToolErrors(ctx, "completeOnboarding", async () => {
          const { data: profile, error: profileError } = await supabase
            .from("user_info")
            .select("filled")
            .eq("user_id", ctx.user.id)
            .maybeSingle();
          if (profileError) throw profileError;
          if (profile?.filled) return ALREADY_ONBOARDED;

          // With the flag on, the start is reported when progress is first saved.
          if (!ONBOARDING_V2_ENABLED) {
            after(() =>
              captureOnboardingEvent(PostHogEvent.OnboardingStarted, ctx.user.id, { surface: ctx.surface }),
            );
          }

          const resumes = supabase
            .from("resumes")
            .select("id, name, content, parsing_failed")
            .eq("user_id", ctx.user.id);
          const { data: resume, error: resumeError } = await (
            resumeId
              ? resumes.eq("id", resumeId)
              : resumes.eq("is_primary", true)
          ).maybeSingle();
          if (resumeError) throw resumeError;
          if (!resume) {
            return {
              error: "NO_RESUME",
              message:
                "Onboarding needs a resume. Ask the user to upload one with requestResumeUpload, then pass its resumeId.",
            };
          }
          if (resume.parsing_failed) {
            return {
              error:
                "This resume couldn't be read. Ask the user to upload it again.",
            };
          }
          if (!resume.content) {
            return {
              error:
                "This resume is still being processed. Try again in a minute.",
            };
          }

          const { data: row, error: rowError } = await supabase
            .from("applicant_onboarding")
            .select("draft, suggested")
            .eq("user_id", ctx.user.id)
            .maybeSingle();
          if (rowError) throw rowError;

          // Canonical names, as the location picker would save (REQ-023).
          const preferredLocations = await canonicalizeLocations(
            input.preferredLocations,
          );

          const result = await completeApplicantOnboarding(
            ctx.user,
            { ...finishingValues(toProfileColumns(input), row), preferred_locations: preferredLocations },
            // The agent's upload already parsed (and charged for) the resume.
            { resumeId: resume.id, shouldParse: false, surface: ctx.surface },
          );
          if (!result.ok) return { error: result.error };

          return {
            onboarded: true,
            resume: { id: resume.id, name: resume.name },
            preferredLocations,
            creditsAwarded: result.creditsAwarded,
            // An unusable number never blocks finishing (OB-REQ-016).
            ...(input.phone && !phoneSchema.safeParse(input.phone).success ? { phoneNotSaved: PHONE_ERROR } : {}),
          };
        }),
    }), { unsaidSkillsIn } satisfies ChecksSkills),
  };
}
