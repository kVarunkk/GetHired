"use client";

import Link from "next/link";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { AGENT_SETUP_HREF, saveSetupPrompt } from "./agent-setup-link";
import { CreditRewardBadge } from "./CreditReward";
import { useSetupChecklist } from "./use-setup-checklist";

/** The profile menu's offer, under the credit balance. */
export default function SetupRewardMenuItem() {
  const { data } = useSetupChecklist();
  if (!data?.bonus) return null;
  return (
    <DropdownMenuItem asChild>
      <Link href={AGENT_SETUP_HREF} onClick={saveSetupPrompt} className="flex w-full items-center justify-between gap-3">
        Finish setup
        <CreditRewardBadge />
      </Link>
    </DropdownMenuItem>
  );
}
