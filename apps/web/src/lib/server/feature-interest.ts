import "server-only";
import { getDb } from "@peregrine/database";
import { featureInterests, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, desc, eq } from "drizzle-orm";
import { isFounderEmail } from "@/lib/founder-emails";

/** Records that a workspace member wants to hear about AI Asisten. Asking again changes nothing. */
export async function requestAiAsisten(userId: string, workspaceId: string) {
  const db = getDb();
  const [member] = await db.select({ userId: workspaceMembers.userId }).from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)));
  if (!member) return false;
  await db.insert(featureInterests).values({ feature: "ai-asisten", workspaceId, userId }).onConflictDoNothing();
  return true;
}

export async function hasRequestedAiAsisten(userId: string, workspaceId: string) {
  const rows = await getDb().select({ id: featureInterests.id }).from(featureInterests)
    .where(and(eq(featureInterests.feature, "ai-asisten"), eq(featureInterests.workspaceId, workspaceId), eq(featureInterests.userId, userId))).limit(1);
  return rows.length > 0;
}

/** Everyone who asked, newest first, for /founder. The founder's own clicks are left out so they never count as demand. */
export async function aiAsistenDemand() {
  const rows = await getDb().select({
    id: featureInterests.id, name: users.name, email: users.email, workspace: workspaces.name, accountId: workspaces.billingAccountId, createdAt: featureInterests.createdAt,
  }).from(featureInterests).innerJoin(users, eq(users.id, featureInterests.userId)).innerJoin(workspaces, eq(workspaces.id, featureInterests.workspaceId))
    .where(eq(featureInterests.feature, "ai-asisten")).orderBy(desc(featureInterests.createdAt));
  const people = rows.filter((row) => !isFounderEmail(row.email));
  // One customer with several workspaces is one team.
  return { teams: new Set(people.map((row) => row.accountId)).size, people };
}
