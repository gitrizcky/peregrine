"use client";

import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import type { Issue, WorkflowStatus } from "@peregrine/types";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  function onDragEnd(event: DragEndEvent) {
    const issueId = String(event.active.id);
    const statusId = event.over ? String(event.over.id) : null;

    if (statusId) {
      moveIssue(issueId, statusId);
    }
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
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
      className="min-h-[calc(100dvh-120px)] w-[min(82vw,17rem)] snap-start rounded-lg border border-border/70 bg-card/70 p-2 shadow-sm sm:w-72 md:w-80 xl:w-96"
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
      <QuickAddCard status={status} />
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

function QuickAddCard({ status }: { status: WorkflowStatus }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function submit() {
    if (!title.trim()) {
      setOpen(false);
      return;
    }
    createIssue({
      teamId: status.teamId,
      title: title.trim(),
      priority: "No Priority",
      statusId: status.id,
    });
    selectIssue(null);
    setTitle("");
    setOpen(false);
  }

  function cancel() {
    setTitle("");
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        className="mt-1 flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-3.5" />
        Add task
      </button>
    );
  }

  return (
    <div className="mt-1 rounded-lg border border-border/70 bg-background/70 p-2.5 shadow-sm">
      <input
        ref={inputRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") cancel();
        }}
        placeholder="Task title..."
        className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/60"
      />
      <div className="mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={submit}
          className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Add
        </button>
        <button
          type="button"
          onClick={cancel}
          className="rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
