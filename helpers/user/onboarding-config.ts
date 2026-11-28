// Onboarding tunables (plan/onboarding/feature-onboarding-completion-spec.md).
// Client-safe.

/** OB-REQ-002: granted once per account, for finishing the profile. */
export const ONBOARDING_BONUS_CREDITS = 5;
/** OB-REQ-006: successful resume parses that cost nothing before onboarding. */
export const ONBOARDING_FREE_PARSES = 2;

/**
 * The new onboarding flow: the three-step form with saved drafts and resume
 * prefill. Off until the credit changes ship with it, so nothing users see
 * changes before then. Turning it on needs migration A
 * (20261203120000_applicant_onboarding.sql) applied. Removed by OBT-101.
 */
export const ONBOARDING_V2_ENABLED: boolean = true;

/**
 * Asking an onboarded applicant to update their profile from a new main resume
 * (§3A). Off until migration D (20261203150000_profile_update_offers.sql) is
 * applied.
 */
export const PROFILE_UPDATE_OFFERS_ENABLED: boolean = true;

/** Credit copy shows only with the flag on, to someone who can still get the bonus. */
export const bonusOffered = (eligible: boolean) =>
  ONBOARDING_V2_ENABLED && eligible;
