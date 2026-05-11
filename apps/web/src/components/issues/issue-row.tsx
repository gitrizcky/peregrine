"use client";

import { CalendarDays, MessageSquare, MoreHorizontal } from "lucide-react";
import type { DisplayPreference, Issue } from "@peregrine/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { relativeDate, userInitials } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { PriorityIcon, StatusChip } from "./issue-primitives";

export function IssueRow({
  bulkMode = false,
  issue,
  onToggleSelected,
  selected = false,
  visibleProperties,
}: {
  bulkMode?: boolean;
  issue: Issue;
  onToggleSelected?: (issueId: string) => void;
  selected?: boolean;
  visibleProperties?: DisplayPreference["visibleProperties"];
}) {
  const statuses = useWorkspaceStore((state) => state.statuses);
  const labels = useWorkspaceStore((state) => state.labels);
  const users = useWorkspaceStore((state) => state.users);
  const comments = useWorkspaceStore((state) => state.comments);
  const selectedIssueId = useWorkspaceStore((state) => state.selectedIssueId);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const updateIssue = useWorkspaceStore((state) => state.updateIssue);
  const status = statuses.find((candidate) => candidate.id === issue.statusId);
  const assignee = users.find((user) => user.id === issue.assigneeId);
  const teamStatuses = statuses.filter((candidate) => candidate.teamId === issue.teamId);
  const issueLabels = labels.filter((label) => issue.labelIds.includes(label.id));
  const commentCount = comments.filter((comment) => comment.issueId === issue.id).length;
  const visible = new Set(visibleProperties ?? ["status", "labels", "assignee", "dueDate", "comments"]);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => selectIssue(issue.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectIssue(issue.id);
        }
      }}
      className={cn(
        "grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-accent/45 sm:grid-cols-[auto_96px_minmax(0,1fr)_auto] sm:px-4",
        selectedIssueId === issue.id && "bg-primary/10",
      )}
    >
      <input
        type="checkbox"
        aria-label={`Select ${issue.identifier}`}
        checked={selected}
        className={cn("size-4 accent-primary", !bulkMode && "opacity-70")}
        onChange={(event) => {
          event.stopPropagation();
          onToggleSelected?.(issue.id);
        }}
        onClick={(event) => event.stopPropagation()}
      />
      <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{issue.identifier}</span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          {visible.has("priority") && <PriorityIcon priority={issue.priority} />}
          <span className="truncate text-sm font-medium">{issue.title}</span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono sm:hidden">{issue.identifier}</span>
          {visible.has("status") && status && <StatusChip status={status} />}
          {visible.has("labels") &&
            issueLabels.map((label) => (
              <Badge key={label.id} variant="outline" className="rounded-md font-normal">
                <span className="mr-1 size-2 rounded-full" style={{ backgroundColor: label.color }} />
                {label.name}
              </Badge>
            ))}
          {visible.has("dueDate") && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" />
              {relativeDate(issue.dueDate)}
            </span>
          )}
          {visible.has("comments") && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-3" />
              {commentCount}
            </span>
          )}
        </span>
      </span>
      <span className="flex items-center gap-1 sm:gap-2">
        {visible.has("assignee") && (
          <span className="hidden size-7 place-items-center rounded-full bg-white/[0.08] font-mono text-[10px] sm:grid">
            {userInitials(assignee)}
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`Actions for ${issue.identifier}`}
              onClick={(event) => event.stopPropagation()}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {teamStatuses.map((candidate) => (
              <DropdownMenuItem
                key={candidate.id}
                onClick={(event) => {
                  event.stopPropagation();
                  updateIssue(issue.id, { statusId: candidate.id });
                }}
              >
                Move to {candidate.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  );
}
