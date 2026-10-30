# Project Schedule: "Timeline" presentation view (timelinebuilder-style)

## Context
The project schedule page today ([schedule/page.tsx](apps/web/src/app/(workspace)/[workspace]/team/[teamId]/projects/[projectId]/schedule/page.tsx)) is an MS-Project-style editor: WBS grid + plain SVG Gantt ([project-schedule-gantt.tsx](apps/web/src/components/scheduling/project-schedule-gantt.tsx)). It's good for planning but not for communicating status — no today line, no dependency arrows, no progress/status, no export. The user wants a view like timelinebuilder.id: a slide card (title/subtitle/badge, legend + overall progress, month header with week buckets, bars with arrows, today line, status column) with a left settings panel and a top toolbar (scale, zoom, fit).

Decisions (from user):
- **Add a new "Timeline" tab**; keep the existing editor as the "Plan" tab. Both read the same schedule.
- **Progress derived from issues** (no progress field): status type + story-point weighting. Auto status vs. today.
- **Slide settings saved per project** (JSON column on `projects`).
- **Export: PNG** only in v1.

Timeline tab renders the **applied (shared) schedule** (`readSchedule` snapshot), not the user's private draft — it's a status-reporting view, so everyone sees the same thing. Show a small note if the user has an unapplied draft.

## Data / server

1. **Settings schema** — add `timelineSettingsSchema` (zod) + `TimelineSettings` type in [packages/types/src/scheduling.ts](packages/types/src/scheduling.ts), with defaults via `.default()`:
   - `title` (string, empty → project name), `subtitle`, `badge`, `badgeColor`, `accentColor` (preset key or hex)
   - `scale`: `"day" | "3days" | "week" | "2weeks" | "month"` (default `2weeks`), `zoom` (50–200, default 100)
   - `today` (date | null → real today in workspace `reportingTimezone`)
   - `autoStatus` (bool, default true), `atRiskTolerance` (0–100, default 10)
   - toggles: `dependencyArrows`, `todayLine`, `milestoneRail`, `groupSummary`, `legend`, `showPic`
   - `hiddenTaskIds: string[]`, `range: { start: string|null, end: string|null }` (month override; null = auto-fit)
2. **Migration** — add `timelineSettings: jsonb("timeline_settings").$type<TimelineSettings>()` to `projects` in [packages/database/src/schema.ts](packages/database/src/schema.ts) (next to `scheduleCalendar`, ~line 213); run `npm run db:generate` → `0018_*.sql`.
3. **Loader** — new `readScheduleTimeline(actor, projectId)` in a new `apps/web/src/lib/server/schedule-timeline.ts`:
   - reuses `scheduleAccess` + `readSchedule` from [lib/server/scheduling.ts](apps/web/src/lib/server/scheduling.ts)
   - extra query: issues of the project joined with `statuses` → `{ issueId, statusType, statusName, storyPoints, assigneeIds }` plus users → PIC names
   - returns `{ snapshot, issueMeta, settings (parsed w/ defaults), timezone }`
4. **Action** — `saveTimelineSettings(projectId, settings)` in [actions/scheduling-actions.ts](apps/web/src/actions/scheduling-actions.ts) using the existing `result()` wrapper; server fn checks `scheduleAccess(..., edit=true)` (archived → read-only), validates with zod, updates `projects.timelineSettings`.

## Pure logic (unit-tested, no React)

5. **Progress & status** — new `apps/web/src/lib/scheduling/progress.ts`:
   - leaf: `completed` → 100, `cancelled` → excluded, else 0
   - summary: story-point-weighted mean of non-cancelled leaf descendants (weight 1 when no points)
   - overall: same over all leaves
   - status: `done` (100%) · `at-risk` (autoStatus && progress < expected − tolerance, where expected = elapsed working-day fraction of start→finish at `today` via `workingCalendar` from `@peregrine/scheduling`; or finish < today and not done) · `in-progress` (status type `started`, or progress > 0) · `not-started`
   - milestone = `duration === 0`
