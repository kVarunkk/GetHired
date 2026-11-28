"use client";

import Link from "next/link";
import { useSetupChecklist } from "./use-setup-checklist";

/**
 * One line in the dialog shown after applying elsewhere (OB-REQ-082). It
 * blocks nothing, and shows only to someone who isn't onboarded.
 */
export default function SetupDialogLine({ onFollow }: { onFollow: () => void }) {
  const { data } = useSetupChecklist();
  if (!data) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Want matched jobs?{" "}
      <Link
        href="/get-started"
        onClick={(e) => {
          e.stopPropagation();
          onFollow();
        }}
        className="font-medium text-foreground underline underline-offset-4"
      >
        Finish setting up your profile
      </Link>
      .
    </p>
  );
}
