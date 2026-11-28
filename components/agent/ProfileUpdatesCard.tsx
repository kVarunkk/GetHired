"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { applyProfileUpdateAction } from "@/app/actions/onboarding/apply-profile-update";
import { dismissProfileUpdateAction } from "@/app/actions/onboarding/dismiss-profile-update";
import { loadProfileUpdateOfferAction } from "@/app/actions/onboarding/load-profile-update";
import ProfileUpdateList from "@/components/profile-updates/ProfileUpdateList";
import { Button } from "@/components/ui/button";
import {
  PROFILE_UPDATE_LABELS,
  tickedSelection,
  type ProfileUpdateField,
  type ProfileUpdateOffer,
  type ProfileUpdatesOutput,
} from "@/helpers/user/profile-updates";

const FAILED = "Something went wrong. Please try again.";
const GONE = "There's nothing left to update from this resume.";

/** What the user did on the card, once they've answered. */
export function ProfileUpdatesResult({ output }: { output: ProfileUpdatesOutput | undefined }) {
  const applied = output?.status === "applied" ? (output.applied ?? []) : null;
  return (
    <p className="text-xs text-muted-foreground">
      {applied
        ? `Updated on your profile: ${applied.map((field) => PROFILE_UPDATE_LABELS[field]).join(", ")}.`
        : "Kept your profile as it was."}
    </p>
  );
}

/**
 * The agent's `reviewProfileUpdates` client tool (OB-REQ-110): the dialog's
 * list as a card. The click on Update profile is the approval: the write
 * happens in the server action, as the session user. `onComplete` is left out
 * on an older message, because only the latest reply can take a tool output.
 */
export default function ProfileUpdatesCard({
  offerId,
  onComplete,
  collapsed = false,
}: {
  offerId: string;
  onComplete?: (output: ProfileUpdatesOutput) => void;
  /** The user moved on without answering: show one line until they open it. */
  collapsed?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  /** Undefined while loading; null once there's nothing left to ask. */
  const [offer, setOffer] = useState<ProfileUpdateOffer | null | undefined>(undefined);
  const [selected, setSelected] = useState<ProfileUpdateField[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState<ProfileUpdatesOutput | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadProfileUpdateOfferAction()
      .then((found) => {
        if (cancelled) return;
        const own = found?.offerId === offerId ? found : null;
        setSelected(own ? tickedSelection(own.changes).fields : []);
        setOffer(own);
      })
      .catch(() => !cancelled && setError(FAILED));
    return () => {
      cancelled = true;
    };
  }, [offerId]);

  /** Runs the click's action. Null when it was refused, with the reason shown. */
  const send = async (apply: boolean): Promise<ProfileUpdatesOutput | null> => {
    if (apply) {
      const result = await applyProfileUpdateAction({ offerId, selection: { fields: selected }, surface: "agent" });
      if (result.ok) return { status: "applied", applied: result.applied };
      setError(result.error);
    } else {
      const result = await dismissProfileUpdateAction({ offerId, surface: "agent" });
      if (result.ok) return { status: "kept", applied: [] };
      setError(result.error);
    }
    return null;
  };

  const answer = async (apply: boolean) => {
    setBusy(true);
    setError(null);
    const output = await send(apply).catch(() => {
      setError(FAILED);
      return null;
    });
    setBusy(false);
    if (!output) return;
    if (onComplete) onComplete(output);
    else setFinished(output);
  };

  const errorNote = error ? (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : null;

  if (finished) return <ProfileUpdatesResult output={finished} />;
  if (offer === null) return <p className="text-xs text-muted-foreground">{GONE}</p>;
  if (!offer) return errorNote ?? <p className="text-xs text-muted-foreground">Loading the changes…</p>;

  if (collapsed && !expanded) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className="break-words">Profile update from {offer.resumeName ?? "your resume"} · not answered</span>
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setExpanded(true)}>
          Show
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-brand/30 bg-brandSoft p-4">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-foreground">Update your profile from this resume?</p>
        <p className="break-words text-sm text-muted-foreground">
          What {offer.resumeName ?? "this resume"} says differently.
        </p>
      </div>
      <ProfileUpdateList
        idPrefix={`profile-update-${offerId}`}
        changes={offer.changes}
        selected={selected}
        disabled={busy}
        onToggle={(field, checked) =>
          setSelected((current) => (checked ? [...current, field] : current.filter((other) => other !== field)))
        }
      />
      {errorNote}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="brand" disabled={busy || selected.length === 0} onClick={() => answer(true)}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Update profile
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => answer(false)}>
          Keep my profile
        </Button>
      </div>
    </div>
  );
}
