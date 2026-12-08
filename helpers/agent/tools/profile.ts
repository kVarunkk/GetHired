import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { tool } from "ai";
import { z } from "zod";
import { currencyCodeSchema } from "@/helpers/currency/currencies";
import { PHONE_ERROR } from "@/helpers/phone/phone-schema";
import { contactChange, saveApplicantContact } from "@/helpers/user/applicant-contact";
import { getProfile } from "@/helpers/user/get-profile";
import { loadProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import { PROFILE_UPDATE_LABELS, type ProfileUpdatesOutput } from "@/helpers/user/profile-updates";
import { TablesUpdate } from "@/utils/types/database.types";
import { profileRefreshMessage, refreshProfileAfterChange } from "@/helpers/user/queue-profile-refresh";
import { profileUpdateNote } from "./profile-update-note";
import { AgentToolContext, uuidInput, withToolErrors } from "./shared";

/** A salary currency for the model: an ISO 4217 code, stored as the code. */
export const salaryCurrencyInput = currencyCodeSchema.describe(
  "ISO 4217 currency code of the salary, e.g. INR, USD, EUR, GBP, CAD, AUD, SGD, AED.",
);

/** Salaries are stored per year; the system prompt says how to convert. */
export const PREFERRED_PLACES =
  'Cities as "City, State, Country" ("Portland, Maine, United States") when the user said or picked which one; keep a picked value exactly. If a city name fits several places and they did not say which, ask with a locations question. Countries and "Remote" are plain names.';

export const YEARLY_SALARY =
  "Yearly salary as a plain integer. Convert a monthly or hourly amount to yearly first.";

/** The optional phone number (OB-REQ-015). Checked when it's saved. */
export const phoneInput = z
  .string()
  .trim()
  .max(40)
  .describe("The user's phone number with its country code, e.g. +91 98765 43210. Never guess the country code.");
export const phoneCountryInput = z
  .string()
  .trim()
  .length(2)
  .describe("The number's ISO 3166-1 alpha-2 country, e.g. IN, when the user picked it.");

const keywordList = (max: number) => z.array(z.string().min(1).max(60)).min(1).max(max);

const preferencesInput = z
  .object({
    desiredRoles: keywordList(10).optional(),
    preferredLocations: z.array(z.string().trim().min(1).max(100)).min(1).max(10).optional().describe(PREFERRED_PLACES),
    minSalary: z.number().int().min(0).optional().describe(YEARLY_SALARY),
    maxSalary: z.number().int().min(0).optional().describe(YEARLY_SALARY),
    salaryCurrency: salaryCurrencyInput.optional(),
    jobTypes: z.array(z.enum(["Fulltime", "Contract", "Intern"])).min(1).optional(),
    visaSponsorshipRequired: z.boolean().optional(),
    topSkills: keywordList(30).optional(),
    workStylePreferences: keywordList(10)
      .optional()
      .describe("e.g. Remote, Hybrid, On-site, Startup Environment, Fast-paced."),
    phone: phoneInput
      .optional()
      .describe(
        "A new phone number with its country code, e.g. +91 98765 43210, or an empty string to remove the saved one. Never guess the country code.",
      ),
    phoneCountry: phoneCountryInput.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, {
    message: "Provide at least one preference to update.",
  })
  .refine(
    (input) =>
      input.minSalary === undefined ||
      input.maxSalary === undefined ||
      input.minSalary <= input.maxSalary,
    { message: "minSalary must not exceed maxSalary." },
  );

type Preferences = z.infer<typeof preferencesInput>;
/** The preferences saved on `user_info`; the phone is kept apart (OB-REQ-014). */
type ProfilePreference = Exclude<keyof Preferences, "phone" | "phoneCountry">;

export const PREFERENCE_COLUMNS = {
  desiredRoles: "desired_roles",
  preferredLocations: "preferred_locations",
  minSalary: "min_salary",
  maxSalary: "max_salary",
  salaryCurrency: "salary_currency",
  jobTypes: "job_type",
  visaSponsorshipRequired: "visa_sponsorship_required",
  topSkills: "top_skills",
  workStylePreferences: "work_style_preferences",
} as const satisfies Record<ProfilePreference, string>;

/**
 * What the model reads after the card: only what was applied or kept
 * (OB-REQ-110). Runs on stored history, so another shape must not throw.
 */
function profileUpdatesResultForModel(output: unknown) {
  const { status, applied } = (output ?? {}) as Partial<ProfileUpdatesOutput>;
  if (status === "kept") {
    return "The user kept their profile as it was. Nothing on the profile changed, so don't say it did, and don't ask again.";
  }
  if (status !== "applied" || !applied?.length) {
    return "The card didn't report a result, so don't say anything changed.";
  }
  const names = applied.map((field) => PROFILE_UPDATE_LABELS[field] ?? field).join(", ");
  return `The user updated these on their profile from the resume: ${names}. Report only this. They saw the values on the card.`;
}

export function createProfileTools(ctx: AgentToolContext) {
  return {
    getMyProfile: tool({
      description:
        "Get the user's name, AI credit balance, onboarding status, weekly activity and three most recent applications.",
      inputSchema: z.object({}),
      execute: () =>
        withToolErrors(ctx, "getMyProfile", async () => {
          const profile = await getProfile(ctx.supabase, ctx.user);
          const offer = await loadProfileUpdateOffer(ctx.user);
          return offer ? { ...profile, profileUpdate: profileUpdateNote(offer, ctx.surface, "profile") } : profile;
        }),
    }),

    reviewProfileUpdates: tool({
      description:
        "Show the user a card with what their new main resume says differently from their profile, so they can choose what to update. Call it only with the offerId from a result's profileUpdate. The user's click applies the changes, so never apply them yourself. Free.",
      inputSchema: z.object({ offerId: uuidInput("profile update") }),
      toModelOutput: ({ output }) => ({ type: "text", value: profileUpdatesResultForModel(output) }),
    }),

    updateMyPreferences: tool({
      description:
        "Update the user's job preferences on their profile (roles, locations, salary, job types, visa, skills, work style) or their phone number. Personalised matches are refreshed afterwards. The user must approve. Send only the fields that change.",
      inputSchema: preferencesInput,
      execute: ({ phone, phoneCountry, ...input }) =>
        withToolErrors(ctx, "updateMyPreferences", async () => {
          const contact = contactChange({ phone, phone_country: phoneCountry });
          // Asked for, so a number that can't be saved is reported, and nothing changes.
          if (phone && !contact) return { error: PHONE_ERROR };
          const phoneUpdated = contact ? ["phone"] : [];

          // Save canonical names ("Bangalore" -> "Bengaluru"), as the location picker does.
          const preferredLocations = input.preferredLocations
            ? await canonicalizeLocations(input.preferredLocations)
            : undefined;
          const preferences = preferredLocations ? { ...input, preferredLocations } : input;

          const fields = Object.keys(preferences) as ProfilePreference[];
          if (fields.length === 0) {
            if (!contact) return { error: "Nothing to update." };
            await saveApplicantContact(ctx.user.id, contact);
            return { updated: phoneUpdated };
          }
          const update = Object.fromEntries(
            fields.map((field) => [PREFERENCE_COLUMNS[field], preferences[field]]),
          ) as TablesUpdate<"user_info">;

          const { data, error } = await ctx.supabase
            .from("user_info")
            .update(update)
            .eq("user_id", ctx.user.id)
            .select("user_id");
          if (error) throw error;
          if (!data || data.length === 0) {
            return {
              error: "Profile not found. Ask the user to complete onboarding at /get-started.",
            };
          }
          await saveApplicantContact(ctx.user.id, contact);

          // Every field here feeds the embedding and the matches.
          const matches = profileRefreshMessage(await refreshProfileAfterChange(ctx.user.id));
          const updated = [...fields, ...phoneUpdated];

          return preferredLocations
            ? { updated, preferredLocations, matches }
            : { updated, matches };
        }),
    }),
  };
}
