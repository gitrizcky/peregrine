import React from 'react';
import type {Issue} from '@peregrine/types';
import {CalendarDays, Cloud, Paperclip, Trash2, Upload} from 'lucide-react';
import {PriorityIcon, StatusChip} from '@/components/issues/issue-primitives';
import {WorkTypeBadge} from '@/components/issues/work-type-badge';
import {UserAvatar} from '@/components/ui/avatar';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {DeliverableProgress, DeliverablesSection} from '@/components/workflow/issue-workflow';
import {useWorkspaceStore} from '@/stores/workspace-store';
import {ENG42} from './demo-data';

/**
 * Copy of KanbanCardContent from apps/web/src/components/board/kanban-board.tsx (not exported there).
 * Same markup and classes; every piece inside it is the app's own component.
 */
export function CardContent({issue}: {issue: Issue}) {
  const users = useWorkspaceStore((state) => state.users);
  const labels = useWorkspaceStore((state) => state.labels);
  const assignee = users.find((user) => user.id === issue.assigneeId);
  const issueLabels = labels.filter((label) => issue.labelIds.includes(label.id));

  return (
    <>
      <span className="flex items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">{issue.identifier}</span>
        <WorkTypeBadge type={issue.workType} />
        <UserAvatar user={assignee} size="sm" label={assignee ? `Assigned to ${assignee.name}` : 'Unassigned'} className="ml-auto" />
      </span>
      <span className="mt-2 line-clamp-3 block text-sm leading-5 font-medium">{issue.title}</span>
      <span className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <PriorityIcon priority={issue.priority} className="size-3.5" />
          {issue.priority}
        </span>
        {issue.dueDate && (
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" />
          </span>
        )}
        <DeliverableProgress issue={issue} />
        {issueLabels.slice(0, 1).map((label) => (
          <span key={label.id} className="inline-flex max-w-28 items-center gap-1.5 truncate">
            <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: label.color}} />
            <span className="truncate">{label.name}</span>
          </span>
        ))}
      </span>
    </>
  );
}

/** The board's DragOverlay wrapper (same classes as kanban-board.tsx). */
export function DraggedCard({style}: {style: React.CSSProperties}) {
  const issue = useWorkspaceStore((state) => state.issues.find((i) => i.id === ENG42));
  if (!issue) return null;
  return (
    <div style={{position: 'absolute', ...style}}>
      <div data-testid="dragged-task" className="w-full cursor-grabbing rounded-xl border border-primary/50 bg-card p-3 text-left shadow-(--overlay-shadow)">
        <CardContent issue={issue} />
      </div>
    </div>
  );
}

/** SectionTitle from issue-detail-panel.tsx (not exported there). */
function SectionTitle({id, icon, meta, children}: {id: string; icon: React.ReactNode; meta?: string; children: React.ReactNode}) {
  return (
    <h3 id={id} className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-tight">
      <span className="text-muted-foreground">{icon}</span>
      {children}
      {meta && <span className="ml-auto text-xs font-medium text-muted-foreground tabular-nums">{meta}</span>}
    </h3>
  );
}

export type PanelState = {
  /** Characters of the URL typed so far. */
  url: string;
  /** Characters of the display name typed so far. */
  name: string;
  /** The link form is open (before Link is pressed). */
  formOpen: boolean;
  /** Press highlight on the Link button, 0..1. */
  linkPress: number;
};

/**
 * Issue detail, trimmed to the parts the gate needs. The attachments block reproduces the markup of
 * issue-detail-panel.tsx (which talks to server actions) with the app's Button and Input; the
 * Deliverables block is the app's own DeliverablesSection.
 */
export function DetailPanel({p, checkSlot}: {p: PanelState; checkSlot?: React.ReactNode}) {
  const issue = useWorkspaceStore((state) => state.issues.find((i) => i.id === ENG42));
  const status = useWorkspaceStore((state) => state.statuses.find((s) => s.id === issue?.statusId));
  const attachments = useWorkspaceStore((state) => state.attachments).filter((a) => a.issueId === ENG42);
  if (!issue) return null;
  return (
    <div className="surface-panel flex h-full flex-col gap-6 overflow-hidden p-6" style={{boxShadow: 'var(--overlay-shadow)'}}>
      <div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{issue.identifier}</span>
          <WorkTypeBadge type={issue.workType} />
          {status && <StatusChip status={status} />}
        </div>
        <h2 className="mt-2 text-xl leading-7 font-semibold tracking-tight">{issue.title}</h2>
      </div>

      <section aria-labelledby="detail-attachments">
        <SectionTitle id="detail-attachments" icon={<Paperclip className="size-4" />} meta={attachments.length ? `${attachments.length}` : undefined}>
          Attachments
        </SectionTitle>
        {attachments.length > 0 && (
          <ul className="mb-3 overflow-hidden rounded-xl border border-border">
            {attachments.map((att) => (
              <li key={att.id} className="flex min-h-12 items-center gap-2.5 border-b border-border px-3 py-1.5 last:border-b-0">
                <Cloud className="size-4 shrink-0 text-priority-low" />
                <a className="min-w-0 flex-1 truncate rounded-md text-sm outline-none hover:underline">{att.name}</a>
                <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">Document link</span>
                <Button size="icon-sm" variant="ghost" aria-label={`Remove ${att.name}`}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {!p.formOpen && attachments.length === 0 && (
          <Button type="button" variant="outline" className="mb-2 w-full justify-start gap-2 border-dashed text-muted-foreground">
            <Upload className="size-4" />
            Upload file
          </Button>
        )}
        {p.formOpen ? (
          <form className="mt-3 space-y-2 rounded-xl border border-border bg-muted/40 p-3" onSubmit={(e) => e.preventDefault()}>
            <Input readOnly placeholder="SharePoint, OneDrive, or document URL" aria-label="SharePoint, OneDrive, or document URL" value={p.url} />
            <Input readOnly placeholder="Display name (e.g. Q3 Report.xlsx)" aria-label="Attachment display name" value={p.name} />
            <div className="flex gap-2">
              <Button type="submit" disabled={!p.url.trim() || !p.name.trim()} style={{transform: `scale(${1 - 0.06 * p.linkPress})`}}>
                Link
              </Button>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="outline" className="w-full justify-start gap-2 border-dashed text-muted-foreground">
            <Cloud className="size-4" />
            Link SharePoint document
          </Button>
        )}
      </section>

      <div style={{position: 'relative'}}>
        <DeliverablesSection issue={issue} />
        {checkSlot}
      </div>
    </div>
  );
}
