"use server";

import { ensureEpicStatuses } from "@/lib/server/classification";
import { detachDeletedChildren } from "@/lib/server/work-hierarchy";
import { getDb } from "@peregrine/database";
import {
  attachments,
  checklistItems,
  comments,
  cycleIssues,
  cycles,
  displayPreferences,
  issues,
  issueRelations,
  labels,
  projects,
  savedFilters,
  statuses,
  teamMembers,
  teams,
  workspaces,
} from "@peregrine/database/schema";
import { relationTypeSchema, type IssuePriority, type ProjectStatus, type RelationType, type Role, type StatusType } from "@peregrine/types";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { safeDocumentUrl } from "@/lib/import/clickup";
import { requireUser } from "@/lib/server/auth";
import { requireTeamAccess, requireWorkspaceAdminForTeam, validateDates } from "@/lib/server/planning-access";
import { createTaskTx, updateTaskTx, commentTx, taskAccess, workspaceAccess } from "@/lib/server/tasks";
import { ServiceError } from "@/lib/server/errors";
import { deleteObject } from "@/lib/server/storage";
import { inviteToTeam } from "@/lib/server/invitations";
import { removeWorkspaceMember } from "@/lib/server/members";
import { workspaceTemplateSchema } from "@/lib/registration-validation";
import { createStarterWorkspace, lastWorkspaceCookie, workspaceNameSchema } from "@/lib/server/workspaces";
import { lockScheduleTeam, recalculateProjects } from "@/lib/server/scheduling";
import { applyTemplateTx } from "@/lib/server/workflow-templates";
import { copySprintCapacities, lockEstimationWorkspace } from "@/lib/server/estimation";
import { defaultTemplateId } from "@/lib/workflow/templates";

type CreateIssueInput = {
  workType?: import("@peregrine/types").WorkType;
  storyPoints?: number | null;
  storyPointAllocations?: Record<string, number>;
  assigneeIds?: string[];
  teamId: string;
  title: string;
  description?: string;
  priority: IssuePriority;
  statusId: string;
  assigneeId?: string | null;
  projectId?: string | null;
  dueDate?: string | null;
  plannedStart?: string | null;
  labelIds?: string[];
  parentId?: string | null;
};

export async function createIssueAction(input: CreateIssueInput) {
  const user = await requireUser();
  const result = await getDb().transaction(async (tx) => {
    const issue = await createTaskTx(tx, user.id, input);
    return { issue, checklistItems: await seededChecklist(tx, issue.id) };
  });
  revalidatePath("/", "layout");
  return result;
}

export async function createIssueWithSubIssueAction(input: {
  issue: CreateIssueInput;
  subIssue: Omit<CreateIssueInput, "teamId" | "parentId">;
}) {
  const user = await requireUser();
  const result = await getDb().transaction(async (tx) => {
    const parent = await createTaskTx(tx, user.id, input.issue);
    const child = await createTaskTx(tx, user.id, { ...input.subIssue, teamId: input.issue.teamId, parentId: parent.id });
    return { issues: [parent, child], checklistItems: await seededChecklist(tx, parent.id) };
  });
  revalidatePath("/", "layout");
  return result;
}

function seededChecklist(tx: Pick<ReturnType<typeof getDb>, "select">, issueId: string) {
  return tx
    .select({ id: checklistItems.id, issueId: checklistItems.issueId, text: checklistItems.text, checked: checklistItems.checked, position: checklistItems.position })
    .from(checklistItems)
    .where(eq(checklistItems.issueId, issueId))
    .orderBy(checklistItems.position);
}

export async function updateIssueAction(issueId: string, patch: import("@peregrine/types/tasks").TaskPatch) {
  const user = await requireUser();
  const issue = await getDb().transaction((tx) => updateTaskTx(tx, user.id, issueId, patch));
  revalidatePath("/", "layout");
  return issue;
}

