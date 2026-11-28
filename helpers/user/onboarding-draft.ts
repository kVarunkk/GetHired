import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { matchResumeLocation } from "@/helpers/locations/match-resume-location";
import { parsePhone, phoneCountrySchema, phoneSchema } from "@/helpers/phone/phone-schema";
import { ResumeContactSchema, ResumeContentSchema } from "@/helpers/resume/resume-schema";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { PostHogEvent } from "@/utils/types";
import type { Database, Json } from "@/utils/types/database.types";
import { ONBOARDING_FREE_PARSES } from "./onboarding-config";
import { captureOnboardingEvent, type OnboardingSurface } from "./onboarding-events";
import { profileDraftFromResume, type ResumeSuggestions } from "./onboarding-prefill";
import { INVALID_RESUME_ERROR, isReadableResume, RESUME_NOT_FOUND_ERROR } from "./onboarding-resume";
import { isSalaryRangeValid, onboardingProfileFields, SALARY_RANGE_MESSAGE } from "./onboarding-profile";
import {
  hasValue,
  mergeOnboardingValues,
  onboardingProgress,
  type OnboardingProgress,
  type OnboardingStep,
} from "./onboarding-progress";

// Saved onboarding progress, shared by the form, the agent and MCP
// (OB-REQ-030 to OB-REQ-032). This is the only writer of
// `applicant_onboarding.draft`: always with the service role, for a user id
// that came from the session or tool context.

type Values = Record<string, unknown>;

/** The profile columns, plus the phone number (OB-REQ-017). */
const DRAFT_KEYS = new Set([...Object.keys(onboardingProfileFields.shape), "phone", "phone_country"]);
/** The resume's own location: offered as a suggestion, never a profile value (OB-REQ-021). */
const RESUME_LOCATION_KEY = "_resume_location";
const DRAFT_MAX_CHARS = 20_000;
const WRITE_ATTEMPTS = 3;

const USER_INFO_COLUMNS =
  "filled, full_name, desired_roles, job_type, salary_currency, min_salary, max_salary, preferred_locations, experience_years, top_skills, work_style_preferences, company_size_preference, linkedin_url, github_url, industry_preferences, career_goals_short_term, career_goals_long_term, visa_sponsorship_required";

const NO_PROFILE_ERROR = "Profile not found.";
export const ALREADY_ONBOARDED_ERROR = "You've already finished onboarding. Edit your profile instead.";
const TOO_LONG_ERROR = "That's too much text to save.";
const CONFLICT_ERROR = "Your progress changed while saving. Please try again.";

async function loadRows(client: SupabaseClient<Database>, userId: string) {
  const [userInfo, row, contact, resumes] = await Promise.all([
    client.from("user_info").select(USER_INFO_COLUMNS).eq("user_id", userId).maybeSingle(),
    client
      .from("applicant_onboarding")
      .select("draft, suggested, resume_id, bonus_eligible, bonus_granted_at, completed_at, free_parses_used, updated_at")
      .eq("user_id", userId)
      .maybeSingle(),
    client.from("applicant_contacts").select("phone, phone_country").eq("user_id", userId).maybeSingle(),
    // Readable resumes only.
    client
      .from("resumes")
      .select("id, name, is_primary")
      .eq("user_id", userId)
      .eq("parsing_failed", false)
      .not("content", "is", null),
  ]);
  const failed = userInfo.error ?? row.error ?? contact.error ?? resumes.error;
  if (failed) throw failed;
  return { userInfo: userInfo.data, row: row.data, contact: contact.data, resumes: resumes.data ?? [] };
}

type Rows = Awaited<ReturnType<typeof loadRows>>;

const draftOf = (rows: Rows): Values => {
  const draft = rows.row?.draft;
  return draft && typeof draft === "object" && !Array.isArray(draft) ? (draft as Values) : {};
};

/** What's stored outside the draft: the profile columns and the saved phone. */
const savedValues = (rows: Rows): Values => ({ ...rows.userInfo, ...rows.contact });

