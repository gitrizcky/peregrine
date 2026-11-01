"use client";
import { WorkTypeBadge } from "@/components/issues/work-type-badge";

import { Command } from "cmdk";
import { FileText, FolderKanban, LayoutDashboard, Search, SearchX, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useRestoreFocus } from "@/hooks/use-restore-focus";
import { PriorityIcon } from "@/components/issues/issue-primitives";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function CommandMenu() {
  const router = useRouter();
  const open = useWorkspaceStore((state) => state.commandOpen);
  const setOpen = useWorkspaceStore((state) => state.setCommandOpen);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const issues = useWorkspaceStore((state) => state.issues);
  const projects = useWorkspaceStore((state) => state.projects);
  const [search, setSearch] = useState("");
  const restoreFocus = useRestoreFocus();
  const results = useMemo(() => {
    const query = search.toLowerCase();

    return {
      issues: issues.filter((issue) => `${issue.identifier} ${issue.title}`.toLowerCase().includes(query)).slice(0, 6),
      projects: projects.filter((project) => project.name.toLowerCase().includes(query)).slice(0, 4),
      teams: teams.filter((team) => team.name.toLowerCase().includes(query)).slice(0, 4),
    };
  }, [issues, projects, search, teams]);

  function go(path: string) {
    router.push(path);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent {...restoreFocus} className="top-[12dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0" showCloseButton={false}>
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search tasks, projects, teams, saved filters, and navigation actions.
        </DialogDescription>
        <Command className="bg-popover text-popover-foreground" shouldFilter={false} loop>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder="Search tasks, projects, teams, or actions"
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[15px]"
            />
            <Kbd className="hidden sm:inline-flex">Esc</Kbd>
          </div>
          <Command.List className="workspace-scroll max-h-[min(60dvh,440px)] overflow-y-auto p-2">
            <Command.Empty className="flex flex-col items-center gap-2 py-10 text-center">
              <SearchX className="size-5 text-muted-foreground" />
              <span className="text-sm font-medium">No results for “{search}”</span>
              <span className="text-xs text-muted-foreground">Try a task ID like ENG-12, or a project name.</span>
            </Command.Empty>
            <Command.Group heading="Actions" className="cmdk-group">
              <Command.Item
                className="cmdk-item"
                onSelect={() => go(`/${workspace.slug}/team/${teams[0].id}/issues`)}
              >
                <FileText className="size-4 text-muted-foreground" />
                Create or view tasks
              </Command.Item>
              <Command.Item
                className="cmdk-item"
                onSelect={() => go(`/${workspace.slug}/team/${teams[0].id}/board`)}
              >
                <LayoutDashboard className="size-4 text-muted-foreground" />
                Open board view
              </Command.Item>
            </Command.Group>
            {results.issues.length > 0 && <Command.Group heading="Tasks" className="cmdk-group">
              {results.issues.map((issue) => (
                <Command.Item
                  key={issue.id}
                  className="cmdk-item"
                  onSelect={() => {
                    selectIssue(issue.id);
                    setOpen(false);
                  }}
                >
                  <PriorityIcon priority={issue.priority} />
                  <span className="w-[4.5rem] shrink-0 font-mono text-xs text-muted-foreground">{issue.identifier}</span><WorkTypeBadge type={issue.workType} />
                  <span className="min-w-0 flex-1 truncate">{issue.title}</span>
                </Command.Item>
              ))}
            </Command.Group>}
            {results.projects.length > 0 && <Command.Group heading="Projects" className="cmdk-group">
              {results.projects.map((project) => (
                <Command.Item
                  key={project.id}
                  className="cmdk-item"
                  onSelect={() => go(`/${workspace.slug}/team/${project.teamId}/projects`)}
                >
                  <FolderKanban className="size-4 text-muted-foreground" />
                  {project.name}
                </Command.Item>
              ))}
            </Command.Group>}
            {results.teams.length > 0 && <Command.Group heading="Teams" className="cmdk-group">
              {results.teams.map((team) => (
                <Command.Item
                  key={team.id}
                  className="cmdk-item"
                  onSelect={() => go(`/${workspace.slug}/team/${team.id}/issues`)}
                >
                  <Users className="size-4 text-muted-foreground" />
                  {team.name}
                  <span className="ml-auto font-mono text-xs text-muted-foreground">{team.identifier}</span>
                </Command.Item>
              ))}
            </Command.Group>}
          </Command.List>
          <div className="hidden items-center gap-4 border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:flex">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd>
              Open
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <Kbd>C</Kbd>
              New task
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
