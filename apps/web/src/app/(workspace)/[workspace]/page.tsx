import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { workspaceHomePath } from "@/lib/server/workspaces";

// Membership is enforced by the workspace layout before this page renders.
export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ workspace: string }>;
}) {
  const { workspace } = await params;
  const user = await requireUser();

  redirect(await workspaceHomePath(workspace, user.id));
}
