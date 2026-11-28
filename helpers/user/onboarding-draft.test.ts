import { beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { flushAfter } from "@/test/utils/after";
import {
  NEW_USER_INFO,
  ONBOARDING_USER as USER,
  RESUME,
  onboardingRow,
  onboardingWrites,
  queueOnboardingRead,
  queueOnboardingWrite,
  type OnboardingSeed,
} from "@/test/utils/onboarding";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { profileDraftFromResume } from "./onboarding-prefill";
import {
  ALREADY_ONBOARDED_ERROR,
  loadOnboardingState,
  saveOnboardingDraft,
  storeResumeSuggestions,
} from "./onboarding-draft";
import { matchResumeLocation } from "@/helpers/locations/match-resume-location";

vi.mock("@/helpers/locations/match-resume-location", () => ({
  matchResumeLocation: vi.fn(async (raw: string) => (raw.includes("Pune") ? "Pune" : null)),
}));
import { INVALID_RESUME_ERROR } from "./onboarding-resume";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/locations/aliases", () => ({ canonicalizeLocations: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: vi.fn() }));
vi.mock("./onboarding-prefill", () => ({ profileDraftFromResume: vi.fn() }));

let service: SupabaseMock;

beforeEach(async () => {
  await flushAfter();
  vi.clearAllMocks();
  service = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
  vi.mocked(canonicalizeLocations).mockImplementation(async (names) => names.map((name) => name.trim()));
});

const events = async () => {
  await flushAfter();
  return vi.mocked(eventCaptureServer).mock.calls.map(([call]) => call);
};
const eventNames = async () => (await events()).map((call) => call.event);

const save = (patch: unknown, seed: OnboardingSeed = {}, ...rest: [("form" | "agent")?, { step: "details" }?]) => {
  queueOnboardingRead(service, seed);
  queueOnboardingWrite(service);
  return saveOnboardingDraft(USER, patch, rest[0] ?? "form", rest[1]);
};

describe("saveOnboardingDraft (OB-REQ-031)", () => {
  it("saves the valid fields of a patch and says why the rest weren't", async () => {
    const result = await save({ full_name: " Ada ", experience_years: 1.5, linkedin_url: "nope" });

    expect(result).toMatchObject({ ok: true, draft: { full_name: "Ada" } });
    expect(result.ok && Object.keys(result.errors)).toEqual(["experience_years", "linkedin_url"]);
    expect(onboardingWrites(service)[0]).toMatchObject({ user_id: USER.id, draft: { full_name: "Ada" } });
  });

  it("drops keys that aren't draft fields (SEC-009)", async () => {
    await save({ full_name: "Ada", ai_credits: 999, filled: true, user_id: "someone-else", _resume_location: "x" });

    const write = onboardingWrites(service)[0];
    expect(write.draft).toEqual({ full_name: "Ada" });
    expect(write.user_id).toBe(USER.id);
  });

  it("merges by field, and clears one sent as null, empty text or an empty list", async () => {
    const row = onboardingRow({ draft: { full_name: "Ada", top_skills: ["Go"], github_url: "https://github.com/a" } });
    await save({ top_skills: [], github_url: "", min_salary: 0 }, { row });

    expect(onboardingWrites(service)[0].draft).toEqual({ full_name: "Ada", min_salary: 0 });
  });

  it("confirms the suggestions it patches and keeps the others", async () => {
    const row = onboardingRow({
      draft: { full_name: "Ada", top_skills: ["Go"], experience_years: 2 },
      suggested: ["full_name", "top_skills", "experience_years"],
    });
    await save({ full_name: "Ada", experience_years: -1, top_skills: null }, { row });

    expect(onboardingWrites(service)[0].suggested).toEqual(["experience_years"]);
  });

  it("refuses the salary being saved when the pair is the wrong way round", async () => {
    const result = await save({ max_salary: 10 }, { row: onboardingRow({ draft: { min_salary: 100 } }) });

    expect(onboardingWrites(service)[0].draft).toEqual({ min_salary: 100 });
    expect(result.ok && result.errors).toHaveProperty("max_salary");
  });

  it("canonicalises locations", async () => {
    vi.mocked(canonicalizeLocations).mockResolvedValue(["Bengaluru"]);
    await save({ preferred_locations: ["bangalore"] });

    expect(onboardingWrites(service)[0].draft).toEqual({ preferred_locations: ["Bengaluru"] });
  });

  it("saves a phone number without formatting", async () => {
    await save({ phone: "+91 98765-43210", phone_country: "IN" });

    expect(onboardingWrites(service)[0].draft).toEqual({ phone: "+919876543210", phone_country: "IN" });
  });

  it("is refused once the user is onboarded, and writes nothing", async () => {
    queueOnboardingRead(service, { userInfo: { filled: true } });

    expect(await saveOnboardingDraft(USER, { full_name: "Ada" }, "form")).toEqual({
      ok: false,
      error: ALREADY_ONBOARDED_ERROR,
    });
    expect(onboardingWrites(service)).toEqual([]);
  });

  it("reads again when another save got there first, so neither is lost", async () => {
    queueOnboardingRead(service, { row: onboardingRow() });
    queueOnboardingWrite(service, false);
    queueOnboardingRead(service, {
      row: onboardingRow({ draft: { top_skills: ["Go"] }, updated_at: "2026-11-28T09:00:00.000Z" }),
    });
    queueOnboardingWrite(service);

    const result = await saveOnboardingDraft(USER, { full_name: "Ada" }, "form");

    expect(result).toMatchObject({ ok: true, draft: { full_name: "Ada", top_skills: ["Go"] } });
  });
});

describe("the draft's events (OB-REQ-090)", () => {
  it("reports the start once, when the row is created", async () => {
    await save({ linkedin_url: "https://linkedin.com/in/ada" });
    expect(await eventNames()).toEqual(["onboarding_started"]);
  });

  it("says nothing for an automatic save that changes no required field", async () => {
    await save(
      { linkedin_url: "https://linkedin.com/in/ada" },
      { row: onboardingRow({ draft: { full_name: "Ada" } }) },
    );
    expect(await eventNames()).toEqual([]);
  });

  it("reports progress when the missing count changes, with no values", async () => {
    await save({ full_name: "Ada" }, { row: onboardingRow({ draft: { linkedin_url: "https://linkedin.com/in/ada" } }) });

    expect(await events()).toEqual([
      {
        event: "onboarding_progress_saved",
        distinctId: USER.id,
        properties: { surface: "form", step: "resume", missing_count: 7 },
      },
    ]);
  });

  it.each([
    ["Next", "form", { step: "details" as const }],
    ["an agent save", "agent", undefined],
  ] as const)("reports progress on %s", async (_label, surface, options) => {
    await save({}, { row: onboardingRow({ resume_id: RESUME.id }) }, surface, options);
    expect(await eventNames()).toEqual(["onboarding_progress_saved"]);
  });
});

describe("onboarding_started with a row nothing was saved to", () => {
  // The free parse and the reminder email create the row before anything is saved.
  it("is still reported on the first save", async () => {
    await save(
      { linkedin_url: "https://linkedin.com/in/ada" },
      { row: onboardingRow({ free_parses_used: 1 }) },
    );
    expect(await eventNames()).toContain("onboarding_started");
  });

  it.each([
    ["a draft", onboardingRow({ draft: { full_name: "Ada" } })],
    ["a picked resume", onboardingRow({ resume_id: RESUME.id })],
    ["a completion", onboardingRow({ completed_at: "2026-11-01T00:00:00Z" })],
  ])("isn't reported again after %s", async (_label, row) => {
    await save({ linkedin_url: "https://linkedin.com/in/ada" }, { row });
    expect(await eventNames()).not.toContain("onboarding_started");
  });
});

describe("loadOnboardingState (OB-REQ-032)", () => {
  const load = (seed: OnboardingSeed) => {
    const client = createSupabaseMock();
    queueOnboardingRead(client, seed);
    return loadOnboardingState({ supabase: client.client, userId: USER.id });
  };

  it("lays the draft over what's saved and reports progress", async () => {
    const state = await load({
      userInfo: { ...NEW_USER_INFO, full_name: "Old", top_skills: ["Go"] },
      row: onboardingRow({ draft: { full_name: "Ada", _resume_location: "Pune" }, suggested: ["full_name"] }),
      contact: { phone: "+14155550100", phone_country: "US" },
      resumes: [RESUME],
    });

    expect(state.values).toEqual({
      filled: false,
      full_name: "Ada",
      top_skills: ["Go"],
      phone: "+14155550100",
      phone_country: "US",
    });
    expect(state.draft).toEqual({ full_name: "Ada" });
    expect(state.resumeLocation).toBe("Pune");
    // A draft holding a raw address is matched too (OB-REQ-123).
    expect(matchResumeLocation).toHaveBeenCalledWith("Pune");
    expect(state.resume).toEqual({ id: RESUME.id, name: "CV" });
    expect(state.progress.step).toBe("details");
    expect(state.progress.missing).toContain("full_name");
    expect(state.bonusEligible).toBe(true);
  });

  it("uses the picked resume over the primary one", async () => {
    const state = await load({
      row: onboardingRow({ resume_id: "picked" }),
      resumes: [RESUME, { id: "picked", name: "Other", is_primary: false }],
    });
    expect(state.resume?.id).toBe("picked");
  });

  it("uses the primary resume once onboarded, whatever was picked then", async () => {
    const state = await load({
      userInfo: { ...NEW_USER_INFO, filled: true },
      row: onboardingRow({ resume_id: "picked" }),
      resumes: [{ id: "picked", name: "Other", is_primary: false }, RESUME],
    });
    expect(state.resume?.id).toBe(RESUME.id);
  });

  it.each([
    ["a granted bonus", onboardingRow({ bonus_granted_at: "2026-11-01T00:00:00Z" })],
    ["a backfilled user", onboardingRow({ bonus_eligible: false })],
  ])("offers no bonus after %s", async (_label, row) => {
    expect((await load({ row })).bonusEligible).toBe(false);
  });
});

describe("storeResumeSuggestions (OB-REQ-022, OB-REQ-023)", () => {
  const SUGGESTIONS = {
    fields: { full_name: "From Resume", top_skills: ["React"], phone: "+91 98765 43210", experience_years: 3 },
    location: "Pune",
  };

  const store = async (seed: OnboardingSeed, force = false) => {
    vi.mocked(profileDraftFromResume).mockResolvedValue(SUGGESTIONS);
    queueOnboardingRead(service, seed);
    service.queue("resumes", { data: { content: {}, contact: null, parsing_failed: false }, error: null });
    queueOnboardingRead(service, seed);
    queueOnboardingWrite(service);
    return storeResumeSuggestions(USER, RESUME.id, "form", { force });
  };

  it("fills only empty fields, marked as suggestions", async () => {
    const result = await store({
      userInfo: { ...NEW_USER_INFO, top_skills: ["Go"] },
      row: onboardingRow({ draft: { full_name: "Typed" } }),
    });

    expect(result).toEqual({ ok: true, prefilled: 2 });
    expect(onboardingWrites(service)[0]).toMatchObject({
      resume_id: RESUME.id,
      suggested: ["phone", "experience_years"],
      draft: {
        full_name: "Typed",
        phone: "+919876543210",
        phone_country: "IN",
        experience_years: 3,
        _resume_location: "Pune",
      },
    });
    expect(onboardingWrites(service)[0].draft).not.toHaveProperty("top_skills");
  });

  it("replaces an earlier resume's unconfirmed suggestions", async () => {
    await store({
      row: onboardingRow({
        resume_id: "earlier",
        draft: { full_name: "Typed", desired_roles: ["Old"], phone: "123", phone_country: "IN" },
        suggested: ["desired_roles", "phone"],
      }),
    });

    expect(onboardingWrites(service)[0].draft).not.toHaveProperty("desired_roles");
    expect(onboardingWrites(service)[0].draft).toMatchObject({ phone: "+919876543210" });
  });

  it("doesn't call the model again for the same resume", async () => {
    queueOnboardingRead(service, { row: onboardingRow({ resume_id: RESUME.id }) });

    expect(await storeResumeSuggestions(USER, RESUME.id, "form")).toEqual({ ok: true, prefilled: 0 });
    expect(profileDraftFromResume).not.toHaveBeenCalled();
    expect(onboardingWrites(service)).toEqual([]);
  });

  it("reads it again when the file was replaced", async () => {
    await store({ row: onboardingRow({ resume_id: RESUME.id }) }, true);
    expect(profileDraftFromResume).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["failed to parse", { content: {}, contact: null, parsing_failed: true }],
    ["has no content", { content: null, contact: null, parsing_failed: false }],
  ])("refuses a resume that %s, saving nothing (OB-REQ-130)", async (_label, row) => {
    queueOnboardingRead(service);
    service.queue("resumes", { data: row, error: null });

    expect(await storeResumeSuggestions(USER, RESUME.id, "form")).toEqual({ ok: false, error: INVALID_RESUME_ERROR });
    expect(profileDraftFromResume).not.toHaveBeenCalled();
    expect(onboardingWrites(service)).toEqual([]);
  });

  it("refuses a resume that isn't the user's", async () => {
    queueOnboardingRead(service);
    service.queue("resumes", { data: null, error: null });

    expect(await storeResumeSuggestions(USER, RESUME.id, "form")).toEqual({ ok: false, error: "Resume not found." });
    expect(profileDraftFromResume).not.toHaveBeenCalled();
  });

  it("makes no model call once onboarded", async () => {
    queueOnboardingRead(service, { userInfo: { filled: true } });

    expect(await storeResumeSuggestions(USER, RESUME.id, "form")).toMatchObject({ ok: false });
    expect(profileDraftFromResume).not.toHaveBeenCalled();
  });
});
