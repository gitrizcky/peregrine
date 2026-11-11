import type { DeliverableState, StatusType, TeamFieldType } from "@peregrine/types";
import { useCaseWorkflows } from "./use-case-templates";

// Templates reference their own statuses and fields by key; applying a template resolves keys to row ids.
export type WorkflowTemplate = {
  id: string;
  name: string;
  description: string;
  statuses: Array<{ key: string; name: string; color: string; type: StatusType }>;
  labels: Array<{ name: string; color: string }>;
  fields: Array<{ key: string; name: string; type: TeamFieldType; options?: string[]; requiredFrom?: string }>;
  deliverables: Array<{
    name: string;
    readyFrom?: string;
    signedFrom?: string;
    condition?: { field: string; in: string[] };
  }>;
  checklist: string[];
  // Checking one of these checklist items opens a helper (e.g. a message draft).
  checklistPrompts?: Record<string, ChecklistPrompt>;
};

export type ChecklistPrompt = "crq-request";

export const defaultTemplateId = "default";

export const workflowTemplates: WorkflowTemplate[] = [
  {
    id: defaultTemplateId,
    name: "Simple",
    description: "Backlog, Ready, In Progress, In Review, Done. Good for most small teams.",
    statuses: [
      { key: "backlog", name: "Backlog", color: "#8b8d98", type: "backlog" },
      { key: "ready", name: "Ready", color: "#6e8ffb", type: "backlog" },
      { key: "in-progress", name: "In Progress", color: "#f2b84b", type: "started" },
      { key: "in-review", name: "In Review", color: "#b66dff", type: "started" },
      { key: "done", name: "Done", color: "#4fc88a", type: "completed" },
      { key: "cancelled", name: "Cancelled", color: "#f56f6f", type: "cancelled" },
    ],
    labels: [
      { name: "Platform", color: "#6e8ffb" },
      { name: "Bug", color: "#f56f6f" },
      { name: "Polish", color: "#4fc88a" },
      { name: "Growth", color: "#f2b84b" },
    ],
    fields: [],
    deliverables: [],
    checklist: [],
  },
  {
    id: "enterprise-cr",
    name: "Enterprise Change Request",
    description:
      "CR → design → development → internal QA → customer testing → release → RFC, with required documents and customer reference numbers.",
    statuses: [
      { key: "backlog", name: "Backlog", color: "#8b8d98", type: "backlog" },
      { key: "design", name: "Design (LLD)", color: "#6e8ffb", type: "started" },
      { key: "development", name: "Development", color: "#f2b84b", type: "started" },
      { key: "internal-qa", name: "Internal QA (SIT)", color: "#b66dff", type: "started" },
      { key: "customer-testing", name: "Customer Testing", color: "#e879b9", type: "started" },
      { key: "release", name: "Release", color: "#3fb7c6", type: "started" },
      { key: "done", name: "Done (RFC)", color: "#4fc88a", type: "completed" },
      { key: "cancelled", name: "Cancelled", color: "#f56f6f", type: "cancelled" },
    ],
    labels: [
      { name: "Change Request", color: "#6e8ffb" },
      { name: "Bug", color: "#f56f6f" },
      { name: "Enhancement", color: "#4fc88a" },
      { name: "IFA Dependency", color: "#f2b84b" },
    ],
    fields: [
      { key: "cr-type", name: "CR Type", type: "select", options: ["Normal", "Standard", "Emergency"], requiredFrom: "design" },
      { key: "crq", name: "CRQ No.", type: "text", requiredFrom: "release" },
      { key: "rfs-date", name: "RFS Date", type: "date" },
      { key: "rlm", name: "RLM No.", type: "text", requiredFrom: "done" },
    ],
    deliverables: [
      { name: "IFA", readyFrom: "design", signedFrom: "release" },
      { name: "LLD", readyFrom: "development" },
      { name: "UT Document", readyFrom: "internal-qa", signedFrom: "release" },
      { name: "SIT Internal Document", readyFrom: "customer-testing", signedFrom: "release" },
      { name: "BA UAT", signedFrom: "release" },
      { name: "BA Security Testing", signedFrom: "release", condition: { field: "cr-type", in: ["Normal"] } },
      { name: "BA VA", signedFrom: "release" },
    ],
    checklist: [
      "Assess CR and confirm IFA dependencies (in and out)",
      "LLD completed",
      "UT document produced",
      "SIT internal testing complete",
      "Send IFA, UT and SIT to customer admin for signature",
      "Request CRQ number",
      "Email UAT request to ITQA with signed IFA, UT and SIT",
      "UAT executed, BA UAT received",
      "Pentest (Normal CR only), BA Security received",
      "VA scan of source code and IP, BA VA received",
      "Request RLM from PDM with all BA documents",
      "Deploy to production (RFS)",
      "FUT",
      "RFC",
    ],
    checklistPrompts: { "Request CRQ number": "crq-request" },
  },
  {
    id: "marketing",
    name: "Marketing campaign",
    description: "Ideas → Briefed → In Production → In Review → Scheduled → Published. Good for content and campaign teams.",
    statuses: [
      { key: "ideas", name: "Ideas", color: "#8b8d98", type: "backlog" },
      { key: "briefed", name: "Briefed", color: "#6e8ffb", type: "backlog" },
      { key: "in-production", name: "In Production", color: "#f2b84b", type: "started" },
      { key: "in-review", name: "In Review", color: "#b66dff", type: "started" },
      { key: "scheduled", name: "Scheduled", color: "#3fb7c6", type: "started" },
      { key: "published", name: "Published", color: "#4fc88a", type: "completed" },
      { key: "cancelled", name: "Cancelled", color: "#f56f6f", type: "cancelled" },
    ],
    labels: [
      { name: "Social", color: "#6e8ffb" },
      { name: "Email", color: "#f2b84b" },
      { name: "Blog", color: "#4fc88a" },
      { name: "Paid Ads", color: "#e879b9" },
    ],
    fields: [
      { key: "channel", name: "Channel", type: "select", options: ["Instagram", "LinkedIn", "Email", "Website", "Paid"] },
      { key: "campaign", name: "Campaign", type: "text" },
    ],
    deliverables: [],
    checklist: [],
  },
  {
    id: "sales",
    name: "Sales pipeline",
    description: "Lead → Contacted → Qualified → Proposal → Negotiation → Won or Lost. Good for tracking deals.",
    statuses: [
      { key: "lead", name: "Lead", color: "#8b8d98", type: "backlog" },
      { key: "contacted", name: "Contacted", color: "#6e8ffb", type: "started" },
      { key: "qualified", name: "Qualified", color: "#b66dff", type: "started" },
      { key: "proposal", name: "Proposal", color: "#f2b84b", type: "started" },
      { key: "negotiation", name: "Negotiation", color: "#e879b9", type: "started" },
      { key: "won", name: "Won", color: "#4fc88a", type: "completed" },
      { key: "lost", name: "Lost", color: "#f56f6f", type: "cancelled" },
    ],
    labels: [
      { name: "Inbound", color: "#4fc88a" },
      { name: "Outbound", color: "#6e8ffb" },
      { name: "Partner", color: "#f2b84b" },
    ],
    fields: [
      { key: "deal-value", name: "Deal value", type: "text" },
      { key: "source", name: "Source", type: "select", options: ["Website", "Referral", "Event", "Cold outreach", "Partner"] },
    ],
    deliverables: [],
    checklist: [],
  },
  {
    id: "agency",
    name: "Agency client work",
    description: "Backlog → Brief → In Progress → Client Review → Approved → Delivered. Good for client projects with revisions.",
    statuses: [
      { key: "backlog", name: "Backlog", color: "#8b8d98", type: "backlog" },
      { key: "brief", name: "Brief", color: "#6e8ffb", type: "backlog" },
      { key: "in-progress", name: "In Progress", color: "#f2b84b", type: "started" },
      { key: "client-review", name: "Client Review", color: "#b66dff", type: "started" },
      { key: "approved", name: "Approved", color: "#3fb7c6", type: "started" },
      { key: "delivered", name: "Delivered", color: "#4fc88a", type: "completed" },
      { key: "cancelled", name: "Cancelled", color: "#f56f6f", type: "cancelled" },
    ],
    labels: [
      { name: "Design", color: "#b66dff" },
      { name: "Development", color: "#6e8ffb" },
      { name: "Content", color: "#4fc88a" },
      { name: "Revision", color: "#f2b84b" },
    ],
    fields: [
      { key: "client", name: "Client", type: "text" },
      { key: "revision-round", name: "Revision round", type: "select", options: ["Round 1", "Round 2", "Round 3", "Final"] },
    ],
    deliverables: [],
    checklist: ["Brief received and confirmed", "Internal review done", "Client sign-off received"],
  },
  ...useCaseWorkflows,
];

export function findWorkflowTemplate(id: string) {
  return workflowTemplates.find((template) => template.id === id);
}

export function checklistPromptFor(templateId: string | null | undefined, text: string) {
  return templateId ? findWorkflowTemplate(templateId)?.checklistPrompts?.[text] : undefined;
}

export const deliverableStateLabels: Record<DeliverableState, string> = {
  missing: "Missing",
  in_progress: "In progress",
  ready: "Ready",
  signed: "Signed",
};
