export type AuthMode = "login" | "register";

export type AuthErrorCode = "invalid-credentials" | "invalid-registration" | "account-exists" | "email-unavailable" | "too-many-attempts" | "google-failed";

export const authErrorMessages: Record<AuthErrorCode, string> = {
  // Deliberately one message for wrong password, unknown email and Google-only accounts, so it reveals nothing about who is registered.
  "invalid-credentials": "That email and password don't match an account. Check them and try again. If you signed up with Google, use Continue with Google.",
  "google-failed": "We couldn't sign you in with Google. Try again, or use your email and password.",
  "too-many-attempts": "Too many sign-in attempts. Wait a few minutes, then try again.",
  "invalid-registration": "Enter your name, a valid email, and a password of at least 8 characters.",
  "account-exists": "An account with this email already exists. Log in instead.",
  "email-unavailable": "Email verification is not configured. Ask your administrator to check the email settings, then try again.",
};

/** Maps the `?error=` query value written by the auth actions to a known error for the given page. */
export function normalizeAuthError(
  mode: AuthMode,
  value: string | string[] | undefined,
): AuthErrorCode | undefined {
  const raw = Array.isArray(value) ? value[0] : value;

  // Auth.js sends cancelled, denied or unverified Google attempts to the login page with its own error codes.
  if (raw === "google" || raw === "AccessDenied" || raw === "OAuthCallbackError" || raw === "Configuration") return "google-failed";
  if (mode === "login" && raw === "invalid") return "invalid-credentials";
  if (mode === "login" && raw === "rate") return "too-many-attempts";
  if (mode === "register" && raw === "invalid") return "invalid-registration";
  if (mode === "register" && raw === "exists") return "account-exists";
  if (mode === "register" && raw === "email") return "email-unavailable";

  return undefined;
}
