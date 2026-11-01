import { EpicsView } from "@/components/projects/epics-view";
export default async function EpicsPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  return <EpicsView teamId={teamId} />;
}
