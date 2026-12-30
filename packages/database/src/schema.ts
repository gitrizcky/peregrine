import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  bigserial,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import type { JobRole } from "@peregrine/types";
import type { SchedulePlan } from "@peregrine/types/scheduling";
import { decryptEmail, encryptEmail } from "./email-crypto";

export const peregrineSchema = pgSchema("peregrine");

/**
 * An email address stored encrypted: written encrypted and read back decrypted by every query, so call sites
 * keep working with plain strings. Its ciphertext is random per write, so NEVER compare or de-duplicate on this
 * column (`eq(users.email, x)` can never match); use the table's `emailHash` column with `emailHash()` instead.
 */
const encryptedEmail = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  toDriver: (value) => encryptEmail(value),
  fromDriver: (value) => decryptEmail(value),
});

export const roleEnum = peregrineSchema.enum("role", ["Admin", "Member"]);
export const statusTypeEnum = peregrineSchema.enum("status_type", [
  "backlog",
  "started",
  "completed",
  "cancelled",
]);
export const priorityEnum = peregrineSchema.enum("issue_priority", [
  "Urgent",
  "High",
  "Medium",
  "Low",
  "No Priority",
]);
export const projectStatusEnum = peregrineSchema.enum("project_status", [
  "Planned",
  "In Progress",
  "Completed",
  "Cancelled",
]);
export const relationTypeEnum = peregrineSchema.enum("relation_type", [
  "blocks",
  "blocked_by",
  "duplicate",
  "related",
]);
export const attachmentTypeEnum = peregrineSchema.enum("attachment_type", [
  "file",
  "onedrive",
]);

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const users = peregrineSchema.table("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: encryptedEmail("email").notNull(),
  // Keyed hash of the normalized email: the lookup key and the uniqueness guarantee. Nullable only until the
  // one-time backfill (npm run db:encrypt-emails) has run on an existing database.
  emailHash: text("email_hash").unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  linearId: text("linear_id").unique(),
  timezone: text("timezone").notNull().default("UTC"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  tourCompletedAt: timestamp("tour_completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailVerifications = peregrineSchema.table("email_verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({ userIdx: index("email_verifications_user_id_idx").on(table.userId) }));

export const passwordResets = peregrineSchema.table("password_resets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({ userIdx: index("password_resets_user_id_idx").on(table.userId) }));

export const teamInvitations = peregrineSchema.table("team_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  invitedBy: uuid("invited_by").notNull().references(() => users.id, { onDelete: "cascade" }),
  email: encryptedEmail("email").notNull(),
  emailHash: text("email_hash"),
  name: text("name").notNull(),
  role: roleEnum("role").notNull().default("Member"),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({ emailHashIdx: index("team_invitations_email_hash_idx").on(table.emailHash) }));

export const sessions = peregrineSchema.table("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userIdx: index("sessions_user_id_idx").on(table.userId),
}));

/**
 * A third-party identity (Google) linked to a user. Login still uses `sessions`; this only records which
 * provider account may sign in as which user. No provider tokens are stored.
 */
export const oauthAccounts = peregrineSchema.table("oauth_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerAccountId: text("provider_account_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  providerAccountUnique: unique("oauth_accounts_provider_account_unique").on(table.provider, table.providerAccountId),
  userIdx: index("oauth_accounts_user_id_idx").on(table.userId),
}));

/**
 * Owns the subscription. One plan covers every workspace in the account: the plan's member limit counts unique
 * people across them, and workspaces beyond its workspace quota are read-only (apps/web/src/lib/server/billing-access.ts).
 * An owner normally has one account; accounts split off at migration 0027 keep their separately paid time.
 */
