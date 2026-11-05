import { emailConfig, sendEmail } from "./email";

export async function sendVerificationEmail(input: { email: string; name: string; token: string }) {
  const { origin } = emailConfig("verification");
  const url = new URL("/verify-email", origin);
  url.searchParams.set("token", input.token);
  await sendEmail({
    email: input.email,
    subject: "Verify your email address on KanbanKita",
    text: `Hi ${input.name},\n\nConfirm your email address to start using your KanbanKita workspace:\n${url.toString()}\n\nOpen the link and select Verify email. This link expires in 24 hours and can only be used once. After verifying, log in with your password.\n\nIf you didn't create this account, you can ignore this email.`,
  }, "verification");
}
