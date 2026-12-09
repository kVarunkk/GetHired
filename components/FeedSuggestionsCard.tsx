"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { mutate } from "swr";
import { Button } from "./ui/button";
import FeedChangesDialog, { type FeedPick } from "./FeedChangesDialog";
import { applyFeedChangesAction } from "@/app/actions/jobs/apply-feed-suggestion";
import type { FeedChanges } from "@/helpers/jobs/feed-advice";
import { JOB_TYPE_LABELS, type FeedAdvice } from "@/helpers/jobs/feed-advice-view";
import type { FeedSuggestion } from "@/helpers/jobs/feed-suggestions";
import { PROFILE_API_KEY } from "@/utils/utils";
import { TAICredits } from "@/utils/types";

const FILL_IN = {
  add_places: { text: "Add a city or country to see on-site jobs.", action: "Add locations" },
  skills: { text: "Add more of your skills.", action: "Add skills" },
} as const;

const rowClass = "flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4";

const toPick = (suggestion: Extract<FeedSuggestion, { value: string }>): FeedPick => ({
  kind: suggestion.kind,
  value: suggestion.value,
  label:
    suggestion.kind === "role"
      ? `Add “${suggestion.value}” to your roles`
      : `Include ${JOB_TYPE_LABELS[suggestion.value]}`,
});

/** Shown above a thin AI Smart Search feed: what would find more jobs. */
export default function FeedSuggestionsCard({
  advice,
  lacksCredits = false,
}: {
  advice: FeedAdvice;
  /** The balance can't pay for a rebuild. */
  lacksCredits?: boolean;
}) {
  const [saving, setSaving] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"all" | "skills" | "add_places" | null>(null);
  const { matchCount, suggestions, rebuildIsFree } = advice;
  const picks = suggestions.flatMap((s) => ("value" in s ? [toPick(s)] : []));
  const has = (kind: "skills" | "add_places") => suggestions.some((s) => s.kind === kind);
  // Applying would change the profile and rebuild nothing.
  const needsTopUp = !rebuildIsFree && lacksCredits;
  const cost = rebuildIsFree
    ? "Saving updates your profile and rebuilds your matches for free."
    : `Saving updates your profile and rebuilds your matches for ${TAICredits.AI_SMART_SEARCH} AI credits. Your free rebuild for today is used.`;

  const save = async (changes: FeedChanges, key: string) => {
    setSaving(key);
    const result = await applyFeedChangesAction(changes as Parameters<typeof applyFeedChangesAction>[0]);
    if (result.ok) {
      toast.success(
        result.refresh === "no_credits"
          ? `Profile updated. Rebuilding your matches needs ${TAICredits.AI_SMART_SEARCH} AI credits.`
          : "Profile updated. We're rebuilding your matches.",
      );
      setDialog(null);
      // The feed shows its progress from the profile.
      await mutate(PROFILE_API_KEY);
    } else {
      toast.error(result.error);
    }
    setSaving(null);
  };

  const topUp = (
    <Button size="sm" variant="outline" asChild>
      <Link href="/dashboard/buy-credits">Top up</Link>
    </Button>
  );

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
          {suggestions.map((suggestion) => {
            if ("value" in suggestion) {
              const pick = toPick(suggestion);
              return (
                <li key={`${pick.kind}-${pick.value}`} className={rowClass}>
                  <p className="text-sm">
                    <span className="font-medium">{pick.label}</span>
                    <span className="text-muted-foreground"> · {suggestion.jobIds.length} or more matching jobs</span>
                  </p>
                  {needsTopUp ? (
                    topUp
                  ) : (
                    <Button
                      size="sm"
                      variant="brand"
                      disabled={saving !== null}
                      onClick={() => save({ picks: [{ kind: pick.kind, value: pick.value }] }, pick.value)}
                    >
                      {saving === pick.value && <Loader2 className="h-4 w-4 animate-spin" />}
                      Apply
                    </Button>
                  )}
                </li>
              );
            }
            return (
              <li key={suggestion.kind} className={rowClass}>
                <p className="text-sm">{FILL_IN[suggestion.kind].text}</p>
                {needsTopUp ? (
                  topUp
                ) : (
                  <Button size="sm" variant="outline" disabled={saving !== null} onClick={() => setDialog(suggestion.kind)}>
                    {FILL_IN[suggestion.kind].action}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {suggestions.length > 0 && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-xs text-muted-foreground">
            {needsTopUp
              ? `Rebuilding your matches needs ${TAICredits.AI_SMART_SEARCH} AI credits. Your free rebuild for today is used.`
              : cost}
          </p>
          {suggestions.length > 1 && !needsTopUp && (
            <Button size="sm" variant="brand" disabled={saving !== null} onClick={() => setDialog("all")}>
              Apply all
            </Button>
          )}
        </div>
      )}

      {dialog && (
        <FeedChangesDialog
          title={dialog === "all" ? "Apply all suggestions" : FILL_IN[dialog].action}
          picks={dialog === "all" ? picks : []}
          skills={(dialog === "all" || dialog === "skills") && has("skills") ? advice.skills : undefined}
          locations={(dialog === "all" || dialog === "add_places") && has("add_places") ? advice.locations : undefined}
          cost={cost}
          saving={saving !== null}
          onSave={(changes) => save(changes, "dialog")}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}
