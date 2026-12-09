import { parseMultiSelectParam } from "@/utils/formatters";
import { createServiceRoleClient } from "../../lib/supabase/service-role";
import {
  AllJobWithRelations,
  JobsBuildQueryResult,
  TJobTypeEnum,
} from "@/utils/types";
import { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { Database } from "@/utils/types/database.types";
import { pgArrayLiteral } from "@/helpers/db/pg-array";
import { expandLocations } from "@/helpers/locations/aliases";
import { FEED_MATCH_COUNT } from "@/helpers/jobs/feed-advice-view";
export const allJobsSelectString = `id, created_at, updated_at, job_name, job_type, platform, locations, salary_range, visa_requirement, salary_min, salary_max, salary_currency, company_name, experience, experience_min, experience_max, equity_range, equity_min, equity_max, status, ai_summary, is_platform_job`;

/**
 * Splits text into lowercase words the way `public.job_title_search_text`
 * does in SQL (migration 20261022120000_job_title_search): anything but a
 * letter, digit, "+" or "#" separates words. Keep the two in sync.
 */
export function titleWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter(Boolean);
}

/**
 * PostgREST `or` conditions matching a title keyword against
 * `all_jobs.job_name_search` (the title's words plus each adjacent pair
 * joined). The keyword is split the same way, and a two-word keyword is also
 * searched joined, so "fullstack", "full stack" and "full-stack" all find each
 * other.
 *
 * Each variant must match at the start of a word, so "react" finds "React
 * Native" and "developer" finds "Developers", but "ai" doesn't find
 * "Airspace". Variants of up to 3 characters are mostly acronyms (AI, ML, RAG,
 * SDE, QA) and must match a whole word.
 */
export function titleKeywordConditions(keyword: string): string[] {
  const words = titleWords(keyword);
  if (words.length === 0) return [];

  const variants = [words.join(" ")];
  if (words.length === 2) variants.push(words.join(""));

  return variants.map((variant) => {
    const term = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const end = variant.length <= 3 ? "( |$)" : "";
    const pattern = `(^| )${term}${end}`;
    // Quoted so commas and parentheses stay inside the value.
    return `job_name_search.imatch."${pattern.replace(/["\\]/g, "\\$&")}"`;
  });
}

/**
 * Builds and runs the job list query. `supabase` and `user` come from the
 * caller (the request's session, or the service role and the digest's user on
 * internal calls), so this never reads the request itself.
 */
