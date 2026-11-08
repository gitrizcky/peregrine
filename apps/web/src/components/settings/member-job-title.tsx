"use client";

import { useId, useMemo, useState } from "react";
import type { User } from "@peregrine/types";
import { Input } from "@/components/ui/input";
import { jobTitleSuggestions } from "@/lib/workspace-templates";
import { useWorkspaceStore } from "@/stores/workspace-store";

/** Descriptive title such as "Recruiter". Admins edit it with suggestions from the workspace's templates; everyone else just sees it. It never changes permissions. */
export function MemberJobTitle({ user }: { user: User }) {
  const currentId = useWorkspaceStore((state) => state.currentUserId);
  const users = useWorkspaceStore((state) => state.users);
  const teams = useWorkspaceStore((state) => state.teams);
  const save = useWorkspaceStore((state) => state.saveJobTitle);
  const listId = useId();
  const [value, setValue] = useState(user.jobTitle ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const suggestions = useMemo(() => jobTitleSuggestions(teams.map((team) => team.workflowTemplate)), [teams]);
  const admin = users.find((person) => person.id === currentId)?.workspaceRole === "Admin";

  if (!admin) return user.jobTitle ? <span className="text-xs text-muted-foreground">{user.jobTitle}</span> : null;

  async function commit() {
    const next = value.trim();
    if (next === (user.jobTitle ?? "")) return;
    setPending(true);
    setError("");
    try {
      await save(user.id, next || null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update job title.");
      setValue(user.jobTitle ?? "");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-w-0 space-y-1">
      <Input
        aria-label={`Job title for ${user.name}`}
        className="h-9 w-full sm:w-44"
        placeholder="Job title"
        maxLength={80}
        list={listId}
        disabled={pending}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
      <datalist id={listId}>
        {suggestions.map((title) => <option key={title} value={title} />)}
      </datalist>
      {error && <p role="alert" className="max-w-64 text-xs text-destructive">{error}</p>}
    </div>
  );
}
