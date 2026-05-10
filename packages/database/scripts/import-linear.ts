import { closeDb, getDb } from "../src/client";
import {
  comments,
  issues,
  labels,
  projects,
  statuses,
  teamMembers,
  teams,
  users,
  workspaceMembers,
  workspaces,
} from "../src/schema";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import {
  mapLinearPriority,
  mapLinearProjectStatus,
  mapLinearStateType,
} from "../src/linear-mapping";

config({ path: ".env.local" });
config();

type LinearUser = { id: string; name: string; email?: string | null };
type LinearTeam = {
  id: string;
  name: string;
  key: string;
};

type LinearTeamMetadata = LinearTeam & {
  states: { nodes: Array<{ id: string; name: string; color?: string | null; type: string; position: number }> };
  labels: { nodes: Array<{ id: string; name: string; color?: string | null }> };
  projects: {
    nodes: Array<{
      id: string;
      name: string;
      description?: string | null;
      state?: string | null;
      targetDate?: string | null;
      lead?: LinearUser | null;
    }>;
  };
};

type LinearIssue = {
  id: string;
  identifier: string;
  number: number;
  title: string;
  description?: string | null;
  priorityLabel?: string | null;
  dueDate?: string | null;
  createdAt: string;
  assignee?: LinearUser | null;
  creator?: LinearUser | null;
  state?: { id: string } | null;
  project?: { id: string } | null;
  labels: { nodes: Array<{ id: string }> };
  comments: { nodes: Array<{ id: string; body: string; createdAt: string; user?: LinearUser | null }> };
};

const workspaceQuery = `
  query ImportLinearWorkspace {
    organization { name urlKey }
    viewer { id name email }
    teams(first: 50) {
      nodes {
        id
        name
        key
      }
    }
  }
`;

const teamMetadataQuery = `
  query ImportLinearTeamMetadata($teamId: String!) {
    team(id: $teamId) {
      id
      name
      key
      states(first: 50) { nodes { id name color type position } }
      labels(first: 100) { nodes { id name color } }
      projects(first: 100) { nodes { id name description state targetDate lead { id name email } } }
    }
  }
`;

const teamIssuesQuery = `
  query ImportLinearTeamIssues($teamId: String!) {
    team(id: $teamId) {
      issues(first: 100, includeArchived: false) {
        nodes {
          id
          identifier
          number
          title
          description
          priorityLabel
          dueDate
          createdAt
          assignee { id name email }
          creator { id name email }
          state { id }
          project { id }
          labels { nodes { id } }
          comments(first: 20) { nodes { id body createdAt user { id name email } } }
        }
      }
    }
  }
`;

async function main() {
  const apiKey = process.env.LINEAR_API_KEY;

  if (!apiKey) {
    throw new Error("LINEAR_API_KEY is required.");
  }

  const payload = await linearRequest<{ organization: { name: string; urlKey: string }; viewer: LinearUser; teams: { nodes: LinearTeam[] } }>(apiKey, workspaceQuery);
  const db = getDb();
  const owner = await ensureUser(payload.viewer);
  const [workspace] = await db
    .insert(workspaces)
    .values({
      name: payload.organization.name,
      slug: payload.organization.urlKey || "linear-import",
      createdBy: owner.id,
    })
    .onConflictDoUpdate({
      target: workspaces.slug,
      set: { name: payload.organization.name },
    })
    .returning();

  await db
    .insert(workspaceMembers)
    .values({ workspaceId: workspace.id, userId: owner.id, role: "Admin" })
    .onConflictDoNothing();

  for (const linearTeam of payload.teams.nodes) {
    const metadataPayload = await linearRequest<{ team: LinearTeamMetadata }>(
      apiKey,
      teamMetadataQuery,
      { teamId: linearTeam.id },
    );
    const issuePayload = await linearRequest<{ team: { issues: { nodes: LinearIssue[] } } }>(
      apiKey,
      teamIssuesQuery,
      { teamId: linearTeam.id },
    );
    await importTeam(workspace.id, owner.id, metadataPayload.team, issuePayload.team.issues.nodes);
  }

  console.log(`Linear import complete: ${payload.teams.nodes.length} teams imported into ${workspace.slug}.`);
}

