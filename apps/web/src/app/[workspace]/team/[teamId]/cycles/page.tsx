import { CycleView } from "@/components/projects/cycle-view";

export default async function CyclesPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;

  return <CycleView teamId={teamId} />;
}
