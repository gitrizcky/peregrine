# Workspace templates

When someone registers or creates a workspace they choose a use case: **sixteen use cases (Engineering & Product, Marketing, Content management, Sales & CRM, IT, Support, HR & recruiting, Finance, Operations, PMO, Creative, Community, Professional services, Agency, Personal use, Other)**. `createStarterWorkspace` (`apps/web/src/lib/server/workspaces.ts`) builds the workspace from that template.

## What a template contains

- A **workflow template** (`apps/web/src/lib/workflow/templates.ts`): statuses, labels, custom fields, deliverables and the task checklist. It is applied with `applyTemplateTx`, the same code Settings uses, so new and existing teams behave identically.
- A **workspace template** (`apps/web/src/lib/workspace-templates.ts`): team name and identifier, whether to create "Sprint 1", and example projects with tasks.
- Example tasks carry the label **Example** and example projects start with "Example project — safe to delete." People can find and remove them. Registration and `/workspaces/new` pass `includeExamples: true`; other callers get none.

Calling `createStarterWorkspace` with no template id creates the Software structure, as registration always did.

## Adding a template

1. Add a `WorkflowTemplate` entry (keep status `type` to backlog/started/completed/cancelled so Reports and Timeline keep working). Omit `requiredFrom` unless you want a gate warning.
2. Add a `WorkspaceTemplate` entry with a unique `id` and a unique 2–5 letter team identifier. Its example tasks may only use status keys and label names defined by the workflow template.
3. Add the id to `WorkspaceTemplateId`. The picker, registration validation and `/workspaces/new` read from `workspaceTemplates`.
4. Run `npm test`. `workspace-templates.test.ts` checks every reference. With a disposable database, set `WORKSPACES_TEST_DATABASE_URL` (its name must contain `test` or `e2e`) to run the integration test that builds every template.

No migration is needed: templates only write to existing tables.

## Job roles and job titles

- **Job role** (`workspace_members.job_role`) is one of six engineering roles. It is the only thing that grants estimation rights (`canManageEstimation`, `canReceivePoints`). The job-role dropdown and all story-point controls are hidden on teams that do not use sprint-style work (`lib/estimation-visibility.ts`): a team keeps them if it uses the Engineering & Product or Enterprise workflow, has no recorded template, or has created a sprint.
- **Job title** (`workspace_members.job_title`, migration `0025_member_job_title.sql`) is a free-text label up to 80 characters, such as "Recruiter". Admins set it in Settings → Members, with suggestions per template (`jobTitleSuggestions` in `lib/workspace-templates.ts`). A title never grants permissions, even if it reads "Project Manager".
