import React, { useEffect, useState } from "react";
import { FlatList, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { Issue, Project } from "@peregrine/types";
import { issuePrioritySchema } from "@peregrine/types";
import { useWorkspace } from "./data";
import { useAuth } from "./runtime";
import {
  Screen,
  Label,
  Button,
  Card,
  Select,
  ReadState,
  ErrorText,
  styles,
} from "./ui";
export function TaskCard({ issue }: { issue: Issue }) {
  return (
    <Card
      label={`${issue.identifier} ${issue.title}`}
      onPress={() =>
        router.push({ pathname: "/tasks/[id]", params: { id: issue.id } })
      }
    >
      <Label muted>
        {issue.identifier} · {issue.priority}
      </Label>
      <Label>{issue.title}</Label>
      {issue.dueDate && <Label muted>Due {issue.dueDate}</Label>}
    </Card>
  );
}
export function TaskList({
  mine = false,
  projectId,
  cycleId,
  title,
  subtitle,
  scopeWorkspaceId,
}: {
  mine?: boolean;
  projectId?: string;
  cycleId?: string;
  title?: string;
  subtitle?: string;
  scopeWorkspaceId?: string;
}) {
  const data = useWorkspace();
  const { online } = useAuth();
  const [statusId, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [assigneeId, setAssignee] = useState("");
  const [labelId, setLabel] = useState("");
  const [filters, setFilters] = useState(false);
  const [selectedProject, setProject] = useState("");
  useEffect(() => {
    setStatus("");
    setPriority("");
    setAssignee("");
    setLabel("");
    setProject("");
  }, [data.workspaceId]);
  const projectOptions = useQuery({
    queryKey: [
      "project-options",
      scopeWorkspaceId ?? data.workspaceId,
      data.teamId,
    ],
    queryFn: async () => {
      const all: Project[] = [];
      let cursor: string | undefined;
      do {
        const page = await data.api.projects(
          scopeWorkspaceId ?? data.workspaceId,
          data.teamId,
          cursor,
        );
        all.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return all;
    },
    enabled: filters && !!(scopeWorkspaceId ?? data.workspaceId) && !projectId,
  });
  useEffect(() => {
    if (scopeWorkspaceId && scopeWorkspaceId !== data.workspaceId)
      data.selectWorkspace(scopeWorkspaceId);
  }, [scopeWorkspaceId, data]);
  const params = {
    workspaceId: scopeWorkspaceId ?? data.workspaceId,
    teamId: projectId || cycleId ? "" : data.teamId,
    mine: mine ? "true" : undefined,
    statusId,
    priority,
    assigneeId,
    labelId,
    projectId: projectId ?? selectedProject,
    cycleId,
  };
  const query = useInfiniteQuery({
    queryKey: ["tasks", params],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      data.api.tasks({ ...params, cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: !!params.workspaceId,
  });
  const rows = [
    ...new Map(
      query.data?.pages.flatMap((page) => page.items).map((i) => [i.id, i]),
    ).values(),
  ];
  const metadata = data.metadata.data;
  return (
    <Screen title={title} scroll={false}>
      {subtitle && <Label muted>{subtitle}</Label>}
      <View style={styles.row}>
        <Button
          title="New task"
          disabled={!online || !metadata}
          onPress={() => router.push("/tasks/new")}
        />
        <Button title="Search" onPress={() => router.push("/search")} />
        <Button
          title={filters ? "Hide filters" : "Filters"}
          onPress={() => setFilters(!filters)}
        />
      </View>
      {filters && (
        <ScrollView
          style={{ maxHeight: 260 }}
          contentContainerStyle={{ gap: 4 }}
        >
          <Select
            label="Team"
            value={data.teamId}
            onChange={(id) => {
              data.selectTeam(id);
              setStatus("");
              setLabel("");
              setProject("");
            }}
            options={[
              { id: "", name: "All teams" },
              ...(metadata?.teams.filter((t) => !t.archived) ?? []),
            ]}
          />
          <Select
            label="Status"
            value={statusId}
            onChange={setStatus}
            options={[
              { id: "", name: "All statuses" },
              ...(metadata?.statuses.filter(
                (s) => !data.teamId || s.teamId === data.teamId,
              ) ?? []),
            ]}
          />
          {!projectId && (
            <Select
              label="Project"
              value={selectedProject}
              onChange={setProject}
              options={[
                { id: "", name: "All projects" },
                ...(projectOptions.data ?? []),
              ]}
            />
          )}
          <Select
            label="Priority"
            value={priority}
            onChange={setPriority}
            options={[
              { id: "", name: "All priorities" },
              ...issuePrioritySchema.options.map((name) => ({
                id: name,
                name,
              })),
            ]}
          />
          <Select
            label="Assignee"
            value={assigneeId}
            onChange={setAssignee}
            options={[{ id: "", name: "Anyone" }, ...(metadata?.users ?? [])]}
          />
          <Select
            label="Label"
            value={labelId}
            onChange={setLabel}
            options={[
              { id: "", name: "Any label" },
              ...(metadata?.labels.filter(
                (s) => !data.teamId || s.teamId === data.teamId,
              ) ?? []),
            ]}
          />
        </ScrollView>
      )}
      <ErrorText error={data.workspaces.error ?? data.metadata.error} />
      {data.workspaces.data?.length === 0 ? (
        <Label>No workspaces are available for this account.</Label>
      ) : (
        <ReadState query={query}>
          <FlatList
            data={rows}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <TaskCard issue={item} />}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            refreshing={query.isRefetching}
            onRefresh={() => {
              if (online) void query.refetch();
            }}
            ListEmptyComponent={<Label>No tasks match these filters.</Label>}
            ListFooterComponent={
              query.hasNextPage ? (
                <Button
                  title={query.isFetchingNextPage ? "Loading…" : "Load more"}
                  disabled={!online || query.isFetchingNextPage}
                  onPress={() => {
                    void query.fetchNextPage();
                  }}
                />
              ) : null
            }
          />
        </ReadState>
      )}
    </Screen>
  );
}
