import { notFound } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { planningContext } from "@/lib/server/planning";
import { readSchedule, readPrivateDraft } from "@/lib/server/scheduling";
import { ProjectScheduleEditor } from "@/components/scheduling/project-schedule-editor";
export default async function SchedulePage({
  params,
}: {
  params: Promise<{ workspace: string; teamId: string; projectId: string }>;
}) {
  const { workspace, teamId, projectId } = await params;
  const user = await requireUser();
  await planningContext(workspace, { team: teamId, project: projectId });
  const snapshot = await readSchedule(user.id, projectId);
  if (snapshot.teamId !== teamId) notFound();
  const draft = await readPrivateDraft(user.id, projectId);
  return (
    <ProjectScheduleEditor initialSnapshot={snapshot} initialDraft={draft} />
  );
}
