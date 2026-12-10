import type { EvalCase } from "../runner";
import { emptyLocationSearch } from "./empty-location-search";
import { fullTimeSearchWithoutFullTime } from "./fulltime-search";
import { internSearchWithoutInternships } from "./intern-search";
import { aboveExperience } from "./above-experience";
import { applyMissingAnswers, applyWithAllAnswers } from "./apply";
import { jobFit } from "./job-fit";
import { farFromProfile } from "./far-from-profile";
import { followUpKeepsSalary, moreKeepsSalary } from "./profile-salary";
import { profileJobType } from "./profile-job-type";
import { fewMatches, showMore, showMoreAfterAll } from "./few-matches";
import { matchesNotRun, matchesNotRunThenSearch } from "./matches-not-run";
import { newestJobsInMyField } from "./newest-jobs";
import { onboardingGivenValues, onboardingMissingSkills } from "./onboarding-values";
import { profileStatus } from "./profile-status";
import { reviewWithoutResume } from "./resume-upload";
import { twoSearches } from "./two-searches";
import { declinedOnboarding } from "./declined-approval";
import { remoteSearchAfterSetup } from "./remote-search-after-setup";
import { resumeLlmChip } from "./resume-unstated-claim";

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
  profileJobType,
  moreKeepsSalary,
  followUpKeepsSalary,
  applyMissingAnswers,
  applyWithAllAnswers,
  resumeLlmChip,
  declinedOnboarding,
  remoteSearchAfterSetup,
];
