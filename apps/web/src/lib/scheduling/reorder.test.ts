import { describe, expect, it } from "vitest";
import { resolveDrop } from "./reorder";

const row = (id: string, depth: number, parentId: string | null = null) => ({
  task: { id, parentId },
  depth,
});
// Phase A (a1, a2), Phase B (collapsed), c
const rows = [
  row("A", 0),
  row("a1", 1, "A"),
  row("a2", 1, "A"),
  row("B", 0),
  row("c", 0),
];

describe("schedule drag-and-drop resolution", () => {
  it("drops directly under a phase header as its first child", () => {
    expect(resolveDrop(rows, "c", 1)).toEqual({ beforeId: "a1" });
  });
  it("drops at the end of a phase as its last child", () => {
    // c moved between a2 and B: the row above is deeper than the row below.
    expect(resolveDrop(rows, "c", 3)).toEqual({ afterId: "a2" });
  });
  it("drops after a collapsed summary at the same level", () => {
    expect(resolveDrop(rows, "a1", 4)).toEqual({ afterId: "c" });
    expect(resolveDrop(rows, "c", 0)).toEqual({ beforeId: "A" });
  });
  it("ignores a drop at the original position", () => {
    expect(resolveDrop(rows, "a2", 2)).toBeNull();
  });
});
