import { normalizeClickUpText } from "./clickup-content";
export const MAX_IMPORT_BYTES = 500_000;
export const MAX_IMPORT_ROWS = 500;
export type DateOptions = { dateOrder: "MDY" | "DMY"; timezone: string; omitInvalidDates: boolean };
export type ImportedTask = {
  externalId: string; sourceUrl: string | null; title: string; description: string; originalDescription: string; status: string;
  priority: "Urgent" | "High" | "Medium" | "Low" | "No Priority";
  assignees: string[]; tags: string[]; list: string; parent: string | null; flatParent: string | null; isEpic: boolean;
  start: string | null; due: string | null; createdAt: string | null;
  checklists: { text: string; checked: boolean }[]; comments: { body: string; createdAt: string | null }[];
  documents: { name: string; url: string }[]; ignoredFiles: number; warnings: string[]; errors: string[];
};
const empty = (v: string | undefined) => !v || ["", "null", "[]", "{}", '""'].includes(v.trim());
function normalize(v: string | undefined) { return empty(v) ? "" : v!.trim(); }
export function parseCsv(text: string): Record<string, string>[] {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) throw new Error("CSV must be at most 500 KB.");
  text = text.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/, 1)[0];
  const delimiter = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = []; let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && !field) quoted = true;
    else if (c === delimiter) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); if (row.some(v => v.trim())) rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(field); if (row.some(v => v.trim())) rows.push(row);
  const headers = rows.shift()?.map(h => h.trim()) ?? [];
  if (!headers.includes("Task ID") || !headers.includes("Task Name")) throw new Error("Use a ClickUp CSV containing Task ID and Task Name columns.");
  if (new Set(headers).size !== headers.length || headers.length > 64) throw new Error("CSV has duplicate headers or too many columns.");
  if (!rows.length || rows.length > MAX_IMPORT_ROWS) throw new Error("Import between 1 and 500 tasks per file.");
  return rows.map((values, i) => {
    if (values.length !== headers.length) throw new Error(`Row ${i + 2} has ${values.length} fields; expected ${headers.length}. Check CSV quoting.`);
    return Object.fromEntries(headers.map((h, j) => [h, values[j]]));
  });
}
function validDate(y: number, m: number, d: number) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2200 && date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
export function parseImportDate(readable: string, raw: string, options: DateOptions): { date: string; instant: string | null } | null {
  new Intl.DateTimeFormat("en", { timeZone: options.timezone }).format();
  const value = normalize(readable) || normalize(raw);
  if (!value) return null;
  let iso: string | null = null;
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const [, y, m, d] = dateOnly.map(Number);
    if (!validDate(y, m, d)) throw new Error("Invalid calendar date");
    return { date: value, instant: null };
  }
  // ClickUp readable exports use M/D/YYYY; an explicit option supports edited D/M/YYYY files.
  const human = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?(?:\s+GMT([+-])(\d{1,2})(?::?(\d{2}))?)?)?$/i);
  if (human) {
    const [, a, b, year, hour, minute, second, period, sign, offsetHours, offsetMinutes] = human;
    const m = Number(options.dateOrder === "MDY" ? a : b), d = Number(options.dateOrder === "MDY" ? b : a), y = Number(year);
    if (!validDate(y, m, d)) throw new Error("Invalid calendar date");
    const date = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (hour) {
      let h = Number(hour); const min = Number(minute), sec = Number(second ?? 0);
      if (min > 59 || sec > 59 || (period ? h < 1 || h > 12 : h > 23)) throw new Error("Invalid time");
      if (period) h = h % 12 + (period.toUpperCase() === "PM" ? 12 : 0);
      if (sign) {
        if (Number(offsetHours) > 14 || Number(offsetMinutes ?? 0) > 59) throw new Error("Invalid offset");
        const offset = (Number(offsetHours) * 60 + Number(offsetMinutes ?? 0)) * (sign === "+" ? 1 : -1);
        iso = new Date(Date.UTC(y, m - 1, d, h, min - offset, sec)).toISOString();
      }
    }
    return { date, instant: iso };
  }
  if (/^\d{10}$|^\d{13}$/.test(value)) iso = new Date(Number(value) * (value.length === 10 ? 1000 : 1)).toISOString();
  else if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) && Number.isFinite(Date.parse(value))) {
    const parts = value.slice(0,10).split("-").map(Number);
    if (!validDate(parts[0],parts[1],parts[2])) throw new Error("Invalid calendar date");
    iso = new Date(value).toISOString();
  }
  if (!iso) throw new Error("Unrecognized or rounded date. Use the readable date column or YYYY-MM-DD.");
  const parts = new Intl.DateTimeFormat("en", { timeZone: options.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find(p => p.type === type)?.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, instant: iso };
}
export function safeDocumentUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host.includes("clickup-attachments.com") || host.endsWith(".clickup.com")) return null;
    const documentHost = host.endsWith(".sharepoint.com") || host.endsWith(".sharepoint.cn") || ["onedrive.live.com", "1drv.ms", "docs.google.com", "drive.google.com"].includes(host);
    return documentHost || /\.(pdf|docx?|xlsx?|pptx?|odt|ods|txt|csv)$/i.test(url.pathname) ? url.href : null;
  } catch { return null; }
}
function stringList(value: string) {
  if (empty(value)) return [];
  try { const data: unknown = JSON.parse(value); if (Array.isArray(data) && data.every(v => typeof v === "string")) return data as string[]; } catch {}
  return value.replace(/^\[|\]$/g, "").split(",").map(v => v.trim()).filter(Boolean);
}
export function previewClickUp(text: string, options: DateOptions): ImportedTask[] {
  const rows = parseCsv(text); const seen = new Set<string>();
  const result = rows.map((r): ImportedTask => {
    const warnings: string[] = [], errors: string[] = [];
    const externalId = normalize(r["Task ID"]);
    if (!externalId || externalId.length > 100 || seen.has(externalId)) errors.push("Missing, duplicate, or invalid Task ID.");
    seen.add(externalId);
    const title = normalize(r["Task Name"]);
    if (!title || title.length > 500) errors.push("Title must contain 1–500 characters.");
    const date = (key: string) => {
      try { return parseImportDate(r[key + " Text"] ?? "", r[key] ?? "", options); }
      catch { (options.omitInvalidDates ? warnings : errors).push(`${key}: invalid or ambiguous date${options.omitInvalidDates ? " omitted" : ""}.`); return null; }
    };
    let start = date("Start Date")?.date ?? null, due = date("Due Date")?.date ?? null;
    const created = date("Date Created");
    if (start && due && start > due) {
      (options.omitInvalidDates ? warnings : errors).push("Start date is after due date" + (options.omitInvalidDates ? "; both dates omitted." : "."));
      if (options.omitInvalidDates) { start = null; due = null; }
    }
    const documents = new Map<string, { name: string; url: string }>();
    const addLinks = (value: string) => { for (const match of value.matchAll(/https:\/\/[^\s<>"'\]\)]+/g)) { const url = safeDocumentUrl(match[0].replace(/[.,;]+$/, "")); if (url && !documents.has(url)) documents.set(url, { name: "Imported document", url }); } };
    let ignoredFiles = 0;
    try {
      const data: unknown = JSON.parse(normalize(r.Attachments) || "[]");
      if (!Array.isArray(data)) throw new Error();
      for (const entry of data) {
        const item = entry as { title?: unknown; url?: unknown };
        const url = typeof item?.url === "string" ? safeDocumentUrl(item.url) : null;
        if (url) documents.set(url, { name: typeof item.title === "string" ? item.title.slice(0, 300) : "Imported document", url }); else ignoredFiles++;
      }
    } catch { warnings.push("Attachments could not be read; files skipped."); }
    const checklists: ImportedTask["checklists"] = [];
    try {
      const data: unknown = JSON.parse(normalize(r.Checklists) || "{}");
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
      for (const [group, items] of Object.entries(data)) {
        if (!Array.isArray(items)) throw new Error();
        for (const item of items) {
          if (typeof item === "string") {
            const text = `${group}: ${item}`;
            if (text.length > 2000) errors.push("A checklist item exceeds 2,000 characters.");
            checklists.push({ text, checked: false });
          }
          else throw new Error();
        }
      }
      if (checklists.length) warnings.push("Checklist completion is absent from this export; imported items start unchecked.");
    } catch { errors.push("Invalid checklist JSON; export the original ClickUp CSV again."); }
    const comments: ImportedTask["comments"] = [];
    try {
      const data: unknown = JSON.parse(normalize(r.Comments) || "[]");
      if (!Array.isArray(data)) throw new Error();
      for (const entry of data) {
        const item = entry as { text?: unknown; date?: unknown };
        if (typeof item?.text !== "string") throw new Error();
        let instant: string | null = null;
        if (typeof item.date === "string") { try { instant = parseImportDate(item.date, "", options)?.instant ?? null; } catch { warnings.push("A comment date is invalid; import time will be used."); } }
        if (item.text.trim()) {
          const body = `[Imported from ClickUp; original author unavailable]\n${item.text}`;
          if (body.length > 20000) errors.push("A comment exceeds 20,000 characters.");
          comments.push({ body, createdAt: instant });
        }
        addLinks(item.text);
      }
    } catch { errors.push("Invalid comments JSON; export the original ClickUp CSV again."); }
    const originalDescription = normalize(r["Task Content"]);
    const description = normalizeClickUpText(originalDescription);
    addLinks(description);
    if (originalDescription.length > 45000 || description.length > 45000) errors.push("Description exceeds 45,000 characters.");
    if (checklists.length > 200 || comments.length > 200 || documents.size > 100) errors.push("Too many checklist items, comments, or document links in one task.");
    const sourceUrl = (() => { try { const u = new URL(r["Task Link"]); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; } catch { return null; } })();
    const priority = normalize(r.Priority).toLowerCase();
    const priorities: Record<string, ImportedTask["priority"]> = { "1": "Urgent", urgent: "Urgent", "2": "High", high: "High", "3": "Medium", normal: "Medium", medium: "Medium", "4": "Low", low: "Low" };
    if (priority && !priorities[priority]) warnings.push("Unknown priority; No Priority will be used.");
    if (!created?.instant && created) warnings.push("Created date has no explicit timezone/time; import time will be used for creation timestamp.");
    return { externalId, sourceUrl, title, description, originalDescription, status: normalize(r.Status) || "Unspecified", priority: priorities[priority] ?? "No Priority", assignees: stringList(r.Assignees ?? ""), tags: stringList(r.Tags ?? ""), list: normalize(r["List Name"]), parent: normalize(r["Parent ID"]) || null, flatParent: null, isEpic: false, start, due, createdAt: created?.instant ?? null, checklists, comments, documents: [...documents.values()], ignoredFiles, warnings, errors };
  });
  const byId = new Map(result.map(r => [r.externalId, r]));
  for (const row of result) {
    if (!row.parent) continue;
    let current = row; const chain = new Set([row.externalId]);
    while (current.parent) {
      if (chain.has(current.parent)) { row.errors.push("Circular parent relationship."); break; }
      chain.add(current.parent);
      const parent = byId.get(current.parent);
      if (!parent) { row.warnings.push(`Parent ${current.parent} is not in this export; the highest available ancestor becomes a top-level task.`); break; }
      current = parent;
    }
    row.flatParent = current === row ? null : current.externalId;
    if (row.flatParent && row.flatParent !== row.parent) row.warnings.push(`Nested task flattened under ${row.flatParent}; original parent ${row.parent} retained in source notes.`);
  }
  // A top-level task that other exported tasks point to becomes an Epic, so its children have a parent Epic.
  const parentIds = new Set(result.map(row => row.parent).filter(Boolean));
  for (const row of result) row.isEpic = !row.flatParent && parentIds.has(row.externalId);
  return result;
}
