import type { SupabaseClient } from "@supabase/supabase-js";
import type { FeedStatusRow } from "@/components/feed-status";

/**
 * The applicant's AI feed run, read with the jobs so the page knows its state
 * before the client's cached profile does. Null when it can't be read: the page
 * then waits for the profile.
 */
export async function loadFeedStatus(supabase: SupabaseClient, userId: string): Promise<FeedStatusRow | null> {
  const { data } = await supabase
    .from("user_info")
    .select("relevant_jobs_update_status, relevance_started_at, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}
