"use client";
import { useState } from "react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import {
  previewClassificationAction,
  activateClassificationAction,
} from "@/actions/classification-actions";
import { reloadWorkspaceAction } from "@/actions/workspace-actions";
import { Button } from "@/components/ui/button";
export function ClassificationSettings() {
  const state = useWorkspaceStore();
  const [preview, setPreview] = useState<Extract<
    Awaited<ReturnType<typeof previewClassificationAction>>,
    { ok: true }
  > | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [backup, setBackup] = useState(false);
  if (
    state.users.find((u) => u.id === state.currentUserId)?.workspaceRole !==
    "Admin"
  )
    return null;
  async function run(activate: boolean) {
    setPending(true);
    setError("");
    try {
      if (activate && preview) {
        const response = await activateClassificationAction(
          state.workspace.id,
          preview.hash,
        );
        if (!response.ok) throw new Error(response.error);
        state.hydrateWorkspace(
          await reloadWorkspaceAction(state.workspace.slug),
          state.currentUserId,
        );
      } else {
        const response = await previewClassificationAction(state.workspace.id);
        if (!response.ok) throw new Error(response.error);
        setPreview(response);
        setBackup(false);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to activate classification",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      className="space-y-3 rounded-lg border p-4"
      aria-label="Work classification"
    >
      <h3 className="font-semibold">Work classification</h3>
      {state.workspace.classificationActivatedAt ? (
        <p>
          Epic → Story / Task / Bug → Subtask is active. WBS scheduling remains
          independent.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Review existing work before enabling Epics and work types. Deeper
            work nesting becomes direct Subtasks; WBS nesting stays intact.
          </p>
          <Button disabled={pending} onClick={() => run(false)}>
            Preview migration
          </Button>
          {preview && (
            <>
              <p>{preview.changes.length} items reviewed.</p>
              <ul className="text-sm text-destructive">
                {preview.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Type</th>
                      <th>Work parent (before → after)</th>
                      <th>Sprints (before → effective)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.changes.map((c) => (
                      <tr key={c.id}>
                        <td>{c.identifier}</td>
                        <td>{c.workType}</td>
                        <td>
                          {preview.changes.find((i) => i.id === c.oldParentId)
                            ?.identifier ??
                            c.oldParentId ??
                            "None"}{" "}
                          →{" "}
                          {preview.changes.find((i) => i.id === c.parentId)
                            ?.identifier ??
                            c.parentId ??
                            "None"}
                        </td>
                        <td>
                          {c.oldCycleIds
                            .map(
                              (id) =>
                                state.cycles.find((s) => s.id === id)?.name ??
                                id,
                            )
                            .join(", ") || "None"}{" "}
                          →{" "}
                          {c.effectiveCycleIds
                            .map(
                              (id) =>
                                state.cycles.find((s) => s.id === id)?.name ??
                                id,
                            )
                            .join(", ") || "None"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={backup}
                  onChange={(e) => setBackup(e.target.checked)}
                />
                I reviewed the changes and verified a backup and restoration
                procedure.
              </label>
              <Button
                disabled={pending || !backup || !!preview.errors.length}
                onClick={() => run(true)}
              >
                Approve and activate classification
              </Button>
            </>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
