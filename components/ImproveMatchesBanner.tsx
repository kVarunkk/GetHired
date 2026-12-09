import Link from "next/link";
import { TAICredits } from "@/utils/types";

const linkClass = "font-medium text-foreground underline underline-offset-4 hover:text-brand";

/** Tells the user what the AI feed is built from, and how to change it. */
export default function ImproveMatchesBanner({
  free,
}: {
  /** The next rebuild costs nothing. */
  free: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-muted px-4 py-3 text-sm text-muted-foreground">
      <p>
        <span className="font-medium text-foreground">Not seeing the right jobs?</span> Your matches come from your job
        preferences and primary resume. Updating either one rebuilds them{" "}
        {free ? "for free." : `for ${TAICredits.AI_SMART_SEARCH} AI credits.`}
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <Link href="/get-started" className={linkClass}>
          Edit preferences
        </Link>
        <Link href="/resume" className={linkClass}>
          Change resume
        </Link>
      </p>
    </div>
  );
}
