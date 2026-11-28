import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import toast from "react-hot-toast";
import { checkOnboardingResumeAction } from "@/app/actions/onboarding/check-onboarding-resume";
import { chooseOnboardingResumeAction } from "@/app/actions/onboarding/choose-onboarding-resume";
import { uploadResumeAction } from "@/app/actions/upload-resume-file";
import { previewProfileUpdateAction } from "@/app/actions/onboarding/preview-profile-update";
import { saveOnboardingDraftAction } from "@/app/actions/onboarding/save-onboarding-draft";
import { submitOnboardingAction } from "@/app/actions/submit-onboarding";
import type { OnboardingState } from "@/helpers/user/onboarding-draft";
import type { FieldStepProps } from "../onboarding-steps/FieldLabel";
import type { ResumeSelection } from "../onboarding-steps/Step6";
import OnboardingFlow, { AUTOSAVE_DELAY_MS } from "./OnboardingFlow";

const push = vi.hoisted(() => vi.fn());
/** What the stubbed steps were last given. */
const given = vi.hoisted(
  () => ({}) as { fields?: unknown; resume?: unknown; setResume?: unknown; deferUpload?: boolean },
);

vi.mock("@/app/actions/onboarding/preview-profile-update", () => ({ previewProfileUpdateAction: vi.fn() }));
vi.mock("@/helpers/user/onboarding-config", async (original) => ({
  ...(await original<typeof import("@/helpers/user/onboarding-config")>()),
  PROFILE_UPDATE_OFFERS_ENABLED: true,
}));
vi.mock("../onboarding-steps/DetailsStep", () => ({
  DetailsStep: (props: object) => {
    given.fields = props;
    return <div>details step</div>;
  },
}));
vi.mock("../onboarding-steps/PreferencesStep", () => ({
  PreferencesStep: (props: object) => {
    given.fields = props;
    return <div>preferences step</div>;
  },
}));
vi.mock("../onboarding-steps/Step6", async (original) => ({
  ...(await original<typeof import("../onboarding-steps/Step6")>()),
  Step6ResumeUpload: (props: { formData: unknown; setFormData: unknown; deferUpload?: boolean }) => {
    given.resume = props.formData;
    given.setResume = props.setFormData;
    given.deferUpload = props.deferUpload;
    return <div>resume step</div>;
  },
}));
vi.mock("@/app/actions/upload-resume-file", () => ({ uploadResumeAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/check-onboarding-resume", () => ({ checkOnboardingResumeAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/save-onboarding-draft", () => ({ saveOnboardingDraftAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/choose-onboarding-resume", () => ({ chooseOnboardingResumeAction: vi.fn() }));
vi.mock("@/app/actions/submit-onboarding", () => ({ submitOnboardingAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("react-transition-progress", () => ({ useProgress: () => () => {} }));
vi.mock("swr", () => ({ default: vi.fn(), mutate: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: { loading: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const COMPLETE = {
  full_name: "Ada Lovelace",
  desired_roles: ["Engineer"],
  experience_years: 0,
  top_skills: ["React"],
  preferred_locations: ["Bengaluru"],
  job_type: ["Fulltime"],
  salary_currency: "INR",
  min_salary: 0,
};

function saved(
  overrides: Partial<OnboardingState> = {},
  step: OnboardingState["progress"]["step"] = "details",
): OnboardingState {
  return {
    values: COMPLETE,
    draft: {},
    suggested: [],
    resumeLocation: null,
    resume: { id: "r1", name: "cv.pdf" },
    progress: { resume: true, details: false, done: false, missing: [], step },
    bonusEligible: true,
    freeParseAvailable: true,
    ...overrides,
  };
}

const CLAIM = {
  token: "t".repeat(43),
  companyName: "Acme",
  fields: {
    full_name: "",
    desired_roles: [],
    preferred_locations: [],
    experience_years: null,
    top_skills: [],
    linkedin_url: null,
    github_url: null,
  },
  resume: { name: "acme-cv.pdf" },
};

const show = (props: Partial<ComponentProps<typeof OnboardingFlow>> = {}) =>
  render(<OnboardingFlow initial={saved()} onboarded={false} {...props} />);

const fields = () => given.fields as FieldStepProps;
const change = (changes: Parameters<FieldStepProps["onChange"]>[0]) => act(() => fields().onChange(changes));
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const wait = (ms = AUTOSAVE_DELAY_MS) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const saves = () => vi.mocked(saveOnboardingDraftAction).mock.calls;
const submitted = () => vi.mocked(submitOnboardingAction).mock.calls[0][0];
const pickResume = (changes: Partial<ResumeSelection>) =>
  act(() => (given.setResume as (update: object) => void)({ ...(given.resume as object), ...changes }));
const pickFile = (name = "new.pdf") =>
  pickResume({ resume_file: new File([new Uint8Array(4)], name), resume_id: null });
const SAVE_OK = { ok: true as const, draft: {}, suggested: [], errors: {}, progress: saved().progress };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.mocked(saveOnboardingDraftAction).mockResolvedValue(SAVE_OK);
  vi.mocked(submitOnboardingAction).mockResolvedValue({ success: true, creditsAwarded: 0 });
  vi.mocked(uploadResumeAction).mockResolvedValue({ success: true, resumeId: "uploaded" });
  vi.mocked(checkOnboardingResumeAction).mockResolvedValue({ ok: true });
});
afterEach(() => vi.useRealTimers());

describe("reopening (OB-REQ-042)", () => {
  it("starts at the first incomplete step with the resume's values marked", () => {
    show({ initial: saved({ values: { top_skills: ["Go"], experience_years: 0 }, suggested: ["top_skills"] }) });

    expect(screen.getByText("details step")).toBeInTheDocument();
    expect(fields().values).toMatchObject({ top_skills: ["Go"], experience_years: 0 });
    expect(fields().markFor("top_skills")).toBe("From your resume");
    expect(fields().markFor("experience_years")).toBeNull();
  });
});

describe("automatic saving (OB-REQ-048)", () => {
  it("saves only the changed field, about a second after the last change", async () => {
    show({ initial: saved({ suggested: ["top_skills"] }) });

    change({ full_name: "Ada" });
    await wait(AUTOSAVE_DELAY_MS - 100);
    change({ full_name: "Ada L" });
    await wait(AUTOSAVE_DELAY_MS - 100);
    expect(saves()).toHaveLength(0);
    await wait(100);

    expect(saves()).toEqual([[{ full_name: "Ada L" }, {}]]);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("saves at once on Next, confirming the suggestions shown", async () => {
    show({ initial: saved({ suggested: ["top_skills"] }) });

    await press("Next");

    expect(screen.getByText("preferences step")).toBeInTheDocument();
    expect(saves()).toEqual([[{ top_skills: ["React"] }, { step: "details" }]]);
  });

  it("saves at once when the tab is hidden", async () => {
    show();
    change({ full_name: "Ada" });
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));

    expect(saves()).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("shows a failed save, lets the person carry on and retries", async () => {
    vi.mocked(saveOnboardingDraftAction).mockRejectedValueOnce(new Error("offline"));
    show();

    change({ full_name: "Ada" });
    await wait();
    expect(screen.getByRole("status")).toHaveTextContent("Couldn't save");

    await press("Retry");

    expect(saves()).toHaveLength(2);
    expect(saves()[1][0]).toEqual({ full_name: "Ada" });
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("keeps a step with a missing required field", async () => {
    show({ initial: saved({ values: { ...COMPLETE, top_skills: [] } }) });

    await press("Next");

    expect(screen.getByText("details step")).toBeInTheDocument();
    expect(fields().errors.top_skills).toBe("Add at least one skill.");
  });
});

describe("the resume step (OB-REQ-047)", () => {
  const atResume = (overrides: Partial<ComponentProps<typeof OnboardingFlow>> = {}) =>
    show({ initial: saved({ values: {}, resume: null }, "resume"), ...overrides });

  const chosen = (resumeId: string) => ({
    ok: true as const,
    resumeId,
    state: saved({ values: COMPLETE, suggested: Object.keys(COMPLETE) }),
  });

  it("can't be passed without a resume (OB-REQ-042)", async () => {
    atResume();

    expect(screen.queryByRole("button", { name: "Skip for now" })).toBeNull();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("reads a picked file only on Use this resume (OB-REQ-124)", async () => {
    vi.mocked(chooseOnboardingResumeAction).mockResolvedValue(chosen("uploaded"));
    atResume();
    expect(given.deferUpload).toBe(true);

    await pickFile();
    await wait();
    expect(uploadResumeAction).not.toHaveBeenCalled();
    expect(chooseOnboardingResumeAction).not.toHaveBeenCalled();
    expect(saveOnboardingDraftAction).not.toHaveBeenCalled();

    await press("Use this resume");

    expect((vi.mocked(uploadResumeAction).mock.calls[0][0].get("file") as File).name).toBe("new.pdf");
    expect(chooseOnboardingResumeAction).toHaveBeenCalledWith({ resumeId: "uploaded" });
    expect(screen.getByText("details step")).toBeInTheDocument();
    expect(fields().values.top_skills).toEqual(["React"]);
  });

  it("doesn't read the same file again after Back, and replaces its own row for a new one", async () => {
    vi.mocked(chooseOnboardingResumeAction).mockResolvedValue(chosen("uploaded"));
    atResume();
    await pickFile();
    await press("Use this resume");

    await press("Back");
    await press("Next");
    expect(uploadResumeAction).toHaveBeenCalledTimes(1);

    await press("Back");
    await pickFile("other.pdf");
    await press("Use this resume");
    expect(vi.mocked(uploadResumeAction).mock.calls[1][0].get("replaceResumeId")).toBe("uploaded");
  });

  it.each([
    ["returns an error", () => vi.mocked(uploadResumeAction).mockResolvedValue({ error: "We couldn't read this file." })],
    ["throws", () => vi.mocked(uploadResumeAction).mockRejectedValue(new Error("offline"))],
  ])("keeps the step and the file when reading %s (OB-REQ-125)", async (_label, fail) => {
    fail();
    atResume();
    await pickFile();

    await press("Use this resume");

    expect(screen.getByText("resume step")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect((given.resume as ResumeSelection).resume_file?.name).toBe("new.pdf");
    expect((given.resume as ResumeSelection).resume_parsing).toBe(false);
    expect(screen.getByRole("button", { name: "Use this resume" })).toBeEnabled();
    expect(chooseOnboardingResumeAction).not.toHaveBeenCalled();
  });

  it("keeps the step for a resume that can't be read (OB-REQ-130)", async () => {
    vi.mocked(chooseOnboardingResumeAction).mockResolvedValue({ ok: false, error: "We couldn't read this resume." });
    atResume();
    await pickResume({ resume_id: "broken" });

    await press("Next");

    expect(screen.getByText("resume step")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't read this resume.");
  });

  it("imports a claimed resume on Next, and submits that copy without importing again", async () => {
    vi.mocked(chooseOnboardingResumeAction).mockResolvedValue({
      ok: true,
      resumeId: "imported",
      state: saved({ values: COMPLETE, suggested: Object.keys(COMPLETE) }),
    });
    atResume({ claimPrefill: CLAIM });

    await press("Next");

    expect(chooseOnboardingResumeAction).toHaveBeenCalledWith({ claimToken: CLAIM.token });
    expect(fields().values.top_skills).toEqual(["React"]);

    await press("Back");
    expect(given.resume as ResumeSelection).toMatchObject({ resume_id: "imported", use_claim_resume: false });
    await press("Next");
    expect(chooseOnboardingResumeAction).toHaveBeenLastCalledWith({ resumeId: "imported" });

    await press("Next");
    await press("Finish");

    // The claim was imported only the first time.
    expect(vi.mocked(chooseOnboardingResumeAction).mock.calls.filter(([choice]) => "claimToken" in choice)).toHaveLength(1);
    expect(submitted().get("resumeId")).toBe("imported");
    expect(submitted().get("claimToken")).toBeNull();
  });

  it("stays on the step when the resume can't be used", async () => {
    vi.mocked(chooseOnboardingResumeAction).mockResolvedValue({ ok: false, error: "That resume is gone." });
    atResume({ claimPrefill: CLAIM });

    await press("Next");

    expect(screen.getByText("resume step")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("That resume is gone.");
  });

  it("is where Finish returns to without a resume", async () => {
    show({ initial: saved({ resume: null }, "preferences") });

    await press("Finish");

    expect(screen.getByText("resume step")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Please upload your resume.");
    expect(submitOnboardingAction).not.toHaveBeenCalled();
  });
});

describe("finishing (OB-REQ-045)", () => {
  const atEnd = (props: Partial<ComponentProps<typeof OnboardingFlow>> = {}) =>
    show({ initial: saved({}, "preferences"), ...props });

  it("submits the profile and goes where the person came from", async () => {
    atEnd({ returnTo: "/jobs/j1" });

    await press("Finish");

    expect(JSON.parse(submitted().get("profileData") as string)).toMatchObject({
      experience_years: 0,
      min_salary: 0,
    });
    expect(submitted().get("resumeId")).toBe("r1");
    expect(push).toHaveBeenCalledWith("/jobs/j1");
    expect(toast.success).toHaveBeenCalledWith("Profile complete! Welcome to GetHired.", expect.anything());
  });

  it("waits for a save in flight and starts no more", async () => {
    let land!: () => void;
    vi.mocked(saveOnboardingDraftAction).mockReturnValueOnce(
      new Promise((resolve) => (land = () => resolve(SAVE_OK))),
    );
    atEnd();
    change({ full_name: "Ada" });
    await wait();
    change({ full_name: "Ada L" });

    await press("Finish");
    expect(submitOnboardingAction).not.toHaveBeenCalled();
    await act(async () => land());
    await wait();

    expect(submitOnboardingAction).toHaveBeenCalledTimes(1);
    expect(saves()).toHaveLength(1);
  });

  it("offers the bonus on the button and reports credits only when added", async () => {
    vi.mocked(submitOnboardingAction).mockResolvedValue({ success: true, creditsAwarded: 5 });
    atEnd({ offersBonus: true });

    await press("Finish and get 5 credits");

    expect(toast.success).toHaveBeenCalledWith("Profile complete. 5 credits added.", expect.anything());
  });

  it("keeps the form after an error", async () => {
    vi.mocked(submitOnboardingAction).mockResolvedValue({ error: "Nope." });
    atEnd();

    await press("Finish");

    expect(screen.getByRole("alert")).toHaveTextContent("Nope.");
    expect(screen.getByRole("button", { name: "Finish" })).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("editing a finished profile (OB-REQ-044)", () => {
  it("saves only on Save, with no draft and no credit offer", async () => {
    show({ onboarded: true, offersBonus: true });

    change({ full_name: "Ada L" });
    await wait();
    await press("Next");
    expect(screen.queryByRole("button", { name: /credits/ })).toBeNull();
    await press("Save");

    expect(saveOnboardingDraftAction).not.toHaveBeenCalled();
    expect(chooseOnboardingResumeAction).not.toHaveBeenCalled();
    expect(submitted().get("resumeId")).toBe("r1");
    expect(toast.success).toHaveBeenCalledWith("Profile saved.", expect.anything());
  });
});

describe("another resume for an onboarded person (OB-REQ-109)", () => {
  const pick = (id: string) => pickResume({ resume_id: id });

  beforeEach(() => {
    vi.mocked(previewProfileUpdateAction).mockResolvedValue([
      { field: "top_skills", added: ["Go"], ticked: true },
      { field: "experience_years", from: 0, to: 5, ticked: false },
    ]);
  });

  const toDetails = async (resumeId?: string) => {
    show({ onboarded: true });
    await press("Back");
    if (resumeId) await pick(resumeId);
    await press("Next");
  };

  it("shows the differences on the details step, with the ticked ones in the form", async () => {
    await toDetails("r2");

    expect(previewProfileUpdateAction).toHaveBeenCalledWith({ resumeId: "r2" });
    expect(screen.getByRole("checkbox", { name: "Skills" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Years of experience" })).not.toBeChecked();
    expect(fields().values).toMatchObject({ top_skills: ["React", "Go"], experience_years: 0 });
  });

  it("changes the form when a box is ticked", async () => {
    await toDetails("r2");

    await act(async () => void fireEvent.click(screen.getByRole("checkbox", { name: "Years of experience" })));

    expect(fields().values.experience_years).toBe(5);
  });

  it("goes back to the profile when the first resume is picked again", async () => {
    await toDetails("r2");
    await press("Back");
    await pick("r1");
    await press("Next");

    expect(fields().values.top_skills).toEqual(["React"]);
    expect(screen.queryByText("From this resume")).toBeNull();
  });

  it("compares nothing when the resume stays", async () => {
    await toDetails();

    expect(previewProfileUpdateAction).not.toHaveBeenCalled();
    expect(checkOnboardingResumeAction).not.toHaveBeenCalled();
  });

  it("keeps the step for one that can't be read (OB-REQ-130)", async () => {
    vi.mocked(checkOnboardingResumeAction).mockResolvedValue({ ok: false, error: "We couldn't read this resume." });

    await toDetails("broken");

    expect(checkOnboardingResumeAction).toHaveBeenCalledWith({ resumeId: "broken" });
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't read this resume.");
    expect(screen.getByText("resume step")).toBeInTheDocument();
    expect(previewProfileUpdateAction).not.toHaveBeenCalled();
  });

  it("reads a new file on Use this resume, then compares it", async () => {
    show({ onboarded: true });
    await press("Back");
    await pickFile();

    await press("Use this resume");

    expect(uploadResumeAction).toHaveBeenCalledTimes(1);
    expect(previewProfileUpdateAction).toHaveBeenCalledWith({ resumeId: "uploaded" });
  });
});

