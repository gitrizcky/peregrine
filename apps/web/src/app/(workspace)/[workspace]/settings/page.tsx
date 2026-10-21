import { SettingsPanel } from "@/components/settings/settings-panel";
import { ReportingSettings } from "@/components/planning/reporting-settings";
import { planningContext } from "@/lib/server/planning";
export default async function SettingsPage({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  const ctx = await planningContext(workspace, {});
  return <SettingsPanel reportingSettings={<ReportingSettings workspaceId={ctx.workspace.id} timezone={ctx.workspace.reportingTimezone} admin={ctx.role === "Admin"} />} />;
}
