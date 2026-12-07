import type { SupabaseClient } from "@supabase/supabase-js";
import { reportError } from "@/helpers/posthog/report-error";

/**
 * A free AI Smart Search: the first one after finishing onboarding the first
 * time ever, or the rebuild after accepting a feed suggestion. The database
 * grants both and users can only read the flags. A failed check means no free
 * search, never a failed run.
 */
export async function hasFreeSearch(supabase: unknown, userId: string): Promise<boolean> {
  // Not in the generated types until they are regenerated.
  const flag = async (table: string, column: string) => {
    const { data, error } = await (supabase as SupabaseClient).from(table).select(column).eq("user_id", userId).maybeSingle();
    if (error) reportError("[free search] couldn't check", error);
    return (data as Record<string, unknown> | null)?.[column] === true;
  };
  const [first, rebuild] = await Promise.all([
    flag("applicant_onboarding", "free_search_available"),
    flag("feed_advice", "free_rebuild_available"),
  ]);
  return first || rebuild;
}

/** Uses the free search up. True: this search is not charged. Only one caller can get true. */
export async function claimFreeSearch(supabase: unknown, userId: string): Promise<boolean> {
  const { data, error } = await (supabase as SupabaseClient).rpc("claim_free_search", { p_user_id: userId });
  if (error) reportError("[free search] couldn't claim", error);
  return data === true;
}
