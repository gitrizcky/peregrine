import { describe, expect, it } from "vitest";
import { findWorkflowTemplate } from "./workflow/templates";
import { exampleLabel, findWorkspaceTemplate, jobTitleSuggestions, workspaceTemplates } from "./workspace-templates";

describe("workspace templates", () => {
  it("has unique ids and team identifiers", () => {
    expect(new Set(workspaceTemplates.map((t) => t.id)).size).toBe(workspaceTemplates.length);
    expect(new Set(workspaceTemplates.map((t) => t.team.identifier)).size).toBe(workspaceTemplates.length);
    for (const t of workspaceTemplates) expect(t.team.identifier).toMatch(/^[A-Z]{2,5}$/);
  });

  it.each(workspaceTemplates.map((t) => [t.id, t] as const))("%s references only things its workflow defines", (_id, template) => {
    const workflow = findWorkflowTemplate(template.workflowTemplateId);
    expect(workflow).toBeDefined();
    const statusKeys = new Set(workflow!.statuses.map((s) => s.key));
    const labelNames = new Set(workflow!.labels.map((l) => l.name));
    expect(workflow!.statuses.some((s) => s.type === "completed")).toBe(true);
    expect(workflow!.statuses.some((s) => s.type === "backlog")).toBe(true);
    expect(template.projects.length).toBeGreaterThan(0);
    for (const project of template.projects) {
      expect(project.tasks.length).toBeGreaterThan(0);
      for (const task of project.tasks) {
        expect(statusKeys.has(task.statusKey), `${task.title}: status ${task.statusKey}`).toBe(true);
        for (const label of task.labels) expect(labelNames.has(label), `${task.title}: label ${label}`).toBe(true);
        expect(task.title.length).toBeLessThanOrEqual(500);
      }
    }
    expect(labelNames.has(exampleLabel.name)).toBe(false);
  });

  it("only the Software template seeds a sprint", () => {
    expect(workspaceTemplates.filter((t) => t.sprint).map((t) => t.id)).toEqual(["software"]);
  });

  it("returns undefined for unknown ids", () => {
    expect(findWorkspaceTemplate("nope")).toBeUndefined();
    expect(findWorkspaceTemplate(undefined)).toBeUndefined();
  });
});

describe("job title suggestions", () => {
  it("combines titles for the workflows in use, without duplicates", () => {
    const titles = jobTitleSuggestions(["marketing", "agency", "marketing"]);
    expect(titles).toContain("Content Marketer");
    expect(titles).toContain("Account Manager");
    expect(titles.filter((title) => title === "Designer")).toHaveLength(1);
  });
  it("falls back to general titles", () => {
    expect(jobTitleSuggestions([null, undefined])).toContain("Manager");
    expect(jobTitleSuggestions(["unknown"])).toContain("Coordinator");
  });
});
