type EmailPurpose = "invitation" | "verification";
export class EmailError extends Error {}

export function emailConfig(purpose: EmailPurpose) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const appUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!apiKey || !from || !appUrl) {
    throw new EmailError(`Email ${purpose === "invitation" ? "invitations are" : "verification is"} not configured. Ask your administrator to set RESEND_API_KEY, EMAIL_FROM, and APP_URL.`);
  }
  let url: URL;
  try { url = new URL(appUrl); } catch {
    throw new EmailError("APP_URL must be the public HTTPS address of this application.");
  }
  if (url.username || url.password || (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.protocol === "http:"))) {
    throw new EmailError("APP_URL must be the public HTTPS address of this application.");
  }
  return { apiKey, from, origin: url.origin };
}

export async function sendEmail(input: { email: string; subject: string; text: string }, purpose: EmailPurpose) {
  const { apiKey, from } = emailConfig(purpose);
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [input.email], subject: input.subject, text: input.text }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new EmailError(purpose === "invitation"
      ? "The email service could not be reached. Please try inviting this person again."
      : "The email service could not be reached. Please try resending your verification email.");
  }
  if (!response.ok) {
    console.error(`${purpose === "invitation" ? "Invitation" : "Verification"} email rejected by Resend`, { status: response.status });
    throw new EmailError(purpose === "invitation"
      ? "The invitation email could not be sent. Ask your administrator to check the Resend API key, sender domain, and email logs, then try again."
      : "The verification email could not be sent. Please try again or ask your administrator to check the email configuration.");
  }
}
