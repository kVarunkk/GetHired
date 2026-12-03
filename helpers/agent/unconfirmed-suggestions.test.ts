import { describe, expect, it } from "vitest";
import { repeatedSuggestions } from "./unconfirmed-suggestions";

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
});