export const buildQuery = async (
  supabase: SupabaseClient<Database>,
  user: { id: string } | null,
  {
    jobType,
    visaRequirement,
    location,
    minSalary,
    salaryCurrency,
    minExperience,
    maxExperience,
    minExperienceFloor,
    platform,
    companyName,
    cursor,
    limit,
    jobTitleKeywords,
    isFavoriteTabActive,
    isAppliedJobsTabActive,
    sortBy,
    sortOrder,
    userEmbedding,
    createdAfter,
    excludeJobIds,
    jobEmbedding,
    relevanceSearchType,
    presetMatchedJobIds,
  }: {
    jobType: string | null;
    visaRequirement: string | null;
    location: string | null;
    minSalary: string | null;
    /** ISO 4217 code; amounts are only compared within one currency. */
    salaryCurrency?: string | null;
    minExperience: string | null;
    maxExperience: string | null;
    /** Only jobs whose experience starts at or above this (the agent's min-only searches). */
    minExperienceFloor?: string | null;
    platform: string | null;
    companyName: string | null;
    cursor: string | null;
    limit: number | null;
    sortBy: string;
    sortOrder: string;
    jobTitleKeywords: string | null;
    isFavoriteTabActive: boolean;
    isAppliedJobsTabActive: boolean;
    userEmbedding: string | null;
    createdAfter: string | null;
    /** Jobs to leave out (job alerts: ones the user applied to). Internal callers only. */
    excludeJobIds?: string[] | null;
    jobEmbedding: string | null;
    relevanceSearchType:
      | "standard"
      | "job_digest"
      | "job_digest_with_suggestions"
      | "similar_jobs"
      | null;
    /**
     * Job ids a location-aware search already matched (helpers/jobs/location-feed.ts).
     * The user-embedding digests use them instead of the worldwide vector search.
     */
    presetMatchedJobIds?: string[] | null;
  },
): Promise<JobsBuildQueryResult> => {
  try {
    const jobTypesArray = parseMultiSelectParam<TJobTypeEnum>(jobType);
    const visaRequirementsArray = parseMultiSelectParam(visaRequirement);
    const locationsArray = parseMultiSelectParam(location);
    const platformsArray = parseMultiSelectParam(platform);
    const companyNamesArray = parseMultiSelectParam(companyName);
    const jobTitleKeywordsArray = parseMultiSelectParam(jobTitleKeywords);

    let query;
    let selectString;
    // The total of this query, with the tab and every filter applied, on the
    // first page only (later pages keep the first page's total). It is always
    // exact: above PostgREST's max rows an "estimated" count is the planner's
    // guess, which for `status = 'active'` is half the table.
    const countOption = cursor ? undefined : { count: "exact" as const };

    if (isFavoriteTabActive) {
      if (!user) {
        return {
          data: [],
          error: "User not authenticated to view favorite jobs.",
          count: 0,
          nextCursor: null,
          matchedJobIds: [],
        };
      }
      selectString = `
        ${allJobsSelectString},
        user_favorites!inner(*)
        
    `;
      query = supabase
        .from("all_jobs")
        .select(selectString, countOption)
        .eq("user_favorites.user_id", user.id);
    } else if (isAppliedJobsTabActive) {
      if (!user) {
        return {
          data: [],
          error: "User not authenticated to view applied jobs.",
          count: 0,
          nextCursor: null,
          matchedJobIds: [],
        };
      }
      selectString = `
       ${allJobsSelectString},
        applications!inner(id, status, created_at, all_jobs_id)
    `;
      query = supabase
        .from("all_jobs")
        .select(selectString, countOption)
        .eq("applications.applicant_user_id", user.id);
    } else if (relevanceSearchType === "standard") {
      if (!user) {
        return {
          data: [],
          error: "User not authenticated to view relevant jobs.",
          count: 0,
          nextCursor: null,
          matchedJobIds: [],
        };
      }
      selectString = `
        ${allJobsSelectString},
        user_relevant_jobs!inner(*)
     
    `;
      query = supabase
        .from("all_jobs")
        .select(selectString, countOption)
        .eq("user_relevant_jobs.user_id", user.id)
        .eq("listed", true);
    } else {
      selectString = `
       ${allJobsSelectString}
       
    `;
      query = supabase
        .from("all_jobs")
        .select(selectString, countOption)
        .eq("status", "active")
        // Link-only jobs are never listed (JL-REQ-025).
        .eq("listed", true);
    }

    if (cursor && sortBy !== "relevance") {
      const decoded = Buffer.from(cursor, "base64").toString("utf8");

      const parts = decoded.split("_");
      const lastId = parts.pop();
      const lastValue = parts.join("_");
      // Rows come in (sortBy, id) order, both in the same direction, with
      // nulls last either way (see the order below).
      const operator = sortOrder === "desc" ? "lt" : "gt";
      if (lastValue === "null") {
        // Already into the nulls: only the nulls after this id are left.
        query = query.is(sortBy, null).filter("id", operator, lastId);
      } else {
        // Quoted so commas and parentheses (e.g. in company names) stay
        // inside the value.
        const value = `"${lastValue.replace(/["\\]/g, "\\$&")}"`;
        query = query.or(
          `${sortBy}.${operator}.${value},and(${sortBy}.eq.${value},id.${operator}.${lastId}),${sortBy}.is.null`,
        );
      }
    }

    query = query.not("job_name", "is", null);
    query = query.not("job_name", "eq", "");

    let matchedJobIds: string[] = [];

    // --- VECTOR SEARCH ---
    if (
      presetMatchedJobIds &&
      (relevanceSearchType === "job_digest" ||
        relevanceSearchType === "job_digest_with_suggestions")
    ) {
      matchedJobIds = presetMatchedJobIds;
      query = query.in("id", matchedJobIds);
    } else if (
      ((relevanceSearchType === "job_digest" ||
        relevanceSearchType === "job_digest_with_suggestions") &&
        userEmbedding) ||
      (relevanceSearchType === "similar_jobs" && jobEmbedding)
    ) {
      const { data: searchData, error: searchError } = await supabase.rpc(
        "match_all_jobs_test",
        {
          embedding:
            relevanceSearchType === "similar_jobs"
              ? jobEmbedding!
              : userEmbedding!,
          // the cosine distance between the job and user embedding must be less than 0.35
          match_threshold: 0.35,
          match_count:
            relevanceSearchType === "job_digest_with_suggestions"
              ? 50
              : relevanceSearchType === "job_digest"
                ? FEED_MATCH_COUNT
                : 100,
          // Active jobs of any age. The RPC requires a date, so with no
          // createdAfter it gets the earliest one.
          min_created_at: createdAfter ?? new Date(0).toISOString(),
        },
      );

      if (searchError) {
        throw searchError;
      }

      console.log(searchData.length + " jobs found from vector search");
      matchedJobIds = searchData.map((job: { id: string }) => job.id);

      query = query.in("id", matchedJobIds);
    }

    if (sortBy !== "relevance" && createdAfter) {
      query = query.gte("created_at", createdAfter);
    }

    if (relevanceSearchType === "standard" && createdAfter) {
      query = query.gte("created_at", createdAfter);
    }

    // Before the limit, so the page and the total both leave them out.
    const excluded = (excludeJobIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (excluded.length > 0) {
      query = query.not("id", "in", `(${excluded.join(",")})`);
    }

    if (jobTypesArray.length > 0) {
      query = query.in("job_type", jobTypesArray);
    }

    if (visaRequirementsArray.length > 0) {
      query = query.in("visa_requirement", visaRequirementsArray);
    }

    if (locationsArray.length > 0) {
      // Every spelling of each place (e.g. bangalore + bengaluru), lowercased,
      // since jobs aren't always stored under the canonical name.
      const searchLocations = await expandLocations(locationsArray);
      query = query.filter("normalized_locations", "ov", pgArrayLiteral(searchLocations));
    }

    if (platformsArray.length > 0) {
      query = query.in("platform", platformsArray);
    }

    if (companyNamesArray.length > 0) {
      query = query.in("company_name", companyNamesArray);
    }

    const titleConditions = jobTitleKeywordsArray.flatMap(
      titleKeywordConditions,
    );
    if (titleConditions.length > 0) {
      query = query.or(titleConditions.join(","));
    }

    if (salaryCurrency) {
      query = query.eq("salary_currency", salaryCurrency);
    }
    if (minSalary) {
      query = query.gte("salary_min", parseInt(minSalary));
    }
    // The filter is the applicant's experience range; a job matches when its
    // range overlaps it. A job without a max ("2+ years") is open-ended, and
    // one without a min is unknown, so it's left out.
    if (minExperience || maxExperience || minExperienceFloor) {
      query = query.not("experience_min", "is", null);
    }
    if (minExperienceFloor) {
      query = query.gte("experience_min", parseInt(minExperienceFloor));
    }
    if (minExperience) {
      query = query.or(
        `experience_max.gte.${parseInt(minExperience)},experience_max.is.null`,
      );
    }
    if (maxExperience) {
      query = query.lte("experience_min", parseInt(maxExperience));
    }

    if (sortBy && sortBy !== "relevance") {
      query = query.order(sortBy, {
        ascending: sortOrder === "asc",
        nullsFirst: false,
      });
      query = query.order("id", { ascending: sortOrder === "asc" }); // Tiebreaker
    }

    if (limit && !relevanceSearchType) {
      query = query.limit(limit);
    }

    const { data, error, count } = (await query) as unknown as {
      data: AllJobWithRelations[] | null;
      error: PostgrestError | null;
      count: number | null;
    };

    if (relevanceSearchType === "standard" && data) {
      data.sort((a, b) => {
        const rankA = a.user_relevant_jobs?.[0]?.relevance_rank ?? 999;
        const rankB = b.user_relevant_jobs?.[0]?.relevance_rank ?? 999;
        return rankA - rankB;
      });
    }

    const totalCount = count ?? 0;

    let nextCursor = null;
    if (data && data.length === limit && !relevanceSearchType) {
      const lastItem = data[data.length - 1];
      const cursorValue = lastItem[sortBy as keyof typeof lastItem] ?? "null";

      if (lastItem.id) {
        nextCursor = Buffer.from(`${cursorValue}_${lastItem.id}`).toString(
          "base64",
        );
      }
    }

    if (data && data.length > 0 && user?.id) {
      const serviceRoleSupabase = createServiceRoleClient();
      const jobIds = data.map((job) => job.id);
      const { data: urlData } = await serviceRoleSupabase.rpc(
        "get_masked_job_urls",
        {
          p_job_ids: jobIds,
          p_user_id: user.id,
        },
      );

      const urlMap = new Map(
        (urlData ?? []).map((u) => [
          u.id,
          { job_url: u.job_url, company_url: u.company_url },
        ]),
      );

      data.forEach((job) => {
        const urls = urlMap.get(job.id);
        job.job_url = urls?.job_url ?? null;
        job.company_url = urls?.company_url ?? null;
      });
    }

    return {
      data: data || [],
      error,
      nextCursor,
      count: totalCount,
      matchedJobIds,
    };
  } catch (e: unknown) {
    return {
      data: [],
      error: e,
      nextCursor: null,
      count: 0,
      matchedJobIds: [],
    };
  }
};
