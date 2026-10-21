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
        "aria-label": "Task description",
        class:
          "min-h-24 rounded-lg border border-input bg-card px-3 py-2 text-base leading-5 [&_p]:my-0 [&_p]:leading-5 outline-none transition-colors duration-150 hover:border-muted-foreground/40 focus:border-ring focus:ring-3 focus:ring-ring/30 md:text-sm",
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
