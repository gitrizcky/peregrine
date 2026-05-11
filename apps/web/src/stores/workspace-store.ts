"use client";
import type {
  Comment,
  Cycle,
  DisplayPreference,
  Issue,
  IssueFilters,
  IssuePriority,
  IssueRelation,
  Label,
  Project,
  ProjectStatus,
  RelationType,
  Role,
  SavedFilter,
  StatusType,
  Team,
  TeamMember,
  User,
  WorkflowStatus,
  WorkspaceSeed,
} from "@peregrine/types";
import { create } from "zustand";
import {
  addCommentAction,
  addIssueToCycleAction,
  bulkDeleteIssuesAction,
  bulkUpdateIssuesAction,
  createCycleAction,
  createIssueAction,
  createIssueWithSubIssueAction,
  createIssueRelationAction,
  createLabelAction,
  createProjectAction,
  createStatusAction,
  createTeamAction,
  inviteTeamMemberAction,
  deleteCycleAction,
  deleteIssueAction,
  deleteIssueRelationAction,
  deleteLabelAction,
  deleteProjectAction,
  deleteStatusAction,
  removeIssueFromCycleAction,
  saveFilterAction,
  updateCycleAction,
  updateDisplayPreferenceAction,
  updateIssueAction,
  updateLabelAction,
  updateProjectAction,
  updateStatusAction,
  updateTeamAction,
} from "@/actions/workspace-actions";
import { nextIssueIdentifier } from "@/lib/domain";

type CreateIssueInput = {
  teamId: string;
  title: string;
  description?: string;
  priority: IssuePriority;
  statusId: string;
  assigneeId?: string | null;
  projectId?: string | null;
  dueDate?: string | null;
  labelIds?: string[];
  parentId?: string | null;
};

type WorkspaceState = WorkspaceSeed & {
  currentUserId: string;
  selectedIssueId: string | null;
  commandOpen: boolean;
  sidebarCollapsed: boolean;
  activeFilters: IssueFilters;
  hydrateWorkspace: (data: WorkspaceSeed, currentUserId: string) => void;
  selectIssue: (issueId: string | null) => void;
  setCommandOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setFilters: (filters: IssueFilters) => void;
  createIssue: (input: CreateIssueInput) => Issue;
  createIssueWithSubIssue: (input: {
    issue: CreateIssueInput;
    subIssue: Omit<CreateIssueInput, "teamId" | "parentId">;
  }) => Issue[];
  updateIssue: (issueId: string, patch: Partial<Omit<Issue, "identifier">>) => void;
  moveIssue: (issueId: string, statusId: string) => void;
  deleteIssue: (issueId: string) => void;
  bulkUpdateIssues: (
    issueIds: string[],
    patch: Partial<Pick<Issue, "statusId" | "priority" | "assigneeId" | "projectId" | "dueDate">>,
  ) => void;
  bulkDeleteIssues: (issueIds: string[]) => void;
  addComment: (issueId: string, body: string) => void;
  saveFilter: (teamId: string, name: string, filters: IssueFilters) => void;
  createTeam: (input: { workspaceId: string; name: string; identifier: string }) => void;
  inviteTeamMember: (input: { teamId: string; name: string; email: string; role?: Role }) => void;
  updateTeam: (teamId: string, patch: Partial<Pick<Team, "name" | "identifier" | "archived">>) => void;
  createStatus: (input: { teamId: string; name: string; color: string; type: StatusType }) => void;
  updateStatus: (statusId: string, patch: Partial<Pick<WorkflowStatus, "name" | "color" | "type">>) => void;
  deleteStatus: (statusId: string) => void;
  createLabel: (input: { teamId: string; name: string; color: string }) => void;
  updateLabel: (labelId: string, patch: Partial<Pick<Label, "name" | "color">>) => void;
  deleteLabel: (labelId: string) => void;
  createProject: (input: {
    teamId: string;
    name: string;
    description: string;
    status: ProjectStatus;
    leadId: string;
    targetDate: string;
  }) => void;
  updateProject: (projectId: string, patch: Partial<Omit<Project, "id" | "teamId">>) => void;
  deleteProject: (projectId: string) => void;
  createCycle: (input: { teamId: string; name: string; startsAt: string; endsAt: string }) => void;
  updateCycle: (cycleId: string, patch: Partial<Omit<Cycle, "id" | "teamId">>) => void;
  deleteCycle: (cycleId: string) => void;
  addIssueToCycle: (cycleId: string, issueId: string) => void;
  removeIssueFromCycle: (cycleId: string, issueId: string) => void;
  createIssueRelation: (input: { issueId: string; relatedIssueId: string; type: RelationType }) => void;
  deleteIssueRelation: (relationId: string) => void;
  updateDisplayPreference: (
    teamId: string,
    patch: Partial<Pick<DisplayPreference, "view" | "grouping" | "ordering" | "visibleProperties">>,
  ) => void;
};

