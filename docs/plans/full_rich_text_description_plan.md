# Plan: Full rich-text task descriptions (UI + DB) and smarter ClickUp import

## Context

Findings from exploration change the shape of this task:

- There is **no task detail page**. The "detail" is a global Radix dialog, `IssueDetailPanel` (`apps/web/src/components/issues/issue-detail-panel.tsx:348`), mounted in `workspace-frame.tsx:123`. That is the only place a description is edited.
- Descriptions are **already TipTap rich text stored as HTML** (`issues.description text NOT NULL`, max 50,000 chars via `packages/types/src/tasks.ts:11`). The editor, `tiptap-editor.tsx`, uses `StarterKit` only, with no toolbar, links, tables or placeholder. It has almost no typography styling (no `.ProseMirror` rules in `globals.css`).
- **Nothing sanitizes HTML** on write or read. It is safe today only because nothing renders it outside the editor.
- HTML is treated as plain text in two places:
  - the generated `search_vector` (`schema.ts:242`)
  - the client filter (`lib/domain.ts:87`)
  - `/api/search` also returns raw HTML.
- ClickUp import is a **CSV upload** (`lib/import/clickup.ts`, `clickup-content.ts`, `lib/server/clickup-import.ts`). Task Content is flattened plain text. In the sample CSV `import_clickup_board_v1.csv`, newlines are literal `\n` sequences, and some URLs, bullets and `=>` lines are present. The converter only handles line breaks and `- * • 1.` lists.

Goal: make descriptions a proper, safe, discoverable rich-text experience. Keep HTML storage (no data migration). Make the CSV importer produce richer, well-structured HTML.

Decisions confirmed with user: **full editor upgrade, keep HTML storage; smarter CSV conversion (no ClickUp API path)**.

## UX design (Senior UI/UX)

Editor chrome inside the existing field shell (`border-input bg-card`, focus ring unchanged).

1. **Fixed toolbar** above the content, sticky inside the panel scroll area. Groups: `[Heading ▾] [B I S] [Link] | [• list] [1. list] [☑ task list] | [Quote] [Code] [Table] [—]`. Icons use `lucide-react`. Each button has a tooltip with its shortcut, `aria-pressed` state and `aria-label`. On narrow widths it collapses to a horizontal scroll, not a wrap.
2. **Bubble menu** on selection (B/I/Link/Code) for fast inline edits.
3. **Slash menu** (`/`) for blocks: H1–H3, lists, task list, quote, code block, table, divider. It is keyboard-navigable and uses the existing `cmdk` dependency.
4. **Link UX**: `Cmd/Ctrl+K` opens a small popover (URL field, apply/remove). Pasted URLs auto-link. Links open in a new tab with `rel="noopener noreferrer nofollow"`. Only `http(s)` and `mailto` are allowed.
5. **Placeholder** ("Add a description… type / for blocks") when empty.
6. **Typography**: a scoped `.task-prose` class in `globals.css` using existing tokens. It styles h1–h3, p, ul/ol, task lists (checkbox + strikethrough when checked), blockquote, inline and block code (mono font), tables (borders, header row, scroll wrapper), hr and links. It must look the same in light and dark mode.
7. **Save state**: replace the silent autosave with a subtle "Saving… / Saved / Failed – retry" indicator next to the label (the 350 ms debounce and flush-on-blur stay). It reads `mutationError` from the store.
8. **Keep** the drag-resize handle and the `aria-label="Task description"` / `Resize description` separator (e2e depends on them).
9. **Read-only/archived teams**: honor existing permission flags. The toolbar is disabled and the editor is `editable:false`.

Out of scope for this iteration: images and file uploads (no storage pipeline), @mentions, real-time collaboration, comment editor.

## Implementation steps

### 1. Shared content layer (new, single source of truth)
New `packages/types/src/rich-text.ts` (or `apps/web/src/lib/rich-text/` if `types` should stay dependency-free):
- `ALLOWED_TAGS/ATTRS` and `sanitizeDescriptionHtml(html)`, a server-safe allowlist sanitizer. Add `sanitize-html` (server and tests, no DOM needed). Allowed: `p br h1-h3 strong em s code pre blockquote ul ol li a hr table thead tbody tr th td`, plus `ul[data-type=taskList]`, `li[data-type=taskItem][data-checked]` and `a[href|target|rel]`. Strip everything else, including scripts, event handlers and `javascript:` URLs.
- `htmlToPlainText(html)` strips tags, decodes entities, collapses whitespace. It is used for search snippets and the client filter.
- `htmlLength` rule: the 50,000-character cap applies to the sanitized HTML.

