import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { reportError } from "@/helpers/posthog/report-error";
import { hasFreeSearch } from "@/helpers/ai/free-search";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { locationMatchingEnabled } from "@/helpers/jobs/location-feed";
import { suggestFeedChanges, type FeedSuggestion, type SuggestionTrace } from "@/helpers/jobs/feed-suggestions";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { PostHogEvent } from "@/utils/types";
import { THIN_FEED_JOBS, type FeedAdvice } from "@/helpers/jobs/feed-advice-view";
import { refreshProfileAfterChange, type ProfileRefreshOutcome } from "@/helpers/user/queue-profile-refresh";

const DAY_MS = 24 * 60 * 60 * 1000;
const KINDS = ["job_type", "role", "add_places", "skills"];

// Not in the generated types until they are regenerated.
const admin = () => createServiceRoleClient() as unknown as SupabaseClient;

/**
 * Stores what a just-built feed of `matchCount` jobs calls for. Charges nobody.
 * Never throws: the feed itself is done.
 */
export async function saveFeedAdvice(userId: string, matchCount: number): Promise<FeedSuggestion[]> {
  try {
    let suggestions: FeedSuggestion[] = [];
    let trace: SuggestionTrace | null = null;
    let failure: string | null = null;
    const thin = matchCount < THIN_FEED_JOBS;
    const enabled = locationMatchingEnabled();
    // Suggestions are tried with the location search, so they need it switched on.
    if (thin && enabled) {
      suggestions = await suggestFeedChanges(admin(), userId, (t) => (trace = t)).catch((error) => {
        failure = error instanceof Error ? error.message : String(error);
        reportError("[feed advice] couldn't work out suggestions", error);
        return [];
      });
    }
    // Why a thin feed got the advice it did, or none: an empty list alone can't say.
    if (thin) {
      await eventCaptureServer({
        event: PostHogEvent.FeedAdviceComputed,
        distinctId: userId,
        properties: {
          match_count: matchCount,
          reason: !enabled ? "location_matching_off" : failure ? "failed" : (trace as SuggestionTrace | null)?.outcome ?? "unknown",
          failure,
          ...(trace as SuggestionTrace | null),
        },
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
  const db = supabase as SupabaseClient;
  const { data, error } = await db
    .from("feed_advice")
    .select("match_count, suggestions, free_rebuild_granted_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) reportError("[feed advice] couldn't load", error);
  if (!data || data.match_count >= THIN_FEED_JOBS) return null;
  const { data: profile, error: profileError } = await db
    .from("user_info")
    .select("top_skills, preferred_locations")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) reportError("[feed advice] couldn't load the profile", profileError);
  const granted = data.free_rebuild_granted_at;
  const canGrant = !granted || Date.now() - new Date(granted).getTime() > DAY_MS;
  return {
    matchCount: data.match_count,
    // Rows saved earlier may hold a kind we no longer suggest.
    suggestions: (data.suggestions as FeedSuggestion[]).filter((s) => KINDS.includes(s.kind)),
    // A free search not used up yet also makes the next rebuild free.
    rebuildIsFree: canGrant || (await hasFreeSearch(db, userId)),
    skills: profile?.top_skills ?? [],
    locations: profile?.preferred_locations ?? [],
  };
}

export type ApplyResult =
  | { ok: true; free: boolean; refresh: ProfileRefreshOutcome }
  | { ok: false; error: string };

export type FeedChanges = {
  /** Suggested roles and job types to add. */
  picks: { kind: string; value: string }[];
  /** The whole new list, when the user filled in that suggestion. */
  skills?: string[];
  locations?: string[];
};

const GONE = { ok: false, error: "That suggestion is no longer available." } as const;

/**
 * Makes the chosen profile changes and rebuilds the matches once, free once a
 * day. Only suggestions we stored for this user are accepted, and a list must
 * add something, so the free rebuild can't be had for any edit. `supabase` is
 * the user's client; `userId` their session.
 */
export async function applyFeedChanges(supabase: unknown, userId: string, changes: FeedChanges): Promise<ApplyResult> {
  const db = admin();
  const { data: row, error } = await db.from("feed_advice").select("suggestions").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  const suggestions = (row?.suggestions ?? []) as FeedSuggestion[];

  const picked = changes.picks.map((pick) =>
    suggestions.find((s) => "value" in s && s.kind === pick.kind && s.value === pick.value),
  );
  const asksSkills = suggestions.find((s) => s.kind === "skills");
  const asksPlaces = suggestions.find((s) => s.kind === "add_places");
  if (picked.includes(undefined) || (changes.skills && !asksSkills) || (changes.locations && !asksPlaces)) return GONE;

  const user = supabase as SupabaseClient;
  const { data: profile, error: profileError } = await user
    .from("user_info")
    .select("desired_roles, job_type, top_skills, preferred_locations")
    .eq("user_id", userId)
    .single();
  if (profileError) throw profileError;
  const current = (column: string) => (profile as unknown as Record<string, string[] | null>)[column] ?? [];

  const update: Record<string, string[]> = {};
  const applied = new Set<FeedSuggestion>();
  for (const suggestion of picked) {
    if (!suggestion || !("value" in suggestion)) continue;
    const column = suggestion.kind === "role" ? "desired_roles" : "job_type";
    update[column] = [...new Set([...(update[column] ?? current(column)), suggestion.value])];
    applied.add(suggestion);
  }

  const fill = (column: string, next: string[], suggestion: FeedSuggestion) => {
    const have = new Set(current(column).map((value) => value.toLowerCase()));
    if (!next.some((value) => !have.has(value.toLowerCase()))) return;
    update[column] = next;
    applied.add(suggestion);
  };
  if (changes.skills && asksSkills) fill("top_skills", changes.skills, asksSkills);
  if (changes.locations && asksPlaces) {
    fill("preferred_locations", await canonicalizeLocations(changes.locations), asksPlaces);
  }
  if (applied.size === 0) return { ok: false, error: "Add something new first." };

  const { error: updateError } = await user.from("user_info").update(update).eq("user_id", userId);
  if (updateError) throw updateError;

  // Before queueing, so the rebuild finds it.
  const { data: free, error: grantError } = await db.rpc("grant_free_rebuild", { p_user_id: userId });
  if (grantError) reportError("[feed advice] couldn't grant the free rebuild", grantError);

  const { error: removeError } = await db
    .from("feed_advice")
    .update({ suggestions: suggestions.filter((s) => !applied.has(s)) })
    .eq("user_id", userId);
  if (removeError) reportError("[feed advice] couldn't remove the applied suggestions", removeError);

  return { ok: true, free: free === true, refresh: await refreshProfileAfterChange(userId) };
}
