"use client";
import { WorkTypeBadge } from "@/components/issues/work-type-badge";

import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Issue, WorkflowStatus } from "@peregrine/types";
import { CalendarDays, Columns3, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PriorityIcon } from "@/components/issues/issue-primitives";
import { UserAvatar } from "@/components/ui/avatar";
import { DeliverableProgress } from "@/components/workflow/issue-workflow";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/ui/page";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { relativeDate } from "@/lib/domain";
import { localDay } from "@/lib/today";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function KanbanBoard({ teamId }: { teamId: string }) {
  const ready = useWorkspaceReady();
  const [activeIssue, setActiveIssue] = useState<Issue | null>(null);
  const workspace = useWorkspaceStore((state) => state.workspace);
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const moveIssue = useWorkspaceStore((state) => state.moveIssue);
  const teamStatuses = statuses
    .filter((status) => status.teamId === teamId && status.workflowScope !== "epic" && status.type !== "cancelled")
    .sort((a, b) => a.position - b.position);
  const teamIssues = issues.filter((issue) => issue.teamId === teamId && issue.workType !== "epic");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  function onDragEnd(event: DragEndEvent) {
    setActiveIssue(null);
    const issueId = String(event.active.id);
    const statusId = event.over ? String(event.over.id) : null;

    if (statusId) {
      moveIssue(issueId, statusId);
    }
  }

  if (!ready) {
    return <PageSkeleton variant="board" />;
  }

  return (
    <section className="flex h-full min-h-0 flex-col" aria-labelledby="page-title">
      <PageHeader title="Board" count={teamIssues.length} description="Drag cards between columns to update their status." />
      {teamStatuses.length === 0 ? (
        <div className="px-4 sm:px-6">
          <EmptyState
            className="surface-panel"
            icon={Columns3}
            title="No workflow statuses"
            description="Add statuses to this team to start planning on the board."
            action={
              <Button asChild variant="outline">
                <Link href={`/${workspace.slug}/settings#teams`}>Open team settings</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={({ active }) => setActiveIssue(teamIssues.find((issue) => issue.id === active.id) ?? null)}
          onDragCancel={() => setActiveIssue(null)}
          onDragEnd={onDragEnd}
        >
          <div data-horizontal-scroll className="workspace-scroll min-h-0 flex-1 snap-x snap-mandatory scroll-px-4 overflow-x-auto overflow-y-hidden px-4 pb-4 sm:snap-none sm:px-6 sm:pb-6">
            <div className="flex h-full w-max gap-3 sm:gap-4">
              {teamStatuses.map((status) => (
                <KanbanColumn
                  key={status.id}
                  status={status}
                  issues={teamIssues.filter((issue) => issue.statusId === status.id)}
                />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={null}>
            {activeIssue && (
              <div data-testid="dragged-task" aria-hidden="true" className="w-full cursor-grabbing rotate-2 rounded-2xl bg-card p-3.5 text-left shadow-(--overlay-shadow) motion-reduce:rotate-0">
                <KanbanCardContent issue={activeIssue} />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      )}
    </section>
  );
}

function KanbanColumn({ issues, status }: { issues: Issue[]; status: WorkflowStatus }) {
  const { isOver, setNodeRef } = useDroppable({ id: status.id });
  const [adding, setAdding] = useState(false);
  const headingId = `column-${status.id}`;

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        "flex h-full w-[82vw] shrink-0 snap-start flex-col rounded-panel border border-transparent bg-muted transition-[background-color,box-shadow,border-color] duration-150 sm:w-[300px]",
        isOver && "border-primary/60 bg-accent",
      )}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 pr-1.5 pl-4">
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
        <h2 id={headingId} className="truncate text-sm font-semibold">
          {status.name}
        </h2>
        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-card px-1.5 text-xs font-semibold tabular-nums">
          {issues.length}
        </span>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="ml-auto"
          aria-label={`Add task to ${status.name}`}
          onClick={() => setAdding(true)}
        >
          <Plus className="size-4" />
        </Button>
      </div>
      <div className="workspace-scroll min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pt-0.5 pb-2">
        {issues.map((issue) => (
          <KanbanCard key={issue.id} issue={issue} />
        ))}
        {!issues.length && !adding && (
          <div className={cn("grid h-20 place-items-center rounded-2xl border border-dashed border-input text-xs text-muted-foreground", isOver && "border-primary/60 text-foreground")}>
            {isOver ? "Drop to move here" : "No tasks"}
          </div>
        )}
        <QuickAddCard status={status} open={adding} onOpenChange={setAdding} />
      </div>
    </section>
  );
}

function KanbanCard({ issue }: { issue: Issue }) {
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const { attributes, isDragging, listeners, setNodeRef } = useDraggable({ id: issue.id });

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-haspopup="dialog"
      className={cn(
        "block w-full rounded-2xl border border-transparent bg-card p-3.5 text-left shadow-(--card-shadow) transition-[border-color,box-shadow,background-color] duration-150 outline-none hover:border-input focus-visible:ring-3 focus-visible:ring-ring/40",
        isDragging && "opacity-0",
      )}
      onClick={() => selectIssue(issue.id)}
      {...listeners}
      {...attributes}
    >
      <KanbanCardContent issue={issue} />
    </button>
  );
}

function KanbanCardContent({ issue }: { issue: Issue }) {
  const users = useWorkspaceStore((state) => state.users);
  const labels = useWorkspaceStore((state) => state.labels);
  const assignee = users.find((user) => user.id === issue.assigneeId);
  const issueLabels = labels.filter((label) => issue.labelIds.includes(label.id));

  const status = useWorkspaceStore((state) => state.statuses.find((candidate) => candidate.id === issue.statusId));
  const overdue = Boolean(issue.dueDate && issue.dueDate < localDay() && status?.type !== "completed");

  return (
    <>
      <span className="flex items-center gap-2">
        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{issue.identifier}</span>
        <WorkTypeBadge type={issue.workType} />
        <UserAvatar user={assignee} size="sm" label={assignee ? `Assigned to ${assignee.name}` : "Unassigned"} className="ml-auto" />
      </span>
      <span className="mt-2.5 line-clamp-3 block text-sm leading-5 font-semibold tracking-[-0.01em]">{issue.title}</span>
      <span className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <PriorityIcon priority={issue.priority} className="size-3.5" />
          {issue.priority}
        </span>
        {issue.dueDate && (
          <span className={cn("inline-flex items-center gap-1", overdue && "relative rounded-full bg-attention px-2 py-0.5 font-medium text-attention-foreground")}>
            <CalendarDays className="size-3.5" />
            {overdue && <span className="sr-only">Overdue, due </span>}
            {relativeDate(issue.dueDate)}
          </span>
        )}
        <DeliverableProgress issue={issue} />
        {issueLabels.slice(0, 1).map((label) => (
          <span key={label.id} className="inline-flex max-w-28 items-center gap-1.5 truncate">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: label.color }} />
            <span className="truncate">{label.name}</span>
          </span>
        ))}
      </span>
    </>
  );
}

function QuickAddCard({
  status,
  open,
  onOpenChange,
}: {
  status: WorkflowStatus;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function submit() {
    if (!title.trim()) {
      onOpenChange(false);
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
    onOpenChange(false);
  }

  function cancel() {
    setTitle("");
    onOpenChange(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        className="flex h-11 w-full items-center gap-2 rounded-full px-3 text-sm text-muted-foreground transition-colors duration-150 outline-none hover:bg-card hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-10"
        onClick={() => onOpenChange(true)}
      >
        <Plus className="size-4" />
        Add task
      </button>
    );
  }

  return (
    <form
      className="rounded-2xl border border-primary/50 bg-card p-2.5 shadow-(--card-shadow)"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={`quick-add-${status.id}`} className="sr-only">
        New task in {status.name}
      </label>
      <input
        id={`quick-add-${status.id}`}
        ref={inputRef}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancel();
        }}
        placeholder="Task title"
        className="h-10 w-full rounded-lg bg-transparent px-1.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
      />
      <div className="mt-2 flex items-center gap-1.5">
        <Button type="submit" size="sm">
          Add
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
