import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProfileTools } from "./profile";
import { execTool, toolContext, validateInput } from "@/test/utils/tools";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { getProfile } from "@/helpers/user/get-profile";
import { canonicalizeLocations } from "@/helpers/locations/aliases";
import { refreshProfileAfterChange } from "@/helpers/user/queue-profile-refresh";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { loadProfileUpdateOffer } from "@/helpers/user/profile-update-offers";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/user/get-profile", () => ({ getProfile: vi.fn() }));
vi.mock("@/helpers/user/profile-update-offers", () => ({ loadProfileUpdateOffer: vi.fn() }));
vi.mock("@/helpers/locations/aliases", () => ({ canonicalizeLocations: vi.fn() }));
vi.mock("@/helpers/user/queue-profile-refresh", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/user/queue-profile-refresh")>()),
  refreshProfileAfterChange: vi.fn(),
}));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({
  eventCaptureServerException: vi.fn(),
}));

let supabase: SupabaseMock;
let tools: ReturnType<typeof createProfileTools>;

beforeEach(() => {
  supabase = createSupabaseMock();
  tools = createProfileTools(toolContext(supabase.client));
  vi.mocked(canonicalizeLocations).mockImplementation(async (names) => names);
  vi.mocked(refreshProfileAfterChange).mockReset();
  vi.mocked(refreshProfileAfterChange).mockResolvedValue("queued");
  vi.mocked(loadProfileUpdateOffer).mockReset();
  vi.mocked(loadProfileUpdateOffer).mockResolvedValue(null);
});

const REFRESHING =
  "Refreshing. New matches appear on the jobs page in a few minutes, and the user gets an email.";

describe("getMyProfile tool", () => {
  it("returns the profile summary for the ctx user", async () => {
    vi.mocked(getProfile).mockResolvedValue({ user_id: "u1", ai_credits: 3 } as never);

    expect(await execTool(tools.getMyProfile, {})).toEqual({ user_id: "u1", ai_credits: 3 });
    expect(getProfile).toHaveBeenCalledWith(
      supabase.client,
      expect.objectContaining({ id: "u1", email: "ada@example.com" }),
    );
  });

  it("never throws", async () => {
    vi.mocked(getProfile).mockRejectedValue(new Error("db down"));

    expect(await execTool(tools.getMyProfile, {})).toEqual({
      error: "Something went wrong while running getMyProfile. Please try again.",
    });
  });
});

const OFFER = {
  offerId: "44444444-4444-4444-8444-444444444444",
  resumeId: "22222222-2222-4222-8222-222222222222",
  resumeName: "New CV",
  changes: [{ field: "full_name" as const, from: "Ada", to: "Ada King", ticked: false }],
};

describe("a pending profile update in getMyProfile (OB-REQ-111)", () => {
  beforeEach(() => {
    vi.mocked(getProfile).mockResolvedValue({ user_id: "u1" } as never);
    vi.mocked(loadProfileUpdateOffer).mockResolvedValue(OFFER);
  });

  it.each([
    ["agent", "reviewProfileUpdates"],
    ["mcp", "get_profile_update_offer"],
  ] as const)("is reported on %s without its values, and doesn't interrupt", async (surface, next) => {
    const own = createProfileTools(toolContext(supabase.client, { surface }));

    const result = await execTool(own.getMyProfile, {});

    expect(loadProfileUpdateOffer).toHaveBeenCalledWith(expect.objectContaining({ id: "u1" }));
    expect(result).toMatchObject({
      user_id: "u1",
      profileUpdate: { offerId: OFFER.offerId, fields: ["full_name"], message: expect.stringContaining(next) },
    });
    expect(JSON.stringify(result)).toContain("Only if");
    expect(JSON.stringify(result)).not.toContain("Ada King");
  });
});

