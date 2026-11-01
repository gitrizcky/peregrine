import { z } from "zod";
import { workTypeSchema, issuePrioritySchema, pointAllocationsSchema, pointValueSchema } from "./index";

export const idSchema = z.uuid();
export const dateOnlySchema = z.iso.date();
const fields = {
  workType: workTypeSchema,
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
export type TaskCreate = z.input<typeof taskCreateSchema>;
export type TaskPatch = z.infer<typeof taskPatchSchema>;
