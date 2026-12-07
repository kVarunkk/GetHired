import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { expandUserPlaces, type UserPlaces } from "@/helpers/locations/nearby";
import { applyLocationTiers, assignLocationTier, matchJobsByLocation } from "./location-feed";

vi.mock("@/helpers/locations/nearby", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/locations/nearby")>()),
  expandUserPlaces: vi.fn(),
}));

// Place ids: 1 Seattle, 2 Bellevue, 3 Portland.
const SEATTLE_80: UserPlaces = {
  placeIds: [1, 2],
  distanceKm: { 1: 0, 2: 10 },
  countryCodes: [],
  cityCountryCodes: ["US"],
  wantsRemote: false,
  unresolved: [],
};
const SEATTLE_250: UserPlaces = { ...SEATTLE_80, placeIds: [1, 2, 3], distanceKm: { 1: 0, 2: 10, 3: 233 } };
const NOWHERE: UserPlaces = { ...SEATTLE_80, placeIds: [], distanceKm: {}, cityCountryCodes: [] };

const ids = (n: number, prefix = "a") => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, distance_score: 0.1 }));
let service: SupabaseMock;

beforeEach(() => {
  service = createSupabaseMock();
  vi.mocked(expandUserPlaces).mockImplementation(async (_places, radius) => (radius === 250 ? SEATTLE_250 : SEATTLE_80));
});

/** A place with too few close matches is searched again, looser. */
const queueShort = (fn: string, n: number) => {
  for (let i = 0; i < 2; i++) service.queueRpc(fn, { data: ids(n), error: null });
};

const calls = () => service.callsFor("match_jobs_by_places_indexed");
const call = (n: number) => calls()[n].chain[0].args[1] as Record<string, unknown>;

