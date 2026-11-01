"use client";
import { canEstimateWork } from "@/lib/work-classification";

import { useState } from "react";
import {
  canManageEstimation,
  canReceivePoints,
  type Issue,
  type User,
} from "@peregrine/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { allocatedPoints } from "@/lib/estimation";
import { useWorkspaceStore } from "@/stores/workspace-store";

export type EstimateValue = {
  storyPoints: number | null;
  storyPointAllocations: Record<string, number>;
};

export function EstimationFields({
  value,
  onChange,
  eligible,
}: {
  value: EstimateValue;
  onChange: (value: EstimateValue) => void;
  eligible: User[];
}) {
  const total = allocatedPoints(value.storyPointAllocations);
  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-3">
      <legend className="px-1 text-sm font-medium">Story points</legend>
      <label className="flex items-center gap-3 text-sm">
        <span className="flex-1">Task estimate</span>
        <Input
          aria-label="Story points"
          type="number"
          min={0}
          max={2147483647}
          step={1}
          placeholder="Unestimated"
          className="w-36"
          value={value.storyPoints ?? ""}
          onChange={(event) =>
            onChange({
              storyPoints:
                event.target.value === "" ? null : Number(event.target.value),
              storyPointAllocations:
                event.target.value === "" ? {} : value.storyPointAllocations,
            })
          }
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Whole numbers. Blank means unestimated. Allocate points manually between
        assigned Tech Leads and Developers.
      </p>
      {value.storyPoints !== null &&
        eligible.map((user) => (
          <label
            key={user.id}
            className="flex min-w-0 items-center gap-3 text-sm"
          >
            <span className="min-w-0 flex-1 truncate">{user.name}</span>
            <Input
              aria-label={`Allocation for ${user.name}`}
              type="number"
              min={0}
              max={2147483647}
              step={1}
              placeholder="0"
              value={value.storyPointAllocations[user.id] ?? ""}
              className="w-28"
              onChange={(event) => {
                const next = { ...value.storyPointAllocations };
                if (event.target.value === "") delete next[user.id];
                else next[user.id] = Number(event.target.value);
                onChange({ ...value, storyPointAllocations: next });
              }}
            />
          </label>
        ))}
      {value.storyPoints !== null && (
        <p
          role="status"
          className={`text-sm ${total > value.storyPoints ? "text-destructive" : total < value.storyPoints ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}
        >
          {total > value.storyPoints
            ? `Allocations exceed the estimate by ${total - value.storyPoints} SP.`
            : `${value.storyPoints - total} Unallocated SP`}
        </p>
      )}
      {!eligible.length && (
        <p className="text-xs text-muted-foreground">
          Assign a team Tech Lead or Developer to allocate points.
        </p>
      )}
    </fieldset>
  );
}

export function TaskEstimation({ issue }: { issue: Issue }) {
  const state = useWorkspaceStore();
  const [open, setOpen] = useState(false);
  if (!canEstimateWork(issue))
    return (
      <p className="text-xs text-muted-foreground">
        {issue.workType === "epic" ? "Estimates roll up from delivery items." : "Estimated on the parent task."}
      </p>
    );
  const currentUser = state.users.find(
    (user) => user.id === state.currentUserId,
  );
  const editable =
    canManageEstimation(currentUser?.jobRole) &&
    !state.teams.find((team) => team.id === issue.teamId)?.archived;
  const allocated = allocatedPoints(issue.storyPointAllocations);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium tabular-nums">
          {issue.storyPoints == null
            ? "Unestimated"
            : `${issue.storyPoints} SP`}
        </span>
        {issue.storyPoints != null && allocated < issue.storyPoints && (
          <span className="text-xs text-amber-700 dark:text-amber-400">
            {issue.storyPoints - allocated} Unallocated SP
          </span>
        )}
        {editable && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button type="button" size="sm" variant="outline">
                Edit story points
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Estimate {issue.identifier}</DialogTitle>
                <DialogDescription>
                  Save the task estimate and developer allocations together.
                </DialogDescription>
              </DialogHeader>
              {open && (
                <EstimateEditor
                  key={issue.id}
                  issue={issue}
                  close={() => setOpen(false)}
                />
              )}
            </DialogContent>
          </Dialog>
        )}
      </div>
      {Object.entries(issue.storyPointAllocations ?? {}).map(([id, points]) => (
        <div key={id} className="text-xs text-muted-foreground">
          {state.users.find((user) => user.id === id)?.name ?? "Former member"}:{" "}
          {points} SP
        </div>
      ))}
    </div>
  );
}

function EstimateEditor({ issue, close }: { issue: Issue; close: () => void }) {
  const state = useWorkspaceStore();
  const [value, setValue] = useState<EstimateValue>({
    storyPoints: issue.storyPoints ?? null,
    storyPointAllocations: issue.storyPointAllocations ?? {},
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const ids = new Set(
    issue.assigneeIds.length
      ? issue.assigneeIds
      : issue.assigneeId
        ? [issue.assigneeId]
        : [],
  );
  const eligible = state.users.filter(
    (user) =>
      ids.has(user.id) &&
      canReceivePoints(user.jobRole) &&
      state.teamMembers.some(
        (member) => member.teamId === issue.teamId && member.userId === user.id,
      ),
  );
  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError("");
        try {
          await state.saveEstimation(issue.id, value);
          close();
        } catch (reason) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to save estimate.",
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <EstimationFields value={value} onChange={setValue} eligible={eligible} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={
          pending ||
          allocatedPoints(value.storyPointAllocations) >
            (value.storyPoints ?? 0)
        }
      >
        {pending ? "Saving…" : "Save estimate"}
      </Button>
    </form>
  );
}