export async function deleteIssueAction(issueId: string) {
  const user = await requireUser();
  await taskAccess(user.id, issueId);
  await getDb().transaction(async (tx) => {
    const task = await taskAccess(user.id, issueId, tx);
    const [team] = await tx.select().from(teams).where(eq(teams.id,task.teamId));
    if (team.archived) throw new Error("Archived teams cannot be edited.");
    await lockScheduleTeam(tx,task.teamId);
    await detachDeletedChildren(tx, [issueId]);
    await tx.delete(comments).where(eq(comments.issueId, issueId));
    await tx.delete(cycleIssues).where(eq(cycleIssues.issueId, issueId));
    await tx
      .delete(issueRelations)
      .where(or(eq(issueRelations.issueId, issueId), eq(issueRelations.relatedIssueId, issueId)));

    await tx.delete(issues).where(eq(issues.id, issueId));
    await recalculateProjects(tx,user.id,[task.projectId]);
  });
  revalidatePath("/", "layout");
}

export async function addCommentAction(issueId: string, body: string, mentionUserIds: string[] = []) {
  const user = await requireUser();
  if (!body.trim()) return null;
  const comment = await getDb().transaction((tx) => commentTx(tx, user.id, issueId, { body, mentionUserIds }));
  revalidatePath("/", "layout");
  return comment;
}

export async function deleteCommentAction(commentId: string) {
  const user = await requireUser();
  const [comment] = await getDb().select().from(comments).where(eq(comments.id, commentId));
  if (!comment) return;
  await taskAccess(user.id, comment.issueId);
  if (comment.userId !== user.id) throw new Error("Only the author can delete this comment.");
  await getDb().delete(comments).where(eq(comments.id, commentId));
  revalidatePath("/", "layout");
}

export async function saveFilterAction(teamId: string, name: string, filters: Record<string, string[]>) {
  const user = await requireUser();

  const [savedFilter] = await getDb()
    .insert(savedFilters)
    .values({
      userId: user.id,
      teamId,
      name,
      filterJson: filters,
    })
    .onConflictDoUpdate({
      target: [savedFilters.userId, savedFilters.teamId, savedFilters.name],
      set: { filterJson: filters },
    })
    .returning();

  revalidatePath("/", "layout");
  return {
    id: savedFilter.id,
    userId: savedFilter.userId,
    teamId: savedFilter.teamId,
    name: savedFilter.name,
    filters: savedFilter.filterJson,
  };
}

export async function createTeamAction(workspaceId: string, name: string, identifier: string, templateId = defaultTemplateId) {
  const user = await requireUser();
  const result = await getDb().transaction(async (tx) => {
    const member = await workspaceAccess(user.id, workspaceId, tx);
    if (member.role !== "Admin") throw new Error("Only workspace admins can create teams.");
    await lockEstimationWorkspace(tx, workspaceId);
    const [createdTeam] = await tx.insert(teams).values({ workspaceId, name, identifier }).returning();
    const [createdTeamMember] = await tx
      .insert(teamMembers)
      .values({ teamId: createdTeam.id, userId: user.id, role: "Admin" })
      .returning();
    const applied = await applyTemplateTx(tx, createdTeam.id, templateId);
    const [workspace] = await tx.select().from(workspaces).where(eq(workspaces.id, workspaceId));
    if (workspace.classificationActivatedAt) await ensureEpicStatuses(tx, createdTeam.id);
    const allStatuses = await tx.select().from(statuses).where(eq(statuses.teamId, createdTeam.id));
    return { ...applied, statuses: allStatuses, teamMember: createdTeamMember };
  });
  revalidatePath("/", "layout");
  return result;
}

export async function inviteTeamMemberAction(input: {
  teamId: string;
  name: string;
  email: string;
  role?: Role;
}) {
  return inviteToTeam(input);
}

