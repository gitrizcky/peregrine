"use client";

import { useActionState } from "react";
import { acceptInvitationAction } from "@/actions/invitation-actions";
import { PasswordField, SubmitButton } from "./auth-form-controls";

export function InvitationForm({ token }: { token: string }) {
  const [state, action] = useActionState(acceptInvitationAction, { error: "" });
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <p id="invitation-password-hint" className="text-sm text-muted-foreground">
        Already have an account? Enter your existing password. Otherwise, create a password with at least 8 characters.
      </p>
      <label htmlFor="auth-password" className="block text-sm font-medium">Password</label>
      <PasswordField autoComplete="new-password" describedBy="invitation-password-hint" />
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <SubmitButton label="Accept invitation" pendingLabel="Joining…" />
    </form>
  );
}
