import { RELEVANCE_TIMEOUT_MS } from "@/helpers/jobs/relevance-jobs-queue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { setUserAppMetadata } from "@/helpers/user/set-app-metadata";
import { updateUserEmbedding } from "@/helpers/user/update-user-embedding";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { flushAfter } from "@/test/utils/after";
import { completeApplicantOnboarding } from "./complete-onboarding";
import { INVALID_RESUME_ERROR } from "./onboarding-resume";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/user/set-app-metadata", () => ({ setUserAppMetadata: vi.fn() }));
vi.mock("@/helpers/user/update-user-embedding", () => ({ updateUserEmbedding: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: vi.fn() }));

const USER = { id: "00000000-0000-4000-8000-000000000001", email: "ada@example.com" };
const RESUME_ID = "22222222-2222-4222-8222-222222222222";

/** Every required field (REQ-020), as the form and the tool send them. */
const REQUIRED = {
  full_name: "Ada Lovelace",
  desired_roles: ["Frontend Engineer"],
  job_type: ["Fulltime"],
  salary_currency: "INR",
  min_salary: 1500000,
  preferred_locations: ["Bengaluru"],
  experience_years: 4,
  top_skills: ["React"],
  work_style_preferences: ["Remote"],
  company_size_preference: "Any",
};

let service: SupabaseMock;

const READABLE = { parsing_failed: false, content: { sections: [] } };

/** A fresh client whose resume check passes. */
function newService() {
  service = createSupabaseMock();
  service.queue("resumes", { data: READABLE, error: null });
  vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
}

const OPTIONS = { resumeId: RESUME_ID, shouldParse: false, surface: "form" as const };

const run = (input: unknown, options = OPTIONS) =>
  completeApplicantOnboarding(USER, input, options);

/** The arguments of the one complete_applicant_onboarding call. */
const argsOf = () => {
  const calls = service.callsFor("complete_applicant_onboarding");
  expect(calls).toHaveLength(1);
  return calls[0].chain[0].args[1] as Record<string, unknown> & { p_profile: Record<string, unknown> };
};

beforeEach(async () => {
  await flushAfter();
  vi.mocked(eventCaptureServer).mockReset();
  newService();
  vi.mocked(setUserAppMetadata).mockReset();
  vi.mocked(setUserAppMetadata).mockResolvedValue({ error: null });
  vi.mocked(updateUserEmbedding).mockReset();
  service.queueRpc("complete_applicant_onboarding", { data: { ok: true, queued: true }, error: null });
});

