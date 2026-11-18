"use client";
import { validWorkParent } from "@peregrine/types";
import { effectiveCycles, workflowScope } from "@/lib/work-classification";
import { WorkTypeBadge } from "./work-type-badge";
import { WorkClassificationEditor } from "./work-classification-editor";

import { TaskEstimation } from "./task-estimation";
import { useTeamEstimation } from "@/hooks/use-team-estimation";
import { ScheduleFields } from "@/components/planning/schedule-fields";
import dynamic from "next/dynamic";
import type { IssuePriority, RelationType } from "@peregrine/types";

const TiptapEditor = dynamic(() => import("./tiptap-editor"), { ssr: false });
import { AlignLeft, ArrowUpRight, Calendar, Check, CheckSquare, Circle, Cloud, Copy, Flag, FolderOpen, GitBranch, Hash, Link2, MessageCircle, MessageSquare, Paperclip, Plus, Repeat, Tag, Trash2, Upload, Users, X } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { useRestoreFocus } from "@/hooks/use-restore-focus";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { EmptyState } from "@/components/ui/page";
import { relativeDate } from "@/lib/domain";
import { MentionTextarea } from "./mention-textarea";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { CrqRequestDialog } from "@/components/workflow/crq-request-dialog";
import { DeliverablesSection, IssueFieldInput, useTeamWorkflow } from "@/components/workflow/issue-workflow";
import { checklistPromptFor } from "@/lib/workflow/templates";
import { PriorityIcon, StatusChip } from "./issue-primitives";
import { confirmAttachmentUploadAction, getAttachmentDownloadUrlAction, requestAttachmentUploadAction } from "@/actions/attachment-actions";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const formatBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

const relationTypes: RelationType[] = ["blocks", "blocked_by", "duplicate", "related"];
const priorities: IssuePriority[] = ["Urgent", "High", "Medium", "Low", "No Priority"];

