import { describe, expect, it } from "vitest";
import { layoutWorkflow, nodeWidth, type DiagramStatus } from "./diagram";

const s = (id: string, type: DiagramStatus["type"], position: number): DiagramStatus => ({ id, name: id, color: "#000", type, position });

describe("layoutWorkflow", () => {
  const result = layoutWorkflow([s("done", "completed", 3), s("a", "backlog", 0), s("b", "started", 1), s("c", "started", 2), s("x", "cancelled", 4)]);

  it("places each category in its own column, left to right", () => {
    const x = (id: string) => result.nodes.find((n) => n.id === id)!.x;
    expect(x("a")).toBeLessThan(x("b"));
    expect(x("b")).toBe(x("c"));
    expect(x("b")).toBeLessThan(x("done"));
    expect(x("done")).toBeLessThan(x("x"));
  });

  it("connects consecutive statuses in workflow order and leaves cancelled out", () => {
    expect(result.edges.map((e) => `${e.from}>${e.to}`)).toEqual(["a>b", "b>c", "c>done"]);
  });

  it("sizes the canvas to the nodes", () => {
    expect(result.width).toBeGreaterThan(3 * nodeWidth);
    expect(layoutWorkflow([]).edges).toEqual([]);
  });
});
