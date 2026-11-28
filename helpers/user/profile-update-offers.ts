import "server-only";
import { after } from "next/server";
import { isUuid } from "@/helpers/agent/auth";
import { parsePhone } from "@/helpers/phone/phone-schema";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { reportError } from "@/helpers/posthog/report-error";
import { ResumeContactSchema, ResumeContentSchema } from "@/helpers/resume/resume-schema";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { PostHogEvent } from "@/utils/types";
import type { Json, TablesUpdate } from "@/utils/types/database.types";
import { contactChange, saveApplicantContact } from "./applicant-contact";
import { PROFILE_UPDATE_OFFERS_ENABLED } from "./onboarding-config";
import { profileDraftFromResume, type ResumeSuggestionFields } from "./onboarding-prefill";
import {
  profileChanges,
  selectedChanges,
  type ComparableProfile,
  type ProfileChange,
  type ProfileUpdateField,
  type ProfileUpdateOffer,
  type ProfileUpdateSelection,
} from "./profile-updates";
import { refreshProfileAfterChange, type ProfileRefreshOutcome } from "./queue-profile-refresh";

// Asking an onboarded applicant to update their profile from a new main resume
// (plan/onboarding/feature-onboarding-completion-spec.md §3A). The only reader
// and writer of `profile_update_offers`, always with the service role, for a
// user id that came from the session or tool context. A row caches what one
// resume revision says; the differences are worked out on every read. Only the
// main resume's current revision is ever shown, so older rows stay as cache.

export type ProfileUpdateSurface = "resumes" | "form" | "agent" | "mcp";

const GONE_ERROR = "That profile update isn't available any more.";
const ANSWERED_ERROR = "That profile update was already answered.";
const CHANGED_ERROR = "Your main resume changed since this was suggested.";
const NOTHING_ERROR = "Pick at least one change.";
const FAILED_ERROR = "Couldn't update your profile. Please try again.";

type Service = ReturnType<typeof createServiceRoleClient>;

const OFFER_COLUMNS = "id, resume_id, resume_revision, extracted, status";

/** The profile as it is now, or null when the user isn't onboarded. */
async function readProfile(service: Service, userId: string): Promise<ComparableProfile | null> {
  const [userInfo, contact] = await Promise.all([
    service
      .from("user_info")
      .select("filled, full_name, experience_years, top_skills, linkedin_url, github_url")
      .eq("user_id", userId)
      .maybeSingle(),
    service.from("applicant_contacts").select("phone").eq("user_id", userId).maybeSingle(),
  ]);
  const failed = userInfo.error ?? contact.error;
  if (failed) throw failed;
  return userInfo.data?.filled ? { ...userInfo.data, phone: contact.data?.phone ?? null } : null;
}

