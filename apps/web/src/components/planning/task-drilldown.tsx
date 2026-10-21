"use client";
import { useWorkspaceStore } from "@/stores/workspace-store";
export function DrilldownTask({ id, label }: { id: string; label: string }) {
  const exists = useWorkspaceStore((s) => s.issues.some((i) => i.id === id)),
    select = useWorkspaceStore((s) => s.selectIssue);
  return exists ? (
    <button
      type="button"
      className="max-w-full break-words text-left underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => select(id)}
    >
      {label}
    </button>
  ) : (
    <span>
      {label} <span className="text-xs text-muted-foreground">(deleted)</span>
    </span>
  );
}
