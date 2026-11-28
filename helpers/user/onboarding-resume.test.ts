import { describe, expect, it } from "vitest";
import { createSupabaseMock } from "@/test/utils/supabase-mock";
import { checkOnboardingResume, INVALID_RESUME_ERROR } from "./onboarding-resume";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const RESUME_ID = "22222222-2222-4222-8222-222222222222";

const check = (data: unknown, error: Error | null = null) => {
  const mock = createSupabaseMock();
  mock.queue("resumes", { data, error });
  return { mock, result: checkOnboardingResume(mock.client, USER_ID, RESUME_ID) };
};

describe("checkOnboardingResume (OB-REQ-130)", () => {
  it("accepts the user's resume that was read", async () => {
    const { mock, result } = check({ parsing_failed: false, content: { sections: [] } });

    expect(await result).toEqual({ ok: true });
    const filters = mock.callsFor("resumes")[0].chain.filter((step) => step.method === "eq");
    expect(filters.map((step) => step.args)).toEqual([
      ["id", RESUME_ID],
      ["user_id", USER_ID],
    ]);
  });

  it.each([
    ["failed to parse", { parsing_failed: true, content: { sections: [] } }],
    ["has no content", { parsing_failed: false, content: null }],
  ])("refuses a resume that %s", async (_label, row) => {
    expect(await check(row).result).toEqual({ ok: false, error: INVALID_RESUME_ERROR });
  });

  it("refuses a resume that isn't the user's", async () => {
    expect(await check(null).result).toEqual({ ok: false, error: "Resume not found." });
  });

  it("throws database errors", async () => {
    await expect(check(null, new Error("db down")).result).rejects.toThrow("db down");
  });
});
