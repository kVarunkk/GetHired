import { Enums, Json, Tables } from "./types/database.types";
import type { JobPostingInput } from "@/helpers/jobs/job-posting-schema";

type AllJobsRow = Tables<"all_jobs">;
type UserRelevantJobsRow = Tables<"user_relevant_jobs">;
type UserFavoritesRow = Tables<"user_favorites">;
type ApplicationsRow = Tables<"applications">;
export type JobPostingsRow = Tables<"job_postings">;
type CompanyInfoRow = Tables<"company_info">;
type JobFeedbackRow = Tables<"job_feedback">;
type UserFavoritesCompanyInfoRow = Tables<"user_favorites_companies">;
export type TJobTypeEnum = Enums<"job_type_enum">;
export type PaymentsRow = Tables<"payments">;
export type PricePlanRow = Tables<"price_plan">;
export type UserInfoRow = Tables<"user_info">;
export type TJobFeedbackVoteEnum = Enums<"job_feedback_vote">;
type ResumesRow = Tables<"resumes">;
type JobRelevantProfilesRow = Tables<"job_relevant_profiles">;

export type TCompanyInfo = CompanyInfoRow & {
  user_favorites_companies?: UserFavoritesCompanyInfoRow[];
};

export type AllProfileWithRelations = UserInfoRow & {
  company_favorites?: UserFavoritesCompanyInfoRow[];
  resumes?: (Partial<ResumesRow> & {
    /** The scrubbed sections (OR-REQ-010); one-to-one, so PostgREST may return an object. */
    resume_public_sections?: { sections: unknown } | { sections: unknown }[] | null;
  })[];
  job_relevant_profiles?: JobRelevantProfilesRow[];
  /** From candidate_directory: the scrubbed resume sections. */
  resume_sections?: unknown;
  /** The session company's latest outreach to this candidate (OR-REQ-007). */
  outreach_status?: import("@/utils/types/outreach.types").OutreachStatus | null;
};

export type ProfilesBuildQueryResult = {
  data: AllProfileWithRelations[];
  error: string | null | undefined;
  nextCursor: string | null;
  count: number;
  matchedProfileIds: string[];
};

export type AllJobWithRelations = AllJobsRow & {
  user_relevant_jobs?: UserRelevantJobsRow[];
  user_favorites: UserFavoritesRow[];
  applications: ApplicationsRow[];
  job_postings?: (JobPostingsRow & {
    company_info: CompanyInfoRow | null;
    applications: ApplicationsRow[];
  })[];
  job_feedback?: JobFeedbackRow[];
  match_reason?: string;
};

export type JobsBuildQueryResult = {
  data: AllJobWithRelations[];
  error: string | null | undefined | unknown;
  nextCursor: string | null;
  count: number;
  matchedJobIds: string[];
};

export type AIRerankJob = {
  id: string;
  job_name: string | null;
  description: string | null;
  visa_requirement: string | null;
  salary_range: string | null;
  locations: string[] | null;
  experience: string | null;
};

export type AIRerankRequestBody = {
  userId: string;
  jobs: AllJobWithRelations[];
  jobId?: string;
  aiCredits?: number;
};

/**
 * `resumes.content` as stored, version 1 or 2, for readers that only need the
 * text. To work with a resume, use `readResume` (RE-REQ-008).
 */
export type TResumeRowContent = {
  version?: number;
  sections?: {
    id?: string;
    type?: string;
    title?: string;
    items?: {
      id?: string;
      bullets?: {
        id?: string;
        text?: string;
        lineIndices?: string[];
      }[];
      heading?: string;
      subheading?: string;
      location?: string;
      startDate?: string;
      endDate?: string;
      url?: string;
    }[];
  }[];
};

export interface IJobPost extends Omit<
  JobPostingsRow,
  "applications" | "company_info"
> {
  applications?: { count: number }[];
  company_info?: {
    name: string | null;
    website: string | null;
  };
}

export interface ICountry {
  country: string;
  cities: string[];
  iso: string;
}

/** The job posting form's values, derived from the server schema so they can't drift. */
export type ICreateJobPostingFormData = JobPostingInput & { id?: string };

export interface INavItem {
  id: string;
  label: string;
  href: string;
  type: "equals" | "includes" | "startswith";
  icon?: React.ReactNode;
  /** A count shown next to the label, e.g. open outreach. */
  count?: number;
  /** What the count is, read after it ("3 open"). Defaults to "open". */
  countLabel?: string;
}

export interface INavItemWithActive extends INavItem {
  active: boolean;
}

/**
 * `applications.status`: the only status the applicant sees (PL-REQ-002).
 *
 * - External rows (no `job_post_id`): set by the applicant, and that's all
 *   there is.
 * - Platform rows: a projection of `stage_id`, kept by the trigger
 *   `applications_sync_status` (20261015190000_recruiter_pipeline.sql).
 *   A stage change sets `status` from the stage's kind
 *   (`application_status_for_kind`: applied → submitted; screening,
 *   interview, offer → reviewed; hired → selected; rejected → rejected;
 *   on_hold → stand_by). A write of `status` alone moves the row to the
 *   first active stage of that kind, which resets a custom stage, so company
 *   code moves `stage_id` instead.
 *
 * The projection is lossy, so a company reader that needs a platform
 * application's real position reads the stage, not this (SM-REQ-009).
 */
