/**
 * Loads `location_coords` from GeoNames (LM-REQ-002). Dry run unless `--apply`.
 *
 *   npx tsx --env-file=.env scripts/load-location-coords.ts --geonames <dir> [--apply]
 *
 * `<dir>` holds `cities1000.txt` and `countryInfo.txt` from
 * https://download.geonames.org/export/dump/. Re-runnable: rows are upserted by
 * (name, country_code), except `manual` rows, which are never overwritten.
 * Prints the rows marked for review and the picker cities (`flat_locations`)
 * that have no row, so they can be fixed by hand. Uses NEXT_PUBLIC_SUPABASE_URL
 * and SERVICE_ROLE_KEY. The table comes from
 * supabase/migrations/20261207120000_location_matching.sql.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { foldName } from "../helpers/locations/text";
import { buildCoordRows, parseCities, parseCountryInfo } from "./location-coords-lib";

const CHUNK = 2000;

async function main() {
  const dirIndex = process.argv.indexOf("--geonames");
  const dir = dirIndex >= 0 ? process.argv[dirIndex + 1] : undefined;
  if (!dir) throw new Error("Pass --geonames <dir> (holds cities1000.txt and countryInfo.txt)");
  const apply = process.argv.includes("--apply");

  const rows = buildCoordRows(
    parseCities(readFileSync(join(dir, "cities1000.txt"), "utf8")),
    parseCountryInfo(readFileSync(join(dir, "countryInfo.txt"), "utf8")),
  );
  const review = rows.filter((r) => r.needs_review);
  console.log(`${rows.length} rows (${rows.filter((r) => r.kind === "city").length} cities), ${review.length} marked for review.`);

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Picker cities with no row.
  const known = new Set(rows.map((r) => r.name));
  const missing = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("flat_locations").select("city").range(from, from + 999);
    if (error) throw error;
    for (const { city } of data ?? []) if (city && !known.has(foldName(city))) missing.add(city);
    if ((data?.length ?? 0) < 1000) break;
  }
  console.log(`${missing.size} picker cities have no row:`, [...missing].slice(0, 40).join(", "));

  if (!apply) {
    console.log("Dry run. Pass --apply to write.");
    return;
  }
  const { data: manual, error: manualError } = await admin.from("location_coords").select("name, country_code").eq("source", "manual");
  if (manualError) throw manualError;
  const protectedKeys = new Set((manual ?? []).map((m) => `${m.name}\u0000${m.country_code}`));
  const writable = rows.filter((r) => !protectedKeys.has(`${r.name}\u0000${r.country_code}`));
  for (let i = 0; i < writable.length; i += CHUNK) {
    const { error } = await admin.from("location_coords").upsert(writable.slice(i, i + CHUNK), { onConflict: "name,country_code" });
    if (error) throw error;
  }
  console.log(`Wrote ${writable.length} rows.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
