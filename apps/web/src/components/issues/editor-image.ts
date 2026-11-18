import { mergeAttributes, Node } from "@tiptap/react";

/** Block image. `src` is always /api/attachments/<uuid>; the sanitizer drops anything else. */
export const DescriptionImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: null }, alt: { default: "" } };
  },
  parseHTML() {
    return [{ tag: 'img[src^="/api/attachments/"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes, { loading: "lazy" })];
  },
});
