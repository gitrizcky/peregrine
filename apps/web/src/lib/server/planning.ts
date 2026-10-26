import "server-only";
import { getDb } from "@peregrine/database";
import {
  workspaces,
  workspaceMembers,
  teams,
  projects,
  cycles,
  users,
  issues,
  cycleIssues,
  statuses,
  reportingEvents,
} from "@peregrine/database/schema";
import { and, eq, inArray, sql, gte, lte, asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireUser } from "./auth";
import {
  addDays,
  dateValid,
  dayInZone,
  midnight,
  type Filters,
  type HistoryEvent,
  type TaskSnapshot,
} from "@/lib/reporting/model";
export type Query = Record<string, string | string[] | undefined>;
export const scalar = (q: Query, key: string) =>
  typeof q[key] === "string" ? (q[key] as string) : "";
export async function planningContext(
  slug: string,
  q: Query,
  historical = false,
) {
  const user = await requireUser();
  const db = getDb();
  const [record] = await db
    .select({ workspace: workspaces, role: workspaceMembers.role })
    .from(workspaces)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, workspaces.id),
        eq(workspaceMembers.userId, user.id),
      ),
    )
    .where(eq(workspaces.slug, slug));
  if (!record) notFound();
  const teamRows = await db
    .select()
    .from(teams)
    .where(eq(teams.workspaceId, record.workspace.id));
  const ids = teamRows.map((t) => t.id);
  const [projectRows, cycleRows, userRows] = await Promise.all([
    ids.length
      ? db.select().from(projects).where(inArray(projects.teamId, ids))
      : ([] as (typeof projects.$inferSelect)[]),
    ids.length
      ? db.select().from(cycles).where(inArray(cycles.teamId, ids))
      : ([] as (typeof cycles.$inferSelect)[]),
    db
      .select({ id: users.id, name: users.name })
      .from(users)
      .innerJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.userId, users.id),
          eq(workspaceMembers.workspaceId, record.workspace.id),
        ),
      ),
  ]);
  if (historical) {
    const archivedCycles = await db.execute(
      sql`SELECT DISTINCT ON (entity_id) data FROM peregrine.reporting_events WHERE workspace_id=${record.workspace.id} AND entity_type='cycle' ORDER BY entity_id,occurred_at DESC,id DESC`,
    );
    for (const { data } of archivedCycles as unknown as {
      data: {
        id: string;
        team_id: string;
        name: string;
        starts_at: string;
        ends_at: string;
      };
    }[]) {
      if (!cycleRows.some((c) => c.id === data.id))
        cycleRows.push({
          id: data.id,
          teamId: data.team_id,
          name: data.name + " (deleted)",
          startsAt: data.starts_at,
          endsAt: data.ends_at,
        });
    }
    const archivedProjects = await db.execute(
      sql`SELECT DISTINCT ON (data->>'projectId') data FROM peregrine.reporting_events WHERE workspace_id=${record.workspace.id} AND entity_type='task' AND data->>'projectId' IS NOT NULL ORDER BY data->>'projectId',occurred_at DESC,id DESC`,
    );
    for (const { data } of archivedProjects as unknown as {
      data: { projectId: string; projectName?: string; teamId: string };
    }[]) {
      if (!projectRows.some((p) => p.id === data.projectId))
        projectRows.push({
          id: data.projectId,
          teamId: data.teamId,
          name: (data.projectName || "Deleted project") + " (deleted)",
          description: "",
          status: "Cancelled",
          leadId: "",
          targetDate: "",
          plannedStart: null,
          createdAt: new Date(0),
          scheduleRevision: 0,
          scheduleCalendar: null,
          linearId: null,
          searchVector: "",
        });
    }
  }
  const filters: Filters = {};
  for (const [key, rows] of [
    ["team", teamRows],
    ["project", projectRows],
    ["cycle", cycleRows],
    ["assignee", userRows],
  ] as const) {
    const value = scalar(q, key);
    if (value) {
      if (
        !(key === "assignee" && value === "unassigned") &&
        !rows.some((r) => r.id === value)
      )
        notFound();
      filters[key] = value;
    }
  }
  if (
    filters.team &&
    ((filters.project &&
      projectRows.find((p) => p.id === filters.project)?.teamId !==
        filters.team) ||
      (filters.cycle &&
        cycleRows.find((c) => c.id === filters.cycle)?.teamId !== filters.team))
  )
    notFound();
  return {
    workspace: record.workspace,
    role: record.role,
    teams: teamRows,
    projects: projectRows,
    cycles: cycleRows,
    users: userRows,
    filters,
  };
}
export type PlanningContext = Awaited<ReturnType<typeof planningContext>>;
export function reportingRange(ctx: PlanningContext, q: Query) {
  const today = dayInZone(new Date(), ctx.workspace.reportingTimezone);
  const from = scalar(q, "from") || addDays(today, -83),
    to = scalar(q, "to") || today;
  if (
    !dateValid(from) ||
    !dateValid(to) ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 366 * 86400000
  )
    throw new Error("Choose a valid reporting range of up to one year.");
  return {
    from,
    to,
    start: midnight(from, ctx.workspace.reportingTimezone),
    end: midnight(addDays(to, 1), ctx.workspace.reportingTimezone),
    today,
  };
}
export async function currentTasks(ctx: PlanningContext) {
  const ids = ctx.teams.map((t) => t.id);
  if (!ids.length) return [] as TaskSnapshot[];
  const db = getDb();
  // One current projection per task; actual rows determine whether the task still exists.
  const result = await db.execute(
    sql`SELECT DISTINCT ON (e.entity_id) e.data FROM peregrine.reporting_events e JOIN peregrine.issues i ON i.id=e.entity_id WHERE e.workspace_id=${ctx.workspace.id} AND e.entity_type='task' ORDER BY e.entity_id,e.occurred_at DESC,e.id DESC`,
  );
  return (result as unknown as { data: TaskSnapshot }[]).map((r) => r.data);
}
export async function taskHistory(
  ctx: PlanningContext,
  from: string,
  to: string,
) {
  const db = getDb();
  const baseline = await db.execute(
    sql`SELECT DISTINCT ON (entity_id) id,occurred_at,data,kind FROM peregrine.reporting_events WHERE workspace_id=${ctx.workspace.id} AND entity_type='task' AND occurred_at < ${from}::timestamptz ORDER BY entity_id,occurred_at DESC,id DESC`,
  );
  const during = await db
    .select()
    .from(reportingEvents)
    .where(
      and(
        eq(reportingEvents.workspaceId, ctx.workspace.id),
        eq(reportingEvents.entityType, "task"),
        gte(reportingEvents.occurredAt, new Date(from)),
        lte(reportingEvents.occurredAt, new Date(to)),
      ),
    )
    .orderBy(asc(reportingEvents.occurredAt), asc(reportingEvents.id));
  return [
    ...(
      baseline as unknown as {
        id: number;
        occurred_at: string;
        data: TaskSnapshot;
        kind: string;
      }[]
    ).map((r) => ({
      id: Number(r.id),
      occurredAt: new Date(r.occurred_at).toISOString(),
      data: r.data,
      kind: r.kind,
    })),
    ...during.map((r) => ({
      id: r.id,
      occurredAt: r.occurredAt.toISOString(),
      data: r.data as TaskSnapshot,
      kind: r.kind,
    })),
  ].sort(
    (a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id - b.id,
  ) as HistoryEvent[];
}
export async function timelineTasks(
  ctx: PlanningContext,
  start: string,
  end: string,
  showCancelled: boolean,
) {
  const db = getDb(),
    ids = ctx.teams.map((t) => t.id);
  if (!ids.length) return [];
  const conditions = [inArray(issues.teamId, ids)];
  if (ctx.filters.team) conditions.push(eq(issues.teamId, ctx.filters.team));
  if (ctx.filters.project)
    conditions.push(eq(issues.projectId, ctx.filters.project));
  if (ctx.filters.assignee)
    conditions.push(
      ctx.filters.assignee === "unassigned"
        ? sql`jsonb_array_length(${issues.assigneeIds})=0 AND ${issues.assigneeId} IS NULL`
        : sql`(${issues.assigneeIds} ? ${ctx.filters.assignee} OR ${issues.assigneeId}=${ctx.filters.assignee})`,
    );
  if (ctx.filters.cycle)
    conditions.push(
      sql`EXISTS (SELECT 1 FROM ${cycleIssues} WHERE ${cycleIssues.issueId}=${issues.id} AND ${cycleIssues.cycleId}=${ctx.filters.cycle})`,
    );
  if (!showCancelled) conditions.push(sql`${statuses.type} <> 'cancelled'`);
  conditions.push(
    sql`((${issues.plannedStart} IS NULL AND ${issues.dueDate} IS NULL) OR (COALESCE(${issues.dueDate},${issues.plannedStart}) >= ${start}::date AND COALESCE(${issues.plannedStart},${issues.dueDate}) <= ${end}::date))`,
  );
  return db
    .select({
      id: issues.id,
      identifier: issues.identifier,
      title: issues.title,
      teamId: issues.teamId,
      projectId: issues.projectId,
      parentId: issues.parentId,
      plannedStart: issues.plannedStart,
      dueDate: issues.dueDate,
      status: statuses.type,
    })
    .from(issues)
    .innerJoin(statuses, eq(statuses.id, issues.statusId))
    .where(and(...conditions))
    .orderBy(asc(issues.identifier));
}
