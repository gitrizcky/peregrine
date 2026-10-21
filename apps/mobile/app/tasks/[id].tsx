import React, { useEffect, useRef, useState } from "react";
import { useLocalSearchParams, router } from "expo-router";
import * as Crypto from "expo-crypto";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useData, useWrite } from "../../src/runtime";
import {
  Screen,
  ReadState,
  Label,
  Button,
  Field,
  Select,
  ErrorText,
  Card,
} from "../../src/ui";
import { TaskForm } from "../../src/task-form";
import { TaskCard } from "../../src/task-list";
export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, workspaceId, selectWorkspace } = useData();
  const write = useWrite();
  const task = useQuery({
    queryKey: ["task", id],
    queryFn: () => api.task(id),
  });
  useEffect(() => {
    if (task.data?.workspaceId && task.data.workspaceId !== workspaceId)
      selectWorkspace(task.data.workspaceId);
  }, [task.data?.workspaceId, workspaceId, selectWorkspace]);
  const metadata = useQuery({
    queryKey: ["metadata", task.data?.workspaceId],
    queryFn: () => api.metadata(task.data!.workspaceId),
    enabled: !!task.data?.workspaceId,
  });
  const comments = useInfiniteQuery({
    queryKey: ["comments", id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.comments(id, pageParam),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: !!task.data,
  });
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const retry = useRef({ fingerprint: "", key: "" });
  const send = useMutation({
    mutationFn: async () => {
      write.check();
      const ids = mentions.filter((userId) =>
        metadata.data?.users.some(
          (u) => u.id === userId && body.includes(`@${u.name}`),
        ),
      );
      const fingerprint = JSON.stringify([id, body, ids]);
      if (fingerprint !== retry.current.fingerprint)
        retry.current = { fingerprint, key: Crypto.randomUUID() };
      return api.comment(id, body, ids, retry.current.key);
    },
    onSuccess: async () => {
      setBody("");
      setMentions([]);
      retry.current = { fingerprint: "", key: "" };
      await write.refresh();
    },
  });
  const issue = task.data?.issue;
  return (
    <Screen>
      <ReadState query={task}>
        {issue && (
          <>
            <Label muted>{issue.identifier}</Label>
            <Label heading>{issue.title}</Label>
            {editing && metadata.data ? (
              <TaskForm
                issue={issue}
                metadata={metadata.data}
                onSaved={() => setEditing(false)}
              />
            ) : (
              <>
                <Label>{issue.description || "No description yet."}</Label>
                <Label muted>
                  Status:{" "}
                  {metadata.data?.statuses.find((s) => s.id === issue.statusId)
                    ?.name ?? "—"}{" "}
                  · {issue.priority}
                </Label>
                <Label muted>
                  Assignees:{" "}
                  {issue.assigneeIds
                    .map(
                      (uid) =>
                        metadata.data?.users.find((u) => u.id === uid)?.name ??
                        "Team member",
                    )
                    .join(", ") || "Unassigned"}
                </Label>
                <Label muted>
                  Labels:{" "}
                  {issue.labelIds
                    .map(
                      (lid) =>
                        metadata.data?.labels.find((l) => l.id === lid)?.name ??
                        "Label",
                    )
                    .join(", ") || "None"}
                </Label>
                <Label muted>
                  Planned {issue.plannedStart ?? "—"} · Due{" "}
                  {issue.dueDate ?? "—"}
                </Label>
                {issue.projectId && (
                  <Button
                    title="View project"
                    onPress={() =>
                      router.push({
                        pathname: "/projects/[id]",
                        params: { id: issue.projectId! },
                      })
                    }
                  />
                )}
                <Button
                  title="Edit task"
                  disabled={!write.writable || !metadata.data}
                  onPress={() => setEditing(true)}
                />
              </>
            )}
            {editing && (
              <Button
                title="Cancel editing"
                onPress={() => setEditing(false)}
              />
            )}
            {!!task.data?.children.length && <Label heading>Subtasks</Label>}
            {task.data?.children.map((child) => (
              <TaskCard key={child.id} issue={child} />
            ))}
            {!!task.data?.relatedIssues.length && (
              <Label heading>Related tasks</Label>
            )}
            {task.data?.relatedIssues.map((related) => (
              <TaskCard key={related.id} issue={related} />
            ))}
            <Label heading>Comments</Label>
            <ReadState query={comments}>
              {comments.data?.pages
                .flatMap((p) => p.items)
                .map((comment) => (
                  <Card key={comment.id}>
                    <Label muted>
                      {metadata.data?.users.find((u) => u.id === comment.userId)
                        ?.name ?? "Team member"}{" "}
                      · {new Date(comment.createdAt).toLocaleString()}
                    </Label>
                    <Label>{comment.body}</Label>
                  </Card>
                ))}
              {comments.hasNextPage && (
                <Button
                  title="Older comments"
                  disabled={!write.writable || comments.isFetchingNextPage}
                  onPress={() => {
                    void comments.fetchNextPage();
                  }}
                />
              )}
            </ReadState>
            <Field
              label="Comment"
              value={body}
              onChangeText={setBody}
              multiline
              editable={write.writable && !send.isPending}
              maxLength={20000}
            />
            <Select
              label="Mention a teammate"
              value=""
              enabled={write.writable && !send.isPending}
              options={[
                { id: "", name: "Choose a teammate" },
                ...(metadata.data?.users.map((u) => ({
                  id: u.id,
                  name: `${u.name} (${u.email})`,
                })) ?? []),
              ]}
              onChange={(uid) => {
                const user = metadata.data?.users.find((u) => u.id === uid);
                if (user) {
                  setBody((text) => `${text}${text ? " " : ""}@${user.name} `);
                  setMentions((ids) => [...new Set([...ids, uid])]);
                }
              }}
            />
            {!!mentions.length && (
              <Button
                title="Clear mention recipients"
                onPress={() => setMentions([])}
              />
            )}
            <ErrorText error={send.error ?? metadata.error} />
            <Button
              title={send.isPending ? "Sending…" : "Post comment"}
              disabled={!write.writable || !body.trim() || send.isPending}
              onPress={() => send.mutate()}
            />
          </>
        )}
      </ReadState>
    </Screen>
  );
}
