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
function escapeAttribute(text: string): string {
  return escapeImportHtml(text).replace(/"/g, "&quot;");
}

const zeroWidth = /[​-‍⁠﻿]/g;
/**
 * Runs on already-escaped text. Markers are ASCII, so they survive escaping untouched.
 * Link labels are capped at 200 characters: an unbounded `[^\]]+` rescans to the end of the line for every `[`,
 * which is quadratic on a long line of brackets. Bare URLs must be https (plain text is not trusted to pick the scheme) and stop before an escaped
 * `<`/`>`, so `<https://a.com>` links to a.com, not to "a.com&gt;". Markdown `[text](url)` also allows http and mailto.
 */
const inlineRule = /`([^`\n]+)`|\[([^\]\n]{1,200})\]\(((?:https?:\/\/|mailto:)[^\s)"<>]+)\)|\*\*([^*\n]+)\*\*|(?<!\w)_([^_\n]+)_(?!\w)|(https:\/\/(?:(?!&gt;|&lt;)[^\s<>"])+)/g;

function trimUrl(url: string): string {
  let end = url.length;
  while (end > 0) {
    const last = url[end - 1];
    const open = url.slice(0, end).split("(").length - 1;
    const close = url.slice(0, end).split(")").length - 1;
    if (".,:!?'".includes(last) || (last === ")" && close > open)) end--;
    else break;
  }
  return url.slice(0, end);
}

function inlineHtml(escaped: string): string {
  return escaped.replace(inlineRule, (_whole, code?: string, label?: string, href?: string, bold?: string, italic?: string, bare?: string) => {
    if (code !== undefined) return `<code>${code}</code>`;
    if (label !== undefined) return `<a href="${href}">${label}</a>`;
    if (bold !== undefined) return `<strong>${bold}</strong>`;
    if (italic !== undefined) return `<em>${italic}</em>`;
    // Bare URLs link only up to trailing punctuation, which stays as text.
    const url = trimUrl(bare!);
    return `<a href="${url}">${url}</a>${bare!.slice(url.length)}`;
  });
}

const bulletLine = /^[-*+•]\s+(.+)$/;
const numberedLine = /^(\d+)[.)]\s+(.+)$/;
const taskLine = /^(?:[-*+•]\s+)?\[( |x|X)\]\s+(.+)$/;
const fence = /^\s*```/;

/**
 * Converts ClickUp's flattened text to editor HTML. Recognized: headings (# and "Label :" lines),
 * bullet / numbered / task lists, fenced code, inline **bold**, _italic_, `code`, [text](url), and bare URLs.
 * Every blank line is kept as an empty paragraph, so the source's spacing is preserved.
 */
export function clickUpTextToHtml(text: string): string {
  // No description at all stays empty, rather than becoming a single blank paragraph.
  if (!text) return "";
  const output: string[] = [];
  let list: "ul" | "ol" | "task" | null = null;
  let code: string[] | null = null;
  const closeList = () => {
    if (list) output.push(list === "ol" ? "</ol>" : "</ul>");
    list = null;
  };
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index];
    if (code) {
      if (fence.test(raw)) {
        output.push(`<pre><code>${escapeImportHtml(code.join("\n"))}</code></pre>`);
        code = null;
      } else code.push(raw);
      continue;
    }
    if (fence.test(raw)) {
      closeList();
      code = [];
      continue;
    }
    const line = raw.replace(zeroWidth, "").trim();
    if (!line) {
      // Blank (or invisible-only) lines keep the source's spacing as empty paragraphs, as the original importer did.
      closeList();
      output.push("<p></p>");
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      closeList();
      const level = Math.min(heading[1].length, 3);
      output.push(`<h${level}>${inlineHtml(escapeImportHtml(heading[2]))}</h${level}>`);
      continue;
    }
    // "Label :" followed by a blank line is a section title; anything else stays a paragraph.
    const next = (lines[index + 1] ?? "").replace(zeroWidth, "").trim();
    const isLabel = line.endsWith(":") && line.length <= 80 && !/^https?:$/i.test(line) && !bulletLine.test(line) && !numberedLine.test(line) && !taskLine.test(line);
    // The blank line must really exist: a "Notes:" that ends the text has nothing after it to title.
    if (isLabel && index + 1 < lines.length && !next) {
      closeList();
      output.push(`<h3>${inlineHtml(escapeImportHtml(line.replace(/\s*:$/, "")))}</h3>`);
      continue;
    }
    const task = line.match(taskLine);
    if (task) {
      if (list !== "task") {
        closeList();
        output.push('<ul data-type="taskList">');
        list = "task";
      }
      const checked = task[1] !== " ";
      output.push(`<li data-type="taskItem" data-checked="${checked}"><label><input type="checkbox"${checked ? ' checked="checked"' : ""}><span></span></label><div><p>${inlineHtml(escapeImportHtml(task[2]))}</p></div></li>`);
      continue;
    }
    const bullet = line.match(bulletLine);
    const numbered = bullet ? null : line.match(numberedLine);
    if (bullet || numbered) {
      const kind = bullet ? "ul" : "ol";
      if (list !== kind) {
        closeList();
        output.push(kind === "ol" ? `<ol start="${Number(numbered![1])}">` : "<ul>");
        list = kind;
      }
      output.push(`<li><p>${inlineHtml(escapeImportHtml(bullet ? bullet[1] : numbered![2]))}</p></li>`);
      continue;
    }
    closeList();
    output.push(`<p>${inlineHtml(escapeImportHtml(line))}</p>`);
  }
  if (code) output.push(`<pre><code>${escapeImportHtml((code as string[]).join("\n"))}</code></pre>`);
  closeList();
  return output.join("");
}

