"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { WorkflowStatus } from "@peregrine/types";
import { GripVertical } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { reorderStatusesAction } from "@/actions/workspace-actions";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function StatusOrder({ teamId, statuses, renderStatus }: {
  teamId: string;
  statuses: WorkflowStatus[];
  renderStatus: (status: WorkflowStatus) => ReactNode;
}) {
  const ordered = [...statuses].sort((a, b) => a.position - b.position);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: "auto" }),
  );

  async function reorder({ active, over }: DragEndEvent) {
    if (busy.current || !over || active.id === over.id) return;
    const from = ordered.findIndex((status) => status.id === active.id);
    const to = ordered.findIndex((status) => status.id === over.id);
    if (from < 0 || to < 0) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("Saving status order…");
    try {
      const saved = await reorderStatusesAction(teamId, arrayMove(ordered, from, to).map((status) => status.id));
      const positions = new Map(saved.map((status) => [status.id, status.position]));
      useWorkspaceStore.setState((state) => ({ statuses: state.statuses.map((status) =>
        positions.has(status.id) ? { ...status, position: positions.get(status.id)! } : status,
      ) }));
      setMessage("Status order saved.");
    } catch (cause) {
      setMessage("");
      setError(cause instanceof Error ? cause.message : "Could not save status order. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">Drag a row by its handle to reorder. With a keyboard, press Space to pick up, arrow keys to move, and Space to drop. Changes save automatically.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
        <SortableContext items={ordered.map((status) => status.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2" aria-busy={pending}>
            {ordered.map((status) => <SortableStatus key={status.id} status={status} disabled={pending}>{renderStatus(status)}</SortableStatus>)}
          </div>
        </SortableContext>
      </DndContext>
      <p role="status" aria-label="Status order saving" className="mt-2 text-xs text-muted-foreground">{message}</p>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}

function SortableStatus({ status, disabled, children }: { status: WorkflowStatus; disabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useSortable({ id: status.id, disabled });
  return (
    <div ref={setNodeRef} data-status-id={status.id} className={`relative flex items-center gap-1 ${isDragging ? "z-10 rounded-xl bg-card shadow-lg" : ""}`}
      style={{ transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined }}>
      <Button ref={setActivatorNodeRef} type="button" variant="ghost" size="icon-sm" className="shrink-0 touch-none cursor-grab active:cursor-grabbing" disabled={disabled} {...attributes} {...(isDragging ? {} : listeners)} aria-label={`Reorder ${status.name}`}>
        <GripVertical className="size-4" />
      </Button>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