export enum TApplicationStatus {
  SUBMITTED = "submitted",
  REVIEWED = "reviewed",
  SELECTED = "selected",
  STAND_BY = "stand_by",
  REJECTED = "rejected",
}

export enum TPaymentStatus {
  COMPLETE = "complete",
  FAILED = "failed",
  PENDING = "pending",
  CANCELLED = "cancelled",
}

export enum TAICredits {
  /** The job feed, similar jobs and company matches. */
  AI_SMART_SEARCH = 3,
  /** Search by description, resume upload and application answers. */
  AI_SEARCH_ASK_AI_RESUME = 5,
  AI_SUMMARY = 2,
  JOB_APPLICATION = 1,
  AI_INTERVIEW = 5,
  // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values -- prices can match, and nothing reverse-maps this enum.
  RESUME_IMPROVE = 2,
}

export enum TWaitlistType {
  AI_RESUME_CHECKER = "ai_resume_checker",
}

export interface JobListingSearchParams {
  jobTitleKeywords?: string;
  location?: string;
  jobType?: string;
  minSalary?: string;
}

export type FiltersState = {
  jobType: string[];
  location: string[];
  visaRequirement: string[];
  minSalary: string;
  /** ISO 4217 code that minSalary / maxSalary are in. */
  salaryCurrency?: string;
  minExperience: string;
  maxExperience?: string;
  platform: string[];
  companyName: string[];
  jobTitleKeywords: string[];
  jobRole: string[];
  search?: string;
  industryPreference: string[];
  workStylePreference: string[];
  skills: string[];
  maxSalary?: string;
  applicationStatus: TApplicationStatus;
  industry?: string[];
  name?: string[];
  size?: string[];
  createdAfter: string[];
};

export interface FilterConfig {
  name: keyof FiltersState;
  label: string;
  type:
    | "text"
    | "number"
    | "multi-select"
    | "multi-select-input"
    | "location-search-select"
    | "company-search-select"
    | "currency-select"
    | "salary";
  placeholder?: string;
  options?: { value: string; label: string }[];
  isVirtualized?: boolean;
  hidden?: boolean;
  isSingleSelect?: boolean;
}

export interface BaseFavorite {
  created_at: string;
  id: string;
  updated_at: string | null;
  user_id: string | null;
}

export interface IUserFavorites extends BaseFavorite {
  job_id: string | null;
}

export interface IUserFavoritesCompanyInfo extends BaseFavorite {
  company_id: string | null;
}

export type UserPreferences = {
  desired_roles?: string[];
  top_skills?: string[];
  experience_years?: number;
  preferred_locations?: string[];
  min_salary?: number;
  max_salary?: number;
  salary_currency?: string;
  work_style_preferences?: string[];
  job_type?: string[];
  company_size_preference?: string;
  career_goals_short_term?: string;
  career_goals_long_term?: string;
  visa_sponsorship_required?: boolean;
};

export interface GenericRerankOptions<TItem> {
  type: RerankMode;
  reference: CandidateState | AllJobWithRelations | JobPostingsRow;
  items: TItem[];
}

export type ScoreReturnType = {
  type: "score";
  score: number;
  probability?: number;
  probabilities?: Record<string, number>;
};

export type CandidateState = {
  id: string;
  preferences: UserPreferences;
  experienceText?: string;
  skillsText?: string;
  projectsText?: string;
};

export type JobListing = {
  id: string;
  job_name: string;
  description: string;
  experience: string;
  visa_requirement: string;
  salary_range: string;
  locations: string | string[];
};

/** One candidate's jev scores in `relevant_profiles` mode (MT-REQ-001). */
export type ProfileMatchScores = {
  /** 0–4 */
  skills: number;
  /** 0–4 */
  experience: number;
  /** P(preference conflict), 0–1 */
  preferenceConflict: number;
  /** 0.6·skills + 0.4·experience, 0–4 */
  aggregate: number;
};

export type RerankResult = {
  reranked_jobs?: Array<{ id: string; reason: string }>;
  reranked_job_ids?: string[];
  filtered_out_ids: string[];
  /** Kept ids only; set in `relevant_profiles` mode. */
  scores?: Record<string, ProfileMatchScores>;
  /** Every scored job, kept or not, 0 to about 4; set in the job digest modes. */
  jobScores?: Record<string, number>;
};

export type RerankMode =
  | "similar_jobs"
  | "job_digest"
  | "job_digest_with_suggestions"
  | "relevant_profiles";

export type JsonCompatible<T> = T & { [key: string]: Json | undefined };

