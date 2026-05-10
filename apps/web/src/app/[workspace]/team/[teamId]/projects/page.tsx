import { ProjectOverview } from "@/components/projects/project-overview";

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;

  return <ProjectOverview teamId={teamId} />;
}
