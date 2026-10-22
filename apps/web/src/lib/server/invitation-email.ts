export function invitationEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const appUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!apiKey || !from || !appUrl) {
    throw new Error("Email invitations are not configured. Ask your administrator to set RESEND_API_KEY, EMAIL_FROM, and APP_URL.");
  }
  const url = new URL(appUrl);
  if (url.username || url.password || (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.protocol === "http:"))) {
    throw new Error("APP_URL must be the public HTTPS address of this application.");
  }
  return { apiKey, from, origin: url.origin };
}

export async function sendInvitationEmail(input: {
  email: string; name: string; teamName: string; inviterName: string; token: string;
}) {
  const { apiKey, from, origin } = invitationEmailConfig();
  const url = new URL("/invite", origin);
  url.searchParams.set("token", input.token);
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [input.email],
        subject: `You're invited to ${input.teamName} on PMFlow`,
        text: `Hi ${input.name},\n\n${input.inviterName} invited you to join ${input.teamName} on PMFlow.\n\nAccept your invitation:\n${url.toString()}\n\nThis link expires in 7 days and can only be used once. If you already have an account, use your existing password. Otherwise, create a password when accepting.\n\nIf you weren't expecting this invitation, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("The email service could not be reached. Please try inviting this person again.");
  }
  if (!response.ok) {
    console.error("Invitation email rejected by Resend", { status: response.status });
    throw new Error("The invitation email could not be sent. Ask your administrator to check the Resend API key, sender domain, and email logs, then try again.");
  }
}
