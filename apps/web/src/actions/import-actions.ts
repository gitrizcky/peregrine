"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server/auth";
import { importClickUp, ImportError } from "@/lib/server/clickup-import";
import { decodeTrelloFile, MAX_TRELLO_BYTES, TrelloFormatError } from "@/lib/import/trello";
import { importTrello, TrelloImportError } from "@/lib/server/trello-import";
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
/**
 * Multipart upload: `file` is the original Trello board export and `options` the JSON import options.
 * The server reparses the file itself; nothing the browser derived from it is trusted.
 */
export async function trelloImportAction(formData: FormData, dryRun = true) {
  const user = await requireUser();
  try {
    const file = formData.get("file");
    if (!(file instanceof Blob)) return { error: "Choose a Trello board JSON export." };
    if (file.size > MAX_TRELLO_BYTES) return { error: "The Trello export must be at most 2 MB." };
    const text = decodeTrelloFile(new Uint8Array(await file.arrayBuffer()));
    let options: unknown;
    try { options = JSON.parse(String(formData.get("options") ?? "")); } catch { return { error: "Import options are missing or malformed. Reload the page and try again." }; }
    const result = await importTrello(user.id, text, options, dryRun === true);
    if (dryRun !== true) revalidatePath("/", "layout");
    return { result };
  } catch (error) {
    // Never echo SQL, credentials, or raw export contents; the export itself is never logged.
    if (error instanceof TrelloImportError || error instanceof TrelloFormatError) return { error: error.message };
    if (error instanceof Error && error.name === "ZodError") return { error: "Import options are invalid. Check the destination, project, and mappings, then validate again." };
    return { error: "Import could not complete. Check the file, mappings, and dates. Ensure the import migration has been applied, then try again. No partial import was saved." };
  }
}
