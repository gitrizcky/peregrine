import React, { useState } from "react";
import { Alert, Switch, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth, useWrite } from "../../src/runtime";
import { useWorkspace } from "../../src/data";
import { registerPush } from "../../src/notifications";
import { Screen, Label, Select, Button, ErrorText, styles } from "../../src/ui";
export default function More() {
  const auth = useAuth();
  const data = useWorkspace();
  const write = useWrite();
  const [error, setError] = useState<unknown>();
  const prefs = useQuery({
    queryKey: ["preferences"],
    queryFn: () => data.api.preferences(),
  });
  const update = useMutation({
    mutationFn: (value: { assignments: boolean; mentions: boolean }) => {
      write.check();
      return data.api.setPreferences(value);
    },
    onSuccess: () => write.refresh(),
  });
  return (
    <Screen>
      <Label heading>{auth.session?.user.name}</Label>
      <Label muted>{auth.session?.user.email}</Label>
      <Select
        label="Workspace"
        value={data.workspaceId}
        options={data.workspaces.data ?? []}
        onChange={data.selectWorkspace}
      />
      <Select
        label="Team"
        value={data.teamId}
        options={[
          { id: "", name: "All teams" },
          ...(data.metadata.data?.teams.filter((t) => !t.archived) ?? []),
        ]}
        onChange={data.selectTeam}
      />
      <Button title="Browse sprints" onPress={() => router.push("/cycles")} />
      <Label heading>Notifications</Label>
      <Button
        title="Enable notifications on this device"
        disabled={!write.writable}
        onPress={async () => {
          try {
            const enabled = await registerPush(auth.session!.token, true);
            Alert.alert(
              enabled ? "Notifications enabled" : "Notifications disabled",
              enabled
                ? "Assignment and mention alerts are ready."
                : "You can enable notifications in Android settings.",
            );
          } catch (e) {
            setError(e);
          }
        }}
      />
      {prefs.data &&
        (["assignments", "mentions"] as const).map((key) => (
          <View key={key} style={styles.row}>
            <Switch
              accessibilityLabel={
                key === "assignments"
                  ? "Assignment notifications"
                  : "Mention notifications"
              }
              value={prefs.data[key]}
              disabled={!write.writable || update.isPending}
              onValueChange={(value) =>
                update.mutate({ ...prefs.data!, [key]: value })
              }
            />
            <Label>
              {key === "assignments" ? "Assignments" : "Comment mentions"}
            </Label>
          </View>
        ))}
      <ErrorText error={error ?? update.error ?? prefs.error} />
      <Button
        title="Sign out"
        onPress={() => {
          void auth.logout().catch(setError);
        }}
      />
    </Screen>
  );
}
