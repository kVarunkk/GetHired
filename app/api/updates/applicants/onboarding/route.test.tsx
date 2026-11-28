// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { sendEmail, sendEmailForStatusUpdate } from "@/utils/email";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { flushAfter } from "@/test/utils/after";
import { reminderDue } from "@/helpers/user/onboarding-reminder";
import {
  signReminderUnsubscribeToken,
  verifyReminderUnsubscribeToken,
} from "@/helpers/user/reminder-unsubscribe-token";
import { unsubscribeFromReminders } from "@/helpers/user/reminder-unsubscribe";
import { signAlertPauseToken } from "@/helpers/job-alerts/pause-token";
import { signUnsubscribeToken } from "@/helpers/candidates/unsubscribe-token";
import { GET } from "./route";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("@/helpers/user/onboarding-config", () => ({
  ONBOARDING_BONUS_CREDITS: 5,
  bonusOffered: (eligible: boolean) => flag.on && eligible,
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/utils/email", () => ({ sendEmail: vi.fn(), sendEmailForStatusUpdate: vi.fn() }));
vi.mock("@/utils/formatters", () => ({
  INTERNAL_API_SECRET: "test-secret",
  deploymentUrl: () => "https://example.test",
}));

const NOW = new Date("2026-11-28T08:00:00.000Z");
const USER_ID = "00000000-0000-4000-8000-000000000001";
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

let db: SupabaseMock;

const user = (overrides: Record<string, unknown> = {}) => ({
  user_id: USER_ID,
  email: "ada@example.com",
  created_at: daysAgo(2),
  filled: false,
  salary_currency: "USD",
  ...overrides,
});
const row = (overrides: Record<string, unknown> = {}) => ({
  user_id: USER_ID,
  draft: {},
  suggested: [],
  bonus_eligible: true,
  bonus_granted_at: null,
  completed_at: null,
  reminders_sent: 0,
  last_reminder_at: null,
  ...overrides,
});

function seed({
  users = [user()],
  rows = [] as ReturnType<typeof row>[],
  resumes = [] as { user_id: string }[],
  claimed = true,
} = {}) {
  db.queue("user_info", { data: users, error: null });
  db.queue("applicant_onboarding", { data: rows, error: null });
  db.queue("resumes", { data: resumes, error: null });
  // The claim: creating a missing row, then moving the count on.
  db.queue("applicant_onboarding", { data: null, error: null });
  db.queue("applicant_onboarding", { data: claimed ? [{ user_id: USER_ID }] : [], error: null });
}

const run = async () => {
  const response = await GET();
  await flushAfter();
  return response;
};
const sent = () => vi.mocked(sendEmail).mock.calls.map((call) => call[0]);
const updates = () =>
  db
    .callsFor("applicant_onboarding")
    .flatMap((call) => call.chain)
    .filter((step) => step.method === "update")
    .map((step) => step.args[0]);

beforeEach(async () => {
  await flushAfter();
  vi.clearAllMocks();
  flag.on = true;
  db = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(db.client);
  vi.mocked(headers).mockResolvedValue(new Headers({ "x-internal-secret": "test-secret" }) as never);
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("reminderDue (OB-REQ-084)", () => {
  it.each([
    ["too new", 0.5, 0, null, false],
    ["a day old", 1, 0, null, true],
    ["older than two weeks", 15, 0, null, false],
    ["waiting for day 5", 4, 1, 3, false],
    ["at day 5", 5, 1, 4, true],
    ["just reminded, though past day 5", 10, 1, 1, false],
    ["already reminded twice", 8, 2, 4, false],
  ])("%s", (_label, age, count, last, due) => {
    expect(
      reminderDue({
        createdAt: daysAgo(age),
        sent: count,
        lastSentAt: last === null ? null : daysAgo(last),
        now: NOW,
      }),
    ).toBe(due);
  });
});

describe("GET /api/updates/applicants/onboarding", () => {
  it("rejects a bad secret", async () => {
    vi.mocked(headers).mockResolvedValue(new Headers() as never);
    expect((await run()).status).toBe(401);
    expect(db.calls).toHaveLength(0);
  });

  it("asks only for unfilled, subscribed accounts between 1 and 14 days old", async () => {
    db.queue("user_info", { data: [], error: null });
    await run();

    const chain = db.callsFor("user_info")[0].chain;
    expect(chain).toContainEqual({ method: "eq", args: ["filled", false] });
    expect(chain).toContainEqual({ method: "eq", args: ["is_promotion_active", true] });
    expect(chain).toContainEqual({ method: "gte", args: ["created_at", daysAgo(14)] });
    expect(chain).toContainEqual({ method: "lte", args: ["created_at", daysAgo(1)] });
  });

  it("names the next step and the bonus, with a way out", async () => {
    seed();
    await run();

    expect(sent()).toHaveLength(1);
    const [email] = sent();
    expect(email.subject).toBe("Add your resume to finish your GetHired profile");
    expect(email.textContent).toContain("add your resume");
    expect(email.textContent).toContain("5 AI credits");
    expect(email.htmlContent).toContain("/unsubscribe/onboarding/");
    expect(email.headers).toEqual({
      "List-Unsubscribe": `<https://example.test/api/onboarding-reminders/unsubscribe/${signReminderUnsubscribeToken(USER_ID)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(updates()[0]).toEqual({ reminders_sent: 1, last_reminder_at: NOW.toISOString() });
  });

  it("moves on once the resume is in, and promises nothing to someone ineligible", async () => {
    seed({ rows: [row({ bonus_eligible: false })], resumes: [{ user_id: USER_ID }] });
    await run();

    const [email] = sent();
    expect(email.subject).toBe("Finish your GetHired profile");
    expect(email.textContent).toContain("confirm your details");
    expect(email.textContent).not.toContain("credits");
  });

  it.each([
    ["both were sent", { reminders_sent: 2 }],
    ["onboarding was completed before", { completed_at: daysAgo(1) }],
  ])("sends nothing when %s", async (_label, overrides) => {
    seed({ rows: [row(overrides)] });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sends nothing when another run claimed the reminder", async () => {
    seed({ claimed: false });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("gives the claim back when the send fails, and doesn't list addresses in the report", async () => {
    seed();
    db.queue("applicant_onboarding", { data: null, error: null });
    vi.mocked(sendEmail).mockRejectedValue(new Error("down"));

    await run();

    expect(updates().at(-1)).toEqual({ reminders_sent: 0, last_reminder_at: null });
    const report = vi.mocked(sendEmailForStatusUpdate).mock.calls[0][0];
    expect(report).toContain("Failed Sends: 1");
    expect(report).not.toContain("ada@example.com");
  });
});

describe("the reminder's unsubscribe token", () => {
  it("names its user", () => {
    expect(verifyReminderUnsubscribeToken(signReminderUnsubscribeToken(USER_ID))).toBe(USER_ID);
  });

  it.each([
    ["a job alert token", () => signAlertPauseToken(USER_ID)],
    ["a candidate token", () => signUnsubscribeToken(USER_ID)],
    ["a tampered token", () => `${signReminderUnsubscribeToken(USER_ID)}x`],
    ["nonsense", () => "abc.def"],
  ])("refuses %s, changing nothing", async (_label, token) => {
    expect(await unsubscribeFromReminders(token())).toEqual({ ok: false });
    expect(db.calls).toHaveLength(0);
  });

  it("turns off that user's product emails and nothing else", async () => {
    db.queue("user_info", { data: [{ user_id: USER_ID }], error: null });

    expect(await unsubscribeFromReminders(signReminderUnsubscribeToken(USER_ID))).toEqual({ ok: true });

    const chain = db.callsFor("user_info")[0].chain;
    expect(chain).toContainEqual({ method: "update", args: [{ is_promotion_active: false }] });
    expect(chain).toContainEqual({ method: "eq", args: ["user_id", USER_ID] });
  });
});
