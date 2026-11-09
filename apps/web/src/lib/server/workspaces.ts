import "server-only";
import { getDb } from "@peregrine/database";
import { cycles, labels, projects, statuses, teamMembers, teams, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { slugify } from "./defaults";
import { accountPlan, ownedBillingAccount } from "./billing-account";
import { ServiceError } from "./errors";
import type { Plan } from "../billing/plans";
import { createTaskTx, type Transaction } from "./tasks";
import { applyTemplateTx } from "./workflow-templates";
import { findWorkflowTemplate } from "../workflow/templates";
import { defaultWorkspaceTemplateId, exampleLabel, exampleProjectNote, findWorkspaceTemplate } from "../workspace-templates";

/** Cookie holding the slug of the workspace a browser opened last; login reopens it. */
export const lastWorkspaceCookie = "kanbankita_workspace";

export const workspaceLimitMessage = (plan: Plan) => plan.monthly === 0
  ? "The Gratis plan includes one workspace. Upgrade to Tim or above to run separate workspaces, for example one per client."
  : `The ${plan.name} plan includes up to ${plan.workspaces} workspaces. Upgrade in Settings → Plan & billing to add more.`;

export const workspaceNameSchema = z.string().trim().min(1).max(80);

function isoDay(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

/**
 * Creates a workspace owned by the user from a use-case template: team, workflow (statuses, labels, custom fields),
 * an optional first sprint and, when `includeExamples` is set, example projects and tasks labelled "Example".
 * Without a template id it creates the plain Software starter, as registration always did.
 */
export async function createStarterWorkspace(
  tx: Transaction,
  owner: { id: string },
  input: { name: string; slugBase: string; templateId?: string; includeExamples?: boolean },
) {
  const template = findWorkspaceTemplate(input.templateId) ?? findWorkspaceTemplate(defaultWorkspaceTemplateId)!;
  // The owner lock taken here also serialises this quota check against concurrent workspace creation.
  const billingAccountId = await ownedBillingAccount(tx, owner.id);
  const { plan } = await accountPlan(billingAccountId, tx);
  const [{ used }] = await tx.select({ used: count() }).from(workspaces).where(eq(workspaces.billingAccountId, billingAccountId));
  if (used >= plan.workspaces) throw new ServiceError(403, "WORKSPACE_LIMIT", workspaceLimitMessage(plan));
  const [workspace] = await tx
    .insert(workspaces)
    .values({
      name: input.name,
      slug: `${slugify(input.slugBase)}-${crypto.randomUUID().slice(0, 6)}`,
      createdBy: owner.id,
      billingAccountId,
    })
    .returning();

  await tx.insert(workspaceMembers).values({
    workspaceId: workspace.id,
    userId: owner.id,
    role: "Admin",
  });

  const [team] = await tx
    .insert(teams)
    .values({
      workspaceId: workspace.id,
      name: template.team.name,
      identifier: template.team.identifier,
    })
    .returning();

  await tx.insert(teamMembers).values({
    teamId: team.id,
    userId: owner.id,
    role: "Admin",
  });

  // Statuses, labels and custom fields come from the workflow template, the same code path as Settings.
  const applied = await applyTemplateTx(tx, team.id, template.workflowTemplateId);
  const workflow = findWorkflowTemplate(template.workflowTemplateId)!;
  const createdStatuses = await tx.select().from(statuses).where(eq(statuses.teamId, team.id)).orderBy(asc(statuses.position));
  // `applyTemplateTx` stores statuses in template order, so a key's index is its position.
  const statusIdByKey = new Map(workflow.statuses.map((status, index) => [status.key, createdStatuses[index].id]));

  let cycle: typeof cycles.$inferSelect | undefined;
  if (template.sprint) {
    [cycle] = await tx
      .insert(cycles)
      .values({ teamId: team.id, name: "Sprint 1", startsAt: isoDay(0), endsAt: isoDay(14) })
      .returning();
  }

  if (input.includeExamples && template.projects.length) {
    const teamLabels = await tx.select().from(labels).where(eq(labels.teamId, team.id));
    const [example] = await tx.insert(labels).values({ ...exampleLabel, teamId: team.id }).returning();
    const labelIdByName = new Map([...teamLabels, example].map((label) => [label.name, label.id]));
    for (const project of template.projects) {
      const [createdProject] = await tx
        .insert(projects)
        .values({
          teamId: team.id,
          name: project.name,
          description: `${exampleProjectNote} ${project.description}`,
          status: project.status,
          leadId: owner.id,
          targetDate: isoDay(project.targetInDays),
        })
        .returning();
      for (const task of project.tasks) {
        await createTaskTx(
          tx,
          owner.id,
          {
            teamId: team.id,
            title: task.title,
            description: task.description,
            statusId: statusIdByKey.get(task.statusKey)!,
            priority: task.priority,
            projectId: createdProject.id,
            labelIds: [...task.labels, example.name].map((name) => labelIdByName.get(name)).filter((id): id is string => !!id),
            dueDate: task.dueInDays === undefined ? null : isoDay(task.dueInDays),
            assigneeIds: [owner.id],
          },
          { recalculate: false, seedChecklist: false },
        );
      }
    }
  }

  return { workspace, team: applied.team, cycle, statuses: createdStatuses };
}

/** Workspaces the user belongs to, oldest membership first by workspace creation. */
export async function listUserWorkspaces(userId: string) {
  return getDb()
    .select({ slug: workspaces.slug, name: workspaces.name, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId))
    .orderBy(asc(workspaces.createdAt));
}

/** The page a workspace opens on: its first active team's tasks, or settings when it has no teams. */
export async function workspaceHomePath(slug: string, userId: string) {
  const [team] = await getDb()
    .select({ id: teams.id })
    .from(workspaces)
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, workspaces.id), eq(workspaceMembers.userId, userId)))
    .innerJoin(teams, eq(teams.workspaceId, workspaces.id))
    .where(eq(workspaces.slug, slug))
    .orderBy(asc(teams.archived), asc(teams.createdAt))
    .limit(1);
  return team ? `/${slug}/team/${team.id}/issues` : `/${slug}/settings#teams`;
}

/** Where a signed-in person lands: the workspace this browser used last, else their first, else workspace creation. */
export async function landingPath(userId: string, lastSlug: string | undefined) {
  const memberships = await listUserWorkspaces(userId);
  const workspace = memberships.find((item) => item.slug === lastSlug) ?? memberships[0];
  return workspace ? workspaceHomePath(workspace.slug, userId) : "/workspaces/new";
}
