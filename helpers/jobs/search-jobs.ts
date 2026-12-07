import { THIN_FEED_JOBS } from "@/helpers/jobs/feed-advice-view";
import { SupabaseClient } from "@supabase/supabase-js";
import { parseCurrencyCode, toIsoCurrency } from "@/helpers/currency/currencies";
import { buildQuery } from "@/helpers/jobs/filterQueryBuilder";
import { rerankJobsIfApplicable } from "@/helpers/jobs/ai-rerank-jobs";
import { hasFreeSearch } from "@/helpers/ai/free-search";
import {
  applyLocationTiers,
  locationMatchingEnabled,
  matchJobsByLocation,
  OPEN_APPLICATION,
  type LocationMatch,
  type LocationScope,
  type LocationTier,
} from "@/helpers/jobs/location-feed";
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

/** A job from a location-aware relevance search also says where it is (LM-REQ-030). */
export type FeedJob = AllJobWithRelations & {
  location_tier?: LocationTier;
  distance_km?: number | null;
};

/** A location feed the rerank leaves shorter than this gets near-misses back. */
const MIN_FEED_JOBS = THIN_FEED_JOBS;
/** The least a rejected job's AI score (0 to about 4) must be to come back. */
const NEAR_MISS_SCORE = 1.5;

export type SearchJobsResult =
  | {
      ok: true;
      data: FeedJob[];
      /** How far the location search widened. Set only by user-embedding relevance searches with location matching on. */
      locationScope?: LocationScope;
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
  let preferredLocations: string[] = [];
  let experienceYears: number | null = null;
  let jobTypes: string[] = [];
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
      .select("embedding_new, ai_credits, preferred_locations, experience_years, job_type, desired_roles")
      .eq("user_id", userId)
      .single();

    if (userDataError && userDataError.code !== "PGRST116") {
      throw userDataError;
    }
    if (userDataError || !userData) {
      return { ok: false, status: 404, error: "User profile not found." };
    }
    aiCredits = userData.ai_credits;
    // A first feed still owed for free needs no credits.
    if (relevanceSearchType === "job_digest" && aiCredits < TAICredits.AI_SMART_SEARCH && (await hasFreeSearch(supabase, userId!))) {
      aiCredits = TAICredits.AI_SMART_SEARCH;
    }
    userEmbedding = userData.embedding_new;
    preferredLocations = userData.preferred_locations ?? [];
    experienceYears = userData.experience_years ?? null;
    jobTypes = userData.job_type ?? [];
    // Someone who names an internship as a wanted role takes internships, ticked or not.
    const wantsInternship = userData.desired_roles?.some((role) => /\bintern(ship)?s?\b/i.test(role));
    if (wantsInternship && jobTypes.length && !jobTypes.includes("Intern")) jobTypes = [...jobTypes, "Intern"];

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
    aiCredits < TAICredits.AI_SMART_SEARCH
  ) {
    return {
      ok: false,
      status: 402,
      error: "Insufficient AI credits. Please navigate to dashboard to top up.",
    };
  }

  trace.stage = "resolve_salary_currency";
  const salaryCurrency = await resolveSalaryCurrency(supabase, user, params);

  const createdAfter = params.createdSince
    ? params.createdSince.toISOString()
    : params.createdAfterDays
      ? getCutOffDate(Number(params.createdAfterDays))
      : null;

  // The feed and the digest search only the user's places, near them, in their
  // country, or remote for it (LM-REQ-020). An explicit location filter wins.
  let locationMatch: LocationMatch | null = null;
  if (
    (relevanceSearchType === "job_digest" ||
      relevanceSearchType === "job_digest_with_suggestions") &&
    userEmbedding &&
    !params.location &&
    locationMatchingEnabled()
  ) {
    trace.stage = "match_jobs_by_location";
    locationMatch = await matchJobsByLocation(
      supabase as unknown as SupabaseClient,
      preferredLocations,
      {
        embedding: userEmbedding,
        matchCount: relevanceSearchType === "job_digest_with_suggestions" ? 50 : 100,
        minCreatedAt: createdAfter ?? new Date(0).toISOString(),
        years: experienceYears,
        jobTypes,
      },
    );
  }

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
      createdAfter,
      excludeJobIds: params.excludeJobIds ?? null,
      jobEmbedding,
      relevanceSearchType,
      presetMatchedJobIds: locationMatch?.ids ?? null,
    },
  );

  if (error) {
    throw error;
  }

  // only used if relevanceSearchType is job_digest, similar_jobs or job_digest_with_suggestions.
  trace.stage = "rerank_jobs";
  const { initialJobs, totalCount, rerankFailed, checkedCount, jobScores } = await rerankJobsIfApplicable(supabase, {
    initialJobs: data,
    initialCount: count,
    userId,
    jobId,
    aiCredits,
    matchedJobIds,
    relevanceSearchType,
    cursor: params.cursor,
  });

  // After the rerank, so the order by place does not depend on the AI (LM-REQ-025).
  let jobs: FeedJob[] = initialJobs;
  let restored = 0;
  if (locationMatch) {
    trace.stage = "sort_jobs_by_location";
    // The rerank can reject nearly every job in a place. A feed that short gets
    // its best near-misses back, below what it kept; clearly poor fits stay out.
    // So do open applications: asking for nothing, they score well on anything.
    const kept = new Set(initialJobs.map((job) => job.id));
    const rejected = (data as FeedJob[])
      .filter((job) => !kept.has(job.id) && (jobScores?.[job.id] ?? 0) >= NEAR_MISS_SCORE && !OPEN_APPLICATION.test(job.job_name ?? ""))
      .sort((a, b) => jobScores![b.id] - jobScores![a.id])
      .slice(0, Math.max(0, MIN_FEED_JOBS - initialJobs.length));
    restored = rejected.length;
    jobs = await applyLocationTiers(
      supabase as unknown as SupabaseClient,
      [...initialJobs, ...rejected],
      locationMatch.context,
      { checkedCount: restored ? initialJobs.length : checkedCount, scores: jobScores },
    );
  }
  const searchedByLocation =
    relevanceSearchType === "job_digest" ||
    relevanceSearchType === "job_digest_with_suggestions";

  return {
    ok: true,
    data: jobs,
    totalCount: totalCount + restored,
    nextCursor,
    ...(searchedByLocation && locationMatchingEnabled()
      ? { locationScope: locationMatch?.scope ?? ("none" as const) }
      : {}),
    ...(rerankFailed ? { rerankFailed } : {}),
  };
}