export async function createWorkspaceAction(formData: FormData) {
  const user = await requireUser();
  const name = workspaceNameSchema.safeParse(formData.get("name"));
  if (!name.success) redirect("/workspaces/new?error=name");
  const template = workspaceTemplateSchema.safeParse(formData.get("template") || undefined);
  if (!template.success) redirect("/workspaces/new?error=template");
  let created;
  try {
    created = await getDb().transaction((tx) =>
      createStarterWorkspace(tx, user, { name: name.data, slugBase: name.data, templateId: template.data, includeExamples: true }),
    );
  } catch (error) {
    if (error instanceof ServiceError && error.code === "WORKSPACE_LIMIT") redirect("/workspaces/new?error=limit");
    throw error;
  }
  const { workspace, team } = created;
  (await cookies()).set(lastWorkspaceCookie, workspace.slug, { sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  redirect(`/${workspace.slug}/team/${team.id}/issues`);
}

export async function removeWorkspaceMemberAction(workspaceId: string, userId: string) {
  const result = await removeWorkspaceMember({ workspaceId, userId });
  if (!("error" in result)) revalidatePath("/", "layout");
  return result;
}

export async function deleteTeamAction(teamId: string) {
  // Deleting cascades to every issue, project, sprint and label in the team, so only workspace admins may do it.
  await requireWorkspaceAdminForTeam(teamId);
  await getDb().delete(teams).where(eq(teams.id, teamId));
  revalidatePath("/", "layout");
}

// Only these fields may change. `.strict()` rejects anything else (workspaceId, id, nextIssueNumber, ...),
// because Drizzle writes every key of the patch that names a column.
const teamPatchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  identifier: z.string().trim().min(1).max(10).optional(),
  archived: z.boolean().optional(),
}).strict();

export async function updateTeamAction(
  teamId: string,
  patch: { name?: string; identifier?: string; archived?: boolean },
) {
  await requireWorkspaceAdminForTeam(teamId);
  const values = teamPatchSchema.parse(patch);
  const [team] = await getDb().update(teams).set(values).where(eq(teams.id, teamId)).returning();
  revalidatePath("/", "layout");
  return team;
}

export async function createStatusAction(input: {
  teamId: string;
  name: string;
  color: string;
  type: StatusType;
}) {
  await requireTeamAccess(input.teamId);
  const db = getDb();
  const [{ position }] = await db
    .select({ position: sql<number>`coalesce(max(${statuses.position}), -1) + 1` })
    .from(statuses)
    .where(eq(statuses.teamId, input.teamId));
  const [status] = await db.insert(statuses).values({ ...input, position }).returning();
  revalidatePath("/", "layout");
  return status;
}

export async function reorderStatusesAction(teamId: string, orderedIds: string[]) {
  await requireTeamAccess(teamId);
  if (!Array.isArray(orderedIds) || new Set(orderedIds).size !== orderedIds.length) {
    throw new Error("Invalid status order.");
  }
  const result = await getDb().transaction(async (tx) => {
    await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId)).for("update");
    const allStatuses = await tx.select().from(statuses).where(eq(statuses.teamId, teamId)).for("update");
    const current = allStatuses.filter(s => s.workflowScope === "delivery");
    const ids = new Set(current.map((status) => status.id));
    if (current.length !== orderedIds.length || orderedIds.some((id) => !ids.has(id))) {
      throw new Error("Workflow statuses changed. Refresh the page and try again.");
    }
    // Vacate existing positions before assigning the new order: positions are unique per team.
    const temporaryStart = Math.max(0, ...allStatuses.map((status) => status.position)) + 1;
    for (const [index, status] of current.entries()) {
      await tx.update(statuses).set({ position: temporaryStart + index }).where(eq(statuses.id, status.id));
    }
    for (const [position, id] of orderedIds.entries()) {
      await tx.update(statuses).set({ position }).where(and(eq(statuses.id, id), eq(statuses.teamId, teamId)));
    }
    return tx.select().from(statuses).where(eq(statuses.teamId, teamId));
  });
  revalidatePath("/", "layout");
  return result;
}

export async function updateStatusAction(
  statusId: string,
  patch: Partial<{
    name: string;
    color: string;
    type: StatusType;
  }>,
) {
  const [original] = await getDb().select().from(statuses).where(eq(statuses.id, statusId));
  if (!original || original.workflowScope === "epic") throw new Error("Epic statuses are fixed.");
  await requireTeamAccess(original.teamId);
  const [status] = await getDb().update(statuses).set(patch).where(eq(statuses.id, statusId)).returning();
  revalidatePath("/", "layout");
  return status;
}

export async function deleteStatusAction(statusId: string) {
  const [original] = await getDb().select().from(statuses).where(eq(statuses.id, statusId));
  if (!original || original.workflowScope === "epic") throw new Error("Epic statuses are fixed.");
  await requireTeamAccess(original.teamId);
  const [issue] = await getDb().select({ id: issues.id }).from(issues).where(eq(issues.statusId, statusId)).limit(1);

  if (issue) {
    throw new Error("Cannot delete a status while tasks still use it.");
  }

  await getDb().delete(statuses).where(eq(statuses.id, statusId));
  revalidatePath("/", "layout");
}

