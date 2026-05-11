# Peregrine PRD, Implementation Plan, AI Agent Prompts, and Demo Script

Document owner: Product and Solution Architecture  
App name: Peregrine  
Inspiration: The peregrine falcon, known for speed, focus, and precision  
Document status: Planning artifact generated from codebase analysis, written as if the project has not yet been implemented  
Target product stage: Internal MVP to production-ready team workspace

## 1. Executive Summary

Peregrine is a self-hostable, Linear-inspired project management application for small engineering and product teams that need a fast issue tracker without paying for premium SaaS subscriptions. It focuses on the workflows teams use every day: creating tasks, organizing work by team, moving tasks through workflow statuses, planning cycles, tracking projects, filtering personal work, searching quickly, and importing existing Linear data when needed.

The MVP will deliver a full-stack web application with local email/password authentication, workspace and team management, PostgreSQL-backed persistence, a three-panel productivity interface, list and Kanban views, cycle planning, project tracking, comments, subtasks, issue relationships, saved filters, display preferences, command palette navigation, and an idempotent one-time Linear import.

The product should feel fast and keyboard-friendly. It is not intended to be a broad enterprise project management suite at launch. It should instead be a practical internal tool that replaces the core value of a paid project tracking product for teams that are comfortable hosting and iterating on their own software.

## 2. Product Background

### 2.1 Problem

Small teams often need a polished project management workflow but do not always need a full commercial subscription. Paid project tools can become expensive as teams grow, especially when the team only needs a focused set of features:

- Tasks with identifiers, status, priority, assignees, labels, and due dates.
- Team-specific workflows.
- List and board views.
- Project progress.
- Cycle planning.
- Fast search and keyboard navigation.
- Basic team administration.
- Import from an existing tool during migration.

The team needs a project tool that is good enough to become the daily workspace but simple enough to own, modify, and deploy internally.

### 2.2 Opportunity

Peregrine can provide a lean, high-quality alternative:

- Lower recurring cost than paid project management subscriptions.
- Full ownership of data and roadmap.
- A codebase that can be extended with AI-assisted development.
- A product surface tailored to the team's actual workflow.
- A migration path from Linear through a one-time import.

### 2.3 Product Vision

Peregrine is a fast internal command center for product and engineering execution. A team member should be able to open the app, understand what matters today, update tasks quickly, and move work forward without context switching.

### 2.4 Naming Rationale

The name Peregrine signals speed, focus, and precise movement. The application should reflect that:

- Fast navigation.
- Sharp information hierarchy.
- Lightweight workflows.
- Keyboard-first actions.
- Minimal ceremony around daily task updates.

## 3. Goals and Non-Goals

### 3.1 Goals

- Provide a secure local-auth MVP for signup, login, logout, and protected workspace access.
- Support persistent workspace data in PostgreSQL.
- Model workspaces, teams, members, statuses, labels, projects, issues, comments, cycles, saved filters, and display preferences.
- Enable task management through list, board, cycle, and personal views.
- Support project tracking with status, lead, target date, linked tasks, and progress.
- Support team administration for teams, members, workflow statuses, and labels.
- Provide fast search and command palette navigation.
- Support repeat-safe one-time import from Linear.
- Provide a local development and deployment path with database migration, seed data, testing, and Vercel readiness.
- Structure the codebase as a maintainable monorepo with shared types and database packages.

### 3.2 Non-Goals for MVP

- Billing, subscriptions, or plan management.
- Multi-tenant enterprise administration beyond workspace/team membership.
- Email verification and password reset.
- OAuth or SSO.
- Real-time collaboration with live cursors or websocket sync.
- Full notification center.
- Native mobile application.
- Full Linear two-way sync.
- Advanced reporting, roadmaps, capacity planning, or Gantt charts.

### 3.3 Future Opportunities

- Email invite acceptance flow.
- Password reset and email verification.
- OAuth providers.
- Realtime collaborative updates.
- Notifications and mention handling.
- Role-based permissions beyond Admin and Member.
- AI-assisted task creation, summarization, duplicate detection, and sprint planning.
- Public API and webhook integrations.
- Cloud-hosted offering.

## 4. Target Users and Personas

### 4.1 Founder or Engineering Lead

Needs:

- Avoid subscription cost while keeping a professional workflow.
- Own team data.
- Create and manage teams.
- Import existing work from Linear.
- Track projects and team progress.

Success looks like:

- Team can move from paid tooling to Peregrine with minimal disruption.
- Work is visible across tasks, board, cycles, and projects.
- Setup and deployment are understandable.

### 4.2 Product Manager

Needs:

- Create tasks and sub-tasks.
- Assign owners.
- Organize work into projects and cycles.
- Filter work by status, assignee, label, priority, and project.
- Save common views.

Success looks like:

- Can answer "what is planned, in progress, blocked, and done" quickly.
- Can keep product initiatives tied to real implementation tasks.

### 4.3 Engineer

Needs:

- See assigned tasks.
- Update status quickly.
- Comment on tasks.
- Link related work.
- Use keyboard shortcuts and command search.

Success looks like:

- Daily usage is faster than maintaining a spreadsheet or chat thread.
- The issue detail panel contains enough context to execute work.

### 4.4 Designer or Cross-Functional Contributor

Needs:

- Join relevant teams.
- Track tasks without being overwhelmed by engineering-only views.
- See linked projects and comments.

Success looks like:

- Can understand what is happening without learning a heavy enterprise tool.

## 5. Product Principles

- Speed over ceremony: common actions should take one or two interactions.
- Own the workflow: teams can change statuses, labels, projects, and members.
- Data first: PostgreSQL is the source of truth.
- Keyboard-friendly: command palette and shortcuts are first-class workflows.
- Practical scope: build the 80 percent of project management that the team uses every day.
- Easy to migrate: a Linear import should make adoption realistic.
- AI-extendable: the architecture and documentation should support future AI-assisted implementation.

## 6. Scope Overview

### 6.1 MVP Modules

- Authentication and sessions.
- Workspace creation and protected routing.
- Team management.
- Workflow statuses and labels.
- Issue/task management.
- Issue detail panel.
- Comments.
- Sub-tasks.
- Issue relations.
- List view with filters, grouping, ordering, and bulk actions.
- My Tasks view.
- Kanban board.
- Cycles.
- Projects.
- Settings.
- Command palette.
- Full-text search API.
- Linear import.
- Seed data, migrations, tests, and deployment notes.

### 6.2 Primary Navigation

The workspace shell will expose:

- My Tasks.
- Tasks.
- Board.
- Cycles.
- Projects.
- Settings.
- Teams list.
- Recent or important projects.
- Search or command palette.
- Logout.

### 6.3 Primary Data Objects

