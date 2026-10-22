"use server";
import { getDb } from "@peregrine/database";
import {
  cycles,
  issues,
  projects,
  workspaces,
  workspaceMembers,
} from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server/auth";
import { requireTeamAccess, validateDates } from "@/lib/server/planning-access";
export async function saveSchedule(
  kind: "task" | "project" | "cycle",
  id: string,
  start: string | null,
  end: string | null,
) {
  try {
    if (!["task", "project", "cycle"].includes(kind))
      throw new Error("Invalid schedule type.");
    validateDates(start, end);
    const db = getDb();
    const table =
      kind === "task" ? issues : kind === "project" ? projects : cycles;
    const [item] = await db
      .select({ teamId: table.teamId })
      .from(table)
      .where(eq(table.id, id));
    if (!item) throw new Error("This item no longer exists.");
    await requireTeamAccess(item.teamId);
    if (kind === "cycle" && !end) throw new Error("An end date is required.");
    if (kind === "cycle" && !start)
      throw new Error("A sprint start date is required.");
    if (kind === "task")
      await db
        .update(issues)
        .set({ plannedStart: start, dueDate: end })
        .where(eq(issues.id, id));
    else if (kind === "project")
      await db
        .update(projects)
        .set({ plannedStart: start, targetDate: end })
        .where(eq(projects.id, id));
    else
      await db
        .update(cycles)
        .set({ startsAt: start!, endsAt: end! })
        .where(eq(cycles.id, id));
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Unable to save dates. Try again.",
    };
  }
}
export async function saveReportingTimezone(
  workspaceId: string,
  timezone: string,
) {
  try {
    const user = await requireUser();
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format();
    const [member] = await getDb()
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, user.id),
          eq(workspaceMembers.role, "Admin"),
        ),
      );
    if (!member)
      throw new Error(
        "Only workspace administrators can change the reporting timezone.",
      );
    await getDb()
      .update(workspaces)
      .set({ reportingTimezone: timezone })
      .where(eq(workspaces.id, workspaceId));
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Unable to save timezone.",
    };
  }
}
