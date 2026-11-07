import { getDb } from "@peregrine/database";
import {
  issues,
  projects,
  teams,
  workspaceMembers,
  workspaces,
} from "@peregrine/database/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { plainTextSnippet } from "@/lib/rich-text/plain-text";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ issues: [], projects: [] }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";

  if (!query) {
    return NextResponse.json({ issues: [], projects: [] });
  }

  const db = getDb();
  const tsQuery = sql`websearch_to_tsquery('english', ${query})`;
  const issueResults = await db
    .select({
      id: issues.id,
      identifier: issues.identifier,
      workType: issues.workType,
      title: issues.title,
      description: issues.description,
      teamId: issues.teamId,
      workspaceSlug: workspaces.slug,
      rank: sql<number>`ts_rank_cd(${issues.searchVector}, ${tsQuery})`,
    })
    .from(issues)
    .innerJoin(teams, eq(teams.id, issues.teamId))
    .innerJoin(workspaces, eq(workspaces.id, teams.workspaceId))
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(
      and(
        eq(workspaceMembers.userId, user.id),
        sql`${issues.searchVector} @@ ${tsQuery}`,
      ),
    )
    .orderBy(desc(sql<number>`ts_rank_cd(${issues.searchVector}, ${tsQuery})`))
    .limit(10);

  const projectResults = await db
    .select({
      id: projects.id,
      name: projects.name,
      description: projects.description,
      teamId: projects.teamId,
      workspaceSlug: workspaces.slug,
      rank: sql<number>`ts_rank_cd(${projects.searchVector}, ${tsQuery})`,
    })
    .from(projects)
    .innerJoin(teams, eq(teams.id, projects.teamId))
    .innerJoin(workspaces, eq(workspaces.id, teams.workspaceId))
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(
      and(
        eq(workspaceMembers.userId, user.id),
        sql`${projects.searchVector} @@ ${tsQuery}`,
      ),
    )
    .orderBy(desc(sql<number>`ts_rank_cd(${projects.searchVector}, ${tsQuery})`))
    .limit(10);

  // Descriptions are stored as HTML; return a plain-text preview, never the markup.
  return NextResponse.json({
    issues: issueResults.map((issue) => ({ ...issue, description: plainTextSnippet(issue.description) })),
    projects: projectResults,
  });
}
