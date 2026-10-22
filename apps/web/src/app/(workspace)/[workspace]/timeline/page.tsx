import Link from "next/link";
import { getDb } from "@peregrine/database";
import { cycleIssues } from "@peregrine/database/schema";
import { inArray } from "drizzle-orm";
import {
  planningContext,
  scalar,
  timelineTasks,
  type Query,
} from "@/lib/server/planning";
import { addDays, dateValid, dayInZone } from "@/lib/reporting/model";
import { PlanningFilters, queryLink } from "@/components/planning/filter-bar";
import {
  TimelineView,
  type TimelineRow,
} from "@/components/planning/timeline-view";
import { PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
export default async function TimelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string }>;
  searchParams: Promise<Query>;
}) {
  const { workspace } = await params,
    q = await searchParams,
    ctx = await planningContext(workspace, q);
  const today = dayInZone(new Date(), ctx.workspace.reportingTimezone);
  const zoom = ["week", "month", "quarter"].includes(scalar(q, "zoom"))
    ? scalar(q, "zoom")
    : "month";
  const anchor = dateValid(scalar(q, "date")) ? scalar(q, "date") : today;
  let start = anchor;
  if (zoom === "week")
    start = addDays(
      anchor,
      -((new Date(anchor + "T12:00Z").getUTCDay() + 6) % 7),
    );
  else start = anchor.slice(0, 8) + "01";
  if (zoom === "quarter")
    start =
      anchor.slice(0, 5) +
      String(Math.floor((Number(anchor.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(
        2,
        "0",
      ) +
      "-01";
  const next =
    zoom === "week"
      ? addDays(start, 7)
      : new Date(
          Date.UTC(
            Number(start.slice(0, 4)),
            Number(start.slice(5, 7)) - 1 + (zoom === "quarter" ? 3 : 1),
            1,
          ),
        )
          .toISOString()
          .slice(0, 10);
  const days = (Date.parse(next) - Date.parse(start)) / 86400000,
    end = addDays(next, -1),
    show = scalar(q, "cancelled") === "true";
  const tasks = await timelineTasks(ctx, start, end, show);
  const memberships = tasks.length
    ? await getDb()
        .select()
        .from(cycleIssues)
        .where(
          inArray(
            cycleIssues.issueId,
            tasks.map((t) => t.id),
          ),
        )
    : [];
  const rows: TimelineRow[] = tasks.map((task) => ({
    id: task.id,
    kind: "task",
    name: `${task.identifier} ${task.title}`,
    teamId: task.teamId,
    start: task.plannedStart,
    end: task.dueDate,
    status: task.status,
    parentId: task.parentId,
    associations: [
      ctx.projects.find((p) => p.id === task.projectId)?.name,
      ...memberships
        .filter((m) => m.issueId === task.id)
        .map((m) => ctx.cycles.find((c) => c.id === m.cycleId)?.name),
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  const intersects = (a: string | null, b: string | null) =>
    (!a && !b) || ((b || a!) >= start && (a || b!) <= end);
  for (const p of ctx.projects)
    if (
      (!ctx.filters.team || p.teamId === ctx.filters.team) &&
      (!ctx.filters.project || p.id === ctx.filters.project) &&
      ((!ctx.filters.assignee && !ctx.filters.cycle) ||
        tasks.some((t) => t.projectId === p.id)) &&
      (show || p.status !== "Cancelled") &&
      intersects(p.plannedStart, p.targetDate)
    )
      rows.push({
        id: p.id,
        kind: "project",
        name: p.name,
        teamId: p.teamId,
        start: p.plannedStart,
        end: p.targetDate,
        status: p.status,
      });
  for (const c of ctx.cycles)
    if (
      (!ctx.filters.team || c.teamId === ctx.filters.team) &&
      (!ctx.filters.cycle || c.id === ctx.filters.cycle) &&
      ((!ctx.filters.project && !ctx.filters.assignee) ||
        memberships.some((m) => m.cycleId === c.id)) &&
      intersects(c.startsAt, c.endsAt)
    )
      rows.push({
        id: c.id,
        kind: "cycle",
        name: c.name,
        teamId: c.teamId,
        start: c.startsAt,
        end: c.endsAt,
        status:
          c.endsAt < today
            ? "Ended"
            : c.startsAt > today
              ? "Upcoming"
              : "Active",
      });
  const base = `/${workspace}/timeline`,
    href = (patch: Record<string, string | undefined>) =>
      queryLink(base, q, patch);
  return (
    <div className="workspace-scroll h-full overflow-y-auto">
      <PageHeader
        title="Timeline"
        description="Projects, sprints, and tasks on one schedule."
      />
      <div className="space-y-4 px-4 pb-6 sm:px-6">
        <PlanningFilters
          {...ctx}
          hidden={{
            zoom,
            date: anchor,
            cancelled: String(show),
            view: scalar(q, "view"),
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link
              href={href({ date: addDays(start, -1) })}
              aria-label="Previous period"
            >
              ←
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={href({ date: today })}>Today</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={href({ date: next })} aria-label="Next period">
              →
            </Link>
          </Button>
          <span className="mr-auto text-sm">
            {start} – {end}
          </span>
          {["week", "month", "quarter"].map((value) => (
            <Button
              key={value}
              asChild
              size="sm"
              variant={zoom === value ? "default" : "outline"}
            >
              <Link href={href({ zoom: value })}>
                {value[0].toUpperCase() + value.slice(1)}
              </Link>
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link
            className="underline underline-offset-4"
            href={href({ cancelled: show ? undefined : "true" })}
          >
            {show ? "Hide cancelled" : "Show cancelled"}
          </Link>
          <Link
            className="underline underline-offset-4"
            href={href({
              view: scalar(q, "view") === "agenda" ? undefined : "agenda",
            })}
          >
            {scalar(q, "view") === "agenda" ? "Show timeline" : "Show agenda"}
          </Link>
          <span className="text-xs text-muted-foreground">
            {ctx.workspace.reportingTimezone} · Red line: today · Dates are
            planned, not actual work history.
          </span>
        </div>
        <TimelineView
          rows={rows}
          teams={ctx.teams.filter(
            (t) => !ctx.filters.team || t.id === ctx.filters.team,
          )}
          start={start}
          days={days}
          today={today}
          agenda={scalar(q, "view") === "agenda"}
        />
      </div>
    </div>
  );
}
