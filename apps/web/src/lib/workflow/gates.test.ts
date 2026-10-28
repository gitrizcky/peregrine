import type { IssueDeliverable, IssueFieldValue, TeamDeliverable, TeamField, WorkflowStatus } from "@peregrine/types";
import { describe, expect, it } from "vitest";
import { evaluateEntryRequirements } from "./gates";
import { workflowTemplates } from "./templates";

const names = ["Backlog", "Design", "Development", "Internal QA", "Customer Testing", "Release", "Done", "Cancelled"];
const statuses: WorkflowStatus[] = names.map((name, position) => ({
  id: name.toLowerCase().replace(/ /g, "-"),
  teamId: "team",
  name,
  color: "#888",
  type: name === "Backlog" ? "backlog" : name === "Done" ? "completed" : name === "Cancelled" ? "cancelled" : "started",
  position,
}));

const fields: TeamField[] = [
  { id: "cr-type", teamId: "team", name: "CR Type", type: "select", options: ["Normal", "Standard"], position: 0, requiredFromStatusId: "design" },
  { id: "rlm", teamId: "team", name: "RLM No.", type: "text", options: [], position: 1, requiredFromStatusId: "done" },
];

const deliverable = (id: string, position: number, patch: Partial<TeamDeliverable>): TeamDeliverable => ({
  id,
  teamId: "team",
  name: id.toUpperCase(),
  position,
  readyFromStatusId: null,
  signedFromStatusId: null,
  condition: null,
  ...patch,
});

const deliverables: TeamDeliverable[] = [
  deliverable("ifa", 0, { readyFromStatusId: "design", signedFromStatusId: "release" }),
  deliverable("lld", 1, { readyFromStatusId: "development" }),
  deliverable("ba-security", 2, { signedFromStatusId: "release", condition: { fieldId: "cr-type", in: ["Normal"] } }),
];

function evaluate(targetStatusId: string, values: IssueFieldValue[] = [], issueDeliverables: IssueDeliverable[] = []) {
  return evaluateEntryRequirements({ issueId: "issue", targetStatusId, statuses, fields, values, deliverables, issueDeliverables });
}

describe("evaluateEntryRequirements", () => {
  it("does not gate backlog or cancelled moves", () => {
    expect(evaluate("backlog")).toEqual([]);
    expect(evaluate("cancelled")).toEqual([]);
  });

  it("checks every requirement up to the target, even when phases are skipped", () => {
    expect(evaluate("development").map((r) => `${r.name}:${r.need}`)).toEqual(["CR Type:value", "IFA:ready", "LLD:ready"]);
  });

  it("treats a ready deliverable as satisfying ready but not signed", () => {
    const values = [{ issueId: "issue", fieldId: "cr-type", value: "Standard" }];
    const docs: IssueDeliverable[] = [
      { issueId: "issue", deliverableId: "ifa", state: "ready", attachmentId: null },
      { issueId: "issue", deliverableId: "lld", state: "signed", attachmentId: null },
    ];
    expect(evaluate("internal-qa", values, docs)).toEqual([]);
    expect(evaluate("release", values, docs).map((r) => `${r.name}:${r.need}`)).toEqual(["IFA:signed"]);
  });

  it("skips conditional deliverables whose condition is not met", () => {
    const standard = evaluate("release", [{ issueId: "issue", fieldId: "cr-type", value: "Standard" }]);
    const normal = evaluate("release", [{ issueId: "issue", fieldId: "cr-type", value: "Normal" }]);
    expect(standard.some((r) => r.id === "ba-security")).toBe(false);
    expect(normal.some((r) => r.id === "ba-security")).toBe(true);
  });

  it("requires non-blank field values", () => {
    const result = evaluate("done", [{ issueId: "issue", fieldId: "rlm", value: "  " }]);
    expect(result.some((r) => r.id === "rlm")).toBe(true);
  });
});

describe("workflowTemplates", () => {
  it.each(workflowTemplates)("$id references only its own status and field keys", (template) => {
    const statusKeys = new Set(template.statuses.map((s) => s.key));
    const fieldKeys = new Set(template.fields.map((f) => f.key));
    expect(statusKeys.size).toBe(template.statuses.length);
    for (const field of template.fields) {
      if (field.requiredFrom) expect(statusKeys.has(field.requiredFrom)).toBe(true);
      if (field.type === "select") expect(field.options?.length).toBeGreaterThan(0);
    }
    for (const doc of template.deliverables) {
      if (doc.readyFrom) expect(statusKeys.has(doc.readyFrom)).toBe(true);
      if (doc.signedFrom) expect(statusKeys.has(doc.signedFrom)).toBe(true);
      if (doc.condition) expect(fieldKeys.has(doc.condition.field)).toBe(true);
    }
    for (const type of ["backlog", "started", "completed", "cancelled"]) {
      expect(template.statuses.some((s) => s.type === type)).toBe(true);
    }
  });
});
