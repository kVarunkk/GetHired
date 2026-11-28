import { z } from "zod";
import { DIAL_CODES, defaultCountryFor, dialCodeOf } from "./dial-codes";

// The applicant's optional phone number (OB-REQ-015). Client-safe. Numbers
// aren't verified, and a country code is never guessed.

export const PHONE_ERROR = "Enter a phone number with its country code, 8 to 15 digits in all.";

/** What people type between digits. */
const FORMATTING = /[\s\-()[\]]/g;

export const stripPhoneFormatting = (raw: string) => raw.replace(FORMATTING, "");

/** A full number: `+`, the country code, then 8 to 15 digits in all. Saved without formatting. */
export const phoneSchema = z
  .string()
  .transform(stripPhoneFormatting)
  .refine((value) => /^\+[1-9]\d{7,14}$/.test(value), { message: PHONE_ERROR });

export const phoneCountrySchema = z
  .string()
  .refine((value) => DIAL_CODES.some((entry) => entry.country === value), { message: "Unknown country." });

/**
 * A written number split into the picker's two parts. With a leading `+` and a
 * known dial code, `number` is the rest and `country` the dial code's default
 * (OB-REQ-063). Otherwise the country is left for the person to pick.
 */
export function parsePhone(raw: string): { country: string | null; number: string } {
  const compact = stripPhoneFormatting(raw);
  if (!compact.startsWith("+")) return { country: null, number: compact.replace(/\D/g, "") };
  const digits = compact.slice(1).replace(/\D/g, "");
  // The longest dial code wins.
  for (let length = Math.min(4, digits.length); length > 0; length--) {
    const country = defaultCountryFor(digits.slice(0, length));
    if (country) return { country, number: digits.slice(length) };
  }
  return { country: null, number: digits };
}

/** A saved number's national part, for the field beside `country`'s picker. */
export function nationalNumber(phone: string, country: string | null): string {
  const dial = country ? dialCodeOf(country) : null;
  const compact = stripPhoneFormatting(phone);
  if (dial && compact.startsWith(`+${dial}`)) return compact.slice(dial.length + 1);
  return parsePhone(phone).number;
}
