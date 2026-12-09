import {createContext, useContext} from 'react';
import type {
  Attachment,
  DeliverableState,
  Issue,
  IssueDeliverable,
  IssueFieldValue,
  Label,
  TeamDeliverable,
  TeamField,
  User,
  WorkflowStatus,
  Workspace,
} from '@peregrine/types';
import type {UnmetRequirement} from '@/lib/workflow/gates';

/**
 * Replaces the app's Zustand store (`@/stores/workspace-store`) inside the Remotion bundle.
 * The real components call `useWorkspaceStore(selector)`; here the state comes from a React
 * context that each scene recomputes per frame from static demo data, so renders are deterministic
 * and no server actions, database or API calls are bundled. Only the slices the reused components
 * read are present.
 */
export type DemoWorkspaceState = {
  workspace: Workspace;
  users: User[];
  labels: Label[];
  statuses: WorkflowStatus[];
  issues: Issue[];
  teamFields: TeamField[];
  issueFieldValues: IssueFieldValue[];
  teamDeliverables: TeamDeliverable[];
  issueDeliverables: IssueDeliverable[];
  attachments: Attachment[];
  pendingStatusMove: {issueId: string; patch: {statusId?: string}; missing: UnmetRequirement[]} | null;
  selectIssue: (issueId: string | null) => void;
  moveIssue: (issueId: string, statusId: string) => void;
  createIssue: (input: unknown) => void;
  updateIssue: (issueId: string, patch: unknown) => void;
  confirmStatusMove: () => void;
  cancelStatusMove: () => void;
  setIssueDeliverable: (issueId: string, deliverableId: string, patch: {state?: DeliverableState; attachmentId?: string | null}) => void;
  setIssueFieldValue: (issueId: string, fieldId: string, value: string) => void;
};

export const DemoWorkspaceContext = createContext<DemoWorkspaceState | null>(null);

export function useWorkspaceStore<T>(selector: (state: DemoWorkspaceState) => T): T {
  const state = useContext(DemoWorkspaceContext);
  if (!state) throw new Error('useWorkspaceStore used outside <DemoWorkspaceContext.Provider>');
  return selector(state);
}
