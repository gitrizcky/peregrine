import type {
  DeliverableState,
  IssueDeliverable,
  IssueFieldValue,
  TeamDeliverable,
  TeamField,
  WorkflowStatus,
} from "@peregrine/types";

export type UnmetRequirement = {
  kind: "field" | "deliverable";
  id: string;
  name: string;
  need: "value" | "ready" | "signed";
  requiredBy: string;
};

const stateRank: Record<DeliverableState, number> = { missing: 0, in_progress: 1, ready: 2, signed: 3 };

export function deliverableApplies(
  deliverable: TeamDeliverable,
  issueId: string,
  values: IssueFieldValue[],
) {
  if (!deliverable.condition) return true;
  const value = values.find((v) => v.issueId === issueId && v.fieldId === deliverable.condition?.fieldId)?.value;
  return value !== undefined && deliverable.condition.in.includes(value);
}

export function deliverableState(issueId: string, deliverableId: string, issueDeliverables: IssueDeliverable[]) {
  return (
    issueDeliverables.find((d) => d.issueId === issueId && d.deliverableId === deliverableId)?.state ?? "missing"
  );
}

// A requirement applies once the target status is at or past the status that requires it,
// so jumping over phases still surfaces everything in between.
export function evaluateEntryRequirements(input: {
  issueId: string;
  targetStatusId: string;
  statuses: WorkflowStatus[];
  fields: TeamField[];
  values: IssueFieldValue[];
  deliverables: TeamDeliverable[];
  issueDeliverables: IssueDeliverable[];
}): UnmetRequirement[] {
  const target = input.statuses.find((status) => status.id === input.targetStatusId);
  if (!target || target.type === "cancelled" || target.type === "backlog") return [];
  const teamStatuses = input.statuses.filter((status) => status.teamId === target.teamId);
  const reached = (statusId: string | null) => {
    if (!statusId) return undefined;
    const status = teamStatuses.find((candidate) => candidate.id === statusId);
    return status && status.position <= target.position ? status : undefined;
  };
  const unmet: UnmetRequirement[] = [];

  for (const field of input.fields.filter((f) => f.teamId === target.teamId).sort((a, b) => a.position - b.position)) {
    const requiredBy = reached(field.requiredFromStatusId);
    const value = input.values.find((v) => v.issueId === input.issueId && v.fieldId === field.id)?.value;
    if (requiredBy && !value?.trim()) {
      unmet.push({ kind: "field", id: field.id, name: field.name, need: "value", requiredBy: requiredBy.name });
    }
  }

  for (const deliverable of input.deliverables
    .filter((d) => d.teamId === target.teamId)
    .sort((a, b) => a.position - b.position)) {
    if (!deliverableApplies(deliverable, input.issueId, input.values)) continue;
    const rank = stateRank[deliverableState(input.issueId, deliverable.id, input.issueDeliverables)];
    const signedBy = reached(deliverable.signedFromStatusId);
    const readyBy = reached(deliverable.readyFromStatusId);
    if (signedBy && rank < stateRank.signed) {
      unmet.push({ kind: "deliverable", id: deliverable.id, name: deliverable.name, need: "signed", requiredBy: signedBy.name });
    } else if (readyBy && rank < stateRank.ready) {
      unmet.push({ kind: "deliverable", id: deliverable.id, name: deliverable.name, need: "ready", requiredBy: readyBy.name });
    }
  }

  return unmet;
}

export function describeRequirement(requirement: UnmetRequirement) {
  if (requirement.kind === "field") return `${requirement.name} is empty`;
  return `${requirement.name} must be ${requirement.need === "signed" ? "signed" : "ready"}`;
}
