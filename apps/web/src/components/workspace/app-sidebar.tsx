"use client";

import {
  Archive,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Search,
  Settings,
  LogOut,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function AppSidebar(props: {
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
}) {
  return <SidebarContent {...props} />;
}

export function SidebarContent({
  onNavigate,
  variant = "desktop",
}: {
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
}) {
  const pathname = usePathname();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const projects = useWorkspaceStore((state) => state.projects);
  const collapsed = useWorkspaceStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const setCommandOpen = useWorkspaceStore((state) => state.setCommandOpen);
  const isDesktop = variant === "desktop";
  const isCollapsed = isDesktop && collapsed;
  const activeTeam = teams.find((team) => pathname.includes(`/team/${team.id}`)) ?? teams[0];
  const base = `/${workspace.slug}`;
  const teamBase = activeTeam ? `${base}/team/${activeTeam.id}` : base;

  if (!workspace.slug || !activeTeam) {
    return (
      <aside
        className={cn(
          "linear-panel h-full shrink-0 flex-col border-r transition-[width] duration-150",
          isDesktop ? "hidden lg:flex" : "flex w-full",
          isDesktop && (isCollapsed ? "w-[76px]" : "w-[248px]"),
        )}
      >
        <div className="flex h-14 items-center gap-2 px-3">
          <div className="grid size-9 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
            PG
          </div>
          {!isCollapsed && <p className="truncate text-sm font-medium">Loading workspace</p>}
        </div>
      </aside>
    );
  }

  const items = [
    { href: `${base}/my-issues`, icon: Inbox, label: "My Tasks" },
    { href: `${teamBase}/issues`, icon: ListChecks, label: "Tasks" },
    { href: `${teamBase}/board`, icon: LayoutDashboard, label: "Board" },
    { href: `${teamBase}/cycles`, icon: CircleDot, label: "Cycles" },
    { href: `${teamBase}/projects`, icon: FolderKanban, label: "Projects" },
    { href: `${base}/settings`, icon: Settings, label: "Settings" },
  ];

  return (
    <aside
      className={cn(
        "linear-panel h-full shrink-0 flex-col border-r transition-[width] duration-150",
        isDesktop ? "hidden lg:flex" : "flex w-full border-r-0",
        isDesktop && (isCollapsed ? "w-[76px]" : "w-[248px]"),
      )}
    >
      <div className="flex h-16 items-center gap-2 px-3">
        <div className="grid size-10 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground shadow-sm">
          {workspace.name.slice(0, 2)}
        </div>
        {!isCollapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{workspace.name}</p>
            <p className="truncate text-xs text-muted-foreground">Workspace</p>
          </div>
        )}
        {isDesktop && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="ml-auto size-8"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
          >
            {isCollapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </Button>
        )}
      </div>

      <div className="px-2">
        <Button
          type="button"
          variant="secondary"
          className={cn("h-10 w-full justify-start gap-2 text-muted-foreground", isCollapsed && "justify-center px-0")}
          aria-label="Search or command"
          onClick={() => {
            setCommandOpen(true);
            onNavigate?.();
          }}
        >
          <Search className="size-4" />
          {!isCollapsed && (
            <>
              <span className="text-sm">Search or command</span>
              <kbd className="ml-auto rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
            </>
          )}
        </Button>
      </div>

      <nav className="workspace-scroll mt-3 flex flex-1 flex-col gap-1 overflow-y-auto px-2 pb-3">
        {items.map((item) => (
          <SidebarLink
            key={item.href}
            collapsed={isCollapsed}
            href={item.href}
            icon={item.icon}
            label={item.label}
            active={pathname === item.href}
            onNavigate={onNavigate}
          />
        ))}

        <div className="mt-4 border-t border-border/70 pt-3">
          {!isCollapsed && <p className="px-2 pb-2 text-xs font-medium text-muted-foreground">Teams</p>}
          {teams.map((team) => (
            <SidebarLink
              key={team.id}
              collapsed={isCollapsed}
              href={`${base}/team/${team.id}/issues`}
              icon={Users}
              label={team.name}
              active={activeTeam?.id === team.id}
              meta={team.identifier}
              onNavigate={onNavigate}
            />
          ))}
        </div>

        <div className="mt-4 border-t border-border/70 pt-3">
          {!isCollapsed && <p className="px-2 pb-2 text-xs font-medium text-muted-foreground">Projects</p>}
          {projects.slice(0, 3).map((project) => (
            <SidebarLink
              key={project.id}
              collapsed={isCollapsed}
              href={`${base}/team/${project.teamId}/projects`}
              icon={Archive}
              label={project.name}
              active={false}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </nav>
      <form action={logoutAction} className="border-t border-border/70 p-2">
        <Button
          type="submit"
          variant="ghost"
          className={cn("h-10 w-full justify-start gap-2 text-muted-foreground", isCollapsed && "justify-center px-0")}
          aria-label="Log out"
        >
          <LogOut className="size-4" />
          {!isCollapsed && <span>Log out</span>}
        </Button>
      </form>
    </aside>
  );
}

function SidebarLink({
  active,
  collapsed,
  href,
  icon: Icon,
  label,
  meta,
  onNavigate,
}: {
  active: boolean;
  collapsed: boolean;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  meta?: string;
  onNavigate?: () => void;
}) {
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "flex h-10 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground",
        active && "bg-primary/10 text-foreground ring-1 ring-primary/15",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon className="size-4 shrink-0" />
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {meta && <span className="font-mono text-[10px] text-muted-foreground">{meta}</span>}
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
