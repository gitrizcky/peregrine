"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect } from "react";

interface Props {
  value: string;
  onChange: (text: string) => void;
}

export default function TiptapEditor({ value, onChange }: Props) {
  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    content: value,
    editorProps: {
      attributes: {
        class:
          "min-h-32 rounded-md border border-border/70 bg-white/[0.03] px-3 py-2 text-sm outline-none focus:border-primary/60",
      },
    },
    onUpdate: ({ editor: e }) => {
      onChange(e.getText());
    },
  });

  useEffect(() => {
    if (editor && editor.getText() !== value) {
      editor.commands.setContent(value || "");
    }
  }, [editor, value]);

  return <EditorContent editor={editor} />;
}
