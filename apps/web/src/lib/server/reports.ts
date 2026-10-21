import "server-only";
import { getDb } from "@peregrine/database";
import { reportingEvents } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
import {
  addDays,
  at,
  completedDuring,
  cycleMetrics,
  dayInZone,
  durationDays,
  matches,
  midnight,
  percentile,
  unfinished,
  type Cohort,
  type TaskSnapshot,
} from "@/lib/reporting/model";
import {
  currentTasks,
  taskHistory,
  reportingRange,
  type PlanningContext,
  type Query,
} from "./planning";
export async function buildReports(ctx: PlanningContext, q: Query) {
  const range = reportingRange(ctx, q),
    zone = ctx.workspace.reportingTimezone;
  const now = new Date().toISOString();
  const end = range.end < now ? range.end : now;
  const visibleCycles = ctx.cycles.filter(
    (c) =>
      (!ctx.filters.team || c.teamId === ctx.filters.team) &&
      (!ctx.filters.cycle || c.id === ctx.filters.cycle) &&
      c.startsAt <= range.to &&
      c.endsAt >= range.from,
  );
  const first = visibleCycles.reduce(
    (value, c) => (c.startsAt < value ? c.startsAt : value),
    range.from,
  );
  const [history, current, cycleChanges] = await Promise.all([
    taskHistory(ctx, midnight(first, zone), end),
    currentTasks(ctx),
    getDb()
      .selectDistinct({ entityId: reportingEvents.entityId })
      .from(reportingEvents)
      .where(
        and(
          eq(reportingEvents.workspaceId, ctx.workspace.id),
          eq(reportingEvents.entityType, "cycle"),
          eq(reportingEvents.kind, "schedule"),
        ),
      ),
  ]);
  const cohorts: Cohort[] = [];
  function add(
    key: string,
    label: string,
    tasks: TaskSnapshot[],
    detail?: string,
    value?: number | null,
  ) {
    const c = { key, label, tasks, detail, value };
    cohorts.push(c);
    return c;
  }
  const currentFiltered = current.filter((t) => matches(t, ctx.filters));
  const open = currentFiltered.filter(unfinished);
  const health = [
    add("open", "Open tasks", open),
    add(
      "started",
      "In progress",
      open.filter((t) => t.statusType === "started"),
    ),
    add(
      "overdue",
      "Overdue",
      open.filter((t) => t.dueDate && t.dueDate < range.today),
    ),
    add(
      "unassigned",
      "Unassigned",
      open.filter((t) => !t.assigneeIds.length),
    ),
  ];
  const historical = at(history, end, false).filter((t) =>
    matches(t, ctx.filters),
  );
  const done = completedDuring(historical, range.start, end);
  const throughput: Cohort[] = [];
  let week = addDays(
    range.from,
    -((new Date(range.from + "T12:00Z").getUTCDay() + 6) % 7),
  );
  while (week <= range.to) {
    const until = addDays(week, 7),
      key = week;
    throughput.push(
      add(
        "week-" + key,
        key,
        done.filter((t) => {
          const day = dayInZone(t.completedAt!, zone);
          return day >= key && day < until;
        }),
      ),
    );
    week = until;
  }
  add("completed", "Tasks completed", done);
  const lead = done.filter(
    (t) => t.createdAt && durationDays(t.createdAt, t.completedAt!) >= 0,
  );
  const elapsed = done.filter(
    (t) =>
      t.firstStartedAt &&
      !t.unknownStart &&
      durationDays(t.firstStartedAt, t.completedAt!) >= 0,
  );
  const unknownCompletions = historical.filter(
    (t) => t.statusType === "completed" && !t.completedAt,
  ).length;
  const flow = [
    add(
      "lead-median",
      "Median lead time",
      lead,
      `${lead.length} samples · ${unknownCompletions + done.length - lead.length} excluded`,
      percentile(
        lead.map((t) => durationDays(t.createdAt, t.completedAt!)),
        0.5,
      ),
    ),
    add(
      "lead-p85",
      "85th percentile lead time",
      lead,
      `${lead.length} samples`,
      percentile(
        lead.map((t) => durationDays(t.createdAt, t.completedAt!)),
        0.85,
      ),
    ),
    add(
      "flow-median",
      "Median time from first start",
      elapsed,
      `${elapsed.length} samples · ${unknownCompletions + done.length - elapsed.length} excluded`,
      percentile(
        elapsed.map((t) => durationDays(t.firstStartedAt!, t.completedAt!)),
        0.5,
      ),
    ),
    add(
      "flow-p85",
      "85th percentile time from first start",
      elapsed,
      `${elapsed.length} samples`,
      percentile(
        elapsed.map((t) => durationDays(t.firstStartedAt!, t.completedAt!)),
        0.85,
      ),
    ),
  ];
  const aging = open
    .filter((t) => t.statusType === "started")
    .sort((a, b) =>
      (a.currentStartedAt || "9999").localeCompare(
        b.currentStartedAt || "9999",
      ),
    )
    .map((t) =>
      add(
        "aging-" + t.id,
        `${t.identifier} ${t.title}`,
        [t],
        t.currentStartedAt
          ? "Elapsed days in current started period"
          : "Start date unknown",
        t.currentStartedAt ? durationDays(t.currentStartedAt, now) : null,
      ),
    );
  const workload = [...ctx.users, { id: "unassigned", name: "Unassigned" }].map(
    (user) => ({
      name: user.name,
      total: add(
        "workload-" + user.id,
        user.name,
        open.filter((t) =>
          user.id === "unassigned"
            ? !t.assigneeIds.length
            : t.assigneeIds.includes(user.id),
        ),
      ),
      priorities: ["Urgent", "High", "Medium", "Low", "No Priority"].map(
        (priority) =>
          add(
            `workload-${user.id}-${priority}`,
            priority,
            open.filter(
              (t) =>
                (user.id === "unassigned"
                  ? !t.assigneeIds.length
                  : t.assigneeIds.includes(user.id)) && t.priority === priority,
            ),
          ),
      ),
    }),
  );
  const projectHealth = ctx.projects
    .filter(
      (p) =>
        p.targetDate !== "" &&
        (!ctx.filters.team || p.teamId === ctx.filters.team) &&
        (!ctx.filters.project || p.id === ctx.filters.project),
    )
    .map((project) => {
      const tasks = currentFiltered.filter((t) => t.projectId === project.id),
        active = tasks.filter(unfinished),
        completed = tasks.filter((t) => t.statusType === "completed");
      return {
        project,
        progress: tasks.length
          ? Math.round((completed.length / tasks.length) * 100)
          : 0,
        late: !!project.targetDate && project.targetDate < range.today && active.length > 0,
        all: add("project-" + project.id, project.name, tasks),
        open: add("project-open-" + project.id, "Open", active),
        overdue: add(
          "project-overdue-" + project.id,
          "Overdue",
          active.filter((t) => t.dueDate && t.dueDate < range.today),
        ),
      };
    })
    .filter(
      (row) =>
        (!ctx.filters.cycle && !ctx.filters.assignee) || row.all.tasks.length,
    );
  const cycleReports = visibleCycles.map((cycle) => {
    const begin = midnight(cycle.startsAt, zone),
      finish = midnight(addDays(cycle.endsAt, 1), zone),
      cutoff = finish < end ? finish : end;
    const m = cycleMetrics(history, cycle.id, begin, cutoff, ctx.filters);
    const metrics = [
      ["initial", "Committed"],
      ["added", "Added scope"],
      ["removed", "Removed scope"],
      ["completed", "Completed"],
      ["committedCompleted", "Committed delivered"],
      ["addedCompleted", "Added delivered"],
      ["cancelled", "Cancelled"],
      ["remaining", finish <= now ? "Carryover" : "Remaining"],
    ] as const;
    return {
      cycle,
      partial: begin < ctx.workspace.trackingStartedAt.toISOString(),
      changed: cycleChanges.some((e) => e.entityId === cycle.id),
      metrics: metrics.map(([key, label]) =>
        add(`cycle-${cycle.id}-${key}`, label, m[key]),
      ),
      cutoff,
    };
  });
  const selected =
    cycleReports.find((c) => c.cycle.id === ctx.filters.cycle) ||
    cycleReports[0];
  const burnup: { date: string; scope: Cohort; done: Cohort }[] = [];
  if (selected) {
    const c = selected.cycle,
      begin = midnight(c.startsAt, zone);
    let date = c.startsAt;
    const last = [c.endsAt, range.to, range.today].sort()[0];
    // Rendering a daily chart is bounded to the chosen reporting window.
    if (date < range.from) date = range.from;
    while (date <= last) {
      const cutoff = midnight(addDays(date, 1), zone);
      const m = cycleMetrics(
        history,
        c.id,
        begin,
        cutoff < end ? cutoff : end,
        ctx.filters,
      );
      burnup.push({
        date,
        scope: add(`scope-${c.id}-${date}`, "Scope", m.scope),
        done: add(`burnup-${c.id}-${date}`, "Completed", m.completed),
      });
      date = addDays(date, 1);
    }
  }
  return {
    range,
    health,
    throughput,
    flow,
    aging,
    workload,
    projectHealth,
    cycleReports,
    burnup,
    burnupCycle: selected?.cycle,
    cohorts,
    partial: range.start < ctx.workspace.trackingStartedAt.toISOString(),
  };
}
