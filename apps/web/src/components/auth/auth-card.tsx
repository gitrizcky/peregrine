import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { googleSignInAction, loginAction, signupAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authErrorMessages, type AuthErrorCode, type AuthMode } from "@/lib/auth-errors";
import { PasswordField, SubmitButton } from "./auth-form-controls";
import { BrandMark } from "@/components/marketing/brand-mark";
import { TemplatePicker } from "./template-picker";
import { FeatureTour } from "./feature-tour";

const ERROR_ID = "auth-error";

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

export function AuthCard({ mode, error, verified = false, reset = false, next }: { mode: AuthMode; error?: AuthErrorCode; verified?: boolean; reset?: boolean; next?: string }) {
  const isRegister = mode === "register";
  const describedBy = error ? ERROR_ID : undefined;
  const nameInvalid = error === "invalid-registration";
  const emailInvalid = error !== undefined && error !== "email-unavailable" && error !== "too-many-attempts";
  const passwordInvalid = error === "invalid-credentials" || error === "invalid-registration";

  return (
    // `dark` is scoped to the auth pages so the saved workspace theme stays untouched.
    <main className="dark auth-shell flex-1">
      <div className="mx-auto grid w-full max-w-[1280px] gap-5 px-4 py-6 sm:gap-8 sm:px-6 sm:py-10 lg:min-h-dvh lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center lg:gap-12 lg:px-10 lg:py-12">
        <section aria-labelledby="auth-title" className="lg:order-2">
          <div className="auth-panel mx-auto w-full max-w-[28rem] rounded-2xl border p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
                <BrandMark />
              </span>
              <span className="text-[15px] font-semibold tracking-tight">KanbanKita</span>
            </div>

            <h1 id="auth-title" className="mt-8 text-[1.75rem] font-semibold tracking-tight">
              {isRegister ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isRegister
                ? "Set up a private workspace for your team in under a minute."
                : "Log in to pick up your tasks, projects, and sprints."}
            </p>

            {verified && !isRegister && (
              <p role="status" className="mt-6 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-3 text-sm">
                Your email is verified. Log in to continue.
              </p>
            )}

            {reset && !isRegister && (
              <p role="status" className="mt-6 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-3 text-sm">
                Your password has been reset. Log in with your new password.
              </p>
            )}

            {error && (
              <div
                id={ERROR_ID}
                role="alert"
                className="mt-6 flex gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm leading-5 text-foreground"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <p>
                  {authErrorMessages[error]}
                  {error === "account-exists" && (
                    <>
                      {" "}
                      <Link href="/login" className="font-medium text-primary underline underline-offset-4">
                        Go to log in
                      </Link>
                    </>
                  )}
                </p>
              </div>
            )}

            <form action={googleSignInAction} className="mt-6">
              {next && <input type="hidden" name="next" value={next} />}
              <Button type="submit" variant="outline" className="h-12 w-full gap-2.5 rounded-lg text-[15px] font-medium md:h-12">
                <GoogleLogo />
                Continue with Google
              </Button>
            </form>

            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
              <span className="h-px flex-1 bg-border/70" />
              or
              <span className="h-px flex-1 bg-border/70" />
            </div>

            <form action={isRegister ? signupAction : loginAction} className="space-y-5">
              {next && <input type="hidden" name="next" value={next} />}
              {isRegister && (
                <div className="space-y-2">
                  <label htmlFor="auth-name" className="block text-sm font-medium">
                    Display name
                  </label>
                  <Input
                    id="auth-name"
                    className="auth-input h-12 px-3.5 text-base md:h-12 md:text-[15px]"
                    name="name"
                    placeholder="Maya Chen"
                    autoComplete="name"
                    required
                    aria-invalid={nameInvalid || undefined}
                    aria-describedby={nameInvalid ? describedBy : undefined}
                  />
                </div>
              )}
              <div className="space-y-2">
                <label htmlFor="auth-email" className="block text-sm font-medium">
                  Email
                </label>
                <Input
                  id="auth-email"
                  className="auth-input h-12 px-3.5 text-base md:h-12 md:text-[15px]"
                  name="email"
                  type="email"
                  placeholder="you@company.com"
                  autoComplete="email"
                  required
                  aria-invalid={emailInvalid || undefined}
                  aria-describedby={emailInvalid ? describedBy : undefined}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="block text-sm font-medium">
                    Password
                  </label>
                  {!isRegister && (
                    <Link
                      href="/forgot-password"
                      className="rounded-sm text-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <PasswordField
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  invalid={passwordInvalid}
                  describedBy={[isRegister ? "auth-password-hint" : null, passwordInvalid ? describedBy : null].filter(Boolean).join(" ") || undefined}
                />
                {isRegister && (
                  <p id="auth-password-hint" className="text-xs text-muted-foreground">
                    Use at least 8 characters.
                  </p>
                )}
              </div>
              {isRegister && <TemplatePicker idPrefix="register-template" />}
              {isRegister && <p className="text-xs text-muted-foreground">We’ll email you a confirmation link. Verify your email before logging in.</p>}
              <div className="pt-1">
                <SubmitButton
                  label={isRegister ? "Create account" : "Log in"}
                  pendingLabel={isRegister ? "Creating account…" : "Logging in…"}
                />
              </div>
            </form>

            <p className="mt-6 border-t border-border/70 pt-5 text-center text-sm text-muted-foreground">
              {isRegister ? "Already have an account?" : "New to KanbanKita?"}{" "}
              <Link
                className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60"
                href={isRegister ? "/login" : "/register"}
              >
                {isRegister ? "Log in" : "Create an account"}
              </Link>
            </p>
          </div>
        </section>

        <FeatureTour className="lg:order-1" />
      </div>
    </main>
  );
}
