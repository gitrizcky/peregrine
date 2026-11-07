export const C = {
  forest: '#0B1F17',
  forestTop: '#10241C',
  brand: '#087F5B',
  mint: '#45D29E',
  offWhite: '#F6F8F7',
  ink: '#18211D',
  muted: '#5B6B63',
  stageLight: '#EEF2F0',
  backlog: '#8B8D98',
  ready: '#6B8AFD',
  progress: '#F2B84B',
  review: '#B061F0',
  done: '#4CC38A',
};
export const STATUS = [C.backlog, C.ready, C.progress, C.review, C.done];

export const W = 1080;
export const H = 1920;

export const FILES = {
  light: 'kanban-board-light-1920x1080.png',
  dark: 'kanban-board-dark-1920x1080.png',
  dragging: 'kanban-board-dragging-light-1920x1080.png',
  after: 'kanban-board-after-move-light-1920x1080.png',
  detail: 'issue-detail-light-1920x1080.png',
  sprint: 'cycles-sprint-light-1920x1080.png',
  workflow: 'workflow-light-1920x1080.png',
  phone: 'kanban-board-phone-1080x1920.png',
} as const;

// Board column geometry in source (1920x1080) pixels
export const COL_X = [288, 604, 920, 1236, 1552];
export const COL_W = 300;
