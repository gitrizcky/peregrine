"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, Code, Italic, Link2, Strikethrough } from "lucide-react";
import { ToolbarButton } from "./editor-toolbar";

/** Quick inline formatting on a text selection. The full set lives in the toolbar. */
export function DescriptionBubbleMenu({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      strike: e?.isActive("strike") ?? false,
      code: e?.isActive("code") ?? false,
      link: e?.isActive("link") ?? false,
    }),
  }) ?? { bold: false, italic: false, strike: false, code: false, link: false };

  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top" }}
      className="flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
    >
      <ToolbarButton label="Bold" shortcut="Ctrl+B" active={active.bold} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="size-4" /></ToolbarButton>
      <ToolbarButton label="Italic" shortcut="Ctrl+I" active={active.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="size-4" /></ToolbarButton>
      <ToolbarButton label="Strikethrough" active={active.strike} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough className="size-4" /></ToolbarButton>
      <ToolbarButton label="Inline code" active={active.code} onClick={() => editor.chain().focus().toggleCode().run()}><Code className="size-4" /></ToolbarButton>
      <ToolbarButton label="Link" shortcut="Ctrl+K" active={active.link} onClick={onLink}><Link2 className="size-4" /></ToolbarButton>
    </BubbleMenu>
  );
}
