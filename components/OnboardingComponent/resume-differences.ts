// A newly picked resume's differences, applied to the form before an onboarded
// person submits it (OB-REQ-109). Client-safe.

import { dialCodeOf } from "@/helpers/phone/dial-codes";
import { nationalNumber, parsePhone, stripPhoneFormatting } from "@/helpers/phone/phone-schema";
import type { ProfileChange } from "@/helpers/user/profile-updates";
import type { FormValues } from "./onboarding-machine";

export type ResumeDifferences = {
  resumeId: string;
  changes: ProfileChange[];
  /** The form before any of them, which unticking goes back to. */
  base: FormValues;
};

const lower = (values: string[]) => new Set(values.map((value) => value.trim().toLowerCase()));

const phoneOf = (values: FormValues) => {
  const dial = values.phone_country ? dialCodeOf(values.phone_country) : null;
  return dial ? `+${dial}${stripPhoneFormatting(values.phone_number)}` : values.phone_number;
};

/** Whether the form already holds a change, however it got there. */
export function isTaken(values: FormValues, change: ProfileChange): boolean {
  if (change.field === "top_skills") {
    const skills = lower(values.top_skills);
    return change.added.every((skill) => skills.has(skill.toLowerCase()));
  }
  if (change.field === "phone") return phoneOf(values) === change.to;
  return values[change.field] === change.to;
}

/** The form edits for ticking or unticking one change. */
export function toggleDifference(
  { base }: Pick<ResumeDifferences, "base">,
  values: FormValues,
  change: ProfileChange,
  checked: boolean,
): Partial<FormValues> {
  if (change.field === "top_skills") {
    const added = lower(change.added);
    const others = values.top_skills.filter((skill) => !added.has(skill.trim().toLowerCase()));
    return { top_skills: checked ? [...others, ...change.added] : others };
  }
  if (change.field === "phone") {
    if (!checked) return { phone_number: base.phone_number, phone_country: base.phone_country };
    const to = String(change.to);
    const { country } = parsePhone(to);
    return { phone_country: country, phone_number: nationalNumber(to, country) };
  }
  return { [change.field]: checked ? change.to : base[change.field] } as Partial<FormValues>;
}
