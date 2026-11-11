"use client";
import { isDeliveryWork } from "@peregrine/types";

import type { DeliverableState, Issue, TeamField } from "@peregrine/types";
import { FileCheck2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { deliverableApplies, deliverableState } from "@/lib/workflow/gates";
import { deliverableStateLabels } from "@/lib/workflow/templates";
import { useWorkspaceStore } from "@/stores/workspace-store";

const deliverableStates = Object.keys(deliverableStateLabels) as DeliverableState[];

const stateTone: Record<DeliverableState, string> = {
  missing: "text-muted-foreground",
  in_progress: "text-priority-medium",
  ready: "text-priority-low",
  signed: "text-emerald-700 dark:text-emerald-400",
};

export function useTeamWorkflow(teamId: string | undefined) {
  const fields = useWorkspaceStore((state) => state.teamFields);
  const deliverables = useWorkspaceStore((state) => state.teamDeliverables);
  return {
    fields: fields.filter((field) => field.teamId === teamId).sort((a, b) => a.position - b.position),
    deliverables: deliverables.filter((deliverable) => deliverable.teamId === teamId).sort((a, b) => a.position - b.position),
  };
}

export function IssueFieldInput({ issueId, field, id }: { issueId: string; field: TeamField; id: string }) {
  const value = useWorkspaceStore(
    (state) => state.issueFieldValues.find((entry) => entry.issueId === issueId && entry.fieldId === field.id)?.value ?? "",
  );
  const setIssueFieldValue = useWorkspaceStore((state) => state.setIssueFieldValue);

  if (field.type === "select") {
    return (
      <NativeSelect id={id} value={value} onChange={(event) => setIssueFieldValue(issueId, field.id, event.target.value)}>
        <option value="">Not set</option>
        {field.options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </NativeSelect>
    );
  }

  if (field.type === "date") {
    return (
      <Input
        id={id}
        type="date"
        value={value}
        onChange={(event) => setIssueFieldValue(issueId, field.id, event.target.value)}
      />
    );
  }

  return (
    <Input
      // Re-mount when the stored value changes elsewhere so the uncontrolled input stays in sync.
      key={`${issueId}-${value}`}
      id={id}
      defaultValue={value}
      placeholder="Not set"
      onBlur={(event) => {
        if (event.target.value.trim() !== value) setIssueFieldValue(issueId, field.id, event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

export function DeliverablesSection({ issue }: { issue: Issue }) {
  const { fields, deliverables } = useTeamWorkflow(issue.teamId);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const values = useWorkspaceStore((state) => state.issueFieldValues);
  const issueDeliverables = useWorkspaceStore((state) => state.issueDeliverables);
  const attachments = useWorkspaceStore((state) => state.attachments);
  const setIssueDeliverable = useWorkspaceStore((state) => state.setIssueDeliverable);

  if (!deliverables.length) return null;

  // Skip optimistic links until they have a server id.
  const linkable = attachments.filter((attachment) => attachment.issueId === issue.id && !attachment.id.startsWith("att-"));
  const statusName = (id: string | null) => statuses.find((status) => status.id === id)?.name;
  const applicable = deliverables.filter((deliverable) => deliverableApplies(deliverable, issue.id, values));
  const done = applicable.filter((deliverable) => {
    const state = deliverableState(issue.id, deliverable.id, issueDeliverables);
    return state === "ready" || state === "signed";
  }).length;

  return (
    <section aria-labelledby="detail-deliverables">
      <h3 id="detail-deliverables" className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-tight">
        <span className="text-muted-foreground"><FileCheck2 className="size-4" /></span>
        Deliverables
        <span className="ml-auto text-xs font-medium text-muted-foreground tabular-nums">{done}/{applicable.length} ready</span>
      </h3>
      <ul className="overflow-hidden rounded-xl border border-border">
        {deliverables.map((deliverable) => {
          const applies = deliverableApplies(deliverable, issue.id, values);
          const entry = issueDeliverables.find((candidate) => candidate.issueId === issue.id && candidate.deliverableId === deliverable.id);
          const state = entry?.state ?? "missing";
          const linked = linkable.find((attachment) => attachment.id === entry?.attachmentId);
          const conditionField = fields.find((field) => field.id === deliverable.condition?.fieldId);
          const hints = [
            deliverable.readyFromStatusId && `Ready for ${statusName(deliverable.readyFromStatusId)}`,
            deliverable.signedFromStatusId && `Signed for ${statusName(deliverable.signedFromStatusId)}`,
          ].filter(Boolean);
          return (
            <li
              key={deliverable.id}
              className={cn(
                "grid gap-2 border-b border-border px-3 py-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,12rem)] sm:items-center",
                !applies && "opacity-60",
              )}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {linked ? (
                    <a href={linked.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{deliverable.name}</a>
                  ) : (
                    deliverable.name
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {applies
                    ? hints.join(" · ") || "Optional"
                    : `Not required (${conditionField?.name ?? "condition"}: ${values.find((v) => v.issueId === issue.id && v.fieldId === conditionField?.id)?.value ?? "not set"})`}
                </p>
              </div>
              <NativeSelect
                aria-label={`${deliverable.name} state`}
                className={stateTone[state]}
                value={state}
                disabled={!applies}
                onChange={(event) => setIssueDeliverable(issue.id, deliverable.id, { state: event.target.value as DeliverableState })}
              >
                {deliverableStates.map((candidate) => (
                  <option key={candidate} value={candidate}>{deliverableStateLabels[candidate]}</option>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label={`${deliverable.name} document`}
                value={entry?.attachmentId ?? ""}
                disabled={!applies || (!linkable.length && !entry?.attachmentId)}
                onChange={(event) => setIssueDeliverable(issue.id, deliverable.id, { attachmentId: event.target.value || null })}
              >
                <option value="">{linkable.length ? "No document linked" : "Add a document link below"}</option>
                {linkable.map((attachment) => (
                  <option key={attachment.id} value={attachment.id}>{attachment.name}</option>
                ))}
              </NativeSelect>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DeliverableProgress({ issue, className }: { issue: Issue; className?: string }) {
  const { deliverables } = useTeamWorkflow(issue.teamId);
  const values = useWorkspaceStore((state) => state.issueFieldValues);
  const issueDeliverables = useWorkspaceStore((state) => state.issueDeliverables);
  if (!deliverables.length || !isDeliveryWork(issue)) return null;
  const applicable = deliverables.filter((deliverable) => deliverableApplies(deliverable, issue.id, values));
  const done = applicable.filter((deliverable) => {
    const state = deliverableState(issue.id, deliverable.id, issueDeliverables);
    return state === "ready" || state === "signed";
  }).length;
  return (
    <span className={cn("inline-flex items-center gap-1 tabular-nums", className)} title={`${done} of ${applicable.length} deliverables ready`}>
      <FileCheck2 className="size-3.5" />
      Docs {done}/{applicable.length}
    </span>
  );
}
