"use client";

import { useOnboardingOffers } from "@/components/onboarding/use-onboarding-offers";
import { CreditRewardCallout } from "@/components/onboarding/CreditReward";

/** The completeOnboarding approval card's bonus line, only when it can still be earned (OB-REQ-054). */
export function OnboardingBonusNote() {
  const { bonus } = useOnboardingOffers();
  if (!bonus) return null;
  return <CreditRewardCallout />;
}
