import { createDocument, type Editor, type JSONContent } from "@tiptap/react";

/**
 * A comparable form of a document, so "has the content changed?" is decided on what the document says
 * rather than on HTML text. Two things make the text unreliable:
 *  - the server stores the sanitizer's output, whose attribute order and tags (`<hr />`) differ from the editor's;
 *  - the editor appends an empty paragraph after a trailing list, table or code block, which is not an edit.
 */
function comparable(doc: JSONContent): string {
  const content = [...(doc.content ?? [])];
  while (content.length > 1 && content[content.length - 1].type === "paragraph" && !content[content.length - 1].content?.length) {
    content.pop();
  }
  return JSON.stringify(content);
}

export function editorContentKey(editor: Editor): string {
  return comparable(editor.state.doc.toJSON());
}

export function htmlContentKey(editor: Editor, html: string): string {
  return comparable(createDocument(html || "", editor.schema).toJSON());
}

/** HTML to send to the server: without the editor's own trailing empty paragraph(s). */
export function htmlForSave(editor: Editor): string {
  return editor.getHTML().replace(/(?:<p><\/p>)+$/, "");
}