describe("reviewProfileUpdates (OB-REQ-110)", () => {
  const forModel = async (output: unknown) => {
    const value = await tools.reviewProfileUpdates.toModelOutput!({ toolCallId: "c1", input: {}, output } as never);
    return (value as { value: string }).value;
  };

  it("runs in the browser, on an offer id", async () => {
    expect(tools.reviewProfileUpdates.execute).toBeUndefined();
    expect((await validateInput(tools.reviewProfileUpdates, { offerId: OFFER.offerId })).success).toBe(true);
    expect((await validateInput(tools.reviewProfileUpdates, { offerId: "nope" })).success).toBe(false);
  });

  it("tells the model only what was applied", async () => {
    const text = await forModel({ status: "applied", applied: ["top_skills", "phone"] });
    expect(text).toContain("Skills, Phone number");
    expect(text).toContain("Report only this");
  });

  it("says nothing changed when the profile was kept", async () => {
    expect(await forModel({ status: "kept", applied: [] })).toContain("Nothing on the profile changed");
  });

  it("claims nothing for a result it can't read", async () => {
    expect(await forModel(undefined)).toContain("don't say anything changed");
    expect(await forModel({ status: "applied" })).toContain("don't say anything changed");
  });
});

describe("updateMyPreferences tool", () => {
  it("maps fields to user_info columns and queues the embedding and matches refresh", async () => {
    supabase.queue("user_info", { data: [{ user_id: "u1" }], error: null });

    const result = await execTool(tools.updateMyPreferences, {
      desiredRoles: ["Backend Engineer"],
      preferredLocations: ["Remote"],
      minSalary: 100000,
      maxSalary: 150000,
      salaryCurrency: "USD",
      jobTypes: ["Fulltime"],
      visaSponsorshipRequired: true,
      topSkills: ["Go", "Postgres"],
      workStylePreferences: ["Remote", "Fast-paced"],
    });

    expect(supabase.callsFor("user_info")[0].chain).toEqual([
      {
        method: "update",
        args: [
          {
            desired_roles: ["Backend Engineer"],
            preferred_locations: ["Remote"],
            min_salary: 100000,
            max_salary: 150000,
            salary_currency: "USD",
            job_type: ["Fulltime"],
            visa_sponsorship_required: true,
            top_skills: ["Go", "Postgres"],
            work_style_preferences: ["Remote", "Fast-paced"],
          },
        ],
      },
      { method: "eq", args: ["user_id", "u1"] },
      { method: "select", args: ["user_id"] },
    ]);
    expect(result).toEqual({
      updated: [
        "desiredRoles",
        "preferredLocations",
        "minSalary",
        "maxSalary",
        "salaryCurrency",
        "jobTypes",
        "visaSponsorshipRequired",
        "topSkills",
        "workStylePreferences",
      ],
      preferredLocations: ["Remote"],
      matches: REFRESHING,
    });
    expect(refreshProfileAfterChange).toHaveBeenCalledWith("u1");
  });

  it("says the matches will be generated again when a run was already going", async () => {
    supabase.queue("user_info", { data: [{ user_id: "u1" }], error: null });
    vi.mocked(refreshProfileAfterChange).mockResolvedValue("deferred");

    expect(await execTool(tools.updateMyPreferences, { topSkills: ["Go"] })).toEqual({
      updated: ["topSkills"],
      matches: expect.stringContaining("generated again with this change"),
    });
  });

  it("says the matches weren't refreshed when nothing was queued", async () => {
    supabase.queue("user_info", { data: [{ user_id: "u1" }], error: null });
    vi.mocked(refreshProfileAfterChange).mockResolvedValue("not_refreshed");

    expect(await execTool(tools.updateMyPreferences, { topSkills: ["Go"] })).toEqual({
      updated: ["topSkills"],
      matches: expect.stringContaining("weren't refreshed"),
    });
  });

  it("saves canonical location names and reports them (REQ-023)", async () => {
    supabase.queue("user_info", { data: [{ user_id: "u1" }], error: null });
    vi.mocked(canonicalizeLocations).mockResolvedValue(["Bengaluru", "Remote"]);

    const result = await execTool(tools.updateMyPreferences, {
      preferredLocations: ["Bangalore", "Remote"],
    });

    expect(canonicalizeLocations).toHaveBeenCalledWith(["Bangalore", "Remote"]);
    expect(supabase.callsFor("user_info")[0].chain[0].args[0]).toEqual({
      preferred_locations: ["Bengaluru", "Remote"],
    });
    expect(result).toEqual({
      updated: ["preferredLocations"],
      preferredLocations: ["Bengaluru", "Remote"],
      matches: REFRESHING,
    });
  });

  it("only updates the given fields", async () => {
    supabase.queue("user_info", { data: [{ user_id: "u1" }], error: null });

    const result = await execTool(tools.updateMyPreferences, { desiredRoles: ["Backend Engineer"] });

    expect(supabase.callsFor("user_info")[0].chain[0].args[0]).toEqual({
      desired_roles: ["Backend Engineer"],
    });
    expect(result).toEqual({ updated: ["desiredRoles"], matches: REFRESHING });
    expect(canonicalizeLocations).not.toHaveBeenCalled();
  });

  it("returns an error when the user has no profile", async () => {
    supabase.queue("user_info", { data: [], error: null });

    expect(await execTool(tools.updateMyPreferences, { topSkills: ["Go"] })).toEqual({
      error: "Profile not found. Ask the user to complete onboarding at /get-started.",
    });
    expect(refreshProfileAfterChange).not.toHaveBeenCalled();
  });

  it.each([
    ["no fields", {}],
    ["min salary above max", { minSalary: 200, maxSalary: 100 }],
    ["an unknown currency", { salaryCurrency: "BTC" }],
    ["a currency symbol", { salaryCurrency: "₹" }],
    ["an unknown job type", { jobTypes: ["Parttime"] }],
    ["a userId", { userId: "someone-else", topSkills: ["Go"] }],
  ])("rejects %s", async (_label, input) => {
    expect((await validateInput(tools.updateMyPreferences, input)).success).toBe(false);
  });
});

