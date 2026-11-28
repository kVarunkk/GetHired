import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ProfileCompletionBanner from "@/components/ProfileCompletionBanner";
import { agentPromptHref, ONBOARDING_PROMPT } from "@/helpers/agent/prompt-draft";
import JobSetupCard from "./JobSetupCard";
import SetupDialogLine from "./SetupDialogLine";
import { useSetupChecklist } from "./use-setup-checklist";

vi.mock("./use-setup-checklist", () => ({ useSetupChecklist: vi.fn() }));

const setup = (data: { resume: boolean; details: boolean; bonus: boolean } | null) =>
  vi.mocked(useSetupChecklist).mockReturnValue({ data } as ReturnType<typeof useSetupChecklist>);

beforeEach(() => setup({ resume: false, details: false, bonus: true }));

describe("JobSetupCard (OB-REQ-081)", () => {
  it("links to onboarding and back to this job, with the bonus when eligible", () => {
    render(<JobSetupCard jobId="j1" />);

    expect(screen.getByRole("link", { name: "Finish setup" })).toHaveAttribute(
      "href",
      "/get-started?returnTo=%2Fjobs%2Fj1",
    );
    expect(screen.getByText("+5 free credits")).toBeInTheDocument();
  });

  it("promises no credits otherwise, and never a match score", () => {
    setup(null);
    const { container } = render(<JobSetupCard jobId="j1" />);

    expect(container.textContent).not.toMatch(/credits|match/i);
  });
});

describe("SetupDialogLine (OB-REQ-082)", () => {
  it("links to setup for someone who isn't onboarded", () => {
    render(<SetupDialogLine onFollow={() => {}} />);
    expect(screen.getByRole("link", { name: "Finish setting up your profile" })).toHaveAttribute(
      "href",
      agentPromptHref(ONBOARDING_PROMPT),
    );
  });

  it("is nothing otherwise", () => {
    setup(null);
    const { container } = render(<SetupDialogLine onFollow={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ProfileCompletionBanner (OB-REQ-083)", () => {
  it("links to both the agent and the form, and mentions the bonus", () => {
    render(<ProfileCompletionBanner />);

    expect(screen.getByRole("link", { name: /Complete Profile with the Agent/ })).toHaveAttribute(
      "href",
      agentPromptHref(ONBOARDING_PROMPT),
    );
    expect(screen.getByRole("link", { name: "Fill in the form" })).toHaveAttribute("href", "/get-started");
    expect(screen.getByText("+5 free credits")).toBeInTheDocument();
  });

  it("leaves the bonus out when not eligible", () => {
    setup({ resume: true, details: false, bonus: false });
    render(<ProfileCompletionBanner />);

    expect(screen.queryByText(/credits/)).not.toBeInTheDocument();
  });
});
