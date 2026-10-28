"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { describeRequirement } from "@/lib/workflow/gates";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function GateWarningDialog() {
  const pending = useWorkspaceStore((state) => state.pendingStatusMove);
  const issue = useWorkspaceStore((state) => state.issues.find((candidate) => candidate.id === pending?.issueId));
  const target = useWorkspaceStore((state) => state.statuses.find((status) => status.id === pending?.patch.statusId));
  const confirmStatusMove = useWorkspaceStore((state) => state.confirmStatusMove);
  const cancelStatusMove = useWorkspaceStore((state) => state.cancelStatusMove);

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && cancelStatusMove()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move {issue?.identifier ?? "task"} to {target?.name ?? "this status"}?</DialogTitle>
          <DialogDescription>
            This status expects the items below. You can move the task anyway; the override is recorded.
          </DialogDescription>
        </DialogHeader>
        <ul aria-label="Missing requirements" className="space-y-1.5 text-sm">
          {pending?.missing.map((requirement) => (
            <li key={`${requirement.kind}-${requirement.id}`} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2">
              <span>{describeRequirement(requirement)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">from {requirement.requiredBy}</span>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={cancelStatusMove}>
            Cancel
          </Button>
          <Button onClick={confirmStatusMove}>Move anyway</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
