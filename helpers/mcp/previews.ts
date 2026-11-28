/**
 * What the user is asked to confirm before a confirm tool runs (MCP spec
 * §4.6): one builder per tool. They only read, spend no credits, and return
 * an error instead of a preview when the call would fail anyway, so the user
 * isn't asked about something that can't happen.
 */
import "server-only";
import { previewAgentApplication } from "@/helpers/applications/preview-agent-application";
import { previewJobAlert, type JobAlertPreview, type JobAlertTool } from "@/helpers/job-alerts/preview";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { PREFERENCE_COLUMNS } from "@/helpers/agent/tools/profile";
import { finishingValues, toInputFields, toProfileColumns } from "@/helpers/agent/tools/onboarding";
import { contactChange } from "@/helpers/user/applicant-contact";
import { bonusOffered, ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";
import { loadProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import { PROFILE_UPDATE_LABELS, selectedChanges, type ProfileUpdateSelection } from "@/helpers/user/profile-updates";
import type { AgentToolContext } from "@/helpers/agent/tools/shared";
import { previewResumeEdit, type ResumeEditTool } from "@/helpers/resumes/preview-resume-edit";
import { wrapInSandbox } from "@/helpers/ai/security";
import { trackedStatusLabel } from "@/helpers/tracker/status";
import { deploymentUrl } from "@/utils/formatters";
import { TAICredits } from "@/utils/types";

export type McpPreview =
  | { ok: true; summary: string; details: { label: string; value: string }[] }
  | { ok: false; error: string };

/** A confirm tool's preview of a validated input (without the confirmation_token). */
export type McpPreviewBuilder<TCtx extends AgentToolContext = AgentToolContext> = (
  ctx: TCtx,
  input: Record<string, unknown>,
) => Promise<McpPreview>;

/** The preview as one message: the question, then a line per detail. */
export function previewText(preview: Extract<McpPreview, { ok: true }>) {
  return [preview.summary, ...preview.details.map(({ label, value }) => `- ${label}: ${value}`)].join("\n");
}

/** Profile fields as the onboarding form names them. */
const FIELD_LABELS: Record<string, string> = {
  fullName: "Full name",
  desiredRoles: "Desired roles",
  jobTypes: "Job types",
  salaryCurrency: "Salary currency",
  minSalary: "Minimum salary",
  maxSalary: "Maximum salary",
  preferredLocations: "Preferred locations",
  experienceYears: "Years of experience",
  topSkills: "Top skills",
  workStylePreferences: "Work style",
  companySizePreference: "Company size",
  linkedinUrl: "LinkedIn",
  githubUrl: "GitHub",
  industryPreferences: "Industries",
  careerGoalsShortTerm: "Short-term goals",
  careerGoalsLongTerm: "Long-term goals",
  visaSponsorshipRequired: "Visa sponsorship required",
  phone: "Phone",
};

const PHONE_NOT_SAVED = "(won't be saved: it needs the country code)";

export function display(value: unknown): string {
  if (value === undefined || value === null || value === "") return "not set";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "none";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

const jobLabel = (title: string | null, company: string | null) =>
  title && company ? `${title} at ${company}` : (title ?? company ?? "this job");

const credits = (n: number) => `${n} AI ${n === 1 ? "credit" : "credits"}`;

/** The resume problems the tools themselves refuse, in their words. */
function resumeProblem(resume: { content: unknown; parsing_failed: boolean | null }) {
  if (resume.parsing_failed) return "This resume couldn't be read. Ask the user to upload it again.";
  if (!resume.content) return "This resume is still being processed. Try again in a minute.";
  return null;
}

export const previewSubmitApplication: McpPreviewBuilder = async (ctx, input) => {
  const preview = await previewAgentApplication(ctx.supabase, ctx.user, input);
  if (!preview.ok) {
    const fields = (preview.fieldErrors ?? []).map(({ label, error }) => `${label}: ${error}`);
    return { ok: false, error: [preview.error, fields.join("; ")].filter(Boolean).join(" ") };
  }
  return {
    ok: true,
    summary: `Send this application? It uses ${credits(TAICredits.JOB_APPLICATION)}, and the company sees these answers.`,
    details: [
      { label: "Job", value: jobLabel(preview.job.title, preview.job.company) },
      { label: "Resume", value: preview.resume ?? "none" },
      ...preview.answers.map(({ label, text }) => ({ label, value: text ?? "no answer" })),
    ],
  };
};

/** One builder per resume tool: the agent's approval card, as a confirmation (RE-REQ-082). */
const resumeEditPreview =
  (tool: ResumeEditTool): McpPreviewBuilder =>
  async (ctx, input) => {
    const preview = await previewResumeEdit(ctx.supabase, ctx.user, tool, input);
    if (!preview.ok) return preview;
    return {
      ok: true,
      summary: preview.summary,
      details: preview.changes.map(({ label, before, after }) => ({
        label,
        value: `${display(before)} → ${display(after)}`,
      })),
    };
  };

export const previewCreateResume = resumeEditPreview("createResume");
export const previewUpdateResume = resumeEditPreview("updateResume");
export const previewDeleteResume = resumeEditPreview("deleteResume");
export const previewApplySuggestions = resumeEditPreview("applyReviewSuggestions");

/** The card to remove, with its text sandboxed: the user or a web page wrote it. No side effects. */
export const previewRemoveTrackedApplication: McpPreviewBuilder = async (ctx, input) => {
  const id = typeof input.id === "string" ? input.id : "";
  const { data, error } = await ctx.supabase
    .from("tracked_applications")
    .select("job_title, company_name, status")
    .eq("id", id)
    .eq("user_id", ctx.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ok: false, error: "Application not found." };
  return {
    ok: true,
    summary: "Remove this application from My Jobs? Its notes and timeline go with it.",
    details: [
      { label: "Job", value: wrapInSandbox("tracked_job", JSON.stringify({ title: data.job_title, company: data.company_name })) },
      { label: "Status", value: trackedStatusLabel(data.status) },
    ],
  };
};

/** The same read the chat's approval card shows, for the context's user. */
const readJobAlert = (ctx: AgentToolContext, tool: JobAlertTool, input: unknown) =>
  previewJobAlert({ userId: ctx.user.id, supabase: createServiceRoleClient() }, tool, input);

// The sample is posting text, so it's delimited as data.
function sampleText(sample: Extract<JobAlertPreview, { action: "create" }>["sample"]) {
  if (!sample) return "Couldn't load matching jobs.";
  if (sample.jobs.length === 0) return "None right now.";
  const jobs = sample.jobs.map(({ title, company }) => ({ title, company }));
  return `${sample.total} in total, such as ${wrapInSandbox("matching_jobs", JSON.stringify(jobs))}`;
}

export const previewCreateJobAlert: McpPreviewBuilder = async (ctx, input) => {
  const preview = await readJobAlert(ctx, "createJobAlert", input);
  if (!preview.ok) return preview;
  if (preview.action !== "create") throw new Error("Expected a new alert's preview.");
  const { existing } = preview;
  return {
    ok: true,
    summary: "Create this job alert? GetHired will email the user new jobs that match it.",
    details: [
      { label: "Alert", value: preview.name },
      { label: "Emails", value: preview.frequency === "daily" ? "Daily" : "Weekly, on Mondays" },
      ...(existing
        ? [{ label: "Already saved", value: existing.on ? `On, sent ${existing.frequency}` : "Paused, so this turns it on" }]
        : []),
      { label: "Jobs matching now", value: sampleText(preview.sample) },
    ],
  };
};

export const previewUpdateJobAlert: McpPreviewBuilder = async (ctx, input) => {
  const preview = await readJobAlert(ctx, "updateJobAlert", input);
  if (!preview.ok) return preview;
  if (preview.action !== "update") throw new Error("Expected an alert change's preview.");
  return {
    ok: true,
    summary: "Change this job alert?",
    details: [
      { label: "Alert", value: preview.name },
      ...preview.changes.map(({ label, before, after }) => ({ label, value: `${before} → ${after}` })),
    ],
  };
};

export const previewUpdatePreferences: McpPreviewBuilder = async (ctx, input) => {
  const after = { ...input };
  if (Array.isArray(after.preferredLocations)) {
    after.preferredLocations = await canonicalizeLocations(after.preferredLocations as string[]);
  }
  const fields = Object.keys(after).filter(
    (field): field is keyof typeof PREFERENCE_COLUMNS => field in PREFERENCE_COLUMNS,
  );
  const contact = contactChange({ phone: input.phone, phone_country: input.phoneCountry });
  if (input.phone && !contact) {
    return { ok: false, error: "That phone number can't be saved. Ask for it with its country code." };
  }

  let before: Record<string, unknown> = {};
  if (fields.length > 0) {
    const { data: profile, error } = await ctx.supabase
      .from("user_info")
      .select(fields.map((field) => PREFERENCE_COLUMNS[field]).join(", "))
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (error) throw error;
    if (!profile) {
      return {
        ok: false,
        error: "Profile not found. Ask the user to complete onboarding with complete_onboarding.",
      };
    }
    before = profile as unknown as Record<string, unknown>;
  }

  const details = fields.map((field) => ({
    label: FIELD_LABELS[field],
    value: `${display(before[PREFERENCE_COLUMNS[field]])} → ${display(after[field])}`,
  }));
  if (contact) {
    const { data: saved, error } = await ctx.supabase
      .from("applicant_contacts")
      .select("phone")
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (error) throw error;
    details.push({ label: FIELD_LABELS.phone, value: `${display(saved?.phone)} → ${display(contact.phone)}` });
  }
  return { ok: true, summary: "Update your job preferences?", details };
};

export const previewCompleteOnboarding: McpPreviewBuilder = async (ctx, input) => {
  const { resumeId, ...fields } = input as { resumeId?: string } & Record<string, unknown>;

  const { data: profile, error } = await ctx.supabase
    .from("user_info")
    .select("filled")
    .eq("user_id", ctx.user.id)
    .maybeSingle();
  if (error) throw error;
  if (profile?.filled) {
    return {
      ok: false,
      error: "The user is already onboarded. Use update_my_preferences to change their profile.",
    };
  }

  // The tool's own choice: the given resume, else the primary one.
  const resumes = ctx.supabase
    .from("resumes")
    .select("name, content, parsing_failed")
    .eq("user_id", ctx.user.id);
  const { data: resume, error: resumeError } = await (
    resumeId ? resumes.eq("id", resumeId) : resumes.eq("is_primary", true)
  ).maybeSingle();
  if (resumeError) throw resumeError;
  if (!resume) {
    return {
      ok: false,
      error: `Onboarding needs a resume. The user can upload one at ${deploymentUrl()}/resume, then call this tool again with its resumeId.`,
    };
  }
  const problem = resumeProblem(resume);
  if (problem) return { ok: false, error: problem };

  const { data: row, error: rowError } = await ctx.supabase
    .from("applicant_onboarding")
    .select("draft, suggested, bonus_eligible, bonus_granted_at")
    .eq("user_id", ctx.user.id)
    .maybeSingle();
  if (rowError) throw rowError;
  // What finishing saves: these values over what was confirmed and saved before.
  const values = toInputFields(finishingValues(toProfileColumns(fields), row));
  if (Array.isArray(values.preferredLocations)) {
    values.preferredLocations = await canonicalizeLocations(values.preferredLocations as string[]);
  }
  if (typeof values.phone === "string" && !contactChange({ phone: values.phone })) {
    values.phone = `${values.phone} ${PHONE_NOT_SAVED}`;
  }
  // No row yet means nothing has been granted.
  const bonus = bonusOffered(row ? row.bonus_eligible && !row.bonus_granted_at : true);
  return {
    ok: true,
    summary: "Set up your profile with these details?",
    details: [
      ...Object.keys(FIELD_LABELS)
        .filter((field) => values[field] !== undefined)
        .map((field) => ({ label: FIELD_LABELS[field], value: display(values[field]) })),
      { label: "Resume", value: resume.name ?? "Your resume" },
      ...(bonus ? [{ label: "Bonus", value: `Finishing adds ${ONBOARDING_BONUS_CREDITS} credits` }] : []),
    ],
  };
};

/**
 * Old → new for the chosen fields, from the stored offer (OB-REQ-112). Reads
 * only. The new values are the resume's text, so they're delimited as data.
 */
export const previewApplyProfileUpdates: McpPreviewBuilder = async (ctx, input) => {
  const { offerId, fields, skills } = input as { offerId: string } & ProfileUpdateSelection;
  const offer = await loadProfileUpdateOffer(ctx.user);
  if (offer?.offerId !== offerId) {
    return { ok: false, error: "That profile update isn't waiting any more. Check get_profile_update_offer." };
  }
  const taken = selectedChanges(offer.changes, { fields, skills });
  if (!taken.length) {
    return { ok: false, error: "None of those differ from the profile. Check get_profile_update_offer." };
  }
  const fromResume = (value: unknown) => wrapInSandbox("from_resume", String(value));
  return {
    ok: true,
    summary: `Update your profile from ${offer.resumeName ?? "your main resume"}?`,
    details: taken.map((change) => ({
      label: PROFILE_UPDATE_LABELS[change.field],
      value:
        change.field === "top_skills"
          ? `Add ${fromResume(change.added.join(", "))}`
          : `${display(change.from)} → ${fromResume(change.to)}`,
    })),
  };
};
