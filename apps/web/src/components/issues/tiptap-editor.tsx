"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";

interface Props {
  value: string;
  onChange: (text: string) => void;
}

export default function TiptapEditor({ value, onChange }: Props) {
  const save = useRef(onChange);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
          "min-h-24 rounded-lg border border-input bg-card px-3 py-2 text-base leading-5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-0 [&_p]:leading-5 outline-none transition-colors duration-150 hover:border-muted-foreground/40 focus:border-ring focus:ring-3 focus:ring-ring/30 md:text-sm",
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

  return <EditorContent editor={editor} />;
}
