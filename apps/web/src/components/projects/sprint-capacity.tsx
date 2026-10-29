"use client";

import { useState } from "react";
import { canManageEstimation, type Cycle, type User } from "@peregrine/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Panel, PanelHeader } from "@/components/ui/page";
import { sprintWorkload } from "@/lib/estimation";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function SprintCapacityPanel({ cycle }: { cycle: Cycle }) {
  const state = useWorkspaceStore();
  const result = sprintWorkload({
    teamId: cycle.teamId,
    cycleId: cycle.id,
    issues: state.issues,
    cycleIssues: state.cycleIssues,
    users: state.users,
    teamMembers: state.teamMembers,
    capacities: state.sprintCapacities,
    statuses: state.statuses,
  });
  const canEdit =
    canManageEstimation(
      state.users.find((user) => user.id === state.currentUserId)?.jobRole,
    ) && !state.teams.find((team) => team.id === cycle.teamId)?.archived;
  return (
    <Panel aria-label="Developer capacity" className="overflow-clip">
      <PanelHeader
        title="Developer capacity"
        description="Planned story points compared with each developer’s capacity for this sprint."
      />
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <span>
            {result.unestimated.length} unestimated{" "}
            {result.unestimated.length === 1 ? "task" : "tasks"}
          </span>
          <span>{result.unallocatedPoints} Unallocated SP</span>
        </div>
        {(result.unestimated.length > 0 || result.unallocatedPoints > 0) && (
          <div
            role="status"
            className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm"
          >
            <p className="font-medium">Planning incomplete</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Utilization includes allocated points only. Unestimated tasks and
              unallocated points may add workload.
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs">
                Review planning gaps
              </summary>
              <ul className="mt-2 space-y-1">
                {result.unestimated.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      className="text-left text-xs underline underline-offset-4"
                      onClick={() => state.selectIssue(task.id)}
                    >
                      {task.identifier} · {task.title} — Unestimated
                    </button>
                  </li>
                ))}
                {result.unallocated.map(({ task, points }) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      className="text-left text-xs underline underline-offset-4"
                      onClick={() => state.selectIssue(task.id)}
                    >
                      {task.identifier} · {task.title} — {points} Unallocated SP
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
        {!result.rows.length && (
          <p className="text-sm text-muted-foreground">
            No Tech Leads or Developers in this team. A workspace Admin can
            assign job roles in Settings → Members.
          </p>
        )}
        {result.rows.map((row) => (
          <section
            key={row.user.id}
            aria-label={`Capacity for ${row.user.name}`}
            className="rounded-xl border border-border p-3 sm:p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium">{row.user.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {row.user.jobRole}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-xs ${row.status === "Over capacity" ? "border-destructive/40 text-destructive" : "border-border text-muted-foreground"}`}
              >
                {row.status}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-5">
              {[
                [
                  "Capacity",
                  row.capacity === null ? "Not set" : `${row.capacity} SP`,
                ],
                ["Planned SP", row.planned],
                ["Completed SP", row.completed],
                ["Remaining SP", row.remaining],
                [
                  "Utilization",
                  row.percent === null
                    ? "—"
                    : `${Number(row.percent.toFixed(1))}%`,
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <details className="min-w-0 text-xs">
                <summary className="cursor-pointer">
                  {row.tasks.length} allocated{" "}
                  {row.tasks.length === 1 ? "task" : "tasks"}
                </summary>
                <ul className="mt-2 space-y-2">
                  {row.tasks.map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        className="text-left underline underline-offset-4"
                        onClick={() => state.selectIssue(task.id)}
                      >
                        {task.identifier} · {task.title} ·{" "}
                        {task.storyPointAllocations?.[row.user.id]} SP
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
              {canEdit && (
                <CapacityDialog
                  key={cycle.id + row.user.id}
                  cycle={cycle}
                  user={row.user}
                  capacity={row.capacity}
                />
              )}
            </div>
          </section>
        ))}
      </div>
    </Panel>
  );
}

function CapacityDialog({
  cycle,
  user,
  capacity,
}: {
  cycle: Cycle;
  user: User;
  capacity: number | null;
}) {
  const state = useWorkspaceStore();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Edit capacity for ${user.name}`}
        >
          Edit capacity
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Capacity for {user.name}</DialogTitle>
          <DialogDescription>
            Capacity is measured in whole story points. Blank means not set;
            zero means unavailable.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <div className="space-y-5">
            <CapacityForm
              userId={user.id}
              teamId={cycle.teamId}
              cycleId={cycle.id}
              initial={capacity}
              label="This sprint"
            />
            <CapacityForm
              userId={user.id}
              teamId={cycle.teamId}
              initial={
                state.teamMembers.find(
                  (member) =>
                    member.teamId === cycle.teamId && member.userId === user.id,
                )?.defaultSprintCapacity ?? null
              }
              label="Default for new sprints"
            />
            <p className="text-xs text-muted-foreground">
              Changing the default does not change existing sprints.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CapacityForm({
  userId,
  teamId,
  cycleId,
  initial,
  label,
}: {
  userId: string;
  teamId: string;
  cycleId?: string;
  initial: number | null;
  label: string;
}) {
  const save = useWorkspaceStore((state) => state.saveCapacity);
  const [value, setValue] = useState(initial === null ? "" : String(initial));
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        setSaved(false);
        try {
          await save({
            teamId,
            userId,
            cycleId,
            capacity: value === "" ? null : Number(value),
          });
          setSaved(true);
        } catch (reason) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to save capacity.",
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="flex items-center gap-3 text-sm">
        <span className="flex-1">{label}</span>
        <Input
          aria-label={label}
          type="number"
          min={0}
          max={2147483647}
          step={1}
          className="w-28"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setSaved(false);
          }}
        />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : `Save ${label.toLowerCase()}`}
      </Button>
      {saved && (
        <p role="status" className="text-xs text-muted-foreground">
          Capacity saved.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
