import { describe, expect, it } from "vitest";
import { redactContactDetails } from "./contact-details";

describe("phone values in tool arguments and results (OB-SEC-007)", () => {
  it.each([
    '{"phone":"98765 43210"}',
    '{"phone": "020-7946-018"}',
    '{"text":"{\\"phone\\":\\"98765 43210\\"}"}',
    '{"phone":"+354 581 2345"}',
  ])("masks %s", (text) => {
    const masked = redactContactDetails(text);
    expect(masked).toContain("[phone]");
    expect(masked).not.toMatch(/43210|7946|581 2345/);
  });
});
