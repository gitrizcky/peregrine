"use client";

import { ClassificationSettings } from "./classification-settings";
import { MoveTeam } from "./move-team";
import { TeamInvitations } from "./team-invitations";
import { ReplayTour } from "./replay-tour";
import type { Label, Role, StatusType, Team, TeamMember, User, WorkflowStatus } from "@peregrine/types";
import { Archive, Building2, CreditCard, FileCheck2, Hash, Mail, Plus, RotateCcw, Save, ShieldCheck, Tags, Trash2, Users, Workflow } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ClickUpImportPanel } from "@/components/import/clickup-import-panel";
import { TrelloImportPanel } from "@/components/import/trello-import-panel";
import { MemberJobRole } from "./member-job-role";
import { MemberJobTitle } from "./member-job-title";
import { useAnyTeamEstimation } from "@/hooks/use-team-estimation";
import { RemoveMember } from "./remove-member";
import { StatusOrder } from "./status-order";
import { ApplyTemplateButton, CustomFieldsEditor, DeliverablesEditor, TemplateSelect } from "./workflow-settings";
import { defaultTemplateId, findWorkflowTemplate } from "@/lib/workflow/templates";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader, PageSkeleton, Panel } from "@/components/ui/page";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const statusTypes: StatusType[] = ["backlog", "started", "completed", "cancelled"];
const swatches = [
  { value: "#8b949e", name: "Grey" },
  { value: "#6e8cff", name: "Blue" },
  { value: "#f2c94c", name: "Yellow" },
  { value: "#2ecc71", name: "Green" },
  { value: "#eb5757", name: "Red" },
  { value: "#bb86fc", name: "Purple" },
];
const sections = [
  { id: "workspace", label: "Workspace", icon: Building2 },
  { id: "billing", label: "Plan & billing", icon: CreditCard },
  { id: "members", label: "Members", icon: ShieldCheck },
  { id: "teams", label: "Teams", icon: Users },
  { id: "import", label: "Import", icon: Archive },
] as const;

