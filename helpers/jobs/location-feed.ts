import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_RADIUS_KM, WIDE_RADIUS_KM, expandUserPlaces, type UserPlaces } from "@/helpers/locations/nearby";

/**
 * Location-aware relevance search (plan/location-matching, LM-REQ-020 to 025,
 * 030 to 032): the vector search runs only over jobs in the user's places, near
 * them, in their country, or remote for their country, and the final list is
 * ordered by how well a job fits, with a head start for the closer ones.
 */

/** A feed with fewer matches than this widens its search (LM-REQ-024). */
export const MIN_LOCATION_MATCHES = 30;
/** Cosine distance a job must be under. Looser when a place gives fewer than the minimum. */
const MATCH_THRESHOLD = 0.35;
const LOOSE_THRESHOLD = 0.45;
/** The AI rerank reads this many, so it checks every looser match. */
const LOOSE_MATCH_COUNT = 50;
/** How far a job's experience may be from the user's, above or below. */
export const FEED_EXPERIENCE_YEARS = 2;
/** Head start on the AI's 0 to 4 score: a job further off must fit this much better to rank higher. */
const AT_YOUR_PLACE = 0.5;
const IN_REACH = 0.25;
/** Postings that name no actual opening. They go to the bottom. */
export const OPEN_APPLICATION =
  /initiativbewerbung|spontaneous application|open application|general (application|opportunit)|talent (pool|community)(?! (manager|lead|partner|specialist))|expression of interest|future opportunit|find the right role|students database|are you the talent/i;
/** Postgres's error code for a statement timeout. */
const QUERY_CANCELED = "57014";

export type LocationScope = "radius_80" | "radius_250" | "country" | "none";
export type LocationTier = "city" | "nearby" | "country" | "remote";

/** Off unless LOCATION_MATCHING_ENABLED=true, so the feed build can be switched back to worldwide. */
export const locationMatchingEnabled = () => process.env.LOCATION_MATCHING_ENABLED === "true";

export type TierContext = {
  /** Distance in km from the nearest picked city, by place id. Picked cities are 0. */
  distanceKm: Record<number, number>;
  /** Every country the user is in or picked. */
  countryCodes: string[];
  /** Countries the user picked as a place (India): their jobs are what the user asked for, not a widening. */
  pickedCountryCodes: string[];
  /** The user picked "Remote": such work is as good as work in their city. */
  wantsRemote?: boolean;
};

export type LocationMatch = {
  /** Job ids under the similarity threshold, nearest first. */
  ids: string[];
  /** "none": the user wants remote work and named no place, so jobs are from anywhere. */
  scope: LocationScope;
  context: TierContext;
};

type RpcRow = { id: string; distance_score: number };

type Search = {
  embedding: string;
  matchCount: number;
  minCreatedAt: string;
  threshold: number;
  /** The user's experience. Without it, experience is not filtered. */
  years?: number | null;
  /** The job types the user accepts. Empty or missing: any. */
  jobTypes?: string[] | null;
};

type Where = {
  placeIds: number[];
  countryCodes: string[];
  remoteCountryCodes: string[];
  unstatedRemote: boolean;
  anyRemote: boolean;
};

async function search(
  supabase: SupabaseClient,
  { embedding, matchCount, minCreatedAt, threshold, years, jobTypes }: Search,
  where: Where,
): Promise<string[]> {
  const run = () =>
    supabase.rpc("match_jobs_by_places_indexed", {
      p_embedding: embedding,
      p_match_threshold: threshold,
      p_match_count: matchCount,
      p_min_created_at: minCreatedAt,
      p_place_ids: where.placeIds,
      p_country_codes: where.countryCodes,
      p_remote_country_codes: where.remoteCountryCodes,
      p_include_unstated_remote: where.unstatedRemote,
      p_any_remote: where.anyRemote,
      // A job may ask for a little more; one that states a maximum may not top out far below.
      p_max_years: years == null ? null : years + FEED_EXPERIENCE_YEARS,
      p_min_years: years == null ? null : years - FEED_EXPERIENCE_YEARS,
      p_job_types: jobTypes?.length ? jobTypes : null,
    });
  let { data, error } = await run();
  // The first search of a large country reads its jobs from disk and can pass the
  // 8 s statement timeout. They are then in memory, so one more try is fast.
  if (error?.code === QUERY_CANCELED) ({ data, error } = await run());
  if (error) throw error;
  return ((data ?? []) as RpcRow[]).map((row) => row.id);
}

/** The close matches in a place, or when there are too few, its best looser ones. */
async function find(supabase: SupabaseClient, params: Search, where: Where): Promise<string[]> {
  const close = await search(supabase, params, where);
  if (close.length >= MIN_LOCATION_MATCHES) return close;
  const matchCount = Math.min(params.matchCount, LOOSE_MATCH_COUNT);
  return search(supabase, { ...params, threshold: LOOSE_THRESHOLD, matchCount }, where);
}

/**
 * The jobs in the user's places, widening when few are found: 80 km, then
 * 250 km, then the whole country of each city (LM-REQ-024). Remote jobs that
 * state no country join only when the result is still short (D3). A user who
 * only wants remote work gets every remote job. Returns null when the user
 * named nothing we know, so the caller keeps its worldwide search.
 */
