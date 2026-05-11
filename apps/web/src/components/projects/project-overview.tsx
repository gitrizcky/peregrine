"use client";

import type { Project, ProjectStatus } from "@peregrine/types";
import { Archive, CalendarDays, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import type { ComponentProps } from "react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { projectProgress, relativeDate } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const projectStatuses: ProjectStatus[] = ["Planned", "In Progress", "Completed", "Cancelled"];
type ProjectFormValues = Omit<Project, "id">;

export function ProjectOverview({ teamId }: { teamId: string }) {
  const projects = useWorkspaceStore((state) => state.projects);
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const users = useWorkspaceStore((state) => state.users);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const createProject = useWorkspaceStore((state) => state.createProject);
  const updateProject = useWorkspaceStore((state) => state.updateProject);
  const deleteProject = useWorkspaceStore((state) => state.deleteProject);
  const teamProjects = projects.filter((project) => project.teamId === teamId);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="workspace-scroll h-full overflow-auto">
      <div className="linear-panel sticky top-0 z-20 flex items-center gap-2 border-b px-3 py-3 sm:px-4">
        <div>
          <h2 className="text-sm font-medium">Projects</h2>
          <p className="text-xs text-muted-foreground">{teamProjects.length} tracked initiatives</p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button className="ml-auto gap-2" size="sm">
              <Plus className="size-4" />
              Project
            </Button>
          </DialogTrigger>
          <ProjectDialogContent
            title="Create project"
            description="Create a project for this team."
            teamId={teamId}
            leadId={users[0]?.id ?? ""}
            onSubmit={(project) => {
              createProject(project);
              setCreateOpen(false);
            }}
          />
        </Dialog>
      </div>

      <div className="grid gap-3 p-3 sm:p-4 xl:grid-cols-2">
        {teamProjects.map((project) => {
          const progress = projectProgress(project, issues, statuses);
          const projectIssues = issues.filter((issue) => issue.projectId === project.id);
          const lead = users.find((user) => user.id === project.leadId);

          return (
            <article key={project.id} className="rounded-lg border border-border/70 bg-card/90 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                  {project.name.slice(0, 2)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-base font-semibold">{project.name}</h2>
                    <Badge variant="secondary" className="rounded-md">
                      {project.status}
                    </Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{project.description}</p>
                </div>
                <ProjectActions
                  project={project}
                  onArchive={() => updateProject(project.id, { status: "Cancelled" })}
                  onDelete={() => deleteProject(project.id)}
                  onUpdate={(patch) => updateProject(project.id, patch)}
                />
              </div>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>{progress}% completed</span>
                <span>{projectIssues.length} linked tasks</span>
              </div>

              <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <UserRound className="size-3" />
                  {lead?.name ?? "No lead"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3" />
                  Target {relativeDate(project.targetDate)}
                </span>
              </div>

              <div className="mt-4 divide-y divide-border/70 overflow-hidden rounded-lg border border-border/70 bg-background/45">
                {projectIssues.slice(0, 5).map((issue) => (
                  <Button
                    key={issue.id}
                    variant="ghost"
                    className="h-10 w-full justify-start rounded-none font-normal"
                    onClick={() => selectIssue(issue.id)}
                  >
                    <span className="mr-3 font-mono text-xs text-muted-foreground">{issue.identifier}</span>
                    <span className="truncate">{issue.title}</span>
                  </Button>
                ))}
                {!projectIssues.length && (
                  <div className="px-3 py-4 text-sm text-muted-foreground">No linked tasks.</div>
                )}
              </div>
            </article>
          );
        })}
        {!teamProjects.length && (
          <div className="rounded-md border border-dashed border-border/70 p-8 text-center text-sm text-muted-foreground xl:col-span-2">
            No projects yet.
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectActions({
  onArchive,
  onDelete,
  onUpdate,
  project,
}: {
  onArchive: () => void;
  onDelete: () => void;
  onUpdate: (patch: Partial<Omit<Project, "id" | "teamId">>) => void;
  project: Project;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center gap-1">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button type="button" size="icon-sm" variant="ghost">
            <Pencil className="size-4" />
          </Button>
        </DialogTrigger>
        <ProjectDialogContent
          title="Edit project"
          description="Update project metadata and status."
          project={project}
          teamId={project.teamId}
          leadId={project.leadId}
          onSubmit={(patch) => {
            onUpdate({
              name: patch.name,
              description: patch.description,
              status: patch.status,
              leadId: patch.leadId,
              targetDate: patch.targetDate,
            });
            setOpen(false);
          }}
        />
      </Dialog>
      <Button type="button" size="icon-sm" variant="ghost" onClick={onArchive}>
        <Archive className="size-4" />
      </Button>
      <Button type="button" size="icon-sm" variant="destructive" onClick={onDelete}>
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

function ProjectDialogContent({
  description,
  leadId,
  onSubmit,
  project,
  teamId,
  title,
}: {
  description: string;
  leadId: string;
  onSubmit: (project: ProjectFormValues) => void;
  project?: Project;
  teamId: string;
  title: string;
}) {
  const users = useWorkspaceStore((state) => state.users);
  const [name, setName] = useState(project?.name ?? "");
  const [projectDescription, setProjectDescription] = useState(project?.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? "Planned");
  const [selectedLeadId, setSelectedLeadId] = useState(project?.leadId ?? leadId);
  const [targetDate, setTargetDate] = useState(project?.targetDate ?? new Date().toISOString().slice(0, 10));

  function submit() {
    if (!name.trim() || !selectedLeadId || !targetDate) {
      return;
    }

    onSubmit({
      teamId,
      name: name.trim(),
      description: projectDescription.trim(),
      status,
      leadId: selectedLeadId,
      targetDate,
    });
  }

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <Input placeholder="Project name" value={name} onChange={(event) => setName(event.target.value)} />
        <Textarea
          placeholder="Description"
          value={projectDescription}
          onChange={(event) => setProjectDescription(event.target.value)}
        />
        <div className="grid gap-2 md:grid-cols-3">
          <Select value={status} onChange={(event) => setStatus(event.target.value as ProjectStatus)}>
            {projectStatuses.map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </Select>
          <Select value={selectedLeadId} onChange={(event) => setSelectedLeadId(event.target.value)}>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
          <Input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
        </div>
        <Button type="button" className="w-full" onClick={submit}>
          Save project
        </Button>
      </div>
    </DialogContent>
  );
}

function Select(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn("native-select", props.className)}
    />
  );
}
