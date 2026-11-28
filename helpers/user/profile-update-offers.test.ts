// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveApplicantContact } from "@/helpers/user/applicant-contact";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { flushAfter } from "@/test/utils/after";
import { profileDraftFromResume } from "./onboarding-prefill";
import { refreshProfileAfterChange } from "./queue-profile-refresh";
import {
  applyProfileUpdates,
  dismissProfileUpdateOffer,
  loadProfileUpdateOffer,
  prepareProfileUpdateOffer,
  watchFormResumeSwitch,
} from "./profile-update-offers";
import { profileChanges, tickedSelection } from "./profile-updates";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("./onboarding-config", () => ({
  get PROFILE_UPDATE_OFFERS_ENABLED() {
    return flag.on;
  },
}));
vi.mock("./onboarding-prefill", () => ({ profileDraftFromResume: vi.fn() }));
vi.mock("./queue-profile-refresh", () => ({ refreshProfileAfterChange: vi.fn() }));
vi.mock("@/helpers/user/applicant-contact", async (original) => ({
  ...(await original<typeof import("@/helpers/user/applicant-contact")>()),
  saveApplicantContact: vi.fn(),
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: vi.fn() }));

const USER = { id: "00000000-0000-4000-8000-000000000001" };
const RESUME_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_ID = "33333333-3333-4333-8333-333333333333";
const OFFER_ID = "44444444-4444-4444-8444-444444444444";

const PROFILE = {
  filled: true,
  full_name: "Ada Lovelace",
  experience_years: 3,
  top_skills: ["React", "SQL"],
  linkedin_url: "https://linkedin.com/in/ada",
  github_url: null,
};
const EXTRACTED = {
  full_name: "Ada King",
  experience_years: 5,
  top_skills: ["react", "Go"],
  linkedin_url: "https://www.linkedin.com/in/ada/",
  github_url: "https://github.com/ada",
  phone: "+91 98765 43210",
  desired_roles: ["Staff Engineer"],
};
const RESUME = { id: RESUME_ID, name: "New CV", revision: 2, content: null, contact: null };
const offerRow = (overrides: Record<string, unknown> = {}) => ({
  id: OFFER_ID,
  resume_id: RESUME_ID,
  resume_revision: 2,
  extracted: EXTRACTED,
  status: "pending",
  ...overrides,
});

let db: SupabaseMock;

const profile = (userInfo: Record<string, unknown> | null = PROFILE, phone: string | null = null) => {
  db.queue("user_info", { data: userInfo, error: null });
  db.queue("applicant_contacts", { data: phone ? { phone } : null, error: null });
};
const resume = (data: unknown = RESUME) => db.queue("resumes", { data, error: null });
const offers = (data: unknown) => db.queue("profile_update_offers", { data, error: null });
const steps = (table: string, method: string) =>
  db
    .callsFor(table)
    .flatMap((call) => call.chain)
    .filter((step) => step.method === method)
    .map((step) => step.args[0]);
const events = async () => {
  await flushAfter();
  return vi.mocked(eventCaptureServer).mock.calls.map(([event]) => event);
};

beforeEach(async () => {
  await flushAfter();
  vi.clearAllMocks();
  flag.on = true;
  db = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(db.client);
  vi.mocked(profileDraftFromResume).mockResolvedValue({ fields: EXTRACTED, location: null });
  vi.mocked(refreshProfileAfterChange).mockResolvedValue("queued");
});

describe("profileChanges (OB-REQ-103)", () => {
  const changes = profileChanges(EXTRACTED, { ...PROFILE, phone: null });
  const of = (field: string) => changes.find((change) => change.field === field);

  it("offers only new skills, ticked, and never removes one", () => {
    expect(of("top_skills")).toEqual({ field: "top_skills", added: ["Go"], ticked: true });
  });

  it("ticks a value that fills a gap, and not one that replaces", () => {
    expect(of("github_url")).toMatchObject({ from: null, to: "https://github.com/ada", ticked: true });
    expect(of("phone")).toMatchObject({ from: null, to: "+919876543210", ticked: true });
    expect(of("experience_years")).toMatchObject({ from: 3, to: 5, ticked: false });
    expect(of("full_name")).toMatchObject({ from: "Ada Lovelace", to: "Ada King", ticked: false });
  });

  it("treats the same link or number written differently as no change", () => {
    expect(of("linkedin_url")).toBeUndefined();
    expect(profileChanges({ phone: "+91 98765-43210" }, { ...PROFILE, phone: "+919876543210" })).toEqual([]);
  });

  it("never offers preferences, a missing value or a number without a dial code", () => {
    expect(changes.map((change) => change.field)).not.toContain("desired_roles");
    expect(profileChanges({ phone: "98765 43210" }, { ...PROFILE, phone: null })).toEqual([]);
    expect(profileChanges({}, { ...PROFILE, phone: null })).toEqual([]);
  });

  it("stays within the profile's skill limit", () => {
    const full = { ...PROFILE, phone: null, top_skills: Array.from({ length: 49 }, (_, i) => `s${i}`) };
    expect(profileChanges({ top_skills: ["Go", "Rust"] }, full)).toEqual([
      { field: "top_skills", added: ["Go"], ticked: true },
    ]);
  });

  it("selects the ticked ones at first", () => {
    expect(tickedSelection(changes).fields).toEqual(["top_skills", "github_url", "phone"]);
  });
});

