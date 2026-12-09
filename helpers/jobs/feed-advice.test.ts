import { beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { suggestFeedChanges } from "@/helpers/jobs/feed-suggestions";
import { refreshProfileAfterChange } from "@/helpers/user/queue-profile-refresh";
import { applyFeedChanges, loadFeedAdvice, saveFeedAdvice } from "./feed-advice";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/helpers/jobs/feed-suggestions", () => ({ suggestFeedChanges: vi.fn() }));
vi.mock("@/helpers/user/queue-profile-refresh", () => ({ refreshProfileAfterChange: vi.fn() }));

const INTERN = { kind: "job_type", value: "Intern", jobIds: ["a", "b", "c"] };

/** A client whose reads answer with `row`, recording every write and RPC. */
const client = (row: unknown, rpcData: unknown = true) => {
  const writes: unknown[] = [];
  const rpc = vi.fn(async () => ({ data: rpcData, error: null }));
  const query = {
    select: () => query,
    eq: () => query,
    single: async () => ({ data: row, error: null }),
    maybeSingle: async () => ({ data: row, error: null }),
    upsert: async (value: unknown) => (writes.push(value), { error: null }),
    update: (value: unknown) => (writes.push(value), query),
  };
  return { from: () => query, rpc, writes };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
  vi.mocked(suggestFeedChanges).mockResolvedValue([INTERN] as never);
  vi.mocked(refreshProfileAfterChange).mockResolvedValue("queued");
});

describe("saveFeedAdvice", () => {
  it("works out suggestions only for a thin feed", async () => {
    const db = client(null);
    vi.mocked(createServiceRoleClient).mockReturnValue(db as never);

    expect(await saveFeedAdvice("u1", 3)).toEqual([INTERN]);
    expect(await saveFeedAdvice("u1", 40)).toEqual([]);

    expect(suggestFeedChanges).toHaveBeenCalledTimes(1);
    expect(db.writes).toMatchObject([{ match_count: 3, suggestions: [INTERN] }, { match_count: 40, suggestions: [] }]);
  });

  it("still saves the count when suggestions fail", async () => {
    const db = client(null);
    vi.mocked(createServiceRoleClient).mockReturnValue(db as never);
    vi.mocked(suggestFeedChanges).mockRejectedValue(new Error("down"));

    expect(await saveFeedAdvice("u1", 0)).toEqual([]);
    expect(db.writes).toMatchObject([{ match_count: 0, suggestions: [] }]);
  });
});

describe("loadFeedAdvice", () => {
  const row = (over: object) => client({ match_count: 2, suggestions: [INTERN], free_rebuild_granted_at: null, ...over });

  it("says whether a rebuild is still free today", async () => {
    expect(await loadFeedAdvice(row({}), "u1")).toMatchObject({ matchCount: 2, rebuildIsFree: true });
    expect(await loadFeedAdvice(row({ free_rebuild_granted_at: new Date().toISOString() }), "u1")).toMatchObject({ rebuildIsFree: false });
  });

  it("has nothing for a feed that isn't thin", async () => {
    expect(await loadFeedAdvice(row({ match_count: 10 }), "u1")).toBeNull();
    expect(await loadFeedAdvice(client(null), "u1")).toBeNull();
  });
});

describe("applyFeedChanges", () => {
  const SKILLS = { kind: "skills" };
  const PROFILE = { desired_roles: ["Annotator"], job_type: ["Fulltime"], top_skills: ["React"], preferred_locations: ["Remote"] };
  const setup = (suggestions: object[]) => {
    const db = client({ suggestions });
    const user = client(PROFILE);
    vi.mocked(createServiceRoleClient).mockReturnValue(db as never);
    return { db, user };
  };

  it("adds the stored changes, grants the free rebuild, then queues one", async () => {
    const { db, user } = setup([INTERN, SKILLS]);

    const result = await applyFeedChanges(user, "u1", { picks: [{ kind: "job_type", value: "Intern" }], skills: ["React", "CSS"] });

    expect(result).toEqual({ ok: true, free: true, refresh: "queued" });
    expect(user.writes).toEqual([{ job_type: ["Fulltime", "Intern"], top_skills: ["React", "CSS"] }]);
    expect(db.writes).toEqual([{ suggestions: [] }]);
    expect(db.rpc).toHaveBeenCalledWith("grant_free_rebuild", { p_user_id: "u1" });
    expect(refreshProfileAfterChange).toHaveBeenCalledTimes(1);
    expect(db.rpc.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(refreshProfileAfterChange).mock.invocationCallOrder[0]);
  });

  it.each([
    ["a role we didn't suggest", { picks: [{ kind: "role", value: "Anything" }] }],
    ["locations we didn't ask for", { picks: [], locations: ["Pune"] }],
    ["a list that adds nothing", { picks: [], skills: ["react"] }],
  ])("refuses %s, so nothing is free for it", async (_name, changes) => {
    const { db, user } = setup([INTERN, SKILLS]);

    const result = await applyFeedChanges(user, "u1", changes);

    expect(result.ok).toBe(false);
    expect(user.writes).toEqual([]);
    expect(db.rpc).not.toHaveBeenCalled();
    expect(refreshProfileAfterChange).not.toHaveBeenCalled();
  });
});
