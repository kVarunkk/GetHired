/**
 * Pure part of scripts/load-location-coords.ts: turns the GeoNames files into
 * `location_coords` rows (LM-REQ-001 to 005).
 */
import { foldName } from "../helpers/locations/text";

export type CoordRow = {
  name: string;
  country_code: string;
  kind: "city" | "country" | "remote" | "unresolved";
  lat: number | null;
  lng: number | null;
  admin1: string | null;
  population: number;
  geoname_id: number | null;
  source: "geonames" | "manual" | "alias";
  needs_review: boolean;
};

export type GeoCity = { geonameId: number; name: string; alternates: string[]; lat: number; lng: number; cc: string; admin1: string | null; pop: number };

/** Spellings job boards use for a country that GeoNames does not list. */
export const COUNTRY_ALIASES: Record<string, string> = {
  usa: "US", us: "US", "u.s.": "US", "u.s.a.": "US", "united states of america": "US",
  uk: "GB", "u.k.": "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB", "great britain": "GB",
  uae: "AE", "south korea": "KR", korea: "KR", "czech republic": "CZ", russia: "RU", vietnam: "VN",
  "the netherlands": "NL", netherlands: "NL", holland: "NL", turkey: "TR", turkiye: "TR", "hong kong sar": "HK",
};

/** Cities with this many people also match by their alternate names (`bangalore`, `new york city`). */
const ALTERNATE_NAME_MIN_POPULATION = 15000;

/** `countryInfo.txt`: ISO code and name per country. */
export function parseCountryInfo(text: string): { code: string; name: string }[] {
  const out: { code: string; name: string }[] = [];
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const f = line.split("\t");
    if (f[0] && f[4]) out.push({ code: f[0], name: f[4] });
  }
  return out;
}

/** `cities1000.txt`: one tab-separated line per city. */
export function parseCities(text: string): GeoCity[] {
  const out: GeoCity[] = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    const f = line.split("\t");
    const lat = Number(f[4]);
    const lng = Number(f[5]);
    if (!f[0] || !f[8] || Number.isNaN(lat) || Number.isNaN(lng)) continue;
    out.push({
      geonameId: Number(f[0]),
      name: f[2] || f[1],
      alternates: f[3] ? f[3].split(",") : [],
      lat,
      lng,
      cc: f[8],
      admin1: f[10] || null,
      pop: Number(f[14]) || 0,
    });
  }
  return out;
}

/** `admin1CodesASCII.txt`: the name of each state or province code. */
export function parseRegions(text: string): { country_code: string; admin1: string; name: string }[] {
  return text.split("\n").flatMap((line) => {
    const [code, name] = line.split("\t");
    const [country_code, admin1] = (code ?? "").split(".");
    return country_code && admin1 && name ? [{ country_code, admin1, name }] : [];
  });
}

/**
 * The cities `buildCoordRows` leaves out: for a real city name, the largest one
 * in every other region of the country (Portland, Maine beside Portland, Oregon).
 */
export function buildRegionRows(cities: GeoCity[], rows: CoordRow[]): CoordRow[] {
  const main = new Map(rows.filter((row) => row.kind === "city").map((row) => [`${row.name}\u0000${row.country_code}`, row]));
  const extra = new Map<string, CoordRow>();
  for (const city of [...cities].sort((a, b) => b.pop - a.pop)) {
    const name = foldName(city.name);
    const largest = main.get(`${name}\u0000${city.cc}`);
    const key = `${name}\u0000${city.cc}\u0000${city.admin1}`;
    if (!city.admin1 || !largest || largest.admin1 === city.admin1 || extra.has(key)) continue;
    extra.set(key, {
      name, country_code: city.cc, kind: "city", lat: city.lat, lng: city.lng,
      admin1: city.admin1, population: city.pop, geoname_id: city.geonameId, source: "geonames", needs_review: false,
    });
  }
  return [...extra.values()];
}

/**
 * Builds the rows. One row per (name, country): the largest city wins when two
 * cities of a country share a name, and the row is marked `needs_review`, as is
 * a name that exists in several countries without a clearly largest city
 * (`portland`, LM-REQ-004). Alternate names are added for larger cities
 * and never replace a real city name.
 */
export function buildCoordRows(cities: GeoCity[], countries: { code: string; name: string }[]): CoordRow[] {
  const rows = new Map<string, CoordRow>();
  const keyOf = (name: string, cc: string) => `${name}\u0000${cc}`;

  const put = (name: string, city: GeoCity, source: CoordRow["source"], review: boolean) => {
    if (!name) return;
    const key = keyOf(name, city.cc);
    const existing = rows.get(key);
    if (existing) {
      if (source === "alias" || existing.source === "geonames" && existing.population >= city.pop) {
        if (existing.geoname_id !== city.geonameId) existing.needs_review = true;
        return;
      }
      review = true;
    }
    rows.set(key, {
      name, country_code: city.cc, kind: "city", lat: city.lat, lng: city.lng,
      admin1: city.admin1, population: city.pop, geoname_id: city.geonameId, source, needs_review: review,
    });
  };

  for (const city of [...cities].sort((a, b) => b.pop - a.pop)) put(foldName(city.name), city, "geonames", false);
  for (const city of cities) {
    if (city.pop < ALTERNATE_NAME_MIN_POPULATION) continue;
    for (const alt of city.alternates) {
      const name = foldName(alt);
      // Skip non-Latin spellings: job text is matched by folded Latin names.
      if (/^[a-z0-9 .'\-]+$/.test(name) && name.length >= 3) put(name, city, "alias", false);
    }
  }

  // A name in several countries with no clearly largest city needs a review.
  const byName = new Map<string, CoordRow[]>();
  for (const row of rows.values()) byName.set(row.name, [...(byName.get(row.name) ?? []), row]);
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    const pops = list.map((r) => r.population).sort((a, b) => b - a);
    if (pops[0] < 5 * pops[1]) for (const r of list) r.needs_review = true;
  }

  // A country name replaces a small place of the same name in that country (a
  // hamlet called "Usa" in the US), but not a city-state with a real population.
  const setCountry = (key: string, row: CoordRow) => {
    const existing = rows.get(key);
    if (existing && existing.kind === "city" && existing.population >= 100000) return;
    rows.set(key, row);
  };
  for (const { code, name } of countries) {
    setCountry(keyOf(foldName(name), code), {
      name: foldName(name), country_code: code, kind: "country", lat: null, lng: null, admin1: null,
      population: 0, geoname_id: null, source: "geonames", needs_review: false,
    });
  }
  for (const [alias, code] of Object.entries(COUNTRY_ALIASES)) {
    setCountry(keyOf(alias, code), { name: alias, country_code: code, kind: "country", lat: null, lng: null, admin1: null, population: 0, geoname_id: null, source: "alias", needs_review: false });
  }
  rows.set(keyOf("remote", "ZZ"), {
    name: "remote", country_code: "ZZ", kind: "remote", lat: null, lng: null, admin1: null,
    population: 0, geoname_id: null, source: "manual", needs_review: false,
  });
  return [...rows.values()];
}
