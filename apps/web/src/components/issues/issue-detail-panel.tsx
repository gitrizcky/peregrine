"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { IssuePriority, RelationType } from "@peregrine/types";
import { GitBranch, Link2, Plus, Trash2, X } from "lucide-react";
import type { ComponentProps } from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { relativeDate, userInitials } from "@/lib/domain";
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
  const [comment, setComment] = useState("");
  const [subIssueTitle, setSubIssueTitle] = useState("");
  const [relatedIssueId, setRelatedIssueId] = useState("");
  const [relationType, setRelationType] = useState<RelationType>("related");
  const [parentCandidateId, setParentCandidateId] = useState("");
  const issue = issues.find((candidate) => candidate.id === selectedIssueId);
  const status = issue ? statuses.find((candidate) => candidate.id === issue.statusId) : null;
  const teamStatuses = issue ? statuses.filter((candidate) => candidate.teamId === issue.teamId) : [];
  const teamUserIds = new Set(
    issue ? teamMembers.filter((member) => member.teamId === issue.teamId).map((member) => member.userId) : [],
  );
  const assignableUsers = users.filter((user) => teamUserIds.has(user.id));
  const teamUsers = assignableUsers.length ? assignableUsers : users;
  const assignee = issue ? users.find((user) => user.id === issue.assigneeId) : null;
  const project = issue ? projects.find((candidate) => candidate.id === issue.projectId) : null;
  const issueLabels = issue ? labels.filter((label) => issue.labelIds.includes(label.id)) : [];
  const issueComments = comments.filter((candidate) => candidate.issueId === issue?.id);
  const parentIssue = issue ? issues.find((candidate) => candidate.id === issue.parentId) : null;
  const childIssues = issue ? issues.filter((candidate) => candidate.parentId === issue.id) : [];
  const candidateParents = issue
    ? issues.filter((candidate) => candidate.teamId === issue.teamId && candidate.id !== issue.id && !candidate.parentId)
    : [];
  const relationRows = issue
    ? issueRelations.filter((relation) => relation.issueId === issue.id || relation.relatedIssueId === issue.id)
    : [];
  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    content: issue?.description ?? "",
    editorProps: {
      attributes: {
        class:
          "min-h-32 rounded-md border border-border/70 bg-white/[0.03] px-3 py-2 text-sm outline-none focus:border-primary/60",
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      if (issue) {
        updateIssue(issue.id, { description: currentEditor.getText() });
      }
    },
  });

  useEffect(() => {
    if (editor && issue && editor.getText() !== issue.description) {
      editor.commands.setContent(issue.description || "");
    }
  }, [editor, issue]);

  if (!issue) {
    return (
      <aside className="linear-panel hidden w-[440px] shrink-0 border-l xl:grid xl:place-items-center">
        <p className="text-sm text-muted-foreground">Select a task to open details.</p>
      </aside>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close task detail"
        className="fixed inset-0 z-40 bg-black/45 backdrop-blur-sm xl:hidden"
        onClick={() => selectIssue(null)}
      />
      <aside className="linear-panel fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-[460px] shrink-0 flex-col border-l shadow-2xl shadow-black/20 sm:w-[440px] xl:static xl:z-auto xl:h-full xl:shadow-none">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <span className="font-mono text-xs text-muted-foreground">{issue.identifier}</span>
          <div className="ml-auto flex items-center gap-2">
            {status && <StatusChip status={status} />}
            <Button variant="ghost" size="icon" className="size-8" onClick={() => selectIssue(null)}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <div className="workspace-scroll min-h-0 flex-1 overflow-auto p-4">
          <div className="flex items-start gap-3">
            <PriorityIcon priority={issue.priority} />
            <h2 className="text-lg font-semibold leading-6">{issue.title}</h2>
          </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Property label="Assignee" value={assignee?.name ?? "Unassigned"} avatar={userInitials(assignee)} />
          <Property label="Due" value={relativeDate(issue.dueDate)} />
          <Property label="Project" value={project?.name ?? "No project"} />
          <Property label="Priority" value={issue.priority} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Select value={issue.statusId} onChange={(event) => updateIssue(issue.id, { statusId: event.target.value })}>
            {teamStatuses.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </Select>
          <Select
            value={issue.priority}
            onChange={(event) => updateIssue(issue.id, { priority: event.target.value as IssuePriority })}
          >
            {priorities.map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </Select>
          <Select
            value={issue.assigneeId ?? "none"}
            onChange={(event) =>
              updateIssue(issue.id, { assigneeId: event.target.value === "none" ? null : event.target.value })
            }
          >
            <option value="none">Unassigned</option>
            {teamUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
          <Select
            value={issue.projectId ?? "none"}
            onChange={(event) =>
              updateIssue(issue.id, { projectId: event.target.value === "none" ? null : event.target.value })
            }
          >
            <option value="none">No project</option>
            {projects
              .filter((candidate) => candidate.teamId === issue.teamId)
              .map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
          </Select>
          <Input
            type="date"
            value={issue.dueDate ?? ""}
            onChange={(event) => updateIssue(issue.id, { dueDate: event.target.value || null })}
            className="bg-white/[0.03]"
            aria-label="Task due date"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => updateIssue(issue.id, { dueDate: null })}
          >
            Clear due
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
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

        <Separator className="my-5" />
        <div className="space-y-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
              <GitBranch className="size-3" />
              Sub-tasks
            </p>
            {parentIssue && (
              <div className="mb-2 flex items-center gap-2 rounded-md border border-border/70 bg-white/[0.03] p-2">
                <span className="font-mono text-xs text-muted-foreground">{parentIssue.identifier}</span>
                <button type="button" className="truncate text-sm" onClick={() => selectIssue(parentIssue.id)}>
                  {parentIssue.title}
                </button>
                <Button className="ml-auto" size="sm" variant="ghost" onClick={() => updateIssue(issue.id, { parentId: null })}>
                  Remove parent
                </Button>
              </div>
            )}
            {!parentIssue && candidateParents.length > 0 && (
              <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Select value={parentCandidateId} onChange={(event) => setParentCandidateId(event.target.value)}>
                  <option value="">Set parent task</option>
                  {candidateParents.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.identifier} {candidate.title}
                    </option>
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
            <div className="space-y-2">
              {childIssues.map((child) => (
                <div key={child.id} className="flex items-center gap-2 rounded-md border border-border/70 bg-white/[0.03] p-2">
                  <span className="font-mono text-xs text-muted-foreground">{child.identifier}</span>
                  <button type="button" className="truncate text-sm" onClick={() => selectIssue(child.id)}>
                    {child.title}
                  </button>
                  <Button className="ml-auto" size="icon-sm" variant="ghost" onClick={() => updateIssue(child.id, { parentId: null })}>
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Textarea
                value={subIssueTitle}
                onChange={(event) => setSubIssueTitle(event.target.value)}
                placeholder="New sub-task title"
                className="min-h-10 bg-white/[0.03]"
              />
              <Button
                type="button"
                size="sm"
                className="gap-2 self-start"
                onClick={() => {
                  const backlog = teamStatuses.find((candidate) => candidate.type === "backlog") ?? teamStatuses[0];

                  if (!subIssueTitle.trim() || !backlog) {
                    return;
                  }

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

          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
              <Link2 className="size-3" />
              Relations
            </p>
            <div className="space-y-2">
              {relationRows.map((relation) => {
                const otherIssue = issues.find((candidate) =>
                  candidate.id === (relation.issueId === issue.id ? relation.relatedIssueId : relation.issueId),
                );
                return (
                  <div key={relation.id} className="flex items-center gap-2 rounded-md border border-border/70 bg-white/[0.03] p-2">
                    <span className="rounded-md bg-white/[0.06] px-2 py-1 text-xs text-muted-foreground">
                      {relation.type}
                    </span>
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm"
                      onClick={() => otherIssue && selectIssue(otherIssue.id)}
                    >
                      {otherIssue ? `${otherIssue.identifier} ${otherIssue.title}` : "Missing task"}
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
              <Select value={relatedIssueId} onChange={(event) => setRelatedIssueId(event.target.value)}>
                <option value="">Related task</option>
                {issues
                  .filter((candidate) => candidate.teamId === issue.teamId && candidate.id !== issue.id)
                  .map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.identifier} {candidate.title}
                    </option>
                  ))}
              </Select>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Select value={relationType} onChange={(event) => setRelationType(event.target.value as RelationType)}>
                  {relationTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!relatedIssueId) {
                      return;
                    }

                    createIssueRelation({ issueId: issue.id, relatedIssueId, type: relationType });
                    setRelatedIssueId("");
                  }}
                >
                  Link
                </Button>
              </div>
            </div>
          </div>
        </div>

        <Separator className="my-5" />
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Description</p>
        <EditorContent editor={editor} />

        <Separator className="my-5" />
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Comments</p>
        <div className="space-y-3">
          {issueComments.map((item) => {
            const author = users.find((user) => user.id === item.userId);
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
        <div className="mt-4 space-y-2">
          <Textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Leave a comment"
            className="min-h-24 bg-white/[0.03]"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              addComment(issue.id, comment);
              setComment("");
            }}
          >
            Comment
          </Button>
        </div>
        </div>
      </aside>
    </>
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

function Property({
  avatar,
  label,
  value,
}: {
  avatar?: string;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-md border border-border/70 bg-white/[0.03] p-3">
      <p className="mb-2 text-xs text-muted-foreground">{label}</p>
      <p className="flex items-center gap-2 truncate text-sm">
        {avatar && (
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.08] font-mono text-[10px]">
            {avatar}
          </span>
        )}
        {value}
      </p>
    </div>
  );
}
