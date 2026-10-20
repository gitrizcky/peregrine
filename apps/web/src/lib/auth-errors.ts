export type AuthMode = "login" | "register";

export type AuthErrorCode = "invalid-credentials" | "invalid-registration" | "account-exists";

export const authErrorMessages: Record<AuthErrorCode, string> = {
  "invalid-credentials": "That email and password don't match an account. Check them and try again.",
  "invalid-registration": "Enter your name, a valid email, and a password of at least 8 characters.",
  "account-exists": "An account with this email already exists. Log in instead.",
};

/** Maps the `?error=` query value written by the auth actions to a known error for the given page. */
export function normalizeAuthError(
  mode: AuthMode,
  value: string | string[] | undefined,
): AuthErrorCode | undefined {
  const raw = Array.isArray(value) ? value[0] : value;

  if (mode === "login" && raw === "invalid") return "invalid-credentials";
  if (mode === "register" && raw === "invalid") return "invalid-registration";
  if (mode === "register" && raw === "exists") return "account-exists";

  return undefined;
}
