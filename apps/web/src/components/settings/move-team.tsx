"use client";

import { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { moveTeamAction, previewTeamMoveAction, teamMoveDestinationsAction } from "@/actions/team-transfer-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/ui/field";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function MoveTeam({ teamId, teamName }: { teamId: string; teamName: string }) {
  const admin = useWorkspaceStore(state => state.users.find(user => user.id === state.currentUserId)?.workspaceRole === "Admin");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<Awaited<ReturnType<typeof teamMoveDestinationsAction>> | null>(null);
  const [destinationId, setDestinationId] = useState("");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewTeamMoveAction>> | null>(null);

  async function load() {
    setOpen(true);
    setPending(true);
    setError("");
    setPreview(null);
    setOptions(null);
    setDestinationId("");
    try { setOptions(await teamMoveDestinationsAction(teamId)); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to load destination workspaces."); }
    finally { setPending(false); }
  }

  async function submit() {
    if (!options || !destinationId || pending) return;
    setPending(true);
    setError("");
    const input = { teamId, sourceId: options.sourceId, destinationId };
    try {
      if (!preview) {
        setPreview(await previewTeamMoveAction(input));
        setPending(false);
      } else {
        const result = await moveTeamAction(input);
        // Stay pending until navigation so the move cannot be submitted twice.
        // Reload the workspace store and sidebar together after changing workspace.
        window.location.assign(result.path);
      }
    } catch (error) {
      setPreview(null);
      setError(error instanceof Error ? error.message : "Unable to move this team. Review the destination and try again.");
      setPending(false);
    }
  }

  if (!admin) return null;

  return <>
    <Button type="button" variant="ghost" className="gap-2" onClick={load}><ArrowRightLeft className="size-4" />Move team</Button>
    <Dialog open={open} onOpenChange={value => { if (!pending) setOpen(value); }}>
      <DialogContent>
        <DialogTitle>Move {teamName}</DialogTitle>
        <DialogDescription>Move this team and all its tasks, projects, sprints, workflow, checklists, attachments, and reporting history to another workspace. IDs and task identifiers stay the same.</DialogDescription>
        {options && <>
          <Field label="Destination workspace" htmlFor={`move-team-${teamId}`}>
            <NativeSelect id={`move-team-${teamId}`} value={destinationId} disabled={pending} onChange={event => { setDestinationId(event.target.value); setPreview(null); setError(""); }}>
              <option value="">Choose a workspace</option>
              {options.destinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name}</option>)}
            </NativeSelect>
          </Field>
          {!options.destinations.length && <p className="text-sm text-muted-foreground">You must be an admin in another workspace to move this team there.</p>}
          <p className="text-sm text-muted-foreground">Team members must already belong to the destination workspace. This move grants no new memberships or admin roles. Existing links will need the destination workspace URL.</p>
        </>}
        {preview && <div className="space-y-2 rounded-lg border border-border p-3 text-sm" aria-live="polite">
          <p>Move {preview.teamName} to <strong>{preview.destinationName}</strong>?</p>
          <p>{preview.tasks} tasks · {preview.projects} projects · {preview.sprints} sprints · {preview.members} team members</p>
          {preview.blockers.length ? <ul className="list-disc space-y-2 pl-5 text-destructive">{preview.blockers.map(blocker => <li key={blocker}>{blocker}</li>)}</ul> : <p>The team will leave this workspace. Its reporting history will move with it. Workspace billing and memberships stay in their current workspaces.</p>}
        </div>}
        {error && <p role="alert" className="whitespace-pre-line text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending || !destinationId || !!preview?.blockers.length} onClick={submit}>{pending ? "Please wait…" : preview ? "Confirm move" : "Review move"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
