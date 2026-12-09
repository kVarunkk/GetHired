/**
 * A Postgres array literal for a PostgREST array filter, e.g.
 * `query.filter(column, "ov", pgArrayLiteral(values))`.
 *
 * Supabase's `.overlaps()` joins the values with commas and no quoting, so a
 * value like "Bengaluru, Karnataka, India" becomes three terms ("karnataka"
 * and "india" then match other places' jobs), and a value with a brace or quote
 * breaks the filter. Every value is quoted here, with `"` and `\` escaped.
 */
export function pgArrayLiteral(values: readonly string[]): string {
  return `{${values.map((value) => `"${value.replace(/["\\]/g, "\\$&")}"`).join(",")}}`;
}
