"use client";

import { useState } from "react";
import { chooseActiveWorkspacesAction } from "@/actions/billing-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type AccountWorkspace = { id: string; name: string; slug: string; active: boolean };

/** Workspaces covered by the billing account; the owner chooses which stay editable when over quota. */
export function AccountWorkspaces({ workspaceId, workspaces, limit, isOwner }: {
  workspaceId: string; workspaces: AccountWorkspace[]; limit: number; isOwner: boolean;
}) {
  const over = workspaces.length > limit;
  const [selected, setSelected] = useState(() => workspaces.filter((item) => item.active).map((item) => item.id));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const changed = selected.join() !== workspaces.filter((item) => item.active).map((item) => item.id).join();

  function toggle(id: string) {
    setError("");
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : current.length < limit ? [...current, id] : current);
  }

  async function save() {
    setPending(true);
    setError("");
    try {
      const result = await chooseActiveWorkspacesAction(workspaceId, selected);
      if ("error" in result) setError(result.error ?? "");
    } catch {
      setError("Unable to save. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const editable = isOwner && over;
  return (
    <div className="space-y-2">
      <ul className="rounded-xl border border-border">
        {workspaces.map((item) => (
          <li key={item.id} className="flex min-h-11 items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
            {editable && <input type="checkbox" aria-label={`Keep ${item.name} active`} className="size-4" checked={selected.includes(item.id)} disabled={pending || (!selected.includes(item.id) && selected.length >= limit)} onChange={() => toggle(item.id)} />}
            <span className="min-w-0 flex-1 truncate text-sm">{item.name}{item.id === workspaceId && <span className="text-muted-foreground"> (this workspace)</span>}</span>
            <Badge variant={item.active ? "secondary" : "outline"}>{item.active ? "Active" : "Read-only"}</Badge>
          </li>
        ))}
      </ul>
      {over && <p className="text-xs text-muted-foreground">
        {editable
          ? `Choose up to ${limit} workspaces to keep editable. The others stay read-only, with all data kept, until you upgrade.`
          : "Workspaces beyond the plan's limit are read-only, with all data kept. The billing account owner can choose which stay active, or an admin can upgrade."}
      </p>}
      {editable && <Button type="button" size="sm" disabled={pending || !changed || !selected.length} onClick={save}>{pending ? "Saving…" : "Save active workspaces"}</Button>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