const progressOf = (rows: Rows, draft: Values, suggested: readonly string[]) =>
  onboardingProgress({
    userInfo: savedValues(rows),
    draft,
    suggested,
    hasResume: rows.resumes.length > 0,
  });

export type OnboardingState = {
  /** The draft laid over what's already saved, phone included. */
  values: Values;
  draft: Values;
  /** Draft keys still holding an unconfirmed resume suggestion. */
  suggested: string[];
  /** A listed city or country found in the resume's own location. */
  resumeLocation: string | null;
  /** The resume onboarding uses: the one picked, else the primary one. */
  resume: { id: string; name: string | null } | null;
  progress: OnboardingProgress;
  /** Whether finishing can still add the bonus credits. */
  bonusEligible: boolean;
  /** Whether the next resume upload costs nothing (OB-REQ-006). */
  freeParseAvailable: boolean;
};

/**
 * Where someone's onboarding stands (OB-REQ-032). `client` may be the user's
 * own: each of these rows is theirs to read.
 */
export async function loadOnboardingState({
  supabase,
  userId,
}: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<OnboardingState> {
  const rows = await loadRows(supabase, userId);
  const stored = draftOf(rows);
  const { [RESUME_LOCATION_KEY]: location, ...draft } = stored;
  const suggested = rows.row?.suggested ?? [];
  const primary = rows.resumes.find((r) => r.is_primary);
  // Once onboarded the primary resume is the current one: an older pick mustn't
  // come back when the profile is saved.
  const picked = rows.userInfo?.filled ? undefined : rows.resumes.find((r) => r.id === rows.row?.resume_id);
  const resume = picked ?? primary ?? rows.resumes[0] ?? null;
  return {
    values: mergeOnboardingValues(savedValues(rows), draft),
    draft,
    suggested,
    // Matched on read, so drafts holding a raw address are covered (OB-REQ-123).
    resumeLocation: typeof location === "string" ? await matchResumeLocation(location) : null,
    resume: resume ? { id: resume.id, name: resume.name } : null,
    progress: progressOf(rows, draft, suggested),
    // No row yet means nothing has been granted.
    bonusEligible: rows.row ? rows.row.bonus_eligible && !rows.row.bonus_granted_at : !rows.userInfo?.filled,
    // The same checks as claim_free_onboarding_parse, so "free" is never promised and then charged.
    freeParseAvailable:
      !rows.userInfo?.filled &&
      (!rows.row ||
        (rows.row.bonus_eligible && !rows.row.completed_at && rows.row.free_parses_used < ONBOARDING_FREE_PARSES)),
  };
}

type NextRow = { draft: Values; suggested: string[]; resume_id?: string };

type WriteResult =
  | { ok: true; before: Rows; next: NextRow; created: boolean }
  | { ok: false; error: string };

/**
 * Whether anything had been saved. The row alone doesn't say: a free parse and
 * the reminder email create it first.
 */
const hasStarted = (rows: Rows) =>
  Boolean(rows.row && (rows.row.resume_id || rows.row.completed_at || Object.keys(draftOf(rows)).length > 0));

/**
 * Reads, builds and writes the onboarding row. A write only applies to the
 * version it read, so two surfaces saving at once don't lose each other's
 * fields: the loser reads again. Refused once the user is onboarded.
 */
async function writeRow(userId: string, build: (rows: Rows) => NextRow | { error: string }): Promise<WriteResult> {
  const service = createServiceRoleClient();
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const rows = await loadRows(service, userId);
    if (!rows.userInfo) return { ok: false, error: NO_PROFILE_ERROR };
    if (rows.userInfo.filled) return { ok: false, error: ALREADY_ONBOARDED_ERROR };

    const next = build(rows);
    if ("error" in next) return { ok: false, error: next.error };
    const columns = { ...next, draft: next.draft as unknown as Json, updated_at: new Date().toISOString() };

    const { data, error } = rows.row
      ? await service
          .from("applicant_onboarding")
          .update(columns)
          .eq("user_id", userId)
          .eq("updated_at", rows.row.updated_at)
          .select("user_id")
      : await service
          .from("applicant_onboarding")
          .upsert({ user_id: userId, ...columns }, { onConflict: "user_id", ignoreDuplicates: true })
          .select("user_id");
    if (error) throw error;
    if (data?.length) return { ok: true, before: rows, next, created: !hasStarted(rows) };
  }
  return { ok: false, error: CONFLICT_ERROR };
}

