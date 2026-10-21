import React from "react";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useData } from "../../src/runtime";
import { TaskList } from "../../src/task-list";
import { Screen, ReadState } from "../../src/ui";
export default function Project() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useData();
  const query = useQuery({
    queryKey: ["project", id],
    queryFn: () => api.project(id),
  });
  if (!query.data)
    return (
      <Screen>
        <ReadState query={query}>{null}</ReadState>
      </Screen>
    );
  return (
    <TaskList
      projectId={id}
      scopeWorkspaceId={query.data.workspaceId}
      title={query.data.name}
      subtitle={`${query.data.status} · Target ${query.data.targetDate ?? "not set"}\n${query.data.description}`}
    />
  );
}