export function SettingsPanel({ reportingSettings, billing }: { reportingSettings?: React.ReactNode; billing?: React.ReactNode }) {
  const anyTeamEstimates = useAnyTeamEstimation();
  const ready = useWorkspaceReady();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const labels = useWorkspaceStore((state) => state.labels);
  const users = useWorkspaceStore((state) => state.users);
  const createTeam = useWorkspaceStore((state) => state.createTeam);
  const [teamName, setTeamName] = useState("");
  const [teamIdentifier, setTeamIdentifier] = useState("");
  const [teamTemplateId, setTeamTemplateId] = useState(defaultTemplateId);
  const [activeSection, setActiveSection] = useState<string>("workspace");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Highlight the section nearest the top of the scroll area.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !ready) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { root, rootMargin: "0px 0px -60% 0px" },
    );
    for (const section of sections) {
      const node = root.querySelector(`#${section.id}`);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [ready]);

  function submitTeam() {
    const identifier = teamIdentifier.trim().toUpperCase();
    const name = teamName.trim();

    if (!name || !identifier) {
      return;
    }

    createTeam({ workspaceId: workspace.id, name, identifier, templateId: teamTemplateId });
    setTeamName("");
    setTeamIdentifier("");
    setTeamTemplateId(defaultTemplateId);
  }

  if (!ready) {
    return <PageSkeleton variant="settings" />;
  }

  return (
    <div ref={scrollRef} className="workspace-scroll h-full overflow-y-auto scroll-smooth">
      <PageHeader title="Settings" description={`Manage ${workspace.name}, its members, and team workflows.`} />

      <div className="px-4 pb-10 sm:px-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <nav
          aria-label="Settings sections"
          className="sticky top-0 z-20 -mx-4 mb-4 border-b border-border bg-background/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-6 lg:mx-0 lg:mb-0 lg:self-start lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
        >
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {sections.map((section) => (
              <li key={section.id} className="shrink-0">
                <a
                  href={`#${section.id}`}
                  aria-current={activeSection === section.id ? "true" : undefined}
                  onClick={() => setActiveSection(section.id)}
                  className={cn(
                    "flex h-11 items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors duration-150 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-10",
                    activeSection === section.id && "bg-accent font-medium text-accent-foreground hover:bg-accent",
                  )}
                >
                  <section.icon className={cn("size-4", activeSection === section.id && "text-primary")} />
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-8">
          <section id="workspace" aria-labelledby="workspace-heading" className="scroll-mt-20 lg:scroll-mt-6">
            <SectionHeading id="workspace-heading" title="Workspace" description="General details for this workspace." />
            <Panel className="grid gap-4 p-4 sm:p-5 md:grid-cols-2">
              <Field label="Workspace name" htmlFor="workspace-name">
                <Input id="workspace-name" value={workspace.name} readOnly />
              </Field>
              <Field label="URL slug" htmlFor="workspace-slug" hint="Used in every workspace link.">
                <Input id="workspace-slug" value={workspace.slug} readOnly className="font-mono" />
              </Field>
            </Panel>
            {reportingSettings}
            <ClassificationSettings />
            <ReplayTour />
          </section>

          <section id="billing" aria-labelledby="billing-heading" className="scroll-mt-20 lg:scroll-mt-6">
            <SectionHeading id="billing-heading" title="Plan & billing" description="Your plan, member limit, and orders. Prices are in Rupiah." />
            {billing}
          </section>

          <section id="members" aria-labelledby="members-heading" className="scroll-mt-20 lg:scroll-mt-6">
            <SectionHeading
              id="members-heading"
              title="Members"
              description={`${users.length} ${users.length === 1 ? "person has" : "people have"} access to this workspace.`}
            />
            <Panel className="overflow-clip">
              <ul>
                {users.map((user) => (
                  <li key={user.id} className="flex min-h-14 flex-wrap items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0 sm:px-5">
                    <UserAvatar user={user} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                    <RoleBadge role={user.workspaceRole ?? "Member"} />
                    <MemberJobTitle user={user} />
                    {anyTeamEstimates && <MemberJobRole user={user} />}
                    <RemoveMember user={user} />
                  </li>
                ))}
              </ul>
            </Panel>
          </section>

          <section id="teams" aria-labelledby="teams-heading" className="scroll-mt-20 lg:scroll-mt-6">
            <SectionHeading id="teams-heading" title="Teams" description="Each team has its own members, workflow, and labels." />
            <Panel className="p-4 sm:p-5">
              <form
                className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem] sm:items-end xl:grid-cols-[minmax(0,1fr)_8rem_13rem_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitTeam();
                }}
              >
                <Field label="New team name" htmlFor="new-team-name">
                  <Input id="new-team-name" placeholder="Design" value={teamName} onChange={(event) => setTeamName(event.target.value)} />
                </Field>
                <Field label="Identifier" htmlFor="new-team-identifier">
                  <Input
                    id="new-team-identifier"
                    className="font-mono uppercase"
                    placeholder="DES"
                    value={teamIdentifier}
                    onChange={(event) => setTeamIdentifier(event.target.value.toUpperCase().slice(0, 5))}
                  />
                </Field>
                <Field label="Workflow" htmlFor="new-team-template">
                  <TemplateSelect id="new-team-template" value={teamTemplateId} onChange={setTeamTemplateId} />
                </Field>
                <Button type="submit" className="gap-2" disabled={!teamName.trim() || !teamIdentifier.trim()}>
                  <Plus className="size-4" />
                  Create team
                </Button>
              </form>
            </Panel>
            <div className="mt-4 space-y-4">
              {teams.map((team) => (
                <TeamEditor
                  key={team.id}
                  team={team}
                  statuses={statuses.filter((status) => status.teamId === team.id && status.workflowScope !== "epic")}
                  labels={labels.filter((label) => label.teamId === team.id)}
                  teamMembers={teamMembers.filter((member) => member.teamId === team.id)}
                  users={users}
                />
              ))}
            </div>
          </section>
          <section id="import" aria-labelledby="import-heading" className="scroll-mt-20 lg:scroll-mt-6">
            <SectionHeading id="import-heading" title="Import" description="Move task data from ClickUp or Trello into a team." />
            <div className="space-y-4">
              <ClickUpImportPanel />
              <TrelloImportPanel />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="text-lg leading-7 font-semibold tracking-tight">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function RoleBadge({ role }: { role: Role }) {
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 text-xs font-medium",
        role === "Admin" ? "border-primary/30 bg-accent text-accent-foreground" : "border-border text-muted-foreground",
      )}
    >
      {role}
    </span>
  );
}