- User.
- Session.
- Workspace.
- Workspace member.
- Team.
- Team member.
- Workflow status.
- Label.
- Project.
- Issue.
- Issue relation.
- Comment.
- Cycle.
- Cycle issue.
- Saved filter.
- Display preference.

## 7. User Experience Requirements

### 7.1 Application Shell

The authenticated app must use a three-panel workspace layout:

- Left sidebar: workspace, navigation, teams, projects, search, logout.
- Center content: route-specific view such as tasks, board, cycles, projects, or settings.
- Right detail panel: selected issue details on desktop viewports.

Requirements:

- Sidebar can collapse and expand.
- Active route is visually clear.
- The shell must preserve context while navigating.
- Detail panel opens when a task is selected and closes with Escape.
- Command palette opens with Cmd/Ctrl + K.
- Create task flow opens with keyboard shortcut `c` when the user is not typing.
- Theme toggle supports light and dark modes.

### 7.2 Authentication UX

Users must be able to:

- Register with name, email, and password.
- Login with email and password.
- Logout from the workspace.
- Access protected workspace routes only while authenticated.

Registration requirements:

- Password minimum length: 8 characters.
- Email should be normalized to lowercase.
- First signup creates a default workspace and Engineering team.
- First signup creates default statuses, labels, and a starter cycle.

Login requirements:

- Invalid credentials redirect with an error state.
- Successful login redirects to the first workspace and first team issue view.
- Existing sessions for the same user may be cleared before creating a new session.

### 7.3 Task Creation UX

Users must be able to create tasks from the topbar.

Fields:

- Title.
- Status.
- Priority.
- Assignee.
- Project.
- Labels.
- Due date.
- Optional sub-task title.

Requirements:

- Default status should prefer a backlog workflow status.
- Default assignee may be the current user.
- Task identifier must be generated from the team identifier and sequence number, for example `ENG-42`.
- Creating a parent task and sub-task together should reserve sequential issue numbers.
- Task creation should feel optimistic in the UI and reconcile with the persisted result.

### 7.4 Task List UX

Users must be able to view and manage tasks in a list.

Capabilities:

- Filter by status.
- Filter by assignee.
- Filter by label.
- Search/filter by title, identifier, description, or status.
- Group by status, assignee, project, or none.
- Order by priority, due date, or created date.
- Save current filters as a named saved view.
- Select multiple visible tasks.
- Bulk update selected tasks by status, assignee, or project.
- Bulk delete selected tasks.

Acceptance criteria:

- Empty state appears when no tasks match the current view.
- List view supports team-scoped mode and My Tasks mode.
- URL query parameters preserve filters for shareability.
- Display preferences persist per user and team.

### 7.5 Issue Detail UX

The detail panel must show:

- Identifier.
- Title.
- Status.
- Priority.
- Assignee.
- Due date.
- Project.
- Labels.
- Description editor.
- Comments.
- Parent task.
- Child tasks.
- Issue relationships.

Editable fields:

- Description.
- Status.
- Priority.
- Assignee.
- Project.
- Due date.
- Parent.
- Sub-tasks.
- Relations.
- Comments.

Rules:

- Sub-tasks should be one level deep.
- A task cannot be related to itself.
- Issue relations should avoid duplicate relation rows of the same type between the same tasks.
- Removing a parent should not delete the child task.

### 7.6 Board UX

Users must be able to open a Kanban board for a team.

Requirements:

- Board columns are team workflow statuses sorted by position.
- Cancelled statuses should be excluded from the main board by default.
- Tasks appear in the column for their current status.
- Users can drag tasks between columns.
- Dropping a task updates the task status optimistically and persists it.
- Clicking a card opens the issue detail panel.

### 7.7 Cycle UX

Users must be able to plan work in cycles.

Capabilities:

- Create cycle with name, start date, and end date.
- Edit cycle name and dates.
- Delete cycle.
- Select current cycle.
- View tasks in the cycle.
- View team tasks outside the cycle.
- Add task to cycle.
- Remove task from cycle.

Rules:

- Deleting a cycle removes cycle membership rows but does not delete issues.
- Adding a task already in the cycle must be idempotent.

### 7.8 Project UX

Users must be able to track initiatives.

Project fields:

- Name.
- Description.
- Status: Planned, In Progress, Completed, Cancelled.
- Lead.
- Target date.
- Linked tasks.

Capabilities:

- Create project.
- Edit project.
- Archive/cancel project.
- Delete project.
- View progress calculated from linked tasks with completed workflow statuses.
- Open linked task detail from project view.

Rules:

- Deleting a project removes the project link from issues but does not delete issues.
- Project progress is 0 percent when no linked tasks exist.

### 7.9 Settings UX

Admins and team maintainers must be able to configure:

- Workspace identity readout.
- Workspace members.
- Teams.
- Team archive/restore.
- Team identifiers.
- Team members.
- Workflow statuses.
- Labels.

Capabilities:

- Create team.
- Edit team name and identifier.
- Archive or restore team.
- Invite/add team member by name, email, and role.
- Create, edit, and delete statuses.
- Create, edit, and delete labels.
- Pick colors from predefined swatches.

Rules:

- Creating a team creates default statuses and labels.
- Deleting a status should fail if tasks still use it.
- Deleting a label removes it from affected issues.
- Inviting an existing email reuses the existing user and updates team role.

### 7.10 Command Palette UX

Users must be able to open a command palette with Cmd/Ctrl + K.

Capabilities:

- Search local tasks by identifier and title.
- Search projects.
- Search teams.
- Navigate to task, board, project, or team routes.
- Open issue detail from task results.

Future enhancement:

- Merge local command search with server-backed full-text search results.

### 7.11 Search API UX

The application must provide authenticated full-text search.

Search scope:

- Issues by identifier, title, and description.
- Projects by name and description.

Requirements:

- Unauthenticated requests return 401.
- Empty query returns empty arrays.
- Results are scoped to workspaces where the user is a member.
- Results are ranked by PostgreSQL full-text search.
- Search should limit result count for fast response.

### 7.12 Linear Import UX

The project must support one-time import from Linear.

Requirements:

- Import organization, viewer, teams, states, labels, projects, issues, comments, users, assignees, and creators.
- Store external Linear IDs for repeat-safe imports.
- Match imported users by Linear ID first and email second.
- Create placeholder users when Linear users do not have local passwords.
- Use raw Linear API key as the Authorization header value.
- Import should be idempotent and safe to rerun.
- Import should not require the app server to be running.

## 8. Functional Requirements

### 8.1 Authentication and Session Management

