import type { Metadata } from "next";
import Link from "next/link";
import { AuthBrand } from "@/components/auth/auth-brand";
import { logoutAction } from "@/actions/auth-actions";
import { createWorkspaceAction } from "@/actions/workspace-actions";
import { SubmitButton } from "@/components/auth/auth-form-controls";
import { TemplatePicker } from "@/components/auth/template-picker";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/server/auth";
import { ownerWorkspaceQuota } from "@/lib/server/billing-account";
import { listUserWorkspaces, workspaceLimitMessage } from "@/lib/server/workspaces";

export const metadata: Metadata = { title: "Create a workspace | KanbanKita" };

export default async function NewWorkspacePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const [memberships, quota, { error }] = await Promise.all([listUserWorkspaces(user.id), ownerWorkspaceQuota(user.id), searchParams]);
  const current = memberships[0];
  const full = quota.used >= quota.plan.workspaces;
  return (
    <main className="auth-shell flex min-h-dvh items-center justify-center px-4 py-10">
      <section aria-labelledby="new-workspace-title" className="auth-panel w-full max-w-md p-6 sm:p-8">
        <AuthBrand />
        <h1 id="new-workspace-title" className="mt-6 text-[26px] leading-8 font-bold tracking-[-0.03em]">
          {current ? "Create a workspace" : "You're not in a workspace yet"}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {current
            ? "Start a separate workspace with its own teams, tasks, and members. You stay a member of your other workspaces."
            : "Ask a workspace admin to invite you, or create your own workspace to start planning with your team."}
        </p>
        {error === "name" && (
          <p role="alert" className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm">
            Enter a workspace name of up to 80 characters.
          </p>
        )}
        {error === "template" && (
          <p role="alert" className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm">
            Choose one of the available templates.
          </p>
        )}
        {full ? (
          <div role="status" className="mt-6 space-y-3 rounded-lg border border-border px-3.5 py-3 text-sm">
            <p>{workspaceLimitMessage(quota.plan)}</p>
            {quota.billingSlug && <Link href={`/${quota.billingSlug}/settings`} className="text-primary underline">Open Plan & billing</Link>}
          </div>
        ) : (
        <form action={createWorkspaceAction} className="mt-6 space-y-5">
          <div className="space-y-2">
            <label htmlFor="workspace-name" className="block text-sm font-medium">
              Workspace name
            </label>
            <Input
              id="workspace-name"
              className="h-12 px-3.5 text-base md:h-12 md:text-[15px]"
              name="name"
              defaultValue={`${user.name.split(" ")[0] || "My"} Workspace`}
              maxLength={80}
              required
            />
          </div>
          <TemplatePicker idPrefix="workspace-template" />
          <SubmitButton label="Create workspace" pendingLabel="Creating workspace…" />
        </form>
        )}
        {!full && quota.used > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">Your {quota.plan.name} plan: {quota.used} of {quota.plan.workspaces} workspaces used.</p>
        )}
        <div className="mt-6 flex items-center justify-between text-sm">
          {current ? (
            <Link href={`/${current.slug}`} className="text-primary underline">Back to {current.name}</Link>
          ) : (
            <span className="text-muted-foreground">Signed in as {user.email}</span>
          )}
          <form action={logoutAction}>
            <button type="submit" className="text-primary underline">Log out</button>
          </form>
        </div>
      </section>
    </main>
  );
}
