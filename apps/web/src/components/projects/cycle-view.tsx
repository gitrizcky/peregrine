"use client";
import { isDeliveryWork } from "@peregrine/types";

import { SprintCapacityPanel } from "./sprint-capacity";
import type { Cycle } from "@peregrine/types";
import { CalendarRange, CircleDot, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { IssueRow } from "@/components/issues/issue-row";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { EmptyState, PageHeader, PageSkeleton, Panel, PanelHeader } from "@/components/ui/page";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { relativeDate } from "@/lib/domain";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function CycleView({ teamId }: { teamId: string }) {
  const ready = useWorkspaceReady();
  const cycles = useWorkspaceStore((state) => state.cycles);
  const cycleIssues = useWorkspaceStore((state) => state.cycleIssues);
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const createCycle = useWorkspaceStore((state) => state.createCycle);
  const updateCycle = useWorkspaceStore((state) => state.updateCycle);
  const deleteCycle = useWorkspaceStore((state) => state.deleteCycle);
  const addIssueToCycle = useWorkspaceStore((state) => state.addIssueToCycle);
  const removeIssueFromCycle = useWorkspaceStore((state) => state.removeIssueFromCycle);
  const teamCycles = cycles.filter((cycle) => cycle.teamId === teamId);
  // Selection also remembers name + start date so it survives the optimistic id being swapped for the saved one.
  const [selection, setSelection] = useState<{ id: string; name?: string; startsAt?: string }>({ id: "" });
  const [createOpen, setCreateOpen] = useState(false);
  const currentCycle =
    teamCycles.find((cycle) => cycle.id === selection.id) ??
    teamCycles.find((cycle) => cycle.name === selection.name && cycle.startsAt === selection.startsAt) ??
    teamCycles[0];
  const currentCycleIssueIds = new Set(
    cycleIssues
      .filter((cycleIssue) => cycleIssue.cycleId === currentCycle?.id)
      .map((cycleIssue) => cycleIssue.issueId),
  );
  const included = issues.filter((issue) => currentCycleIssueIds.has(issue.id) && (!issue.workType || isDeliveryWork(issue)));
  // Tasks already in this or another sprint that has not ended are planned, so they are not offered again.
  // Tasks only in sprints that have ended still show, so unfinished work can be carried into the next sprint.
  const today = new Date().toLocaleDateString("en-CA");
  const openCycleIds = new Set(teamCycles.filter((cycle) => cycle.endsAt >= today).map((cycle) => cycle.id));
  const plannedIssueIds = new Set(
    cycleIssues.filter((cycleIssue) => openCycleIds.has(cycleIssue.cycleId)).map((cycleIssue) => cycleIssue.issueId),
  );
  const outside = issues.filter(
    (issue) => issue.teamId === teamId && (!issue.workType || isDeliveryWork(issue)) && !currentCycleIssueIds.has(issue.id) && !plannedIssueIds.has(issue.id),
  );
  const completedInCycle = included.filter(
    (issue) => statuses.find((status) => status.id === issue.statusId)?.type === "completed",
  ).length;
  const cycleProgress = included.length ? Math.round((completedInCycle / included.length) * 100) : 0;

  if (!ready) {
    return <PageSkeleton variant="list" />;
  }

  const createDialog = (
    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="size-4" />
          New sprint
        </Button>
      </DialogTrigger>
      {createOpen && (
        <CycleDialogContent
          title="Create sprint"
          description="Plan a time-boxed sprint for this team."
          teamId={teamId}
          onSubmit={async (cycle) => {
            await createCycle(cycle);
            setSelection({ id: "", name: cycle.name, startsAt: cycle.startsAt });
            setCreateOpen(false);
          }}
        />
      )}
    </Dialog>
  );

  return (
    <div className="workspace-scroll h-full overflow-y-auto">
      <PageHeader
        title="Sprints"
        count={teamCycles.length}
        description="Plan focused work periods and choose which tasks belong in each one."
        actions={createDialog}
      />

      <div className="space-y-4 px-4 pb-8 sm:px-6">
        {!currentCycle ? (
          <Panel>
            <EmptyState
              icon={CircleDot}
              title="No sprints yet"
              description="Create a sprint to plan what the team will finish in the next few weeks."
              action={
                <Button className="gap-2" onClick={() => setCreateOpen(true)}>
                  <Plus className="size-4" />
                  New sprint
                </Button>
              }
            />
          </Panel>
        ) : (
          <>
            <Panel aria-label="Selected sprint" className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start gap-4">
                <div className="w-full sm:w-64">
                  <label htmlFor="cycle-select" className="mb-2 block text-xs font-medium text-muted-foreground">
                    Selected sprint
                  </label>
                  <NativeSelect
                    id="cycle-select"
                    value={currentCycle.id}
                    onChange={(event) => {
                      const next = teamCycles.find((cycle) => cycle.id === event.target.value);
                      setSelection({ id: event.target.value, name: next?.name, startsAt: next?.startsAt });
                    }}
                  >
                    {teamCycles.map((cycle) => (
                      <option key={cycle.id} value={cycle.id}>
                        {cycle.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <dl className="grid min-w-0 flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">Dates</dt>
                    <dd className="mt-1.5 flex items-center gap-1.5 text-sm font-medium">
                      <CalendarRange className="size-4 text-muted-foreground" />
                      {relativeDate(currentCycle.startsAt)} – {relativeDate(currentCycle.endsAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">Tasks</dt>
                    <dd className="mt-1.5 text-sm font-medium tabular-nums">
                      {included.length} in sprint · {completedInCycle} done
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-xs font-medium text-muted-foreground">Progress</dt>
                    <dd className="mt-2.5 flex items-center gap-2">
                      <span
                        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-label="Sprint progress"
                        aria-valuenow={cycleProgress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span className="progress-fill block h-full rounded-full bg-primary" style={{ width: `${cycleProgress}%` }} />
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">{cycleProgress}%</span>
                    </dd>
                  </div>
                </dl>
                <div className="flex items-center gap-1 sm:ml-auto">
                  <CycleEditButton cycle={currentCycle} onSubmit={(patch) => updateCycle(currentCycle.id, patch)} />
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Delete ${currentCycle.name}`}
                    onClick={() => deleteCycle(currentCycle.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            </Panel>

            <SprintCapacityPanel cycle={currentCycle} />

            <Panel aria-labelledby="in-cycle-heading" className="overflow-clip">
              <PanelHeader
                id="in-cycle-heading"
                title="In Sprint"
                description={`${included.length} ${included.length === 1 ? "task" : "tasks"} planned for ${currentCycle.name}`}
              />
              {included.map((issue) => (
                <IssueRow
                  key={issue.id}
                  issue={issue}
                  trailing={
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${issue.identifier} from sprint`}
                      onClick={() => removeIssueFromCycle(currentCycle.id, issue.id)}
                    >
                      <Minus className="size-4" />
                      <span className="hidden sm:inline">Remove</span>
                    </Button>
                  }
                />
              ))}
              {!included.length && (
                <EmptyState className="py-10" title="No tasks in this sprint" description="Add tasks from the list below." />
              )}
            </Panel>

            <Panel aria-labelledby="outside-cycle-heading" className="overflow-clip">
              <PanelHeader
                id="outside-cycle-heading"
                title="Outside Sprint"
                description={`${outside.length} team ${outside.length === 1 ? "task" : "tasks"} not in any current or upcoming sprint`}
              />
              {outside.map((issue) => (
                <IssueRow
                  key={issue.id}
                  issue={issue}
                  trailing={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Add ${issue.identifier} to sprint`}
                      onClick={() => addIssueToCycle(currentCycle.id, issue.id)}
                    >
                      <Plus className="size-4" />
                      <span className="hidden sm:inline">Add</span>
                    </Button>
                  }
                />
              ))}
              {!outside.length && <EmptyState className="py-10" title="Every team task is already in a sprint" />}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}

function CycleEditButton({
  cycle,
  onSubmit,
}: {
  cycle: Cycle;
  onSubmit: (patch: Partial<Omit<Cycle, "id" | "teamId">>) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Edit ${cycle.name}`}>
          <Pencil className="size-4" />
        </Button>
      </DialogTrigger>
      {open && <CycleDialogContent
        title="Edit sprint"
        description="Update sprint name and dates."
        cycle={cycle}
        teamId={cycle.teamId}
        onSubmit={async (patch) => {
          await onSubmit(patch);
          setOpen(false);
        }}
      />}
    </Dialog>
  );
}

function CycleDialogContent({
  cycle,
  description,
  onSubmit,
  teamId,
  title,
}: {
  cycle?: Cycle;
  description: string;
  onSubmit: (cycle: Omit<Cycle, "id">) => Promise<void>;
  teamId: string;
  title: string;
}) {
  const [name, setName] = useState(cycle?.name ?? "");
  const [startsAt, setStartsAt] = useState(cycle?.startsAt ?? new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(cycle?.endsAt ?? defaultEndDate());

  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit() {
    if (!name.trim() || !startsAt || !endsAt) {
      return;
    }

    if (pending) return;
    if (startsAt > endsAt) { setError("Start date must be on or before the end date."); return; }
    setPending(true); setError("");
    try { await onSubmit({ teamId, name: name.trim(), startsAt, endsAt }); } catch { setError("Unable to save sprint. Check the dates and try again."); } finally { setPending(false); }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Name" htmlFor="cycle-name">
          <Input id="cycle-name" placeholder="Sprint 4" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="cycle-starts">
            <Input id="cycle-starts" type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="cycle-ends">
            <Input id="cycle-ends" type="date" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
          </Field>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={pending || !name.trim()}>
            Save sprint
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function defaultEndDate() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}