describe("updateMyPreferences tool: phone (OB-REQ-017)", () => {
  const writes = (table: string) =>
    supabase
      .callsFor(table)
      .flatMap((call) => call.chain)
      .filter((step) => ["upsert", "update", "delete"].includes(step.method));

  beforeEach(() => {
    vi.mocked(createServiceRoleClient).mockReturnValue(supabase.client);
  });

  it("saves it apart from the profile, without refreshing matches", async () => {
    expect(await execTool(tools.updateMyPreferences, { phone: "+91 98765 43210", phoneCountry: "IN" })).toEqual({
      updated: ["phone"],
    });
    expect(writes("applicant_contacts")).toHaveLength(1);
    expect(JSON.stringify(writes("applicant_contacts"))).toContain("+919876543210");
    expect(supabase.callsFor("user_info")).toHaveLength(0);
    expect(refreshProfileAfterChange).not.toHaveBeenCalled();
  });

  it("removes it with an empty string", async () => {
    expect(await execTool(tools.updateMyPreferences, { phone: "" })).toEqual({ updated: ["phone"] });
    expect(writes("applicant_contacts")[0].method).toBe("delete");
  });

  it("changes nothing when the number can't be saved", async () => {
    expect(await execTool(tools.updateMyPreferences, { phone: "98765", minSalary: 5 })).toMatchObject({
      error: expect.any(String),
    });
    expect(supabase.callsFor("user_info")).toHaveLength(0);
    expect(supabase.callsFor("applicant_contacts")).toHaveLength(0);
  });

  it("never puts it on user_info", async () => {
    supabase.queue("user_info", { data: [{ user_id: "u1" }], error: null });

    await execTool(tools.updateMyPreferences, { phone: "+919876543210", topSkills: ["React"] });

    expect(JSON.stringify(writes("user_info"))).not.toContain("phone");
  });
});
