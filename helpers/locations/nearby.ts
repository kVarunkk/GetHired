import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { expandLocations } from "./aliases";
import { translateLocations } from "./translate-locations";
import { parsePlace } from "./place";
import { foldName } from "./text";

/** Default distance for "this city and its surroundings" (LM-REQ-011). */
export const DEFAULT_RADIUS_KM = 80;
/** The wider steps the feed widens to when too few jobs are found (LM-REQ-024). */
export const WIDE_RADIUS_KM = 250;

export type UserPlaces = {
  /** The picked cities and every place near them, as GeoNames ids. */
  placeIds: number[];
  /** Distance in km from the nearest picked city, by place id. Picked cities are 0. */
  distanceKm: Record<number, number>;
  /** Countries the user picked. */
  countryCodes: string[];
  /** Countries of the picked cities (a Seattle user: US). Used for remote jobs and for widening. */
  cityCountryCodes: string[];
  wantsRemote: boolean;
  /** Entries that name no place we know. */
  unresolved: string[];
};

type CoordRow = {
  name: string;
  kind: string;
  country_code: string;
  admin1: string | null;
  geoname_id: number | null;
  population: number;
  source: string;
};

const unique = <T>(values: T[]) => [...new Set(values)];

/** Namesakes smaller than this share of the largest are never meant. */
const COMPARABLE_SIZE = 0.1;

/**
 * What a user's places mean (LM-REQ-010 to 013). Each entry is, in this order:
 * the "Remote" option, a country, a city, or free text for the translator.
 * Among places of comparable size, one really called that beats one that only
 * has it as another name (Stanford, not Stanford-le-Hope). A
 * city found in several countries of comparable size takes the one the picker
 * lists it under, then the one of the user's other places, then the largest (a
 * user with US cities who picks London means the one in England).
 *
 * Throws when the place tables can't be read, so a stored feed is kept.
 */
export async function expandUserPlaces(places: string[], radiusKm: number = DEFAULT_RADIUS_KM): Promise<UserPlaces> {
  const entries = unique(places.map(foldName).filter(Boolean));
  const result: UserPlaces = {
    placeIds: [],
    distanceKm: {},
    countryCodes: [],
    cityCountryCodes: [],
    wantsRemote: entries.includes("remote"),
    unresolved: [],
  };
  const named = entries.filter((entry) => entry !== "remote");
  if (named.length === 0) return result;

  // Not in the generated types until the migration is applied and they are regenerated.
  const admin = createServiceRoleClient() as unknown as SupabaseClient;
  const parsed = new Map(named.map((entry) => [entry, parsePlace(entry)]));
  const groups = new Map<string, Set<string>>();
  await Promise.all(
    named.map(async (entry) =>
      groups.set(entry, new Set((await expandLocations([parsed.get(entry)!.city])).map(foldName))),
    ),
  );
  const statedCountries = [...parsed.values()].flatMap((place) => (place.country ? [place.country] : []));

  const { data, error } = await admin
    .from("location_coords")
    .select("name, kind, country_code, admin1, geoname_id, population, source")
    .in("name", unique([...[...groups.values()].flatMap((group) => [...group]), ...statedCountries]));
  if (error) throw error;
  const rows = (data ?? []) as CoordRow[];

  const regions = await regionsOf(admin, rows, [...parsed.values()]);
  const cities: { entry: string; candidates: CoordRow[] }[] = [];
  const unknown: string[] = [];
  for (const entry of named) {
    const place = parsed.get(entry)!;
    const matches = rows.filter((row) => groups.get(entry)!.has(row.name));
    const country = matches.find((row) => row.kind === "country");
    let candidates = matches.filter((row) => row.kind === "city" && row.geoname_id !== null);
    if (place.country) {
      // The entry says which country, and maybe which region, it means.
      const code = rows.find((row) => row.kind === "country" && row.name === place.country)?.country_code;
      candidates = candidates.filter((row) => row.country_code === code);
      const inRegion = candidates.filter((row) => place.region && regions.get(`${code}.${row.admin1}`)?.includes(place.region));
      if (inRegion.length) candidates = inRegion;
      if (candidates.length) cities.push({ entry, candidates });
      else unknown.push(entry);
    } else if (country) result.countryCodes.push(country.country_code);
    else if (candidates.length) cities.push({ entry, candidates });
    else unknown.push(entry);
  }

  // Neither the picker nor the user's other places can choose a small namesake.
  for (const city of cities) {
    const largest = Math.max(...city.candidates.map((row) => row.population));
    const comparable = city.candidates.filter((row) => row.population >= largest * COMPARABLE_SIZE);
    const ownName = comparable.filter((row) => row.source !== "alias");
    city.candidates = ownName.length ? ownName : comparable;
  }

  const ambiguous = cities.filter((city) => unique(city.candidates.map((row) => row.country_code)).length > 1);
  const listed = ambiguous.length ? await pickerCountries(admin, ambiguous.map((city) => city.entry)) : new Map<string, string[]>();
  const narrow = (rowsToNarrow: CoordRow[], codes: string[]) => {
    const kept = rowsToNarrow.filter((row) => codes.includes(row.country_code));
    return kept.length ? kept : rowsToNarrow;
  };
  for (const city of cities) city.candidates = narrow(city.candidates, listed.get(city.entry) ?? []);
  const clues = unique([
    ...result.countryCodes,
    ...cities.flatMap(({ candidates }) => (unique(candidates.map((r) => r.country_code)).length === 1 ? [candidates[0].country_code] : [])),
  ]);
  const picked = cities.map(({ candidates }) => [...narrow(candidates, clues)].sort((a, b) => b.population - a.population)[0]);
  const originIds = picked.map((row) => row.geoname_id!);
  result.cityCountryCodes.push(...picked.map((row) => row.country_code));

  if (unknown.length) {
    try {
      const translations = await translateLocations(admin, unknown);
      for (const entry of unknown) {
        const translation = translations.get(entry);
        if (translation?.placeIds.length) {
          originIds.push(...translation.placeIds);
          result.cityCountryCodes.push(...translation.countryCodes);
        } else if (translation?.countryCodes.length) result.countryCodes.push(...translation.countryCodes);
        else result.unresolved.push(entry);
      }
    } catch (translateError) {
      // The places that did resolve still make a feed.
      await eventCaptureServerException({ error: translateError, distinctId: "server", properties: { flow: "translate_user_places" } });
      result.unresolved.push(...unknown);
    }
  }

  if (originIds.length) {
    const { data: near, error: rpcError } = await admin.rpc("nearby_place_ids", {
      p_origin_ids: originIds,
      p_radius_km: radiusKm,
    });
    if (rpcError) throw rpcError;
    Object.assign(result.distanceKm, near ?? {});
    for (const id of originIds) result.distanceKm[id] = 0;
    result.placeIds = Object.keys(result.distanceKm).map(Number);
  }

  result.countryCodes = unique(result.countryCodes).sort();
  result.cityCountryCodes = unique(result.cityCountryCodes).sort();
  return result;
}

