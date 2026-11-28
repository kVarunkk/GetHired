import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { flushAfter } from "@/test/utils/after";
import { resumeFromUpload } from "@/helpers/resumes/resume-from-upload";
import { storeResumeSuggestions } from "@/helpers/user/onboarding-draft";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { uploadResumeAction } from "./upload-resume-file";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/helpers/resumes/resume-from-upload", () => ({ resumeFromUpload: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({ eventCaptureServerException: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: vi.fn() }));
vi.mock("@/helpers/user/onboarding-draft", () => ({ storeResumeSuggestions: vi.fn() }));
const flag = vi.hoisted(() => ({ on: false }));
vi.mock("@/helpers/user/onboarding-config", () => ({
  get ONBOARDING_V2_ENABLED() {
    return flag.on;
  },
}));

const USER = { id: "00000000-0000-4000-8000-000000000001" };
const RESUME_ID = "22222222-2222-4222-8222-222222222222";

let db: SupabaseMock;

function form(fields: { file?: File; replaceResumeId?: string; surface?: string } = {}) {
  const data = new FormData();
  if (fields.surface) data.append("surface", fields.surface);
  if (fields.file) data.append("file", fields.file);
  if (fields.replaceResumeId) data.append("replaceResumeId", fields.replaceResumeId);
  return data;
}

const pdf = () => new File([new Uint8Array(10)], "cv.pdf", { type: "application/pdf" });

beforeEach(async () => {
  await flushAfter();
  vi.clearAllMocks();
  db = createSupabaseMock({ user: USER });
  vi.mocked(createClient).mockResolvedValue(db.client);
  vi.mocked(resumeFromUpload).mockResolvedValue({ ok: true, resumeId: "r1" });
  vi.mocked(storeResumeSuggestions).mockResolvedValue({ ok: true, prefilled: 4 });
  flag.on = false;
});

describe("resume prefill (OB-REQ-023, OB-REQ-024)", () => {
  const upload = async (filled: boolean) => {
    db.queue("user_info", { data: { filled }, error: null });
    const result = await uploadResumeAction(form({ file: pdf() }));
    await flushAfter();
    return result;
  };
  const added = (prefilled_fields: number) =>
    expect.objectContaining({ properties: { surface: "form", free: false, prefilled_fields } });

  it("stores the new resume's suggestions before onboarding", async () => {
    flag.on = true;
    await upload(false);

    expect(storeResumeSuggestions).toHaveBeenCalledWith(expect.objectContaining({ id: USER.id }), "r1", "form", {
      force: true,
    });
    expect(eventCaptureServer).toHaveBeenCalledWith(added(4));
  });

  it.each([
    ["an onboarded user", true, true],
    ["the new onboarding being off", false, false],
  ])("is skipped for %s", async (_label, on, filled) => {
    flag.on = on;
    await upload(filled);
    expect(storeResumeSuggestions).not.toHaveBeenCalled();
  });

  it("never fails the upload", async () => {
    flag.on = true;
    vi.mocked(storeResumeSuggestions).mockRejectedValue(new Error("down"));

    expect(await upload(false)).toEqual({ success: true, resumeId: "r1" });
    expect(eventCaptureServer).toHaveBeenCalledWith(added(0));
    expect(eventCaptureServerException).toHaveBeenCalledWith(
      expect.objectContaining({ properties: { flow: "onboarding_prefill" } }),
    );
  });
});

describe("uploadResumeAction", () => {
  it("returns the saved resume once it's parsed", async () => {
    expect(await uploadResumeAction(form({ file: pdf() }))).toEqual({ success: true, resumeId: "r1" });
    expect(resumeFromUpload).toHaveBeenCalledWith(db.client, expect.objectContaining({ id: USER.id }), expect.any(File), {});
    expect(revalidatePath).toHaveBeenCalledWith("/resume");
  });

  it("needs a session", async () => {
    db.setUser(null);
    expect(await uploadResumeAction(form({ file: pdf() }))).toEqual({ error: "Authentication required." });
    expect(resumeFromUpload).not.toHaveBeenCalled();
  });

  it("needs a file", async () => {
    expect(await uploadResumeAction(form())).toEqual({ error: "Missing required upload data." });
  });

  it("passes on a resume to replace", async () => {
    await uploadResumeAction(form({ file: pdf(), replaceResumeId: RESUME_ID }));
    expect(vi.mocked(resumeFromUpload).mock.calls[0][3]).toEqual({ replaceResumeId: RESUME_ID });
  });

  it("refuses a malformed resume to replace", async () => {
    expect(await uploadResumeAction(form({ file: pdf(), replaceResumeId: "x" }))).toEqual({
      error: "Missing required upload data.",
    });
    expect(resumeFromUpload).not.toHaveBeenCalled();
  });

  it("returns the helper's error", async () => {
    vi.mocked(resumeFromUpload).mockResolvedValue({ ok: false, error: "We couldn't read this file." });
    expect(await uploadResumeAction(form({ file: pdf() }))).toEqual({ error: "We couldn't read this file." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reports an unexpected failure and hides its detail", async () => {
    vi.mocked(resumeFromUpload).mockRejectedValue(new Error("db password is hunter2"));

    expect(await uploadResumeAction(form({ file: pdf() }))).toEqual({
      error: "We couldn't save this resume. Please try again.",
    });
    expect(eventCaptureServerException).toHaveBeenCalledWith(
      expect.objectContaining({ distinctId: USER.id, properties: { flow: "upload_resume_file" } }),
    );
  });
});

describe("onboarding_resume_added (OB-REQ-090)", () => {
  const upload = async (filled: boolean | null, surface?: string) => {
    db.queue("user_info", { data: filled === null ? null : { filled }, error: null });
    await uploadResumeAction(form({ file: pdf(), surface }));
    await flushAfter();
  };

  it.each([
    [undefined, "form"],
    ["agent", "agent"],
    ["something-else", "form"],
  ])("is captured before onboarding (surface sent: %s)", async (sent, surface) => {
    await upload(false, sent);
    expect(eventCaptureServer).toHaveBeenCalledWith({
      event: "onboarding_resume_added",
      distinctId: USER.id,
      properties: { surface, free: false, prefilled_fields: 0 },
    });
  });

  it.each([
    ["an onboarded user", true],
    ["a user with no applicant profile", null],
  ])("isn't captured for %s", async (_label, filled) => {
    await upload(filled);
    expect(eventCaptureServer).not.toHaveBeenCalled();
  });

  it("isn't captured when the upload fails", async () => {
    vi.mocked(resumeFromUpload).mockResolvedValue({ ok: false, error: "nope" });
    await upload(false);
    expect(eventCaptureServer).not.toHaveBeenCalled();
  });
});

describe("the free onboarding parse (OB-REQ-006)", () => {
  it("is asked for with the flag on, and the event says when it was used", async () => {
    flag.on = true;
    db.queue("user_info", { data: { filled: false }, error: null });
    vi.mocked(resumeFromUpload).mockResolvedValue({ ok: true, resumeId: "r1", free: true });

    await uploadResumeAction(form({ file: pdf() }));
    await flushAfter();

    expect(vi.mocked(resumeFromUpload).mock.calls[0][3]).toEqual({ freeOnboardingParse: true });
    expect(eventCaptureServer).toHaveBeenCalledWith(
      expect.objectContaining({ properties: { surface: "form", free: true, prefilled_fields: 4 } }),
    );
  });

  it("isn't asked for with the flag off", async () => {
    await uploadResumeAction(form({ file: pdf() }));

    expect(vi.mocked(resumeFromUpload).mock.calls[0][3]).toEqual({});
  });
});
