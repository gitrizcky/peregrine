import "server-only";
import { getDb } from "@peregrine/database";
import { teams, workspaceMembers } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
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
