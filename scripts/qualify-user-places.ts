/**
 * Rewrites saved preferred locations from "Bengaluru" to
 * "Bengaluru, Karnataka, India". Run it only once the app that reads the long
 * form is deployed: older code matches the whole value and would find nothing.
 *
 *   npx tsx --conditions=react-server --env-file=.env scripts/qualify-user-places.ts
 *   ... --include-dominant                 also names where one city dwarfs the rest (London)
 *   ... --apply --backup <file.json>       write, saving the old values first
 *
 * Without --apply it only prints what would change.
 */
import { writeFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "../lib/supabase/service-role";
import { placeOptions } from "../helpers/locations/search-places";
import { foldName, nameKeys } from "../helpers/locations/text";
import { regionNames } from "../helpers/locations/translate-locations";

const db = createServiceRoleClient() as unknown as SupabaseClient;

/** Read by hand in the 2026-12-09 dry run: one small place has the name, but a user hardly meant it. */
const SKIP = new Set(["Hampshire", "Germania"]);
/** The rule below can't see these: the data files them under another name. */
const KNOWN: Record<string, string> = {
  "New York": "New York, New York, United States",
  Bangalore: "Bengaluru, Karnataka, India",
};

async function qualify(value: string, states: Set<string>, includeDominant: boolean): Promise<string | null> {
  if (value.includes(",") || SKIP.has(value) || foldName(value) === "remote") return null;
  if (KNOWN[value]) return includeDominant ? KNOWN[value] : null;

  const keys = nameKeys(value);
  const [listed, coords] = await Promise.all([
    db.from("flat_locations").select("city, country").eq("city", value),
    db.from("location_coords").select("kind, country_code, admin1, population, source").in("name", keys),
  ]);
  if (listed.error) throw listed.error;
  if (coords.error) throw coords.error;
  if (coords.data.some((row) => row.kind === "country")) return null;

  const cities = coords.data
    .filter((row) => row.kind === "city" && row.source !== "alias")
    .sort((a, b) => b.population - a.population);
  const [biggest, next] = cities;
  if (!biggest || (states.has(foldName(value)) && biggest.population < 500_000)) return null;

  const options = await placeOptions(db, listed.data);
  const match = options.find((o) => o.countryCode === biggest.country_code && o.admin1 === biggest.admin1);
  if (!match) return null;
  if (cities.length === 1 && options.length === 1) return match.label;
  const dwarfs = biggest.population > 500_000 && biggest.population >= 10 * Math.max(1, next?.population ?? 0);
  return includeDominant && dwarfs ? match.label : null;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const backup = process.argv[process.argv.indexOf("--backup") + 1];
  if (apply && (!process.argv.includes("--backup") || !backup)) throw new Error("--apply needs --backup <file.json>");

  const users: { user_id: string; preferred_locations: string[] }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("user_info")
      .select("user_id, preferred_locations")
      .not("preferred_locations", "is", null)
      .order("user_id")
      .range(from, from + 999);
    if (error) throw error;
    users.push(...data);
    if (data.length < 1000) break;
  }

  const states = new Set([...(await regionNames(db)).values()].map(foldName));
  const renames = new Map<string, string>();
  for (const value of new Set(users.flatMap((user) => user.preferred_locations))) {
    const label = await qualify(value, states, process.argv.includes("--include-dominant"));
    if (label) renames.set(value, label);
  }

  const changes = users
    .filter((user) => user.preferred_locations.some((value) => renames.has(value)))
    .map((user) => ({ ...user, next: [...new Set(user.preferred_locations.map((v) => renames.get(v) ?? v))] }));
  for (const [from, to] of renames) console.log(`${from} -> ${to}`);
  console.log(`${renames.size} names, ${changes.length} of ${users.length} users`);
  if (!apply) return;

  writeFileSync(backup, JSON.stringify(users, null, 1), { flag: "wx" });
  for (const { user_id, preferred_locations, next } of changes) {
    // Only if unchanged since it was read, so a user's own edit wins.
    const { error } = await db
      .from("user_info")
      .update({ preferred_locations: next })
      .eq("user_id", user_id)
      .contains("preferred_locations", preferred_locations)
      .containedBy("preferred_locations", preferred_locations);
    if (error) throw error;
  }
  console.log(`Written. Old values: ${backup}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
