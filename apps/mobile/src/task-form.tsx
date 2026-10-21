import React, { useRef, useState } from "react";
import { Platform, Switch, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Crypto from "expo-crypto";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { Issue, IssuePriority, Project } from "@peregrine/types";
import { issuePrioritySchema } from "@peregrine/types";
import {
  taskCreateSchema,
  taskPatchSchema,
  type Metadata,
  type TaskPatch,
} from "@peregrine/types/mobile";
import { useData, useWrite } from "./runtime";
import { Button, Field, Label, Select, ErrorText, styles } from "./ui";
function DateField({
  label,
  value,
  onChange,
  enabled,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  enabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Label>
        {label}: {value ?? "Not set"}
      </Label>
      <View style={styles.row}>
        <Button
          title={`Set ${label.toLowerCase()}`}
          disabled={!enabled}
          onPress={() => setOpen(true)}
        />
        {value && (
          <Button
            title={`Clear ${label.toLowerCase()}`}
            disabled={!enabled}
            onPress={() => onChange(null)}
          />
        )}
      </View>
      {open && (
        <DateTimePicker
          value={value ? new Date(`${value}T12:00:00`) : new Date()}
          mode="date"
          onChange={(event, date) => {
            setOpen(Platform.OS === "ios" && event.type !== "dismissed");
            if (event.type !== "dismissed" && date)
              onChange(
                `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
              );
          }}
        />
      )}
    </View>
  );
}
export function TaskForm({
  metadata,
  issue,
  onSaved,
}: {
  metadata: Metadata;
  issue?: Issue;
  onSaved: (issue: Issue) => void;
}) {
  const { api, teamId: selectedTeam } = useData();
  const write = useWrite();
  const [teamId, setTeam] = useState(
    issue?.teamId ??
      (selectedTeam || metadata.teams.find((t) => !t.archived)?.id || ""),
  );
  const [title, setTitle] = useState(issue?.title ?? "");
  const [description, setDescription] = useState(issue?.description ?? "");
  const [statusId, setStatus] = useState(
    issue?.statusId ??
      metadata.statuses.find((s) => s.teamId === teamId)?.id ??
      "",
  );
  const [priority, setPriority] = useState<IssuePriority>(
    issue?.priority ?? "No Priority",
  );
  const [assigneeIds, setAssignees] = useState<string[]>(
    issue?.assigneeIds ?? [],
  );
  const [labelIds, setLabels] = useState<string[]>(issue?.labelIds ?? []);
  const [projectId, setProject] = useState<string | null>(
    issue?.projectId ?? null,
  );
  const [dueDate, setDueDate] = useState<string | null>(issue?.dueDate ?? null);
  const [plannedStart, setStart] = useState<string | null>(
    issue?.plannedStart ?? null,
  );
  const baseline = useRef(issue);
  const retry = useRef({ fingerprint: "", key: "" });
  const projects = useQuery({
    queryKey: ["project-options", metadata.workspace.id, teamId],
    queryFn: async () => {
      const all: Project[] = [];
      let cursor: string | undefined;
      do {
        const page = await api.projects(metadata.workspace.id, teamId, cursor);
        all.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return all;
    },
    enabled: !!teamId,
  });
  const save = useMutation({
    mutationFn: async () => {
      write.check();
      const fields = {
        title,
        description,
        statusId,
        priority,
        assigneeIds,
        labelIds,
        projectId,
        dueDate,
        plannedStart,
      };
      if (issue) {
        const patch: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(fields))
          if (
            JSON.stringify(value) !==
            JSON.stringify(baseline.current?.[key as keyof Issue] ?? null)
          )
            patch[key] = value;
        if (!Object.keys(patch).length) return issue;
        return api.updateTask(
          issue.id,
          taskPatchSchema.parse(patch) as TaskPatch,
        );
      }
      const input = taskCreateSchema.parse({ ...fields, teamId });
      const fingerprint = JSON.stringify(input);
      if (retry.current.fingerprint !== fingerprint)
        retry.current = { fingerprint, key: Crypto.randomUUID() };
      return api.createTask(input, retry.current.key);
    },
    onSuccess: async (result) => {
      await write.refresh();
      onSaved(result);
    },
  });
  const editable = write.writable && !save.isPending;
  const toggle = (values: string[], id: string) =>
    values.includes(id) ? values.filter((v) => v !== id) : [...values, id];
  return (
    <>
      {!issue && (
        <Select
          label="Team"
          value={teamId}
          enabled={editable}
          options={metadata.teams.filter((t) => !t.archived)}
          onChange={(id) => {
            setTeam(id);
            setStatus(metadata.statuses.find((s) => s.teamId === id)?.id ?? "");
            setLabels([]);
            setProject(null);
          }}
        />
      )}
      <Field
        label="Title"
        value={title}
        onChangeText={setTitle}
        editable={editable}
        maxLength={500}
      />
      <Field
        label="Description"
        value={description}
        onChangeText={setDescription}
        editable={editable}
        multiline
        maxLength={50000}
      />
      <Select
        label="Status"
        value={statusId}
        enabled={editable}
        onChange={setStatus}
        options={metadata.statuses.filter((s) => s.teamId === teamId)}
      />
      <Select
        label="Priority"
        value={priority}
        enabled={editable}
        onChange={(v) => setPriority(v as IssuePriority)}
        options={issuePrioritySchema.options.map((name) => ({
          id: name,
          name,
        }))}
      />
      <Select
        label="Project"
        value={projectId ?? ""}
        enabled={editable && !!projects.data}
        onChange={(id) => setProject(id || null)}
        options={[{ id: "", name: "No project" }, ...(projects.data ?? [])]}
      />
      <Label heading>Assignees</Label>
      {metadata.users.map((user) => (
        <View key={user.id} style={styles.row}>
          <Switch
            accessibilityLabel={`Assign ${user.name} (${user.email})`}
            disabled={!editable}
            value={assigneeIds.includes(user.id)}
            onValueChange={() => setAssignees(toggle(assigneeIds, user.id))}
          />
          <Label>{user.name}</Label>
        </View>
      ))}
      <Label heading>Labels</Label>
      {metadata.labels
        .filter((l) => l.teamId === teamId)
        .map((label) => (
          <View key={label.id} style={styles.row}>
            <Switch
              accessibilityLabel={`Label ${label.name}`}
              disabled={!editable}
              value={labelIds.includes(label.id)}
              onValueChange={() => setLabels(toggle(labelIds, label.id))}
            />
            <Label>{label.name}</Label>
          </View>
        ))}
      <DateField
        label="Planned start"
        value={plannedStart}
        onChange={setStart}
        enabled={editable}
      />
      <DateField
        label="Due date"
        value={dueDate}
        onChange={setDueDate}
        enabled={editable}
      />
      <ErrorText error={save.error ?? projects.error} />
      <Button
        title={
          save.isPending ? "Saving…" : issue ? "Save changes" : "Create task"
        }
        disabled={!editable || !title.trim() || !statusId}
        onPress={() => save.mutate()}
      />
    </>
  );
}
