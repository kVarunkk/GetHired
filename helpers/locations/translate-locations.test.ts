import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reading } from "./job-places";
import { countryCodes } from "./translate-locations";

/** location_coords with country rows for these codes, and city rows for those. */
function db(countryRows: string[], cityRows: string[]) {
  const lookups: string[] = [];
  const client = {
    from: () => ({
      select: () => ({
        eq: (column: string, value: string) => {
          if (column === "kind") {
            return Promise.resolve({ data: countryRows.map((country_code) => ({ country_code })), error: null });
          }
          lookups.push(value);
          const all = [...countryRows, ...cityRows].filter((code) => code === value);
          return { limit: (n: number) => Promise.resolve({ data: all.slice(0, n).map((country_code) => ({ country_code })), error: null }) };
        },
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient, lookups };
}

const reading = (countries: (string | null)[], remoteCountries: string[] = []): Reading => ({
  offices: countries.map((country) => ({ city: null, region: null, country })),
  remote: remoteCountries.length > 0,
  remoteWorldwide: false,
  remoteCountries,
});

describe("countryCodes", () => {
  it("knows a country whose only rows are cities, such as Mexico", async () => {
    const { client } = db(["US", "IN"], ["MX", "MX", "SG"]);
    const known = await countryCodes(client, [reading(["mx"]), reading([], ["SG"])]);
    expect([...known].sort()).toEqual(["IN", "MX", "SG", "US"]);
  });

  it("drops a code no row has, and looks up only codes the country rows lack", async () => {
    const { client, lookups } = db(["US"], ["MX"]);
    const known = await countryCodes(client, [reading(["US", "XQ", null, "ZZ", "Mexico"])]);
    expect(known.has("XQ")).toBe(false);
    expect(lookups).toEqual(["XQ"]);
  });
});
