import { cookies } from "next/headers";
import { ActivationMetrics } from "@/components/marketing/activation-metrics";
import type { ReactNode } from "react";
import { WorkspaceFrame } from "@/components/workspace/workspace-frame";
import { requireUser } from "@/lib/server/auth";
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

  return (
    <WorkspaceFrame currentUserId={user.id} tourCompleted={user.tourCompletedAt !== null} initialData={initialData} workspaces={workspaces}>
      <ActivationMetrics userId={user.id} registeredAt={user.createdAt.toISOString()} signup={(await cookies()).get("kanbankita_signup")?.value === user.id} />
      {children}
    </WorkspaceFrame>
  );
}
