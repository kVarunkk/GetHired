"use client";

import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert";
import { Button } from "../ui/button";
import { askAboutProfileUpdate } from "./ask-about-profile-update";

/** The resume list's reminder of an unanswered question (OB-REQ-108). */
export default function ProfileUpdateNotice({ offer }: { offer: ProfileUpdateOffer | null }) {
  if (!offer) return null;
  return (
    <Alert>
      <AlertTitle>Your main resume says some things your profile doesn&apos;t</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>Review the differences from {offer.resumeName ?? "your main resume"}.</span>
        <Button size="sm" variant="outline" onClick={() => askAboutProfileUpdate({ resumeId: offer.resumeId, offer })}>
          Review
        </Button>
      </AlertDescription>
    </Alert>
  );
}
