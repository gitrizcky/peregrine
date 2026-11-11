import { z } from "zod";

export const jobRoleSchema = z.enum(["Project Manager", "Solution Architect", "Tech Lead", "QA Lead", "Developer", "QA"]);
export type JobRole = z.infer<typeof jobRoleSchema>;
/** A descriptive title such as "Recruiter". It is a label only; estimation permissions follow `jobRole`. */
export const jobTitleSchema = z.string().trim().min(1).max(80);
export const pointValueSchema = z.number().int().min(0).max(2147483647);
export const pointAllocationsSchema = z.record(z.uuid(), pointValueSchema);
export const canManageEstimation = (role?: JobRole | null) =>
  role === "Project Manager" || role === "Solution Architect" || role === "Tech Lead";
export const canReceivePoints = (role?: JobRole | null) => role === "Tech Lead" || role === "Developer";

export const workTypeSchema = z.enum(["epic", "story", "task", "bug", "subtask"]);
export type WorkType = z.infer<typeof workTypeSchema>;
export const workTypeLabels: Record<WorkType, string> = { epic: "Epic", story: "User Story", task: "Task", bug: "Bug", subtask: "Subtask" };
export const isDeliveryType = (type: WorkType | null | undefined) => type === "story" || type === "task" || type === "bug";
export const isDeliveryWork = (item: { workType?: WorkType | null; parentId: string | null }) => item.workType ? isDeliveryType(item.workType) : !item.parentId;
export function validWorkParent(type: WorkType, parentType: WorkType | null) {
  if (type === "epic") return parentType === null;
  if (type === "subtask") return isDeliveryType(parentType);
  return parentType === null || parentType === "epic";
}
export function epicRollup(epicId: string, items: Pick<Issue, "id" | "parentId" | "workType" | "statusId" | "storyPoints">[], statuses: Pick<WorkflowStatus, "id" | "type">[]) {
  const categories = new Map(statuses.map(s => [s.id, s.type]));
  const children = items.filter(i => i.parentId === epicId && isDeliveryWork(i) && categories.get(i.statusId) !== "cancelled");
  const completed = children.filter(i => categories.get(i.statusId) === "completed").length;
  return { total: children.length, completed, progress: children.length ? Math.round(completed / children.length * 100) : null,
    points: children.reduce((n, i) => n + (i.storyPoints ?? 0), 0), unestimated: children.filter(i => i.storyPoints == null).length };
}

export const roleSchema = z.enum(["Admin", "Member"]);
export const issuePrioritySchema = z.enum([
  "Urgent",
  "High",
  "Medium",
  "Low",
  "No Priority",
]);
export const statusTypeSchema = z.enum([
  "backlog",
  "started",
  "completed",
  "cancelled",
]);
export const projectStatusSchema = z.enum([
  "Planned",
  "In Progress",
  "Completed",
  "Cancelled",
]);
export const relationTypeSchema = z.enum([
  "blocks",
  "blocked_by",
  "duplicate",
  "related",
]);

export const userSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string(),
  avatarUrl: z.string().optional(),
  timezone: z.string(),
  workspaceRole: roleSchema.optional(),
  jobRole: jobRoleSchema.nullable().optional(),
  jobTitle: z.string().nullable().optional(),
});

export const workspaceSchema = z.object({
  classificationActivatedAt: z.string().nullable().optional(),
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  createdBy: z.string(),
});

export const teamSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  identifier: z.string(),
  archived: z.boolean(),
  workflowTemplate: z.string().nullable().optional(),
});

export const teamMemberSchema = z.object({
  defaultSprintCapacity: pointValueSchema.nullable().optional(),
  teamId: z.string(),
  userId: z.string(),
  role: roleSchema,
});

export const statusSchema = z.object({
  workflowScope: z.enum(["delivery", "epic"]).optional(),
  id: z.string(),
  teamId: z.string(),
  name: z.string(),
  color: z.string(),
  type: statusTypeSchema,
  position: z.number(),
});

export const labelSchema = z.object({
  id: z.string(),
  teamId: z.string(),
  name: z.string(),
  color: z.string(),
});

export const projectSchema = z.object({
  id: z.string(),
  teamId: z.string(),
  name: z.string(),
  description: z.string(),
  status: projectStatusSchema,
  leadId: z.string(),
  targetDate: z.string().nullable(),
  plannedStart: z.string().nullable().optional(),
});

export const issueSchema = z.object({
  workType: workTypeSchema.nullable().optional(),
  wbsParentId: z.string().nullable().optional(),
  effectiveCycleIds: z.array(z.string()).optional(),
  epicRollup: z.object({ total: z.number(), completed: z.number(), progress: z.number().nullable(), points: z.number(), unestimated: z.number() }).optional(),
  storyPoints: pointValueSchema.nullable().optional(),
  storyPointAllocations: pointAllocationsSchema.optional(),
  id: z.string(),
  teamId: z.string(),
  projectId: z.string().nullable(),
  identifier: z.string(),
  title: z.string(),
  description: z.string(),
  statusId: z.string(),
  priority: issuePrioritySchema,
  assigneeId: z.string().nullable(),
  assigneeIds: z.array(z.string()),
  parentId: z.string().nullable(),
  dueDate: z.string().nullable(),
  plannedStart: z.string().nullable().optional(),
  labelIds: z.array(z.string()),
  createdBy: z.string(),
  createdAt: z.string(),
});

export const issueRelationSchema = z.object({
  id: z.string(),
  issueId: z.string(),
  relatedIssueId: z.string(),
  type: relationTypeSchema,
});

