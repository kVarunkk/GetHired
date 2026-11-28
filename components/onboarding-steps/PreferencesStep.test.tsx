import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { toFormValues } from "../OnboardingComponent/onboarding-machine";
import { PreferencesStep } from "./PreferencesStep";

vi.mock("@/components/ui/select", () => import("@/test/utils/select-mock"));
vi.mock("../LocationSearchSelect", () => ({ default: () => null }));
vi.mock("../MultiKeywordSelect", () => ({ default: () => null }));
vi.mock("../MultiKeywordSelectInput", () => ({ default: () => null }));
vi.mock("../CurrencySelect", () => ({ default: () => null }));
vi.mock("../InfoTooltip", () => ({ default: () => null }));

const onChange = vi.fn();
const show = (locations: string[] = []) =>
  render(
    <PreferencesStep
      values={toFormValues({ preferred_locations: locations })}
      errors={{}}
      onChange={onChange}
      markFor={() => null}
      resumeLocation="Bengaluru"
    />,
  );

beforeEach(() => vi.clearAllMocks());

describe("the preferences step", () => {
  it("offers the resume's location without filling it in (OB-REQ-021)", () => {
    show(["Pune"]);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Add Bengaluru" }));

    expect(onChange).toHaveBeenCalledWith({ preferred_locations: ["Pune", "Bengaluru"] });
  });

  it("drops the offer once the location is picked", () => {
    show(["bengaluru"]);
    expect(screen.queryByRole("button", { name: "Add Bengaluru" })).toBeNull();
  });

  it("keeps the optional fields closed (OB-REQ-040)", () => {
    show();
    expect(screen.queryByLabelText("I need visa sponsorship")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "More about you (optional)" }));

    expect(screen.getByLabelText("I need visa sponsorship")).toBeInTheDocument();
  });
});
