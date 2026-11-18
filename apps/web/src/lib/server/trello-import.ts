import "server-only";
import { getDb } from "@peregrine/database";
import { attachments, checklistItems, comments, cycleIssues, cycles, issues, labels, projects, statuses, teamMembers, teams, trelloImportTasks, users, workspaceMembers } from "@peregrine/database/schema";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { cardDescriptionHtml, labelGroups, MAX_DESCRIPTION_LENGTH, parseTrelloBoard, TRELLO_TIMEZONES } from "../import/trello";
import { sanitizeDescriptionHtml } from "@/lib/rich-text/sanitize";
import { lockEstimationWorkspace } from "./estimation";
import { recalculateProjects } from "./scheduling";
import { createTaskTx, type Transaction } from "./tasks";

/** Messages are safe to show: they never contain SQL, credentials, or raw export content beyond names. */
export class TrelloImportError extends Error {}

const statusType = z.enum(["backlog", "started", "completed", "cancelled"]);
export const trelloImportRequest = z.object({
  teamId: z.uuid(),
  project: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("board") }).strict(),
    z.object({ mode: z.literal("existing"), projectId: z.uuid() }).strict(),
  ]),
  sprintId: z.union([z.uuid(), z.literal("")]).default(""),
  timezone: z.enum(TRELLO_TIMEZONES).default("Asia/Jakarta"),
  includeArchived: z.boolean().default(false),
  omitInvalidDates: z.boolean().default(false),
  listMap: z.record(z.string().max(64), z.union([
    z.object({ statusId: z.uuid() }).strict(),
    z.object({ name: z.string().trim().min(1).max(100), type: statusType }).strict(),
  ])),
  memberMap: z.record(z.string().max(64), z.union([z.uuid(), z.literal("")])).default({}),
}).strict();

type Connection = ReturnType<typeof getDb> | Transaction;
async function authorize(actor: string, teamId: string, db: Connection) {
  const [team] = await db.select({ id: teams.id, workspaceId: teams.workspaceId, archived: teams.archived }).from(teams)
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, teams.workspaceId), eq(workspaceMembers.userId, actor)))
    .leftJoin(teamMembers, and(eq(teamMembers.teamId, teams.id), eq(teamMembers.userId, actor)))
    .where(and(eq(teams.id, teamId), or(eq(workspaceMembers.role, "Admin"), eq(teamMembers.role, "Admin")))).limit(1);
  if (!team || team.archived) throw new TrelloImportError("Only administrators of an active team or its workspace can import tasks.");
  return team;
}

const short = (title: string) => (title.length > 60 ? `${title.slice(0, 57)}…` : title);

/**
 * Validates (dryRun) or imports one Trello board export. Validation writes nothing. The import is one transaction:
 * any failure rolls back every task, status, label, project, comment, checklist item, link, and mapping row.
 */
