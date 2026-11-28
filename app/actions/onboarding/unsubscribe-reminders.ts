"use server";

import { reportError } from "@/helpers/posthog/report-error";
import { unsubscribeFromReminders } from "@/helpers/user/reminder-unsubscribe";

const ERROR = "Couldn't unsubscribe you. Try again.";

/** The unsubscribe page's button. No session: the signed token is the authority. */
export async function unsubscribeRemindersAction({
  token,
}: {
  token: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const result = await unsubscribeFromReminders(String(token));
    return result.ok ? { ok: true } : { ok: false, error: ERROR };
  } catch (error) {
    reportError("[ONBOARDING_REMINDER_UNSUBSCRIBE_FAILED]:", error);
    return { ok: false, error: ERROR };
  }
}
