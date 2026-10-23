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
