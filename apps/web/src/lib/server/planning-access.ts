import "server-only";
import { getDb } from "@peregrine/database";
import { teams, workspaceMembers } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "./auth";
import { dateValid } from "@/lib/reporting/model";
export function validateDates(start?: string | null, end?: string | null) {
  if ((start && !dateValid(start)) || (end && !dateValid(end)))
    throw new Error("Enter valid dates.");
  if (start && end && start > end)
    throw new Error("Start date must be on or before the end date.");
}
export async function requireTeamAccess(teamId: string) {
  const user = await requireUser();
  const [row] = await getDb()
    .select({ id: teams.id })
    .from(teams)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, teams.workspaceId),
        eq(workspaceMembers.userId, user.id),
      ),
    )
    .where(eq(teams.id, teamId));
  if (!row) throw new Error("Team not found or access denied.");
  return user;
}
/** Team settings (rename, archive, delete) are reserved for admins of the team's workspace, like creating a team. */
export async function requireWorkspaceAdminForTeam(teamId: string) {
  const user = await requireUser();
  const id = z.uuid().parse(teamId);
  const [row] = await getDb()
    .select({ role: workspaceMembers.role })
    .from(teams)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, teams.workspaceId),
        eq(workspaceMembers.userId, user.id),
      ),
    )
    .where(eq(teams.id, id));
  if (row?.role !== "Admin") throw new Error("Only workspace admins can change this team.");
  return user;
}
