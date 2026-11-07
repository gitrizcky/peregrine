import { Extension, type Editor, type Range } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";

type SlashItem = {
  title: string;
  keywords: string;
  run: (editor: Editor, range: Range) => void;
};

const items: SlashItem[] = [
  { title: "Heading 1", keywords: "h1 title", run: (editor, range) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run() },
  { title: "Heading 2", keywords: "h2 subtitle", run: (editor, range) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run() },
  { title: "Heading 3", keywords: "h3", run: (editor, range) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run() },
  { title: "Bullet list", keywords: "ul list bullet", run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run() },
  { title: "Numbered list", keywords: "ol ordered number", run: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run() },
  { title: "Task list", keywords: "todo checkbox check", run: (editor, range) => editor.chain().focus().deleteRange(range).toggleTaskList().run() },
  { title: "Quote", keywords: "blockquote", run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run() },
  { title: "Code block", keywords: "code snippet pre", run: (editor, range) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run() },
  { title: "Table", keywords: "grid rows columns", run: (editor, range) => editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { title: "Divider", keywords: "hr rule line", run: (editor, range) => editor.chain().focus().deleteRange(range).setHorizontalRule().run() },
];

function matches(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => !q || `${item.title} ${item.keywords}`.toLowerCase().includes(q)).slice(0, 8);
}

const menuClass = "absolute z-50 w-56 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md";
const optionClass = "flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted aria-selected:bg-muted";

/**
 * DOM-rendered so the suggestion plugin can drive it without React.
 * It mounts into the editor's [data-slash-host] wrapper, not document.body, because the
 * issue detail is a modal: a click outside the dialog content would close the panel.
 */
let menuCount = 0;
const comboboxAttributes = ["aria-activedescendant", "aria-controls", "aria-expanded", "aria-haspopup"];

function slashRenderer() {
  const menuId = `slash-menu-${++menuCount}`;
  let menu: HTMLDivElement | null = null;
  let host: HTMLElement | null = null;
  // Focus stays in the editor while the menu is open, so the editor announces the highlighted option
  // through aria-activedescendant and says what it controls; both are removed again on close.
  let field: HTMLElement | null = null;
  let selected = 0;
  let current: SuggestionProps<SlashItem, SlashItem> | null = null;

  const remove = () => {
    menu?.remove();
    menu = null;
    for (const name of comboboxAttributes) field?.removeAttribute(name);
    field = null;
    current = null;
    selected = 0;
  };

  const draw = () => {
    if (!menu || !current) return;
    const list = current.items;
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "px-2 py-1.5 text-sm text-muted-foreground";
      empty.textContent = "No matching blocks";
      menu.replaceChildren(empty);
    } else {
      menu.replaceChildren(
        ...list.map((item, index) => {
          const option = document.createElement("button");
          option.type = "button";
          option.id = `${menuId}-option-${index}`;
          option.setAttribute("role", "option");
          option.setAttribute("aria-selected", String(index === selected));
          // Not a tab stop: the editor keeps focus and the arrow keys move the highlight.
          option.tabIndex = -1;
          option.className = optionClass;
          option.textContent = item.title;
          // mousedown keeps focus in the editor; click would blur it and close the menu first.
          option.addEventListener("mousedown", (event) => {
            event.preventDefault();
            current?.command(item);
          });
          return option;
        }),
      );
    }
    if (field) {
      field.setAttribute("aria-haspopup", "listbox");
      field.setAttribute("aria-expanded", "true");
      field.setAttribute("aria-controls", menuId);
      if (list.length) field.setAttribute("aria-activedescendant", `${menuId}-option-${selected}`);
      else field.removeAttribute("aria-activedescendant");
    }
    const rect = current.clientRect?.();
    if (rect && host) {
      const box = host.getBoundingClientRect();
      menu.style.left = `${rect.left - box.left}px`;
      menu.style.top = `${rect.bottom - box.top + 6}px`;
    }
  };

  return {
    onStart(props: SuggestionProps<SlashItem, SlashItem>) {
      current = props;
      selected = 0;
      host = props.editor.view.dom.closest<HTMLElement>("[data-slash-host]");
      if (!host) return;
      field = props.editor.view.dom;
      menu = document.createElement("div");
      menu.id = menuId;
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", "Insert block");
      menu.className = menuClass;
      host.append(menu);
      draw();
    },
    onUpdate(props: SuggestionProps<SlashItem, SlashItem>) {
      current = props;
      selected = Math.min(selected, Math.max(props.items.length - 1, 0));
      draw();
    },
    onKeyDown({ event }: { event: KeyboardEvent }) {
      if (!current) return false;
      const count = current.items.length;
      if (event.key === "ArrowDown" && count) {
        selected = (selected + 1) % count;
        draw();
        return true;
      }
      if (event.key === "ArrowUp" && count) {
        selected = (selected - 1 + count) % count;
        draw();
        return true;
      }
      if (event.key === "Enter") {
        const item = current.items[selected];
        if (!item) return false;
        current.command(item);
        return true;
      }
      if (event.key === "Escape") {
        remove();
        return true;
      }
      return false;
    },
    onExit() {
      remove();
    },
  };
}

/** Opens on "/" at the start of a word, the same as Notion-style editors. */
export function createSlashCommand() {
  return Extension.create({
    name: "slashCommand",
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashItem, SlashItem>({
          editor: this.editor,
          char: "/",
          items: ({ query }) => matches(query),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: slashRenderer,
        }),
      ];
    },
  });
}
