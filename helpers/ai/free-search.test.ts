import { beforeEach, describe, expect, it, vi } from "vitest";
import { claimFreeSearch, hasFreeSearch } from "./free-search";
import { reportError } from "@/helpers/posthog/report-error";

vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));

const client = (result: { data: unknown; error: unknown }) => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => result };
  return { from: () => query, rpc: async () => result };
};

beforeEach(() => vi.mocked(reportError).mockClear());

describe("free search", () => {
  it("is also there for a rebuild granted for accepting a suggestion", async () => {
    expect(await hasFreeSearch(client({ data: { free_rebuild_available: true }, error: null }), "u1")).toBe(true);
  });

  it("is there only when the database says so", async () => {
    expect(await hasFreeSearch(client({ data: { free_search_available: true }, error: null }), "u1")).toBe(true);
    expect(await hasFreeSearch(client({ data: { free_search_available: false }, error: null }), "u1")).toBe(false);
    expect(await hasFreeSearch(client({ data: null, error: null }), "u1")).toBe(false);
    expect(await claimFreeSearch(client({ data: true, error: null }), "u1")).toBe(true);
    expect(await claimFreeSearch(client({ data: false, error: null }), "u1")).toBe(false);
  });

  it("charges as usual when the check fails", async () => {
    const failed = client({ data: null, error: new Error("down") });
    expect(await hasFreeSearch(failed, "u1")).toBe(false);
    expect(await claimFreeSearch(failed, "u1")).toBe(false);
    // Two flags read, one claim.
    expect(reportError).toHaveBeenCalledTimes(3);
  });
});
