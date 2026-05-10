import type { StatusType } from "@peregrine/types";

export const defaultStatuses: Array<{
  name: string;
  color: string;
  type: StatusType;
  position: number;
}> = [
  { name: "Backlog", color: "#8b8d98", type: "backlog", position: 0 },
  { name: "Ready", color: "#6e8ffb", type: "backlog", position: 1 },
  { name: "In Progress", color: "#f2b84b", type: "started", position: 2 },
  { name: "In Review", color: "#b66dff", type: "started", position: 3 },
  { name: "Done", color: "#4fc88a", type: "completed", position: 4 },
  { name: "Cancelled", color: "#f56f6f", type: "cancelled", position: 5 },
];

export const defaultLabels = [
  { name: "Platform", color: "#6e8ffb" },
  { name: "Bug", color: "#f56f6f" },
  { name: "Polish", color: "#4fc88a" },
  { name: "Growth", color: "#f2b84b" },
];

export function slugify(value: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "workspace";
}
