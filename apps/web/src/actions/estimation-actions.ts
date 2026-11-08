"use server";

import { getDb } from "@peregrine/database";
import { z } from "zod";
import type { JobRole } from "@peregrine/types";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server/auth";
import { setCapacityTx, setJobRoleTx, setJobTitleTx } from "@/lib/server/estimation";

export async function setJobRoleAction(
  workspaceId: string,
  userId: string,
  jobRole: JobRole | null,
) {
  const actor = await requireUser();
  await getDb().transaction((tx) =>
    setJobRoleTx(
      tx,
      actor.id,
      z.uuid().parse(workspaceId),
      z.uuid().parse(userId),
      jobRole,
    ),
  );
  revalidatePath("/", "layout");
}

export async function setJobTitleAction(workspaceId: string, userId: string, jobTitle: string | null) {
  const actor = await requireUser();
  await getDb().transaction((tx) =>
    setJobTitleTx(tx, actor.id, z.uuid().parse(workspaceId), z.uuid().parse(userId), jobTitle),
  );
  revalidatePath("/", "layout");
}

export async function setCapacityAction(input: {
  teamId: string;
  userId: string;
  capacity: number | null;
  cycleId?: string;
}) {
  const actor = await requireUser();
  const parsed = z
    .object({
      teamId: z.uuid(),
      userId: z.uuid(),
      capacity: z.number().nullable(),
      cycleId: z.uuid().optional(),
    })
    .strict()
    .parse(input);
  await getDb().transaction((tx) => setCapacityTx(tx, actor.id, parsed));
  revalidatePath("/", "layout");
}
