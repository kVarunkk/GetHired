import { after } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { setUserAppMetadata } from "@/helpers/user/set-app-metadata";
import { updateUserEmbedding } from "@/helpers/user/update-user-embedding";
import { RELEVANCE_TIMEOUT_MS } from "@/helpers/jobs/relevance-jobs-queue";
import { PostHogEvent } from "@/utils/types";
import { describeProfileError, onboardingProfileSchema } from "./onboarding-profile";
import { captureOnboardingEvent, type OnboardingSurface } from "./onboarding-events";
import { contactChange } from "./applicant-contact";
import { checkOnboardingResume } from "./onboarding-resume";
import { ONBOARDING_V2_ENABLED } from "./onboarding-config";

type Result = { ok: true; creditsAwarded: number } | { ok: false; error: string };

const REASONS: Record<string, string> = {
  resume_not_found: "Resume not found.",
  profile_not_found: "Profile not found.",
};

/**
 * Completes applicant onboarding, shared by the /get-started form and the
 * agent's completeOnboarding tool (REQ-019). `user` must come from the
 * session or tool context, never from input. Validation and ownership
 * failures are returned; database errors are thrown. `app_metadata` is set
 * after the commit: if that fails the profile is saved and queued, and a
 * retry only has to set the flag again. The optional phone number goes to
 * `applicant_contacts`, in the same transaction (OB-REQ-017).
 */
export async function completeApplicantOnboarding(
  user: { id: string; email?: string | null; created_at?: string },
  input: unknown,
  { resumeId, shouldParse, surface }: { resumeId: string; shouldParse: boolean; surface: OnboardingSurface },
): Promise<Result> {
  const parsed = onboardingProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: describeProfileError(parsed.error) };

  const service = createServiceRoleClient();
  // The function below only checks whose it is (OB-REQ-130).
  const resume = await checkOnboardingResume(service, user.id, resumeId);
  if (!resume.ok) return resume;
  // One transaction (complete_applicant_onboarding): the resume must be the
  // user's (SEC-010), then the profile, the primary resume and the
  // onboarding_pipeline message are written together or not at all. The
  // function is service-role only, so the user id here is the session's.
  const { data, error } = await service.rpc("complete_applicant_onboarding", {
    p_user_id: user.id,
    p_resume_id: resumeId,
    // `_surface` and the phone aren't user_info columns: the function takes
    // them out before writing the profile.
    p_profile: { ...parsed.data, ...contactChange(input), _surface: surface },
    p_email: user.email ?? "",
    p_should_parse: shouldParse,
    p_stale_seconds: RELEVANCE_TIMEOUT_MS / 1000,
  });
  if (error) throw error;
  const outcome = data as {
    ok: boolean;
    queued?: boolean;
    /** Nothing the matches read changed, so no run was queued. */
    unchanged?: boolean;
    reason?: string;
    first_completion?: boolean;
    row_created?: boolean;
    bonus?: number;
  } | null;
  if (!outcome?.ok) {
    return { ok: false, error: REASONS[outcome?.reason ?? ""] ?? "We couldn't save your profile. Please try again." };
  }
  // The credits the function added, 0 when none (OB-REQ-005).
  const creditsAwarded = outcome.bonus ?? 0;
  // Here, not after the flag: the profile is saved, and a retry reads as a resubmit.
  // An onboarded user editing their profile isn't a completion.
  if (outcome.first_completion) {
    // Nothing saved a draft or uploaded first, so this is also the start.
    if (ONBOARDING_V2_ENABLED && outcome.row_created) {
      after(() => captureOnboardingEvent(PostHogEvent.OnboardingStarted, user.id, { surface }));
    }
    const signedUp = user.created_at ? Date.parse(user.created_at) : NaN;
    const minutes = Number.isNaN(signedUp) ? null : Math.max(0, Math.floor((Date.now() - signedUp) / 60_000));
    after(() =>
      captureOnboardingEvent(PostHogEvent.OnboardingCompleted, user.id, {
        surface,
        credits_awarded: creditsAwarded,
        minutes_since_signup: minutes,
      }),
    );
  }
  // A resubmit while a run is still going queues nothing now: that run queues
  // a follow-up when it ends. Embed here so search sees the profile meanwhile.
  if (outcome.queued === false && !outcome.unchanged) await updateUserEmbedding(user.id);

  // Only the flag: the account type is set at sign-up and never changed here.
  const { error: metadataError } = await setUserAppMetadata(user.id, {
    onboarding_complete: true,
  });
  if (metadataError) return { ok: false, error: metadataError };

  return { ok: true, creditsAwarded };
}
