import { SupabaseClient } from "@supabase/supabase-js";
import { parseCurrencyCode, toIsoCurrency } from "@/helpers/currency/currencies";
import { buildQuery } from "@/helpers/jobs/filterQueryBuilder";
import { rerankJobsIfApplicable } from "@/helpers/jobs/ai-rerank-jobs";
import { getCutOffDate } from "@/utils/date";
import { AllJobWithRelations, TAICredits } from "@/utils/types";
import { Database } from "@/utils/types/database.types";

export type RelevanceSearchType =
  "standard" | "job_digest" | "job_digest_with_suggestions" | "similar_jobs";

export type SearchJobsParams = {
  jobType: string | null;
  location: string | null;
  visaRequirement: string | null;
  minSalary: string | null;
  /** ISO 4217 code: only jobs paid in it. With minSalary and no currency, the user's profile currency. */
  salaryCurrency: string | null;
  minExperience: string | null;
  maxExperience: string | null;
  /** Only jobs whose experience starts at or above this many years. The agent's min-only searches set it. */
  minExperienceFloor?: string | null;
  platform: string | null;
  companyName: string | null;
  sortBy: string;
  sortOrder: string;
  jobTitleKeywords: string | null;
  tab: "saved" | "applied" | null;
  /** Raw "created within N days" value; converted with getCutOffDate. */
  createdAfterDays: string | null;
  /** Explicit applicant for job digests (internal calls). */
  applicantUserId: string | null;
  /** Source job for similar-jobs relevance search. */
  jobId: string | null;
  cursor: string | null;
  limit: number;
  /** "digest" selects job_digest_with_suggestions for job digests. */
  digestType: string | null;
  /**
   * Internal only (job alerts): jobs created at or after this. Overrides
   * createdAfterDays. parseJobSearchParams never sets it, so no URL can.
   */
  createdSince?: Date | null;
  /** Internal only (job alerts): jobs to leave out, e.g. ones the user applied to. Never from a URL. */
  excludeJobIds?: string[] | null;
};

export type SearchJobsResult =
  | {
      ok: true;
      data: AllJobWithRelations[];
      totalCount: number;
      nextCursor: string | null;
      /** The relevance rerank failed, so `data` is in vector order. */
      rerankFailed?: true;
    }
  | { ok: false; status: 401 | 402 | 404; error: string };

/**
 * Mutable progress record for error reporting: `stage` is the step being
 * executed and `distinctId` the user the search runs for.
 */
export type SearchJobsTrace = { stage: string; distinctId: string };

const DEFAULT_PARAMS: SearchJobsParams = {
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
};

export function parseJobSearchParams(
  searchParams: URLSearchParams,
): SearchJobsParams {
  const tab = searchParams.get("tab");

  return {
    jobType: searchParams.get("jobType"),
    location: searchParams.get("location"),
    visaRequirement: searchParams.get("visaRequirement"),
    minSalary: searchParams.get("minSalary"),
    salaryCurrency: searchParams.get("salaryCurrency"),
    minExperience: searchParams.get("minExperience"),
    maxExperience: searchParams.get("maxExperience"),
    platform: searchParams.get("platform"),
    companyName: searchParams.get("companyName"),
    sortBy: searchParams.get("sortBy") ?? DEFAULT_PARAMS.sortBy,
    sortOrder: searchParams.get("sortOrder") ?? DEFAULT_PARAMS.sortOrder,
    jobTitleKeywords: searchParams.get("jobTitleKeywords"),
    tab: tab === "saved" || tab === "applied" ? tab : null,
    createdAfterDays: searchParams.get("createdAfter"),
    applicantUserId: searchParams.get("userId"),
    jobId: searchParams.get("jobId"),
    cursor: searchParams.get("cursor"),
    limit: parseInt(searchParams.get("limit") || String(DEFAULT_PARAMS.limit)),
    digestType: searchParams.get("type"),
  };
}

/**
 * The currency a salary filter is in. Amounts are only compared within one
 * currency: an explicit one wins; a minimum salary without one is in the
 * signed-in user's profile currency. Null when neither says (no currency
 * filter, as before).
 */
async function resolveSalaryCurrency(
  supabase: SupabaseClient<Database>,
  user: { id: string } | null,
  params: SearchJobsParams,
): Promise<string | null> {
  const explicit = parseCurrencyCode(params.salaryCurrency);
  if (explicit || !params.minSalary) return explicit;
  const userId = params.applicantUserId ?? user?.id;
  if (!userId) return null;
  const { data } = await supabase
    .from("user_info")
    .select("salary_currency")
    .eq("user_id", userId)
    .maybeSingle();
  return toIsoCurrency(data?.salary_currency);
}

/**
 * Job listing, filtering and relevance search shared by GET /api/jobs and the
 * agent tools. `user` is the caller's session or tool-context user (null when
 * signed out); it's never read from the request here. Expected failures (auth,
 * missing profile, credits) come back as `{ ok: false }`; unexpected errors
 * are thrown with `trace` showing where.
 */
