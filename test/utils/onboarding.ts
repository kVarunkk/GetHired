import type { RecordedCall, SupabaseMock } from "./supabase-mock";

export const ONBOARDING_USER = { id: "00000000-0000-4000-8000-000000000001" };
export const NOW = new Date("2026-11-28T10:00:00.000Z");
export const RESUME = { id: "22222222-2222-4222-8222-222222222222", name: "CV", is_primary: true };

/** A new applicant's `user_info`: only the currency column has a value. */
export const NEW_USER_INFO = { filled: false, salary_currency: "USD" };

export const onboardingRow = (overrides: Record<string, unknown> = {}) => ({
  draft: {},
  suggested: [],
  resume_id: null,
  bonus_eligible: true,
  bonus_granted_at: null,
  completed_at: null,
  free_parses_used: 0,
  updated_at: "2026-11-27T10:00:00.000Z",
  ...overrides,
});

export type OnboardingSeed = {
  userInfo?: Record<string, unknown> | null;
  row?: ReturnType<typeof onboardingRow> | null;
  contact?: Record<string, unknown> | null;
  resumes?: Record<string, unknown>[];
};

/** Queues one read of everything onboarding state is built from. */
export function queueOnboardingRead(
  mock: SupabaseMock,
  { userInfo = NEW_USER_INFO, row = null, contact = null, resumes = [] }: OnboardingSeed = {},
) {
  mock.queue("user_info", { data: userInfo, error: null });
  mock.queue("applicant_onboarding", { data: row, error: null });
  mock.queue("applicant_contacts", { data: contact, error: null });
  mock.queue("resumes", { data: resumes, error: null });
}

/** Queues the result of one write: refused means another save got there first. */
export const queueOnboardingWrite = (mock: SupabaseMock, applied = true) =>
  mock.queue("applicant_onboarding", { data: applied ? [{ user_id: ONBOARDING_USER.id }] : [], error: null });

const WRITES = ["update", "upsert"];

/** Every row written to `applicant_onboarding`, in order. */
export const onboardingWrites = (mock: SupabaseMock) =>
  mock
    .callsFor("applicant_onboarding")
    .flatMap((call: RecordedCall) => call.chain)
    .filter((step) => WRITES.includes(step.method))
    .map(
      (step) =>
        step.args[0] as { draft: Record<string, unknown>; suggested: string[]; resume_id?: string; user_id?: string },
    );
