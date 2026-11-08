import type { StatusType } from "@peregrine/types";
import type { WorkflowTemplate } from "./templates";

const colors = { gray: "#8b8d98", blue: "#6e8ffb", yellow: "#f2b84b", purple: "#b66dff", teal: "#3fb7c6", pink: "#e879b9", green: "#4fc88a", red: "#f56f6f" };
type Color = keyof typeof colors;

/** Status key = lower-case name with dashes, e.g. "In Development" → "in-development". Example tasks refer to these keys. */
export const statusKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function workflow(
  id: string,
  name: string,
  description: string,
  statuses: Array<[string, StatusType, Color]>,
  labels: Array<[string, Color]>,
  fields: Array<{ name: string; options?: string[] }> = [],
  checklist: string[] = [],
): WorkflowTemplate {
  return {
    id,
    name,
    description,
    statuses: statuses.map(([statusName, type, color]) => ({ key: statusKey(statusName), name: statusName, color: colors[color], type })),
    labels: labels.map(([labelName, color]) => ({ name: labelName, color: colors[color] })),
    fields: fields.map((field) => ({ key: statusKey(field.name), name: field.name, type: field.options ? "select" : "text", options: field.options })),
    deliverables: [],
    checklist,
  };
}

// Status sets follow the usual practice for each kind of work. Each has a backlog and a completed status,
// and a cancelled one for work that is dropped, so Reports and Timeline behave the same everywhere.
export const useCaseWorkflows: WorkflowTemplate[] = [
  workflow("content", "Content management", "Open → Concept → In Development → In Review → Published. Good for editorial and content calendars.",
    [["Open", "backlog", "gray"], ["Concept", "backlog", "blue"], ["In Development", "started", "yellow"], ["In Review", "started", "purple"], ["Published", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Blog", "green"], ["Video", "pink"], ["Newsletter", "yellow"], ["Social", "blue"]],
    [{ name: "Content type", options: ["Blog post", "Video", "Newsletter", "Social post", "Case study"] }, { name: "Publish channel" }]),
  workflow("community", "Community", "Ideas → Planning → Promoting → Live → Follow-up → Done. Good for events, programs and member engagement.",
    [["Ideas", "backlog", "gray"], ["Planning", "backlog", "blue"], ["Promoting", "started", "yellow"], ["Live", "started", "pink"], ["Follow-up", "started", "purple"], ["Done", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Event", "pink"], ["Moderation", "red"], ["Newsletter", "yellow"], ["Ambassador", "blue"]],
    [{ name: "Platform", options: ["Discord", "Slack", "Forum", "In person", "Online event"] }, { name: "Expected attendees" }]),
  workflow("creative", "Creative & design", "Requested → Briefed → In Design → Internal Review → Revisions → Approved. Good for design requests and asset production.",
    [["Requested", "backlog", "gray"], ["Briefed", "backlog", "blue"], ["In Design", "started", "yellow"], ["Internal Review", "started", "purple"], ["Revisions", "started", "pink"], ["Approved", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Branding", "purple"], ["Illustration", "pink"], ["Video", "blue"], ["Print", "yellow"]],
    [{ name: "Asset type", options: ["Logo", "Social graphic", "Presentation", "Video", "Print"] }, { name: "Dimensions" }],
    ["Brief confirmed", "Files exported in the right formats", "Approver signed off"]),
  workflow("finance", "Finance & accounting", "To Do → In Preparation → Under Review → Approved → Posted. Good for invoices, expenses and month-end close.",
    [["To Do", "backlog", "gray"], ["In Preparation", "started", "yellow"], ["Under Review", "started", "purple"], ["Approved", "started", "teal"], ["Posted", "completed", "green"], ["Rejected", "cancelled", "red"]],
    [["Month-end", "purple"], ["Payable", "yellow"], ["Receivable", "green"], ["Audit", "red"]],
    [{ name: "Entry type", options: ["Invoice", "Expense", "Reconciliation", "Report", "Tax"] }, { name: "Amount" }],
    ["Supporting documents attached", "Reviewed by a second person"]),
  workflow("hr", "HR & recruiting", "Applied → Screening → Interview → Offer → Hired. Good for hiring pipelines and onboarding.",
    [["Applied", "backlog", "gray"], ["Screening", "started", "blue"], ["Interview", "started", "yellow"], ["Offer", "started", "purple"], ["Hired", "completed", "green"], ["Rejected", "cancelled", "red"]],
    [["Recruiting", "blue"], ["Onboarding", "green"], ["Policy", "yellow"], ["Benefits", "pink"]],
    [{ name: "Role" }, { name: "Source", options: ["Referral", "Job board", "LinkedIn", "Agency", "Website"] }]),
  workflow("it", "IT service desk", "New → Triaged → In Progress → Waiting on User → Resolved. Good for tickets, access requests and changes.",
    [["New", "backlog", "gray"], ["Triaged", "backlog", "blue"], ["In Progress", "started", "yellow"], ["Waiting on User", "started", "purple"], ["Resolved", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Incident", "red"], ["Request", "blue"], ["Change", "yellow"], ["Problem", "pink"]],
    [{ name: "Category", options: ["Access", "Hardware", "Software", "Network", "Security"] }, { name: "Impact", options: ["Low", "Medium", "High"] }]),
  workflow("operations", "Operations", "Requested → Planned → In Progress → On Hold → Completed. Good for recurring processes, vendors and facilities.",
    [["Requested", "backlog", "gray"], ["Planned", "backlog", "blue"], ["In Progress", "started", "yellow"], ["On Hold", "started", "pink"], ["Completed", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Process", "blue"], ["Vendor", "yellow"], ["Facilities", "teal"], ["Compliance", "purple"]],
    [{ name: "Vendor" }, { name: "Cost" }]),
  workflow("pmo", "PMO / project management", "Proposed → Approved → Planning → Executing → Monitoring → Closed. Good for portfolio and delivery governance.",
    [["Proposed", "backlog", "gray"], ["Approved", "backlog", "blue"], ["Planning", "started", "yellow"], ["Executing", "started", "purple"], ["Monitoring", "started", "teal"], ["Closed", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Risk", "red"], ["Milestone", "purple"], ["Deliverable", "green"], ["Change request", "yellow"]],
    [{ name: "Health", options: ["Green", "Amber", "Red"] }, { name: "Sponsor" }]),
  workflow("personal", "Personal use", "Inbox → To Do → Doing → Waiting → Done. Good for your own tasks, habits and goals.",
    [["Inbox", "backlog", "gray"], ["To Do", "backlog", "blue"], ["Doing", "started", "yellow"], ["Waiting", "started", "purple"], ["Done", "completed", "green"], ["Dropped", "cancelled", "red"]],
    [["Home", "yellow"], ["Health", "green"], ["Learning", "blue"], ["Money", "pink"]]),
  workflow("professional", "Professional services", "Scoping → Proposal Sent → In Delivery → Client Review → Delivered. Good for consulting and engagements.",
    [["Scoping", "backlog", "gray"], ["Proposal Sent", "backlog", "blue"], ["In Delivery", "started", "yellow"], ["Client Review", "started", "purple"], ["Delivered", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Consulting", "blue"], ["Workshop", "yellow"], ["Report", "green"], ["Admin", "gray"]],
    [{ name: "Client" }, { name: "Billing", options: ["Fixed fee", "Time & materials", "Retainer"] }],
    ["Scope agreed in writing", "Deliverable reviewed internally", "Client acceptance received"]),
  workflow("support", "Customer support", "New → Open → Pending Customer → Escalated → Solved. Good for tickets and customer requests.",
    [["New", "backlog", "gray"], ["Open", "started", "blue"], ["Pending Customer", "started", "purple"], ["Escalated", "started", "pink"], ["Solved", "completed", "green"], ["Closed", "cancelled", "red"]],
    [["Bug", "red"], ["Question", "blue"], ["Billing", "yellow"], ["Feature request", "green"]],
    [{ name: "Channel", options: ["Email", "Chat", "Phone", "Social"] }, { name: "Customer" }]),
  workflow("general", "General", "To Do → In Progress → In Review → Done. A neutral starting point for any kind of work.",
    [["To Do", "backlog", "gray"], ["In Progress", "started", "yellow"], ["In Review", "started", "purple"], ["Done", "completed", "green"], ["Cancelled", "cancelled", "red"]],
    [["Important", "red"], ["Idea", "blue"], ["Admin", "gray"]]),
];
