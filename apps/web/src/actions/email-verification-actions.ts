"use server";

import { redirect } from "next/navigation";
import { EmailError } from "@/lib/server/email";
import { EmailVerificationError, resendVerification, verifyEmail } from "@/lib/server/email-verification";

export async function verifyEmailAction(_previous: { error: string }, formData: FormData) {
  try {
    await verifyEmail(String(formData.get("token") ?? ""));
  } catch (error) {
    return { error: error instanceof EmailVerificationError ? error.message : "Your email could not be verified. Please try again." };
  }
  redirect("/login?verified=1");
}

export async function resendVerificationAction(_previous: { error: string; sent: boolean }, formData: FormData) {
  try {
    await resendVerification({ email: formData.get("email"), password: formData.get("password") });
    return { error: "", sent: true };
  } catch (error) {
    return { error: error instanceof EmailVerificationError || error instanceof EmailError
      ? error.message : "The verification email could not be sent. Please try again.", sent: false };
  }
}
