// A resume suggestion is confirmed only by the user. Saving a value clears its
// "unconfirmed" mark, so a save that repeats one asks them first: the agent
// once saved every suggestion in the reply that read them (chat review
// 2026-11-28).

const normalise = (key: string, value: unknown) => {
  const text = String(value).trim().toLowerCase();
  return key === "phone" ? text.replace(/\D/g, "") : text;
};

/** Whether `given` holds nothing the suggestion doesn't: the same value, or part of the same list. */
function isFromSuggestion(key: string, given: unknown, suggested: unknown) {
  if (suggested === undefined || suggested === null) return false;
  const known = new Set([suggested].flat().map((item) => normalise(key, item)));
  return [given].flat().every((item) => known.has(normalise(key, item)));
}

/**
 * The columns in `patch` that only repeat a suggestion the user hasn't confirmed.
 * `said` is what they typed or picked on a question card in this chat: a text
 * value or list they named there is confirmed, even though nothing saved it yet.
 */
export function repeatedSuggestions(
  patch: Record<string, unknown>,
  state: { draft: Record<string, unknown>; suggested: readonly string[] },
  said = "",
) {
  const unconfirmed = new Set(state.suggested);
  // A suggested country belongs to the suggested number.
  if (unconfirmed.has("phone")) unconfirmed.add("phone_country");
  return Object.keys(patch).filter(
    (key) =>
      unconfirmed.has(key) &&
      isFromSuggestion(key, patch[key], state.draft[key]) &&
      !isSaid(patch[key], said),
  );
}

/** Whether every item is text the user wrote or picked. Numbers are never settled this way. */
function isSaid(value: unknown, said: string) {
  const items = [value].flat();
  return (
    said !== "" &&
    items.length > 0 &&
    items.every((item) => typeof item === "string" && item.trim() !== "" && mentions(said, item.trim()))
  );
}

/** Carried by a tool that saves: the input fields of a call that repeat an unconfirmed suggestion. */
export type ChecksSuggestions = { unconfirmedIn: (input: unknown) => Promise<string[]> };

/** Letters and digits, with the marks that tell skills apart: "C" isn't said by "C++" or "C#". */
const SKILL_CHAR = "[\\p{L}\\p{N}+#]";

const mentions = (text: string, skill: string) =>
  new RegExp(`(?<!${SKILL_CHAR})${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!${SKILL_CHAR})`, "iu").test(text);

/**
 * The skills the user neither typed nor picked on a question card (`said`).
 * The agent suggests skills when none are given (agent eval 2026-12-05), so the
 * final setup card names these for the user to check.
 */
export function unsaidSkills(skills: readonly string[], said: string) {
  return skills.filter((skill) => !mentions(said, skill.trim()));
}

/** Carried by a tool that saves skills: those in a call that aren't the user's. */
export type ChecksSkills = { unsaidSkillsIn: (input: unknown) => string[] };

/** Carried by a tool that writes resume text: the words of a call that the user never wrote. */
export type ChecksResumeText = { unsaidResumeWordsIn: (input: unknown) => string[] };
