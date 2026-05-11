"use client";

import {
  DndContext,
  type DragEndEvent,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import type { Issue, WorkflowStatus } from "@peregrine/types";
import { PriorityIcon } from "@/components/issues/issue-primitives";
import { Badge } from "@/components/ui/badge";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function KanbanBoard({ teamId }: { teamId: string }) {
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const moveIssue = useWorkspaceStore((state) => state.moveIssue);
  const teamStatuses = statuses
    .filter((status) => status.teamId === teamId && status.type !== "cancelled")
    .sort((a, b) => a.position - b.position);
  const teamIssues = issues.filter((issue) => issue.teamId === teamId);

  function onDragEnd(event: DragEndEvent) {
    const issueId = String(event.active.id);
    const statusId = event.over ? String(event.over.id) : null;

    if (statusId) {
      moveIssue(issueId, statusId);
    }
  }

  return (
    <DndContext onDragEnd={onDragEnd}>
      <div className="workspace-scroll h-full overflow-auto p-3 sm:p-4">
        <div className="flex w-max min-w-full snap-x gap-3">
          {teamStatuses.map((status) => (
            <KanbanColumn
              key={status.id}
              status={status}
              issues={teamIssues.filter((issue) => issue.statusId === status.id)}
            />
          ))}
        </div>
      </div>
    </DndContext>
  );
}

function KanbanColumn({ issues, status }: { issues: Issue[]; status: WorkflowStatus }) {
  const { isOver, setNodeRef } = useDroppable({ id: status.id });

  return (
    <section
      ref={setNodeRef}
      className="min-h-[calc(100dvh-120px)] w-[min(82vw,20rem)] snap-start rounded-lg border border-border/70 bg-card/70 p-2 shadow-sm md:w-80 xl:w-[19rem]"
    >
      <div className="mb-3 flex items-center gap-2 px-1">
        <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
        <h2 className="text-sm font-medium">{status.name}</h2>
        <Badge variant="secondary" className="ml-auto rounded-md">
          {issues.length}
        </Badge>
      </div>
      <div className={isOver ? "space-y-2 rounded-md bg-primary/10 p-1" : "space-y-2 p-1"}>
        {issues.map((issue) => (
          <KanbanCard key={issue.id} issue={issue} />
        ))}
      </div>
    </section>
  );
}

function KanbanCard({ issue }: { issue: Issue }) {
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const users = useWorkspaceStore((state) => state.users);
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: issue.id });
  const assignee = users.find((user) => user.id === issue.assigneeId);
  const style = {
    transform: CSS.Translate.toString(transform),
  };

  return (
    <button
      ref={setNodeRef}
      style={style}
      type="button"
      className="w-full rounded-lg border border-border/70 bg-background/70 p-3 text-left shadow-sm transition-colors hover:bg-accent/45"
      onClick={() => selectIssue(issue.id)}
      {...listeners}
      {...attributes}
    >
      <div className="mb-3 flex items-start gap-2">
        <PriorityIcon priority={issue.priority} />
        <p className="text-sm font-medium leading-5">{issue.title}</p>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-mono">{issue.identifier}</span>
        <span>{assignee?.name ?? "Unassigned"}</span>
      </div>
    </button>
  );
}
