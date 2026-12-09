import { describe, expect, it } from "vitest";
import { pgArrayLiteral } from "./pg-array";

describe("pgArrayLiteral", () => {
  it("quotes every value", () => {
    expect(pgArrayLiteral(["bengaluru", "bangalore"])).toBe('{"bengaluru","bangalore"}');
  });

  it("keeps a value with commas as one element", () => {
    expect(pgArrayLiteral(["bengaluru", "bengaluru, karnataka, india"])).toBe(
      '{"bengaluru","bengaluru, karnataka, india"}',
    );
  });

  it("escapes quotes and backslashes", () => {
    expect(pgArrayLiteral(['a"b', "c\\d"])).toBe('{"a\\"b","c\\\\d"}');
  });

  it("keeps braces inside the quotes", () => {
    expect(pgArrayLiteral(["a},{b"])).toBe('{"a},{b"}');
  });

  it("writes an empty list as an empty array", () => {
    expect(pgArrayLiteral([])).toBe("{}");
  });
});
