import { AuthCard } from "@/components/auth/auth-card";
import { normalizeAuthError } from "@/lib/auth-errors";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error, verified } = await searchParams;
  return <AuthCard mode="login" error={normalizeAuthError("login", error)} verified={verified === "1"} />;
}
