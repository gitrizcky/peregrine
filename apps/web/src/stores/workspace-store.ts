"use client";
import { addChecklistItemAction, addChecklistItemsAction, changeChecklistItemAction } from "@/actions/checklist-actions";
import type {
  Attachment,
  JobRole,
  SprintCapacity,
  ChecklistItem,
  Comment,
  Cycle,
  DeliverableState,
  IssueDeliverable,
  IssueFieldValue,
  TeamDeliverable,
  TeamField,
  TeamFieldType,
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
  removeWorkspaceMemberAction,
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
  reloadWorkspaceAction,
  updateIssueAction,
  updateLabelAction,
  updateProjectAction,
  updateStatusAction,
  updateTeamAction,
  deleteTeamAction,
  addOneDriveAttachmentAction,
  deleteAttachmentAction,
} from "@/actions/workspace-actions";
import {
  applyWorkflowTemplateAction,
  createTeamDeliverableAction,
  createTeamFieldAction,
  deleteTeamDeliverableAction,
  deleteTeamFieldAction,
  recordGateOverrideAction,
  setIssueDeliverableAction,
  setIssueFieldValueAction,
  updateTeamDeliverableAction,
  updateTeamFieldAction,
} from "@/actions/workflow-actions";
import { setCapacityAction, setJobRoleAction, setJobTitleAction } from "@/actions/estimation-actions";
import { nextIssueIdentifier } from "@/lib/domain";
import { describeRequirement, evaluateEntryRequirements, type UnmetRequirement } from "@/lib/workflow/gates";

export type PendingStatusMove = {
  issueId: string;
  patch: Partial<Omit<Issue, "identifier">>;
  missing: UnmetRequirement[];
};

type CreateIssueInput = {
  workType?: import("@peregrine/types").WorkType;
  storyPoints?: number | null;
  storyPointAllocations?: Record<string, number>;
  teamId: string;
  title: string;
  description?: string;
  priority: IssuePriority;
  statusId: string;
  assigneeId?: string | null;
  assigneeIds?: string[];
  projectId?: string | null;
  dueDate?: string | null;
  plannedStart?: string | null;
  labelIds?: string[];
  parentId?: string | null;
};

export type AppNotification = {
  id: string;
  issueId: string;
  issueIdentifier: string;
  mentionedBy: string;
  commentBody: string;
  read: boolean;
  createdAt: string;
};

