import { AuthCard } from "@/components/auth/auth-card";
import { normalizeAuthError } from "@/lib/auth-errors";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error } = await searchParams;
  return <AuthCard mode="register" error={normalizeAuthError("register", error)} />;
}