FR-AUTH-001: The system shall allow a user to sign up using name, email, and password.  
FR-AUTH-002: The system shall hash passwords using a per-password salt and a memory-hard derivation function.  
FR-AUTH-003: The system shall verify passwords using timing-safe comparison.  
FR-AUTH-004: The system shall create an HttpOnly session cookie after signup or login.  
FR-AUTH-005: The system shall store only hashed session tokens in PostgreSQL.  
FR-AUTH-006: The system shall expire sessions after 30 days.  
FR-AUTH-007: The system shall delete the current session on logout.  
FR-AUTH-008: The system shall redirect unauthenticated users away from protected workspace pages.

### 8.2 Workspace and Team Management

FR-WORK-001: The system shall create a workspace during first signup.  
FR-WORK-002: The system shall create a default Engineering team during first signup.  
FR-WORK-003: The system shall support multiple teams per workspace.  
FR-WORK-004: The system shall support Admin and Member roles.  
FR-WORK-005: The system shall enforce unique team identifiers per workspace.  
FR-WORK-006: The system shall allow team archive and restore.  
FR-WORK-007: The system shall support workspace member and team member relationships.

### 8.3 Workflow Statuses and Labels

FR-WF-001: The system shall support team-scoped workflow statuses.  
FR-WF-002: Each status shall have name, color, type, and position.  
FR-WF-003: Status type shall be one of backlog, started, completed, or cancelled.  
FR-WF-004: The system shall support team-scoped labels with name and color.  
FR-WF-005: The system shall prevent deletion of a status that is used by existing issues.  
FR-WF-006: The system shall remove deleted labels from all affected issues.

### 8.4 Issues

FR-ISSUE-001: The system shall create issues with immutable identifiers.  
FR-ISSUE-002: Issue identifiers shall be unique per team.  
FR-ISSUE-003: Team issue sequence numbers shall be incremented transactionally.  
FR-ISSUE-004: Issues shall support title, description, status, priority, assignee, project, due date, labels, creator, parent, and created timestamp.  
FR-ISSUE-005: Priority shall be one of Urgent, High, Medium, Low, or No Priority.  
FR-ISSUE-006: Users shall be able to update editable issue fields.  
FR-ISSUE-007: Users shall be able to delete issues.  
FR-ISSUE-008: Deleting an issue shall remove comments, cycle memberships, and relations for that issue.  
FR-ISSUE-009: Deleting a parent issue shall detach child issues rather than deleting them.  
FR-ISSUE-010: Users shall be able to bulk update status, priority, assignee, project, and due date.  
FR-ISSUE-011: Users shall be able to bulk delete issues.

### 8.5 Comments

FR-COM-001: Users shall be able to add non-empty comments to issues.  
FR-COM-002: Comments shall record issue, user, body, and created timestamp.  
FR-COM-003: Users shall be able to delete comments.

### 8.6 Sub-Tasks and Relations

FR-REL-001: Users shall be able to create one-level sub-tasks.  
FR-REL-002: The system shall reject a sub-task whose parent is already a child.  
FR-REL-003: Users shall be able to link issues using blocks, blocked_by, duplicate, or related.  
FR-REL-004: The system shall reject relations where issue and related issue are the same.  
FR-REL-005: Users shall be able to delete relations.

### 8.7 Projects

FR-PROJ-001: Users shall be able to create, update, archive/cancel, and delete projects.  
FR-PROJ-002: Projects shall include team, name, description, status, lead, target date, and created timestamp.  
FR-PROJ-003: The system shall compute project progress from linked issue completion status.  
FR-PROJ-004: Deleting a project shall set related issue project IDs to null.

### 8.8 Cycles

FR-CYC-001: Users shall be able to create, update, and delete cycles.  
FR-CYC-002: Cycles shall include team, name, start date, and end date.  
FR-CYC-003: Users shall be able to add and remove issues from cycles.  
FR-CYC-004: Cycle issue membership shall be unique by cycle and issue.  
FR-CYC-005: Deleting a cycle shall not delete issues.

### 8.9 Filters and Preferences

FR-FILT-001: The system shall parse filters from URL query parameters.  
FR-FILT-002: The system shall serialize filters to URL query parameters.  
FR-FILT-003: Users shall be able to save filters by name per team.  
FR-FILT-004: Saving a filter with the same user, team, and name shall update the existing filter.  
FR-PREF-001: Users shall be able to save display preferences per team.  
FR-PREF-002: Preferences shall include view, grouping, ordering, and visible properties.  
FR-PREF-003: Updating preferences shall be an upsert.

### 8.10 Search and Command

FR-SEARCH-001: The system shall expose an authenticated search endpoint.  
FR-SEARCH-002: The endpoint shall search issue and project tsvector columns.  
FR-SEARCH-003: Search shall be scoped by workspace membership.  
FR-CMD-001: The command palette shall search local issues, projects, and teams.  
FR-CMD-002: The command palette shall support navigation actions.

### 8.11 Import

FR-IMP-001: The system shall provide a script to import Linear workspace data.  
FR-IMP-002: The import shall be idempotent.  
FR-IMP-003: Imported rows shall store external Linear IDs where applicable.  
FR-IMP-004: The import shall map Linear priorities, project states, and workflow state types into Peregrine enums.  
FR-IMP-005: The import shall handle missing optional fields safely.

## 9. Non-Functional Requirements

### 9.1 Performance

- Initial workspace load should use server-side data fetching and batch related reads.
- List, board, cycle, and project views should render quickly for MVP-sized datasets.
- Search should use PostgreSQL full-text search indexes.
- Client interactions for common issue changes should feel optimistic.

### 9.2 Security

- Store password hashes, not plaintext passwords.
- Store hashed session tokens in the database.
- Use HttpOnly cookies.
- Use secure cookies in production.
- Scope workspace data loading to authenticated workspace members.
- Scope search results to authenticated workspace members.
- Avoid exposing Linear API keys to the browser.

### 9.3 Reliability

- Database migrations should be repeatable through Drizzle.
- Linear import should be safe to rerun.
- Server actions should revalidate relevant paths.
- Critical identifier generation should happen inside database transactions.

### 9.4 Maintainability

- Use a monorepo with isolated web, database, and shared types packages.
- Define shared Zod schemas and inferred TypeScript types.
- Keep database schema centralized.
- Keep domain helper functions client-safe.
- Prefer small focused components for list, board, detail, project, cycle, and settings views.

### 9.5 Accessibility

- Buttons and interactive controls should have accessible names.
- Keyboard shortcuts must not trigger while typing in input fields.
- Dialogs should include title and description.
- Form controls should use labels, aria-labels, or clear placeholders where appropriate.

### 9.6 Deployment

- The application should run locally with Docker PostgreSQL.
- The application should be deployable to Vercel or similar Node-compatible hosting.
- Production deployment requires `DATABASE_URL`, app URL values, and optional `LINEAR_API_KEY`.

## 10. Solution Architecture

### 10.1 High-Level Architecture

