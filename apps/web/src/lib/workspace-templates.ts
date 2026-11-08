import type { IssuePriority, ProjectStatus } from "@peregrine/types";

export type WorkspaceTemplateId =
  | "software" | "marketing" | "sales" | "agency"
  | "content" | "community" | "creative" | "finance" | "hr" | "it" | "operations" | "pmo" | "personal" | "professional" | "support" | "general";

export type ExampleTask = {
  title: string;
  description: string;
  /** Key of a status in the template's workflow (see `lib/workflow/templates.ts`). */
  statusKey: string;
  priority: IssuePriority;
  labels: string[];
  dueInDays?: number;
};

export type ExampleProject = {
  name: string;
  description: string;
  status: ProjectStatus;
  targetInDays: number;
  tasks: ExampleTask[];
};

export type WorkspaceTemplate = {
  id: WorkspaceTemplateId;
  name: string;
  description: string;
  /** Workflow template that supplies statuses, labels and custom fields. */
  workflowTemplateId: string;
  team: { name: string; identifier: string };
  /** Seed a first two-week sprint. Only sprint-based teams get one. */
  sprint: boolean;
  projects: ExampleProject[];
};

/** Label put on every example task so people can find and clear them. */
export const exampleLabel = { name: "Example", color: "#8b8d98" };
export const exampleProjectNote = "Example project — safe to delete.";

export const defaultWorkspaceTemplateId: WorkspaceTemplateId = "software";


type P = ExampleTask["priority"];
const task = (title: string, description: string, statusKey: string, priority: P, labels: string[], dueInDays?: number): ExampleTask => ({ title, description, statusKey, priority, labels, dueInDays });
function simple(
  id: WorkspaceTemplateId, name: string, description: string, team: { name: string; identifier: string },
  project: { name: string; description: string; targetInDays: number }, tasks: ExampleTask[],
): WorkspaceTemplate {
  return { id, name, description, workflowTemplateId: id, team, sprint: false, projects: [{ ...project, status: "In Progress", tasks }] };
}

