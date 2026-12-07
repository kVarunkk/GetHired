import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { reportError } from "@/helpers/posthog/report-error";
import { locationMatchingEnabled } from "@/helpers/jobs/location-feed";
import { suggestFeedChanges, type FeedSuggestion } from "@/helpers/jobs/feed-suggestions";
import { THIN_FEED_JOBS, type FeedAdvice } from "@/helpers/jobs/feed-advice-view";
import { refreshProfileAfterChange, type ProfileRefreshOutcome } from "@/helpers/user/queue-profile-refresh";

const DAY_MS = 24 * 60 * 60 * 1000;

// Not in the generated types until they are regenerated.
const admin = () => createServiceRoleClient() as unknown as SupabaseClient;

/**
 * Stores what a just-built feed of `matchCount` jobs calls for. Charges nobody.
 * Never throws: the feed itself is done.
 */
export async function saveFeedAdvice(userId: string, matchCount: number): Promise<FeedSuggestion[]> {
  try {
    let suggestions: FeedSuggestion[] = [];
    // Suggestions are tried with the location search, so they need it switched on.
    if (matchCount < THIN_FEED_JOBS && locationMatchingEnabled()) {
      suggestions = await suggestFeedChanges(admin(), userId).catch((error) => {
        reportError("[feed advice] couldn't work out suggestions", error);
        return [];
      });
    }
    const { error } = await admin()
      .from("feed_advice")
      .upsert({ user_id: userId, match_count: matchCount, suggestions, updated_at: new Date().toISOString() });
    if (error) throw error;
    return suggestions;
  } catch (error) {
    reportError("[feed advice] couldn't save", error);
    return [];
  }
}

/** The user's advice, read with their client. Null when their feed isn't thin or the read fails. */
export async function loadFeedAdvice(supabase: unknown, userId: string): Promise<FeedAdvice | null> {
  const { data, error } = await (supabase as SupabaseClient)
    .from("feed_advice")
    .select("match_count, suggestions, free_rebuild_granted_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) reportError("[feed advice] couldn't load", error);
  if (!data || data.match_count >= THIN_FEED_JOBS) return null;
  const granted = data.free_rebuild_granted_at;
  return {
    matchCount: data.match_count,
    suggestions: data.suggestions as FeedSuggestion[],
    rebuildIsFree: !granted || Date.now() - new Date(granted).getTime() > DAY_MS,
  };
}

export type ApplyResult =
  | { ok: true; free: boolean; refresh: ProfileRefreshOutcome }
  | { ok: false; error: string };

/**
 * Makes a suggested profile change and rebuilds the matches, free once a day.
 * Only a change we stored for this user is accepted, so the free rebuild can't
 * be had for any edit. `supabase` is the user's client; `userId` their session.
 */
export async function applyFeedSuggestion(
  supabase: unknown,
  userId: string,
  choice: { kind: string; value: string },
): Promise<ApplyResult> {
  const db = admin();
  const { data: row, error } = await db.from("feed_advice").select("suggestions").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  const suggestions = (row?.suggestions ?? []) as FeedSuggestion[];
  const chosen = suggestions.find((s) => "value" in s && s.kind === choice.kind && s.value === choice.value);
  if (!chosen || !("value" in chosen)) return { ok: false, error: "That suggestion is no longer available." };

  const column = chosen.kind === "role" ? "desired_roles" : "job_type";
  const user = supabase as SupabaseClient;
  const { data: profile, error: profileError } = await user.from("user_info").select(column).eq("user_id", userId).single();
  if (profileError) throw profileError;
  const current = ((profile as unknown as Record<string, string[] | null>)[column] ?? []) as string[];
  const { error: updateError } = await user
    .from("user_info")
    .update({ [column]: [...new Set([...current, chosen.value])] })
    .eq("user_id", userId);
  if (updateError) throw updateError;

  // Before queueing, so the rebuild finds it.
  const { data: free, error: grantError } = await db.rpc("grant_free_rebuild", { p_user_id: userId });
  if (grantError) reportError("[feed advice] couldn't grant the free rebuild", grantError);

  const { error: removeError } = await db
    .from("feed_advice")
    .update({ suggestions: suggestions.filter((s) => s !== chosen) })
    .eq("user_id", userId);
  if (removeError) reportError("[feed advice] couldn't remove the applied suggestion", removeError);

  return { ok: true, free: free === true, refresh: await refreshProfileAfterChange(userId) };
}
