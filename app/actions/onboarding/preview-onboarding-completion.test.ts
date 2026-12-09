import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { onboardingRow } from "@/test/utils/onboarding";
import { previewOnboardingCompletionAction } from "./preview-onboarding-completion";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/supabase/get-user-from-request", () => ({ getUserFromRequest: mocks.getUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

let supabase: SupabaseMock;
beforeEach(() => {
  supabase = createSupabaseMock();
  mocks.createClient.mockResolvedValue(supabase.client);
  mocks.getUser.mockResolvedValue({ id: "user-1" });
});

const queueRow = (row: unknown) => supabase.queue("applicant_onboarding", { data: row, error: null });

describe("previewOnboardingCompletionAction", () => {
  it("returns the saved values the call doesn't hold, but no unconfirmed ones", async () => {
    queueRow(
      onboardingRow({
        draft: { full_name: "Old", career_goals_short_term: "Lead a team", linkedin_url: "https://x.y", industry_preferences: [] },
        suggested: ["linkedin_url"],
      }),
    );

    await expect(previewOnboardingCompletionAction({ fullName: "Ada" })).resolves.toEqual({
      ok: true,
      saved: { careerGoalsShortTerm: "Lead a team" },
    });
  });

  it("reads nothing when signed out", async () => {
    mocks.getUser.mockResolvedValue(null);

    await expect(previewOnboardingCompletionAction({})).resolves.toEqual({ ok: false });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
