import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateText } from "ai";
import { createClient } from "@/lib/supabase/server";
import { buildRequest } from "@/test/utils/request";
import { createSupabaseMock } from "@/test/utils/supabase-mock";
import { POST } from "./route";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/helpers/ai/deduct-user-credits", () => ({ deductUserCreditsHelper: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));
vi.mock("ai", () => ({ generateText: vi.fn(), Output: { object: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(generateText).mockResolvedValue({
    output: { reranked_company_ids: [], filtered_out_company_ids: [] },
  } as never);
});

describe("POST /api/ai-search/companies", () => {
  // OB-REQ-013: onboarding no longer requires these two.
  it.each([
    ["never answered", null, null],
    ["left empty", [], ""],
  ])("says there's no preference when work style and company size were %s", async (_label, styles, size) => {
    const db = createSupabaseMock();
    db.queue("user_info", {
      data: { ai_credits: 100, work_style_preferences: styles, company_size_preference: size, resumes: [] },
      error: null,
    });
    vi.mocked(createClient).mockResolvedValue(db.client);

    await POST(buildRequest("/api/ai-search/companies", { method: "POST", body: { userId: "u1", companies: [] } }));

    const { prompt } = vi.mocked(generateText).mock.calls[0][0] as { prompt: string };
    expect(prompt).toContain("Work Style: No preference");
    expect(prompt).toContain("Company Size: No preference");
  });
});
