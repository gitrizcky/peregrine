import "server-only";
import { getDb } from "@peregrine/database";
import { cycles, labels, statuses, teamMembers, teams, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Transaction } from "./tasks";
import { defaultLabels, defaultStatuses, slugify } from "./defaults";

/** Cookie holding the slug of the workspace a browser opened last; login reopens it. */
export const lastWorkspaceCookie = "kanbankita_workspace";

export const workspaceNameSchema = z.string().trim().min(1).max(80);

/** Creates a workspace owned by the user, with the same starter team, workflow, labels, and sprint as registration. */
export async function createStarterWorkspace(tx: Transaction, owner: { id: string }, input: { name: string; slugBase: string }) {
  const [workspace] = await tx
    .insert(workspaces)
    .values({
      name: input.name,
      slug: `${slugify(input.slugBase)}-${crypto.randomUUID().slice(0, 6)}`,
      createdBy: owner.id,
    })
    .returning();

  await tx.insert(workspaceMembers).values({
    workspaceId: workspace.id,
    userId: owner.id,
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
    userId: owner.id,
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

  return { workspace, team, cycle, statuses: createdStatuses };
}

/** Workspaces the user belongs to, oldest membership first by workspace creation. */
export async function listUserWorkspaces(userId: string) {
  return getDb()
    .select({ slug: workspaces.slug, name: workspaces.name, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId))
    .orderBy(asc(workspaces.createdAt));
}

/** The page a workspace opens on: its first active team's tasks, or settings when it has no teams. */
export async function workspaceHomePath(slug: string, userId: string) {
  const [team] = await getDb()
    .select({ id: teams.id })
    .from(workspaces)
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, workspaces.id), eq(workspaceMembers.userId, userId)))
    .innerJoin(teams, eq(teams.workspaceId, workspaces.id))
    .where(eq(workspaces.slug, slug))
    .orderBy(asc(teams.archived), asc(teams.createdAt))
    .limit(1);
  return team ? `/${slug}/team/${team.id}/issues` : `/${slug}/settings#teams`;
}

/** Where a signed-in person lands: the workspace this browser used last, else their first, else workspace creation. */
export async function landingPath(userId: string, lastSlug: string | undefined) {
  const memberships = await listUserWorkspaces(userId);
  const workspace = memberships.find((item) => item.slug === lastSlug) ?? memberships[0];
  return workspace ? workspaceHomePath(workspace.slug, userId) : "/workspaces/new";
}
