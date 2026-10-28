import type { StatusType } from "@peregrine/types";
import { defaultTemplateId, findWorkflowTemplate } from "../workflow/templates";

const defaultTemplate = findWorkflowTemplate(defaultTemplateId)!;

export const defaultStatuses: Array<{
  name: string;
  color: string;
  type: StatusType;
  position: number;
}> = defaultTemplate.statuses.map(({ name, color, type }, position) => ({ name, color, type, position }));

export const defaultLabels = defaultTemplate.labels;

export function slugify(value: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "workspace";
}
