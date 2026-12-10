import type { ModelMessage } from "ai";
import { contentWords } from "./tools/request-intent";

export const SEARCH_AFTER_EMPTY_REASON =
  "A search this turn already found nothing, and the user didn't ask for these titles. Don't search again. Tell the user nothing was found, and ask which title, location or job type they want.";

const textOf = (message: ModelMessage | undefined) => {
  const content = message?.content;
  if (typeof content === "string") return content;
  return Array.isArray(content)
    ? content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n")
    : "";
};

/** Whether a search result in this message holds no jobs. */
const emptyResults = (message: ModelMessage) =>
  message.role !== "tool"
    ? []
    : message.content.filter((part) => {
        if (part.type !== "tool-result" || part.toolName !== "searchJobs" || part.output.type !== "json") return false;
        const jobs = (part.output.value as { jobs?: unknown } | null)?.jobs;
        return Array.isArray(jobs) && jobs.length === 0;
      });

/**
 * Whether this search should be refused: one this turn already came back
 * empty, and none of this one's titles is in what the user just wrote. A user
 * who asks for two searches in one message names both, so the second runs.
 * The agent otherwise went on to try other titles itself, though the empty
 * result told it to ask (agent eval 2026-12-09, session 80d10612).
 */
export function searchAfterEmpty(input: unknown, messages: readonly ModelMessage[]): boolean {
  const lastUser = messages.findLastIndex((message) => message.role === "user");
  const turn = messages.slice(lastUser + 1);
  if (!turn.some((message) => emptyResults(message).length > 0)) return false;

  const asked = contentWords(textOf(messages[lastUser]));
  const keywords = (input as { keywords?: unknown } | undefined)?.keywords;
  if (!Array.isArray(keywords)) return true;
  return !keywords.some((keyword) => {
    const words = typeof keyword === "string" ? [...contentWords(keyword)] : [];
    return words.length > 0 && words.every((word) => asked.has(word));
  });
}
