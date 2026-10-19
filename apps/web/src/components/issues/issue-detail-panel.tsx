"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { IssuePriority, RelationType } from "@peregrine/types";
import { ArrowUpRight, Calendar, Check, CheckSquare, Circle, Cloud, File, Flag, FolderOpen, GitBranch, Link2, Paperclip, Plus, Trash2, User, Users, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { relativeDate, userInitials } from "@/lib/domain";
import { MentionTextarea } from "./mention-textarea";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { PriorityIcon, StatusChip } from "./issue-primitives";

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
  const comments = useWorkspaceStore((state) => state.comments);
  const issueRelations = useWorkspaceStore((state) => state.issueRelations);
  const createIssue = useWorkspaceStore((state) => state.createIssue);
  const createIssueRelation = useWorkspaceStore((state) => state.createIssueRelation);
  const deleteIssueRelation = useWorkspaceStore((state) => state.deleteIssueRelation);
  const addComment = useWorkspaceStore((state) => state.addComment);
  const updateIssue = useWorkspaceStore((state) => state.updateIssue);
  const checklistItems = useWorkspaceStore((state) => state.checklistItems);
  const attachments = useWorkspaceStore((state) => state.attachments);
  const addChecklistItem = useWorkspaceStore((state) => state.addChecklistItem);
  const toggleChecklistItem = useWorkspaceStore((state) => state.toggleChecklistItem);
  const deleteChecklistItem = useWorkspaceStore((state) => state.deleteChecklistItem);
  const addAttachment = useWorkspaceStore((state) => state.addAttachment);
  const addOneDriveAttachment = useWorkspaceStore((state) => state.addOneDriveAttachment);
  const deleteAttachment = useWorkspaceStore((state) => state.deleteAttachment);
  const [comment, setComment] = useState("");
  const [oneDriveFormOpen, setOneDriveFormOpen] = useState(false);
  const [oneDriveUrl, setOneDriveUrl] = useState("");
  const [oneDriveName, setOneDriveName] = useState("");
  const [checklistInput, setChecklistInput] = useState("");
  const checklistInputRef = useRef<HTMLInputElement>(null);
  const [subIssueTitle, setSubIssueTitle] = useState("");
  const [relatedIssueId, setRelatedIssueId] = useState("");
  const [relationType, setRelationType] = useState<RelationType>("related");
  const [parentCandidateId, setParentCandidateId] = useState("");

  const issue = issues.find((c) => c.id === selectedIssueId);
  const status = issue ? statuses.find((c) => c.id === issue.statusId) : null;
  const teamStatuses = issue ? statuses.filter((c) => c.teamId === issue.teamId) : [];
  const teamUserIds = new Set(
    issue ? teamMembers.filter((m) => m.teamId === issue.teamId).map((m) => m.userId) : [],
  );
  const assignableUsers = users.filter((u) => teamUserIds.has(u.id));
  const teamUsers = assignableUsers.length ? assignableUsers : users;
  const project = issue ? projects.find((c) => c.id === issue.projectId) : null;
  const issueLabels = issue ? labels.filter((l) => issue.labelIds.includes(l.id)) : [];
  const issueComments = comments.filter((c) => c.issueId === issue?.id);
  const issueChecklists = checklistItems.filter((c) => c.issueId === issue?.id);
  const issueAttachments = attachments.filter((a) => a.issueId === issue?.id);
  const parentIssue = issue ? issues.find((c) => c.id === issue.parentId) : null;
  const childIssues = issue ? issues.filter((c) => c.parentId === issue.id) : [];
  const candidateParents = issue
    ? issues.filter((c) => c.teamId === issue.teamId && c.id !== issue.id && !c.parentId)
    : [];
  const relationRows = issue
    ? issueRelations.filter((r) => r.issueId === issue.id || r.relatedIssueId === issue.id)
    : [];

  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    content: issue?.description ?? "",
    editorProps: {
      attributes: {
        class: "min-h-32 rounded-md border border-border/70 bg-white/[0.03] px-3 py-2 text-sm outline-none focus:border-primary/60",
      },
    },
    onUpdate: ({ editor: e }) => {
      if (issue) updateIssue(issue.id, { description: e.getText() });
    },
  });

  useEffect(() => {
    if (editor && issue && editor.getText() !== issue.description) {
      editor.commands.setContent(issue.description || "");
    }
  }, [editor, issue]);

  return (
    <Dialog open={!!selectedIssueId} onOpenChange={(open) => { if (!open) selectIssue(null); }}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[85dvh] w-[70vw] max-w-none sm:max-w-none flex-col gap-0 p-0"
      >
        <DialogTitle className="sr-only">{issue?.title ?? "Task Detail"}</DialogTitle>
        <DialogDescription className="sr-only">View and edit task details, sub-tasks, relations, and comments.</DialogDescription>

        {!issue ? (
          <div className="grid flex-1 place-items-center p-8">
            <p className="text-sm text-muted-foreground">Task not found.</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
              <span className="font-mono text-xs text-muted-foreground">{issue.identifier}</span>
              <div className="ml-auto flex items-center gap-1.5">
                {status && <StatusChip status={status} />}
                <Button variant="ghost" size="icon" className="size-7" onClick={() => selectIssue(null)}>
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            {/* Two-column body */}
            <div className="grid min-h-0 flex-1 grid-cols-[1fr_300px]">

              {/* Left: main content */}
              <div className="workspace-scroll overflow-y-auto border-r">
                <div className="p-6">

                  {/* Parent breadcrumb */}
                  {parentIssue && (
                    <button
                      type="button"
                      className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => selectIssue(parentIssue.id)}
                    >
                      <GitBranch className="size-3" />
                      <span>Subtask of</span>
                      <span className="font-medium">{parentIssue.title}</span>
                    </button>
                  )}

                  {/* Title */}
                  <div className="mb-6 flex items-start gap-2.5">
                    <span className="mt-1 shrink-0"><PriorityIcon priority={issue.priority} /></span>
                    <h2 className="text-xl font-semibold leading-7">{issue.title}</h2>
                  </div>

                  {/* Properties — 2-column ClickUp style */}
                  <div className="mb-6 overflow-hidden rounded-lg border border-border/50 divide-y divide-border/50">
                    <div className="grid grid-cols-2 divide-x divide-border/50">
                      <PropCell icon={<Circle className="size-3.5" />} label="Status">
                        <Select
                          value={issue.statusId}
                          onChange={(e) => updateIssue(issue.id, { statusId: e.target.value })}
                        >
                          {teamStatuses.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </Select>
                      </PropCell>
                      <PropCell icon={<Users className="size-3.5" />} label="Assignees">
                        <div className="flex flex-wrap items-center gap-1">
                          {issue.assigneeIds.map((uid) => {
                            const u = users.find((x) => x.id === uid);
                            if (!u) return null;
                            return (
                              <span key={uid} className="flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-xs">
                                <span className="font-mono">{userInitials(u)}</span>
                                {u.name}
                                <button
                                  type="button"
                                  className="ml-0.5 text-muted-foreground hover:text-foreground"
                                  onClick={() => {
                                    const next = issue.assigneeIds.filter((id) => id !== uid);
                                    updateIssue(issue.id, { assigneeIds: next, assigneeId: next[0] ?? null });
                                  }}
                                >
                                  <X className="size-2.5" />
                                </button>
                              </span>
                            );
                          })}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" size="icon-sm" variant="ghost" className="size-5 rounded-full">
                                <Plus className="size-3" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-48">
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
                                    <span className="grid size-5 place-items-center rounded-full bg-white/[0.08] font-mono text-[9px]">
                                      {userInitials(u)}
                                    </span>
                                    {u.name}
                                  </DropdownMenuItem>
                                ))}
                              {teamUsers.every((u) => issue.assigneeIds.includes(u.id)) && (
                                <DropdownMenuItem disabled>All assigned</DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                          {issue.assigneeIds.length === 0 && (
                            <span className="text-sm text-muted-foreground">Unassigned</span>
                          )}
                        </div>
                      </PropCell>
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-border/50">
                      <PropCell icon={<Flag className="size-3.5" />} label="Priority">
                        <Select
                          value={issue.priority}
                          onChange={(e) => updateIssue(issue.id, { priority: e.target.value as IssuePriority })}
                        >
                          {priorities.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </Select>
                      </PropCell>
                      <PropCell icon={<FolderOpen className="size-3.5" />} label="Project">
                        <Select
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
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-border/50">
                      <PropCell icon={<Calendar className="size-3.5" />} label="Due date">
                        <div className="flex items-center gap-2">
                          <Input
                            type="date"
                            value={issue.dueDate ?? ""}
                            onChange={(e) => updateIssue(issue.id, { dueDate: e.target.value || null })}
                            className="h-7 w-auto border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0"
                            aria-label="Task due date"
                          />
                          {issue.dueDate && (
                            <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-xs" onClick={() => updateIssue(issue.id, { dueDate: null })}>
                              Clear
                            </Button>
                          )}
                        </div>
                      </PropCell>
                      <PropCell icon={<GitBranch className="size-3.5" />} label="Sub-tasks">
                        <span className="text-sm text-muted-foreground">{childIssues.length} task{childIssues.length !== 1 ? "s" : ""}</span>
                      </PropCell>
                    </div>
                  </div>

                  {/* Labels */}
                  {issueLabels.length > 0 && (
                    <div className="mb-5 flex flex-wrap gap-2">
                      {issueLabels.map((label) => (
                        <span
                          key={label.id}
                          className="inline-flex items-center gap-1 rounded-md border border-border/70 px-2 py-1 text-xs"
                        >
                          <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                          {label.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Description */}
                  <div className="mb-6">
                    <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Description</p>
                    <EditorContent editor={editor} />
                  </div>

                  <Separator className="my-5" />

                  {/* Sub-tasks */}
                  <div className="mb-5">
                    <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      <GitBranch className="size-3" />
                      Sub-tasks
                    </p>
                    {!parentIssue && candidateParents.length > 0 && (
                      <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <Select value={parentCandidateId} onChange={(e) => setParentCandidateId(e.target.value)}>
                          <option value="">Set parent task</option>
                          {candidateParents.map((c) => (
                            <option key={c.id} value={c.id}>{c.identifier} {c.title}</option>
                          ))}
                        </Select>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (parentCandidateId) {
                              updateIssue(issue.id, { parentId: parentCandidateId });
                              setParentCandidateId("");
                            }
                          }}
                        >
                          Set
                        </Button>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      {childIssues.map((child) => {
                        const childStatus = statuses.find((s) => s.id === child.statusId);
                        return (
                          <div key={child.id} className="group flex items-center gap-2 rounded-md border border-border/70 bg-white/[0.03] px-2.5 py-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: childStatus?.color ?? "#888" }}
                            />
                            <span className="font-mono text-xs text-muted-foreground shrink-0">{child.identifier}</span>
                            <button
                              type="button"
                              className="min-w-0 flex-1 truncate text-left text-sm hover:underline"
                              onClick={() => selectIssue(child.id)}
                            >
                              {child.title}
                            </button>
                            <Select
                              value={child.assigneeIds[0] ?? "none"}
                              onChange={(e) => {
                                const id = e.target.value === "none" ? null : e.target.value;
                                updateIssue(child.id, { assigneeId: id, assigneeIds: id ? [id] : [] });
                              }}
                              className="max-w-[110px] shrink-0 text-xs"
                            >
                              <option value="none">Unassigned</option>
                              {teamUsers.map((u) => (
                                <option key={u.id} value={u.id}>{u.name}</option>
                              ))}
                            </Select>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title="Open subtask"
                              onClick={() => selectIssue(child.id)}
                            >
                              <ArrowUpRight className="size-3.5" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title="Remove from parent"
                              className="opacity-0 group-hover:opacity-100"
                              onClick={() => updateIssue(child.id, { parentId: null })}
                            >
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <Textarea
                        value={subIssueTitle}
                        onChange={(e) => setSubIssueTitle(e.target.value)}
                        placeholder="New sub-task title"
                        className="min-h-10 bg-white/[0.03]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="gap-2 self-start"
                        onClick={() => {
                          const backlog = teamStatuses.find((s) => s.type === "backlog") ?? teamStatuses[0];
                          if (!subIssueTitle.trim() || !backlog) return;
                          createIssue({
                            teamId: issue.teamId,
                            title: subIssueTitle.trim(),
                            priority: "Medium",
                            statusId: backlog.id,
                            assigneeId: issue.assigneeId,
                            projectId: issue.projectId,
                            parentId: issue.id,
                          });
                          setSubIssueTitle("");
                        }}
                      >
                        <Plus className="size-4" />
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Relations */}
                  <div>
                    <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      <Link2 className="size-3" />
                      Relations
                    </p>
                    <div className="space-y-2">
                      {relationRows.map((relation) => {
                        const other = issues.find((c) =>
                          c.id === (relation.issueId === issue.id ? relation.relatedIssueId : relation.issueId),
                        );
                        return (
                          <div key={relation.id} className="flex items-center gap-2 rounded-md border border-border/70 bg-white/[0.03] p-2">
                            <span className="rounded-md bg-white/[0.06] px-2 py-1 text-xs text-muted-foreground">
                              {relation.type}
                            </span>
                            <button
                              type="button"
                              className="min-w-0 flex-1 truncate text-left text-sm"
                              onClick={() => other && selectIssue(other.id)}
                            >
                              {other ? `${other.identifier} ${other.title}` : "Missing task"}
                            </button>
                            <Button size="icon-sm" variant="ghost" onClick={() => deleteIssueRelation(relation.id)}>
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        );
                      })}
                      {!relationRows.length && <p className="text-sm text-muted-foreground">No relations yet.</p>}
                    </div>
                    <div className="mt-2 grid gap-2">
                      <Select value={relatedIssueId} onChange={(e) => setRelatedIssueId(e.target.value)}>
                        <option value="">Related task</option>
                        {issues
                          .filter((c) => c.teamId === issue.teamId && c.id !== issue.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>{c.identifier} {c.title}</option>
                          ))}
                      </Select>
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <Select value={relationType} onChange={(e) => setRelationType(e.target.value as RelationType)}>
                          {relationTypes.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </Select>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (!relatedIssueId) return;
                            createIssueRelation({ issueId: issue.id, relatedIssueId, type: relationType });
                            setRelatedIssueId("");
                          }}
                        >
                          Link
                        </Button>
                      </div>
                    </div>
                  </div>

                  <Separator className="my-5" />

                  {/* Checklist */}
                  <div className="mb-5">
                    <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      <CheckSquare className="size-3" />
                      Checklist
                      {issueChecklists.length > 0 && (
                        <span className="ml-auto text-xs normal-case tracking-normal">
                          {issueChecklists.filter((i) => i.checked).length}/{issueChecklists.length}
                        </span>
                      )}
                    </p>
                    {issueChecklists.length > 0 && (
                      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-border/50">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.round((issueChecklists.filter((i) => i.checked).length / issueChecklists.length) * 100)}%` }}
                        />
                      </div>
                    )}
                    <div className="space-y-1">
                      {issueChecklists.map((item) => (
                        <div key={item.id} className="group flex items-center gap-2.5 rounded-md px-1 py-1 hover:bg-white/[0.03]">
                          <button
                            type="button"
                            onClick={() => toggleChecklistItem(item.id)}
                            className={cn(
                              "grid size-4 shrink-0 place-items-center rounded border border-border/70 transition-colors",
                              item.checked && "border-primary bg-primary",
                            )}
                            aria-label={item.checked ? "Uncheck item" : "Check item"}
                          >
                            {item.checked && <Check className="size-2.5 text-primary-foreground" />}
                          </button>
                          <span className={cn("flex-1 text-sm", item.checked && "text-muted-foreground line-through")}>
                            {item.text}
                          </span>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="opacity-0 group-hover:opacity-100"
                            onClick={() => deleteChecklistItem(item.id)}
                          >
                            <X className="size-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <Input
                        ref={checklistInputRef}
                        value={checklistInput}
                        onChange={(e) => setChecklistInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            addChecklistItem(issue.id, checklistInput);
                            setChecklistInput("");
                          }
                        }}
                        placeholder="Add an item..."
                        className="h-8 bg-white/[0.03] text-sm"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          addChecklistItem(issue.id, checklistInput);
                          setChecklistInput("");
                          checklistInputRef.current?.focus();
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Attachments */}
                  <div>
                    <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      <Paperclip className="size-3" />
                      Attachments
                    </p>
                    {issueAttachments.length > 0 && (
                      <div className="mb-2 space-y-1.5">
                        {issueAttachments.map((att) => (
                          <div key={att.id} className="group flex items-center gap-2 rounded-md border border-border/70 bg-white/[0.03] px-3 py-2">
                            {att.type === "onedrive" ? (
                              <Cloud className="size-4 shrink-0 text-blue-400" />
                            ) : (
                              <File className="size-4 shrink-0 text-muted-foreground" />
                            )}
                            <a
                              href={att.url}
                              {...(att.type === "file"
                                ? { download: att.name }
                                : { target: "_blank", rel: "noopener noreferrer" })}
                              className="min-w-0 flex-1 truncate text-sm hover:underline"
                            >
                              {att.name}
                            </a>
                            {att.type === "onedrive" ? (
                              <span className="shrink-0 rounded bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                                OneDrive
                              </span>
                            ) : att.size !== null ? (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {formatBytes(att.size)}
                              </span>
                            ) : null}
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="opacity-0 group-hover:opacity-100"
                              onClick={() => deleteAttachment(att.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-md border border-dashed border-border/70 px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-foreground">
                        <Paperclip className="size-4 shrink-0" />
                        Attach a file
                        <input
                          type="file"
                          multiple
                          className="sr-only"
                          onChange={(e) => {
                            for (const file of Array.from(e.target.files ?? [])) {
                              addAttachment(issue.id, file);
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1.5 border-dashed"
                        onClick={() => setOneDriveFormOpen((v) => !v)}
                      >
                        <Cloud className="size-4" />
                        Link OneDrive
                      </Button>
                    </div>
                    {oneDriveFormOpen && (
                      <div className="mt-2 space-y-2 rounded-md border border-border/70 bg-white/[0.03] p-3">
                        <Input
                          placeholder="OneDrive share URL"
                          value={oneDriveUrl}
                          onChange={(e) => setOneDriveUrl(e.target.value)}
                          className="h-8 bg-white/[0.03] text-sm"
                        />
                        <Input
                          placeholder="Display name (e.g. Q3 Report.xlsx)"
                          value={oneDriveName}
                          onChange={(e) => setOneDriveName(e.target.value)}
                          className="h-8 bg-white/[0.03] text-sm"
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={!oneDriveUrl.trim() || !oneDriveName.trim()}
                            onClick={() => {
                              addOneDriveAttachment(issue.id, oneDriveUrl, oneDriveName);
                              setOneDriveUrl("");
                              setOneDriveName("");
                              setOneDriveFormOpen(false);
                            }}
                          >
                            Link
                          </Button>
                          <Button
                            type="button"
                            size="sm"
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
                      </div>
                    )}
                  </div>

                </div>
              </div>

              {/* Right: comments panel */}
              <div className="flex min-h-0 flex-col">
                <div className="shrink-0 border-b px-4 py-3">
                  <p className="text-sm font-semibold">Comments</p>
                </div>
                <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto p-4">
                  {issueComments.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-10 text-center">
                      <p className="text-sm font-medium">Send the first comment</p>
                      <p className="text-xs text-muted-foreground">
                        Ask a question, share an update, or loop someone in. Followers get notified when you comment.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {issueComments.map((item) => {
                        const author = users.find((u) => u.id === item.userId);
                        return (
                          <div key={item.id} className="rounded-md border border-border/70 bg-white/[0.03] p-3">
                            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="grid size-6 place-items-center rounded-full bg-white/[0.08] font-mono text-[10px] text-foreground">
                                {userInitials(author)}
                              </span>
                              {author?.name ?? "Unknown"} · {relativeDate(item.createdAt)}
                            </div>
                            <p className="text-sm leading-6">{item.body}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="shrink-0 border-t p-4">
                  <MentionTextarea
                    value={comment}
                    onChange={setComment}
                    placeholder="Write a comment... type @ to mention someone"
                    className="mb-3 min-h-[80px] bg-white/[0.03] text-sm"
                    users={teamUsers}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => { addComment(issue.id, comment); setComment(""); }}
                  >
                    Comment
                  </Button>
                </div>
              </div>

            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PropCell({ icon, label, children }: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-white/[0.02]">
      <div className="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="min-w-0 flex-1 text-sm">
        {children}
      </div>
    </div>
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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
