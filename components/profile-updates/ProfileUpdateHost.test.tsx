import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyProfileUpdateAction } from "@/app/actions/onboarding/apply-profile-update";
import { dismissProfileUpdateAction } from "@/app/actions/onboarding/dismiss-profile-update";
import { prepareProfileUpdateAction } from "@/app/actions/onboarding/prepare-profile-update";
import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";
import { askAboutProfileUpdate } from "./ask-about-profile-update";
import ProfileUpdateHost from "./ProfileUpdateHost";
import ProfileUpdateNotice from "./ProfileUpdateNotice";

const flag = vi.hoisted(() => ({ on: true }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/helpers/user/onboarding-config", () => ({
  get PROFILE_UPDATE_OFFERS_ENABLED() {
    return flag.on;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/app/actions/onboarding/apply-profile-update", () => ({ applyProfileUpdateAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/dismiss-profile-update", () => ({ dismissProfileUpdateAction: vi.fn() }));
vi.mock("@/app/actions/onboarding/prepare-profile-update", () => ({ prepareProfileUpdateAction: vi.fn() }));

const OFFER: ProfileUpdateOffer = {
  offerId: "o1",
  resumeId: "r1",
  resumeName: "New CV",
  changes: [
    { field: "top_skills", added: ["Go", "Rust"], ticked: true },
    { field: "experience_years", from: 3, to: 5, ticked: false },
  ],
};

const ask = (detail: Parameters<typeof askAboutProfileUpdate>[0] = { resumeId: "r1" }) =>
  act(async () => askAboutProfileUpdate(detail));
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  vi.clearAllMocks();
  flag.on = true;
  vi.mocked(prepareProfileUpdateAction).mockResolvedValue(OFFER);
  vi.mocked(applyProfileUpdateAction).mockResolvedValue({ ok: true, applied: ["top_skills"], refresh: "queued" });
  vi.mocked(dismissProfileUpdateAction).mockResolvedValue({ ok: true });
});

describe("ProfileUpdateHost (OB-REQ-108)", () => {
  it("shows a loading state, then one checkbox per change with its first tick", async () => {
    let finish!: (offer: ProfileUpdateOffer) => void;
    vi.mocked(prepareProfileUpdateAction).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<ProfileUpdateHost />);

    await ask();
    expect(screen.getByRole("status")).toHaveTextContent("Comparing it with your profile");
    await act(async () => finish(OFFER));

    expect(screen.getByRole("checkbox", { name: "Skills" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Years of experience" })).not.toBeChecked();
    expect(screen.getByText("Add Go, Rust")).toBeInTheDocument();
    expect(screen.getByText("3 → 5")).toBeInTheDocument();
  });

  it("applies the ticked fields by name only", async () => {
    render(<ProfileUpdateHost />);
    await ask();
    await act(async () => void fireEvent.click(screen.getByRole("checkbox", { name: "Years of experience" })));

    await press("Update profile");

    expect(applyProfileUpdateAction).toHaveBeenCalledWith({
      offerId: "o1",
      selection: { fields: ["top_skills", "experience_years"] },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("dismisses with Keep my profile", async () => {
    render(<ProfileUpdateHost />);
    await ask();

    await press("Keep my profile");

    expect(dismissProfileUpdateAction).toHaveBeenCalledWith({ offerId: "o1" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("answers nothing when closed, so the question stays pending", async () => {
    render(<ProfileUpdateHost />);
    await ask();

    await press("Close");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(dismissProfileUpdateAction).not.toHaveBeenCalled();
    expect(applyProfileUpdateAction).not.toHaveBeenCalled();
  });

  it("goes away when there's nothing to ask", async () => {
    vi.mocked(prepareProfileUpdateAction).mockResolvedValue(null);
    render(<ProfileUpdateHost />);

    await ask();

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("never opens with the flag off", async () => {
    flag.on = false;
    render(<ProfileUpdateHost />);

    await ask();

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(prepareProfileUpdateAction).not.toHaveBeenCalled();
  });
});

describe("ProfileUpdateNotice", () => {
  it("opens the pending question without reading the resume again", async () => {
    render(
      <>
        <ProfileUpdateNotice offer={OFFER} />
        <ProfileUpdateHost />
      </>,
    );

    await press("Review");

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(prepareProfileUpdateAction).not.toHaveBeenCalled();
  });

  it("shows nothing without one", () => {
    const { container } = render(<ProfileUpdateNotice offer={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
