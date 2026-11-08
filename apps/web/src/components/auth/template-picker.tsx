"use client";

import { useState } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { findWorkflowTemplate } from "@/lib/workflow/templates";
import { defaultWorkspaceTemplateId, findWorkspaceTemplate, workspaceTemplates } from "@/lib/workspace-templates";

/** Use-case dropdown with a live summary of the statuses that template sets up. A native select, so it posts with the form. */
export function TemplatePicker({ idPrefix = "template" }: { idPrefix?: string }) {
  const [id, setId] = useState<string>(defaultWorkspaceTemplateId);
  const template = findWorkspaceTemplate(id) ?? workspaceTemplates[0];
  const statuses = findWorkflowTemplate(template.workflowTemplateId)?.statuses ?? [];

  return (
    <div className="space-y-2">
      <label htmlFor={idPrefix} className="block text-sm font-medium">
        What will you use KanbanKita for?
      </label>
      <NativeSelect id={idPrefix} name="template" value={id} onChange={(event) => setId(event.target.value)} aria-describedby={`${idPrefix}-hint`} className="auth-input h-12 md:h-12 md:text-[15px]">
        {workspaceTemplates.map((item) => (
          <option key={item.id} value={item.id}>{item.name}</option>
        ))}
      </NativeSelect>
      <div id={`${idPrefix}-hint`} aria-live="polite" className="space-y-1 text-xs leading-5 text-muted-foreground">
        <p>{template.description}</p>
        <p>
          <span className="font-medium text-foreground">Statuses:</span> {statuses.map((status) => status.name).join(" → ")}
        </p>
        <p>We also add labels, fields and a few example tasks. You can change everything later.</p>
      </div>
    </div>
  );
}
