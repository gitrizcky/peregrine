import { useWorkspaceStore } from "@/stores/workspace-store";

/** The store is filled from server data after mount; until then pages render skeletons instead of empty states. */
export function useWorkspaceReady() {
  return useWorkspaceStore((state) => Boolean(state.workspace.slug));
}
