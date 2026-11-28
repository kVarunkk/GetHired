"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { applicantOnboardingPath } from "@/helpers/user/home-path";
import { CreditRewardBadge } from "./CreditReward";
import { useSetupChecklist } from "./use-setup-checklist";

/**
 * Beside Apply, for an applicant who isn't onboarded (OB-REQ-081). It promises
 * no match score: there isn't one before onboarding.
 */
export default function JobSetupCard({ jobId }: { jobId: string }) {
  const { data } = useSetupChecklist();
  return (
    <aside aria-label="Finish your profile" className="flex max-w-xs flex-col items-start gap-2 rounded-xl border p-3">
      {data?.bonus && <CreditRewardBadge />}
      <p className="text-sm text-muted-foreground">
        Add your resume to finish your profile. It takes about 2 minutes.
      </p>
      <Button asChild size="sm" variant="outline">
        <Link href={applicantOnboardingPath(`/jobs/${jobId}`)}>Finish setup</Link>
      </Button>
    </aside>
  );
}