/** The names each region goes by (its name and code), read only when an entry states a region. */
async function regionsOf(admin: SupabaseClient, rows: CoordRow[], places: { region?: string }[]): Promise<Map<string, string[]>> {
  if (!places.some((place) => place.region)) return new Map();
  const { data, error } = await admin
    .from("location_regions")
    .select("country_code, admin1, name")
    .in("country_code", unique(rows.map((row) => row.country_code)))
    .in("admin1", unique(rows.flatMap((row) => row.admin1 ?? [])));
  if (error) throw error;
  return new Map(
    ((data ?? []) as { country_code: string; admin1: string; name: string }[]).map((region) => [
      `${region.country_code}.${region.admin1}`,
      [foldName(region.name), region.admin1.toLowerCase()],
    ]),
  );
}

/** The countries the location picker lists each city under, as ISO codes. Two queries for any number of cities. */
async function pickerCountries(admin: SupabaseClient, entries: string[]): Promise<Map<string, string[]>> {
  // Quoted in the filter, and without wildcards: a name holding these is never a picker city.
  const filter = entries.map((entry) => `city.ilike."${entry.replace(/["\\%_*]/g, "")}"`).join(",");
  const { data, error } = await admin.from("flat_locations").select("city, country").or(filter);
  if (error) throw error;
  const rows = (data ?? []) as { city: string | null; country: string | null }[];
  const names = unique(rows.map((row) => foldName(row.country ?? "")).filter(Boolean));
  if (names.length === 0) return new Map();

  const { data: codes, error: codeError } = await admin
    .from("location_coords")
    .select("name, country_code")
    .eq("kind", "country")
    .in("name", names);
  if (codeError) throw codeError;
  const codeOf = new Map((codes ?? []).map((row: { name: string; country_code: string }) => [row.name, row.country_code]));

  return new Map(
    entries.map((entry) => [
      entry,
      unique(rows.flatMap((row) => (foldName(row.city ?? "") === entry ? (codeOf.get(foldName(row.country ?? "")) ?? []) : []))),
    ]),
  );
}
