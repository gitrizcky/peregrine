import { isDeliveryType, type WorkType } from "@peregrine/types";

export type LegacyWork = {
  id: string;
  identifier: string;
  parentId: string | null;
  teamId: string;
  projectId: string | null;
  storyPoints?: number | null;
  storyPointAllocations?: Record<string, number>;
};
export function planClassification(
  items: LegacyWork[],
  links: { issueId: string; cycleId: string }[],
) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const errors: string[] = [];
  const cycleIds = (id: string) =>
    links
      .filter((l) => l.issueId === id)
      .map((l) => l.cycleId)
      .sort();
  const changes = items.map((item) => {
    let root = item;
    const visited = new Set([item.id]);
    while (root.parentId) {
      const parent = byId.get(root.parentId);
      if (
        !parent ||
        visited.has(parent.id) ||
        parent.teamId !== item.teamId ||
        parent.projectId !== item.projectId
      ) {
        errors.push(
          `${item.identifier}: missing, cyclic, or cross-team/project parent`,
        );
        break;
      }
      visited.add(parent.id);
      root = parent;
    }
    if (
      item.parentId &&
      (item.storyPoints != null ||
        Object.keys(item.storyPointAllocations ?? {}).length)
    )
      errors.push(
        `${item.identifier}: clear descendant estimates before migration`,
      );
    return {
      id: item.id,
      identifier: item.identifier,
      oldParentId: item.parentId,
      parentId: item.parentId ? root.id : null,
      workType: (item.parentId ? "subtask" : "task") as WorkType,
      oldCycleIds: cycleIds(item.id),
      effectiveCycleIds: cycleIds(root.id),
    };
  });
  return { changes, errors: [...new Set(errors)] };
}
export function workflowScope(type?: WorkType | null) {
  return type === "epic" ? "epic" : "delivery";
}
export function effectiveCycles(
  item: { id: string; parentId: string | null; workType?: WorkType | null },
  links: { issueId: string; cycleId: string }[],
) {
  return links
    .filter(
      (l) =>
        l.issueId === (item.workType === "subtask" ? item.parentId : item.id),
    )
    .map((l) => l.cycleId);
}
export function canEstimateWork(item: {
  workType?: WorkType | null;
  parentId?: string | null;
}) {
  return item.workType ? isDeliveryType(item.workType) : !item.parentId;
}
