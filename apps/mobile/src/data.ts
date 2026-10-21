import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useData } from "./runtime";
export function useWorkspace() {
  const data = useData();
  const workspaces = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => data.api.workspaces(),
  });
  useEffect(() => {
    if (
      workspaces.data?.length &&
      !workspaces.data.some((w) => w.id === data.workspaceId)
    )
      data.selectWorkspace(workspaces.data[0].id);
  }, [workspaces.data, data.workspaceId, data]);
  const metadata = useQuery({
    queryKey: ["metadata", data.workspaceId],
    queryFn: () => data.api.metadata(data.workspaceId),
    enabled: !!data.workspaceId,
  });
  return { ...data, workspaces, metadata };
}
