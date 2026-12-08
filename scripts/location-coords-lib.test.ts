import { describe, expect, it } from "vitest";
import { buildCoordRows, buildRegionRows, parseCities, parseCountryInfo, parseRegions, type GeoCity } from "./location-coords-lib";

const city = (over: Partial<GeoCity> & { name: string; cc: string; pop: number }): GeoCity => ({
  geonameId: Math.floor(Math.random() * 1e6), alternates: [], lat: 1, lng: 2, admin1: null, ...over,
});

describe("parseCities", () => {
  it("reads the GeoNames columns", () => {
    const line = ["5809844", "Seattle", "Seattle", "Seattle,Sietl", "47.60621", "-122.33207", "P", "PPLA2", "US", "", "WA", "", "", "", "737015"].join("\t");
    expect(parseCities(line)).toEqual([
      { geonameId: 5809844, name: "Seattle", alternates: ["Seattle", "Sietl"], lat: 47.60621, lng: -122.33207, cc: "US", admin1: "WA", pop: 737015 },
    ]);
  });
});

describe("parseCountryInfo", () => {
  it("skips comments and reads code and name", () => {
    const text = "#header\nIN\tIND\t356\tIN\tIndia\tNew Delhi\n";
    expect(parseCountryInfo(text)).toEqual([{ code: "IN", name: "India" }]);
  });
});

describe("regions", () => {
  it("reads the region names", () => {
    expect(parseRegions("US.ME\tMaine\tMaine\t4971068\n")).toEqual([{ country_code: "US", admin1: "ME", name: "Maine" }]);
  });

  it("adds the same-named city of every other region, once", () => {
    const cities = [
      city({ name: "Portland", cc: "US", pop: 650000, admin1: "OR" }),
      city({ name: "Portland", cc: "US", pop: 66000, admin1: "ME" }),
      city({ name: "Portland", cc: "US", pop: 1000, admin1: "ME" }),
    ];
    expect(buildRegionRows(cities, buildCoordRows(cities, []))).toMatchObject([{ admin1: "ME", population: 66000 }]);
  });
});

describe("buildCoordRows", () => {
  const rows = buildCoordRows(
    [
      city({ name: "Portland", cc: "US", pop: 650000 }),
      city({ name: "Portland", cc: "GB", pop: 600000 }),
      city({ name: "San Francisco", cc: "US", pop: 880000 }),
      city({ name: "San Francisco", cc: "AR", pop: 60000 }),
      city({ name: "Bengaluru", cc: "IN", pop: 8000000, alternates: ["Bangalore", "बेंगलुरु"] }),
      city({ name: "Small", cc: "US", pop: 2000, alternates: ["Smalltown"] }),
    ],
    [{ code: "US", name: "United States" }],
  );
  const find = (name: string, cc: string) => rows.find((r) => r.name === name && r.country_code === cc);

  it("marks a name in several countries with no clearly largest city for review", () => {
    expect(find("portland", "US")?.needs_review).toBe(true);
    expect(find("portland", "GB")?.needs_review).toBe(true);
  });

  it("does not mark a name with a clearly largest city", () => {
    expect(find("san francisco", "US")?.needs_review).toBe(false);
  });

  it("adds Latin alternate names for large cities only", () => {
    expect(find("bangalore", "IN")).toMatchObject({ kind: "city", source: "alias", lat: 1 });
    expect(rows.some((r) => r.name === "smalltown")).toBe(false);
    expect(rows.some((r) => r.name.includes("बे"))).toBe(false);
  });

  it("adds countries, country spellings and the remote row", () => {
    expect(find("united states", "US")?.kind).toBe("country");
    expect(find("usa", "US")?.kind).toBe("country");
    expect(find("remote", "ZZ")?.kind).toBe("remote");
  });
});
