"use server";

import { expireTeamInvitation, listTeamInvitations } from "@/lib/server/invitations";

export async function listTeamInvitationsAction(teamId: string) {
  return listTeamInvitations(teamId);
}

export async function expireTeamInvitationAction(invitationId: string) {
  return expireTeamInvitation(invitationId);
}
