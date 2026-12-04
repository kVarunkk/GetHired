import type { EvalCase } from "../runner";
import { emptyLocationSearch } from "./empty-location-search";
import { fullTimeSearchWithoutFullTime } from "./fulltime-search";
import { internSearchWithoutInternships } from "./intern-search";
import { aboveExperience } from "./above-experience";
import { jobFit } from "./job-fit";
import { farFromProfile } from "./far-from-profile";
import { fewMatches, showMore, showMoreAfterAll } from "./few-matches";
import { matchesNotRun, matchesNotRunThenSearch } from "./matches-not-run";
import { newestJobsInMyField } from "./newest-jobs";
import { onboardingGivenValues, onboardingMissingSkills } from "./onboarding-values";
import { profileStatus } from "./profile-status";
import { reviewWithoutResume } from "./resume-upload";
import { twoSearches } from "./two-searches";

export const CASES: EvalCase[] = [
  newestJobsInMyField,
  emptyLocationSearch,
  internSearchWithoutInternships,
  fullTimeSearchWithoutFullTime,
  reviewWithoutResume,
  twoSearches,
  onboardingGivenValues,
  onboardingMissingSkills,
  profileStatus,
  jobFit,
  farFromProfile,
  matchesNotRun,
  matchesNotRunThenSearch,
  aboveExperience,
  fewMatches,
  showMore,
  showMoreAfterAll,
];
