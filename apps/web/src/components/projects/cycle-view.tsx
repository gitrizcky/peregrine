"use client";

import type { Cycle } from "@peregrine/types";
import { CircleDot, Pencil, Plus, Trash2 } from "lucide-react";
import type { ComponentProps } from "react";
import { useState } from "react";
import { IssueRow } from "@/components/issues/issue-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { relativeDate } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function CycleView({ teamId }: { teamId: string }) {
  const cycles = useWorkspaceStore((state) => state.cycles);
  const cycleIssues = useWorkspaceStore((state) => state.cycleIssues);
  const issues = useWorkspaceStore((state) => state.issues);
  const createCycle = useWorkspaceStore((state) => state.createCycle);
  const updateCycle = useWorkspaceStore((state) => state.updateCycle);
  const deleteCycle = useWorkspaceStore((state) => state.deleteCycle);
  const addIssueToCycle = useWorkspaceStore((state) => state.addIssueToCycle);
  const removeIssueFromCycle = useWorkspaceStore((state) => state.removeIssueFromCycle);
  const teamCycles = cycles.filter((cycle) => cycle.teamId === teamId);
  const [selectedCycleId, setSelectedCycleId] = useState(teamCycles[0]?.id ?? "");
  const [createOpen, setCreateOpen] = useState(false);
  const currentCycle = teamCycles.find((cycle) => cycle.id === selectedCycleId) ?? teamCycles[0];
  const currentCycleIssueIds = new Set(
    cycleIssues
      .filter((cycleIssue) => cycleIssue.cycleId === currentCycle?.id)
      .map((cycleIssue) => cycleIssue.issueId),
  );
  const included = issues.filter((issue) => currentCycleIssueIds.has(issue.id));
  const outside = issues.filter((issue) => issue.teamId === teamId && !currentCycleIssueIds.has(issue.id));

  return (
    <div className="workspace-scroll h-full overflow-auto">
      <div className="linear-panel sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b px-3 py-3 sm:px-4">
        <CircleDot className="size-4 text-primary" />
        <Select value={currentCycle?.id ?? ""} onChange={(event) => setSelectedCycleId(event.target.value)}>
          {teamCycles.map((cycle) => (
            <option key={cycle.id} value={cycle.id}>
              {cycle.name}
            </option>
          ))}
        </Select>
        {currentCycle && (
          <p className="text-xs text-muted-foreground">
            {relativeDate(currentCycle.startsAt)} - {relativeDate(currentCycle.endsAt)}
          </p>
        )}
        <Badge variant="secondary" className="rounded-md">
          {included.length} in cycle
        </Badge>
        <div className="ml-auto flex items-center gap-2">
          {currentCycle && (
            <>
              <CycleEditButton
                cycle={currentCycle}
                onSubmit={(patch) => updateCycle(currentCycle.id, patch)}
              />
                <Button type="button" size="icon-sm" variant="destructive" onClick={() => deleteCycle(currentCycle.id)}>
                  <Trash2 className="size-4" />
                </Button>
            </>
          )}
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2" size="sm">
                <Plus className="size-4" />
                Cycle
              </Button>
            </DialogTrigger>
            <CycleDialogContent
              title="Create cycle"
              description="Create a cycle for this team."
              teamId={teamId}
              onSubmit={(cycle) => {
                createCycle(cycle);
                setCreateOpen(false);
              }}
            />
          </Dialog>
        </div>
      </div>

      {!currentCycle ? (
        <div className="grid h-72 place-items-center text-sm text-muted-foreground">No cycles for this team.</div>
      ) : (
        <>
          <SectionTitle label="In Cycle" count={included.length} />
          <div className="divide-y divide-border/70">
            {included.map((issue) => (
              <div key={issue.id} className="grid gap-2 py-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:py-0">
                <IssueRow issue={issue} />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="mx-3 mb-2 justify-self-start sm:mr-4 sm:mb-0"
                  onClick={() => removeIssueFromCycle(currentCycle.id, issue.id)}
                >
                  Remove
                </Button>
              </div>
            ))}
            {!included.length && <EmptyRow label="No tasks in this cycle." />}
          </div>

          <SectionTitle label="Outside Cycle" count={outside.length} />
          <div className="divide-y divide-border/70">
            {outside.map((issue) => (
              <div key={issue.id} className="grid gap-2 py-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:py-0">
                <IssueRow issue={issue} />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="mx-3 mb-2 justify-self-start sm:mr-4 sm:mb-0"
                  onClick={() => addIssueToCycle(currentCycle.id, issue.id)}
                >
                  Add
                </Button>
              </div>
            ))}
            {!outside.length && <EmptyRow label="All team tasks are in this cycle." />}
          </div>
        </>
      )}
    </div>
  );
}

function CycleEditButton({
  cycle,
  onSubmit,
}: {
  cycle: Cycle;
  onSubmit: (patch: Partial<Omit<Cycle, "id" | "teamId">>) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="icon-sm" variant="ghost">
          <Pencil className="size-4" />
        </Button>
      </DialogTrigger>
      <CycleDialogContent
        title="Edit cycle"
        description="Update cycle name and dates."
        cycle={cycle}
        teamId={cycle.teamId}
        onSubmit={(patch) => {
          onSubmit(patch);
          setOpen(false);
        }}
      />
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
  onSubmit: (cycle: Omit<Cycle, "id">) => void;
  teamId: string;
  title: string;
}) {
  const [name, setName] = useState(cycle?.name ?? "");
  const [startsAt, setStartsAt] = useState(cycle?.startsAt ?? new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(cycle?.endsAt ?? defaultEndDate());

  function submit() {
    if (!name.trim() || !startsAt || !endsAt) {
      return;
    }

    onSubmit({ teamId, name: name.trim(), startsAt, endsAt });
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <Input placeholder="Cycle name" value={name} onChange={(event) => setName(event.target.value)} />
        <div className="grid gap-2 md:grid-cols-2">
          <Input type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          <Input type="date" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
        </div>
        <Button type="button" className="w-full" onClick={submit}>
          Save cycle
        </Button>
      </div>
    </DialogContent>
  );
}

function SectionTitle({ count, label }: { count: number; label: string }) {
  return (
    <div className="px-4 py-3 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
      {label} · {count}
    </div>
  );
}

function EmptyRow({ label }: { label: string }) {
  return <div className="px-4 py-8 text-sm text-muted-foreground">{label}</div>;
}

function Select(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn("native-select", props.className)}
    />
  );
}

function defaultEndDate() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}
