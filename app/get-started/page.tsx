import CompanyOnboardingForm from "@/components/CompanyOnboardingForm";
import { OnboardingForm } from "@/components/OnboardingComponent";
import OnboardingFlow from "@/components/OnboardingComponent/OnboardingFlow";
import { bonusOffered, ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import { loadOnboardingState } from "@/helpers/user/onboarding-draft";
import { getMyCompany } from "@/helpers/companies/get-my-company";
import { can } from "@/helpers/companies/permissions";
import { createClient } from "@/lib/supabase/server";
import { alertReturnPath, jobReturnPath, safeReturnPath } from "@/helpers/user/home-path";
import { captureOnboardingEvent } from "@/helpers/user/onboarding-events";
import { PostHogEvent } from "@/utils/types";
import { after } from "next/server";
import { loadClaimPrefill } from "@/helpers/candidates/claim-prefill";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Metadata } from "next";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  const { company } = await searchParams;
  return {
    title: company === "true" ? "Set Up Your Company" : "Complete Your Profile",
    robots: { index: false, follow: false },
  };
}

export default async function GetStartedPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const params = await searchParams;
  const company = params.company === "true";

  // Through company_members, so every member sees the company's profile, not
  // only the owner (company_info.user_id).
  const myCompany = company && user ? await getMyCompany(supabase, user) : null;

  const isApplicant = !company && !!user && user.app_metadata?.type !== "company";
  const onboarded = user?.app_metadata?.onboarding_complete === true;

  // OB-REQ-090. A link prefetch stops at loading.tsx, so this is a real visit.
  // With saved progress, the first save reports the start instead (OB-REQ-032).
  if (!ONBOARDING_V2_ENABLED && isApplicant && !onboarded) {
    after(() => captureOnboardingEvent(PostHogEvent.OnboardingStarted, user.id, { surface: "form" }));
  }

  // BIT-105: after a claim, prefill from the company's record. Only a claim
  // this user made loads anything; otherwise the form is as it always was.
  const claimToken = !company && user && typeof params.claim === "string" ? params.claim : null;
  const claimPrefill = claimToken ? await loadClaimPrefill(createServiceRoleClient(), claimToken, user!.id) : null;

  const applicantProps = {
    claimPrefill: claimPrefill && claimToken ? { ...claimPrefill, token: claimToken } : undefined,
    returnTo: claimPrefill
      ? safeReturnPath(params.returnTo)
      : (alertReturnPath(params.returnTo) ?? jobReturnPath(params.returnTo)),
  };
  const saved =
    ONBOARDING_V2_ENABLED && isApplicant ? await loadOnboardingState({ supabase, userId: user!.id }) : null;

  return (
    <div>
      {company ? (
        <CompanyOnboardingForm
          user={user}
          company={
            myCompany
              ? { id: myCompany.id, canEditProfile: can(myCompany, "company.profile") }
              : null
          }
          returnTo={safeReturnPath(params.returnTo)}
        />
      ) : saved ? (
        <OnboardingFlow
          initial={saved}
          onboarded={onboarded}
          offersBonus={bonusOffered(saved.bonusEligible)}
          {...applicantProps}
        />
      ) : (
        <OnboardingForm {...applicantProps} />
      )}
    </div>
  );
}
