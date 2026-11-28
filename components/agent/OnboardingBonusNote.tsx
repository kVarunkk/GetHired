"use client";

import { useOnboardingOffers } from "@/components/onboarding/use-onboarding-offers";
import { ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";

/** The completeOnboarding approval card's bonus line, only when it can still be earned (OB-REQ-054). */
export function OnboardingBonusNote() {
  const { bonus } = useOnboardingOffers();
  if (!bonus) return null;
  return <p className="text-xs text-muted-foreground">Finishing adds {ONBOARDING_BONUS_CREDITS} credits.</p>;
}
