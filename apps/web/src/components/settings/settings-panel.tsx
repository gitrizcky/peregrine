"use client";

import type { Label, Role, StatusType, Team, TeamMember, User, WorkflowStatus } from "@peregrine/types";
import { Archive, Mail, Plus, RotateCcw, Save, ShieldCheck, Trash2, Users } from "lucide-react";
import type { ComponentProps } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const statusTypes: StatusType[] = ["backlog", "started", "completed", "cancelled"];
const swatches = ["#8b949e", "#6e8cff", "#f2c94c", "#2ecc71", "#eb5757", "#bb86fc"];

export function SettingsPanel() {
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const labels = useWorkspaceStore((state) => state.labels);
  const users = useWorkspaceStore((state) => state.users);
  const createTeam = useWorkspaceStore((state) => state.createTeam);
  const [teamName, setTeamName] = useState("");
  const [teamIdentifier, setTeamIdentifier] = useState("");

  function submitTeam() {
    const identifier = teamIdentifier.trim().toUpperCase();
    const name = teamName.trim();

    if (!name || !identifier) {
      return;
    }

    createTeam({ workspaceId: workspace.id, name, identifier });
    setTeamName("");
    setTeamIdentifier("");
  }

  return (
    <div className="workspace-scroll h-full overflow-auto p-3 sm:p-4">
      <div className="mx-auto max-w-6xl space-y-4">
        <section className="rounded-lg border border-border/70 bg-card/90 p-4 shadow-sm">
          <h2 className="text-base font-semibold">Workspace</h2>
          <p className="mt-1 text-sm text-muted-foreground">Profile and local invite settings for {workspace.name}.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Input value={workspace.name} readOnly />
            <Input value={workspace.slug} readOnly className="font-mono" />
          </div>
        </section>

        <section className="rounded-lg border border-border/70 bg-card/90 p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            <h2 className="text-base font-semibold">Members</h2>
            <span className="ml-auto text-xs text-muted-foreground">{users.length} workspace members</span>
          </div>
          <div className="mt-4 divide-y divide-border/70 overflow-hidden rounded-lg border border-border/70 bg-background/45">
            {users.map((user, index) => (
              <div key={user.id} className="flex items-center gap-3 px-3 py-2">
                <span className="grid size-8 place-items-center rounded-full bg-white/[0.08] font-mono text-xs">
                  {user.avatarUrl}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                <span className="ml-auto text-xs text-muted-foreground">{index === 0 ? "Admin" : "Member"}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border/70 bg-card/90 p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold">Teams</h2>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px_auto]">
            <Input placeholder="Team name" value={teamName} onChange={(event) => setTeamName(event.target.value)} />
            <Input
              className="font-mono uppercase"
              placeholder="ENG"
              value={teamIdentifier}
              onChange={(event) => setTeamIdentifier(event.target.value.toUpperCase().slice(0, 5))}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitTeam();
              }}
            />
            <Button type="button" className="gap-2" onClick={submitTeam}>
              <Plus className="size-4" />
              Team
            </Button>
          </div>
          <div className="mt-4 space-y-4">
            {teams.map((team) => (
              <TeamEditor
                key={team.id}
                team={team}
                statuses={statuses.filter((status) => status.teamId === team.id)}
                labels={labels.filter((label) => label.teamId === team.id)}
                teamMembers={teamMembers.filter((member) => member.teamId === team.id)}
                users={users}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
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
  const createStatus = useWorkspaceStore((state) => state.createStatus);
  const createLabel = useWorkspaceStore((state) => state.createLabel);
  const inviteTeamMember = useWorkspaceStore((state) => state.inviteTeamMember);
  const [name, setName] = useState(team.name);
  const [identifier, setIdentifier] = useState(team.identifier);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("Member");
  const [statusName, setStatusName] = useState("");
  const [statusColor, setStatusColor] = useState(swatches[1]);
  const [statusType, setStatusType] = useState<StatusType>("backlog");
  const [labelName, setLabelName] = useState("");
  const [labelColor, setLabelColor] = useState(swatches[2]);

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

  function submitInvite() {
    if (!inviteName.trim() || !inviteEmail.trim()) {
      return;
    }

    inviteTeamMember({
      teamId: team.id,
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      role: inviteRole,
    });
    setInviteName("");
    setInviteEmail("");
    setInviteRole("Member");
  }

  const teamUsers = teamMembers
    .map((member) => ({
      member,
      user: users.find((candidate) => candidate.id === member.userId),
    }))
    .filter((entry): entry is { member: TeamMember; user: User } => Boolean(entry.user));

  return (
    <div className={cn("rounded-lg border border-border/70 bg-background/45 p-3", team.archived && "opacity-60")}>
      <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_120px_auto_auto_auto]">
        <Input value={name} onChange={(event) => setName(event.target.value)} />
        <Input
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value.toUpperCase().slice(0, 5))}
          className="font-mono uppercase"
        />
        <Button
          type="button"
          variant="secondary"
          className="gap-2"
          onClick={() => updateTeam(team.id, { name: name.trim(), identifier: identifier.trim().toUpperCase() })}
        >
          <Save className="size-4" />
          Save
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="gap-2"
          onClick={() => updateTeam(team.id, { archived: !team.archived })}
        >
          {team.archived ? <RotateCcw className="size-4" /> : <Archive className="size-4" />}
          {team.archived ? "Restore" : "Archive"}
        </Button>
        {confirmDelete ? (
          <div className="flex gap-1">
            <Button
              type="button"
              variant="destructive"
              className="gap-2"
              onClick={() => deleteTeam(team.id)}
            >
              <Trash2 className="size-4" />
              Confirm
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
            Delete
          </Button>
        )}
      </div>

      <Separator className="my-3" />

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Users className="size-4 text-primary" />
            Team members
          </h3>
          <span className="text-xs text-muted-foreground">{teamUsers.length} people</span>
        </div>
        <div className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border/70 bg-card/55">
          {teamUsers.map(({ member, user }) => (
            <div key={member.userId} className="flex items-center gap-3 px-3 py-2">
              <span className="grid size-8 place-items-center rounded-full bg-white/[0.08] font-mono text-xs">
                {user.avatarUrl}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <span className="ml-auto text-xs text-muted-foreground">{member.role}</span>
            </div>
          ))}
          {!teamUsers.length && (
            <div className="px-3 py-4 text-sm text-muted-foreground">No people are assigned to this team yet.</div>
          )}
        </div>
        <div className="mt-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px_auto]">
          <Input placeholder="Full name" value={inviteName} onChange={(event) => setInviteName(event.target.value)} />
          <Input
            type="email"
            placeholder="name@company.com"
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submitInvite();
            }}
          />
          <Select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as Role)}>
            <option value="Member">Member</option>
            <option value="Admin">Admin</option>
          </Select>
          <Button type="button" size="sm" className="gap-2" onClick={submitInvite}>
            <Mail className="size-4" />
            Invite
          </Button>
        </div>
      </div>

      <Separator className="my-3" />

      <div className="grid gap-4 xl:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">Workflow statuses</h3>
            <span className="text-xs text-muted-foreground">{statuses.length} statuses</span>
          </div>
          <div className="space-y-2">
            {statuses
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((status) => (
                <StatusEditor key={status.id} status={status} />
              ))}
          </div>
          <div className="mt-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_120px_96px_auto]">
            <Input
              placeholder="Status name"
              value={statusName}
              onChange={(event) => setStatusName(event.target.value)}
            />
            <Select value={statusType} onChange={(event) => setStatusType(event.target.value as StatusType)}>
              {statusTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
            <ColorSwatches value={statusColor} onChange={setStatusColor} />
            <Button type="button" size="sm" onClick={submitStatus}>
              Add
            </Button>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">Labels</h3>
            <span className="text-xs text-muted-foreground">{labels.length} labels</span>
          </div>
          <div className="space-y-2">
            {labels.map((label) => (
              <LabelEditor key={label.id} label={label} />
            ))}
          </div>
          <div className="mt-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_96px_auto]">
            <Input placeholder="Label name" value={labelName} onChange={(event) => setLabelName(event.target.value)} />
            <ColorSwatches value={labelColor} onChange={setLabelColor} />
            <Button type="button" size="sm" onClick={submitLabel}>
              Add
            </Button>
          </div>
        </div>
      </div>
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
    <div className="grid items-center gap-2 rounded-lg border border-border/70 bg-white/[0.03] p-2 lg:grid-cols-[minmax(0,1fr)_120px_96px_auto_auto]">
      <Input value={name} onChange={(event) => setName(event.target.value)} />
      <Select value={type} onChange={(event) => setType(event.target.value as StatusType)}>
        {statusTypes.map((candidate) => (
          <option key={candidate} value={candidate}>
            {candidate}
          </option>
        ))}
      </Select>
      <ColorSwatches value={color} onChange={setColor} />
      <Button type="button" size="icon-sm" variant="secondary" onClick={() => updateStatus(status.id, { name, type, color })}>
        <Save className="size-4" />
      </Button>
      <Button type="button" size="icon-sm" variant="destructive" onClick={() => deleteStatus(status.id)}>
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

function LabelEditor({ label }: { label: Label }) {
  const updateLabel = useWorkspaceStore((state) => state.updateLabel);
  const deleteLabel = useWorkspaceStore((state) => state.deleteLabel);
  const [name, setName] = useState(label.name);
  const [color, setColor] = useState(label.color);

  return (
    <div className="grid items-center gap-2 rounded-lg border border-border/70 bg-white/[0.03] p-2 lg:grid-cols-[minmax(0,1fr)_96px_auto_auto]">
      <Input value={name} onChange={(event) => setName(event.target.value)} />
      <ColorSwatches value={color} onChange={setColor} />
      <Button type="button" size="icon-sm" variant="secondary" onClick={() => updateLabel(label.id, { name, color })}>
        <Save className="size-4" />
      </Button>
      <Button type="button" size="icon-sm" variant="destructive" onClick={() => deleteLabel(label.id)}>
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

function ColorSwatches({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <div className="flex h-8 items-center gap-1 rounded-md border border-border/70 px-1">
      {swatches.map((swatch) => (
        <button
          key={swatch}
          type="button"
          aria-label={swatch}
          className={cn("size-5 rounded-full ring-offset-2 ring-offset-card", value === swatch && "ring-2 ring-primary")}
          style={{ backgroundColor: swatch }}
          onClick={() => onChange(swatch)}
        />
      ))}
    </div>
  );
}

function Select(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn("native-select", props.className)}
    />
  );
}
