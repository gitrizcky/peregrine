import type { Metadata } from "next";
import Link from "next/link";
import { AuthBrand } from "@/components/auth/auth-brand";
import { ResetPasswordForm } from "@/components/auth/password-reset-forms";
import { canResetPassword } from "@/lib/server/password-reset";

export const metadata: Metadata = { title: "Reset your password | KanbanKita", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await searchParams;
  const valid = typeof token === "string" && await canResetPassword(token);
  return (
    <main className="auth-shell flex min-h-dvh items-center justify-center px-4 py-10">
      <section aria-labelledby="reset-password-title" className="auth-panel w-full max-w-md p-6 sm:p-8">
        <AuthBrand />
        <h1 id="reset-password-title" className="mt-6 text-[26px] leading-8 font-bold tracking-[-0.03em]">
          {valid ? "Choose a new password" : "Reset link unavailable"}
        </h1>
        {valid ? (
          <>
            <p className="mt-3 text-sm text-muted-foreground">Use at least 8 characters. This link can only be used once.</p>
            <ResetPasswordForm token={token as string} />
          </>
        ) : (
          <>
            <p role="alert" className="mt-3 text-sm text-muted-foreground">
              This password reset link is invalid, has expired, or has already been used. Request a new one.
            </p>
            <Link href="/forgot-password" className="mt-6 inline-block text-sm text-primary underline">Request a new link</Link>
          </>
        )}
        <Link href="/login" className="mt-6 block text-sm text-primary underline">Back to login</Link>
      </section>
    </main>
  );
}
