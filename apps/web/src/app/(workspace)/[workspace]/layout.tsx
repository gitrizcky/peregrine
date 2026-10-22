import { cookies } from "next/headers";
import { ActivationMetrics } from "@/components/marketing/activation-metrics";
import type { ReactNode } from "react";
import { WorkspaceFrame } from "@/components/workspace/workspace-frame";
import { requireUser } from "@/lib/server/auth";
import { loadWorkspaceData } from "@/lib/server/workspace-data";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ workspace: string }>;
}) {
  const user = await requireUser();
  const { workspace } = await params;
  const initialData = await loadWorkspaceData(workspace, user.id);

  return (
    <WorkspaceFrame currentUserId={user.id} initialData={initialData}>
      <ActivationMetrics userId={user.id} registeredAt={user.createdAt.toISOString()} signup={(await cookies()).get("pmflow_signup")?.value === user.id} />
      {children}
    </WorkspaceFrame>
  );
}