export const billingAccounts = peregrineSchema.table("billing_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("billing_accounts_owner_idx").on(table.ownerId)]);

export const workspaces = peregrineSchema.table("workspaces", {
  classificationActivatedAt: timestamp("classification_activated_at", { withTimezone: true }),
  billingAccountId: uuid("billing_account_id").notNull().references(() => billingAccounts.id),
  /** Owner's choice of which workspaces stay editable when over quota: ranked ones first (1 = highest), then oldest. */
  billingRank: integer("billing_rank"),
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  reportingTimezone: text("reporting_timezone").notNull().default("Asia/Jakarta"),
  trackingStartedAt: timestamp("tracking_started_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("workspaces_billing_account_idx").on(table.billingAccountId)]);

export const workspaceMembers = peregrineSchema.table(
  "workspace_members",
  {
    jobRole: text("job_role").$type<JobRole>(),
    // Free-text label (e.g. "Recruiter"); never grants permissions. Permissions come from jobRole.
    jobTitle: text("job_title"),
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
    userId: uuid("user_id").notNull().references(() => users.id),
    role: roleEnum("role").notNull().default("Member"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.workspaceId, table.userId] }),
    jobTitleValid: check("workspace_member_job_title", sql`${table.jobTitle} IS NULL OR char_length(${table.jobTitle}) BETWEEN 1 AND 80`),
    jobRoleValid: check("workspace_member_job_role", sql`${table.jobRole} IS NULL OR ${table.jobRole} IN ('Project Manager','Solution Architect','Tech Lead','QA Lead','Developer','QA')`),
  }),
);

export const teams = peregrineSchema.table(
  "teams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
    name: text("name").notNull(),
    identifier: text("identifier").notNull(),
    linearId: text("linear_id").unique(),
    nextIssueNumber: integer("next_issue_number").notNull().default(1),
    archived: boolean("archived").notNull().default(false),
    workflowTemplate: text("workflow_template"),
    taskChecklistTemplate: jsonb("task_checklist_template").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    identifierPerWorkspace: unique().on(table.workspaceId, table.identifier),
  }),
);

export const teamMembers = peregrineSchema.table(
  "team_members",
  {
    defaultSprintCapacity: integer("default_sprint_capacity"),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id),
    role: roleEnum("role").notNull().default("Member"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.teamId, table.userId] }),
    teamIdx: index("team_members_team_id_idx").on(table.teamId),
    capacityNonnegative: check("member_capacity_nonnegative", sql`${table.defaultSprintCapacity} IS NULL OR ${table.defaultSprintCapacity} >= 0`),
  }),
);

export const statuses = peregrineSchema.table(
  "statuses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    workflowScope: text("workflow_scope").$type<"delivery" | "epic">().notNull().default("delivery"),
    name: text("name").notNull(),
    color: text("color").notNull(),
    linearId: text("linear_id").unique(),
    type: statusTypeEnum("type").notNull(),
    position: integer("position").notNull(),
  },
  (table) => ({
    scopeValid: check("workflow_scope_valid", sql`${table.workflowScope} IN ('delivery','epic')`),
    teamPosition: unique().on(table.teamId, table.position),
    teamIdx: index("statuses_team_id_idx").on(table.teamId),
  }),
);

export const labels = peregrineSchema.table("labels", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color").notNull(),
  linearId: text("linear_id").unique(),
}, (table) => ({
  teamIdx: index("labels_team_id_idx").on(table.teamId),
}));

export const projects = peregrineSchema.table("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`setweight(to_tsvector('english', coalesce("name", '')), 'A') || setweight(to_tsvector('english', coalesce("description", '')), 'B')`,
  ),
  linearId: text("linear_id").unique(),
  status: projectStatusEnum("status").notNull().default("Planned"),
  leadId: uuid("lead_id").notNull().references(() => users.id),
  scheduleRevision: integer("schedule_revision").notNull().default(0),
  scheduleCalendar: jsonb("schedule_calendar").$type<{ holidays: string[] }>(),
  targetDate: date("target_date"),
  plannedStart: date("planned_start"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  searchVectorIdx: index("projects_search_vector_idx").using("gin", table.searchVector),
  teamIdx: index("projects_team_id_idx").on(table.teamId),
}));

