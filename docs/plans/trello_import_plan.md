# Trello JSON Import for KanbanKita

## Summary

Add **Settings → Import → Trello JSON**, following the existing ClickUp preview-and-confirm workflow. Import one Trello board into an active team and one selected or newly created project.

The supplied sample contains 46 cards, 10 lists, 11 comments, 4 checklist items, and 46 attachments. With archived cards excluded, the expected import is **41 tasks, 11 comments, 3 checklist items, and 46 attachment references**.

## Architecture and Interfaces

- Add a Trello parser and normalizer shared by browser preview and server validation. Treat the uploaded export as untrusted input; the server always reparses the original file.
- Add `trelloImportAction(formData, dryRun = true)` alongside the existing ClickUp action. Inputs include the JSON file, destination team, project selection, optional sprint, timezone, archived-card option, list/status mappings, and member mappings.
- Return typed preview rows and summary counts for new tasks, duplicates, excluded archived cards, comments, checklist items, document links, attachment references, warnings, and errors.
- Add a dedicated Trello import service. Reuse task creation, authorization conventions, transaction locking, and scheduling helpers without refactoring the working ClickUp importer.
- Add an additive `trello_import_tasks` table containing destination team, source board/card IDs, nullable task reference, source URL, importer, and import timestamp. Enforce uniqueness on `(team_id, external_id)`; retain mappings when tasks are deleted to prevent accidental recreation.

## Import Behavior

| Trello data | KanbanKita behavior |
|---|---|
| Board | Default to creating or matching a project by board name; allow selecting an existing project. Ambiguous matches require selection. |
| Lists | Map list IDs to delivery statuses. Show list names and archived state; duplicate names remain independently selectable. |
| Cards | Create independent top-level tasks with native identifiers and no priority. Use normal task classification when enabled; do not infer epics or subtasks. |
| Descriptions | Convert Markdown into editor-compatible headings, emphasis, lists, code, and safe links. Disable source HTML and escape unsupported content. |
| Members | Map source member IDs to existing destination-team members. Preselect only unique exact name/email matches; retain unmatched identities in source notes. |
| Labels | Match by case-insensitive name or create labels. Preserve supported colors; give unnamed labels deterministic names such as “Trello green.” Warn when multiple source labels merge. |
| Checklists | Preserve completion state and order using checklist/item positions; prefix item text with the checklist name. |
| Comments | Import only `commentCard` actions, ordered by timestamp and action ID. Store under the importing account with an explicit original Trello author/source note. |
| Dates | Convert start/due timestamps to calendar dates in the selected timezone, defaulting to Asia/Jakarta. Preserve precise creation timestamps from matching `createCard` actions; otherwise use import time with a warning. |
| Attachments | Import recognized safe document links through existing attachment storage. Preserve remaining safe HTTPS attachment names/URLs in source notes; never download files. |
| Archived cards | Exclude by default. Optional inclusion preserves archived state in notes and requires explicit status mapping for affected lists. |

Additional rules:

- Status comes exclusively from the list mapping. Preserve `dueComplete` in source notes; do not use it to infer completion.
- Automatically suggest unique status-name matches. Otherwise require an existing status or explicit new status name/category. Do not guess categories for names such as “RFS.”
- Preserve board/card IDs, source URLs, original list, and archive state in description provenance.
- Skip previously imported cards within the same team, including deleted-task mappings. Never update their descriptions, comments, assignments, or checklists.
- Import current exported card state only. Do not reconstruct deleted custom fields from historical actions, replay activity history, copy board settings, or infer task relationships.
- Do not create user accounts or send bulk assignment notifications.

## Validation, UI, and Persistence

- Keep the ClickUp panel and add a separate Trello panel with destination selection, file upload, mappings, preview, validation, confirmation, and completion summary.
- Accept one board JSON file, up to **2 MB UTF-8 and 500 total cards**, including archived cards. Use multipart upload and configure the Server Action body limit to **4 MB**; retain ClickUp’s existing limits.
- Validate required board/card/list IDs and fields; reject duplicate IDs, foreign-board cards, and unresolved required references. Ignore unknown optional export fields.
- Block malformed JSON, invalid destination references, missing mappings, oversized task content, and invalid scheduling dates. Offer explicit date omission with visible warnings.
- Enforce existing task limits, a 50,000-character rendered description limit including provenance, and per-card limits of 200 checklist items, 200 comments, and 100 attachments. Never silently truncate.
- Warn about omitted metadata, missing optional member/label details, unavailable attachments, and incomplete comment history. Never fetch source links or log raw exports.
- Changing the file or any import option invalidates the validated preview.
- Authorize both validation and confirmation for team/workspace administrators. Recheck mappings and duplicates on confirmation.
- Save tasks, project/status/label creation, comments, checklists, links, and provenance in one transaction. Follow existing lock ordering and recalculate affected projects once. Validation writes nothing; any commit failure rolls back the complete batch.

## Test and Delivery Plan

- **Parser tests:** malformed exports, duplicate IDs, same-name lists, missing references, archived filtering, member matching, labels, checklist ordering/completion, comment attribution, timezone boundaries, and limits.
- **Content tests:** Markdown round-trip through the existing editor, HTML injection, unsafe URLs, malicious attachment flags, and description growth from provenance.
- **Database tests:** administrator permissions, cross-team references, both classification modes, zero-write previews, rollback, concurrent retries, deleted-task tombstones, and same-board imports into different teams.
- **Browser tests:** upload → map → validate → import → reload; mapping changes disable confirmation; checklist state and rich text persist. Include a synthetic file larger than 1 MB to verify transport configuration.
- Verify the supplied sample privately against the expected counts above. Commit only synthetic fixtures.
- Run relevant unit/integration/browser tests, type checking, linting, and the production build. Retain ClickUp regression coverage.
- Deploy the additive migration before the application. Add `docs/TRELLO_IMPORT.md` covering export instructions, limits, mappings, retry behavior, and fidelity limitations.

**Confirmed defaults:** board → project, archived cards optionally included, attachment links retained without file copying, supported rich text preserved, and duplicate cards skipped. OAuth, ongoing synchronization, attachment transfer, and update-on-reimport are outside this version.
