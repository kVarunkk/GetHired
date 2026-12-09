import { describe, expect, it } from "vitest";
import { fixEncoding, foldName } from "./text";

describe("fixEncoding", () => {
  it("repairs UTF-8 read as Latin-1, including the lowercased form", () => {
    expect(fixEncoding("MÃ¼nchen")).toBe("München");
    expect(fixEncoding("mã¼nchen")).toBe("münchen");
    expect(fixEncoding("kã¶ln")).toBe("köln");
  });

  it("leaves clean text alone", () => {
    expect(fixEncoding("München")).toBe("München");
    expect(fixEncoding("Seattle")).toBe("Seattle");
    expect(fixEncoding("São Paulo")).toBe("São Paulo");
  });
});

describe("foldName", () => {
  it("lowercases, removes accents and collapses spaces", () => {
    expect(foldName("  Zürich ")).toBe("zurich");
    expect(foldName("São   Paulo")).toBe("sao paulo");
  });

  it("repairs damaged text before folding", () => {
    expect(foldName("mã¼nchen")).toBe("munchen");
  });
});