### 2. Editor component
Edit `apps/web/src/components/issues/tiptap-editor.tsx`:
- Add `@tiptap/extension-link`, `-placeholder`, `-task-list`, `-task-item`, `-table` (+ row/header/cell), and `-code-block-lowlight` only if the bundle cost is acceptable. Otherwise use StarterKit's plain code block. Check whether StarterKit v3 already bundles Link, and configure it instead of adding a duplicate.
- Add new files in `components/issues/`: `editor-toolbar.tsx`, `editor-bubble-menu.tsx`, `editor-slash-menu.tsx`, `editor-link-popover.tsx`.
- Keep the existing debounce/flush/unmount-save/`emitUpdate:false` sync logic unchanged. It is correct, and the focus guard prevents server refreshes from clobbering typing.
- Keep it `dynamic(..., {ssr:false})` as in `issue-detail-panel.tsx:12`. Lazy-load the table and slash extras.
- Before writing any Next.js or React code, read the matching guide in `apps/web/node_modules/next/dist/docs/` (per `apps/web/AGENTS.md`). Check the TipTap v3 docs for extension names and exports. Don't rely on v2 memory.

### 3. Server-side persistence hardening
- `apps/web/src/lib/server/tasks.ts` (`updateTaskTx` ~L228 and the create path): run `sanitizeDescriptionHtml` on `description` after zod parsing and before the DB write. Do the length check after sanitizing.
- `packages/types/src/tasks.ts:11`: keep `z.string().max(50000)`. Sanitization happens in the server layer so the schema stays pure.
- ClickUp importer (`clickup-import.ts:132-135`) goes through the same sanitizer, as defense in depth.
- Note: the server action calls `revalidatePath("/", "layout")` on every autosave. Replace it for description-only edits if cheap, otherwise log it as a follow-up. Don't expand scope silently.

### 4. Fix plain-text assumptions
- `lib/domain.ts:87`: use `htmlToPlainText(issue.description)` in the filter haystack. Memoize per issue to avoid re-stripping on every keystroke. A `WeakMap` or computed-at-hydrate field works.
- `app/api/search/route.ts:35`: return a stripped, truncated snippet instead of raw HTML.
- DB search index: new Drizzle migration (next number after `0011`+) that rebuilds the generated `search_vector` using `regexp_replace(description, '<[^>]+>', ' ', 'g')` (plus entity decoding of the common ones) inside the `to_tsvector` expression. Rebuilding a generated column means drop + add + recreate the GIN index. Review it against the existing migration `0002_melodic_reavers.sql` and estimate lock time on the `issues` table before shipping. Update `schema.ts:242-244` to match so `drizzle-kit` shows no drift.
- One-time **backfill is not required** for storage format. Optionally run `sanitizeDescriptionHtml` over existing rows in a script (`packages/database/scripts/`), with a dry-run count first.

