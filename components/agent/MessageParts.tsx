"use client";

import {
  CLOSE_REASON_LABEL,
  JOB_STATE_LABEL,
  isJobPostState,
  isManualCloseReason,
  type JobPostState,
} from "@/helpers/jobs/job-states";
import { memo, useEffect, useState } from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { BriefcaseBusiness, ChevronDown, Coins, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/utils";
import type { ResumeUploadOutput } from "./ResumeUploadWidget";
import type { AskUserOutput } from "./AskUserCard";
import { resumeLocationIn } from "@/helpers/agent/resume-location";
import type { ResumeChangesOutput } from "./ResumeChangesCard";
import type { ProfileUpdatesOutput } from "@/helpers/user/profile-updates";
import type { CandidateResumeOutput } from "./recruiter/CandidateResumeWidget";
import type { ResumeImportOutput } from "./recruiter/ResumeImportWidget";
import type { SpreadsheetImportOutput } from "./recruiter/SpreadsheetImportWidget";
import { askUserInputSchema } from "@/helpers/agent/ask-user";
import {
  previewOnboardingCompletionAction,
  type PreviewOnboardingCompletionResult,
} from "@/app/actions/onboarding/preview-onboarding-completion";
import { isSkippedApproval } from "@/helpers/agent/skipped-approvals";
import { isSchedulingPreviewTool, schedulingApprovalTitle } from "@/helpers/interviews/agent-scheduling-schema";
import { rehypeAnimateWords } from "./animate-words";
import {
  FORM_APPROVAL_TOOLS,
  isJobAlertTool,
  isPipelineApprovalTool,
  isResumeEditTool,
  isRoleApprovalTool,
  SALARY_APPROVAL_TOOLS,
} from "./approval-tools";
import {
  AddCandidateApprovalDetails,
  AddToJobApprovalDetails,
  ApplicationApprovalDetails,
  ApplicationFormApprovalDetails,
  AskUserCard,
  AskUserResult,
  CandidateResumeWidget,
  DeleteCandidatesApprovalDetails,
  ImportApprovalDetails,
  InterviewConfigApprovalDetails,
  InterviewInviteApprovalDetails,
  JobAlertApprovalDetails,
  JobDeleteApprovalDetails,
  MoveApprovalDetails,
  OutreachApprovalDetails,
  PipelineApprovalDetails,
  ResumeChangesCard,
  ProfileUpdatesCard,
  ProfileUpdatesResult,
  ResumeChangesResult,
  ResumeEditApprovalDetails,
  ResumeImportWidget,
  ResumeUploadWidget,
  UploadedResumeCard,
  RoleApprovalDetails,
  OnboardingBonusNote,
  SalaryApprovalWarning,
  SchedulingApprovalDetails,
  SpreadsheetImportWidget,
} from "./lazy-cards";
import { inlineLink, isInAppHref, NEW_TAB, repairJobLinks } from "./links";
import {
  ApplicantResults,
  type ApplicantRowData,
  CandidateResults,
  type CandidateRowData,
} from "./recruiter/RecruiterResults";
import { FunnelResult, type FunnelResultData } from "./recruiter/FunnelResult";
import { LawfulBasisNotice } from "./recruiter/LawfulBasisNotice";

export { isInAppHref };

type MessagePart = UIMessage["parts"][number];
type ToolPart = Extract<MessagePart, { toolCallId: string }>;
type ApprovalHandler = (response: { id: string; approved: boolean }) => void;
/** What a client-side tool's widget hands back (helpers/agent/client-updates.ts validates it). */
export type ClientToolOutput =
  | ResumeUploadOutput
  | ResumeImportOutput
  | SpreadsheetImportOutput
  | CandidateResumeOutput
  | ResumeChangesOutput
  | ProfileUpdatesOutput
  | AskUserOutput;
type ToolOutputHandler = (toolCallId: string, output: ClientToolOutput, tool?: string) => void;

/** Present-tense and past-tense labels for each tool. */
const TOOL_LABELS: Record<string, { running: string; done: string; action: string }> = {
  askUser: { running: "Waiting for your answer", done: "Answered", action: "ask you" },
  getMyProfile: { running: "Reading your profile…", done: "Read your profile", action: "read your profile" },
  updateMyPreferences: { running: "Updating your preferences…", done: "Updated your job preferences", action: "update your job preferences" },
  searchJobs: { running: "Searching jobs…", done: "Searched jobs", action: "search jobs" },
  naturalLanguageJobSearch: { running: "Searching jobs with AI…", done: "Searched jobs with AI", action: "search jobs" },
  findRelevantJobs: { running: "Finding jobs that match you…", done: "Found matching jobs", action: "find matching jobs" },
  findSimilarJobs: { running: "Finding similar jobs…", done: "Found similar jobs", action: "find similar jobs" },
  getJobDetails: { running: "Reading the job…", done: "Read the job details", action: "read the job" },
  saveJob: { running: "Saving the job…", done: "Saved the job", action: "save the job" },
  unsaveJob: { running: "Removing the saved job…", done: "Removed the saved job", action: "remove the saved job" },
  listSavedJobs: { running: "Loading saved jobs…", done: "Loaded saved jobs", action: "load saved jobs" },
  listApplications: { running: "Loading applications…", done: "Loaded applications", action: "load applications" },
  trackApplication: { running: "Adding to My Jobs…", done: "Added to My Jobs", action: "add the job to My Jobs" },
  updateTrackedApplication: { running: "Updating the application…", done: "Updated the application", action: "update the application" },
  removeTrackedApplication: { running: "Removing the application…", done: "Removed the application", action: "remove the application" },
  createJobAlert: { running: "Setting up the job alert…", done: "Set up the job alert", action: "create a job alert" },
  listJobAlerts: { running: "Loading job alerts…", done: "Loaded job alerts", action: "load your job alerts" },
  updateJobAlert: { running: "Updating the job alert…", done: "Updated the job alert", action: "change a job alert" },
  getApplicationForm: { running: "Reading the application form…", done: "Read the application form", action: "read the application form" },
  submitApplication: { running: "Sending the application…", done: "Sent the application", action: "apply to the job" },
  listResumes: { running: "Loading resumes…", done: "Loaded resumes", action: "load resumes" },
  setPrimaryResume: { running: "Setting the primary resume…", done: "Set the primary resume", action: "set the primary resume" },
  requestResumeUpload: { running: "Waiting for your upload…", done: "Resume upload finished", action: "upload a resume" },
  startResumeReview: { running: "Starting the review…", done: "Started the resume review", action: "start a resume review" },
  pickResumeForJob: { running: "Comparing your resumes…", done: "Compared your resumes", action: "compare your resumes" },
  improveResume: { running: "Reading your resume…", done: "Suggested changes", action: "suggest changes" },
  reviewResumeChanges: { running: "Choose your changes", done: "Reviewed the changes", action: "show the changes" },
  reviewProfileUpdates: { running: "Update your profile?", done: "Answered the profile update", action: "show the profile update" },
  getResumeReview: { running: "Loading the review…", done: "Loaded the review", action: "load the review" },
  getResumeContent: { running: "Reading the resume…", done: "Read the resume", action: "read the resume" },
  createResume: { running: "Creating the resume…", done: "Created the resume", action: "create the resume" },
  updateResume: { running: "Updating the resume…", done: "Updated the resume", action: "update the resume" },
  duplicateResume: { running: "Copying the resume…", done: "Copied the resume", action: "copy the resume" },
  deleteResume: { running: "Deleting the resume…", done: "Deleted the resume", action: "delete the resume" },
  applyReviewSuggestions: {
    running: "Applying the suggestions…",
    done: "Applied the suggestions",
    action: "apply the suggestions",
  },
  exportResume: { running: "Preparing the download…", done: "Download ready", action: "prepare the download" },
  listInterviews: { running: "Loading interviews…", done: "Loaded interviews", action: "load interviews" },
  listScreeningInterviews: {
    running: "Loading screening interviews…",
    done: "Loaded screening interviews",
    action: "load screening interviews",
  },
  getInterviewAnalysis: { running: "Reading the interview feedback…", done: "Read the interview feedback", action: "read the interview feedback" },
  createInterview: { running: "Setting up the interview…", done: "Set up the interview", action: "set up the interview" },
  getOnboardingStatus: { running: "Checking your setup…", done: "Checked your setup", action: "check your setup" },
  saveOnboardingProgress: { running: "Saving your progress…", done: "Saved your progress", action: "save your setup progress" },
  completeOnboarding: { running: "Setting up your profile…", done: "Profile set up", action: "set up your profile" },
  saveMemory: { running: "Remembering…", done: "Saved to memory", action: "save a memory" },
  deleteMemory: { running: "Forgetting…", done: "Removed from memory", action: "remove a memory" },
  // Recruiter tools (RA spec §4.7).
  getMyCompany: { running: "Checking your plan…", done: "Checked your plan", action: "check your plan" },
  listMyJobs: { running: "Loading your job posts…", done: "Loaded your job posts", action: "load your job posts" },
  getJobPost: { running: "Reading the job post…", done: "Read the job post", action: "read the job post" },
  createJobPost: { running: "Saving the job post…", done: "Saved the job post", action: "create the job post" },
  updateJobPost: { running: "Updating the job post…", done: "Updated the job post", action: "update the job post" },
  setJobPostState: { running: "Updating the job post…", done: "Updated the job post", action: "change the job post's state" },
  deleteJobPost: { running: "Deleting the job post…", done: "Deleted the job post", action: "delete the job post" },
  listQuestionSets: { running: "Loading question sets…", done: "Loaded question sets", action: "load question sets" },
  applyQuestionSet: { running: "Applying the question set…", done: "Applied the question set", action: "apply the question set" },
  saveQuestionSet: { running: "Saving the question set…", done: "Saved the question set", action: "save the question set" },
  deleteQuestionSet: { running: "Deleting the question set…", done: "Deleted the question set", action: "delete the question set" },
  searchCandidates: { running: "Searching candidates…", done: "Searched candidates", action: "search candidates" },
  findMatchesForJob: { running: "Finding matched candidates…", done: "Found matched candidates", action: "find matched candidates" },
  runMatchingForJob: { running: "Starting matching…", done: "Started matching", action: "start matching" },
  getCandidateProfile: { running: "Reading the profile…", done: "Read the profile", action: "read the profile" },
  compareCandidates: { running: "Comparing candidates…", done: "Compared candidates", action: "compare candidates" },
  explainMatch: { running: "Explaining the match…", done: "Explained the match", action: "explain the match" },
  saveCandidate: { running: "Saving the candidate…", done: "Saved the candidate", action: "save the candidate" },
  unsaveCandidate: { running: "Removing the candidate…", done: "Removed the saved candidate", action: "remove the saved candidate" },
  listApplicants: { running: "Loading applicants…", done: "Loaded applicants", action: "load applicants" },
  getApplication: { running: "Reading the application…", done: "Read the application", action: "read the application" },
  screenApplicants: { running: "Queueing screenings…", done: "Queued screenings", action: "screen applicants" },
  listPipelines: { running: "Loading your pipelines…", done: "Loaded your pipelines", action: "load your pipelines" },
  createPipeline: { running: "Creating the pipeline…", done: "Created the pipeline", action: "create a pipeline" },
  setJobPipeline: { running: "Switching the job's pipeline…", done: "Switched the job's pipeline", action: "switch the job's pipeline" },
  customizeJobPipeline: { running: "Giving the job its own pipeline…", done: "Gave the job its own pipeline", action: "give the job its own pipeline" },
  listStages: { running: "Loading your pipeline…", done: "Loaded your pipeline", action: "load your pipeline" },
  createStage: { running: "Adding the stage…", done: "Added the stage", action: "add a pipeline stage" },
  renameStage: { running: "Renaming the stage…", done: "Renamed the stage", action: "rename the stage" },
  reorderStages: { running: "Reordering your stages…", done: "Reordered your stages", action: "reorder your stages" },
  archiveStage: { running: "Archiving the stage…", done: "Archived the stage", action: "archive the stage" },
  listEmailTemplates: { running: "Loading email templates…", done: "Loaded email templates", action: "load your email templates" },
  createEmailTemplate: { running: "Saving the template…", done: "Saved the template", action: "add an email template" },
  updateEmailTemplate: { running: "Updating the template…", done: "Updated the template", action: "edit the email template" },
  deleteEmailTemplate: { running: "Deleting the template…", done: "Deleted the template", action: "delete the email template" },
  moveApplications: { running: "Moving applications…", done: "Moved applications", action: "move applications" },
  addNote: { running: "Saving the note…", done: "Saved the note", action: "add a note" },
  listNotes: { running: "Reading notes…", done: "Read the notes", action: "read the notes" },
  updateNote: { running: "Updating the note…", done: "Updated the note", action: "edit the note" },
  deleteNote: { running: "Deleting the note…", done: "Deleted the note", action: "delete the note" },
  addToTalentList: { running: "Adding to the list…", done: "Added to the list", action: "add the candidate to a list" },
  listTalentLists: { running: "Checking your talent lists…", done: "Checked your talent lists", action: "read your talent lists" },
  renameTalentList: { running: "Renaming the list…", done: "Renamed the list", action: "rename the list" },
  removeFromTalentList: { running: "Removing from the list…", done: "Removed from the list", action: "take the candidate off the list" },
  deleteTalentList: { running: "Deleting the list…", done: "Deleted the list", action: "delete the list" },
  getHiringFunnel: { running: "Loading the funnel…", done: "Loaded the hiring funnel", action: "load the hiring funnel" },
  sendOutreach: { running: "Sending the message…", done: "Sent the message", action: "message the candidate" },
  listOutreach: { running: "Loading your outreach…", done: "Loaded your outreach", action: "load your outreach" },
  getOutreach: { running: "Reading the message…", done: "Read the message", action: "read the message" },
  withdrawOutreach: { running: "Withdrawing the message…", done: "Withdrew the message", action: "withdraw the message" },
  // Team and roles (RP-REQ-032).
  listTeam: { running: "Loading your team…", done: "Loaded your team", action: "load your team" },
  listRoles: { running: "Loading roles…", done: "Loaded roles", action: "load roles" },
  getRole: { running: "Reading the role…", done: "Read the role", action: "read the role" },
  createRole: { running: "Creating the role…", done: "Created the role", action: "create the role" },
  updateRole: { running: "Updating the role…", done: "Updated the role", action: "update the role" },
  deleteRole: { running: "Deleting the role…", done: "Deleted the role", action: "delete the role" },
  assignRole: { running: "Changing the role…", done: "Changed the member's role", action: "change the member's role" },
  setDefaultRole: { running: "Changing the default role…", done: "Changed the default role", action: "change the default role" },
  removeTeamMember: { running: "Removing the member…", done: "Removed them from the team", action: "remove them from the team" },
  assignToJob: { running: "Updating the hiring team…", done: "Added to the hiring team", action: "add them to the hiring team" },
  unassignFromJob: { running: "Updating the hiring team…", done: "Removed from the hiring team", action: "remove them from the hiring team" },
  listInvites: { running: "Loading invites…", done: "Loaded invites", action: "load invites" },
  inviteTeamMember: { running: "Sending the invite…", done: "Sent the invite", action: "invite them to the team" },
  resendInvite: { running: "Resending the invite…", done: "Resent the invite", action: "resend the invite" },
  revokeInvite: { running: "Revoking the invite…", done: "Revoked the invite", action: "revoke the invite" },
  // Careers page.
  getCareersPage: { running: "Reading the careers page…", done: "Read the careers page", action: "read the careers page" },
  updateCareersPage: { running: "Updating the careers page…", done: "Updated the careers page", action: "update the careers page" },
  setCareersAddress: { running: "Changing the address…", done: "Changed the careers page address", action: "change the careers page address" },
  setCareersPublished: { running: "Updating the careers page…", done: "Updated the careers page", action: "publish the careers page" },
  // Screening interviews (SIT-071).
  getInterviewSetup: { running: "Reading the interview setup…", done: "Read the interview setup", action: "read the interview setup" },
  configureScreeningInterview: { running: "Saving the interview setup…", done: "Saved the interview setup", action: "set up the AI interview" },
  inviteToInterview: { running: "Sending interview invites…", done: "Sent interview invites", action: "invite applicants to the AI interview" },
  // The company's own candidates (CP-REQ-063).
  findPoolCandidates: { running: "Looking through your candidates…", done: "Looked through your candidates", action: "look through your candidates" },
  addCandidatesToJob: { running: "Adding candidates to the job…", done: "Added candidates to the job", action: "add your candidates to the job" },
  getInterviewReport: { running: "Reading the interview report…", done: "Read the interview report", action: "read the interview report" },
  // Interviews with people (IVT-082).
  getInterviewPlan: { running: "Reading the interview plan…", done: "Read the interview plan", action: "read the interview plan" },
  draftInterviewPlan: { running: "Drafting an interview plan…", done: "Drafted an interview plan", action: "draft an interview plan" },
  saveInterviewPlan: { running: "Saving the interview plan…", done: "Saved the interview plan", action: "save the interview plan" },
  listScheduledInterviews: { running: "Loading interviews…", done: "Loaded interviews", action: "load the interviews" },
  findInterviewSlots: { running: "Checking calendars…", done: "Checked calendars", action: "check the interviewers' calendars" },
  scheduleInterview: { running: "Scheduling the interview…", done: "Scheduled the interview", action: "schedule the interview" },
  sendSchedulingLink: { running: "Sending the scheduling link…", done: "Sent the scheduling link", action: "email the candidate a scheduling link" },
  rescheduleInterview: { running: "Changing the interview…", done: "Changed the interview", action: "change the interview" },
  cancelInterview: { running: "Cancelling the interview…", done: "Cancelled the interview", action: "cancel the interview" },
  remindInterviewers: { running: "Reminding interviewers…", done: "Reminded interviewers", action: "remind the interviewers" },
  summarizeFeedback: { running: "Summarizing the feedback…", done: "Summarized the feedback", action: "summarize the interview feedback" },
  // Imports and the company's own candidates (BI-REQ-060).
  requestResumeImport: { running: "Waiting for your resumes…", done: "Resumes uploaded", action: "import resumes" },
  requestSpreadsheetImport: { running: "Waiting for your spreadsheet…", done: "Spreadsheet sent for review", action: "import a spreadsheet" },
  requestCandidateResume: { running: "Waiting for the resume…", done: "Resume added", action: "add the resume" },
  listImports: { running: "Loading your imports…", done: "Loaded your imports", action: "load your imports" },
  getImport: { running: "Checking the import…", done: "Checked the import", action: "check the import" },
  updateImportRows: { running: "Fixing rows…", done: "Fixed rows in the import", action: "fix the import's rows" },
  removeImportRows: { running: "Removing rows…", done: "Removed rows from the import", action: "remove rows from the import" },
  retryImportRows: { running: "Reading the resumes again…", done: "Queued the resumes again", action: "read the resumes again" },
  confirmImport: { running: "Importing…", done: "Imported the candidates", action: "confirm the import" },
  addCandidate: { running: "Adding the candidate…", done: "Added the candidate", action: "add the candidate" },
  listMyCandidates: { running: "Looking through your candidates…", done: "Looked through your candidates", action: "list your candidates" },
  getMyCandidate: { running: "Reading the candidate…", done: "Read the candidate", action: "read the candidate" },
  findJobsForMyCandidate: { running: "Finding matching jobs…", done: "Found matching jobs", action: "find matching jobs" },
  updateMyCandidate: { running: "Saving the candidate…", done: "Updated the candidate", action: "update the candidate" },
  deleteMyCandidates: { running: "Deleting candidates…", done: "Deleted candidates", action: "delete your candidates" },
  addMyCandidatesToList: { running: "Adding to the list…", done: "Added to the talent list", action: "add them to the talent list" },
  removeMyCandidateFromList: { running: "Removing from the list…", done: "Removed from the talent list", action: "remove them from the talent list" },
  compareInterviewReports: { running: "Comparing interviews…", done: "Compared interviews", action: "compare interview reports" },
};

const labelsFor = (name: string) =>
  TOOL_LABELS[name] ?? { running: `Running ${name}…`, done: `Done: ${name}`, action: name };

/**
 * One step in the agent's trail. The node encodes the step's state:
 * running (pulsing), done (filled), yours to answer (indigo), failed (red),
 * declined (hollow).
 */
type StepTone = "running" | "done" | "yours" | "failed" | "declined";

const NODE_STYLES: Record<StepTone, string> = {
  running: "border-muted-foreground/60 bg-background animate-pulse",
  done: "border-foreground/25 bg-foreground/25",
  yours: "border-brand bg-brand",
  failed: "border-destructive bg-destructive",
  declined: "border-muted-foreground/50 bg-background",
};

export function StepNode({ tone }: { tone: StepTone }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute left-0 top-[0.4rem] h-[11px] w-[11px] rounded-full border-2",
        NODE_STYLES[tone],
      )}
    />
  );
}

