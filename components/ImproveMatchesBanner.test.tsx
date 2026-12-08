import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ImproveMatchesBanner from "./ImproveMatchesBanner";

describe("ImproveMatchesBanner", () => {
  it("links to both places to edit, with the cost", () => {
    const { container } = render(<ImproveMatchesBanner free={false} />);

    expect(screen.getByRole("link", { name: "Edit preferences" })).toHaveAttribute("href", "/get-started");
    expect(screen.getByRole("link", { name: "Change resume" })).toHaveAttribute("href", "/resume");
    expect(container).toHaveTextContent("rebuilds them for 3 AI credits.");
  });

  it("says when the rebuild is free", () => {
    const { container } = render(<ImproveMatchesBanner free />);

    expect(container).toHaveTextContent("rebuilds them for free.");
  });
});
