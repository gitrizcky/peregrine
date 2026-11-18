// Single source of truth for row geometry: the task grid and the Gantt both lay out rows
// from these numbers, so a row's name, dates and bar always share the same y position.
export const ROW_HEIGHT = 48;
export const HEADER_HEIGHT = 48;

export const GRID_COLUMNS = [
  { key: "row", label: "#", width: 56 },
  { key: "name", label: "WBS / Task name", width: 300 },
  { key: "start", label: "Start", width: 184 },
  { key: "finish", label: "Finish", width: 184 },
  { key: "days", label: "Days", width: 72 },
  { key: "predecessors", label: "Predecessors", width: 128 },
  { key: "mode", label: "Mode", width: 100 },
  { key: "actions", label: "Actions", width: 108 },
] as const;
export const GRID_TEMPLATE = GRID_COLUMNS.map((c, i) =>
  i === GRID_COLUMNS.length - 1 ? `minmax(${c.width}px, 1fr)` : `${c.width}px`,
).join(" ");
export const GRID_MIN_WIDTH = GRID_COLUMNS.reduce((sum, c) => sum + c.width, 0);

// Divider: by default show the row number, name, start and finish together.
export const GRID_DEFAULT_WIDTH = GRID_COLUMNS.slice(0, 4).reduce((sum, c) => sum + c.width, 0);
export const GRID_MIN_PANE = 280;
export const TIMELINE_MIN_PANE = 360;
export const GRID_WIDTH_STORAGE_KEY = "kanbankita.schedule.gridWidth";