async function importTeam(
  workspaceId: string,
  ownerId: string,
  linearTeam: LinearTeamMetadata,
  linearIssues: LinearIssue[],
) {
  const db = getDb();
  await ensureWorkspaceMember(workspaceId, ownerId);
  const [team] = await db
    .insert(teams)
    .values({
      workspaceId,
      name: linearTeam.name,
      identifier: linearTeam.key,
      linearId: linearTeam.id,
      nextIssueNumber: Math.max(1, ...linearIssues.map((issue) => issue.number + 1)),
    })
    .onConflictDoUpdate({
      target: teams.linearId,
      set: { name: linearTeam.name, identifier: linearTeam.key },
    })
    .returning();
  await ensureTeamMember(team.id, ownerId);

  const stateMap = new Map<string, string>();
  const labelMap = new Map<string, string>();
  const projectMap = new Map<string, string>();

  for (const state of linearTeam.states.nodes.sort((a, b) => a.position - b.position)) {
    const [status] = await db
      .insert(statuses)
      .values({
        teamId: team.id,
        name: state.name,
        color: state.color ?? "#8b8d98",
        type: mapLinearStateType(state.type),
        position: state.position,
        linearId: state.id,
      })
      .onConflictDoUpdate({
        target: statuses.linearId,
        set: { name: state.name, color: state.color ?? "#8b8d98", type: mapLinearStateType(state.type), position: state.position },
      })
      .returning();
    stateMap.set(state.id, status.id);
  }

  for (const linearLabel of linearTeam.labels.nodes) {
    const [label] = await db
      .insert(labels)
      .values({
        teamId: team.id,
        name: linearLabel.name,
        color: linearLabel.color ?? "#8b8d98",
        linearId: linearLabel.id,
      })
      .onConflictDoUpdate({
        target: labels.linearId,
        set: { name: linearLabel.name, color: linearLabel.color ?? "#8b8d98" },
      })
      .returning();
    labelMap.set(linearLabel.id, label.id);
  }

  for (const linearProject of linearTeam.projects.nodes) {
    const lead = linearProject.lead ? await ensureUser(linearProject.lead) : { id: ownerId };
    await ensureWorkspaceMember(workspaceId, lead.id);
    await ensureTeamMember(team.id, lead.id);
    const [project] = await db
      .insert(projects)
      .values({
        teamId: team.id,
        name: linearProject.name,
        description: linearProject.description ?? "",
        status: mapLinearProjectStatus(linearProject.state),
        leadId: lead.id,
        targetDate: linearProject.targetDate ?? new Date().toISOString().slice(0, 10),
        linearId: linearProject.id,
      })
      .onConflictDoUpdate({
        target: projects.linearId,
        set: {
          name: linearProject.name,
          description: linearProject.description ?? "",
          status: mapLinearProjectStatus(linearProject.state),
          leadId: lead.id,
          targetDate: linearProject.targetDate ?? new Date().toISOString().slice(0, 10),
        },
      })
      .returning();
    projectMap.set(linearProject.id, project.id);
  }

  for (const linearIssue of linearIssues) {
    const creator = linearIssue.creator ? await ensureUser(linearIssue.creator) : { id: ownerId };
    const assignee = linearIssue.assignee ? await ensureUser(linearIssue.assignee) : null;
    await ensureWorkspaceMember(workspaceId, creator.id);
    await ensureTeamMember(team.id, creator.id);
    if (assignee) {
      await ensureWorkspaceMember(workspaceId, assignee.id);
      await ensureTeamMember(team.id, assignee.id);
    }
    const labelIds = linearIssue.labels.nodes.map((label) => labelMap.get(label.id)).filter(Boolean) as string[];
    const statusId = linearIssue.state ? stateMap.get(linearIssue.state.id) : undefined;

    if (!statusId) {
      continue;
    }

    const [issue] = await db
      .insert(issues)
      .values({
        teamId: team.id,
        projectId: linearIssue.project?.id ? projectMap.get(linearIssue.project.id) ?? null : null,
        identifier: linearIssue.identifier,
        sequenceNumber: linearIssue.number,
        linearId: linearIssue.id,
        title: linearIssue.title,
        description: linearIssue.description ?? "",
        statusId,
        priority: mapLinearPriority(linearIssue.priorityLabel),
        assigneeId: assignee?.id ?? null,
        dueDate: linearIssue.dueDate ?? null,
        labelIds,
        createdBy: creator.id,
        createdAt: new Date(linearIssue.createdAt),
      })
      .onConflictDoUpdate({
        target: issues.linearId,
        set: {
          title: linearIssue.title,
          description: linearIssue.description ?? "",
          statusId,
          priority: mapLinearPriority(linearIssue.priorityLabel),
          assigneeId: assignee?.id ?? null,
          dueDate: linearIssue.dueDate ?? null,
          labelIds,
        },
      })
      .returning();

    for (const linearComment of linearIssue.comments.nodes) {
      const author = linearComment.user ? await ensureUser(linearComment.user) : creator;
      await ensureWorkspaceMember(workspaceId, author.id);
      await ensureTeamMember(team.id, author.id);
      await db
        .insert(comments)
        .values({
          issueId: issue.id,
          userId: author.id,
          linearId: linearComment.id,
          body: linearComment.body,
          createdAt: new Date(linearComment.createdAt),
        })
        .onConflictDoUpdate({
          target: comments.linearId,
          set: { body: linearComment.body },
        });
    }
  }
}

async function ensureWorkspaceMember(workspaceId: string, userId: string) {
  await getDb()
    .insert(workspaceMembers)
    .values({ workspaceId, userId, role: "Member" })
    .onConflictDoNothing();
}

async function ensureTeamMember(teamId: string, userId: string) {
  await getDb()
    .insert(teamMembers)
    .values({ teamId, userId, role: "Member" })
    .onConflictDoNothing();
}

async function ensureUser(linearUser: LinearUser) {
  const db = getDb();
  const email = linearUser.email ?? `${linearUser.id}@linear.local`;
  const [existingByLinearId] = await db.select().from(users).where(eq(users.linearId, linearUser.id)).limit(1);

  if (existingByLinearId) {
    return existingByLinearId;
  }

  const [existingByEmail] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existingByEmail) {
    const [updated] = await db
      .update(users)
      .set({ linearId: linearUser.id, name: linearUser.name, avatarUrl: initials(linearUser.name) })
      .where(eq(users.id, existingByEmail.id))
      .returning();
    return updated;
  }

  const [user] = await db
    .insert(users)
    .values({
      email,
      name: linearUser.name,
      avatarUrl: initials(linearUser.name),
      linearId: linearUser.id,
      timezone: "UTC",
    })
    .returning();

  return user;
}

async function linearRequest<T>(
  apiKey: string,
  queryText: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const response = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: {
      authorization: apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query: queryText, variables }),
  });
  const body = await response.json();

  if (!response.ok || body.errors?.length) {
    throw new Error(body.errors?.[0]?.message ?? response.statusText);
  }

  return body.data as T;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
