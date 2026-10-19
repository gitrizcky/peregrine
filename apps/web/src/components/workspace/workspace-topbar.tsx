"use client";

import {
  Bell,
  Check,
  CircleDot,
  Flag,
  FolderKanban,
  GitBranch,
  Menu,
  Plus,
  SlidersHorizontal,
  Tags,
  UserRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import type { IssuePriority } from "@peregrine/types";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const priorities: IssuePriority[] = ["Urgent", "High", "Medium", "Low", "No Priority"];
const viewOptions = ["list", "board", "cycle"] as const;
const groupingOptions = ["status", "assignee", "project", "none"] as const;
const orderingOptions = ["priority", "dueDate", "createdAt"] as const;
const propertyOptions = [
  { value: "status", label: "Status" },
  { value: "priority", label: "Priority" },
  { value: "labels", label: "Labels" },
  { value: "assignee", label: "Assignee" },
  { value: "project", label: "Project" },
  { value: "dueDate", label: "Due date" },
  { value: "comments", label: "Comments" },
] as const;

export function WorkspaceTopbar({
  onMenuClick,
  pathname,
}: {
  onMenuClick?: () => void;
  pathname: string;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [statusId, setStatusId] = useState("");
  const [priority, setPriority] = useState<IssuePriority>("Medium");
  const [assigneeId, setAssigneeId] = useState<string | null | undefined>(undefined);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [includeSubIssue, setIncludeSubIssue] = useState(false);
  const [subIssueTitle, setSubIssueTitle] = useState("");
  const teams = useWorkspaceStore((state) => state.teams);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const users = useWorkspaceStore((state) => state.users);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const labels = useWorkspaceStore((state) => state.labels);
  const projects = useWorkspaceStore((state) => state.projects);
  const displayPreferences = useWorkspaceStore((state) => state.displayPreferences);
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const createIssueWithSubIssue = useWorkspaceStore((state) => state.createIssueWithSubIssue);
  const updateDisplayPreference = useWorkspaceStore((state) => state.updateDisplayPreference);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const notifications = useWorkspaceStore((state) => state.notifications);
  const markAllNotificationsRead = useWorkspaceStore((state) => state.markAllNotificationsRead);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const activeTeam = teams.find((team) => pathname.includes(`/team/${team.id}`)) ?? teams[0];
  const teamStatuses = statuses.filter((status) => status.teamId === activeTeam?.id);
  const teamLabels = labels.filter((label) => label.teamId === activeTeam?.id);
  const teamProjects = projects.filter((project) => project.teamId === activeTeam?.id);
  const teamUserIds = new Set(
    teamMembers.filter((member) => member.teamId === activeTeam?.id).map((member) => member.userId),
  );
  const assignableUsers = users.filter((user) => teamUserIds.has(user.id));
  const teamUsers = assignableUsers.length ? assignableUsers : users;
  const activeStatus = statuses.find(
    (status) => status.teamId === activeTeam?.id && status.type === "backlog",
  );
  const selectedStatus = teamStatuses.find((status) => status.id === statusId) ?? activeStatus ?? teamStatuses[0];
  const resolvedAssigneeId = assigneeId === undefined ? currentUserId : assigneeId;
  const selectedAssignee = teamUsers.find((user) => user.id === resolvedAssigneeId) ?? users.find((user) => user.id === resolvedAssigneeId);
  const selectedProject = teamProjects.find((project) => project.id === projectId);
  const selectedLabelSet = new Set(labelIds);
  const selectedLabels = teamLabels.filter((label) => selectedLabelSet.has(label.id));
  const titleText = useMemo(() => titleFromPath(pathname), [pathname]);
  const activePreference = displayPreferences.find(
    (preference) => preference.teamId === activeTeam?.id && preference.userId === currentUserId,
  ) ?? {
    id: "default",
    userId: currentUserId,
    teamId: activeTeam?.id ?? "",
    view: "list" as const,
    grouping: "status" as const,
    ordering: "priority" as const,
    visibleProperties: ["status", "labels", "assignee", "dueDate", "comments"],
  };

  function onCreateIssue() {
    if (!title.trim() || !activeTeam || !selectedStatus) {
      return;
    }

    const issue = {
      teamId: activeTeam.id,
      title: title.trim(),
      priority,
      statusId: selectedStatus.id,
      assigneeId: resolvedAssigneeId || null,
      projectId: selectedProject?.id ?? null,
      dueDate: dueDate || null,
      labelIds: selectedLabels.map((label) => label.id),
    };

    if (includeSubIssue && subIssueTitle.trim()) {
      createIssueWithSubIssue({
        issue,
        subIssue: {
          title: subIssueTitle.trim(),
          priority,
          statusId: selectedStatus.id,
          assigneeId: resolvedAssigneeId || null,
          projectId: selectedProject?.id ?? null,
          dueDate: dueDate || null,
          labelIds: selectedLabels.map((label) => label.id),
        },
      });
    } else {
      createIssue(issue);
    }

    resetForm();
    setOpen(false);
  }

  function resetForm() {
    setTitle("");
    setStatusId("");
    setPriority("Medium");
    setAssigneeId(undefined);
    setProjectId(null);
    setLabelIds([]);
    setDueDate("");
    setIncludeSubIssue(false);
    setSubIssueTitle("");
  }

  function toggleLabel(labelId: string) {
    setLabelIds((current) =>
      current.includes(labelId)
        ? current.filter((candidate) => candidate !== labelId)
        : [...current, labelId],
    );
  }

  return (
    <header className="linear-panel flex min-h-14 shrink-0 items-center gap-2 border-b px-3 py-2 sm:px-4">
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        className="lg:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </Button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-medium">{titleText}</h1>
        <p className="truncate text-xs text-muted-foreground">
          {activeTeam ? `${activeTeam.identifier} · ${activeTeam.name}` : "Loading workspace"}
        </p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <ThemeToggle />

        {/* Notification bell */}
        <DropdownMenu onOpenChange={(open) => { if (open) markAllNotificationsRead(); }}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Notifications" className="relative">
              <Bell className="size-4" />
              {notifications.filter((n) => !n.read).length > 0 && (
                <span className="absolute right-1 top-1 flex size-2 items-center justify-center rounded-full bg-blue-500" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-1rem)]">
            <DropdownMenuLabel>Notifications</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {notifications.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">No notifications</div>
            ) : (
              notifications.slice(0, 10).map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  className="flex flex-col items-start gap-0.5 py-2.5"
                  onClick={() => selectIssue(n.issueId)}
                >
                  <div className="flex w-full items-center gap-1.5">
                    {!n.read && <span className="size-1.5 shrink-0 rounded-full bg-blue-500" />}
                    <span className="text-xs font-medium text-muted-foreground">{n.issueIdentifier}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{n.createdAt.slice(0, 10)}</span>
                  </div>
                  <p className="line-clamp-2 text-sm leading-snug">
                    <span className="font-medium">{n.mentionedBy}</span> mentioned you:{" "}
                    <span className="text-muted-foreground">{n.commentBody.slice(0, 60)}{n.commentBody.length > 60 ? "…" : ""}</span>
                  </p>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-2" aria-label="Display preferences">
              <SlidersHorizontal className="size-4" />
              <span className="hidden sm:inline">Display</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>Preferred view</DropdownMenuLabel>
            {viewOptions.map((view) => (
              <DropdownMenuCheckboxItem
                key={view}
                checked={activePreference.view === view}
                onCheckedChange={() => activeTeam && updateDisplayPreference(activeTeam.id, { view })}
              >
                {view}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Group by</DropdownMenuLabel>
            {groupingOptions.map((grouping) => (
              <DropdownMenuCheckboxItem
                key={grouping}
                checked={activePreference.grouping === grouping}
                onCheckedChange={() => activeTeam && updateDisplayPreference(activeTeam.id, { grouping })}
              >
                {grouping}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Order by</DropdownMenuLabel>
            {orderingOptions.map((ordering) => (
              <DropdownMenuCheckboxItem
                key={ordering}
                checked={activePreference.ordering === ordering}
                onCheckedChange={() => activeTeam && updateDisplayPreference(activeTeam.id, { ordering })}
              >
                {ordering}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Visible properties</DropdownMenuLabel>
            {propertyOptions.map((property) => {
              const checked = activePreference.visibleProperties.includes(property.value);
              return (
                <DropdownMenuCheckboxItem
                  key={property.value}
                  checked={checked}
                  onCheckedChange={() => {
                    if (!activeTeam) {
                      return;
                    }

                    const visibleProperties = checked
                      ? activePreference.visibleProperties.filter((value) => value !== property.value)
                      : [...activePreference.visibleProperties, property.value];
                    updateDisplayPreference(activeTeam.id, { visibleProperties });
                  }}
                >
                  {property.label}
                </DropdownMenuCheckboxItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        <Dialog
          open={open}
          onOpenChange={(nextOpen) => {
            setOpen(nextOpen);

            if (!nextOpen) {
              resetForm();
            }
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm" className="gap-2" data-create-issue-trigger="true" aria-label="Create task">
              <Plus className="size-4" />
              <span className="hidden sm:inline">Task</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create task</DialogTitle>
              <DialogDescription>
                Create a new task in the current team.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <Input
                autoFocus
                placeholder="Task title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    onCreateIssue();
                  }
                }}
              />
              <div className="flex flex-wrap gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="rounded-full bg-white/[0.03]">
                      <CircleDot className="size-3.5" />
                      {selectedStatus?.name ?? "Status"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuLabel>Status</DropdownMenuLabel>
                    {teamStatuses.map((status) => (
                      <DropdownMenuItem key={status.id} onClick={() => setStatusId(status.id)}>
                        <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
                        {status.name}
                        {selectedStatus?.id === status.id && <Check className="ml-auto size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="rounded-full bg-white/[0.03]">
                      <Flag className="size-3.5" />
                      {priority}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuLabel>Priority</DropdownMenuLabel>
                    {priorities.map((item) => (
                      <DropdownMenuItem key={item} onClick={() => setPriority(item)}>
                        {item}
                        {priority === item && <Check className="ml-auto size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="rounded-full bg-white/[0.03]">
                      <UserRound className="size-3.5" />
                      {resolvedAssigneeId ? selectedAssignee?.name ?? "Assignee" : "Unassigned"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Assignee</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setAssigneeId(null)}>
                      Unassigned
                      {!resolvedAssigneeId && <Check className="ml-auto size-3.5" />}
                    </DropdownMenuItem>
                    {teamUsers.map((user) => (
                      <DropdownMenuItem key={user.id} onClick={() => setAssigneeId(user.id)}>
                        <span className="grid size-5 place-items-center rounded-full bg-white/[0.08] font-mono text-[9px]">
                          {user.avatarUrl ?? user.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}
                        </span>
                        {user.name}
                        {resolvedAssigneeId === user.id && <Check className="ml-auto size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="rounded-full bg-white/[0.03]">
                      <FolderKanban className="size-3.5" />
                      {selectedProject?.name ?? "Project"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Project</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setProjectId(null)}>
                      No project
                      {!projectId && <Check className="ml-auto size-3.5" />}
                    </DropdownMenuItem>
                    {teamProjects.map((project) => (
                      <DropdownMenuItem key={project.id} onClick={() => setProjectId(project.id)}>
                        {project.name}
                        {projectId === project.id && <Check className="ml-auto size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="rounded-full bg-white/[0.03]">
                      <Tags className="size-3.5" />
                      {selectedLabels.length === 0
                        ? "Labels"
                        : selectedLabels.length === 1
                          ? selectedLabels[0].name
                          : `${selectedLabels.length} labels`}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Labels</DropdownMenuLabel>
                    {teamLabels.map((label) => (
                      <DropdownMenuCheckboxItem
                        key={label.id}
                        checked={selectedLabelSet.has(label.id)}
                        onCheckedChange={() => toggleLabel(label.id)}
                      >
                        <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                        {label.name}
                      </DropdownMenuCheckboxItem>
                    ))}
                    {!teamLabels.length && (
                      <DropdownMenuItem disabled>No labels</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  type="button"
                  variant={includeSubIssue ? "secondary" : "outline"}
                  size="sm"
                  className={cn("rounded-full bg-white/[0.03]", includeSubIssue && "bg-secondary")}
                  onClick={() => setIncludeSubIssue((value) => !value)}
                >
                  <GitBranch className="size-3.5" />
                  Sub-task
                </Button>
              </div>
              <Input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                aria-label="Task due date"
                className="max-w-48 bg-white/[0.03]"
              />
              {includeSubIssue && (
                <div className="rounded-lg border border-border/70 bg-white/[0.03] p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <GitBranch className="size-3.5" />
                    Sub-task
                  </div>
                  <Input
                    placeholder="Sub-task title"
                    value={subIssueTitle}
                    onChange={(event) => setSubIssueTitle(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        onCreateIssue();
                      }
                    }}
                  />
                </div>
              )}
              <Button type="button" className="w-full" onClick={onCreateIssue}>
                <Plus className="size-4" />
                Create {activeTeam?.identifier ?? ""} task
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}

function titleFromPath(pathname: string) {
  if (pathname.includes("my-issues")) return "My Tasks";
  if (pathname.includes("board")) return "Board";
  if (pathname.includes("cycles")) return "Cycles";
  if (pathname.includes("projects")) return "Projects";
  if (pathname.includes("settings")) return "Settings";
  return "Tasks";
}
