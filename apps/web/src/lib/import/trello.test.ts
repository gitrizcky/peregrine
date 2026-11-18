import { describe, expect, it } from "vitest";
import { calendarDate, cardDescriptionHtml, decodeTrelloFile, labelDisplay, labelGroups, parseTrelloBoard, suggestMember, suggestStatus, TrelloFormatError } from "./trello";
import { board, BOARD_ID, card, LIST_HOLD_A, LIST_HOLD_B, LIST_TODO, tid } from "./trello-fixture";

const options = { timezone: "Asia/Jakarta", includeArchived: false, omitInvalidDates: false };
const parse = (data: unknown, extra: Partial<typeof options> = {}) => parseTrelloBoard(JSON.stringify(data), { ...options, ...extra });

describe("Trello export validation", () => {
  it("rejects malformed JSON, non-board files, and oversized input", () => {
    expect(() => parseTrelloBoard("{", options)).toThrow(TrelloFormatError);
    expect(() => parse({ name: "x" })).toThrow("cards and lists");
    expect(() => parseTrelloBoard(" ".repeat(2_000_001), options)).toThrow("2 MB");
    expect(() => decodeTrelloFile(new Uint8Array([0xff, 0xfe, 0x00]))).toThrow("UTF-8");
    expect(decodeTrelloFile(new TextEncoder().encode("﻿{}"))).toBe("{}");
  });
  it("limits total cards including archived ones", () => {
    const data = board({ cards: Array.from({ length: 501 }, () => card(tid(), LIST_TODO, { closed: true })) });
    expect(() => parse(data)).toThrow("500 cards");
  });
  it("rejects duplicate IDs, foreign-board cards, and unresolved references", () => {
    const id = tid();
    expect(() => parse(board({ cards: [card(id, LIST_TODO), card(id, LIST_TODO)] }))).toThrow("duplicate card ID");
    expect(() => parse(board({ cards: [card(tid(), LIST_TODO, { idBoard: "b0000000000000000000000f" })] }))).toThrow("different board");
    expect(() => parse(board({ cards: [card(tid(), "l0000000000000000000000f")] }))).toThrow("not in this export");
    expect(() => parse(board({ cards: [card(tid(), LIST_TODO)], checklists: [{ id: tid("k"), idCard: "c0000000000000000000ffff", name: "x", checkItems: [] }] }))).toThrow("not in this export");
    expect(() => parse(board({ cards: [card("bad id!", LIST_TODO)] }))).toThrow("invalid ID");
  });
  it("ignores unknown optional fields", () => {
    const parsed = parse(board({ prefs: { anything: true }, pluginData: [1], cards: [card(tid(), LIST_TODO, { cover: { color: "x" }, futureField: 1 })] }));
    expect(parsed.cards).toHaveLength(1);
    expect(parsed.cards[0].errors).toEqual([]);
  });
  it("keeps same-name lists distinct and maps only unique status names automatically", () => {
    const parsed = parse(board({ cards: [card(tid(), LIST_HOLD_A), card(tid(), LIST_HOLD_B)] }));
    expect(parsed.lists.filter(list => list.name === "On Hold").map(list => list.id)).toEqual([LIST_HOLD_A, LIST_HOLD_B]);
    expect(parsed.cards.map(c => c.listId)).toEqual([LIST_HOLD_A, LIST_HOLD_B]);
    const list = parsed.lists[1];
    expect(suggestStatus(list, [{ id: "s1", name: "on hold" }])).toBe("s1");
    expect(suggestStatus(list, [{ id: "s1", name: "On Hold" }, { id: "s2", name: "on hold " }])).toBe("");
    expect(suggestStatus({ ...parsed.lists[0], name: "RFS" }, [{ id: "s1", name: "Ready" }])).toBe("");
  });
});