```text
Browser
  |
  | Next.js App Router pages, client components, server actions
  v
apps/web
  |
  | imports shared types and database access
  v
packages/types        packages/database
  |                   |
  | Zod schemas       | Drizzle schema, migrations, seed, import scripts
  |                   v
  +---------------> PostgreSQL
```

### 10.2 Application Layer

The web app should use:

- Next.js App Router.
- React Server Components for route-level data hydration.
- Client components for interactive workspace surfaces.
- Server Actions for mutations.
- Route Handlers for API endpoints such as search.
- Zustand for client UI state and optimistic updates.

### 10.3 Data Layer

The database package should provide:

- Drizzle schema definitions.
- Migration scripts.
- Lazy database client creation.
- Seed data scripts.
- Linear import script.
- Mapping utilities for external Linear values.

PostgreSQL should be the source of truth.

### 10.4 Shared Types Layer

The shared types package should provide:

- Zod schemas for domain objects.
- Inferred TypeScript types.
- Shared enums for roles, priorities, statuses, project statuses, and relation types.
- Workspace seed shape for loading and hydrating the client store.

### 10.5 Client State Strategy

Use server-fetched workspace data as the initial snapshot. Hydrate a client store for responsive interactions. Persist changes through server actions. Use optimistic updates for:

- Create issue.
- Create issue with sub-task.
- Update issue.
- Move issue on board.
- Delete issue.
- Bulk issue updates.
- Comments.
- Saved filters.
- Teams.
- Members.
- Statuses.
- Labels.
- Projects.
- Cycles.
- Issue relations.

### 10.6 Route Model

Planned routes:

- `/login`
- `/register`
- `/:workspace`
- `/:workspace/my-issues`
- `/:workspace/settings`
- `/:workspace/team/:teamId/issues`
- `/:workspace/team/:teamId/board`
- `/:workspace/team/:teamId/cycles`
- `/:workspace/team/:teamId/projects`
- `/api/search`

### 10.7 Database Schema Summary

Core tables:

- `users`: identity, email, optional password hash, Linear ID, timezone.
- `sessions`: hashed session tokens.
- `workspaces`: workspace name, slug, creator.
- `workspace_members`: user membership and role.
- `teams`: workspace teams, identifiers, archived state, sequence numbers.
- `team_members`: team membership and role.
- `statuses`: team workflow columns.
- `labels`: team labels.
- `projects`: team initiatives with generated search vector.
- `issues`: tasks with generated search vector.
- `issue_relations`: issue dependency or relationship rows.
- `comments`: issue comments.
- `cycles`: team cycles.
- `cycle_issues`: cycle issue membership.
- `saved_filters`: user/team saved filters.
- `display_preferences`: user/team view settings.

### 10.8 Search Architecture

Search should use generated `tsvector` columns:

- Issues: identifier weighted highly, title weighted highly, description weighted lower.
- Projects: name weighted highly, description weighted lower.

Indexes:

- GIN index on issue search vector.
- GIN index on project search vector.

### 10.9 Linear Import Architecture

The import script should:

1. Read `LINEAR_API_KEY` from local environment.
2. Fetch organization, viewer, and team list.
3. Fetch team metadata in smaller GraphQL queries.
4. Fetch team issues in separate queries.
5. Upsert workspace, users, teams, statuses, labels, projects, issues, and comments.
6. Store Linear IDs for repeat-safe upserts.
7. Map Linear-specific values into Peregrine enum values.

## 11. Success Metrics

MVP success can be measured by:

- Time to create and assign a task is under 30 seconds.
- Team can import Linear data without duplicate rows after rerun.
- Users can find tasks through list filtering, command palette, or search.
- Team lead can create projects and view progress from linked tasks.
- Engineers can update status from board or detail panel.
- App can pass typecheck, lint, unit tests, build, and Playwright smoke tests.
- App can run locally from documented setup in under 15 minutes after dependencies are installed.

## 12. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Scope creep into full enterprise PM suite | Slows MVP | Keep MVP focused on daily team workflows |
| Auth gaps such as no reset or verification | Production readiness risk | Document as non-goal and plan phase 2 |
| Optimistic UI drift | Data inconsistency in UI | Reconcile server responses and refresh via revalidation |
| Linear API shape changes | Import failure | Keep import isolated and mapping utilities tested |
| Large workspace load becomes slow | Performance degradation | Add pagination, incremental loading, and server search later |
| Permissions too simple | Security risk for larger teams | Add role checks per mutation in hardening phase |
| Tiptap description stores plain text only | Rich text limitation | Decide on HTML or JSON storage in future enhancement |

## 13. MVP Acceptance Criteria

The MVP is complete when:

- A new user can register, receive a workspace, and begin creating tasks.
- An existing user can login and logout.
- Protected routes reject unauthenticated users.
- Users can create, update, delete, bulk update, and bulk delete tasks.
- Users can use list, board, cycle, project, settings, and my-task views.
- Users can comment on tasks.
- Users can create sub-tasks and relations.
- Users can create teams, statuses, labels, members, projects, and cycles.
- Users can search and navigate through the command palette.
- The search API returns authenticated full-text search results.
- Linear import can be run more than once without duplicate imported records.
- Local setup, migrations, seed, and deployment notes are documented.
- Typecheck, lint, unit tests, production build, and Playwright smoke tests pass.

## 14. Implementation Plan

### Phase 0: Product Definition and Technical Baseline

Objective: Define scope, architecture, and repo structure before writing product code.

Deliverables:

- PRD.
- Architecture plan.
- Route map.
- Data model draft.
- Local development checklist.
- Testing strategy.

Tasks:

- Confirm MVP features and non-goals.
- Choose stack: Next.js App Router, React, TypeScript, PostgreSQL, Drizzle, Zustand, Tailwind, Radix/shadcn-style UI.
- Define monorepo packages: `apps/web`, `packages/database`, `packages/types`.
- Define quality gates: typecheck, lint, unit tests, build, e2e.

Acceptance criteria:

- Team can read the PRD and understand what will be built.
- Engineering can begin without major architectural ambiguity.

### Phase 1: Monorepo and Tooling Foundation

Objective: Create the project foundation.

Deliverables:

- npm workspace root.
- Next.js web app.
- Database package.
- Types package.
- Turborepo task pipeline.
- ESLint, TypeScript, Vitest, Playwright.
- Docker Compose for local PostgreSQL.

Tasks:

- Initialize package structure.
- Configure npm workspaces.
- Configure Turborepo tasks.
- Configure TypeScript references or package exports.
- Add `docker-compose.yml` for PostgreSQL.
- Add root scripts for dev, build, lint, typecheck, test, e2e, db migration, seed, and import.

Acceptance criteria:

