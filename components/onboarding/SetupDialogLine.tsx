"use client";

import Link from "next/link";
import { AGENT_SETUP_HREF, saveSetupPrompt } from "./agent-setup-link";
import { CreditRewardBadge } from "./CreditReward";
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
        href={AGENT_SETUP_HREF}
        onClick={(e) => {
          e.stopPropagation();
          saveSetupPrompt();
          onFollow();
        }}
        className="font-medium text-foreground underline underline-offset-4"
      >
        Finish setting up your profile
      </Link>
      .{data.bonus && <CreditRewardBadge className="ml-2" />}
    </p>
  );
}
