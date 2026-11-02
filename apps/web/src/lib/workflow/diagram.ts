import type { StatusType } from "@peregrine/types";

export type DiagramStatus = { id: string; name: string; color: string; type: StatusType; position: number };
export type DiagramNode = DiagramStatus & { x: number; y: number };
export type DiagramEdge = { id: string; from: string; to: string; path: string };

export const nodeWidth = 190;
export const nodeHeight = 40;
const rowGap = 36;
const columnGap = 120;
const padding = 24;
const columnOrder: StatusType[] = ["backlog", "started", "completed", "cancelled"];

/** Lays statuses out in columns by category; arrows connect each status to the next one in workflow order. */
export function layoutWorkflow(statuses: DiagramStatus[]) {
  const sorted = [...statuses].sort((a, b) => a.position - b.position);
  const columns = columnOrder.map((type) => sorted.filter((s) => s.type === type)).filter((c) => c.length > 0);
  const nodes = new Map<string, DiagramNode>();
  columns.forEach((column, c) =>
    column.forEach((s, r) =>
      nodes.set(s.id, { ...s, x: padding + c * (nodeWidth + columnGap), y: padding + r * (nodeHeight + rowGap) }),
    ),
  );
  const edges: DiagramEdge[] = [];
  // Cancelled is a side exit reachable from anywhere, so it gets a note instead of an arrow per status.
  const flow = sorted.filter((s) => s.type !== "cancelled");
  for (let i = 0; i < flow.length - 1; i++) {
    const a = nodes.get(flow[i].id)!;
    const b = nodes.get(flow[i + 1].id)!;
    let path: string;
    if (a.x === b.x) {
      path = `M${a.x + nodeWidth / 2} ${a.y + nodeHeight} V${b.y}`;
    } else {
      const x1 = a.x + nodeWidth, y1 = a.y + nodeHeight / 2, x2 = b.x, y2 = b.y + nodeHeight / 2, mid = (x1 + x2) / 2;
      path = `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
    }
    edges.push({ id: `${a.id}-${b.id}`, from: a.id, to: b.id, path });
  }
  const list = [...nodes.values()];
  return {
    nodes: list,
    edges,
    width: Math.max(0, ...list.map((n) => n.x + nodeWidth)) + padding,
    height: Math.max(0, ...list.map((n) => n.y + nodeHeight)) + padding,
  };
}
