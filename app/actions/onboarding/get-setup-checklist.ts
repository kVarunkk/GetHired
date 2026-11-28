"use server";

import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { bonusOffered, ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import { loadOnboardingState } from "@/helpers/user/onboarding-draft";
import { requireApplicant } from "@/helpers/user/require-applicant";

/** What the setup checklist shows: which of its two open items are done. */
export type SetupState = { resume: boolean; details: boolean; bonus: boolean };

/**
 * The session applicant's setup progress, or null when there's no checklist to
 * show: the flag is off, they're onboarded, they aren't an applicant, or it
 * couldn't be loaded (OB-REQ-073 to OB-REQ-076).
 */
export async function getSetupChecklistAction(): Promise<SetupState | null> {
  if (!ONBOARDING_V2_ENABLED) return null;
  const applicant = await requireApplicant();
  if (!applicant.ok) return null;
  try {
    const state = await loadOnboardingState({ supabase: applicant.supabase, userId: applicant.user.id });
    if (state.progress.done) return null;
    return {
      resume: state.progress.resume,
      details: state.progress.details,
      bonus: bonusOffered(state.bonusEligible),
    };
  } catch (error) {
    await eventCaptureServerException({
      error,
      distinctId: applicant.user.id,
      properties: { flow: "setup_checklist" },
    });
    return null;
  }
}
