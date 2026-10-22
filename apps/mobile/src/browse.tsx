import React from "react";
import type { Project, Cycle } from "@peregrine/types";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useWorkspace } from "./data";
import { Screen, Card, Label, ReadState, Button } from "./ui";
import { useAuth } from "./runtime";
export function Browse({ kind }: { kind: "projects" | "cycles" }) {
  const { api, workspaceId, teamId } = useWorkspace();
  const { online } = useAuth();
  const query = useInfiniteQuery({
    queryKey: [kind, workspaceId, teamId],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      pageParam,
    }): Promise<{ items: (Project | Cycle)[]; nextCursor: string | null }> =>
      kind === "projects"
        ? api.projects(workspaceId, teamId, pageParam)
        : api.cycles(workspaceId, teamId, pageParam),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: !!workspaceId,
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Screen>
      <ReadState query={query}>
        {items.map((item) => (
          <Card
            key={item.id}
            onPress={() =>
              router.push({
                pathname:
                  kind === "projects" ? "/projects/[id]" : "/cycles/[id]",
                params: { id: item.id },
              })
            }
          >
            <Label>{item.name}</Label>
            {"status" in item ? (
              <>
                <Label muted>{item.status}</Label>
                <Label muted>
                  {item.targetDate
                    ? `Target ${item.targetDate}`
                    : "No target date"}
                </Label>
              </>
            ) : (
              <Label muted>
                {item.startsAt} — {item.endsAt}
              </Label>
            )}
          </Card>
        ))}
        {!items.length && <Label>No {kind === "cycles" ? "sprints" : kind} yet.</Label>}
        {query.hasNextPage && (
          <Button
            title="Load more"
            disabled={!online || query.isFetchingNextPage}
            onPress={() => {
              void query.fetchNextPage();
            }}
          />
        )}
      </ReadState>
    </Screen>
  );
}