describe("Trello card normalization", () => {
  it("excludes archived cards by default and never auto-maps lists holding included archived cards", () => {
    const data = board({ cards: [card(tid(), LIST_TODO), card(tid(), LIST_TODO, { closed: true }), card(tid(), LIST_HOLD_A, { closed: true })] });
    const excluded = parse(data);
    expect(excluded.cards.map(c => c.included)).toEqual([true, false, false]);
    expect(excluded.lists.find(l => l.id === LIST_HOLD_A)!.cards).toBe(0);
    const included = parse(data, { includeArchived: true });
    expect(included.cards.every(c => c.included)).toBe(true);
    const hold = included.lists.find(l => l.id === LIST_HOLD_A)!;
    expect(hold.archivedCards).toBe(1);
    expect(suggestStatus(hold, [{ id: "s1", name: "On Hold" }])).toBe("");
    expect(cardDescriptionHtml(included.cards[1], included, {})).toContain("Archived in Trello");
  });
  it("treats cards in archived lists as archived", () => {
    const data = board({ cards: [card(tid(), LIST_TODO)] });
    data.lists[0].closed = true;
    expect(parse(data).cards[0].included).toBe(false);
  });
  it("orders checklists and items by position and keeps completion state", () => {
    const id = tid();
    const data = board({
      cards: [card(id, LIST_TODO)],
      checklists: [
        { id: tid("k"), idCard: id, idBoard: BOARD_ID, name: "Second", pos: 200, checkItems: [{ id: tid("i"), name: "b", state: "incomplete", pos: 1 }] },
        { id: tid("k"), idCard: id, idBoard: BOARD_ID, name: "First", pos: 100, checkItems: [
          { id: tid("i"), name: "late", state: "incomplete", pos: 50 },
          { id: tid("i"), name: "early", state: "complete", pos: 10, due: "2026-01-01T00:00:00.000Z" },
        ] },
      ],
    });
    const [parsed] = parse(data).cards;
    expect(parsed.checklists).toEqual([{ text: "First: early", checked: true }, { text: "First: late", checked: false }, { text: "Second: b", checked: false }]);
    expect(parsed.warnings.join(" ")).toContain("due dates and assignees");
  });
  it("imports only comment actions, ordered by time then ID, with the original author", () => {
    const id = tid();
    const action = (actionId: string, date: string, text: string, type = "commentCard") => ({ id: actionId, type, date, idMemberCreator: "m00000000000000000000001", memberCreator: { fullName: "Maya Chen", username: "mayachen" }, data: { text, card: { id } } });
    const data = board({
      cards: [card(id, LIST_TODO, { badges: { comments: 4 } })],
      actions: [
        action("a00000000000000000000009", "2026-01-02T00:00:00.000Z", "second-b"),
        action("a00000000000000000000008", "2026-01-02T00:00:00.000Z", "second-a"),
        action("a00000000000000000000007", "2026-01-01T00:00:00.000Z", "first"),
        action("a00000000000000000000006", "2026-01-03T00:00:00.000Z", "not a comment", "updateCard"),
        { ...action("a00000000000000000000005", "2025-12-31T10:00:00.000Z", ""), type: "createCard" },
      ],
    });
    const [parsed] = parse(data).cards;
    expect(parsed.comments.map(c => c.body.split("\n")[1])).toEqual(["first", "second-a", "second-b"]);
    expect(parsed.comments[0].body).toMatch(/^\[Imported from Trello — original author: Maya Chen \(@mayachen\), 2026-01-01 00:00 UTC\]/);
    expect(parsed.createdAt).toBe("2025-12-31T10:00:00.000Z");
    expect(parsed.warnings.join(" ")).toContain("Trello reports 4 comments, but only 3");
  });
  it("warns when creation time is missing and when the export hit Trello's action limit", () => {
    const data = board({ cards: [card(tid(), LIST_TODO)], actions: Array.from({ length: 1000 }, (_, i) => ({ id: `a${String(i).padStart(23, "0")}`, type: "updateCard", date: "2026-01-01T00:00:00.000Z", data: {} })) });
    const parsed = parse(data);
    expect(parsed.cards[0].warnings.join(" ")).toContain("Creation time is not in this export");
    expect(parsed.warnings.join(" ")).toContain("export limit");
  });
  it("converts start and due timestamps to calendar dates in the chosen timezone", () => {
    expect(calendarDate("2026-03-31T17:30:00.000Z", "Asia/Jakarta")).toBe("2026-04-01");
    expect(calendarDate("2026-03-31T17:30:00.000Z", "UTC")).toBe("2026-03-31");
    expect(calendarDate("2026-03-31T15:30:00.000Z", "Asia/Jayapura")).toBe("2026-04-01");
    const [parsed] = parse(board({ cards: [card(tid(), LIST_TODO, { start: "2026-03-31T16:59:00.000Z", due: "2026-03-31T17:00:00.000Z" })] })).cards;
    expect([parsed.start, parsed.due]).toEqual(["2026-03-31", "2026-04-01"]);
  });
  it("blocks invalid dates unless omission is chosen explicitly", () => {
    const data = board({ cards: [card(tid(), LIST_TODO, { due: "soon" }), card(tid(), LIST_TODO, { start: "2026-05-02T00:00:00Z", due: "2026-05-01T00:00:00Z" })] });
    const strict = parse(data);
    expect(strict.cards[0].errors.join(" ")).toContain("Due date is invalid");
    expect(strict.cards[1].errors.join(" ")).toContain("after the due date");
    const lenient = parse(data, { omitInvalidDates: true });
    expect(lenient.cards.flatMap(c => c.errors)).toEqual([]);
    expect([lenient.cards[1].start, lenient.cards[1].due]).toEqual([null, null]);
    expect(lenient.cards[1].warnings.join(" ")).toContain("omitted");
  });
  it("preserves dueComplete only as provenance", () => {
    const parsed = parse(board({ cards: [card(tid(), LIST_TODO, { due: "2026-05-01T00:00:00Z", dueComplete: true })] }));
    expect(parsed.cards[0].dueComplete).toBe(true);
    expect(cardDescriptionHtml(parsed.cards[0], parsed, {})).toContain("Trello due date marked complete: yes");
  });
  it("enforces per-card limits without truncating", () => {
    const id = tid();
    const data = board({
      cards: [card(id, LIST_TODO, { name: "x".repeat(501), attachments: Array.from({ length: 101 }, (_, i) => ({ name: `f${i}`, url: `https://example.com/${i}.pdf`, isMalicious: false })) })],
      checklists: [{ id: tid("k"), idCard: id, name: "c", checkItems: Array.from({ length: 201 }, () => ({ id: tid("i"), name: "item", state: "incomplete", pos: 1 })) }],
    });
    const errors = parse(data).cards[0].errors.join(" ");
    expect(errors).toContain("Title must contain");
    expect(errors).toContain("checklist items");
    expect(errors).toContain("attachments");
  });
});

