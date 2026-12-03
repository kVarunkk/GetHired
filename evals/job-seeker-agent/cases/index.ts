import type { EvalCase } from "../runner";
import { emptyLocationSearch } from "./empty-location-search";
import { fullTimeSearchWithoutFullTime } from "./fulltime-search";
import { internSearchWithoutInternships } from "./intern-search";
import { jobFit } from "./job-fit";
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
];
