"use server";

import { getDb } from "@peregrine/database";
import { users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/server/auth";

export async function completeTourAction() {
  const user = await requireUser();
  await getDb().update(users).set({ tourCompletedAt: new Date() }).where(eq(users.id, user.id));
}

export async function restartTourAction() {
  const user = await requireUser();
  await getDb().update(users).set({ tourCompletedAt: null }).where(eq(users.id, user.id));
}