export const issues = peregrineSchema.table(
  "issues",
  {
    workType: text("work_type").$type<"epic" | "story" | "task" | "bug" | "subtask">(),
    wbsParentId: uuid("wbs_parent_id").references((): AnyPgColumn => issues.id),
    storyPoints: integer("story_points"),
    storyPointAllocations: jsonb("story_point_allocations").$type<Record<string, number>>().notNull().default({}),
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id),
    identifier: text("identifier").notNull(),
    linearId: text("linear_id").unique(),
    sequenceNumber: integer("sequence_number").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce("identifier", '')), 'A') || setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', regexp_replace(regexp_replace(coalesce("description", ''), '</?(p|br|h[1-3]|strong|em|s|u|code|pre|blockquote|ul|ol|li|hr|a|table|thead|tbody|colgroup|col|tr|th|td|label|input|span|div)([[:space:]/][^>]*)?>', ' ', 'gi'), '&[a-z#0-9]+;', ' ', 'gi')), 'B')`,
    ),
    statusId: uuid("status_id").notNull().references(() => statuses.id),
    priority: priorityEnum("priority").notNull().default("No Priority"),
    assigneeId: uuid("assignee_id").references(() => users.id),
    assigneeIds: jsonb("assignee_ids").$type<string[]>().notNull().default([]),
    parentId: uuid("parent_id").references((): AnyPgColumn => issues.id),
    dueDate: date("due_date"),
    plannedStart: date("planned_start"),
    labelIds: jsonb("label_ids").$type<string[]>().notNull().default([]),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    identifierUnique: unique().on(table.teamId, table.identifier),
    parentIdx: index("issues_parent_idx").on(table.parentId),
    wbsParentIdx: index("issues_wbs_parent_idx").on(table.wbsParentId),
    workTypeValid: check("work_type_valid", sql`${table.workType} IS NULL OR ${table.workType} IN ('epic','story','task','bug','subtask')`),
    pointsNonnegative: check("task_points_nonnegative", sql`${table.storyPoints} IS NULL OR ${table.storyPoints} >= 0`),
    parentEstimates: check("parent_task_estimates", sql`CASE WHEN ${table.workType} IS NULL THEN ${table.parentId} IS NULL OR (${table.storyPoints} IS NULL AND ${table.storyPointAllocations} = '{}'::jsonb) ELSE ${table.workType} IN ('story','task','bug') OR (${table.storyPoints} IS NULL AND ${table.storyPointAllocations} = '{}'::jsonb) END`),
    validAllocations: check("valid_task_point_allocations", sql`peregrine.valid_point_allocations(${table.storyPoints}, ${table.storyPointAllocations})`),
    teamStatus: index("issues_team_status_idx").on(table.teamId, table.statusId),
    search: index("issues_search_idx").on(table.title),
    searchVectorIdx: index("issues_search_vector_idx").using("gin", table.searchVector),
  }),
);

export const clickupImportTasks = peregrineSchema.table("clickup_import_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  externalId: text("external_id").notNull(),
  issueId: uuid("issue_id").references(() => issues.id, { onDelete: "set null" }),
  sourceUrl: text("source_url"),
  importedBy: uuid("imported_by").notNull().references(() => users.id),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({ sourceUnique: unique().on(table.teamId, table.externalId) }));

/**
 * One row per imported Trello card per destination team. `externalId` is the Trello card ID. The row outlives its task
 * (`issueId` becomes null), so a deleted task is never recreated by a later import of the same board.
 */
export const trelloImportTasks = peregrineSchema.table("trello_import_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  boardId: text("board_id").notNull(),
  externalId: text("external_id").notNull(),
  issueId: uuid("issue_id").references(() => issues.id, { onDelete: "set null" }),
  sourceUrl: text("source_url"),
  importedBy: uuid("imported_by").notNull().references(() => users.id),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({ sourceUnique: unique().on(table.teamId, table.externalId) }));

export const checklistItems = peregrineSchema.table("checklist_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  checked: boolean("checked").notNull().default(false),
  // Display order within a task; checking an item must never move it.
  position: integer("position").notNull().default(0),
}, (table) => ({ issueIdx: index("checklist_items_issue_id_idx").on(table.issueId) }));

