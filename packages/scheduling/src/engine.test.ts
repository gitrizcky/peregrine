import { describe, it, expect } from "vitest";
import {
  schedulePlan,
  validatePlan,
  workingCalendar,
  parsePredecessors,
  formatPredecessors,
  importSchedule,
  outline,
  descendants,
  indentTask,
  outdentTask,
  moveSibling,
  moveTask,
  type SchedulePlan,
  type ScheduleTask,
  type ScheduleLink,
} from "./index";
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function task(n: number, patch: Partial<ScheduleTask> = {}): ScheduleTask {
  return {
    id: id(n),
    name: `Task ${n}`,
    parentId: null,
    order: n,
    mode: "auto",
    duration: 1,
    manualStart: null,
    manualFinish: null,
    predecessors: [],
    isNew: false,
    ...patch,
  };
}
function plan(type: ScheduleLink["type"] = "FS", lag = 0): SchedulePlan {
  return {
    version: 1,
    projectId: id(99),
    start: "2027-01-04",
    calendar: { holidays: [] },
    tasks: [
      task(1, { duration: 3 }),
      task(2, { duration: 2, predecessors: [{ taskId: id(1), type, lag }] }),
    ],
  };
}
describe("JadwalLab dependency and calendar fixtures", () => {
  it.each([
    ["FS", 3],
    ["SS", 0],
    ["FF", 1],
    ["SF", 0],
  ] as const)("supports %s", (type, start) =>
    expect(schedulePlan(plan(type)).tasks[1].startMinute / 480).toBe(start),
  );
  it.each(["FS", "SS", "FF", "SF"] as const)(
    "supports positive lag and negative lead for %s",
    (type) => {
      const base = schedulePlan(plan(type)).tasks[1].startMinute;
      expect(schedulePlan(plan(type, 4)).tasks[1].startMinute).toBeGreaterThan(
        base,
      );
      expect(
        schedulePlan(plan(type, -1)).tasks[1].startMinute,
      ).toBeLessThanOrEqual(base);
    },
  );
  it("distinguishes finish and start boundaries", () => {
    const s = schedulePlan(plan());
    expect(s.tasks[0].finishDate).toBe("2027-01-06T17:00");
    expect(s.tasks[1].startDate).toBe("2027-01-07T08:00");
    expect(s.finishDate).toBe("2027-01-08T17:00");
  });
  it("supports fractional durations, hour lags, and lunch boundaries", () => {
    const p = plan("SS", 0.5),
      s = schedulePlan(p);
    expect(s.tasks[1].startDate).toBe("2027-01-04T13:00");
    const c = workingCalendar(p.start!, []);
    expect(c.at(240, true)).toBe("2027-01-04T12:00");
    expect(c.offset("2027-01-04T13:00")).toBe(240);
    expect(c.offset(c.at(499))).toBe(499);
  });
  it("skips holidays and weekends", () => {
    const p = plan();
    p.calendar.holidays = ["2027-01-06"];
    expect(schedulePlan(p).finishDate).toBe("2027-01-11T17:00");
    p.start = "2027-01-09";
    expect(schedulePlan(p).tasks[0].startDate).toBe("2027-01-11T08:00");
  });
  it("places milestones at predecessor finish", () => {
    const p = plan();
    p.tasks[1].duration = 0;
    const t = schedulePlan(p).tasks[1];
    expect(t.startDate).toBe("2027-01-06T17:00");
    expect(t.finishDate).toBe(t.startDate);
  });
  it("calculates binding predecessors, critical path, and float", () => {
    const p = plan();
    p.tasks.push(
      task(3),
      task(4, {
        predecessors: [
          { taskId: id(2), type: "FS", lag: 0 },
          { taskId: id(3), type: "FS", lag: 0 },
        ],
      }),
    );
    const s = schedulePlan(p);
    expect(s.duration).toBe(6);
    expect(s.tasks.find((t) => t.id === id(3))?.float).toBe(4);
    expect(s.tasks[0].critical).toBe(true);
  });
  it("is independent of array order", () => {
    const p = plan();
    p.tasks.reverse();
    expect(schedulePlan(p).duration).toBe(5);
  });
  it("accepts an empty project and requires a start before calculation", () => {
    const p = plan();
    p.tasks = [];
    expect(schedulePlan(p).finishDate).toBeNull();
    expect(schedulePlan(p).tasks).toEqual([]);
    p.start = null;
    expect(() => schedulePlan(p)).toThrow(/start date/);
    expect(() => validatePlan(p)).not.toThrow();
  });
  it("translates row references to stable IDs and renders them after reorder", () => {
    const p = plan();
    expect(parsePredecessors("1ss+4h", p.tasks)).toEqual([
      { taskId: id(1), type: "SS", lag: 0.5 },
    ]);
    expect(formatPredecessors(p.tasks[1], [...p.tasks].reverse())).toBe("2FS");
    expect(() => parsePredecessors("8FS", p.tasks)).toThrow();
    expect(() => parsePredecessors("1wat", p.tasks)).toThrow();
  });
  it.each([
    "duration",
    "lag",
    "cycle",
    "missing",
    "duplicate",
    "date",
    "self",
    "summary-link",
  ] as const)("rejects %s", (kind) => {
    const p = plan();
    switch (kind) {
      case "duration":
        p.tasks[0].duration = NaN;
        break;
      case "lag":
        p.tasks[1].predecessors[0].lag = 0.00001;
        break;
      case "cycle":
        p.tasks[0].predecessors = [{ taskId: id(2), type: "FS", lag: 0 }];
        break;
      case "missing":
        p.tasks[1].predecessors[0].taskId = id(500);
        break;
      case "duplicate":
        p.tasks[1].id = id(1);
        break;
      case "date":
        p.start = "2027-02-30";
        break;
      case "self":
        p.tasks[0].predecessors = [{ taskId: id(1), type: "SS", lag: 0 }];
        break;
      case "summary-link":
        p.tasks.push(task(3, { parentId: id(1) }));
    }
    expect(() => schedulePlan(p)).toThrow();
  });
});
describe("manual anchors and WBS", () => {
  const manual = () =>
    task(1, {
      mode: "manual",
      duration: 2,
      manualStart: "2027-01-07T08:00",
      manualFinish: "2027-01-08T17:00",
    });
  it("preserves fixed dates and schedules successors around them", () => {
    const p = plan();
    p.tasks[0] = manual();
    const s = schedulePlan(p);
    expect(s.tasks[0].startDate).toBe("2027-01-07T08:00");
    expect(s.tasks[1].startDate).toBe("2027-01-11T08:00");
    expect(s.cpmAvailable).toBe(true);
    expect(s.tasks[0].float).toBeNull();
  });
  it("preserves conflicting manual dates and disables CPM", () => {
    const p = plan();
    p.tasks[1] = {
      ...manual(),
      id: id(2),
      predecessors: [{ taskId: id(1), type: "FS", lag: 4 }],
    };
    const s = schedulePlan(p);
    expect(s.tasks[1].startDate).toBe("2027-01-07T08:00");
    expect(s.warnings.some((w) => w.code === "dependency")).toBe(true);
    expect(s.cpmAvailable).toBe(false);
    expect(s.tasks.every((t) => t.float === null)).toBe(true);
  });
  it("warns about preserved nonworking boundaries and pre-project dates", () => {
    const p = plan();
    p.tasks = [
      {
        ...manual(),
        manualStart: "2027-01-02T08:00",
        manualFinish: "2027-01-03T17:00",
      },
    ];
    const s = schedulePlan(p);
    expect(s.tasks[0].startDate).toBe("2027-01-02T08:00");
    expect(s.warnings.map((w) => w.code)).toEqual([
      "calendar",
      "project-start",
    ]);
  });
  it("uses manual successor anchors as latest-finish bounds", () => {
    const p = plan();
    p.tasks[1] = {
      ...manual(),
      id: id(2),
      predecessors: [{ taskId: id(1), type: "FS", lag: 0 }],
    };
    expect(schedulePlan(p).tasks[0].float).toBe(0);
  });
  it("rolls nested summary dates up without summing parallel durations", () => {
    const p = plan("SS");
    p.tasks.push(task(3, { order: 0 }), task(4, { parentId: id(3) }));
    p.tasks[0].parentId = id(4);
    p.tasks[1].parentId = id(4);
    const s = schedulePlan(p);
    expect(s.tasks.map((t) => t.wbs)).toEqual(["1", "1.1", "1.1.1", "1.1.2"]);
    expect(s.tasks[0].duration).toBe(3);
    expect(s.tasks[0].summary).toBe(true);
    expect(descendants(p.tasks, id(3)).size).toBe(4);
  });
  it("rejects hierarchy cycles and cross-project parents", () => {
    const p = plan();
    p.tasks[0].parentId = id(2);
    p.tasks[1].parentId = id(1);
    expect(() => validatePlan(p)).toThrow(/Hierarchy cycle/);
    p.tasks[1].parentId = id(500);
    expect(() => validatePlan(p)).toThrow(/outside this project/);
  });
  it("does not mutate a valid plan after a failed edit", () => {
    const p = plan(),
      before = JSON.stringify(p);
    expect(() =>
      schedulePlan({ ...p, tasks: [...p.tasks, task(3, { duration: -1 })] }),
    ).toThrow();
    expect(JSON.stringify(p)).toBe(before);
  });
  it("schedules 200 linked tasks with nested summaries", () => {
    const p = plan();
    p.tasks = [
      task(900),
      ...Array.from({ length: 200 }, (_, i) =>
        task(i + 1, {
          parentId: id(900),
          predecessors: i ? [{ taskId: id(i), type: "FS", lag: 0 }] : [],
        }),
      ),
    ];
    const start = performance.now();
    const s = schedulePlan(p);
    expect(s.tasks).toHaveLength(201);
    expect(s.duration).toBe(200);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(outline(p.tasks)[200].row).toBe(201);
  });
});
describe("versioned imports", () => {
  it("restores matching IDs while retaining additional tasks", () => {
    const p = plan(),
      imported = structuredClone(p);
    imported.tasks = [{ ...p.tasks[0], duration: 8 }];
    expect(
      importSchedule(imported, p, false, () => id(500)).tasks,
    ).toHaveLength(2);
  });
  it("rejects unknown versions and missing IDs", () => {
    expect(() =>
      importSchedule({ ...plan(), version: 9 }, plan(), false, () => id(500)),
    ).toThrow();
    const p = plan();
    p.tasks[0].id = id(500);
    p.tasks[1].predecessors[0].taskId = id(500);
    expect(() => importSchedule(p, plan(), false, () => id(501))).toThrow(
      /no longer exist/,
    );
  });
  it("creates template tasks with completely remapped hierarchy and dependencies", () => {
    const source = plan();
    source.tasks.push(task(3, { order: 0 }));
    source.tasks[0].parentId = id(3);
    source.tasks[1].parentId = id(3);
    let i = 100;
    const destination = { ...plan(), projectId: id(98), tasks: [] };
    const imported = importSchedule(source, destination, true, () => id(i++));
    expect(imported.projectId).toBe(id(98));
    expect(imported.tasks.every((t) => t.isNew)).toBe(true);
    const child = imported.tasks.find((t) => t.predecessors.length)!;
    expect(child.predecessors[0].taskId).toBe(imported.tasks[0].id);
    expect(child.parentId).toBe(imported.tasks[2].id);
  });
});

