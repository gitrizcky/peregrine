import type { Cycle, Team } from "@peregrine/types";

/** Workflows built for engineering teams; they keep story points and developer capacity on. */
const estimationWorkflows = new Set(["default", "enterprise-cr"]);

/**
 * Story points and job roles only make sense for sprint-style delivery. A team uses them when it follows an engineering workflow,
 * predates workflow templates (no recorded template, so nothing changes for existing teams), or has already created a sprint.
 */
export function teamUsesEstimation(team: Pick<Team, "id" | "workflowTemplate"> | undefined, cycles: Array<Pick<Cycle, "teamId">>) {
  if (!team) return true;
  return !team.workflowTemplate || estimationWorkflows.has(team.workflowTemplate) || cycles.some((cycle) => cycle.teamId === team.id);
}
