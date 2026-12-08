import { beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { translateLocations } from "./translate-locations";
import { expandUserPlaces } from "./nearby";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({ eventCaptureServerException: vi.fn() }));
vi.mock("./aliases", () => ({ expandLocations: vi.fn(async (names: string[]) => names) }));
vi.mock("./translate-locations", () => ({ translateLocations: vi.fn() }));

let service: SupabaseMock;
beforeEach(() => {
  service = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
  vi.mocked(translateLocations).mockReset();
});

const city = (name: string, country_code: string, geoname_id: number, population = 1000) => ({
  name,
  kind: "city",
  country_code,
  geoname_id,
  population,
});
const country = (name: string, country_code: string) => ({ name, kind: "country", country_code, geoname_id: null, population: 0 });
const coords = (...rows: object[]) => service.queue("location_coords", { data: rows, error: null });
const near = (...rows: [number, number][]) =>
  service.queueRpc("nearby_place_ids", { data: Object.fromEntries(rows), error: null });
const origins = () => (service.callsFor("nearby_place_ids")[0].chain[0].args[1] as { p_origin_ids: number[] }).p_origin_ids;

describe("expandUserPlaces", () => {
  it("expands a city to the places within the radius", async () => {
    coords(city("seattle", "US", 10));
    near([10, 0], [11, 10]);
    expect(await expandUserPlaces(["Seattle"])).toEqual({
      placeIds: [10, 11],
      distanceKm: { 10: 0, 11: 10 },
      countryCodes: [],
      cityCountryCodes: ["US"],
      wantsRemote: false,
      unresolved: [],
    });
  });

  it("reads Remote as a wish, not a place, without a lookup", async () => {
    expect(await expandUserPlaces(["Remote"])).toMatchObject({ wantsRemote: true, placeIds: [], countryCodes: [] });
    expect(service.callsFor("location_coords")).toHaveLength(0);
  });

  it("takes a country over a town of the same name", async () => {
    coords(city("india", "RS", 20), country("india", "IN"));
    expect(await expandUserPlaces(["India"])).toMatchObject({ countryCodes: ["IN"], placeIds: [] });
    expect(service.callsFor("nearby_place_ids")).toHaveLength(0);
  });

  it("takes the country the picker lists an ambiguous city under", async () => {
    coords(city("hyderabad", "IN", 1, 7000), city("hyderabad", "PK", 2, 1900));
    service.queue("flat_locations", { data: [{ city: "Hyderabad", country: "India" }], error: null });
    service.queue("location_coords", { data: [{ name: "india", country_code: "IN" }], error: null });
    near([1, 0]);
    await expandUserPlaces(["Hyderabad"]);
    expect(origins()).toEqual([1]);
  });

  it("never turns a big city into a small namesake in the user's other country", async () => {
    coords(city("new york", "US", 1, 8800), city("london", "GB", 2, 8900), city("london", "US", 3, 10));
    near([1, 0], [2, 0]);
    await expandUserPlaces(["New York", "London"]);
    expect(origins()).toEqual([1, 2]);
  });

  it("takes a place really called that over a bigger one with it as another name", async () => {
    coords(
      { ...city("stanford", "GB", 1, 29500), source: "alias" },
      { ...city("stanford", "US", 2, 13800), source: "geonames" },
    );
    service.queue("flat_locations", { data: [], error: null });
    near([2, 0]);
    await expandUserPlaces(["Stanford"]);
    expect(origins()).toEqual([2]);
  });

  it("takes the country and region the entry states", async () => {
    coords(
      { ...city("portland", "US", 1, 650000), admin1: "OR" },
      { ...city("portland", "US", 2, 66000), admin1: "ME" },
      city("portland", "AU", 3, 900000),
      country("united states", "US"),
    );
    service.queue("location_regions", { data: [{ country_code: "US", admin1: "ME", name: "Maine" }], error: null });
    near([2, 0]);
    await expandUserPlaces(["Portland, Maine, United States"]);
    expect(origins()).toEqual([2]);
  });

  it("looks up several ambiguous cities in one query each", async () => {
    coords(city("hyderabad", "IN", 1, 7000), city("hyderabad", "PK", 2, 1900), city("cambridge", "US", 3, 100), city("cambridge", "GB", 4, 140));
    service.queue("flat_locations", {
      data: [
        { city: "Hyderabad", country: "Pakistan" },
        { city: "Cambridge", country: "United States" },
      ],
      error: null,
    });
    service.queue("location_coords", {
      data: [
        { name: "pakistan", country_code: "PK" },
        { name: "united states", country_code: "US" },
      ],
      error: null,
    });
    near([2, 0], [3, 0]);
    await expandUserPlaces(["Hyderabad", "Cambridge"]);
    expect(origins()).toEqual([2, 3]);
    expect(service.callsFor("flat_locations")).toHaveLength(1);
  });

  it("then the country of the user's other places, then the largest city", async () => {
    coords(city("cambridge", "US", 1, 100), city("cambridge", "GB", 2, 140), city("boston", "US", 3));
    near([3, 0]);
    await expandUserPlaces(["Cambridge", "Boston"]);
    expect(origins()).toEqual([1, 3]);

    service = createSupabaseMock();
    vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
    coords(city("cambridge", "US", 1, 100), city("cambridge", "GB", 2, 140));
    near([2, 0]);
    await expandUserPlaces(["Cambridge"]);
    expect(origins()).toEqual([2]);
  });

  it("asks the translator about text no table knows", async () => {
    coords();
    vi.mocked(translateLocations).mockResolvedValue(
      new Map([
        ["delhi ncr", { placeIds: [7], countryCodes: ["IN"], remote: false, remoteCountryCodes: [] }],
        ["head office", { placeIds: [], countryCodes: [], remote: false, remoteCountryCodes: [] }],
      ]),
    );
    near([7, 0]);
    expect(await expandUserPlaces(["Delhi NCR", "Head office"])).toMatchObject({
      placeIds: [7],
      cityCountryCodes: ["IN"],
      unresolved: ["head office"],
    });
  });

  it("keeps the known places when the translator fails", async () => {
    coords(country("india", "IN"));
    vi.mocked(translateLocations).mockRejectedValue(new Error("model down"));
    expect(await expandUserPlaces(["India", "Xyz"])).toMatchObject({ countryCodes: ["IN"], unresolved: ["xyz"] });
  });

  it("throws when the place table can't be read, so the stored feed is kept", async () => {
    service.queue("location_coords", { data: null, error: { message: "boom" } });
    await expect(expandUserPlaces(["Seattle"])).rejects.toMatchObject({ message: "boom" });
  });
});
