"use client";

import { useEffect, useState } from "react";
import { expireTeamInvitationAction, listTeamInvitationsAction } from "@/actions/team-invitation-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Invitations = NonNullable<Awaited<ReturnType<typeof listTeamInvitationsAction>>>;
type Status = Invitations[number]["status"];

const date = (value: Date) => value.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const statusLabel: Record<Status, string> = { pending: "Pending", not_sent: "Not sent", accepted: "Accepted", expired: "Expired" };
const statusVariant: Record<Status, "default" | "secondary" | "outline" | "destructive"> = { pending: "default", not_sent: "destructive", accepted: "secondary", expired: "outline" };

/** Invitation history for one team. `refreshKey` changes after a new invitation is sent. */
export function TeamInvitations({ teamId, refreshKey }: { teamId: string; refreshKey: number }) {
  const [invitations, setInvitations] = useState<Invitations | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listTeamInvitationsAction(teamId).then(
      (rows) => { if (!cancelled) { setInvitations(rows); setLoadError(""); } },
      () => { if (!cancelled) setLoadError("Unable to load invitations."); },
    );
    return () => { cancelled = true; };
  }, [teamId, refreshKey, reloads]);

  async function expire(id: string) {
    setPendingId(id);
    setError("");
    try {
      const result = await expireTeamInvitationAction(id);
      if ("error" in result) setError(result.error ?? "");
      setConfirmId(null);
      setReloads((value) => value + 1);
    } catch {
      setError("The invitation could not be expired. Please try again.");
    } finally {
      setPendingId(null);
    }
  }

  if (loadError) return <p role="alert" className="mt-3 text-sm text-destructive">{loadError}</p>;
  // Null means the viewer cannot manage this team's invitations.
  if (!invitations?.length) return null;

  return (
    <div className="mt-4">
      <h4 className="mb-2 text-xs font-medium uppercase text-muted-foreground">Invitations</h4>
      <ul className="rounded-xl border border-border">
        {invitations.map((invitation) => {
          const open = invitation.status === "pending" || invitation.status === "not_sent";
          return (
            <li key={invitation.id} className="flex min-h-14 flex-wrap items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{invitation.name} <span className="font-normal text-muted-foreground">· {invitation.role}</span></p>
                <p className="truncate text-xs text-muted-foreground">
                  {invitation.email} · Invited {date(invitation.createdAt)} ·{" "}
                  {invitation.acceptedAt ? `Accepted ${date(invitation.acceptedAt)}` : `${open ? "Expires" : "Expired"} ${date(invitation.expiresAt)}`}
                </p>
              </div>
              <Badge variant={statusVariant[invitation.status]}>{statusLabel[invitation.status]}</Badge>
              {open && (confirmId === invitation.id ? (
                <span className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="destructive" disabled={pendingId !== null} onClick={() => expire(invitation.id)}>
                    {pendingId === invitation.id ? "Expiring…" : "Confirm expire"}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" disabled={pendingId !== null} onClick={() => setConfirmId(null)}>Cancel</Button>
                </span>
              ) : (
                <Button type="button" size="sm" variant="ghost" disabled={pendingId !== null} onClick={() => setConfirmId(invitation.id)}>Expire now</Button>
              ))}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      <p className="mt-2 text-xs text-muted-foreground">Expiring an invitation disables its link and frees its seat. Invite the same email again to send a new link.</p>
    </div>
  );
}
