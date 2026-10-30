"use server";

import { redirect } from "next/navigation";
import { EmailError } from "@/lib/server/email";
import { PasswordResetError, requestPasswordReset, resetPassword } from "@/lib/server/password-reset";

export async function requestPasswordResetAction(_previous: { error: string; sent: boolean }, formData: FormData) {
  try {
    await requestPasswordReset(formData.get("email"));
  } catch (error) {
    return { error: error instanceof PasswordResetError || error instanceof EmailError
      ? error.message : "The password reset email could not be sent. Please try again.", sent: false };
  }
  return { error: "", sent: true };
}

export async function resetPasswordAction(_previous: { error: string }, formData: FormData) {
  try {
    await resetPassword(String(formData.get("token") ?? ""), String(formData.get("password") ?? ""));
  } catch (error) {
    return { error: error instanceof PasswordResetError ? error.message : "Your password could not be reset. Please try again." };
  }
  redirect("/login?reset=1");
}
