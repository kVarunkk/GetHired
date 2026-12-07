/**
 * Characterisation tests for GET /api/jobs (TASK-020).
 * They pin the route's current behaviour so the extraction into
 * helpers/jobs/search-jobs.ts can be checked for regressions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { buildRequest } from "@/test/utils/request";
import { mockUser, setRequestUser } from "@/test/utils/auth";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createClient } from "@/lib/supabase/server";
import { getUserFromRequest } from "@/lib/supabase/get-user-from-request";
import { buildQuery } from "@/helpers/jobs/filterQueryBuilder";
import { rerankJobsIfApplicable } from "@/helpers/jobs/ai-rerank-jobs";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { applyLocationTiers, matchJobsByLocation } from "@/helpers/jobs/location-feed";

vi.mock("@/lib/supabase/get-user-from-request", () => ({ getUserFromRequest: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/jobs/filterQueryBuilder", () => ({ buildQuery: vi.fn() }));
vi.mock("@/helpers/jobs/ai-rerank-jobs", () => ({ rerankJobsIfApplicable: vi.fn() }));
vi.mock("@/helpers/jobs/location-feed", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/jobs/location-feed")>()),
  matchJobsByLocation: vi.fn(),
  applyLocationTiers: vi.fn(),
}));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({
  eventCaptureServerException: vi.fn(),
}));

const JOBS = [{ id: "j1" }, { id: "j2" }];
const RERANKED = [{ id: "j2" }, { id: "j1" }];

const DEFAULT_QUERY_ARGS = {
  jobType: null,
  location: null,
  visaRequirement: null,
  minSalary: null,
  salaryCurrency: null,
  minExperience: null,
  maxExperience: null,
  // The agent's min-only searches set it; /api/jobs never does.
  minExperienceFloor: null,
  platform: null,
  companyName: null,
  cursor: null,
  limit: 20,
  sortBy: "created_at",
  sortOrder: "desc",
  jobTitleKeywords: null,
  isFavoriteTabActive: false,
  isAppliedJobsTabActive: false,
  userEmbedding: null,
  createdAfter: null,
  jobEmbedding: null,
  relevanceSearchType: null,
  presetMatchedJobIds: null,
  excludeJobIds: null,
};

let supabase: SupabaseMock;
let serviceSupabase: SupabaseMock;

const get = (searchParams: Record<string, string> = {}, headers?: Record<string, string>) =>
  GET(buildRequest("/api/jobs", { searchParams, headers }));

beforeEach(() => {
  vi.stubEnv("INTERNAL_API_SECRET", "internal-secret");
  supabase = createSupabaseMock();
  serviceSupabase = createSupabaseMock();
  vi.mocked(createClient).mockResolvedValue(supabase.client);
  vi.mocked(createServiceRoleClient).mockReturnValue(serviceSupabase.client);
  vi.mocked(buildQuery).mockResolvedValue({
    data: JOBS,
    error: null,
    nextCursor: "cursor-2",
    count: 42,
    matchedJobIds: ["j1", "j2"],
  } as never);
  vi.mocked(rerankJobsIfApplicable).mockResolvedValue({
    initialJobs: RERANKED,
    totalCount: 40,
  } as never);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("GET /api/jobs: listing and filters", () => {
  it("lists jobs with default params through the request-scoped client", async () => {
    const res = await get();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: RERANKED,
      totalCount: 40,
      nextCursor: "cursor-2",
    });
    expect(buildQuery).toHaveBeenCalledWith(supabase.client, null, DEFAULT_QUERY_ARGS);
    expect(rerankJobsIfApplicable).toHaveBeenCalledWith(supabase.client, {
      initialJobs: JOBS,
      initialCount: 42,
      userId: undefined,
      jobId: null,
      aiCredits: 0,
      matchedJobIds: ["j1", "j2"],
      relevanceSearchType: null,
      cursor: null,
    });
    expect(createClient).toHaveBeenCalled();
    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(supabase.calls).toEqual([]);
  });

  it("passes every filter param through to buildQuery", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-11T10:00:00.000Z"));

    await get({
      jobType: "Fulltime|Contract",
      location: "Remote|India",
      visaRequirement: "Will Sponsor",
      minSalary: "100000",
      salaryCurrency: "inr",
      minExperience: "3",
      maxExperience: "8",
      platform: "ycombinator",
      companyName: "Acme",
      sortBy: "salary_max",
      sortOrder: "asc",
      jobTitleKeywords: "react|frontend",
      createdAfter: "7",
      cursor: "abc",
      limit: "10",
    });

    expect(buildQuery).toHaveBeenCalledWith(supabase.client, null, {
      ...DEFAULT_QUERY_ARGS,
      jobType: "Fulltime|Contract",
      location: "Remote|India",
      visaRequirement: "Will Sponsor",
      minSalary: "100000",
      salaryCurrency: "INR",
      minExperience: "3",
      maxExperience: "8",
      platform: "ycombinator",
      companyName: "Acme",
      sortBy: "salary_max",
      sortOrder: "asc",
      jobTitleKeywords: "react|frontend",
      createdAfter: "2026-10-04T00:00:00.000Z",
      cursor: "abc",
      limit: 10,
    });
  });

  it("maps tab=saved to isFavoriteTabActive", async () => {
    await get({ tab: "saved" });

    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      null,
      expect.objectContaining({ isFavoriteTabActive: true, isAppliedJobsTabActive: false }),
    );
  });

  it("maps tab=applied", async () => {
    await get({ tab: "applied" });

    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      null,
      expect.objectContaining({
        isFavoriteTabActive: false,
        isAppliedJobsTabActive: true,
      }),
    );
  });

  it("uses the service-role client for internal calls", async () => {
    await get({}, { "X-Internal-Secret": "internal-secret" });

    expect(createServiceRoleClient).toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
    expect(buildQuery).toHaveBeenCalledWith(
      serviceSupabase.client,
      null,
      expect.anything(),
    );
    expect(rerankJobsIfApplicable).toHaveBeenCalledWith(
      serviceSupabase.client,
      expect.anything(),
    );
  });

  it("hands buildQuery the request's user, not one it looks up itself", async () => {
    const user = mockUser({ id: "u1" });
    await setRequestUser(user);

    await get({ tab: "saved" });

    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      user,
      expect.objectContaining({ isFavoriteTabActive: true }),
    );
  });

  it("treats a wrong internal secret as a normal call", async () => {
    await get({}, { "X-Internal-Secret": "wrong" });

    expect(createClient).toHaveBeenCalled();
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });
});

describe("GET /api/jobs: relevance search", () => {
  it("runs a standard relevance search for the signed-in user", async () => {
    await setRequestUser(mockUser({ id: "u1" }));
    supabase.queue("user_info", {
      data: { embedding_new: "[0.1,0.2]", ai_credits: 10 },
      error: null,
    });

    const res = await get({ sortBy: "relevance" });

    expect(res.status).toBe(200);
    expect(supabase.callsFor("user_info")[0].chain).toEqual([
      { method: "select", args: ["embedding_new, ai_credits, preferred_locations, experience_years, job_type, desired_roles"] },
      { method: "eq", args: ["user_id", "u1"] },
      { method: "single", args: [] },
    ]);
    expect(buildQuery).toHaveBeenCalledWith(supabase.client, expect.objectContaining({ id: "u1" }), {
      ...DEFAULT_QUERY_ARGS,
      sortBy: "relevance",
      userEmbedding: "[0.1,0.2]",
      relevanceSearchType: "standard",
    });
    expect(rerankJobsIfApplicable).toHaveBeenCalledWith(
      supabase.client,
      expect.objectContaining({
        userId: "u1",
        aiCredits: 10,
        relevanceSearchType: "standard",
      }),
    );
  });

  it("returns 402 when a standard relevance search lacks credits", async () => {
    await setRequestUser(mockUser({ id: "u1" }));
    supabase.queue("user_info", {
      data: { embedding_new: "[0.1]", ai_credits: 2 },
      error: null,
    });

    const res = await get({ sortBy: "relevance" });

    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({
      error: "Insufficient AI credits. Please navigate to dashboard to top up.",
    });
    expect(buildQuery).not.toHaveBeenCalled();
  });

  it("returns 401 for a relevance search without a user", async () => {
    await setRequestUser(null);

    const res = await get({ sortBy: "relevance" });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "User not found." });
    expect(buildQuery).not.toHaveBeenCalled();
  });

  it("returns 404 when the user's profile is missing", async () => {
    await setRequestUser(mockUser({ id: "u1" }));
    supabase.queue("user_info", {
      data: null,
      error: { code: "PGRST116", message: "no rows" },
    });

    const res = await get({ sortBy: "relevance" });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "User profile not found." });
  });

  it("finds similar jobs using the job's embedding", async () => {
    await setRequestUser(mockUser({ id: "u1" }));
    supabase.queue("all_jobs", { data: { embedding_new: "[0.9]" }, error: null });
    supabase.queue("user_info", {
      data: { embedding_new: "[0.1]", ai_credits: 0 },
      error: null,
    });

    const res = await get({ sortBy: "relevance", jobId: "job-1" });

    expect(res.status).toBe(200);
    expect(supabase.callsFor("all_jobs")[0].chain).toEqual([
      { method: "select", args: ["embedding_new"] },
      { method: "eq", args: ["id", "job-1"] },
      { method: "single", args: [] },
    ]);
    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      expect.objectContaining({ id: "u1" }),
      expect.objectContaining({
        jobEmbedding: "[0.9]",
        userEmbedding: "[0.1]",
        relevanceSearchType: "similar_jobs",
      }),
    );
    expect(rerankJobsIfApplicable).toHaveBeenCalledWith(
      supabase.client,
      expect.objectContaining({ jobId: "job-1", relevanceSearchType: "similar_jobs" }),
    );
  });

  it("returns 404 when the similar-jobs source job is missing", async () => {
    await setRequestUser(mockUser({ id: "u1" }));
    supabase.queue("all_jobs", {
      data: null,
      error: { code: "PGRST116", message: "no rows" },
    });

    const res = await get({ sortBy: "relevance", jobId: "missing" });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "Some error occured. Please try again later.",
    });
    expect(supabase.callsFor("user_info")).toHaveLength(0);
  });

  it("runs a job digest for an explicit userId without needing a session", async () => {
    await setRequestUser(null);
    supabase.queue("user_info", {
      data: { embedding_new: "[0.3]", ai_credits: 1 },
      error: null,
    });

    const res = await get({ sortBy: "relevance", userId: "digest-user" });

    expect(res.status).toBe(200);
    expect(supabase.callsFor("user_info")[0].chain[1]).toEqual({
      method: "eq",
      args: ["user_id", "digest-user"],
    });
    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      null,
      expect.objectContaining({
        relevanceSearchType: "job_digest",
        userEmbedding: "[0.3]",
      }),
    );
  });

  it("looks the digest user up by id on internal calls", async () => {
    const digestUser = mockUser({ id: "digest-user" });
    const getUserById = vi.fn().mockResolvedValue({ data: { user: digestUser }, error: null });
    Object.assign(serviceSupabase.client.auth, { admin: { getUserById } });
    serviceSupabase.queue("user_info", {
      data: { embedding_new: "[0.3]", ai_credits: 1 },
      error: null,
    });

    await get(
      { sortBy: "relevance", userId: "digest-user" },
      { "X-Internal-Secret": "internal-secret" },
    );

    expect(getUserById).toHaveBeenCalledWith("digest-user");
    expect(getUserFromRequest).not.toHaveBeenCalled();
    expect(buildQuery).toHaveBeenCalledWith(
      serviceSupabase.client,
      digestUser,
      expect.objectContaining({ relevanceSearchType: "job_digest" }),
    );
  });

  it("uses job_digest_with_suggestions for type=digest", async () => {
    supabase.queue("user_info", {
      data: { embedding_new: "[0.3]", ai_credits: 1 },
      error: null,
    });

    await get({ sortBy: "relevance", userId: "digest-user", type: "digest" });

    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      null,
      expect.objectContaining({ relevanceSearchType: "job_digest_with_suggestions" }),
    );
  });
});

describe("GET /api/jobs: location-aware digest", () => {
  const MATCH = {
    ids: ["j9", "j8"],
    scope: "radius_250" as const,
    context: { distanceKm: { seattle: 0 }, countryCodes: ["US"], pickedCountryCodes: [] as string[] },
  };
  const digest = (data: Record<string, unknown> = { embedding_new: "[0.3]", ai_credits: 1, preferred_locations: ["Seattle"] }) => {
    supabase.queue("user_info", { data, error: null });
    return get({ sortBy: "relevance", userId: "digest-user" });
  };

  beforeEach(() => {
    vi.mocked(matchJobsByLocation).mockResolvedValue(MATCH);
    vi.mocked(applyLocationTiers).mockImplementation((async (_s: unknown, jobs: { id: string }[]) =>
      jobs.map((job) => ({ ...job, location_tier: "city", distance_km: 0 }))) as never);
  });

  it("does nothing unless LOCATION_MATCHING_ENABLED is true", async () => {
    const res = await digest();
    expect(matchJobsByLocation).not.toHaveBeenCalled();
    expect(applyLocationTiers).not.toHaveBeenCalled();
    expect(buildQuery).toHaveBeenCalledWith(supabase.client, null, expect.objectContaining({ presetMatchedJobIds: null }));
    expect(await res.json()).toEqual({ data: RERANKED, totalCount: 40, nextCursor: "cursor-2" });
  });

  it("searches the user's places, tiers the reranked jobs and reports how far it widened", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    const res = await digest();

    expect(matchJobsByLocation).toHaveBeenCalledWith(supabase.client, ["Seattle"], expect.objectContaining({ embedding: "[0.3]", matchCount: 100 }));
    expect(buildQuery).toHaveBeenCalledWith(supabase.client, null, expect.objectContaining({ presetMatchedJobIds: ["j9", "j8"] }));
    expect(applyLocationTiers).toHaveBeenCalledWith(supabase.client, RERANKED, MATCH.context, { checkedCount: undefined, scores: undefined });
    expect(await res.json()).toMatchObject({
      locationScope: "radius_250",
      data: [{ id: "j2", location_tier: "city" }, { id: "j1", location_tier: "city" }],
    });
  });

  it("tops up a feed the rerank nearly emptied with its best near-misses only", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    const scores = { j6: 3, j7: 0.4, j8: 1.5, j9: 2.1 };
    const found = [{ id: "j6", job_name: "Engineering Talent Pool" }, { id: "j7" }, { id: "j8" }, { id: "j9" }];
    vi.mocked(buildQuery).mockResolvedValue({ data: found, count: 4, matchedJobIds: MATCH.ids } as never);
    vi.mocked(rerankJobsIfApplicable).mockResolvedValue({ initialJobs: RERANKED as never, totalCount: 2, checkedCount: 2, jobScores: scores });
    const res = await digest();
    // Kept jobs first, then the near-misses best first; the poor fit and the talent pool stay out.
    expect(applyLocationTiers).toHaveBeenCalledWith(supabase.client, [...RERANKED, { id: "j9" }, { id: "j8" }], MATCH.context, { checkedCount: RERANKED.length, scores });
    expect(await res.json()).toMatchObject({ totalCount: 4 });
  });

  it.each([
    [["Finance Intern"], ["Fulltime"], ["Fulltime", "Intern"]],
    [["Internal Auditor"], ["Fulltime"], ["Fulltime"]],
    [["Marketing Internship"], [], []],
  ])("searches internships when a wanted role is one (%j, %j)", async (desired_roles, job_type, jobTypes) => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    await digest({ embedding_new: "[0.3]", ai_credits: 1, preferred_locations: ["Seattle"], desired_roles, job_type });
    expect(matchJobsByLocation).toHaveBeenCalledWith(supabase.client, ["Seattle"], expect.objectContaining({ jobTypes }));
  });

  it("asks for 50 jobs for the digest email", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    supabase.queue("user_info", { data: { embedding_new: "[0.3]", ai_credits: 1, preferred_locations: ["Seattle"] }, error: null });
    await get({ sortBy: "relevance", userId: "digest-user", type: "digest" });
    expect(matchJobsByLocation).toHaveBeenCalledWith(supabase.client, ["Seattle"], expect.objectContaining({ matchCount: 50 }));
  });

  it("keeps the worldwide search for a user with no places", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    vi.mocked(matchJobsByLocation).mockResolvedValue(null);
    const res = await digest({ embedding_new: "[0.3]", ai_credits: 1, preferred_locations: null });
    expect(matchJobsByLocation).toHaveBeenCalledWith(supabase.client, [], expect.anything());
    expect(buildQuery).toHaveBeenCalledWith(supabase.client, null, expect.objectContaining({ presetMatchedJobIds: null }));
    expect(applyLocationTiers).not.toHaveBeenCalled();
    expect(await res.json()).toMatchObject({ locationScope: "none" });
  });

  it("lets an explicit location filter win", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    supabase.queue("user_info", { data: { embedding_new: "[0.3]", ai_credits: 1, preferred_locations: ["Seattle"] }, error: null });
    await get({ sortBy: "relevance", userId: "digest-user", location: "London" });
    expect(matchJobsByLocation).not.toHaveBeenCalled();
  });

  it("does not touch the saved feed the page reads", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    supabase.queue("user_info", { data: { embedding_new: "[0.3]", ai_credits: 99, preferred_locations: ["Seattle"] }, error: null });
    await GET(buildRequest("/api/jobs", { searchParams: { sortBy: "relevance" } }));
    expect(matchJobsByLocation).not.toHaveBeenCalled();
  });

  it("fails the request when the location search fails, so the feed worker retries", async () => {
    vi.stubEnv("LOCATION_MATCHING_ENABLED", "true");
    vi.mocked(matchJobsByLocation).mockRejectedValue(new Error("rpc failed"));
    const res = await digest();
    expect(res.status).toBe(500);
  });
});

describe("GET /api/jobs: errors", () => {
  it("returns 500 and reports the stage when buildQuery fails", async () => {
    vi.mocked(buildQuery).mockResolvedValue({
      data: null,
      error: { message: "query exploded", code: "XX000", details: "d", hint: "h" },
    } as never);

    const res = await get({ createdAfter: "3" });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "query exploded" });
    expect(eventCaptureServerException).toHaveBeenCalledWith({
      error: new Error("query exploded"),
      distinctId: "unknown",
      properties: {
        flow: "jobs_api",
        failure_stage: "build_jobs_query",
        error_message: "query exploded",
        error_name: undefined,
        error_code: "XX000",
        error_details: "d",
        error_hint: "h",
        request_path: "/api/jobs",
        sort_by: "created_at",
        created_after_days: "3",
        filters: [],
        tab: null,
        has_cursor: false,
        internal_call: false,
      },
    });
  });

  it("reports fetch_user_embedding_and_credits for non-404 profile errors", async () => {
    await setRequestUser(mockUser({ id: "u1" }));
    supabase.queue("user_info", {
      data: null,
      error: { code: "57014", message: "statement timeout" },
    });

    const res = await get({ sortBy: "relevance" });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "statement timeout" });
    expect(eventCaptureServerException).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: "u1",
        properties: expect.objectContaining({
          failure_stage: "fetch_user_embedding_and_credits",
          sort_by: "relevance",
        }),
      }),
    );
  });

  it("reports rerank_jobs when reranking throws", async () => {
    vi.mocked(rerankJobsIfApplicable).mockRejectedValue(new Error("rerank down"));

    const res = await get();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "rerank down" });
    expect(eventCaptureServerException).toHaveBeenCalledWith(
      expect.objectContaining({
        properties: expect.objectContaining({
          failure_stage: "rerank_jobs",
          error_name: "Error",
        }),
      }),
    );
  });
});
