import { beforeEach, describe, expect, it, vi } from "vitest";
import { importClaimResume } from "@/helpers/candidates/claim-prefill";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { loadOnboardingState, saveOnboardingDraft, storeResumeSuggestions } from "@/helpers/user/onboarding-draft";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { checkOnboardingResume } from "@/helpers/user/onboarding-resume";
import { checkOnboardingResumeAction } from "./check-onboarding-resume";
import { chooseOnboardingResumeAction } from "./choose-onboarding-resume";
import { saveOnboardingDraftAction } from "./save-onboarding-draft";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/candidates/claim-prefill", () => ({ importClaimResume: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({ eventCaptureServerException: vi.fn() }));
vi.mock("@/helpers/user/onboarding-resume", () => ({ checkOnboardingResume: vi.fn() }));
vi.mock("@/helpers/user/onboarding-draft", () => ({
  saveOnboardingDraft: vi.fn(),
  storeResumeSuggestions: vi.fn(),
  loadOnboardingState: vi.fn(),
}));

const USER = { id: "00000000-0000-4000-8000-000000000001" };
const RESUME_ID = "22222222-2222-4222-8222-222222222222";

let db: SupabaseMock;

beforeEach(() => {
  vi.clearAllMocks();
  db = createSupabaseMock({ user: USER });
  vi.mocked(createClient).mockResolvedValue(db.client);
  vi.mocked(saveOnboardingDraft).mockResolvedValue({ ok: false, error: "saved" });
  vi.mocked(storeResumeSuggestions).mockResolvedValue({ ok: true, prefilled: 2 });
  vi.mocked(loadOnboardingState).mockResolvedValue({} as never);
  vi.mocked(importClaimResume).mockResolvedValue({ ok: true, resumeId: "imported" });
});

describe.each([
  ["saveOnboardingDraftAction", () => saveOnboardingDraftAction({ full_name: "Ada" })],
  ["chooseOnboardingResumeAction", () => chooseOnboardingResumeAction({ resumeId: RESUME_ID })],
])("%s access", (_name, run) => {
  it.each([
    ["signed out", null, "Authentication required."],
    ["a company user", { ...USER, app_metadata: { type: "company" } }, "Onboarding is for job seeker accounts."],
  ])("refuses someone %s", async (_label, user, error) => {
    db.setUser(user);

    expect(await run()).toEqual({ ok: false, error });
    expect(saveOnboardingDraft).not.toHaveBeenCalled();
    expect(storeResumeSuggestions).not.toHaveBeenCalled();
  });
});

describe("checkOnboardingResumeAction (OB-REQ-130)", () => {
  it("checks the resume for the session user", async () => {
    vi.mocked(checkOnboardingResume).mockResolvedValue({ ok: false, error: "Unreadable." });

    expect(await checkOnboardingResumeAction({ resumeId: RESUME_ID })).toEqual({ ok: false, error: "Unreadable." });
    expect(checkOnboardingResume).toHaveBeenCalledWith(db.client, USER.id, RESUME_ID);
  });

  it.each([
    ["signed out", null],
    ["a company user", { ...USER, app_metadata: { type: "company" } }],
  ])("refuses someone %s", async (_label, user) => {
    db.setUser(user);

    expect(await checkOnboardingResumeAction({ resumeId: RESUME_ID })).toMatchObject({ ok: false });
    expect(checkOnboardingResume).not.toHaveBeenCalled();
  });

  it("refuses an id that isn't one", async () => {
    expect(await checkOnboardingResumeAction({ resumeId: "x" })).toMatchObject({ ok: false });
    expect(checkOnboardingResume).not.toHaveBeenCalled();
  });

  it("reports a failure without throwing", async () => {
    vi.mocked(checkOnboardingResume).mockRejectedValue(new Error("db down"));

    expect(await checkOnboardingResumeAction({ resumeId: RESUME_ID })).toMatchObject({ ok: false });
    expect(eventCaptureServerException).toHaveBeenCalled();
  });
});

describe("saveOnboardingDraftAction (OB-REQ-041)", () => {
  it("saves for the session user as the form, passing a step save on", async () => {
    await saveOnboardingDraftAction({ full_name: "Ada" }, { step: "details" });

    expect(saveOnboardingDraft).toHaveBeenCalledWith(
      expect.objectContaining({ id: USER.id }),
      { full_name: "Ada" },
      "form",
      { step: "details" },
    );
  });

  it("hides an unexpected failure", async () => {
    vi.mocked(saveOnboardingDraft).mockRejectedValue(new Error("db password is hunter2"));

    expect(await saveOnboardingDraftAction({})).toEqual({
      ok: false,
      error: "We couldn't save your progress. Please try again.",
    });
    expect(eventCaptureServerException).toHaveBeenCalled();
  });
});

describe("chooseOnboardingResumeAction (OB-REQ-047)", () => {
  it("reads one of the user's resumes and returns the state", async () => {
    expect(await chooseOnboardingResumeAction({ resumeId: RESUME_ID })).toEqual({
      ok: true,
      resumeId: RESUME_ID,
      state: {},
    });
    expect(importClaimResume).not.toHaveBeenCalled();
    expect(storeResumeSuggestions).toHaveBeenCalledWith(expect.objectContaining({ id: USER.id }), RESUME_ID, "form");
  });

  it("imports the claimed resume first", async () => {
    await chooseOnboardingResumeAction({ claimToken: "token" });

    expect(vi.mocked(storeResumeSuggestions).mock.calls[0][1]).toBe("imported");
  });

  it("passes on why the claimed resume couldn't be imported", async () => {
    vi.mocked(importClaimResume).mockResolvedValue({ ok: false, error: "That resume is no longer available." });

    expect(await chooseOnboardingResumeAction({ claimToken: "token" })).toEqual({
      ok: false,
      error: "That resume is no longer available.",
    });
    expect(storeResumeSuggestions).not.toHaveBeenCalled();
  });

  it("refuses a malformed choice", async () => {
    expect(await chooseOnboardingResumeAction({ resumeId: "x" })).toMatchObject({ ok: false });
    expect(storeResumeSuggestions).not.toHaveBeenCalled();
  });
});
