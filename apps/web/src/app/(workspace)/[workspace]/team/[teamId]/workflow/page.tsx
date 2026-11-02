import { WorkflowDiagram } from "@/components/workflow/workflow-diagram";

export default async function WorkflowPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  return <WorkflowDiagram teamId={teamId} />;
}
