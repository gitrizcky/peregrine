"use client";
import { isDeliveryWork, workTypeLabels } from "@peregrine/types";

import { Bookmark, Filter, Inbox, ListChecks, Plus, Search, SearchX, Trash2, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { IssueFilters, IssuePriority } from "@peregrine/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader, PageSkeleton, PageToolbar } from "@/components/ui/page";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { parseFilters, serializeFilters, filterIssues, priorityRank } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { PriorityIcon } from "./issue-primitives";
import { IssueRow } from "./issue-row";

const priorities: IssuePriority[] = ["Urgent", "High", "Medium", "Low", "No Priority"];

export function IssueList({
  teamId,
  mineOnly = false,
}: {
  teamId?: string;
  mineOnly?: boolean;
}) {
  const ready = useWorkspaceReady();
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
      if (!filters.workType?.length && issue.workType && (mineOnly ? issue.workType === "epic" : !isDeliveryWork(issue))) return false;
      if (teamId && issue.teamId !== teamId) return false;
      if (mineOnly && issue.assigneeId !== currentUserId) return false;
      return true;
    });

    return orderIssues(filterIssues(base, filters, statuses, issues), activePreference.ordering);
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

  const scopedLabels = labels.filter((label) => !teamId || label.teamId === teamId);
  const scopedProjects = projects.filter((project) => !teamId || project.teamId === teamId);
  const activeFilterChips = [
    ...(filters.status ?? []).map((id) => ({ key: "status" as const, id, label: statuses.find((item) => item.id === id)?.name ?? "Status" })),
    ...(filters.assignee ?? []).map((id) => ({ key: "assignee" as const, id, label: users.find((item) => item.id === id)?.name ?? "Assignee" })),
    ...(filters.label ?? []).map((id) => ({ key: "label" as const, id, label: labels.find((item) => item.id === id)?.name ?? "Label" })),
    ...(filters.priority ?? []).map((id) => ({ key: "priority" as const, id, label: id })),
  ];
  const hasFilters = activeFilterChips.length > 0 || Boolean(filters.q?.length);
  const title = mineOnly ? "My Tasks" : "Tasks";

  if (!ready) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="flex h-full min-h-0 flex-col" aria-labelledby="page-title">
      <PageHeader
        title={title}
        count={visibleIssues.length}
        description={mineOnly ? "Tasks assigned to you across every team." : undefined}
      />

      <PageToolbar>
        <form
          role="search"
          className="flex min-w-0 flex-1 basis-64 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            applySearch();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by title, ID, or status"
              aria-label="Filter tasks"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="outline" className="shrink-0">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2">
                <Filter className="size-4" />
                Filters
                {activeFilterChips.length > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                    {activeFilterChips.length}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>Status</DropdownMenuLabel>
              {scopedStatuses.map((status) => (
                <DropdownMenuCheckboxItem
                  key={status.id}
                  checked={filters.status?.includes(status.id) ?? false}
                  onCheckedChange={() => toggleFilter("status", status.id)}
                  onSelect={(event) => event.preventDefault()}
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
                  {status.name}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Priority</DropdownMenuLabel>
              {priorities.map((priority) => (
                <DropdownMenuCheckboxItem
                  key={priority}
                  checked={filters.priority?.includes(priority) ?? false}
                  onCheckedChange={() => toggleFilter("priority", priority)}
                  onSelect={(event) => event.preventDefault()}
                >
                  <PriorityIcon priority={priority} />
                  {priority}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Assignee</DropdownMenuLabel>
              {scopedUsers.map((user) => (
                <DropdownMenuCheckboxItem
                  key={user.id}
                  checked={filters.assignee?.includes(user.id) ?? false}
                  onCheckedChange={() => toggleFilter("assignee", user.id)}
                  onSelect={(event) => event.preventDefault()}
                >
                  {user.name}
                </DropdownMenuCheckboxItem>
              ))}
              {scopedLabels.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Label</DropdownMenuLabel>
                  {scopedLabels.map((label) => (
                    <DropdownMenuCheckboxItem
                      key={label.id}
                      checked={filters.label?.includes(label.id) ?? false}
                      onCheckedChange={() => toggleFilter("label", label.id)}
                      onSelect={(event) => event.preventDefault()}
                    >
                      <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                      {label.name}
                    </DropdownMenuCheckboxItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="ghost" className="gap-2" onClick={() => saveFilter(firstTeamId, "Saved view", filters)}>
            <Bookmark className="size-4" />
            Save view
          </Button>
        </div>
      </PageToolbar>

      {useWorkspaceStore.getState().workspace.classificationActivatedAt && <div className="flex flex-wrap gap-2 px-4 py-2">
        <select aria-label="Filter work type" className="rounded border bg-background p-2 text-sm" value={filters.workType?.[0] ?? ""} onChange={e => updateFilters({ workType: e.target.value ? [e.target.value] : [] })}><option value="">Delivery items</option>{Object.entries(workTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <select aria-label="Filter Epic" className="rounded border bg-background p-2 text-sm" value={filters.epic?.[0] ?? ""} onChange={e => updateFilters({ epic: e.target.value ? [e.target.value] : [] })}><option value="">All Epics</option><option value="none">No Epic</option>{issues.filter(i => i.workType === "epic" && (!teamId || i.teamId === teamId)).map(i => <option key={i.id} value={i.id}>{i.identifier} {i.title}</option>)}</select>
      </div>}
      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:px-6" aria-label="Active filters">
          {filters.q?.length ? (
            <FilterChip label={`“${filters.q.join(" ")}”`} onRemove={() => { setQuery(""); updateFilters({ q: [] }); }} />
          ) : null}
          {activeFilterChips.map((chip) => (
            <FilterChip key={`${chip.key}-${chip.id}`} label={chip.label} onRemove={() => toggleFilter(chip.key, chip.id)} />
          ))}
          <Button
            variant="link"
            size="sm"
            className="px-1"
            onClick={() => {
              setQuery("");
              router.push("?");
            }}
          >
            Clear all
          </Button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div className="workspace-scroll h-full overflow-y-auto px-4 pb-24 sm:px-6">
          {visibleIssues.length > 0 ? (
            <div className="surface-panel overflow-clip">
              {groupedIssues.map((group) => {
                const groupStatus = activePreference.grouping === "status" ? statuses.find((status) => status.id === group.key) : undefined;

                return (
                  <section key={group.key} aria-label={group.label}>
                    {activePreference.grouping !== "none" && (
                      <h2 className="sticky top-0 z-20 flex h-10 items-center gap-2 border-b border-border bg-muted/90 px-4 text-xs font-semibold tracking-wide text-muted-foreground backdrop-blur supports-backdrop-filter:bg-muted/75">
                        {groupStatus && <span className="size-2 rounded-full" style={{ backgroundColor: groupStatus.color }} />}
                        <span className="text-foreground">{group.label}</span>
                        <span className="tabular-nums">{group.issues.length}</span>
                      </h2>
                    )}
                    {group.issues.map((issue) => (
                      <div key={issue.id}>
                      <IssueRow
                        issue={issue}
                        bulkMode={selectedIds.length > 0}
                        selected={selectedIssueSet.has(issue.id)}
                        visibleProperties={activePreference.visibleProperties}
                        onToggleSelected={toggleSelected}
                      />
                      {issue.workType && isDeliveryWork(issue) && issues.some(i => i.parentId === issue.id && !visibleIssues.some(v => v.id === i.id)) && <details className="ml-6 border-l pl-2"><summary className="cursor-pointer py-1 text-xs text-muted-foreground">Subtasks</summary>{issues.filter(i => i.parentId === issue.id && !visibleIssues.some(v => v.id === i.id)).map(child => <IssueRow key={child.id} issue={child} visibleProperties={activePreference.visibleProperties} />)}</details>}
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="surface-panel">
              {hasFilters ? (
                <EmptyState
                  icon={SearchX}
                  title="No tasks match these filters"
                  description="Try a different search, or clear filters to see every task."
                  action={
                    <Button variant="outline" onClick={() => { setQuery(""); router.push("?"); }}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={mineOnly ? Inbox : ListChecks}
                  title={mineOnly ? "Nothing assigned to you" : "No tasks yet"}
                  description={mineOnly ? "Tasks assigned to you will appear here." : "Create the first task for this team to get started."}
                  action={
                    <Button
                      className="gap-2"
                      onClick={() => document.querySelector<HTMLButtonElement>("[data-create-issue-trigger='true']")?.click()}
                    >
                      <Plus className="size-4" />
                      New task
                    </Button>
                  }
                />
              )}
            </div>
          )}
        </div>

        {selectedIds.length > 0 && (
          <div
            role="toolbar"
            aria-label="Bulk actions"
            className="surface-overlay absolute inset-x-3 bottom-4 z-30 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-xl border-primary/40 p-2 pl-3 sm:inset-x-6"
          >
            <label className="flex h-11 items-center gap-2.5 pr-2 text-sm font-medium md:h-9">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={allVisibleSelected}
                aria-label={allVisibleSelected ? "Deselect all tasks" : "Select all visible tasks"}
                onChange={() => setSelectedIds(allVisibleSelected ? [] : visibleIssues.map((issue) => issue.id))}
              />
              <span className="tabular-nums">{selectedIds.length} selected</span>
            </label>
            <span aria-hidden className="mx-1 hidden h-6 w-px bg-border sm:block" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  Status
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52">
                {scopedStatuses.map((status) => (
                  <DropdownMenuItem
                    key={status.id}
                    onClick={() => {
                      bulkUpdateIssues(selectedIds, { statusId: status.id });
                      clearSelection();
                    }}
                  >
                    <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
                    {status.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  Assignee
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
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
                <Button size="sm" variant="outline">
                  Project
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
                <DropdownMenuItem
                  onClick={() => {
                    bulkUpdateIssues(selectedIds, { projectId: null });
                    clearSelection();
                  }}
                >
                  No project
                </DropdownMenuItem>
                {scopedProjects.map((project) => (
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
            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="gap-2"
                onClick={() => {
                  bulkDeleteIssues(selectedIds);
                  clearSelection();
                }}
              >
                <Trash2 className="size-4" />
                Delete
              </Button>
              <Button type="button" size="icon-sm" variant="ghost" aria-label="Clear selection" onClick={clearSelection}>
                <X className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className={cn("inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card pr-1 pl-3 text-xs font-medium")}>
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        className="grid size-6 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <X className="size-3.5" />
      </button>
    </span>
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
