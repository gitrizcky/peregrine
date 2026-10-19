"use client";

import type { User } from "@peregrine/types";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  users: User[];
}

export function MentionTextarea({ value, onChange, placeholder, className, users }: Props) {
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const filtered = mentionQuery !== null
    ? users.filter((u) => u.name.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 6)
    : [];

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const text = e.target.value;
    const cursor = e.target.selectionStart ?? text.length;
    onChange(text);

    // Detect @word before cursor
    const before = text.slice(0, cursor);
    const match = before.match(/@([\w ]*)$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionStart(cursor - match[0].length);
      setActiveIndex(0);
    } else {
      setMentionQuery(null);
    }
  }

  function insertMention(user: User) {
    const before = value.slice(0, mentionStart);
    const after = value.slice(textareaRef.current?.selectionStart ?? mentionStart + (mentionQuery?.length ?? 0) + 1);
    const next = `${before}@${user.name} ${after}`;
    onChange(next);
    setMentionQuery(null);
    // Restore focus after React re-render
    setTimeout(() => {
      const pos = before.length + user.name.length + 2;
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(pos, pos);
    }, 0);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionQuery === null || !filtered.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const user = filtered[activeIndex];
      if (user) insertMention(user);
    } else if (e.key === "Escape") {
      setMentionQuery(null);
    }
  }

  // Close on outside click
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest("[data-mention-dropdown]")) {
        setMentionQuery(null);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={cn(
          "flex w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          className,
        )}
      />
      {mentionQuery !== null && filtered.length > 0 && (
        <div
          data-mention-dropdown
          className="absolute bottom-full left-0 z-50 mb-1 w-56 overflow-hidden rounded-lg border border-border bg-popover shadow-lg"
        >
          <p className="px-3 py-1.5 text-xs font-medium text-muted-foreground">People</p>
          {filtered.map((user, i) => (
            <button
              key={user.id}
              type="button"
              data-mention-dropdown
              className={cn(
                "flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-accent",
                i === activeIndex && "bg-accent",
              )}
              onMouseDown={(e) => { e.preventDefault(); insertMention(user); }}
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.12] font-mono text-[10px]">
                {user.name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
              </span>
              {user.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
