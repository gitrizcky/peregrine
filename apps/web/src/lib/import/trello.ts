import { safeDocumentUrl } from "./clickup";
import { safeLinkHref, trelloDescriptionHtml, type ProvenanceSource } from "./trello-content";

/**
 * Parses and normalizes one Trello board JSON export. Runs in the browser for the preview and again on the server,
 * which always reparses the uploaded file: nothing computed here by the browser is trusted.
 */
export const MAX_TRELLO_BYTES = 2_000_000;
export const MAX_TRELLO_CARDS = 500;
export const MAX_DESCRIPTION_LENGTH = 50_000;
export const MAX_CHECKLIST_ITEMS = 200;
export const MAX_COMMENTS = 200;
export const MAX_ATTACHMENTS = 100;
/** Trello's JSON export includes at most this many actions, so older comments can be missing from large boards. */
export const TRELLO_ACTION_EXPORT_LIMIT = 1000;
export const TRELLO_TIMEZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "UTC"] as const;

export type TrelloOptions = { timezone: string; includeArchived: boolean; omitInvalidDates: boolean };
export type TrelloStatusType = "backlog" | "started" | "completed" | "cancelled";
/** List → status: an existing delivery status of the team, or a new status with an explicitly chosen category. */
export type TrelloStatusTarget = { statusId: string } | { name: string; type: TrelloStatusType };
/** The options sent with the file. The server validates them with its own schema. */
export type TrelloImportInput = TrelloOptions & {
  teamId: string; project: { mode: "board" } | { mode: "existing"; projectId: string }; sprintId: string;
  listMap: Record<string, TrelloStatusTarget>; memberMap: Record<string, string>;
};
export type TrelloList = { id: string; name: string; archived: boolean; pos: number; cards: number; archivedCards: number };
export type TrelloMember = { id: string; fullName: string; username: string };
export type TrelloLabel = { id: string; name: string; color: string; unnamed: boolean };
export type TrelloAttachment = { name: string; url: string | null; note?: string };
export type TrelloCard = {
  externalId: string; idShort: number | null; sourceUrl: string | null; title: string; markdown: string;
  listId: string; listName: string; listArchived: boolean; archived: boolean; included: boolean;
  memberIds: string[]; labelIds: string[]; start: string | null; due: string | null; dueComplete: boolean; createdAt: string | null;
  checklists: { text: string; checked: boolean }[];
  comments: { body: string; createdAt: string }[];
  documents: { name: string; url: string }[];
  attachments: TrelloAttachment[];
  warnings: string[]; errors: string[];
};
export type TrelloBoard = {
  id: string; name: string; url: string | null; lists: TrelloList[]; members: TrelloMember[]; labels: TrelloLabel[];
  cards: TrelloCard[]; warnings: string[];
};
export class TrelloFormatError extends Error {}

const LABEL_COLORS: Record<string, string> = {
  green: "#4bce97", yellow: "#e2b203", orange: "#fea362", red: "#f87168", purple: "#9f8fef",
  blue: "#579dff", sky: "#6cc3e0", lime: "#94c748", pink: "#e774bb", black: "#8590a2",
};
const DEFAULT_LABEL_COLOR = "#6e8ffb";
const ID = /^[A-Za-z0-9]{1,64}$/;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => !!value && typeof value === "object" && !Array.isArray(value);
const str = (value: unknown) => (typeof value === "string" ? value : "");
const optionalArray = (value: unknown, what: string): unknown[] => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new TrelloFormatError(`The export's ${what} field is not a list.`);
  return value;
};
function requireId(value: unknown, what: string): string {
  if (typeof value !== "string" || !ID.test(value)) throw new TrelloFormatError(`A ${what} has a missing or invalid ID.`);
  return value;
}
function position(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
}
const byPosition = <T extends { pos: number; id: string }>(a: T, b: T) => a.pos - b.pos || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function decodeTrelloFile(bytes: Uint8Array): string {
  if (bytes.byteLength > MAX_TRELLO_BYTES) throw new TrelloFormatError("The Trello export must be at most 2 MB.");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    throw new TrelloFormatError("The Trello export is not valid UTF-8 text.");
  }
}

/** Converts an exact timestamp to the calendar day it falls on in the chosen timezone. */
export function calendarDate(iso: string, timezone: string): string {
  const instant = new Date(iso);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(iso) || !Number.isFinite(instant.getTime())) throw new Error("Invalid date");
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const get = (type: string) => parts.find(part => part.type === type)?.value;
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const year = Number(get("year"));
  if (year < 1900 || year > 2200) throw new Error("Out-of-range date");
  return date;
}