// Label fields the client may set. `.strict()` rejects anything else (such as teamId), because Drizzle writes
// every key of an object that names a column. Colors in the app are always #rrggbb swatches.
const labelShape = { name: z.string().trim().min(1).max(200), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) };
const labelSchema = z.strictObject(labelShape);
const labelPatchSchema = z.strictObject({ name: labelShape.name.optional(), color: labelShape.color.optional() });

/** Loads a label and requires the caller to belong to its team's workspace. */
async function labelWithAccess(labelId: string) {
  const [label] = await getDb().select().from(labels).where(eq(labels.id, z.uuid().parse(labelId)));
  if (!label) throw new Error("Label not found.");
  await requireTeamAccess(label.teamId);
  return label;
}

export async function createLabelAction(teamId: string, name: string, color: string) {
  await requireTeamAccess(z.uuid().parse(teamId));
  const values = labelSchema.parse({ name, color });
  const [label] = await getDb().insert(labels).values({ teamId, ...values }).returning();
  revalidatePath("/", "layout");
  return label;
}

export async function updateLabelAction(labelId: string, patch: { name?: string; color?: string }) {
  const current = await labelWithAccess(labelId);
  const [label] = await getDb().update(labels).set(labelPatchSchema.parse(patch)).where(eq(labels.id, current.id)).returning();
  revalidatePath("/", "layout");
  return label;
}

export async function deleteLabelAction(labelId: string) {
  const current = await labelWithAccess(labelId);
  const db = getDb();

  await db.transaction(async (tx) => {
    // Scoped to the label's own team as defense in depth; labels are only ever assigned within their team.
    const labeledIssues = await tx
      .select({ id: issues.id, labelIds: issues.labelIds })
      .from(issues)
      .where(and(eq(issues.teamId, current.teamId), sql`${issues.labelIds}::jsonb @> ${JSON.stringify([current.id])}::jsonb`));
    await Promise.all(
      labeledIssues.map((issue) =>
        tx
          .update(issues)
          .set({ labelIds: issue.labelIds.filter((candidate) => candidate !== current.id) })
          .where(eq(issues.id, issue.id)),
      ),
    );
    await tx.delete(labels).where(eq(labels.id, current.id));
  });

  revalidatePath("/", "layout");
}

export async function createProjectAction(input: {
  teamId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  leadId: string;
  targetDate: string | null;
  plannedStart?: string | null;
}) {
  await requireTeamAccess(input.teamId);
  validateDates(input.plannedStart, input.targetDate);
  const [project] = await getDb().insert(projects).values(input).returning();
  revalidatePath("/", "layout");
  return project;
}

export async function updateProjectAction(
  projectId: string,
  patch: Partial<{
    name: string;
    description: string;
    status: ProjectStatus;
    leadId: string;
    targetDate: string | null;
    plannedStart: string | null;
  }>,
) {
  const [current] = await getDb().select().from(projects).where(eq(projects.id, projectId));
  if (!current) throw new Error("Item not found.");
  await requireTeamAccess(current.teamId);
  validateDates(patch.plannedStart === undefined ? current.plannedStart : patch.plannedStart, patch.targetDate === undefined ? current.targetDate : patch.targetDate);
  const user=await requireUser();
  const project = await getDb().transaction(async tx=>{
    await lockScheduleTeam(tx,current.teamId);
    const [team]=await tx.select().from(teams).where(eq(teams.id,current.teamId));
    if(team.archived) throw new Error("Archived teams cannot be edited.");
    const [updated]=await tx.update(projects).set(patch).where(eq(projects.id,projectId)).returning();
    if(patch.plannedStart!==undefined) await recalculateProjects(tx,user.id,[projectId]);
    return updated;
  });
  revalidatePath("/", "layout");
  return project;
}

