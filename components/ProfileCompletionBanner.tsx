"use client";

import Link from "next/link";
import { Button } from "./ui/button";
import { useSetupChecklist } from "./onboarding/use-setup-checklist";
import { CreditRewardBadge } from "./onboarding/CreditReward";
import { BriefcaseBusiness, Mail, Sparkles, Timer } from "lucide-react";
import {
  agentPromptHref,
  ONBOARDING_PROMPT,
  savePendingPrompt,
} from "@/helpers/agent/prompt-draft";

export default function ProfileCompletionBanner() {
  const { data: setup } = useSetupChecklist();
  return (
    <div className="flex flex-col items-center gap-6 py-10 px-6 bg-brandSoft rounded-2xl border border-brand/30 my-10 text-center">
      <div className="flex flex-col items-center gap-3">
        {setup?.bonus && <CreditRewardBadge />}
        <h2 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-balance">
          You are missing out on better matches
        </h2>
        <ul className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <BriefcaseBusiness aria-hidden className="shrink-0 h-4 w-4 text-brand" />
            Jobs tailored for you
          </li>
          <li className="flex items-center gap-1.5">
            <Mail aria-hidden className="shrink-0 h-4 w-4 text-brand" />
            Job digest twice a week
          </li>
          <li className="flex items-center gap-1.5">
            <Timer aria-hidden className="shrink-0 h-4 w-4 text-brand" />
            2 min to complete
          </li>
        </ul>
      </div>

      <div className="flex w-full flex-col sm:flex-row items-center justify-center gap-3">
        <Button asChild size="lg" variant="brand" className="w-full sm:w-auto px-8">
          {/* Saved too, so the prompt survives a detour through login. */}
          <Link
            href={agentPromptHref(ONBOARDING_PROMPT)}
            onClick={() => savePendingPrompt(ONBOARDING_PROMPT)}
          >
            <Sparkles className="h-4 w-4" />
            Complete Profile with the Agent
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="w-full sm:w-auto px-8">
          <Link href="/get-started">Fill in the form</Link>
        </Button>
      </div>
    </div>
  );
}
