/**
 * Fills `all_jobs.place_ids`, `country_codes` and `remote_country_codes` for
 * active jobs not translated yet, whatever inserted them. Server only.
 */
import type { LanguageModel } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { combineTranslations } from "./job-places";
import { translateLocations } from "./translate-locations";

const CONCURRENCY = 10;

export async function resolvePendingJobs(
  db: SupabaseClient,
  { limit = 200, model }: { limit?: number; model?: LanguageModel } = {},
): Promise<{ resolved: number; skipped: number }> {
  const { data, error } = await db
    .from("all_jobs")
    .select("id, locations")
    .eq("status", "active")
    .is("places_resolved_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const jobs = (data ?? []) as { id: string; locations: string[] | null }[];
  if (jobs.length === 0) return { resolved: 0, skipped: 0 };

  const translations = await translateLocations(db, jobs.flatMap((job) => job.locations ?? []), { model });

  // A job with a string the model skipped stays pending for the next run.
  const ready = jobs.flatMap((job) => {
    const strings = (job.locations ?? []).map((s) => s.trim()).filter(Boolean);
    if (!strings.every((s) => translations.has(s))) return [];
    return [{ id: job.id, ...combineTranslations(strings.map((s) => translations.get(s)!)) }];
  });

  const resolvedAt = new Date().toISOString();
  for (let i = 0; i < ready.length; i += CONCURRENCY) {
    await Promise.all(
      ready.slice(i, i + CONCURRENCY).map(async ({ id, ...columns }) => {
        const { error: updateError } = await db
          .from("all_jobs")
          .update({ ...columns, places_resolved_at: resolvedAt })
          .eq("id", id);
        if (updateError) throw updateError;
      }),
    );
  }
  return { resolved: ready.length, skipped: jobs.length - ready.length };
}
