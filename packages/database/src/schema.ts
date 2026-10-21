import {
  boolean,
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
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const peregrineSchema = pgSchema("peregrine");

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
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  linearId: text("linear_id").unique(),
  timezone: text("timezone").notNull().default("UTC"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = peregrineSchema.table("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  userIdx: index("sessions_user_id_idx").on(table.userId),
}));

export const workspaces = peregrineSchema.table("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  reportingTimezone: text("reporting_timezone").notNull().default("Asia/Jakarta"),
  trackingStartedAt: timestamp("tracking_started_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workspaceMembers = peregrineSchema.table(
  "workspace_members",
  {
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
    userId: uuid("user_id").notNull().references(() => users.id),
    role: roleEnum("role").notNull().default("Member"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.workspaceId, table.userId] }),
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    identifierPerWorkspace: unique().on(table.workspaceId, table.identifier),
  }),
);

export const teamMembers = peregrineSchema.table(
  "team_members",
  {
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id),
    role: roleEnum("role").notNull().default("Member"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.teamId, table.userId] }),
    teamIdx: index("team_members_team_id_idx").on(table.teamId),
  }),
);

export const statuses = peregrineSchema.table(
  "statuses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    linearId: text("linear_id").unique(),
    type: statusTypeEnum("type").notNull(),
    position: integer("position").notNull(),
  },
  (table) => ({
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
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id),
    identifier: text("identifier").notNull(),
    linearId: text("linear_id").unique(),
    sequenceNumber: integer("sequence_number").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce("identifier", '')), 'A') || setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', coalesce("description", '')), 'B')`,
    ),
    statusId: uuid("status_id").notNull().references(() => statuses.id),
    priority: priorityEnum("priority").notNull().default("No Priority"),
    assigneeId: uuid("assignee_id").references(() => users.id),
    assigneeIds: jsonb("assignee_ids").$type<string[]>().notNull().default([]),
    parentId: uuid("parent_id"),
    dueDate: date("due_date"),
    plannedStart: date("planned_start"),
    labelIds: jsonb("label_ids").$type<string[]>().notNull().default([]),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    identifierUnique: unique().on(table.teamId, table.identifier),
    teamStatus: index("issues_team_status_idx").on(table.teamId, table.statusId),
    search: index("issues_search_idx").on(table.title),
    searchVectorIdx: index("issues_search_vector_idx").using("gin", table.searchVector),
  }),
);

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