export const workspaceTemplates: WorkspaceTemplate[] = [
  {
    id: "software",
    name: "Engineering & Product",
    description: "Sprints, a Kanban board and bug tracking for a product or engineering team.",
    workflowTemplateId: "default",
    team: { name: "Engineering", identifier: "ENG" },
    sprint: true,
    projects: [
      {
        name: "Website relaunch",
        description: "New marketing site with faster pages and a simpler sign-up.",
        status: "In Progress",
        targetInDays: 45,
        tasks: [
          { title: "Audit current page speed", description: "Measure the slowest pages and list the biggest wins.", statusKey: "done", priority: "Medium", labels: ["Platform"] },
          { title: "Design the new homepage", description: "Wireframe the hero, pricing summary and sign-up call to action.", statusKey: "in-progress", priority: "High", labels: ["Polish"], dueInDays: 7 },
          { title: "Fix broken contact form on mobile", description: "The submit button is hidden behind the keyboard on small screens.", statusKey: "ready", priority: "Urgent", labels: ["Bug"], dueInDays: 3 },
          { title: "Set up analytics events", description: "Track sign-up starts and completions.", statusKey: "backlog", priority: "Low", labels: ["Growth"] },
        ],
      },
    ],
  },
  {
    id: "marketing",
    name: "Marketing",
    description: "Plan content, track each piece from idea to published, and keep campaigns on schedule.",
    workflowTemplateId: "marketing",
    team: { name: "Marketing", identifier: "MKT" },
    sprint: false,
    projects: [
      {
        name: "Q1 launch campaign",
        description: "Announce the new product line across social, email and the blog.",
        status: "In Progress",
        targetInDays: 30,
        tasks: [
          { title: "Write launch announcement post", description: "Around 600 words with one customer quote.", statusKey: "in-production", priority: "High", labels: ["Blog"], dueInDays: 5 },
          { title: "Design three social carousels", description: "One per key feature. Share drafts in the comments.", statusKey: "in-review", priority: "Medium", labels: ["Social"], dueInDays: 8 },
          { title: "Schedule launch email", description: "Segment by existing customers and new leads.", statusKey: "briefed", priority: "High", labels: ["Email"], dueInDays: 12 },
          { title: "Brainstorm paid ad angles", description: "Collect five hooks to test.", statusKey: "ideas", priority: "Low", labels: ["Paid Ads"] },
        ],
      },
    ],
  },
  {
    id: "sales",
    name: "Sales & CRM",
    description: "Move every deal through a pipeline from first contact to won or lost.",
    workflowTemplateId: "sales",
    team: { name: "Sales", identifier: "SAL" },
    sprint: false,
    projects: [
      {
        name: "Enterprise pipeline",
        description: "Deals with teams of 50 people or more.",
        status: "In Progress",
        targetInDays: 60,
        tasks: [
          { title: "Acme Corp: intro call", description: "Inbound from the pricing page. Confirm team size and timeline.", statusKey: "contacted", priority: "High", labels: ["Inbound"], dueInDays: 2 },
          { title: "Globex: send proposal", description: "Include the annual plan and onboarding support.", statusKey: "proposal", priority: "Urgent", labels: ["Outbound"], dueInDays: 4 },
          { title: "Initech: negotiate renewal terms", description: "They asked for a multi-year discount.", statusKey: "negotiation", priority: "Medium", labels: ["Partner"], dueInDays: 10 },
          { title: "Umbrella: new lead from webinar", description: "Qualify before booking a demo.", statusKey: "lead", priority: "Low", labels: ["Inbound"] },
        ],
      },
    ],
  },
  {
    id: "agency",
    name: "Agency & client work",
    description: "One project per client, with a brief, client review and revision tracking.",
    workflowTemplateId: "agency",
    team: { name: "Projects", identifier: "PRJ" },
    sprint: false,
    projects: [
      {
        name: "Client: Acme rebrand",
        description: "New logo, brand guide and landing page for Acme.",
        status: "In Progress",
        targetInDays: 40,
        tasks: [
          { title: "Collect brand brief", description: "Goals, audience, competitors and examples they like.", statusKey: "delivered", priority: "Medium", labels: ["Content"] },
          { title: "Logo concepts, round 1", description: "Present three directions.", statusKey: "client-review", priority: "High", labels: ["Design"], dueInDays: 3 },
          { title: "Build landing page", description: "Follow the approved layout.", statusKey: "in-progress", priority: "High", labels: ["Development"], dueInDays: 14 },
          { title: "Apply feedback to colour palette", description: "Client wants warmer tones.", statusKey: "brief", priority: "Medium", labels: ["Revision"], dueInDays: 6 },
        ],
      },
    ],
  },
  simple("content", "Content management", "Move every article, video and newsletter from open request to published.", { name: "Content", identifier: "CNT" },
    { name: "Editorial calendar", description: "This quarter's posts, videos and newsletters.", targetInDays: 30 }, [
      task("Publish: 5 tips for remote teams", "A 900-word blog post with two examples.", "published", "Medium", ["Blog"]),
      task("Write the March newsletter", "Roundup of releases and one customer story.", "in-development", "High", ["Newsletter"], 6),
      task("Review product walkthrough video", "Check captions and the call to action.", "in-review", "High", ["Video"], 3),
      task("Pitch: customer case study", "Outline questions and pick a customer.", "concept", "Low", ["Blog"]),
    ]),
  simple("community", "Community", "Plan events, programs and member engagement from idea to follow-up.", { name: "Community", identifier: "COM" },
    { name: "Spring community events", description: "Meetups, AMAs and the member spotlight series.", targetInDays: 45 }, [
      task("Host live AMA with the founders", "Collect questions in advance.", "promoting", "High", ["Event"], 8),
      task("Moderator onboarding guide", "Rules, escalation steps and tone examples.", "planning", "Medium", ["Moderation"], 14),
      task("Send follow-up to meetup attendees", "Thank-you note, recording and survey.", "follow-up", "Medium", ["Newsletter"], 2),
      task("Idea: ambassador program", "Draft benefits and selection criteria.", "ideas", "Low", ["Ambassador"]),
    ]),
  simple("creative", "Creative & design", "Take design requests through brief, design, review and approval.", { name: "Design", identifier: "CRE" },
    { name: "Brand refresh", description: "New logo usage, templates and social graphics.", targetInDays: 40 }, [
      task("Social media template pack", "Five templates in the new colours.", "in-design", "High", ["Branding"], 7),
      task("Event poster for the spring launch", "A2 print size with bleed.", "internal-review", "Medium", ["Print"], 4),
      task("Explainer video storyboard", "Ten frames and a short script.", "briefed", "Medium", ["Video"], 10),
      task("Update logo files for the website", "Export SVG and PNG in light and dark.", "approved", "Low", ["Branding"]),
    ]),
  simple("finance", "Finance & accounting", "Track invoices, expenses and the month-end close through review to posting.", { name: "Finance", identifier: "FIN" },
    { name: "Month-end close", description: "Checklist for closing the books each month.", targetInDays: 10 }, [
      task("Reconcile bank accounts", "Match statements to the ledger.", "in-preparation", "High", ["Month-end"], 3),
      task("Approve vendor invoices over limit", "Needs a second approver.", "under-review", "Urgent", ["Payable"], 2),
      task("Send overdue invoice reminders", "Customers more than 30 days late.", "to-do", "Medium", ["Receivable"], 5),
      task("Post accrued expenses", "Include utilities and subscriptions.", "posted", "Low", ["Month-end"]),
    ]),
  simple("hr", "HR & recruiting", "Run a hiring pipeline from application to offer and onboarding.", { name: "People", identifier: "HR" },
    { name: "Hiring: Product Designer", description: "Open role to fill within eight weeks.", targetInDays: 56 }, [
      task("Maya L. — portfolio review", "Strong case studies. Book a call.", "screening", "High", ["Recruiting"], 2),
      task("Dani R. — panel interview", "Design exercise with two panelists.", "interview", "High", ["Recruiting"], 5),
      task("Sam K. — send offer letter", "Confirm salary range with finance.", "offer", "Urgent", ["Recruiting"], 1),
      task("Prepare onboarding plan", "Laptop, accounts and first-week schedule.", "applied", "Medium", ["Onboarding"], 20),
    ]),
  simple("it", "IT service desk", "Triage tickets, access requests and changes until they are resolved.", { name: "IT", identifier: "IT" },
    { name: "Service desk", description: "Everyday tickets from staff.", targetInDays: 30 }, [
      task("Can't log in to the VPN", "Error after the password reset.", "in-progress", "Urgent", ["Incident"], 1),
      task("New laptop for a new joiner", "Standard developer build.", "triaged", "Medium", ["Request"], 5),
      task("Schedule firewall rule change", "Needs approval before the weekend window.", "waiting-on-user", "High", ["Change"], 4),
      task("Printer on floor 2 keeps jamming", "Third report this month.", "new", "Low", ["Problem"]),
    ]),
  simple("operations", "Operations", "Plan processes, vendors and facility work and see what is on hold.", { name: "Operations", identifier: "OPS" },
    { name: "Office and vendor management", description: "Recurring operations work for the quarter.", targetInDays: 60 }, [
      task("Renew office internet contract", "Compare two providers.", "in-progress", "High", ["Vendor"], 9),
      task("Document the onboarding process", "Checklist for each department.", "planned", "Medium", ["Process"], 14),
      task("Annual fire safety inspection", "Waiting on the inspector's date.", "on-hold", "Medium", ["Facilities", "Compliance"], 20),
      task("Request: standing desks for the team", "Collect quotes.", "requested", "Low", ["Facilities"]),
    ]),
  simple("pmo", "PMO / project management", "Govern a portfolio of projects through approval, execution and closure.", { name: "PMO", identifier: "PMO" },
    { name: "Project portfolio", description: "Track proposals and running projects with health status.", targetInDays: 90 }, [
      task("Customer portal — project plan", "Baseline schedule and budget.", "planning", "High", ["Deliverable"], 10),
      task("ERP upgrade — steering committee update", "Summarize risks and next milestone.", "executing", "High", ["Milestone"], 7),
      task("Data migration risk register", "Add three new risks with owners.", "monitoring", "Medium", ["Risk"], 5),
      task("Proposal: warehouse automation", "Business case for approval.", "proposed", "Medium", ["Change request"]),
    ]),
  simple("personal", "Personal use", "A simple board for your own tasks, habits and goals.", { name: "Personal", identifier: "ME" },
    { name: "This month", description: "Things I want to get done.", targetInDays: 30 }, [
      task("Book dentist appointment", "Check the insurance card.", "to-do", "Medium", ["Health"], 3),
      task("Finish online course module 3", "One hour each evening.", "doing", "Medium", ["Learning"], 10),
      task("Wait for the landlord's reply", "Follow up on Friday.", "waiting", "Low", ["Home"], 5),
      task("Review monthly budget", "Set aside savings.", "inbox", "Low", ["Money"]),
    ]),
  simple("professional", "Professional services", "Manage client engagements from scoping to delivery and acceptance.", { name: "Engagements", identifier: "SVC" },
    { name: "Client: Northwind advisory", description: "Three-month process improvement engagement.", targetInDays: 90 }, [
      task("Kick-off workshop", "Agree goals and stakeholders.", "delivered", "Medium", ["Workshop"]),
      task("Current-state assessment report", "Interviews plus a short findings deck.", "in-delivery", "High", ["Report"], 12),
      task("Send proposal for phase 2", "Include two pricing options.", "proposal-sent", "High", ["Consulting"], 6),
      task("Prepare monthly invoice", "Time and materials for the last month.", "scoping", "Low", ["Admin"], 8),
    ]),
  simple("support", "Customer support", "Work tickets from new to solved and escalate the hard ones.", { name: "Support", identifier: "SUP" },
    { name: "Customer tickets", description: "Incoming customer requests.", targetInDays: 30 }, [
      task("Customer can't export their report", "Reproduced on the latest version.", "escalated", "Urgent", ["Bug"], 1),
      task("How do I add a teammate?", "Send the invite guide.", "open", "Low", ["Question"], 1),
      task("Double charge on invoice", "Waiting for the customer's statement.", "pending-customer", "High", ["Billing"], 2),
      task("Request: dark mode", "Log it on the product board.", "new", "Low", ["Feature request"]),
    ]),
  simple("general", "Other / blank", "A neutral board with a few examples, for any other kind of work.", { name: "Team", identifier: "GEN" },
    { name: "Getting started", description: "Replace these examples with your own work.", targetInDays: 30 }, [
      task("Invite your teammates", "Open Settings → Members.", "to-do", "Medium", ["Admin"], 2),
      task("Create your first real task", "Press C anywhere.", "in-progress", "High", ["Important"], 1),
      task("Rename statuses to match your process", "Settings → Workflow.", "in-review", "Low", ["Idea"]),
      task("Delete the example tasks", "Filter by the Example label.", "done", "Low", ["Admin"]),
    ]),
];

