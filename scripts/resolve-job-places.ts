/**
 * Translates job locations into place ids and country codes.
 *
 *   npx tsx --env-file=.env scripts/resolve-job-places.ts --sample 100
 *   npx tsx --env-file=.env scripts/resolve-job-places.ts --apply
 *
 * `--sample N` reads N distinct location strings of active jobs with the model
 * and prints what would be saved. It writes nothing and needs no new tables, so
 * it can run before the migration. `--always "text"` adds a string to the sample.
 * `--apply` fills every active job not translated yet and needs
 * 20261207150000_location_places.sql. Both call a paid model.
 */
import { createServiceRoleClient } from "../lib/supabase/service-role";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePendingJobs } from "../helpers/locations/resolve-job-places";
import { checkReadings, readLocations } from "../helpers/locations/translate-locations";

const db = createServiceRoleClient() as unknown as SupabaseClient;
const argument = (name: string) => process.argv.flatMap((a, i) => (a === name ? [process.argv[i + 1]] : []));

async function sample(size: number) {
  const strings = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("all_jobs").select("locations").eq("status", "active").order("id").range(from, from + 999);
    if (error) throw error;
    for (const job of data) for (const text of job.locations ?? []) if (text.trim()) strings.add(text.trim());
    if (data.length < 1000) break;
  }
  const always = argument("--always");
  const rest = [...strings].filter((s) => !always.includes(s));
  // Evenly spread over the sorted list, so a rerun reads the same strings.
  rest.sort();
  const step = rest.length / Math.max(0, size - always.length);
  const picked = [...always, ...Array.from({ length: size - always.length }, (_, i) => rest[Math.floor(i * step)])];

  let input = 0;
  let output = 0;
  const readings = await readLocations(picked, undefined, (usage) => {
    input += usage.inputTokens ?? 0;
    output += usage.outputTokens ?? 0;
  });
  const checked = await checkReadings(db, readings);

  const ids = [...new Set([...checked.values()].flatMap((t) => t.placeIds))];
  const names = new Map<number, string>();
  if (ids.length) {
    const { data, error } = await db.from("location_coords").select("geoname_id, name, source").in("geoname_id", ids);
    if (error) throw error;
    // The city's real name where there is one, not an alternate spelling.
    for (const row of data) if (row.source === "geonames" || !names.has(row.geoname_id)) names.set(row.geoname_id, row.name);
  }
  for (const text of picked) {
    const t = checked.get(text);
    console.log(
      JSON.stringify(text),
      "=>",
      t
        ? [
            t.placeIds.map((id) => names.get(id) ?? id).join("+"),
            t.countryCodes.join("+"),
            t.remote ? `remote ${t.remoteCountryCodes.join("+") || "(no country)"}` : "",
          ].filter(Boolean).join(" | ") || "unknown"
        : "SKIPPED BY MODEL",
    );
  }
  console.log(`${picked.length} of ${strings.size} distinct strings. Tokens: ${input} in, ${output} out.`);
}

async function apply() {
  let total = 0;
  let failures = 0;
  for (;;) {
    try {
      const { resolved, skipped } = await resolvePendingJobs(db, { limit: 500 });
      total += resolved;
      failures = 0;
      console.log(`${total} jobs translated (${skipped} skipped in the last batch)`);
      if (resolved === 0) return;
    } catch (error) {
      // A failed batch wrote nothing it can't redo.
      if (++failures === 5) throw error;
      console.warn("Batch failed, retrying:", error instanceof Error ? error.message : error);
    }
  }
}

const size = Number(argument("--sample")[0]);
const run = process.argv.includes("--apply") ? apply() : size > 0 ? sample(size) : Promise.reject(new Error("Pass --sample N or --apply"));
run.catch((error) => {
  console.error(error);
  process.exit(1);
});