export const commentSchema = z.object({
  id: z.string(),
  issueId: z.string(),
  userId: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

export const cycleSchema = z.object({
  id: z.string(),
  teamId: z.string(),
  name: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
});

export const savedFilterSchema = z.object({
  id: z.string(),
  userId: z.string(),
  teamId: z.string(),
  name: z.string(),
  filters: z.record(z.string(), z.string().array()),
});

export const displayPreferenceSchema = z.object({
  id: z.string(),
  userId: z.string(),
  teamId: z.string(),
  view: z.enum(["list", "board", "cycle"]),
  grouping: z.enum(["status", "assignee", "project", "none"]),
  ordering: z.enum(["priority", "dueDate", "createdAt"]),
  visibleProperties: z.array(
    z.enum(["status", "labels", "assignee", "dueDate", "project", "priority", "comments", "storyPoints"]),
  ),
});

export const attachmentSchema = z.object({
  id: z.string(),
  issueId: z.string(),
  type: z.enum(["file", "onedrive"]),
  name: z.string(),
  url: z.string(),
  size: z.number().nullable(),
  mimeType: z.string().nullable(),
  createdAt: z.string(),
});

export const deliverableStateSchema = z.enum(["missing", "in_progress", "ready", "signed"]);
export const teamFieldTypeSchema = z.enum(["text", "select", "date"]);

export const teamFieldSchema = z.object({
  id: z.string(),
  teamId: z.string(),
  name: z.string(),
  type: teamFieldTypeSchema,
  options: z.array(z.string()),
  position: z.number(),
  requiredFromStatusId: z.string().nullable(),
});

export const issueFieldValueSchema = z.object({
  issueId: z.string(),
  fieldId: z.string(),
  value: z.string(),
});

export const deliverableConditionSchema = z.object({
  fieldId: z.string(),
  in: z.array(z.string()),
});

export const teamDeliverableSchema = z.object({
  id: z.string(),
  teamId: z.string(),
  name: z.string(),
  position: z.number(),
  readyFromStatusId: z.string().nullable(),
  signedFromStatusId: z.string().nullable(),
  condition: deliverableConditionSchema.nullable(),
});

export const issueDeliverableSchema = z.object({
  issueId: z.string(),
  deliverableId: z.string(),
  state: deliverableStateSchema,
  attachmentId: z.string().nullable(),
});

export const sprintCapacitySchema = z.object({
  cycleId: z.string(), userId: z.string(), capacity: pointValueSchema.nullable(),
});
export type SprintCapacity = z.infer<typeof sprintCapacitySchema>;

export const workspaceSeedSchema = z.object({
  sprintCapacities: z.array(sprintCapacitySchema).optional(),
  checklistItems: z.array(z.object({ id: z.string(), issueId: z.string(), text: z.string(), checked: z.boolean(), position: z.number() })).optional(),
  users: z.array(userSchema),
  workspace: workspaceSchema,
  teams: z.array(teamSchema),
  teamMembers: z.array(teamMemberSchema),
  statuses: z.array(statusSchema),
  labels: z.array(labelSchema),
  projects: z.array(projectSchema),
  issues: z.array(issueSchema),
  issueRelations: z.array(issueRelationSchema),
  comments: z.array(commentSchema),
  cycles: z.array(cycleSchema),
  cycleIssues: z.array(z.object({ cycleId: z.string(), issueId: z.string() })),
  savedFilters: z.array(savedFilterSchema),
  displayPreferences: z.array(displayPreferenceSchema),
  attachments: z.array(attachmentSchema),
  teamFields: z.array(teamFieldSchema).optional(),
  issueFieldValues: z.array(issueFieldValueSchema).optional(),
  teamDeliverables: z.array(teamDeliverableSchema).optional(),
  issueDeliverables: z.array(issueDeliverableSchema).optional(),
});

export type Role = z.infer<typeof roleSchema>;
export type IssuePriority = z.infer<typeof issuePrioritySchema>;
export type StatusType = z.infer<typeof statusTypeSchema>;
export type ProjectStatus = z.infer<typeof projectStatusSchema>;
export type RelationType = z.infer<typeof relationTypeSchema>;
export type User = z.infer<typeof userSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type Team = z.infer<typeof teamSchema>;
export type TeamMember = z.infer<typeof teamMemberSchema>;
export type WorkflowStatus = z.infer<typeof statusSchema>;
export type Label = z.infer<typeof labelSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Issue = z.infer<typeof issueSchema>;
export type IssueRelation = z.infer<typeof issueRelationSchema>;
export type Comment = z.infer<typeof commentSchema>;
export type Cycle = z.infer<typeof cycleSchema>;
export type SavedFilter = z.infer<typeof savedFilterSchema>;
export type DisplayPreference = z.infer<typeof displayPreferenceSchema>;
export type WorkspaceSeed = z.infer<typeof workspaceSeedSchema>;
export type Attachment = z.infer<typeof attachmentSchema>;
export type DeliverableState = z.infer<typeof deliverableStateSchema>;
export type TeamFieldType = z.infer<typeof teamFieldTypeSchema>;
export type TeamField = z.infer<typeof teamFieldSchema>;
export type IssueFieldValue = z.infer<typeof issueFieldValueSchema>;
export type DeliverableCondition = z.infer<typeof deliverableConditionSchema>;
export type TeamDeliverable = z.infer<typeof teamDeliverableSchema>;
export type IssueDeliverable = z.infer<typeof issueDeliverableSchema>;

export type IssueFilters = {
  workType?: string[];
  epic?: string[];
  status?: string[];
  assignee?: string[];
  label?: string[];
  priority?: IssuePriority[];
  project?: string[];
  due?: string[];
  q?: string[];
};

export type ChecklistItem = {
  id: string;
  issueId: string;
  text: string;
  checked: boolean;
  position: number;
};
