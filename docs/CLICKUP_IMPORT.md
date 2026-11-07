# ClickUp CSV import

The importer is available under **Settings → Import** for administrators of an active team or workspace. It imports into one selected team and optionally an existing sprint. Choose an existing project, no project, or create/match team projects from the exported List Name. Source files are parsed in memory and not stored as public downloads. Limits: 500 KB UTF-8 and 500 tasks per batch. Importing does not contact ClickUp, fetch links, or send bulk assignment notifications.

## Deployment

Apply migration `0011_clickup_import_and_checklists` before deploying the application changes. It adds durable checklist storage and a ClickUp source-ID mapping table. Use `npm run db:migrate` from the repository root for the original Render build, or `cd .deploy/web && npm run db:migrate` for the isolated build. Keep this consistent with your existing Pre-Deploy Command. No existing task data is rewritten. Checklist items previously held only in browser memory cannot be recovered after they have been lost.

## User workflow

1. Export the ClickUp List/Table CSV with descriptions, subtasks, dates, assignees, tags, checklists, comments, and attachments if available. The exported file must include Task ID and Task Name. Both semicolon- and comma-delimited files, quoted cells, BOMs, and multiline content are supported. XLSX is not supported; save as CSV if editing in Excel.
2. Open Settings → Import, select the destination team and CSV. Check project and optional sprint choices. The imported source IDs are scoped to the destination team.
3. Map every source status to an existing team status, or choose a new status and workflow category. For example, `preprod` can be preserved as an in-progress status rather than incorrectly marked complete. Tags become team labels.
4. Match assignees to existing team members. Only unique exact name/email matches are preselected. Others remain unassigned, with original names retained in description notes. Invite people and add them to the team first if they should be assigned. No new accounts are created by import.
5. Review each row, especially flattened ancestors, missing parents, dates, and omitted files. Click **Validate preview** for server authorization, destination-reference checks, and duplicate detection. Changing mappings or options invalidates the validated preview.
6. Click **Import N tasks**. New tasks, labels/statuses/projects, source mappings, links, comments, and checklists are saved in one transaction. A failure rolls back the batch. The summary reports imported and skipped tasks and related items. Use **Open imported tasks** to review them.

## Dates — keep the original ClickUp export

Do not reformat your original export in Excel just for this importer. `Start Date Text`, `Due Date Text`, and `Date Created Text` take priority over the numeric fields. ClickUp's default text dates are interpreted as M/D/YYYY. Explicit D/M/YYYY support is available for spreadsheets edited into that format; select it deliberately. The importer never guesses the ambiguous date order.

For `5/8/2026, 4:00:00 AM GMT+7`, the due date is `2026-05-08`. Date-only task fields preserve the written local calendar day, even if converting the timestamp to UTC would cross midnight. Creation and comment timestamps with an explicit GMT offset are converted precisely to UTC. A date without a time or offset is usable for scheduling but does not invent a precise creation timestamp; import time is used instead with a warning.

Full 10-digit Unix seconds, 13-digit Unix milliseconds, and ISO timestamps with explicit offsets are supported. Numeric/ISO timestamps use the selected timezone for date-only fields; default is Asia/Jakarta. Pure `YYYY-MM-DD` dates remain unchanged. Rounded scientific notation such as `1.78548E+12` is rejected if no readable date is present. Invalid dates and start-after-due ranges block the batch unless **Omit invalid dates** is explicitly selected. Omission is visible in row warnings; it never silently guesses a date.

## Hierarchy, links, and data fidelity

- All descendants attach to their highest exported ancestor. The original parent ID is retained in source notes. When work classification is active, a top-level task that has exported children becomes an Epic and uses the team's epic workflow status instead of its CSV status; its descendants become User Stories under it. If an ancestor is absent, the highest available task becomes top-level, with a warning. Circular parents and duplicate IDs in the same file block import. Missing parent/child tasks are never invented.
- Existing ClickUp IDs in the same team are skipped; existing tasks, comments, and memberships are not overwritten by default. The optional description repair described below updates only exact, unchanged descriptions from the old importer. Team locking and a unique source constraint protect against concurrent retries. Source mappings survive task deletion, so re-importing a deleted task does not silently recreate it. A new child of a previously imported/deleted parent is blocked with an explanation.
- ClickUp IDs and source links remain in source notes and import provenance. KanbanKita creates its own task identifiers. Original created timestamps are retained when precise, but importing does not reconstruct historic status changes or sprint reports.
- Only HTTPS document links are added through the existing link-attachment storage (`onedrive` type, displayed as Document link). SharePoint, OneDrive, Google Docs/Drive, and explicit document-file URLs are recognized in attachment references, descriptions, and comment text. ClickUp-hosted attachments and binary/image references are skipped. Links are never fetched; permission to open them remains controlled by the source service.
- Comments are saved under the importing account with an explicit imported-source/original-author-unavailable note, since this export does not provide verified authors. Comment dates are retained when parseable; invalid comment timestamps use import time with a warning.
- Checklist groups are included in item text. Completion state is absent from this export, so imported items start unchecked. Checklist additions, toggles, and deletions now persist in the database and survive reloads.
- Time estimates, time tracking, rolled-up time, assigned-comment workflow, custom fields, Space/Folder hierarchy, other locations, and ClickUp task-type behavior have no native mapping in this version. They are not imported. The original CSV remains your source archive.

## Sample inspection

The supplied sample was parsed locally without importing it: 24 tasks, 2 flattened grandchildren, 1 missing-parent task, 28 checklist items, 21 comments, 13 skipped ClickUp-hosted attachments, and 0 recognized document links. All supplied task dates parse with the default M/D/YYYY / Asia/Jakarta settings. The sample file is not included in public assets or browser test fixtures.

## Description formatting and repair

ClickUp text escapes (`\n`, `\n\n`, double-escaped newlines, and CRLF) become real line breaks; common HTML entities such as `&#x20;` become text. The converter recognizes these markers and turns them into editor formatting:

- `#`, `##`, `###` headings, and a `Label :` line followed by a blank line (becomes a section heading).
- `-`, `*`, `+`, or `•` bullets and numbered lists.
- `[ ]` and `[x]` task items (become checkboxes).
- Fenced ```` ``` ```` code blocks.
- `**bold**`, `_italic_`, `` `code` `` and `[text](https://…)` links.
- Bare `https://` URLs (linked; trailing punctuation stays as text).

Imported source text is escaped before conversion, and the saved HTML is sanitized on write, so source HTML is never executed. Source notes (ClickUp ID, source link, original parent and assignees) follow a divider as a short list.

Some ClickUp CSV exports omit bullet markers and bold or heading formatting entirely. Those lines are preserved as paragraphs, but the importer cannot reconstruct formatting that is absent from the CSV text. Keep the original export; Excel changes are unnecessary for newline conversion.

To repair an earlier import, upload the **same original CSV** into the **same destination team**, select **Repair description formatting on previously imported tasks**, and validate the preview. Confirm using the button showing the number of descriptions to repair. Only descriptions exactly matching an earlier import output (including the plain-text versions automatically saved by the old editor, and the output of the immediately previous importer version) are eligible; edited descriptions, deleted tasks, other fields, comments, and checklists remain untouched. A concurrent description edit is protected by a conditional database update. Repeated repair is safe and creates no duplicate tasks. No schema migration is needed for this fix.
