"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { Bold, Code, Heading1, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListChecks, ListOrdered, Minus, Quote, SquareCode, Strikethrough, Table2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export const buttonClass =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 aria-pressed:bg-muted aria-pressed:text-foreground";

/**
 * `active` makes this a toggle button (aria-pressed true/false). Leave it out for one-shot actions such as
 * inserting a table, which must not be announced as a toggle.
 */
export function ToolbarButton({ label, shortcut, active, disabled = false, onClick, children }: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      // mousedown keeps the selection in the editor so the command applies to it.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={buttonClass}
    >
      {children}
    </button>
  );
}

const noneActive = {
  h1: false, h2: false, h3: false, bold: false, italic: false, strike: false, code: false, link: false,
  bulletList: false, orderedList: false, taskList: false, blockquote: false, codeBlock: false,
};

export function EditorToolbar({ editor, onLink, onImage, disabled: locked = false }: { editor: Editor | null; onLink: () => void; onImage?: () => void; disabled?: boolean }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e?.isActive("heading", { level: 1 }) ?? false,
      h2: e?.isActive("heading", { level: 2 }) ?? false,
      h3: e?.isActive("heading", { level: 3 }) ?? false,
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      strike: e?.isActive("strike") ?? false,
      code: e?.isActive("code") ?? false,
      link: e?.isActive("link") ?? false,
      bulletList: e?.isActive("bulletList") ?? false,
      orderedList: e?.isActive("orderedList") ?? false,
      taskList: e?.isActive("taskList") ?? false,
      blockquote: e?.isActive("blockquote") ?? false,
      codeBlock: e?.isActive("codeBlock") ?? false,
    }),
  }) ?? noneActive;
  const disabled = !editor || locked;
  const chain = () => editor?.chain().focus();

  // Roving tabindex (WAI-ARIA toolbar): one tab stop for the whole toolbar, arrow keys move within it.
  const bar = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const buttons = () => Array.from(bar.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
  useEffect(() => {
    const list = buttons();
    const stop = Math.min(current, list.length - 1);
    list.forEach((button, index) => { button.tabIndex = index === stop ? 0 : -1; });
  });
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = buttons();
    const from = list.indexOf(document.activeElement as HTMLButtonElement);
    if (from < 0 || !list.length) return;
    const to =
      event.key === "ArrowRight" ? (from + 1) % list.length
      : event.key === "ArrowLeft" ? (from - 1 + list.length) % list.length
      : event.key === "Home" ? 0
      : event.key === "End" ? list.length - 1
      : -1;
    if (to < 0) return;
    event.preventDefault();
    setCurrent(to);
    list[to].focus();
  }

  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label="Description formatting"
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        if (!(event.target instanceof HTMLButtonElement)) return;
        const index = buttons().indexOf(event.target);
        if (index >= 0) setCurrent(index);
      }}
      className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto pb-0.5"
    >
      <ToolbarButton label="Heading 1" disabled={disabled} active={state.h1} onClick={() => chain()?.toggleHeading({ level: 1 }).run()}><Heading1 className="size-4" /></ToolbarButton>
      <ToolbarButton label="Heading 2" disabled={disabled} active={state.h2} onClick={() => chain()?.toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></ToolbarButton>
      <ToolbarButton label="Heading 3" disabled={disabled} active={state.h3} onClick={() => chain()?.toggleHeading({ level: 3 }).run()}><Heading3 className="size-4" /></ToolbarButton>
      <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarButton label="Bold" shortcut="Ctrl+B" disabled={disabled} active={state.bold} onClick={() => chain()?.toggleBold().run()}><Bold className="size-4" /></ToolbarButton>
      <ToolbarButton label="Italic" shortcut="Ctrl+I" disabled={disabled} active={state.italic} onClick={() => chain()?.toggleItalic().run()}><Italic className="size-4" /></ToolbarButton>
      <ToolbarButton label="Strikethrough" shortcut="Ctrl+Shift+S" disabled={disabled} active={state.strike} onClick={() => chain()?.toggleStrike().run()}><Strikethrough className="size-4" /></ToolbarButton>
      <ToolbarButton label="Inline code" shortcut="Ctrl+E" disabled={disabled} active={state.code} onClick={() => chain()?.toggleCode().run()}><Code className="size-4" /></ToolbarButton>
      <ToolbarButton label="Link" shortcut="Ctrl+K" disabled={disabled} active={state.link} onClick={onLink}><Link2 className="size-4" /></ToolbarButton>
      <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarButton label="Bullet list" disabled={disabled} active={state.bulletList} onClick={() => chain()?.toggleBulletList().run()}><List className="size-4" /></ToolbarButton>
      <ToolbarButton label="Numbered list" disabled={disabled} active={state.orderedList} onClick={() => chain()?.toggleOrderedList().run()}><ListOrdered className="size-4" /></ToolbarButton>
      <ToolbarButton label="Task list" disabled={disabled} active={state.taskList} onClick={() => chain()?.toggleTaskList().run()}><ListChecks className="size-4" /></ToolbarButton>
      <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />
      <ToolbarButton label="Quote" disabled={disabled} active={state.blockquote} onClick={() => chain()?.toggleBlockquote().run()}><Quote className="size-4" /></ToolbarButton>
      <ToolbarButton label="Code block" disabled={disabled} active={state.codeBlock} onClick={() => chain()?.toggleCodeBlock().run()}><SquareCode className="size-4" /></ToolbarButton>
      <ToolbarButton label="Table" disabled={disabled} onClick={() => chain()?.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 className="size-4" /></ToolbarButton>
      {onImage && <ToolbarButton label="Image" disabled={disabled} onClick={onImage}><ImagePlus className="size-4" /></ToolbarButton>}
      <ToolbarButton label="Divider" disabled={disabled} onClick={() => chain()?.setHorizontalRule().run()}><Minus className="size-4" /></ToolbarButton>
    </div>
  );
}
