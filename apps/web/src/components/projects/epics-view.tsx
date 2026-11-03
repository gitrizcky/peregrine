"use client";
import { epicRollup } from "@peregrine/types";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { CreateTaskDialog } from "@/components/issues/create-task-dialog";
import { WorkTypeBadge } from "@/components/issues/work-type-badge";
export function EpicsView({ teamId }: { teamId: string }) {
  const state = useWorkspaceStore();
  if (!state.workspace.classificationActivatedAt)
    return (
      <p className="p-6">
        A workspace administrator can enable Epics in Settings → Work
        classification.
      </p>
    );
  const team = state.teams.find((t) => t.id === teamId);
  return (
    <div className="workspace-scroll h-full space-y-4 overflow-y-auto p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Epics</h1>
        <CreateTaskDialog team={team} initialType="epic" />
      </div>
      {state.issues
        .filter((i) => i.teamId === teamId && i.workType === "epic")
        .map((epic) => {
          const rollup = epicRollup(epic.id, state.issues, state.statuses);
          return (
            <button
              key={epic.id}
              className="block w-full space-y-2 rounded-lg border p-4 text-left hover:bg-muted"
              onClick={() => state.selectIssue(epic.id)}
            >
              <div className="flex flex-wrap gap-2">
                <WorkTypeBadge type="epic" />
                <span>{epic.identifier}</span>
                <strong>{epic.title}</strong>
              </div>
              <p className="text-sm text-muted-foreground">
                {state.users.find((u) => u.id === epic.assigneeId)?.name ??
                  "Unassigned"}{" "}
                ·{" "}
                {state.projects.find((p) => p.id === epic.projectId)?.name ??
                  "No project"}{" "}
                · {state.statuses.find((s) => s.id === epic.statusId)?.name}
              </p>
              <p className="text-sm">
                {rollup.progress === null
                  ? "No active work"
                  : `${rollup.completed}/${rollup.total} complete (${rollup.progress}%)`}{" "}
                · {rollup.points} SP · {rollup.unestimated} unestimated
              </p>
            </button>
          );
        })}
      {!state.issues.some(
        (i) => i.teamId === teamId && i.workType === "epic",
      ) && <p>No Epics yet. Create an Epic to group delivery work.</p>}
    </div>
  );
}
