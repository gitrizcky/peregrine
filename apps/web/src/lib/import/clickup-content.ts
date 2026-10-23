/** ClickUp CSV text is not HTML. Decode its text escapes before escaping for the editor. */
export function normalizeClickUpText(value: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", bull: "•", ndash: "–", mdash: "—" };
  const decoded = value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (!entity.startsWith("#")) return Object.hasOwn(entities, entity) ? entities[entity] : whole;
    const point = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : whole;
  });
  // Preserve inline code and Windows paths; ClickUp exports both single and double escaped breaks.
  return decoded.replace(/`[^`\n]*`|\b[A-Za-z]:\\[^\s]+|\\{1,2}r\\{1,2}n|\\{1,2}[nr]/g, token => {
    if (token.startsWith("`") || /^[A-Za-z]:/.test(token)) return token;
    return "\n";
  }).replace(/\r\n?/g, "\n");
}
export function escapeImportHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
/** Recognize explicit list markers only: CSV exports sometimes omit the original bullets. */
export function clickUpTextToHtml(text: string): string {
  const output: string[] = [];
  let list: "ul" | "ol" | null = null;
  const closeList = () => { if (list) output.push(`</${list}>`); list = null; };
  for (const line of text.split("\n")) {
    const bullet = line.match(/^\s*[-*+•]\s+(.+)$/);
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.+)$/);
    const kind = bullet ? "ul" : numbered ? "ol" : null;
    if (kind) {
      if (list !== kind) {
        closeList();
        output.push(kind === "ol" ? `<ol start="${Number(numbered![1])}">` : "<ul>");
        list = kind;
      }
      output.push(`<li><p>${escapeImportHtml(bullet ? bullet[1] : numbered![2])}</p></li>`);
    } else {
      closeList();
      output.push(`<p>${escapeImportHtml(line)}</p>`);
    }
  }
  closeList();
  return output.join("");
}
type Source = { externalId: string; sourceUrl: string | null; parent: string | null; assignees: string[]; originalDescription: string; description: string };
function sourceNotes(row: Source) {
  return [`Imported from ClickUp: ${row.externalId}`, row.sourceUrl ? `Source: ${row.sourceUrl}` : "", row.parent ? `Original parent ID: ${row.parent}` : "", row.assignees.length ? `Original assignees: ${row.assignees.join(", ")}` : ""].filter(Boolean).join("\n");
}
export function importedDescriptionHtml(row: Source): string {
  return clickUpTextToHtml(row.description) + "<p></p>" + sourceNotes(row).split("\n").map(line => `<p>${escapeImportHtml(line)}</p>`).join("");
}
/** Exact old output is the only safe candidate for repair; edited descriptions are left alone. */
export function legacyImportedDescriptionHtml(row: Source): string {
  return `${row.originalDescription}\n\n${sourceNotes(row)}`.split("\n").map(line => `<p>${escapeImportHtml(line)}</p>`).join("");
}

/** The old editor could automatically save the legacy HTML back as plain text on opening it. */
export function legacyImportedDescriptionCandidates(row: Source): string[] {
  const text = `${row.originalDescription}\n\n${sourceNotes(row)}`.split("\n").join("\n\n");
  return [legacyImportedDescriptionHtml(row), text, text.replace(/[ \t\r\n\f]+/g, " ").trim()];
}
