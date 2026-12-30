import { cookies } from "next/headers";
import { ActivationMetrics } from "@/components/marketing/activation-metrics";
import type { ReactNode } from "react";
import { WorkspaceFrame } from "@/components/workspace/workspace-frame";
import { requireUser } from "@/lib/server/auth";
import Link from "next/link";
import { workspaceWritable } from "@/lib/server/billing-account";
import { hasRequestedAiAsisten } from "@/lib/server/feature-interest";
import { loadWorkspaceData } from "@/lib/server/workspace-data";
import { listUserWorkspaces } from "@/lib/server/workspaces";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ workspace: string }>;
}) {
  const user = await requireUser();
  const { workspace } = await params;
  const [initialData, workspaces] = await Promise.all([loadWorkspaceData(workspace, user.id), listUserWorkspaces(user.id)]);
  const [writable, aiAsistenRequested] = await Promise.all([workspaceWritable(initialData.workspace.id), hasRequestedAiAsisten(user.id, initialData.workspace.id)]);

  return (
    <WorkspaceFrame currentUserId={user.id} tourCompleted={user.tourCompletedAt !== null} initialData={initialData} workspaces={workspaces} aiAsistenRequested={aiAsistenRequested}>
      <ActivationMetrics userId={user.id} registeredAt={user.createdAt.toISOString()} signup={(await cookies()).get("kanbankita_signup")?.value === user.id} />
      {!writable && (
        <p role="status" className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm">
          Read-only: this workspace is beyond your billing plan&apos;s workspace limit. Everything stays viewable, but changes are paused.{" "}
          <Link href={`/${initialData.workspace.slug}/settings#billing`} className="font-medium underline underline-offset-2">Upgrade or choose active workspaces</Link>
        </p>
      )}
      {children}
    </WorkspaceFrame>
  );
}