export async function matchJobsByLocation(
  supabase: SupabaseClient,
  places: string[],
  input: Partial<Search> & Pick<Search, "embedding">,
): Promise<LocationMatch | null> {
  const requested = places.map((place) => place.trim()).filter(Boolean);
  if (requested.length === 0) return null;
  const params: Search = { matchCount: 100, minCreatedAt: new Date(0).toISOString(), threshold: MATCH_THRESHOLD, ...input };

  const near = await expandUserPlaces(requested, DEFAULT_RADIUS_KM);
  const userCountries = [...new Set([...near.countryCodes, ...near.cityCountryCodes])];
  const base = { remoteCountryCodes: userCountries, unstatedRemote: false, anyRemote: false };
  const contextOf = (used: UserPlaces): TierContext => ({
    distanceKm: used.distanceKm,
    countryCodes: userCountries,
    pickedCountryCodes: used.countryCodes,
    wantsRemote: near.wantsRemote,
  });

  if (near.placeIds.length === 0 && userCountries.length === 0) {
    if (!near.wantsRemote) return null;
    const ids = await find(supabase, params, { ...base, placeIds: [], countryCodes: [], anyRemote: true });
    return { ids, scope: "none", context: contextOf(near) };
  }

  let used = near;
  let scope: LocationScope = "radius_80";
  let where: Where = { ...base, placeIds: near.placeIds, countryCodes: near.countryCodes };
  let ids = await find(supabase, params, where);

  if (ids.length < MIN_LOCATION_MATCHES && near.cityCountryCodes.length > 0) {
    used = await expandUserPlaces(requested, WIDE_RADIUS_KM);
    scope = "radius_250";
    where = { ...base, placeIds: used.placeIds, countryCodes: used.countryCodes };
    ids = await find(supabase, params, where);

    if (ids.length < MIN_LOCATION_MATCHES) {
      scope = "country";
      where = { ...where, countryCodes: userCountries };
      ids = await find(supabase, params, where);
    }
  }

  if (ids.length < MIN_LOCATION_MATCHES) {
    const withUnstated = await find(supabase, params, { ...where, unstatedRemote: true });
    if (withUnstated.length > ids.length) ids = withUnstated;
  }

  return { ids, scope, context: contextOf(used) };
}

export type JobPlaces = {
  place_ids: number[] | null;
  country_codes: string[] | null;
  /** null: not remote. */
  remote_country_codes: string[] | null;
};

/** Where a job is relative to the user's places (LM-REQ-030, 031). */
export function assignLocationTier(
  job: JobPlaces,
  context: TierContext,
): { tier: LocationTier; distanceKm: number | null; rank: number } {
  let nearest: number | null = null;
  for (const id of job.place_ids ?? []) {
    const distance = context.distanceKm[id];
    if (distance !== undefined && (nearest === null || distance < nearest)) nearest = distance;
  }
  if (nearest === 0) return { tier: "city", distanceKm: 0, rank: 0 };
  if (nearest !== null) return { tier: "nearby", distanceKm: nearest, rank: 1 };

  const codes = job.country_codes ?? [];
  if (codes.some((code) => context.pickedCountryCodes.includes(code))) return { tier: "country", distanceKm: null, rank: 2 };
  // Remote work open to the user comes before on-site jobs in other cities of their
  // country, which they cannot take.
  const remote = job.remote_country_codes;
  if (remote?.some((code) => code === "*" || context.countryCodes.includes(code))) {
    return { tier: "remote", distanceKm: null, rank: 3 };
  }
  if (codes.some((code) => context.countryCodes.includes(code))) return { tier: "country", distanceKm: null, rank: 4 };
  return { tier: "remote", distanceKm: null, rank: 5 };
}

export type WithLocationTier<T> = T & { location_tier: LocationTier; distance_km: number | null };

/** The head start a job gets for where it is. */
function headStart({ tier, distanceKm, rank }: ReturnType<typeof assignLocationTier>, wantsRemote: boolean): number {
  if (tier === "city" || (tier === "nearby" && distanceKm! <= DEFAULT_RADIUS_KM)) return AT_YOUR_PLACE;
  if (tier === "remote" && rank === 3) return wantsRemote ? AT_YOUR_PLACE : IN_REACH;
  return tier === "nearby" || rank === 2 ? IN_REACH : 0;
}

/**
 * Orders the feed and tags each job with its tier and distance: the AI's score
 * plus a head start for where the job is, so a much better fit beats a closer
 * one. Jobs without a score are ordered by place alone. Reads each job's places
 * from `all_jobs`, because the list query does not select them.
 */
export async function applyLocationTiers<T extends { id: string; job_name?: string | null }>(
  supabase: SupabaseClient,
  jobs: T[],
  context: TierContext,
  {
    checkedCount = jobs.length,
    scores = {},
  }: {
    /** How many of the first jobs the AI rerank read. The rest stay below them. */
    checkedCount?: number;
    /** The rerank's score by job id. */
    scores?: Record<string, number>;
  } = {},
): Promise<WithLocationTier<T>[]> {
  if (jobs.length === 0) return [];
  const { data, error } = await supabase
    .from("all_jobs")
    .select("id, place_ids, country_codes, remote_country_codes")
    .in("id", jobs.map((job) => job.id));
  if (error) throw error;
  const places = new Map((data ?? []).map((row: JobPlaces & { id: string }) => [row.id, row]));

  return jobs
    .map((job, index) => {
      const where = assignLocationTier(
        places.get(job.id) ?? { place_ids: null, country_codes: null, remote_country_codes: null },
        context,
      );
      const bonus = headStart(where, context.wantsRemote ?? false);
      return {
        job: { ...job, location_tier: where.tier, distance_km: where.distanceKm },
        // Compared in this order, smallest first.
        key: [
          Number(OPEN_APPLICATION.test(job.job_name ?? "")),
          Number(index >= checkedCount),
          -((scores[job.id] ?? 0) + bonus),
          // Equal: the closer kind of place, with a nearby town counting as the city.
          bonus === AT_YOUR_PLACE ? 0 : where.rank,
          index,
        ],
      };
    })
    .sort((a, b) => a.key.map((value, i) => value - b.key[i]).find((difference) => difference !== 0) ?? 0)
    .map(({ job }) => job);
}
