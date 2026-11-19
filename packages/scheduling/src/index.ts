// Calendar arithmetic and dependency/CPM passes adapted from JadwalLab 75f8531.
// No UI, database, locale timezone, or environment dependencies belong here.
import {
  schedulePlanSchema,
  type SchedulePlan,
  type ScheduleTask,
  type ScheduledTask,
  type CalculatedSchedule,
  type ScheduleLink,
} from "@peregrine/types/scheduling";
export * from "@peregrine/types/scheduling";
export * from "./holidays";
export const MINUTES_PER_DAY = 480;
const DAY = 86400000;
export class ScheduleError extends Error {}
const dayNumber = (date: string) =>
  Date.parse(date.slice(0, 10) + "T00:00:00Z") / DAY;
const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export function isWorkingDate(date: string, holidays: string[]) {
  const day = new Date(date.slice(0, 10) + "T00:00:00Z").getUTCDay();
  return day !== 0 && day !== 6 && !holidays.includes(date.slice(0, 10));
}
export function workingCalendar(start: string, holidays: string[]) {
  let origin = dayNumber(start);
  const exceptions = new Set(holidays);
  const work = (day: number) => {
    const weekday = new Date(day * DAY).getUTCDay();
    return weekday !== 0 && weekday !== 6 && !exceptions.has(isoDay(day));
  };
  while (!work(origin)) origin++;
  const days = new Map<number, number>([[0, origin]]);
  const offsets = new Map<number, number>([[origin, 0]]);
  let firstDay = origin,
    lastDay = origin;
  let low = 0,
    high = 0;
  function dayAt(index: number) {
    if (Math.abs(index) > 10000)
      throw new ScheduleError("Schedule horizon exceeds 10,000 working days.");
    while (high < index) {
      let day = days.get(high)! + 1;
      while (!work(day)) day++;
      days.set(++high, day);
    }
    while (low > index) {
      let day = days.get(low)! - 1;
      while (!work(day)) day--;
      days.set(--low, day);
    }
    return days.get(index)!;
  }
  return {
    at(minute: number, finish = false) {
      const boundary = finish && minute !== 0 && minute % 480 === 0;
      const index = Math.floor(minute / 480) - (boundary ? 1 : 0);
      const offset = boundary ? 480 : ((minute % 480) + 480) % 480;
      const clock =
        480 + offset + (offset > 240 || (offset === 240 && !finish) ? 60 : 0);
      return `${isoDay(dayAt(index))}T${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`;
    },
    offset(value: string) {
      const target = dayNumber(value);
      if (Math.abs(target - origin) > 40000)
        throw new ScheduleError(
          "Schedule horizon exceeds 10,000 working days.",
        );
      while (lastDay < target) {
        offsets.set(
          lastDay + 1,
          offsets.get(lastDay)! + (work(lastDay) ? 480 : 0),
        );
        lastDay++;
      }
      while (firstDay > target) {
        offsets.set(
          firstDay - 1,
          offsets.get(firstDay)! - (work(firstDay - 1) ? 480 : 0),
        );
        firstDay--;
      }
      const minutes = offsets.get(target)!;
      const clock =
        Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16));
      return (
        minutes +
        (work(target)
          ? Math.min(240, Math.max(0, clock - 480)) +
            Math.min(240, Math.max(0, clock - 780))
          : 0)
      );
    },
  };
}
export function outline(tasks: ScheduleTask[]) {
  const byParent = new Map<string | null, ScheduleTask[]>();
  const ids = new Set(tasks.map((t) => t.id));
  for (const task of tasks) {
    const parent =
      task.parentId && ids.has(task.parentId) ? task.parentId : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), task]);
  }
  for (const siblings of byParent.values())
    siblings.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const rows: {
    task: ScheduleTask;
    wbs: string;
    depth: number;
    row: number;
    summary: boolean;
  }[] = [];
  function walk(parent: string | null, prefix: string, depth: number) {
    (byParent.get(parent) ?? []).forEach((task, i) => {
      const wbs = prefix ? `${prefix}.${i + 1}` : String(i + 1);
      rows.push({
        task,
        wbs,
        depth,
        row: rows.length + 1,
        summary: byParent.has(task.id),
      });
      walk(task.id, wbs, depth + 1);
    });
  }
  walk(null, "", 0);
  return rows;
}
export function validatePlan(input: SchedulePlan): SchedulePlan {
  const parsed = schedulePlanSchema.safeParse(input);
  if (!parsed.success)
    throw new ScheduleError(
      parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    );
  const plan = parsed.data,
    map = new Map(plan.tasks.map((t) => [t.id, t]));
  if (map.size !== plan.tasks.length)
    throw new ScheduleError("Task IDs must be unique.");
  const summaries = new Set(plan.tasks.map((t) => t.parentId).filter(Boolean));
  for (const task of plan.tasks) {
    const ancestors = new Set([task.id]);
    let parent = task.parentId;
    while (parent) {
      if (ancestors.has(parent))
        throw new ScheduleError(`Hierarchy cycle involving ${task.name}.`);
      ancestors.add(parent);
      const node = map.get(parent);
      if (!node)
        throw new ScheduleError(
          `Parent for ${task.name} is outside this project. Detach or move it explicitly.`,
        );
      parent = node.parentId;
    }
    if (!summaries.has(task.id) && task.mode === "manual") {
      if (
        !task.manualStart ||
        !task.manualFinish ||
        task.manualStart > task.manualFinish
      )
        throw new ScheduleError(
          `Enter valid fixed start and finish for ${task.name}.`,
        );
      if (task.duration === 0 && task.manualStart !== task.manualFinish)
        throw new ScheduleError(
          `A milestone must have the same start and finish: ${task.name}.`,
        );
    }
    const seen = new Set<string>();
    for (const link of task.predecessors) {
      if (!map.has(link.taskId))
        throw new ScheduleError(
          `Predecessor for ${task.name} is missing or belongs to another project.`,
        );
      if (summaries.has(task.id) || summaries.has(link.taskId))
        throw new ScheduleError(
          "Link executable tasks or milestones, rather than summary phases.",
        );
      if (seen.has(link.taskId))
        throw new ScheduleError(`Duplicate predecessor for ${task.name}.`);
      seen.add(link.taskId);
    }
  }
  const visited = new Set<string>(),
    visiting = new Set<string>();
  function visit(task: ScheduleTask) {
    if (visiting.has(task.id))
      throw new ScheduleError(`Dependency cycle involving ${task.name}.`);
    if (visited.has(task.id)) return;
    visiting.add(task.id);
    task.predecessors.forEach((d) => visit(map.get(d.taskId)!));
    visiting.delete(task.id);
    visited.add(task.id);
  }
  plan.tasks.forEach(visit);
  return plan;
}
export function schedulePlan(input: SchedulePlan): CalculatedSchedule {
  const plan = validatePlan(input);
  if (!plan.start)
    throw new ScheduleError(
      "Choose a project start date before calculating the schedule.",
    );
  const calendar = workingCalendar(plan.start, plan.calendar.holidays);
  const rows = outline(plan.tasks),
    leaves = rows.filter((r) => !r.summary),
    map = new Map(leaves.map((r) => [r.task.id, r.task]));
  const ordered: ScheduleTask[] = [],
    visited = new Set<string>();
  function visit(task: ScheduleTask) {
    if (visited.has(task.id)) return;
    visited.add(task.id);
    task.predecessors.forEach((d) => visit(map.get(d.taskId)!));
    ordered.push(task);
  }
  leaves.forEach((r) => visit(r.task));
  const result = new Map<string, ScheduledTask>(),
    warnings: CalculatedSchedule["warnings"] = [];
  function constraint(
    link: ScheduleLink,
    predecessor: ScheduledTask,
    duration: number,
  ) {
    const anchor =
      link.type === "FS" || link.type === "FF"
        ? predecessor.finishMinute
        : predecessor.startMinute;
    return (
      anchor +
      Math.round(link.lag * 480) -
      (link.type === "FF" || link.type === "SF" ? duration : 0)
    );
  }
  for (const task of ordered) {
    const manual = task.mode === "manual";
    let start = manual ? calendar.offset(task.manualStart!) : 0;
    const duration = manual
      ? calendar.offset(task.manualFinish!) - start
      : Math.round(task.duration * 480);
    for (const link of task.predecessors) {
      const required = constraint(link, result.get(link.taskId)!, duration);
      if (!manual) start = Math.max(start, required);
      else if (start < required)
        warnings.push({
          taskId: task.id,
          code: "dependency",
          message: `${task.name}: fixed dates conflict with ${map.get(link.taskId)!.name} (${link.type}). Change dates or dependency.`,
        });
    }
    if (manual && duration > 3650 * 480)
      throw new ScheduleError(
        `Fixed duration exceeds 3,650 working days: ${task.name}.`,
      );
    const finish = start + duration;
    if (Math.abs(start) > 10000 * 480 || Math.abs(finish) > 10000 * 480)
      throw new ScheduleError("Schedule horizon exceeds 10,000 working days.");
    if (manual) {
      if (
        !isWorkingDate(task.manualStart!, plan.calendar.holidays) ||
        !isWorkingDate(task.manualFinish!, plan.calendar.holidays)
      )
        warnings.push({
          taskId: task.id,
          code: "calendar",
          message: `${task.name}: fixed dates include a nonworking boundary; dates are preserved.`,
        });
      if (task.manualStart!.slice(0, 10) < plan.start)
        warnings.push({
          taskId: task.id,
          code: "project-start",
          message: `${task.name}: fixed start precedes the project start.`,
        });
    }
    const row = rows.find((r) => r.task.id === task.id)!;
    result.set(task.id, {
      ...task,
      duration: manual && duration > 0 ? duration / 480 : task.duration,
      startMinute: start,
      finishMinute: finish,
      startDate: manual
        ? task.manualStart!
        : calendar.at(start, task.duration === 0),
      finishDate: manual ? task.manualFinish! : calendar.at(finish, true),
      summary: false,
      wbs: row.wbs,
      depth: row.depth,
      row: row.row,
      float: null,
      critical: false,
    });
  }
  const finish = Math.max(
    0,
    ...[...result.values()].map((t) => t.finishMinute),
  );
  const cpmAvailable = !warnings.some((w) => w.code === "dependency");
  if (cpmAvailable) {
    const latest = new Map(
      ordered.map((t) => [
        t.id,
        t.mode === "manual"
          ? result.get(t.id)!.startMinute
          : finish - Math.round(t.duration * 480),
      ]),
    );
    for (const task of [...ordered].reverse()) {
      const current = result.get(task.id)!;
      for (const link of task.predecessors) {
        const predecessor = result.get(link.taskId)!;
        const weight =
          constraint(
            link,
            predecessor,
            current.finishMinute - current.startMinute,
          ) - predecessor.startMinute;
        latest.set(
          link.taskId,
          Math.min(latest.get(link.taskId)!, latest.get(task.id)! - weight),
        );
      }
      if (task.mode === "auto") {
        current.float = Math.max(
          0,
          (latest.get(task.id)! - current.startMinute) / 480,
        );
        current.critical = current.float < 1 / 480;
      }
    }
  }
  for (const row of [...rows].reverse().filter((r) => r.summary)) {
    const children = plan.tasks
      .filter((t) => t.parentId === row.task.id)
      .map((t) => result.get(t.id)!);
    const first = children.reduce((a, b) =>
        a.startDate < b.startDate ? a : b,
      ),
      last = children.reduce((a, b) => (a.finishDate > b.finishDate ? a : b));
    result.set(row.task.id, {
      ...row.task,
      duration: (last.finishMinute - first.startMinute) / 480,
      startMinute: first.startMinute,
      finishMinute: last.finishMinute,
      startDate: first.startDate,
      finishDate: last.finishDate,
      summary: true,
      wbs: row.wbs,
      depth: row.depth,
      row: row.row,
      float: null,
      critical: children.some((t) => t.critical),
    });
  }
  return {
    tasks: rows.map((r) => result.get(r.task.id)!),
    finishDate: leaves.length
      ? [...result.values()].reduce(
          (date, t) => (t.finishDate > date ? t.finishDate : date),
          "",
        )
      : null,
    duration: finish / 480,
    warnings,
    cpmAvailable,
  };
}
export function parsePredecessors(
  value: string,
  tasks: Pick<ScheduleTask, "id">[],
): ScheduleLink[] {
  if (!value.trim()) return [];
  return value.split(",").map((token) => {
    const match = token
      .trim()
      .toUpperCase()
      .match(/^(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\d+(?:\.\d+)?[DH]?)?$/);
    if (!match)
      throw new ScheduleError("Use predecessors such as 2FS+1d, 3SS-4h.");
    const task = tasks[Number(match[1]) - 1];
    if (!task) throw new ScheduleError(`Task row ${match[1]} does not exist.`);
    const lag = match[3] ?? "0";
    return {
      taskId: task.id,
      type: (match[2] ?? "FS") as ScheduleLink["type"],
      lag: parseFloat(lag) / (lag.endsWith("H") ? 8 : 1),
    };
  });
}
export function formatPredecessors(
  task: Pick<ScheduleTask, "predecessors">,
  tasks: Pick<ScheduleTask, "id">[],
) {
  return task.predecessors
    .map(
      (d) =>
        `${tasks.findIndex((t) => t.id === d.taskId) + 1}${d.type}${d.lag ? `${d.lag > 0 ? "+" : ""}${d.lag}d` : ""}`,
    )
    .join(", ");
}
export function descendants(tasks: ScheduleTask[], id: string): Set<string> {
  const ids = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of tasks)
      if (t.parentId && ids.has(t.parentId) && !ids.has(t.id)) {
        ids.add(t.id);
        changed = true;
      }
  }
  return ids;
}
export function importSchedule(
  input: unknown,
  current: SchedulePlan,
  template: boolean,
  newId: () => string,
): SchedulePlan {
  const imported = validatePlan(schedulePlanSchema.parse(input));
  if (!template && imported.projectId !== current.projectId)
    throw new ScheduleError(
      "This file belongs to another project. Import it as a template.",
    );
  const existing = new Map(current.tasks.map((t) => [t.id, t]));
  if (!template && imported.tasks.some((t) => !existing.has(t.id)))
    throw new ScheduleError(
      "Some task IDs no longer exist. Import as a template to create new tasks.",
    );
  const ids = new Map(
    imported.tasks.map((t) => [t.id, template ? newId() : t.id]),
  );
  const appendedOrder = new Map(
    outline(imported.tasks).map((r, i) => [
      r.task.id,
      Math.max(-1, ...current.tasks.map((t) => t.order)) + 1 + i,
    ]),
  );
  const tasks = imported.tasks.map((t) => ({
    ...t,
    id: ids.get(t.id)!,
    isNew: template || existing.get(t.id)!.isNew,
    parentId: t.parentId ? ids.get(t.parentId)! : null,
    order: template ? appendedOrder.get(t.id)! : t.order,
    predecessors: t.predecessors.map((d) => ({
      ...d,
      taskId: ids.get(d.taskId)!,
    })),
  }));
  const plan = template
    ? { ...current, tasks: [...current.tasks, ...tasks] }
    : {
        ...imported,
        tasks: [...current.tasks.filter((t) => !ids.has(t.id)), ...tasks],
      };
  validatePlan(plan);
  if (plan.start) schedulePlan(plan);
  return plan;
}

