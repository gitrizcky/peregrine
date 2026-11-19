/** Synthetic Trello exports for tests. Never commit real board exports. */
export const BOARD_ID = "b0000000000000000000000a";
let counter = 0;
export const tid = (prefix = "c") => `${prefix}${String(++counter).padStart(23, "0")}`.slice(0, 24);

type Card = Record<string, unknown>;
export function card(id: string, list: string, extra: Card = {}): Card {
  return { id, idBoard: BOARD_ID, idList: list, name: `Card ${id}`, desc: "", closed: false, idMembers: [], idLabels: [], due: null, start: null, dueComplete: false, url: `https://trello.com/c/${id.slice(-8)}/card`, idShort: 1, badges: { comments: 0 }, attachments: [], ...extra };
}
export function board(extra: Record<string, unknown> = {}) {
  return {
    id: BOARD_ID, name: "Synthetic board", url: "https://trello.com/b/abcd1234/synthetic-board",
    lists: [
      { id: "l00000000000000000000001", name: "To Do", closed: false, pos: 1, idBoard: BOARD_ID },
      { id: "l00000000000000000000002", name: "On Hold", closed: false, pos: 2, idBoard: BOARD_ID },
      { id: "l00000000000000000000003", name: "On Hold", closed: false, pos: 3, idBoard: BOARD_ID },
    ],
    members: [{ id: "m00000000000000000000001", fullName: "Maya Chen", username: "mayachen" }],
    labels: [
      { id: "a00000000000000000000001", idBoard: BOARD_ID, name: "", color: "green" },
      { id: "a00000000000000000000002", idBoard: BOARD_ID, name: "Urgent", color: "red" },
      { id: "a00000000000000000000003", idBoard: BOARD_ID, name: "urgent", color: "orange" },
    ],
    cards: [] as Card[], checklists: [] as Record<string, unknown>[], actions: [] as Record<string, unknown>[],
    ...extra,
  };
}
export const LIST_TODO = "l00000000000000000000001";
export const LIST_HOLD_A = "l00000000000000000000002";
export const LIST_HOLD_B = "l00000000000000000000003";
