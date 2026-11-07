import { isDeliveryWork } from "@peregrine/types";
import { cachedPlainText } from "@/lib/rich-text/plain-text";
import type {
  Comment,
  Issue,
  IssueFilters,
  IssuePriority,
  Project,
  User,
  WorkflowStatus,
} from "@peregrine/types";

const priorityOrder: Record<IssuePriority, number> = {
  Urgent: 0,
  High: 1,
  Medium: 2,
  Low: 3,
  "No Priority": 4,
};

export function priorityRank(priority: IssuePriority) {
  return priorityOrder[priority];
}

export function sortIssues(issues: Issue[], statuses: WorkflowStatus[]) {
  const statusPosition = new Map(statuses.map((status) => [status.id, status.position]));

  return [...issues].sort((a, b) => {
    const statusDelta =
      (statusPosition.get(a.statusId) ?? 0) - (statusPosition.get(b.statusId) ?? 0);

    if (statusDelta !== 0) {
      return statusDelta;
    }

    const priorityDelta = priorityRank(a.priority) - priorityRank(b.priority);

    if (priorityDelta !== 0) {
      return priorityDelta;
    }

    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export function filterIssues(
  issues: Issue[],
  filters: IssueFilters,
  statuses: WorkflowStatus[],
  hierarchyItems: Issue[] = issues,
) {
  const statusById = new Map(statuses.map((status) => [status.id, status]));
  const query = filters.q?.[0]?.trim().toLowerCase();

  return issues.filter((issue) => {
    if (filters.workType?.length && !filters.workType.includes(issue.workType ?? (issue.parentId ? "subtask" : "task"))) return false;
    if (filters.epic?.length && !filters.epic.includes(issue.workType === "subtask" ? hierarchyItems.find(i => i.id === issue.parentId)?.parentId ?? "none" : issue.parentId ?? "none")) return false;
    if (filters.status?.length && !filters.status.includes(issue.statusId)) {
      return false;
    }

    if (filters.assignee?.length && !filters.assignee.includes(issue.assigneeId ?? "unassigned")) {
      return false;
    }

    if (filters.priority?.length && !filters.priority.includes(issue.priority)) {
      return false;
    }

    if (filters.project?.length && !filters.project.includes(issue.projectId ?? "none")) {
      return false;
    }

    if (filters.label?.length && !filters.label.some((labelId) => issue.labelIds.includes(labelId))) {
      return false;
    }

    if (filters.due?.includes("overdue") && (!issue.dueDate || issue.dueDate >= todayIso())) {
      return false;
    }

    if (filters.due?.includes("none") && issue.dueDate) {
      return false;
    }

    if (query) {
      const status = statusById.get(issue.statusId)?.name ?? "";
      // Match on the visible text, not the stored HTML markup (so "strong" or "p" do not match tags).
      const haystack = `${issue.identifier} ${issue.title} ${cachedPlainText(issue.description)} ${status}`.toLowerCase();

      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

export function parseFilters(params: URLSearchParams): IssueFilters {
  const filters: IssueFilters = {};

  for (const [key, value] of params.entries()) {
    const values = value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (!values.length) {
      continue;
    }

    if (key === "priority") {
      filters.priority = values as IssuePriority[];
    } else if (["status", "assignee", "label", "project", "due", "q", "workType", "epic"].includes(key)) {
      filters[key as keyof IssueFilters] = values as never;
    }
  }

  return filters;
}

export function serializeFilters(filters: IssueFilters) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (Array.isArray(value) && value.length) {
      params.set(key, value.join(","));
    }
  });

  return params.toString();
}

export function projectProgress(
  project: Project,
  issues: Issue[],
  statuses: WorkflowStatus[],
) {
  const projectIssues = issues.filter((issue) => issue.projectId === project.id && isDeliveryWork(issue));

  if (!projectIssues.length) {
    return 0;
  }

  const completedStatusIds = new Set(
    statuses.filter((status) => status.type === "completed").map((status) => status.id),
  );
  const completed = projectIssues.filter((issue) => completedStatusIds.has(issue.statusId));

  return Math.round((completed.length / projectIssues.length) * 100);
}

export function nextIssueIdentifier(teamIdentifier: string, issues: Issue[]) {
  const nextNumber =
    Math.max(
      0,
      ...issues
        .filter((issue) => issue.identifier.startsWith(`${teamIdentifier}-`))
        .map((issue) => Number(issue.identifier.split("-").at(-1)))
        .filter((value) => Number.isFinite(value)),
    ) + 1;

  return `${teamIdentifier}-${nextNumber}`;
}

export function userInitials(user?: User | null) {
  if (!user) {
    return "UA";
  }

  return user.avatarUrl ?? user.name.split(" ").map((part) => part[0]).join("").slice(0, 2);
}

export function relativeDate(value: string | null) {
  if (!value) {
    return "No date";
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function groupCommentsByIssue(comments: Comment[]) {
  return comments.reduce<Record<string, Comment[]>>((acc, comment) => {
    acc[comment.issueId] = [...(acc[comment.issueId] ?? []), comment];
    return acc;
  }, {});
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
