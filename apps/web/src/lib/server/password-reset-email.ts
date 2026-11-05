import { emailConfig, sendEmail } from "./email";

export async function sendPasswordResetEmail(input: { email: string; name: string; token: string }) {
  const { origin } = emailConfig("password-reset");
  const url = new URL("/reset-password", origin);
  url.searchParams.set("token", input.token);
  await sendEmail({
    email: input.email,
    subject: "Reset your KanbanKita password",
    text: `Hi ${input.name},\n\nWe received a request to reset the password for your KanbanKita account. Choose a new password:\n${url.toString()}\n\nThis link expires in 1 hour and can only be used once.\n\nIf you didn't request this, you can ignore this email — your password will not change.`,
  }, "password-reset");
}
