import type { Issue, Project, WorkflowStatus } from "@peregrine/types";
import { describe, expect, it } from "vitest";
import {
  filterIssues,
  nextIssueIdentifier,
  parseFilters,
  projectProgress,
  serializeFilters,
} from "./domain";

const statuses: WorkflowStatus[] = [
  { id: "todo", teamId: "team", name: "Todo", color: "#888", type: "backlog", position: 0 },
  { id: "done", teamId: "team", name: "Done", color: "#0f0", type: "completed", position: 1 },
];

const issues: Issue[] = [
  {
    id: "1",
    teamId: "team",
    projectId: "project",
    identifier: "ENG-1",
    title: "Build search",
    description: "Postgres search",
    statusId: "todo",
    priority: "High",
    assigneeId: "user",
    assigneeIds: ["user"],
    parentId: null,
    dueDate: null,
    labelIds: ["label"],
    createdBy: "user",
    createdAt: "2026-05-10T00:00:00.000Z",
  },
  {
    id: "2",
    teamId: "team",
    projectId: "project",
    identifier: "ENG-2",
    title: "Ship project",
    description: "Complete it",
    statusId: "done",
    priority: "Low",
    assigneeId: null,
    assigneeIds: [],
    parentId: null,
    dueDate: null,
    labelIds: [],
    createdBy: "user",
    createdAt: "2026-05-10T00:00:00.000Z",
  },
];

describe("domain helpers", () => {
  it("generates the next immutable task identifier", () => {
    expect(nextIssueIdentifier("ENG", issues)).toBe("ENG-3");
  });

  it("round-trips filter query params", () => {
    const serialized = serializeFilters({ status: ["todo"], q: ["search"], priority: ["High"] });
    expect(parseFilters(new URLSearchParams(serialized))).toEqual({
      status: ["todo"],
      q: ["search"],
      priority: ["High"],
    });
  });

  it("filters tasks by query and status", () => {
    expect(filterIssues(issues, { q: ["postgres"], status: ["todo"] }, statuses)).toHaveLength(1);
  });

  it("matches the visible text of an HTML description, not its markup", () => {
    const rich: Issue[] = [
      { ...issues[0], description: '<p>Deploy <strong>payments</strong></p><ul data-type="taskList"><li><p>R&amp;D review</p></li></ul>' },
    ];
    expect(filterIssues(rich, { q: ["payments"] }, statuses)).toHaveLength(1);
    expect(filterIssues(rich, { q: ["deploy payments"] }, statuses)).toHaveLength(1);
    expect(filterIssues(rich, { q: ["r&d"] }, statuses)).toHaveLength(1);
    // Tag names, attribute names and entity names are not searchable text.
    for (const q of ["strong", "<p>", "tasklist", "data-type", "amp"]) {
      expect(filterIssues(rich, { q: [q] }, statuses), q).toHaveLength(0);
    }
  });

  it("computes project progress from completed status type", () => {
    const project: Project = {
      id: "project",
      teamId: "team",
      name: "Project",
      description: "",
      status: "In Progress",
      leadId: "user",
      targetDate: "2026-05-20",
    };

    expect(projectProgress(project, issues, statuses)).toBe(50);
  });
});
