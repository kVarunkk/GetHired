import "server-only";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { placeOptions } from "@/helpers/locations/search-places";
import { foldName, nameKeys } from "@/helpers/locations/text";
import { checkReadings, readLocations } from "@/helpers/locations/translate-locations";
import { reportError } from "@/helpers/posthog/report-error";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { SupabaseClient } from "@supabase/supabase-js";

// A resume's location is whatever it says, often a street address. Only a place
// from the location list is offered (OB-REQ-120 to 122): cities from the
// `flat_locations` view, countries from `countries_and_cities`.

const MAX_PARTS = 8;
const MAX_PART_CHARS = 60;
const PART_SEPARATORS = /[,;|/\n\r•·]|\s[-–—]\s/;

/**
 * A part goes into a PostgREST `or` filter on a service role client, so its
 * syntax characters and wildcards are removed.
 */
const clean = (part: string) =>
  part
    .replace(/[()"\\*%_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const isName = (part: string) => part.length >= 2 && part.length <= MAX_PART_CHARS && /\p{L}/u.test(part);

/** Without the postcode or house number at either end ("Liverpool L1 4SW"). */
function withoutNumbers(part: string): string {
  const words = part.split(" ");
  while (words.length && /\d/.test(words[0])) words.shift();
  while (words.length && /\d/.test(words[words.length - 1])) words.pop();
  return words.join(" ");
}

/** Whole parts of the address, never single words of a street name. */
function addressParts(raw: string): string[] {
  const parts = raw
    .split(PART_SEPARATORS)
    .map(clean)
    .flatMap((part) => [part, withoutNumbers(part)])
    .filter(isName);
  return [...new Set(parts)].slice(0, MAX_PARTS * 2);
}

/** ilike with no wildcard: the whole value, in any case. */
const anyOf = (column: "city" | "country", names: string[]) =>
  names.map((name) => `${column}.ilike."${name}"`).join(",");

/** The first of `names`, which are in order of preference, as the list spells it. */
function firstListed(names: string[], values: (string | null)[]): string | null {
  const listed = new Map<string, string>();
  for (const value of values) {
    if (value) listed.set(value.toLowerCase(), value);
  }
  for (const name of names) {
    const match = listed.get(name.toLowerCase());
    if (match) return match;
  }
  return null;
}

async function findCity(names: string[]): Promise<string | null> {
  const { data, error } = await createServiceRoleClient()
    .from("flat_locations")
    .select("city")
    .or(anyOf("city", names));
  if (error) throw error;
  return firstListed(names, (data ?? []).map((row) => row.city));
}

/**
 * From the table with one row per country. The view repeats a country for each
 * of its cities, so the row limit could cut off the one wanted.
 */
async function findCountry(names: string[]): Promise<string | null> {
  const { data, error } = await createServiceRoleClient()
    .from("countries_and_cities")
    .select("country")
    .or(anyOf("country", names));
  if (error) throw error;
  return firstListed(names, (data ?? []).map((row) => row.country));
}

/**
 * Says which of the same-named cities the resume means, as "City, State, Country".
 * Only a name with several asks the model, which reads the state in any country
 * ("CA", "NSW", "Bayern"). The bare name when the text doesn't say.
 */
async function qualify(raw: string, city: string): Promise<string> {
  try {
    const db = createServiceRoleClient() as unknown as SupabaseClient;
    const { data, error } = await db.from("flat_locations").select("city, country").eq("city", city);
    if (error) throw error;
    const options = await placeOptions(db, data ?? []);
    if (options.length <= 1) return options[0]?.label ?? city;
    // Nothing but the name: the model would only guess the biggest one.
    if (foldName(raw) === foldName(city)) return city;

    const reading = (await readLocations([raw])).get(raw);
    const keys = nameKeys(city);
    const office = reading?.offices.find((o) => o.city && keys.includes(foldName(o.city))) ?? reading?.offices[0];
    if (!reading || !office?.country) return city;
    let matches = options.filter((o) => o.countryCode === office.country);
    if (office.region) {
      const placed = (await checkReadings(db, new Map([[raw, { ...reading, offices: [office] }]]))).get(raw);
      const { data: rows, error: rowsError } = await db
        .from("location_coords")
        .select("admin1")
        .in("geoname_id", placed?.placeIds ?? []);
      if (rowsError) throw rowsError;
      matches = matches.filter((o) => rows?.some((row) => row.admin1 === o.admin1));
    }
    return matches.length === 1 ? matches[0].label : city;
  } catch (error) {
    reportError("[onboarding] couldn't tell which city the resume means", error);
    return city;
  }
}

/**
 * The listed city in a resume's location with its state and country, else its
 * country, spelled as the list spells it. Null when neither is listed or the
 * list can't be read.
 */
export async function matchResumeLocation(raw: string): Promise<string | null> {
  const parts = addressParts(raw);
  if (parts.length === 0) return null;

  try {
    const names = await Promise.all(
      parts.map(async (part) => {
        // An alias's canonical name comes before the spelling on the resume.
        const [canonical] = await canonicalizeLocations([part]);
        return [clean(canonical), part];
      }),
    );
    const candidates = [...new Set(names.flat())];
    const city = await findCity(candidates);
    return city ? await qualify(raw, city) : await findCountry(candidates);
  } catch (error) {
    reportError("[onboarding] couldn't match the resume location", error);
    return null;
  }
}
