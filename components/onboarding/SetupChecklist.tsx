"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Circle, CircleCheck } from "lucide-react";
import type { SetupState } from "@/app/actions/onboarding/get-setup-checklist";
import SidebarLabel from "@/components/SidebarLabel";
import { SIDEBAR_ROW } from "@/components/sidebar-row";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";
import { cn } from "@/utils/utils";
import { useSetupChecklist } from "./use-setup-checklist";

const TOTAL = 3;

/** The account counts as done: whoever sees this has one (OB-REQ-070). */
const doneCount = (state: SetupState) => 1 + Number(state.resume) + Number(state.details);

function itemsOf(state: SetupState) {
  return [
    { label: "Create your account", done: true, hint: null },
    { label: "Add your resume", done: state.resume, hint: "fills in your details" },
    {
      label: "Confirm what you want",
      done: state.details,
      hint: state.bonus ? `matched jobs + ${ONBOARDING_BONUS_CREDITS} credits` : "matched jobs",
    },
  ];
}

/**
 * The title, the three items and the way on. With `onStart` the action stays
 * where it is (the agent, OB-REQ-072); without it, it goes to the form.
 */
export function SetupSteps({ state, onStart }: { state: SetupState; onStart?: () => void }) {
  const action = state.resume ? "Continue setup" : "Upload your resume";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold tracking-tight">Get set up</h2>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {doneCount(state)} of {TOTAL}
        </span>
      </div>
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
      {onStart ? (
        <Button type="button" size="sm" variant="brand" className="self-start" onClick={onStart}>
          {action}
        </Button>
      ) : (
        <Button asChild size="sm" variant="brand" className="self-start">
          <Link href="/get-started">{action}</Link>
        </Button>
      )}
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

/** The sidebar's compact row, which opens the checklist (OB-REQ-071). */
export function SetupSidebarRow({ open, pathname }: { open: boolean; pathname: string | null }) {
  const { data, mutate } = useSetupChecklist();
  // The sidebar stays mounted across pages, so it asks again on each one.
  useEffect(() => {
    void mutate();
  }, [pathname, mutate]);
  if (!data) return null;
  const label = `Get set up · ${doneCount(data)} of ${TOTAL}`;
  return (
    <Popover key={pathname}>
      <PopoverTrigger asChild>
        <button type="button" className={SIDEBAR_ROW} aria-label={label} title={label}>
          <ProgressRing done={doneCount(data)} />
          <SidebarLabel open={open}>{label}</SidebarLabel>
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align="end">
        <SetupSteps state={data} />
      </PopoverContent>
    </Popover>
  );
}
