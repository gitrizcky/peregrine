import { describe, expect, it } from "vitest";
import {
  epicRollup,
  isDeliveryWork,
  validWorkParent,
  workTypeSchema,
  type Issue,
  type WorkflowStatus,
} from "@peregrine/types";
import { planClassification, effectiveCycles } from "./work-classification";
import { matches, type TaskSnapshot } from "./reporting/model";
const legacy = (id: string, parentId: string | null = null) => ({
  id,
  parentId,
  identifier: id,
  teamId: "team",
  projectId: "project",
});
describe("work hierarchy", () => {
  it("accepts only the agreed three levels", () => {
    const allowed: Record<string, string[]> = {
      epic: ["none"],
      story: ["none", "epic"],
      task: ["none", "epic"],
      bug: ["none", "epic"],
      subtask: ["story", "task", "bug"],
    };
    for (const type of workTypeSchema.options)
      for (const parent of [null, ...workTypeSchema.options])
        expect(validWorkParent(type, parent)).toBe(
          allowed[type].includes(parent ?? "none"),
        );
  });
  it("flattens deep work nesting while retaining old parents for audit", () => {
    const plan = planClassification(
      [legacy("root"), legacy("child", "root"), legacy("deep", "child")],
      [
        { issueId: "root", cycleId: "sprint" },
        { issueId: "deep", cycleId: "old" },
      ],
    );
    expect(plan.errors).toEqual([]);
    expect(plan.changes[2]).toMatchObject({
      oldParentId: "child",
      parentId: "root",
      workType: "subtask",
      oldCycleIds: ["old"],
      effectiveCycleIds: ["sprint"],
    });
  });
  it("blocks broken, cyclic, cross-project and estimated legacy descendants", () => {
    expect(
      planClassification([legacy("a", "missing")], []).errors,
    ).toHaveLength(1);
    expect(
      planClassification([legacy("a", "b"), legacy("b", "a")], []).errors
        .length,
    ).toBeGreaterThan(0);
    expect(
      planClassification(
        [legacy("a"), { ...legacy("b", "a"), projectId: "other" }],
        [],
      ).errors.length,
    ).toBeGreaterThan(0);
    expect(
      planClassification(
        [legacy("a"), { ...legacy("b", "a"), storyPoints: 3 }],
        [],
      ).errors.length,
    ).toBeGreaterThan(0);
  });
  it("inherits all parent sprint memberships without assigning subtasks directly", () => {
    expect(
      effectiveCycles({ id: "child", parentId: "root", workType: "subtask" }, [
        { issueId: "root", cycleId: "one" },
        { issueId: "root", cycleId: "two" },
      ]),
    ).toEqual(["one", "two"]);
  });
  it("counts typed delivery under an Epic and preserves legacy reporting rules", () => {
    expect(isDeliveryWork({ parentId: "epic", workType: "story" })).toBe(true);
    expect(
      matches(
        { deleted: false, parentId: "epic", workType: "story" } as TaskSnapshot,
        {},
      ),
    ).toBe(true);
    expect(
      matches({ deleted: false, parentId: "legacy" } as TaskSnapshot, {}),
    ).toBe(false);
    expect(
      matches(
        { deleted: false, parentId: null, workType: "epic" } as TaskSnapshot,
        {},
      ),
    ).toBe(false);
  });
  it("does not double-count cancelled work or subtasks and preserves missing estimates", () => {
    const statuses = [
      { id: "done", type: "completed" },
      { id: "todo", type: "backlog" },
      { id: "cancel", type: "cancelled" },
    ] as WorkflowStatus[];
    const items = [
      {
        id: "a",
        parentId: "epic",
        workType: "story",
        storyPoints: 5,
        statusId: "done",
      },
      {
        id: "b",
        parentId: "epic",
        workType: "bug",
        storyPoints: null,
        statusId: "todo",
      },
      {
        id: "c",
        parentId: "epic",
        workType: "task",
        storyPoints: 100,
        statusId: "cancel",
      },
      { id: "d", parentId: "a", workType: "subtask", statusId: "done" },
    ] as Issue[];
    expect(epicRollup("epic", items, statuses)).toEqual({
      total: 2,
      completed: 1,
      progress: 50,
      points: 5,
      unestimated: 1,
    });
    expect(epicRollup("empty", items, statuses).progress).toBeNull();
  });
});
