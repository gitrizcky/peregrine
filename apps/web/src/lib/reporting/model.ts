import { isDeliveryWork, type WorkType } from "@peregrine/types";
export type Filters = {
  team?: string;
  project?: string;
  cycle?: string;
  assignee?: string;
};
export type TaskSnapshot = {
  workType?: WorkType | null;
  storyPoints?: number | null;
  storyPointAllocations?: Record<string, number>;
  completionStoryPoints?: number | null;
  completionPointAllocations?: Record<string, number> | null;
  id: string;
  identifier: string;
  title: string;
  teamId: string;
  projectId: string | null;
  parentId: string | null;
  statusId: string;
  statusType: string;
  priority: string;
  assigneeIds: string[];
  cycleIds: string[];
  plannedStart: string | null;
  dueDate: string | null;
  createdAt: string;
  deleted: boolean;
  firstStartedAt: string | null;
  currentStartedAt: string | null;
  completedAt: string | null;
  completionCycleIds: string[];
  unknownStart: boolean;
};
export type HistoryEvent = {
  id: number;
  occurredAt: string;
  data: TaskSnapshot;
  kind: string;
};
export type Cohort = {
  key: string;
  label: string;
  tasks: TaskSnapshot[];
  value?: number | null;
  detail?: string;
};
export function matches(task: TaskSnapshot, f: Filters) {
  return (
    !task.deleted &&
    isDeliveryWork(task) &&
    (!f.team || task.teamId === f.team) &&
    (!f.project || task.projectId === f.project) &&
    (!f.cycle || task.cycleIds.includes(f.cycle)) &&
    (!f.assignee ||
      (f.assignee === "unassigned"
        ? !task.assigneeIds.length
        : task.assigneeIds.includes(f.assignee)))
  );
}
export function dayInZone(value: Date | string, zone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key)!.value)
    .join("-");
}
export function addDays(date: string, n: number) {
  return new Date(Date.parse(date + "T12:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function dateValid(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}
// Convert a calendar boundary in an IANA zone, including zones with DST.
export function midnight(date: string, zone: string) {
  let value = Date.parse(date + "T00:00:00Z");
  const target = value;
  for (let n = 0; n < 4; n++) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(value);
    const get = (key: string) => parts.find((p) => p.type === key)!.value;
    const local = Date.parse(
      `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}Z`,
    );
    const delta = target - local;
    value += delta;
    if (!delta) break;
  }
  return new Date(value).toISOString();
}
export function at(events: HistoryEvent[], cutoff: string, inclusive = true) {
  const result = new Map<string, TaskSnapshot>();
  for (const event of events)
    if (inclusive ? event.occurredAt <= cutoff : event.occurredAt < cutoff)
      result.set(event.data.id, event.data);
  return [...result.values()];
}
export function percentile(values: number[], p: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  return (
    sorted[Math.floor(index)] +
    (sorted[Math.ceil(index)] - sorted[Math.floor(index)]) * (index % 1)
  );
}
export function durationDays(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86400000;
}
export const unfinished = (t: TaskSnapshot) =>
  !["completed", "cancelled"].includes(t.statusType);
export function completedDuring(
  tasks: TaskSnapshot[],
  start: string,
  end: string,
) {
  return tasks.filter(
    (t) =>
      !t.deleted &&
      t.statusType === "completed" &&
      t.completedAt &&
      Date.parse(t.completedAt) >= Date.parse(start) &&
      Date.parse(t.completedAt) < Date.parse(end),
  );
}
export function cycleMetrics(
  events: HistoryEvent[],
  cycleId: string,
  start: string,
  end: string,
  f: Filters,
) {
  const filter = { ...f, cycle: undefined };
  const linked = (task: TaskSnapshot) =>
    matches(task, filter) && task.cycleIds.includes(cycleId);
  const initial = at(events, start, false).filter(
    (t) => linked(t) && unfinished(t),
  );
  const cutoff = at(events, end, false);
  const final = cutoff.filter(linked);
  const initialIds = new Set(initial.map((t) => t.id));
  const added = new Map<string, TaskSnapshot>();
  const removed = new Map<string, TaskSnapshot>();
  const state = new Map(at(events, start, false).map((t) => [t.id, t]));
  for (const event of events) {
    if (event.occurredAt < start || event.occurredAt >= end) continue;
    const task = event.data,
      previous = state.get(task.id);
    if (linked(task) && !previous?.cycleIds.includes(cycleId))
      added.set(task.id, task);
    if (
      previous &&
      linked(previous) &&
      (!task.cycleIds.includes(cycleId) || task.deleted)
    )
      removed.set(task.id, previous);
    state.set(task.id, task);
  }
  const completed = completedDuring(
    cutoff.filter((t) => matches(t, filter)),
    start,
    end,
  ).filter((t) => t.completionCycleIds.includes(cycleId));
  return {
    initial,
    added: [...added.values()],
    removed: [...removed.values()],
    completed,
    committedCompleted: completed.filter((t) => initialIds.has(t.id)),
    addedCompleted: completed.filter((t) => !initialIds.has(t.id)),
    cancelled: final.filter((t) => t.statusType === "cancelled"),
    remaining: final.filter(unfinished),
    scope: final,
  };
}