- `npm install` completes.
- `npm run typecheck`, `npm run lint`, and `npm test` can be wired even before feature completion.
- PostgreSQL can start locally.

### Phase 2: Shared Domain Types

Objective: Define the core product language once.

Deliverables:

- Shared Zod schemas.
- Shared TypeScript types.
- Enum definitions.
- Workspace hydration shape.

Tasks:

- Model roles, priorities, status types, project statuses, and relation types.
- Model user, workspace, team, member, status, label, project, issue, relation, comment, cycle, saved filter, and display preference.
- Export inferred types for use in web and database packages.

Acceptance criteria:

- Web and database code can import shared domain types.
- Schemas match planned database fields.

### Phase 3: Database Schema, Migrations, and Seed Data

Objective: Build the durable data model.

Deliverables:

- Drizzle schema.
- PostgreSQL migrations.
- Isolated schema namespace.
- Seed script.
- Demo workspace seed.

Tasks:

- Define tables, enums, primary keys, unique constraints, and indexes.
- Add generated search vectors for issues and projects.
- Add GIN indexes for search vectors.
- Build lazy database client.
- Create seed script with demo users, teams, statuses, labels, projects, issues, comments, cycles, saved filters, and display preferences.
- Add default statuses and labels used during workspace/team bootstrap.

Acceptance criteria:

- `npm run db:migrate` creates all tables.
- `npm run db:seed` creates a working demo workspace.
- Seed login can be used for local e2e testing.

### Phase 4: Authentication and Workspace Bootstrap

Objective: Make the app secure enough for an internal MVP.

Deliverables:

- Login page.
- Register page.
- Manual auth server actions.
- Session helpers.
- Protected workspace layout.
- First-signup bootstrap.

Tasks:

- Implement password hashing and verification.
- Implement session token generation and hashing.
- Store session cookie as HttpOnly.
- Implement signup action.
- Implement login action.
- Implement logout action.
- Create default workspace, Engineering team, statuses, labels, and starter cycle on signup.
- Protect workspace routes with `requireUser`.

Acceptance criteria:

- User can register and lands in workspace.
- User can login and lands in team issues view.
- User can logout.
- Unauthenticated access redirects to login.

### Phase 5: Workspace Data Loading and Client Store

Objective: Hydrate the interactive app from persisted database state.

Deliverables:

- Server workspace loader.
- Client workspace store.
- Optimistic mutation methods.
- Workspace frame.

Tasks:

- Load workspace data by slug and current user.
- Verify user workspace membership.
- Batch-load users, teams, members, statuses, labels, projects, issues, relations, comments, cycles, filters, and preferences.
- Serialize dates for client use.
- Hydrate Zustand store in the workspace frame.
- Add selection state, command state, sidebar state, and active filters.
- Wire store methods to server actions.

Acceptance criteria:

- Workspace pages render from PostgreSQL data.
- Issue selection survives hydration if the issue still exists.
- Optimistic actions update the UI immediately.

### Phase 6: Workspace Shell and Navigation

Objective: Create the daily operating surface.

Deliverables:

- Sidebar.
- Topbar.
- Issue detail panel mount point.
- Command menu mount point.
- Theme toggle.
- Keyboard shortcuts.

Tasks:

- Build sidebar with workspace, navigation, team links, project links, search trigger, collapse button, and logout.
- Build topbar with route title, active team metadata, display preferences, theme toggle, and create task dialog.
- Add keyboard shortcuts for command palette, Escape close, and create task.
- Build protected layout around all workspace routes.

Acceptance criteria:

- User can navigate between My Tasks, Tasks, Board, Cycles, Projects, and Settings.
- Sidebar collapse works.
- Cmd/Ctrl + K opens command palette.
- Escape closes overlays and selected issue.

### Phase 7: Issue Management

Objective: Build the core task workflow.

Deliverables:

- Create issue action.
- Create issue with sub-task action.
- Update issue action.
- Delete issue action.
- Bulk update and delete actions.
- Issue list.
- Issue row.
- Detail panel.
- Comments.
- Sub-tasks.
- Relations.

Tasks:

- Implement transactional issue identifier generation.
- Implement one-level sub-task validation.
- Implement issue list with filtering, grouping, ordering, saved filters, and bulk selection.
- Implement issue detail panel with editable metadata.
- Implement Tiptap-based description editor.
- Implement comments.
- Implement issue relations.
- Implement cleanup on delete.

Acceptance criteria:

- User can complete normal task lifecycle from creation to completion.
- User can bulk update selected tasks.
- User can create comments, sub-tasks, and relations.
- User can filter and save views.

### Phase 8: Board, Cycles, and Projects

Objective: Add team planning and delivery views.

Deliverables:

- Kanban board.
- Cycle view.
- Project overview.
- Project CRUD.
- Cycle CRUD.
- Cycle issue membership.

Tasks:

- Build board columns from workflow statuses.
- Use drag and drop for status movement.
- Build project cards with progress and linked tasks.
- Build project create/edit/archive/delete flows.
- Build cycle selector, create/edit/delete flows.
- Support adding and removing issues from cycles.

Acceptance criteria:

- Dragging a board card updates issue status.
- Project progress reflects completed linked tasks.
- Cycle membership can be managed without deleting tasks.

### Phase 9: Settings and Administration

Objective: Allow teams to configure the workspace without code changes.

Deliverables:

- Settings panel.
- Team create/edit/archive.
- Member invite/add.
- Status create/edit/delete.
- Label create/edit/delete.

Tasks:

- Build workspace readout.
- Build members list.
- Build team editor.
- Build member invite form.
- Build workflow status editor.
- Build label editor.
- Add color swatches.
- Enforce status deletion rule.

Acceptance criteria:

- New team can be created and immediately used.
- Existing users can be added to teams.
- New placeholder users can be added by email.
- Status and label changes reflect in issue views.

### Phase 10: Search and Command Palette

Objective: Make navigation and lookup fast.

Deliverables:

- Command palette.
- Full-text search API.
- Search indexes.

Tasks:

- Build command dialog with task, project, team, and action groups.
- Support local fuzzy-like filtering for command palette.
- Implement authenticated `/api/search`.
- Query issue and project search vectors.
- Rank results by `ts_rank_cd`.
- Scope results by workspace membership.

Acceptance criteria:

- Command palette can open tasks and navigate views.
- Search API returns only authorized results.
- Empty query returns no results.

### Phase 11: Linear Import

Objective: Provide a migration path from a paid tool.

Deliverables:

- Linear import script.
- Mapping helpers.
- Tests for mapping helpers.
- Documentation.

Tasks:

- Query organization, viewer, teams, team metadata, and issues.
- Upsert workspace and membership.
- Upsert users by Linear ID or email.
- Upsert teams, statuses, labels, projects, issues, and comments.
- Store Linear IDs.
- Map priority, state type, and project status.
- Make import repeat-safe.

