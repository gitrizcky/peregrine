// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { generateHTML, generateJSON } from "@tiptap/react";
import { TableKit } from "@tiptap/extension-table";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import { sanitizeDescriptionHtml } from "@/lib/rich-text/sanitize";
import { trelloDescriptionHtml, trelloMarkdownToHtml, trelloProvenanceHtml, type ProvenanceSource } from "./trello-content";

/** The schema-relevant part of components/issues/editor-extensions.ts (the rest is UI behaviour). */
const extensions = [StarterKit.configure({ heading: { levels: [1, 2, 3] } }), TaskList, TaskItem.configure({ nested: false }), TableKit.configure({ table: { resizable: false } })];
const roundTrip = (html: string) => generateHTML(generateJSON(sanitizeDescriptionHtml(html), extensions), extensions);
const source: ProvenanceSource = { boardId: "b1", boardName: "Board", cardId: "c1", sourceUrl: "https://trello.com/c/abc", listName: "Doing", listArchived: false, archived: false, due: null, dueComplete: false, unmatchedMembers: [], attachments: [] };

describe("Trello Markdown conversion", () => {
  it("converts headings, emphasis, lists, code, quotes, rules, and links", () => {
    const html = trelloMarkdownToHtml([
      "# Title", "Some **bold**, _italic_, *star*, ~~gone~~ and `a<b>`.", "Second line", "",
      "- one", "  - nested", "- two", "", "3. three", "4. four", "", "> quoted", "", "---", "",
      "```", "<script>x</script>", "```", "[site](https://example.com \"title\") and https://example.org/path).",
    ].join("\n"));
    expect(html).toBe(
      "<h1>Title</h1><p>Some <strong>bold</strong>, <em>italic</em>, <em>star</em>, <s>gone</s> and <code>a&lt;b&gt;</code>.<br>Second line</p>" +
      "<ul><li><p>one</p><ul><li><p>nested</p></li></ul></li><li><p>two</p></li></ul><ol start=\"3\"><li><p>three</p></li><li><p>four</p></li></ol>" +
      "<blockquote><p>quoted</p></blockquote><hr><pre><code>&lt;script&gt;x&lt;/script&gt;</code></pre>" +
      "<p><a href=\"https://example.com/\">site</a> and <a href=\"https://example.org/path\">https://example.org/path</a>).</p>",
    );
  });
  it("leaves snake_case, unmatched markers, and escapes as text", () => {
    expect(trelloMarkdownToHtml("snake_case_name and 2 * 3 * 4 and \\*not em\\* and \\_x\\_")).toBe("<p>snake_case_name and 2 * 3 * 4 and *not em* and _x_</p>");
  });
  it("disables source HTML and unsafe URLs", () => {
    const html = trelloMarkdownToHtml('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](data:text/html,hi) <a href="https://e.com">a</a> ![pic](https://e.com/p.png)');
    expect(html).not.toMatch(/<img|<a href="javascript|<a href="data|<a href="https:\/\/e.com">a/);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("<a href=\"https://e.com/p.png\">Image: pic</a>");
    const sanitized = sanitizeDescriptionHtml(html);
    expect(sanitized).not.toContain("<img");
    expect(sanitized).not.toContain("javascript:");
    // Unsafe link targets keep only their label.
    expect(html).toContain("<p>&lt;img src=x onerror=alert(1)&gt; x y ");
  });
  it("keeps balanced parentheses in link targets", () => {
    expect(trelloMarkdownToHtml("[w](https://en.wikipedia.org/wiki/A_(b)) end")).toBe('<p><a href="https://en.wikipedia.org/wiki/A_(b)">w</a> end</p>');
  });
  it("escapes quotes in link targets and labels", () => {
    expect(trelloMarkdownToHtml('[a"b](https://e.com/?q=%22x)')).toBe('<p><a href="https://e.com/?q=%22x">a"b</a></p>');
  });
  it("converts simple tables", () => {
    expect(trelloMarkdownToHtml("| A | B |\n|---|---|\n| 1 | **2** |")).toBe("<table><tbody><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><td><p>1</p></td><td><p><strong>2</strong></p></td></tr></tbody></table>");
  });
  it("removes invisible characters but keeps emoji joiners", () => {
    expect(trelloMarkdownToHtml("a​b c 👩‍💻")).toBe("<p>ab c 👩‍💻</p>");
    expect(trelloMarkdownToHtml("​\n  ")).toBe("");
  });
  it("stays linear on hostile input", () => {
    const started = Date.now();
    trelloMarkdownToHtml("[".repeat(20000) + "*".repeat(20000) + "_a".repeat(5000) + "`".repeat(2000));
    expect(Date.now() - started).toBeLessThan(2000);
  });
  it("round-trips through the description editor schema without losing formatting", () => {
    const html = trelloDescriptionHtml("## Plan\n\n- **Bold** item\n  - child\n1. step\n\n> note\n\n```\ncode\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |", source);
    const once = roundTrip(html);
    expect(once).toContain("<h2>Plan</h2>");
    expect(once).toContain("<strong>Bold</strong>");
    expect(once).toMatch(/<li><p>.*<\/p><ul><li><p>child<\/p><\/li><\/ul><\/li>/);
    expect(once).toContain("<blockquote><p>note</p></blockquote>");
    expect(once).toContain("<pre><code>code</code></pre>");
    expect(once).toContain("<th");
    expect(once).toContain("<hr>");
    expect(once).toContain("Imported from Trello card c1");
    // Editing and saving again changes nothing further.
    expect(roundTrip(once)).toBe(once);
  });
});

describe("Trello provenance", () => {
  it("records source IDs, URL, list, archive state, members, and attachments", () => {
    const html = trelloProvenanceHtml({ ...source, listArchived: true, archived: true, due: "2026-01-01", dueComplete: false, unmatchedMembers: ["A <b>"], attachments: [{ name: "f.pdf", url: "https://trello.com/f.pdf" }, { name: "x", url: null, note: "link withheld" }] });
    expect(html).toContain("Imported from Trello card c1 on board “Board” (b1)");
    expect(html).toContain('Source: <a href="https://trello.com/c/abc">');
    expect(html).toContain("Original list: Doing (archived list)");
    expect(html).toContain("Archived in Trello");
    expect(html).toContain("Trello due date marked complete: no");
    expect(html).toContain("A &lt;b&gt;");
    expect(html).toContain('<a href="https://trello.com/f.pdf">f.pdf</a>');
    expect(html).toContain("x — link withheld");
  });
  it("grows the description, which counts toward the length limit", () => {
    const body = trelloMarkdownToHtml("x".repeat(100));
    expect(trelloDescriptionHtml("x".repeat(100), source).length).toBeGreaterThan(body.length + 100);
  });
});
