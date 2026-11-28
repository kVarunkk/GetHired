// @vitest-environment node
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prepareProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import { refreshProfileAfterChange } from "@/helpers/user/queue-profile-refresh";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { setPrimaryResume } from "./set-primary-resume";

vi.mock("@/helpers/user/profile-update-offers", () => ({ prepareProfileUpdateOffer: vi.fn() }));
vi.mock("@/helpers/user/queue-profile-refresh", () => ({ refreshProfileAfterChange: vi.fn() }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({ eventCaptureServerException: vi.fn() }));

const USER = { id: "00000000-0000-4000-8000-000000000001" };
const RESUME_ID = "22222222-2222-4222-8222-222222222222";
const OFFER = { offerId: "o1", resumeId: RESUME_ID, resumeName: "CV", changes: [] };

let db: SupabaseMock;
const outcome = (data: unknown) => db.queueRpc("set_primary_resume", { data, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  db = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(db.client);
  vi.mocked(refreshProfileAfterChange).mockResolvedValue("queued");
  vi.mocked(prepareProfileUpdateOffer).mockResolvedValue(OFFER);
});

describe("setPrimaryResume and the profile question (OBT-072, OB-REQ-100/101)", () => {
  it.each(["agent", "mcp"] as const)("returns what there is to ask for %s, after the change", async (askAs) => {
    outcome({ ok: true, changed: true });

    expect(await setPrimaryResume(USER, RESUME_ID, { askAs })).toEqual({
      success: true,
      refresh: "queued",
      profileUpdate: OFFER,
    });
    expect(prepareProfileUpdateOffer).toHaveBeenCalledWith(USER, RESUME_ID, askAs);
  });

  it("leaves a page's question to its dialog", async () => {
    outcome({ ok: true, changed: true });

    await setPrimaryResume(USER, RESUME_ID);

    expect(prepareProfileUpdateOffer).not.toHaveBeenCalled();
  });

  it.each([
    ["it was already the main one", { ok: true, changed: false }],
    ["the change was refused", { ok: false, reason: "resume_not_found" }],
  ])("asks nothing when %s", async (_label, data) => {
    outcome(data);

    await setPrimaryResume(USER, RESUME_ID, { askAs: "agent" });

    expect(prepareProfileUpdateOffer).not.toHaveBeenCalled();
  });

  it("keeps the change when there's nothing to ask, or preparing it failed", async () => {
    outcome({ ok: true, changed: true });
    vi.mocked(prepareProfileUpdateOffer).mockResolvedValue(null);

    expect(await setPrimaryResume(USER, RESUME_ID, { askAs: "agent" })).toEqual({
      success: true,
      refresh: "queued",
    });
  });

  it("isn't asked on text edits", () => {
    for (const file of [
      "helpers/resumes/save-resume.ts",
      "helpers/resumes/update-resume.ts",
      "helpers/resume-review/apply-suggestions.ts",
      "components/resume/ResumeEditor.tsx",
    ]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/profile-?update/i);
    }
  });
});
