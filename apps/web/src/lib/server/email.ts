import { contact, owner } from "../marketing/site";

type EmailPurpose = "invitation" | "verification" | "password-reset";
export class EmailError extends Error {}

const purposeCopy: Record<EmailPurpose, { configuring: string; label: string; unreachable: string; rejected: string }> = {
  invitation: {
    configuring: "invitations are",
    label: "Invitation",
    unreachable: "The email service could not be reached. Please try inviting this person again.",
    rejected: "The invitation email could not be sent. Ask your administrator to check the Resend API key, sender domain, and email logs, then try again.",
  },
  verification: {
    configuring: "verification is",
    label: "Verification",
    unreachable: "The email service could not be reached. Please try resending your verification email.",
    rejected: "The verification email could not be sent. Please try again or ask your administrator to check the email configuration.",
  },
  "password-reset": {
    configuring: "password resets are",
    label: "Password reset",
    unreachable: "The email service could not be reached. Please try requesting another password reset email.",
    rejected: "The password reset email could not be sent. Please try again or ask your administrator to check the email configuration.",
  },
};

/** Appended to every email so recipients see who runs the service. */
const signature = `\n\n--\nKanbanKita is owned and operated by ${owner} (individual).\nSupport: ${contact}`;

export function emailConfig(purpose: EmailPurpose) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const appUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!apiKey || !from || !appUrl) {
    throw new EmailError(`Email ${purposeCopy[purpose].configuring} not configured. Ask your administrator to set RESEND_API_KEY, EMAIL_FROM, and APP_URL.`);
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
      body: JSON.stringify({ from, to: [input.email], subject: input.subject, text: input.text + signature }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new EmailError(purposeCopy[purpose].unreachable);
  }
  if (!response.ok) {
    console.error(`${purposeCopy[purpose].label} email rejected by Resend`, { status: response.status });
    throw new EmailError(purposeCopy[purpose].rejected);
  }
}
