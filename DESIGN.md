# KanbanKita design system: Studio

The look of the signed-in workspace: one white sheet on sage ground, large plain headings, pill controls, and two accent colours that each mean one thing.

**Applies to** `app/(workspace)`. Marketing, auth and founder pages keep the emerald tokens in `globals.css`.
**Tokens live in** `apps/web/src/app/workspace-skin.css`, scoped to `html[data-skin="studio"]`. Change a value there, not in a component.

**Theme:** the workspace is light until someone picks dark. Only the toggle saves a choice (`kanbankita-theme`).
**Home:** signing in, or opening a workspace, lands on Today.

## Principles

1. **Say the answer, then show the data.** A page opens with a sentence a person could say out loud: "3 tasks need you, 1 overdue."
2. **Lime means "here" or "on track". Orchid means "look at this".** Neither is decoration.
3. **Ink does the work.** Main buttons, progress bars and headings are ink, so the accents stay rare.
4. **Group with tone before lines.** Use a sage well or a white card. Add a border only for a panel sitting directly on the white canvas.
5. **Real numbers only.** No sample data, no score without a source, no trend without a past value to compare.

## Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `ground` | `#E7EADD` | `#0E110D` | Behind the canvas and sidebar |
| `background` | `#FFFFFF` | `#171B16` | The canvas |
| `card` | `#FFFFFF` | `#282E26` | Task cards, panels, menus |
| `muted` | `#F2F4EC` | `#1F241D` | Wells: board columns, tags, bar tracks |
| `foreground` / `primary` | `#17211B` | `#F2F4EA` | Text, main button, bars |
| `muted-foreground` | `#596259` | `#A9B2A3` | Secondary text |
| `highlight` | `#D9EC5B` | `#D3E653` | Active page, running sprint, a count that needs action |
| `accent` | `#EFF5C9` | `#363F1B` | Quiet lime: menu hover, icon tiles, selected rows |
| `attention` | `#F7E1F9` | `#45233F` | Overdue |
| `attention-foreground` | `#7D2371` | `#F5C9EE` | Text on `attention`, and overdue dates |
| `attention-strong` | `#B83AA6` | `#E58AD6` | One emphasised bar, unread dot |
| `destructive` | `#C4372B` | `oklch(.704 .191 22)` | Delete and errors only |
| `border` / `input` | `#E3E7D9` / `#CFD5C3` | `#343B31` / `#454E40` | Panels / controls |

- Text on lime is always `highlight-foreground` (ink), in both themes. Never white.
- Overdue is orchid, not red. Red is for destroying things and for failures.
- Status and label colours belong to the team. Show them as a small dot beside the name, never as a card fill.

## Type

**Plus Jakarta Sans** for everything, **Geist Mono** for task IDs. Numbers that line up use `tabular-nums`.

| Role | Size / line | Weight | Tracking |
| --- | --- | --- | --- |
| Greeting (Today only) | 30px, 36px from `sm` | 700 | -0.035em |
| Page title | 26/32, 30/36 from `sm` | 700 | -0.03em |
| Big number | 30/36 | 700 | -0.025em |
| Section title | 14 to 16 | 600 | 0 |
| Card title | 14/20 | 600 | -0.01em |
| Body | 14/20 | 400 | 0 |
| Meta | 12/16 | 400 to 500 | 0 |

Sentence case everywhere. No all-caps labels.

## Shape, space, depth

| Thing | Radius |
| --- | --- |
| Canvas | 28px |
| Panels, columns, tiles (`rounded-panel`) | 24px |
| Task cards (`rounded-2xl`) | about 22px |
| Inputs, icon tiles, day squares (`rounded-lg`) | 12px |
| Buttons, nav items, tags (`--radius-control`, `rounded-full`) | Pill |

- Spacing steps: 4, 8, 10, 14, 16, 20, 24. Page gutter is 16 on phones, 24 from `sm`. The canvas sits 12 from the window edge from `lg`.
- Shadows: `--card-shadow` for draggable cards, `--overlay-shadow` for dialogs and menus. Panels have none.

## Components

**Shell.** The sidebar sits on the ground with no divider. From `lg` the canvas floats. Below that it fills the screen and the sidebar becomes a drawer.

**Sidebar item.** 40px pill (44px on touch). Active: lime fill, ink text, weight 600. One lime item per screen. Navigation inside a page uses a `muted` pill instead.

**View switch.** List, Board and Sprints in a `muted` track; the active one is a white pill. Hidden below `xl`, where the sidebar or drawer covers it.

**Button.** `default` is ink, one per area. `outline` is the second choice. On a `muted` card, drop the outline's border. Label with the result: "Move to In Review", not "Next".

**Task card.** ID tag and assignee, then title, then priority, due date, deliverables and one label. An overdue date becomes an orchid pill. White on a `muted` column, no border at rest.

**Board column.** 300px wide (82vw on phones), `muted` fill, dot + name + count + add. A drop target turns `accent` with an ink border.

**Need card (Today).** Icon tile, title, reason in words, ID, then Open and one move to the next status in that team's own workflow. Moves go through `moveIssue`, so workflow gates still ask.

**Stat tile.** Label, big number, one line of context. Lime for a running sprint, orchid for overdue, `muted` when there is nothing to report.

**Bars.** Ink on a `muted` track, with the number beside the label. At most one bar per chart uses `attention-strong`, and a sentence below says why.

**Empty state.** Say what is true and what will appear here. Offer the action if there is one.

## Today: what each number means

Logic is in `lib/today.ts`, tested in `today.test.ts`.

- **Needs you:** my open tasks that are overdue, due today, or Urgent/High and still in a backlog-type status. In that order, five shown.
- **Overdue and Open:** the selected team's delivery work. Epics, subtasks and cancelled work are left out.
- **Sprint tile:** the sprint whose dates include today. If several do, the one ending first.
- **Your week:** my open tasks by due date, Monday to Sunday.
- "Today" is the viewer's local calendar day, so it is right at 06:00 in Jakarta.

## Accessibility

- Text contrast is at least 4.5:1 in both themes. Check any new pair.
- Colour never carries meaning alone: overdue also has words or a screen-reader label.
- Touch targets are 44px below `md`.
- Focus uses the `ring` token at 3px. Never remove it.
- An `sr-only` element inside a horizontal scroller needs a `relative` parent, or it widens the page.
- Motion is 150 to 250ms and respects `prefers-reduced-motion`.

## Voice

Short, specific, calm. "Nothing is waiting on you", not "Woohoo, inbox zero!". Name the thing: "2 open tasks have no owner."

## Don't

- Put lime on more than navigation, one tile and one count per screen.
- Add gradients, glass, or coloured side stripes on cards.
- Nest a bordered card in a bordered card.
- Hard-code a hex value in a component.

## Adding a screen

1. Start with `PageHeader`. Write the description as the answer, not the feature.
2. Build from `Panel`, `muted` wells and `Button`.
3. Check light, dark, 390px and 1440px.
4. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run e2e`.
