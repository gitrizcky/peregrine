import type { Metadata } from "next";
import Link from "next/link";
import { InvitationForm } from "@/components/auth/invitation-form";
import { getInvitation } from "@/lib/server/invitations";

export const metadata: Metadata = {
  title: "Accept invitation | KanbanKita",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InvitationPage({ searchParams }: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const invitation = await getInvitation(token);
  return (
    <main className="dark auth-shell flex min-h-dvh items-center justify-center px-4 py-10">
      <section className="auth-panel w-full max-w-md rounded-2xl border p-6 sm:p-8">
        <p className="text-sm font-semibold">KanbanKita</p>
        <h1 className="mt-6 text-2xl font-semibold">{invitation ? `Join ${invitation.teamName}` : "Invitation unavailable"}</h1>
        {invitation ? (
          <>
            <p className="mt-3 text-sm text-muted-foreground">Hi {invitation.name}, this invitation is for {invitation.email}.</p>
            <InvitationForm token={token} />
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">This invitation is invalid, has expired, or has already been accepted. Ask your team administrator to send a new invitation.</p>
        )}
        <Link href="/login" className="mt-6 inline-block text-sm text-primary underline">Back to login</Link>
      </section>
    </main>
  );
}
