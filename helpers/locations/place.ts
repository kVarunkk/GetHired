/**
 * A saved place: "Stanford, California, United States", "Singapore, Singapore",
 * or a bare name (a city or a country). Pure.
 */
export type Place = { city: string; region?: string; country?: string };

export function parsePlace(value: string): Place {
  const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
  return {
    city: parts[0] ?? "",
    ...(parts.length > 2 && { region: parts.slice(1, -1).join(", ") }),
    ...(parts.length > 1 && { country: parts[parts.length - 1] }),
  };
}
