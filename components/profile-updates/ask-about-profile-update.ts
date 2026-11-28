import { PROFILE_UPDATE_OFFERS_ENABLED } from "@/helpers/user/onboarding-config";
import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";

export const PROFILE_UPDATE_EVENT = "gethired:profile-update";

/** The resume that became the main one, or a question already loaded. */
export type ProfileUpdateAsk = { resumeId: string; offer?: ProfileUpdateOffer };

/**
 * Opens the profile update dialog (ProfileUpdateHost, in the resume layout).
 * The caller may be gone once the page refreshes, so the dialog isn't its child.
 */
export function askAboutProfileUpdate(ask: ProfileUpdateAsk) {
  if (!PROFILE_UPDATE_OFFERS_ENABLED) return;
  window.dispatchEvent(new CustomEvent<ProfileUpdateAsk>(PROFILE_UPDATE_EVENT, { detail: ask }));
}
