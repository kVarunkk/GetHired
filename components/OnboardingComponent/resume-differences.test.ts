import { describe, expect, it } from "vitest";
import type { ProfileChange } from "@/helpers/user/profile-updates";
import type { FormValues } from "./onboarding-machine";
import { isTaken, toggleDifference } from "./resume-differences";

const base = {
  full_name: "Ada",
  experience_years: 3,
  top_skills: ["React"],
  phone_country: null,
  phone_number: "",
} as unknown as FormValues;

const CHANGES: ProfileChange[] = [
  { field: "top_skills", added: ["Go"], ticked: true },
  { field: "experience_years", from: 3, to: 5, ticked: false },
  { field: "phone", from: null, to: "+919876543210", ticked: true },
];

describe("resume differences on the form (OB-REQ-109)", () => {
  it.each(CHANGES)("takes $field and puts it back", (change) => {
    const taken = { ...base, ...toggleDifference({ base }, base, change, true) };
    expect(isTaken(base, change)).toBe(false);
    expect(isTaken(taken, change)).toBe(true);
    expect({ ...taken, ...toggleDifference({ base }, taken, change, false) }).toEqual(base);
  });

  it("keeps a skill added by hand when unticking", () => {
    const values = { ...base, top_skills: ["React", "Go", "SQL"] };
    expect(toggleDifference({ base }, values, CHANGES[0], false)).toEqual({ top_skills: ["React", "SQL"] });
  });
});
