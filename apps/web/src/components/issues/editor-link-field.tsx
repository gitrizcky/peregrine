"use client";

import type { Editor } from "@tiptap/react";
import { useId, useState, type FormEvent } from "react";

const allowedProtocols = ["http:", "https:", "mailto:"];

/**
 * Empty means remove the link. A bare email becomes mailto:, a bare domain (or host:port) gets https,
 * and anything that is not an absolute http(s) or mailto link is rejected, matching the sanitizer.
 */
export function normalizeLinkInput(input: string): string | null {
  const value = input.trim();
  if (!value) return "";
  // Relative and protocol-relative links are dropped by the sanitizer, so do not offer them.
  if (value.startsWith("/")) return null;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value)) return `mailto:${value}`;
  // "localhost:3000" and "example.com:8080/x" look like a scheme but are a host and port.
  const hostWithPort = /^(?:localhost|[^\s/:@]+\.[^\s/:@]+):\d+(?:[/?#]|$)/i.test(value);
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) && !hostWithPort ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    return allowedProtocols.includes(url.protocol) ? withScheme : null;
  } catch {
    return null;
  }
}

export function LinkField({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const id = useId();
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);

  function remove() {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onDone();
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    const href = normalizeLinkInput(value);
    if (href === null) {
      setError("Use an http, https, or mailto link.");
      return;
    }
    if (!href) return remove();
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    onDone();
  }

  return (
    <form onSubmit={apply} className="flex flex-wrap items-center gap-2 border-b border-border px-1 py-1.5">
      <label htmlFor={id} className="sr-only">Link URL</label>
      <input
        id={id}
        autoFocus
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onDone();
          }
          // Same shortcut as the editor: do not let it open the workspace command palette from here.
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        placeholder="https://…"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      />
      <button type="submit" className="h-7 rounded-md bg-primary px-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">Apply</button>
      {current && (
        <button type="button" onClick={remove} className="h-7 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">Remove link</button>
      )}
      {error && <p id={`${id}-error`} role="alert" className="w-full text-xs text-destructive">{error}</p>}
    </form>
  );
}