export const issueRelations = peregrineSchema.table("issue_relations", {
  id: uuid("id").primaryKey().defaultRandom(),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  relatedIssueId: uuid("related_issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  type: relationTypeEnum("type").notNull(),
}, (table) => ({
  issueIdx: index("issue_relations_issue_id_idx").on(table.issueId),
  relatedIssueIdx: index("issue_relations_related_issue_id_idx").on(table.relatedIssueId),
}));

export const comments = peregrineSchema.table("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  linearId: text("linear_id").unique(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  issueIdx: index("comments_issue_id_idx").on(table.issueId),
}));

export const cycles = peregrineSchema.table("cycles", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startsAt: date("starts_at").notNull(),
  endsAt: date("ends_at").notNull(),
}, (table) => ({
  teamIdx: index("cycles_team_id_idx").on(table.teamId),
}));

export const cycleIssues = peregrineSchema.table(
  "cycle_issues",
  {
    cycleId: uuid("cycle_id").notNull().references(() => cycles.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.cycleId, table.issueId] }),
  }),
);

export const sprintCapacities = peregrineSchema.table("sprint_capacities", {
  cycleId: uuid("cycle_id").notNull().references(() => cycles.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  capacity: integer("capacity"),
}, (table) => [
  primaryKey({ columns: [table.cycleId, table.userId] }),
  check("sprint_capacity_nonnegative", sql`${table.capacity} IS NULL OR ${table.capacity} >= 0`),
]);

export const savedFilters = peregrineSchema.table(
  "saved_filters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    filterJson: jsonb("filter_json").$type<Record<string, string[]>>().notNull(),
  },
  (table) => ({
    userTeamNameUnique: unique().on(table.userId, table.teamId, table.name),
  }),
);

export const displayPreferences = peregrineSchema.table(
  "display_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    view: text("view").notNull().default("list"),
    grouping: text("grouping").notNull().default("status"),
    ordering: text("ordering").notNull().default("priority"),
    visibleProperties: jsonb("visible_properties")
      .$type<string[]>()
      .notNull()
      .default(["status", "labels", "assignee", "dueDate", "comments"]),
  },
  (table) => ({
    userTeamUnique: unique().on(table.userId, table.teamId),
  }),
);

export const attachments = peregrineSchema.table("attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  type: attachmentTypeEnum("type").notNull().default("file"),
  name: text("name").notNull(),
  url: text("url").notNull(),
  size: integer("size"),
  mimeType: text("mime_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  issueIdx: index("attachments_issue_id_idx").on(table.issueId),
}));

export const teamFields = peregrineSchema.table("team_fields", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: text("type").$type<"text" | "select" | "date">().notNull(),
  options: jsonb("options").$type<string[]>().notNull().default([]),
  position: integer("position").notNull(),
  requiredFromStatusId: uuid("required_from_status_id").references(() => statuses.id, { onDelete: "set null" }),
}, (table) => [
  index("team_fields_team_id_idx").on(table.teamId),
  check("team_field_type_valid", sql`${table.type} IN ('text','select','date')`),
]);

export const issueFieldValues = peregrineSchema.table("issue_field_values", {
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  fieldId: uuid("field_id").notNull().references(() => teamFields.id, { onDelete: "cascade" }),
  value: text("value").notNull(),
}, (table) => [primaryKey({ columns: [table.issueId, table.fieldId] })]);

export const teamDeliverables = peregrineSchema.table("team_deliverables", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  position: integer("position").notNull(),
  readyFromStatusId: uuid("ready_from_status_id").references(() => statuses.id, { onDelete: "set null" }),
  signedFromStatusId: uuid("signed_from_status_id").references(() => statuses.id, { onDelete: "set null" }),
  condition: jsonb("condition").$type<{ fieldId: string; in: string[] }>(),
}, (table) => [index("team_deliverables_team_id_idx").on(table.teamId)]);

