"use client";
import { useState } from "react";
import {
  workTypeLabels,
  validWorkParent,
  isDeliveryType,
  epicRollup,
  type Issue,
  type WorkType,
} from "@peregrine/types";
import { useWorkspaceStore } from "@/stores/workspace-store";
import {
  previewWorkConversionAction,
  convertWorkAction,
} from "@/actions/work-conversion-actions";
import { reloadWorkspaceAction } from "@/actions/workspace-actions";
import { Button } from "@/components/ui/button";
export function WorkClassificationEditor({ issue }: { issue: Issue }) {
  const state = useWorkspaceStore();
  const [type, setType] = useState<WorkType>(issue.workType ?? "task");
  const [parentId, setParentId] = useState(issue.parentId ?? "");
  const [statusId, setStatusId] = useState(issue.statusId);
  const [preview, setPreview] = useState<Extract<
    Awaited<ReturnType<typeof previewWorkConversionAction>>,
    { ok: true }
  > | null>(null);
  const [clear, setClear] = useState(false);
  const [remove, setRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [linkId, setLinkId] = useState("");
  const parents = state.issues.filter(
    (i) =>
      i.id !== issue.id &&
      i.teamId === issue.teamId &&
      i.projectId === issue.projectId &&
      validWorkParent(type, i.workType ?? null),
  );
  const statuses = state.statuses.filter(
    (s) =>
      s.teamId === issue.teamId &&
      (s.workflowScope ?? "delivery") ===
        (type === "epic" ? "epic" : "delivery"),
  );
  const rollup = epicRollup(issue.id, state.issues, state.statuses);
  async function run(apply: boolean) {
    setError("");
    setPending(true);
    try {
      if (apply && preview) {
        const response = await convertWorkAction({
          id: issue.id,
          type,
          parentId: parentId || null,
          statusId,
          hash: preview.hash,
          clearEstimates: clear,
          removeSprints: remove,
        });
        if (!response.ok) throw new Error(response.error);
        state.hydrateWorkspace(
          await reloadWorkspaceAction(state.workspace.slug),
          state.currentUserId,
        );
        setPreview(null);
      } else {
        const response = await previewWorkConversionAction(issue.id);
        if (!response.ok) throw new Error(response.error);
        setPreview(response);
        setClear(false);
        setRemove(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to convert work");
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      className="space-y-3 rounded-lg border p-3"
      aria-label="Work classification"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Work classification</h3>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => state.deleteIssue(issue.id)}
        >
          Delete item
        </Button>
      </div>
      {issue.workType === "epic" && (
        <>
          <p className="text-sm">
            {rollup.progress === null
              ? "No active work"
              : `${rollup.completed}/${rollup.total} complete (${rollup.progress}%)`}{" "}
            · {rollup.points} SP · {rollup.unestimated} unestimated
          </p>
          <div className="flex gap-2">
            <select
              aria-label="Link delivery item"
              className="min-w-0 flex-1 rounded border bg-background p-2"
              value={linkId}
              onChange={(e) => setLinkId(e.target.value)}
            >
              <option value="">Link existing delivery item…</option>
              {state.issues
                .filter(
                  (i) =>
                    isDeliveryType(i.workType) &&
                    i.teamId === issue.teamId &&
                    i.projectId === issue.projectId &&
                    i.parentId !== issue.id,
                )
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.identifier} {i.title}
                  </option>
                ))}
            </select>
            <Button
              disabled={!linkId}
              onClick={() => {
                state.updateIssue(linkId, { parentId: issue.id });
                setLinkId("");
              }}
            >
              Link
            </Button>
          </div>
        </>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-sm">
          Type
          <select
            aria-label="Work type"
            className="block w-full rounded border bg-background p-2"
            value={type}
            onChange={(e) => {
              const t = e.target.value as WorkType;
              setType(t);
              setPreview(null);
              setParentId(
                validWorkParent(
                  t,
                  state.issues.find((i) => i.id === issue.parentId)?.workType ??
                    null,
                )
                  ? (issue.parentId ?? "")
                  : "",
              );
              setStatusId(
                state.statuses.find(
                  (s) =>
                    s.teamId === issue.teamId &&
                    (s.workflowScope ?? "delivery") ===
                      (t === "epic" ? "epic" : "delivery") &&
                    s.type ===
                      state.statuses.find((s) => s.id === issue.statusId)?.type,
                )?.id ?? "",
              );
            }}
          >
            {Object.entries(workTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Parent
          <select
            aria-label="Conversion parent"
            className="block w-full rounded border bg-background p-2"
            disabled={type === "epic"}
            value={parentId}
            onChange={(e) => {
              setParentId(e.target.value);
              setPreview(null);
            }}
          >
            <option value="">None</option>
            {parents.map((i) => (
              <option key={i.id} value={i.id}>
                {i.identifier} {i.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Status
          <select
            aria-label="Conversion status"
            className="block w-full rounded border bg-background p-2"
            value={statusId}
            onChange={(e) => {
              setStatusId(e.target.value);
              setPreview(null);
            }}
          >
            <option value="">Choose status</option>
            {statuses.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Button
        variant="outline"
        disabled={pending || !statusId || (type === "subtask" && !parentId)}
        onClick={() => run(false)}
      >
        Preview change
      </Button>
      {preview && (
        <div className="space-y-2 text-sm">
          {type === "epic" &&
            statuses.find((s) => s.id === statusId)?.type === "completed" &&
            rollup.completed < rollup.total && (
              <p role="alert">
                This Epic has unfinished delivery items. Confirming will close
                the Epic while keeping their statuses.
              </p>
            )}
          <p>
            {workTypeLabels[issue.workType ?? "task"]} → {workTypeLabels[type]};
            parent: {parentId || "None"}. Children remain:{" "}
            {preview.children.map((c) => c.identifier).join(", ") || "none"}.
            Incompatible children will block conversion.
          </p>
          {!isDeliveryType(type) && (
            <>
              <p>
                Direct sprints to remove:{" "}
                {preview.cycleIds
                  .map(
                    (id) => state.cycles.find((c) => c.id === id)?.name ?? id,
                  )
                  .join(", ") || "none"}
                . Estimate: {preview.storyPoints ?? "unestimated"}; allocated:{" "}
                {Object.values(preview.allocations).reduce((a, b) => a + b, 0)}{" "}
                SP.
              </p>
              {preview.cycleIds.length > 0 && (
                <label className="block">
                  <input
                    type="checkbox"
                    checked={remove}
                    onChange={(e) => setRemove(e.target.checked)}
                  />{" "}
                  Remove direct sprint memberships
                </label>
              )}
              {(preview.storyPoints !== null ||
                Object.keys(preview.allocations).length > 0) && (
                <label className="block">
                  <input
                    type="checkbox"
                    checked={clear}
                    onChange={(e) => setClear(e.target.checked)}
                  />{" "}
                  Clear estimate and allocations
                </label>
              )}
            </>
          )}
          <Button disabled={pending} onClick={() => run(true)}>
            Confirm change
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
