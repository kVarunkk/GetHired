/**
 * Runs the location search for every distinct set of places users have, with
 * one such user's embedding, and reports what is wrong. Reads only: no feed is
 * saved and no AI rerank runs. (A place no table knows is sent to the
 * translator, which saves its answer.)
 *
 *   npx tsx --env-file=.env scripts/replay-location-feeds.ts
 */
// First: the alias lookup needs Next's cache.
import "./next-cache-shim";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyLocationTiers, matchJobsByLocation, type JobPlaces } from "../helpers/jobs/location-feed";
import { expandUserPlaces } from "../helpers/locations/nearby";
import { createServiceRoleClient } from "../lib/supabase/service-role";

const db = createServiceRoleClient() as unknown as SupabaseClient;

async function usersByPlaces() {
  const sets = new Map<string, { userId: string; places: string[]; users: number }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("user_info")
      .select("user_id, preferred_locations")
      .not("embedding_new", "is", null)
      .order("user_id")
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data) {
      const places: string[] = row.preferred_locations ?? [];
      if (places.length === 0) continue;
      const key = [...places].sort().join(" | ");
      const known = sets.get(key);
      if (known) known.users++;
      else sets.set(key, { userId: row.user_id, places, users: 1 });
    }
    if (data.length < 1000) return sets;
  }
}

async function main() {
  const sets = await usersByPlaces();
  const times: number[] = [];
  const scopes: Record<string, number> = {};
  const problems: string[] = [];
  const unresolved = new Set<string>();
  let jobs = 0;
  let wrong = 0;
  let acrossBorder = 0;
  let done = 0;

  for (const [key, { userId, places, users }] of sets) {
    try {
      for (const entry of (await expandUserPlaces(places)).unresolved) unresolved.add(entry);
      const { data: user, error } = await db.from("user_info").select("embedding_new").eq("user_id", userId).single();
      if (error) throw error;
      const started = Date.now();
      const match = await matchJobsByLocation(db, places, { embedding: user.embedding_new });
      times.push(Date.now() - started);
      const scope = match?.scope ?? "worldwide (nothing known)";
      scopes[scope] = (scopes[scope] ?? 0) + 1;
      if (!match) continue;
      if (match.ids.length < 10) problems.push(`short (${match.ids.length} jobs, ${users} users): ${key}`);

      const tiered = await applyLocationTiers(db, match.ids.map((id) => ({ id })), match.context);
      const { data: rows, error: rowsError } = await db
        .from("all_jobs")
        .select("id, place_ids, country_codes, remote_country_codes")
        .in("id", match.ids);
      if (rowsError) throw rowsError;
      const byId = new Map((rows as (JobPlaces & { id: string })[]).map((row) => [row.id, row]));
      const countries = match.context.countryCodes;
      let wrongHere = 0;
      for (const { id, location_tier } of tiered) {
        const job = byId.get(id)!;
        jobs++;
        // Remote-only users get remote jobs from anywhere.
        if (countries.length === 0) {
          if (job.remote_country_codes === null) wrongHere++;
          continue;
        }
        const remote = job.remote_country_codes;
        const open = [...(job.country_codes ?? []), ...(remote ?? [])].some((c) => c === "*" || countries.includes(c));
        if (open || (remote && remote.length === 0)) continue;
        // A nearby place can be over a border (Seattle and Vancouver).
        if (location_tier === "city" || location_tier === "nearby") acrossBorder++;
        else wrongHere++;
      }
      wrong += wrongHere;
      if (wrongHere) problems.push(`${wrongHere} jobs outside the user's countries: ${key}`);
    } catch (error) {
      problems.push(`FAILED ${key}: ${error instanceof Error ? error.message : JSON.stringify(error)}`);
    }
    if (++done % 50 === 0) console.log(`${done} / ${sets.size}`);
  }

  times.sort((a, b) => a - b);
  const at = (share: number) => times[Math.min(times.length - 1, Math.floor(share * times.length))];
  console.log(`${sets.size} place combinations. ${jobs} jobs returned, ${wrong} outside the user's countries, ${acrossBorder} nearby over a border.`);
  console.log(`Search time ms: median ${at(0.5)}, 95th ${at(0.95)}, worst ${times.at(-1)}.`);
  console.log("Scopes:", scopes);
  console.log("Entries not understood:", [...unresolved]);
  console.log(`${problems.length} problems:\n  ${problems.join("\n  ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
