"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server/auth";
import { importClickUp, ImportError } from "@/lib/server/clickup-import";
export async function clickUpImportAction(input: unknown, dryRun = true) {
  const user = await requireUser();
  try {
    const result = await importClickUp(user.id, input, dryRun);
    if (!dryRun) revalidatePath("/", "layout");
    return { result };
  } catch (error) {
    // Do not send SQL, credentials, or source task contents in framework errors.
    return { error: error instanceof ImportError ? error.message : "Import could not complete. Check the CSV, mappings, and dates. Ensure the import migration has been applied, then try again. No partial import was saved." };
  }
}
