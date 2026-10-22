"use client";
import { useState } from "react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScheduleFields } from "./schedule-fields";
import { addDays } from "@/lib/reporting/model";
export type TimelineRow = {
  id: string;
  kind: "task" | "project" | "cycle";
  name: string;
  teamId: string;
  start: string | null;
  end: string | null;
  status: string;
  parentId?: string | null;
  associations?: string;
};
export function TimelineView({
  rows,
  teams,
  start,
  days,
  today,
  agenda,
}: {
  rows: TimelineRow[];
  teams: { id: string; name: string }[];
  start: string;
  days: number;
  today: string;
  agenda: boolean;
}) {
  const selectIssue = useWorkspaceStore((s) => s.selectIssue);
  const [editing, setEditing] = useState<TimelineRow | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  function open(row: TimelineRow) {
    if (row.kind === "task") selectIssue(row.id);
    else setEditing(row);
  }
  const scheduled = rows.filter((r) => r.start || r.end),
    unscheduled = rows.filter((r) => !r.start && !r.end);
  const offset = (date: string) =>
    (Date.parse(date) - Date.parse(start)) / 86400000;
  const unit = days <= 7 ? 100 : days <= 31 ? 32 : 16,
    width = days * unit;
  const last = addDays(start, days - 1);
  function label(row: TimelineRow) {
    const late =
      !!row.end &&
      row.end < today &&
      !["completed", "Completed", "cancelled", "Cancelled"].includes(
        row.status,
      );
    return (
      <>
        <span className="block truncate font-medium">{row.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {row.status}
          {late ? " · Overdue" : ""}
          {row.associations ? ` · ${row.associations}` : ""}
        </span>
      </>
    );
  }
  function rowContent(row: TimelineRow, child = false) {
    const from = row.start || row.end!,
      to = row.end || row.start!;
    const left = Math.max(0, offset(from)) * unit;
    const barWidth = Math.max(
      unit,
      (Math.min(days - 1, offset(to)) - Math.max(0, offset(from)) + 1) * unit,
    );
    const terminal = [
      "completed",
      "Completed",
      "cancelled",
      "Cancelled",
    ].includes(row.status);
    const color =
      row.status.toLowerCase() === "cancelled"
        ? "bg-muted text-muted-foreground"
        : terminal
          ? "bg-primary/20 text-foreground"
          : "bg-primary text-primary-foreground";
    return (
      <div
        key={row.id}
        className="flex min-h-14 border-b border-border last:border-b-0"
      >
        <div
          className={`sticky left-0 z-20 flex w-36 shrink-0 items-center gap-1 border-r border-border bg-card px-2 sm:w-64 ${child ? "pl-5" : ""}`}
        >
          {!child && rows.some((r) => r.parentId === row.id) && (
            <button
              type="button"
              aria-label={`Show subtasks of ${row.name}`}
              aria-expanded={expanded.includes(row.id)}
              className="h-9 w-6 shrink-0 rounded focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() =>
                setExpanded((current) =>
                  current.includes(row.id)
                    ? current.filter((id) => id !== row.id)
                    : [...current, row.id],
                )
              }
            >
              {expanded.includes(row.id) ? "−" : "+"}
            </button>
          )}
          <button
            type="button"
            className="min-w-0 flex-1 rounded py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => open(row)}
          >
            {label(row)}
          </button>
        </div>
        <div
          className="relative shrink-0"
          style={{
            width,
            backgroundImage: `linear-gradient(to right, var(--border) 1px, transparent 1px)`,
            backgroundSize: `${unit}px 100%`,
          }}
        >
          {today >= start && today <= last && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 z-10 w-px bg-destructive"
              style={{ left: offset(today) * unit + unit / 2 }}
            />
          )}
          <button
            type="button"
            title={`${row.name}: ${row.start || "No start date"} to ${row.end || "No end date"}`}
            aria-label={`${row.name}: ${row.start || "No start date"} to ${row.end || "No end date"}`}
            onClick={() => open(row)}
            className={`absolute top-3 h-8 overflow-hidden rounded px-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring ${color}`}
            style={{ left, width: barWidth }}
          >
            {row.start && row.end ? "" : "◆ "}
            {row.start && row.end
              ? `${row.start} – ${row.end}`
              : `${row.start ? "Start" : "Due"} ${from}`}
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      {agenda ? (
        <div className="space-y-3">
          {teams.map((team) => (
            <section
              key={team.id}
              className="rounded-xl border border-border bg-card p-3"
            >
              <h2 className="mb-2 font-semibold">{team.name}</h2>
              {scheduled
                .filter((r) => r.teamId === team.id)
                .sort((a, b) =>
                  (a.start || a.end!).localeCompare(b.start || b.end!),
                )
                .map((row) => (
                  <button
                    type="button"
                    key={row.id}
                    className="block w-full border-t border-border py-3 text-left"
                    onClick={() => open(row)}
                  >
                    {label(row)}
                    <span className="text-xs text-muted-foreground">
                      {row.kind} · {row.start || "No start date"} →{" "}
                      {row.end || "No end date"}
                    </span>
                  </button>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <div
          data-horizontal-scroll
          className="workspace-scroll max-w-full overflow-auto rounded-xl border border-border bg-card"
          aria-label="Consolidated timeline"
        >
          <div className="min-w-max">
            <div className="sticky top-0 z-30 flex h-10 border-b border-border bg-card">
              <div className="sticky left-0 z-40 w-36 shrink-0 border-r border-border bg-card px-3 py-2 text-sm font-medium sm:w-64">
                Schedule
              </div>
              <div className="relative flex" style={{ width }}>
                {Array.from({ length: days }, (_, i) => (
                  <span
                    key={i}
                    title={
                      addDays(start, i) === today
                        ? `Today: ${today}`
                        : addDays(start, i)
                    }
                    className={`shrink-0 overflow-hidden whitespace-nowrap border-r border-border px-1 py-2 text-center text-xs ${addDays(start, i) === today ? "bg-destructive/15 font-semibold text-foreground" : "text-muted-foreground"}`}
                    style={{ width: unit }}
                  >
                    {days > 31 && i % 7 !== 0 ? "" : addDays(start, i).slice(8)}
                  </span>
                ))}
              </div>
            </div>
            {teams.map((team) => (
              <div key={team.id}>
                {(["project", "cycle", "task"] as const).map((kind) => {
                  const group = scheduled.filter(
                    (r) => r.teamId === team.id && r.kind === kind,
                  );
                  if (!group.length) return null;
                  return (
                    <details key={kind} open className="border-b border-border">
                      <summary className="sticky left-0 w-36 cursor-pointer bg-muted px-3 py-2 text-xs font-semibold capitalize sm:w-64">
                        {team.name} · {kind === "cycle" ? "sprint" : kind}s ({group.length})
                      </summary>
                      {group
                        .filter(
                          (r) =>
                            !r.parentId ||
                            !group.some((p) => p.id === r.parentId),
                        )
                        .map((row) => (
                          <div key={row.id}>
                            {rowContent(row)}
                            {expanded.includes(row.id) &&
                              group
                                .filter((r) => r.parentId === row.id)
                                .map((child) => rowContent(child, true))}
                          </div>
                        ))}
                    </details>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {!scheduled.length && (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
          No scheduled items match this date range and filters.
        </p>
      )}
      <details
        className="rounded-xl border border-border bg-card p-3"
        open={!scheduled.length}
      >
        <summary className="cursor-pointer text-sm font-semibold">
          Unscheduled ({unscheduled.length})
        </summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {unscheduled.map((row) => (
            <button
              type="button"
              key={row.id}
              className="min-w-0 rounded-lg border border-border p-3 text-left text-sm"
              onClick={() => open(row)}
            >
              {label(row)}
              <span className="text-xs text-muted-foreground">
                Add planned dates
              </span>
            </button>
          ))}
        </div>
      </details>
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{editing?.name}</DialogTitle>
          <DialogDescription>
            Edit planned dates. Related schedules are not changed.
          </DialogDescription>
          {editing && (
            <ScheduleFields
              key={editing.id}
              kind={editing.kind}
              id={editing.id}
              start={editing.start}
              end={editing.end}
              onSaved={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
