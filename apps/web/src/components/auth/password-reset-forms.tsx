"use client";

import { useActionState } from "react";
import { requestPasswordResetAction, resetPasswordAction } from "@/actions/password-reset-actions";
import { Input } from "@/components/ui/input";
import { PasswordField, SubmitButton } from "./auth-form-controls";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordResetAction, { error: "", sent: false });
  return (
    <form action={action} aria-label="Request a password reset" className="mt-6 space-y-4">
      {state.error && <p id="forgot-password-error" role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.sent && (
        <p role="status" className="text-sm">
          If an account exists for that email, we sent a password reset link. Check your spam folder too.
        </p>
      )}
      <div className="space-y-2">
        <label htmlFor="forgot-password-email" className="block text-sm font-medium">Email</label>
        <Input id="forgot-password-email" name="email" type="email" autoComplete="email" required maxLength={254}
          className="auth-input h-12" aria-describedby={state.error ? "forgot-password-error" : undefined} />
      </div>
      <SubmitButton label="Send reset link" pendingLabel="Sending email…" />
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, { error: "" });
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-2">
        <label htmlFor="auth-password" className="block text-sm font-medium">New password</label>
        <PasswordField autoComplete="new-password" describedBy={state.error ? "reset-password-error" : undefined} />
      </div>
      {state.error && <p id="reset-password-error" role="alert" className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton label="Reset password" pendingLabel="Resetting password…" />
    </form>
  );
}
