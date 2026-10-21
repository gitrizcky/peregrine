import React from "react";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useData } from "../../src/runtime";
import { TaskList } from "../../src/task-list";
import { Screen, ReadState } from "../../src/ui";
export default function Cycle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useData();
  const query = useQuery({
    queryKey: ["cycle", id],
    queryFn: () => api.cycle(id),
  });
  if (!query.data)
    return (
      <Screen>
        <ReadState query={query}>{null}</ReadState>
      </Screen>
    );
  return (
    <TaskList
      cycleId={id}
      scopeWorkspaceId={query.data.workspaceId}
      title={query.data.name}
      subtitle={`${query.data.startsAt} — ${query.data.endsAt}`}
    />
  );
}
