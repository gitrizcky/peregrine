import { isDeliveryWork } from "@peregrine/types";
import {
  canReceivePoints,
  type Issue,
  type SprintCapacity,
  type TeamMember,
  type User,
  type WorkflowStatus,
} from "@peregrine/types";

export function allocatedPoints(allocations?: Record<string, number>) {
  return Object.values(allocations ?? {}).reduce(
    (sum, value) => sum + value,
    0,
  );
}

export function utilization(planned: number, capacity: number | null) {
  if (capacity === null) return { percent: null, status: "Capacity not set" };
  if (capacity === 0)
    return {
      percent: null,
      status: planned > 0 ? "Over capacity" : "Unavailable",
    };
  return {
    percent: (planned / capacity) * 100,
    status:
      planned > capacity
        ? "Over capacity"
        : planned === capacity
          ? "At capacity"
          : "Under capacity",
  };
}

export function sprintWorkload(input: {
  teamId: string;
  cycleId: string;
  issues: Issue[];
  cycleIssues: { cycleId: string; issueId: string }[];
  users: User[];
  teamMembers: TeamMember[];
  capacities: SprintCapacity[];
  statuses: WorkflowStatus[];
}) {
  const ids = new Set(
    input.cycleIssues
      .filter((link) => link.cycleId === input.cycleId)
      .map((link) => link.issueId),
  );
  const statusTypes = new Map(
    input.statuses.map((status) => [status.id, status.type]),
  );
  const tasks = [
    ...new Map(
      input.issues
        .filter(
          (task) =>
            task.teamId === input.teamId &&
            isDeliveryWork(task) &&
            ids.has(task.id) &&
            statusTypes.get(task.statusId) !== "cancelled",
        )
        .map((task) => [task.id, task]),
    ).values(),
  ];
  const members = input.teamMembers.filter(
    (member) => member.teamId === input.teamId,
  );
  const eligible = input.users.filter(
    (user) =>
      members.some((member) => member.userId === user.id) &&
      canReceivePoints(user.jobRole),
  );
  const eligibleIds = new Set(eligible.map((user) => user.id));
  const effectiveAllocation = (task: Issue, userId: string) =>
    (task.assigneeIds.length
      ? task.assigneeIds
      : task.assigneeId
        ? [task.assigneeId]
        : []
    ).includes(userId) && eligibleIds.has(userId)
      ? (task.storyPointAllocations?.[userId] ?? 0)
      : 0;
  const rows = eligible.map((user) => {
    const assigned = tasks.filter(
      (task) => effectiveAllocation(task, user.id) > 0,
    );
    const planned = assigned.reduce(
      (sum, task) => sum + effectiveAllocation(task, user.id),
      0,
    );
    const completed = assigned
      .filter((task) => statusTypes.get(task.statusId) === "completed")
      .reduce((sum, task) => sum + effectiveAllocation(task, user.id), 0);
    const capacity =
      input.capacities.find(
        (row) => row.cycleId === input.cycleId && row.userId === user.id,
      )?.capacity ?? null;
    return {
      user,
      capacity,
      planned,
      completed,
      remaining: planned - completed,
      tasks: assigned,
      ...utilization(planned, capacity),
    };
  });
  const unestimated = tasks.filter((task) => task.storyPoints == null);
  const unallocated = tasks
    .filter((task) => task.storyPoints != null)
    .map((task) => ({
      task,
      points: Math.max(
        0,
        task.storyPoints! -
          eligible.reduce(
            (sum, user) => sum + effectiveAllocation(task, user.id),
            0,
          ),
      ),
    }))
    .filter((row) => row.points > 0);
  return {
    rows,
    unestimated,
    unallocated,
    unallocatedPoints: unallocated.reduce((sum, row) => sum + row.points, 0),
  };
}
