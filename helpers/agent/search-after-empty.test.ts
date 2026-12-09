import type { JSONValue, ModelMessage } from "ai";
import { describe, expect, it } from "vitest";
import { searchAfterEmpty } from "./search-after-empty";

const user = (content: string): ModelMessage => ({ role: "user", content });
const searched = (jobs: JSONValue[]): ModelMessage[] => [
  { role: "assistant", content: [{ type: "tool-call", toolCallId: "s-1", toolName: "searchJobs", input: {} }] },
  { role: "tool", content: [{ type: "tool-result", toolCallId: "s-1", toolName: "searchJobs", output: { type: "json", value: { jobs } } }] },
];

describe("searchAfterEmpty", () => {
  it("lets the first search run", () => {
    expect(searchAfterEmpty({ keywords: ["react developer"] }, [user("Yes, find me relevant jobs")])).toBe(false);
  });

  it("refuses other titles after an empty search", () => {
    const messages = [user("Yes, find me relevant jobs"), ...searched([])];
    expect(searchAfterEmpty({ keywords: ["react", "typescript", "python"] }, messages)).toBe(true);
    expect(searchAfterEmpty({ anyRole: true }, messages)).toBe(true);
  });

  it("lets a search for a title the user named run", () => {
    const messages = [user("Show me product analyst jobs, and also data engineer jobs"), ...searched([])];
    expect(searchAfterEmpty({ keywords: ["data engineer"] }, messages)).toBe(false);
  });

  it("lets a search run after one that found jobs", () => {
    const messages = [user("Yes, find me relevant jobs"), ...searched([{ id: "j-1" }])];
    expect(searchAfterEmpty({ keywords: ["react"] }, messages)).toBe(false);
  });

  it("only counts the current turn", () => {
    const messages = [user("Show python jobs"), ...searched([]), user("Now show java jobs")];
    expect(searchAfterEmpty({ keywords: ["java"] }, messages)).toBe(false);
  });
});
