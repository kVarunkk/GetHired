import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyProfileUpdateAction } from "@/app/actions/onboarding/apply-profile-update";
import { dismissProfileUpdateAction } from "@/app/actions/onboarding/dismiss-profile-update";
import { loadProfileUpdateOfferAction } from "@/app/actions/onboarding/load-profile-update";
import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";
import ProfileUpdatesCard, { ProfileUpdatesResult } from "./ProfileUpdatesCard";

vi.mock("@/app/actions/onboarding/apply-profile-update", () => ({ applyProfileUpdateAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/dismiss-profile-update", () => ({ dismissProfileUpdateAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/load-profile-update", () => ({ loadProfileUpdateOfferAction: vi.fn() }));

const OFFER: ProfileUpdateOffer = {
  offerId: "o1",
  resumeId: "r1",
  resumeName: "New CV",
  changes: [
    { field: "top_skills", added: ["Go", "Rust"], ticked: true },
    { field: "experience_years", from: 3, to: 5, ticked: false },
  ],
};

const onComplete = vi.fn();
const show = async (props: Partial<Parameters<typeof ProfileUpdatesCard>[0]> = {}) => {
  await act(async () => void render(<ProfileUpdatesCard offerId="o1" onComplete={onComplete} {...props} />));
};
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadProfileUpdateOfferAction).mockResolvedValue(OFFER);
  vi.mocked(applyProfileUpdateAction).mockResolvedValue({ ok: true, applied: ["top_skills"], refresh: "queued" });
  vi.mocked(dismissProfileUpdateAction).mockResolvedValue({ ok: true });
});

describe("ProfileUpdatesCard (OB-REQ-110)", () => {
  it("shows the same list as the dialog, with its first ticks", async () => {
    await show();

    expect(screen.getByRole("checkbox", { name: "Skills" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Years of experience" })).not.toBeChecked();
    expect(screen.getByText("3 → 5")).toBeInTheDocument();
  });

  it("applies on Update profile, by field name, and reports what was applied", async () => {
    await show();

    await press("Update profile");

    expect(applyProfileUpdateAction).toHaveBeenCalledWith({
      offerId: "o1",
      selection: { fields: ["top_skills"] },
      surface: "agent",
    });
    expect(onComplete).toHaveBeenCalledWith({ status: "applied", applied: ["top_skills"] });
  });

  it("dismisses on Keep my profile", async () => {
    await show();

    await press("Keep my profile");

    expect(dismissProfileUpdateAction).toHaveBeenCalledWith({ offerId: "o1", surface: "agent" });
    expect(onComplete).toHaveBeenCalledWith({ status: "kept", applied: [] });
  });

  it("shows why a refused update didn't happen, and reports nothing", async () => {
    vi.mocked(applyProfileUpdateAction).mockResolvedValue({ ok: false, error: "Your main resume changed." });
    await show();

    await press("Update profile");

    expect(screen.getByRole("alert")).toHaveTextContent("Your main resume changed.");
    expect(onComplete).not.toHaveBeenCalled();
  });

  it.each([
    ["nothing is pending", null],
    ["another update is pending", { ...OFFER, offerId: "o2" }],
  ])("says so when %s", async (_name, offer) => {
    vi.mocked(loadProfileUpdateOfferAction).mockResolvedValue(offer);

    await show();

    expect(screen.getByText("There's nothing left to update from this resume.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("can't tell the chat from an older reply, so shows its own result", async () => {
    await show({ onComplete: undefined, collapsed: true });
    await press("Show");

    await press("Keep my profile");

    expect(screen.getByText("Kept your profile as it was.")).toBeInTheDocument();
  });
});

describe("ProfileUpdatesResult", () => {
  it("names what was updated", () => {
    render(<ProfileUpdatesResult output={{ status: "applied", applied: ["top_skills", "phone"] }} />);

    expect(screen.getByText("Updated on your profile: Skills, Phone number.")).toBeInTheDocument();
  });
});
