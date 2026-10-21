"use server";

import { getDb } from "@peregrine/database";
import {
  attachments,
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
  users,
  workspaceMembers,
} from "@peregrine/database/schema";
import type { IssuePriority, ProjectStatus, RelationType, Role, StatusType } from "@peregrine/types";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server/auth";
import { requireTeamAccess, validateDates } from "@/lib/server/planning-access";
import { defaultLabels, defaultStatuses } from "@/lib/server/defaults";

type CreateIssueInput = {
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
  validateDates(input.plannedStart, input.dueDate);
  const user = await requireTeamAccess(input.teamId);
  const db = getDb();

  const issue = await db.transaction(async (tx) => {
    const [team] = await tx
      .select({ id: teams.id, identifier: teams.identifier, nextIssueNumber: teams.nextIssueNumber })
      .from(teams)
      .where(eq(teams.id, input.teamId))
      .for("update")
      .limit(1);

    if (!team) {
      throw new Error("Team not found.");
    }

    if (input.parentId) {
      const [parent] = await tx
        .select({ id: issues.id, teamId: issues.teamId, parentId: issues.parentId })
        .from(issues)
        .where(eq(issues.id, input.parentId))
        .limit(1);

      if (!parent || parent.teamId !== input.teamId || parent.parentId) {
        throw new Error("Sub-tasks can only be one level deep and must belong to the same team.");
      }
    }

    const sequenceNumber = team.nextIssueNumber;
    const identifier = `${team.identifier}-${sequenceNumber}`;

    await tx
      .update(teams)
      .set({ nextIssueNumber: sequenceNumber + 1 })
      .where(eq(teams.id, team.id));

    const [createdIssue] = await tx
      .insert(issues)
      .values({
        teamId: input.teamId,
        projectId: input.projectId ?? null,
        identifier,
        sequenceNumber,
        title: input.title,
        description: input.description ?? "",
        statusId: input.statusId,
        priority: input.priority,
        assigneeId: input.assigneeId ?? null,
        parentId: input.parentId ?? null,
        dueDate: input.dueDate ?? null,
        plannedStart: input.plannedStart ?? null,
        labelIds: input.labelIds ?? [],
        createdBy: user.id,
      })
      .returning();

    return createdIssue;
  });

  revalidatePath("/", "layout");
  return serializeIssue(issue);
}

export async function createIssueWithSubIssueAction(input: {
  issue: CreateIssueInput;
  subIssue: Omit<CreateIssueInput, "teamId" | "parentId">;
}) {
  const user = await requireUser();
  const db = getDb();

  await requireTeamAccess(input.issue.teamId);
  validateDates(input.issue.plannedStart, input.issue.dueDate);
  validateDates(input.subIssue.plannedStart, input.subIssue.dueDate);
  const createdIssues = await db.transaction(async (tx) => {
    const [team] = await tx
      .select({ id: teams.id, identifier: teams.identifier, nextIssueNumber: teams.nextIssueNumber })
      .from(teams)
      .where(eq(teams.id, input.issue.teamId))
      .for("update")
      .limit(1);

    if (!team) {
      throw new Error("Team not found.");
    }

    const parentSequenceNumber = team.nextIssueNumber;
    const childSequenceNumber = parentSequenceNumber + 1;

    await tx
      .update(teams)
      .set({ nextIssueNumber: childSequenceNumber + 1 })
      .where(eq(teams.id, team.id));

    const [createdIssue] = await tx
      .insert(issues)
      .values({
        teamId: input.issue.teamId,
        projectId: input.issue.projectId ?? null,
        identifier: `${team.identifier}-${parentSequenceNumber}`,
        sequenceNumber: parentSequenceNumber,
        title: input.issue.title,
        description: input.issue.description ?? "",
        statusId: input.issue.statusId,
        priority: input.issue.priority,
        assigneeId: input.issue.assigneeId ?? null,
        parentId: null,
        dueDate: input.issue.dueDate ?? null,
        plannedStart: input.issue.plannedStart ?? null,
        labelIds: input.issue.labelIds ?? [],
        createdBy: user.id,
      })
      .returning();

    const [createdSubIssue] = await tx
      .insert(issues)
      .values({
        teamId: input.issue.teamId,
        projectId: input.subIssue.projectId ?? null,
        identifier: `${team.identifier}-${childSequenceNumber}`,
        sequenceNumber: childSequenceNumber,
        title: input.subIssue.title,
        description: input.subIssue.description ?? "",
        statusId: input.subIssue.statusId,
        priority: input.subIssue.priority,
        assigneeId: input.subIssue.assigneeId ?? null,
        parentId: createdIssue.id,
        dueDate: input.subIssue.dueDate ?? null,
        plannedStart: input.subIssue.plannedStart ?? null,
        labelIds: input.subIssue.labelIds ?? [],
        createdBy: user.id,
      })
      .returning();

    return [createdIssue, createdSubIssue];
  });

  revalidatePath("/", "layout");
  return createdIssues.map(serializeIssue);
}

