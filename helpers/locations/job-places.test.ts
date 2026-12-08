import { describe, expect, it } from "vitest";
import { checkReading, combineTranslations, type CityRow, type Reading } from "./job-places";

const city = (name: string, country_code: string, geoname_id: number, population = 1000, admin1: string | null = null): CityRow => ({
  name,
  country_code,
  geoname_id,
  population,
  admin1,
});
const CITIES = [
  city("mumbai", "IN", 1),
  city("hyderabad", "IN", 2, 7000),
  city("hyderabad", "PK", 3, 1900),
  city("portland", "US", 4, 650, "OR"),
  city("portland", "US", 5, 66, "ME"),
  city("pune", "IN", 6),
];
const COUNTRIES = new Set(["IN", "PK", "US"]);

const reading = (over: Partial<Reading> = {}): Reading => ({
  offices: [],
  remote: false,
  remoteWorldwide: false,
  remoteCountries: [],
  ...over,
});
const office = (name: string | null, country: string | null, region: string | null = null) => ({ city: name, country, region });
const check = (over: Partial<Reading>, raw = "Remote") => checkReading(raw, reading(over), CITIES, COUNTRIES);

describe("checkReading", () => {
  it("ignores a remote reading the text does not support", () => {
    const store = check({ remote: true }, "USA:CA:Vallejo:976 Admiral Callaghan Lane:RET/RET");
    expect(store.remote).toBe(false);
    expect(check({ remote: true }, "deutschlandweit").remote).toBe(true);
  });

  it("turns a city and country into a place id", () => {
    expect(check({ offices: [office("Mumbai", "IN")], remote: true, remoteCountries: ["in"] })).toEqual({
      placeIds: [1],
      countryCodes: ["IN"],
      remote: true,
      remoteCountryCodes: ["IN"],
    });
  });

  it("takes the city in the given country and state", () => {
    expect(check({ offices: [office("Hyderabad", "PK")] }).placeIds).toEqual([3]);
    expect(check({ offices: [office("Portland", "US", "ME")] }).placeIds).toEqual([5]);
    expect(check({ offices: [office("Portland", "US")] }).placeIds).toEqual([4]);
  });

  it("keeps the country of a city it does not know", () => {
    expect(check({ offices: [office("Nowhereville", "IN")] })).toMatchObject({ placeIds: [], countryCodes: ["IN"] });
  });

  it("says nothing about a city in several countries with no country given", () => {
    expect(check({ offices: [office("Hyderabad", null)] })).toMatchObject({ placeIds: [], countryCodes: [] });
    expect(check({ offices: [office("Pune", null)] })).toMatchObject({ placeIds: [6], countryCodes: ["IN"] });
  });

  it("drops country codes that do not exist", () => {
    expect(check({ offices: [office(null, "XX")], remote: true, remoteCountries: ["ZZ"] })).toEqual({
      placeIds: [],
      countryCodes: [],
      remote: true,
      remoteCountryCodes: [],
    });
  });

  it("marks remote from anywhere, and ignores remote countries of an on-site job", () => {
    expect(check({ remote: true, remoteWorldwide: true }, "Remote, Global").remoteCountryCodes).toEqual(["*"]);
    expect(check({ remote: true, remoteWorldwide: true }, "BR-Sao Paulo-WW").remoteCountryCodes).toEqual(["*"]);
    expect(check({ remote: true, remoteWorldwide: true }, "Remote").remoteCountryCodes).toEqual([]);
    expect(check({ remoteCountries: ["US"] }).remoteCountryCodes).toEqual([]);
  });
});

describe("combineTranslations", () => {
  const t = (over: Partial<ReturnType<typeof checkReading>>) => ({
    placeIds: [],
    countryCodes: [],
    remote: false,
    remoteCountryCodes: [],
    ...over,
  });

  it("keeps office countries and remote countries apart", () => {
    expect(
      combineTranslations([t({ placeIds: [2], countryCodes: ["IN"] }), t({ remote: true, remoteCountryCodes: ["US"] })]),
    ).toEqual({ place_ids: [2], country_codes: ["IN"], remote_country_codes: ["US"] });
  });

  it("opens an unstated remote job to the countries it names", () => {
    expect(combineTranslations([t({ countryCodes: ["IN"] }), t({ remote: true })]).remote_country_codes).toEqual(["IN"]);
  });

  it("tells not remote from remote with no country", () => {
    expect(combineTranslations([t({ countryCodes: ["IN"] })]).remote_country_codes).toBeNull();
    expect(combineTranslations([t({ remote: true })]).remote_country_codes).toEqual([]);
    expect(combineTranslations([]).remote_country_codes).toBeNull();
  });
});

describe("checkReading with German umlauts", () => {
  it("finds a city GeoNames spells with two letters", () => {
    const cities = [city("unterfoehring", "DE", 9)];
    const result = checkReading("Remote", reading({ offices: [office("Unterföhring", "DE")] }), cities, new Set(["DE"]));
    expect(result.placeIds).toEqual([9]);
  });
});

describe("checkReading with states outside the US", () => {
  it("matches a state by name where its code is a number", () => {
    const cities: CityRow[] = [
      { name: "richmond", country_code: "AU", admin1: "07", population: 28000, geoname_id: 1 },
      { name: "richmond", country_code: "AU", admin1: "02", population: 5000, geoname_id: 2 },
    ];
    const regions = new Map([["AU.07", "Victoria"], ["AU.02", "New South Wales"]]);
    const placed = (region: string | null) =>
      checkReading("Richmond", reading({ offices: [office("Richmond", "AU", region)] }), cities, new Set(["AU"]), regions).placeIds;

    expect(placed("New South Wales")).toEqual([2]);
    expect(placed(null)).toEqual([1]);
  });

  it("picks no city when the stated state has none of several, but keeps a lone one", () => {
    const cities: CityRow[] = [
      { name: "neustadt", country_code: "DE", admin1: "04", population: 90000, geoname_id: 1 },
      { name: "neustadt", country_code: "DE", admin1: "08", population: 50000, geoname_id: 2 },
      { name: "noida", country_code: "IN", admin1: "36", population: 600000, geoname_id: 3 },
    ];
    const regions = new Map([["DE.02", "Bavaria"], ["IN.07", "Delhi"]]);
    const check = (city: string, country: string, region: string) =>
      checkReading(city, reading({ offices: [office(city, country, region)] }), cities, new Set(["DE", "IN"]), regions);

    expect(check("Neustadt", "DE", "Bavaria")).toMatchObject({ placeIds: [], countryCodes: ["DE"] });
    expect(check("Noida", "IN", "Delhi").placeIds).toEqual([3]);
  });
});
