import { z } from "zod";

export const scheduleDateSchema = z.iso.date();
export const scheduleTimeSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine(
    (value) =>
      scheduleDateSchema.safeParse(value.slice(0, 10)).success &&
      Number(value.slice(11, 13)) < 24 &&
      Number(value.slice(14)) < 60,
    "Enter a valid date and time.",
  );
const days = z
  .number()
  .finite()
  .min(0)
  .max(3650)
  .refine(
    (n) => Math.abs(n * 480 - Math.round(n * 480)) < 0.000001,
    "Use whole working minutes.",
  );
export const dependencySchema = z.object({
  taskId: z.uuid(),
  type: z.enum(["FS", "SS", "FF", "SF"]),
  lag: z
    .number()
    .finite()
    .min(-3650)
    .max(3650)
    .refine(
      (n) => Math.abs(n * 480 - Math.round(n * 480)) < 0.000001,
      "Use whole working minutes.",
    ),
});
export const scheduleTaskSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(500),
    parentId: z.uuid().nullable(),
    order: z.number().int().min(0),
    mode: z.enum(["auto", "manual"]),
    duration: days,
    manualStart: scheduleTimeSchema.nullable(),
    manualFinish: scheduleTimeSchema.nullable(),
    predecessors: z.array(dependencySchema).max(1000),
    isNew: z.boolean().default(false),
  })
  .strict();
export const schedulePlanSchema = z
  .object({
    version: z.literal(1),
    projectId: z.uuid(),
    start: scheduleDateSchema.nullable(),
    calendar: z
      .object({ holidays: z.array(scheduleDateSchema).max(3660) })
      .strict(),
    tasks: z.array(scheduleTaskSchema).max(1000),
  })
  .strict();
export type ScheduleTask = z.infer<typeof scheduleTaskSchema>;
export type SchedulePlan = z.infer<typeof schedulePlanSchema>;
export type ScheduleLink = z.infer<typeof dependencySchema>;
export type ScheduleWarning = {
  taskId?: string;
  code: "dependency" | "calendar" | "project-start";
  message: string;
};
export type ScheduledTask = ScheduleTask & {
  startDate: string;
  finishDate: string;
  startMinute: number;
  finishMinute: number;
  summary: boolean;
  wbs: string;
  depth: number;
  row: number;
  float: number | null;
  critical: boolean;
};
export type CalculatedSchedule = {
  tasks: ScheduledTask[];
  finishDate: string | null;
  duration: number;
  warnings: ScheduleWarning[];
  cpmAvailable: boolean;
};
export type ScheduleSnapshot = {
  plan: SchedulePlan;
  revision: number;
  targetDate: string | null;
  projectName: string;
  teamId: string;
  archived: boolean;
};
export type PrivateScheduleDraft = {
  plan: SchedulePlan;
  baseRevision: number;
  draftRevision: number;
};
