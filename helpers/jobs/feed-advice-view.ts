// Client-safe: the jobs page and dashboard read these.
import type { FeedSuggestion } from "@/helpers/jobs/feed-suggestions";

/** The most jobs a feed's search returns. The AI rerank reads all of them. */
export const FEED_MATCH_COUNT = 70;

/** The least a rejected job's AI score (0 to about 4) must be to come back to a short feed. */
export const NEAR_MISS_SCORE = 1.5;

/** A feed with fewer jobs than this gets advice. */
export const THIN_FEED_JOBS = 10;

export type FeedAdvice = {
  matchCount: number;
  suggestions: FeedSuggestion[];
  /** False once today's free rebuild is used: applying a change then costs credits. */
  rebuildIsFree: boolean;
  /** What the profile holds, to fill in the pickers. */
  skills: string[];
  locations: string[];
};

export const JOB_TYPE_LABELS = { Fulltime: "full-time roles", Intern: "internships", Contract: "contract work" } as const;