export const issueDeliverables = peregrineSchema.table("issue_deliverables", {
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  deliverableId: uuid("deliverable_id").notNull().references(() => teamDeliverables.id, { onDelete: "cascade" }),
  state: text("state").$type<"missing" | "in_progress" | "ready" | "signed">().notNull().default("missing"),
  attachmentId: uuid("attachment_id").references(() => attachments.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.issueId, table.deliverableId] }),
  check("issue_deliverable_state_valid", sql`${table.state} IN ('missing','in_progress','ready','signed')`),
]);

// Immutable snapshots deliberately retain entity identifiers after deletion.
export const reportingEvents = peregrineSchema.table("reporting_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  entityId: uuid("entity_id").notNull(),
  entityType: text("entity_type").notNull(),
  kind: text("kind").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  data: jsonb("data").notNull().$type<Record<string, unknown>>(),
}, (table) => ({
  workspaceTime: index("reporting_workspace_time_idx").on(table.workspaceId, table.occurredAt),
  entityTime: index("reporting_entity_time_idx").on(table.entityId, table.occurredAt, table.id),
}));

// Mobile clients use independent sessions; browser cookies remain unchanged.
export const mobileSessions = peregrineSchema.table("mobile_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const mobileDevices = peregrineSchema.table("mobile_devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull().references(() => mobileSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  enabled: boolean("enabled").notNull().default(true),
});
export const notificationPreferences = peregrineSchema.table("notification_preferences", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  assignments: boolean("assignments").notNull().default(true),
  mentions: boolean("mentions").notNull().default(true),
});
export const commentMentions = peregrineSchema.table("comment_mentions", {
  commentId: uuid("comment_id").notNull().references(() => comments.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => ({ pk: primaryKey({ columns: [t.commentId, t.userId] }) }));
export const notificationOutbox = peregrineSchema.table("notification_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventKey: text("event_key").notNull().unique(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["assignment", "mention"] }).notNull(),
  state: text("state").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastError: text("last_error"),
}, (t) => ({ pendingIdx: index("notification_outbox_pending_idx").on(t.state, t.availableAt) }));
export const userNotifications = peregrineSchema.table("user_notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["assignment", "mention", "status_change"] }).notNull(),
  /** Comment excerpt for mentions, new status name for status changes. */
  detail: text("detail"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index("user_notifications_user_created_idx").on(t.userId, t.createdAt),
  issueIdx: index("user_notifications_issue_idx").on(t.issueId),
}));
/** Browser Web Push subscriptions (one row per browser/device); the endpoint is unique to a browser profile. */
export const pushSubscriptions = peregrineSchema.table("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ userIdx: index("push_subscriptions_user_idx").on(t.userId) }));
export const pushDeliveries = peregrineSchema.table("push_deliveries", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull().references(() => notificationOutbox.id, { onDelete: "cascade" }),
  deviceId: uuid("device_id").notNull().references(() => mobileDevices.id, { onDelete: "cascade" }),
  ticketId: text("ticket_id"),
  state: text("state").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ eventDevice: unique().on(t.eventId, t.deviceId) }));
export const apiIdempotency = peregrineSchema.table("api_idempotency", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  requestHash: text("request_hash").notNull(),
  response: jsonb("response").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ pk: primaryKey({ columns: [t.userId, t.key] }) }));
export const loginLimits = peregrineSchema.table("login_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  resetsAt: timestamp("resets_at", { withTimezone: true }).notNull(),
});

