import { describe, expect, it } from "vitest";
import { clickUpTextToHtml, importedDescriptionHtml, legacyImportedDescriptionHtml, legacyImportedDescriptionCandidates, normalizeClickUpText } from "./clickup-content";
import { previewClickUp } from "./clickup";

describe("ClickUp description formatting", () => {
  it("decodes single and double escaped newlines, CRLF, and HTML spaces", () => {
    expect(normalizeClickUpText(String.raw`First\n\nSecond\\nThird\r\nFourth&#x20;&amp; rest`)).toBe("First\n\nSecond\nThird\nFourth & rest");
    expect(normalizeClickUpText("First\r\nSecond\rThird")).toBe("First\nSecond\nThird");
  });
  it("preserves inline code, Windows paths, and other backslash escapes", () => {
    const value = String.raw`Use C:\new\notes.txt and \d+ or ` + '`\\n`';
    expect(normalizeClickUpText(value)).toBe(value);
  });
  it("renders explicit bullet and numbered lists while escaping source HTML", () => {
    const html = clickUpTextToHtml(normalizeClickUpText(String.raw`- New endpoint\n- SIT &lt;script&gt;\n\n3. Review\n4. Ship\nNotes`));
    expect(html).toBe('<ul><li><p>New endpoint</p></li><li><p>SIT &lt;script&gt;</p></li></ul><p></p><ol start="3"><li><p>Review</p></li><li><p>Ship</p></li></ol><p>Notes</p>');
    expect(clickUpTextToHtml(normalizeClickUpText('&bull; First\n• Second'))).toContain('<ul><li><p>First</p></li><li><p>Second</p></li></ul>');
  });
  it("retains paragraph spacing without inventing missing bullet markers", () => {
    const html = clickUpTextToHtml(normalizeClickUpText(String.raw`new MyAds endpoint, new payload mapping\\nMax 13 Jul for SIT\\n\\n\\nno change in orch plan`));
    expect(html).toBe('<p>new MyAds endpoint, new payload mapping</p><p>Max 13 Jul for SIT</p><p></p><p></p><p>no change in orch plan</p>');
  });
  it("turns section labels into headings and keeps other colon lines as paragraphs", () => {
    const html = clickUpTextToHtml(normalizeClickUpText(String.raw`Affected Components :\n\nsvc-alpha\nPlan: keep as text\n## Sub title`));
    expect(html).toBe('<h3>Affected Components</h3><p></p><p>svc-alpha</p><p>Plan: keep as text</p><h2>Sub title</h2>');
  });
  it("renders task checkboxes in the editor's task-list shape", () => {
    const html = clickUpTextToHtml("- [x] Ship it\n[ ] Review");
    expect(html).toBe('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Ship it</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Review</p></div></li></ul>');
  });
  it("applies inline markdown and links only to safe schemes", () => {
    const html = clickUpTextToHtml(normalizeClickUpText("**Bold** _it_ `x<y` [docs](https://example.com/a?b=1&c=2) [bad](javascript:alert(1))"));
    expect(html).toBe('<p><strong>Bold</strong> <em>it</em> <code>x&lt;y</code> <a href="https://example.com/a?b=1&amp;c=2">docs</a> [bad](javascript:alert(1))</p>');
  });
  it("links bare URLs but keeps trailing sentence punctuation as text", () => {
    expect(clickUpTextToHtml("See https://example.com/spec.")).toBe('<p>See <a href="https://example.com/spec">https://example.com/spec</a>.</p>');
  });
  it("links angle-bracket URLs without swallowing the bracket, and leaves bare http as text", () => {
    expect(clickUpTextToHtml(normalizeClickUpText("see <https://a.com/x> now"))).toBe('<p>see &lt;<a href="https://a.com/x">https://a.com/x</a>&gt; now</p>');
    expect(clickUpTextToHtml("go http://insecure.example/x")).toBe("<p>go http://insecure.example/x</p>");
    // An explicit markdown link may still use http.
    expect(clickUpTextToHtml("[old](http://legacy.example)")).toBe('<p><a href="http://legacy.example">old</a></p>');
  });
  it("only promotes a trailing label to a heading when a blank line follows it", () => {
    expect(clickUpTextToHtml("Notes:")).toBe("<p>Notes:</p>");
    expect(clickUpTextToHtml("Intro\nNotes:")).toBe("<p>Intro</p><p>Notes:</p>");
    expect(clickUpTextToHtml("Notes:\n")).toBe("<h3>Notes</h3><p></p>");
    expect(clickUpTextToHtml("Notes:\n\nbody")).toBe("<h3>Notes</h3><p></p><p>body</p>");
  });
  it("links short labels but stays fast on a long line of brackets", () => {
    expect(clickUpTextToHtml("[docs](https://a.com/x)")).toBe('<p><a href="https://a.com/x">docs</a></p>');
    // A label over 200 characters is not a link label (the URL after it is still linked as a bare URL).
    const label = "x".repeat(201);
    expect(clickUpTextToHtml(`[${label}](https://a.com/x)`)).not.toContain(`>${label}</a>`);
    // 45,000 characters is the importer's per-description cap; this used to take ~700ms.
    const started = performance.now();
    clickUpTextToHtml("[".repeat(45000));
    expect(performance.now() - started).toBeLessThan(250);
  });
  it("keeps fenced code literal and treats zero-width-only lines as blank lines", () => {
    const html = clickUpTextToHtml("```\n- not a list <b>\n```\n‌\n \nDone");
    expect(html).toBe('<pre><code>- not a list &lt;b&gt;</code></pre><p></p><p></p><p>Done</p>');
    expect(clickUpTextToHtml("")).toBe("");
  });
  it("renders source notes as a rule followed by a list with a real source link", () => {
    const html = importedDescriptionHtml({ externalId: "86a", sourceUrl: "https://app.clickup.com/t/86a", parent: null, assignees: ["Rizcky"], originalDescription: "", description: "" });
    expect(html).toBe('<hr><ul><li><p>Imported from ClickUp: 86a</p></li><li><p>Source: <a href="https://app.clickup.com/t/86a">https://app.clickup.com/t/86a</a></p></li><li><p>Original assignees: Rizcky</p></li></ul>');
  });
  it("keeps the previous importer output as a repair candidate", () => {
    const row = { externalId: "a", sourceUrl: null, parent: null, assignees: [], originalDescription: "- one", description: "- one" };
    expect(legacyImportedDescriptionCandidates(row)).toContain('<ul><li><p>one</p></li></ul><p></p><p>Imported from ClickUp: a</p>');
  });
  it("decodes before document extraction and retains raw text for exact legacy repair", () => {
    const originalDescription = String.raw`- Spec https://example.sharepoint.com/spec\\n- Review&#x20;`;
    const [row] = previewClickUp(`Task ID;Task Name;Task Content\na;Task;"${originalDescription}"`, { dateOrder: "MDY", timezone: "Asia/Jakarta", omitInvalidDates: false });
    expect(row.originalDescription).toBe(originalDescription);
    expect(row.description).toBe('- Spec https://example.sharepoint.com/spec\n- Review ');
    expect(row.documents[0].url).toBe('https://example.sharepoint.com/spec');
    expect(legacyImportedDescriptionHtml(row)).toContain(originalDescription.replace('&', '&amp;'));
    expect(legacyImportedDescriptionCandidates(row)).toContain(`${originalDescription}    Imported from ClickUp: a`.replace(/ +/g, " "));
    expect(importedDescriptionHtml(row)).toContain('<ul>');
    expect(importedDescriptionHtml(row)).not.toContain('\\n');
  });
  it("never interprets decoded source HTML or invalid entities as markup", () => {
    expect(normalizeClickUpText('&constructor; &unknown;')).toBe('&constructor; &unknown;');
    const html = clickUpTextToHtml(normalizeClickUpText('&lt;img src=x onerror=alert(1)&gt; &amp; &#0; &#x110000;'));
    expect(html).toBe('<p>&lt;img src=x onerror=alert(1)&gt; &amp; &amp;#0; &amp;#x110000;</p>');
  });
});
