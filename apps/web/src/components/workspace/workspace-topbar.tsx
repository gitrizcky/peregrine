"use client";

import type { DisplayPreference } from "@peregrine/types";
import { Bell, Menu, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { listNotificationsAction } from "@/actions/notification-actions";
import { PushToggle } from "@/components/workspace/push-toggle";
import { CreateTaskDialog } from "@/components/issues/create-task-dialog";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeDate } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const viewOptions = [
  { value: "list", label: "List" },
  { value: "board", label: "Board" },
  { value: "cycle", label: "Sprint" },
] as const;
const groupingOptions = [
  { value: "status", label: "Status" },
  { value: "assignee", label: "Assignee" },
  { value: "project", label: "Project" },
  { value: "none", label: "No grouping" },
] as const;
const orderingOptions = [
  { value: "priority", label: "Priority" },
  { value: "dueDate", label: "Due date" },
  { value: "createdAt", label: "Newest first" },
] as const;
const propertyOptions = [
  { value: "status", label: "Status" },
  { value: "priority", label: "Priority" },
  { value: "labels", label: "Labels" },
  { value: "assignee", label: "Assignee" },
  { value: "project", label: "Project" },
  { value: "dueDate", label: "Due date" },
  { value: "comments", label: "Comments" },
  { value: "storyPoints", label: "Story points" },
] as const;

/** 64px global bar: workspace/team context on the left, global actions on the right. */
export function WorkspaceTopbar({
  onMenuClick,
  pathname,
}: {
  onMenuClick?: () => void;
  pathname: string;
}) {
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const setCommandOpen = useWorkspaceStore((state) => state.setCommandOpen);
  const onTeamRoute = pathname.includes("/team/");
  const activeTeam = teams.find((team) => pathname.includes(`/team/${team.id}`)) ?? teams[0];

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 px-3 sm:px-6">
      <Button type="button" size="icon-sm" variant="ghost" className="-ml-1 lg:hidden" onClick={onMenuClick} aria-label="Open navigation">
        <Menu className="size-5" />
      </Button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        {workspace.slug ? (
          <ol className="flex min-w-0 items-center gap-2 text-sm">
            <li className={onTeamRoute ? "hidden min-w-0 truncate text-muted-foreground sm:block" : "min-w-0 truncate text-muted-foreground"}>{workspace.name}</li>
            {onTeamRoute && activeTeam && (
              <>
                <li aria-hidden className="hidden text-muted-foreground/60 sm:block">
                  /
                </li>
                <li className="flex min-w-0 items-center gap-2 font-medium">
                  <span className="truncate">{activeTeam.name}</span>
                  <span className="hidden rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground sm:inline">
                    {activeTeam.identifier}
                  </span>
                </li>
              </>
            )}
          </ol>
        ) : (
          <Skeleton className="h-4 w-40" />
        )}
      </nav>

      {onTeamRoute && activeTeam && <TeamViews base={`/${workspace.slug}/team/${activeTeam.id}`} pathname={pathname} />}

      <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-1.5 xl:flex-1">
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="lg:hidden"
          onClick={() => setCommandOpen(true)}
          aria-label="Search or run a command"
        >
          <Search className="size-4" />
        </Button>
        <div className="hidden sm:contents">
          <ThemeToggle />
        </div>
        <NotificationsMenu />
        <DisplayMenu team={onTeamRoute ? activeTeam : undefined} />
        <CreateTaskDialog team={activeTeam} />
      </div>
    </header>
  );
}

const teamViews = [
  { segment: "issues", label: "List" },
  { segment: "board", label: "Board" },
  { segment: "cycles", label: "Sprints" },
] as const;