type Source = { externalId: string; sourceUrl: string | null; parent: string | null; assignees: string[]; originalDescription: string; description: string };

/** Source details under a rule, so they read as import metadata rather than task content. */
function sourceNotesHtml(row: Source): string {
  const items = [`<li><p>Imported from ClickUp: ${escapeImportHtml(row.externalId)}</p></li>`];
  if (row.sourceUrl) {
    const link = /^https?:\/\//i.test(row.sourceUrl)
      ? `<a href="${escapeAttribute(row.sourceUrl)}">${escapeImportHtml(row.sourceUrl)}</a>`
      : escapeImportHtml(row.sourceUrl);
    items.push(`<li><p>Source: ${link}</p></li>`);
  }
  if (row.parent) items.push(`<li><p>Original parent ID: ${escapeImportHtml(row.parent)}</p></li>`);
  if (row.assignees.length) items.push(`<li><p>Original assignees: ${escapeImportHtml(row.assignees.join(", "))}</p></li>`);
  return `<hr><ul>${items.join("")}</ul>`;
}

export function importedDescriptionHtml(row: Source): string {
  return clickUpTextToHtml(row.description) + sourceNotesHtml(row);
}

/*
 * Frozen copies of earlier importer output. Repair matches exact old output, so these must not change.
 * They are kept for tasks imported before the rich-text conversion.
 */
function previousSourceNotes(row: Source) {
  return [`Imported from ClickUp: ${row.externalId}`, row.sourceUrl ? `Source: ${row.sourceUrl}` : "", row.parent ? `Original parent ID: ${row.parent}` : "", row.assignees.length ? `Original assignees: ${row.assignees.join(", ")}` : ""].filter(Boolean).join("\n");
}
function previousClickUpTextToHtml(text: string): string {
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
function previousImportedDescriptionHtml(row: Source): string {
  return previousClickUpTextToHtml(row.description) + "<p></p>" + previousSourceNotes(row).split("\n").map(line => `<p>${escapeImportHtml(line)}</p>`).join("");
}

/** Exact old output is the only safe candidate for repair; edited descriptions are left alone. */
export function legacyImportedDescriptionHtml(row: Source): string {
  return `${row.originalDescription}\n\n${previousSourceNotes(row)}`.split("\n").map(line => `<p>${escapeImportHtml(line)}</p>`).join("");
}

/** The old editor could automatically save the legacy HTML back as plain text on opening it. */
export function legacyImportedDescriptionCandidates(row: Source): string[] {
  const text = `${row.originalDescription}\n\n${previousSourceNotes(row)}`.split("\n").join("\n\n");
  return [legacyImportedDescriptionHtml(row), text, text.replace(/[ \t\r\n\f]+/g, " ").trim(), previousImportedDescriptionHtml(row)];
}
