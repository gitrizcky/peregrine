"use client";

import { CalendarDays, Check, CircleDot, FolderKanban, GitBranch, Plus, Tags, UserRound } from "lucide-react";
import type { IssuePriority, Team } from "@peregrine/types";
import { useState } from "react";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { PriorityIcon } from "./issue-primitives";

const priorities: IssuePriority[] = ["Urgent", "High", "Medium", "Low", "No Priority"];

const pillClassName = "rounded-full font-normal";

export function CreateTaskDialog({ team }: { team?: Team }) {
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
  const statuses = useWorkspaceStore((state) => state.statuses);
  const users = useWorkspaceStore((state) => state.users);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const labels = useWorkspaceStore((state) => state.labels);
  const projects = useWorkspaceStore((state) => state.projects);
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const createIssueWithSubIssue = useWorkspaceStore((state) => state.createIssueWithSubIssue);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const teamStatuses = statuses.filter((status) => status.teamId === team?.id);
  const teamLabels = labels.filter((label) => label.teamId === team?.id);
  const teamProjects = projects.filter((project) => project.teamId === team?.id);
  const teamUserIds = new Set(teamMembers.filter((member) => member.teamId === team?.id).map((member) => member.userId));
  const assignableUsers = users.filter((user) => teamUserIds.has(user.id));
  const teamUsers = assignableUsers.length ? assignableUsers : users;
  const defaultStatus = teamStatuses.find((status) => status.type === "backlog");
  const selectedStatus = teamStatuses.find((status) => status.id === statusId) ?? defaultStatus ?? teamStatuses[0];
  const resolvedAssigneeId = assigneeId === undefined ? currentUserId : assigneeId;
  const selectedAssignee = teamUsers.find((user) => user.id === resolvedAssigneeId) ?? users.find((user) => user.id === resolvedAssigneeId);
  const selectedProject = teamProjects.find((project) => project.id === projectId);
  const selectedLabelSet = new Set(labelIds);
  const selectedLabels = teamLabels.filter((label) => selectedLabelSet.has(label.id));

  function onCreateIssue() {
    if (!title.trim() || !team || !selectedStatus) {
      return;
    }

    const issue = {
      teamId: team.id,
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
      current.includes(labelId) ? current.filter((candidate) => candidate !== labelId) : [...current, labelId],
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) resetForm();
      }}
    >
      <DialogTrigger asChild>
        <Button className="gap-2" data-create-issue-trigger="true" aria-label="Create task" aria-keyshortcuts="C" disabled={!team}>
          <Plus className="size-4" />
          <span className="hidden sm:inline">New task</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create task</DialogTitle>
          <DialogDescription>
            New task in {team ? `${team.name} (${team.identifier})` : "the current team"}.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            onCreateIssue();
          }}
        >
          <div className="space-y-2">
            <label htmlFor="create-task-title" className="text-sm font-medium">
              Title
            </label>
            <Input
              id="create-task-title"
              autoFocus
              placeholder="What needs to be done?"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="h-12 text-base md:h-11 md:text-[15px]"
            />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium" id="create-task-properties">
              Properties
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="create-task-properties">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className={pillClassName} aria-label={`Status: ${selectedStatus?.name ?? "none"}`}>
                    {selectedStatus ? (
                      <span className="size-2 rounded-full" style={{ backgroundColor: selectedStatus.color }} />
                    ) : (
                      <CircleDot />
                    )}
                    {selectedStatus?.name ?? "Status"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-52">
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
                  <Button type="button" variant="outline" size="sm" className={pillClassName} aria-label={`Priority: ${priority}`}>
                    <PriorityIcon priority={priority} />
                    {priority}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-52">
                  <DropdownMenuLabel>Priority</DropdownMenuLabel>
                  {priorities.map((item) => (
                    <DropdownMenuItem key={item} onClick={() => setPriority(item)}>
                      <PriorityIcon priority={item} />
                      {item}
                      {priority === item && <Check className="ml-auto size-3.5" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className={pillClassName}>
                    {resolvedAssigneeId && selectedAssignee ? <UserAvatar user={selectedAssignee} size="xs" /> : <UserRound />}
                    {resolvedAssigneeId ? selectedAssignee?.name ?? "Assignee" : "Unassigned"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuLabel>Assignee</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => setAssigneeId(null)}>
                    <UserAvatar size="xs" />
                    Unassigned
                    {!resolvedAssigneeId && <Check className="ml-auto size-3.5" />}
                  </DropdownMenuItem>
                  {teamUsers.map((user) => (
                    <DropdownMenuItem key={user.id} onClick={() => setAssigneeId(user.id)}>
                      <UserAvatar user={user} size="xs" />
                      {user.name}
                      {resolvedAssigneeId === user.id && <Check className="ml-auto size-3.5" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className={pillClassName}>
                    <FolderKanban />
                    {selectedProject?.name ?? "Project"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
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
                  <Button type="button" variant="outline" size="sm" className={pillClassName}>
                    <Tags />
                    {selectedLabels.length === 0
                      ? "Labels"
                      : selectedLabels.length === 1
                        ? selectedLabels[0].name
                        : `${selectedLabels.length} labels`}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuLabel>Labels</DropdownMenuLabel>
                  {teamLabels.map((label) => (
                    <DropdownMenuCheckboxItem
                      key={label.id}
                      checked={selectedLabelSet.has(label.id)}
                      onCheckedChange={() => toggleLabel(label.id)}
                      onSelect={(event) => event.preventDefault()}
                    >
                      <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                      {label.name}
                    </DropdownMenuCheckboxItem>
                  ))}
                  {!teamLabels.length && <DropdownMenuItem disabled>No labels</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>

              <label
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-full border border-input bg-card pr-1 pl-3 text-sm transition-colors duration-150 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 hover:bg-muted md:h-9",
                )}
              >
                <CalendarDays className="size-4 text-muted-foreground" />
                <span className="sr-only">Due date</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  aria-label="Task due date"
                  className="h-full bg-transparent pr-2 text-base outline-none md:text-sm"
                />
              </label>

              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={includeSubIssue}
                className={cn(pillClassName, includeSubIssue && "border-primary/50 bg-accent text-accent-foreground hover:bg-accent")}
                onClick={() => setIncludeSubIssue((value) => !value)}
              >
                <GitBranch />
                Sub-task
              </Button>
            </div>
          </div>

          {includeSubIssue && (
            <div className="space-y-2 rounded-xl border border-border bg-muted/50 p-4">
              <label htmlFor="create-task-subtask" className="flex items-center gap-2 text-sm font-medium">
                <GitBranch className="size-4 text-muted-foreground" />
                Sub-task title
              </label>
              <Input
                id="create-task-subtask"
                placeholder="First step"
                value={subIssueTitle}
                onChange={(event) => setSubIssueTitle(event.target.value)}
              />
            </div>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!title.trim()}>
              Create {team?.identifier ?? ""} task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
