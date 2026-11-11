"use client";

import type { Team, TeamDeliverable, TeamField, TeamFieldType, WorkflowStatus } from "@peregrine/types";
import { LayoutTemplate, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { findWorkflowTemplate, workflowTemplates } from "@/lib/workflow/templates";
import { useWorkspaceStore } from "@/stores/workspace-store";

const splitOptions = (value: string) => [...new Set(value.split(",").map((option) => option.trim()).filter(Boolean))];

export function TemplateSelect({ id, value, onChange }: { id?: string; value: string; onChange: (value: string) => void }) {
  return (
    <NativeSelect id={id} aria-label="Workflow template" value={value} onChange={(event) => onChange(event.target.value)}>
      {workflowTemplates.map((template) => (
        <option key={template.id} value={template.id}>{template.name}</option>
      ))}
    </NativeSelect>
  );
}

export function ApplyTemplateButton({ team, statuses }: { team: Team; statuses: WorkflowStatus[] }) {
  const applyWorkflowTemplate = useWorkspaceStore((state) => state.applyWorkflowTemplate);
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState(team.workflowTemplate ?? workflowTemplates[1]?.id ?? workflowTemplates[0].id);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [seedOpenTasks, setSeedOpenTasks] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const template = findWorkflowTemplate(templateId) ?? workflowTemplates[0];
  const ordered = [...statuses].sort((a, b) => a.position - b.position);
  const fallback = (status: WorkflowStatus) =>
    (template.statuses.find((candidate) => candidate.type === status.type) ?? template.statuses[0]).key;

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      await applyWorkflowTemplate({
        teamId: team.id,
        templateId,
        statusMapping: Object.fromEntries(ordered.map((status) => [status.id, mapping[status.id] ?? fallback(status)])),
        seedOpenTasks,
      });
      setOpen(false);
    } catch {
      setError("Unable to apply the template. Refresh the page and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" className="gap-2" onClick={() => setOpen(true)}>
        <LayoutTemplate className="size-4" />
        Apply workflow template
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Apply a workflow template to {team.name}</DialogTitle>
            <DialogDescription>
              The template replaces this team&apos;s statuses and adds its labels, custom fields and deliverables. Existing tasks move to the status you choose below.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor={`template-${team.id}`} className="text-sm font-medium">Template</label>
              <TemplateSelect id={`template-${team.id}`} value={templateId} onChange={(value) => { setTemplateId(value); setMapping({}); }} />
              <p className="text-xs text-muted-foreground">{template.description}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Move tasks from current statuses</p>
              <ul className="max-h-64 space-y-1.5 overflow-y-auto">
                {ordered.map((status) => (
                  <li key={status.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
                      <span className="truncate">{status.name}</span>
                    </span>
                    <span className="text-muted-foreground" aria-hidden>→</span>
                    <NativeSelect
                      aria-label={`New status for ${status.name}`}
                      value={mapping[status.id] ?? fallback(status)}
                      onChange={(event) => setMapping((current) => ({ ...current, [status.id]: event.target.value }))}
                    >
                      {template.statuses.map((candidate) => (
                        <option key={candidate.key} value={candidate.key}>{candidate.name}</option>
                      ))}
                    </NativeSelect>
                  </li>
                ))}
              </ul>
            </div>
            {template.checklist.length > 0 && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={seedOpenTasks} onChange={(event) => setSeedOpenTasks(event.target.checked)} />
                Add the {template.checklist.length}-step checklist to open tasks that have no checklist yet
              </label>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy} onClick={apply}>{busy ? "Applying…" : "Apply template"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StatusRequirementSelect({
  label,
  statuses,
  value,
  onChange,
  emptyLabel = "Never required",
}: {
  label: string;
  statuses: WorkflowStatus[];
  value: string | null;
  onChange: (value: string | null) => void;
  emptyLabel?: string;
}) {
  return (
    <NativeSelect aria-label={label} value={value ?? ""} onChange={(event) => onChange(event.target.value || null)}>
      <option value="">{emptyLabel}</option>
      {statuses.map((status) => (
        <option key={status.id} value={status.id}>{status.name}</option>
      ))}
    </NativeSelect>
  );
}

export function CustomFieldsEditor({ team, statuses }: { team: Team; statuses: WorkflowStatus[] }) {
  const fields = useWorkspaceStore((state) => state.teamFields)
    .filter((field) => field.teamId === team.id)
    .sort((a, b) => a.position - b.position);
  const createTeamField = useWorkspaceStore((state) => state.createTeamField);
  const [name, setName] = useState("");
  const [type, setType] = useState<TeamFieldType>("text");
  const [options, setOptions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ordered = [...statuses].sort((a, b) => a.position - b.position);

  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">
        Extra properties shown on every task, such as reference numbers. &quot;Required from&quot; warns when a task moves to that status or later without a value.
      </p>
      <div className="space-y-2">
        {fields.map((field) => (
          <FieldEditor key={field.id} field={field} statuses={ordered} />
        ))}
        {!fields.length && <p className="text-sm text-muted-foreground">No custom fields yet.</p>}
      </div>
      <form
        className="mt-3 grid gap-2 rounded-xl border border-dashed border-border p-2 md:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)_auto]"
        aria-label={`Add custom field to ${team.name}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          setError(null);
          createTeamField({ teamId: team.id, name: name.trim(), type, options: type === "select" ? splitOptions(options) : [], requiredFromStatusId: null })
            .then(() => { setName(""); setOptions(""); })
            .catch(() => setError("Unable to add the field. Select fields need at least one option."));
        }}
      >
        <Input placeholder="New field name" aria-label="New field name" value={name} onChange={(event) => setName(event.target.value)} />
        <NativeSelect aria-label="New field type" value={type} onChange={(event) => setType(event.target.value as TeamFieldType)}>
          <option value="text">Text</option>
          <option value="select">Select</option>
          <option value="date">Date</option>
        </NativeSelect>
        <Input
          placeholder={type === "select" ? "Options, comma separated" : "No options for text or date"}
          aria-label="New field options"
          disabled={type !== "select"}
          value={options}
          onChange={(event) => setOptions(event.target.value)}
        />
        <Button type="submit" variant="outline">Add field</Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </>
  );
}

function FieldEditor({ field, statuses }: { field: TeamField; statuses: WorkflowStatus[] }) {
  const updateTeamField = useWorkspaceStore((state) => state.updateTeamField);
  const deleteTeamField = useWorkspaceStore((state) => state.deleteTeamField);
  const [name, setName] = useState(field.name);
  const [options, setOptions] = useState(field.options.join(", "));

  return (
    <div className="grid items-center gap-2 rounded-xl border border-border bg-background/60 p-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem_auto]">
      <Input aria-label="Field name" value={name} onChange={(event) => setName(event.target.value)} />
      {field.type === "select" ? (
        <Input aria-label={`${field.name} options`} value={options} onChange={(event) => setOptions(event.target.value)} />
      ) : (
        <span className="px-1 text-xs text-muted-foreground">Text field</span>
      )}
      <StatusRequirementSelect
        label={`${field.name} required from`}
        statuses={statuses}
        value={field.requiredFromStatusId}
        onChange={(requiredFromStatusId) => updateTeamField(field.id, { requiredFromStatusId })}
      />
      <div className="flex gap-1">
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          aria-label={`Save ${field.name}`}
          onClick={() => updateTeamField(field.id, { name, ...(field.type === "select" && { options: splitOptions(options) }) })}
        >
          <Save className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Delete ${field.name}`}
          onClick={() => deleteTeamField(field.id)}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function DeliverablesEditor({ team, statuses }: { team: Team; statuses: WorkflowStatus[] }) {
  const deliverables = useWorkspaceStore((state) => state.teamDeliverables)
    .filter((deliverable) => deliverable.teamId === team.id)
    .sort((a, b) => a.position - b.position);
  const fields = useWorkspaceStore((state) => state.teamFields).filter((field) => field.teamId === team.id && field.type === "select");
  const createTeamDeliverable = useWorkspaceStore((state) => state.createTeamDeliverable);
  const [name, setName] = useState("");
  const ordered = [...statuses].sort((a, b) => a.position - b.position);

  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">
        Documents each task must produce. Moving a task to the chosen status or later warns if the document isn&apos;t Ready or Signed yet.
      </p>
      <div className="space-y-2">
        {deliverables.map((deliverable) => (
          <DeliverableEditor key={deliverable.id} deliverable={deliverable} statuses={ordered} fields={fields} />
        ))}
        {!deliverables.length && <p className="text-sm text-muted-foreground">No deliverables yet.</p>}
      </div>
      <form
        className="mt-3 grid gap-2 rounded-xl border border-dashed border-border p-2 md:grid-cols-[minmax(0,1fr)_auto]"
        aria-label={`Add deliverable to ${team.name}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          void createTeamDeliverable({ teamId: team.id, name: name.trim(), readyFromStatusId: null, signedFromStatusId: null }).then(() => setName(""));
        }}
      >
        <Input placeholder="New deliverable, e.g. UAT sign-off" aria-label="New deliverable name" value={name} onChange={(event) => setName(event.target.value)} />
        <Button type="submit" variant="outline">Add deliverable</Button>
      </form>
    </>
  );
}

function DeliverableEditor({
  deliverable,
  statuses,
  fields,
}: {
  deliverable: TeamDeliverable;
  statuses: WorkflowStatus[];
  fields: TeamField[];
}) {
  const updateTeamDeliverable = useWorkspaceStore((state) => state.updateTeamDeliverable);
  const deleteTeamDeliverable = useWorkspaceStore((state) => state.deleteTeamDeliverable);
  const [name, setName] = useState(deliverable.name);
  const conditionField = fields.find((field) => field.id === deliverable.condition?.fieldId);

  return (
    <div className="space-y-2 rounded-xl border border-border bg-background/60 p-2">
      <div className="grid items-center gap-2 md:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]">
        <Input aria-label="Deliverable name" value={name} onChange={(event) => setName(event.target.value)} />
        <StatusRequirementSelect
          label={`${deliverable.name} ready from`}
          statuses={statuses}
          value={deliverable.readyFromStatusId}
          emptyLabel="Ready: not required"
          onChange={(readyFromStatusId) => updateTeamDeliverable(deliverable.id, { readyFromStatusId })}
        />
        <StatusRequirementSelect
          label={`${deliverable.name} signed from`}
          statuses={statuses}
          value={deliverable.signedFromStatusId}
          emptyLabel="Signed: not required"
          onChange={(signedFromStatusId) => updateTeamDeliverable(deliverable.id, { signedFromStatusId })}
        />
        <div className="flex gap-1">
          <Button type="button" size="icon-sm" variant="outline" aria-label={`Save ${deliverable.name}`} onClick={() => updateTeamDeliverable(deliverable.id, { name })}>
            <Save className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Delete ${deliverable.name}`}
            onClick={() => deleteTeamDeliverable(deliverable.id)}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
      {fields.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Only when</span>
          <NativeSelect
            aria-label={`${deliverable.name} condition field`}
            className="w-auto"
            value={conditionField?.id ?? ""}
            onChange={(event) => {
              const field = fields.find((candidate) => candidate.id === event.target.value);
              updateTeamDeliverable(deliverable.id, { condition: field ? { fieldId: field.id, in: [field.options[0]] } : null });
            }}
          >
            <option value="">Always required</option>
            {fields.map((field) => (
              <option key={field.id} value={field.id}>{field.name}</option>
            ))}
          </NativeSelect>
          {conditionField && (
            <>
              <span>is</span>
              <NativeSelect
                aria-label={`${deliverable.name} condition value`}
                className="w-auto"
                value={deliverable.condition?.in[0] ?? ""}
                onChange={(event) =>
                  updateTeamDeliverable(deliverable.id, { condition: { fieldId: conditionField.id, in: [event.target.value] } })
                }
              >
                {conditionField.options.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </NativeSelect>
            </>
          )}
        </div>
      )}
    </div>
  );
}
