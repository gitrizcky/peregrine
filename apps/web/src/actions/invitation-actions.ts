"use server";

import { redirect } from "next/navigation";
import { createSession } from "@/lib/server/auth";
import { acceptInvitation, InvitationError } from "@/lib/server/invitations";

export async function acceptInvitationAction(_previous: { error: string }, formData: FormData) {
  let accepted;
  try {
    accepted = await acceptInvitation(String(formData.get("token") ?? ""), String(formData.get("password") ?? ""));
  } catch (error) {
    return { error: error instanceof InvitationError ? error.message : "The invitation could not be accepted. Please try again." };
  }
  await createSession(accepted.userId);
  redirect(accepted.path);
}
