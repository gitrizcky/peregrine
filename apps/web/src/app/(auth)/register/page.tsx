import { AuthCard } from "@/components/auth/auth-card";
import type { Metadata } from "next";
import { normalizeAuthError } from "@/lib/auth-errors";

export const metadata: Metadata = { title: "Create your account | KanbanKita", robots: { index: false, follow: false } };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error } = await searchParams;
  return <AuthCard mode="register" error={normalizeAuthError("register", error)} />;
}