describe("matchJobsByLocation", () => {
  it("returns null when the user has no places", async () => {
    expect(await matchJobsByLocation(service.client as never, [], { embedding: "[1]" })).toBeNull();
  });

  it("stops at 80 km when it finds enough", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(40), error: null });
    const result = await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" });
    expect(result?.scope).toBe("radius_80");
    expect(result?.ids).toHaveLength(40);
    expect(calls()).toHaveLength(1);
    expect(call(0)).toMatchObject({ p_place_ids: [1, 2], p_remote_country_codes: ["US"], p_include_unstated_remote: false, p_any_remote: false });
  });

  it("limits experience to 2 years either side of the user's", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(40), error: null });
    await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]", years: 5 });
    expect(call(0)).toMatchObject({ p_max_years: 7, p_min_years: 3 });
  });

  it("does not filter experience when the user has not said", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(40), error: null });
    await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]", years: null });
    expect(call(0)).toMatchObject({ p_max_years: null, p_min_years: null });
  });

  it("loosens the cut-off before widening the area", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(8), error: null });
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(44), error: null });
    const result = await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" });
    expect(result?.scope).toBe("radius_80");
    expect(result?.ids).toHaveLength(44);
    expect(call(0)).toMatchObject({ p_match_threshold: 0.35, p_match_count: 100 });
    expect(call(1)).toMatchObject({ p_match_threshold: 0.45, p_match_count: 50, p_place_ids: [1, 2] });
  });

  it("widens to 250 km, then to the country, then adds remote jobs with no country", async () => {
    queueShort("match_jobs_by_places_indexed", 11);
    queueShort("match_jobs_by_places_indexed", 20);
    queueShort("match_jobs_by_places_indexed", 25);
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(33), error: null });
    const result = await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" });
    expect(result?.scope).toBe("country");
    expect(result?.ids).toHaveLength(33);
    expect(calls()).toHaveLength(7);
    expect(call(2)).toMatchObject({ p_place_ids: [1, 2, 3], p_country_codes: [] });
    expect(call(4)).toMatchObject({ p_country_codes: ["US"] });
    expect(call(6)).toMatchObject({ p_include_unstated_remote: true });
  });

  it("keeps the earlier result when unknown remote jobs add nothing", async () => {
    queueShort("match_jobs_by_places_indexed", 5);
    queueShort("match_jobs_by_places_indexed", 6);
    queueShort("match_jobs_by_places_indexed", 7);
    queueShort("match_jobs_by_places_indexed", 7);
    const result = await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" });
    expect(result?.ids).toHaveLength(7);
  });

  it("does not widen a country-only place, which is already as wide as it gets", async () => {
    vi.mocked(expandUserPlaces).mockResolvedValue({ ...NOWHERE, countryCodes: ["IN"] });
    queueShort("match_jobs_by_places_indexed", 4);
    queueShort("match_jobs_by_places_indexed", 4);
    const result = await matchJobsByLocation(service.client as never, ["India"], { embedding: "[1]" });
    expect(result?.scope).toBe("radius_80");
    expect(calls()).toHaveLength(4);
    expect(call(0)).toMatchObject({ p_country_codes: ["IN"], p_remote_country_codes: ["IN"] });
  });

  it("searches every remote job for a user who only wants remote work", async () => {
    vi.mocked(expandUserPlaces).mockResolvedValue({ ...NOWHERE, wantsRemote: true });
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(50), error: null });
    const result = await matchJobsByLocation(service.client as never, ["Remote"], { embedding: "[1]" });
    expect(result?.scope).toBe("none");
    expect(call(0)).toMatchObject({ p_any_remote: true, p_place_ids: [] });
  });

  it("returns null when no place is known, so the search stays worldwide", async () => {
    vi.mocked(expandUserPlaces).mockResolvedValue(NOWHERE);
    expect(await matchJobsByLocation(service.client as never, ["head office"], { embedding: "[1]" })).toBeNull();
    expect(calls()).toHaveLength(0);
  });

  it("tries once more when the search times out", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: null, error: { code: "57014", message: "statement timeout" } });
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(40), error: null });
    const result = await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" });
    expect(result?.ids).toHaveLength(40);
    expect(calls()).toHaveLength(2);
    expect(call(1)).toEqual(call(0));
  });

  it("searches only the user's job types", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: ids(40), error: null });
    await matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]", jobTypes: ["Fulltime"] });
    expect(call(0)).toMatchObject({ p_job_types: ["Fulltime"] });
  });

  it("gives up after a second timeout", async () => {
    for (let i = 0; i < 2; i++) service.queueRpc("match_jobs_by_places_indexed", { data: null, error: { code: "57014", message: "statement timeout" } });
    await expect(matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" })).rejects.toMatchObject({ code: "57014" });
    expect(calls()).toHaveLength(2);
  });

  it("throws when the search fails, so the feed worker retries", async () => {
    service.queueRpc("match_jobs_by_places_indexed", { data: null, error: { message: "boom" } });
    await expect(matchJobsByLocation(service.client as never, ["Seattle"], { embedding: "[1]" })).rejects.toMatchObject({ message: "boom" });
  });
});

const job = (place_ids: number[], country_codes: string[], remote_country_codes: string[] | null = null) => ({
  place_ids,
  country_codes,
  remote_country_codes,
});

describe("assignLocationTier", () => {
  const context = { distanceKm: { 1: 0, 2: 10, 4: 40 }, countryCodes: ["US"], pickedCountryCodes: [] as string[] };

  it("tiers a job by where it is", () => {
    expect(assignLocationTier(job([1], ["US"]), context)).toMatchObject({ tier: "city", distanceKm: 0 });
    expect(assignLocationTier(job([4, 2], ["US"]), context)).toMatchObject({ tier: "nearby", distanceKm: 10 });
    expect(assignLocationTier(job([9], ["US"]), context)).toMatchObject({ tier: "country", distanceKm: null, rank: 4 });
    expect(assignLocationTier(job([9], ["US"], ["US"]), context)).toMatchObject({ tier: "remote", rank: 3 });
    expect(assignLocationTier(job([], [], ["*"]), context)).toMatchObject({ tier: "remote", rank: 3 });
  });

  it("puts a remote job that states no country, or another one, last", () => {
    expect(assignLocationTier(job([], [], []), context)).toMatchObject({ tier: "remote", rank: 5 });
    expect(assignLocationTier(job([], [], ["BR"]), context)).toMatchObject({ tier: "remote", rank: 5 });
  });

  it("ranks a picked country's jobs above remote ones", () => {
    const india = { distanceKm: {}, countryCodes: ["IN"], pickedCountryCodes: ["IN"] };
    expect(assignLocationTier(job([8], ["IN"]), india)).toMatchObject({ tier: "country", rank: 2 });
    expect(assignLocationTier(job([], [], ["IN"]), india)).toMatchObject({ tier: "remote", rank: 3 });
  });

  it("treats a remote job in a picked city as in that city", () => {
    expect(assignLocationTier(job([1], ["US"], ["US"]), context).tier).toBe("city");
  });
});

