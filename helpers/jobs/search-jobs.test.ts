import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseJobSearchParams, searchJobs } from "./search-jobs";
import { mockUser, setRequestUser } from "@/test/utils/auth";
import { getUserFromRequest } from "@/lib/supabase/get-user-from-request";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { buildQuery } from "@/helpers/jobs/filterQueryBuilder";
import { rerankJobsIfApplicable } from "@/helpers/jobs/ai-rerank-jobs";

vi.mock("@/lib/supabase/get-user-from-request", () => ({ getUserFromRequest: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/helpers/jobs/filterQueryBuilder", () => ({ buildQuery: vi.fn() }));
vi.mock("@/helpers/jobs/ai-rerank-jobs", () => ({ rerankJobsIfApplicable: vi.fn() }));

let supabase: SupabaseMock;

beforeEach(() => {
  supabase = createSupabaseMock();
  vi.mocked(buildQuery).mockResolvedValue({
    data: [{ id: "j1" }],
    error: null,
    nextCursor: null,
    count: 1,
    matchedJobIds: [],
  } as never);
  vi.mocked(rerankJobsIfApplicable).mockResolvedValue({
    initialJobs: [{ id: "j1" }],
    totalCount: 1,
  } as never);
});

describe("parseJobSearchParams", () => {
  it("returns defaults for empty params", () => {
    expect(parseJobSearchParams(new URLSearchParams())).toEqual({
      jobType: null,
      location: null,
      visaRequirement: null,
      minSalary: null,
      salaryCurrency: null,
      minExperience: null,
      maxExperience: null,
      platform: null,
      companyName: null,
      sortBy: "created_at",
      sortOrder: "desc",
      jobTitleKeywords: null,
      tab: null,
      createdAfterDays: null,
      applicantUserId: null,
      jobId: null,
      cursor: null,
      limit: 20,
      digestType: null,
    });
  });

  it("reads every supported param", () => {
    const params = parseJobSearchParams(
      new URLSearchParams({
        jobType: "Intern",
        location: "Remote",
        visaRequirement: "Required",
        minSalary: "1",
        salaryCurrency: "INR",
        minExperience: "2",
        maxExperience: "6",
        platform: "lever",
        companyName: "Acme",
        sortBy: "relevance",
        sortOrder: "asc",
        jobTitleKeywords: "go",
        tab: "applied",
        createdAfter: "14",
        userId: "u9",
        jobId: "j9",
        cursor: "c9",
        limit: "5",
        type: "digest",
      }),
    );

    expect(params).toMatchObject({
      jobType: "Intern",
      salaryCurrency: "INR",
      minExperience: "2",
      maxExperience: "6",
      tab: "applied",
      createdAfterDays: "14",
      applicantUserId: "u9",
      jobId: "j9",
      limit: 5,
      digestType: "digest",
    });
  });

  it("never reads the internal job alert params from a URL (JAT-030)", () => {
    const params = parseJobSearchParams(
      new URLSearchParams({ createdSince: "2020-01-01", excludeJobIds: "j1,j2" }),
    );
    expect(params).not.toHaveProperty("createdSince");
    expect(params).not.toHaveProperty("excludeJobIds");
  });

  it("ignores unknown tab values", () => {
    const params = parseJobSearchParams(new URLSearchParams({ tab: "other" }));

    expect(params.tab).toBeNull();
  });
});

describe("searchJobs", () => {
  it("fills defaults for a partial input", async () => {
    const result = await searchJobs(supabase.client, null, { location: "Remote", limit: 10 });

    expect(result).toEqual({ ok: true, data: [{ id: "j1" }], totalCount: 1, nextCursor: null });
    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      null,
      expect.objectContaining({
        location: "Remote",
        limit: 10,
        sortBy: "created_at",
        sortOrder: "desc",
        isFavoriteTabActive: false,
        isAppliedJobsTabActive: false,
        relevanceSearchType: null,
      }),
    );
  });

  it("passes the job alert window and exclusions to the query (JAT-030)", async () => {
    const since = new Date("2026-11-20T00:00:00Z");
    await searchJobs(supabase.client, null, { createdSince: since, createdAfterDays: "7", excludeJobIds: ["j1"] });

    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      null,
      expect.objectContaining({ createdAfter: since.toISOString(), excludeJobIds: ["j1"] }),
    );
  });

  it("returns a typed failure instead of throwing for expected errors", async () => {
    const result = await searchJobs(supabase.client, null, { sortBy: "relevance" });

    expect(result).toEqual({ ok: false, status: 401, error: "User not found." });
  });

  it("runs a relevance search for the given user, not the request's", async () => {
    await setRequestUser(mockUser({ id: "request-user" }));
    const user = mockUser({ id: "u1" });
    supabase.queue("user_info", { data: { embedding_new: "[0.1]", ai_credits: 10 }, error: null });

    await searchJobs(supabase.client, user, { sortBy: "relevance" });

    expect(getUserFromRequest).not.toHaveBeenCalled();
    expect(supabase.callsFor("user_info")[0].chain[1]).toEqual({ method: "eq", args: ["user_id", "u1"] });
    expect(buildQuery).toHaveBeenCalledWith(
      supabase.client,
      user,
      expect.objectContaining({ relevanceSearchType: "standard" }),
    );
    expect(rerankJobsIfApplicable).toHaveBeenCalledWith(
      supabase.client,
      expect.objectContaining({ userId: "u1" }),
    );
  });

  it.each([null, "digest"])(
    "refuses a job digest (type %s) for a user without an embedding",
    async (digestType) => {
      supabase.queue("user_info", { data: { embedding_new: null, ai_credits: 100 }, error: null });

      const result = await searchJobs(supabase.client, null, {
        sortBy: "relevance",
        applicantUserId: "u1",
        digestType,
      });

      expect(result).toMatchObject({ ok: false, status: 404 });
      expect(buildQuery).not.toHaveBeenCalled();
      expect(rerankJobsIfApplicable).not.toHaveBeenCalled();
    },
  );

  it("refuses similar jobs when the source job has no embedding", async () => {
    supabase.queue("all_jobs", { data: { embedding_new: null }, error: null });
    supabase.queue("user_info", { data: { embedding_new: "[0.1]", ai_credits: 100 }, error: null });

    const result = await searchJobs(supabase.client, mockUser({ id: "u1" }), {
      sortBy: "relevance",
      jobId: "j1",
    });

    expect(result).toMatchObject({ ok: false, status: 404 });
    expect(buildQuery).not.toHaveBeenCalled();
  });

  it("still reads the saved feed for a user without an embedding", async () => {
    supabase.queue("user_info", { data: { embedding_new: null, ai_credits: 100 }, error: null });

    const result = await searchJobs(supabase.client, mockUser({ id: "u1" }), { sortBy: "relevance" });

    expect(result.ok).toBe(true);
  });

  it("records the failing stage and distinct id in the trace", async () => {
    supabase.queue("user_info", { data: null, error: { code: "57014", message: "timeout" } });
    const trace = { stage: "initialize", distinctId: "unknown" };

    await expect(
      searchJobs(supabase.client, mockUser({ id: "u1" }), { sortBy: "relevance" }, trace),
    ).rejects.toEqual({
      code: "57014",
      message: "timeout",
    });
    expect(trace).toEqual({ stage: "fetch_user_embedding_and_credits", distinctId: "u1" });
  });

  describe("salary currency", () => {
    const passedCurrency = () => vi.mocked(buildQuery).mock.calls.at(-1)![2].salaryCurrency;

    it("passes an explicit currency as its code", async () => {
      await searchJobs(supabase.client, mockUser({ id: "u1" }), { minSalary: "100000", salaryCurrency: "inr" });

      expect(passedCurrency()).toBe("INR");
      expect(supabase.callsFor("user_info")).toHaveLength(0);
    });

    it("reads a minimum salary without a currency in the user's profile currency", async () => {
      supabase.queue("user_info", { data: { salary_currency: "EUR" }, error: null });

      await searchJobs(supabase.client, mockUser({ id: "u1" }), { minSalary: "50000" });

      expect(supabase.callsFor("user_info")[0].chain).toContainEqual({ method: "eq", args: ["user_id", "u1"] });
      expect(passedCurrency()).toBe("EUR");
    });

    it("adds no currency when signed out or without a salary", async () => {
      await searchJobs(supabase.client, null, { minSalary: "50000" });
      expect(passedCurrency()).toBeNull();

      await searchJobs(supabase.client, mockUser({ id: "u1" }), { location: "Remote" });
      expect(passedCurrency()).toBeNull();
      expect(supabase.callsFor("user_info")).toHaveLength(0);
    });
  });
});
