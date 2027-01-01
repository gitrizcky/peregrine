"use client";
import { isDeliveryWork } from "@peregrine/types";
import { WorkTypeBadge } from "@/components/issues/work-type-badge";

import { CalendarDays, FolderKanban, MessageSquare, MoreHorizontal } from "lucide-react";
import type { DisplayPreference, Issue } from "@peregrine/types";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { relativeDate } from "@/lib/domain";
import { localDay } from "@/lib/today";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { PriorityIcon, StatusChip } from "./issue-primitives";
import { useTeamEstimation } from "@/hooks/use-team-estimation";
import { DeliverableProgress } from "@/components/workflow/issue-workflow";

/**
 * One task row. The title button is the row's opening control and is stretched over the row for pointer users;
 * the selection checkbox and action menu sit above it as separate controls.
 */
export function IssueRow({
  bulkMode = false,
  issue,
  onToggleSelected,
  selected = false,
  visibleProperties,
  trailing,
}: {
  bulkMode?: boolean;
  issue: Issue;
  onToggleSelected?: (issueId: string) => void;
  selected?: boolean;
  visibleProperties?: DisplayPreference["visibleProperties"];
  trailing?: React.ReactNode;
}) {
  const statuses = useWorkspaceStore((state) => state.statuses);
  const labels = useWorkspaceStore((state) => state.labels);
  const users = useWorkspaceStore((state) => state.users);
  const projects = useWorkspaceStore((state) => state.projects);
  const comments = useWorkspaceStore((state) => state.comments);
  const selectedIssueId = useWorkspaceStore((state) => state.selectedIssueId);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const updateIssue = useWorkspaceStore((state) => state.updateIssue);
  const status = statuses.find((candidate) => candidate.id === issue.statusId);
  const assignee = users.find((user) => user.id === issue.assigneeId);
  const project = projects.find((candidate) => candidate.id === issue.projectId);
  const teamStatuses = statuses.filter((candidate) => candidate.teamId === issue.teamId && (candidate.workflowScope ?? "delivery") === (issue.workType === "epic" ? "epic" : "delivery")).sort((a, b) => a.position - b.position);
  const issueLabels = labels.filter((label) => issue.labelIds.includes(label.id));
  const commentCount = comments.filter((comment) => comment.issueId === issue.id).length;
  const visible = new Set(visibleProperties ?? ["status", "labels", "assignee", "dueDate", "comments", "storyPoints"]);
  const showPoints = useTeamEstimation(issue.teamId);
  const isOpen = selectedIssueId === issue.id;
  const isDone = status?.type === "completed" || status?.type === "cancelled";
  const overdue = Boolean(issue.dueDate && issue.dueDate < localDay() && status && !isDone);

  return (
    <div
      data-selected={selected || undefined}
      className={cn(
        "group relative flex min-h-[52px] items-center gap-2 border-b border-border pr-2 pl-2 transition-colors duration-150 last:border-b-0 hover:bg-muted/60 sm:gap-3 sm:pr-3 sm:pl-3",
        isOpen && "bg-muted",
        selected && "bg-accent/70 hover:bg-accent",
      )}
    >
      {selected && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
      {onToggleSelected && (
        <label className="relative z-10 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg md:size-9">
          <input
            type="checkbox"
            aria-label={`Select ${issue.identifier}`}
            checked={selected}
            className={cn(
              "size-4 cursor-pointer accent-primary transition-opacity duration-150",
              !bulkMode && !selected && "opacity-40 group-hover:opacity-100 focus-visible:opacity-100",
            )}
            onChange={() => onToggleSelected(issue.id)}
          />
        </label>
      )}

      <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5 py-2.5 md:flex-row md:items-center md:gap-3", !onToggleSelected && "pl-2 sm:pl-3")}>
        <div className="flex min-w-0 items-center gap-2.5 md:flex-1">
          {visible.has("priority") && <PriorityIcon priority={issue.priority} />}
          <span className="hidden w-[4.75rem] shrink-0 font-mono text-xs text-muted-foreground md:inline">{issue.identifier}</span><WorkTypeBadge type={issue.workType} />
          <button
            type="button"
            onClick={() => selectIssue(issue.id)}
            aria-haspopup="dialog"
            className={cn(
              "min-w-0 text-left text-sm font-medium outline-none line-clamp-2 md:truncate",
              "after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
              isDone && "text-muted-foreground",
            )}
          >
            {issue.title}
          </button>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground md:shrink-0 md:flex-nowrap md:justify-end">
          <span className="font-mono md:hidden">{issue.identifier}</span>
          {visible.has("status") && status && <StatusChip status={status} />}
          {visible.has("labels") &&
            issueLabels.slice(0, 2).map((label) => (
              <span key={label.id} className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-foreground md:hidden xl:inline-flex">
                <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                <span className="max-w-24 truncate">{label.name}</span>
              </span>
            ))}
          {visible.has("labels") && issueLabels.length > 2 && <span className="md:hidden xl:inline">+{issueLabels.length - 2}</span>}
          {visible.has("project") && project && (
            <span className="inline-flex max-w-36 items-center gap-1.5 md:hidden xl:inline-flex">
              <FolderKanban className="size-3.5 shrink-0" />
              <span className="truncate">{project.name}</span>
            </span>
          )}
          <DeliverableProgress issue={issue} className="md:hidden xl:inline-flex" />
          {visible.has("dueDate") && (
            <span className={cn("inline-flex items-center gap-1.5 md:w-[4.5rem]", !issue.dueDate && "max-md:hidden", overdue && "font-medium text-attention-foreground")}>
              <CalendarDays className="size-3.5 shrink-0" />
              {overdue && <span className="sr-only">Overdue, due </span>}
              {relativeDate(issue.dueDate)}
            </span>
          )}
          {showPoints && visible.has("storyPoints") && isDeliveryWork(issue) && <span className="tabular-nums md:w-16" aria-label={"Story points: " + (issue.storyPoints == null ? "unestimated" : issue.storyPoints)}>{issue.storyPoints == null ? "— SP" : String(issue.storyPoints) + " SP"}</span>}
          {visible.has("comments") && (
            <span className={cn("inline-flex items-center gap-1.5 tabular-nums md:w-9", commentCount === 0 && "max-md:hidden")} aria-label={`${commentCount} comments`}>
              <MessageSquare className="size-3.5 shrink-0" />
              {commentCount}
            </span>
          )}
        </div>
      </div>

      {visible.has("assignee") && <UserAvatar user={assignee} size="sm" label={assignee ? `Assigned to ${assignee.name}` : "Unassigned"} className="relative z-10 hidden sm:inline-grid" />}
      {trailing && <div className="relative z-10 shrink-0">{trailing}</div>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="relative z-10" aria-label={`Actions for ${issue.identifier}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {teamStatuses.map((candidate) => (
            <DropdownMenuItem
              key={candidate.id}
              disabled={candidate.id === issue.statusId}
              onClick={() => updateIssue(issue.id, { statusId: candidate.id })}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: candidate.color }} />
              {candidate.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