function TeamEditor({
  labels,
  statuses,
  team,
  teamMembers,
  users,
}: {
  labels: Label[];
  statuses: WorkflowStatus[];
  team: Team;
  teamMembers: TeamMember[];
  users: User[];
}) {
  const updateTeam = useWorkspaceStore((state) => state.updateTeam);
  const deleteTeam = useWorkspaceStore((state) => state.deleteTeam);
  const teamFieldCount = useWorkspaceStore((state) => state.teamFields.filter((field) => field.teamId === team.id).length);
  const teamDeliverableCount = useWorkspaceStore((state) => state.teamDeliverables.filter((deliverable) => deliverable.teamId === team.id).length);
  const createStatus = useWorkspaceStore((state) => state.createStatus);
  const createLabel = useWorkspaceStore((state) => state.createLabel);
  const inviteTeamMember = useWorkspaceStore((state) => state.inviteTeamMember);
  const [name, setName] = useState(team.name);
  const [identifier, setIdentifier] = useState(team.identifier);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePending, setInvitePending] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("Member");
  const [inviteRefresh, setInviteRefresh] = useState(0);
  const [statusName, setStatusName] = useState("");
  const [statusColor, setStatusColor] = useState(swatches[1].value);
  const [statusType, setStatusType] = useState<StatusType>("backlog");
  const [labelName, setLabelName] = useState("");
  const [labelColor, setLabelColor] = useState(swatches[2].value);
  const prefix = `team-${team.id}`;

  function submitStatus() {
    if (!statusName.trim()) {
      return;
    }

    createStatus({ teamId: team.id, name: statusName.trim(), color: statusColor, type: statusType });
    setStatusName("");
  }

  function submitLabel() {
    if (!labelName.trim()) {
      return;
    }

    createLabel({ teamId: team.id, name: labelName.trim(), color: labelColor });
    setLabelName("");
  }

  async function submitInvite() {
    if (invitePending || !inviteName.trim() || !inviteEmail.trim()) return;
    setInvitePending(true);
    setInviteError("");
    setInviteMessage("");
    try {
      await inviteTeamMember({ teamId: team.id, name: inviteName.trim(), email: inviteEmail.trim(), role: inviteRole });
      setInviteMessage(`Invitation sent to ${inviteEmail.trim()}. They will appear as a member after accepting. To resend, invite the same email again.`);
      setInviteName("");
      setInviteEmail("");
      setInviteRole("Member");
      setInviteRefresh((value) => value + 1);
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : "The invitation could not be sent. Please try again.");
    } finally {
      setInvitePending(false);
    }
  }

  const teamUsers = teamMembers
    .map((member) => ({
      member,
      user: users.find((candidate) => candidate.id === member.userId),
    }))
    .filter((entry): entry is { member: TeamMember; user: User } => Boolean(entry.user));

  return (
    <Panel aria-label={`${team.name} team`} className={cn("overflow-clip", team.archived && "opacity-70")}>
      <div className="border-b border-border p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-accent font-mono text-xs font-semibold text-primary">{team.identifier}</span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold tracking-tight">{team.name}</h3>
            <p className="text-xs text-muted-foreground">{team.archived ? "Archived team" : `${teamUsers.length} members · ${statuses.length} statuses · ${labels.length} labels`}</p>
          </div>
        </div>
        <form
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            updateTeam(team.id, { name: name.trim(), identifier: identifier.trim().toUpperCase() });
          }}
        >
          <Field label="Team name" htmlFor={`${prefix}-name`}>
            <Input id={`${prefix}-name`} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Identifier" htmlFor={`${prefix}-identifier`}>
            <Input
              id={`${prefix}-identifier`}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value.toUpperCase().slice(0, 5))}
              className="font-mono uppercase"
            />
          </Field>
          <Button type="submit" variant="outline" className="gap-2">
            <Save className="size-4" />
            Save
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <MoveTeam teamId={team.id} teamName={team.name} />
          <Button type="button" variant="ghost" className="gap-2" onClick={() => updateTeam(team.id, { archived: !team.archived })}>
            {team.archived ? <RotateCcw className="size-4" /> : <Archive className="size-4" />}
            {team.archived ? "Restore team" : "Archive team"}
          </Button>
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm team deletion">
              <span className="text-sm text-muted-foreground">Delete {team.name} and its tasks?</span>
              <Button type="button" variant="destructive" className="gap-2" onClick={() => deleteTeam(team.id)}>
                <Trash2 className="size-4" />
                Confirm delete
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-4" />
              Delete team
            </Button>
          )}
        </div>
      </div>

      <TeamSubsection title="Members" icon={Users} meta={`${teamUsers.length} people`}>
        <ul className="overflow-hidden rounded-xl border border-border">
          {teamUsers.map(({ member, user }) => (
            <li key={member.userId} className="flex min-h-14 items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
              <UserAvatar user={user} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <RoleBadge role={member.role} />
            </li>
          ))}
          {!teamUsers.length && <li className="px-3 py-4 text-sm text-muted-foreground">No people are assigned to this team yet.</li>}
        </ul>
        <form
          className="mt-3 grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_auto]"
          aria-label={`Invite to ${team.name}`}
          onSubmit={(event) => {
            event.preventDefault();
            submitInvite();
          }}
        >
          <Input placeholder="Full name" required disabled={invitePending} aria-label="Invitee name" value={inviteName} onChange={(event) => setInviteName(event.target.value)} />
          <Input type="email" placeholder="name@company.com" required disabled={invitePending} aria-label="Invitee email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
          <NativeSelect disabled={invitePending} aria-label="Invitee role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as Role)}>
            <option value="Member">Member</option>
            <option value="Admin">Admin</option>
          </NativeSelect>
          <Button type="submit" variant="outline" className="gap-2" disabled={invitePending}>
            <Mail className="size-4" />
            {invitePending ? "Sending…" : "Invite"}
          </Button>
        </form>
        {inviteError && <p role="alert" className="mt-2 text-sm text-destructive">{inviteError}</p>}
        {inviteMessage && <p role="status" className="mt-2 text-sm text-muted-foreground">{inviteMessage}</p>}
        <TeamInvitations teamId={team.id} refreshKey={inviteRefresh} />
      </TeamSubsection>

      <TeamSubsection title="Workflow statuses" icon={Workflow} meta={`${statuses.length} statuses`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            Status name is shown on tasks. Workflow type groups statuses as backlog (not started), started (in progress), completed (finished), or cancelled for boards and reports. Task status menus follow the order below.
            {team.workflowTemplate && ` Template: ${findWorkflowTemplate(team.workflowTemplate)?.name ?? team.workflowTemplate}.`}
          </p>
          <ApplyTemplateButton team={team} statuses={statuses} />
        </div>
        <StatusOrder teamId={team.id} statuses={statuses} renderStatus={(status) => <StatusEditor status={status} />} />
        <form
          className="mt-3 grid gap-2 rounded-xl border border-dashed border-border p-2 md:grid-cols-[minmax(0,1fr)_8.5rem_auto_auto]"
          aria-label={`Add status to ${team.name}`}
          onSubmit={(event) => {
            event.preventDefault();
            submitStatus();
          }}
        >
          <Input placeholder="New status name" aria-label="New status name" value={statusName} onChange={(event) => setStatusName(event.target.value)} />
          <NativeSelect aria-label="New status type" value={statusType} onChange={(event) => setStatusType(event.target.value as StatusType)}>
            {statusTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </NativeSelect>
          <ColorSwatches label="New status color" value={statusColor} onChange={setStatusColor} />
          <Button type="submit" variant="outline">
            Add status
          </Button>
        </form>
      </TeamSubsection>

      <TeamSubsection title="Custom fields" icon={Hash} meta={`${teamFieldCount} fields`}>
        <CustomFieldsEditor team={team} statuses={statuses} />
      </TeamSubsection>

      <TeamSubsection title="Deliverables" icon={FileCheck2} meta={`${teamDeliverableCount} documents`}>
        <DeliverablesEditor team={team} statuses={statuses} />
      </TeamSubsection>

      <TeamSubsection title="Labels" icon={Tags} meta={`${labels.length} labels`}>
        <div className="space-y-2">
          {labels.map((label) => (
            <LabelEditor key={label.id} label={label} />
          ))}
          {!labels.length && <p className="text-sm text-muted-foreground">No labels yet.</p>}
        </div>
        <form
          className="mt-3 grid gap-2 rounded-xl border border-dashed border-border p-2 md:grid-cols-[minmax(0,1fr)_auto_auto]"
          aria-label={`Add label to ${team.name}`}
          onSubmit={(event) => {
            event.preventDefault();
            submitLabel();
          }}
        >
          <Input placeholder="New label name" aria-label="New label name" value={labelName} onChange={(event) => setLabelName(event.target.value)} />
          <ColorSwatches label="New label color" value={labelColor} onChange={setLabelColor} />
          <Button type="submit" variant="outline">
            Add label
          </Button>
        </form>
      </TeamSubsection>
    </Panel>
  );
}

