import { AuthCard } from "@/components/auth/auth-card";
import type { Metadata } from "next";
import { normalizeAuthError } from "@/lib/auth-errors";

export const metadata: Metadata = { title: "Sign in | KanbanKita", robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error, verified, reset } = await searchParams;
  return <AuthCard mode="login" error={normalizeAuthError("login", error)} verified={verified === "1"} reset={reset === "1"} />;
}
