import { getDb } from "@peregrine/database";
import {
  cycles,
  labels,
  statuses,
  teamMembers,
  teams,
  users,
  workspaceMembers,
  workspaces,
} from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { hashPassword } from "./auth";
import { defaultLabels, defaultStatuses, slugify } from "./defaults";
import { emailConfig, EmailError } from "./email";
import { sendInitialVerification } from "./email-verification";
import { registrationSchema } from "../registration-validation";

export class RegistrationError extends Error {
  constructor(public code: "invalid" | "exists" | "email") { super(code); }
}

export async function registerUser(input: unknown) {
  const parsed = registrationSchema.safeParse(input);
  if (!parsed.success) throw new RegistrationError("invalid");
  const { name, email, password } = parsed.data;

  const db = getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);

  if (existing) {
    throw new RegistrationError("exists");
  }

  try { emailConfig("verification"); } catch (error) {
    if (error instanceof EmailError) throw new RegistrationError("email");
    throw error;
  }
  const passwordHash = await hashPassword(password);
  const baseSlug = slugify(email.split("@")[0] ?? name);
  const workspaceSlug = `${baseSlug}-${crypto.randomUUID().slice(0, 6)}`;

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email,
        name,
        passwordHash,
        avatarUrl: initials(name),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC",
      })
      .onConflictDoNothing({ target: users.email })
      .returning();
    if (!user) throw new RegistrationError("exists");

    const [workspace] = await tx
      .insert(workspaces)
      .values({
        name: `${name.split(" ")[0] ?? "My"} Workspace`,
        slug: workspaceSlug,
        createdBy: user.id,
      })
      .returning();

    await tx.insert(workspaceMembers).values({
      workspaceId: workspace.id,
      userId: user.id,
      role: "Admin",
    });

    const [team] = await tx
      .insert(teams)
      .values({
        workspaceId: workspace.id,
        name: "Engineering",
        identifier: "ENG",
      })
      .returning();

    await tx.insert(teamMembers).values({
      teamId: team.id,
      userId: user.id,
      role: "Admin",
    });

    const createdStatuses = await tx
      .insert(statuses)
      .values(defaultStatuses.map((status) => ({ ...status, teamId: team.id })))
      .returning();

    await tx.insert(labels).values(defaultLabels.map((label) => ({ ...label, teamId: team.id })));

    const now = new Date();
    const endsAt = new Date(now);
    endsAt.setDate(endsAt.getDate() + 14);

    const [cycle] = await tx
      .insert(cycles)
      .values({
        teamId: team.id,
        name: "Sprint 1",
        startsAt: now.toISOString().slice(0, 10),
        endsAt: endsAt.toISOString().slice(0, 10),
      })
      .returning();

    return { user, workspace, team, cycle, statuses: createdStatuses };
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
