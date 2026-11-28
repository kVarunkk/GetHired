import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PhoneInput, { type PhoneParts } from "./PhoneInput";

beforeAll(() => {
  // cmdk and the popover need these, and jsdom has neither.
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function show(start: Partial<PhoneParts> = {}) {
  const changed = vi.fn();
  function Harness() {
    const [parts, setParts] = useState<PhoneParts>({ country: null, number: "", ...start });
    return (
      <PhoneInput
        {...parts}
        onChange={(next) => {
          changed(next);
          setParts(next);
        }}
      />
    );
  }
  render(<Harness />);
  return changed;
}

const button = () => screen.getByRole("combobox", { name: "Phone country" });
const field = () => screen.getByPlaceholderText("Phone number");
const search = (text: string) => {
  fireEvent.click(button());
  fireEvent.change(screen.getByPlaceholderText("Search country or code..."), { target: { value: text } });
};

describe("PhoneInput (OB-REQ-063)", () => {
  it("preselects nothing", () => {
    show();
    expect(button().textContent).toBe("Country");
  });

  it.each(["+44", "United Kingdom"])("finds a country by %s", (query) => {
    const changed = show();
    search(query);
    fireEvent.click(screen.getByRole("option", { name: /United Kingdom/ }));

    expect(changed).toHaveBeenLastCalledWith({ country: "GB", number: "" });
    expect(button().textContent).toBe("GB +44");
  });

  it("fills both parts from a number with its code, with the default for a shared one", () => {
    const changed = show();
    fireEvent.change(field(), { target: { value: "+1 415 555 0100" } });

    expect(changed).toHaveBeenLastCalledWith({ country: "US", number: "4155550100" });
  });

  it("keeps a picked country that shares the code", () => {
    const changed = show({ country: "CA" });
    fireEvent.change(field(), { target: { value: "+14165550100" } });

    expect(changed).toHaveBeenLastCalledWith({ country: "CA", number: "4165550100" });
  });

  it("says a number with no country won't be saved", () => {
    show();
    fireEvent.change(field(), { target: { value: "9876543210" } });

    expect(screen.getByText(/Pick the number's country/)).toBeInTheDocument();
  });

  it("says nothing about a country with no number", () => {
    show({ country: "IN" });
    fireEvent.blur(field());

    expect(field()).toHaveAttribute("aria-invalid", "false");
  });

  it("flags a short number only once the field is left", () => {
    show({ country: "IN" });
    fireEvent.change(field(), { target: { value: "12" } });
    expect(field()).toHaveAttribute("aria-invalid", "false");

    fireEvent.blur(field());
    expect(screen.getByText(/8 to 15 digits/)).toBeInTheDocument();
  });
});