export function IssueDetailPanel() {
  const selectedIssueId = useWorkspaceStore((state) => state.selectedIssueId);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const labels = useWorkspaceStore((state) => state.labels);
  const users = useWorkspaceStore((state) => state.users);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const projects = useWorkspaceStore((state) => state.projects);
  const cycles = useWorkspaceStore((state) => state.cycles);
  const cycleIssues = useWorkspaceStore((state) => state.cycleIssues);
  const addIssueToCycle = useWorkspaceStore((state) => state.addIssueToCycle);
  const removeIssueFromCycle = useWorkspaceStore((state) => state.removeIssueFromCycle);
  const comments = useWorkspaceStore((state) => state.comments);
  const issueRelations = useWorkspaceStore((state) => state.issueRelations);
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const createIssueRelation = useWorkspaceStore((state) => state.createIssueRelation);
  const deleteIssueRelation = useWorkspaceStore((state) => state.deleteIssueRelation);
  const addComment = useWorkspaceStore((state) => state.addComment);
  const updateIssue = useWorkspaceStore((state) => state.updateIssue);
  const descriptionSaveStatus = useWorkspaceStore((state) => state.descriptionSaveStatus);
  const teams = useWorkspaceStore((state) => state.teams);
  const checklistItems = useWorkspaceStore((state) => state.checklistItems);
  const attachments = useWorkspaceStore((state) => state.attachments);
  const addChecklistItems = useWorkspaceStore((state) => state.addChecklistItems);
  const toggleChecklistItem = useWorkspaceStore((state) => state.toggleChecklistItem);
  const deleteChecklistItem = useWorkspaceStore((state) => state.deleteChecklistItem);
  const addOneDriveAttachment = useWorkspaceStore((state) => state.addOneDriveAttachment);
  const deleteAttachment = useWorkspaceStore((state) => state.deleteAttachment);
  const addFileAttachment = useWorkspaceStore((state) => state.addFileAttachment);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [comment, setComment] = useState("");
  const [labelsPending, setLabelsPending] = useState(false);
  const [mentionUserIds, setMentionUserIds] = useState<string[]>([]);
  const [oneDriveFormOpen, setOneDriveFormOpen] = useState(false);
  const [oneDriveUrl, setOneDriveUrl] = useState("");
  const [oneDriveName, setOneDriveName] = useState("");
  const [checklistInput, setChecklistInput] = useState("");
  const [crqRequestOpen, setCrqRequestOpen] = useState(false);
  const checklistInputRef = useRef<HTMLTextAreaElement>(null);
  const [checklistPending, setChecklistPending] = useState(false);
  const [checklistError, setChecklistError] = useState("");
  const checklistLines = checklistInput.split(/\r\n|\r|\n/).map(line => line.trim()).filter(Boolean);
  const [subIssueTitle, setSubIssueTitle] = useState("");
  const [relatedIssueId, setRelatedIssueId] = useState("");
  const [relationType, setRelationType] = useState<RelationType>("related");
  const [parentCandidateId, setParentCandidateId] = useState("");
  const restoreFocus = useRestoreFocus();

  const issue = issues.find((c) => c.id === selectedIssueId);
  const showPoints = useTeamEstimation(issue?.teamId);
  const workflow = useTeamWorkflow(issue?.teamId);
  const workflowTemplate = useWorkspaceStore((state) => state.teams.find((team) => team.id === issue?.teamId)?.workflowTemplate);
  const status = issue ? statuses.find((c) => c.id === issue.statusId) : null;
  const linkedCycleIds = new Set(issue ? effectiveCycles(issue, cycleIssues) : []);
  const linkedCycles = cycles.filter((cycle) => linkedCycleIds.has(cycle.id));
  const availableCycles = cycles.filter((cycle) => cycle.teamId === issue?.teamId && issue?.workType !== "epic" && issue?.workType !== "subtask" && !linkedCycleIds.has(cycle.id));
  const teamStatuses = issue ? statuses.filter((c) => c.teamId === issue.teamId && (c.workflowScope ?? "delivery") === workflowScope(issue.workType)).sort((a, b) => a.position - b.position) : [];
  const teamUserIds = new Set(
    issue ? teamMembers.filter((m) => m.teamId === issue.teamId).map((m) => m.userId) : [],
  );
  const assignableUsers = users.filter((u) => teamUserIds.has(u.id));
  const teamUsers = assignableUsers.length ? assignableUsers : users;
  const issueLabels = issue ? labels.filter((l) => issue.labelIds.includes(l.id)) : [];
  const teamLabels = issue ? labels.filter((label) => label.teamId === issue.teamId) : [];
  const issueComments = comments.filter((c) => c.issueId === issue?.id);
  const issueChecklists = checklistItems
    .filter((c) => c.issueId === issue?.id)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const issueAttachments = attachments.filter((a) => a.issueId === issue?.id);
  const parentIssue = issue ? issues.find((c) => c.id === issue.parentId) : null;
  const childIssues = issue ? issues.filter((c) => c.parentId === issue.id) : [];
  const candidateParents = issue
    ? issues.filter((c) => c.teamId === issue.teamId && c.id !== issue.id && c.projectId === issue.projectId && (!issue.workType || validWorkParent(issue.workType, c.workType ?? null)))
    : [];
  const relationRows = issue
    ? issueRelations.filter((r) => r.issueId === issue.id || r.relatedIssueId === issue.id)
    : [];


  return (
    <Dialog open={!!selectedIssueId} onOpenChange={(open) => { if (!open) selectIssue(null); }}>
      <DialogContent
        showCloseButton={false}
        {...restoreFocus}
        className="flex flex-col gap-0 overflow-hidden p-0 sm:p-0 max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-none max-md:w-screen max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0 sm:max-w-none md:h-[min(88dvh,920px)] md:w-[calc(100vw-3rem)] md:max-w-[1120px]"
      >
        {!issue ? (
          <>
            <DialogTitle className="sr-only">Task details</DialogTitle>
            <DialogDescription className="sr-only">The selected task could not be found.</DialogDescription>
            <EmptyState className="flex-1" title="Task not found" description="It may have been deleted." />
          </>
        ) : issue.id.startsWith("iss-") ? (
          <div className="space-y-3 p-6" aria-busy="true">
            <DialogTitle>{issue.title}</DialogTitle>
            <DialogDescription>Saving your task…</DialogDescription>
            <DialogClose asChild><Button variant="outline" aria-label="Close task details">Close</Button></DialogClose>
          </div>
        ) : (
          <>
            {/* Header stays pinned so the close control is always reachable, including full-screen on phones. */}
            <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-card pr-2 pl-4 sm:pl-6">
              <span className="font-mono text-xs font-medium text-muted-foreground">{issue.identifier}</span>
              <WorkTypeBadge type={issue.workType} />
              {status && <StatusChip status={status} />}
              <Button
                variant="ghost"
                size="icon-sm"
                className="ml-auto"
                aria-label="Duplicate task"
                title="Duplicate task"
                onClick={() => createIssue({
                  teamId: issue.teamId,
                  title: `${issue.title.slice(0, 493)} (copy)`,
                  description: issue.description,
                  workType: issue.workType ?? undefined,
                  statusId: issue.statusId,
                  priority: issue.priority,
                  assigneeId: issue.assigneeId,
                  assigneeIds: [...issue.assigneeIds],
                  labelIds: [...issue.labelIds],
                  projectId: issue.projectId,
                  parentId: issue.parentId,
                  plannedStart: issue.plannedStart,
                  dueDate: issue.dueDate,
                })}
              >
                <Copy className="size-4" />
              </Button>
              <DialogClose asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Close task details">
                  <X className="size-5" />
                </Button>
              </DialogClose>
            </div>

            <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:overflow-hidden">
              <div className="lg:workspace-scroll lg:min-h-0 lg:overflow-y-auto">
                <div className="space-y-5 px-4 py-4 sm:px-5">
                  <div>
                    {parentIssue && (
                      <button
                        type="button"
                        className="mb-3 inline-flex max-w-full items-center gap-1.5 rounded-md text-xs text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => selectIssue(parentIssue.id)}
                      >
                        <GitBranch className="size-3.5 shrink-0" />
                        <span className="shrink-0">Sub-task of</span>
                        <span className="truncate font-medium">{parentIssue.identifier} {parentIssue.title}</span>
                      </button>
                    )}
                    <div className="flex items-start gap-3">
                      <PriorityIcon priority={issue.priority} className="mt-1.5" />
                      <TaskTitleEditor key={issue.id} title={issue.title} onSave={(title) => updateIssue(issue.id, { title })} />
                    </div>
                    <DialogDescription className="sr-only">
                      Edit properties, description, sub-tasks, relations, checklist, attachments, and comments.
                    </DialogDescription>
                  </div>

                  <section aria-label="Properties" className="grid overflow-hidden rounded-xl border border-border md:grid-cols-2 md:[&_select]:h-8 md:[&_input]:h-8 md:[&_button]:h-8">
                    <PropCell icon={<Circle className="size-4" />} label="Status" htmlFor="detail-status">
                      <Select id="detail-status" value={issue.statusId} onChange={(e) => updateIssue(issue.id, { statusId: e.target.value })}>
                        {teamStatuses.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </Select>
                    </PropCell>
                    <PropCell icon={<Flag className="size-4" />} label="Priority" htmlFor="detail-priority">
                      <Select
                        id="detail-priority"
                        value={issue.priority}
                        onChange={(e) => updateIssue(issue.id, { priority: e.target.value as IssuePriority })}
                      >
                        {priorities.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </Select>
                    </PropCell>
                    <PropCell icon={<Users className="size-4" />} label="Assignees">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {issue.assigneeIds.map((uid) => {
                          const u = users.find((x) => x.id === uid);
                          if (!u) return null;
                          return (
                            <span key={uid} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card pr-1 pl-1 text-xs font-medium">
                              <UserAvatar user={u} size="xs" />
                              {u.name}
                              <button
                                type="button"
                                aria-label={`Remove ${u.name}`}
                                className="grid size-6 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                onClick={() => {
                                  const next = issue.assigneeIds.filter((id) => id !== uid);
                                  updateIssue(issue.id, { assigneeIds: next, assigneeId: next[0] ?? null });
                                }}
                              >
                                <X className="size-3" />
                              </button>
                            </span>
                          );
                        })}
                        {issue.assigneeIds.length === 0 && <span className="text-sm text-muted-foreground">Unassigned</span>}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" size="icon-sm" variant="ghost" className="rounded-full" aria-label="Add assignee">
                              <Plus className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-56">
                            {teamUsers
                              .filter((u) => !issue.assigneeIds.includes(u.id))
                              .map((u) => (
                                <DropdownMenuItem
                                  key={u.id}
                                  onClick={() => {
                                    const next = [...issue.assigneeIds, u.id];
                                    updateIssue(issue.id, { assigneeIds: next, assigneeId: next[0] ?? null });
                                  }}
                                >
                                  <UserAvatar user={u} size="xs" />
                                  {u.name}
                                </DropdownMenuItem>
                              ))}
                            {teamUsers.every((u) => issue.assigneeIds.includes(u.id)) && (
                              <DropdownMenuItem disabled>Everyone is assigned</DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </PropCell>
                    <PropCell icon={<FolderOpen className="size-4" />} label="Project" htmlFor="detail-project">
                      <Select
                        id="detail-project"
                        value={issue.projectId ?? "none"}
                        onChange={(e) => updateIssue(issue.id, { projectId: e.target.value === "none" ? null : e.target.value })}
                      >
                        <option value="none">No project</option>
                        {projects
                          .filter((p) => p.teamId === issue.teamId)
                          .map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                      </Select>
                    </PropCell>
                    <PropCell icon={<Repeat className="size-4" />} label="Sprint" htmlFor="detail-cycle">
                      <div className="min-w-0 space-y-2">
                        {linkedCycles.length ? (
                          <div className="flex flex-wrap gap-1.5">
                            {linkedCycles.map((cycle) => (
                              <span key={cycle.id} className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-card pl-2 text-xs">
                                <span className="truncate">{cycle.name}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Remove from ${cycle.name}`}
                                  disabled={issue.workType === "subtask"}
                            onClick={() => removeIssueFromCycle(cycle.id, issue.id)}
                                >
                                  <X className="size-3.5" />
                                </Button>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">No sprint</p>
                        )}
                        <Select
                          id="detail-cycle"
                          value=""
                          disabled={!availableCycles.length}
                          onChange={(event) => {
                            if (event.target.value) addIssueToCycle(event.target.value, issue.id);
                          }}
                        >
                          <option value="" disabled>{availableCycles.length ? "Link a sprint…" : "No available sprints"}</option>
                          {availableCycles.map((cycle) => (
                            <option key={cycle.id} value={cycle.id}>{cycle.name}</option>
                          ))}
                        </Select>
                      </div>
                    </PropCell>
                    <PropCell icon={<Calendar className="size-4" />} label="Schedule">
                      <ScheduleFields key={issue.id} kind="task" id={issue.id} start={issue.plannedStart} end={issue.dueDate} />
                    </PropCell>
                    <PropCell icon={<Tag className="size-4" />} label="Labels">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {issueLabels.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {issueLabels.map((label) => (
                              <span key={label.id} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs">
                                <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                                {label.name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">No labels</span>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label="Edit labels">
                              <Plus className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-60" aria-label="Task labels">
                            {teamLabels.map((label) => (
                              <DropdownMenuCheckboxItem
                                key={label.id}
                                checked={issue.labelIds.includes(label.id)}
                                disabled={labelsPending}
                                onCheckedChange={async (checked) => {
                                  setLabelsPending(true);
                                  try {
                                    const state = useWorkspaceStore.getState();
                                    const current = state.issues.find(task => task.id === issue.id)?.labelIds ?? [];
                                    await state.saveIssueLabels(issue.id, checked ? [...new Set([...current, label.id])] : current.filter(id => id !== label.id));
                                  } catch (error) {
                                    useWorkspaceStore.setState({ mutationError: error instanceof Error ? error.message : "Unable to save labels." });
                                  } finally { setLabelsPending(false); }
                                }}
                                onSelect={(event) => event.preventDefault()}
                              >
                                <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                                {label.name}
                              </DropdownMenuCheckboxItem>
                            ))}
                            {!teamLabels.length && <DropdownMenuItem disabled>No labels available for this team</DropdownMenuItem>}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </PropCell>
                    {showPoints && (
                      <PropCell icon={<Hash className="size-4" />} label="Story points">
                        <TaskEstimation issue={issue} />
                      </PropCell>
                    )}
                    {(issue.workType === "epic" ? [] : workflow.fields).map((field) => (
                      <PropCell key={field.id} icon={<Hash className="size-4" />} label={field.name} htmlFor={`detail-field-${field.id}`}>
                        <IssueFieldInput issueId={issue.id} field={field} id={`detail-field-${field.id}`} />
                      </PropCell>
                    ))}
                  </section>

                  <section aria-labelledby="detail-description">
                    <SectionTitle id="detail-description" icon={<AlignLeft className="size-4" />}>Description</SectionTitle>
                    <TiptapEditor
                      key={issue.id}
                      issueId={issue.id}
                      onImageUploaded={addFileAttachment}
                      value={issue?.description ?? ""}
                      // Archived teams reject every write server-side ("Archived teams cannot be edited."), so do not offer editing.
                      editable={!teams.find((team) => team.id === issue.teamId)?.archived}
                      saveStatus={descriptionSaveStatus[issue.id]}
                      onChange={(text) => issue && updateIssue(issue.id, { description: text })}
                    />
                  </section>

                  {issue.workType !== "epic" && <DeliverablesSection issue={issue} />}
                  {issue.workType && <WorkClassificationEditor key={`${issue.id}:${issue.workType}:${issue.parentId}:${issue.statusId}`} issue={issue} />}

                  <section aria-labelledby="detail-subtasks">
                    <SectionTitle id="detail-subtasks" icon={<GitBranch className="size-4" />} meta={`${childIssues.length}`}>{issue.workType === "epic" ? "Delivery items" : "Sub-tasks"}</SectionTitle>
                    {candidateParents.length > 0 && (
                      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <Select aria-label="Parent task" value={parentCandidateId} onChange={(e) => setParentCandidateId(e.target.value)}>
                          <option value="">Choose parent…</option>
                          {candidateParents.map((c) => (
                            <option key={c.id} value={c.id}>{c.identifier} {c.title}</option>
                          ))}
                        </Select>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!parentCandidateId}
                          onClick={() => {
                            if (parentCandidateId) {
                              updateIssue(issue.id, { parentId: parentCandidateId });
                              setParentCandidateId("");
                            }
                          }}
                        >
                          Set parent
                        </Button>
                      </div>
                    )}
                    {childIssues.length > 0 && (
                      <ul className="mb-3 overflow-hidden rounded-xl border border-border">
                        {childIssues.map((child) => {
                          const childStatus = statuses.find((s) => s.id === child.statusId);
                          return (
                            <li key={child.id} className="flex min-h-12 flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 last:border-b-0 sm:flex-nowrap">
                              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: childStatus?.color ?? "var(--muted-foreground)" }} aria-hidden />
                              <span className="shrink-0 font-mono text-xs text-muted-foreground">{child.identifier}</span>
                              <button
                                type="button"
                                className="min-w-0 flex-1 truncate rounded-md text-left text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={() => selectIssue(child.id)}
                              >
                                {child.title}
                              </button>
                              <Select
                                aria-label={`Assignee for ${child.identifier}`}
                                value={child.assigneeIds[0] ?? "none"}
                                onChange={(e) => {
                                  const id = e.target.value === "none" ? null : e.target.value;
                                  updateIssue(child.id, { assigneeId: id, assigneeIds: id ? [id] : [] });
                                }}
                                className="w-36 shrink-0 md:h-9"
                              >
                                <option value="none">Unassigned</option>
                                {teamUsers.map((u) => (
                                  <option key={u.id} value={u.id}>{u.name}</option>
                                ))}
                              </Select>
                              <Button size="icon-sm" variant="ghost" aria-label={`Open ${child.identifier}`} onClick={() => selectIssue(child.id)}>
                                <ArrowUpRight className="size-4" />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Detach ${child.identifier} from this task`}
                                onClick={() => updateIssue(child.id, { parentId: null, ...(child.workType === "subtask" ? { workType: "task" as const } : {}) })}
                              >
                                <X className="size-4" />
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {issue.workType !== "subtask" && <form
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const backlog = statuses.find(s => s.teamId === issue.teamId && s.workflowScope !== "epic" && s.type === "backlog");
                        if (!subIssueTitle.trim() || !backlog) return;
                        createIssue({
                          teamId: issue.teamId,
                          title: subIssueTitle.trim(),
                          priority: "Medium",
                          statusId: backlog.id,
                          assigneeId: issue.assigneeId,
                          projectId: issue.projectId,
                          parentId: issue.id,
                          ...(issue.workType ? { workType: issue.workType === "epic" ? "story" as const : "subtask" as const } : {}),
                        });
                        setSubIssueTitle("");
                      }}
                    >
                      <Input
                        value={subIssueTitle}
                        onChange={(e) => setSubIssueTitle(e.target.value)}
                        placeholder="New sub-task title"
                        aria-label="New sub-task title"
                      />
                      <Button type="submit" variant="outline" className="gap-2">
                        <Plus className="size-4" />
                        Add
                      </Button>
                    </form>}
                  </section>

                  <section aria-labelledby="detail-relations">
                    <SectionTitle id="detail-relations" icon={<Link2 className="size-4" />} meta={`${relationRows.length}`}>Relations</SectionTitle>
                    {relationRows.length > 0 ? (
                      <ul className="mb-3 overflow-hidden rounded-xl border border-border">
                        {relationRows.map((relation) => {
                          const other = issues.find((c) =>
                            c.id === (relation.issueId === issue.id ? relation.relatedIssueId : relation.issueId),
                          );
                          return (
                            <li key={relation.id} className="flex min-h-12 items-center gap-2 border-b border-border px-3 py-1.5 last:border-b-0">
                              <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                {relation.type.replace("_", " ")}
                              </span>
                              <button
                                type="button"
                                className="min-w-0 flex-1 truncate rounded-md text-left text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={() => other && selectIssue(other.id)}
                              >
                                {other ? `${other.identifier} ${other.title}` : "Missing task"}
                              </button>
                              <Button size="icon-sm" variant="ghost" aria-label="Remove relation" onClick={() => deleteIssueRelation(relation.id)}>
                                <Trash2 className="size-4" />
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mb-3 text-sm text-muted-foreground">No relations yet.</p>
                    )}
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
                      <Select aria-label="Related task" value={relatedIssueId} onChange={(e) => setRelatedIssueId(e.target.value)}>
                        <option value="">Choose a task…</option>
                        {issues
                          .filter((c) => c.teamId === issue.teamId && c.id !== issue.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>{c.identifier} {c.title}</option>
                          ))}
                      </Select>
                      <Select aria-label="Relation type" value={relationType} onChange={(e) => setRelationType(e.target.value as RelationType)}>
                        {relationTypes.map((t) => (
                          <option key={t} value={t}>{t.replace("_", " ")}</option>
                        ))}
                      </Select>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!relatedIssueId}
                        onClick={() => {
                          if (!relatedIssueId) return;
                          createIssueRelation({ issueId: issue.id, relatedIssueId, type: relationType });
                          setRelatedIssueId("");
                        }}
                      >
                        Link
                      </Button>
                    </div>
                  </section>

                  <section aria-labelledby="detail-checklist">
                    <SectionTitle
                      id="detail-checklist"
                      icon={<CheckSquare className="size-4" />}
                      meta={issueChecklists.length > 0 ? `${issueChecklists.filter((i) => i.checked).length}/${issueChecklists.length}` : undefined}
                    >
                      Checklist
                    </SectionTitle>
                    {issueChecklists.length > 0 && (
                      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="progress-fill h-full rounded-full bg-primary"
                          style={{ width: `${Math.round((issueChecklists.filter((i) => i.checked).length / issueChecklists.length) * 100)}%` }}
                        />
                      </div>
                    )}
                    <ul className="space-y-0.5">
                      {issueChecklists.map((item) => {
                        const prompt = checklistPromptFor(workflowTemplate, item.text);
                        return (
                        <li key={item.id} className="group flex min-h-11 items-center gap-3 rounded-lg px-2 transition-colors duration-150 hover:bg-muted/60 md:min-h-10">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.checked}
                            onClick={() => {
                              toggleChecklistItem(item.id);
                              if (!item.checked && prompt === "crq-request") setCrqRequestOpen(true);
                            }}
                            className={cn(
                              "grid size-5 shrink-0 place-items-center rounded-md border border-input bg-card transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              item.checked && "border-primary bg-primary",
                            )}
                            aria-label={item.text}
                          >
                            {item.checked && <Check className="size-3.5 text-primary-foreground" />}
                          </button>
                          <span className={cn("flex-1 text-sm", item.checked && "text-muted-foreground line-through")}>
                            {item.text}
                          </span>
                          {prompt === "crq-request" && (
                            <Button size="icon-sm" variant="ghost" aria-label="Draft CRQ request message" onClick={() => setCrqRequestOpen(true)}>
                              <MessageCircle className="size-4" />
                            </Button>
                          )}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                            aria-label={`Delete checklist item ${item.text}`}
                            onClick={() => deleteChecklistItem(item.id)}
                          >
                            <X className="size-4" />
                          </Button>
                        </li>
                        );
                      })}
                    </ul>
                    <CrqRequestDialog issue={issue} open={crqRequestOpen} onOpenChange={setCrqRequestOpen} />
                    <form
                      className="mt-2 flex gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (checklistPending || !checklistLines.length) return;
                        if (checklistLines.length > 200 || checklistLines.some(line => line.length > 2000)) {
                          setChecklistError("Add up to 200 items at once, with at most 2,000 characters per item.");
                          return;
                        }
                        setChecklistPending(true);
                        setChecklistError("");
                        try {
                          await addChecklistItems(issue.id, checklistLines);
                          setChecklistInput("");
                        } catch {
                          setChecklistError("Unable to add checklist items. Your list is kept here; please try again.");
                        } finally {
                          setChecklistPending(false);
                          requestAnimationFrame(() => checklistInputRef.current?.focus());
                        }
                      }}
                    >
                      <Textarea
                        ref={checklistInputRef}
                        value={checklistInput}
                        disabled={checklistPending}
                        onChange={(e) => setChecklistInput(e.target.value)}
                        placeholder="Add items, one per line…"
                        aria-label="New checklist item"
                        aria-describedby="checklist-input-help"
                      />
                      <Button type="submit" variant="outline" disabled={checklistPending || !checklistLines.length}>
                        {checklistPending ? "Adding…" : checklistLines.length > 1 ? `Add ${checklistLines.length} items` : "Add"}
                      </Button>
                    </form>
                    <p id="checklist-input-help" className="mt-2 text-xs text-muted-foreground">Paste a list with one item per line, then click Add. Blank lines are ignored.</p>
                    {checklistError && <p role="alert" className="mt-2 text-sm text-destructive">{checklistError}</p>}
                  </section>

                  <section aria-labelledby="detail-attachments">
                    <SectionTitle id="detail-attachments" icon={<Paperclip className="size-4" />} meta={issueAttachments.length ? `${issueAttachments.length}` : undefined}>
                      Attachments
                    </SectionTitle>
                    {issueAttachments.length > 0 && (
                      <ul className="mb-3 overflow-hidden rounded-xl border border-border">
                        {issueAttachments.map((att) => (
                          <li key={att.id} className="flex min-h-12 items-center gap-2.5 border-b border-border px-3 py-1.5 last:border-b-0">
                            {att.type === "file" ? <Paperclip className="size-4 shrink-0 text-muted-foreground" /> : <Cloud className="size-4 shrink-0 text-priority-low" />}
                            {att.type === "file" ? (
                              <button
                                type="button"
                                className="min-w-0 flex-1 truncate rounded-md text-left text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={async () => {
                                  setUploadError("");
                                  try {
                                    window.open(await getAttachmentDownloadUrlAction(att.id), "_blank", "noopener,noreferrer");
                                  } catch {
                                    setUploadError("Unable to download this file. Please try again.");
                                  }
                                }}
                              >
                                {att.name}
                              </button>
                            ) : (
                              <a
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-w-0 flex-1 truncate rounded-md text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {att.name}
                              </a>
                            )}
                            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {att.type === "file" ? (att.size ? formatBytes(att.size) : "File") : "Document link"}
                            </span>
                            <Button size="icon-sm" variant="ghost" aria-label={`Remove ${att.name}`} onClick={() => deleteAttachment(att.id)}>
                              <Trash2 className="size-4" />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      aria-label="Upload a file attachment"
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file || uploading) return;
                        if (file.size > MAX_UPLOAD_BYTES) {
                          setUploadError(`Files can be at most ${formatBytes(MAX_UPLOAD_BYTES)}.`);
                          return;
                        }
                        setUploading(true);
                        setUploadError("");
                        try {
                          const meta = { name: file.name, size: file.size, mimeType: file.type || "application/octet-stream" };
                          const { key, uploadUrl } = await requestAttachmentUploadAction(issue.id, meta);
                          const response = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": meta.mimeType } });
                          if (!response.ok) throw new Error("upload failed");
                          addFileAttachment(await confirmAttachmentUploadAction(issue.id, key, meta));
                        } catch {
                          setUploadError("Unable to upload this file. Check your connection and try again.");
                        } finally {
                          setUploading(false);
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="mb-2 w-full justify-start gap-2 border-dashed text-muted-foreground"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="size-4" />
                      {uploading ? "Uploading…" : "Upload file"}
                    </Button>
                    {uploadError && <p role="alert" className="mb-2 text-sm text-destructive">{uploadError}</p>}
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start gap-2 border-dashed text-muted-foreground"
                      aria-expanded={oneDriveFormOpen}
                      onClick={() => setOneDriveFormOpen((v) => !v)}
                    >
                      <Cloud className="size-4" />
                      Link SharePoint document
                    </Button>
                    {oneDriveFormOpen && (
                      <form
                        className="mt-3 space-y-2 rounded-xl border border-border bg-muted/40 p-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!oneDriveUrl.trim() || !oneDriveName.trim()) return;
                          addOneDriveAttachment(issue.id, oneDriveUrl, oneDriveName);
                          setOneDriveUrl("");
                          setOneDriveName("");
                          setOneDriveFormOpen(false);
                        }}
                      >
                        <Input
                          placeholder="SharePoint, OneDrive, or document URL"
                          aria-label="SharePoint, OneDrive, or document URL"
                          value={oneDriveUrl}
                          onChange={(e) => setOneDriveUrl(e.target.value)}
                        />
                        <Input
                          placeholder="Display name (e.g. Q3 Report.xlsx)"
                          aria-label="Attachment display name"
                          value={oneDriveName}
                          onChange={(e) => setOneDriveName(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <Button type="submit" disabled={!oneDriveUrl.trim() || !oneDriveName.trim()}>
                            Link
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setOneDriveFormOpen(false);
                              setOneDriveUrl("");
                              setOneDriveName("");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    )}
                  </section>
                </div>
              </div>

              <aside aria-label="Activity" className="flex flex-col border-t border-border bg-muted/30 lg:min-h-0 lg:border-t-0 lg:border-l">
                <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
                  <MessageSquare className="size-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold">Activity</h3>
                  <span className="ml-auto text-xs text-muted-foreground">{issueComments.length} comments</span>
                </div>
                <div className="p-4 lg:workspace-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  {issueComments.length === 0 ? (
                    <EmptyState
                      className="px-2 py-8"
                      title="No comments yet"
                      description="Ask a question or share an update. Type @ to mention a teammate."
                    />
                  ) : (
                    <ol className="space-y-3">
                      {issueComments.map((item) => {
                        const author = users.find((u) => u.id === item.userId);
                        return (
                          <li key={item.id} className="rounded-xl border border-border bg-card p-3">
                            <div className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                              <UserAvatar user={author} size="sm" />
                              <span className="font-medium text-foreground">{author?.name ?? "Unknown"}</span>
                              <span>· {relativeDate(item.createdAt)}</span>
                            </div>
                            <p className="text-sm leading-5 break-words whitespace-pre-wrap">{item.body}</p>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
                <form
                  className="shrink-0 border-t border-border bg-card p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addComment(issue.id, comment, mentionUserIds.filter((id) => users.some((u) => u.id === id && comment.includes(`@${u.name}`))));
                    setMentionUserIds([]);
                    setComment("");
                  }}
                >
                  <label htmlFor="detail-comment" className="sr-only">Comment</label>
                  <MentionTextarea
                    id="detail-comment"
                    value={comment}
                    onChange={setComment}
                    onMention={(user) => setMentionUserIds((ids) => [...new Set([...ids, user.id])])}
                    placeholder="Write a comment… type @ to mention"
                    className="mb-3 min-h-20 text-sm"
                    users={teamUsers}
                  />
                  <Button type="submit" disabled={!comment.trim()}>
                    Comment
                  </Button>
                </form>
              </aside>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TaskTitleEditor({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  function finishEditing() {
    setEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  }

  return (
    <div className="min-w-0 flex-1">
      <DialogTitle aria-label={title} className={cn("text-xl leading-7 font-semibold tracking-tight break-words", editing && "sr-only")}>
        {editing ? title : (
          <button
            ref={editButtonRef}
            type="button"
            aria-label="Rename task"
            className="w-full rounded-md text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => { setDraft(title); setEditing(true); }}
          >
            {title}
          </button>
        )}
      </DialogTitle>
      {editing && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            const nextTitle = draft.trim();
            if (!nextTitle || nextTitle.length > 500) return;
            if (nextTitle !== title) onSave(nextTitle);
            finishEditing();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              finishEditing();
            }
          }}
        >
          <Input
            autoFocus
            aria-label="Task name"
            value={draft}
            maxLength={500}
            required
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => event.target.select()}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!draft.trim()}>Save name</Button>
            <Button type="button" size="sm" variant="ghost" onClick={finishEditing}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}

function SectionTitle({ id, icon, meta, children }: { id: string; icon: ReactNode; meta?: string; children: ReactNode }) {
  return (
    <h3 id={id} className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-tight">
      <span className="text-muted-foreground">{icon}</span>
      {children}
      {meta && <span className="ml-auto text-xs font-medium text-muted-foreground tabular-nums">{meta}</span>}
    </h3>
  );
}

function PropCell({ icon, label, htmlFor, children }: {
  icon: ReactNode;
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const LabelTag = htmlFor ? "label" : "span";

  return (
    <div className="flex min-h-12 min-w-0 items-center gap-2 border-b border-border px-3 py-1 md:min-h-10 md:[&:nth-last-child(-n+2)]:border-b-0 md:odd:border-r">
      <LabelTag htmlFor={htmlFor} className="flex w-20 shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </LabelTag>
      <div className="min-w-0 flex-1 text-sm">{children}</div>
    </div>
  );
}

const Select = NativeSelect;
