import { describe, expect, it } from "vitest";
import {
  canManageEstimation,
  canReceivePoints,
  issueSchema,
  jobRoleSchema,
  pointAllocationsSchema,
  pointValueSchema,
  type Issue,
  type User,
  type WorkflowStatus,
} from "@peregrine/types";
import { taskPatchSchema } from "@peregrine/types/mobile";
import { sprintWorkload, utilization } from "./estimation";

const user = (id: string): User => ({
  id,
  name: id,
  email: `${id}@test.invalid`,
  timezone: "UTC",
  jobRole: "Developer",
});
const task = (patch: Partial<Issue> = {}): Issue => ({
  id: "a",
  teamId: "team",
  projectId: null,
  identifier: "ENG-1",
  title: "Task",
  description: "",
  statusId: "open",
  priority: "Medium",
  assigneeId: "one",
  assigneeIds: ["one", "two"],
  parentId: null,
  dueDate: null,
  labelIds: [],
  createdBy: "one",
  createdAt: "2026-01-01T00:00:00Z",
  storyPoints: 8,
  storyPointAllocations: { one: 5, two: 3 },
  ...patch,
});
const workload = (
  tasks: Issue[],
  links = tasks.map((task) => ({ cycleId: "sprint", issueId: task.id })),
) =>
  sprintWorkload({
    teamId: "team",
    cycleId: "sprint",
    issues: tasks,
    cycleIssues: links,
    users: [user("one"), user("two")],
    teamMembers: ["one", "two"].map((userId) => ({
      teamId: "team",
      userId,
      role: "Member",
    })),
    capacities: [
      { cycleId: "sprint", userId: "one", capacity: 5 },
      { cycleId: "sprint", userId: "two", capacity: 2 },
    ],
    statuses: ["open", "done", "cancelled"].map(
      (id, position) =>
        ({
          id,
          name: id,
          teamId: "team",
          color: "#888888",
          position,
          type:
            id === "done"
              ? "completed"
              : id === "cancelled"
                ? "cancelled"
                : "started",
        }) as WorkflowStatus,
    ),
  });

describe("sprint capacity", () => {
  it("splits points manually without double-counting duplicate sprint links", () => {
    const result = workload(
      [task()],
      [
        { cycleId: "sprint", issueId: "a" },
        { cycleId: "sprint", issueId: "a" },
      ],
    );
    expect(result.rows.map((row) => [row.planned, row.status])).toEqual([
      [5, "At capacity"],
      [3, "Over capacity"],
    ]);
    expect(result.rows.reduce((sum, row) => sum + row.planned, 0)).toBe(8);
  });
  it("keeps completed work planned and moves it back to remaining on reopening", () => {
    expect(workload([task({ statusId: "done" })]).rows[0]).toMatchObject({
      planned: 5,
      completed: 5,
      remaining: 0,
    });
    expect(workload([task()]).rows[0]).toMatchObject({
      planned: 5,
      completed: 0,
      remaining: 5,
    });
  });
  it("excludes cancelled tasks, subtasks, other teams and other sprints", () => {
    expect(
      workload(
        [
          task({ statusId: "cancelled" }),
          task({ id: "b", parentId: "a" }),
          task({ id: "c", teamId: "other" }),
          task({ id: "d" }),
        ],
        [
          { cycleId: "sprint", issueId: "a" },
          { cycleId: "sprint", issueId: "b" },
          { cycleId: "sprint", issueId: "c" },
          { cycleId: "other", issueId: "d" },
        ],
      ).rows[0].planned,
    ).toBe(0);
  });
  it("distinguishes unestimated tasks, zero estimates and partial allocation", () => {
    const result = workload([
      task({ storyPointAllocations: { one: 2 } }),
      task({ id: "b", storyPoints: null, storyPointAllocations: {} }),
      task({ id: "c", storyPoints: 0, storyPointAllocations: {} }),
    ]);
    expect(result.unestimated.map((task) => task.id)).toEqual(["b"]);
    expect(result.unallocatedPoints).toBe(6);
    expect(result.rows[0].planned).toBe(2);
  });
  it("counts ineligible or removed assignee shares as unallocated", () => {
    const result = workload([
      task({
        assigneeIds: ["one"],
        storyPointAllocations: { one: 2, two: 3, outsider: 3 },
      }),
    ]);
    expect(result.unallocatedPoints).toBe(6);
    expect(result.rows[1].planned).toBe(0);
  });
  it("handles missing capacity, unavailable developers and exact thresholds", () => {
    expect(utilization(5, null)).toEqual({
      percent: null,
      status: "Capacity not set",
    });
    expect(utilization(0, 0)).toEqual({ percent: null, status: "Unavailable" });
    expect(utilization(1, 0)).toEqual({
      percent: null,
      status: "Over capacity",
    });
    expect(utilization(4, 5)).toEqual({
      percent: 80,
      status: "Under capacity",
    });
    expect(utilization(5, 5).status).toBe("At capacity");
    expect(utilization(6, 5).status).toBe("Over capacity");
  });
});

describe("estimation contracts", () => {
  it("matches the six job-role rules without granting Admin access estimation rights", () => {
    expect(jobRoleSchema.options.filter(canManageEstimation)).toEqual([
      "Project Manager",
      "Solution Architect",
      "Tech Lead",
    ]);
    expect(jobRoleSchema.options.filter(canReceivePoints)).toEqual([
      "Tech Lead",
      "Developer",
    ]);
    expect(canManageEstimation(null)).toBe(false);
  });
  it("rejects negative, fractional, nonfinite and oversized point values", () => {
    for (const value of [-1, 0.5, Infinity, NaN, 2147483648])
      expect(pointValueSchema.safeParse(value).success).toBe(false);
    expect(pointValueSchema.parse(0)).toBe(0);
    expect(pointAllocationsSchema.safeParse({ invalid: 5 }).success).toBe(
      false,
    );
  });
  it("keeps old task payloads compatible and omitted patch fields absent", () => {
    const old = { ...task() };
    delete old.storyPoints;
    delete old.storyPointAllocations;
    expect(issueSchema.parse(old).storyPoints).toBeUndefined();
    expect(
      taskPatchSchema.parse({ title: "Updated by an older client" }),
    ).toEqual({ title: "Updated by an older client" });
  });
});
