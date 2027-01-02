import Link from "next/link";
import { planningContext, scalar, type Query } from "@/lib/server/planning";
import { buildReports } from "@/lib/server/reports";
import { dayInZone, type Cohort } from "@/lib/reporting/model";
import { PlanningFilters, queryLink } from "@/components/planning/filter-bar";
import { DrilldownTask } from "@/components/planning/task-drilldown";
import { PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string }>;
  searchParams: Promise<Query>;
}) {
  const { workspace } = await params,
    q = await searchParams,
    ctx = await planningContext(workspace, q, true);
  const r = await buildReports(ctx, q),
    tab = ["overview", "cycles", "flow"].includes(scalar(q, "tab"))
      ? scalar(q, "tab")
      : "overview";
  const base = `/${workspace}/reports`,
    href = (patch: Record<string, string | undefined>) =>
      queryLink(base, q, patch);
  const drill = (c: Cohort) =>
    href({ metric: c.key, page: undefined }) + "#report-tasks";
  const card = (c: Cohort, duration = false, unknown = false) => (
    <Link
      key={c.key}
      href={drill(c)}
      className="min-w-0 rounded-panel border border-border bg-card p-4 outline-none transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="block text-sm text-muted-foreground">{c.label}</span>
      <strong className="mt-2 block text-3xl tracking-tight tabular-nums">
        {unknown
          ? "Unknown"
          : duration
            ? c.value == null
              ? "—"
              : `${c.value.toFixed(1)} days`
            : c.tasks.length}
      </strong>
      {c.detail && (
        <span className="mt-1 block text-xs text-muted-foreground">
          {c.detail}
        </span>
      )}
    </Link>
  );
  const drilldown = r.cohorts.find((c) => c.key === scalar(q, "metric"));
  const page = Math.max(
    1,
    Math.min(
      Math.ceil((drilldown?.tasks.length || 1) / 25),
      Number(scalar(q, "page")) || 1,
    ),
  );
  return (
    <div className="workspace-scroll h-full overflow-y-auto">
      <PageHeader
        title="Reports"
        description="Team delivery and predictability, measured in top-level tasks."
      />
      <div className="space-y-5 px-4 pb-8 sm:px-6">
        <PlanningFilters {...ctx} hidden={{ tab }} range={r.range} />
        <nav aria-label="Report views" className="flex gap-2">
          {["overview", "cycles", "flow"].map((value) => (
            <Button
              key={value}
              asChild
              variant={tab === value ? "default" : "outline"}
              size="sm"
            >
              <Link
                href={href({ tab: value, metric: undefined, page: undefined })}
                aria-current={tab === value ? "page" : undefined}
              >
                {value === "cycles" ? "Sprints" : value[0].toUpperCase() + value.slice(1)}
              </Link>
            </Button>
          ))}
        </nav>
        <p className="text-xs text-muted-foreground">
          {ctx.workspace.reportingTimezone} · Calendar days · Delivery items
          only · Historical range {r.range.from} – {r.range.to}
        </p>
        {ctx.workspace.classificationActivatedAt && <p role="status" className="rounded-lg border p-3 text-sm">Work classification enabled {dayInZone(ctx.workspace.classificationActivatedAt, ctx.workspace.reportingTimezone)}. Earlier history uses the original top-level task classification; current delivery totals include Stories, Tasks, and Bugs under Epics.</p>}
        {r.partial && (
          <p
            role="status"
            className="rounded-lg border border-border bg-muted p-3 text-sm"
          >
            <strong>Partial history.</strong> Tracking began{" "}
            {dayInZone(ctx.workspace.trackingStartedAt, ctx.workspace.reportingTimezone)}.
            Earlier completion dates are unknown and are not counted as new
            deliveries.
          </p>
        )}
        {tab === "overview" && (
          <>
            <section aria-label="Current delivery health">
              <h2 className="mb-3 text-base font-semibold">
                Current delivery health
              </h2>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {r.health.map((c) => card(c))}
              </div>
            </section>
            <section
              className="rounded-xl border border-border bg-card p-4"
              aria-labelledby="throughput-title"
            >
              <h2 id="throughput-title" className="font-semibold">
                Tasks completed by week
              </h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Distinct tasks completed at the selected cutoff. Reopened work
                is counted after completion again.
              </p>
              <div className="space-y-2">
                {r.throughput.map((c) => (
                  <Link
                    key={c.key}
                    href={drill(c)}
                    className="flex items-center gap-3 rounded text-sm focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="w-24 shrink-0 font-mono text-xs">
                      {c.label}
                    </span>
                    <span className="h-5 flex-1 rounded bg-muted">
                      <span
                        className="block h-full rounded bg-primary"
                        style={{
                          width: `${(c.tasks.length / Math.max(1, ...r.throughput.map((x) => x.tasks.length))) * 100}%`,
                        }}
                      />
                    </span>
                    <span className="w-8 text-right tabular-nums">
                      {c.tasks.length}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
            <section aria-labelledby="project-health">
              <h2 id="project-health" className="mb-3 font-semibold">
                Current project health
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {r.projectHealth.map((row) => (
                  <div
                    key={row.project.id}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <Link
                      href={drill(row.all)}
                      className="font-medium underline underline-offset-4"
                    >
                      {row.project.name}
                    </Link>
                    <p className="my-2 text-xs text-muted-foreground">
                      Target {row.project.targetDate || "not scheduled"} ·{" "}
                      {row.late
                        ? "Target passed with incomplete work"
                        : row.project.status}
                    </p>
                    <div
                      role="progressbar"
                      aria-label={`${row.project.name} progress`}
                      aria-valuenow={row.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 rounded bg-muted"
                    >
                      <div
                        className="h-2 rounded bg-primary"
                        style={{ width: `${row.progress}%` }}
                      />
                    </div>
                    <p className="mt-2 text-sm">
                      {row.progress}% complete ·{" "}
                      <Link href={drill(row.open)} className="underline">
                        {row.open.tasks.length} open
                      </Link>{" "}
                      ·{" "}
                      <Link href={drill(row.overdue)} className="underline">
                        {row.overdue.tasks.length} overdue
                      </Link>
                    </p>
                  </div>
                ))}
              </div>
              {!r.projectHealth.length && (
                <p className="text-sm text-muted-foreground">
                  No matching projects.
                </p>
              )}
            </section>
            <section aria-labelledby="workload">
              <h2 id="workload" className="font-semibold">
                Current workload by assignee and priority
              </h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Shared tasks count under each assignee. Assignee totals are
                non-additive; these are allocation counts, not productivity
                scores.
              </p>
              <div className="grid gap-3 lg:grid-cols-2">
                {r.workload.map((row) => (
                  <div
                    key={row.total.key}
                    className="rounded-xl border border-border bg-card p-3"
                  >
                    <Link
                      href={drill(row.total)}
                      className="font-medium underline underline-offset-4"
                    >
                      {row.name}: {row.total.tasks.length}
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {row.priorities.map((c) => (
                        <Link
                          key={c.key}
                          href={drill(c)}
                          className="rounded-md bg-muted px-2 py-1 text-xs"
                        >
                          {c.label}: {c.tasks.length}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === "cycles" && (
          <>
            <p className="text-sm text-muted-foreground">
              A task linked to overlapping sprints may count in both. Sprint
              figures are non-additive. Workspace totals deduplicate tasks.
            </p>
            {r.cycleReports.map((row) => (
              <section
                key={row.cycle.id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <h2 className="font-semibold">
                  <Link
                    href={href({ cycle: row.cycle.id, metric: undefined })}
                    className="underline underline-offset-4"
                  >
                    {row.cycle.name}
                  </Link>
                </h2>
                <p className="my-2 text-xs text-muted-foreground">
                  {row.cycle.startsAt} – {row.cycle.endsAt}
                  {row.partial
                    ? " · Partial history: initial commitment unknown before tracking"
                    : ""}
                  {row.changed
                    ? " · Schedule changed: reporting uses the revised dates"
                    : ""}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {row.metrics.map((c) =>
                    card(
                      c,
                      false,
                      row.partial &&
                        (c.key.endsWith("-initial") ||
                          c.key.endsWith("-committedCompleted") ||
                          c.key.endsWith("-addedCompleted")),
                    ),
                  )}
                </div>
              </section>
            ))}
            {!r.cycleReports.length && (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
                No sprints overlap this range.
              </p>
            )}
            {r.burnupCycle && (
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="font-semibold">
                  Sprint burnup · {r.burnupCycle.name}
                </h2>
                <p className="mb-3 text-xs text-muted-foreground">
                  Scope and completed work by day. Select a sprint above to
                  change the chart.
                </p>
                <svg
                  viewBox="0 0 800 200"
                  role="img"
                  aria-label="Sprint burnup: daily counts are provided in the table below"
                  className="h-44 w-full"
                >
                  <line
                    x1="10"
                    y1="180"
                    x2="790"
                    y2="180"
                    stroke="currentColor"
                    opacity=".2"
                  />
                  {(["scope", "done"] as const).map((key) => {
                    const max = Math.max(
                      1,
                      ...r.burnup.flatMap((d) => [
                        d.scope.tasks.length,
                        d.done.tasks.length,
                      ]),
                    );
                    return (
                      <polyline
                        key={key}
                        fill="none"
                        stroke={
                          key === "scope"
                            ? "var(--muted-foreground)"
                            : "var(--primary)"
                        }
                        strokeWidth="3"
                        strokeDasharray={key === "scope" ? "6 4" : undefined}
                        points={r.burnup
                          .map(
                            (day, i) =>
                              `${10 + (i * 780) / Math.max(1, r.burnup.length - 1)},${180 - (day[key].tasks.length / max) * 160}`,
                          )
                          .join(" ")}
                      />
                    );
                  })}
                </svg>
                <p className="text-xs text-muted-foreground">
                  Dashed: scope · Solid: completed
                </p>
                <details className="mt-3" open>
                  <summary className="cursor-pointer text-sm">
                    Daily counts and contributing tasks
                  </summary>
                  <div className="mt-2 max-h-64 overflow-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Scope</th>
                          <th>Completed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.burnup.map((day) => (
                          <tr key={day.date} className="border-t border-border">
                            <td className="py-1">{day.date}</td>
                            <td>
                              <Link
                                className="underline"
                                href={drill(day.scope)}
                              >
                                {day.scope.tasks.length}
                              </Link>
                            </td>
                            <td>
                              <Link
                                className="underline"
                                href={drill(day.done)}
                              >
                                {day.done.tasks.length}
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>
            )}
          </>
        )}
        {tab === "flow" && (
          <>
            <section>
              <h2 className="mb-3 font-semibold">Flow time</h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Lead time: creation to completion. Time from first start: first
                recorded started status to completion. Unknown samples are
                excluded.
              </p>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {r.flow.map((c) => card(c, true))}
              </div>
            </section>
            <section>
              <h2 className="mb-3 font-semibold">Current aging work</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {r.aging.map((c) => card(c, true))}
              </div>
              {!r.aging.length && (
                <p className="text-muted-foreground">
                  No started tasks match these filters.
                </p>
              )}
            </section>
          </>
        )}
        {drilldown && (
          <section
            id="report-tasks"
            className="scroll-mt-4 rounded-xl border border-border bg-card p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">
                {drilldown.label} · {drilldown.tasks.length} contributing tasks
              </h2>
              <Link
                href={href({ metric: undefined, page: undefined })}
                className="text-sm underline"
              >
                Close list
              </Link>
            </div>
            <ul className="divide-y divide-border">
              {drilldown.tasks.slice((page - 1) * 25, page * 25).map((task) => (
                <li key={task.id} className="py-3 text-sm">
                  <DrilldownTask
                    id={task.id}
                    label={`${task.identifier} ${task.title}`}
                  />
                  <span className="ml-2 text-xs text-muted-foreground">
                    {task.statusType}
                  </span>
                </li>
              ))}
            </ul>
            {!drilldown.tasks.length && (
              <p className="text-sm text-muted-foreground">
                No contributing tasks.
              </p>
            )}
            <div className="mt-3 flex gap-3 text-sm">
              {page > 1 && (
                <Link href={href({ page: String(page - 1) }) + "#report-tasks"}>
                  Previous
                </Link>
              )}
              <span>
                Page {page} of{" "}
                {Math.max(1, Math.ceil(drilldown.tasks.length / 25))}
              </span>
              {page * 25 < drilldown.tasks.length && (
                <Link href={href({ page: String(page + 1) }) + "#report-tasks"}>
                  Next
                </Link>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
