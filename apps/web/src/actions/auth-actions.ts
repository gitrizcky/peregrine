"use server";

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
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { clearSession, createSession, hashPassword, verifyPassword } from "@/lib/server/auth";
import { defaultLabels, defaultStatuses, slugify } from "@/lib/server/defaults";

export async function signupAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name || !email || password.length < 8) {
    redirect("/register?error=invalid");
  }

  const db = getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);

  if (existing) {
    redirect("/register?error=exists");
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
      .returning();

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

  await createSession(created.user.id);
  if ((await cookies()).get("pmflow_analytics")?.value === "granted") (await cookies()).set("pmflow_signup", created.user.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  redirect(`/${created.workspace.slug}/team/${created.team.id}/issues`);
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    redirect("/login?error=invalid");
  }

  // Each browser keeps its own session so signing in on another device stays independent.
  await createSession(user.id);

  const [workspace] = await db
    .select({ slug: workspaces.slug, teamId: teams.id })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .innerJoin(teams, eq(teams.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, user.id))
    .limit(1);

  redirect(workspace ? `/${workspace.slug}/team/${workspace.teamId}/issues` : "/");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
