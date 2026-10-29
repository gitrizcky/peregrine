import { issuePrioritySchema } from "@peregrine/types";
import "server-only";
import { getDb } from "@peregrine/database";
import {
  issues,
  teams,
  workspaces,
  workspaceMembers,
  users,
  statuses,
  labels,
  projects,
  cycles,
  cycleIssues,
  comments,
  issueRelations,
  mobileSessions,
  mobileDevices,
  notificationPreferences,
} from "@peregrine/database/schema";
import { and, eq, inArray, or, sql, desc, asc } from "drizzle-orm";
import { z } from "zod";
import {
  idSchema,
  taskCreateSchema,
  taskPatchSchema,
  commentCreateSchema,
  preferencesSchema,
  deviceSchema,
} from "@peregrine/types/mobile";
import { mobileActor, loginMobile } from "./auth";
import {
  workspaceAccess,
  teamAccess,
  taskAccess,
  serializeTask,
  createTaskTx,
  updateTaskTx,
  commentTx,
  idempotent,
} from "./tasks";
import { ServiceError } from "./errors";
// HTTP policy lives here; domain services never read cookies, redirect, or revalidate.
export async function dispatch(request: Request, path: string[]) {
  const db = getDb();
  const method = request.method;
  const url = new URL(request.url);
  const p = url.searchParams;
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(1000000)
    .parse(p.get("cursor") ?? 0);
  const limit = 50;
  const page = <T>(rows: T[]) => ({
    items: rows.slice(0, limit),
    nextCursor: rows.length > limit ? String(offset + limit) : null,
  });
  async function body() {
    const raw = await request.text();
    if (raw.length > 100000)
      throw new ServiceError(413, "TOO_LARGE", "Request body is too large.");
    try {
      return JSON.parse(raw);
    } catch {
      throw new ServiceError(400, "INVALID_JSON", "Invalid JSON body.");
    }
  }
  if (path.join("/") === "auth/login" && method === "POST")
    return loginMobile(await body());
  const session = await mobileActor(request);
  const actor = session.userId;
  if (path.join("/") === "auth/logout" && method === "POST") {
    await db.delete(mobileSessions).where(eq(mobileSessions.id, session.id));
    return { ok: true };
  }
  if (path[0] === "devices" && path.length === 1) {
    if (method === "DELETE") {
      await db
        .delete(mobileDevices)
        .where(eq(mobileDevices.sessionId, session.id));
      return { ok: true };
    }
    if (method === "PUT") {
      const { token } = deviceSchema.parse(await body());
      await db
        .insert(mobileDevices)
        .values({ token, sessionId: session.id, userId: actor })
        .onConflictDoUpdate({
          target: mobileDevices.token,
          set: { sessionId: session.id, userId: actor, enabled: true },
        });
      return { ok: true };
    }
  }
  if (path[0] === "preferences" && path.length === 1) {
    if (method === "GET") {
      const [value] = await db
        .select()
        .from(notificationPreferences)
        .where(eq(notificationPreferences.userId, actor));
      return value ?? { assignments: true, mentions: true };
    }
    if (method === "PUT") {
      const value = preferencesSchema.parse(await body());
      await db
        .insert(notificationPreferences)
        .values({ userId: actor, ...value })
        .onConflictDoUpdate({
          target: notificationPreferences.userId,
          set: value,
        });
      return value;
    }
  }
  if (path[0] === "workspaces" && method === "GET") {
    if (path.length === 1) {
      return (
        await db
          .select({ workspace: workspaces })
          .from(workspaces)
          .innerJoin(
            workspaceMembers,
            eq(workspaceMembers.workspaceId, workspaces.id),
          )
          .where(eq(workspaceMembers.userId, actor))
          .orderBy(asc(workspaces.name))
      ).map((r) => r.workspace);
    }
    if (path.length === 2) {
      const workspaceId = idSchema.parse(path[1]);
      await workspaceAccess(actor, workspaceId);
      const [workspace] = await db
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId));
      const teamRows = await db
        .select()
        .from(teams)
        .where(eq(teams.workspaceId, workspaceId))
        .orderBy(asc(teams.name));
      const ids = teamRows.map((t) => t.id);
      const members = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          avatarUrl: users.avatarUrl,
          timezone: users.timezone,
        })
        .from(users)
        .innerJoin(workspaceMembers, eq(workspaceMembers.userId, users.id))
        .where(eq(workspaceMembers.workspaceId, workspaceId));
      return {
        workspace,
        teams: teamRows,
        users: members.map((u) => ({
          ...u,
          avatarUrl: u.avatarUrl ?? undefined,
        })),
        statuses: ids.length
          ? await db
              .select()
              .from(statuses)
              .where(inArray(statuses.teamId, ids))
              .orderBy(asc(statuses.position))
          : [],
        labels: ids.length
          ? await db.select().from(labels).where(inArray(labels.teamId, ids)).orderBy(labels.name)
          : [],
      };
    }
  }
  if (path[0] === "tasks" && path.length === 1 && method === "POST") {
    const input = taskCreateSchema.parse(await body());
    await teamAccess(actor, input.teamId);
    return idempotent(
      actor,
      request.headers.get("idempotency-key") ?? "",
      "create-task",
      input,
      (tx) => createTaskTx(tx, actor, input),
    );
  }
  if (path[0] === "tasks" && path.length >= 2) {
    const id = idSchema.parse(path[1]);
    const task = await taskAccess(actor, id);
    if (path.length === 2 && method === "PATCH") {
      const input = taskPatchSchema.parse(await body());
      return db.transaction((tx) => updateTaskTx(tx, actor, id, input));
    }
    if (path.length === 2 && method === "GET") {
      const team = await teamAccess(actor, task.teamId);
      const children = await db
        .select()
        .from(issues)
        .where(eq(issues.parentId, id));
      const relations = await db
        .select()
        .from(issueRelations)
        .where(
          or(
            eq(issueRelations.issueId, id),
            eq(issueRelations.relatedIssueId, id),
          ),
        );
      const relatedIds = [
        ...new Set(
          relations
            .flatMap((r) => [r.issueId, r.relatedIssueId])
            .filter((r) => r !== id),
        ),
      ];
      if (task.parentId) relatedIds.push(task.parentId);
      // Relations may cross teams: only return tasks from accessible workspaces.
      const related = relatedIds.length
        ? await db
            .select({ issue: issues })
            .from(issues)
            .innerJoin(teams, eq(teams.id, issues.teamId))
            .innerJoin(
              workspaceMembers,
              eq(workspaceMembers.workspaceId, teams.workspaceId),
            )
            .where(
              and(
                inArray(issues.id, relatedIds),
                eq(workspaceMembers.userId, actor),
              ),
            )
        : [];
      const accessible = new Set(related.map((r) => r.issue.id));
      return {
        issue: serializeTask(task),
        workspaceId: team.workspaceId,
        children: children.map(serializeTask),
        relations: relations.filter((r) =>
          accessible.has(r.issueId === id ? r.relatedIssueId : r.issueId),
        ),
        relatedIssues: related.map((r) => serializeTask(r.issue)),
      };
    }
    if (path.length === 3 && path[2] === "comments") {
      if (method === "GET")
        return page(
          (
            await db
              .select()
              .from(comments)
              .where(eq(comments.issueId, id))
              .orderBy(desc(comments.createdAt), desc(comments.id))
              .limit(limit + 1)
              .offset(offset)
          ).map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
        );
      if (method === "POST") {
        const input = commentCreateSchema.parse(await body());
        return idempotent(
          actor,
          request.headers.get("idempotency-key") ?? "",
          `comment:${id}`,
          input,
          (tx) => commentTx(tx, actor, id, input),
        );
      }
    }
  }
  if (
    ["projects", "cycles"].includes(path[0]) &&
    path.length === 2 &&
    method === "GET"
  ) {
    const id = idSchema.parse(path[1]);
    const [item] =
      path[0] === "projects"
        ? await db.select().from(projects).where(eq(projects.id, id))
        : await db.select().from(cycles).where(eq(cycles.id, id));
    if (!item) throw new ServiceError(404, "NOT_FOUND", "Item not found.");
    const team = await teamAccess(actor, item.teamId);
    return { ...item, workspaceId: team.workspaceId };
  }
  if (
    path.length === 1 &&
    ["tasks", "projects", "cycles", "search"].includes(path[0]) &&
    method === "GET"
  ) {
    const workspaceId = idSchema.parse(p.get("workspaceId"));
    await workspaceAccess(actor, workspaceId);
    const requestedTeam = p.get("teamId")
      ? idSchema.parse(p.get("teamId"))
      : undefined;
    const workspaceTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.workspaceId, workspaceId));
    if (requestedTeam && !workspaceTeams.some((t) => t.id === requestedTeam))
      throw new ServiceError(403, "ACCESS_DENIED", "Team access denied.");
    const ids = requestedTeam
      ? [requestedTeam]
      : workspaceTeams.map((t) => t.id);
    if (!ids.length)
      return path[0] === "search" ? { issues: [], projects: [] } : page([]);
    if (path[0] === "projects")
      return page(
        await db
          .select()
          .from(projects)
          .where(inArray(projects.teamId, ids))
          .orderBy(asc(projects.name), asc(projects.id))
          .limit(limit + 1)
          .offset(offset),
      );
    if (path[0] === "cycles")
      return page(
        await db
          .select()
          .from(cycles)
          .where(inArray(cycles.teamId, ids))
          .orderBy(desc(cycles.startsAt), desc(cycles.id))
          .limit(limit + 1)
          .offset(offset),
      );
    const q = z
      .string()
      .max(200)
      .parse(p.get("q") ?? "")
      .trim();
    const query = sql`websearch_to_tsquery('english', ${q})`;
    if (path[0] === "search") {
      if (!q) return { issues: [], projects: [] };
      return {
        issues: (
          await db
            .select()
            .from(issues)
            .where(
              and(
                inArray(issues.teamId, ids),
                sql`(${issues.searchVector} @@ ${query} or ${issues.identifier} ilike ${q + "%"})`,
              ),
            )
            .orderBy(
              desc(sql`ts_rank_cd(${issues.searchVector}, ${query})`),
              asc(issues.id),
            )
            .limit(25)
        ).map(serializeTask),
        projects: await db
          .select()
          .from(projects)
          .where(
            and(
              inArray(projects.teamId, ids),
              sql`${projects.searchVector} @@ ${query}`,
            ),
          )
          .orderBy(
            desc(sql`ts_rank_cd(${projects.searchVector}, ${query})`),
            asc(projects.id),
          )
          .limit(25),
      };
    }
    const filters = [inArray(issues.teamId, ids)];
    if (p.get("mine") === "true")
      filters.push(
        sql`(${issues.assigneeIds} @> ${JSON.stringify([actor])}::jsonb or ${issues.assigneeId} = ${actor})`,
      );
    for (const key of ["statusId", "projectId", "parentId"] as const)
      if (p.get(key)) filters.push(eq(issues[key], idSchema.parse(p.get(key))));
    if (p.get("priority"))
      filters.push(
        eq(issues.priority, issuePrioritySchema.parse(p.get("priority"))),
      );
    if (p.get("assigneeId")) {
      const userId = idSchema.parse(p.get("assigneeId"));
      filters.push(
        sql`(${issues.assigneeIds} @> ${JSON.stringify([userId])}::jsonb or ${issues.assigneeId} = ${userId})`,
      );
    }
    if (p.get("labelId"))
      filters.push(
        sql`${issues.labelIds} @> ${JSON.stringify([idSchema.parse(p.get("labelId"))])}::jsonb`,
      );
    if (p.get("cycleId"))
      filters.push(
        inArray(
          issues.id,
          db
            .select({ id: cycleIssues.issueId })
            .from(cycleIssues)
            .where(eq(cycleIssues.cycleId, idSchema.parse(p.get("cycleId")))),
        ),
      );
    if (q)
      filters.push(
        sql`(${issues.searchVector} @@ ${query} or ${issues.identifier} ilike ${q + "%"})`,
      );
    return page(
      (
        await db
          .select()
          .from(issues)
          .where(and(...filters))
          .orderBy(desc(issues.createdAt), desc(issues.id))
          .limit(limit + 1)
          .offset(offset)
      ).map(serializeTask),
    );
  }
  throw new ServiceError(404, "NOT_FOUND", "Endpoint not found.");
}