async function readMainResume(service: Service, userId: string) {
  const { data, error } = await service
    .from("resumes")
    .select("id, name, revision")
    .eq("user_id", userId)
    .eq("is_primary", true)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function readResumeRow(service: Service, userId: string, resumeId: string) {
  const { data, error } = await service
    .from("resumes")
    .select("id, name, revision, content, contact")
    .eq("id", resumeId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function readOfferOf(service: Service, userId: string, resume: { id: string; revision: number }) {
  const { data, error } = await service
    .from("profile_update_offers")
    .select(OFFER_COLUMNS)
    .eq("user_id", userId)
    .eq("resume_id", resume.id)
    .eq("resume_revision", resume.revision)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function readOfferById(service: Service, userId: string, offerId: string) {
  const { data, error } = await service
    .from("profile_update_offers")
    .select(OFFER_COLUMNS)
    .eq("id", offerId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

type OfferRow = NonNullable<Awaited<ReturnType<typeof readOfferOf>>>;

const changesOf = (row: OfferRow, profile: ComparableProfile) =>
  profileChanges((row.extracted ?? {}) as ResumeSuggestionFields, profile);

/** A pending row with something to ask, else null. */
function openOffer(
  row: OfferRow | null,
  resume: { id: string; name: string | null },
  profile: ComparableProfile,
): ProfileUpdateOffer | null {
  if (!row || row.status !== "pending") return null;
  const changes = changesOf(row, profile);
  return changes.length ? { offerId: row.id, resumeId: resume.id, resumeName: resume.name, changes } : null;
}

type EventProperties = { surface: ProfileUpdateSurface; change_count?: number; applied_count?: number };

/** Counts and the surface only (OB-REQ-114). */
function capture(
  event:
    | PostHogEvent.ProfileUpdateOffered
    | PostHogEvent.ProfileUpdateApplied
    | PostHogEvent.ProfileUpdateDismissed,
  userId: string,
  properties: EventProperties,
) {
  after(() => eventCaptureServer({ event, distinctId: userId, properties }));
}

/**
 * Reads a resume's suggestions, once per revision, and returns what there is
 * to ask about it (OB-REQ-100, OB-REQ-104). Free to the user. Never throws:
 * the resume change it follows has already happened (OB-REQ-101). `user` must
 * come from the session or tool context.
 */
export async function prepareProfileUpdateOffer(
  user: { id: string },
  resumeId: string,
  surface: ProfileUpdateSurface,
): Promise<ProfileUpdateOffer | null> {
  if (!PROFILE_UPDATE_OFFERS_ENABLED) return null;
  try {
    const service = createServiceRoleClient();
    const profile = await readProfile(service, user.id);
    if (!profile) return null;
    const resume = await readResumeRow(service, user.id, resumeId);
    if (!resume) return null;

    const cached = await readOfferOf(service, user.id, resume);
    if (cached) return openOffer(cached, resume, profile);

    const content = ResumeContentSchema.safeParse(resume.content);
    const contact = ResumeContactSchema.safeParse(resume.contact);
    const suggestions = await profileDraftFromResume(
      content.success ? content.data : null,
      contact.success ? contact.data : null,
    );
    // Caching a partial reading would mean never offering the rest.
    if (suggestions.incomplete) return null;

    const { data, error } = await service
      .from("profile_update_offers")
      .upsert(
        {
          user_id: user.id,
          resume_id: resume.id,
          resume_revision: resume.revision,
          extracted: suggestions.fields as Json,
        },
        { onConflict: "resume_id,resume_revision", ignoreDuplicates: true },
      )
      .select(OFFER_COLUMNS);
    if (error) throw error;
    const inserted = data?.[0];
    if (!inserted) return openOffer(await readOfferOf(service, user.id, resume), resume, profile);

    const offer = openOffer(inserted, resume, profile);
    if (offer) {
      capture(PostHogEvent.ProfileUpdateOffered, user.id, { surface, change_count: offer.changes.length });
    }
    return offer;
  } catch (error) {
    // The message can't quote the resume: only database errors reach here.
    reportError("[PROFILE_UPDATE_PREPARE_FAILED]:", error);
    return null;
  }
}

/**
 * The one reader (OB-REQ-107): the open question about the main resume, its
 * differences worked out against the profile as it is now. No model call.
 * Never throws.
 */
export async function loadProfileUpdateOffer(user: { id: string }): Promise<ProfileUpdateOffer | null> {
  if (!PROFILE_UPDATE_OFFERS_ENABLED) return null;
  try {
    const service = createServiceRoleClient();
    const profile = await readProfile(service, user.id);
    if (!profile) return null;
    const resume = await readMainResume(service, user.id);
    if (!resume) return null;
    return openOffer(await readOfferOf(service, user.id, resume), resume, profile);
  } catch (error) {
    reportError("[PROFILE_UPDATE_LOAD_FAILED]:", error);
    return null;
  }
}

/** Moves a pending offer on. False when it wasn't pending any more. */
async function answer(service: Service, userId: string, offerId: string, status: "applied" | "dismissed") {
  const { data, error } = await service
    .from("profile_update_offers")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", offerId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

async function reopen(service: Service, userId: string, offerId: string) {
  const { error } = await service
    .from("profile_update_offers")
    .update({ status: "pending", updated_at: new Date().toISOString() })
    .eq("id", offerId)
    .eq("user_id", userId);
  if (error) reportError("[PROFILE_UPDATE_REOPEN_FAILED]:", error);
}

/** Writes the taken changes. Values come from the changes, never from the caller. */
async function write(service: Service, userId: string, taken: ProfileChange[], profile: ComparableProfile) {
  const columns: Record<string, unknown> = {};
  let phone: string | null = null;
  for (const change of taken) {
    if (change.field === "top_skills") columns.top_skills = [...(profile.top_skills ?? []), ...change.added];
    else if (change.field === "phone") phone = String(change.to);
    else columns[change.field] = change.to;
  }
  const profileChanged = Object.keys(columns).length > 0;
  if (profileChanged) {
    const { error } = await service
      .from("user_info")
      .update(columns as TablesUpdate<"user_info">)
      .eq("user_id", userId);
    if (error) throw error;
  }
  if (phone) {
    await saveApplicantContact(userId, contactChange({ phone, phone_country: parsePhone(phone).country }));
  }
  return profileChanged;
}

export type ApplyProfileUpdatesResult =
  | { ok: true; applied: ProfileUpdateField[]; refresh: ProfileRefreshOutcome | "unchanged" }
  | { ok: false; error: string };

/**
 * The one writer (OB-REQ-107). `selection` names fields and new skills; the
 * values come from the stored offer. Applied once, and only while its resume
 * is still the main one. `user` must come from the session or tool context.
 */
export async function applyProfileUpdates(
  user: { id: string },
  offerId: string,
  selection: ProfileUpdateSelection,
  surface: ProfileUpdateSurface,
): Promise<ApplyProfileUpdatesResult> {
  if (!PROFILE_UPDATE_OFFERS_ENABLED || !isUuid(offerId)) return { ok: false, error: GONE_ERROR };
  try {
    const service = createServiceRoleClient();
    const row = await readOfferById(service, user.id, offerId);
    if (!row) return { ok: false, error: GONE_ERROR };
    if (row.status !== "pending") return { ok: false, error: ANSWERED_ERROR };
    const main = await readMainResume(service, user.id);
    if (main?.id !== row.resume_id || main.revision !== row.resume_revision) {
      return { ok: false, error: CHANGED_ERROR };
    }
    const profile = await readProfile(service, user.id);
    if (!profile) return { ok: false, error: GONE_ERROR };

    const changes = changesOf(row, profile);
    const taken = selectedChanges(changes, selection);
    if (!taken.length) return { ok: false, error: NOTHING_ERROR };
    if (!(await answer(service, user.id, row.id, "applied"))) return { ok: false, error: ANSWERED_ERROR };

    let profileChanged: boolean;
    try {
      profileChanged = await write(service, user.id, taken, profile);
    } catch (error) {
      await reopen(service, user.id, row.id);
      throw error;
    }
    capture(PostHogEvent.ProfileUpdateApplied, user.id, {
      surface,
      applied_count: taken.length,
      change_count: changes.length,
    });
    return {
      ok: true,
      applied: taken.map((change) => change.field),
      // The phone number isn't part of matching.
      refresh: profileChanged ? await refreshProfileAfterChange(user.id) : "unchanged",
    };
  } catch (error) {
    reportError("[PROFILE_UPDATE_APPLY_FAILED]:", error);
    return { ok: false, error: FAILED_ERROR };
  }
}

/** "Keep my profile": this resume revision isn't asked about again (OB-REQ-106). */
export async function dismissProfileUpdateOffer(
  user: { id: string },
  offerId: string,
  surface: ProfileUpdateSurface,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!PROFILE_UPDATE_OFFERS_ENABLED || !isUuid(offerId)) return { ok: false, error: GONE_ERROR };
  try {
    if (!(await answer(createServiceRoleClient(), user.id, offerId, "dismissed"))) {
      return { ok: false, error: ANSWERED_ERROR };
    }
    capture(PostHogEvent.ProfileUpdateDismissed, user.id, { surface });
    return { ok: true };
  } catch (error) {
    reportError("[PROFILE_UPDATE_DISMISS_FAILED]:", error);
    return { ok: false, error: "Couldn't save your answer. Please try again." };
  }
}

/** After the form's save: what it showed has been answered. */
async function settleFromForm(user: { id: string }, shown: ProfileUpdateOffer) {
  try {
    const service = createServiceRoleClient();
    const row = await readOfferById(service, user.id, shown.offerId);
    const profile = await readProfile(service, user.id);
    if (!row || !profile) return;
    const left = changesOf(row, profile).length;
    const taken = shown.changes.length - left;
    const status = taken > 0 ? "applied" : "dismissed";
    if (!(await answer(service, user.id, row.id, status))) return;
    capture(
      taken > 0 ? PostHogEvent.ProfileUpdateApplied : PostHogEvent.ProfileUpdateDismissed,
      user.id,
      { surface: "form", change_count: shown.changes.length, ...(taken > 0 ? { applied_count: taken } : {}) },
    );
  } catch (error) {
    reportError("[PROFILE_UPDATE_FORM_FAILED]:", error);
  }
}

/**
 * For an onboarded `/get-started` submit (OB-REQ-100, OB-REQ-109). Call before
 * the save; when it picks another main resume, run what's returned after it.
 * If the details step showed the differences, submitting answered them.
 * Otherwise the question is prepared for later. Never throws.
 */
export async function watchFormResumeSwitch(
  user: { id: string },
  resumeId: string,
): Promise<(() => Promise<void>) | null> {
  if (!PROFILE_UPDATE_OFFERS_ENABLED) return null;
  try {
    const service = createServiceRoleClient();
    const profile = await readProfile(service, user.id);
    if (!profile) return null;
    if ((await readMainResume(service, user.id))?.id === resumeId) return null;
    const resume = await readResumeRow(service, user.id, resumeId);
    if (!resume) return null;
    const shown = openOffer(await readOfferOf(service, user.id, resume), resume, profile);
    return shown
      ? () => settleFromForm(user, shown)
      : async () => void (await prepareProfileUpdateOffer(user, resumeId, "form"));
  } catch (error) {
    reportError("[PROFILE_UPDATE_FORM_FAILED]:", error);
    return null;
  }
}
