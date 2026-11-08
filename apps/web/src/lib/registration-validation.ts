import { z } from "zod";
import { defaultWorkspaceTemplateId, workspaceTemplateIds } from "./workspace-templates";

export const normalizedEmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const registrationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: normalizedEmailSchema,
  password: z.string().min(8).max(1024),
  // Missing falls back to the Software starter; an unknown id is rejected. Callers pass `|| undefined` for empty form values.
  template: z.enum(workspaceTemplateIds).default(defaultWorkspaceTemplateId),
});
export const workspaceTemplateSchema = registrationSchema.shape.template;
