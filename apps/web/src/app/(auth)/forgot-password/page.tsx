import type { Metadata } from "next";
import Link from "next/link";
import { AuthBrand } from "@/components/auth/auth-brand";
import { ForgotPasswordForm } from "@/components/auth/password-reset-forms";

export const metadata: Metadata = { title: "Forgot your password | KanbanKita", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ForgotPasswordPage() {
  return (
    <main className="auth-shell flex min-h-dvh items-center justify-center px-4 py-10">
      <section aria-labelledby="forgot-password-title" className="auth-panel w-full max-w-md p-6 sm:p-8">
        <AuthBrand />
        <h1 id="forgot-password-title" className="mt-6 text-[26px] leading-8 font-bold tracking-[-0.03em]">Forgot your password?</h1>
        <p className="mt-3 text-sm text-muted-foreground">Enter the email on your account and we&apos;ll send you a link to reset your password.</p>
        <ForgotPasswordForm />
        <Link href="/login" className="mt-6 inline-block text-sm text-primary underline">Back to login</Link>
      </section>
    </main>
  );
}
