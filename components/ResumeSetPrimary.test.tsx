import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setPrimaryResumeAction } from "@/app/actions/set-primary-resume";
import { askAboutProfileUpdate } from "./profile-updates/ask-about-profile-update";
import ResumeSetPrimary from "./ResumeSetPrimary";

vi.mock("@/app/actions/set-primary-resume", () => ({ setPrimaryResumeAction: vi.fn() }));
vi.mock("./profile-updates/ask-about-profile-update", () => ({ askAboutProfileUpdate: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const choose = async () => {
  render(
    <ResumeSetPrimary
      resumeId="r2"
      isPrimary={false}
      isProcessing={false}
      setIsProcessing={vi.fn()}
      items={[]}
      setItems={vi.fn()}
    />,
  );
  await act(async () => void fireEvent.click(screen.getByTitle("Set as Primary")));
};

beforeEach(() => vi.clearAllMocks());

describe("ResumeSetPrimary (OB-REQ-100)", () => {
  it("asks about the profile once the main resume changed", async () => {
    vi.mocked(setPrimaryResumeAction).mockResolvedValue({ success: true, refresh: "queued" });

    await choose();

    expect(askAboutProfileUpdate).toHaveBeenCalledWith({ resumeId: "r2" });
  });

  it.each([
    ["nothing changed", { success: true as const, refresh: "unchanged" as const }],
    ["the change failed", { success: false as const, error: "No" }],
  ])("doesn't ask when %s", async (_label, result) => {
    vi.mocked(setPrimaryResumeAction).mockResolvedValue(result);

    await choose();

    expect(askAboutProfileUpdate).not.toHaveBeenCalled();
  });
});