Acceptance criteria:

- Running import once creates Linear data.
- Running import again updates existing records without duplicates.
- Missing optional Linear fields do not crash the import.

### Phase 12: Testing and Verification

Objective: Build confidence before internal launch.

Deliverables:

- Unit tests.
- Domain tests.
- Mapping tests.
- Playwright smoke tests.
- Build verification.

Tasks:

- Test filter parsing and serialization.
- Test issue sorting and project progress.
- Test Linear mapping helpers.
- Add Playwright login smoke test.
- Add route smoke tests for board, projects, and command palette.
- Run typecheck, lint, unit tests, build, and e2e.

Acceptance criteria:

- All quality gates pass.
- Smoke tests verify the primary authenticated workflow.

### Phase 13: Deployment Readiness

Objective: Prepare for local team usage and hosted deployment.

Deliverables:

- Deployment notes.
- Environment variable reference.
- Production migration checklist.
- Vercel readiness checklist.

Tasks:

- Document required environment variables.
- Document local setup.
- Document Linear import behavior.
- Document production migration steps.
- Document smoke checks after deployment.

Acceptance criteria:

- A developer can deploy the app using the documented steps.
- Production database is migrated before app traffic.
- Login, tasks, board, projects, cycles, settings, and search are smoke checked.

## 15. AI Agent Prompt Collection

Use the following prompts with AI coding agents. Each prompt assumes the agent has access to the repository and should make production-quality changes while preserving existing patterns.

### Prompt 0: Product and Architecture Discovery

```text
You are acting as a senior product-minded solution architect. Analyze the Peregrine repository and produce a concise architecture brief before implementation begins. Treat the product as not yet built. Identify the core user workflows, route map, data model, package boundaries, authentication strategy, persistence strategy, testing strategy, and deployment assumptions. Do not write code. Output a Markdown architecture brief with risks and open questions.
```

### Prompt 1: Monorepo Foundation

```text
You are a senior full-stack engineer. Set up the Peregrine monorepo foundation using npm workspaces and Turborepo. Create packages for the Next.js web app, shared database layer, and shared types. Add scripts for dev, build, lint, typecheck, test, e2e, database migration, seed, and Linear import. Add Docker Compose for local PostgreSQL. Keep the setup minimal, conventional, and production-oriented. After changes, run install or validation commands that are reasonable in this environment and summarize the result.
```

### Prompt 2: Shared Types Package

```text
You are responsible for the shared domain contract in Peregrine. Implement a `packages/types` package with Zod schemas and inferred TypeScript types for users, workspaces, teams, members, statuses, labels, projects, issues, relations, comments, cycles, saved filters, display preferences, and issue filters. Include enums for roles, issue priorities, workflow status types, project statuses, and relation types. Ensure the schemas are reusable from both the web app and database scripts.
```

### Prompt 3: Database Schema and Migrations

```text
You are the database architect for Peregrine. Implement the PostgreSQL schema using Drizzle ORM. Use an isolated `peregrine` schema namespace. Add tables for users, sessions, workspaces, workspace members, teams, team members, statuses, labels, projects, issues, issue relations, comments, cycles, cycle issues, saved filters, and display preferences. Add constraints for unique emails, workspace slugs, team identifiers per workspace, status positions per team, issue identifiers per team, and saved filter uniqueness. Add generated tsvector columns and GIN indexes for issue and project search. Generate migrations and verify they apply locally.
```

### Prompt 4: Seed Data and Defaults

```text
You are implementing local demo data for Peregrine. Create default workflow statuses and labels used for new workspaces and teams. Add a seed script that creates demo users, a workspace, teams, team memberships, statuses, labels, projects, issues, relations, comments, cycles, cycle memberships, saved filters, and display preferences. The seeded data should support login and Playwright smoke tests. Make the seed script repeat-safe where practical and document the seed credentials.
```

### Prompt 5: Manual Authentication

```text
You are implementing Peregrine MVP authentication. Build email/password signup, login, and logout using server actions. Hash passwords with per-password salts using Node crypto scrypt. Store only hashed session tokens in PostgreSQL. Set an HttpOnly cookie named for the app, use secure cookies in production, and expire sessions after 30 days. On signup, create a workspace, default Engineering team, team membership, workspace membership, default statuses, default labels, and starter cycle. Protect workspace routes with a `requireUser` helper.
```

### Prompt 6: Workspace Data Loading

```text
You are implementing the Peregrine workspace data loader. Create a server-side loader that receives workspace slug and user ID, verifies workspace membership, loads all workspace data needed by the client store, serializes dates, and returns the shared `WorkspaceSeed` shape. Load related data efficiently using batched queries. Redirect unauthorized users to login or their first available workspace. Include an empty workspace fallback.
```

### Prompt 7: Client Store and Optimistic Mutations

```text
You are implementing Peregrine's client workspace state. Build a Zustand store that hydrates from server-loaded workspace data and stores current user ID, selected issue, command menu state, sidebar state, and active filters. Add optimistic methods for issue create/update/delete, bulk issue operations, comments, saved filters, teams, members, statuses, labels, projects, cycles, cycle membership, relations, and display preferences. Each optimistic method must call the matching server action and reconcile successful server responses where needed.
```

### Prompt 8: Workspace Shell

```text
You are building the Peregrine authenticated workspace shell. Implement a three-panel layout with collapsible sidebar, topbar, route content area, issue detail panel, and command palette. The sidebar should include workspace identity, search trigger, My Tasks, Tasks, Board, Cycles, Projects, Settings, teams, projects, and logout. The topbar should show the route title, active team, theme toggle, display preferences, and create task dialog. Add keyboard shortcuts for Cmd/Ctrl+K, Escape, and `c` to create a task when the user is not typing.
```

### Prompt 9: Issue List and Filtering

```text
You are implementing the Peregrine task list experience. Build a team-scoped and personal issue list with search query, status filters, assignee filters, label filters, URL-backed filter parsing and serialization, grouping by status/assignee/project/none, ordering by priority/due date/created date, saved filter action, visible property preferences, bulk selection, bulk status update, bulk assignee update, bulk project update, and bulk delete. Include empty states and keep the UI dense, clear, and keyboard-friendly.
```

### Prompt 10: Issue Detail Panel

```text
You are implementing Peregrine's issue detail panel. The panel should show selected issue metadata and allow editing status, priority, assignee, project, due date, parent task, description, comments, sub-tasks, and relations. Use a lightweight rich text editor for description. Support relation types blocks, blocked_by, duplicate, and related. Enforce one-level sub-tasks in server actions. Make sure Escape closes the selected issue through the workspace shell.
```

### Prompt 11: Server Actions for Work Management