export async function updateIssueAction(
  issueId: string,
  patch: Partial<{
    title: string;
    description: string;
    statusId: string;
    priority: IssuePriority;
    assigneeId: string | null;
    assigneeIds: string[];
    projectId: string | null;
    dueDate: string | null;
    plannedStart: string | null;
    labelIds: string[];
    parentId: string | null;
  }>,
) {
  const [current] = await getDb().select().from(issues).where(eq(issues.id, issueId));
  if (!current) throw new Error("Task not found.");
  await requireTeamAccess(current.teamId);
  validateDates(patch.plannedStart === undefined ? current.plannedStart : patch.plannedStart, patch.dueDate === undefined ? current.dueDate : patch.dueDate);

  const [issue] = await getDb()
    .update(issues)
    .set(patch)
    .where(eq(issues.id, issueId))
    .returning();

  revalidatePath("/", "layout");
  return issue ? serializeIssue(issue) : null;
}

export async function deleteIssueAction(issueId: string) {
  await requireUser();
  await getDb().transaction(async (tx) => {
    await tx.delete(comments).where(eq(comments.issueId, issueId));
    await tx.delete(cycleIssues).where(eq(cycleIssues.issueId, issueId));
    await tx
      .delete(issueRelations)
      .where(or(eq(issueRelations.issueId, issueId), eq(issueRelations.relatedIssueId, issueId)));
    await tx.update(issues).set({ parentId: null }).where(eq(issues.parentId, issueId));
    await tx.delete(issues).where(eq(issues.id, issueId));
  });
  revalidatePath("/", "layout");
}

export async function addCommentAction(issueId: string, body: string) {
  const user = await requireUser();
  const trimmed = body.trim();

  if (!trimmed) {
    return null;
  }

  const [comment] = await getDb()
    .insert(comments)
    .values({
      issueId,
      userId: user.id,
      body: trimmed,
    })
    .returning();

  revalidatePath("/", "layout");

  return {
    id: comment.id,
    issueId: comment.issueId,
    userId: comment.userId,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
  };
}

