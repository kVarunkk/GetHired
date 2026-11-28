"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/lib/supabase/get-session-user";
import { ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";
import { AGENT_SETUP_HREF, saveSetupPrompt } from "./agent-setup-link";
import { CreditRewardBadge } from "./CreditReward";
import { useSetupChecklist } from "./use-setup-checklist";

// The applicant pages with no setup prompt of their own near the top. The
// dashboard and the agent show the checklist, the form shows the reward itself,
// and a single job page has its card beside Apply.
const EXACT_PATHS = ["/jobs", "/dashboard/buy-credits"];
const SECTION_PATHS = ["/my-jobs", "/resume", "/interview", "/opportunities", "/settings", "/companies"];

export const showsRewardStrip = (pathname: string) =>
  EXACT_PATHS.includes(pathname) ||
  SECTION_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

const DISMISSED_KEY = "onboarding-reward-strip-dismissed";

function Strip({ pathname }: { pathname: string }) {
  const { data, mutate } = useSetupChecklist();
  // Hidden until sessionStorage has been read, so a dismissed strip never flashes.
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    setDismissed(window.sessionStorage.getItem(DISMISSED_KEY) === "1");
  }, []);
  // The layout stays mounted across pages, so it asks again on each one.
  useEffect(() => {
    void mutate();
  }, [pathname, mutate]);

  if (dismissed || !data?.bonus) return null;
  return (
    <aside
      aria-label="Free credits offer"
      className="flex items-center gap-3 border-b border-brand/30 bg-brandSoft px-4 py-2"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
        <CreditRewardBadge />
        <p className="text-sm text-foreground">
          Finish your profile to get {ONBOARDING_BONUS_CREDITS} free AI credits.
        </p>
        <Button asChild size="sm" variant="brand" className="h-7">
          <Link href={AGENT_SETUP_HREF} onClick={saveSetupPrompt}>
            <Sparkles className="h-4 w-4" />
            Set up with AI
          </Link>
        </Button>
        <Link href="/get-started" className="text-sm text-muted-foreground underline underline-offset-4">
          or fill in the form
        </Link>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        aria-label="Dismiss"
        onClick={() => {
          window.sessionStorage.setItem(DISMISSED_KEY, "1");
          setDismissed(true);
        }}
      >
        <X className="h-4 w-4" />
      </Button>
    </aside>
  );
}

/** The offer across the top of applicant pages, until setup is finished or it's dismissed. */
export default function SetupRewardStrip({ user, pathname }: { user: SessionUser | null; pathname: string }) {
  const applicantInSetup =
    !!user && user.app_metadata?.type !== "company" && user.app_metadata?.onboarding_complete !== true;
  if (!applicantInSetup || !showsRewardStrip(pathname)) return null;
  return <Strip pathname={pathname} />;
}
