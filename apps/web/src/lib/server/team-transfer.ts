import "server-only";
import { canReceivePoints } from "@peregrine/types";
import { cycles, issues, projects, reportingEvents, sprintCapacities, teamInvitations, teamMembers, teams, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, count, eq, gt, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { workspaceWritable } from "./billing-account";
import { lockEstimationWorkspace } from "./estimation";
import { lockScheduleTeam } from "./scheduling";
import { workspaceAccess, type Transaction } from "./tasks";

export const teamTransferSchema = z.object({ teamId: z.uuid(), sourceId: z.uuid(), destinationId: z.uuid() }).strict();
export type TeamTransferInput = z.infer<typeof teamTransferSchema>;

// Both preview and execution use the same checks. No workspace memberships are granted by a move.
// Preview takes no locks, so it never blocks other writers; execution rechecks everything under lock.
export async function transferTeamTx(tx: Transaction, actor: string, input: TeamTransferInput, apply = false) {
  const { teamId, sourceId, destinationId } = teamTransferSchema.parse(input);
  if (sourceId === destinationId) throw new Error("Choose another workspace.");
  for (const id of [sourceId, destinationId].sort()) {
    if (apply) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"members:" + id}, 0))`);
      await lockEstimationWorkspace(tx, id);
    }
    // Read access suffices: a read-only destination is reported as a blocker, and moving work out of a read-only source is allowed.
    const member = await workspaceAccess(actor, id, tx, "read");
    if (member.role !== "Admin") throw new Error("You must be a workspace admin in both workspaces.");
  }
  // Lock workspace rows before the team, matching classification activation.
  const workspaceQuery = tx.select().from(workspaces).where(inArray(workspaces.id, [sourceId, destinationId])).orderBy(workspaces.id);
  const workspaceRows = apply ? await workspaceQuery.for("update") : await workspaceQuery;
  if (apply) await lockScheduleTeam(tx, teamId);
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId));
  if (!team || team.workspaceId !== sourceId) throw new Error("This team has moved or is no longer in this workspace. Reload settings.");
  const source = workspaceRows.find(row => row.id === sourceId)!;
  const destination = workspaceRows.find(row => row.id === destinationId)!;
  const blockers: string[] = [];
  // Moving work out of a read-only workspace is allowed; moving it into one is not.
  if (!(await workspaceWritable(destinationId, tx))) blockers.push("The destination workspace is read-only on its billing plan. Upgrade, or choose which workspaces stay active, first.");
  const [conflict] = await tx.select({ id: teams.id }).from(teams).where(and(eq(teams.workspaceId, destinationId), eq(teams.identifier, team.identifier), ne(teams.id, teamId)));
  if (conflict) blockers.push(`The destination already has a team with identifier ${team.identifier}. Change one team's identifier first.`);
  if (!!source.classificationActivatedAt !== !!destination.classificationActivatedAt) blockers.push("Both workspaces must use the same work classification setting. Activate classification in the other workspace first.");
  const members = await tx.select({ id: teamMembers.userId, name: users.name, capacity: teamMembers.defaultSprintCapacity }).from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId)).where(eq(teamMembers.teamId, teamId));
  const destinationMembers = await tx.select().from(workspaceMembers).where(eq(workspaceMembers.workspaceId, destinationId));
  const destinationById = new Map(destinationMembers.map(member => [member.userId, member]));
  const missing = members.filter(member => !destinationById.has(member.id));
  if (missing.length) blockers.push(`Add these team members to the destination workspace first: ${missing.map(member => member.name).join(", ")}.`);
  const taskRows = await tx.select().from(issues).where(eq(issues.teamId, teamId));
  const projectRows = await tx.select().from(projects).where(eq(projects.teamId, teamId));
  // Capacity is validated only when written, so finished sprints keep their history regardless of roles.
  const capacities = await tx.select({ userId: sprintCapacities.userId, capacity: sprintCapacities.capacity }).from(sprintCapacities).innerJoin(cycles, eq(cycles.id, sprintCapacities.cycleId)).where(and(eq(cycles.teamId, teamId), gte(cycles.endsAt, sql`current_date`)));
  const pointRecipients = new Set(taskRows.flatMap(task => Object.keys(task.storyPointAllocations)));
  const capacityRecipients = new Set([...members.filter(member => member.capacity !== null).map(member => member.id), ...capacities.filter(item => item.capacity !== null).map(item => item.userId)]);
  const missingIds = new Set(missing.map(member => member.id));
  const referencedUsers = new Set([...taskRows.flatMap(task => [...task.assigneeIds, ...(task.assigneeId ? [task.assigneeId] : [])]), ...pointRecipients, ...capacityRecipients]);
  for (const project of projectRows) if (project.leadId) referencedUsers.add(project.leadId);
  // Report each absent person once; role checks apply only to people already in the destination.
  if ([...referencedUsers].some(id => !destinationById.has(id) && !missingIds.has(id))) blockers.push("Some task assignees, point recipients or project leads are not destination workspace members. Add them there or reassign the work first.");
  const lacksRole = (id: string) => destinationById.has(id) && !canReceivePoints(destinationById.get(id)!.jobRole);
  if ([...pointRecipients].some(lacksRole)) blockers.push("Some point recipients need the Tech Lead or Developer job role in the destination workspace. Update their roles there first.");
  if ([...capacityRecipients].some(lacksRole)) blockers.push("Members with sprint capacity need the Tech Lead or Developer job role in the destination workspace. Update their roles there first.");
  const [{ pending }] = await tx.select({ pending: count() }).from(teamInvitations).where(and(eq(teamInvitations.teamId, teamId), isNull(teamInvitations.acceptedAt), gt(teamInvitations.expiresAt, new Date())));
  if (pending) blockers.push("This team has open invitations. Have invitees accept them, or expire them under Settings → team → Invitations, before moving.");
  // Relations must not become a path to data in another workspace.
  const links = await tx.execute(sql`select 1 from peregrine.issue_relations r
    join peregrine.issues a on a.id=r.issue_id join peregrine.issues b on b.id=r.related_issue_id
    where (a.team_id=${teamId}::uuid and b.team_id<>${teamId}::uuid)
       or (b.team_id=${teamId}::uuid and a.team_id<>${teamId}::uuid) limit 1`);
  if (links.length) blockers.push("Remove links between this team's tasks and other teams' tasks before moving.");
  const [{ sprintCount }] = await tx.select({ sprintCount: count() }).from(cycles).where(eq(cycles.teamId, teamId));
  if (apply) {
    if (blockers.length) throw new Error(blockers.join("\n"));
    await tx.update(teams).set({ workspaceId: destinationId }).where(eq(teams.id, teamId));
    // Include deleted entities: their snapshots still identify the original team.
    await tx.update(reportingEvents).set({ workspaceId: destinationId }).where(and(
      eq(reportingEvents.workspaceId, sourceId),
      sql`(${reportingEvents.data}->>'teamId' = ${teamId}
        or ${reportingEvents.data}->>'team_id' = ${teamId}
        or ${reportingEvents.data}->'current'->>'team_id' = ${teamId}
        or ${reportingEvents.data}->'previous'->>'team_id' = ${teamId}
        or (${reportingEvents.entityType} = 'sprint_capacity' and ${reportingEvents.entityId} in
          (select entity_id from peregrine.reporting_events where workspace_id=${sourceId}::uuid
             and entity_type='cycle' and data->>'team_id'=${teamId})))`,
    ));
  }
  return { teamName: team.name, destinationName: destination.name, destinationSlug: destination.slug, tasks: taskRows.length, projects: projectRows.length, sprints: sprintCount, members: members.length, blockers };
}
