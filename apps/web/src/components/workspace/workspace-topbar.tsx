"use client";

import { Plus, SlidersHorizontal } from "lucide-react";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { IssuePriority } from "@peregrine/types";
import { ThemeToggle } from "@/components/theme/theme-toggle";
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

export function WorkspaceTopbar({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<IssuePriority>("Medium");
  const [dueDate, setDueDate] = useState("");
  const teams = useWorkspaceStore((state) => state.teams);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const displayPreferences = useWorkspaceStore((state) => state.displayPreferences);
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const updateDisplayPreference = useWorkspaceStore((state) => state.updateDisplayPreference);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const activeTeam = teams.find((team) => pathname.includes(`/team/${team.id}`)) ?? teams[0];
  const activeStatus = statuses.find(
    (status) => status.teamId === activeTeam?.id && status.type === "backlog",
  );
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
    if (!title.trim() || !activeTeam || !activeStatus) {
      return;
    }

    createIssue({
      teamId: activeTeam.id,
      title: title.trim(),
      priority,
      statusId: activeStatus.id,
      assigneeId: currentUserId,
      dueDate: dueDate || null,
    });
    setTitle("");
    setPriority("Medium");
    setDueDate("");
    setOpen(false);
  }

  return (
    <header className="linear-panel flex h-14 shrink-0 items-center border-b px-4">
      <div className="min-w-0">
        <h1 className="truncate text-sm font-medium">{titleText}</h1>
        <p className="truncate text-xs text-muted-foreground">
          {activeTeam ? `${activeTeam.identifier} · ${activeTeam.name}` : "Loading workspace"}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-2">
              <SlidersHorizontal className="size-4" />
              Display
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
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="gap-2" data-create-issue-trigger="true">
              <Plus className="size-4" />
              Issue
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create issue</DialogTitle>
              <DialogDescription>
                Create a new issue in the current team.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <Input
                autoFocus
                placeholder="Issue title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    onCreateIssue();
                  }
                }}
              />
              <div className="flex flex-wrap gap-2">
                {priorities.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    variant={priority === item ? "default" : "secondary"}
                    size="sm"
                    onClick={() => setPriority(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
              <Input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                aria-label="Issue due date"
              />
              <Button type="button" className="w-full" onClick={onCreateIssue}>
                Create {activeTeam?.identifier ?? ""} issue
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}

function titleFromPath(pathname: string) {
  if (pathname.includes("my-issues")) return "My Issues";
  if (pathname.includes("board")) return "Board";
  if (pathname.includes("cycles")) return "Cycles";
  if (pathname.includes("projects")) return "Projects";
  if (pathname.includes("settings")) return "Settings";
  return "Issues";
}
