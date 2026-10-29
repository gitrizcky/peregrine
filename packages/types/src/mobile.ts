import { z } from "zod";
import {
  issueSchema,
  pointValueSchema,
  pointAllocationsSchema,
  issuePrioritySchema,
  commentSchema,
  userSchema,
  workspaceSchema,
  teamSchema,
  statusSchema,
  labelSchema,
  projectSchema,
  cycleSchema,
  issueRelationSchema,
} from "./index";

export const idSchema = z.uuid();
export const dateOnlySchema = z.iso.date();
const fields = {
  storyPoints: pointValueSchema.nullable(),
  storyPointAllocations: pointAllocationsSchema,
  title: z.string().trim().min(1).max(500),
  description: z.string().max(50000),
  statusId: idSchema,
  priority: issuePrioritySchema,
  assigneeId: idSchema.nullable(),
  assigneeIds: z.array(idSchema).max(100),
  projectId: idSchema.nullable(),
  labelIds: z.array(idSchema).max(100),
  dueDate: dateOnlySchema.nullable(),
  plannedStart: dateOnlySchema.nullable(),
  parentId: idSchema.nullable(),
};
export const taskPatchSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine((p) => Object.keys(p).length > 0, "No changes supplied");
export const taskCreateSchema = z
  .object({ ...fields, teamId: idSchema })
  .partial()
  .required({ teamId: true, title: true, statusId: true, priority: true })
  .strict();
export const commentCreateSchema = z
  .object({
    body: z.string().trim().min(1).max(20000),
    mentionUserIds: z.array(idSchema).max(100).default([]),
  })
  .strict();
export const loginSchema = z.object({
  email: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(1).max(1024),
});
export const sessionSchema = z.object({
  token: z.string(),
  expiresAt: z.iso.datetime(),
  user: userSchema,
});
export const preferencesSchema = z.object({
  assignments: z.boolean(),
  mentions: z.boolean(),
});
export const deviceSchema = z.object({
  token: z
    .string()
    .regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/)
    .max(300),
});
export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
export const taskPageSchema = pageSchema(issueSchema);
export const commentPageSchema = pageSchema(commentSchema);
export const projectPageSchema = pageSchema(projectSchema);
export const cyclePageSchema = pageSchema(cycleSchema);
export const workspaceListSchema = z.array(workspaceSchema);
export const metadataSchema = z.object({
  workspace: workspaceSchema,
  teams: z.array(teamSchema),
  users: z.array(userSchema),
  statuses: z.array(statusSchema),
  labels: z.array(labelSchema),
});
export const taskDetailSchema = z.object({
  issue: issueSchema,
  workspaceId: idSchema,
  children: z.array(issueSchema),
  relations: z.array(issueRelationSchema),
  relatedIssues: z.array(issueSchema),
});
export const searchSchema = z.object({
  issues: z.array(issueSchema),
  projects: z.array(projectSchema),
});
export type TaskCreate = z.input<typeof taskCreateSchema>;
export type TaskPatch = z.infer<typeof taskPatchSchema>;
export type MobileSession = z.infer<typeof sessionSchema>;
export type Metadata = z.infer<typeof metadataSchema>;

export const projectDetailSchema = projectSchema.extend({
  workspaceId: idSchema,
});
export const cycleDetailSchema = cycleSchema.extend({ workspaceId: idSchema });
