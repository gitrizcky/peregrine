import "server-only";
import { getDb } from "@peregrine/database";
import { attachments, checklistItems, clickupImportTasks, comments, cycleIssues, cycles, issues, labels, projects, statuses, teamMembers, teams, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { previewClickUp, MAX_IMPORT_BYTES } from "../import/clickup";
import { importedDescriptionHtml, legacyImportedDescriptionCandidates } from "../import/clickup-content";
import { recalculateProjects } from "./scheduling";
import { createTaskTx, type Transaction } from "./tasks";
import { sanitizeDescriptionHtml } from "@/lib/rich-text/sanitize";
import { lockEstimationWorkspace } from "./estimation";
export class ImportError extends Error {}
export const importRequest = z.object({
  repairDescriptions: z.boolean().default(false),
  teamId: z.uuid(), csv: z.string().max(MAX_IMPORT_BYTES),
  dateOrder: z.enum(["MDY", "DMY"]).default("MDY"), timezone: z.string().max(100).default("Asia/Jakarta"), omitInvalidDates: z.boolean().default(false),
  projectId: z.union([z.uuid(), z.literal(""), z.literal("lists")]).default(""),
  sprintId: z.union([z.uuid(), z.literal("")]).default(""),
  statusMap: z.record(z.string().max(200), z.string().max(100)),
  assigneeMap: z.record(z.string().max(200), z.union([z.uuid(), z.literal("")])).default({}),
});
async function authorize(actor: string, teamId: string, db: ReturnType<typeof getDb> | Transaction) {
  const [team] = await db.select({ id: teams.id, workspaceId: teams.workspaceId, archived: teams.archived }).from(teams)
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, teams.workspaceId), eq(workspaceMembers.userId, actor)))
    .leftJoin(teamMembers, and(eq(teamMembers.teamId, teams.id), eq(teamMembers.userId, actor)))
    .where(and(eq(teams.id, teamId), or(eq(workspaceMembers.role, "Admin"), eq(teamMembers.role, "Admin")))).limit(1);
  if (!team || team.archived) throw new ImportError("Only administrators of an active team or its workspace can import tasks.");
  return team;
}
export async function importClickUp(actor: string, input: unknown, dryRun: boolean) {
  const request = importRequest.parse(input);
  const parsed = previewClickUp(request.csv, request);
  if (parsed.some(row => row.errors.length)) throw new ImportError("Resolve the errors shown in the preview before importing.");
  const db = getDb();
  return db.transaction(async tx => {
    const team = await authorize(actor, request.teamId, tx);
    // Match task mutations: workspace estimation lock before the team row lock.
    await lockEstimationWorkspace(tx, team.workspaceId);
    // Serializes imports and task numbering for this destination, including repeat concurrent uploads.
    await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, team.id)).for("update");
    const existing = await tx.select().from(clickupImportTasks).where(eq(clickupImportTasks.teamId, team.id));
    const existingMap = new Map(existing.map(record => [record.externalId, record.issueId]));
    const pending = parsed.filter(row => !existingMap.has(row.externalId));
    const allStatuses = await tx.select().from(statuses).where(eq(statuses.teamId, team.id));
    const statusRows = allStatuses.filter(s => s.workflowScope === "delivery");
    // Epics exist only once work classification is active; their statuses come from the fixed epic workflow.
    const [workspace] = await tx.select({ classificationActivatedAt: workspaces.classificationActivatedAt }).from(workspaces).where(eq(workspaces.id, team.workspaceId));
    const epicStatuses = allStatuses.filter(s => s.workflowScope === "epic").sort((a, b) => a.position - b.position);
    const epicStatus = epicStatuses.find(s => s.type === "backlog") ?? epicStatuses[0];
    const epicsEnabled = !!workspace?.classificationActivatedAt && !!epicStatus;
    const memberRows = await tx.select({ id: users.id }).from(teamMembers).innerJoin(users, eq(users.id, teamMembers.userId)).where(eq(teamMembers.teamId, team.id));
    const memberIds = new Set(memberRows.map(user => user.id));
    const statusIds = new Map<string, string>();
    const plannedStatuses = new Map<string, string>();
    for (const row of pending) {
      const target = request.statusMap[row.status];
      if (!target) throw new ImportError(`Choose a mapping for status ${row.status}.`);
      if (target.startsWith("new:")) {
        const type = target.slice(4);
        if (!["backlog", "started", "completed", "cancelled"].includes(type) || row.status.length > 100) throw new ImportError("Invalid new status mapping.");
        if (statusRows.some(s => s.name.toLowerCase() === row.status.toLowerCase())) throw new ImportError(`Status ${row.status} already exists. Map it to the existing status.`);
        plannedStatuses.set(row.status, type);
      } else {
        if (!statusRows.some(s => s.id === target)) throw new ImportError("Selected status does not belong to this team.");
        statusIds.set(row.status, target);
      }
      for (const name of row.assignees) {
        const id = request.assigneeMap[name];
        if (id && !memberIds.has(id)) throw new ImportError("Mapped assignees must be members of the destination team.");
      }
    }
    if (request.projectId && request.projectId !== "lists") {
      const [project] = await tx.select().from(projects).where(and(eq(projects.id, request.projectId), eq(projects.teamId, team.id)));
      if (!project) throw new ImportError("Selected project does not belong to this team.");
    }
    if (request.sprintId) {
      const [sprint] = await tx.select().from(cycles).where(and(eq(cycles.id, request.sprintId), eq(cycles.teamId, team.id)));
      if (!sprint) throw new ImportError("Selected sprint does not belong to this team.");
    }
    // The stored form is the sanitized one, and sanitizing lengthens the HTML (it adds link attributes).
    // Check the cap on that form, before the dry-run return, so preview and commit fail the same way.
    const descriptions = new Map(pending.map(row => [row.externalId, sanitizeDescriptionHtml(importedDescriptionHtml(row))]));
    for (const row of pending) {
      if (descriptions.get(row.externalId)!.length > 50000) throw new ImportError(`Description for ${row.externalId} is too long after safe conversion.`);
    }
    const repairs: { id: string; before: string; after: string }[] = [];
    if (request.repairDescriptions) {
      const imported = await tx.select({ id: issues.id, description: issues.description }).from(issues).where(eq(issues.teamId, team.id));
      const byId = new Map(imported.map(task => [task.id, task]));
      for (const row of parsed) {
        const id = existingMap.get(row.externalId);
        const task = id ? byId.get(id) : undefined;
        const before = task?.description ?? "";
        // Repairs write directly, not through createTaskTx, so sanitize here too.
        const after = sanitizeDescriptionHtml(importedDescriptionHtml(row));
        if (task && legacyImportedDescriptionCandidates(row).includes(before) && before !== after) {
          if (after.length > 50000) throw new ImportError(`Description for ${row.externalId} is too long after safe conversion.`);
          repairs.push({ id: task.id, before, after });
        }
      }
    }
    const summary = { repaired: repairs.length, imported: pending.length, skipped: parsed.length - pending.length, checklists: pending.reduce((n,r)=>n+r.checklists.length,0), comments: pending.reduce((n,r)=>n+r.comments.length,0), documents: pending.reduce((n,r)=>n+r.documents.length,0), ignoredFiles: pending.reduce((n,r)=>n+r.ignoredFiles,0) };
    if (dryRun) return { ...summary, rows: parsed.map(row => ({ ...row, duplicate: existingMap.has(row.externalId), repairable: repairs.some(repair => repair.id === existingMap.get(row.externalId)) })) };
    let repaired = 0;
    for (const repair of repairs) {
      // Compare again in the UPDATE so concurrent manual edits are never overwritten.
      const updated = await tx.update(issues).set({ description: repair.after }).where(and(eq(issues.id, repair.id), eq(issues.teamId, team.id), eq(issues.description, repair.before))).returning({ id: issues.id });
      repaired += updated.length;
    }
    summary.repaired = repaired;
    if (!pending.length) return { ...summary, rows: [] };
    for (const [name, type] of plannedStatuses) {
      const [status] = await tx.insert(statuses).values({ teamId: team.id, name, type: type as "started" | "backlog" | "completed" | "cancelled", color: "#6e8ffb", position: Math.max(-1, ...allStatuses.map(s => s.position)) + 1 + statusIds.size }).returning();
      statusIds.set(name, status.id);
    }
    const labelRows = await tx.select().from(labels).where(eq(labels.teamId, team.id));
    const labelIds = new Map(labelRows.map(label => [label.name.toLowerCase(), label.id]));
    for (const name of new Set(pending.flatMap(row=>row.tags))) {
      if (!name || name.length > 100) throw new ImportError("Labels must contain 1–100 characters.");
      if (!labelIds.has(name.toLowerCase())) {
        const [label] = await tx.insert(labels).values({ teamId: team.id, name, color: "#6e8ffb" }).returning();
        labelIds.set(name.toLowerCase(), label.id);
      }
    }
    const projectRows = await tx.select().from(projects).where(eq(projects.teamId, team.id));
    const projectIds = new Map(projectRows.map(project => [project.name.toLowerCase(), project.id]));
    if (request.projectId === "lists") for (const name of new Set(pending.map(row=>row.list).filter(Boolean))) {
      if (name.length > 200) throw new ImportError("List names must be at most 200 characters.");
      if (!projectIds.has(name.toLowerCase())) {
        const [project] = await tx.insert(projects).values({ teamId: team.id, name, leadId: actor, status: "Planned" }).returning();
        projectIds.set(name.toLowerCase(), project.id);
      }
    }
    const created = new Map(existingMap);
    const ordered = [...pending.filter(row=>!row.flatParent), ...pending.filter(row=>row.flatParent)];
    for (const row of ordered) {
      const parentId = row.flatParent ? created.get(row.flatParent) : null;
      if (row.flatParent && !parentId) throw new ImportError(`Parent ${row.flatParent} was imported previously and deleted. Restore it or remove the parent reference in the CSV.`);
      const assigneeIds = [...new Set(row.assignees.map(name=>request.assigneeMap[name]).filter((id): id is string => !!id))];
      const description = descriptions.get(row.externalId)!;
      const asEpic = epicsEnabled && row.isEpic;
      const task = await createTaskTx(tx, actor, { teamId: team.id, title: row.title, description, ...(asEpic ? { workType: "epic" as const, statusId: epicStatus!.id } : { statusId: statusIds.get(row.status)! }), priority: row.priority, projectId: request.projectId === "lists" ? projectIds.get(row.list.toLowerCase()) ?? null : request.projectId || null, parentId: parentId ?? null, assigneeIds, labelIds: row.tags.map(name=>labelIds.get(name.toLowerCase())!), plannedStart: row.start, dueDate: row.due }, { recalculate: false, seedChecklist: false, notify: false });
      created.set(row.externalId, task.id);
      if (row.createdAt) await tx.update(issues).set({ createdAt: new Date(row.createdAt) }).where(eq(issues.id, task.id));
      await tx.insert(clickupImportTasks).values({ teamId: team.id, externalId: row.externalId, issueId: task.id, sourceUrl: row.sourceUrl, importedBy: actor });
      if (request.sprintId && task.workType !== "subtask") await tx.insert(cycleIssues).values({ cycleId: request.sprintId, issueId: task.id });
      if (row.checklists.length) await tx.insert(checklistItems).values(row.checklists.map((item, position)=>({ ...item, position, issueId: task.id })));
      if (row.documents.length) await tx.insert(attachments).values(row.documents.map(doc=>({ issueId: task.id, type: "onedrive" as const, name: doc.name, url: doc.url })));
      if (row.comments.length) await tx.insert(comments).values(row.comments.map(comment=>({ issueId: task.id, userId: actor, body: comment.body, ...(comment.createdAt ? {createdAt:new Date(comment.createdAt)} : {}) })));
    }
    await recalculateProjects(tx,actor,[request.projectId === "lists" ? null : request.projectId,...projectIds.values()]);
    return { ...summary, rows: [] };
  });
}