```text
You are implementing Peregrine's server-side mutation layer. Add server actions for create issue, create issue with sub-task, update issue, delete issue, add/delete comment, save filter, create/update team, invite/add team member, create/update/delete status, create/update/delete label, create/update/delete project, create/update/delete cycle, add/remove issue to cycle, create/delete issue relation, bulk update issues, bulk delete issues, and update display preferences. Use transactions for multi-table changes and revalidate workspace paths after mutations.
```

### Prompt 12: Kanban Board

```text
You are implementing Peregrine's Kanban board. Build a board grouped by team workflow statuses sorted by position, excluding cancelled statuses from the primary board. Use a proven drag-and-drop library to move cards between columns. Each card should show priority, title, identifier, and assignee. Clicking a card opens the issue detail panel. Dragging a card should update status optimistically and persist through the store/server action.
```

### Prompt 13: Projects

```text
You are implementing Peregrine project tracking. Build a project overview for a team with project create, edit, archive/cancel, and delete flows. Each project should show name, description, status, lead, target date, progress percentage, linked issue count, and a small list of linked tasks. Compute progress from linked issues whose workflow status type is completed. Deleting a project must unlink issues rather than delete them.
```

### Prompt 14: Cycles

```text
You are implementing Peregrine cycle planning. Build a cycle view for a team with cycle selector, create/edit/delete cycle dialogs, date range display, count of tasks in cycle, list of included tasks, list of outside-cycle tasks, add-to-cycle action, and remove-from-cycle action. Deleting a cycle should remove cycle membership only. Adding a task to a cycle should be idempotent.
```

### Prompt 15: Settings

```text
You are implementing Peregrine settings and administration. Build a settings page with workspace readout, workspace members, teams, team editor, team archive/restore, member invite/add form, workflow status editor, label editor, and color swatches. Creating a team should create default statuses and labels. Deleting a status should fail when issues use it. Deleting a label should remove it from affected issues.
```

### Prompt 16: Command Palette and Search API

```text
You are implementing Peregrine fast navigation. Build a command palette opened with Cmd/Ctrl+K using a command menu library. It should search tasks, projects, and teams from local workspace state and provide quick navigation actions. Also implement an authenticated `/api/search` route backed by PostgreSQL full-text search over issue and project search vectors. Scope search results to workspaces where the current user is a member and rank results by relevance.
```

### Prompt 17: Linear Import

```text
You are implementing a one-time Linear import for Peregrine. Create a script that reads `LINEAR_API_KEY`, calls the Linear GraphQL API, imports organization, viewer, teams, workflow states, labels, projects, issues, comments, users, assignees, and creators. Store Linear IDs for repeat-safe imports. Match users by Linear ID first and email second. Map Linear priority, state type, and project status into Peregrine enums. Keep GraphQL queries small and handle missing optional fields safely. Add tests for mapping helpers.
```

### Prompt 18: Testing and Quality Gates

```text
You are responsible for Peregrine verification. Add unit tests for domain helpers including filter parsing, filter serialization, priority ordering, project progress, and next issue identifier. Add tests for Linear mapping helpers. Add Playwright smoke tests for manual login, task workspace render, board render, project render, and command palette. Run typecheck, lint, unit tests, production build, and e2e tests. Fix failures without broad unrelated refactors.
```

### Prompt 19: Deployment Documentation

```text
You are preparing Peregrine for internal deployment. Write deployment notes covering required environment variables, local setup, database migration, seed data, Linear import, production migration checklist, Vercel deployment assumptions, and smoke checks. Include the local seed login. Keep the document practical and executable.
```

### Prompt 20: AI Enhancement Phase

```text
You are designing the next AI-assisted features for Peregrine after MVP. Propose a scoped implementation plan for AI task summarization, AI duplicate detection, AI sprint planning suggestions, and AI PRD-to-task generation. Include data privacy considerations, prompt boundaries, cost controls, model abstraction, audit logging, and rollout flags. Do not implement yet; produce a technical design document and backlog.
```

## 16. Suggested Execution Strategy With AI Tools

Recommended workflow:

1. Use an AI assistant to generate or refine the PRD.
2. Use a solution architect prompt to convert the PRD into architecture and phases.
3. Use one implementation prompt per phase.
4. Keep each agent task bounded to a package or feature area.
5. Run automated checks after each phase.
6. Ask an AI reviewer for bug-focused review before merging.
7. Record implementation learnings and convert them into future prompts.

Practical prompt pattern:

```text
You are working in the Peregrine repository. First inspect the existing files relevant to this task. Follow existing code style. Make narrowly scoped changes. Do not rewrite unrelated files. After implementation, run the smallest relevant verification command. Summarize changed files, behavior, and verification result.
```

## 17. Video Demo Script for YouTube

Target length: 5-10 minutes  
Tone: practical, founder/developer story, educational  
Audience: developers, indie builders, engineering leads, and people interested in AI-assisted software development  
Video title ideas:

- "I Built My Own Linear Alternative with AI: Peregrine"
- "Replacing Paid Project Management with a Custom AI-Built Tool"
- "How I Used AI to Turn a PRD into a Full-Stack Project Management App"

### 17.1 Hook: 0:00-0:30

Visuals:

- Quick cuts of Peregrine: task list, board drag-and-drop, project progress, settings, command palette.
- Show app name: Peregrine.

Script:

> My team needed a project management tool. We wanted tasks, boards, projects, cycles, search, and something that felt fast. The obvious answer was to pay for another pro subscription. But I kept thinking: what if we build the exact version we need instead?
>
> So I built Peregrine, a Linear-inspired project management app named after the fastest bird. In this video, I will show you what it does, why I built it, and how I used AI tools to go from PRD, to implementation plan, to working product.

### 17.2 Problem Setup: 0:30-1:20

Visuals:

- Show a simple cost comparison slide: "More seats = more cost".
- Show blurred or generic project tool screenshots, then transition to Peregrine.

Script:

> Project management tools are great, but the pricing adds up quickly. For a small team, you might not need every enterprise feature. You need the daily workflow: create tasks, assign them, move work across statuses, plan a cycle, track projects, and search quickly.
>
> We also wanted ownership. If the team needs a custom workflow, we can build it. If we want to import our data, we control the database. If we want AI features later, we can add them directly into the product instead of waiting for a vendor roadmap.

### 17.3 Introduce Peregrine: 1:20-2:00

Visuals:

- Show login page.
- Login with demo credentials.
- Land on workspace issue list.

Script:

> This is Peregrine. It is a full-stack Next.js app backed by PostgreSQL. The MVP has manual email and password login, workspace routing, team workflows, task management, projects, cycles, settings, search, and even a one-time Linear import.
>
> The goal was not to copy every feature from a commercial product. The goal was to build the core 80 percent that my team actually uses.

