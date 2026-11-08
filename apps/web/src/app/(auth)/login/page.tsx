import { AuthCard } from "@/components/auth/auth-card";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { normalizeAuthError } from "@/lib/auth-errors";
import { getCurrentUser } from "@/lib/server/auth";
import { landingPath, lastWorkspaceCookie } from "@/lib/server/workspaces";

export const metadata: Metadata = { title: "Sign in | KanbanKita", robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // The installed app starts here, so someone already signed in goes straight to their workspace.
  const user = await getCurrentUser();
  if (user) redirect(await landingPath(user.id, (await cookies()).get(lastWorkspaceCookie)?.value));

  const { error, verified, reset } = await searchParams;
  return <AuthCard mode="login" error={normalizeAuthError("login", error)} verified={verified === "1"} reset={reset === "1"} />;
}
