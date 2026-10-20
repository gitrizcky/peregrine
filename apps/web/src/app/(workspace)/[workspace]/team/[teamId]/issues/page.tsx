import { IssueList } from "@/components/issues/issue-list";

export default async function TeamIssuesPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;

  return <IssueList teamId={teamId} />;
}