export const taskSchedules = peregrineSchema.table('task_schedules', {
  issueId: uuid('issue_id').primaryKey().references(() => issues.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(), durationMinutes: integer('duration_minutes').notNull(),
  mode: text('mode').$type<'auto' | 'manual'>().notNull(),
  manualStart: text('manual_start'), manualFinish: text('manual_finish'),
}, table => [
  unique('task_schedules_project_issue_unique').on(table.projectId, table.issueId),
  index('task_schedules_project_idx').on(table.projectId),
  check('schedule_duration_valid', sql`${table.durationMinutes} BETWEEN 0 AND 1752000`),
  check('schedule_mode_valid', sql`${table.mode} IN ('auto','manual')`),
]);
export const scheduleDependencies = peregrineSchema.table('schedule_dependencies', {
  projectId: uuid('project_id').notNull(), successorId: uuid('successor_id').notNull(), predecessorId: uuid('predecessor_id').notNull(),
  type: text('type').$type<'FS'|'SS'|'FF'|'SF'>().notNull(), lagMinutes: integer('lag_minutes').notNull(),
}, table => [
  primaryKey({columns:[table.projectId,table.successorId,table.predecessorId]}),
  foreignKey({columns:[table.projectId,table.successorId], foreignColumns:[taskSchedules.projectId,taskSchedules.issueId]}).onDelete('cascade'),
  foreignKey({columns:[table.projectId,table.predecessorId], foreignColumns:[taskSchedules.projectId,taskSchedules.issueId]}).onDelete('cascade'),
  check('schedule_link_valid', sql`${table.type} IN ('FS','SS','FF','SF') AND ${table.successorId} <> ${table.predecessorId}`),
  check('schedule_lag_valid', sql`${table.lagMinutes} BETWEEN -1752000 AND 1752000`),
]);
export const scheduleDrafts = peregrineSchema.table('schedule_drafts', {
  projectId: uuid('project_id').notNull().references(() => projects.id, {onDelete:'cascade'}),
  userId: uuid('user_id').notNull().references(() => users.id, {onDelete:'cascade'}),
  baseRevision: integer('base_revision').notNull(), draftRevision: integer('draft_revision').notNull().default(1),
  plan: jsonb('plan').$type<SchedulePlan>().notNull(), updatedAt: timestamp('updated_at', {withTimezone:true}).notNull().defaultNow(),
}, table => [primaryKey({columns:[table.projectId,table.userId]})]);

export const classificationMigrations = peregrineSchema.table("classification_migrations", {
  workspaceId: uuid("workspace_id").primaryKey().references(() => workspaces.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").notNull(),
  previewHash: text("preview_hash").notNull(),
  audit: jsonb("audit").notNull().$type<unknown>(),
  appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Paid-plan orders. Amounts are whole Rupiah. `paymentProvider` is "manual" (bank transfer/QRIS confirmed by hand)
 * until a gateway such as Midtrans Snap is connected; `paymentReference` then holds the gateway's transaction id.
 */
export const orderStatusEnum = peregrineSchema.enum("order_status", ["pending", "paid", "cancelled", "expired", "refunded"]);
/**
 * Discount codes for checkout, created with scripts/sql/vouchers.sql. Uses are counted from orders
 * (apps/web/src/lib/server/vouchers.ts). Codes are stored in capitals.
 */
export const vouchers = peregrineSchema.table("vouchers", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  /** Private note on what the voucher is for. */
  note: text("note"),
  percentOff: integer("percent_off"),
  amountOff: integer("amount_off"),
  /** Plan ids and billing periods the voucher is valid for; null means all. */
  plans: text("plans").array(),
  billingPeriods: text("billing_periods").array(),
  /** Orders that may use it in total (once per billing account); null means unlimited. */
  maxUses: integer("max_uses"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("vouchers_code_format", sql`${table.code} ~ '^[A-Z0-9-]{3,32}$'`),
  check("vouchers_one_discount", sql`num_nonnulls(${table.percentOff}, ${table.amountOff}) = 1`),
  // 100% is excluded on purpose: a free order has nothing to pay through Midtrans.
  check("vouchers_percent_range", sql`${table.percentOff} BETWEEN 1 AND 99`),
  check("vouchers_amount_positive", sql`${table.amountOff} > 0`),
  check("vouchers_max_uses_positive", sql`${table.maxUses} > 0`),
  check("vouchers_plans_valid", sql`${table.plans} <@ ARRAY['tim','tumbuh','skala','50-plus'] AND cardinality(${table.plans}) > 0`),
  check("vouchers_billing_periods_valid", sql`${table.billingPeriods} <@ ARRAY['bulanan','tahunan'] AND cardinality(${table.billingPeriods}) > 0`),
]);

export const orders = peregrineSchema.table("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderNumber: text("order_number").notNull().unique(),
  billingAccountId: uuid("billing_account_id").notNull().references(() => billingAccounts.id, { onDelete: "cascade" }),
  /** The workspace the order was placed from; history only, since the plan covers the whole billing account. */
  workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "set null" }),
  userId: uuid("user_id").notNull().references(() => users.id),
  plan: text("plan").notNull(),
  billingPeriod: text("billing_period").notNull(),
  /** "period" buys billing time; "upgrade" moves the remaining paid time to a bigger plan (apps/web/src/lib/billing/subscription.ts). */
  kind: text("kind").$type<"period" | "upgrade">().notNull().default("period"),
  memberLimit: integer("member_limit").notNull(),
  /** What the buyer pays, after any voucher. */
  amount: integer("amount").notNull(),
  voucherId: uuid("voucher_id").references(() => vouchers.id),
  /** What the voucher took off; the price before it was amount + discountAmount. */
  discountAmount: integer("discount_amount").notNull().default(0),
  currency: text("currency").notNull().default("IDR"),
  status: orderStatusEnum("status").notNull().default("pending"),
  paymentProvider: text("payment_provider").notNull().default("manual"),
  paymentReference: text("payment_reference"),
  /** Midtrans order_id of the latest Snap attempt (orderNumber-attempt); Midtrans allows each id only once. */
  gatewayOrderId: text("gateway_order_id").unique(),
  paymentAttempts: integer("payment_attempts").notNull().default(0),
  snapToken: text("snap_token"),
  snapTokenExpiresAt: timestamp("snap_token_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  refundedAt: timestamp("refunded_at", { withTimezone: true }),
}, (table) => [
  index("orders_workspace_id_idx").on(table.workspaceId),
  index("orders_voucher_id_idx").on(table.voucherId),
  check("orders_amount_positive", sql`${table.amount} > 0`),
  check("orders_discount_valid", sql`${table.discountAmount} >= 0 AND (${table.voucherId} IS NOT NULL OR ${table.discountAmount} = 0)`),
  check("orders_currency_idr", sql`${table.currency} = 'IDR'`),
  check("orders_kind_valid", sql`${table.kind} IN ('period','upgrade')`),
  index("orders_account_paid_idx").on(table.billingAccountId, table.paidAt),
  check("orders_billing_period_valid", sql`${table.billingPeriod} IN ('bulanan','tahunan')`),
]);

/** A second payment received for an order that was already paid; it must be refunded. Listed on /founder. */
export const duplicatePayments = peregrineSchema.table("duplicate_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  gatewayOrderId: text("gateway_order_id").notNull(),
  transactionId: text("transaction_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Set when Midtrans reports the refund, or by hand on /founder. */
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
}, (table) => [index("duplicate_payments_order_id_idx").on(table.orderId)]);

/** What was changed by hand on /founder, by whom and when. Append-only. */
export const founderActions = peregrineSchema.table("founder_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").$type<"order-paid" | "order-refunded" | "voucher-created" | "voucher-stopped" | "voucher-resumed" | "duplicate-resolved">().notNull(),
  /** Order number or voucher code. */
  target: text("target").notNull(),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("founder_actions_created_at_idx").on(table.createdAt)]);

/**
 * People who asked to be told when a planned feature is ready ("Notify me"). Measures demand before anything is built;
 * counted per billing account on /founder.
 */
export const featureInterests = peregrineSchema.table("feature_interests", {
  id: uuid("id").primaryKey().defaultRandom(),
  feature: text("feature").$type<"ai-asisten">().notNull(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("feature_interests_once_idx").on(table.feature, table.workspaceId, table.userId),
  index("feature_interests_workspace_id_idx").on(table.workspaceId),
  index("feature_interests_user_id_idx").on(table.userId),
]);
