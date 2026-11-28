import { beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { contactChange, saveApplicantContact } from "./applicant-contact";

vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));

const USER_ID = "00000000-0000-4000-8000-000000000001";
const VERIFIED = "2026-11-01T00:00:00.000Z";

describe("contactChange (OB-REQ-016)", () => {
  it.each([[undefined], [{}], [{ phone: undefined }], [{ phone_country: "IN" }]])("keeps the number for %o", (input) => {
    expect(contactChange(input)).toBeUndefined();
  });

  it.each([[null], [""], ["  "]])("removes it for %j", (phone) => {
    expect(contactChange({ phone })).toEqual({ phone: null });
  });

  it("strips formatting and keeps a known country", () => {
    expect(contactChange({ phone: "+91 98765-43210", phone_country: "IN" })).toEqual({
      phone: "+919876543210",
      phone_country: "IN",
    });
  });

  it("leaves out a number without a country code, and an unknown country", () => {
    expect(contactChange({ phone: "9876543210" })).toBeUndefined();
    expect(contactChange({ phone: "+919876543210", phone_country: "ZZ" })).toEqual({ phone: "+919876543210" });
  });
});

describe("saveApplicantContact", () => {
  let service: SupabaseMock;
  const written = () =>
    service
      .callsFor("applicant_contacts")
      .flatMap((call) => call.chain)
      .find((step) => step.method === "upsert")?.args[0];
  const saved = () =>
    service.queue("applicant_contacts", {
      data: { phone: "+919876543210", phone_country: "IN", phone_verified_at: VERIFIED },
      error: null,
    });

  beforeEach(() => {
    service = createSupabaseMock();
    vi.mocked(createServiceRoleClient).mockReturnValue(service.client);
  });

  it("does nothing without a change", async () => {
    await saveApplicantContact(USER_ID, undefined);
    expect(service.calls).toEqual([]);
  });

  it("deletes the user's row when removed", async () => {
    await saveApplicantContact(USER_ID, { phone: null });
    expect(service.callsFor("applicant_contacts")[0].chain).toEqual([
      { method: "delete", args: [] },
      { method: "eq", args: ["user_id", USER_ID] },
    ]);
  });

  it("keeps the country and verification when the number is the same", async () => {
    saved();
    await saveApplicantContact(USER_ID, { phone: "+919876543210" });
    expect(written()).toMatchObject({ phone_country: "IN", phone_verified_at: VERIFIED });
  });

  it("clears verification when the number changes (OB-REQ-018)", async () => {
    saved();
    await saveApplicantContact(USER_ID, { phone: "+14155550100", phone_country: "US" });
    expect(written()).toMatchObject({ user_id: USER_ID, phone_country: "US", phone_verified_at: null });
  });

  it("throws database errors", async () => {
    service.queue("applicant_contacts", { data: null, error: new Error("down") });
    await expect(saveApplicantContact(USER_ID, { phone: "+14155550100" })).rejects.toThrow("down");
  });
});
