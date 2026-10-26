"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveSchedule } from "@/actions/planning-actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/stores/workspace-store";
export function ScheduleFields({
  kind,
  id,
  start,
  end,
  onSaved,
}: {
  kind: "task" | "project" | "cycle";
  id: string;
  start?: string | null;
  end?: string | null;
  onSaved?: () => void;
}) {
  const [from, setFrom] = useState(start ?? ""),
    [to, setTo] = useState(end ?? ""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const router = useRouter();
  async function save() {
    if (pending) return;
    if (from && to && from > to) {
      setError("Start date must be on or before the end date.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await saveSchedule(kind, id, from || null, to || null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const savedStart = result.start,
        savedEnd = result.end;
      setFrom(savedStart ?? "");
      setTo(savedEnd ?? "");
      useWorkspaceStore.setState((s) =>
        kind === "task"
          ? {
              issues: s.issues.map((i) =>
                i.id === id
                  ? { ...i, plannedStart: savedStart, dueDate: savedEnd }
                  : i,
              ),
            }
          : kind === "project"
            ? {
                projects: s.projects.map((p) =>
                  p.id === id
                    ? { ...p, plannedStart: savedStart, targetDate: savedEnd }
                    : p,
                ),
              }
            : {
                cycles: s.cycles.map((c) =>
                  c.id === id
                    ? { ...c, startsAt: savedStart!, endsAt: savedEnd! }
                    : c,
                ),
              },
      );
      router.refresh();
      onSaved?.();
    } catch {
      setError("Unable to save dates. Please try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="min-w-0 space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="min-w-0 text-xs text-muted-foreground">
          {kind === "cycle" ? "Start date" : "Planned start"}
          <Input
            type="date"
            aria-label={kind === "cycle" ? "Start date" : "Planned start"}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="min-w-0 text-xs text-muted-foreground">
          {kind === "task" ? "Task due date" : "End date"}
          <Input
            type="date"
            aria-label={kind === "task" ? "Task due date" : "End date"}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={save}
      >
        {pending ? "Saving…" : "Save dates"}
      </Button>
    </div>
  );
}
