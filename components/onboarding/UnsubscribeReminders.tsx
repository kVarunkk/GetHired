"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { unsubscribeRemindersAction } from "@/app/actions/onboarding/unsubscribe-reminders";
import { Button } from "@/components/ui/button";

/** The unsubscribe page's button, so that opening the link changes nothing. */
export default function UnsubscribeReminders({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "done") {
    return (
      <p role="status" className="text-sm">
        You&apos;re unsubscribed. You can turn product emails back on in{" "}
        <Link href="/settings" className="underline underline-offset-4">
          Settings
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button
          type="button"
          disabled={state === "busy"}
          onClick={async () => {
            setState("busy");
            setError(null);
            try {
              const result = await unsubscribeRemindersAction({ token });
              if (result.ok) {
                setState("done");
                return;
              }
              setError(result.error);
            } catch {
              setError("Couldn't unsubscribe you. Try again.");
            }
            setState("idle");
          }}
        >
          {state === "busy" && <Loader2 className="h-4 w-4 animate-spin" />}
          Unsubscribe
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
