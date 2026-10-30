"use client";

import { useState } from "react";
import { UserMinus } from "lucide-react";
import type { User } from "@peregrine/types";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function RemoveMember({ user }: { user: User }) {
  const currentId = useWorkspaceStore((state) => state.currentUserId);
  const users = useWorkspaceStore((state) => state.users);
  const remove = useWorkspaceStore((state) => state.removeWorkspaceMember);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const admin = users.find((person) => person.id === currentId)?.workspaceRole === "Admin";
  if (!admin || user.id === currentId) return null;

  async function confirm() {
    setPending(true);
    setError("");
    try {
      await remove(user.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to remove this member.");
      setPending(false);
    }
  }

  return (
    <div className="w-full space-y-1 sm:w-auto">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirm removing ${user.name}`}>
          <span className="text-sm text-muted-foreground">Remove {user.name}? Their open tasks will be unassigned.</span>
          <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={confirm}>
            {pending ? "Removing…" : "Confirm remove"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Remove ${user.name} from workspace`}
          onClick={() => setConfirming(true)}
        >
          <UserMinus className="size-4" />
          Remove
        </Button>
      )}
      {error && (
        <p role="alert" className="max-w-64 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
