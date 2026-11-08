import { AuthCard } from "@/components/auth/auth-card";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { normalizeAuthError } from "@/lib/auth-errors";
import { getCurrentUser } from "@/lib/server/auth";
import { landingPath, lastWorkspaceCookie } from "@/lib/server/workspaces";
import { safeCheckoutPath } from "@/lib/server/orders";

export const metadata: Metadata = { title: "Sign in | KanbanKita", robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // The installed app starts here, so someone already signed in goes straight to their workspace.
  const query = await searchParams;
  // Checkout sends signed-out buyers here and expects them back on the order page.
  const next = safeCheckoutPath(query.next) ?? undefined;
  const user = await getCurrentUser();
  if (user && next) redirect(next);
  if (user) redirect(await landingPath(user.id, (await cookies()).get(lastWorkspaceCookie)?.value));

  const { error, verified, reset } = query;
  return <AuthCard mode="login" error={normalizeAuthError("login", error)} verified={verified === "1"} reset={reset === "1"} next={next} />;
}