/** Indent under the preceding sibling, after its existing children. */
export function indentTask(plan: SchedulePlan, id: string): SchedulePlan {
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) throw new ScheduleError("Task no longer exists.");
  const siblings = outline(plan.tasks)
    .map((r) => r.task)
    .filter((t) => t.parentId === task.parentId);
  const index = siblings.findIndex((t) => t.id === id);
  if (index < 1) return plan;
  const parentId = siblings[index - 1].id;
  const order =
    Math.max(
      -1,
      ...plan.tasks.filter((t) => t.parentId === parentId).map((t) => t.order),
    ) + 1;
  return validatePlan({
    ...plan,
    tasks: plan.tasks.map((t) => (t.id === id ? { ...t, parentId, order } : t)),
  });
}
export function outdentTask(plan: SchedulePlan, id: string): SchedulePlan {
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) throw new ScheduleError("Task no longer exists.");
  if (!task.parentId) return plan;
  const parent = plan.tasks.find((t) => t.id === task.parentId);
  return validatePlan({
    ...plan,
    tasks: plan.tasks.map((t) =>
      t.id === id
        ? {
            ...t,
            parentId: parent?.parentId ?? null,
            order: Math.max(...plan.tasks.map((t) => t.order)) + 1,
          }
        : t,
    ),
  });
}
export function moveSibling(
  plan: SchedulePlan,
  id: string,
  direction: -1 | 1,
): SchedulePlan {
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) throw new ScheduleError("Task no longer exists.");
  const siblings = outline(plan.tasks)
    .map((r) => r.task)
    .filter((t) => t.parentId === task.parentId);
  const index = siblings.findIndex((t) => t.id === id),
    other = index + direction;
  if (!siblings[other]) return plan;
  [siblings[index], siblings[other]] = [siblings[other], siblings[index]];
  return validatePlan({
    ...plan,
    tasks: plan.tasks.map((t) => {
      const order = siblings.findIndex((s) => s.id === t.id);
      return order < 0 ? t : { ...t, order };
    }),
  });
}
/**
 * Move a task (with its subtree) next to an anchor row, adopting the anchor's parent.
 * Sibling order is renumbered in both the old and new parent. Dates are untouched.
 */
