import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { regionNames } from "@/helpers/locations/translate-locations";
import { foldName, nameKeys } from "@/helpers/locations/text";

/**
 * Cities as "City, State, Country" (see place.ts). The spelling comes from the
 * picker's list (`flat_locations`), the states from `location_coords`.
 */

export type ListedCity = { city: string | null; country: string | null };
export type PlaceOption = { label: string; city: string; countryCode?: string; admin1?: string; population: number };

const CHUNK = 50;
/** The most rows the API answers with. */
const MAX_ROWS = 1000;
const MAX_MATCHES = 200;
const MAX_RESULTS = 50;
const POPULAR_NAMES = 25;
/** The picker's list lacks some big cities (Surat, India). Smaller ones aren't added. */
const UNLISTED_MIN_POPULATION = 100_000;
const countryName = new Intl.DisplayNames(["en"], { type: "region" });

type CoordRow = { name: string; country_code: string; kind: string; admin1: string | null; population: number; source: string };

async function chunkRows(db: SupabaseClient, names: string[]): Promise<CoordRow[]> {
  const rows: CoordRow[] = [];
  for (let from = 0; ; from += MAX_ROWS) {
    const { data, error } = await db
      .from("location_coords")
      .select("name, country_code, kind, admin1, population, source")
      .in("name", names)
      .order("name")
      .order("country_code")
      .order("admin1")
      .range(from, from + MAX_ROWS - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as CoordRow[]));
    if ((data?.length ?? 0) < MAX_ROWS) return rows;
  }
}

const coordRows = async (db: SupabaseClient, names: string[]) =>
  (
    await Promise.all(
      Array.from({ length: Math.ceil(names.length / CHUNK) }, (_, i) =>
        chunkRows(db, names.slice(i * CHUNK, (i + 1) * CHUNK)),
      ),
    )
  ).flat();

let regions: Promise<Map<string, string>> | null = null;
const allRegions = (db: SupabaseClient) =>
  (regions ??= regionNames(db).catch((error) => {
    regions = null;
    throw error;
  }));

/** Every state a listed city is in. A city we have no data for is "City, Country". */
export async function placeOptions(db: SupabaseClient, listed: ListedCity[]): Promise<PlaceOption[]> {
  const pairs = listed.flatMap(({ city, country }) => {
    // A comma would read as the start of the state.
    const name = city?.split(",")[0].trim();
    return name && country ? [{ city: name, country }] : [];
  });
  if (!pairs.length) return [];

  const [rows, states] = await Promise.all([
    coordRows(db, [...new Set(pairs.flatMap((p) => [...nameKeys(p.city), foldName(p.country)]))]),
    allRegions(db),
  ]);
  const options = new Map<string, PlaceOption>();
  for (const { city, country } of pairs) {
    const countryCode = rows.find((r) => r.kind === "country" && r.name === foldName(country))?.country_code;
    const keys = nameKeys(city);
    const named = rows.filter((r) => r.kind === "city" && r.country_code === countryCode && keys.includes(r.name));
    // Another place's alternate name counts only when no place is really called this.
    const real = named.filter((r) => r.source !== "alias");
    const matches = real.length ? real : named;
    if (!matches.length) {
      const label = `${city}, ${country}`;
      if (!options.has(label)) options.set(label, { label, city, countryCode, population: 0 });
      continue;
    }
    for (const row of matches) {
      const state = states.get(`${row.country_code}.${row.admin1}`);
      const label = [city, ...(state && foldName(state) !== foldName(country) ? [state] : []), country].join(", ");
      if ((options.get(label)?.population ?? -1) < row.population) {
        options.set(label, { label, city, countryCode, admin1: row.admin1 ?? undefined, population: row.population });
      }
    }
  }
  for (const city of new Set(pairs.map((p) => p.city))) {
    const keys = nameKeys(city);
    const covered = new Set([...options.values()].filter((o) => o.city === city).map((o) => o.countryCode));
    for (const row of rows) {
      if (row.kind !== "city" || row.source === "alias" || row.population < UNLISTED_MIN_POPULATION) continue;
      if (!keys.includes(row.name) || covered.has(row.country_code)) continue;
      const country = countryName.of(row.country_code);
      if (!country) continue;
      const state = states.get(`${row.country_code}.${row.admin1}`);
      const label = [city, ...(state && foldName(state) !== foldName(country) ? [state] : []), country].join(", ");
      options.set(label, { label, city, countryCode: row.country_code, admin1: row.admin1 ?? undefined, population: row.population });
    }
  }
  return [...options.values()];
}

const biggestFirst = (a: PlaceOption, b: PlaceOption) => b.population - a.population;

async function listedCities(db: SupabaseClient, filter: string, limit = MAX_ROWS): Promise<ListedCity[]> {
  const { data, error } = await db.from("flat_locations").select("city, country").or(filter).limit(limit);
  if (error) throw error;
  return data ?? [];
}

/**
 * Countries and cities matching what was typed. `term` must already be free of
 * PostgREST syntax; `qualifiers` is the text after a comma ("portland, maine").
 */
export async function searchPlaces(db: SupabaseClient, term: string, qualifiers = ""): Promise<string[]> {
  const folded = foldName(term);
  // So a short prefix still finds the big cities among thousands of matches.
  const popular = await db
    .from("location_coords")
    .select("name")
    .eq("kind", "city")
    // Alternate spellings of one huge city would fill the whole list.
    .neq("source", "alias")
    .like("name", `${folded}%`)
    .order("population", { ascending: false })
    .limit(POPULAR_NAMES);
  if (popular.error) throw popular.error;
  const names = [...new Set((popular.data ?? []).map((row) => row.name as string))].filter((name) => name !== folded);

  const named = (list: string[]) => list.map((name) => `city.ilike."${name.replace(/["\*%]/g, "")}"`).join(",");
  const [exactly, known, contains, countries] = await Promise.all([
    listedCities(db, named([term])),
    names.length ? listedCities(db, named(names)) : [],
    // Any city containing it: a sample, since the big ones are found by name above.
    listedCities(db, `city.ilike."%${term}%"`, MAX_MATCHES),
    db.from("countries_and_cities").select("country").ilike("country", `${term}%`).order("country").limit(MAX_RESULTS),
  ]);
  if (countries.error) throw countries.error;

  const exact = (option: PlaceOption) => (foldName(option.city) === folded ? 0 : 1);
  const wanted = foldName(qualifiers).split(/[,\s]+/).filter(Boolean);
  const cities = (await placeOptions(db, [...exactly, ...known, ...contains]))
    .filter((option) => wanted.every((word) => foldName(option.label).includes(word)))
    .sort((a, b) => exact(a) - exact(b) || biggestFirst(a, b))
    .map((option) => option.label);
  const matched = wanted.length ? [] : (countries.data ?? []).flatMap((row) => (row.country ? [row.country] : []));
  return [...new Set([...matched, ...cities])].slice(0, MAX_RESULTS);
}

/** The biggest place of each name, for the picker before anything is typed. */
export async function biggestPlaces(db: SupabaseClient, cities: string[]): Promise<string[]> {
  const listed = await listedCities(db, cities.map((city) => `city.eq."${city}"`).join(","));
  const options = (await placeOptions(db, listed)).sort(biggestFirst);
  return cities.map((city) => options.find((option) => foldName(option.city) === foldName(city))?.label ?? city);
}
