import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { verifyReminderUnsubscribeToken } from "./reminder-unsubscribe-token";

/**
 * Turns off the user a signed link names, without a login. The token is the
 * only authority, so this goes through the service role and only ever sets
 * `is_promotion_active = false` on that one user. Idempotent.
 */
export async function unsubscribeFromReminders(token: string): Promise<{ ok: boolean }> {
  const userId = verifyReminderUnsubscribeToken(token);
  if (!userId) return { ok: false };
  const { data, error } = await createServiceRoleClient()
    .from("user_info")
    .update({ is_promotion_active: false })
    .eq("user_id", userId)
    .select("user_id");
  if (error) throw new Error(`Failed to unsubscribe from reminders: ${error.message}`);
  return { ok: (data?.length ?? 0) > 0 };
}