describe("prepareProfileUpdateOffer", () => {
  it("reads the resume once, stores it and reports the offer", async () => {
    profile();
    resume();
    offers(null);
    offers([offerRow()]);

    const offer = await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes");

    expect(offer).toMatchObject({ offerId: OFFER_ID, resumeId: RESUME_ID, resumeName: "New CV" });
    expect(steps("profile_update_offers", "upsert")).toEqual([
      { user_id: USER.id, resume_id: RESUME_ID, resume_revision: 2, extracted: EXTRACTED },
    ]);
    expect(await events()).toEqual([
      {
        event: "profile_update_offered",
        distinctId: USER.id,
        properties: { surface: "resumes", change_count: 5 },
      },
    ]);
  });

  it("makes no second model call for the same revision", async () => {
    profile();
    resume();
    offers(offerRow());

    expect(await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).toMatchObject({ offerId: OFFER_ID });

    expect(profileDraftFromResume).not.toHaveBeenCalled();
    expect(await events()).toEqual([]);
  });

  it.each(["applied", "dismissed"])("doesn't ask again once %s", async (status) => {
    profile();
    resume();
    offers(offerRow({ status }));

    expect(await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).toBeNull();
    expect(profileDraftFromResume).not.toHaveBeenCalled();
  });

  it("asks nothing when nothing differs", async () => {
    profile();
    resume();
    offers(offerRow({ extracted: { full_name: "ada lovelace", top_skills: ["SQL"] } }));

    expect(await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).toBeNull();
  });

  it("caches nothing from a reading that failed partway", async () => {
    vi.mocked(profileDraftFromResume).mockResolvedValue({ fields: {}, location: null, incomplete: true });
    profile();
    resume();
    offers(null);

    expect(await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).toBeNull();
    expect(steps("profile_update_offers", "upsert")).toEqual([]);
  });

  it("is only for someone onboarded", async () => {
    profile({ ...PROFILE, filled: false });

    expect(await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).toBeNull();
    expect(profileDraftFromResume).not.toHaveBeenCalled();
  });

  it("never throws", async () => {
    db.queue("user_info", { data: null, error: { message: "down" } });
    db.queue("applicant_contacts", { data: null, error: null });

    await expect(prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).resolves.toBeNull();
  });

  it("does nothing with the flag off", async () => {
    flag.on = false;

    expect(await prepareProfileUpdateOffer(USER, RESUME_ID, "resumes")).toBeNull();
    expect(await loadProfileUpdateOffer(USER)).toBeNull();
    expect(db.calls).toHaveLength(0);
  });
});

describe("loadProfileUpdateOffer", () => {
  it("works the differences out against the profile as it is now", async () => {
    profile({ ...PROFILE, top_skills: ["React", "Go"] }, "+919876543210");
    resume();
    offers(offerRow());

    const offer = await loadProfileUpdateOffer(USER);

    expect(offer?.changes.map((change) => change.field)).toEqual([
      "experience_years",
      "full_name",
      "github_url",
    ]);
  });

  it("looks only at the main resume's current revision", async () => {
    profile();
    resume();
    offers(null);

    expect(await loadProfileUpdateOffer(USER)).toBeNull();
    expect(db.callsFor("resumes")[0].chain).toContainEqual({ method: "eq", args: ["is_primary", true] });
    const chain = db.callsFor("profile_update_offers")[0].chain;
    expect(chain).toContainEqual({ method: "eq", args: ["resume_id", RESUME_ID] });
    expect(chain).toContainEqual({ method: "eq", args: ["resume_revision", 2] });
  });
});

