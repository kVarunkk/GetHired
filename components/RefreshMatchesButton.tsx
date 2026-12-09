"use client";

import { Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "./ui/responsive-dialog";
import { TAICredits } from "@/utils/types";

/** Rebuilds a finished AI feed on demand, after saying what it does and costs. */
export default function RefreshMatchesButton({
  credits,
  free,
  loading,
  onConfirm,
}: {
  credits: number;
  free: boolean;
  /** The refresh is being queued. */
  loading: boolean;
  onConfirm: () => void;
}) {
  const cost = TAICredits.AI_SMART_SEARCH;

  return (
    <ResponsiveDialog>
      <ResponsiveDialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh matches
        </Button>
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Refresh your matches?</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <ResponsiveDialogDescription asChild>
            <div className="flex flex-col gap-3">
              <p>
                We&apos;ll check the latest job openings against your profile, so you can catch roles posted since your
                last update.
              </p>
              <p className="font-medium text-foreground">
                {free ? "This one is free." : `This uses ${cost} AI credits (you have ${credits}).`}
              </p>
              <p>
                Your matches also refresh automatically on the 2nd and 16th of each month, for {cost} credits each time.
                Refresh now if you don&apos;t want to wait.
              </p>
              <p>
                Refreshing finds newer jobs. To get different ones,{" "}
                <Link href="/get-started" className="font-medium text-foreground underline underline-offset-4">
                  edit your preferences
                </Link>
                .
              </p>
            </div>
          </ResponsiveDialogDescription>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <ResponsiveDialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </ResponsiveDialogClose>
          <ResponsiveDialogClose asChild>
            <Button onClick={onConfirm}>Refresh now</Button>
          </ResponsiveDialogClose>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