export function labelDisplay(name: string, color: string | null): { name: string; color: string; unnamed: boolean } {
  const base = color?.replace(/_(dark|light|subtle|bold)$/, "") ?? "";
  const hex = LABEL_COLORS[base] ?? DEFAULT_LABEL_COLOR;
  const trimmed = name.trim();
  if (trimmed) return { name: trimmed, color: hex, unnamed: false };
  const words = color ? color.replace(/_/g, " ") : "no color";
  return { name: `Trello ${words}`, color: hex, unnamed: true };
}

function safeHttps(value: unknown): string | null {
  return typeof value === "string" ? safeLinkHref(value, false) : null;
}
const trelloHosted = (url: string) => {
  const host = new URL(url).hostname.toLowerCase();
  return host === "trello.com" || host.endsWith(".trello.com") || host.includes("trello-attachments") || host.endsWith(".atl-paas.net") || host.endsWith(".trellocdn.com");
};

export function parseTrelloBoard(text: string, options: TrelloOptions): TrelloBoard {
  if (new TextEncoder().encode(text).byteLength > MAX_TRELLO_BYTES) throw new TrelloFormatError("The Trello export must be at most 2 MB.");
  try {
    new Intl.DateTimeFormat("en", { timeZone: options.timezone }).format();
  } catch {
    throw new TrelloFormatError("Choose a valid timezone.");
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new TrelloFormatError("The file is not valid JSON. Export the board again from Trello (Menu → Print, export and share → Export as JSON).");
  }
  if (!isObject(data) || !Array.isArray(data.cards) || !Array.isArray(data.lists)) {
    throw new TrelloFormatError("Use a Trello board JSON export containing cards and lists.");
  }
  const boardId = requireId(data.id, "board");
  const boardName = str(data.name).trim();
  if (!boardName || boardName.length > 200) throw new TrelloFormatError("The board name must contain 1–200 characters.");
  if (data.cards.length > MAX_TRELLO_CARDS) throw new TrelloFormatError(`Import at most ${MAX_TRELLO_CARDS} cards per file, including archived cards.`);
  const warnings: string[] = [];
  const seen = new Map<string, Set<string>>();
  const unique = (kind: string, id: string) => {
    const ids = seen.get(kind) ?? new Set<string>();
    if (ids.has(id)) throw new TrelloFormatError(`The export contains a duplicate ${kind} ID (${id}).`);
    ids.add(id);
    seen.set(kind, ids);
  };
  const sameBoard = (entry: Json, kind: string) => {
    if (entry.idBoard !== undefined && entry.idBoard !== boardId) throw new TrelloFormatError(`A ${kind} belongs to a different board (${str(entry.id)}). Export one board per file.`);
  };

  const lists = new Map<string, TrelloList>();
  for (const raw of data.lists) {
    if (!isObject(raw)) throw new TrelloFormatError("A list entry is malformed.");
    const id = requireId(raw.id, "list");
    unique("list", id);
    sameBoard(raw, "list");
    const name = str(raw.name).trim();
    if (!name || name.length > 100) throw new TrelloFormatError(`List ${id} must have a name of 1–100 characters.`);
    lists.set(id, { id, name, archived: raw.closed === true, pos: position(raw.pos), cards: 0, archivedCards: 0 });
  }

  const members = new Map<string, TrelloMember>();
  for (const raw of optionalArray(data.members, "members")) {
    if (!isObject(raw)) continue;
    const id = requireId(raw.id, "member");
    unique("member", id);
    members.set(id, { id, fullName: str(raw.fullName).trim().slice(0, 200), username: str(raw.username).trim().slice(0, 100) });
  }
  const memberName = (id: string, fallback?: unknown) => {
    const member = members.get(id) ?? (isObject(fallback) ? { fullName: str(fallback.fullName).trim(), username: str(fallback.username).trim() } : null);
    if (!member || (!member.fullName && !member.username)) return `Unknown Trello member (${id})`;
    return member.username ? `${member.fullName || member.username} (@${member.username})` : member.fullName;
  };

  const labels = new Map<string, TrelloLabel>();
  for (const raw of optionalArray(data.labels, "labels")) {
    if (!isObject(raw)) continue;
    const id = requireId(raw.id, "label");
    unique("label", id);
    sameBoard(raw, "label");
    const display = labelDisplay(str(raw.name), typeof raw.color === "string" ? raw.color : null);
    if (display.name.length > 100) throw new TrelloFormatError(`Label ${id} has a name longer than 100 characters.`);
    labels.set(id, { id, ...display });
  }

  type Raw = { card: Json; id: string; list: TrelloList };
  const rawCards: Raw[] = [];
  for (const card of data.cards) {
    if (!isObject(card)) throw new TrelloFormatError("A card entry is malformed.");
    const id = requireId(card.id, "card");
    unique("card", id);
    if (card.idBoard !== boardId) throw new TrelloFormatError(`Card ${id} belongs to a different board. Export one board per file.`);
    const listId = requireId(card.idList, "card's list");
    const list = lists.get(listId);
    if (!list) throw new TrelloFormatError(`Card ${id} refers to list ${listId}, which is not in this export.`);
    rawCards.push({ card, id, list });
  }
  const cardIds = new Set(rawCards.map(entry => entry.id));

  const checklists = new Map<string, { id: string; pos: number; name: string; items: { id: string; pos: number; text: string; checked: boolean }[]; omitted: boolean }[]>();
  for (const raw of optionalArray(data.checklists, "checklists")) {
    if (!isObject(raw)) throw new TrelloFormatError("A checklist entry is malformed.");
    const id = requireId(raw.id, "checklist");
    unique("checklist", id);
    sameBoard(raw, "checklist");
    const cardId = requireId(raw.idCard, "checklist's card");
    if (!cardIds.has(cardId)) throw new TrelloFormatError(`Checklist ${id} refers to card ${cardId}, which is not in this export.`);
    let omitted = false;
    const items = optionalArray(raw.checkItems, "checklist items").map(item => {
      if (!isObject(item)) throw new TrelloFormatError(`Checklist ${id} has a malformed item.`);
      const itemId = requireId(item.id, "checklist item");
      unique("checklist item", itemId);
      if (item.due || item.idMember) omitted = true;
      return { id: itemId, pos: position(item.pos), text: str(item.name).trim(), checked: item.state === "complete" };
    }).sort(byPosition);
    const group = checklists.get(cardId) ?? [];
    group.push({ id, pos: position(raw.pos), name: str(raw.name).trim(), items, omitted });
    checklists.set(cardId, group);
  }

  const comments = new Map<string, { id: string; date: string; body: string }[]>();
  const created = new Map<string, string>();
  const actions = optionalArray(data.actions, "actions");
  let orphanComments = 0;
  let customFieldHistory = false;
  for (const action of actions) {
    if (!isObject(action)) continue;
    const type = str(action.type);
    if (type === "updateCustomFieldItem" || type === "createCustomField") customFieldHistory = true;
    if (type !== "commentCard" && type !== "createCard") continue;
    const id = requireId(action.id, "action");
    unique("action", id);
    const info = isObject(action.data) ? action.data : {};
    const cardId = isObject(info.card) ? str(info.card.id) : str(info.idCard);
    const date = str(action.date);
    const instant = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/.test(date) && Number.isFinite(Date.parse(date)) ? new Date(date).toISOString() : null;
    if (!cardIds.has(cardId)) {
      if (type === "commentCard") orphanComments++;
      continue;
    }
    if (type === "createCard") {
      if (instant) created.set(cardId, instant);
      continue;
    }
    const text = str(info.text);
    if (!text.trim()) continue;
    if (!instant) throw new TrelloFormatError(`Comment ${id} has a missing or invalid date.`);
    const author = memberName(str(action.idMemberCreator), action.memberCreator);
    const header = `[Imported from Trello — original author: ${author}, ${instant.slice(0, 16).replace("T", " ")} UTC]`;
    const group = comments.get(cardId) ?? [];
    group.push({ id, date: instant, body: `${header}\n${text}` });
    comments.set(cardId, group);
  }
  if (actions.length >= TRELLO_ACTION_EXPORT_LIMIT) warnings.push(`This export contains ${actions.length} actions, Trello's export limit; older comments and creation times may be missing.`);
  if (orphanComments) warnings.push(`${orphanComments} comment(s) belong to cards that are not in this export and are skipped.`);
  if (customFieldHistory || optionalArray(data.customFields, "custom fields").length) warnings.push("Custom fields are not imported, and deleted custom fields are not reconstructed from activity history.");

  const cards = rawCards.map(({ card, id, list }): TrelloCard => {
    const cardWarnings: string[] = [], cardErrors: string[] = [];
    const archived = card.closed === true || list.archived;
    const included = !archived || options.includeArchived;
    if (included) {
      list.cards++;
      if (archived) list.archivedCards++;
    }
    const title = str(card.name).trim();
    if (!title || title.length > 500) cardErrors.push(`Title must contain 1–500 characters (it has ${title.length}).`);
    const markdown = str(card.desc);
    const date = (key: "start" | "due") => {
      const value = card[key];
      if (value === null || value === undefined || value === "") return null;
      try {
        return calendarDate(str(value), options.timezone);
      } catch {
        (options.omitInvalidDates ? cardWarnings : cardErrors).push(`${key === "start" ? "Start" : "Due"} date is invalid${options.omitInvalidDates ? " and is omitted" : ""}.`);
        return null;
      }
    };
    let start = date("start"), due = date("due");
    if (start && due && start > due) {
      (options.omitInvalidDates ? cardWarnings : cardErrors).push(`Start date is after the due date${options.omitInvalidDates ? "; both dates are omitted" : ""}.`);
      if (options.omitInvalidDates) start = due = null;
    }
    const memberIds = [...new Set(Array.isArray(card.idMembers) ? card.idMembers.filter((m): m is string => typeof m === "string" && ID.test(m)) : [])];
    const unknownMembers = memberIds.filter(m => !members.has(m));
    if (unknownMembers.length) cardWarnings.push(`${unknownMembers.length} member(s) have no details in this export.`);
    const labelIds = [...new Set(Array.isArray(card.idLabels) ? card.idLabels.filter((l): l is string => typeof l === "string") : [])];
    const knownLabels = labelIds.filter(l => labels.has(l));
    if (knownLabels.length < labelIds.length) cardWarnings.push(`${labelIds.length - knownLabels.length} label(s) have no details in this export and are skipped.`);

    const groups = (checklists.get(id) ?? []).sort(byPosition);
    const checklistItems = groups.flatMap(group => group.items.map(item => ({ text: group.name ? `${group.name}: ${item.text}` : item.text, checked: item.checked })));
    if (checklistItems.some(item => !item.text.trim() || item.text.length > 2000)) cardErrors.push("Checklist items must contain 1–2,000 characters.");
    if (groups.some(group => group.omitted)) cardWarnings.push("Checklist item due dates and assignees are not imported.");

    const cardComments = (comments.get(id) ?? []).sort((a, b) => a.date.localeCompare(b.date) || (a.id < b.id ? -1 : 1));
    if (cardComments.some(comment => comment.body.length > 20000)) cardErrors.push("A comment exceeds 20,000 characters.");
    const badge = isObject(card.badges) && typeof card.badges.comments === "number" ? card.badges.comments : null;
    if (badge !== null && badge > cardComments.length) cardWarnings.push(`Trello reports ${badge} comments, but only ${cardComments.length} are in this export.`);

    const documents: TrelloCard["documents"] = [];
    const attachments: TrelloAttachment[] = [];
    const rawAttachments = Array.isArray(card.attachments) ? card.attachments : [];
    for (const entry of rawAttachments) {
      if (!isObject(entry)) { cardWarnings.push("An attachment entry is malformed and is skipped."); continue; }
      const name = (str(entry.name).trim() || str(entry.fileName).trim() || "Untitled attachment");
      if (name.length > 300) { cardErrors.push("An attachment name exceeds 300 characters."); continue; }
      // Trello's own flags are not trusted to mark an attachment safe; any value other than false withholds the link.
      if (entry.isMalicious !== undefined && entry.isMalicious !== false) {
        attachments.push({ name, url: null, note: "link withheld: flagged as unsafe by Trello" });
        cardWarnings.push(`Attachment “${name}” is flagged as unsafe; its link is not kept.`);
        continue;
      }
      const url = safeHttps(entry.url);
      if (!url) {
        attachments.push({ name, url: null, note: "link withheld: not a safe HTTPS URL" });
        cardWarnings.push(`Attachment “${name}” does not have a safe HTTPS link; only its name is kept.`);
        continue;
      }
      // Files hosted by Trello need a Trello sign-in, so they are noted rather than attached as documents.
      const document = trelloHosted(url) ? null : safeDocumentUrl(url);
      if (document && !documents.some(doc => doc.url === document)) documents.push({ name, url: document });
      else if (!document) attachments.push({ name, url });
    }
    if (checklistItems.length > MAX_CHECKLIST_ITEMS) cardErrors.push(`More than ${MAX_CHECKLIST_ITEMS} checklist items.`);
    if (cardComments.length > MAX_COMMENTS) cardErrors.push(`More than ${MAX_COMMENTS} comments.`);
    if (rawAttachments.length > MAX_ATTACHMENTS) cardErrors.push(`More than ${MAX_ATTACHMENTS} attachments.`);
    if (Array.isArray(card.customFieldItems) && card.customFieldItems.length) cardWarnings.push("Custom field values are not imported.");
    if (Array.isArray(card.idMembersVoted) && card.idMembersVoted.length) cardWarnings.push("Votes are not imported.");
    const createdAt = created.get(id) ?? null;
    if (!createdAt) cardWarnings.push("Creation time is not in this export; the import time is used.");
    const idShort = typeof card.idShort === "number" ? card.idShort : null;
    return {
      externalId: id, idShort, sourceUrl: safeHttps(card.url) ?? safeHttps(card.shortUrl), title, markdown,
      listId: list.id, listName: list.name, listArchived: list.archived, archived, included,
      memberIds, labelIds: knownLabels, start, due, dueComplete: card.dueComplete === true, createdAt,
      checklists: checklistItems, comments: cardComments.map(({ body, date }) => ({ body, createdAt: date })),
      documents, attachments, warnings: cardWarnings, errors: cardErrors,
    };
  });
  return {
    id: boardId, name: boardName, url: safeHttps(data.url), lists: [...lists.values()].sort(byPosition),
    members: [...members.values()], labels: [...labels.values()], cards, warnings,
  };
}

