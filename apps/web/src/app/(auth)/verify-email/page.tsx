import type { Metadata } from "next";
import Link from "next/link";
import { AuthBrand } from "@/components/auth/auth-brand";
import { ResendVerificationForm, VerifyEmailForm } from "@/components/auth/email-verification-forms";
import { canVerifyEmail } from "@/lib/server/email-verification";

export const metadata: Metadata = { title: "Verify your email | KanbanKita", referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token, sent, delivery } = await searchParams;
  const hasToken = token !== undefined;
  const valid = typeof token === "string" && await canVerifyEmail(token);
  return (
    <main className="auth-shell flex min-h-dvh items-center justify-center px-4 py-10">
      <section aria-labelledby="verification-title" className="auth-panel w-full max-w-md p-6 sm:p-8">
        <AuthBrand />
        <h1 id="verification-title" className="mt-6 text-[26px] leading-8 font-bold tracking-[-0.03em]">
          {valid ? "Verify your email" : hasToken ? "Verification link unavailable" : "Check your email"}
        </h1>
        {valid ? <>
          <p className="mt-3 text-sm text-muted-foreground">Confirm your email address, then log in to open your workspace.</p>
          <VerifyEmailForm token={token as string} />
        </> : <>
          <p className="mt-3 text-sm text-muted-foreground" role={hasToken || delivery === "failed" ? "alert" : "status"}>
            {hasToken ? "This verification link is invalid, has expired, or has already been used. Request a new email below."
              : delivery === "failed" ? "Your account was created, but we couldn't send the verification email. Wait one minute, then try resending below."
              : sent === "1" ? "We sent you a verification link. Open it and select Verify email before logging in. The link expires in 24 hours."
              : "Verify your email before logging in. Open the link in your email, or request a new one below."}
          </p>
        </>}
        <ResendVerificationForm />
        <Link href="/login" className="mt-6 inline-block text-sm text-primary underline">Back to login</Link>
      </section>
    </main>
  );
}
