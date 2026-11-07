import { describe, expect, it } from "vitest";
import { sanitizeDescriptionHtml } from "./sanitize";
import { cachedPlainText, htmlToPlainText, plainTextCacheStats, plainTextSnippet } from "./plain-text";

describe("sanitizeDescriptionHtml", () => {
  it("removes scripts, event handlers, and unsafe link schemes", () => {
    const html = sanitizeDescriptionHtml('<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">bad</a><img src=x onerror=alert(1)>');
    expect(html).not.toContain("script");
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("<p>Hi</p>");
    expect(html).toContain("bad");
  });
  it("keeps formatting, headings, tables, and https links, and hardens links", () => {
    const html = sanitizeDescriptionHtml('<h2>Plan</h2><p><strong>Bold</strong> <a href="https://example.com">site</a></p><table><tbody><tr><td colspan="2">x</td></tr></tbody></table>');
    expect(html).toContain("<h2>Plan</h2>");
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('<td colspan="2">x</td>');
  });
  it("keeps TipTap task-list markup and drops non-checkbox inputs", () => {
    const html = sanitizeDescriptionHtml('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Done</p></div></li></ul><input type="text" value="x">');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('type="text"');
  });
  it("keeps only absolute http(s) and mailto links; other anchors become plain text", () => {
    const keep = sanitizeDescriptionHtml('<a href="https://ok.example/a?b=1&amp;c=2">a</a><a href="http://ok.example">b</a><a href="mailto:a@b.co">c</a>');
    expect(keep).toContain('href="https://ok.example/a?b=1&amp;c=2"');
    expect(keep).toContain('href="http://ok.example"');
    expect(keep).toContain('href="mailto:a@b.co"');
    for (const href of ["/internal", "#frag", "//evil.example/x", "javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)", " javascript:alert(1)", "data:text/html;base64,PHNjcmlwdD4=", "vbscript:x", "relative/path"]) {
      const out = sanitizeDescriptionHtml(`<a href="${href}">label</a>`);
      expect(out, href).toBe("<span>label</span>");
    }
    expect(sanitizeDescriptionHtml("<a>no href</a>")).toBe("<span>no href</span>");
  });
  it("forces target and rel on kept links, overriding the input", () => {
    const out = sanitizeDescriptionHtml('<a href="https://ok.example" target="_self" rel="opener">x</a>');
    expect(out).toBe('<a href="https://ok.example" target="_blank" rel="noopener noreferrer nofollow">x</a>');
  });
  it("limits data-type and data-checked to the values the editor writes", () => {
    const out = sanitizeDescriptionHtml('<ul data-type="evil"><li data-type="x" data-checked="1">a</li></ul><ul data-type="taskList"><li data-type="taskItem" data-checked="false">b</li></ul>');
    expect(out).not.toContain('data-type="evil"');
    expect(out).not.toContain('data-type="x"');
    expect(out).not.toContain('data-checked="1"');
    expect(out).toContain('<ul data-type="taskList"><li data-type="taskItem" data-checked="false">b</li></ul>');
  });
  it("is idempotent on its own output", () => {
    const once = sanitizeDescriptionHtml("<p>a &amp; b</p><ul><li><p>c</p></li></ul>");
    expect(sanitizeDescriptionHtml(once)).toBe(once);
  });
});

describe("htmlToPlainText", () => {
  it("strips tags, keeps block boundaries as spaces, and decodes entities", () => {
    expect(htmlToPlainText("<p>one</p><p>two &amp; <strong>three</strong></p>")).toBe("one two & three");
  });
  it("does not leak tag or attribute names into the text", () => {
    const text = htmlToPlainText('<p>hello <strong>world</strong></p><ul data-type="taskList"><li><p>item</p></li></ul>');
    expect(text).toBe("hello world item");
    expect(text).not.toMatch(/strong|taskList|data-type|<|>/);
  });
  it("caches by size, evicting least recently used and keeping recently used entries", () => {
    const body = (n: number) => `<p>${"word ".repeat(40_000)}${n}</p>`; // ~200 KB of HTML each
    const hot = body(-1);
    const hotText = cachedPlainText(hot);
    expect(cachedPlainText(hot)).toBe(hotText); // hit returns the same text
    for (let n = 0; n < 120; n += 1) {
      cachedPlainText(body(n));
      cachedPlainText(hot); // keep touching it so it stays most recently used
    }
    const stats = plainTextCacheStats();
    // 120 distinct ~400 KB entries would be ~48M characters; the cache must stay within its limit.
    expect(stats.chars).toBeLessThanOrEqual(stats.limit);
    expect(stats.entries).toBeLessThan(60);
    // The hot entry survived eviction (a hit does not add an entry), and results stay correct throughout.
    const before = plainTextCacheStats().entries;
    expect(cachedPlainText(hot)).toBe(hotText);
    expect(plainTextCacheStats().entries).toBe(before);
    expect(cachedPlainText(body(7))).toBe(htmlToPlainText(body(7)));
  });
  it("does not cache a single entry larger than the whole budget", () => {
    const huge = `<p>${"x".repeat(plainTextCacheStats().limit)}</p>`;
    const before = plainTextCacheStats();
    expect(cachedPlainText(huge)).toHaveLength(plainTextCacheStats().limit);
    expect(plainTextCacheStats()).toEqual(before);
  });
  it("truncates snippets on a character boundary", () => {
    expect(plainTextSnippet("<p>abcdefghij</p>", 6)).toBe("abcde…");
  });
});
