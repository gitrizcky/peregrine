import React from "react";
import { router } from "expo-router";
import { useWorkspace } from "../../src/data";
import { Screen, ReadState } from "../../src/ui";
import { TaskForm } from "../../src/task-form";
export default function NewTask() {
  const data = useWorkspace();
  return (
    <Screen>
      <ReadState query={data.metadata}>
        {data.metadata.data && (
          <TaskForm
            key={data.workspaceId + data.teamId}
            metadata={data.metadata.data}
            onSaved={(issue) =>
              router.replace({
                pathname: "/tasks/[id]",
                params: { id: issue.id },
              })
            }
          />
        )}
      </ReadState>
    </Screen>
  );
}