export async function deleteCommentAction(commentId: string) {
  await requireUser();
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

export async function createTeamAction(workspaceId: string, name: string, identifier: string) {
  const user = await requireUser();
  const result = await getDb().transaction(async (tx) => {
    const [createdTeam] = await tx.insert(teams).values({ workspaceId, name, identifier }).returning();
    const [createdTeamMember] = await tx
      .insert(teamMembers)
      .values({ teamId: createdTeam.id, userId: user.id, role: "Admin" })
      .returning();
    const createdStatuses = await tx
      .insert(statuses)
      .values(defaultStatuses.map((status) => ({ ...status, teamId: createdTeam.id })))
      .returning();
    const createdLabels = await tx
      .insert(labels)
      .values(defaultLabels.map((label) => ({ ...label, teamId: createdTeam.id })))
      .returning();
    return { team: createdTeam, teamMember: createdTeamMember, statuses: createdStatuses, labels: createdLabels };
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
  const currentUser = await requireUser();
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const role = input.role ?? "Member";

  if (!email || !name) {
    throw new Error("Name and email are required to invite a teammate.");
  }

  const db = getDb();
  const [team] = await db
    .select({ id: teams.id, workspaceId: teams.workspaceId })
    .from(teams)
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, teams.workspaceId))
    .where(and(eq(teams.id, input.teamId), eq(workspaceMembers.userId, currentUser.id)))
    .limit(1);

  if (!team) {
    throw new Error("Team not found.");
  }

  const result = await db.transaction(async (tx) => {
    const [existingUser] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
    const user =
      existingUser ??
      (
        await tx
          .insert(users)
          .values({
            email,
            name,
            avatarUrl: initials(name),
            timezone: "UTC",
          })
          .returning()
      )[0];

    await tx
      .insert(workspaceMembers)
      .values({ workspaceId: team.workspaceId, userId: user.id, role })
      .onConflictDoNothing();

    const [teamMember] = await tx
      .insert(teamMembers)
      .values({ teamId: team.id, userId: user.id, role })
      .onConflictDoUpdate({
        target: [teamMembers.teamId, teamMembers.userId],
        set: { role },
      })
      .returning();

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl ?? initials(user.name),
        timezone: user.timezone,
      },
      teamMember: {
        teamId: teamMember.teamId,
        userId: teamMember.userId,
        role: teamMember.role,
      },
    };
  });

  revalidatePath("/", "layout");
  return result;
}

export async function deleteTeamAction(teamId: string) {
  await requireUser();
  await getDb().delete(teams).where(eq(teams.id, teamId));
  revalidatePath("/", "layout");
}

export async function updateTeamAction(
  teamId: string,
  patch: { name?: string; identifier?: string; archived?: boolean },
) {
  await requireUser();
  const [team] = await getDb().update(teams).set(patch).where(eq(teams.id, teamId)).returning();
  revalidatePath("/", "layout");
  return team;
}

export async function createStatusAction(input: {
  teamId: string;
  name: string;
  color: string;
  type: StatusType;
}) {
  await requireUser();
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
    const current = await tx.select().from(statuses).where(eq(statuses.teamId, teamId)).for("update");
    const ids = new Set(current.map((status) => status.id));
    if (current.length !== orderedIds.length || orderedIds.some((id) => !ids.has(id))) {
      throw new Error("Workflow statuses changed. Refresh the page and try again.");
    }
    // Vacate existing positions before assigning the new order: positions are unique per team.
    const temporaryStart = Math.max(0, ...current.map((status) => status.position)) + 1;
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
  await requireUser();
  const [status] = await getDb().update(statuses).set(patch).where(eq(statuses.id, statusId)).returning();
  revalidatePath("/", "layout");
  return status;
}

export async function deleteStatusAction(statusId: string) {
  await requireUser();
  const [issue] = await getDb().select({ id: issues.id }).from(issues).where(eq(issues.statusId, statusId)).limit(1);

  if (issue) {
    throw new Error("Cannot delete a status while tasks still use it.");
  }

  await getDb().delete(statuses).where(eq(statuses.id, statusId));
  revalidatePath("/", "layout");
}

export async function createLabelAction(teamId: string, name: string, color: string) {
  await requireUser();
  const [label] = await getDb().insert(labels).values({ teamId, name, color }).returning();
  revalidatePath("/", "layout");
  return label;
}

export async function updateLabelAction(labelId: string, patch: { name?: string; color?: string }) {
  await requireUser();
  const [label] = await getDb().update(labels).set(patch).where(eq(labels.id, labelId)).returning();
  revalidatePath("/", "layout");
  return label;
}

