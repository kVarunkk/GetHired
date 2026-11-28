// What a new main resume would change on a profile (OB-REQ-102, OB-REQ-103).
// Client-safe: the dialog, the card and the form share it.

import { SKILLS_LIMIT } from "@/helpers/candidates/candidate-schema";
import { phoneSchema } from "@/helpers/phone/phone-schema";
import type { ResumeSuggestionFields } from "./onboarding-prefill";

/** In the order they're shown. Preferences are never offered. */
export const PROFILE_UPDATE_FIELDS = [
  "top_skills",
  "experience_years",
  "full_name",
  "linkedin_url",
  "github_url",
  "phone",
] as const;

export type ProfileUpdateField = (typeof PROFILE_UPDATE_FIELDS)[number];
type ValueField = Exclude<ProfileUpdateField, "top_skills">;

export const PROFILE_UPDATE_LABELS: Record<ProfileUpdateField, string> = {
  top_skills: "Skills",
  experience_years: "Years of experience",
  full_name: "Full name",
  linkedin_url: "LinkedIn",
  github_url: "GitHub",
  phone: "Phone number",
};

export type ProfileChange =
  | { field: "top_skills"; added: string[]; ticked: boolean }
  | { field: ValueField; from: string | number | null; to: string | number; ticked: boolean };

export type ProfileUpdateOffer = {
  offerId: string;
  resumeId: string;
  resumeName: string | null;
  changes: ProfileChange[];
};

/** What the agent's card reports: which fields were taken, never their values. */
export type ProfileUpdatesOutput = { status: "applied" | "kept"; applied: ProfileUpdateField[] };

/** What an answer sends: field names, and which new skills. Never values. */
export type ProfileUpdateSelection = { fields: ProfileUpdateField[]; skills?: string[] };

export const tickedSelection = (changes: ProfileChange[]): ProfileUpdateSelection => ({
  fields: changes.filter((change) => change.ticked).map((change) => change.field),
});

export type ComparableProfile = {
  full_name?: string | null;
  experience_years?: number | null;
  top_skills?: string[] | null;
  linkedin_url?: string | null;
  github_url?: string | null;
  phone?: string | null;
};

const plain = (value: string) => value.trim().toLowerCase();
const plainUrl = (value: string) =>
  plain(value)
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");

/** The resume's number in saved form, or null when it isn't a full one. */
function fullPhone(raw: string | undefined) {
  const parsed = phoneSchema.safeParse(raw ?? "");
  return parsed.success ? parsed.data : null;
}

function newSkills(offered: string[] | undefined, current: string[]) {
  const known = new Set(current.map(plain));
  const added: string[] = [];
  for (const skill of offered ?? []) {
    const key = plain(skill);
    if (!key || known.has(key) || skill.length > SKILLS_LIMIT.maxLength) continue;
    known.add(key);
    added.push(skill.trim());
  }
  return added.slice(0, Math.max(0, SKILLS_LIMIT.max - current.length));
}

const COMPARE: Record<ValueField, (value: string) => string> = {
  experience_years: plain,
  full_name: plain,
  linkedin_url: plainUrl,
  github_url: plainUrl,
  phone: plain,
};
/** These fill an empty value ticked; replacing any value starts unticked. */
const FILLS_TICKED: ReadonlySet<ValueField> = new Set(["linkedin_url", "github_url", "phone"]);

/** A value the resume doesn't have is never a change. */
export function profileChanges(extracted: ResumeSuggestionFields, current: ComparableProfile): ProfileChange[] {
  const changes: ProfileChange[] = [];
  for (const field of PROFILE_UPDATE_FIELDS) {
    if (field === "top_skills") {
      const added = newSkills(extracted.top_skills, current.top_skills ?? []);
      if (added.length) changes.push({ field, added, ticked: true });
      continue;
    }
    const to = field === "phone" ? fullPhone(extracted.phone) : extracted[field];
    if (to === null || to === undefined || to === "") continue;
    const from = current[field] === "" ? null : (current[field] ?? null);
    if (from !== null && COMPARE[field](String(from)) === COMPARE[field](String(to))) continue;
    changes.push({ field, from, to, ticked: from === null && FILLS_TICKED.has(field) });
  }
  return changes;
}

/** The changes a selection takes, with skills narrowed to the ones picked. */
export function selectedChanges(changes: ProfileChange[], selection: ProfileUpdateSelection): ProfileChange[] {
  const fields = new Set(selection.fields);
  const skills = selection.skills ? new Set(selection.skills.map(plain)) : null;
  return changes.flatMap((change): ProfileChange[] => {
    if (!fields.has(change.field)) return [];
    if (change.field !== "top_skills" || !skills) return [change];
    const added = change.added.filter((skill) => skills.has(plain(skill)));
    return added.length ? [{ ...change, added }] : [];
  });
}