export function moveTask(
  plan: SchedulePlan,
  id: string,
  anchor: { beforeId: string } | { afterId: string },
): SchedulePlan {
  const task = plan.tasks.find((t) => t.id === id);
  const anchorId = "beforeId" in anchor ? anchor.beforeId : anchor.afterId;
  const target = plan.tasks.find((t) => t.id === anchorId);
  if (!task || !target) throw new ScheduleError("Task no longer exists.");
  if (anchorId === id) return plan;
  if (descendants(plan.tasks, id).has(anchorId))
    throw new ScheduleError("A task cannot be moved inside its own subtree.");
  const parentId = target.parentId;
  const ordered = outline(plan.tasks).map((r) => r.task);
  const siblings = ordered.filter((t) => t.parentId === parentId && t.id !== id);
  const index = siblings.findIndex((t) => t.id === anchorId);
  siblings.splice("beforeId" in anchor ? index : index + 1, 0, task);
  const orders = new Map(siblings.map((t, i) => [t.id, i]));
  if (task.parentId !== parentId)
    ordered
      .filter((t) => t.parentId === task.parentId && t.id !== id)
      .forEach((t, i) => orders.set(t.id, i));
  return validatePlan({
    ...plan,
    tasks: plan.tasks.map((t) => {
      const order = orders.get(t.id);
      if (t.id === id) return { ...t, parentId, order: order! };
      return order === undefined || order === t.order ? t : { ...t, order };
    }),
  });
}