export async function searchJobs(
  supabase: SupabaseClient<Database>,
  user: { id: string } | null,
  input: Partial<SearchJobsParams>,
  trace: SearchJobsTrace = { stage: "initialize", distinctId: "unknown" },
): Promise<SearchJobsResult> {
  const params = { ...DEFAULT_PARAMS, ...input };
  const { sortBy, applicantUserId, jobId, digestType } = params;

  if (applicantUserId) trace.distinctId = applicantUserId;

  trace.stage = "resolve_relevance_profile";
  let userEmbedding = null;
  let jobEmbedding = null;
  let userId;
  let aiCredits = 0;
  let relevanceSearchType: RelevanceSearchType | null = null;

  if (sortBy === "relevance") {
    if (applicantUserId) {
      userId = applicantUserId;
      relevanceSearchType =
        digestType === "digest" ? "job_digest_with_suggestions" : "job_digest";
    } else {
      relevanceSearchType = jobId ? "similar_jobs" : "standard";

      trace.stage = "authenticate_request";
      userId = user?.id;
      if (!userId) {
        return { ok: false, status: 401, error: "User not found." };
      }
      trace.distinctId = userId;

      if (jobId) {
        trace.stage = "fetch_similar_job_embedding";
        const { data: jobData, error: jobDataError } = await supabase
          .from("all_jobs")
          .select("embedding_new")
          .eq("id", jobId)
          .single();
        if (jobDataError && jobDataError.code !== "PGRST116") {
          throw jobDataError;
        }
        if (jobDataError || !jobData) {
          return {
            ok: false,
            status: 404,
            error: "Some error occured. Please try again later.",
          };
        }
        jobEmbedding = jobData.embedding_new;
      }
    }

    trace.stage = "fetch_user_embedding_and_credits";
    const { data: userData, error: userDataError } = await supabase
      .from("user_info")
      .select("embedding_new, ai_credits")
      .eq("user_id", userId)
      .single();

    if (userDataError && userDataError.code !== "PGRST116") {
      throw userDataError;
    }
    if (userDataError || !userData) {
      return { ok: false, status: 404, error: "User profile not found." };
    }
    aiCredits = userData.ai_credits;
    userEmbedding = userData.embedding_new;

    // Without its vector, a search matches nothing and would return every job.
    // An error, not an empty list: the feed worker saves what it gets.
    // `standard` reads the saved feed, so it needs none.
    if (relevanceSearchType === "similar_jobs" && !jobEmbedding) {
      return { ok: false, status: 404, error: "Similar jobs aren't available for this job yet." };
    }
    if (
      (relevanceSearchType === "job_digest" ||
        relevanceSearchType === "job_digest_with_suggestions") &&
      !userEmbedding
    ) {
      return { ok: false, status: 404, error: "User profile embedding not found." };
    }
  }

  if (
    relevanceSearchType === "standard" &&
    aiCredits < TAICredits.AI_SEARCH_ASK_AI_RESUME
  ) {
    return {
      ok: false,
      status: 402,
      error: "Insufficient AI credits. Please navigate to dashboard to top up.",
    };
  }

  trace.stage = "resolve_salary_currency";
  const salaryCurrency = await resolveSalaryCurrency(supabase, user, params);

  trace.stage = "build_jobs_query";
  const { data, error, nextCursor, count, matchedJobIds } = await buildQuery(
    supabase,
    user,
    {
      jobType: params.jobType,
      location: params.location,
      visaRequirement: params.visaRequirement,
      minSalary: params.minSalary,
      salaryCurrency,
      minExperience: params.minExperience,
      maxExperience: params.maxExperience,
      minExperienceFloor: params.minExperienceFloor ?? null,
      platform: params.platform,
      companyName: params.companyName,
      cursor: params.cursor,
      limit: params.limit,
      sortBy,
      sortOrder: params.sortOrder,
      jobTitleKeywords: params.jobTitleKeywords,
      isFavoriteTabActive: params.tab === "saved",
      isAppliedJobsTabActive: params.tab === "applied",
      userEmbedding,
      createdAfter: params.createdSince
        ? params.createdSince.toISOString()
        : params.createdAfterDays
          ? getCutOffDate(Number(params.createdAfterDays))
          : null,
      excludeJobIds: params.excludeJobIds ?? null,
      jobEmbedding,
      relevanceSearchType,
    },
  );

  if (error) {
    throw error;
  }

  // only used if relevanceSearchType is job_digest, similar_jobs or job_digest_with_suggestions.
  trace.stage = "rerank_jobs";
  const { initialJobs, totalCount, rerankFailed } = await rerankJobsIfApplicable(supabase, {
    initialJobs: data,
    initialCount: count,
    userId,
    jobId,
    aiCredits,
    matchedJobIds,
    relevanceSearchType,
    cursor: params.cursor,
  });

  return {
    ok: true,
    data: initialJobs,
    totalCount,
    nextCursor,
    ...(rerankFailed ? { rerankFailed } : {}),
  };
}
