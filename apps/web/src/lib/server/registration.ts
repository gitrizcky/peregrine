import { getDb } from "@peregrine/database";
import { emailColumns, emailHash } from "@peregrine/database/email-crypto";
import { users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { hashPassword } from "./auth";
import { emailConfig, EmailError } from "./email";
import { sendInitialVerification } from "./email-verification";
import { registrationSchema } from "../registration-validation";
import { createStarterWorkspace } from "./workspaces";

export class RegistrationError extends Error {
  constructor(public code: "invalid" | "exists" | "email") { super(code); }
}

export async function registerUser(input: unknown) {
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success) throw new RegistrationError("invalid");
  const { name, email, password, template } = parsed.data;

  const db = getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.emailHash, emailHash(email))).limit(1);

  if (existing) {
    throw new RegistrationError("exists");
  }

  try { emailConfig("verification"); } catch (error) {
    if (error instanceof EmailError) throw new RegistrationError("email");
    throw error;
  }
  const passwordHash = await hashPassword(password);

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        ...emailColumns(email),
        name,
        passwordHash,
        avatarUrl: initials(name),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC",
      })
      .onConflictDoNothing({ target: users.emailHash })
      .returning();
    if (!user) throw new RegistrationError("exists");

    const starter = await createStarterWorkspace(tx, user, {
      name: `${name.split(" ")[0] ?? "My"} Workspace`,
      slugBase: email.split("@")[0] ?? name,
      templateId: template,
      includeExamples: true,
    });
    return { user, ...starter };
  });

  try {
    await sendInitialVerification(created.user);
    return { ...created, emailSent: true };
  } catch {
    // Account creation is committed; the password-protected resend flow recovers it.
    return { ...created, emailSent: false };
  }
}
function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