function TeamSubsection({
  title,
  icon: Icon,
  meta,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  meta: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-border p-4 last:border-b-0 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon className="size-4 text-primary" />
        <h4 className="text-sm font-semibold">{title}</h4>
        <span className="ml-auto text-xs text-muted-foreground">{meta}</span>
      </div>
      {children}
    </div>
  );
}

function StatusEditor({ status }: { status: WorkflowStatus }) {
  const updateStatus = useWorkspaceStore((state) => state.updateStatus);
  const deleteStatus = useWorkspaceStore((state) => state.deleteStatus);
  const [name, setName] = useState(status.name);
  const [type, setType] = useState<StatusType>(status.type);
  const [color, setColor] = useState(status.color);

  return (
    <div className="grid items-center gap-2 rounded-xl border border-border bg-background/60 p-2 md:grid-cols-[minmax(0,1fr)_8.5rem_auto_auto]">
      <Input aria-label="Status name" value={name} onChange={(event) => setName(event.target.value)} />
      <NativeSelect aria-label={`${status.name} type`} value={type} onChange={(event) => setType(event.target.value as StatusType)}>
        {statusTypes.map((candidate) => (
          <option key={candidate} value={candidate}>
            {candidate}
          </option>
        ))}
      </NativeSelect>
      <ColorSwatches label={`${status.name} color`} value={color} onChange={setColor} />
      <div className="flex gap-1">
        <Button type="button" size="icon-sm" variant="outline" aria-label={`Save ${status.name}`} onClick={() => updateStatus(status.id, { name, type, color })}>
          <Save className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Delete ${status.name}`}
          onClick={() => deleteStatus(status.id)}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function LabelEditor({ label }: { label: Label }) {
  const updateLabel = useWorkspaceStore((state) => state.updateLabel);
  const deleteLabel = useWorkspaceStore((state) => state.deleteLabel);
  const [name, setName] = useState(label.name);
  const [color, setColor] = useState(label.color);

  return (
    <div className="grid items-center gap-2 rounded-xl border border-border bg-background/60 p-2 md:grid-cols-[minmax(0,1fr)_auto_auto]">
      <Input aria-label="Label name" value={name} onChange={(event) => setName(event.target.value)} />
      <ColorSwatches label={`${label.name} color`} value={color} onChange={setColor} />
      <div className="flex gap-1">
        <Button type="button" size="icon-sm" variant="outline" aria-label={`Save ${label.name}`} onClick={() => updateLabel(label.id, { name, color })}>
          <Save className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Delete ${label.name}`}
          onClick={() => deleteLabel(label.id)}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function ColorSwatches({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 items-center gap-1 rounded-lg border border-input bg-card px-2 md:h-10">
      {swatches.map((swatch) => (
        <button
          key={swatch.value}
          type="button"
          role="radio"
          aria-checked={value === swatch.value}
          aria-label={swatch.name}
          className={cn(
            "size-6 rounded-full ring-offset-2 ring-offset-card transition-shadow duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === swatch.value && "ring-2 ring-foreground/70",
          )}
          style={{ backgroundColor: swatch.value }}
          onClick={() => onChange(swatch.value)}
        />
      ))}
    </div>
  );
}