/** Switches between the three ways of looking at one team's tasks. The sidebar still holds every view. */
function TeamViews({ base, pathname }: { base: string; pathname: string }) {
  if (!teamViews.some((view) => pathname === `${base}/${view.segment}`)) return null;

  return (
    <nav aria-label="Task layout" className="hidden shrink-0 rounded-full bg-muted p-1 xl:block">
      <ul className="flex">
        {teamViews.map((view) => {
          const active = pathname === `${base}/${view.segment}`;
          return (
            <li key={view.segment}>
              <Link
                href={`${base}/${view.segment}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-8 items-center rounded-full px-4 text-sm text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40",
                  active && "bg-card font-semibold text-foreground shadow-(--card-shadow)",
                )}
              >
                {view.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function NotificationsMenu() {
  const notifications = useWorkspaceStore((state) => state.notifications);
  const markAllNotificationsRead = useWorkspaceStore((state) => state.markAllNotificationsRead);
  const setNotifications = useWorkspaceStore((state) => state.setNotifications);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const users = useWorkspaceStore((state) => state.users);
  const workspaceId = useWorkspaceStore((state) => state.workspace.id);
  const unread = notifications.filter((notification) => !notification.read).length;

  // Notifications live on the server: load on mount, then refresh every minute and whenever the tab regains focus.
  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      listNotificationsAction(workspaceId)
        .then((items) => active && setNotifications(items))
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [workspaceId, setNotifications]);

  return (
    <DropdownMenu onOpenChange={(open) => open && markAllNotificationsRead()}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative"
        >
          <Bell className="size-4" />
          {unread > 0 && <span className="absolute top-2 right-2 size-2 rounded-full bg-attention-strong ring-2 ring-background" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[22rem] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <span className="ml-auto text-xs text-muted-foreground">{notifications.length} total</span>
        </div>
        <div className="workspace-scroll max-h-[min(70dvh,26rem)] overflow-y-auto p-1.5">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <span className="grid size-10 place-items-center rounded-xl border border-border bg-muted text-muted-foreground">
                <Bell className="size-4" />
              </span>
              <p className="text-sm font-medium">You’re all caught up</p>
              <p className="text-xs text-muted-foreground">Assignments, mentions, and status changes on your tasks show up here.</p>
            </div>
          ) : (
            notifications.slice(0, 20).map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                className="flex flex-col items-start gap-1 px-3 py-2.5"
                onClick={() => selectIssue(notification.issueId)}
              >
                <span className="flex w-full items-center gap-2 text-xs text-muted-foreground">
                  {!notification.read && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                  <span className="font-mono">{notification.issueIdentifier}</span>
                  <span className="ml-auto shrink-0">{relativeDate(notification.createdAt)}</span>
                </span>
                <span className="line-clamp-2 text-sm leading-snug">
                  <span className="font-medium">{users.find((user) => user.id === notification.actorId)?.name ?? "Someone"}</span>{" "}
                  {notification.kind === "assignment" && <>assigned you to <span className="font-medium">{notification.issueTitle}</span></>}
                  {notification.kind === "status_change" && (
                    <>
                      moved <span className="font-medium">{notification.issueTitle}</span> to{" "}
                      <span className="font-medium">{notification.detail ?? "a new status"}</span>
                    </>
                  )}
                  {notification.kind === "mention" && (
                    <>
                      mentioned you: <span className="text-muted-foreground">{notification.detail}</span>
                    </>
                  )}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
        <PushToggle />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DisplayMenu({ team }: { team?: { id: string } }) {
  const displayPreferences = useWorkspaceStore((state) => state.displayPreferences);
  const updateDisplayPreference = useWorkspaceStore((state) => state.updateDisplayPreference);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const teams = useWorkspaceStore((state) => state.teams);
  const targetTeam = team ?? teams[0];
  const activePreference = displayPreferences.find(
    (preference) => preference.teamId === targetTeam?.id && preference.userId === currentUserId,
  ) ?? {
    view: "list" as const,
    grouping: "status" as const,
    ordering: "priority" as const,
    visibleProperties: ["status", "labels", "assignee", "dueDate", "comments"] as DisplayPreference["visibleProperties"],
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2 max-sm:w-11 max-sm:px-0" aria-label="Display preferences" disabled={!targetTeam}>
          <SlidersHorizontal className="size-4" />
          <span className="hidden sm:inline">Display</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Preferred view</DropdownMenuLabel>
        {viewOptions.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={activePreference.view === option.value}
            onCheckedChange={() => targetTeam && updateDisplayPreference(targetTeam.id, { view: option.value })}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Group by</DropdownMenuLabel>
        {groupingOptions.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={activePreference.grouping === option.value}
            onCheckedChange={() => targetTeam && updateDisplayPreference(targetTeam.id, { grouping: option.value })}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Order by</DropdownMenuLabel>
        {orderingOptions.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={activePreference.ordering === option.value}
            onCheckedChange={() => targetTeam && updateDisplayPreference(targetTeam.id, { ordering: option.value })}
          >
            {option.label}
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
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => {
                if (!targetTeam) return;
                const visibleProperties = checked
                  ? activePreference.visibleProperties.filter((value) => value !== property.value)
                  : [...activePreference.visibleProperties, property.value];
                updateDisplayPreference(targetTeam.id, { visibleProperties });
              }}
            >
              {property.label}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