export function Step({
  tone,
  label,
  children,
}: {
  tone: StepTone;
  label: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    // Each step draws the connector down to the next step's node (across the
    // gap-3 and the next node's top offset); the last step draws none.
    <li className="relative pl-6 before:absolute before:-bottom-[1.15rem] before:left-[5px] before:top-[1.1rem] before:w-px before:bg-border last:before:hidden">
      <StepNode tone={tone} />
      <div
        className={cn(
          "text-sm leading-6",
          tone === "failed" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {tone === "running" ? <span className="agent-shimmer">{label}</span> : label}
      </div>
      {children && <div className="mt-2">{children}</div>}
    </li>
  );
}

type CompactJob = {
  id: string;
  title: string | null;
  company: string | null;
  locations?: string[];
  salary?: string | null;
  /** The posting's own text, e.g. "2-5 years" or "3+ years". */
  experience?: string | null;
  postedAt?: string | null;
  url: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Longer job lists start collapsed to this many rows. */
const COLLAPSED_JOB_COUNT = 10;

function postedAgo(postedAt: string | null | undefined) {
  if (!postedAt) return null;
  const days = Math.floor((Date.now() - new Date(postedAt).getTime()) / DAY_MS);
  if (Number.isNaN(days) || days < 0) return null;
  if (days === 0) return "Today";
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

/**
 * A job row's layout. On phones the salary drops to its own line next to the
 * date, so it can't squeeze the title and company down to nothing, and the
 * company, location and experience wrap instead of truncating to nothing.
 */
const JOB_ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 [grid-template-areas:'title_title'_'meta_meta'_'salary_posted'] sm:[grid-template-areas:'title_salary'_'meta_posted']";

/** Jobs as scannable rows, like the job board, not a grid of cards. */
function JobResults({ jobs, totalCount }: { jobs: CompactJob[]; totalCount?: number }) {
  const [expanded, setExpanded] = useState(false);
  if (jobs.length === 0) {
    return <p className="text-sm text-muted-foreground">No jobs found.</p>;
  }

  const hidden = jobs.length - COLLAPSED_JOB_COUNT;
  const visible = expanded ? jobs : jobs.slice(0, COLLAPSED_JOB_COUNT);

  return (
    <div className="overflow-hidden rounded-lg border">
      <ul className="divide-y">
        {visible.map((job) => {
          const posted = postedAgo(job.postedAt);
          return (
            <li key={job.id}>
              <Link
                {...NEW_TAB}
                href={job.url}
                className={cn(
                  JOB_ROW_GRID,
                  "px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
                )}
              >
                <span className="truncate text-sm font-medium text-foreground [grid-area:title]">
                  {job.title ?? "Untitled role"}
                </span>
                <span className="min-w-0 truncate text-sm tabular-nums text-foreground [grid-area:salary] sm:text-right">
                  {job.salary}
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground [grid-area:meta] sm:flex-nowrap">
                  {job.company && <span className="min-w-0 max-w-full truncate">{job.company}</span>}
                  {job.locations && job.locations.length > 0 && (
                    // Shrinks before the company does, so the company name stays readable.
                    <span className="flex min-w-0 max-w-full shrink-[3] items-center gap-1">
                      <MapPin aria-hidden className="h-3 w-3 shrink-0" />
                      <span className="truncate">{job.locations.join(", ")}</span>
                    </span>
                  )}
                  {job.experience && (
                    // Short ("2-5 years"), so it keeps its width and the others truncate first.
                    <span className="flex min-w-0 max-w-full shrink-0 items-center gap-1 sm:max-w-[10rem]">
                      <BriefcaseBusiness aria-hidden className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        <span className="sr-only">Experience: </span>
                        {job.experience}
                      </span>
                    </span>
                  )}
                </span>
                <span
                  className="self-center text-right text-xs tabular-nums text-muted-foreground [grid-area:posted]"
                  suppressHydrationWarning
                >
                  {posted}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="flex w-full items-center justify-center gap-1.5 border-t px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:bg-muted/60 focus-visible:outline-none"
        >
          {expanded ? "Show fewer jobs" : `Show ${hidden} more ${hidden === 1 ? "job" : "jobs"}`}
          <ChevronDown
            aria-hidden
            className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")}
          />
        </button>
      )}
      {typeof totalCount === "number" && totalCount > jobs.length && (
        <p className="border-t bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
          Showing {jobs.length} of {totalCount.toLocaleString("en-US")} jobs. Ask for more to see the
          next page.
        </p>
      )}
    </div>
  );
}

/** Readable names for the fields shown on approval cards. */
const FIELD_LABELS: Record<string, string> = {
  fullName: "Name",
  desiredRoles: "Roles",
  jobTypes: "Job types",
  salaryCurrency: "Currency",
  minSalary: "Min salary (yearly)",
  maxSalary: "Max salary (yearly)",
  preferredLocations: "Locations",
  experienceYears: "Experience (years)",
  topSkills: "Skills",
  workStylePreferences: "Work style",
  companySizePreference: "Company size",
  linkedinUrl: "LinkedIn",
  githubUrl: "GitHub",
  industryPreferences: "Industries",
  careerGoalsShortTerm: "Short-term goal",
  careerGoalsLongTerm: "Long-term goal",
  visaSponsorshipRequired: "Needs visa sponsorship",
  jobDescription: "Job description",
  name: "Name",
  phone: "Phone",
  // Recruiter job posts.
  title: "Title",
  description: "Description",
  locations: "Locations",
  jobType: "Job type",
  minExperience: "Min experience (years)",
  maxExperience: "Max experience (years)",
  visaSponsorship: "Visa sponsorship",
  skills: "Skills",
  status: "Status",
};

const formatValue = (value: unknown) =>
  Array.isArray(value)
    ? value.join(", ")
    : typeof value === "boolean"
      ? value
        ? "Yes"
        : "No"
      : String(value);

/** Shown elsewhere on the card, or part of another field (the phone's country). */
const HIDDEN_APPROVAL_FIELDS = ["questions", "applicationForm", "phoneCountry"];

/** JL-REQ-031: the approval card's question per target state. */
const JOB_STATE_APPROVAL_TITLE: Record<JobPostState, string> = {
  open: "Publish this job post?",
  pending_approval: "Submit this job post for approval?",
  draft: "Send this job post back to draft?",
  paused: "Pause this job post?",
  closed: "Close this job post?",
  filled: "Mark this job post as filled?",
};

const JOB_STATE_DONE: Record<JobPostState, string> = {
  open: "Published the job post.",
  pending_approval: "Submitted the job post for approval.",
  draft: "Moved the job post back to draft.",
  paused: "Paused the job post.",
  closed: "Closed the job post.",
  filled: "Marked the job post as filled.",
};

/** The state move's approval details: reason, the team note and the AI interview choice. */
function describeJobStateInput(input: unknown): (readonly [string, string])[] {
  const values = (input ?? {}) as Record<string, unknown>;
  const rows: (readonly [string, string])[] = [];
  if (isJobPostState(values.state)) rows.push(["New state", JOB_STATE_LABEL[values.state]] as const);
  if (isManualCloseReason(values.reason)) rows.push(["Reason", CLOSE_REASON_LABEL[values.reason]] as const);
  if (typeof values.note === "string" && values.note.trim()) rows.push(["Note (team only)", values.note.trim()] as const);
  if (values.cancelOpenInterviews === true) rows.push(["Open AI interviews", "Cancelled, minutes released"] as const);
  return rows;
}

/**
 * Label and value pairs for an approval card. Ids mean nothing to the user, so
 * they're left out. A form's questions get their own list (ApplicationFormApprovalDetails).
 */
const describeInput = (input: unknown) =>
  Object.entries((input ?? {}) as Record<string, unknown>)
    .filter(([key]) => !/Ids?$/.test(key) && !HIDDEN_APPROVAL_FIELDS.includes(key))
    .map(([key, value]) => [
      FIELD_LABELS[key] ?? key,
      key === "phone" && value === "" ? "Remove the saved number" : formatValue(value),
    ] as const);

/** Indigo: the agent is waiting on the user. */
function ActionCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-brand/30 bg-brandSoft p-4">
      {children}
    </div>
  );
}

type ResumeSummary = { id: string; name: string | null; is_primary: boolean | null };
type ResumeLookup =
  | { state: "loading" }
  | { state: "found"; resume: ResumeSummary }
  | { state: "none" }
  | { state: "error" };

/**
 * The resume completeOnboarding will use, so the user can check it before
 * approving: the chosen one, or the primary one when none was chosen (the
 * tool's own default).
 */
function OnboardingResume({ resumeId }: { resumeId?: string }) {
  const [lookup, setLookup] = useState<ResumeLookup>({ state: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/resumes")
      .then(async (response) => {
        if (!response.ok) throw new Error("Failed to load resumes");
        const { data } = (await response.json()) as { data?: ResumeSummary[] };
        const resumes = data ?? [];
        const resume = resumeId
          ? resumes.find((r) => r.id === resumeId)
          : resumes.find((r) => r.is_primary);
        if (cancelled) return;
        if (resume) setLookup({ state: "found", resume });
        else setLookup(resumeId ? { state: "error" } : { state: "none" });
      })
      .catch(() => {
        if (!cancelled) setLookup({ state: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [resumeId]);

  switch (lookup.state) {
    case "loading":
      return <span className="text-muted-foreground">Loading…</span>;
    case "found":
      return (
        <Link {...NEW_TAB} href={`/resume/${lookup.resume.id}`} className={inlineLink}>
          {lookup.resume.name ?? "Your resume"}
        </Link>
      );
    case "none":
      return <span>None yet. The assistant will ask you to upload one.</span>;
    case "error":
      return <span className="text-muted-foreground">Couldn&apos;t load the resume.</span>;
  }
}

/**
 * What completeOnboarding will save: the call's values, then those finishing
 * adds from the saved draft.
 */
function OnboardingValues({ input }: { input: unknown }) {
  const [preview, setPreview] = useState<PreviewOnboardingCompletionResult | null>(null);
  const key = JSON.stringify(input ?? {});

  useEffect(() => {
    let cancelled = false;
    previewOnboardingCompletionAction(JSON.parse(key))
      .then((result) => !cancelled && setPreview(result))
      .catch(() => !cancelled && setPreview({ ok: false }));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const rows = describeInput({ ...(input as object), ...(preview?.ok ? preview.saved : {}) });

  return (
    <>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words text-foreground">{value}</dd>
        </div>
      ))}
      {preview && !preview.ok && (
        <p className="col-span-2 text-destructive">
          Couldn&apos;t load your saved answers. Any you saved earlier are added too.
        </p>
      )}
    </>
  );
}

/** What the approval card asks: exactly what will happen (RA-REQ-005). */
function approvalTitle(name: string, input: unknown) {
  const values = (input ?? {}) as Record<string, unknown>;
  switch (name) {
    case "updateMyPreferences":
      return "Update your job preferences?";
    case "submitApplication":
      return "Send this application? It uses 1 AI credit, and the company sees these answers.";
    case "completeOnboarding":
      return "Set up your profile with these details?";
    case "saveOnboardingProgress":
      return "Save these to your profile setup?";
    case "createResume":
      return "Create this resume?";
    case "updateResume":
      return "Make these changes to your resume?";
    case "deleteResume":
      return "Delete this resume?";
    case "removeTrackedApplication":
      return "Remove this application from My Jobs? Its notes and timeline go with it.";
    case "applyReviewSuggestions":
      return "Apply these suggestions?";
    case "createJobAlert":
      return "Create this job alert? We'll email you new jobs that match it.";
    case "updateJobAlert":
      return "Change this job alert?";
    case "createJobPost":
      return "Create this job post as a draft?";
    case "updateJobPost":
      return "Update this job post?";
    case "setJobPostState":
      return isJobPostState(values.state) ? JOB_STATE_APPROVAL_TITLE[values.state] : "Change this job post's state?";
    case "deleteJobPost":
      return "Delete this job post?";
    case "applyQuestionSet":
      return "Apply this question set to the job? It replaces the job's application form; answered questions stay, archived.";
    case "saveQuestionSet":
      return values.questionSetId ? "Overwrite this question set?" : "Save this question set?";
    case "deleteQuestionSet":
      return "Delete this question set? Jobs it was applied to keep their copy.";
    case "updateCareersPage":
      return "Update your public careers page?";
    case "setCareersAddress":
      return typeof values.slug === "string"
        ? `Change your careers page address to /careers/${values.slug}? The old address will redirect for 90 days.`
        : "Change your careers page address?";
    case "setCareersPublished":
      return values.published ? "Publish your careers page?" : "Unpublish your careers page?";
    case "runMatchingForJob":
      return "Start matching candidates to this job? It runs in the background, and you'll get an email when it's done.";
    case "screenApplicants":
      return "Screen this job's unscreened applicants? Each new screening uses one from your plan.";
    case "configureScreeningInterview":
      return "Set up this AI interview?";
    case "inviteToInterview":
      if (Array.isArray(values.applicationIds)) {
        const count = values.applicationIds.length;
        return `Invite ${count} ${count === 1 ? "applicant" : "applicants"} to the AI interview?`;
      }
      return `Allow the assistant to ${labelsFor(name).action}?`;
    case "addCandidatesToJob":
      if (Array.isArray(values.candidateIds)) {
        return `Add ${values.candidateIds.length} of your candidates to this job? No one is emailed.`;
      }
      return `Allow the assistant to ${labelsFor(name).action}?`;
    case "confirmImport":
      return "Import these people? No one is emailed.";
    case "addCandidate":
      return typeof values.full_name === "string"
        ? `Add ${values.full_name} to your candidates? No one is emailed.`
        : "Add this person to your candidates? No one is emailed.";
    case "deleteMyCandidates":
      if (Array.isArray(values.candidateIds)) {
        const count = values.candidateIds.length;
        return `Delete ${count === 1 ? "this candidate" : `these ${count} candidates`}? This can't be undone.`;
      }
      return `Allow the assistant to ${labelsFor(name).action}?`;
    case "removeImportRows":
      if (Array.isArray(values.rowIds)) {
        const count = values.rowIds.length;
        return `Remove ${count} ${count === 1 ? "row" : "rows"} from this import? A removed resume's file is deleted.`;
      }
      return `Allow the assistant to ${labelsFor(name).action}?`;
    case "moveApplications":
      if (Array.isArray(values.applicationIds)) {
        const count = values.applicationIds.length;
        const what = `${count} ${count === 1 ? "application" : "applications"}`;
        return values.email ? `Move ${what} and email the candidates?` : `Move ${what}?`;
      }
      return `Allow the assistant to ${labelsFor(name).action}?`;
    case "sendOutreach":
      return "Send this message on GetHired?";
    case "archiveStage":
      return "Archive this stage? It leaves your pipeline and can't be brought back.";
    case "setJobPipeline":
      return "Move this job onto another pipeline?";
    case "customizeJobPipeline":
      return "Give this job its own pipeline?";
    case "deleteEmailTemplate":
      return "Delete this email template? This can't be undone.";
    case "deleteNote":
      return "Delete this note? This can't be undone.";
    case "deleteTalentList":
      return "Delete this talent list? Its candidates stay in the talent pool, but the list can't be brought back.";
    case "withdrawOutreach":
      return "Withdraw this message? The candidate won't be able to answer it, and this can't be undone.";
    case "createRole":
      return "Create this role?";
    case "updateRole":
      return "Change this role?";
    case "deleteRole":
      return "Delete this role?";
    case "assignRole":
      return "Change this team member's role?";
    case "setDefaultRole":
      return "Make this the default role for new invites?";
    case "removeTeamMember":
      return "Remove this person from your team? They lose access right away.";
    case "assignToJob":
      return "Add this team member to the job's hiring team?";
    case "unassignFromJob":
      return "Remove this team member from the job's hiring team?";
    case "inviteTeamMember":
      return "Invite this person to your team? They'll get an email with a link to join.";
    case "resendInvite":
      return "Resend this invite? The old link stops working.";
    case "revokeInvite":
      return "Revoke this invite? Its link stops working.";
    case "saveInterviewPlan":
    case "scheduleInterview":
    case "sendSchedulingLink":
    case "rescheduleInterview":
    case "cancelInterview":
    case "remindInterviewers":
      return schedulingApprovalTitle(name, input);
    default:
      return `Allow the assistant to ${labelsFor(name).action}?`;
  }
}

function approvalDetails(name: string, input: unknown) {
  // Deletes, moves and outreach show a server preview (JobDeleteApprovalDetails, MoveApprovalDetails, OutreachApprovalDetails).
  if (["deleteJobPost", "moveApplications", "sendOutreach"].includes(name)) return [];
  if (name === "setJobPostState") return describeJobStateInput(input);
  // The interview setup and invites have their own details (InterviewApprovalCard).
  if (["configureScreeningInterview", "inviteToInterview"].includes(name)) return [];
  // Adding company candidates names the job and the people (AddToJobApprovalDetails).
  if (name === "addCandidatesToJob") return [];
  // Imports and deletes show a server preview by name (ImportApprovalDetails).
  if (["confirmImport", "deleteMyCandidates", "removeImportRows"].includes(name)) return [];
  // Applications show a server preview with each question's own label (ApplicationApprovalDetails).
  if (name === "submitApplication") return [];
  // Resume changes show a server preview with the before and after (ResumeEditApprovalDetails).
  if (isResumeEditTool(name)) return [];
  // Job alerts show a server preview with the alert's name and sample jobs (JobAlertApprovalDetails).
  if (isJobAlertTool(name)) return [];
  // Role changes show a server preview with the exact diff (RoleApprovalDetails).
  if (isRoleApprovalTool(name)) return [];
  // Interview plans and scheduling show a server preview (SchedulingApprovalDetails).
  if (isSchedulingPreviewTool(name)) return [];
  // Pipeline switches name the pipelines and where each stage goes (PipelineApprovalDetails).
  if (isPipelineApprovalTool(name)) return [];
  return describeInput(input);
}

function ApprovalCard({
  name,
  part,
  onApprove,
}: {
  name: string;
  part: ToolPart & { approval: { id: string } };
  onApprove: ApprovalHandler;
}) {
  const title = approvalTitle(name, part.input);
  const details = approvalDetails(name, part.input);
  const isOnboarding = name === "completeOnboarding";
  const reason = (part.approval as { requestReason?: string }).requestReason;

  return (
    <ActionCard>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {reason && <p className="text-xs text-muted-foreground">{reason}</p>}
      {name === "deleteJobPost" && <JobDeleteApprovalDetails input={part.input} />}
      {name === "moveApplications" && <MoveApprovalDetails input={part.input} />}
      {name === "sendOutreach" && <OutreachApprovalDetails input={part.input} />}
      {name === "configureScreeningInterview" && <InterviewConfigApprovalDetails input={part.input} />}
      {name === "inviteToInterview" && <InterviewInviteApprovalDetails input={part.input} />}
      {name === "addCandidatesToJob" && <AddToJobApprovalDetails input={part.input} />}
      {name === "confirmImport" && <ImportApprovalDetails input={part.input} />}
      {name === "addCandidate" && <AddCandidateApprovalDetails input={part.input} />}
      {name === "deleteMyCandidates" && <DeleteCandidatesApprovalDetails input={part.input} />}
      {name === "submitApplication" && <ApplicationApprovalDetails input={part.input} />}
      {isResumeEditTool(name) && <ResumeEditApprovalDetails tool={name} input={part.input} />}
      {isJobAlertTool(name) && <JobAlertApprovalDetails tool={name} input={part.input} />}
      {isRoleApprovalTool(name) && <RoleApprovalDetails tool={name} input={part.input} />}
      {isSchedulingPreviewTool(name) && <SchedulingApprovalDetails tool={name} input={part.input} />}
      {isPipelineApprovalTool(name) && <PipelineApprovalDetails tool={name} input={part.input} />}
      {(details.length > 0 || isOnboarding) && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
          {isOnboarding && <OnboardingValues input={part.input} />}
          {!isOnboarding && details.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="text-muted-foreground">{key}</dt>
              <dd className="break-words text-foreground">{value}</dd>
            </div>
          ))}
          {isOnboarding && (
            <div className="contents">
              <dt className="text-muted-foreground">Resume</dt>
              <dd className="break-words text-foreground">
                <OnboardingResume
                  resumeId={(part.input as { resumeId?: string } | undefined)?.resumeId}
                />
              </dd>
            </div>
          )}
        </dl>
      )}
      {SALARY_APPROVAL_TOOLS.includes(name) && <SalaryApprovalWarning input={part.input} />}
      {isOnboarding && <OnboardingBonusNote />}
      {FORM_APPROVAL_TOOLS.includes(name) && <ApplicationFormApprovalDetails input={part.input} />}
      {(name === "confirmImport" || name === "addCandidate") && <LawfulBasisNotice input={part.input} />}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="brand"
          onClick={() => onApprove({ id: part.approval.id, approved: true })}
        >
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="bg-background"
          onClick={() => onApprove({ id: part.approval.id, approved: false })}
        >
          Deny
        </Button>
      </div>
    </ActionCard>
  );
}

/**
 * Markdown links get the same treatment as the app's own links. Replies only
 * link into the app, so a link planted in a job posting can't be clicked,
 * and images aren't loaded, so a reply can't send data to another site
 * (SEC-014).
 */
const MARKDOWN_COMPONENTS: Components = {
  a: ({ href, title, className, children }) =>
    isInAppHref(href) ? (
      <a href={href} title={title} className={className} {...NEW_TAB}>
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
};

/** Plugins for a reply that is still streaming: new words fade in. */
const STREAMING_REHYPE_PLUGINS = [rehypeAnimateWords];


/**
 * What the user sees for a tool result whose `error` is a code: its `message`
 * is written for the model, and was shown in the chat as it was (session
 * 46a82ac2). A code not listed shows "Couldn't <action>.".
 */
const CODED_ERROR_LABELS: Record<string, string> = {
  MATCHES_PROCESSING: "Your matches are still being generated.",
  MATCHES_NOT_RUN: "Your matches haven't been generated yet.",
  MATCHES_FAILED: "Generating your matches failed.",
  PROFILE_INCOMPLETE: "Matches need a completed profile.",
  ALREADY_ONBOARDED: "Your profile is already set up.",
  NO_RESUME: "A resume is needed first.",
};

/** Codes whose message is written for the user. */
const USER_FACING_ERRORS = new Set(["NOT_JOB_RELATED", "PER_CANDIDATE_SCORE"]);

/** Refusals the model corrects by itself in the same reply: nothing to show. */
const SILENT_ERRORS = new Set(["KEYWORDS_REQUIRED"]);

const ERROR_CODE = /^[A-Z]+(?:_[A-Z]+)+$/;

function errorLabel(name: string, code: string, message: unknown) {
  const text = typeof message === "string" ? message : undefined;
  if (!ERROR_CODE.test(code)) return text ?? code;
  if (USER_FACING_ERRORS.has(code) && text) return text;
  return CODED_ERROR_LABELS[code] ?? `Couldn't ${labelsFor(name).action}.`;
}

/** A finished tool call: its label, plus any results worth showing. */
function OutputStep({ name, output }: { name: string; output: unknown }) {
  const result = (output ?? {}) as Record<string, unknown>;

  if (result.error === "INSUFFICIENT_CREDITS") {
    return (
      <Step
        tone="yours"
        label={
          <span className="flex flex-wrap items-center gap-x-2">
            <Coins aria-hidden className="h-3.5 w-3.5" />
            <span>{String(result.message ?? "Not enough AI credits.")}</span>
            <Link
              {...NEW_TAB}
              href={String(result.rechargeUrl ?? "/dashboard/buy-credits")}
              className={inlineLink}
            >
              Buy credits
            </Link>
          </span>
        }
      />
    );
  }

  if (result.error === "PLAN_LIMIT") {
    return (
      <Step
        tone="yours"
        label={
          <span className="flex flex-wrap items-center gap-x-2">
            <span>{String(result.message ?? "Your plan's limit is reached.")}</span>
            {isInAppHref(String(result.upgradeUrl)) && (
              <Link {...NEW_TAB} href={String(result.upgradeUrl)} className={inlineLink}>
                See plans
              </Link>
            )}
          </span>
        }
      />
    );
  }

  if (typeof result.error === "string") {
    if (SILENT_ERRORS.has(result.error)) return null;
    return <Step tone="failed" label={errorLabel(name, result.error, result.message)} />;
  }

  // Before the generic lists: the company funnel also has `jobs`.
  if (name === "getHiringFunnel" && Array.isArray(result.stages)) {
    return (
      <Step tone="done" label={labelsFor(name).done}>
        <FunnelResult funnel={result as unknown as FunnelResultData} />
      </Step>
    );
  }

  if (Array.isArray(result.jobs)) {
    return (
      <Step tone="done" label={labelsFor(name).done}>
        <JobResults
          jobs={result.jobs as CompactJob[]}
          totalCount={typeof result.totalCount === "number" ? result.totalCount : undefined}
        />
      </Step>
    );
  }

  if (Array.isArray(result.candidates)) {
    // A comparison can include candidates it couldn't load; they have no URL.
    const rows = (result.candidates as Partial<CandidateRowData>[]).filter(
      (c): c is CandidateRowData => typeof c.url === "string",
    );
    return (
      <Step tone="done" label={labelsFor(name).done}>
        <CandidateResults candidates={rows} />
      </Step>
    );
  }

  if (Array.isArray(result.applicants)) {
    return (
      <Step tone="done" label={labelsFor(name).done}>
        <ApplicantResults applicants={result.applicants as ApplicantRowData[]} />
      </Step>
    );
  }

  if (
    ["createJobPost", "updateJobPost", "setJobPostState"].includes(name) &&
    typeof result.url === "string" &&
    isInAppHref(result.url)
  ) {
    const what =
      name === "createJobPost"
        ? `Saved “${String(result.title ?? "the job post")}” as a draft.`
        : name === "setJobPostState"
          ? isJobPostState(result.state)
            ? JOB_STATE_DONE[result.state]
            : "Updated the job post."
          : "Updated the job post.";
    return (
      <Step
        tone="done"
        label={
          <>
            {what}{" "}
            <Link {...NEW_TAB} href={result.url} className={inlineLink}>
              Open the job post
            </Link>
          </>
        }
      />
    );
  }

  if (name === "deleteJobPost" && result.deleted === true) {
    return <Step tone="done" label={`Deleted “${String(result.title ?? "the job post")}”.`} />;
  }

  if (name === "deleteJobPost" && result.archived === true) {
    return (
      <Step
        tone="done"
        label={`Archived “${String(result.title ?? "the job post")}”: it has applications, so candidates keep their history. Restore it from archived job posts.`}
      />
    );
  }

  if (name === "moveApplications" && typeof result.moved === "number") {
    const stage = (result.stage as { name?: string } | undefined)?.name ?? "the stage";
    const moved = result.moved;
    const emailed = typeof result.emailed === "number" ? result.emailed : 0;
    const skipped = Array.isArray(result.skipped) ? result.skipped.length : 0;
    const parts = [
      moved === 0
        ? `No applications moved to ${stage}`
        : `Moved ${moved} ${moved === 1 ? "application" : "applications"} to ${stage}`,
      emailed > 0 && `emailing ${emailed}`,
      skipped > 0 && `${skipped} skipped`,
    ].filter(Boolean);
    return <Step tone="done" label={parts.join(", ")} />;
  }

  if (name === "sendOutreach" && result.sent === true) {
    const href = typeof result.outreachUrl === "string" && isInAppHref(result.outreachUrl) ? result.outreachUrl : null;
    return (
      <Step
        tone="done"
        label={
          <>
            {result.emailed ? "Message sent and emailed." : "Message sent. They'll see it on GetHired."}{" "}
            {href && (
              <Link {...NEW_TAB} href={href} className={inlineLink}>
                Open message
              </Link>
            )}
          </>
        }
      />
    );
  }

  if (name === "addToTalentList" && typeof result.url === "string" && isInAppHref(result.url)) {
    const list = (result.list as { name?: string } | undefined)?.name ?? "the list";
    return (
      <Step
        tone="done"
        label={
          <>
            {result.added ? `Added to “${list}”.` : `Already in “${list}”.`}{" "}
            <Link {...NEW_TAB} href={result.url} className={inlineLink}>
              Open the list
            </Link>
          </>
        }
      />
    );
  }

  if (name === "findMatchesForJob" && typeof result.status === "string") {
    const label =
      result.status === "processing"
        ? "Matching is still running for this job"
        : result.status === "failed"
          ? "Matching failed for this job"
          : "Matching hasn't run for this job yet";
    return <Step tone="declined" label={label} />;
  }

  if (name === "runMatchingForJob" && result.status === "processing") {
    return <Step tone="done" label="Matching started. You'll get an email when it's done." />;
  }

  if (name === "screenApplicants" && typeof result.queued === "number") {
    const count = result.queued;
    return (
      <Step
        tone="done"
        label={
          count === 0
            ? "Every application is already screened or in the queue"
            : `Queued ${count} ${count === 1 ? "screening" : "screenings"}`
        }
      />
    );
  }

  if (name === "submitApplication" && result.applied === true && typeof result.url === "string") {
    return (
      <Step
        tone="done"
        label={
          <>
            Application sent.{" "}
            <Link {...NEW_TAB} href={result.url} className={inlineLink}>
              View the job
            </Link>
          </>
        }
      />
    );
  }

  if (isJobAlertTool(name) && typeof result.manageUrl === "string" && isInAppHref(result.manageUrl)) {
    const alert = result.alert as { name?: string; on?: boolean; frequency?: string } | undefined;
    const state = alert?.on === false ? "paused" : alert?.frequency;
    return (
      <Step
        tone="done"
        label={
          <>
            Job alert saved{alert?.name ? `: “${alert.name}”` : ""}
            {state ? ` (${state})` : ""}.{" "}
            <Link {...NEW_TAB} href={result.manageUrl} className={inlineLink}>
              Manage alerts
            </Link>
          </>
        }
      />
    );
  }

  if (name === "createInterview" && typeof result.url === "string") {
    return (
      <Step
        tone="done"
        label={
          <>
            Interview ready.{" "}
            <Link {...NEW_TAB} href={result.url} className={inlineLink}>
              Start the interview
            </Link>
          </>
        }
      />
    );
  }

  if (
    name === "getInterviewAnalysis" &&
    result.status === "completed" &&
    typeof result.url === "string"
  ) {
    return (
      <Step
        tone="done"
        label={
          <>
            {labelsFor(name).done}.{" "}
            <Link {...NEW_TAB} href={result.url} className={inlineLink}>
              Open the full analysis
            </Link>
          </>
        }
      />
    );
  }

  // RE-REQ-077: the app's own route, so the guardrail allows it, as a download.
  if (name === "exportResume" && typeof result.url === "string" && isInAppHref(result.url)) {
    return (
      <Step
        tone="done"
        label={
          <>
            {labelsFor(name).done}.{" "}
            <a href={result.url} download className={inlineLink}>
              Download your resume
            </a>
          </>
        }
      />
    );
  }

  if (
    ["createResume", "updateResume", "duplicateResume", "applyReviewSuggestions"].includes(name) &&
    typeof result.url === "string" &&
    isInAppHref(result.url)
  ) {
    return (
      <Step
        tone="done"
        label={
          <>
            {labelsFor(name).done}.{" "}
            <Link {...NEW_TAB} href={result.url} className={inlineLink}>
              Open the resume
            </Link>
          </>
        }
      />
    );
  }

  if (name === "completeOnboarding" && result.resume) {
    const resume = result.resume as { id: string; name: string | null };
    return (
      <Step
        tone="done"
        label={
          <>
            Profile set up with{" "}
            <Link {...NEW_TAB} href={`/resume/${resume.id}`} className={inlineLink}>
              {resume.name ?? "your resume"}
            </Link>
            .
          </>
        }
      />
    );
  }

  if (["requestResumeImport", "requestSpreadsheetImport", "requestCandidateResume"].includes(name) && result.cancelled) {
    return <Step tone="declined" label="Upload cancelled" />;
  }
  if (name === "requestResumeImport" && typeof result.files === "number") {
    return <Step tone="done" label={`Uploaded ${result.files} ${result.files === 1 ? "resume" : "resumes"} to read`} />;
  }
  if (name === "requestSpreadsheetImport" && typeof result.rows === "number") {
    return (
      <Step
        tone="done"
        label={`Sent ${result.rows.toLocaleString("en-US")} ${result.rows === 1 ? "row" : "rows"} for review`}
      />
    );
  }

  if (name === "requestResumeUpload") {
    if (typeof result.resumeId === "string") {
      return (
        <Step
          tone="done"
          label={
            <>
              Resume uploaded.{" "}
              <Link {...NEW_TAB} href={`/resume/${result.resumeId}`} className={inlineLink}>
                Open the resume
              </Link>
            </>
          }
        >
          <UploadedResumeCard resumeId={result.resumeId} />
        </Step>
      );
    }
    if (result.cancelled) {
      return <Step tone="declined" label="Resume upload cancelled" />;
    }
  }

  return <Step tone="done" label={labelsFor(name).done} />;
}

/** An approval the user moved past by sending a new message: it never ran. */
function SkippedApprovalStep({ action }: { action: string }) {
  return (
    <Step tone="declined" label={`Skipped: ${action}`}>
      <p className="text-xs text-muted-foreground">
        Not approved, so nothing changed. Ask again if you still want this.
      </p>
    </Step>
  );
}

function ToolStep({
  part,
  onApprove,
  onToolOutput,
  latest,
  resumeLocation,
}: {
  part: ToolPart;
  onApprove: ApprovalHandler;
  onToolOutput: ToolOutputHandler;
  latest: boolean;
  /** The place the app read from the resume, for a location question to start with. */
  resumeLocation: string | null;
}) {
  const name = getToolName(part as Parameters<typeof getToolName>[0]);
  const labels = labelsFor(name);

  switch (part.state) {
    case "approval-requested":
      // Only the latest reply's approval can be answered. An older one was
      // skipped when the user sent a new message (saved that way since then).
      if (!latest) return <SkippedApprovalStep action={labels.action} />;
      return (
        <Step tone="yours" label="Needs your approval">
          <ApprovalCard
            name={name}
            part={part as ToolPart & { approval: { id: string } }}
            onApprove={onApprove}
          />
        </Step>
      );
    case "input-streaming":
    case "input-available":
      if (part.state === "input-available" && name === "requestResumeImport") {
        const input = (part.input ?? {}) as { jobPostId?: string; reason?: string };
        return (
          <Step tone="yours" label={labels.running}>
            <ResumeImportWidget
              jobPostId={input.jobPostId}
              reason={input.reason}
              onComplete={(output) => onToolOutput(part.toolCallId, output, name)}
            />
          </Step>
        );
      }
      if (part.state === "input-available" && name === "requestSpreadsheetImport") {
        const input = (part.input ?? {}) as { jobPostId?: string; reason?: string };
        return (
          <Step tone="yours" label={labels.running}>
            <SpreadsheetImportWidget
              jobPostId={input.jobPostId}
              reason={input.reason}
              onComplete={(output) => onToolOutput(part.toolCallId, output, name)}
            />
          </Step>
        );
      }
      if (part.state === "input-available" && name === "requestCandidateResume") {
        const input = (part.input ?? {}) as { candidateId?: string; reason?: string };
        if (input.candidateId) {
          return (
            <Step tone="yours" label={labels.running}>
              <CandidateResumeWidget
                candidateId={input.candidateId}
                reason={input.reason}
                onComplete={(output) => onToolOutput(part.toolCallId, output, name)}
              />
            </Step>
          );
        }
      }
      if (name === "askUser" && part.state === "input-available") {
        const parsed = askUserInputSchema.safeParse(part.input);
        if (parsed.success) {
          // An older reply's card can't be answered any more: the user moved on.
          if (!latest) return <Step tone="declined" label="Questions not answered" />;
          return (
            <Step tone="yours" label={labels.running}>
              <AskUserCard
                input={parsed.data}
                startingLocation={resumeLocation}
                onComplete={(output) => onToolOutput(part.toolCallId, output, name)}
              />
            </Step>
          );
        }
      }
      if (name === "reviewResumeChanges" && part.state === "input-available") {
        const reviewId = (part.input as { reviewId?: string } | undefined)?.reviewId;
        if (reviewId) {
          return (
            <Step tone="yours" label={labels.running}>
              <ResumeChangesCard
                reviewId={reviewId}
                onComplete={latest ? (output) => onToolOutput(part.toolCallId, output, name) : undefined}
                collapsed={!latest}
              />
            </Step>
          );
        }
      }
      if (name === "reviewProfileUpdates" && part.state === "input-available") {
        const offerId = (part.input as { offerId?: string } | undefined)?.offerId;
        if (offerId) {
          return (
            <Step tone="yours" label={labels.running}>
              <ProfileUpdatesCard
                offerId={offerId}
                onComplete={latest ? (output) => onToolOutput(part.toolCallId, output, name) : undefined}
                collapsed={!latest}
              />
            </Step>
          );
        }
      }
      if (name === "requestResumeUpload" && part.state === "input-available") {
        const reason = (part.input as { reason?: string } | undefined)?.reason;
        return (
          <Step tone="yours" label={labels.running}>
            <ResumeUploadWidget
              reason={reason}
              onComplete={(output) => onToolOutput(part.toolCallId, output)}
            />
          </Step>
        );
      }
      return <Step tone="running" label={labels.running} />;
    case "approval-responded":
      return <Step tone="running" label={labels.running} />;
    case "output-available":
      if (name === "askUser") {
        const parsed = askUserInputSchema.safeParse(part.input);
        const output = part.output as AskUserOutput | undefined;
        if (output && "dismissed" in output) return <Step tone="declined" label="Questions skipped" />;
        if (parsed.success && output) {
          return (
            <Step tone="done" label={labels.done}>
              <AskUserResult input={parsed.data} output={output} />
            </Step>
          );
        }
      }
      if (name === "reviewResumeChanges") {
        const reviewId = (part.input as { reviewId?: string } | undefined)?.reviewId;
        if (reviewId) {
          return (
            <Step tone="done" label={labels.done}>
              <ResumeChangesResult reviewId={reviewId} output={part.output as ResumeChangesOutput} />
            </Step>
          );
        }
      }
      if (name === "reviewProfileUpdates") {
        return (
          <Step tone="done" label={labels.done}>
            <ProfileUpdatesResult output={part.output as ProfileUpdatesOutput} />
          </Step>
        );
      }
      return <OutputStep name={name} output={part.output} />;
    case "output-error":
      return <Step tone="failed" label={`Couldn't ${labels.action}.`} />;
    case "output-denied": {
      if (isSkippedApproval(part as Parameters<typeof isSkippedApproval>[0])) {
        return <SkippedApprovalStep action={labels.action} />;
      }
      // Denied by the app's rules rather than by the user (SEC-013).
      const approval = (part as { approval?: { isAutomatic?: boolean; reason?: string } }).approval;
      if (approval?.isAutomatic) {
        return (
          <Step tone="declined" label={`Skipped: ${labels.action}`}>
            {approval.reason && (
              <p className="text-xs text-muted-foreground">{approval.reason}</p>
            )}
          </Step>
        );
      }
      return <Step tone="declined" label={`Declined: ${labels.action}`} />;
    }
    default:
      return null;
  }
}

const TRAIL_CLASS = "flex flex-col gap-3";

type Block =
  | { kind: "text"; key: string; text: string }
  | { kind: "tools"; key: string; parts: ToolPart[] };

/** Groups consecutive tool calls into one trail; text stays between them. */
function toBlocks(parts: MessagePart[]): Block[] {
  const blocks: Block[] = [];
  parts.forEach((part, index) => {
    if (part.type === "text") {
      if (part.text) blocks.push({ kind: "text", key: `text-${index}`, text: part.text });
      return;
    }
    if (!isToolUIPart(part)) return;
    const last = blocks.at(-1);
    if (last?.kind === "tools") last.parts.push(part as ToolPart);
    else blocks.push({ kind: "tools", key: (part as ToolPart).toolCallId, parts: [part as ToolPart] });
  });
  return blocks;
}

/**
 * True once a message has something to show. A reply starts with only
 * step markers, and rendering it then would push the loader down a gap.
 */
export const hasVisibleParts = (message: UIMessage) => toBlocks(message.parts).length > 0;

/**
 * Renders one chat message's parts: text, tool steps, approvals, uploads.
 * `streaming` fades in each new word of a reply as it arrives.
 */
function MessageParts({
  message,
  onApprove,
  onToolOutput,
  streaming = false,
  latest = false,
}: {
  message: UIMessage;
  onApprove: ApprovalHandler;
  onToolOutput: ToolOutputHandler;
  streaming?: boolean;
  /** Only the latest reply can take a client tool's output. */
  latest?: boolean;
}) {
  if (message.role === "user") {
    return (
      <>
        {message.parts.map((part, index) =>
          part.type === "text" ? (
            <p key={index} className="whitespace-pre-wrap break-words">
              {part.text}
            </p>
          ) : null,
        )}
      </>
    );
  }

  const resumeLocation = resumeLocationIn(message.parts);

  return (
    <>
      {toBlocks(message.parts).map((block) =>
        block.kind === "text" ? (
          <div
            key={block.key}
            className="prose prose-neutral min-w-0 max-w-none text-[15px] leading-7 [overflow-wrap:anywhere] dark:prose-invert prose-p:my-2 prose-a:font-medium prose-a:underline-offset-4 hover:prose-a:text-brand prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-strong:font-semibold prose-pre:max-w-full prose-pre:overflow-x-auto"
          >
            <ReactMarkdown
              components={MARKDOWN_COMPONENTS}
              rehypePlugins={streaming ? STREAMING_REHYPE_PLUGINS : undefined}
            >
              {repairJobLinks(block.text)}
            </ReactMarkdown>
          </div>
        ) : (
          <ol key={block.key} className={TRAIL_CLASS}>
            {block.parts.map((part) => (
              <ToolStep
                key={part.toolCallId}
                part={part}
                onApprove={onApprove}
                onToolOutput={onToolOutput}
                latest={latest}
                resumeLocation={resumeLocation}
              />
            ))}
          </ol>
        ),
      )}
    </>
  );
}

/**
 * Memoised: during streaming only the message being written changes, so
 * earlier messages (and their markdown) aren't re-rendered.
 */
export default memo(MessageParts);