/** Source member names for members that are not mapped to a destination user. */
export function unmatchedMembers(card: TrelloCard, board: Pick<TrelloBoard, "members">, memberMap: Record<string, string>): string[] {
  return card.memberIds.filter(id => !memberMap[id]).map(id => {
    const member = board.members.find(m => m.id === id);
    if (!member) return `Unknown Trello member (${id})`;
    return member.username ? `${member.fullName || member.username} (@${member.username})` : member.fullName || id;
  });
}

export function provenance(card: TrelloCard, board: Pick<TrelloBoard, "id" | "name" | "members">, memberMap: Record<string, string>): ProvenanceSource {
  return {
    boardId: board.id, boardName: board.name, cardId: card.externalId, sourceUrl: card.sourceUrl, listName: card.listName,
    listArchived: card.listArchived, archived: card.archived, due: card.due, dueComplete: card.dueComplete,
    unmatchedMembers: unmatchedMembers(card, board, memberMap), attachments: card.attachments,
  };
}

export function cardDescriptionHtml(card: TrelloCard, board: Pick<TrelloBoard, "id" | "name" | "members">, memberMap: Record<string, string>): string {
  return trelloDescriptionHtml(card.markdown, provenance(card, board, memberMap));
}

/** Labels used by the included cards, grouped by the name they will have in KanbanKita (names match case-insensitively). */
export function labelGroups(board: TrelloBoard): { key: string; name: string; color: string; sourceIds: string[] }[] {
  const used = new Set(board.cards.filter(card => card.included).flatMap(card => card.labelIds));
  const groups = new Map<string, { key: string; name: string; color: string; sourceIds: string[] }>();
  for (const label of board.labels.filter(l => used.has(l.id))) {
    const key = label.name.toLowerCase();
    const group = groups.get(key) ?? { key, name: label.name, color: label.color, sourceIds: [] };
    group.sourceIds.push(label.id);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Destination users whose name or email exactly matches the source member; used only when the match is unique. */
export function suggestMember(member: TrelloMember, users: { id: string; name: string; email: string }[]): string {
  const keys = [member.fullName, member.username].map(v => v.trim().toLowerCase()).filter(Boolean);
  const matches = users.filter(user => keys.includes(user.name.trim().toLowerCase()) || keys.includes(user.email.trim().toLowerCase()));
  return matches.length === 1 ? matches[0].id : "";
}

/** Lists that hold included archived cards (or are archived themselves) are never mapped automatically. */
export function suggestStatus(list: TrelloList, statuses: { id: string; name: string }[]): string {
  if (list.archived || list.archivedCards) return "";
  const matches = statuses.filter(status => status.name.trim().toLowerCase() === list.name.toLowerCase());
  return matches.length === 1 ? matches[0].id : "";
}