describe("applyLocationTiers", () => {
  it("without scores sorts by place, a nearby town counting as the city", async () => {
    service.queue("all_jobs", {
      data: [
        { id: "r1", ...job([], [], ["US"]) },
        { id: "n1", ...job([2], ["US"]) },
        { id: "c1", ...job([1], ["US"]) },
        { id: "c2", ...job([1], ["US"]) },
        { id: "u1", ...job([], [], []) },
        { id: "k1", ...job([9], ["US"]) },
      ],
      error: null,
    });
    const jobs = [{ id: "k1" }, { id: "r1" }, { id: "n1" }, { id: "u1" }, { id: "c2" }, { id: "c1" }];
    const result = await applyLocationTiers(service.client as never, jobs, { distanceKm: { 1: 0, 2: 10 }, countryCodes: ["US"], pickedCountryCodes: [] });
    expect(result.map((j) => j.id)).toEqual(["n1", "c2", "c1", "r1", "k1", "u1"]);
    expect(result.map((j) => j.location_tier)).toEqual(["nearby", "city", "city", "remote", "country", "remote"]);
    expect(result[0].distance_km).toBe(10);
  });

  const seattle = { distanceKm: { 1: 0 }, countryCodes: ["US"], pickedCountryCodes: [] as string[] };
  const queue = (rows: object[]) => service.queue("all_jobs", { data: rows, error: null });
  const order = async (jobs: { id: string; job_name?: string }[], options: Parameters<typeof applyLocationTiers>[3], context = {}) =>
    (await applyLocationTiers(service.client as never, jobs, { ...seattle, ...context }, options)).map((j) => j.id);

  it("lets a much better fit beat a closer job, but not a slightly better one", async () => {
    queue([
      { id: "city", ...job([1], ["US"]) },
      { id: "far-good", ...job([9], ["US"]) },
      { id: "far-slightly", ...job([9], ["US"]) },
    ]);
    const scores = { city: 2, "far-good": 3, "far-slightly": 2.3 };
    expect(await order([{ id: "far-slightly" }, { id: "city" }, { id: "far-good" }], { scores })).toEqual(["far-good", "city", "far-slightly"]);
  });

  it("ranks remote work like the city when the user picked Remote", async () => {
    const rows = [{ id: "city", ...job([1], ["US"]) }, { id: "remote", ...job([], [], ["US"]) }];
    const options = { scores: { city: 2, remote: 2.1 } };
    queue(rows);
    expect(await order([{ id: "city" }, { id: "remote" }], options)).toEqual(["city", "remote"]);
    queue(rows);
    expect(await order([{ id: "city" }, { id: "remote" }], options, { wantsRemote: true })).toEqual(["remote", "city"]);
  });

  it("puts open applications at the bottom, whatever their score", async () => {
    queue([{ id: "pool", ...job([1], ["US"]) }, { id: "real", ...job([9], ["US"]) }, { id: "manager", ...job([9], ["US"]) }]);
    const jobs = [
      { id: "pool", job_name: "Talent Pool - Future Opportunities" },
      { id: "real", job_name: "Backend Engineer" },
      { id: "manager", job_name: "Talent Community Manager" },
    ];
    expect(await order(jobs, { scores: { pool: 4, real: 1, manager: 0.5 } })).toEqual(["real", "manager", "pool"]);
  });

  it("keeps the jobs the rerank never read below the ones it did", async () => {
    service.queue("all_jobs", {
      data: [
        { id: "checked-remote", ...job([], [], ["US"]) },
        { id: "unread-city", ...job([1], ["US"]) },
      ],
      error: null,
    });
    const jobs = [{ id: "checked-remote" }, { id: "unread-city" }];
    const result = await applyLocationTiers(service.client as never, jobs, { distanceKm: { 1: 0 }, countryCodes: ["US"], pickedCountryCodes: [] }, { checkedCount: 1 });
    expect(result.map((j) => j.id)).toEqual(["checked-remote", "unread-city"]);
  });
});
