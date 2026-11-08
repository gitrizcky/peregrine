import { effectiveCycles } from "@/lib/work-classification";
import { getDb } from "@peregrine/database";
import {
  attachments,
  checklistItems,
  comments,
  cycleIssues,
  cycles,
  displayPreferences,
  issueDeliverables,
  issueFieldValues,
  issues,
  issueRelations,
  labels,
  projects,
  savedFilters,
  sprintCapacities,
  statuses,
  teamDeliverables,
  teamFields,
  teamMembers,
  teams,
  users,
  workspaceMembers,
  workspaces,
} from "@peregrine/database/schema";
import { epicRollup, type WorkspaceSeed } from "@peregrine/types";
import { and, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  serializeIssueDeliverable,
  serializeIssueFieldValue,
  serializeTeamDeliverable,
  serializeTeamField,
} from "./workflow-templates";

export async function loadWorkspaceData(workspaceSlug: string, userId: string) {
  const db = getDb();
  const [workspace] = await db
    .select()
    .from(workspaces)
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(and(eq(workspaces.slug, workspaceSlug), eq(workspaceMembers.userId, userId)))
    .limit(1);

  if (!workspace) {
    const [firstWorkspace] = await db
      .select({ slug: workspaces.slug })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, userId))
      .limit(1);

    // Not a member here (for example, removed): open another workspace, or offer to create one.
    redirect(firstWorkspace ? `/${firstWorkspace.slug}` : "/workspaces/new");
  }

  const workspaceRow = workspace.workspaces;
  const workspaceTeams = await db.select().from(teams).where(eq(teams.workspaceId, workspaceRow.id));
  const teamIds = workspaceTeams.map((team) => team.id);

  if (!teamIds.length) {
    const members = await db.select({ id: users.id, email: users.email, name: users.name, avatarUrl: users.avatarUrl, timezone: users.timezone, workspaceRole: workspaceMembers.role, jobRole: workspaceMembers.jobRole, jobTitle: workspaceMembers.jobTitle }).from(workspaceMembers).innerJoin(users, eq(users.id, workspaceMembers.userId)).where(eq(workspaceMembers.workspaceId, workspaceRow.id));
    return { ...emptyWorkspaceData(workspaceRow), users: members.map(member => ({ ...member, avatarUrl: member.avatarUrl ?? initials(member.name) })) };
  }

  const [
    workspaceUsers,
    workspaceTeamMembers,
    workspaceStatuses,
    workspaceLabels,
    workspaceProjects,
    workspaceIssues,
    workspaceRelations,
    workspaceComments,
    workspaceCycles,
    workspaceCycleIssues,
    workspaceSavedFilters,
    workspacePreferences,
    workspaceAttachments,
    workspaceChecklists,
    workspaceFields,
    workspaceFieldValues,
    workspaceDeliverables,
    workspaceIssueDeliverables,
    workspaceSprintCapacities,
  ] = await Promise.all([
    db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        timezone: users.timezone,
        workspaceRole: workspaceMembers.role,
        jobRole: workspaceMembers.jobRole,
        jobTitle: workspaceMembers.jobTitle,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.workspaceId, workspaceRow.id)),
    db.select().from(teamMembers).where(inArray(teamMembers.teamId, teamIds)),
    db.select().from(statuses).where(inArray(statuses.teamId, teamIds)),
    db.select().from(labels).where(inArray(labels.teamId, teamIds)).orderBy(labels.name),
    db.select().from(projects).where(inArray(projects.teamId, teamIds)),
    db.select().from(issues).where(inArray(issues.teamId, teamIds)),
    db
      .select()
      .from(issueRelations)
      .innerJoin(issues, eq(issues.id, issueRelations.issueId))
      .where(inArray(issues.teamId, teamIds)),
    db
      .select({
        id: comments.id,
        issueId: comments.issueId,
        userId: comments.userId,
        body: comments.body,
        createdAt: comments.createdAt,
      })
      .from(comments)
      .innerJoin(issues, eq(issues.id, comments.issueId))
      .where(inArray(issues.teamId, teamIds)),
    db.select().from(cycles).where(inArray(cycles.teamId, teamIds)),
    db
      .select({
        cycleId: cycleIssues.cycleId,
        issueId: cycleIssues.issueId,
      })
      .from(cycleIssues)
      .innerJoin(cycles, eq(cycles.id, cycleIssues.cycleId))
      .where(inArray(cycles.teamId, teamIds)),
    db.select().from(savedFilters).where(inArray(savedFilters.teamId, teamIds)),
    db.select().from(displayPreferences).where(inArray(displayPreferences.teamId, teamIds)),
    db
      .select()
      .from(attachments)
      .innerJoin(issues, eq(issues.id, attachments.issueId))
      .where(inArray(issues.teamId, teamIds)),
    db.select({ id: checklistItems.id, issueId: checklistItems.issueId, text: checklistItems.text, checked: checklistItems.checked, position: checklistItems.position })
      .from(checklistItems).innerJoin(issues, eq(issues.id, checklistItems.issueId)).where(inArray(issues.teamId, teamIds))
      .orderBy(checklistItems.issueId, checklistItems.position, checklistItems.id),
    db.select().from(teamFields).where(inArray(teamFields.teamId, teamIds)),
    db.select({ value: issueFieldValues }).from(issueFieldValues)
      .innerJoin(issues, eq(issues.id, issueFieldValues.issueId)).where(inArray(issues.teamId, teamIds)),
    db.select().from(teamDeliverables).where(inArray(teamDeliverables.teamId, teamIds)),
    db.select({ deliverable: issueDeliverables }).from(issueDeliverables)
      .innerJoin(issues, eq(issues.id, issueDeliverables.issueId)).where(inArray(issues.teamId, teamIds)),
    db.select({ cycleId: sprintCapacities.cycleId, userId: sprintCapacities.userId, capacity: sprintCapacities.capacity }).from(sprintCapacities).innerJoin(cycles, eq(cycles.id, sprintCapacities.cycleId)).where(inArray(cycles.teamId, teamIds)),
  ]);

  const data: WorkspaceSeed = {
    sprintCapacities: workspaceSprintCapacities,
    checklistItems: workspaceChecklists,
    users: workspaceUsers.map((user) => ({
      ...user,
      avatarUrl: user.avatarUrl ?? initials(user.name),
    })),
    workspace: {
      classificationActivatedAt: workspaceRow.classificationActivatedAt?.toISOString() ?? null,
      id: workspaceRow.id,
      name: workspaceRow.name,
      slug: workspaceRow.slug,
      createdBy: workspaceRow.createdBy,
    },
    teams: workspaceTeams.map((team) => ({
      id: team.id,
      workspaceId: team.workspaceId,
      name: team.name,
      identifier: team.identifier,
      archived: team.archived,
      workflowTemplate: team.workflowTemplate,
    })),
    teamMembers: workspaceTeamMembers.map((member) => ({
      teamId: member.teamId,
      userId: member.userId,
      role: member.role,
      defaultSprintCapacity: member.defaultSprintCapacity,
    })),
    statuses: workspaceStatuses.map((status) => ({
      workflowScope: status.workflowScope,
      id: status.id,
      teamId: status.teamId,
      name: status.name,
      color: status.color,
      type: status.type,
      position: status.position,
    })),
    labels: workspaceLabels.map((label) => ({
      id: label.id,
      teamId: label.teamId,
      name: label.name,
      color: label.color,
    })),
    projects: workspaceProjects.map((project) => ({
      id: project.id,
      teamId: project.teamId,
      name: project.name,
      description: project.description,
      status: project.status,
      leadId: project.leadId,
      targetDate: project.targetDate,
      plannedStart: project.plannedStart,
    })),
    issues: workspaceIssues.map((issue) => ({
      ...(issue.workType === "epic" ? { epicRollup: epicRollup(issue.id, workspaceIssues, workspaceStatuses) } : {}),
      workType: issue.workType,
      wbsParentId: issue.wbsParentId,
      effectiveCycleIds: effectiveCycles(issue, workspaceCycleIssues),
      id: issue.id,
      teamId: issue.teamId,
      projectId: issue.projectId,
      identifier: issue.identifier,
      title: issue.title,
      storyPoints: issue.storyPoints,
      storyPointAllocations: issue.storyPointAllocations,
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
    })),
    issueRelations: workspaceRelations.map((row) => ({
      id: row.issue_relations.id,
      issueId: row.issue_relations.issueId,
      relatedIssueId: row.issue_relations.relatedIssueId,
      type: row.issue_relations.type,
    })),
    comments: workspaceComments.map((comment) => ({
      ...comment,
      createdAt: comment.createdAt.toISOString(),
    })),
    cycles: workspaceCycles.map((cycle) => ({
      id: cycle.id,
      teamId: cycle.teamId,
      name: cycle.name,
      startsAt: cycle.startsAt,
      endsAt: cycle.endsAt,
    })),
    cycleIssues: workspaceCycleIssues,
    savedFilters: workspaceSavedFilters.map((filter) => ({
      id: filter.id,
      userId: filter.userId,
      teamId: filter.teamId,
      name: filter.name,
      filters: filter.filterJson,
    })),
    displayPreferences: workspacePreferences.map((preference) => ({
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
    })),
    attachments: workspaceAttachments.map((row) => ({
      id: row.attachments.id,
      issueId: row.attachments.issueId,
      type: row.attachments.type,
      name: row.attachments.name,
      url: row.attachments.url,
      size: row.attachments.size,
      mimeType: row.attachments.mimeType,
      createdAt: row.attachments.createdAt.toISOString(),
    })),
    teamFields: workspaceFields.map(serializeTeamField),
    issueFieldValues: workspaceFieldValues.map((row) => serializeIssueFieldValue(row.value)),
    teamDeliverables: workspaceDeliverables.map(serializeTeamDeliverable),
    issueDeliverables: workspaceIssueDeliverables.map((row) => serializeIssueDeliverable(row.deliverable)),
  };

  return data;
}

function emptyWorkspaceData(
  workspace: typeof workspaces.$inferSelect,
): WorkspaceSeed {
  return {
    users: [],
    workspace: {
      classificationActivatedAt: workspace.classificationActivatedAt?.toISOString() ?? null,
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      createdBy: workspace.createdBy,
    },
    teams: [],
    teamMembers: [],
    statuses: [],
    labels: [],
    projects: [],
    issues: [],
    issueRelations: [],
    comments: [],
    cycles: [],
    cycleIssues: [],
    savedFilters: [],
    displayPreferences: [],
    attachments: [],
  };
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
