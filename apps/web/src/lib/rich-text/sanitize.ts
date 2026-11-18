import sanitizeHtml from "sanitize-html";

/**
 * Stored descriptions are TipTap HTML. This allowlist must match the extensions in
 * components/issues/editor-extensions.ts, or saved formatting is silently stripped.
 *
 * It is a superset of the plan's list because the editor emits more than the plan named:
 * `u` (underline), `label input span div` (task-item markup), `ol[start]`, `code[class=language-*]`,
 * and `colspan`/`rowspan`/`data-colwidth` on table cells. Table `colgroup` and `style` are dropped;
 * the editor re-creates them on load.
 */
export const DESCRIPTION_MAX_LENGTH = 50000;

const allowedTags = [
  "p", "br", "h1", "h2", "h3",
  "strong", "em", "s", "u", "code", "pre", "blockquote",
  "ul", "ol", "li", "hr", "a", "img",
  "table", "thead", "tbody", "tr", "th", "td",
  // Task list markup emitted by @tiptap/extension-task-item.
  "label", "input", "span", "div",
];

/** Only absolute http(s) and mailto links are kept. */
const absoluteLink = /^(?:https?:|mailto:)/i;

/** Embedded images point at /api/attachments/<uuid> (see app/api/attachments/[id]/route.ts). */
export const ownImage = /^\/api\/attachments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sanitizeDescriptionHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags,
    allowedAttributes: {
      a: ["href", "target", "rel"],
      ol: ["start"],
      // The only values the editor writes; anything else is dropped.
      ul: [{ name: "data-type", values: ["taskList"] }],
      li: [{ name: "data-type", values: ["taskItem"] }, { name: "data-checked", values: ["true", "false"] }],
      input: ["type", "checked"],
      td: ["colspan", "rowspan", "data-colwidth"],
      th: ["colspan", "rowspan", "data-colwidth"],
      code: ["class"],
      img: ["src", "alt"],
    },
    allowedClasses: { code: ["language-*"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    // Task checkboxes are the only input allowed; anything else is dropped with its attributes.
    exclusiveFilter: (frame) =>
      (frame.tag === "input" && frame.attribs.type !== "checkbox") ||
      // Images are only our own auth-checked attachment route; external URLs would leak viewers' IPs.
      (frame.tag === "img" && !ownImage.test(frame.attribs.src ?? "")),
    transformTags: {
      a: (tagName, attribs): sanitizeHtml.Tag => {
        const href = (attribs.href ?? "").trim();
        // Relative, fragment, protocol-relative and script links lose the anchor but keep their text.
        if (!absoluteLink.test(href)) return { tagName: "span", attribs: {} };
        return { tagName, attribs: { href, target: "_blank", rel: "noopener noreferrer nofollow" } };
      },
    },
  });
}
