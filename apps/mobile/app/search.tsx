import React, { useEffect, useState } from "react";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useWorkspace } from "../src/data";
import { Screen, Field, Label, Card, ReadState } from "../src/ui";
import { TaskCard } from "../src/task-list";
export default function Search() {
  const { api, workspaceId } = useWorkspace();
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(timer);
  }, [input]);
  const query = useQuery({
    queryKey: ["search", workspaceId, q],
    queryFn: () => api.search(workspaceId, q),
    enabled: !!workspaceId && !!q,
  });
  return (
    <Screen>
      <Field
        label="Search tasks and projects"
        value={input}
        onChangeText={setInput}
        maxLength={200}
        autoFocus
      />
      {q ? (
        <ReadState query={query}>
          <Label heading>Tasks</Label>
          {query.data?.issues.map((issue) => (
            <TaskCard key={issue.id} issue={issue} />
          ))}
          <Label heading>Projects</Label>
          {query.data?.projects.map((project) => (
            <Card
              key={project.id}
              onPress={() =>
                router.push({
                  pathname: "/projects/[id]",
                  params: { id: project.id },
                })
              }
            >
              <Label>{project.name}</Label>
            </Card>
          ))}
          {!query.data?.issues.length && !query.data?.projects.length && (
            <Label>No results.</Label>
          )}
        </ReadState>
      ) : (
        <Label muted>Search by task identifier, title, or description.</Label>
      )}
    </Screen>
  );
}
