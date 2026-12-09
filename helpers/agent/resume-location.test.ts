import { describe, expect, it } from "vitest";
import { resumeLocationIn } from "./resume-location";

const status = (resumeLocation: unknown, state = "output-available") => ({
  type: "tool-getOnboardingStatus",
  state,
  output: { resumeLocation },
});

describe("resumeLocationIn", () => {
  it("reads the place out of the delimiters", () => {
    const parts = [status("<resume_location>\nStockton, California, United States\n</resume_location>")];
    expect(resumeLocationIn(parts)).toBe("Stockton, California, United States");
  });

  it("uses the latest status", () => {
    const parts = [status(null), status("<resume_location>\nLeeds, England, United Kingdom\n</resume_location>")];
    expect(resumeLocationIn(parts)).toBe("Leeds, England, United Kingdom");
    expect(resumeLocationIn([...parts, status(null)])).toBeNull();
  });

  it("is null without a place, a finished call or the expected wrapping", () => {
    expect(resumeLocationIn([])).toBeNull();
    expect(resumeLocationIn([status(null)])).toBeNull();
    expect(resumeLocationIn([status("Stockton", "input-available")])).toBeNull();
    expect(resumeLocationIn([status("Stockton, California, United States")])).toBeNull();
    expect(resumeLocationIn([{ type: "text", text: "<resume_location>\nX\n</resume_location>" }])).toBeNull();
  });
});
