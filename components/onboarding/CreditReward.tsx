import { Gift } from "lucide-react";
import { ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";
import { cn } from "@/utils/utils";

// How the onboarding bonus looks, everywhere it's offered. Neither piece checks
// eligibility: the caller shows it only to someone who can still get the bonus.

/** The compact reward pill, for rows and lines of text. */
export function CreditRewardBadge({ className, short = false }: { className?: string; short?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-foreground",
        className,
      )}
    >
      {!short && <Gift className="h-3 w-3" aria-hidden />}
      {short ? `+${ONBOARDING_BONUS_CREDITS}` : `+${ONBOARDING_BONUS_CREDITS} free credits`}
    </span>
  );
}

/** The reward spelled out, for cards, banners and forms. */
export function CreditRewardCallout({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex items-center gap-3 rounded-lg border border-brand/30 bg-brandSoft p-3 text-left", className)}
    >
      <span
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground"
      >
        <Gift className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-foreground">Get {ONBOARDING_BONUS_CREDITS} free AI credits</span>
        <span className="text-xs text-muted-foreground">Added when you finish your profile.</span>
      </span>
    </div>
  );
}