export async function deleteLabelAction(labelId: string) {
  await requireUser();
  const db = getDb();

  await db.transaction(async (tx) => {
    const labeledIssues = await tx
      .select({ id: issues.id, labelIds: issues.labelIds })
      .from(issues)
      .where(sql`${issues.labelIds}::jsonb @> ${JSON.stringify([labelId])}::jsonb`);
    await Promise.all(
      labeledIssues.map((issue) =>
        tx
          .update(issues)
          .set({ labelIds: issue.labelIds.filter((candidate) => candidate !== labelId) })
          .where(eq(issues.id, issue.id)),
      ),
    );
    await tx.delete(labels).where(eq(labels.id, labelId));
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
  const [project] = await getDb().update(projects).set(patch).where(eq(projects.id, projectId)).returning();
  revalidatePath("/", "layout");
  return project;
}

export async function deleteProjectAction(projectId: string) {
  await requireUser();
  await getDb().transaction(async (tx) => {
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
  const [cycle] = await getDb().insert(cycles).values(input).returning();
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
  await requireUser();
  await getDb().transaction(async (tx) => {
    await tx.delete(cycleIssues).where(eq(cycleIssues.cycleId, cycleId));
    await tx.delete(cycles).where(eq(cycles.id, cycleId));
  });
  revalidatePath("/", "layout");
}

export async function addIssueToCycleAction(cycleId: string, issueId: string) {
  await requireUser();
  await getDb()
    .insert(cycleIssues)
    .values({ cycleId, issueId })
    .onConflictDoNothing();
  revalidatePath("/", "layout");
}

export async function removeIssueFromCycleAction(cycleId: string, issueId: string) {
  await requireUser();
  await getDb()
    .delete(cycleIssues)
    .where(and(eq(cycleIssues.cycleId, cycleId), eq(cycleIssues.issueId, issueId)));
  revalidatePath("/", "layout");
}

export async function createIssueRelationAction(input: {
  issueId: string;
  relatedIssueId: string;
  type: RelationType;
}) {
  await requireUser();

  if (input.issueId === input.relatedIssueId) {
    throw new Error("A task cannot be related to itself.");
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(issueRelations)
    .where(
      and(
        eq(issueRelations.issueId, input.issueId),
        eq(issueRelations.relatedIssueId, input.relatedIssueId),
        eq(issueRelations.type, input.type),
      ),
    )
    .limit(1);

  if (existing) {
    return existing;
  }

  const [relation] = await db.insert(issueRelations).values(input).returning();
  revalidatePath("/", "layout");
  return relation;
}

export async function deleteIssueRelationAction(relationId: string) {
  await requireUser();
  await getDb().delete(issueRelations).where(eq(issueRelations.id, relationId));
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
    return [];
  }

  const updatedIssues = await getDb().update(issues).set(patch).where(inArray(issues.id, issueIds)).returning();
  revalidatePath("/", "layout");
  return updatedIssues.map(serializeIssue);
}

export async function bulkDeleteIssuesAction(issueIds: string[]) {
  await requireUser();

  if (!issueIds.length) {
    return;
  }

  await getDb().transaction(async (tx) => {
    await tx.delete(comments).where(inArray(comments.issueId, issueIds));
    await tx.delete(cycleIssues).where(inArray(cycleIssues.issueId, issueIds));
    await tx
      .delete(issueRelations)
      .where(or(inArray(issueRelations.issueId, issueIds), inArray(issueRelations.relatedIssueId, issueIds)));
    await tx.update(issues).set({ parentId: null }).where(inArray(issues.parentId, issueIds));
    await tx.delete(issues).where(inArray(issues.id, issueIds));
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
    )[],
  };
}

function serializeIssue(issue: typeof issues.$inferSelect) {
  return {
    id: issue.id,
    teamId: issue.teamId,
    projectId: issue.projectId,
    identifier: issue.identifier,
    title: issue.title,
    description: issue.description,
    statusId: issue.statusId,
    priority: issue.priority,
    assigneeId: issue.assigneeId,
    assigneeIds: issue.assigneeIds ?? [],
    parentId: issue.parentId,
    dueDate: issue.dueDate,
    plannedStart: issue.plannedStart,
    labelIds: issue.labelIds,
    createdBy: issue.createdBy,
    createdAt: issue.createdAt.toISOString(),
  };
}

export async function addOneDriveAttachmentAction(issueId: string, url: string, name: string) {
  await requireUser();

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
  await requireUser();
  await getDb().delete(attachments).where(eq(attachments.id, attachmentId));
  revalidatePath("/", "layout");
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
