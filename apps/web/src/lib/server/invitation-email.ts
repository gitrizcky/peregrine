import { emailConfig, sendEmail } from "./email";

export function invitationEmailConfig() {
  return emailConfig("invitation");
}

export async function sendInvitationEmail(input: {
  email: string; name: string; teamName: string; inviterName: string; token: string;
}) {
  const { origin } = invitationEmailConfig();
  const url = new URL("/invite", origin);
  url.searchParams.set("token", input.token);
  await sendEmail({
    email: input.email,
    subject: `You're invited to ${input.teamName} on KanbanKita`,
    text: `Hi ${input.name},\n\n${input.inviterName} invited you to join ${input.teamName} on KanbanKita.\n\nAccept your invitation:\n${url.toString()}\n\nThis link expires in 7 days and can only be used once. If you already have an account, use your existing password. Otherwise, create a password when accepting.\n\nIf you weren't expecting this invitation, you can ignore this email.`,
  }, "invitation");
}
