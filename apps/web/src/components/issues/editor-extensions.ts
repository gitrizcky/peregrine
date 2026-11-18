import { Placeholder } from "@tiptap/extension-placeholder";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import { DescriptionImage } from "./editor-image";
import { createSlashCommand } from "./editor-slash-menu";

/**
 * Every node and mark here must be allowed by lib/rich-text/sanitize.ts, or saved formatting is silently stripped.
 * Lists and headings are limited to what the sanitizer and the typography styles support.
 */
export function descriptionExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow" },
      },
    }),
    DescriptionImage,
    TaskList,
    TaskItem.configure({ nested: false }),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({ placeholder: "Add a description. Type / for blocks." }),
    createSlashCommand(),
  ];
}
