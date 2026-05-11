"use client";

import { Check, Filter, Save, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { IssueFilters } from "@peregrine/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { parseFilters, serializeFilters, filterIssues, priorityRank } from "@/lib/domain";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { IssueRow } from "./issue-row";

export function IssueList({
  teamId,
  mineOnly = false,
}: {
  teamId?: string;
  mineOnly?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const labels = useWorkspaceStore((state) => state.labels);
  const users = useWorkspaceStore((state) => state.users);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const projects = useWorkspaceStore((state) => state.projects);
  const displayPreferences = useWorkspaceStore((state) => state.displayPreferences);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const saveFilter = useWorkspaceStore((state) => state.saveFilter);
  const bulkUpdateIssues = useWorkspaceStore((state) => state.bulkUpdateIssues);
  const bulkDeleteIssues = useWorkspaceStore((state) => state.bulkDeleteIssues);
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const activePreference = displayPreferences.find(
    (preference) => preference.teamId === teamId && preference.userId === currentUserId,
  ) ?? {
    grouping: "status" as const,
    ordering: "priority" as const,
    visibleProperties: ["status", "labels", "assignee", "dueDate", "comments"],
  };
  const scopedStatuses = teamId
    ? statuses.filter((status) => status.teamId === teamId)
    : statuses;
  const scopedUserIds = new Set(
    teamId ? teamMembers.filter((member) => member.teamId === teamId).map((member) => member.userId) : [],
  );
  const teamScopedUsers = teamId ? users.filter((user) => scopedUserIds.has(user.id)) : users;
  const scopedUsers = teamScopedUsers.length ? teamScopedUsers : users;
  const visibleIssues = useMemo(() => {
    const base = issues.filter((issue) => {
      if (teamId && issue.teamId !== teamId) return false;
      if (mineOnly && issue.assigneeId !== currentUserId) return false;
      return true;
    });

    return orderIssues(filterIssues(base, filters, statuses), activePreference.ordering);
  }, [activePreference.ordering, currentUserId, filters, issues, mineOnly, statuses, teamId]);
  const groupedIssues = useMemo(
    () => groupIssues(visibleIssues, activePreference.grouping, { statuses, users, projects }),
    [activePreference.grouping, projects, statuses, users, visibleIssues],
  );

  function updateFilters(patch: IssueFilters) {
    const next = { ...filters, ...patch };
    const queryString = serializeFilters(next);
    router.push(queryString ? `?${queryString}` : "?");
  }

  function toggleFilter(key: keyof IssueFilters, value: string) {
    const current = (filters[key] as string[] | undefined) ?? [];
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    updateFilters({ [key]: next } as IssueFilters);
  }

  function applySearch() {
    updateFilters({ q: query ? [query] : [] });
  }

  const firstTeamId = teamId ?? visibleIssues[0]?.teamId ?? "eng";
  const selectedIssueSet = new Set(selectedIds);
  const allVisibleSelected = visibleIssues.length > 0 && visibleIssues.every((issue) => selectedIssueSet.has(issue.id));
  const selectedTeamId = visibleIssues.find((issue) => selectedIssueSet.has(issue.id))?.teamId ?? teamId;
  const selectedTeamUserIds = new Set(
    selectedTeamId ? teamMembers.filter((member) => member.teamId === selectedTeamId).map((member) => member.userId) : [],
  );
  const selectedAssignableUsers = selectedTeamId ? users.filter((user) => selectedTeamUserIds.has(user.id)) : users;
  const selectedTeamUsers = selectedAssignableUsers.length ? selectedAssignableUsers : users;

  function toggleSelected(issueId: string) {
    setSelectedIds((current) =>
      current.includes(issueId) ? current.filter((candidate) => candidate !== issueId) : [...current, issueId],
    );
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="linear-panel flex shrink-0 flex-col gap-3 border-b px-3 py-3 sm:px-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applySearch();
            }}
            placeholder="Filter by title, ID, description, or status"
            className="h-9 bg-white/[0.03]"
          />
          <Button type="button" size="sm" variant="secondary" className="shrink-0" onClick={applySearch}>
            Search
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-2">
                <Filter className="size-4" />
                Filters
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>Status</DropdownMenuLabel>
              {scopedStatuses.map((status) => (
                <DropdownMenuCheckboxItem
                  key={status.id}
                  checked={filters.status?.includes(status.id) ?? false}
                  onCheckedChange={() => toggleFilter("status", status.id)}
                >
                  {status.name}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Assignee</DropdownMenuLabel>
              {scopedUsers.map((user) => (
                <DropdownMenuCheckboxItem
                  key={user.id}
                  checked={filters.assignee?.includes(user.id) ?? false}
                  onCheckedChange={() => toggleFilter("assignee", user.id)}
                >
                  {user.name}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Label</DropdownMenuLabel>
              {labels
                .filter((label) => !teamId || label.teamId === teamId)
                .map((label) => (
                  <DropdownMenuCheckboxItem
                    key={label.id}
                    checked={filters.label?.includes(label.id) ?? false}
                    onCheckedChange={() => toggleFilter("label", label.id)}
                  >
                    {label.name}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            onClick={() => saveFilter(firstTeamId, "Saved view", filters)}
          >
            <Save className="size-4" />
            Save
          </Button>

          <Badge variant="secondary" className="gap-1 rounded-md">
            <Check className="size-3" />
            {visibleIssues.length} tasks
          </Badge>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="linear-panel flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 sm:px-4">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={allVisibleSelected}
              onChange={() =>
                setSelectedIds(allVisibleSelected ? [] : visibleIssues.map((issue) => issue.id))
              }
            />
            {selectedIds.length} selected
          </label>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary">
                Status
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {scopedStatuses.map((status) => (
                <DropdownMenuItem
                  key={status.id}
                  onClick={() => {
                    bulkUpdateIssues(selectedIds, { statusId: status.id });
                    clearSelection();
                  }}
                >
                  {status.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary">
                Assignee
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onClick={() => {
                  bulkUpdateIssues(selectedIds, { assigneeId: null });
                  clearSelection();
                }}
              >
                Unassigned
              </DropdownMenuItem>
              {selectedTeamUsers.map((user) => (
                <DropdownMenuItem
                  key={user.id}
                  onClick={() => {
                    bulkUpdateIssues(selectedIds, { assigneeId: user.id });
                    clearSelection();
                  }}
                >
                  {user.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary">
                Project
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onClick={() => {
                  bulkUpdateIssues(selectedIds, { projectId: null });
                  clearSelection();
                }}
              >
                No project
              </DropdownMenuItem>
              {projects
                .filter((project) => !teamId || project.teamId === teamId)
                .map((project) => (
                  <DropdownMenuItem
                    key={project.id}
                    onClick={() => {
                      bulkUpdateIssues(selectedIds, { projectId: project.id });
                      clearSelection();
                    }}
                  >
                    {project.name}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            className="ml-auto gap-2"
            onClick={() => {
              bulkDeleteIssues(selectedIds);
              clearSelection();
            }}
          >
            <Trash2 className="size-4" />
            Delete
          </Button>
        </div>
      )}

      <div className="workspace-scroll min-h-0 flex-1 overflow-auto">
        <div className="divide-y divide-border/70">
          {groupedIssues.map((group) => (
            <div key={group.key}>
              {activePreference.grouping !== "none" && (
                <div className="sticky top-0 z-10 flex items-center gap-2 border-y border-border/70 bg-card/95 px-4 py-2 text-xs font-medium text-muted-foreground backdrop-blur">
                  <span>{group.label}</span>
                  <span className="ml-auto">{group.issues.length}</span>
                </div>
              )}
              {group.issues.map((issue) => (
                <IssueRow
                  key={issue.id}
                  issue={issue}
                  bulkMode={selectedIds.length > 0}
                  selected={selectedIssueSet.has(issue.id)}
                  visibleProperties={activePreference.visibleProperties}
                  onToggleSelected={toggleSelected}
                />
              ))}
            </div>
          ))}
        </div>
        {!visibleIssues.length && (
          <div className="grid h-72 place-items-center text-sm text-muted-foreground">
            No tasks match this view.
          </div>
        )}
      </div>
    </section>
  );
}

function orderIssues(issues: ReturnType<typeof filterIssues>, ordering: "priority" | "dueDate" | "createdAt") {
  return [...issues].sort((a, b) => {
    if (ordering === "priority") {
      const priorityDelta = priorityRank(a.priority) - priorityRank(b.priority);
      if (priorityDelta !== 0) return priorityDelta;
    }

    if (ordering === "dueDate") {
      return Date.parse(a.dueDate ?? "9999-12-31") - Date.parse(b.dueDate ?? "9999-12-31");
    }

    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

function groupIssues(
  issues: ReturnType<typeof filterIssues>,
  grouping: "status" | "assignee" | "project" | "none",
  lookup: {
    statuses: ReturnType<typeof useWorkspaceStore.getState>["statuses"];
    users: ReturnType<typeof useWorkspaceStore.getState>["users"];
    projects: ReturnType<typeof useWorkspaceStore.getState>["projects"];
  },
) {
  if (grouping === "none") {
    return [{ key: "all", label: "All tasks", issues }];
  }

  const groupMap = new Map<string, { key: string; label: string; issues: typeof issues }>();

  for (const issue of issues) {
    const key =
      grouping === "status"
        ? issue.statusId
        : grouping === "assignee"
          ? issue.assigneeId ?? "unassigned"
          : issue.projectId ?? "none";
    const label =
      grouping === "status"
        ? lookup.statuses.find((status) => status.id === key)?.name ?? "No status"
        : grouping === "assignee"
          ? lookup.users.find((user) => user.id === key)?.name ?? "Unassigned"
          : lookup.projects.find((project) => project.id === key)?.name ?? "No project";

    groupMap.set(key, {
      key,
      label,
      issues: [...(groupMap.get(key)?.issues ?? []), issue],
    });
  }

  return [...groupMap.values()];
}
