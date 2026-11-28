import { describe, expect, it } from "vitest";
import { COMMON_COUNTRY_COUNT, DIAL_CODES, defaultCountryFor } from "./dial-codes";
import { nationalNumber, parsePhone, phoneSchema } from "./phone-schema";

describe("DIAL_CODES (OB-REQ-063)", () => {
  it("has one entry per country, each well formed", () => {
    const countries = DIAL_CODES.map((entry) => entry.country);
    expect(new Set(countries).size).toBe(countries.length);
    for (const { country, dial, name } of DIAL_CODES) {
      expect(country).toMatch(/^[A-Z]{2}$/);
      expect(dial).toMatch(/^[1-9]\d{0,3}$/);
      expect(name).not.toBe("");
      expect(name.trim()).toBe(name);
    }
  });

  it("lists the common countries first, then the rest by name", () => {
    const rest = DIAL_CODES.slice(COMMON_COUNTRY_COUNT).map((entry) => entry.name);
    expect(DIAL_CODES[0].country).toBe("IN");
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("gives every shared dial code a default that uses it", () => {
    for (const { dial } of DIAL_CODES) {
      const country = defaultCountryFor(dial);
      expect(DIAL_CODES.find((entry) => entry.country === country)?.dial).toBe(dial);
    }
  });
});

describe("phoneSchema (OB-REQ-015)", () => {
  it.each([
    ["+91 98765-43210", "+919876543210"],
    ["+1 (415) 555-0100", "+14155550100"],
    ["+44 [20] 7946 0958", "+442079460958"],
    ["+12345678", "+12345678"],
    ["+123456789012345", "+123456789012345"],
  ])("saves %s as %s", (raw, saved) => {
    expect(phoneSchema.parse(raw)).toBe(saved);
  });

  it.each(["9876543210", "+1234567", "+1234567890123456", "+0123456789", "+91 98765 abcde", "91+9876543210", ""])(
    "refuses %j",
    (raw) => {
      expect(phoneSchema.safeParse(raw).success).toBe(false);
    },
  );
});

describe("parsePhone", () => {
  it.each([
    ["+91 98765 43210", { country: "IN", number: "9876543210" }],
    ["+1 415-555-0100", { country: "US", number: "4155550100" }],
    ["+7 912 345 67 89", { country: "RU", number: "9123456789" }],
    ["+971 50 123 4567", { country: "AE", number: "501234567" }],
    ["(98765) 43210", { country: null, number: "9876543210" }],
  ])("splits %s", (raw, parts) => {
    expect(parsePhone(raw)).toEqual(parts);
  });

  it("keeps the chosen country's number for a shared dial code", () => {
    expect(nationalNumber("+14165550100", "CA")).toBe("4165550100");
  });
});
