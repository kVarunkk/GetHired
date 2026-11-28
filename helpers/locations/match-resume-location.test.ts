import { beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { reportError } from "@/helpers/posthog/report-error";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { matchResumeLocation } from "./match-resume-location";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/locations/aliases", () => ({ canonicalizeLocations: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));

const ALIASES: Record<string, string> = { bangalore: "bengaluru" };

let service: SupabaseMock;

beforeEach(() => {
  vi.clearAllMocks();
  service = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
  vi.mocked(canonicalizeLocations).mockImplementation(async ([name]) => [ALIASES[name.toLowerCase()] ?? name]);
});

const match = (raw: string, rows: { city: string | null; country: string | null }[]) => {
  // One lookup for cities, and one for countries when no city matches.
  service.queue("flat_locations", { data: rows, error: null });
  service.queue("countries_and_cities", { data: rows, error: null });
  return matchResumeLocation(raw);
};

const UK = { city: "Liverpool", country: "United Kingdom" };

describe("matchResumeLocation (OB-REQ-120 to OB-REQ-122)", () => {
  it("finds the city in a street address", async () => {
    expect(await match("59 Stockport Road, Liverpool, L1 4SW", [UK])).toBe("Liverpool");
  });

  it("looks up whole parts only, never words of a street (OB-REQ-122)", async () => {
    await match("59 Stockport Road, Liverpool, L1 4SW", [UK]);

    const filter = String(service.callsFor("flat_locations")[0].chain.find((s) => s.method === "or")!.args[0]);
    expect(filter).toContain('city.ilike."Liverpool"');
    expect(filter).toContain('city.ilike."59 Stockport Road"');
    expect(filter).not.toContain('ilike."Stockport"');
  });

  it.each([
    ["Liverpool L1 4SW", "Liverpool"],
    ["Liverpool | United Kingdom", "Liverpool"],
    ["12 High Street - 560001 Liverpool", "Liverpool"],
  ])("reads %j", async (raw, expected) => {
    expect(await match(raw, [UK])).toBe(expected);
  });

  it("maps an alias, spelled as the list spells it", async () => {
    expect(await match("Bangalore, Karnataka", [{ city: "Bengaluru", country: "India" }])).toBe("Bengaluru");
  });

  it("prefers the city over the country", async () => {
    expect(
      await match("United Kingdom, Liverpool", [{ city: null, country: "United Kingdom" }, UK]),
    ).toBe("Liverpool");
  });

  it("falls back to the country (OB-REQ-121)", async () => {
    expect(await match("5 Elm Lane, United Kingdom", [{ city: "London", country: "United Kingdom" }])).toBe(
      "United Kingdom",
    );
  });

  it("looks countries up where each has one row, so a big country's cities can't crowd out the answer", async () => {
    service.queue("flat_locations", { data: [], error: null });
    service.queue("countries_and_cities", { data: [{ city: null, country: "India" }], error: null });

    expect(await matchResumeLocation("Somewhere, India")).toBe("India");

    expect(service.callsFor("flat_locations")).toHaveLength(1);
    const { chain } = service.callsFor("countries_and_cities")[0];
    expect(chain.find((s) => s.method === "select")!.args[0]).toBe("country");
    expect(String(chain.find((s) => s.method === "or")!.args[0])).toContain('country.ilike."India"');
  });

  it("doesn't look countries up once a city matches", async () => {
    await match("Liverpool, United Kingdom", [UK]);

    expect(service.callsFor("countries_and_cities")).toEqual([]);
  });

  it("suggests nothing when no part is listed", async () => {
    expect(await match("59 Stockport Road", [])).toBeNull();
  });

  it("keeps filter syntax and wildcards out of the query", async () => {
    await match('Liv%er*pool_("x"), UK', []);

    const filter = String(service.callsFor("flat_locations")[0].chain.find((s) => s.method === "or")!.args[0]);
    expect(filter).not.toMatch(/[%*_()\\]/);
  });

  it("queries nothing for text with no usable part", async () => {
    expect(await matchResumeLocation(" , 560001 ")).toBeNull();
    expect(service.calls).toEqual([]);
  });

  it("suggests nothing when the list can't be read, and reports it", async () => {
    service.queue("flat_locations", { data: null, error: new Error("db down") });

    expect(await matchResumeLocation("Liverpool")).toBeNull();
    expect(reportError).toHaveBeenCalled();
  });
});
