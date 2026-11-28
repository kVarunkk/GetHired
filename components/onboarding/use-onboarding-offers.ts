"use client";

import { useEffect, useState } from "react";
import { getOnboardingOffersAction, type OnboardingOffers } from "@/app/actions/onboarding/get-onboarding-offers";
import { ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";

const NONE: OnboardingOffers = { bonus: false, freeUpload: false };

/** What onboarding still offers this user. Nothing until it's known, and nothing with the flag off. */
export function useOnboardingOffers(): OnboardingOffers {
  const [offers, setOffers] = useState(NONE);
  useEffect(() => {
    if (!ONBOARDING_V2_ENABLED) return;
    let cancelled = false;
    getOnboardingOffersAction()
      .then((next) => {
        if (!cancelled) setOffers(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return offers;
}