export enum PostHogEvent {
  SignupRequested = "signup_requested",
  SignupCompleted = "signup_completed",
  SignupRequestFailed = "signup_request_failed",
  ReferralSignupCompleted = "referral_signup_completed",
  ReferralCreditsGranted = "referral_credits_granted",

  JobSearchPerformed = "job_search_performed",

  AiSimilarSearchUsed = "ai_similar_search_used",
  AskAiUsed = "ask_ai_cover_letter_generated",
  AiSummarizerUsed = "ai_summarizer_used",
  FindSuitableJobsMatchingProfileUsed = "find_suitable_jobs_matching_profile_used",
  AiSearchUsed = "ai_search_used",
  AiGlobalSearchUsed = "ai_global_search_used",

  ApplicationClicked = "application_clicked",
  InHouseApplicationSubmitted = "in_house_application_submitted",

  AgentChatTurn = "agent_chat_turn",
  AgentFeedback = "agent_feedback",
  AgentLocationNoResults = "agent_location_no_results",
  AgentSearchWidened = "agent_search_widened",

  FeedAdviceComputed = "feed_advice_computed",

  McpToolCall = "mcp_tool_call",

  // Applicant onboarding (OB-REQ-090). Captured through captureOnboardingEvent only.
  OnboardingStarted = "onboarding_started",
  // Profile updates from a new resume (OB-REQ-114): the surface and counts only.
  ProfileUpdateOffered = "profile_update_offered",
  ProfileUpdateApplied = "profile_update_applied",
  ProfileUpdateDismissed = "profile_update_dismissed",
  OnboardingResumeAdded = "onboarding_resume_added",
  OnboardingProgressSaved = "onboarding_progress_saved",
  OnboardingCompleted = "onboarding_completed",

  // Resume editor (RE-REQ-110). Never resume text, contact details or parse_notes.
  ResumeParsed = "resume_parsed",
  ResumeSaved = "resume_saved",
  ResumeDuplicated = "resume_duplicated",
  ResumeExported = "resume_exported",
  ReviewSuggestionsApplied = "review_suggestions_applied",
  ResumeImproveRun = "resume_improve_run",

  BillingWebhookError = "billing_webhook_error",
  BillingPricingViewed = "billing_pricing_viewed",
  BillingUpgradeDialogShown = "billing_upgrade_dialog_shown",
  BillingCheckoutStarted = "billing_checkout_started",
  BillingSubscriptionActivated = "billing_subscription_activated",
  BillingPlanChanged = "billing_plan_changed",
  BillingCancelled = "billing_cancelled",
  BillingResumed = "billing_resumed",
  BillingPortalOpened = "billing_portal_opened",
  BillingCreditsPurchased = "billing_credits_purchased",
  BillingLimitHit = "billing_limit_hit",
  // Recruiter pipeline (pipeline spec §4.6)
  PipelineStageMoved = "pipeline_stage_moved",
  PipelineNoteAdded = "pipeline_note_added",
  PipelineTemplateSaved = "pipeline_template_saved",
  PipelineBoardViewed = "pipeline_board_viewed",
  // Recruiter outreach (outreach spec)
  OutreachSent = "outreach_sent",
  OutreachReplied = "outreach_replied",
  OutreachWithdrawn = "outreach_withdrawn",
  OutreachDrafted = "outreach_drafted",
  ApplicationSignalShared = "application_signal_shared",
  // Recruiter teams (teams spec)
  TeamMemberInvited = "team_member_invited",
  TeamInviteAccepted = "team_invite_accepted",
  TeamMemberRemoved = "team_member_removed",
  TeamRoleChanged = "team_role_changed",
  TeamOwnershipTransferred = "team_ownership_transferred",
  TeamOwnerChanged = "team_owner_changed",
  TeamPrimaryOwnerChanged = "team_primary_owner_changed",
  CompanyRoleCreated = "company_role_created",
  CompanyRoleUpdated = "company_role_updated",
  CompanyRoleDeleted = "company_role_deleted",
  CompanyDefaultRoleChanged = "company_default_role_changed",
  JobAssigned = "job_assigned",
  JobUnassigned = "job_unassigned",

  TrackerUrlRead = "tracker_url_read",
  // Job alerts (JA-REQ-050/051).
  JobAlertBannerShown = "job_alert_banner_shown",
  JobAlertBannerDismissed = "job_alert_banner_dismissed",
  JobAlertSignupStarted = "job_alert_signup_started",
  JobAlertClicked = "job_alert_clicked",
  JobAlertCreated = "job_alert_created",
  JobAlertCapHit = "job_alert_cap_hit",
  JobAlertUpdated = "job_alert_updated",
  JobAlertDeleted = "job_alert_deleted",
  JobAlertPausedFromEmail = "job_alert_paused_from_email",
  JobAlertEmailSent = "job_alert_email_sent",

  CompanyDashboardViewed = "company_dashboard_viewed",
  CompanyDashboardAction = "company_dashboard_action",
}

export type JobUrlPatch = {
  id: string;
  job_url: AllJobWithRelations["job_url"];
  company_url: AllJobWithRelations["company_url"];
};
