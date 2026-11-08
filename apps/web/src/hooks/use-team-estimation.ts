import { teamUsesEstimation } from "@/lib/estimation-visibility";
import { useWorkspaceStore } from "@/stores/workspace-store";

/** Whether story points and estimation controls apply to this team. Returns a boolean so components re-render only when it flips. */
export function useTeamEstimation(teamId: string | undefined) {
  return useWorkspaceStore((state) => teamUsesEstimation(state.teams.find((team) => team.id === teamId), state.cycles));
}

/** Whether any team in the workspace uses estimation (for workspace-wide settings such as job roles). */
export function useAnyTeamEstimation() {
  return useWorkspaceStore((state) => state.teams.length === 0 || state.teams.some((team) => teamUsesEstimation(team, state.cycles)));
}
