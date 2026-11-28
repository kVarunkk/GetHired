// Which addresses may create an account. Client-safe: the sign-up form and the
// actions that create accounts share it. Signing in isn't affected.

export const PLUS_EMAIL_MESSAGE = "Email addresses with “+” can't be used to sign up.";

/**
 * A "+" before the @ is an alias of the same inbox, so one person could open
 * any number of accounts. Refused in production only; dev and tests use aliases
 * for test accounts.
 */
export function isBlockedSignupEmail(email: string) {
  if (process.env.NODE_ENV !== "production") return false;
  const trimmed = email.trim();
  return trimmed.slice(0, trimmed.lastIndexOf("@")).includes("+");
}