### 5. ClickUp import (CSV) — richer conversion
Edit `apps/web/src/lib/import/clickup-content.ts` (and wire in `clickup.ts:170-173`):
- `clickUpTextToHtml` becomes a small block parser. Keep all existing behaviour and escaping (escape first, then add markup), and add:
  - **Auto-link** bare `https?://` URLs (excluding trailing punctuation) as `<a>`. Reuse `safeDocumentUrl`-style protocol checks (`https` only for text URLs).
  - **Headings**: lines like `Title :` or `List Impacted Service :` followed by a blank line become `<h3>`. Keep this conservative. Also handle markdown `#`/`##`.
  - **Inline markdown**: `**bold**`, `_italic_`, `` `code` `` (a code span already survives normalization), `[text](url)`.
  - **Fenced code** (```` ``` ````) and indented pseudo-code blocks become `<pre><code>`.
  - **Task lists**: `[ ]` / `[x]` prefixes become `ul[data-type=taskList]`.
  - **Collapse runs of blank lines** and drop the empty `<p></p>` created by `‌` / `\xa0`-only lines (both appear in the sample CSV).
  - `a => b` / `---->` arrow lines stay as plain paragraphs. No guessing.
- Source notes: render as a separator `<hr>` plus a small "Imported from ClickUp" block (id and source link as a real `<a>`, parent ID, original assignees). Keep the text of the labels stable.
- **Repair/dedup safety**: `legacyImportedDescriptionCandidates` and the `repairDescriptions` flow compare exact old output. Add the *current* output as a recognized legacy form so the repair can upgrade tasks imported by this version, and do not alter the match logic for older forms. Never overwrite a description the user edited (the conditional `WHERE description = before` stays).
- Keep caps: 45,000 chars on input text, 50,000 on the final HTML (`clickup-import.ts:132-135`). Fail with the existing `ImportError` rather than truncating silently.
- Update `docs/CLICKUP_IMPORT.md` and the UI hint in `clickup-import-panel.tsx` to say what formatting is detected, and that a CSV export cannot carry ClickUp's original bold/headings.

### 6. Housekeeping
- **Privacy check before anyone commits more work**: `import_clickup_board_v1.csv` is tracked in git and holds real task content (internal service names, branch names). Ask the owner whether it should be removed from the repo or anonymized. Don't use it as a committed test fixture. Build a synthetic fixture instead.
- `tests/e2e/seed-fixtures.ts` and the seeds use plain-text descriptions. Both are still valid HTML-ish content and stay working.

## Critical files

| Area | Files |
|---|---|
| Editor | `apps/web/src/components/issues/tiptap-editor.tsx` (+ new toolbar, bubble, slash and link files), `issue-detail-panel.tsx:348`, `apps/web/src/app/globals.css` |
| Sanitize / text | new `rich-text` module; `lib/server/tasks.ts`, `lib/domain.ts:87`, `app/api/search/route.ts` |
| DB | `packages/database/src/schema.ts:241-244`, new migration, optional script |
| ClickUp | `lib/import/clickup-content.ts`, `lib/import/clickup.ts`, `lib/server/clickup-import.ts`, `docs/CLICKUP_IMPORT.md`, `components/import/clickup-import-panel.tsx` |
| Tests | `lib/import/clickup-content.test.ts`, `lib/import/clickup.test.ts`, `tests/e2e/workspace/tasks.spec.ts`, `tests/e2e/workspace/clickup-import.spec.ts` |

Reuse: existing debounce/flush logic in `tiptap-editor.tsx`, `commitIssuePatch` optimistic path (`workspace-store.ts:1083`), `escapeImportHtml`, `normalizeClickUpText`, `safeDocumentUrl`, `cmdk` for the slash menu, shadcn/radix popover and tooltip primitives already installed.

## Verification

1. **Unit (vitest)**
   - `sanitizeDescriptionHtml`: strips `<script>`, `onerror`, `javascript:` hrefs and `style`; keeps allowed tags, task-list attributes and https links.
   - `htmlToPlainText`.
   - `clickUpTextToHtml`: URLs, headings, bold/code/link markdown, fenced blocks, task lists, blank-line collapse, `‌`/`\xa0` lines, and XSS strings such as `<img onerror>` staying escaped.
   - Existing cases in `clickup-content.test.ts` must still pass.
   - Run the repair-candidate test against the new output form.
2. **Integration**: `updateTaskTx` stores sanitized output, rejects over-length input, and rejects a hostile payload sent directly to the server action. A full-text search for a word inside `<strong>` matches, and a search for `strong` or `p` does not. This needs `ESTIMATION_TEST_DATABASE_URL`.
3. **Migration**: apply it on a copy of dev data, confirm `drizzle-kit` reports no drift, and run `EXPLAIN` to confirm the GIN index is used.
4. **E2E (Playwright)**: open a task, use the toolbar and slash menu, add a link, a task list and a table, reload, and confirm formatting persists. Confirm the "Saved" indicator. Confirm the existing resize-handle test still passes. Run the ClickUp import e2e against a synthetic CSV and confirm the opened description shows links, headings and lists.
5. **Manual UI check** (use the `run` skill): light and dark mode, narrow panel width, keyboard-only use (Tab into the toolbar, slash menu navigation, `Cmd+K`), and read-only/archived-team state.
6. **Regression**: `pnpm --filter web lint`, typecheck and the unit tests; check that the editor bundle size increase is acceptable (lazy-loaded chunk).

## Risks

- Generated-column rebuild on `issues` takes a table lock. Run it in a low-traffic window, and run `EXPLAIN` first.
- TipTap v3 API differences: verify extension names against the installed `3.30.x` docs before coding.
- Over-aggressive heading/code detection in the importer could mangle plain notes. Keep the heuristics conservative and covered by tests.
