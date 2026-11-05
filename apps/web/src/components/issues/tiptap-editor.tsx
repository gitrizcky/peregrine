"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";

const heightKey = "kanbankita:description-height";
const minHeight = 96;

interface Props {
  value: string;
  onChange: (text: string) => void;
}

export default function TiptapEditor({ value, onChange }: Props) {
  const save = useRef(onChange);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // A dragged height applies to every task; null lets the box grow with its content.
  const [height, setHeight] = useState<number | null>(() => Number(window.localStorage.getItem(heightKey)) || null);
  useEffect(() => { save.current = onChange; }, [onChange]);

  function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      const html = pending.current;
      pending.current = null;
      save.current(html);
    }
  }

  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    content: value,
    editorProps: {
      attributes: {
        "aria-label": "Task description",
        class:
          "min-h-full px-3 py-2 text-base leading-5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-0 [&_p]:leading-5 outline-none md:text-sm",
      },
    },
    onUpdate: ({ editor: e }) => {
      pending.current = e.getHTML();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 350);
    },
    onBlur: flush,
  });

  useEffect(() => {
    // Incoming server refreshes must not replace an active edit or emit another save.
    if (editor && !editor.isFocused && pending.current === null && editor.getHTML() !== value) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [editor, value]);

  // Save a final edit when closing the panel or switching tasks before the timer fires.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current !== null) save.current(pending.current);
  }, []);

  function resize(next: number | null) {
    const value = next === null ? null : Math.round(Math.max(minHeight, next));
    setHeight(value);
    if (value === null) window.localStorage.removeItem(heightKey);
    else window.localStorage.setItem(heightKey, String(value));
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!box.current) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const startY = event.clientY;
    const startHeight = box.current.getBoundingClientRect().height;
    handle.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => resize(startHeight + moveEvent.clientY - startY);
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  }

  return (
    <div>
      <div
        ref={box}
        style={height ? { height } : undefined}
        className="min-h-24 overflow-y-auto overscroll-contain rounded-lg border border-input bg-card transition-colors duration-150 hover:border-muted-foreground/40 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 [&>div]:h-full"
      >
        <EditorContent editor={editor} />
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize description"
        aria-valuemin={minHeight}
        aria-valuenow={height ?? undefined}
        title="Drag to resize. Double-click to fit the content."
        tabIndex={0}
        onPointerDown={startDrag}
        onDoubleClick={() => resize(null)}
        onKeyDown={(event) => {
          const current = box.current?.getBoundingClientRect().height ?? minHeight;
          if (event.key === "ArrowDown") resize(current + 24);
          else if (event.key === "ArrowUp") resize(current - 24);
          else if (event.key === "Home") resize(null);
          else return;
          event.preventDefault();
        }}
        className="group flex h-5 cursor-row-resize touch-none items-center justify-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <span className="h-1 w-10 rounded-full bg-border transition-colors duration-150 group-hover:bg-muted-foreground/50 group-focus-visible:bg-ring" />
      </div>
    </div>
  );
}
