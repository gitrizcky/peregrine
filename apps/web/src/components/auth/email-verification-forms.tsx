"use client";

import { useActionState } from "react";
import { resendVerificationAction, verifyEmailAction } from "@/actions/email-verification-actions";
import { Input } from "@/components/ui/input";
import { PasswordField, SubmitButton } from "./auth-form-controls";

export function VerifyEmailForm({ token }: { token: string }) {
  const [state, action] = useActionState(verifyEmailAction, { error: "" });
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton label="Verify email" pendingLabel="Verifying email…" />
    </form>
  );
}

export function ResendVerificationForm() {
  const [state, action] = useActionState(resendVerificationAction, { error: "", sent: false });
  return (
    <form action={action} aria-label="Resend verification email" className="mt-6 space-y-4">
      <p className="text-sm text-muted-foreground">Need a new link? Enter your account email and password. Check your spam folder too.</p>
      {state.error && <p id="resend-error" role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.sent && <p role="status" className="text-sm">Verification email sent. Your new link expires in 24 hours.</p>}
      <div className="space-y-2">
        <label htmlFor="resend-email" className="block text-sm font-medium">Email</label>
        <Input id="resend-email" name="email" type="email" autoComplete="email" required maxLength={254}
          className="auth-input h-12" aria-describedby={state.error ? "resend-error" : undefined} />
      </div>
      <div className="space-y-2">
        <label htmlFor="auth-password" className="block text-sm font-medium">Password</label>
        <PasswordField autoComplete="current-password" describedBy={state.error ? "resend-error" : undefined} />
      </div>
      <SubmitButton label="Resend verification email" pendingLabel="Sending email…" />
    </form>
  );
}
