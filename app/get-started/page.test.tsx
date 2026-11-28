import { beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingForm } from "@/components/OnboardingComponent";
import OnboardingFlow from "@/components/OnboardingComponent/OnboardingFlow";
import { loadOnboardingState } from "@/helpers/user/onboarding-draft";
import { captureOnboardingEvent } from "@/helpers/user/onboarding-events";
import { createClient } from "@/lib/supabase/server";
import { flushAfter } from "@/test/utils/after";
import { mockUser } from "@/test/utils/auth";
import { createSupabaseMock } from "@/test/utils/supabase-mock";
import GetStartedPage from "./page";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/components/OnboardingComponent", () => ({ OnboardingForm: vi.fn(() => null) }));
const flag = vi.hoisted(() => ({ on: false }));
vi.mock("@/helpers/user/onboarding-config", () => ({
  get ONBOARDING_V2_ENABLED() {
    return flag.on;
  },
  bonusOffered: (eligible: boolean) => flag.on && eligible,
}));
vi.mock("@/helpers/user/onboarding-draft", () => ({ loadOnboardingState: vi.fn(async () => ({ saved: true })) }));
vi.mock("@/components/OnboardingComponent/OnboardingFlow", () => ({ default: vi.fn(() => null) }));
vi.mock("@/components/CompanyOnboardingForm", () => ({ default: () => null }));
vi.mock("@/helpers/companies/get-my-company", () => ({ getMyCompany: vi.fn(async () => null) }));
vi.mock("@/helpers/candidates/claim-prefill", () => ({ loadClaimPrefill: vi.fn(async () => null) }));
vi.mock("@/helpers/user/onboarding-events", () => ({ captureOnboardingEvent: vi.fn() }));

const applicant = (metadata: Record<string, unknown> = {}) => {
  const user = mockUser({ id: "u1", onboardingComplete: false });
  return { ...user, app_metadata: { ...user.app_metadata, ...metadata } };
};

async function open(user: ReturnType<typeof applicant> | null, params: Record<string, string> = {}) {
  vi.mocked(createClient).mockResolvedValue(createSupabaseMock({ user: user as never }).client);
  const page = await GetStartedPage({ searchParams: Promise.resolve(params) });
  await flushAfter();
  return page;
}

/** The props the page gave the applicant form. */
const formProps = (page: Awaited<ReturnType<typeof open>>) => {
  const child = (page.props as { children: { type: unknown; props: { returnTo?: string | null } } }).children;
  expect(child.type).toBe(OnboardingForm);
  return child.props;
};

beforeEach(async () => {
  flag.on = false;
  await flushAfter();
  vi.clearAllMocks();
});

describe("/get-started: onboarding_started (OB-REQ-090)", () => {
  it("is captured for an applicant who isn't onboarded", async () => {
    await open(applicant());
    expect(captureOnboardingEvent).toHaveBeenCalledWith("onboarding_started", "u1", { surface: "form" });
  });

  it.each([
    ["an onboarded applicant", applicant({ onboarding_complete: true }), {}],
    ["company onboarding", applicant({ type: "company" }), { company: "true" }],
    ["a signed-out visitor", null, {}],
  ])("isn't captured for %s", async (_label, user, params) => {
    await open(user, params as Record<string, string>);
    expect(captureOnboardingEvent).not.toHaveBeenCalled();
  });
});

describe("/get-started: returnTo (OB-REQ-080)", () => {
  it.each(["/jobs/j1", "/careers/acme/jobs/j1/apply", "/jobs?createAlert=daily"])("keeps %s", async (returnTo) => {
    expect(formProps(await open(applicant(), { returnTo })).returnTo).toBe(returnTo);
  });

  it.each(["//evil.com", "/settings", "https://evil.com/jobs/j1"])("drops %s", async (returnTo) => {
    expect(formProps(await open(applicant(), { returnTo })).returnTo).toBeNull();
  });
});

describe("/get-started with saved progress on (OB-REQ-032)", () => {
  const flowOf = (page: Awaited<ReturnType<typeof open>>) =>
    (page.props as { children: { type: unknown; props: Record<string, unknown> } }).children;

  beforeEach(() => {
    flag.on = true;
  });

  it("gives the new form the user's saved progress, and leaves the start to the first save", async () => {
    const child = flowOf(await open(applicant(), { returnTo: "/jobs/j1" }));

    expect(child.type).toBe(OnboardingFlow);
    expect(child.props).toMatchObject({ initial: { saved: true }, onboarded: false, returnTo: "/jobs/j1" });
    expect(loadOnboardingState).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1" }));
    expect(captureOnboardingEvent).not.toHaveBeenCalled();
  });

  it("opens an onboarded applicant in edit mode", async () => {
    expect(flowOf(await open(applicant({ onboarding_complete: true }))).props.onboarded).toBe(true);
  });

  it("loads nothing for company onboarding", async () => {
    await open(applicant({ type: "company" }), { company: "true" });
    expect(loadOnboardingState).not.toHaveBeenCalled();
  });
});
