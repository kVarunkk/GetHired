"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { mutate } from "swr";
import { Button } from "./ui/button";
import { applyFeedSuggestionAction } from "@/app/actions/jobs/apply-feed-suggestion";
import { JOB_TYPE_LABELS, type FeedAdvice } from "@/helpers/jobs/feed-advice-view";
import type { FeedSuggestion } from "@/helpers/jobs/feed-suggestions";
import { PROFILE_API_KEY } from "@/utils/utils";
import { TAICredits } from "@/utils/types";

const FILL_IN = {
  add_places: { text: "Add a city or country to see on-site jobs.", href: "/get-started", action: "Add locations" },
  resume: { text: "Add your resume so we can match your experience.", href: "/resume", action: "Add resume" },
  skills: { text: "Add more of your skills.", href: "/get-started", action: "Add skills" },
} as const;

const rowClass = "flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4";

/** Shown above a thin AI Smart Search feed: what would find more jobs. */
export default function FeedSuggestionsCard({ advice }: { advice: FeedAdvice }) {
  const [applying, setApplying] = useState<string | null>(null);
  const { matchCount, suggestions, rebuildIsFree } = advice;
  const canApply = suggestions.some((s) => "value" in s);

  const apply = async (suggestion: Extract<FeedSuggestion, { value: string }>) => {
    setApplying(suggestion.value);
    const result = await applyFeedSuggestionAction({ kind: suggestion.kind, value: suggestion.value });
    if (result.ok) {
      toast.success("Profile updated. We're rebuilding your matches.");
      // The feed shows its progress from the profile.
      await mutate(PROFILE_API_KEY);
    } else {
      toast.error(result.error);
    }
    setApplying(null);
  };

  return (
    <section aria-labelledby="feed-suggestions-title" className="rounded-2xl border border-brand/30 bg-brandSoft p-5">
      <h2 id="feed-suggestions-title" className="font-semibold tracking-tight">
        {matchCount === 0
          ? "No jobs match you right now"
          : `We found only ${matchCount} ${matchCount === 1 ? "job" : "jobs"} for you`}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {suggestions.length > 0
          ? "Here's what would help."
          : "Not many openings match your profile at the moment. We'll keep checking as new jobs arrive."}
      </p>

      {suggestions.length > 0 && (
        <ul className="mt-4 divide-y rounded-xl border bg-background">
          {suggestions.map((suggestion) =>
            "value" in suggestion ? (
              <li key={`${suggestion.kind}-${suggestion.value}`} className={rowClass}>
                <p className="text-sm">
                  <span className="font-medium">
                    {suggestion.kind === "role"
                      ? `Add “${suggestion.value}” to your roles`
                      : `Include ${JOB_TYPE_LABELS[suggestion.value]}`}
                  </span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {suggestion.jobIds.length} or more matching jobs
                  </span>
                </p>
                <Button size="sm" variant="brand" disabled={applying !== null} onClick={() => apply(suggestion)}>
                  {applying === suggestion.value && <Loader2 className="h-4 w-4 animate-spin" />}
                  Apply
                </Button>
              </li>
            ) : (
              <li key={suggestion.kind} className={rowClass}>
                <p className="text-sm">{FILL_IN[suggestion.kind].text}</p>
                <Button size="sm" variant="outline" asChild>
                  <Link href={FILL_IN[suggestion.kind].href}>{FILL_IN[suggestion.kind].action}</Link>
                </Button>
              </li>
            ),
          )}
        </ul>
      )}

      {canApply && (
        <p className="mt-3 text-xs text-muted-foreground">
          {rebuildIsFree
            ? "Applying updates your profile and rebuilds your matches for free."
            : `Applying updates your profile and rebuilds your matches for ${TAICredits.AI_SMART_SEARCH} AI credits. Your free rebuild for today is used.`}
        </p>
      )}
    </section>
  );
}
