export type ReorderRow = {
  task: { id: string; parentId: string | null };
  depth: number;
};

/**
 * Turn a sortable drop (the dragged row now sits at `newIndex` among `rows`) into an
 * anchor for `moveTask`. The dragged row's subtree must already be absent from `rows`.
 * - Directly under an expanded phase header (next row is deeper) → first child of that phase.
 * - Otherwise the row joins the level of the row above it.
 */
export function resolveDrop(
  rows: ReorderRow[],
  draggedId: string,
  newIndex: number,
): { beforeId: string } | { afterId: string } | null {
  const others = rows.filter((r) => r.task.id !== draggedId);
  if (rows.findIndex((r) => r.task.id === draggedId) === newIndex) return null;
  const prev = others[newIndex - 1],
    next = others[newIndex];
  if (next && (!prev || next.depth >= prev.depth))
    return { beforeId: next.task.id };
  if (prev) return { afterId: prev.task.id };
  return null;
}