/** The resume's location is returned on its own, never as part of the draft. */
function withoutLocation(draft: Values): Values {
  const rest = { ...draft };
  delete rest[RESUME_LOCATION_KEY];
  return rest;
}

/** Sent empty clears the field. */
const isCleared = (value: unknown) => value === null || !hasValue(value);

function schemaFor(key: string) {
  if (key === "phone") return phoneSchema;
  if (key === "phone_country") return phoneCountrySchema;
  return onboardingProfileFields.shape[key as keyof typeof onboardingProfileFields.shape];
}

/** A patch's valid values, cleared fields and refused fields. Unknown keys are dropped. */
function readPatch(patch: Values) {
  const set: Values = {};
  const cleared: string[] = [];
  const errors: Record<string, string> = {};
  for (const [key, raw] of Object.entries(patch)) {
    if (!DRAFT_KEYS.has(key) || raw === undefined) continue;
    if (isCleared(raw)) {
      cleared.push(key);
      continue;
    }
    const parsed = schemaFor(key).safeParse(raw);
    if (!parsed.success) errors[key] = parsed.error.issues[0]?.message ?? "Invalid value.";
    else if (isCleared(parsed.data)) cleared.push(key);
    else set[key] = parsed.data;
  }
  return { set, cleared, errors };
}

export type SaveDraftResult =
  | {
      ok: true;
      draft: Values;
      suggested: string[];
      /** Fields that weren't saved, and why. The rest were. */
      errors: Record<string, string>;
      progress: OnboardingProgress;
    }
  | { ok: false; error: string };

/**
 * Saves part of the profile (OB-REQ-031): the valid fields of `patch` are
 * merged into the draft (an empty value clears one) and count as confirmed.
 * `user` must come from the session or tool context. `step` marks the form's
 * Next, which is reported as progress. Database errors are thrown.
 */
export async function saveOnboardingDraft(
  user: { id: string },
  patch: unknown,
  surface: OnboardingSurface,
  { step }: { step?: OnboardingStep } = {},
): Promise<SaveDraftResult> {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { ok: false, error: "Nothing to save." };
  const { set, cleared, errors: refused } = readPatch(patch as Values);
  // Canonical names, as the location picker saves them.
  if (set.preferred_locations) {
    set.preferred_locations = await canonicalizeLocations(set.preferred_locations as string[]);
  }

  let errors = refused;
  const written = await writeRow(user.id, (rows) => {
    errors = { ...refused };
    const stored = draftOf(rows);
    const accepted = { ...set };
    const merged = () => {
      const next: Values = { ...stored, ...accepted };
      for (const key of cleared) delete next[key];
      return next;
    };
    // The salaries are checked together: the one being saved is the one refused.
    if (!isSalaryRangeValid(merged())) {
      const key = "max_salary" in accepted ? "max_salary" : "min_salary";
      if (key in accepted) {
        delete accepted[key];
        errors[key] =
          key === "max_salary" ? SALARY_RANGE_MESSAGE : "must not be more than max_salary";
      }
    }
    const draft = merged();
    if (JSON.stringify(draft).length > DRAFT_MAX_CHARS) return { error: TOO_LONG_ERROR };
    const confirmed = new Set([...Object.keys(accepted), ...cleared]);
    return { draft, suggested: (rows.row?.suggested ?? []).filter((key) => !confirmed.has(key)) };
  });
  if (!written.ok) return written;

  const { before, next, created } = written;
  const progress = progressOf(before, next.draft, next.suggested);
  const missingBefore = progressOf(before, draftOf(before), before.row?.suggested ?? []).missing.length;
  if (created) {
    after(() => captureOnboardingEvent(PostHogEvent.OnboardingStarted, user.id, { surface }));
  }
  // Not on every automatic save (OB-REQ-090).
  if (surface !== "form" || step || progress.missing.length !== missingBefore) {
    after(() =>
      captureOnboardingEvent(PostHogEvent.OnboardingProgressSaved, user.id, {
        surface,
        step: step ?? progress.step,
        missing_count: progress.missing.length,
      }),
    );
  }

  return { ok: true, draft: withoutLocation(next.draft), suggested: next.suggested, errors, progress };
}

