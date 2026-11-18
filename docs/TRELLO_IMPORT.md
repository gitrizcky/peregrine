# Trello JSON import

The importer is under **Settings → Import → Import a board from Trello**, next to the ClickUp importer. It is for administrators of an active team or its workspace. It imports one Trello board into one team and into one project: either a project matched or created from the board name, or an existing project you choose. You can also pick a sprint. The uploaded file is read in memory. It is never stored, logged, or offered for download. Importing never contacts Trello, never fetches links, never creates user accounts, and never sends assignment notifications.

## Deployment

Apply migration `0031_trello_import` **before** deploying the application. It only adds the `trello_import_tasks` table, which maps each imported card to its task per team, and it rewrites no existing data. Run `npm run db:migrate` from the repository root, or `cd .deploy/web && npm run db:migrate` for the isolated build, following your existing Pre-Deploy Command.

The Server Action body limit is raised to 4 MB (`experimental.serverActions.bodySizeLimit` in `apps/web/next.config.ts`). That leaves room for the 2 MB export plus multipart overhead. The ClickUp importer keeps its own 500 KB / 500-task limits.

## Exporting from Trello

Open the board, then go to **Menu (⋯) → Print, export and share → Export as JSON**, and save the file it opens. Upload that file unchanged. One file holds one board.

Limits: **2 MB of UTF-8 JSON and 500 cards**, with archived cards counted. Per card, the limits are 200 checklist items, 200 comments, and 100 attachments. A title can have at most 500 characters. A description can have at most 50,000 characters once it is converted and the import details are added. Content that goes over a limit blocks the import, so nothing is ever cut short silently.

## Workflow

1. Select the destination team and the JSON file. The preview is built in your browser. Malformed JSON, duplicate IDs, cards from another board, and references to lists or cards that are missing from the export are rejected immediately.
2. Choose the project and an optional sprint. If several projects in the team match the board name, you must pick one.
3. Map every list that has cards to import to a status. Each list is mapped separately, by ID, so two lists with the same name, such as two “On Hold” lists, can go to different statuses. A list is suggested automatically only when exactly one team status has the same name. Otherwise, choose an existing status, or choose **Create a new status…** and give it a name and a category. Categories are never guessed: a list such as “RFS” always needs an explicit choice.
4. Map Trello members to people in the destination team. Only a unique, exact match on name or email is preselected. Members you leave unmapped stay unassigned, and their names are listed in the task's import details. Add people to the team before mapping them.
5. Optional settings:
   - **Include archived cards.** Archived cards, including cards in archived lists, are excluded by default. When you include them, their archived state is recorded in the import details, and their lists are never mapped automatically.
   - **Omit invalid dates.** Without this option, an invalid date or a start date after the due date blocks the import. With it, those dates are dropped and each one is reported as a warning.
6. Click **Validate Trello preview**. The server reparses the original file, then checks your permission, every mapping and destination reference, description lengths, and duplicates. Validation writes nothing. Changing the file or any option or mapping invalidates the validation.
7. Click **Import N Trello cards**. Everything is saved in one transaction: tasks, new statuses, labels, and project, comments, checklist items, document links, and card mappings. If anything fails, the whole batch is rolled back.

## How Trello data is imported

| Trello | KanbanKita |
|---|---|
| Card | A top-level task with its own KanbanKita identifier and no priority. When work classification is active, it is a normal Task. Epics, subtasks, and relationships are never inferred. |
| List | The status chosen in the list mapping, and nothing else. `dueComplete` never changes the status. |
| Description | Markdown becomes editor formatting: headings, paragraphs and line breaks, bold, italic, strikethrough, inline and fenced code, bullet and numbered lists (including nested lists), quotes, rules, simple tables, and http(s)/mailto links. Source HTML is shown as text, unsafe links keep only their text, and images become links. The stored HTML is sanitized again. |
| Labels | Matched to team labels by name, ignoring case, or created. Colors are kept. A label with no name gets a fixed name such as “Trello green”. The preview warns when several Trello labels merge into one. |
| Checklists | Items keep their order (by checklist position, then item position) and their completion state. Each item's text starts with the checklist name, for example “Release: Deploy”. Item due dates and assignees are not imported. |
| Comments | Only `commentCard` actions are imported, ordered by time and then by action ID. They are saved under the importing account. The first line names the original Trello author and time, and the original timestamp is kept. |
| Dates | Start and due timestamps become calendar dates in the selected timezone (default Asia/Jakarta). The creation time comes from the card's `createCard` action. When that action is missing, the import time is used and the preview shows a warning. |
| Attachments | Safe HTTPS document links (SharePoint, OneDrive, Google Docs/Drive, and document-file URLs outside Trello) are added as document links. Files uploaded to Trello need a Trello sign-in, so they are listed by name and link in the import details instead. Files are never downloaded or copied. Attachments that Trello flags as unsafe, and links that are not safe HTTPS, keep only their name. |
| Import details | A list after a divider at the end of the description. It holds the board and card IDs, the source URL, the original list (and whether that list is archived), the archived state, the due-complete flag, unmapped members, and attachment references. |

These are not imported: custom fields (deleted custom fields are not rebuilt from activity history), votes, location, covers, Power-Ups, activity history other than comments, and board settings. Trello's JSON export holds at most 1,000 actions. When an export reaches that limit, or a card reports more comments than the export contains, the preview warns that comment history may be incomplete.

## Re-importing and retries

Each card is recorded per destination team. When you upload the same board again, cards that were already imported are skipped. They are never updated, so their descriptions, comments, assignees, and checklists are left as they are. The record stays after its task is deleted, so a re-import does not bring deleted tasks back. Two confirmations of the same file, even at the same moment, are serialized by the team lock, so the second one skips everything. Importing the same board into a different team creates new tasks there.

If the request fails because of a network error or an expired session, validate again before retrying. The preview shows what was already imported.

## Not included in this version

OAuth or API access, ongoing synchronization, copying attachment files, and updating previously imported cards.
