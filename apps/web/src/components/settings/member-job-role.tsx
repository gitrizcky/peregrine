"use client";

import { useState } from "react";
import { jobRoleSchema, type JobRole, type User } from "@peregrine/types";
import { NativeSelect } from "@/components/ui/native-select";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function MemberJobRole({ user }: { user: User }) {
  const currentId = useWorkspaceStore((state) => state.currentUserId);
  const users = useWorkspaceStore((state) => state.users);
  const save = useWorkspaceStore((state) => state.saveJobRole);
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const admin =
    users.find((person) => person.id === currentId)?.workspaceRole === "Admin";
  if (!admin)
    return (
      <span className="text-xs text-muted-foreground">
        {user.jobRole ?? "No job role"}
      </span>
    );
  return (
    <div className="min-w-0 space-y-1">
      <NativeSelect
        aria-label={`Job role for ${user.name}`}
        className="w-full sm:w-44"
        disabled={pending}
        value={user.jobRole ?? ""}
        onChange={async (event) => {
          const value = event.target.value as JobRole | "";
          setPending(true);
          setError("");
          try {
            await save(user.id, value || null);
          } catch (reason) {
            setError(
              reason instanceof Error
                ? reason.message
                : "Unable to update job role.",
            );
          } finally {
            setPending(false);
          }
        }}
      >
        <option value="">No job role</option>
        {jobRoleSchema.options.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
      </NativeSelect>
      {error && (
        <p role="alert" className="max-w-64 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
