"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { applyProfileUpdateAction } from "@/app/actions/onboarding/apply-profile-update";
import { dismissProfileUpdateAction } from "@/app/actions/onboarding/dismiss-profile-update";
import { prepareProfileUpdateAction } from "@/app/actions/onboarding/prepare-profile-update";
import {
  tickedSelection,
  type ProfileUpdateField,
  type ProfileUpdateOffer,
} from "@/helpers/user/profile-updates";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { PROFILE_UPDATE_EVENT, type ProfileUpdateAsk } from "./ask-about-profile-update";
import ProfileUpdateList from "./ProfileUpdateList";

const FAILED = "Something went wrong. Please try again.";

/** `offer` is null while the resume is being read. */
type Asking = { offer: ProfileUpdateOffer | null };

/**
 * OB-REQ-106/108: "Update your profile from this resume?". Closing it leaves
 * the question pending; only the two buttons answer it.
 */
export default function ProfileUpdateHost() {
  const router = useRouter();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [selected, setSelected] = useState<ProfileUpdateField[]>([]);
  const [busy, setBusy] = useState(false);
  /** The latest ask: a slower, older one mustn't replace it. */
  const latest = useRef(0);

  const show = useCallback((offer: ProfileUpdateOffer) => {
    setSelected(tickedSelection(offer.changes).fields);
    setAsking({ offer });
  }, []);

  const close = useCallback(() => {
    latest.current += 1;
    setAsking(null);
    // So the pending notice shows, or goes.
    router.refresh();
  }, [router]);

  useEffect(() => {
    const onAsk = async (event: Event) => {
      const { resumeId, offer } = (event as CustomEvent<ProfileUpdateAsk>).detail;
      const ask = ++latest.current;
      if (offer) return show(offer);
      setAsking({ offer: null });
      const found = await prepareProfileUpdateAction({ resumeId }).catch(() => null);
      if (ask !== latest.current) return;
      if (found) show(found);
      else setAsking(null);
    };
    window.addEventListener(PROFILE_UPDATE_EVENT, onAsk);
    return () => window.removeEventListener(PROFILE_UPDATE_EVENT, onAsk);
  }, [show]);

  const offer = asking?.offer ?? null;

  const answer = async (apply: boolean) => {
    if (!offer) return;
    setBusy(true);
    const result = await (
      apply
        ? applyProfileUpdateAction({ offerId: offer.offerId, selection: { fields: selected } })
        : dismissProfileUpdateAction({ offerId: offer.offerId })
    ).catch(() => ({ ok: false as const, error: FAILED }));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (apply) toast.success("Profile updated.");
    close();
  };

  return (
    <Dialog open={!!asking} onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update your profile from this resume?</DialogTitle>
          <DialogDescription>
            {offer ? `What ${offer.resumeName ?? "this resume"} says differently.` : "This takes a few seconds."}
          </DialogDescription>
        </DialogHeader>
        {offer ? (
          <ProfileUpdateList
            changes={offer.changes}
            selected={selected}
            disabled={busy}
            onToggle={(field, checked) =>
              setSelected((current) =>
                checked ? [...current, field] : current.filter((other) => other !== field),
              )
            }
          />
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Comparing it with your profile…
          </p>
        )}
        {offer && (
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => answer(false)}>
              Keep my profile
            </Button>
            <Button variant="brand" disabled={busy || selected.length === 0} onClick={() => answer(true)}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Update profile
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
