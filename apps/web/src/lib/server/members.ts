import "server-only";
import { getDb } from "@peregrine/database";
import { teamMembers, teams, workspaceMembers } from "@peregrine/database/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "./auth";

const removeSchema = z.object({ workspaceId: z.uuid(), userId: z.uuid() });

// Revokes a person's access to one workspace. The account and everything they
// authored stay intact, so history keeps its attribution and they can be invited back.
export async function removeWorkspaceMember(input: unknown) {
  const actor = await requireUser();
  const parsed = removeSchema.safeParse(input);
  if (!parsed.success) return { error: "Choose a valid workspace member." };
  const { workspaceId, userId } = parsed.data;
  if (userId === actor.id) return { error: "You cannot remove yourself from the workspace." };

  return getDb().transaction(async (tx) => {
    // Serialize removals so two admins cannot remove each other at the same time.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"members:" + workspaceId}, 0))`);
    const [actorMember] = await tx.select({ role: workspaceMembers.role }).from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, actor.id)));
    if (actorMember?.role !== "Admin") return { error: "Only workspace admins can remove members." };

    const workspaceTeams = tx.select({ id: teams.id }).from(teams).where(eq(teams.workspaceId, workspaceId));
    // Free up their unfinished tasks; completed and cancelled tasks keep their assignee for reports.
    await tx.execute(sql`
      update peregrine.issues i set
        assignee_ids = i.assignee_ids - ${userId}::text,
        assignee_id = case when i.assignee_id = ${userId}::uuid then ((i.assignee_ids - ${userId}::text) ->> 0)::uuid else i.assignee_id end,
        story_point_allocations = i.story_point_allocations - ${userId}::text
      from peregrine.teams t, peregrine.statuses s
      where t.id = i.team_id and t.workspace_id = ${workspaceId}::uuid
        and s.id = i.status_id and s.type not in ('completed', 'cancelled')
        and (i.assignee_id = ${userId}::uuid
          or i.assignee_ids @> jsonb_build_array(${userId}::text)
          or i.story_point_allocations ->> ${userId}::text is not null)`);
    await tx.delete(teamMembers).where(and(eq(teamMembers.userId, userId), inArray(teamMembers.teamId, workspaceTeams)));
    const removed = await tx.delete(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
      .returning({ userId: workspaceMembers.userId });
    if (!removed.length) return { error: "This person is no longer a member of the workspace." };
    return { success: true as const };
  });
}
