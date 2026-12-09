import { describe, expect, it } from "vitest";
import { repeatedSuggestions, unsaidSkills } from "./unconfirmed-suggestions";

const state = {
  draft: { phone: "+91 98765-43210", phone_country: "IN", top_skills: ["Java", "Go"], github_url: "https://github.com/a" },
  suggested: ["phone", "top_skills"],
};

describe("repeatedSuggestions", () => {
  it("matches a phone however it's written, with its country", () => {
    expect(repeatedSuggestions({ phone: "+919876543210", phone_country: "IN" }, state)).toEqual(["phone", "phone_country"]);
  });

  it("matches part of a suggested list in any case, not a list with something new", () => {
    expect(repeatedSuggestions({ top_skills: ["go"] }, state)).toEqual(["top_skills"]);
    expect(repeatedSuggestions({ top_skills: ["Go", "Rust"] }, state)).toEqual([]);
  });

  it("leaves confirmed values alone", () => {
    expect(repeatedSuggestions({ github_url: "https://github.com/a" }, state)).toEqual([]);
  });

  it("counts a list the user picked on a question card as confirmed", () => {
    const picked = ["Java", "Go"].join(", ");
    expect(repeatedSuggestions({ top_skills: ["Java", "Go"] }, state, picked)).toEqual([]);
    // One they didn't pick still needs a look.
    expect(repeatedSuggestions({ top_skills: ["Java", "Go"] }, state, "Java")).toEqual(["top_skills"]);
  });

  it("still holds a number the user didn't give", () => {
    expect(repeatedSuggestions({ phone: "+919876543210" }, state, "Java")).toEqual(["phone"]);
  });
});

describe("unsaidSkills", () => {
  it("keeps out skills the user wrote, in any case", () => {
    expect(unsaidSkills(["SQL", "Node.js", "C++"], "I know sql, node.js and c++.")).toEqual([]);
  });

  it("returns skills suggested from a role", () => {
    expect(unsaidSkills(["Data Analysis", "Excel"], "Analyst roles, full-time")).toEqual(["Data Analysis", "Excel"]);
  });

  it("doesn't find a skill inside another word or skill", () => {
    expect(unsaidSkills(["R", "Java", "C"], "React, JavaScript and C++")).toEqual(["R", "Java", "C"]);
  });
});
