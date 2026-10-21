import { describe, it, expect } from "vitest";
import {
  addDays,
  at,
  completedDuring,
  cycleMetrics,
  dateValid,
  dayInZone,
  durationDays,
  matches,
  midnight,
  percentile,
  type TaskSnapshot,
  type HistoryEvent,
} from "./model";
const base: TaskSnapshot = {
  id: "a",
  identifier: "ENG-1",
  title: "Task",
  teamId: "team",
  projectId: "project",
  parentId: null,
  statusId: "ready",
  statusType: "backlog",
  priority: "High",
  assigneeIds: ["one", "two"],
  cycleIds: ["cycle"],
  plannedStart: null,
  dueDate: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  deleted: false,
  firstStartedAt: null,
  currentStartedAt: null,
  completedAt: null,
  completionCycleIds: [],
  unknownStart: false,
};
const event = (
  day: number,
  patch: Partial<TaskSnapshot>,
  id = day,
): HistoryEvent => ({
  id,
  occurredAt: `2026-01-${String(day).padStart(2, "0")}T00:00:00.000Z`,
  data: { ...base, ...patch },
  kind: "updated",
});
describe("reporting calculations", () => {
  it("keeps calendar dates across month and leap boundaries", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(dateValid("2026-02-30")).toBe(false);
  });
  it("uses workspace timezone including DST boundaries", () => {
    expect(midnight("2026-03-08", "America/New_York")).toBe(
      "2026-03-08T05:00:00.000Z",
    );
    expect(midnight("2026-03-09", "America/New_York")).toBe(
      "2026-03-09T04:00:00.000Z",
    );
    expect(
      durationDays(
        midnight("2026-03-08", "America/New_York"),
        midnight("2026-03-09", "America/New_York"),
      ),
    ).toBeCloseTo(23 / 24);
    expect(dayInZone("2026-01-01T20:00:00Z", "Asia/Jakarta")).toBe(
      "2026-01-02",
    );
  });
  it("uses historical attributes at the cutoff and excludes subtasks and deleted tasks", () => {
    const events = [
      event(1, {}),
      event(4, { projectId: "other", assigneeIds: ["three"] }),
      event(6, { deleted: true }),
    ];
    expect(
      matches(at(events, "2026-01-03")[0], {
        project: "project",
        assignee: "one",
      }),
    ).toBe(true);
    expect(matches(at(events, "2026-01-05")[0], { project: "project" })).toBe(
      false,
    );
    expect(matches(at(events, "2026-01-07")[0], {})).toBe(false);
    expect(matches({ ...base, parentId: "parent" }, {})).toBe(false);
  });
  it("counts the latest completion once and removes credit after reopening", () => {
    const done = event(3, {
        statusType: "completed",
        completedAt: "2026-01-03T00:00:00.000Z",
      }),
      reopen = event(4, { statusType: "started" }),
      again = event(5, {
        statusType: "completed",
        completedAt: "2026-01-05T00:00:00.000Z",
      });
    const events = [event(1, {}), done, reopen, again];
    expect(
      completedDuring(
        at(events, "2026-01-04T12:00:00Z"),
        "2026-01-01",
        "2026-02-01",
      ),
    ).toHaveLength(0);
    expect(
      completedDuring(at(events, "2026-01-06"), "2026-01-01", "2026-02-01"),
    ).toHaveLength(1);
  });
  it("never invents completion dates for baseline or reclassified tasks", () => {
    expect(
      completedDuring(
        [{ ...base, statusType: "completed" }],
        "2026-01-01",
        "2026-02-01",
      ),
    ).toHaveLength(0);
  });
  it("preserves commitment after removal and separates added work", () => {
    const events = [
      event(1, {}),
      event(3, { cycleIds: [] }),
      event(4, { id: "b", cycleIds: ["cycle"] }),
      event(5, {
        id: "b",
        statusType: "completed",
        completedAt: "2026-01-05T00:00:00.000Z",
        completionCycleIds: ["cycle"],
      }),
    ];
    const m = cycleMetrics(events, "cycle", "2026-01-02", "2026-01-10", {});
    expect(m.initial.map((t) => t.id)).toEqual(["a"]);
    expect(m.removed.map((t) => t.id)).toEqual(["a"]);
    expect(m.addedCompleted.map((t) => t.id)).toEqual(["b"]);
    expect(m.committedCompleted).toHaveLength(0);
  });
  it("requires cycle membership at completion, supports overlapping cycles, and ignores post-cutoff changes", () => {
    const done = {
      statusType: "completed",
      completedAt: "2026-01-05T00:00:00.000Z",
      completionCycleIds: ["cycle", "other"],
      cycleIds: ["cycle", "other"],
    };
    const events = [
      event(1, { cycleIds: ["cycle", "other"] }),
      event(5, done),
      event(9, { statusType: "started", cycleIds: ["cycle", "other"] }),
    ];
    for (const id of ["cycle", "other"])
      expect(
        cycleMetrics(events, id, "2026-01-02", "2026-01-08", {}).completed,
      ).toHaveLength(1);
    expect(
      cycleMetrics(
        [
          event(1, { cycleIds: [] }),
          event(5, { ...done, completionCycleIds: [] }),
        ],
        "cycle",
        "2026-01-02",
        "2026-01-08",
        {},
      ).completed,
    ).toHaveLength(0);
  });
  it("does not count cancellation as delivery or remaining work", () => {
    const m = cycleMetrics(
      [event(1, {}), event(5, { statusType: "cancelled" })],
      "cycle",
      "2026-01-02",
      "2026-01-08",
      {},
    );
    expect(m.initial).toHaveLength(1);
    expect(m.cancelled).toHaveLength(1);
    expect(m.remaining).toHaveLength(0);
    expect(m.completed).toHaveLength(0);
  });
  it("handles empty datasets and interpolated percentiles", () => {
    expect(percentile([], 0.85)).toBeNull();
    expect(percentile([1, 3], 0.5)).toBe(2);
    expect(percentile([1, 3], 0.85)).toBe(2.7);
    expect(
      cycleMetrics([], "c", "2026-01-01", "2026-02-01", {}).initial,
    ).toHaveLength(0);
  });
});
