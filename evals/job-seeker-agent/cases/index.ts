import type { EvalCase } from "../runner";
import { emptyLocationSearch } from "./empty-location-search";
import { fullTimeSearchWithoutFullTime } from "./fulltime-search";
import { internSearchWithoutInternships } from "./intern-search";
import { newestJobsInMyField } from "./newest-jobs";
import { reviewWithoutResume } from "./resume-upload";
import { twoSearches } from "./two-searches";

export const CASES: EvalCase[] = [
  newestJobsInMyField,
  emptyLocationSearch,
  internSearchWithoutInternships,
  fullTimeSearchWithoutFullTime,
  reviewWithoutResume,
  twoSearches,
];