const defaultVisibleProperties: DisplayPreference["visibleProperties"] = [
  "status",
  "labels",
  "assignee",
  "dueDate",
  "comments",
];

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  users: [],
  workspace: {
    id: "",
    name: "Peregrine",
    slug: "",
    createdBy: "",
  },
  teams: [],
  teamMembers: [],
  statuses: [],
  labels: [],
  projects: [],
  issues: [],
  issueRelations: [],
  comments: [],
  cycles: [],
  cycleIssues: [],
  savedFilters: [],
  displayPreferences: [],
  currentUserId: "",
  selectedIssueId: null,
  commandOpen: false,
  sidebarCollapsed: false,
  activeFilters: {},
  hydrateWorkspace: (data, currentUserId) =>
    set((state) => ({
      ...data,
      currentUserId,
      selectedIssueId:
        state.selectedIssueId && data.issues.some((issue) => issue.id === state.selectedIssueId)
          ? state.selectedIssueId
          : data.issues[0]?.id ?? null,
    })),
  selectIssue: (issueId) => set({ selectedIssueId: issueId }),
  setCommandOpen: (open) => set({ commandOpen: open }),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setFilters: (filters) => set({ activeFilters: filters }),
  createIssue: (input) => {
    const state = get();
    const team = state.teams.find((candidate) => candidate.id === input.teamId);
    const firstStatus =
      state.statuses.find((status) => status.teamId === input.teamId && status.type === "backlog") ??
      state.statuses.find((status) => status.teamId === input.teamId);

    if (!team || !firstStatus) {
      throw new Error("Cannot create task without a valid team and workflow status.");
    }

    const issue: Issue = {
      id: `iss-${crypto.randomUUID()}`,
      teamId: input.teamId,
      projectId: input.projectId ?? null,
      identifier: nextIssueIdentifier(team.identifier, state.issues),
      title: input.title,
      description: "",
      statusId: input.statusId || firstStatus.id,
      priority: input.priority,
      assigneeId: input.assigneeId ?? null,
      parentId: input.parentId ?? null,
      dueDate: input.dueDate ?? null,
      labelIds: input.labelIds ?? [],
      createdBy: state.currentUserId,
      createdAt: new Date().toISOString(),
    };

    set((current) => ({
      issues: [issue, ...current.issues],
      selectedIssueId: issue.id,
    }));

    createIssueAction(input)
      .then((createdIssue) => {
        set((current) => ({
          issues: current.issues.map((candidate) =>
            candidate.id === issue.id ? createdIssue : candidate,
          ),
          selectedIssueId:
            current.selectedIssueId === issue.id ? createdIssue.id : current.selectedIssueId,
        }));
      })
      .catch(() => {
        set((current) => ({
          issues: current.issues.filter((candidate) => candidate.id !== issue.id),
          selectedIssueId:
            current.selectedIssueId === issue.id ? current.issues[0]?.id ?? null : current.selectedIssueId,
        }));
      });

    return issue;
  },
  createIssueWithSubIssue: (input) => {
    const state = get();
    const team = state.teams.find((candidate) => candidate.id === input.issue.teamId);
    const firstStatus =
      state.statuses.find((status) => status.teamId === input.issue.teamId && status.type === "backlog") ??
      state.statuses.find((status) => status.teamId === input.issue.teamId);

    if (!team || !firstStatus) {
      throw new Error("Cannot create task without a valid team and workflow status.");
    }

    const issue: Issue = {
      id: `iss-${crypto.randomUUID()}`,
      teamId: input.issue.teamId,
      projectId: input.issue.projectId ?? null,
      identifier: nextIssueIdentifier(team.identifier, state.issues),
      title: input.issue.title,
      description: input.issue.description ?? "",
      statusId: input.issue.statusId || firstStatus.id,
      priority: input.issue.priority,
      assigneeId: input.issue.assigneeId ?? null,
      parentId: null,
      dueDate: input.issue.dueDate ?? null,
      labelIds: input.issue.labelIds ?? [],
      createdBy: state.currentUserId,
      createdAt: new Date().toISOString(),
    };
    const subIssue: Issue = {
      id: `iss-${crypto.randomUUID()}`,
      teamId: input.issue.teamId,
      projectId: input.subIssue.projectId ?? null,
      identifier: nextIssueIdentifier(team.identifier, [...state.issues, issue]),
      title: input.subIssue.title,
      description: input.subIssue.description ?? "",
      statusId: input.subIssue.statusId || firstStatus.id,
      priority: input.subIssue.priority,
      assigneeId: input.subIssue.assigneeId ?? null,
      parentId: issue.id,
      dueDate: input.subIssue.dueDate ?? null,
      labelIds: input.subIssue.labelIds ?? [],
      createdBy: state.currentUserId,
      createdAt: new Date().toISOString(),
    };

    set((current) => ({
      issues: [issue, subIssue, ...current.issues],
      selectedIssueId: issue.id,
    }));

    createIssueWithSubIssueAction(input)
      .then(([createdIssue, createdSubIssue]) => {
        set((current) => ({
          issues: current.issues.map((candidate) => {
            if (candidate.id === issue.id) {
              return createdIssue;
            }

            if (candidate.id === subIssue.id) {
              return createdSubIssue;
            }

            return candidate;
          }),
          selectedIssueId:
            current.selectedIssueId === issue.id ? createdIssue.id : current.selectedIssueId,
        }));
      })
      .catch(() => {
        set((current) => {
          const issues = current.issues.filter(
            (candidate) => candidate.id !== issue.id && candidate.id !== subIssue.id,
          );

          return {
            issues,
            selectedIssueId:
              current.selectedIssueId === issue.id ? issues[0]?.id ?? null : current.selectedIssueId,
          };
        });
      });

    return [issue, subIssue];
  },
  updateIssue: (issueId, patch) => {
    set((state) => ({
      issues: state.issues.map((issue) =>
        issue.id === issueId ? { ...issue, ...patch, identifier: issue.identifier } : issue,
      ),
    }));
    updateIssueAction(issueId, patch).catch(() => undefined);
  },
  moveIssue: (issueId, statusId) => {
    get().updateIssue(issueId, { statusId });
  },
  deleteIssue: (issueId) => {
    set((state) => ({
      issues: state.issues.filter((issue) => issue.id !== issueId),
      comments: state.comments.filter((comment) => comment.issueId !== issueId),
      cycleIssues: state.cycleIssues.filter((cycleIssue) => cycleIssue.issueId !== issueId),
      issueRelations: state.issueRelations.filter(
        (relation) => relation.issueId !== issueId && relation.relatedIssueId !== issueId,
      ),
      selectedIssueId: state.selectedIssueId === issueId ? null : state.selectedIssueId,
    }));
    deleteIssueAction(issueId).catch(() => undefined);
  },
  bulkUpdateIssues: (issueIds, patch) => {
    if (!issueIds.length) {
      return;
    }

    set((state) => ({
      issues: state.issues.map((issue) => (issueIds.includes(issue.id) ? { ...issue, ...patch } : issue)),
    }));
    bulkUpdateIssuesAction(issueIds, patch).catch(() => undefined);
  },
  bulkDeleteIssues: (issueIds) => {
    if (!issueIds.length) {
      return;
    }

    const issueIdSet = new Set(issueIds);
    set((state) => ({
      issues: state.issues.filter((issue) => !issueIdSet.has(issue.id)),
      comments: state.comments.filter((comment) => !issueIdSet.has(comment.issueId)),
      cycleIssues: state.cycleIssues.filter((cycleIssue) => !issueIdSet.has(cycleIssue.issueId)),
      issueRelations: state.issueRelations.filter(
        (relation) => !issueIdSet.has(relation.issueId) && !issueIdSet.has(relation.relatedIssueId),
      ),
      selectedIssueId: state.selectedIssueId && issueIdSet.has(state.selectedIssueId) ? null : state.selectedIssueId,
    }));
    bulkDeleteIssuesAction(issueIds).catch(() => undefined);
  },
  addComment: (issueId, body) => {
    const trimmed = body.trim();

    if (!trimmed) {
      return;
    }

    const comment: Comment = {
      id: `c-${crypto.randomUUID()}`,
      issueId,
      userId: get().currentUserId,
      body: trimmed,
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      comments: [...state.comments, comment],
    }));

    addCommentAction(issueId, trimmed)
      .then((createdComment) => {
        if (!createdComment) {
          return;
        }

        set((state) => ({
          comments: state.comments.map((candidate) =>
            candidate.id === comment.id ? createdComment : candidate,
          ),
        }));
      })
      .catch(() => {
        set((state) => ({
          comments: state.comments.filter((candidate) => candidate.id !== comment.id),
        }));
      });
  },
  saveFilter: (teamId, name, filters) => {
    const savedFilter: SavedFilter = {
      id: `sf-${crypto.randomUUID()}`,
      userId: get().currentUserId,
      teamId,
      name,
      filters: Object.fromEntries(
        Object.entries(filters).filter(([, value]) => Array.isArray(value) && value.length),
      ) as Record<string, string[]>,
    };

    set((state) => ({
      savedFilters: [...state.savedFilters, savedFilter],
    }));

    saveFilterAction(teamId, name, savedFilter.filters)
      .then((persistedFilter) => {
        set((state) => ({
          savedFilters: state.savedFilters.map((candidate) =>
            candidate.id === savedFilter.id ? persistedFilter : candidate,
          ),
        }));
      })
      .catch(() => {
        set((state) => ({
          savedFilters: state.savedFilters.filter((candidate) => candidate.id !== savedFilter.id),
        }));
      });
  },
  createTeam: (input) => {
    const currentUserId = get().currentUserId;
    const team: Team = {
      id: `team-${crypto.randomUUID()}`,
      workspaceId: input.workspaceId,
      name: input.name,
      identifier: input.identifier,
      archived: false,
    };
    const teamMember: TeamMember = {
      teamId: team.id,
      userId: currentUserId,
      role: "Admin",
    };

    set((state) => ({ teams: [...state.teams, team], teamMembers: [...state.teamMembers, teamMember] }));

    createTeamAction(input.workspaceId, input.name, input.identifier)
      .then((result) => {
        set((state) => ({
          teams: state.teams.map((candidate) =>
            candidate.id === team.id
              ? {
                  id: result.team.id,
                  workspaceId: result.team.workspaceId,
                  name: result.team.name,
                  identifier: result.team.identifier,
                  archived: result.team.archived,
                }
              : candidate,
          ),
          teamMembers: state.teamMembers.map((candidate) =>
            candidate.teamId === team.id && candidate.userId === currentUserId
              ? {
                  teamId: result.teamMember.teamId,
                  userId: result.teamMember.userId,
                  role: result.teamMember.role,
                }
              : candidate,
          ),
          statuses: [
            ...state.statuses,
            ...result.statuses.map((status) => ({
              id: status.id,
              teamId: status.teamId,
              name: status.name,
              color: status.color,
              type: status.type,
              position: status.position,
            })),
          ],
          labels: [
            ...state.labels,
            ...result.labels.map((label) => ({
              id: label.id,
              teamId: label.teamId,
              name: label.name,
              color: label.color,
            })),
          ],
        }));
      })
      .catch(() => {
        set((state) => ({
          teams: state.teams.filter((candidate) => candidate.id !== team.id),
          teamMembers: state.teamMembers.filter((candidate) => candidate.teamId !== team.id),
        }));
      });
  },
  inviteTeamMember: (input) => {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();

    if (!email || !name) {
      return;
    }

    const existingUser = get().users.find((user) => user.email.toLowerCase() === email);
    const user: User = existingUser ?? {
      id: `user-${crypto.randomUUID()}`,
      email,
      name,
      avatarUrl: initials(name),
      timezone: "UTC",
    };
    const teamMember: TeamMember = {
      teamId: input.teamId,
      userId: user.id,
      role: input.role ?? "Member",
    };
    const previousTeamMember = get().teamMembers.find(
      (candidate) => candidate.teamId === input.teamId && candidate.userId === user.id,
    );

    set((state) => ({
      users: existingUser ? state.users : [...state.users, user],
      teamMembers: state.teamMembers.some(
        (candidate) => candidate.teamId === input.teamId && candidate.userId === user.id,
      )
        ? state.teamMembers.map((candidate) =>
            candidate.teamId === input.teamId && candidate.userId === user.id
              ? { ...candidate, role: teamMember.role }
              : candidate,
          )
        : [...state.teamMembers, teamMember],
    }));

    inviteTeamMemberAction({ ...input, email, name })
      .then((created) => {
        set((state) => ({
          users: state.users.some((candidate) => candidate.id === created.user.id)
            ? state.users.map((candidate) => (candidate.id === created.user.id ? created.user : candidate))
            : state.users.map((candidate) => (candidate.id === user.id ? created.user : candidate)),
          teamMembers: state.teamMembers.map((candidate) =>
            candidate.teamId === teamMember.teamId && candidate.userId === teamMember.userId
              ? created.teamMember
              : candidate,
          ),
          issues: state.issues.map((issue) =>
            issue.assigneeId === user.id ? { ...issue, assigneeId: created.user.id } : issue,
          ),
        }));
      })
      .catch(() => {
        set((state) => ({
          users: existingUser ? state.users : state.users.filter((candidate) => candidate.id !== user.id),
          teamMembers: previousTeamMember
            ? state.teamMembers.map((candidate) =>
                candidate.teamId === previousTeamMember.teamId && candidate.userId === previousTeamMember.userId
                  ? previousTeamMember
                  : candidate,
              )
            : state.teamMembers.filter(
                (candidate) => candidate.teamId !== teamMember.teamId || candidate.userId !== teamMember.userId,
              ),
        }));
      });
  },
  updateTeam: (teamId, patch) => {
    set((state) => ({
      teams: state.teams.map((team) => (team.id === teamId ? { ...team, ...patch } : team)),
    }));
    updateTeamAction(teamId, patch).catch(() => undefined);
  },
  createStatus: (input) => {
    const position =
      Math.max(-1, ...get().statuses.filter((status) => status.teamId === input.teamId).map((status) => status.position)) +
      1;
    const status: WorkflowStatus = {
      id: `status-${crypto.randomUUID()}`,
      ...input,
      position,
    };
    set((state) => ({ statuses: [...state.statuses, status] }));
    createStatusAction(input)
      .then((created) => {
        set((state) => ({
          statuses: state.statuses.map((candidate) =>
            candidate.id === status.id
              ? {
                  id: created.id,
                  teamId: created.teamId,
                  name: created.name,
                  color: created.color,
                  type: created.type,
                  position: created.position,
                }
              : candidate,
          ),
        }));
      })
      .catch(() => set((state) => ({ statuses: state.statuses.filter((candidate) => candidate.id !== status.id) })));
  },
  updateStatus: (statusId, patch) => {
    set((state) => ({
      statuses: state.statuses.map((status) => (status.id === statusId ? { ...status, ...patch } : status)),
    }));
    updateStatusAction(statusId, patch).catch(() => undefined);
  },
  deleteStatus: (statusId) => {
    set((state) => ({ statuses: state.statuses.filter((status) => status.id !== statusId) }));
    deleteStatusAction(statusId).catch(() => undefined);
  },
  createLabel: (input) => {
    const label: Label = { id: `label-${crypto.randomUUID()}`, ...input };
    set((state) => ({ labels: [...state.labels, label] }));
    createLabelAction(input.teamId, input.name, input.color)
      .then((created) => {
        set((state) => ({
          labels: state.labels.map((candidate) =>
            candidate.id === label.id
              ? { id: created.id, teamId: created.teamId, name: created.name, color: created.color }
              : candidate,
          ),
        }));
      })
      .catch(() => set((state) => ({ labels: state.labels.filter((candidate) => candidate.id !== label.id) })));
  },
  updateLabel: (labelId, patch) => {
    set((state) => ({
      labels: state.labels.map((label) => (label.id === labelId ? { ...label, ...patch } : label)),
    }));
    updateLabelAction(labelId, patch).catch(() => undefined);
  },
  deleteLabel: (labelId) => {
    set((state) => ({
      labels: state.labels.filter((label) => label.id !== labelId),
      issues: state.issues.map((issue) => ({
        ...issue,
        labelIds: issue.labelIds.filter((candidate) => candidate !== labelId),
      })),
    }));
    deleteLabelAction(labelId).catch(() => undefined);
  },
  createProject: (input) => {
    const project: Project = { id: `project-${crypto.randomUUID()}`, ...input };
    set((state) => ({ projects: [project, ...state.projects] }));
    createProjectAction(input)
      .then((created) => {
        set((state) => ({
          projects: state.projects.map((candidate) =>
            candidate.id === project.id
              ? {
                  id: created.id,
                  teamId: created.teamId,
                  name: created.name,
                  description: created.description,
                  status: created.status,
                  leadId: created.leadId,
                  targetDate: created.targetDate,
                }
              : candidate,
          ),
        }));
      })
      .catch(() => set((state) => ({ projects: state.projects.filter((candidate) => candidate.id !== project.id) })));
  },
  updateProject: (projectId, patch) => {
    set((state) => ({
      projects: state.projects.map((project) => (project.id === projectId ? { ...project, ...patch } : project)),
    }));
    updateProjectAction(projectId, patch).catch(() => undefined);
  },
  deleteProject: (projectId) => {
    set((state) => ({
      projects: state.projects.filter((project) => project.id !== projectId),
      issues: state.issues.map((issue) => (issue.projectId === projectId ? { ...issue, projectId: null } : issue)),
    }));
    deleteProjectAction(projectId).catch(() => undefined);
  },
  createCycle: (input) => {
    const cycle: Cycle = { id: `cycle-${crypto.randomUUID()}`, ...input };
    set((state) => ({ cycles: [cycle, ...state.cycles] }));
    createCycleAction(input)
      .then((created) => {
        set((state) => ({
          cycles: state.cycles.map((candidate) =>
            candidate.id === cycle.id
              ? {
                  id: created.id,
                  teamId: created.teamId,
                  name: created.name,
                  startsAt: created.startsAt,
                  endsAt: created.endsAt,
                }
              : candidate,
          ),
        }));
      })
      .catch(() => set((state) => ({ cycles: state.cycles.filter((candidate) => candidate.id !== cycle.id) })));
  },
  updateCycle: (cycleId, patch) => {
    set((state) => ({
      cycles: state.cycles.map((cycle) => (cycle.id === cycleId ? { ...cycle, ...patch } : cycle)),
    }));
    updateCycleAction(cycleId, patch).catch(() => undefined);
  },
  deleteCycle: (cycleId) => {
    set((state) => ({
      cycles: state.cycles.filter((cycle) => cycle.id !== cycleId),
      cycleIssues: state.cycleIssues.filter((cycleIssue) => cycleIssue.cycleId !== cycleId),
    }));
    deleteCycleAction(cycleId).catch(() => undefined);
  },
  addIssueToCycle: (cycleId, issueId) => {
    set((state) =>
      state.cycleIssues.some((cycleIssue) => cycleIssue.cycleId === cycleId && cycleIssue.issueId === issueId)
        ? state
        : { cycleIssues: [...state.cycleIssues, { cycleId, issueId }] },
    );
    addIssueToCycleAction(cycleId, issueId).catch(() => undefined);
  },
  removeIssueFromCycle: (cycleId, issueId) => {
    set((state) => ({
      cycleIssues: state.cycleIssues.filter(
        (cycleIssue) => cycleIssue.cycleId !== cycleId || cycleIssue.issueId !== issueId,
      ),
    }));
    removeIssueFromCycleAction(cycleId, issueId).catch(() => undefined);
  },
  createIssueRelation: (input) => {
    if (input.issueId === input.relatedIssueId) {
      return;
    }

    const relation: IssueRelation = { id: `rel-${crypto.randomUUID()}`, ...input };
    set((state) =>
      state.issueRelations.some(
        (candidate) =>
          candidate.issueId === input.issueId &&
          candidate.relatedIssueId === input.relatedIssueId &&
          candidate.type === input.type,
      )
        ? state
        : { issueRelations: [...state.issueRelations, relation] },
    );
    createIssueRelationAction(input)
      .then((created) => {
        set((state) => ({
          issueRelations: state.issueRelations.map((candidate) =>
            candidate.id === relation.id
              ? {
                  id: created.id,
                  issueId: created.issueId,
                  relatedIssueId: created.relatedIssueId,
                  type: created.type,
                }
              : candidate,
          ),
        }));
      })
      .catch(() =>
        set((state) => ({ issueRelations: state.issueRelations.filter((candidate) => candidate.id !== relation.id) })),
      );
  },
  deleteIssueRelation: (relationId) => {
    set((state) => ({ issueRelations: state.issueRelations.filter((relation) => relation.id !== relationId) }));
    deleteIssueRelationAction(relationId).catch(() => undefined);
  },
  updateDisplayPreference: (teamId, patch) => {
    const state = get();
    const existing = state.displayPreferences.find(
      (preference) => preference.teamId === teamId && preference.userId === state.currentUserId,
    );
    const next: DisplayPreference = {
      id: existing?.id ?? `pref-${crypto.randomUUID()}`,
      userId: state.currentUserId,
      teamId,
      view: patch.view ?? existing?.view ?? "list",
      grouping: patch.grouping ?? existing?.grouping ?? "status",
      ordering: patch.ordering ?? existing?.ordering ?? "priority",
      visibleProperties: patch.visibleProperties ?? existing?.visibleProperties ?? defaultVisibleProperties,
    };

    set((current) => ({
      displayPreferences: existing
        ? current.displayPreferences.map((preference) => (preference.id === existing.id ? next : preference))
        : [...current.displayPreferences, next],
    }));

    updateDisplayPreferenceAction(next)
      .then((persisted) => {
        set((current) => ({
          displayPreferences: current.displayPreferences.map((preference) =>
            preference.id === next.id ? persisted : preference,
          ),
        }));
      })
      .catch(() => undefined);
  },
}));

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
