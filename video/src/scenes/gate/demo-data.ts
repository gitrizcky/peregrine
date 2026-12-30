import type {Attachment, Issue, IssueDeliverable, Label, TeamDeliverable, User, WorkflowStatus} from '@peregrine/types';
import {evaluateEntryRequirements} from '@/lib/workflow/gates';
import type {DemoWorkspaceState} from '../../app-shim/workspace-store';

// Demo data only: generic names, no client terms, no real links.
export const TEAM = 'team-demo';
export const ST = {dev: 'st-dev', sit: 'st-sit', uat: 'st-uat'} as const;
export const ENG42 = 'issue-eng-42';
export const DELIVERABLE_UT = 'dlv-unit-testing';
export const ATTACHMENT_UT = 'demo-att-ut-42';

export type GateCopy = {
  columns: [string, string, string];
  cardTitle: string;
  deliverableName: string;
  docUrl: string;
  docName: string;
};

const users: User[] = [
  {id: 'u-sari', email: 'sari@contoh.id', name: 'Sari Wibowo', timezone: 'Asia/Jakarta'},
  {id: 'u-dimas', email: 'dimas@contoh.id', name: 'Dimas Pratama', timezone: 'Asia/Jakarta'},
  {id: 'u-nadia', email: 'nadia@contoh.id', name: 'Nadia Putri', timezone: 'Asia/Jakarta'},
];

const labels: Label[] = [
  {id: 'lb-feature', teamId: TEAM, name: 'Feature', color: '#6e8ffb'},
  {id: 'lb-bug', teamId: TEAM, name: 'Bug', color: '#f56f6f'},
];

const issue = (id: string, identifier: string, title: string, statusId: string, extra: Partial<Issue> = {}): Issue => ({
  id,
  teamId: TEAM,
  projectId: null,
  identifier,
  title,
  description: '',
  statusId,
  priority: 'Medium',
  assigneeId: null,
  assigneeIds: [],
  parentId: null,
  dueDate: null,
  labelIds: [],
  createdBy: 'u-sari',
  createdAt: '2026-11-02T09:00:00.000Z',
  workType: 'task',
  ...extra,
});

export type GateFrameState = {
  /** Column ENG-42 sits in. */
  eng42Status: string;
  /** A move to Testing Internal waiting on the gate dialog. */
  pendingMove: boolean;
  /** The SharePoint link has been added to ENG-42's attachments. */
  linked: boolean;
  /** The deliverable row points at the link. */
  docSelected: boolean;
  /** Deliverable state for ENG-42. */
  docState: IssueDeliverable['state'];
};

/** Builds the store state the real components read, for one moment of the clip. */
export const buildState = (copy: GateCopy, s: GateFrameState): DemoWorkspaceState => {
  const statuses: WorkflowStatus[] = [
    {id: ST.dev, teamId: TEAM, name: copy.columns[0], color: '#f2b84b', type: 'started', position: 2, workflowScope: 'delivery'},
    {id: ST.sit, teamId: TEAM, name: copy.columns[1], color: '#b66dff', type: 'started', position: 3, workflowScope: 'delivery'},
    {id: ST.uat, teamId: TEAM, name: copy.columns[2], color: '#e879b9', type: 'started', position: 4, workflowScope: 'delivery'},
  ];
  // ENG-42 is first in the list, so it is the top card of whichever column it is in.
  const issues: Issue[] = [
    issue(ENG42, 'ENG-42', copy.cardTitle, s.eng42Status, {priority: 'High', assigneeId: 'u-sari', assigneeIds: ['u-sari'], labelIds: ['lb-feature']}),
    issue('issue-eng-45', 'ENG-45', 'Filter tugas berdasarkan label', ST.dev, {assigneeId: 'u-dimas', assigneeIds: ['u-dimas'], labelIds: ['lb-feature']}),
    issue('issue-eng-38', 'ENG-38', 'Notifikasi email untuk komentar', ST.sit, {assigneeId: 'u-nadia', assigneeIds: ['u-nadia'], labelIds: ['lb-feature']}),
    issue('issue-eng-31', 'ENG-31', 'Perbaiki urutan kolom di board', ST.uat, {priority: 'Low', assigneeId: 'u-dimas', assigneeIds: ['u-dimas'], labelIds: ['lb-bug'], workType: 'bug'}),
  ];
  const teamDeliverables: TeamDeliverable[] = [
    {id: DELIVERABLE_UT, teamId: TEAM, name: copy.deliverableName, position: 1, readyFromStatusId: ST.sit, signedFromStatusId: null, condition: null},
  ];
  const issueDeliverables: IssueDeliverable[] = [
    {issueId: ENG42, deliverableId: DELIVERABLE_UT, state: s.docState, attachmentId: s.docSelected ? ATTACHMENT_UT : null},
    {issueId: 'issue-eng-38', deliverableId: DELIVERABLE_UT, state: 'ready', attachmentId: null},
    {issueId: 'issue-eng-31', deliverableId: DELIVERABLE_UT, state: 'ready', attachmentId: null},
  ];
  const attachments: Attachment[] = s.linked
    ? [{id: ATTACHMENT_UT, issueId: ENG42, type: 'onedrive', name: copy.docName, url: `https://${copy.docUrl}`, size: null, mimeType: null, createdAt: '2026-11-20T20:30:00.000Z'}]
    : [];

  const base = {
    workspace: {id: 'ws-demo', name: 'Tim Demo', slug: 'tim-demo', createdBy: 'u-sari'},
    users,
    labels,
    statuses,
    issues,
    teamFields: [],
    issueFieldValues: [],
    teamDeliverables,
    issueDeliverables,
    attachments,
  };
  // The dialog's list comes from the app's own gate check, exactly as the store computes it on a move.
  const missing = s.pendingMove
    ? evaluateEntryRequirements({
        issueId: ENG42,
        targetStatusId: ST.sit,
        statuses,
        fields: [],
        values: [],
        deliverables: teamDeliverables,
        issueDeliverables,
      })
    : [];
  const noop = () => undefined;
  return {
    ...base,
    pendingStatusMove: s.pendingMove && missing.length ? {issueId: ENG42, patch: {statusId: ST.sit}, missing} : null,
    selectIssue: noop,
    moveIssue: noop,
    createIssue: noop,
    updateIssue: noop,
    confirmStatusMove: noop,
    cancelStatusMove: noop,
    setIssueDeliverable: noop,
    setIssueFieldValue: noop,
  };
};
