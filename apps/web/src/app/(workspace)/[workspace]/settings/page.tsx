import { SettingsPanel } from "@/components/settings/settings-panel";
import { ReportingSettings } from "@/components/planning/reporting-settings";
import { WorkspaceBilling } from "@/components/settings/workspace-billing";
import { planningContext } from "@/lib/server/planning";
import { workspaceBilling } from "@/lib/server/orders";
import { requireUser } from "@/lib/server/auth";
export default async function SettingsPage({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  const ctx = await planningContext(workspace, {});
  const admin = ctx.role === "Admin";
  const user = await requireUser();
  const billing = await workspaceBilling(ctx.workspace.id, user.id);
  return <SettingsPanel
    reportingSettings={<ReportingSettings workspaceId={ctx.workspace.id} timezone={ctx.workspace.reportingTimezone} admin={admin} />}
    billing={<WorkspaceBilling workspaceId={ctx.workspace.id} admin={admin} {...billing} />}
  />;
}