describe("outline editing", () => {
  it("appends consecutive indents without duplicate sibling positions", () => {
    const p = plan();
    p.tasks[1].predecessors = [];
    p.tasks.push(task(3), task(4));
    const nested = indentTask(indentTask(p, id(2)), id(3));
    expect(outline(nested.tasks).map((r) => r.task.id)).toEqual([
      id(1),
      id(2),
      id(3),
      id(4),
    ]);
    expect(nested.tasks.find((t) => t.id === id(2))!.order).toBeLessThan(
      nested.tasks.find((t) => t.id === id(3))!.order,
    );
    expect(
      outdentTask(nested, id(2)).tasks.find((t) => t.id === id(2))?.parentId,
    ).toBeNull();
  });
  it("moves whole sibling subtrees while retaining ID relationships", () => {
    const p = plan();
    p.tasks[1].predecessors = [];
    p.tasks.push(task(3, { parentId: id(1) }), task(4, { parentId: id(2) }));
    const moved = moveSibling(p, id(2), -1);
    expect(outline(moved.tasks).map((r) => r.task.id)).toEqual([
      id(2),
      id(4),
      id(1),
      id(3),
    ]);
    expect(moved.tasks.find((t) => t.id === id(3))?.parentId).toBe(id(1));
  });
  it("drags a task before or after any row, adopting the anchor's parent", () => {
    const p = plan();
    p.tasks[1].predecessors = [];
    p.tasks.push(task(3, { parentId: id(1) }), task(4, { parentId: id(1) }), task(5));
    const before = moveTask(p, id(5), { beforeId: id(4) });
    expect(outline(before.tasks).map((r) => r.task.id)).toEqual([
      id(1), id(3), id(5), id(4), id(2),
    ]);
    expect(before.tasks.find((t) => t.id === id(5))?.parentId).toBe(id(1));
    const siblings = before.tasks
      .filter((t) => t.parentId === id(1))
      .map((t) => t.order)
      .sort();
    expect(siblings).toEqual([0, 1, 2]);
    const out = moveTask(before, id(3), { afterId: id(2) });
    expect(outline(out.tasks).map((r) => r.task.id)).toEqual([
      id(1), id(5), id(4), id(2), id(3),
    ]);
    expect(out.tasks.find((t) => t.id === id(3))?.parentId).toBeNull();
  });
  it("moves summaries with their subtree and keeps predecessor IDs", () => {
    const p = plan();
    p.tasks.push(task(3, { parentId: id(4) }), task(4));
    const moved = moveTask(p, id(4), { beforeId: id(1) });
    expect(outline(moved.tasks).map((r) => r.task.id)).toEqual([
      id(4), id(3), id(1), id(2),
    ]);
    expect(moved.tasks.find((t) => t.id === id(2))?.predecessors[0].taskId).toBe(id(1));
    expect(() => moveTask(moved, id(4), { afterId: id(3) })).toThrow(/own subtree/);
  });
  it("refuses to turn a linked executable task into a summary", () => {
    expect(() => indentTask(plan(), id(2))).toThrow(/summary/);
  });
});

describe("fixed-duration calendar reconciliation", () => {
  it("derives manual working duration from fixed boundaries after holiday edits", () => {
    const p = plan();
    p.tasks = [
      task(1, {
        mode: "manual",
        duration: 3,
        manualStart: "2027-01-04T08:00",
        manualFinish: "2027-01-06T17:00",
      }),
    ];
    p.calendar.holidays = ["2027-01-05"];
    const scheduled = schedulePlan(p).tasks[0];
    expect(scheduled.duration).toBe(2);
    expect(scheduled.finishDate).toBe("2027-01-06T17:00");
  });
  it("preserves a nominal manual duration for a wholly nonworking fixed span", () => {
    const p = plan();
    p.tasks = [
      task(1, {
        mode: "manual",
        duration: 1,
        manualStart: "2027-01-09T08:00",
        manualFinish: "2027-01-10T17:00",
      }),
    ];
    const s = schedulePlan(p);
    expect(s.tasks[0].duration).toBe(1);
    expect(s.warnings[0].code).toBe("calendar");
  });
});
