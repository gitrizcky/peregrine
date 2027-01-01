import type { Cycle, Issue, User, WorkflowStatus } from "@peregrine/types";
import { describe, expect, it } from "vitest";
import { buildMyDay, buildTeamPulse, greeting, localDay } from "./today";

const status = (id: string, type: WorkflowStatus["type"], position: number): WorkflowStatus => ({ id, teamId: "t", name: id, color: "#000", type, position });
const statuses = [status("todo", "backlog", 0), status("doing", "started", 1), status("review", "started", 2), status("done", "completed", 3), status("dropped", "cancelled", 4)];
const issue = (id: string, patch: Partial<Issue> = {}): Issue => ({
  id, teamId: "t", projectId: null, identifier: id, title: id, description: "", statusId: "todo", priority: "Medium", assigneeId: "me",
  assigneeIds: [], parentId: null, dueDate: null, labelIds: [], createdBy: "me", createdAt: "2027-01-01T00:00:00Z", ...patch,
});
const today = "2027-01-06"; // a Wednesday

describe("localDay and greeting", () => {
  it("uses the viewer's calendar day, not UTC", () => {
    expect(localDay(new Date(2027, 0, 6, 0, 30))).toBe("2027-01-06");
    expect(localDay(new Date(2027, 0, 6, 23, 30))).toBe("2027-01-06");
  });
  it("greets by time of day", () => {
    expect([3, 4, 11, 12, 17, 18].map(greeting)).toEqual(["Good evening", "Good morning", "Good morning", "Good afternoon", "Good afternoon", "Good evening"]);
  });
});

describe("buildMyDay", () => {
  it("orders overdue, due today, then important unstarted work, and skips the rest", () => {
    const { needs, open } = buildMyDay({
      today, statuses, userId: "me",
      issues: [
        issue("urgent", { priority: "Urgent" }),
        issue("today", { dueDate: today, statusId: "review" }),
        issue("late", { dueDate: "2027-01-05" }),
        issue("later", { dueDate: "2027-01-03" }),
        issue("calm"),
        issue("urgent-started", { priority: "Urgent", statusId: "doing" }),
        issue("finished", { dueDate: "2027-01-01", statusId: "done" }),
        issue("dropped", { dueDate: "2027-01-01", statusId: "dropped" }),
        issue("theirs", { dueDate: "2027-01-01", assigneeId: "you" }),
        issue("epic", { dueDate: "2027-01-01", workType: "epic" }),
      ],
    });
    expect(needs.map((need) => [need.issue.id, need.reason])).toEqual([
      ["later", "3 days overdue"], ["late", "1 day overdue"], ["today", "Due today"], ["urgent", "Urgent priority, not started"],
    ]);
    expect(needs.map((need) => need.next?.id)).toEqual(["doing", "doing", "done", "doing"]);
    expect(open).toBe(6);
  });

  it("counts this week's due tasks from Monday to Sunday", () => {
    const { week } = buildMyDay({
      today, statuses, userId: "me",
      issues: [issue("a", { dueDate: "2027-01-04" }), issue("b", { dueDate: "2027-01-10" }), issue("c", { dueDate: "2027-01-11" })],
    });
    expect(week.map((entry) => entry.day)).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"]);
    expect(week.map((entry) => entry.due)).toEqual([1, 0, 0, 0, 0, 0, 1]);
  });
});

describe("buildTeamPulse", () => {
  const users = [{ id: "me", name: "Maya" }, { id: "you", name: "Budi" }, { id: "idle", name: "Sari" }] as User[];
  const cycle: Cycle = { id: "c", teamId: "t", name: "Sprint 1", startsAt: "2027-01-01", endsAt: "2027-01-08" };
  const issues = [
    issue("a", { statusId: "review", dueDate: "2027-01-01" }), issue("b", { statusId: "review", assigneeId: "you" }),
    issue("c", { statusId: "doing", assigneeId: null }), issue("d", { statusId: "done" }), issue("e", { assigneeId: "you" }), issue("other", { teamId: "x" }),
  ];
  const base = { teamId: "t", issues, statuses, users, today, cycleIssues: ["a", "d", "other"].map((issueId) => ({ cycleId: "c", issueId })) };

  it("summarises columns, load and the running sprint", () => {
    const pulse = buildTeamPulse({ ...base, cycles: [cycle] });
    expect(pulse.columns.map((column) => [column.status.id, column.count])).toEqual([["todo", 1], ["doing", 1], ["review", 2]]);
    expect(pulse.busiest?.status.id).toBe("review");
    expect(pulse.load.map((entry) => [entry.user.name, entry.count])).toEqual([["Budi", 2], ["Maya", 1]]);
    expect(pulse).toMatchObject({ open: 4, overdue: 1, unassigned: 1, sprint: { done: 1, total: 2, daysLeft: 2 } });
  });

  it("has no sprint outside its dates and no busiest column when nothing has started", () => {
    const pulse = buildTeamPulse({ ...base, issues: [issue("z")], cycles: [{ ...cycle, endsAt: "2027-01-05" }] });
    expect(pulse.sprint).toBeNull();
    expect(pulse.busiest).toBeNull();
  });
});
