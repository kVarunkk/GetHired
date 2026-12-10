import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText, Output } from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import { reportError } from "@/helpers/posthog/report-error";
import { expandUserPlaces } from "@/helpers/locations/nearby";
import { FEED_EXPERIENCE_YEARS, OPEN_APPLICATION } from "@/helpers/jobs/location-feed";
import { FEED_MATCH_COUNT } from "@/helpers/jobs/feed-advice-view";
import { jobsTheRerankKeeps, loadCandidate } from "@/helpers/jobs/rerank-jobs";
import type { AllJobWithRelations } from "@/utils/types";
import {
  embedProfileText,
  profileEmbeddingText,
  PROFILE_EMBEDDING_COLUMNS,
  type EmbeddedProfile,
} from "@/helpers/embeddings/profile-text";

/**
 * What a user with a thin feed (under 10 jobs) could change to get more. Each
 * change is tried with the feed's own search and AI check before it is
 * suggested, at no charge to the user, and never more experience or skills than
 * the user has.
 */

/** A change is worth suggesting when it finds at least this many new matching jobs. */
const MIN_GAIN = 3;
/** How many of a change's new jobs the AI reads, closest first. Keeps a user's check under a cent. */
const CHECKED = 10;
const MAX_ROLES = 3;
/** Each costs an embedding and a search. */
const ROLES_TRIED = 6;
const FEW_SKILLS = 3;
const JOB_TYPES = ["Fulltime", "Intern", "Contract"] as const;

export type FeedSuggestion =
  /** `jobIds`: new jobs the change finds that the feed's AI check keeps. At least these. */
  | { kind: "job_type"; value: (typeof JOB_TYPES)[number]; jobIds: string[] }
  | { kind: "role"; value: string; jobIds: string[] }
  | { kind: "add_places" }
  | { kind: "skills" };

type Profile = EmbeddedProfile & { embedding_new: string | null };

/**
 * Why a user got the suggestions they did, or none. Reported to PostHog by the
 * caller, because an empty list reads the same whether nothing would help or a
 * step failed.
 */
export type SuggestionTrace = {
  outcome: "no_embedding" | "no_candidate" | "done";
  /** Jobs the feed's own search finds for the profile as it is. */
  currentCount: number;
  /** Countries searched; none means remote only. */
  countries: number;
  /** Titles the model proposed. */
  rolesProposed: number;
  /** Each change tried: new jobs the search found, how many the AI read, how many it kept. */
  tried: { kind: "job_type" | "role"; value: string; found: number; read: number; kept: number; failed?: boolean }[];
  suggested: FeedSuggestion["kind"][];
};

/** Titles a person with these skills could apply to today. The search decides which are worth it. */
async function relatedRoles(profile: Profile): Promise<string[]> {
  try {
    const { output } = await generateText({
      model: google("gemini-3.1-flash-lite"),
      output: Output.object({ schema: z.object({ titles: z.array(z.string()) }) }),
      prompt: `Someone wants these roles: ${profile.desired_roles?.join(", ") || "not given"}.
Their skills: ${profile.top_skills?.join(", ") || "not given"}. Years of experience: ${profile.experience_years ?? "not given"}.
List ${ROLES_TRIED} other job titles they could apply to today with these skills, in the same line of work.
Use short, common titles as written in job posts (2 or 3 words), without seniority words.`,
    });
    const wanted = new Set(profile.desired_roles?.map((role) => role.trim().toLowerCase()));
    return [...new Set(output.titles.map((title) => title.trim()))]
      .filter((title) => title && !wanted.has(title.toLowerCase()))
      .slice(0, ROLES_TRIED);
  } catch (error) {
    // The other suggestions still help.
    reportError("[feed suggestions] couldn't propose roles", error);
    return [];
  }
}

export async function suggestFeedChanges(
  supabase: SupabaseClient,
  userId: string,
  onTrace?: (trace: SuggestionTrace) => void,
): Promise<FeedSuggestion[]> {
  const trace: SuggestionTrace = { outcome: "done", currentCount: 0, countries: 0, rolesProposed: 0, tried: [], suggested: [] };
  try {
    const suggestions = await suggest(supabase, userId, trace);
    trace.suggested = suggestions.map((suggestion) => suggestion.kind);
    return suggestions;
  } finally {
    onTrace?.(trace);
  }
}

