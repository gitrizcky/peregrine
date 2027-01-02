import { isDeliveryWork, type Cycle, type Issue, type User, type WorkflowStatus } from "@peregrine/types";
import { priorityRank } from "./domain";

/** Calendar day (YYYY-MM-DD) in the viewer's own time zone. `toISOString` would still say yesterday at 06:00 in Jakarta. */
export function localDay(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const dayNumber = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`) / 86_400_000;
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
const addDays = (day: string, days: number) => new Date((dayNumber(day) + days) * 86_400_000).toISOString().slice(0, 10);

export function greeting(hour: number) {
  if (hour >= 4 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

export type Need = {
  issue: Issue;
  reason: string;
  overdue: boolean;
  /** The next column in the team's own workflow; absent when the task is already in the last one. */
  next?: WorkflowStatus;
};

const isOpen = (status?: WorkflowStatus) => Boolean(status) && status!.type !== "completed" && status!.type !== "cancelled";

/** The viewer's own work: what is overdue, due today, or important and not started, in that order. */
export function buildMyDay(input: { issues: Issue[]; statuses: WorkflowStatus[]; userId: string; today: string }) {
  const { issues, statuses, userId, today } = input;
  const statusById = new Map(statuses.map((status) => [status.id, status]));
  const mine = issues.filter(
    (issue) => issue.assigneeId === userId && issue.workType !== "epic" && isOpen(statusById.get(issue.statusId)),
  );

  const needs: (Need & { rank: number })[] = [];
  for (const issue of mine) {
    const status = statusById.get(issue.statusId)!;
    const late = issue.dueDate ? daysBetween(issue.dueDate, today) : null;
    let rank: number;
    let reason: string;
    if (late !== null && late > 0) {
      rank = 0;
      reason = `${late} ${late === 1 ? "day" : "days"} overdue`;
    } else if (late === 0) {
      rank = 1;
      reason = "Due today";
    } else if ((issue.priority === "Urgent" || issue.priority === "High") && status.type === "backlog") {
      rank = 2;
      reason = `${issue.priority} priority, not started`;
    } else continue;
    const next = statuses
      .filter(
        (candidate) =>
          candidate.teamId === issue.teamId &&
          candidate.workflowScope !== "epic" &&
          candidate.type !== "cancelled" &&
          candidate.position > status.position,
      )
      .sort((a, b) => a.position - b.position)[0];
    needs.push({ issue, reason, overdue: rank === 0, next, rank });
  }
  needs.sort(
    (a, b) =>
      a.rank - b.rank ||
      (a.issue.dueDate ?? "9999").localeCompare(b.issue.dueDate ?? "9999") ||
      priorityRank(a.issue.priority) - priorityRank(b.issue.priority),
  );

  // Monday to Sunday of the current week.
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(monday, index);
    return { day, due: mine.filter((issue) => issue.dueDate === day).length };
  });

  return { open: mine.length, needs: needs as Need[], week };
}

/** Where one team's work sits: open tasks per column, per person, and progress in the running sprint. */
export function buildTeamPulse(input: {
  teamId: string;
  issues: Issue[];
  statuses: WorkflowStatus[];
  users: User[];
  cycles: Cycle[];
  cycleIssues: { cycleId: string; issueId: string }[];
  today: string;
}) {
  const { teamId, today } = input;
  const statuses = input.statuses
    .filter((status) => status.teamId === teamId && status.workflowScope !== "epic" && status.type !== "cancelled")
    .sort((a, b) => a.position - b.position);
  const statusById = new Map(statuses.map((status) => [status.id, status]));
  const work = input.issues.filter((issue) => issue.teamId === teamId && isDeliveryWork(issue) && statusById.has(issue.statusId));
  const open = work.filter((issue) => isOpen(statusById.get(issue.statusId)));

  const columns = statuses
    .filter((status) => status.type !== "completed")
    .map((status) => ({ status, count: open.filter((issue) => issue.statusId === status.id).length }));
  const started = columns.filter((column) => column.status.type === "started" && column.count > 0);
  const busiest = started.length ? started.reduce((top, column) => (column.count > top.count ? column : top)) : null;

  const load = input.users
    .map((user) => ({ user, count: open.filter((issue) => issue.assigneeId === user.id).length }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.user.name.localeCompare(b.user.name));

  const cycle = input.cycles
    .filter((item) => item.teamId === teamId && item.startsAt.slice(0, 10) <= today && item.endsAt.slice(0, 10) >= today)
    .sort((a, b) => a.endsAt.localeCompare(b.endsAt))[0];
  let sprint: { cycle: Cycle; done: number; total: number; daysLeft: number } | null = null;
  if (cycle) {
    const ids = new Set(input.cycleIssues.filter((item) => item.cycleId === cycle.id).map((item) => item.issueId));
    const planned = work.filter((issue) => ids.has(issue.id));
    sprint = {
      cycle,
      total: planned.length,
      done: planned.filter((issue) => statusById.get(issue.statusId)?.type === "completed").length,
      daysLeft: daysBetween(today, cycle.endsAt),
    };
  }

  return {
    open: open.length,
    overdue: open.filter((issue) => issue.dueDate && issue.dueDate < today).length,
    unassigned: open.filter((issue) => !issue.assigneeId).length,
    columns,
    busiest,
    load,
    sprint,
  };
}