export async function deleteProjectAction(projectId: string) {
  await requireUser();
  const [project]=await getDb().select().from(projects).where(eq(projects.id,projectId));
  if(!project) throw new Error("Project not found.");
  await requireTeamAccess(project.teamId);
  await getDb().transaction(async (tx) => {
    await lockScheduleTeam(tx,project.teamId);
    const [team]=await tx.select().from(teams).where(eq(teams.id,project.teamId));
    if(team.archived) throw new Error("Archived teams cannot be edited.");
    await tx.update(issues).set({ projectId: null }).where(eq(issues.projectId, projectId));
    await tx.delete(projects).where(eq(projects.id, projectId));
  });
  revalidatePath("/", "layout");
}

export async function createCycleAction(input: {
  teamId: string;
  name: string;
  startsAt: string;
  endsAt: string;
}) {
  await requireTeamAccess(input.teamId);
  validateDates(input.startsAt, input.endsAt);
  const cycle = await getDb().transaction(async tx => {
    const [team] = await tx.select().from(teams).where(eq(teams.id, input.teamId));
    await lockEstimationWorkspace(tx, team.workspaceId);
    const [created] = await tx.insert(cycles).values(input).returning();
    await copySprintCapacities(tx, team.id, created.id);
    return created;
  });
  revalidatePath("/", "layout");
  return cycle;
}

export async function updateCycleAction(
  cycleId: string,
  patch: Partial<{
    name: string;
    startsAt: string;
    endsAt: string;
  }>,
) {
  const [current] = await getDb().select().from(cycles).where(eq(cycles.id, cycleId));
  if (!current) throw new Error("Item not found.");
  await requireTeamAccess(current.teamId);
  validateDates(patch.startsAt === undefined ? current.startsAt : patch.startsAt, patch.endsAt === undefined ? current.endsAt : patch.endsAt);
  const [cycle] = await getDb().update(cycles).set(patch).where(eq(cycles.id, cycleId)).returning();
  revalidatePath("/", "layout");
  return cycle;
}

export async function deleteCycleAction(cycleId: string) {
  const [cycle] = await getDb().select().from(cycles).where(eq(cycles.id, z.uuid().parse(cycleId)));
  if (!cycle) return;
  await requireTeamAccess(cycle.teamId);
  await getDb().transaction(async (tx) => {
    await tx.delete(cycleIssues).where(eq(cycleIssues.cycleId, cycle.id));
    await tx.delete(cycles).where(eq(cycles.id, cycle.id));
  });
  revalidatePath("/", "layout");
}

async function changeCycleMembership(cycleId: string, issueId: string, add: boolean) {
  const user = await requireUser();
  await getDb().transaction(async tx => {
    const task = await taskAccess(user.id, issueId, tx);
    const [team] = await tx.select().from(teams).where(eq(teams.id, task.teamId));
    await lockEstimationWorkspace(tx, team.workspaceId);
    await lockScheduleTeam(tx, task.teamId);
    const current = await taskAccess(user.id, issueId, tx);
    const [cycle] = await tx.select().from(cycles).where(eq(cycles.id, cycleId));
    const [lockedTeam] = await tx.select().from(teams).where(eq(teams.id, current.teamId));
    if (lockedTeam.archived || !cycle || cycle.teamId !== current.teamId) throw new ServiceError(400, "INVALID_CYCLE", "Select a sprint from this active team.");
    if (current.workType === "epic" || current.workType === "subtask") throw new ServiceError(400, "INVALID_CYCLE", "Only Stories, Tasks, and Bugs have direct sprint memberships.");
    if (add) await tx.insert(cycleIssues).values({ cycleId, issueId }).onConflictDoNothing();
    else await tx.delete(cycleIssues).where(and(eq(cycleIssues.cycleId, cycleId), eq(cycleIssues.issueId, issueId)));
  });
  revalidatePath("/", "layout");
}
export async function addIssueToCycleAction(cycleId: string, issueId: string) { await changeCycleMembership(cycleId, issueId, true); }
export async function removeIssueFromCycleAction(cycleId: string, issueId: string) { await changeCycleMembership(cycleId, issueId, false); }

