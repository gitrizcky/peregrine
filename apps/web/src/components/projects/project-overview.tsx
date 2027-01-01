"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Project, ProjectStatus } from "@peregrine/types";
import { Archive, CalendarDays, FolderKanban, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { PriorityIcon } from "@/components/issues/issue-primitives";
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
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { EmptyState, PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { projectProgress, relativeDate } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const projectStatuses: ProjectStatus[] = ["Planned", "In Progress", "Completed", "Cancelled"];
type ProjectFormValues = Omit<Project, "id">;

const statusTone: Record<ProjectStatus, string> = {
  Planned: "border-transparent bg-muted text-muted-foreground",
  "In Progress": "border-transparent bg-accent text-accent-foreground",
  Completed: "border-transparent bg-primary text-primary-foreground",
  Cancelled: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function ProjectOverview({ teamId }: { teamId: string }) {
  const ready = useWorkspaceReady();
  const router=useRouter();
  const workspaceSlug=useWorkspaceStore(state=>state.workspace.slug);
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

  if (!ready) {
    return <PageSkeleton variant="cards" />;
  }

  return (
    <div className="workspace-scroll h-full overflow-y-auto">
      <PageHeader
        title="Projects"
        count={teamProjects.length}
        description="Track initiatives, owners, and progress toward each target date."
        actions={
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="size-4" />
                New project
              </Button>
            </DialogTrigger>
            {createOpen && (
              <ProjectDialogContent
                title="Create project"
                description="Create a project for this team."
                teamId={teamId}
                leadId={users[0]?.id ?? ""}
                onSubmit={async (project, openSchedule) => {
                  const created=await createProject(project);
                  setCreateOpen(false);
                  if(openSchedule) router.push(`/${workspaceSlug}/team/${teamId}/projects/${created.id}/schedule`);
                }}
              />
            )}
          </Dialog>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 pb-8 sm:px-6 xl:grid-cols-2">
        {teamProjects.map((project) => {
          const progress = projectProgress(project, issues, statuses);
          const projectIssues = issues.filter((issue) => issue.projectId === project.id);
          const doneCount = projectIssues.filter((issue) => {
            const type = statuses.find((status) => status.id === issue.statusId)?.type;
            return type === "completed";
          }).length;
          const lead = users.find((user) => user.id === project.leadId);
          const headingId = `project-${project.id}`;

          return (
            <Panel key={project.id} aria-labelledby={headingId} className="flex flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-sm font-semibold text-accent-foreground uppercase">
                  {project.name.slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id={headingId} className="min-w-0 truncate text-base leading-6 font-semibold tracking-tight">
                      {project.name}
                    </h2>
                    <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", statusTone[project.status])}>
                      {project.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {project.description || "No description yet."}
                  </p>
                </div>
                <ProjectActions
                  project={project}
                  onArchive={() => updateProject(project.id, { status: "Cancelled" })}
                  onDelete={() => deleteProject(project.id)}
                  onUpdate={(patch) => updateProject(project.id, patch)}
                />
              </div>

              <Button asChild variant="outline" size="sm" className="mt-4 self-start"><Link href={`/${workspaceSlug}/team/${teamId}/projects/${project.id}/schedule`}>Schedule</Link></Button>

              <dl className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Lead</dt>
                  <dd className="mt-1 flex min-w-0 items-center gap-1.5 text-sm font-medium">
                    <UserAvatar user={lead} size="xs" />
                    <span className="truncate">{lead?.name ?? "No lead"}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Target</dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                    <CalendarDays className="size-3.5 text-muted-foreground" />
                    {project.targetDate ? relativeDate(project.targetDate) : "No target date"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Tasks</dt>
                  <dd className="mt-1 text-sm font-medium tabular-nums">
                    {doneCount}/{projectIssues.length} done
                  </dd>
                </div>
              </dl>

              <div className="mt-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Progress</span>
                  <span className="tabular-nums text-muted-foreground">{progress}%</span>
                </div>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label={`${project.name} progress`}
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="progress-fill h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="mt-5 overflow-hidden rounded-xl border border-border">
                {projectIssues.slice(0, 5).map((issue) => {
                  const status = statuses.find((candidate) => candidate.id === issue.statusId);
                  return (
                    <button
                      key={issue.id}
                      type="button"
                      aria-haspopup="dialog"
                      className="flex min-h-11 w-full items-center gap-2.5 border-b border-border px-3 text-left text-sm transition-colors duration-150 outline-none last:border-b-0 hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      onClick={() => selectIssue(issue.id)}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: status?.color }} aria-hidden />
                      <span className="w-[4.5rem] shrink-0 font-mono text-xs text-muted-foreground">{issue.identifier}</span>
                      <span className="min-w-0 flex-1 truncate">{issue.title}</span>
                      <PriorityIcon priority={issue.priority} className="size-3.5" />
                    </button>
                  );
                })}
                {projectIssues.length > 5 && (
                  <p className="border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
                    +{projectIssues.length - 5} more linked tasks
                  </p>
                )}
                {!projectIssues.length && (
                  <p className="px-3 py-4 text-sm text-muted-foreground">No linked tasks yet. Assign tasks to this project from their details.</p>
                )}
              </div>
            </Panel>
          );
        })}
        {!teamProjects.length && (
          <Panel className="xl:col-span-2">
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Group related tasks into a project to track progress toward a target date."
              action={
                <Button className="gap-2" onClick={() => setCreateOpen(true)}>
                  <Plus className="size-4" />
                  New project
                </Button>
              }
            />
          </Panel>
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
  onUpdate: (patch: Partial<Omit<Project, "id" | "teamId">>) => Promise<void>;
  project: Project;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={`Edit ${project.name}`}>
            <Pencil className="size-4" />
          </Button>
        </DialogTrigger>
        {open && (
          <ProjectDialogContent
            title="Edit project"
            description="Update project details and status."
            project={project}
            teamId={project.teamId}
            leadId={project.leadId}
            onSubmit={async (patch) => {
              await onUpdate({
                name: patch.name,
                description: patch.description,
                status: patch.status,
                leadId: patch.leadId,
                targetDate: patch.targetDate,
                plannedStart: patch.plannedStart,
              });
              setOpen(false);
            }}
          />
        )}
      </Dialog>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={`More actions for ${project.name}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={onArchive} disabled={project.status === "Cancelled"}>
            <Archive />
            Archive
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 />
            Delete project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
  onSubmit: (project: ProjectFormValues, openSchedule?: boolean) => Promise<void>;
  project?: Project;
  teamId: string;
  title: string;
}) {
  const users = useWorkspaceStore((state) => state.users);
  const [name, setName] = useState(project?.name ?? "");
  const [projectDescription, setProjectDescription] = useState(project?.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? "Planned");
  const [selectedLeadId, setSelectedLeadId] = useState(project?.leadId ?? leadId);
  const [targetDate, setTargetDate] = useState(project ? project.targetDate ?? "" : new Date().toISOString().slice(0, 10));

  const [plannedStart, setPlannedStart] = useState(project?.plannedStart ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(openSchedule=false) {
    if (!name.trim() || !selectedLeadId) {
      return;
    }

    if (pending) return;
    if (plannedStart && targetDate && plannedStart > targetDate) { setError("Start date must be on or before the target date."); return; }
    setPending(true); setError("");
    try { await onSubmit({
      plannedStart: plannedStart || null,
      teamId,
      name: name.trim(),
      description: projectDescription.trim(),
      status,
      leadId: selectedLeadId,
      targetDate: targetDate || null,
    }, openSchedule); } catch { setError("Unable to save project. Check the dates and try again."); } finally { setPending(false); }
  }

  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Name" htmlFor="project-name">
          <Input id="project-name" placeholder="Project name" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
        </Field>
        <Field label="Description" htmlFor="project-description">
          <Textarea
            id="project-description"
            placeholder="What is this project about?"
            value={projectDescription}
            onChange={(event) => setProjectDescription(event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Status" htmlFor="project-status">
            <NativeSelect id="project-status" value={status} onChange={(event) => setStatus(event.target.value as ProjectStatus)}>
              {projectStatuses.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Lead" htmlFor="project-lead">
            <NativeSelect id="project-lead" value={selectedLeadId} onChange={(event) => setSelectedLeadId(event.target.value)}>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Target date" htmlFor="project-target">
            <Input id="project-target" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
          </Field>
        </div>
        <Field label="Planned start" htmlFor="project-start"><Input id="project-start" type="date" value={plannedStart} onChange={e => setPlannedStart(e.target.value)} /></Field>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          {!project && <Button type="button" variant="outline" disabled={pending || !name.trim()} onClick={()=>void submit(true)}>Create and draft WBS</Button>}
          <Button type="submit" disabled={pending || !name.trim()}>
            Save project
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
