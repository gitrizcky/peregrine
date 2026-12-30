"use client";

import {
  ChevronsLeft,
  CalendarRange,
  ChartNoAxesCombined,
  Check,
  ChevronsUpDown,
  ChevronsRight,
  CircleDot,
  FolderKanban,
  Inbox,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Plus,
  Search,
  Settings,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/actions/auth-actions";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AiAsistenDialog } from "@/components/workspace/ai-asisten-dialog";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

export type WorkspaceSummary = { slug: string; name: string; role: "Admin" | "Member" };

type AiAsisten = { requested: boolean; onRequested: () => void };

export function AppSidebar(props: {
  aiAsisten: AiAsisten;
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
  workspaces: WorkspaceSummary[];
}) {
  return <SidebarContent {...props} />;
}

export function SidebarContent({
  aiAsisten,
  onNavigate,
  variant = "desktop",
  workspaces,
}: {
  aiAsisten: AiAsisten;
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
  workspaces: WorkspaceSummary[];
}) {
  const pathname = usePathname();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const projects = useWorkspaceStore((state) => state.projects);
  const users = useWorkspaceStore((state) => state.users);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const collapsed = useWorkspaceStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const setCommandOpen = useWorkspaceStore((state) => state.setCommandOpen);
  const isDesktop = variant === "desktop";
  const isCollapsed = isDesktop && collapsed;
  const activeTeam = teams.find((team) => pathname.includes(`/team/${team.id}`)) ?? teams[0];
  const currentUser = users.find((user) => user.id === currentUserId);
  const base = `/${workspace.slug}`;
  const teamBase = activeTeam ? `${base}/team/${activeTeam.id}` : base;
  const shellClassName = cn(
    "h-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
    isDesktop ? "hidden lg:flex" : "flex w-full border-r-0",
    isDesktop && (isCollapsed ? "w-[76px]" : "w-[264px]"),
  );

  if (!workspace.slug) {
    return (
      <aside className={shellClassName} aria-label="Workspace navigation" aria-busy="true">
        <div className="flex h-16 items-center gap-3 px-4">
          <Skeleton className="size-9 rounded-lg" />
          {!isCollapsed && <Skeleton className="h-4 w-28" />}
        </div>
        <div className="space-y-2 px-3 pt-2">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <Skeleton key={item} className="h-10 rounded-lg" />
          ))}
        </div>
      </aside>
    );
  }

  // Team views need a team; a workspace whose teams were all deleted shows only workspace views.
  type NavItem = { href: string; icon: React.ComponentType<{ className?: string }>; label: string };
  const planItems: NavItem[] = [
    ...(activeTeam
      ? [
          { href: `${teamBase}/issues`, icon: ListChecks, label: "Tasks" },
          { href: `${teamBase}/board`, icon: LayoutDashboard, label: "Board" },
          { href: `${teamBase}/cycles`, icon: CircleDot, label: "Sprints" },
        ]
      : []),
    { href: `${base}/timeline`, icon: CalendarRange, label: "Timeline" },
  ];
  const organizeItems: NavItem[] = activeTeam
    ? [
        { href: `${teamBase}/projects`, icon: FolderKanban, label: "Projects" },
        ...(workspace.classificationActivatedAt ? [{ href: `${teamBase}/epics`, icon: Layers, label: "Epics" }] : []),
        { href: `${teamBase}/workflow`, icon: Workflow, label: "Workflow" },
      ]
    : [];
  const navGroups: { title: string; items: NavItem[] }[] = [
    { title: "Plan & Track", items: planItems },
    { title: "Organize", items: organizeItems },
    { title: "Insights", items: [{ href: `${base}/reports`, icon: ChartNoAxesCombined, label: "Reports" }] },
  ].filter((group) => group.items.length > 0);
  const renderNavLink = (item: NavItem) => (
    <SidebarLink
      key={item.label}
      collapsed={isCollapsed}
      href={item.href}
      icon={item.icon}
      label={item.label}
      tourId={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
      active={pathname === item.href}
      onNavigate={onNavigate}
    />
  );
  const settingsHref = `${base}/settings`;

  return (
    <aside className={shellClassName} aria-label="Workspace navigation">
      <div className={cn("flex h-16 shrink-0 items-center px-2", isCollapsed && "justify-center")}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Switch workspace, current: ${workspace.name}`}
              className={cn(
                "flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/40",
                isCollapsed && "flex-none justify-center px-1",
              )}
            >
              <WorkspaceBadge name={workspace.name} />
              {!isCollapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold tracking-tight">{workspace.name}</p>
                    <p className="truncate text-xs text-muted-foreground">Workspace</p>
                  </div>
                  <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
            {workspaces.map((item) => (
              <DropdownMenuItem key={item.slug} asChild>
                <Link href={`/${item.slug}`} onClick={onNavigate} className="gap-2.5">
                  <WorkspaceBadge name={item.name} small />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <span className="text-xs text-muted-foreground">{item.role}</span>
                  {item.slug === workspace.slug && <Check className="size-4 text-primary" aria-label="Current workspace" />}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/workspaces/new" onClick={onNavigate} className="gap-2.5">
                <Plus className="size-4" />
                Create workspace
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className={cn("px-3", isCollapsed && "px-2")}>
        <Button
          type="button"
          variant="outline"
          className={cn("w-full justify-start gap-2 bg-background text-muted-foreground", isCollapsed && "justify-center px-0")}
          aria-label="Search or run a command"
          aria-keyshortcuts="Control+K Meta+K"
          onClick={() => {
            setCommandOpen(true);
            onNavigate?.();
          }}
        >
          <Search className="size-4" />
          {!isCollapsed && (
            <>
              <span className="text-sm">Search</span>
              <Kbd className="ml-auto">⌘K</Kbd>
            </>
          )}
        </Button>
      </div>

      <nav className="workspace-scroll mt-4 flex flex-1 flex-col overflow-y-auto px-3 pb-4" aria-label="Views">
        <div className="space-y-0.5">
          {renderNavLink({ href: `${base}/my-issues`, icon: Inbox, label: "My Tasks" })}
        </div>

        {navGroups.map((group) => (
          <SidebarSection key={group.title} title={group.title} collapsed={isCollapsed}>
            {group.items.map(renderNavLink)}
          </SidebarSection>
        ))}

        <SidebarSection
          title="Teams"
          collapsed={isCollapsed}
          action={
            <Link
              href={`${base}/settings#teams`}
              onClick={onNavigate}
              aria-label="Create a team"
              className="grid size-5 place-items-center rounded text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
            >
              <Plus className="size-3.5" />
            </Link>
          }
        >
          {teams.map((team) => {
            const teamProjects = projects.filter((project) => project.teamId === team.id);
            const isCurrentTeam = activeTeam?.id === team.id && pathname.includes("/team/");
            const teamHref = `${base}/team/${team.id}/issues`;
            return (
              <div key={team.id}>
                <SidebarLink
                  collapsed={isCollapsed}
                  href={teamHref}
                  label={team.name}
                  badge={team.identifier}
                  current={isCurrentTeam}
                  active={false}
                  onNavigate={onNavigate}
                />
                {!isCollapsed && teamProjects.length > 0 && (
                  <div className="ml-5 space-y-0.5 border-l border-sidebar-border pl-2">
                    {teamProjects.slice(0, 4).map((project) => (
                      <SidebarLink
                        key={project.id}
                        collapsed={false}
                        compact
                        href={`${base}/team/${project.teamId}/projects`}
                        label={project.name}
                        dot
                        active={false}
                        onNavigate={onNavigate}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!teams.length && (
            <SidebarLink
              collapsed={isCollapsed}
              href={`${base}/settings#teams`}
              icon={Plus}
              label="Create a team"
              active={false}
              onNavigate={onNavigate}
            />
          )}
        </SidebarSection>
      </nav>

      <div className={cn("shrink-0 space-y-0.5 px-3 py-2", isCollapsed && "px-2")}>
        <AiAsistenDialog workspaceId={workspace.id} collapsed={isCollapsed} {...aiAsisten} />
        {renderNavLink({ href: settingsHref, icon: Settings, label: "Settings" })}
      </div>

      <div className={cn("flex shrink-0 items-center gap-2 border-t border-sidebar-border p-3", isCollapsed && "flex-col")}>
        <UserAvatar user={currentUser} size="md" label={isCollapsed ? currentUser?.name : undefined} />
        {!isCollapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{currentUser?.name ?? "Signed in"}</p>
            <p className="truncate text-xs text-muted-foreground">{currentUser?.email}</p>
          </div>
        )}
        {!isDesktop && <ThemeToggle />}
        <form action={logoutAction}>
          <SidebarIconButton label="Log out" collapsed={isCollapsed}>
            <Button type="submit" variant="ghost" size="icon-sm" aria-label="Log out">
              <LogOut className="size-4" />
            </Button>
          </SidebarIconButton>
        </form>
        {isDesktop && (
          <SidebarIconButton label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"} collapsed>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={toggleSidebar}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            </Button>
          </SidebarIconButton>
        )}
      </div>
    </aside>
  );
}

function SidebarSection({
  action,
  title,
  collapsed,
  children,
}: {
  action?: React.ReactNode;
  title: string;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      {collapsed ? (
        <div className="mx-auto mb-2 h-px w-8 bg-sidebar-border" />
      ) : (
        <div className="flex items-center justify-between px-3 pb-1.5">
          <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{title}</p>
          {action}
        </div>
      )}
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function SidebarIconButton({ label, collapsed, children }: { label: string; collapsed: boolean; children: React.ReactNode }) {
  if (!collapsed) return children;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function WorkspaceBadge({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-lg bg-primary font-semibold text-primary-foreground uppercase",
        small ? "size-6 rounded-md text-[10px]" : "size-9 text-[13px]",
      )}
    >
      {name.slice(0, 2)}
    </span>
  );
}

function SidebarLink({
  active,
  badge,
  collapsed,
  compact,
  current,
  dot,
  href,
  icon: Icon,
  label,
  onNavigate,
  tourId,
}: {
  active: boolean;
  badge?: string;
  collapsed: boolean;
  compact?: boolean;
  current?: boolean;
  dot?: boolean;
  href: string;
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  onNavigate?: () => void;
  tourId?: string;
}) {
  const link = (
    <Link
      href={href}
      data-tour={tourId}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "group relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors duration-150 outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-10",
        active && "bg-accent font-medium text-accent-foreground hover:bg-accent",
        current && "font-medium text-foreground",
        compact && "h-9 text-[13px] md:h-8",
        collapsed && "justify-center px-0",
      )}
    >
      {active && <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-primary" />}
      {Icon ? (
        <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
      ) : dot ? (
        <span aria-hidden className="grid size-4 shrink-0 place-items-center">
          <span className="size-2 rounded-full bg-muted-foreground/50" />
        </span>
      ) : (
        <span
          aria-hidden
          className={cn(
            "grid size-5 shrink-0 place-items-center rounded-md bg-muted text-[10px] font-semibold text-muted-foreground",
            (active || current) && "bg-primary text-primary-foreground",
          )}
        >
          {label.slice(0, 1)}
        </span>
      )}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {badge && (
            <span className="font-mono text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              {badge}
            </span>
          )}
        </>
      )}
    </Link>
  );

  if (!collapsed) {
    return link;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