async function suggest(supabase: SupabaseClient, userId: string, trace: SuggestionTrace): Promise<FeedSuggestion[]> {
  const [{ data: row, error }, { data: resume, error: resumeError }] = await Promise.all([
    supabase.from("user_info").select(`${PROFILE_EMBEDDING_COLUMNS}, embedding_new`).eq("user_id", userId).single(),
    supabase.from("resumes").select("content").eq("user_id", userId).eq("is_primary", true).maybeSingle(),
  ]);
  if (error) throw error;
  if (resumeError) throw resumeError;
  const profile = row as unknown as Profile;
  if (!profile.embedding_new) {
    trace.outcome = "no_embedding";
    return [];
  }
  const db = supabase as never;
  const candidate = await loadCandidate(db, userId);
  if (!candidate) {
    trace.outcome = "no_candidate";
    return [];
  }

  const near = await expandUserPlaces(profile.preferred_locations ?? []);
  // The whole of each country: a thin feed has already widened that far.
  const countries = [...new Set([...near.countryCodes, ...near.cityCountryCodes])];
  trace.countries = countries.length;
  const years = profile.experience_years;
  const types: string[] = profile.job_type ?? [];

  const search = async (embedding: string, jobTypes: string[]) => {
    const { data, error: searchError } = await supabase.rpc("match_jobs_by_places_indexed", {
      p_embedding: embedding,
      p_match_threshold: 0.35,
      p_match_count: FEED_MATCH_COUNT,
      p_min_created_at: new Date(0).toISOString(),
      p_place_ids: [],
      p_country_codes: countries,
      p_remote_country_codes: countries,
      p_include_unstated_remote: false,
      p_any_remote: countries.length === 0,
      p_max_years: years == null ? null : years + FEED_EXPERIENCE_YEARS,
      p_min_years: years == null ? null : years - FEED_EXPERIENCE_YEARS,
      p_job_types: jobTypes.length ? jobTypes : null,
    });
    if (searchError) throw searchError;
    return ((data ?? []) as { id: string }[]).map((job) => job.id);
  };

  /** The new jobs the AI would show someone who made the change. */
  const matching = async (
    ids: string[],
    change: { desired_roles?: string[]; job_type?: string[] },
    label: { kind: "job_type" | "role"; value: string },
  ) => {
    const entry = { ...label, found: ids.length, read: 0, kept: 0 };
    trace.tried.push(entry);
    if (ids.length < MIN_GAIN) return [];
    try {
      const { data, error: jobsError } = await supabase
        .from("all_jobs")
        .select("id, job_name, visa_requirement, salary_range, locations, experience")
        .in("id", ids.slice(0, CHECKED));
      if (jobsError) throw jobsError;
      const jobs = ((data ?? []) as AllJobWithRelations[]).filter((job) => !OPEN_APPLICATION.test(job.job_name ?? ""));
      const changed = { ...candidate, preferences: { ...candidate.preferences, ...change } };
      entry.read = jobs.length;
      const kept = await jobsTheRerankKeeps(db, changed as typeof candidate, jobs);
      entry.kept = kept.length;
      return kept;
    } catch (checkError) {
      // An unchecked change is not suggested.
      Object.assign(entry, { failed: true });
      reportError("[feed suggestions] couldn't check a change", checkError);
      return [];
    }
  };

  const suggestions: FeedSuggestion[] = [];
  const current = new Set(await search(profile.embedding_new, types));
  trace.currentCount = current.size;
  const added = (ids: string[], known: Set<string>) => ids.filter((id) => !known.has(id));

  // Internships only for people starting out.
  const missingTypes = types.length
    ? JOB_TYPES.filter((type) => !types.includes(type) && (type !== "Intern" || (years ?? 0) <= 1))
    : [];
  for (const type of missingTypes) {
    const found = added(await search(profile.embedding_new, [...types, type]), current);
    const jobIds = await matching(found, { job_type: [...types, type] }, { kind: "job_type", value: type });
    if (jobIds.length >= MIN_GAIN) suggestions.push({ kind: "job_type", value: type, jobIds });
  }

  const titles = await relatedRoles(profile);
  trace.rolesProposed = titles.length;
  if (titles.length) {
    const searchAs = async (roles: string[]) => {
      const text = profileEmbeddingText({ ...profile, desired_roles: roles }, resume?.content);
      return search(JSON.stringify(await embedProfileText(text)), types);
    };
    const roles = profile.desired_roles ?? [];
    // The stored embedding may be older than the profile, so a job counts as new
    // only if today's profile without the title would not find it either.
    const known = new Set([...current, ...(await searchAs(roles))]);
    const tried = await Promise.all(
      titles.map(async (value) => ({
        kind: "role" as const,
        value,
        jobIds: await matching(added(await searchAs([...roles, value]), known), { desired_roles: [...roles, value] }, { kind: "role", value }),
      })),
    );
    suggestions.push(
      ...tried.filter((role) => role.jobIds.length >= MIN_GAIN).sort((a, b) => b.jobIds.length - a.jobIds.length).slice(0, MAX_ROLES),
    );
  }

  // Only remote work was searched; on-site jobs need a place.
  if (countries.length === 0) suggestions.push({ kind: "add_places" });
  if ((profile.top_skills?.length ?? 0) < FEW_SKILLS) suggestions.push({ kind: "skills" });
  return suggestions;
}
