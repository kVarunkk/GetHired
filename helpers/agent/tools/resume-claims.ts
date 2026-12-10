import { contentWords } from "./request-intent";

/** The operations that write text the user will send to employers. */
const WRITING_OPS = new Set(["setBulletText", "addBullet", "setItemFields", "addItem", "addSection"]);

/** How much of each text a call writes must come from the user's own words. */
export const RESUME_TEXT_SHARE = 0.5;

/** Every string a writing operation sets, leaving out ids and positions. */
function strings(value: unknown, key = ""): string[] {
  if (typeof value === "string") return key === "op" || /(^id$|Id$)/.test(key) ? [] : [value];
  if (Array.isArray(value)) return value.flatMap((item) => strings(item, key));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([name, inner]) => strings(inner, name));
  }
  return [];
}

/** The text a resume edit writes, one entry per bullet or field. */
export function writtenText(operations: readonly unknown[]): string[] {
  return operations.flatMap((operation) => {
    const op = operation as { op?: unknown } | null;
    return typeof op?.op === "string" && WRITING_OPS.has(op.op) ? strings(operation) : [];
  });
}

/**
 * The words of a resume edit that the user never wrote, from the texts that
 * mostly aren't theirs. Agent eval 2026-12-09 (session 80d10612): told "Add my
 * LLM project experience", the agent wrote whole projects the user never
 * described. Word overlap, not an exact match, so a bullet the model tidied up
 * still counts as the user's. `said` is everything the user typed in the chat.
 */
export function unsaidResumeWords(operations: readonly unknown[], said: string): string[] {
  const typed = contentWords(said);
  const unsaid = new Set<string>();
  for (const text of writtenText(operations)) {
    const words = [...contentWords(text)];
    const missing = words.filter((word) => !typed.has(word));
    if (words.length > 0 && (words.length - missing.length) / words.length < RESUME_TEXT_SHARE) {
      missing.forEach((word) => unsaid.add(word));
    }
  }
  return [...unsaid];
}

export const UNSAID_RESUME_REASON = (words: readonly string[]) =>
  `Not saved: this text isn't the user's. They never wrote ${words.slice(0, 8).join(", ")}. Don't write resume content yourself. Ask the user for the details (what they built, with which tools, what they did), and save only what they say. To have it reworded, use improveResume.`;