6. **Slide window** — add `slideWindow(tasks, scale, range, today)` to [lib/scheduling/timeline.ts](apps/web/src/lib/scheduling/timeline.ts) (keep `timelineWindow` for the editor):
   - auto range = month of earliest start → month of latest finish (inclusive)
   - returns `months[]` with nested `buckets[]` (`{label, start, end}`), e.g. `2weeks` → `W1–2 / W3–4 / W5` (week-of-month = ceil(day/7)), `week` → W1..W5, `3days`, `day`, `month` (one bucket)
   - `currentWeek(today)` → `"W5 Oct 2026"` label + range text
   - `xOf(date)` helper mapping a date to a fractional column position

## UI

7. **Tabs** — page reads `searchParams.view` (`plan` default | `timeline`); add a "Plan | Timeline" segmented link in the editor header ([project-schedule-editor.tsx](apps/web/src/components/scheduling/project-schedule-editor.tsx) toolbar ~line 560). Check `node_modules/next/dist/docs/` for the Next 16 page `searchParams` contract first (per apps/web/AGENTS.md).
8. **Components** in new `apps/web/src/components/scheduling/timeline/`:
   - `schedule-timeline.tsx` — client shell; holds `settings` state, debounced (~600ms) `saveTimelineSettings`; collapsible sidebar + toolbar + dotted-background canvas.
   - `timeline-toolbar.tsx` — scale segmented control (Day / 3 days / Week / 2 weeks / Month), zoom slider with −/+ and %, Fit (computes zoom to pane width), chips: overall progress bar, current week, "N task(s) · N column(s)", **Export PNG** button.
   - `timeline-sidebar.tsx` — icon tabs **Slide / Range / Tasks** (Holidays come from the plan calendar, edited in Plan tab):
     - Slide: *Slide info* (title, subtitle, badge, badge color swatches), *Period & status* (today date + "Today" reset, current week readout, auto-status switch, at-risk tolerance stepper, collapsible "auto status rules"), *Appearance* (accent swatches, the 6 toggles).
     - Range: start/end month selects + "Auto fit".
     - Tasks: checklist to show/hide rows (writes `hiddenTaskIds`).
   - `timeline-slide.tsx` — the card (`ref` used for export): centered title/subtitle/badge, accent rule, legend row + overall progress, then a CSS-grid table: `Task | Duration | <month groups → buckets> | Status`. Rows indented by `depth`; summary rows bold with compact bar + avg % when `groupSummary`. Duration cell: `"{n} WD ({currentWeek(start)})"`. Status cell: colored dot + %. Footer: "Current week: …" left, "Made by **Moovit**" right.
   - `timeline-bars.tsx` — one absolutely-positioned SVG over the bucket columns: bars (rounded, accent color, lighter track + filled progress portion, start-knob circle), milestones as ★, holiday/weekend shading only at `day` scale, today/this-week column highlight + dashed vertical line, dependency elbow arrows (FS/SS/FF/SF anchors from `predecessors`). Reuse the ResizeObserver pattern from `project-schedule-gantt.tsx`.
   - Optional milestone rail under the table listing milestone names + dates.
9. **Shared UI** — add shadcn `switch` (`npx shadcn add switch`; `radix-ui` already installed) to `components/ui/`. Colors use existing tokens (`--primary` green as default accent, `--destructive` for at-risk, amber for in-progress, `--muted-foreground` for not-started).
10. **PNG export** — add `html-to-image` to apps/web; `toPng(slideRef.current, { pixelRatio: 2, backgroundColor })` at zoom 100 regardless of on-screen zoom; filename `<project-slug>-timeline-<date>.png`.

## Verification
- `npx vitest run apps/web/src/lib/scheduling` — new tests in `progress.test.ts` and `timeline.test.ts` (bucket labels W1–2/W3–4/W5, auto-range, current week, at-risk threshold, story-point weighting, cancelled exclusion).
- `npm run db:migrate` locally, then `npm run dev`: open a project → Schedule → Timeline tab; check bars/arrows/today line vs. Plan tab dates; change settings, reload → persisted; archived team → controls disabled; Export PNG downloads a crisp image.
- Extend `tests/e2e/workspace/scheduling.spec.ts`: switch to Timeline, toggle "Dependency arrows", reload and assert persisted, click Export and assert a download.
- `npm run lint` / typecheck across the monorepo.

## Out of scope (v1)
Logo upload, editing tasks from the Timeline tab, multi-page/PDF export, Indonesian translation (workspace UI is English).
