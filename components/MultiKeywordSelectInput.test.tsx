import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import MultiKeywordSelectInput from "./MultiKeywordSelectInput";

vi.mock("@/hooks/useMediaQuery", () => ({ useMediaQuery: () => true }));
// jsdom has no layout, so the virtualized list needs a size.
vi.mock("react-virtualized-auto-sizer", () => ({
  default: ({ children }: { children: (size: { height: number; width: number }) => React.ReactNode }) =>
    children({ height: 240, width: 300 }),
}));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
});

const onChange = vi.fn();

function Field({ saved = [], max }: { saved?: string[]; max?: number }) {
  const [values, setValues] = useState<string[]>(saved);
  return (
    <MultiKeywordSelectInput
      name="top_skills"
      availableItems={["React", "Rust"]}
      initialKeywords={values}
      maxItems={max}
      onChange={(name, next) => {
        onChange(name, next);
        setValues(next);
      }}
    />
  );
}

async function openAndType(text: string) {
  const user = userEvent.setup();
  render(<Field />);
  await user.click(screen.getByRole("combobox"));
  await user.type(screen.getByPlaceholderText("Search..."), text);
  return user;
}

describe("MultiKeywordSelectInput", () => {
  it("adds a typed value that isn't listed, and lists it", async () => {
    const user = await openAndType("Zig");
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("top_skills", ["Zig"]);
    expect(screen.getByRole("option", { name: "Zig" })).toBeInTheDocument();
  });

  it("picks the listed match on Enter, not the typed text", async () => {
    const user = await openAndType("Rea");
    expect(screen.getByRole("option", { name: 'Add "Rea"' })).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("top_skills", ["React"]);
  });

  it("doesn't offer to add a value already listed in another case", async () => {
    await openAndType("react");
    expect(screen.queryByRole("option", { name: /^Add / })).not.toBeInTheDocument();
  });

  it("treats a saved value in another case as the listed item", async () => {
    const user = userEvent.setup();
    render(<Field saved={["react", "React"]} />);
    expect(screen.getByRole("combobox")).toHaveTextContent("1 items selected");

    await user.click(screen.getByRole("combobox"));
    expect(screen.getAllByRole("option", { name: /react/i })).toHaveLength(1);

    await user.click(screen.getByRole("option", { name: "React" }));
    expect(onChange).toHaveBeenLastCalledWith("top_skills", []);
  });

  it("stops adding at the limit, and still lets one be removed", async () => {
    const user = userEvent.setup();
    render(<Field saved={["React"]} max={1} />);
    await user.click(screen.getByRole("combobox"));

    expect(screen.getByRole("status")).toHaveTextContent("Limit of 1 reached");
    expect(screen.getByRole("option", { name: "Rust" })).toHaveAttribute("aria-disabled", "true");
    await user.type(screen.getByPlaceholderText("Search..."), "Zig");
    expect(screen.queryByRole("option", { name: /^Add / })).not.toBeInTheDocument();

    await user.clear(screen.getByPlaceholderText("Search..."));
    await user.click(screen.getByRole("option", { name: "React" }));
    expect(onChange).toHaveBeenLastCalledWith("top_skills", []);
    expect(screen.getByRole("option", { name: "Rust" })).toHaveAttribute("aria-disabled", "false");
  });
});
