// Client-safe: the jobs page and dashboard read these.
import type { FeedSuggestion } from "@/helpers/jobs/feed-suggestions";

/** A feed with fewer jobs than this gets advice. */
export const THIN_FEED_JOBS = 10;

export type FeedAdvice = {
  matchCount: number;
  suggestions: FeedSuggestion[];
  /** False once today's free rebuild is used: applying a change then costs credits. */
  rebuildIsFree: boolean;
};

export const JOB_TYPE_LABELS = { Fulltime: "full-time roles", Intern: "internships", Contract: "contract work" } as const;
