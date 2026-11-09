"use server";

import { getDb } from "@peregrine/database";
import { teams, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, asc, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server/auth";
import { workspaceAccess } from "@/lib/server/tasks";
import { teamTransferSchema, transferTeamTx, type TeamTransferInput } from "@/lib/server/team-transfer";
import { z } from "zod";

export async function teamMoveDestinationsAction(teamId: string) {
  const actor = await requireUser();
  z.uuid().parse(teamId);
  const [team] = await getDb().select().from(teams).where(eq(teams.id, teamId));
  if (!team) throw new Error("Team not found.");
  const member = await workspaceAccess(actor.id, team.workspaceId, undefined, "read");
  if (member.role !== "Admin") throw new Error("Only workspace admins can move teams.");
  const destinations = await getDb().select({ id: workspaces.id, name: workspaces.name }).from(workspaces)
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(and(eq(workspaceMembers.userId, actor.id), eq(workspaceMembers.role, "Admin"), ne(workspaces.id, team.workspaceId))).orderBy(asc(workspaces.name));
  return { sourceId: team.workspaceId, destinations };
}

export async function previewTeamMoveAction(input: TeamTransferInput) {
  const actor = await requireUser();
  return getDb().transaction(tx => transferTeamTx(tx, actor.id, teamTransferSchema.parse(input)), { accessMode: "read only" });
}

export async function moveTeamAction(input: TeamTransferInput) {
  const actor = await requireUser();
  const result = await getDb().transaction(tx => transferTeamTx(tx, actor.id, teamTransferSchema.parse(input), true));
  revalidatePath("/", "layout");
  return { path: `/${result.destinationSlug}/team/${input.teamId}/issues` };
}