/** A resume number as the draft holds it: split and clean when it has a dial code. */
function suggestedPhone(raw: string): Values {
  const full = phoneSchema.safeParse(raw);
  const { country } = parsePhone(raw);
  return full.success && country ? { phone: full.data, phone_country: country } : { phone: raw };
}

/** A stored draft without its unconfirmed suggestions: only what the person confirmed. */
export function confirmedDraftValues(draft: unknown, suggested: readonly string[]): Values {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) return {};
  const values = { ...(draft as Values) };
  for (const key of suggested) delete values[key];
  if (suggested.includes("phone")) delete values.phone_country;
  delete values[RESUME_LOCATION_KEY];
  return values;
}

const confirmedDraft = (rows: Rows) => confirmedDraftValues(rows.row?.draft, rows.row?.suggested ?? []);

export type StoreSuggestionsResult = { ok: true; prefilled: number } | { ok: false; error: string };

/**
 * Remembers the resume onboarding uses and fills the draft's empty fields from
 * it, marked as suggestions (OB-REQ-022, OB-REQ-023). An earlier resume's
 * unconfirmed suggestions are replaced. The same resume isn't read twice
 * unless `force` is set, for a file that was just uploaded or replaced.
 * `user` must come from the session or tool context.
 */
export async function storeResumeSuggestions(
  user: { id: string },
  resumeId: string,
  surface: OnboardingSurface,
  { force = false }: { force?: boolean } = {},
): Promise<StoreSuggestionsResult> {
  const service = createServiceRoleClient();
  const current = await loadRows(service, user.id);
  if (!current.userInfo) return { ok: false, error: NO_PROFILE_ERROR };
  if (current.userInfo.filled) return { ok: false, error: ALREADY_ONBOARDED_ERROR };
  if (!force && current.row?.resume_id === resumeId) return { ok: true, prefilled: 0 };

  // SEC-010: only the user's own resume.
  const { data: resume, error } = await service
    .from("resumes")
    .select("content, contact, parsing_failed")
    .eq("id", resumeId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!resume) return { ok: false, error: RESUME_NOT_FOUND_ERROR };
  if (!isReadableResume(resume)) return { ok: false, error: INVALID_RESUME_ERROR };

  const content = ResumeContentSchema.safeParse(resume.content);
  const contact = ResumeContactSchema.safeParse(resume.contact);
  const suggestions: ResumeSuggestions = await profileDraftFromResume(
    content.success ? content.data : null,
    contact.success ? contact.data : null,
  );

  let prefilled = 0;
  const written = await writeRow(user.id, (rows) => {
    const kept = confirmedDraft(rows);
    // What the person typed or already has wins.
    const existing = mergeOnboardingValues(savedValues(rows), kept);
    const fill = Object.entries(suggestions.fields).filter(([key]) => !hasValue(existing[key]));
    prefilled = fill.length;
    const draft: Values = { ...kept };
    for (const [key, value] of fill) {
      Object.assign(draft, key === "phone" ? suggestedPhone(value as string) : { [key]: value });
    }
    if (suggestions.location) draft[RESUME_LOCATION_KEY] = suggestions.location;
    return { draft, suggested: fill.map(([key]) => key), resume_id: resumeId };
  });
  if (!written.ok) return written;

  if (written.created) {
    after(() => captureOnboardingEvent(PostHogEvent.OnboardingStarted, user.id, { surface }));
  }
  return { ok: true, prefilled };
}
