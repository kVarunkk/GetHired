import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { sendEmail, sendEmailForStatusUpdate } from "@/utils/email";
import { createSupabaseMock, type RecordedCall, type SupabaseMock } from "@/test/utils/supabase-mock";
import { processUserRelevance } from "./relevant-jobs-utils";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/utils/email", () => ({ sendEmail: vi.fn(), sendEmailForStatusUpdate: vi.fn() }));
vi.mock("react-email", () => ({ render: vi.fn(async () => "<html/>") }));
vi.mock("@/emails/RelevantJobsSetupUpdateEmail", () => ({ default: () => null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/helpers/jobs/feed-advice", () => ({ saveFeedAdvice: vi.fn(async () => []) }));

const USER_ID = "c1000000-0000-4000-8000-000000000001";
const fetchMock = vi.fn();
let supabase: SupabaseMock;

const has = (call: RecordedCall, method: string) => call.chain.some((m) => m.method === method);
const statusWrites = () => supabase.callsFor("user_info").filter((c) => has(c, "update"));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  supabase = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(supabase.client);
  supabase.queue("user_info", {
    data: { email: "a@example.com", full_name: "A", ai_credits: 100 },
    error: null,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("processUserRelevance", () => {
  it("returns the failure without writing failed or emailing the admin: the worker owns both (SM-REQ-013)", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));

    const result = await processUserRelevance(USER_ID, true);

    expect(result).toMatchObject({ success: false, error: expect.stringContaining("500") });
    expect(statusWrites()).toHaveLength(0);
    expect(sendEmailForStatusUpdate).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("keeps the stored feed when the rerank failed", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: "j1" }], rerankFailed: true }), { status: 200 }),
    );

    const result = await processUserRelevance(USER_ID, true);

    expect(result).toMatchObject({ success: false });
    expect(supabase.callsFor("user_relevant_jobs")).toHaveLength(0);
    expect(statusWrites()).toHaveLength(0);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("rebuilds the feed and moves the status to completed through a guarded write", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: [{ id: "j1" }] }), { status: 200 }));
    supabase.queue("user_info", { data: [{ user_id: USER_ID }], error: null });

    const result = await processUserRelevance(USER_ID, true);

    expect(result).toEqual({ success: true });
    const [write] = statusWrites();
    expect(write.chain.find((m) => m.method === "update")!.args[0]).toMatchObject({
      relevant_jobs_update_status: "completed",
    });
    expect(write.chain).toContainEqual({ method: "in", args: ["user_id", [USER_ID]] });
    expect(write.chain.some((m) => m.method === "in" && m.args[0] === "relevant_jobs_update_status")).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ toEmail: "a@example.com" }));
  });
  it("stores each job's place and how far the search widened (LM-REQ-030, 032)", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            { id: "j1", location_tier: "city", distance_km: 0 },
            { id: "j2", location_tier: "nearby", distance_km: 10 },
            { id: "j3" },
          ],
          locationScope: "radius_250",
        }),
        { status: 200 },
      ),
    );
    supabase.queue("user_info", { data: null, error: null });
    supabase.queue("user_info", { data: [{ user_id: USER_ID }], error: null });

    const result = await processUserRelevance(USER_ID, true);

    expect(result).toEqual({ success: true });
    const insert = supabase.callsFor("user_relevant_jobs").find((c) => has(c, "insert"))!;
    expect(insert.chain.find((m) => m.method === "insert")!.args[0]).toMatchObject([
      { jobs_id: "j1", relevance_rank: 1, location_tier: "city", distance_km: 0 },
      { jobs_id: "j2", relevance_rank: 2, location_tier: "nearby", distance_km: 10 },
      { jobs_id: "j3", relevance_rank: 3, location_tier: null, distance_km: null },
    ]);
    const scopeWrite = statusWrites().find((c) => "relevance_location_scope" in (c.chain.find((m) => m.method === "update")!.args[0] as object));
    expect(scopeWrite!.chain.find((m) => m.method === "update")!.args[0]).toEqual({ relevance_location_scope: "radius_250" });
  });

  it("leaves the scope alone when the search was not location-aware", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: [{ id: "j1" }] }), { status: 200 }));
    supabase.queue("user_info", { data: [{ user_id: USER_ID }], error: null });
    await processUserRelevance(USER_ID, true);
    expect(statusWrites().some((c) => "relevance_location_scope" in (c.chain.find((m) => m.method === "update")!.args[0] as object))).toBe(false);
  });
});
