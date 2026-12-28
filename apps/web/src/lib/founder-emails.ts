/** Whether an email is listed in FOUNDER_EMAILS (comma-separated). An empty or missing list allows nobody. */
export function isFounderEmail(email: string, list = process.env.FOUNDER_EMAILS) {
  const allowed = (list ?? "").split(/[\s,;]+/).map((item) => item.toLowerCase()).filter((item) => item.includes("@"));
  return allowed.includes(email.trim().toLowerCase());
}

/** Normal sessions last 30 days; the dashboard asks for a login newer than this. */
export const founderSessionMs = 12 * 60 * 60 * 1000;