export async function createIssueRelationAction(input: {
  issueId: string;
  relatedIssueId: string;
  type: RelationType;
}) {
  const user = await requireUser();
  const values = z.strictObject({ issueId: z.uuid(), relatedIssueId: z.uuid(), type: relationTypeSchema }).parse(input);

  if (values.issueId === values.relatedIssueId) {
    throw new Error("A task cannot be related to itself.");
  }

  // The caller must be able to access both tasks, and both must live in the same workspace.
  const [from, to] = await Promise.all([taskAccess(user.id, values.issueId), taskAccess(user.id, values.relatedIssueId)]);

  const db = getDb();
  const owners = await db.select({ workspaceId: teams.workspaceId }).from(teams).where(inArray(teams.id, [from.teamId, to.teamId]));
  if (new Set(owners.map((owner) => owner.workspaceId)).size !== 1) {
    throw new Error("Related tasks must be in the same workspace.");
  }

  const [existing] = await db
    .select()
    .from(issueRelations)
    .where(
      and(
        eq(issueRelations.issueId, values.issueId),
        eq(issueRelations.relatedIssueId, values.relatedIssueId),
        eq(issueRelations.type, values.type),
      ),
    )
    .limit(1);

  if (existing) {
    return existing;
  }

  const [relation] = await db.insert(issueRelations).values(values).returning();
  revalidatePath("/", "layout");
  return relation;
}

export async function deleteIssueRelationAction(relationId: string) {
  const user = await requireUser();
  const [relation] = await getDb().select().from(issueRelations).where(eq(issueRelations.id, z.uuid().parse(relationId)));
  if (!relation) return;
  await taskAccess(user.id, relation.issueId);
  await getDb().delete(issueRelations).where(eq(issueRelations.id, relation.id));
  revalidatePath("/", "layout");
}

export async function bulkUpdateIssuesAction(
  issueIds: string[],
  patch: Partial<{
    statusId: string;
    priority: IssuePriority;
    assigneeId: string | null;
    projectId: string | null;
    dueDate: string | null;
    plannedStart: string | null;
  }>,
) {
  await requireUser();

  if (!issueIds.length) {
    return { issues: [] };
  }

  const user = await requireUser();
  try {
    const updatedIssues = await getDb().transaction(async (tx) => {
      const result = [];
      const original=await tx.select({projectId:issues.projectId,teamId:issues.teamId}).from(issues).where(inArray(issues.id,issueIds));
      const teamIds = [...new Set(original.map(task => task.teamId))].sort();
      const selectedTeams = teamIds.length ? await tx.select({ workspaceId: teams.workspaceId }).from(teams).where(inArray(teams.id, teamIds)) : [];
      for (const workspaceId of [...new Set(selectedTeams.map(team => team.workspaceId))].sort()) await lockEstimationWorkspace(tx, workspaceId);
      for(const teamId of teamIds) await lockScheduleTeam(tx,teamId);
      let ordered=[...new Set(issueIds)].sort();
      if("projectId" in patch) {
        // Moving a task carries its subtree, so ancestors go first; a selected subtask is then already in the target project.
        const parentOf=new Map<string,string|null>();
        let pending=ordered;
        while(pending.length) {
          const rows=await tx.select({id:issues.id,parentId:issues.parentId}).from(issues).where(inArray(issues.id,pending));
          rows.forEach(row=>parentOf.set(row.id,row.parentId));
          pending=[...new Set(rows.map(row=>row.parentId).filter((id):id is string=>!!id&&!parentOf.has(id)))];
        }
        const depth=(id:string)=>{let d=0;for(let p=parentOf.get(id);p&&d<parentOf.size;p=parentOf.get(p)) d++;return d;};
        ordered=ordered.map(id=>({id,depth:depth(id)})).sort((a,b)=>a.depth-b.depth).map(t=>t.id);
      }
      for (const id of ordered) result.push(await updateTaskTx(tx, user.id, id, patch, {recalculate:false}));
      if(["parentId","projectId","plannedStart","dueDate"].some(key=>key in patch)) await recalculateProjects(tx,user.id,[...original.map(t=>t.projectId),...result.map(t=>t.projectId)]);
      return result;
    });
    revalidatePath("/", "layout");
    return { issues: updatedIssues };
  } catch (error) {
    // Production strips thrown action messages, so return validation failures the user can act on.
    if (error instanceof ServiceError) return { error: error.message };
    throw error;
  }
}