describe("completeApplicantOnboarding", () => {
  it("embeds nothing when nothing the matches read changed", async () => {
    newService();
    service.queueRpc("complete_applicant_onboarding", { data: { ok: true, queued: false, unchanged: true }, error: null });

    expect(await run(REQUIRED)).toEqual({ ok: true, creditsAwarded: 0 });
    expect(updateUserEmbedding).not.toHaveBeenCalled();
  });

  it("writes the profile, primary resume and pipeline message in one call, then marks onboarding complete", async () => {
    expect(await run({ ...REQUIRED, max_salary: 2500000 })).toEqual({ ok: true, creditsAwarded: 0 });

    // The resume check, then one transaction: no separate table writes or queue send.
    expect(service.calls.map((c) => c.target)).toEqual(["resumes", "complete_applicant_onboarding"]);
    expect(argsOf()).toEqual({
      p_user_id: USER.id,
      p_resume_id: RESUME_ID,
      p_profile: { ...REQUIRED, max_salary: 2500000, _surface: "form" },
      p_email: USER.email,
      p_should_parse: false,
      p_stale_seconds: RELEVANCE_TIMEOUT_MS / 1000,
    });
    // The pipeline embeds.
    expect(updateUserEmbedding).not.toHaveBeenCalled();

    // Only the flag: the account type is set at sign-up and never changed here.
    expect(setUserAppMetadata).toHaveBeenCalledWith(USER.id, { onboarding_complete: true });
  });

  it("sends only allowlisted columns, whatever the input contains (SEC-009)", async () => {
    await run({ ...REQUIRED, user_id: "someone-else", ai_credits: 9999, filled: false, email: "x@y.z" });

    const { p_profile, p_user_id } = argsOf();
    for (const field of ["ai_credits", "user_id", "filled", "email"]) {
      expect(p_profile).not.toHaveProperty(field);
    }
    expect(p_user_id).toBe(USER.id);
  });

  it("turns empty optional text into null and keeps optional fields", async () => {
    await run({
      ...REQUIRED,
      linkedin_url: "",
      github_url: "https://github.com/ada",
      career_goals_short_term: "Ship a design system",
      career_goals_long_term: "",
      industry_preferences: ["Fintech"],
      visa_sponsorship_required: true,
    });

    expect(argsOf().p_profile).toMatchObject({
      linkedin_url: null,
      github_url: "https://github.com/ada",
      career_goals_short_term: "Ship a design system",
      career_goals_long_term: null,
      industry_preferences: ["Fintech"],
      visa_sponsorship_required: true,
    });
  });

  it("leaves optional fields that weren't sent out, so the stored values stay", async () => {
    await run(REQUIRED);

    // undefined keys are dropped when the request is serialized.
    const sent = JSON.parse(JSON.stringify(argsOf().p_profile));
    for (const field of ["linkedin_url", "github_url", "career_goals_short_term", "max_salary"]) {
      expect(sent).not.toHaveProperty(field);
    }
  });

  it("sends an empty email when the session has none, so the stored one stays", async () => {
    await completeApplicantOnboarding({ id: USER.id }, REQUIRED, OPTIONS);
    expect(argsOf().p_email).toBe("");
  });

  it.each([
    ["resume_not_found", "Resume not found."],
    ["profile_not_found", "Profile not found."],
    ["something_new", "We couldn't save your profile. Please try again."],
  ])("returns the error for %s and doesn't mark onboarding complete", async (reason, message) => {
    newService();
    service.queueRpc("complete_applicant_onboarding", { data: { ok: false, reason }, error: null });

    expect(await run(REQUIRED)).toEqual({ ok: false, error: message });
    expect(setUserAppMetadata).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing full name", { ...REQUIRED, full_name: "  " }, "full_name"],
    ["no desired roles", { ...REQUIRED, desired_roles: [] }, "desired_roles"],
    ["an unknown job type", { ...REQUIRED, job_type: ["Gig"] }, "job_type"],
    ["no locations", { ...REQUIRED, preferred_locations: [] }, "preferred_locations"],
    ["negative experience", { ...REQUIRED, experience_years: -1 }, "experience_years"],
    ["fractional experience (an integer column)", { ...REQUIRED, experience_years: 0.5 }, "experience_years"],
    ["no skills", { ...REQUIRED, top_skills: [] }, "top_skills"],
    ["an invalid LinkedIn URL", { ...REQUIRED, linkedin_url: "not a url" }, "linkedin_url"],
    ["max salary below min", { ...REQUIRED, max_salary: 10 }, "max_salary"],
  ])("rejects %s without writing anything", async (_label, input, field) => {
    const result = await run(input);

    expect(result).toEqual({ ok: false, error: expect.stringContaining(field) });
    expect(service.calls).toEqual([]);
    expect(setUserAppMetadata).not.toHaveBeenCalled();
  });

  it.each([
    ["failed to parse", { parsing_failed: true, content: {} }],
    ["has no content", { parsing_failed: false, content: null }],
  ])("finishes nothing with a resume that %s (OB-REQ-130)", async (_label, row) => {
    service = createSupabaseMock();
    vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
    service.queue("resumes", { data: row, error: null });

    expect(await run(REQUIRED)).toEqual({ ok: false, error: INVALID_RESUME_ERROR });
    expect(service.callsFor("complete_applicant_onboarding")).toEqual([]);
    expect(setUserAppMetadata).not.toHaveBeenCalled();
  });

  it("embeds here when a resubmit queued nothing because a run is still going", async () => {
    newService();
    service.queueRpc("complete_applicant_onboarding", {
      data: { ok: true, queued: false, deferred: true },
      error: null,
    });

    expect(await run(REQUIRED)).toEqual({ ok: true, creditsAwarded: 0 });
    expect(updateUserEmbedding).toHaveBeenCalledWith(USER.id);
    expect(setUserAppMetadata).toHaveBeenCalledWith(USER.id, { onboarding_complete: true });
  });

  it("passes shouldParse through", async () => {
    await run(REQUIRED, { ...OPTIONS, shouldParse: true });
    expect(argsOf().p_should_parse).toBe(true);
  });

  it("throws database errors without marking onboarding complete", async () => {
    newService();
    service.queueRpc("complete_applicant_onboarding", { data: null, error: new Error("queue down") });

    await expect(run(REQUIRED)).rejects.toThrow("queue down");
    expect(setUserAppMetadata).not.toHaveBeenCalled();
  });

  it("returns an error when the onboarding flag can't be set", async () => {
    vi.mocked(setUserAppMetadata).mockResolvedValue({ error: "Error updating user metadata." });

    expect(await run(REQUIRED)).toEqual({ ok: false, error: "Error updating user metadata." });
  });
});

