"use server";

import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { bonusOffered, ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import { loadOnboardingState } from "@/helpers/user/onboarding-draft";
import { requireApplicant } from "@/helpers/user/require-applicant";

export type OnboardingOffers = { bonus: boolean; freeUpload: boolean };

const NONE: OnboardingOffers = { bonus: false, freeUpload: false };

/**
 * What onboarding still offers the session's applicant, for the copy on the
 * chat's cards (OB-REQ-054, OB-REQ-055). Nothing is promised when it can't be
 * checked.
 */
export async function getOnboardingOffersAction(): Promise<OnboardingOffers> {
  if (!ONBOARDING_V2_ENABLED) return NONE;
  const applicant = await requireApplicant();
  if (!applicant.ok) return NONE;
  try {
    const state = await loadOnboardingState({ supabase: applicant.supabase, userId: applicant.user.id });
    if (state.progress.done) return NONE;
    return { bonus: bonusOffered(state.bonusEligible), freeUpload: state.freeParseAvailable };
  } catch (error) {
    await eventCaptureServerException({
      error,
      distinctId: applicant.user.id,
      properties: { flow: "get_onboarding_offers" },
    });
    return NONE;
  }
}