describe("Trello members, labels, and attachments", () => {
  const users = [{ id: "u1", name: "Maya Chen", email: "maya@example.com" }, { id: "u2", name: "Sam", email: "sam@example.com" }, { id: "u3", name: "sam", email: "other@example.com" }];
  it("suggests only unique exact name or email matches", () => {
    expect(suggestMember({ id: "m", fullName: "maya chen", username: "x" }, users)).toBe("u1");
    expect(suggestMember({ id: "m", fullName: "Sam", username: "" }, users)).toBe("");
    expect(suggestMember({ id: "m", fullName: "May", username: "" }, users)).toBe("");
    expect(suggestMember({ id: "m", fullName: "", username: "maya@example.com" }, users)).toBe("u1");
  });
  it("keeps unmatched members in the import details", () => {
    const parsed = parse(board({ cards: [card(tid(), LIST_TODO, { idMembers: ["m00000000000000000000001", "m0000000000000000000000f"] })] }));
    const html = cardDescriptionHtml(parsed.cards[0], parsed, { m00000000000000000000001: "" });
    expect(html).toContain("Trello members not assigned: Maya Chen (@mayachen), Unknown Trello member (m0000000000000000000000f)");
    expect(cardDescriptionHtml(parsed.cards[0], parsed, { m00000000000000000000001: "u1" })).not.toContain("Maya Chen");
    expect(parsed.cards[0].warnings.join(" ")).toContain("no details");
  });
  it("names unnamed labels deterministically and groups case-insensitive merges", () => {
    expect(labelDisplay("", "green")).toEqual({ name: "Trello green", color: "#4bce97", unnamed: true });
    expect(labelDisplay("", "green_dark").name).toBe("Trello green dark");
    expect(labelDisplay("", null).name).toBe("Trello no color");
    const parsed = parse(board({ cards: [card(tid(), LIST_TODO, { idLabels: ["a00000000000000000000001", "a00000000000000000000002", "a00000000000000000000003", "a0000000000000000000000f"] })] }));
    expect(labelGroups(parsed).map(g => [g.name, g.sourceIds.length])).toEqual([["Trello green", 1], ["Urgent", 2]]);
    expect(parsed.cards[0].warnings.join(" ")).toContain("label(s) have no details");
  });
  it("attaches safe document links, notes Trello-hosted files, and withholds flagged or unsafe links", () => {
    const parsed = parse(board({ cards: [card(tid(), LIST_TODO, { attachments: [
      { name: "Spec", url: "https://contoso.sharepoint.com/sites/x/spec", isUpload: false, isMalicious: false },
      { name: "upload.pdf", url: "https://trello.com/1/cards/x/attachments/y/download/upload.pdf", isUpload: true, isMalicious: false },
      // An upload flag cannot make a file look like a safe external document.
      { name: "lying.pdf", url: "https://trello.com/1/cards/x/attachments/z/download/lying.pdf", isUpload: false },
      { name: "evil.pdf", url: "https://example.com/evil.pdf", isMalicious: true },
      { name: "flag-string.pdf", url: "https://example.com/flag.pdf", isMalicious: "false" },
      { name: "script", url: "javascript:alert(1)" },
      { name: "creds", url: "https://user:pw@example.com/a.pdf" },
      { name: "http", url: "http://example.com/a.pdf" },
    ] })] }));
    const [c] = parsed.cards;
    expect(c.documents).toEqual([{ name: "Spec", url: "https://contoso.sharepoint.com/sites/x/spec" }]);
    expect(c.attachments.map(a => [a.name, a.url])).toEqual([
      ["upload.pdf", "https://trello.com/1/cards/x/attachments/y/download/upload.pdf"],
      ["lying.pdf", "https://trello.com/1/cards/x/attachments/z/download/lying.pdf"],
      ["evil.pdf", null], ["flag-string.pdf", null], ["script", null], ["creds", null], ["http", null],
    ]);
    const html = cardDescriptionHtml(c, parsed, {});
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("evil.pdf\"");
    expect(html).toContain("flagged as unsafe");
  });
});