export function findWorkspaceTemplate(id: string | null | undefined) {
  return workspaceTemplates.find((template) => template.id === id);
}

export const workspaceTemplateIds = workspaceTemplates.map((template) => template.id) as [WorkspaceTemplateId, ...WorkspaceTemplateId[]];

/** Suggested job titles per template. Labels only; they never grant permissions. */
const jobTitlesByTemplate: Record<WorkspaceTemplateId, string[]> = {
  software: ["Product Manager", "Engineering Manager", "Designer", "DevOps Engineer"],
  marketing: ["Marketing Manager", "Content Marketer", "Social Media Manager", "Designer", "Performance Marketer"],
  sales: ["Account Executive", "Sales Development Rep", "Sales Manager", "Customer Success Manager"],
  agency: ["Account Manager", "Creative Director", "Project Manager", "Designer", "Developer"],
  content: ["Editor", "Writer", "Content Strategist", "Video Producer", "SEO Specialist"],
  community: ["Community Manager", "Moderator", "Event Coordinator", "Developer Advocate"],
  creative: ["Creative Director", "Art Director", "Graphic Designer", "Illustrator", "Motion Designer"],
  finance: ["Accountant", "Controller", "Finance Manager", "Accounts Payable Clerk", "Approver"],
  hr: ["Recruiter", "Hiring Manager", "HR Partner", "People Operations", "Talent Coordinator"],
  it: ["IT Support", "Systems Administrator", "Security Analyst", "Network Engineer", "Service Desk Lead"],
  operations: ["Operations Manager", "Office Manager", "Procurement Specialist", "Facilities Coordinator"],
  pmo: ["PMO Lead", "Program Manager", "Project Manager", "Business Analyst", "Sponsor"],
  personal: [],
  professional: ["Consultant", "Engagement Manager", "Partner", "Analyst", "Trainer"],
  support: ["Support Agent", "Support Lead", "Escalation Engineer", "Customer Success Manager"],
  general: ["Manager", "Coordinator", "Specialist", "Analyst"],
};

/** Title suggestions for the workflows a workspace's teams use, deduplicated. Falls back to the general list. */
export function jobTitleSuggestions(workflowTemplateIds: Array<string | null | undefined>) {
  const ids = new Set(workflowTemplateIds.filter((id): id is string => !!id));
  const titles = workspaceTemplates.filter((template) => ids.has(template.workflowTemplateId)).flatMap((template) => jobTitlesByTemplate[template.id]);
  return [...new Set(titles.length ? titles : jobTitlesByTemplate.general)].sort((a, b) => a.localeCompare(b));
}
