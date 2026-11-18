/**
 * Trello card descriptions are Markdown. This converts the subset the description editor supports
 * (headings, paragraphs with line breaks, bold / italic / strikethrough / code, bullet and numbered lists including
 * nesting, block quotes, fenced code, rules, simple tables, and http(s) / mailto links) into editor HTML.
 *
 * Everything else is kept as escaped text: source HTML is never passed through, and images become links because
 * descriptions only display images stored as attachments. The output is sanitized again before it is stored.
 */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export function escapeAttribute(text: string): string {
  return escapeHtml(text).replace(/"/g, "&quot;");
}

/** Invisible characters Trello's editor leaves behind. The zero-width joiner (U+200D) is kept: emoji sequences need it. */
const invisible = /[\u200b\u200c\u2060\ufeff]/g;
const punctuation = "\\`*_{}[]()#+-.!|~<>\"'";
/** An emphasis closer must be found within this window; it bounds the work on long lines of unmatched markers. */
const SEARCH_WINDOW = 2000;
const MAX_INLINE_DEPTH = 6;
const MAX_QUOTE_DEPTH = 8;

export function safeLinkHref(value: string, allowHttp = true): string | null {
  const href = value.trim();
  if (/^mailto:[^\s<>"]+@[^\s<>"]+$/i.test(href)) return href;
  try {
    const url = new URL(href);
    if (!(url.protocol === "https:" || (allowHttp && url.protocol === "http:"))) return null;
    if (url.username || url.password || !url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Trailing punctuation and unbalanced closing parentheses are not part of a bare URL. */
function trimBareUrl(url: string): string {
  let end = url.length;
  while (end > 0) {
    const last = url[end - 1];
    const head = url.slice(0, end);
    if (".,:;!?'\"".includes(last) || (last === ")" && head.split(")").length > head.split("(").length)) end--;
    else break;
  }
  return url.slice(0, end);
}

const alnum = /[\p{L}\p{N}]/u;

function inline(text: string, depth = 0, allowLinks = true): string {
  if (depth > MAX_INLINE_DEPTH) return escapeHtml(text);
  let out = "";
  let plain = "";
  const flush = () => {
    out += escapeHtml(plain);
    plain = "";
  };
  // Delimiters known to have no closer anywhere after the current position; later openers skip the search.
  const exhausted = new Set<string>();
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "\\" && i + 1 < text.length && punctuation.includes(text[i + 1])) {
      plain += text[i + 1];
      i += 2;
      continue;
    }
    if (c === "`") {
      let run = 1;
      while (text[i + run] === "`") run++;
      const fence = "`".repeat(run);
      const close = exhausted.has(fence) ? -1 : text.indexOf(fence, i + run);
      if (close === -1) {
        exhausted.add(fence);
        plain += fence;
        i += run;
        continue;
      }
      flush();
      out += `<code>${escapeHtml(text.slice(i + run, close).replace(/^ (.+) $/, "$1"))}</code>`;
      i = close + run;
      continue;
    }
    if (allowLinks && (c === "[" || (c === "!" && text[i + 1] === "["))) {
      const link = parseLink(text, c === "!" ? i + 1 : i);
      if (link) {
        flush();
        const image = c === "!";
        const href = safeLinkHref(link.href);
        const label = link.label.trim() || (image ? "Image" : link.href);
        const body = image ? `Image: ${escapeHtml(label)}` : inline(label, depth + 1, false);
        out += href ? `<a href="${escapeAttribute(href)}">${body}</a>` : body;
        i = link.end;
        continue;
      }
    }
    if (allowLinks && c === "<") {
      const auto = text.slice(i).match(/^<((?:https?:\/\/|mailto:)[^\s<>]{1,2000})>/i);
      const href = auto && safeLinkHref(auto[1]);
      if (href) {
        flush();
        out += `<a href="${escapeAttribute(href)}">${escapeHtml(auto[1])}</a>`;
        i += auto[0].length;
        continue;
      }
    }
    if (allowLinks && c === "h" && text.startsWith("https://", i) && (i === 0 || !alnum.test(text[i - 1]))) {
      const raw = text.slice(i).match(/^https:\/\/[^\s<>"`]+/)![0];
      const url = trimBareUrl(raw);
      const href = safeLinkHref(url, false);
      if (href && url.length > "https://".length) {
        flush();
        out += `<a href="${escapeAttribute(href)}">${escapeHtml(url)}</a>`;
        i += url.length;
        continue;
      }
    }
    const marker = text.startsWith("**", i) ? "**" : text.startsWith("__", i) ? "__" : text.startsWith("~~", i) ? "~~" : c === "*" || c === "_" ? c : null;
    if (marker) {
      const close = exhausted.has(marker) ? -1 : findCloser(text, i, marker);
      if (close === -2) exhausted.add(marker);
      if (close >= 0) {
        flush();
        const tag = marker === "~~" ? "s" : marker.length === 2 ? "strong" : "em";
        out += `<${tag}>${inline(text.slice(i + marker.length, close), depth + 1, allowLinks)}</${tag}>`;
        i = close + marker.length;
        continue;
      }
      plain += marker;
      i += marker.length;
      continue;
    }
    plain += c;
    i++;
  }
  flush();
  return out;
}

/** Returns the closer's index, -1 when none qualifies within the window, or -2 when the marker never occurs again. */
function findCloser(text: string, open: number, marker: string): number {
  const after = text[open + marker.length];
  const before = open > 0 ? text[open - 1] : "";
  // Openers must be followed by text; underscores inside words (snake_case) are never emphasis.
  if (!after || /\s/.test(after)) return -1;
  if (marker[0] === "_" && before && alnum.test(before)) return -1;
  // A single marker must not be the first half of a double one.
  let from = open + marker.length;
  const limit = Math.min(text.length, open + SEARCH_WINDOW);
  let seen = false;
  while (from < limit) {
    const close = text.indexOf(marker, from);
    if (close === -1) return seen ? -1 : -2;
    seen = true;
    if (close >= limit) return -1;
    const prev = text[close - 1];
    const next = text[close + marker.length] ?? "";
    const doubled = marker.length === 1 && (next === marker || prev === marker);
    const intraword = marker[0] === "_" && next && alnum.test(next);
    if (close > open + marker.length && !/\s/.test(prev) && !doubled && !intraword) return close;
    from = close + 1;
  }
  return -1;
}

function parseLink(text: string, start: number): { label: string; href: string; end: number } | null {
  // Labels are bounded so a line full of "[" stays linear.
  let depth = 0;
  let close = -1;
  for (let j = start; j < text.length && j < start + 500; j++) {
    if (text[j] === "\\") { j++; continue; }
    if (text[j] === "[") depth++;
    else if (text[j] === "]" && --depth === 0) { close = j; break; }
  }
  if (close === -1 || text[close + 1] !== "(") return null;
  // The target may contain balanced parentheses, as in https://en.wikipedia.org/wiki/A_(b).
  let j = close + 2;
  while (text[j] === " ") j++;
  const hrefStart = j;
  let parens = 0;
  for (; j < text.length && j < hrefStart + 2100; j++) {
    const ch = text[j];
    if (/\s/.test(ch) || ch === "<" || ch === ">") break;
    if (ch === "(") parens++;
    else if (ch === ")" && parens-- === 0) break;
  }
  const href = text.slice(hrefStart, j);
  const rest = text.slice(j, j + 600).match(/^(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/);
  if (!href || !rest) return null;
  return { label: text.slice(start + 1, close), href, end: j + rest[0].length };
}

type ListFrame = { kind: "ul" | "ol"; indent: number; open: boolean };
const listLine = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const fenceLine = /^ {0,3}(```+|~~~+)/;
const ruleLine = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;

function tableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  const cells: string[] = [];
  let cell = "";
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") { cell += "\\|"; i++; }
    else if (trimmed[i] === "|") { cells.push(cell.trim()); cell = ""; }
    else cell += trimmed[i];
  }
  cells.push(cell.trim());
  return cells;
}

function blocks(text: string, quoteDepth: number): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let paragraph: string[] = [];
  const lists: ListFrame[] = [];
  const flushParagraph = () => {
    if (paragraph.length) out.push(`<p>${paragraph.map(line => inline(line)).join("<br>")}</p>`);
    paragraph = [];
  };
  const closeLists = (toIndent = -1) => {
    while (lists.length && lists[lists.length - 1].indent > toIndent) {
      const frame = lists.pop()!;
      if (frame.open) out.push("</li>");
      out.push(`</${frame.kind}>`);
    }
  };
  const closeAll = () => { flushParagraph(); closeLists(); };
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index].replace(/\t/g, "    ");
    const fence = raw.match(fenceLine);
    if (fence) {
      closeAll();
      const code: string[] = [];
      let j = index + 1;
      while (j < lines.length && !lines[j].trimStart().startsWith(fence[1])) code.push(lines[j++]);
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      index = j;
      continue;
    }
    const line = raw.trim();
    if (!line) {
      // A blank line ends a paragraph; a list continues if the next item follows.
      flushParagraph();
      const next = lines.slice(index + 1).find(l => l.trim());
      if (!next || !listLine.test(next.replace(/\t/g, "    "))) closeLists();
      continue;
    }
    if (quoteDepth < MAX_QUOTE_DEPTH && /^ {0,3}>/.test(raw)) {
      closeAll();
      const quoted: string[] = [];
      while (index < lines.length && /^ {0,3}>/.test(lines[index])) quoted.push(lines[index++].replace(/^ {0,3}> ?/, ""));
      index--;
      out.push(`<blockquote>${blocks(quoted.join("\n"), quoteDepth + 1) || "<p></p>"}</blockquote>`);
      continue;
    }
    if (ruleLine.test(raw) && !paragraph.length) {
      closeAll();
      out.push("<hr>");
      continue;
    }
    const heading = raw.match(/^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/);
    if (heading) {
      closeAll();
      const level = Math.min(heading[1].length, 3);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    // GitHub-style table: a header row followed by a |---|---| separator.
    const separator = lines[index + 1]?.trim() ?? "";
    if (line.includes("|") && /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/.test(separator) && separator.includes("-")) {
      closeAll();
      const header = tableRow(line);
      const rows: string[][] = [];
      let j = index + 2;
      while (j < lines.length && lines[j].trim() && lines[j].includes("|")) rows.push(tableRow(lines[j++]));
      const cell = (tag: "th" | "td", value: string) => `<${tag}><p>${inline(value)}</p></${tag}>`;
      const width = header.length;
      const body = rows.map(row => `<tr>${Array.from({ length: width }, (_, k) => cell("td", row[k] ?? "")).join("")}</tr>`).join("");
      out.push(`<table><tbody><tr>${header.map(value => cell("th", value)).join("")}</tr>${body}</tbody></table>`);
      index = j - 1;
      continue;
    }
    const item = raw.match(listLine);
    if (item) {
      flushParagraph();
      const indent = item[1].length;
      const kind = /\d/.test(item[2]) ? "ol" : "ul";
      closeLists(indent);
      let frame = lists[lists.length - 1];
      if (frame && frame.indent === indent && frame.kind !== kind) {
        closeLists(indent - 1);
        frame = lists[lists.length - 1];
      }
      if (!frame || frame.indent < indent) {
        out.push(kind === "ol" ? `<ol start="${Number.parseInt(item[2], 10)}">` : "<ul>");
        lists.push({ kind, indent, open: false });
        frame = lists[lists.length - 1];
      } else if (frame.open) out.push("</li>");
      out.push(`<li><p>${inline(item[3])}</p>`);
      frame.open = true;
      continue;
    }
    if (lists.length && /^\s{2,}/.test(raw) && !paragraph.length) {
      // An indented continuation line belongs to the open list item.
      out.push(`<p>${inline(line)}</p>`);
      continue;
    }
    closeLists();
    paragraph.push(line);
  }
  closeAll();
  return out.join("");
}

export function normalizeMarkdown(markdown: string): string {
  return markdown.replace(/\r\n?/g, "\n").replace(invisible, "").replace(/\u00a0/g, " ");
}

export function trelloMarkdownToHtml(markdown: string): string {
  const text = normalizeMarkdown(markdown);
  return text.trim() ? blocks(text, 0) : "";
}

export type ProvenanceSource = {
  boardId: string; boardName: string; cardId: string; sourceUrl: string | null; listName: string; listArchived: boolean;
  archived: boolean; due: string | null; dueComplete: boolean; unmatchedMembers: string[];
  attachments: { name: string; url: string | null; note?: string }[];
};

/** Import provenance follows a rule, so it reads as source metadata rather than task content. */
export function trelloProvenanceHtml(card: ProvenanceSource): string {
  const item = (html: string) => `<li><p>${html}</p></li>`;
  const link = (url: string, label = url) => `<a href="${escapeAttribute(url)}">${escapeHtml(label)}</a>`;
  const items = [item(`Imported from Trello card ${escapeHtml(card.cardId)} on board “${escapeHtml(card.boardName)}” (${escapeHtml(card.boardId)})`)];
  if (card.sourceUrl) items.push(item(`Source: ${link(card.sourceUrl)}`));
  items.push(item(`Original list: ${escapeHtml(card.listName)}${card.listArchived ? " (archived list)" : ""}`));
  if (card.archived) items.push(item("Archived in Trello"));
  if (card.due || card.dueComplete) items.push(item(`Trello due date marked complete: ${card.dueComplete ? "yes" : "no"}`));
  if (card.unmatchedMembers.length) items.push(item(`Trello members not assigned: ${escapeHtml(card.unmatchedMembers.join(", "))}`));
  let html = `<hr><ul>${items.join("")}</ul>`;
  if (card.attachments.length) {
    html += `<p>Trello attachments (files were not copied):</p><ul>${card.attachments.map(file => item(
      (file.url ? link(file.url, file.name) : escapeHtml(file.name)) + (file.note ? ` — ${escapeHtml(file.note)}` : ""),
    )).join("")}</ul>`;
  }
  return html;
}

export function trelloDescriptionHtml(markdown: string, provenance: ProvenanceSource): string {
  return trelloMarkdownToHtml(markdown) + trelloProvenanceHtml(provenance);
}