describe("applyProfileUpdates (OB-REQ-107)", () => {
  const seed = ({ main = RESUME as unknown, row = offerRow(), claimed = true } = {}) => {
    offers(row);
    resume(main);
    profile();
    offers(claimed ? [{ id: OFFER_ID }] : []);
    db.queue("user_info", { data: [{ user_id: USER.id }], error: null });
  };

  it("writes the picked fields from the stored offer, keeping every skill", async () => {
    seed();

    const result = await applyProfileUpdates(
      USER,
      OFFER_ID,
      // Values the caller adds are ignored: only names are read.
      { fields: ["top_skills", "experience_years"], full_name: "Mallory" } as never,
      "resumes",
    );

    expect(result).toEqual({ ok: true, applied: ["top_skills", "experience_years"], refresh: "queued" });
    expect(steps("user_info", "update")).toEqual([
      { top_skills: ["React", "SQL", "Go"], experience_years: 5 },
    ]);
    expect(saveApplicantContact).not.toHaveBeenCalled();
    expect(refreshProfileAfterChange).toHaveBeenCalledWith(USER.id);
    expect((await events()).at(-1)).toMatchObject({
      event: "profile_update_applied",
      properties: { surface: "resumes", applied_count: 2, change_count: 5 },
    });
  });

  it("adds only the skills picked from those offered", async () => {
    seed({ row: offerRow({ extracted: { top_skills: ["Go", "Rust"] } }) });

    await applyProfileUpdates(USER, OFFER_ID, { fields: ["top_skills"], skills: ["rust", "COBOL"] }, "agent");

    expect(steps("user_info", "update")).toEqual([{ top_skills: ["React", "SQL", "Rust"] }]);
  });

  it("writes a phone number to applicant_contacts only", async () => {
    seed();

    const result = await applyProfileUpdates(USER, OFFER_ID, { fields: ["phone"] }, "resumes");

    expect(result).toMatchObject({ ok: true, applied: ["phone"] });
    expect(saveApplicantContact).toHaveBeenCalledWith(USER.id, { phone: "+919876543210", phone_country: "IN" });
    expect(steps("user_info", "update")).toEqual([]);
    expect(refreshProfileAfterChange).not.toHaveBeenCalled();
  });

  it.each([
    ["another resume is the main one", { ...RESUME, id: OTHER_ID }],
    ["the file was replaced since", { ...RESUME, revision: 3 }],
  ])("is refused when %s", async (_label, main) => {
    seed({ main });

    expect(await applyProfileUpdates(USER, OFFER_ID, { fields: ["phone"] }, "resumes")).toMatchObject({
      ok: false,
    });
    expect(steps("profile_update_offers", "update")).toEqual([]);
  });

  it.each([
    ["already answered", { row: offerRow({ status: "applied" }) }],
    ["answered while this ran", { claimed: false }],
  ])("writes nothing when %s", async (_label, options) => {
    seed(options);

    expect(await applyProfileUpdates(USER, OFFER_ID, { fields: ["top_skills"] }, "resumes")).toMatchObject({
      ok: false,
    });
    expect(steps("user_info", "update")).toEqual([]);
  });

  it("reads only the user's own offer", async () => {
    offers(null);

    expect(await applyProfileUpdates(USER, OFFER_ID, { fields: ["top_skills"] }, "mcp")).toMatchObject({
      ok: false,
    });
    expect(db.callsFor("profile_update_offers")[0].chain).toContainEqual({
      method: "eq",
      args: ["user_id", USER.id],
    });
  });

  it("puts the question back when the write fails", async () => {
    offers(offerRow());
    resume();
    profile();
    offers([{ id: OFFER_ID }]);
    db.queue("user_info", { data: null, error: { message: "down" } });

    expect(await applyProfileUpdates(USER, OFFER_ID, { fields: ["top_skills"] }, "resumes")).toMatchObject({
      ok: false,
    });
    expect(steps("profile_update_offers", "update").at(-1)).toMatchObject({ status: "pending" });
  });
});

describe("dismissProfileUpdateOffer", () => {
  it("keeps the profile and records the answer once", async () => {
    offers([{ id: OFFER_ID }]);

    expect(await dismissProfileUpdateOffer(USER, OFFER_ID, "resumes")).toEqual({ ok: true });

    expect(steps("profile_update_offers", "update")).toEqual([expect.objectContaining({ status: "dismissed" })]);
    const chain = db.callsFor("profile_update_offers")[0].chain;
    expect(chain).toContainEqual({ method: "eq", args: ["user_id", USER.id] });
    expect(chain).toContainEqual({ method: "eq", args: ["status", "pending"] });
    expect(await events()).toEqual([
      { event: "profile_update_dismissed", distinctId: USER.id, properties: { surface: "resumes" } },
    ]);
  });
});

describe("watchFormResumeSwitch (OB-REQ-109)", () => {
  it("is nothing when the main resume stays", async () => {
    profile();
    resume();

    expect(await watchFormResumeSwitch(USER, RESUME_ID)).toBeNull();
  });

  it("takes the submit as the answer to what the form showed", async () => {
    profile();
    resume({ ...RESUME, id: OTHER_ID });
    resume();
    offers(offerRow());

    const settle = await watchFormResumeSwitch(USER, RESUME_ID);

    // After the save: the skills were taken, the rest weren't.
    offers(offerRow());
    profile({ ...PROFILE, top_skills: ["React", "SQL", "Go"] });
    await settle!();

    expect(steps("profile_update_offers", "update")).toEqual([expect.objectContaining({ status: "applied" })]);
    expect(profileDraftFromResume).not.toHaveBeenCalled();
  });
});
