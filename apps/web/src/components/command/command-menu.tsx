"use client";

import { Command } from "cmdk";
import { FileText, FolderKanban, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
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
      <DialogContent className="overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search tasks, projects, teams, saved filters, and navigation actions.
        </DialogDescription>
        <Command className="bg-popover text-popover-foreground" shouldFilter={false}>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 text-muted-foreground" />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder="Search tasks, projects, teams, or actions"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Command.List className="workspace-scroll max-h-[min(70dvh,420px)] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
              No command found.
            </Command.Empty>
            <Command.Group heading="Actions" className="cmdk-group">
              <Command.Item
                className="cmdk-item"
                onSelect={() => go(`/${workspace.slug}/team/${teams[0].id}/issues`)}
              >
                <FileText className="size-4" />
                Create or view tasks
              </Command.Item>
              <Command.Item
                className="cmdk-item"
                onSelect={() => go(`/${workspace.slug}/team/${teams[0].id}/board`)}
              >
                <FolderKanban className="size-4" />
                Open board view
              </Command.Item>
            </Command.Group>
            <Command.Group heading="Tasks" className="cmdk-group">
              {results.issues.map((issue) => (
                <Command.Item
                  key={issue.id}
                  className="cmdk-item"
                  onSelect={() => {
                    selectIssue(issue.id);
                    setOpen(false);
                  }}
                >
                  <FileText className="size-4" />
                  <span className="font-mono text-xs text-muted-foreground">{issue.identifier}</span>
                  {issue.title}
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Group heading="Projects" className="cmdk-group">
              {results.projects.map((project) => (
                <Command.Item
                  key={project.id}
                  className="cmdk-item"
                  onSelect={() => go(`/${workspace.slug}/team/${project.teamId}/projects`)}
                >
                  <FolderKanban className="size-4" />
                  {project.name}
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Group heading="Teams" className="cmdk-group">
              {results.teams.map((team) => (
                <Command.Item
                  key={team.id}
                  className="cmdk-item"
                  onSelect={() => go(`/${workspace.slug}/team/${team.id}/issues`)}
                >
                  <Users className="size-4" />
                  {team.name}
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