export async function importTrello(actor: string, text: string, input: unknown, dryRun: boolean) {
  const request = trelloImportRequest.parse(input);
  const board = parseTrelloBoard(text, request);
  const included = board.cards.filter(card => card.included);
  const failing = included.find(card => card.errors.length);
  if (failing) throw new TrelloImportError(`Resolve the errors shown in the preview before importing (first: “${short(failing.title || failing.externalId)}”).`);
  if (!included.length) throw new TrelloImportError("This export has no cards to import with the selected options.");
  const db = getDb();
  return db.transaction(async tx => {
    const team = await authorize(actor, request.teamId, tx);
    // Same lock order as task mutations: workspace estimation lock, then the team row. This also serializes repeated
    // or concurrent confirmations of the same file, so a retry sees the first import's mapping rows and skips them.
    await lockEstimationWorkspace(tx, team.workspaceId);
    await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, team.id)).for("update");

    const existing = await tx.select({ externalId: trelloImportTasks.externalId }).from(trelloImportTasks).where(eq(trelloImportTasks.teamId, team.id));
    const imported = new Set(existing.map(row => row.externalId));
    const pending = included.filter(card => !imported.has(card.externalId));

    const allStatuses = await tx.select().from(statuses).where(eq(statuses.teamId, team.id));
    const delivery = allStatuses.filter(status => status.workflowScope === "delivery");
    const statusFor = new Map<string, string>();
    const plannedStatuses = new Map<string, { name: string; type: z.infer<typeof statusType> }>();
    for (const listId of new Set(pending.map(card => card.listId))) {
      const list = board.lists.find(l => l.id === listId)!;
      const target = request.listMap[listId];
      if (!target) throw new TrelloImportError(`Choose a status for the Trello list “${list.name}”.`);
      if ("statusId" in target) {
        if (!delivery.some(status => status.id === target.statusId)) throw new TrelloImportError(`The status chosen for “${list.name}” does not belong to this team.`);
        statusFor.set(listId, target.statusId);
        continue;
      }
      const key = target.name.toLowerCase();
      if (allStatuses.some(status => status.name.trim().toLowerCase() === key)) throw new TrelloImportError(`Status “${target.name}” already exists. Map “${list.name}” to the existing status.`);
      const planned = plannedStatuses.get(key);
      if (planned && planned.type !== target.type) throw new TrelloImportError(`New status “${target.name}” is given two different categories.`);
      plannedStatuses.set(key, { name: target.name, type: target.type });
    }

    const memberRows = await tx.select({ id: users.id }).from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId)).where(eq(teamMembers.teamId, team.id));
    const memberIds = new Set(memberRows.map(row => row.id));
    for (const [sourceId, userId] of Object.entries(request.memberMap)) {
      if (userId && !memberIds.has(userId)) throw new TrelloImportError("Mapped people must be members of the destination team.");
      if (userId && !board.members.some(member => member.id === sourceId)) throw new TrelloImportError("A member mapping refers to someone who is not in this export.");
    }

    const teamProjects = await tx.select({ id: projects.id, name: projects.name }).from(projects).where(eq(projects.teamId, team.id));
    let projectId: string | null = null;
    let createProject = false;
    if (request.project.mode === "existing") {
      const chosen = request.project.projectId;
      if (!teamProjects.some(project => project.id === chosen)) throw new TrelloImportError("The selected project does not belong to this team.");
      projectId = chosen;
    } else {
      const matches = teamProjects.filter(project => project.name.trim().toLowerCase() === board.name.toLowerCase());
      if (matches.length > 1) throw new TrelloImportError(`Several projects are named “${board.name}”. Choose one of them as the destination.`);
      projectId = matches[0]?.id ?? null;
      createProject = !matches.length;
    }
    if (request.sprintId) {
      const [sprint] = await tx.select({ id: cycles.id }).from(cycles).where(and(eq(cycles.id, request.sprintId), eq(cycles.teamId, team.id)));
      if (!sprint) throw new TrelloImportError("The selected sprint does not belong to this team.");
    }

    const teamLabels = await tx.select().from(labels).where(eq(labels.teamId, team.id));
    const groups = labelGroups({ ...board, cards: pending });
    const labelsToCreate = groups.filter(group => !teamLabels.some(label => label.name.trim().toLowerCase() === group.key));

    // The cap applies to the stored (sanitized) form, which is longer than the converted HTML. Checking it before the
    // dry-run return makes validation and import fail the same way. Nothing is ever truncated.
    const descriptions = new Map<string, string>();
    for (const card of pending) {
      const html = sanitizeDescriptionHtml(cardDescriptionHtml(card, board, request.memberMap));
      if (html.length > MAX_DESCRIPTION_LENGTH) throw new TrelloImportError(`The description of “${short(card.title)}” is ${html.length.toLocaleString("en")} characters with import details; the limit is 50,000.`);
      descriptions.set(card.externalId, html);
    }

    const summary = {
      imported: pending.length,
      skipped: included.length - pending.length,
      excluded: board.cards.length - included.length,
      comments: pending.reduce((n, card) => n + card.comments.length, 0),
      checklists: pending.reduce((n, card) => n + card.checklists.length, 0),
      documents: pending.reduce((n, card) => n + card.documents.length, 0),
      attachments: pending.reduce((n, card) => n + card.attachments.length, 0),
      warnings: board.warnings.length + pending.reduce((n, card) => n + card.warnings.length, 0),
      project: { name: createProject ? board.name : teamProjects.find(project => project.id === projectId)!.name, create: createProject },
      statusesToCreate: [...plannedStatuses.values()].map(status => status.name),
      labelsToCreate: labelsToCreate.map(group => group.name),
    };
    const duplicates = included.filter(card => imported.has(card.externalId)).map(card => card.externalId);
    if (dryRun || !pending.length) return { ...summary, duplicates };

    let nextPosition = Math.max(-1, ...allStatuses.map(status => status.position)) + 1;
    const createdStatus = new Map<string, string>();
    for (const [key, status] of plannedStatuses) {
      const [row] = await tx.insert(statuses).values({ teamId: team.id, name: status.name, type: status.type, color: "#6e8ffb", position: nextPosition++ }).returning({ id: statuses.id });
      createdStatus.set(key, row.id);
    }
    for (const [listId, target] of Object.entries(request.listMap)) {
      if ("name" in target && createdStatus.has(target.name.toLowerCase())) statusFor.set(listId, createdStatus.get(target.name.toLowerCase())!);
    }

    const labelIdFor = new Map<string, string>();
    for (const group of groups) {
      let id = teamLabels.find(label => label.name.trim().toLowerCase() === group.key)?.id;
      if (!id) [{ id }] = await tx.insert(labels).values({ teamId: team.id, name: group.name, color: group.color }).returning({ id: labels.id });
      for (const sourceId of group.sourceIds) labelIdFor.set(sourceId, id);
    }

    if (createProject) [{ id: projectId }] = await tx.insert(projects).values({ teamId: team.id, name: board.name, leadId: actor, status: "Planned" }).returning({ id: projects.id });

    for (const card of pending) {
      const assigneeIds = [...new Set(card.memberIds.map(id => request.memberMap[id]).filter((id): id is string => !!id))];
      const task = await createTaskTx(tx, actor, {
        teamId: team.id, title: card.title, description: descriptions.get(card.externalId)!, statusId: statusFor.get(card.listId)!,
        priority: "No Priority", projectId, assigneeIds, labelIds: [...new Set(card.labelIds.map(id => labelIdFor.get(id)!))],
        plannedStart: card.start, dueDate: card.due,
      }, { recalculate: false, seedChecklist: false, notify: false });
      if (card.createdAt) await tx.update(issues).set({ createdAt: new Date(card.createdAt) }).where(eq(issues.id, task.id));
      await tx.insert(trelloImportTasks).values({ teamId: team.id, boardId: board.id, externalId: card.externalId, issueId: task.id, sourceUrl: card.sourceUrl, importedBy: actor });
      if (request.sprintId && task.workType !== "subtask") await tx.insert(cycleIssues).values({ cycleId: request.sprintId, issueId: task.id });
      if (card.checklists.length) await tx.insert(checklistItems).values(card.checklists.map((item, position) => ({ ...item, position, issueId: task.id })));
      if (card.documents.length) await tx.insert(attachments).values(card.documents.map(doc => ({ issueId: task.id, type: "onedrive" as const, name: doc.name, url: doc.url })));
      if (card.comments.length) await tx.insert(comments).values(card.comments.map(comment => ({ issueId: task.id, userId: actor, body: comment.body, createdAt: new Date(comment.createdAt) })));
    }
    await recalculateProjects(tx, actor, [projectId]);
    return { ...summary, duplicates };
  });
}
