import { describe, expect, it } from "vitest";
import { parsePlace } from "./place";

describe("parsePlace", () => {
  it("reads city, region and country", () => {
    expect(parsePlace("Stanford, California, United States")).toEqual({
      city: "Stanford",
      region: "California",
      country: "United States",
    });
  });

  it("reads a city without a region, and a bare name", () => {
    expect(parsePlace("Singapore, Singapore")).toEqual({ city: "Singapore", country: "Singapore" });
    expect(parsePlace(" Stanford ")).toEqual({ city: "Stanford" });
  });
});
