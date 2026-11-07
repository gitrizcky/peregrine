const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Dependency-free so it can run in the browser for filtering and on the server for snippets. */
export function htmlToPlainText(html: string): string {
  return html
    // Block boundaries become spaces so "one</p><p>two" does not fuse into "onetwo".
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|blockquote|pre|tr|td|th|br|hr)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
      if (!entity.startsWith("#")) return named[entity.toLowerCase()] ?? whole;
      const point = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Short plain-text preview for API responses and lists. */
export function plainTextSnippet(html: string, max = 200): string {
  const text = htmlToPlainText(html);
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

// Filtering runs on every keystroke across all tasks, so memoize the stripped text per description.
// A least-recently-used cache bounded by characters (key + value), not entry count, so a workspace of
// many large descriptions cannot grow it without limit and one pass over the tasks cannot empty it.
const MAX_CACHE_CHARS = 8_000_000;
const cache = new Map<string, string>(); // Map iterates oldest first, so the first key is the least recently used.
let cacheChars = 0;

export function cachedPlainText(html: string): string {
  const hit = cache.get(html);
  if (hit !== undefined) {
    cache.delete(html);
    cache.set(html, hit); // mark as most recently used
    return hit;
  }
  const text = htmlToPlainText(html);
  const cost = html.length + text.length;
  if (cost <= MAX_CACHE_CHARS) {
    cache.set(html, text);
    cacheChars += cost;
    for (const [key, value] of cache) {
      if (cacheChars <= MAX_CACHE_CHARS) break;
      cache.delete(key);
      cacheChars -= key.length + value.length;
    }
  }
  return text;
}

/** For tests: how much the cache currently holds. */
export function plainTextCacheStats() {
  return { entries: cache.size, chars: cacheChars, limit: MAX_CACHE_CHARS };
}