type WorkspaceState = WorkspaceSeed & {
  sprintCapacities: SprintCapacity[];
  saveEstimation: (issueId: string, value: { storyPoints: number | null; storyPointAllocations: Record<string, number> }) => Promise<void>;
  saveIssueLabels: (issueId: string, labelIds: string[]) => Promise<void>;
  saveJobRole: (userId: string, jobRole: JobRole | null) => Promise<void>;
  saveJobTitle: (userId: string, jobTitle: string | null) => Promise<void>;
  saveCapacity: (input: { teamId: string; userId: string; capacity: number | null; cycleId?: string }) => Promise<void>;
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
  addComment: (issueId: string, body: string, mentionUserIds?: string[]) => void;
  saveFilter: (teamId: string, name: string, filters: IssueFilters) => void;
  createTeam: (input: { workspaceId: string; name: string; identifier: string; templateId?: string }) => void;
  teamFields: TeamField[];
  issueFieldValues: IssueFieldValue[];
  teamDeliverables: TeamDeliverable[];
  issueDeliverables: IssueDeliverable[];
  pendingStatusMove: PendingStatusMove | null;
  confirmStatusMove: () => void;
  cancelStatusMove: () => void;
  applyWorkflowTemplate: (input: {
    teamId: string;
    templateId: string;
    statusMapping: Record<string, string>;
    seedOpenTasks: boolean;
  }) => Promise<void>;
  createTeamField: (input: {
    teamId: string;
    name: string;
    type: TeamFieldType;
    options: string[];
    requiredFromStatusId: string | null;
  }) => Promise<void>;
  updateTeamField: (
    fieldId: string,
    patch: Partial<Pick<TeamField, "name" | "options" | "requiredFromStatusId">>,
  ) => void;
  deleteTeamField: (fieldId: string) => void;
  createTeamDeliverable: (input: {
    teamId: string;
    name: string;
    readyFromStatusId: string | null;
    signedFromStatusId: string | null;
  }) => Promise<void>;
  updateTeamDeliverable: (
    deliverableId: string,
    patch: Partial<Pick<TeamDeliverable, "name" | "readyFromStatusId" | "signedFromStatusId" | "condition">>,
  ) => void;
  deleteTeamDeliverable: (deliverableId: string) => void;
  setIssueFieldValue: (issueId: string, fieldId: string, value: string) => void;
  setIssueDeliverable: (
    issueId: string,
    deliverableId: string,
    patch: { state?: DeliverableState; attachmentId?: string | null },
  ) => void;
  inviteTeamMember: (input: { teamId: string; name: string; email: string; role?: Role }) => Promise<void>;
  removeWorkspaceMember: (userId: string) => Promise<void>;
  updateTeam: (teamId: string, patch: Partial<Pick<Team, "name" | "identifier" | "archived">>) => void;
  deleteTeam: (teamId: string) => void;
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
    targetDate: string | null;
    plannedStart?: string | null;
  }) => Promise<Project>;
  updateProject: (projectId: string, patch: Partial<Omit<Project, "id" | "teamId">>) => Promise<void>;
  deleteProject: (projectId: string) => void;
  createCycle: (input: { teamId: string; name: string; startsAt: string; endsAt: string }) => Promise<void>;
  updateCycle: (cycleId: string, patch: Partial<Omit<Cycle, "id" | "teamId">>) => Promise<void>;
  deleteCycle: (cycleId: string) => void;
  addIssueToCycle: (cycleId: string, issueId: string) => void;
  removeIssueFromCycle: (cycleId: string, issueId: string) => void;
  createIssueRelation: (input: { issueId: string; relatedIssueId: string; type: RelationType }) => void;
  deleteIssueRelation: (relationId: string) => void;
  checklistItems: ChecklistItem[];
  attachments: Attachment[];
  addChecklistItem: (issueId: string, text: string) => void;
  addChecklistItems: (issueId: string, texts: string[]) => Promise<void>;
  toggleChecklistItem: (itemId: string) => void;
  deleteChecklistItem: (itemId: string) => void;
  addOneDriveAttachment: (issueId: string, url: string, name: string) => void;
  deleteAttachment: (attachmentId: string) => void;
  mutationError: string | null;
  /** Save state of a task's description only; absent means nothing is in flight or the last save succeeded. */
  descriptionSaveStatus: Record<string, "saving" | "error">;
  notifications: AppNotification[];
  addNotification: (n: Omit<AppNotification, "id" | "read" | "createdAt">) => void;
  markAllNotificationsRead: () => void;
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
  sprintCapacities: [],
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
  checklistItems: [],
  attachments: [],
  teamFields: [],
  issueFieldValues: [],
  teamDeliverables: [],
  issueDeliverables: [],
  pendingStatusMove: null,
  mutationError: null,
  descriptionSaveStatus: {},
  notifications: [],
  hydrateWorkspace: (data, currentUserId) =>
    set((state) => ({
      ...data,
      sprintCapacities: data.sprintCapacities ?? [],
      checklistItems: data.checklistItems ?? [],
      teamFields: data.teamFields ?? [],
      issueFieldValues: data.issueFieldValues ?? [],
      teamDeliverables: data.teamDeliverables ?? [],
      issueDeliverables: data.issueDeliverables ?? [],
      pendingStatusMove: null,
      currentUserId,
      attachments: data.attachments,
      selectedIssueId:
        state.selectedIssueId && data.issues.some((issue) => issue.id === state.selectedIssueId)
          ? state.selectedIssueId
          : null,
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

    const resolvedAssigneeIds = input.assigneeIds ?? (input.assigneeId ? [input.assigneeId] : []);
    const issue: Issue = {
      id: `iss-${crypto.randomUUID()}`,
      workType: input.workType,
      teamId: input.teamId,
      projectId: input.projectId ?? null,
      identifier: nextIssueIdentifier(team.identifier, state.issues),
      title: input.title,
      storyPoints: input.storyPoints ?? null,
      storyPointAllocations: input.storyPointAllocations ?? {},
      description: input.description ?? "",
      statusId: input.statusId || firstStatus.id,
      priority: input.priority,
      assigneeId: resolvedAssigneeIds[0] ?? null,
      assigneeIds: resolvedAssigneeIds,
      parentId: input.parentId ?? null,
      dueDate: input.dueDate ?? null,
      plannedStart: input.plannedStart ?? null,
      labelIds: input.labelIds ?? [],
      createdBy: state.currentUserId,
      createdAt: new Date().toISOString(),
    };

    set((current) => ({
      issues: [issue, ...current.issues],
      selectedIssueId: issue.id,
    }));

    createIssueAction(input)
      .then(({ issue: createdIssue, checklistItems }) => {
        set((current) => ({
          issues: current.issues.map((candidate) =>
            candidate.id === issue.id ? createdIssue : candidate,
          ),
          checklistItems: [...current.checklistItems, ...checklistItems],
          selectedIssueId:
            current.selectedIssueId === issue.id ? createdIssue.id : current.selectedIssueId,
        }));
      })
      .catch((error) => {
        void recoverWorkspace(error);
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
      assigneeIds: input.issue.assigneeId ? [input.issue.assigneeId] : [],
      parentId: null,
      dueDate: input.issue.dueDate ?? null,
      plannedStart: input.issue.plannedStart ?? null,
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
      assigneeIds: input.subIssue.assigneeId ? [input.subIssue.assigneeId] : [],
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
      .then(({ issues: [createdIssue, createdSubIssue], checklistItems }) => {
        set((current) => ({
          checklistItems: [...current.checklistItems, ...checklistItems],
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
    const state = get();
    const current = state.issues.find((issue) => issue.id === issueId);
    if (current && current.workType !== "epic" && patch.statusId && patch.statusId !== current.statusId) {
      const missing = evaluateEntryRequirements({
        issueId,
        targetStatusId: patch.statusId,
        statuses: state.statuses,
        fields: state.teamFields,
        values: state.issueFieldValues,
        deliverables: state.teamDeliverables,
        issueDeliverables: state.issueDeliverables,
      });
      if (missing.length) {
        set({ pendingStatusMove: { issueId, patch, missing } });
        return;
      }
    }
    if (current?.workType === "epic" && patch.statusId && state.statuses.find(s => s.id === patch.statusId)?.type === "completed" && state.issues.some(i => i.parentId === issueId && !["completed", "cancelled"].includes(state.statuses.find(s => s.id === i.statusId)?.type ?? "")) && !window.confirm("This Epic has unfinished delivery items. Mark the Epic Done anyway?")) return;
    commitIssuePatch(issueId, patch);
  },
  confirmStatusMove: () => {
    const pending = get().pendingStatusMove;
    if (!pending) return;
    set({ pendingStatusMove: null });
    commitIssuePatch(pending.issueId, pending.patch);
    if (pending.patch.statusId) {
      recordGateOverrideAction(pending.issueId, pending.patch.statusId, pending.missing.map(describeRequirement)).catch(() => undefined);
    }
  },
  cancelStatusMove: () => set({ pendingStatusMove: null }),
  moveIssue: (issueId, statusId) => {
    get().updateIssue(issueId, { statusId });
  },
  applyWorkflowTemplate: async (input) => {
    await applyWorkflowTemplateAction(input);
    const state = get();
    const data = await reloadWorkspaceAction(state.workspace.slug);
    get().hydrateWorkspace(data, state.currentUserId);
  },
  createTeamField: async (input) => {
    const field = await createTeamFieldAction(input);
    set((state) => ({ teamFields: [...state.teamFields, field] }));
  },
  updateTeamField: (fieldId, patch) => {
    set((state) => ({ teamFields: state.teamFields.map((field) => (field.id === fieldId ? { ...field, ...patch } : field)) }));
    updateTeamFieldAction(fieldId, patch)
      .then((field) => set((state) => ({ teamFields: state.teamFields.map((candidate) => (candidate.id === fieldId ? field : candidate)) })))
      .catch(recoverWorkspace);
  },
  deleteTeamField: (fieldId) => {
    set((state) => ({
      teamFields: state.teamFields.filter((field) => field.id !== fieldId),
      issueFieldValues: state.issueFieldValues.filter((value) => value.fieldId !== fieldId),
      teamDeliverables: state.teamDeliverables.map((deliverable) =>
        deliverable.condition?.fieldId === fieldId ? { ...deliverable, condition: null } : deliverable,
      ),
    }));
    deleteTeamFieldAction(fieldId).catch(recoverWorkspace);
  },
  createTeamDeliverable: async (input) => {
    const deliverable = await createTeamDeliverableAction(input);
    set((state) => ({ teamDeliverables: [...state.teamDeliverables, deliverable] }));
  },
  updateTeamDeliverable: (deliverableId, patch) => {
    set((state) => ({
      teamDeliverables: state.teamDeliverables.map((deliverable) =>
        deliverable.id === deliverableId ? { ...deliverable, ...patch } : deliverable,
      ),
    }));
    updateTeamDeliverableAction(deliverableId, patch)
      .then((deliverable) =>
        set((state) => ({
          teamDeliverables: state.teamDeliverables.map((candidate) => (candidate.id === deliverableId ? deliverable : candidate)),
        })),
      )
      .catch(recoverWorkspace);
  },
  deleteTeamDeliverable: (deliverableId) => {
    set((state) => ({
      teamDeliverables: state.teamDeliverables.filter((deliverable) => deliverable.id !== deliverableId),
      issueDeliverables: state.issueDeliverables.filter((entry) => entry.deliverableId !== deliverableId),
    }));
    deleteTeamDeliverableAction(deliverableId).catch(recoverWorkspace);
  },
  setIssueFieldValue: (issueId, fieldId, value) => {
    const trimmed = value.trim();
    set((state) => {
      const others = state.issueFieldValues.filter((entry) => !(entry.issueId === issueId && entry.fieldId === fieldId));
      return { issueFieldValues: trimmed ? [...others, { issueId, fieldId, value: trimmed }] : others };
    });
    setIssueFieldValueAction(issueId, fieldId, trimmed).catch(recoverWorkspace);
  },
  setIssueDeliverable: (issueId, deliverableId, patch) => {
    set((state) => {
      const existing = state.issueDeliverables.find((entry) => entry.issueId === issueId && entry.deliverableId === deliverableId);
      const next: IssueDeliverable = { issueId, deliverableId, state: "missing", attachmentId: null, ...existing, ...patch };
      return {
        issueDeliverables: [
          ...state.issueDeliverables.filter((entry) => !(entry.issueId === issueId && entry.deliverableId === deliverableId)),
          next,
        ],
      };
    });
    setIssueDeliverableAction(issueId, deliverableId, patch)
      .then((persisted) =>
        set((state) => ({
          issueDeliverables: state.issueDeliverables.map((entry) =>
            entry.issueId === issueId && entry.deliverableId === deliverableId ? persisted : entry,
          ),
        })),
      )
      .catch(recoverWorkspace);
  },
  deleteIssue: (issueId) => {
    const children = get().issues.filter(i => i.parentId === issueId);
    if (!window.confirm(`Delete this item? ${children.length} children will be kept${children.length ? ": " + children.map(i => i.identifier + (i.workType === "subtask" ? " → Task (sprints retained)" : " → standalone")).join(", ") : ""}.`)) return;
    set((state) => {
      return {
        issues: state.issues.filter((issue) => issue.id !== issueId),
        comments: state.comments.filter((comment) => comment.issueId !== issueId),
        cycleIssues: state.cycleIssues.filter((cycleIssue) => cycleIssue.issueId !== issueId),
        issueRelations: state.issueRelations.filter(
          (relation) => relation.issueId !== issueId && relation.relatedIssueId !== issueId,
        ),
        checklistItems: state.checklistItems.filter((item) => item.issueId !== issueId),
        attachments: state.attachments.filter((a) => a.issueId !== issueId),
        issueFieldValues: state.issueFieldValues.filter((value) => value.issueId !== issueId),
        issueDeliverables: state.issueDeliverables.filter((entry) => entry.issueId !== issueId),
        selectedIssueId: state.selectedIssueId === issueId ? null : state.selectedIssueId,
      };
    });
    deleteIssueAction(issueId).then(refreshClassificationWorkspace).catch(recoverWorkspace);
  },
  bulkUpdateIssues: (issueIds, patch) => {
    if (!issueIds.length) {
      return;
    }

    set((state) => ({
      issues: state.issues.map((issue) => (issueIds.includes(issue.id) ? { ...issue, ...patch } : issue)),
    }));
    bulkUpdateIssuesAction(issueIds, patch).then((response) => {
      if ("error" in response) return recoverWorkspace(new Error(response.error));
      const persisted = new Map(response.issues.map((issue) => [issue.id, issue]));
      set((state) => ({ issues: state.issues.map((issue) => persisted.get(issue.id) ?? issue) }));
    }).catch(recoverWorkspace);
  },
  bulkDeleteIssues: (issueIds) => {
    if (!issueIds.length) {
      return;
    }

    const children = get().issues.filter(i => i.parentId && issueIds.includes(i.parentId) && !issueIds.includes(i.id));
    if (!window.confirm(`Delete ${issueIds.length} items? Surviving children: ${children.map(i => i.identifier + (i.workType === "subtask" ? " → Task (sprints retained)" : " → standalone")).join(", ") || "none"}.`)) return;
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
    bulkDeleteIssuesAction(issueIds).then(refreshClassificationWorkspace).catch(recoverWorkspace);
  },
  addComment: (issueId, body, mentionUserIds = []) => {
    const trimmed = body.trim();

    if (!trimmed) {
      return;
    }

    const state = get();
    const comment: Comment = {
      id: `c-${crypto.randomUUID()}`,
      issueId,
      userId: state.currentUserId,
      body: trimmed,
      createdAt: new Date().toISOString(),
    };

    set((current) => ({
      comments: [...current.comments, comment],
    }));

    // Fire notifications for @mentioned users
    const issue = state.issues.find((i) => i.id === issueId);
    const commenter = state.users.find((u) => u.id === state.currentUserId);
    if (issue && commenter) {
      for (const userId of mentionUserIds) {
        const mentioned = state.users.find((u) => u.id === userId);
        if (mentioned && mentioned.id !== state.currentUserId) {
          get().addNotification({
            issueId,
            issueIdentifier: issue.identifier,
            mentionedBy: commenter.name,
            commentBody: trimmed,
          });
        }
      }
    }

    addCommentAction(issueId, trimmed, mentionUserIds)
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
  addNotification: (n) => {
    const notification: AppNotification = {
      ...n,
      id: `notif-${crypto.randomUUID()}`,
      read: false,
      createdAt: new Date().toISOString(),
    };
    set((state) => ({ notifications: [notification, ...state.notifications] }));
  },
  markAllNotificationsRead: () => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    }));
  },
  addChecklistItem: (issueId, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    addChecklistItemAction(issueId, trimmed).then(item => {
      set(state => ({ checklistItems: [...state.checklistItems.filter(candidate => candidate.id !== item.id), item] }));
    }).catch(() => undefined);
  },
  addChecklistItems: async (issueId, texts) => {
    const items = await addChecklistItemsAction(issueId, texts);
    const ids = new Set(items.map(item => item.id));
    set(state => ({ checklistItems: [...state.checklistItems.filter(item => !ids.has(item.id)), ...items] }));
  },
  toggleChecklistItem: (itemId) => {
    const item = get().checklistItems.find(candidate => candidate.id === itemId);
    if (!item) return;
    set(state => ({ checklistItems: state.checklistItems.map(candidate => candidate.id === itemId ? { ...candidate, checked: !item.checked } : candidate) }));
    changeChecklistItemAction(itemId, !item.checked).catch(() => {
      set(state => ({ checklistItems: state.checklistItems.map(candidate => candidate.id === itemId ? item : candidate) }));
    });
  },
  deleteChecklistItem: (itemId) => {
    const item = get().checklistItems.find(candidate => candidate.id === itemId);
    if (!item) return;
    set(state => ({ checklistItems: state.checklistItems.filter(candidate => candidate.id !== itemId) }));
    changeChecklistItemAction(itemId, null).catch(() => {
      set(state => ({ checklistItems: [...state.checklistItems.filter(candidate => candidate.id !== itemId), item] }));
    });
  },
  addOneDriveAttachment: (issueId, url, name) => {
    const optimistic: Attachment = {
      id: `att-${crypto.randomUUID()}`,
      issueId,
      type: "onedrive",
      name: name.trim(),
      url: url.trim(),
      size: null,
      mimeType: null,
      createdAt: new Date().toISOString(),
    };
    set((state) => ({ attachments: [...state.attachments, optimistic] }));
    addOneDriveAttachmentAction(issueId, url, name)
      .then((persisted) => {
        set((state) => ({
          attachments: state.attachments.map((a) => (a.id === optimistic.id ? persisted : a)),
        }));
      })
      .catch(() => {
        set((state) => ({
          attachments: state.attachments.filter((a) => a.id !== optimistic.id),
        }));
      });
  },
  deleteAttachment: (attachmentId) => {
    set((state) => ({ attachments: state.attachments.filter((a) => a.id !== attachmentId) }));
    // Optimistic links have no server row yet.
    if (!attachmentId.startsWith("att-")) deleteAttachmentAction(attachmentId).catch(recoverWorkspace);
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

    createTeamAction(input.workspaceId, input.name, input.identifier, input.templateId)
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
                  workflowTemplate: result.team.workflowTemplate,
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
          teamFields: [...state.teamFields, ...result.fields],
          teamDeliverables: [...state.teamDeliverables, ...result.deliverables],
        }));
      })
      .catch(() => {
        set((state) => ({
          teams: state.teams.filter((candidate) => candidate.id !== team.id),
          teamMembers: state.teamMembers.filter((candidate) => candidate.teamId !== team.id),
        }));
      });
  },
  inviteTeamMember: async (input) => {
    const result = await inviteTeamMemberAction(input);
    if (result.error) throw new Error(result.error);
  },
  removeWorkspaceMember: async (userId) => {
    const result = await removeWorkspaceMemberAction(get().workspace.id, userId);
    if (result.error) throw new Error(result.error);
    const data = await reloadWorkspaceAction(get().workspace.slug);
    get().hydrateWorkspace(data, get().currentUserId);
  },
  updateTeam: (teamId, patch) => {
    set((state) => ({
      teams: state.teams.map((team) => (team.id === teamId ? { ...team, ...patch } : team)),
    }));
    updateTeamAction(teamId, patch).catch(() => undefined);
  },
  deleteTeam: (teamId) => {
    const teamIssueIds = new Set(get().issues.filter((i) => i.teamId === teamId).map((i) => i.id));
    const teamCycleIds = new Set(get().cycles.filter((c) => c.teamId === teamId).map((c) => c.id));
    set((state) => ({
      teams: state.teams.filter((t) => t.id !== teamId),
      teamMembers: state.teamMembers.filter((m) => m.teamId !== teamId),
      statuses: state.statuses.filter((s) => s.teamId !== teamId),
      labels: state.labels.filter((l) => l.teamId !== teamId),
      projects: state.projects.filter((p) => p.teamId !== teamId),
      issues: state.issues.filter((i) => i.teamId !== teamId),
      cycles: state.cycles.filter((c) => c.teamId !== teamId),
      savedFilters: state.savedFilters.filter((f) => f.teamId !== teamId),
      displayPreferences: state.displayPreferences.filter((p) => p.teamId !== teamId),
      comments: state.comments.filter((c) => !teamIssueIds.has(c.issueId)),
      issueRelations: state.issueRelations.filter(
        (r) => !teamIssueIds.has(r.issueId) && !teamIssueIds.has(r.relatedIssueId),
      ),
      cycleIssues: state.cycleIssues.filter((ci) => !teamCycleIds.has(ci.cycleId)),
      attachments: state.attachments.filter((a) => !teamIssueIds.has(a.issueId)),
      selectedIssueId: teamIssueIds.has(state.selectedIssueId ?? "") ? null : state.selectedIssueId,
    }));
    deleteTeamAction(teamId).catch(() => undefined);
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
  createProject: async (input) => {
    const created = await createProjectAction(input);
    set(state => ({ projects: [created, ...state.projects] }));
    return created;
  },
  updateProject: async (projectId, patch) => {
    const updated = await updateProjectAction(projectId, patch);
    set(state => ({ projects: state.projects.map(p => p.id === projectId ? updated : p) }));
  },
  deleteProject: (projectId) => {
    set((state) => ({
      projects: state.projects.filter((project) => project.id !== projectId),
      issues: state.issues.map((issue) => (issue.projectId === projectId ? { ...issue, projectId: null } : issue)),
    }));
    deleteProjectAction(projectId).catch(recoverWorkspace);
  },
  saveEstimation: async (issueId, value) => {
    const persisted = await updateIssueAction(issueId, value);
    set(state => ({ issues: state.issues.map(issue => issue.id === issueId ? persisted : issue) }));
  },
  saveJobRole: async (userId, jobRole) => {
    await setJobRoleAction(get().workspace.id, userId, jobRole);
    const data = await reloadWorkspaceAction(get().workspace.slug);
    get().hydrateWorkspace(data, get().currentUserId);
  },
  saveJobTitle: async (userId, jobTitle) => {
    await setJobTitleAction(get().workspace.id, userId, jobTitle);
    const data = await reloadWorkspaceAction(get().workspace.slug);
    get().hydrateWorkspace(data, get().currentUserId);
  },
  saveIssueLabels: async (issueId, labelIds) => {
    const persisted = await updateIssueAction(issueId, { labelIds });
    set(state => ({ issues: state.issues.map(issue => issue.id === issueId ? persisted : issue) }));
  },
  saveCapacity: async (input) => {
    await setCapacityAction(input);
    const data = await reloadWorkspaceAction(get().workspace.slug);
    get().hydrateWorkspace(data, get().currentUserId);
  },
  createCycle: async (input) => {
    const created = await createCycleAction(input);
    set(state => ({ cycles: [created, ...state.cycles] }));
    const data = await reloadWorkspaceAction(get().workspace.slug);
    get().hydrateWorkspace(data, get().currentUserId);
  },
  updateCycle: async (cycleId, patch) => {
    const updated = await updateCycleAction(cycleId, patch);
    set(state => ({ cycles: state.cycles.map(c => c.id === cycleId ? updated : c) }));
  },
  deleteCycle: (cycleId) => {
    set((state) => ({
      cycles: state.cycles.filter((cycle) => cycle.id !== cycleId),
      cycleIssues: state.cycleIssues.filter((cycleIssue) => cycleIssue.cycleId !== cycleId),
    }));
    deleteCycleAction(cycleId).catch(() => undefined);
  },
  addIssueToCycle: (cycleId, issueId) => {
    // Wait for the persisted membership before rendering it. A route refresh from
    // an earlier assignment must not overwrite a newer optimistic assignment.
    addIssueToCycleAction(cycleId, issueId).then(refreshClassificationWorkspace).catch(recoverWorkspace);
  },
  removeIssueFromCycle: (cycleId, issueId) => {
    removeIssueFromCycleAction(cycleId, issueId).then(refreshClassificationWorkspace).catch(recoverWorkspace);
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

// Description saves still in flight per task. Only description saves report a state, so an unrelated
// field change never shows "Saving…" under Description, and overlapping saves cannot clear it early.
const descriptionSavesInFlight = new Map<string, number>();

function commitIssuePatch(issueId: string, patch: Partial<Omit<Issue, "identifier">>) {
  const savesDescription = "description" in patch;
  if (savesDescription) descriptionSavesInFlight.set(issueId, (descriptionSavesInFlight.get(issueId) ?? 0) + 1);
  let settled = false;
  const settle = (failed: boolean) => {
    if (!savesDescription || settled) return;
    settled = true;
    const remaining = (descriptionSavesInFlight.get(issueId) ?? 1) - 1;
    if (remaining > 0) descriptionSavesInFlight.set(issueId, remaining);
    else descriptionSavesInFlight.delete(issueId);
    useWorkspaceStore.setState((state) => {
      const descriptionSaveStatus = { ...state.descriptionSaveStatus };
      if (failed) descriptionSaveStatus[issueId] = "error";
      else if (remaining === 0) delete descriptionSaveStatus[issueId];
      return { descriptionSaveStatus };
    });
  };
  useWorkspaceStore.setState((state) => ({
    issues: state.issues.map((issue) =>
      issue.id === issueId ? { ...issue, ...patch, identifier: issue.identifier } : issue,
    ),
    ...(savesDescription ? { descriptionSaveStatus: { ...state.descriptionSaveStatus, [issueId]: "saving" as const } } : {}),
  }));
  updateIssueAction(issueId, { ...patch, workType: patch.workType ?? undefined })
    .then(async (persisted) => {
      useWorkspaceStore.setState((state) => ({ issues: state.issues.map((task) => (task.id === issueId ? persisted : task)) }));
      settle(false);
      if (patch.projectId !== undefined || patch.parentId !== undefined) await refreshClassificationWorkspace();
    })
    .catch((error) => {
      settle(true);
      return recoverWorkspace(error);
    });
}

async function recoverWorkspace(error: unknown) {
  const state=useWorkspaceStore.getState();
  useWorkspaceStore.setState({mutationError:error instanceof Error?error.message:"Unable to save changes."});
  try { const data=await reloadWorkspaceAction(state.workspace.slug); useWorkspaceStore.getState().hydrateWorkspace(data,state.currentUserId); }
  catch { /* Keep the error visible if the server is unavailable. */ }
}

async function refreshClassificationWorkspace() {
  const state = useWorkspaceStore.getState();
  const data = await reloadWorkspaceAction(state.workspace.slug);
  state.hydrateWorkspace(data, state.currentUserId);
}