export async function bulkDeleteIssuesAction(issueIds: string[]) {
  const user = await requireUser();
  for (const id of issueIds) await taskAccess(user.id, id);

  if (!issueIds.length) {
    return;
  }

  await getDb().transaction(async (tx) => {
    const tasks=await tx.select().from(issues).where(inArray(issues.id,issueIds));
    for(const teamId of [...new Set(tasks.map(t=>t.teamId))].sort()) {
      await lockScheduleTeam(tx,teamId);
      const [team]=await tx.select().from(teams).where(eq(teams.id,teamId));
      if(team.archived) throw new Error("Archived teams cannot be edited.");
    }
    await detachDeletedChildren(tx, issueIds);
    await tx.delete(comments).where(inArray(comments.issueId, issueIds));
    await tx.delete(cycleIssues).where(inArray(cycleIssues.issueId, issueIds));
    await tx
      .delete(issueRelations)
      .where(or(inArray(issueRelations.issueId, issueIds), inArray(issueRelations.relatedIssueId, issueIds)));

    await tx.delete(issues).where(inArray(issues.id, issueIds));
    await recalculateProjects(tx,user.id,tasks.map(t=>t.projectId));
  });

  revalidatePath("/", "layout");
}

export async function updateDisplayPreferenceAction(input: {
  teamId: string;
  view: "list" | "board" | "cycle";
  grouping: "status" | "assignee" | "project" | "none";
  ordering: "priority" | "dueDate" | "createdAt";
  visibleProperties: string[];
}) {
  const user = await requireUser();
  const [preference] = await getDb()
    .insert(displayPreferences)
    .values({
      userId: user.id,
      teamId: input.teamId,
      view: input.view,
      grouping: input.grouping,
      ordering: input.ordering,
      visibleProperties: input.visibleProperties,
    })
    .onConflictDoUpdate({
      target: [displayPreferences.userId, displayPreferences.teamId],
      set: {
        view: input.view,
        grouping: input.grouping,
        ordering: input.ordering,
        visibleProperties: input.visibleProperties,
      },
    })
    .returning();

  revalidatePath("/", "layout");

  return {
    id: preference.id,
    userId: preference.userId,
    teamId: preference.teamId,
    view: preference.view as "list" | "board" | "cycle",
    grouping: preference.grouping as "status" | "assignee" | "project" | "none",
    ordering: preference.ordering as "priority" | "dueDate" | "createdAt",
    visibleProperties: preference.visibleProperties as (
      | "status"
      | "labels"
      | "assignee"
      | "dueDate"
      | "project"
      | "priority"
      | "comments"
      | "storyPoints"
    )[],
  };
}

export async function addOneDriveAttachmentAction(issueId: string, url: string, name: string) {
  const actor = await requireUser();
  await taskAccess(actor.id, issueId);
  if (!safeDocumentUrl(url.trim()) || !name.trim() || name.trim().length > 300) throw new Error("Enter a valid HTTPS document link and name.");

  const [attachment] = await getDb()
    .insert(attachments)
    .values({ issueId, type: "onedrive", name: name.trim(), url: url.trim() })
    .returning();

  revalidatePath("/", "layout");

  return {
    id: attachment.id,
    issueId: attachment.issueId,
    type: "onedrive" as const,
    name: attachment.name,
    url: attachment.url,
    size: null,
    mimeType: null,
    createdAt: attachment.createdAt.toISOString(),
  };
}

export async function deleteAttachmentAction(attachmentId: string) {
  const actor = await requireUser();
  const [attachment] = await getDb().select().from(attachments).where(eq(attachments.id, attachmentId));
  if (!attachment) return;
  await taskAccess(actor.id, attachment.issueId);
  await getDb().delete(attachments).where(eq(attachments.id, attachmentId));
  // Best effort: an orphaned object costs storage only, and must not block removing the attachment.
  if (attachment.type === "file") await deleteObject(attachment.url).catch((error) => console.error("r2 delete failed", error));
  revalidatePath("/", "layout");
}

export async function reloadWorkspaceAction(slug: string) {
  const user=await requireUser();
  const {loadWorkspaceData}=await import("@/lib/server/workspace-data");
  return loadWorkspaceData(slug,user.id);
}
