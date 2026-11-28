import { afterEach, describe, expect, it, vi } from "vitest";
import { isBlockedSignupEmail } from "./signup-email";

afterEach(() => vi.unstubAllEnvs());

describe("isBlockedSignupEmail", () => {
  it.each(["me+1@gmail.com", " Me+jobs@Acme.com ", "+me@acme.com"])("refuses %s in production", (email) => {
    vi.stubEnv("NODE_ENV", "production");
    expect(isBlockedSignupEmail(email)).toBe(true);
  });

  it.each(["me@gmail.com", "first.last@acme.com", "me@ac+me.com"])("allows %s in production", (email) => {
    vi.stubEnv("NODE_ENV", "production");
    expect(isBlockedSignupEmail(email)).toBe(false);
  });

  it.each(["development", "test"] as const)("allows aliases in %s", (env) => {
    vi.stubEnv("NODE_ENV", env);
    expect(isBlockedSignupEmail("me+1@gmail.com")).toBe(false);
  });
});
