import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { mutate } from "swr";
import { submitOnboardingAction } from "@/app/actions/submit-onboarding";
import { createClient } from "@/lib/supabase/client";
import { createSupabaseMock } from "@/test/utils/supabase-mock";
import { PROFILE_API_KEY } from "@/utils/utils";
import { OnboardingForm, type StepProps } from "./OnboardingComponent";

const push = vi.hoisted(() => vi.fn());
/** Every step stands in for a dump of the form's state, so a test can walk straight to submit. */
const stepStub = vi.hoisted(
  () =>
    function StepStub({ formData }: StepProps) {
      return <pre data-testid="form">{JSON.stringify(formData)}</pre>;
    },
);

vi.mock("./onboarding-steps/Step1", () => ({ Step1JobRole: stepStub }));
vi.mock("./onboarding-steps/Step2", () => ({ Step2LocationSalary: stepStub }));
vi.mock("./onboarding-steps/Step3", () => ({ Step3SkillsExperience: stepStub }));
vi.mock("./onboarding-steps/Step4", () => ({ Step4VisaWorkStyle: stepStub }));
vi.mock("./onboarding-steps/Step5", () => ({ Step5CareerGoals: stepStub }));
vi.mock("./onboarding-steps/Step6", () => ({ Step6ResumeUpload: stepStub }));
vi.mock("./onboarding-steps/Step7", () => ({ Step7ReviewSubmit: stepStub }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("@/app/actions/submit-onboarding", () => ({ submitOnboardingAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("react-transition-progress", () => ({ useProgress: () => () => {} }));
vi.mock("swr", () => ({ mutate: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: { loading: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const USER = { id: "u1", email: "ada@example.com", app_metadata: { onboarding_complete: true } };

const PROFILE = {
  full_name: "Ada Lovelace",
  desired_roles: ["Frontend Engineer"],
  job_type: ["Fulltime"],
  salary_currency: "INR",
  min_salary: 0,
  max_salary: 0,
  preferred_locations: ["Bengaluru"],
  experience_years: 0,
  top_skills: ["React"],
  work_style_preferences: ["Remote"],
  company_size_preference: "Any",
  career_goals_short_term: "Ship a design system",
  career_goals_long_term: "Lead a team",
  resumes: [{ id: "r1", content: {}, is_primary: true }],
};

const formState = () => JSON.parse(screen.getByTestId("form").textContent!);

async function show(returnTo?: string) {
  const supabase = createSupabaseMock({ user: USER });
  supabase.queue("user_info", { data: PROFILE, error: null });
  vi.mocked(createClient).mockReturnValue(supabase.client as never);
  render(<OnboardingForm returnTo={returnTo} />);
  await waitFor(() => expect(formState().full_name).toBe("Ada Lovelace"));
}

/** Presses the main button until the form submits. */
async function submit() {
  for (let step = 0; step < 7; step++) {
    fireEvent.click(screen.getByRole("button", { name: /Next|Submit|Finish|Complete|Save/ }));
  }
  await waitFor(() => expect(submitOnboardingAction).toHaveBeenCalledTimes(1));
  return JSON.parse(vi.mocked(submitOnboardingAction).mock.calls[0][0].get("profileData") as string);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(submitOnboardingAction).mockResolvedValue({ success: true, creditsAwarded: 0 });
});

describe("OnboardingForm, editing a saved profile (OB-REQ-046)", () => {
  it("loads a saved 0 as 0, not blank", async () => {
    await show();
    expect(formState()).toMatchObject({ experience_years: 0, min_salary: 0, max_salary: 0 });
  });

  it("keeps the short-term goal through a resubmit", async () => {
    await show();
    expect(await submit()).toMatchObject({
      career_goals_short_term: "Ship a design system",
      career_goals_long_term: "Lead a team",
      experience_years: 0,
      min_salary: 0,
    });
  });
});

describe("OnboardingForm, after saving (OB-REQ-080)", () => {
  it("refreshes the cached profile before returning to the job", async () => {
    await show("/jobs/j1");
    await submit();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/jobs/j1"));
    expect(mutate).toHaveBeenCalledWith(PROFILE_API_KEY);
    expect(vi.mocked(mutate).mock.invocationCallOrder[0]).toBeLessThan(push.mock.invocationCallOrder[0]);
  });
});
