import type { SearchJobsParams, SearchJobsResult } from "@/helpers/jobs/search-jobs";
import type { AllJobWithRelations } from "@/utils/types";
import type { FixtureJob } from "./fixtures/jobs";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LIMIT = 20;

/**
 * Stands in for `searchJobs`, over fixture jobs. It follows the filters in
 * `helpers/jobs/filterQueryBuilder.ts` closely enough for these cases. It has
 * no location aliases and no paging, and it sorts only by date (newest first
 * unless sortOrder is "asc") or by relevance. It doesn't test the real query.
 */
export type FakeJobStore = { jobs: FixtureJob[]; now: Date };

const stores = new WeakMap<object, FakeJobStore>();

/** Ties a store to a case's fake Supabase client, so runs don't share state. */
export const registerJobStore = (client: object, store: FakeJobStore) => stores.set(client, store);

const split = (value: string | null | undefined) =>
  (value ?? "").split("|").map((v) => v.trim()).filter(Boolean);

/** "Full Stack", "full-stack" and "fullstack" compare as the same words. */
const squash = (value: string) => value.toLowerCase().replace(/[\s-]+/g, "");

export function filterFixtureJobs(
  jobs: FixtureJob[],
  params: Partial<SearchJobsParams>,
  now: Date,
): FixtureJob[] {
  const keywords = split(params.jobTitleKeywords).map(squash);
  const locations = split(params.location).map(squash);
  const jobTypes = split(params.jobType);
  const companies = split(params.companyName).map(squash);
  const number = (value: string | null | undefined) => (value ? Number(value) : null);
  const minSalary = number(params.minSalary);
  const minExperience = number(params.minExperience);
  const maxExperience = number(params.maxExperience);
  const floor = number(params.minExperienceFloor);
  const withinDays = number(params.createdAfterDays);

  return jobs.filter(
    (job) =>
      (!keywords.length || keywords.some((k) => squash(job.job_name).includes(k))) &&
      (!locations.length || job.locations.some((l) => locations.includes(squash(l)))) &&
      (!jobTypes.length || jobTypes.includes(job.job_type)) &&
      (!companies.length || companies.includes(squash(job.company_name))) &&
      // Fixture jobs state no visa rule or source, so these filters match none.
      !params.visaRequirement &&
      !params.platform &&
      (!params.salaryCurrency || job.salary_currency === params.salaryCurrency) &&
      (minSalary === null || job.salary_min >= minSalary) &&
      (floor === null || job.experience_min >= floor) &&
      (minExperience === null || job.experience_max === null || job.experience_max >= minExperience) &&
      (maxExperience === null || job.experience_min <= maxExperience) &&
      (withinDays === null || Date.parse(job.created_at) >= now.getTime() - withinDays * DAY_MS),
  );
}

export async function searchJobs(
  client: object,
  _user: unknown,
  params: Partial<SearchJobsParams>,
): Promise<SearchJobsResult> {
  const store = stores.get(client);
  if (!store) throw new Error("No fake job store for this client.");

  const found = filterFixtureJobs(store.jobs, params, store.now);
  const direction = params.sortOrder === "asc" ? 1 : -1;
  const sorted = [...found].sort((a, b) =>
    params.sortBy === "relevance"
      ? a.relevanceRank - b.relevanceRank
      : direction * a.created_at.localeCompare(b.created_at),
  );
  return {
    ok: true,
    data: sorted.slice(0, params.limit ?? DEFAULT_LIMIT) as unknown as AllJobWithRelations[],
    totalCount: sorted.length,
    nextCursor: null,
  };
}
