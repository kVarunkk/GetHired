/**
 * What a job's raw location text means, as GeoNames place ids and ISO country
 * codes. A model reads the text; the code here checks its answer against
 * `location_coords` and combines a job's strings. Pure.
 */
import { z } from "zod";
import { foldName, nameKeys } from "./text";

export const readingSchema = z.object({
  items: z.array(
    z.object({
      i: z.number().describe("The number of the input string"),
      offices: z.array(
        z.object({
          city: z.string().nullable().describe("City or town, English name where one exists, keeping any accents and umlauts; null if only a state or country is named"),
          region: z.string().nullable().describe("The city's state or province, in any country: its full English name (\"CA\" is California, \"NSW\" New South Wales, \"Bayern\" Bavaria), or null if the text does not say"),
          country: z.string().nullable().describe("ISO 3166-1 alpha-2 code, or null if it cannot be told"),
        }),
      ),
      remote: z.boolean(),
      remoteWorldwide: z.boolean().describe("True only if the text says remote work is open from anywhere"),
      remoteCountries: z.array(z.string()).describe("ISO alpha-2 codes the text limits remote work to"),
    }),
  ),
});

/** The model's reading of one string, before it is checked. */
export type Reading = Omit<z.infer<typeof readingSchema>["items"][number], "i">;

export type Translation = {
  placeIds: number[];
  countryCodes: string[];
  remote: boolean;
  /** Countries remote work is limited to; `*` for anywhere; empty when not stated. */
  remoteCountryCodes: string[];
};

export type CityRow = { name: string; country_code: string; admin1: string | null; population: number; geoname_id: number | null };

const unique = <T>(values: T[]) => [...new Set(values)];

/** The model also calls a bare "Remote" worldwide, so the text has to say it. */
const SAYS_ANYWHERE = /world|global|anywhere|international|weltweit|\bww\b/i;

/** The model has read store codes ("...:RET") as remote, so the text has to say that too. */
const SAYS_REMOTE = /remot|home|distributed|anywhere|telecommut|virtual|wfh|teletrab|t[ée]l[ée]travail|mobil|weit|\bww\b|global|world/i;

/** Keeps only what `location_coords` knows: an unknown city leaves its country, an unknown country nothing. */
export function checkReading(
  raw: string,
  reading: Reading,
  cities: CityRow[],
  countries: Set<string>,
  /** State and province names by "country.admin1". */
  regions: Map<string, string> = new Map(),
): Translation {
  const placeIds: number[] = [];
  const countryCodes: string[] = [];
  for (const office of reading.offices) {
    const country = office.country?.toUpperCase();
    const known = country && countries.has(country) ? country : undefined;
    const keys = office.city ? nameKeys(office.city) : [];
    let matches = cities.filter((row) => keys.includes(row.name) && row.geoname_id !== null);
    if (known) matches = matches.filter((row) => row.country_code === known);
    // Without a country, a name found in several countries says nothing.
    else if (unique(matches.map((row) => row.country_code)).length > 1) matches = [];
    const region = office.region ? foldName(office.region) : "";
    const inRegion = region
      ? matches.filter(
          (row) =>
            row.admin1?.toLowerCase() === region ||
            foldName(regions.get(`${row.country_code}.${row.admin1}`) ?? "") === region,
        )
      : [];
    // A real state with none of several same-named cities: don't pick one from another
    // state. A lone city is kept, since postings name metro areas ("Noida, Delhi").
    const elsewhere =
      !!region &&
      !inRegion.length &&
      matches.length > 1 &&
      [...regions].some(([key, name]) => key.startsWith(`${matches[0].country_code}.`) && foldName(name) === region);
    const candidates = inRegion.length ? inRegion : elsewhere ? [] : matches;
    const city = [...candidates].sort((a, b) => b.population - a.population)[0];
    if (city) placeIds.push(city.geoname_id!);
    const code = known ?? city?.country_code ?? (elsewhere ? matches[0].country_code : undefined);
    if (code) countryCodes.push(code);
  }
  const remote = reading.remote && SAYS_REMOTE.test(raw);
  const remoteCountryCodes = !remote
    ? []
    : reading.remoteWorldwide && SAYS_ANYWHERE.test(raw)
      ? ["*"]
      : reading.remoteCountries.map((code) => code.toUpperCase()).filter((code) => countries.has(code));
  return {
    placeIds: unique(placeIds),
    countryCodes: unique(countryCodes),
    remote,
    remoteCountryCodes: unique(remoteCountryCodes),
  };
}

export type JobPlaceColumns = {
  place_ids: number[];
  country_codes: string[];
  /** null: not remote. */
  remote_country_codes: string[] | null;
};

/**
 * One job's columns from its strings. A remote job that states no remote
 * country (`["India", "Remote"]`) is open to the countries it names.
 */
export function combineTranslations(translations: Translation[]): JobPlaceColumns {
  const countryCodes = unique(translations.flatMap((t) => t.countryCodes));
  const stated = unique(translations.flatMap((t) => t.remoteCountryCodes));
  const remote = translations.some((t) => t.remote);
  return {
    place_ids: unique(translations.flatMap((t) => t.placeIds)),
    country_codes: countryCodes,
    remote_country_codes: !remote ? null : stated.length ? stated : countryCodes,
  };
}