### 17.4 Demo Part 1: Task Workflow: 2:00-3:20

Visuals:

- Open create task dialog.
- Create a task with status, priority, assignee, labels, project, due date.
- Select task in list.
- Show detail panel.
- Add comment.
- Add sub-task or relation.

Script:

> The main workflow starts with tasks. I can create a task from the topbar, choose the status, priority, assignee, project, labels, and due date. Peregrine generates stable team identifiers like ENG-42, so the task has a reference people can use in chat or commits.
>
> On the right, there is a detail panel. This is where I can update metadata, write a description, add comments, create sub-tasks, and link related work. I wanted this panel always nearby because switching pages just to edit a task slows everything down.

### 17.5 Demo Part 2: Filters, Bulk Actions, and My Tasks: 3:20-4:10

Visuals:

- Use filters dropdown.
- Search inside list.
- Select multiple tasks.
- Bulk change status or assignee.
- Open My Tasks.

Script:

> The list view supports filters for status, assignee, labels, and text search. Filters are stored in the URL, so you can share a view with someone else. There are also display preferences like grouping and ordering.
>
> For cleanup work, I added bulk actions. Select a few tasks, change the status, assign them to someone, move them into a project, or delete them. And when I just need my own work, there is a My Tasks view.

### 17.6 Demo Part 3: Board, Cycles, Projects: 4:10-5:30

Visuals:

- Navigate to Board.
- Drag a card between columns.
- Navigate to Cycles.
- Add/remove a task from a cycle.
- Navigate to Projects.
- Show project progress.

Script:

> If the team wants a board, Peregrine has a Kanban view. Columns come from the team's workflow statuses, and dragging a card updates the task status.
>
> For planning, there are cycles. A cycle has a date range and a set of tasks. You can add tasks into the cycle or remove them without changing the task itself.
>
> Projects are higher-level initiatives. Each project has a lead, target date, status, linked tasks, and progress calculated from completed tasks. This gives the team a quick view of how an initiative is moving.

### 17.7 Demo Part 4: Settings and Team Customization: 5:30-6:20

Visuals:

- Open Settings.
- Show workspace members.
- Create or edit team.
- Add member.
- Add status and label.

Script:

> In settings, the team can manage the workspace without changing code. You can create teams, invite or add members, archive teams, define workflow statuses, and create labels.
>
> This matters because every team eventually has its own language for work. Peregrine lets the workflow fit the team instead of forcing the team to fit the tool.

### 17.8 Demo Part 5: Search, Command Palette, and Linear Import: 6:20-7:20

Visuals:

- Open command palette with Cmd/Ctrl + K.
- Search a task.
- Navigate to board or project.
- Show terminal command for Linear import, not necessarily running live.

Script:

> The command palette is the speed layer. Cmd or Ctrl K opens search across tasks, projects, teams, and actions. I can jump to a task or open the board without hunting through the UI.
>
> There is also a PostgreSQL-backed search API using full-text search indexes. And for migration, I built a one-time Linear import. It imports teams, statuses, labels, projects, issues, comments, and users, and it stores Linear IDs so the import can be safely rerun.

### 17.9 AI Workflow Explanation: 7:20-8:40

Visuals:

- Show the generated PRD Markdown document.
- Show implementation plan sections.
- Show AI prompt collection.
- Show code editor with repo structure.

Script:

> The most interesting part is how I built it. I did not start by asking AI to randomly generate pages. I started with a PRD.
>
> First, I described the problem: my team needs a fast project tool, but we do not want another pro subscription. Then I used AI to turn that into product requirements: users, workflows, features, non-goals, success metrics, and acceptance criteria.
>
> After that, I asked for an implementation plan. The plan broke the work into phases: monorepo setup, database schema, auth, workspace shell, issue management, board, projects, cycles, settings, search, Linear import, testing, and deployment.
>
> Then I created a prompt collection. Each prompt is designed for one AI agent task. Instead of saying "build the whole app", the prompts say things like "implement the database schema", "build the issue detail panel", or "add the Linear import". That makes the AI output much easier to review and integrate.

### 17.10 Architecture Walkthrough: 8:40-9:30

Visuals:

- Show simple architecture diagram.
- Show folders: `apps/web`, `packages/database`, `packages/types`.
- Show database schema briefly.

Script:

> Architecturally, Peregrine is a TypeScript monorepo. The web app is Next.js. The database layer is Drizzle with PostgreSQL. Shared Zod schemas and TypeScript types live in a separate package.
>
> Server actions handle mutations, PostgreSQL is the source of truth, and the client store gives the UI optimistic interactions. That means the app feels fast, but the real state still lives in the database.

### 17.11 Wrap-Up: 9:30-10:00

Visuals:

- Return to app dashboard.
- Show final app name.
- Maybe show roadmap list.

Script:

> Peregrine is not meant to be a billion-feature project management suite. It is a focused internal tool: tasks, teams, projects, cycles, search, settings, and migration from Linear.
>
> The bigger lesson is that AI works best when you give it structure. A clear PRD, a phased implementation plan, and focused prompts turn AI from a code generator into a real development partner.
>
> Next, I want to add AI features directly into Peregrine: task summaries, duplicate detection, and maybe PRD-to-task generation. That feels like the fun part of owning the tool: the roadmap is ours.

## 18. Suggested Demo Checklist

Before recording:

- Start PostgreSQL.
- Run migrations.
- Seed demo data.
- Start the web app.
- Login with demo user.
- Prepare one new demo task title.
- Prepare one filter demo.
- Prepare one board drag demo.
- Prepare one project card demo.
- Prepare command palette search text.
- Keep terminal ready to show `npm run linear:import` without exposing API keys.

Suggested demo flow:

1. Login.
2. Show task list.
3. Create a task.
4. Open detail panel.
5. Add comment and sub-task.
6. Filter tasks.
7. Bulk update tasks.
8. Drag task on board.
9. Add task to cycle.
10. Show project progress.
11. Show settings.
12. Open command palette.
13. Show PRD and implementation plan document.

## 19. Roadmap After MVP

Recommended next phases:

- Email verification and password reset.
- Real invite acceptance links.
- OAuth or SSO.
- Stronger role-based authorization in every mutation.
- Pagination and incremental loading for large workspaces.
- Server-backed command palette results.
- Notifications and mentions.
- Realtime updates.
- AI task summaries.
- AI duplicate detection.
- AI sprint planning suggestions.
- PRD-to-task generation.
- Export and backup tooling.

## 20. Final Product Positioning

Peregrine is best positioned as:

> A fast, self-owned project management workspace for teams that want the core Linear-style workflow without another paid subscription, built to be extended with AI-assisted development.

Short version:

> Peregrine is a fast internal project tool for teams that want ownership, speed, and just the workflow they actually use.
