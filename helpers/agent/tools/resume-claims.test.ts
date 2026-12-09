import { describe, expect, it } from "vitest";
import { unsaidResumeWords, writtenText } from "./resume-claims";

const addBullet = (text: string) => ({ op: "addBullet", itemId: "item-1", text });

describe("writtenText", () => {
  it("takes the text of writing operations and leaves out ids", () => {
    expect(
      writtenText([
        addBullet("Built a roadmap planner."),
        { op: "addItem", sectionId: "s-1", fields: { heading: "Planner", startDate: "Oct 2025" }, bullets: ["Used React."] },
        { op: "removeBullet", bulletId: "b-1" },
        { op: "move", itemId: "item-1", toIndex: 0 },
      ]),
    ).toEqual(["Built a roadmap planner.", "Planner", "Oct 2025", "Used React."]);
  });
});

describe("unsaidResumeWords", () => {
  const said = "Add a bullet to Roadmap Planner: I deployed it on Vercel and it has 200 users. Also fix the typo Planer.";

  it("passes text made of the user's words, even tidied up", () => {
    expect(unsaidResumeWords([addBullet("Deployed the Roadmap Planner on Vercel, reaching 200 users.")], said)).toEqual([]);
  });

  it("passes a typo fix", () => {
    expect(unsaidResumeWords([{ op: "setItemFields", itemId: "i", fields: { heading: "Roadmap Planner" } }], said)).toEqual([]);
  });

  it("refuses a project the user never described", () => {
    const words = unsaidResumeWords(
      [addBullet("Developed a Python-based research assistant using LangChain and OpenAI API to summarize academic papers.")],
      "Add my LLM project experience",
    );
    expect(words).toEqual(expect.arrayContaining(["langchain", "openai", "research", "assistant"]));
  });

  it("checks each text, so a good one doesn't cover a made-up one", () => {
    const words = unsaidResumeWords(
      [addBullet("Deployed the Roadmap Planner on Vercel."), addBullet("Implemented vector search with FAISS for retrieval.")],
      said,
    );
    expect(words).toEqual(expect.arrayContaining(["faiss", "vector", "retrieval"]));
    expect(words).not.toContain("vercel");
  });

  it("ignores operations that write no text", () => {
    expect(unsaidResumeWords([{ op: "removeBullet", bulletId: "b-1" }], "")).toEqual([]);
  });

  it("passes text with no content words", () => {
    expect(unsaidResumeWords([addBullet("C++ & Go")], "")).toEqual([]);
  });
});
