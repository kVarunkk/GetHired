"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Circle, CircleCheck, Sparkles } from "lucide-react";
import type { SetupState } from "@/app/actions/onboarding/get-setup-checklist";
import SidebarLabel from "@/components/SidebarLabel";
import { SIDEBAR_ROW } from "@/components/sidebar-row";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";
import { cn } from "@/utils/utils";
import { AGENT_SETUP_HREF, saveSetupPrompt } from "./agent-setup-link";
import { CreditRewardBadge, CreditRewardCallout } from "./CreditReward";
import { useSetupChecklist } from "./use-setup-checklist";

const TOTAL = 3;

/** The account counts as done: whoever sees this has one (OB-REQ-070). */
const doneCount = (state: SetupState) => 1 + Number(state.resume) + Number(state.details);

function itemsOf(state: SetupState) {
  return [
    { label: "Create your account", done: true, hint: null },
    { label: "Add your resume", done: state.resume, hint: "fills in your details" },
    { label: "Confirm what you want", done: state.details, hint: "unlocks matched jobs" },
  ];
}

/**
 * The title, the three items and the way on: the agent first, the form second.
 * With `onStart` the main action stays where it is (the agent's own page);
 * without it, it opens the agent. `onFollow` runs when either link is used.
 */
export function SetupSteps({
  state,
  onStart,
  onFollow,
}: {
  state: SetupState;
  onStart?: () => void;
  onFollow?: () => void;
}) {
  const action = state.resume ? "Continue setup" : "Upload your resume";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold tracking-tight">Get set up</h2>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {doneCount(state)} of {TOTAL}
        </span>
      </div>
      {state.bonus && <CreditRewardCallout />}
      <ul className="flex flex-col gap-2 text-sm">
        {itemsOf(state).map((item) => (
          <li key={item.label} className="flex items-start gap-2">
            {item.done ? (
              <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
            <span className="min-w-0">
              <span className={cn(item.done && "text-muted-foreground")}>{item.label}</span>
              <span className="sr-only">{item.done ? " (done)" : " (to do)"}</span>
              {!item.done && item.hint && <span className="block text-muted-foreground">{item.hint}</span>}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {onStart ? (
          <Button type="button" size="sm" variant="brand" onClick={onStart}>
            {action}
          </Button>
        ) : (
          <Button asChild size="sm" variant="brand">
            <Link
              href={AGENT_SETUP_HREF}
              onClick={() => {
                saveSetupPrompt();
                onFollow?.();
              }}
            >
              <Sparkles className="h-4 w-4" />
              {state.resume ? "Continue with AI" : "Set up with AI"}
            </Link>
          </Button>
        )}
        <Link
          href="/get-started"
          onClick={onFollow}
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          Fill in the form
        </Link>
      </div>
    </div>
  );
}

/** The full card. Nothing while loading, once onboarded, or if it can't be loaded. */
export default function SetupChecklist({ onStart }: { onStart?: () => void }) {
  const { data } = useSetupChecklist();
  if (!data) return null;
  return (
    <section aria-label="Get set up" className="rounded-xl border p-4">
      <SetupSteps state={data} onStart={onStart} />
    </section>
  );
}

function ProgressRing({ done }: { done: number }) {
  // A circle of circumference 100, so the dash is a percentage.
  const radius = 100 / (2 * Math.PI);
  return (
    <svg viewBox="0 0 36 36" className="h-4 w-4 shrink-0 -rotate-90" aria-hidden>
      <circle cx="18" cy="18" r={radius} fill="none" strokeWidth="5" className="stroke-muted-foreground/30" />
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="none"
        strokeWidth="5"
        strokeDasharray={`${(done / TOTAL) * 100} 100`}
        className="stroke-brand"
      />
    </svg>
  );
}

/** The phone menu's link to setup, with the reward while it can be earned. */
export function SetupMenuLink({ onFollow }: { onFollow: () => void }) {
  const { data } = useSetupChecklist();
  if (!data) return null;
  return (
    <Link
      href={AGENT_SETUP_HREF}
      onClick={() => {
        saveSetupPrompt();
        onFollow();
      }}
      className="flex w-full flex-wrap items-center gap-2 p-2 underline-offset-2 hover:underline"
    >
      Finish setup
      {data.bonus && <CreditRewardBadge />}
    </Link>
  );
}

/** The sidebar's compact row, which opens the checklist (OB-REQ-071). */
export function SetupSidebarRow({ open, pathname }: { open: boolean; pathname: string | null }) {
  const { data, mutate } = useSetupChecklist();
  // Controlled, because following a link on /agent doesn't change the path.
  const [listOpen, setListOpen] = useState(false);
  // The sidebar stays mounted across pages, so it asks again on each one.
  useEffect(() => {
    setListOpen(false);
    void mutate();
  }, [pathname, mutate]);
  if (!data) return null;
  const label = `Get set up · ${doneCount(data)} of ${TOTAL}`;
  const name = data.bonus ? `${label}, +${ONBOARDING_BONUS_CREDITS} free credits` : label;
  return (
    <Popover open={listOpen} onOpenChange={setListOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={SIDEBAR_ROW} aria-label={name} title={name}>
          <span className="relative shrink-0">
            <ProgressRing done={doneCount(data)} />
            {data.bonus && !open && (
              <span aria-hidden className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-brand" />
            )}
          </span>
          {/* The open sidebar is narrow, so the badge takes the count's room. */}
          <SidebarLabel open={open} trailing={data.bonus && open && <CreditRewardBadge short className="ml-1" />}>
            {data.bonus && open ? "Get set up" : label}
          </SidebarLabel>
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align="end">
        <SetupSteps state={data} onFollow={() => setListOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