describe("the phone number (OB-REQ-016, OB-REQ-017)", () => {
  it("isn't sent when the request leaves it out, so the saved one stays", async () => {
    await run(REQUIRED);
    expect(argsOf().p_profile).not.toHaveProperty("phone");
  });

  it.each([[null], [""]])("is sent as removed for %j", async (phone) => {
    await run({ ...REQUIRED, phone });
    expect(argsOf().p_profile).toMatchObject({ phone: null });
  });

  it("is sent without formatting, with its country", async () => {
    await run({ ...REQUIRED, phone: "+91 98765 43210", phone_country: "IN" });
    expect(argsOf().p_profile).toMatchObject({ phone: "+919876543210", phone_country: "IN" });
  });

  it("is left out when it isn't a full number, without blocking the save", async () => {
    expect(await run({ ...REQUIRED, phone: "12345" })).toEqual({ ok: true, creditsAwarded: 0 });
    expect(argsOf().p_profile).not.toHaveProperty("phone");
  });
});

describe("onboarding_completed (OB-REQ-090)", () => {
  const SIGNED_UP = "2026-11-27T10:00:00.000Z";
  const finish = (first: boolean) => {
    newService();
    service.queueRpc("complete_applicant_onboarding", {
      data: { ok: true, queued: true, first_completion: first },
      error: null,
    });
    return completeApplicantOnboarding({ ...USER, created_at: SIGNED_UP }, REQUIRED, { ...OPTIONS, surface: "mcp" });
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-11-27T10:42:30.000Z"), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is captured on the first completion, with the surface and no profile values", async () => {
    await finish(true);
    await flushAfter();

    expect(eventCaptureServer).toHaveBeenCalledTimes(1);
    expect(eventCaptureServer).toHaveBeenCalledWith({
      event: "onboarding_completed",
      distinctId: USER.id,
      properties: { surface: "mcp", credits_awarded: 0, minutes_since_signup: 42 },
    });
  });

  it("isn't captured when an onboarded user resubmits", async () => {
    await finish(false);
    await flushAfter();
    expect(eventCaptureServer).not.toHaveBeenCalled();
  });

  it("isn't captured when the save is refused", async () => {
    newService();
    service.queueRpc("complete_applicant_onboarding", { data: { ok: false, reason: "resume_not_found" }, error: null });
    await completeApplicantOnboarding(USER, REQUIRED, OPTIONS);
    await flushAfter();
    expect(eventCaptureServer).not.toHaveBeenCalled();
  });

  it("is still captured when only the flag fails, since a retry reads as a resubmit", async () => {
    vi.mocked(setUserAppMetadata).mockResolvedValue({ error: "Error updating user metadata." });
    await finish(true);
    await flushAfter();
    expect(eventCaptureServer).toHaveBeenCalledTimes(1);
  });
});

describe("the onboarding bonus (OB-REQ-005)", () => {
  it("returns and reports what the function added", async () => {
    await flushAfter();
    vi.mocked(eventCaptureServer).mockClear();
    newService();
    service.queueRpc("complete_applicant_onboarding", {
      data: { ok: true, queued: true, first_completion: true, bonus: 5 },
      error: null,
    });

    expect(await run(REQUIRED)).toEqual({ ok: true, creditsAwarded: 5 });
    await flushAfter();
    expect(eventCaptureServer).toHaveBeenCalledWith(
      expect.objectContaining({ properties: expect.objectContaining({ credits_awarded: 5 }) }),
    );
  });
});
