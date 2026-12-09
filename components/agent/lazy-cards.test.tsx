import dynamic from "next/dynamic";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({ default: vi.fn(() => () => null) }));

describe("lazy cards", () => {
  it("gives every card its own loading state, so none suspends the whole chat", async () => {
    await import("./lazy-cards");
    const calls = vi.mocked(dynamic).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    for (const [loader, options] of calls) {
      expect(options?.loading, String(loader)).toBeTypeOf("function");
    }
  });
});
