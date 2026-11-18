"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { DescriptionBubbleMenu } from "./editor-bubble-menu";
import { editorContentKey, htmlContentKey, htmlForSave } from "./editor-content";
import { descriptionExtensions } from "./editor-extensions";
import { confirmAttachmentUploadAction, requestAttachmentUploadAction } from "@/actions/attachment-actions";
import type { Attachment } from "@peregrine/types";
import { LinkField } from "./editor-link-field";
import { EditorToolbar } from "./editor-toolbar";

const heightKey = "kanbankita:description-height";
const minHeight = 96;
const imageTypes = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

interface Props {
  value: string;
  onChange: (html: string) => void;
  /** Save state of the task this description belongs to, from the workspace store. */
  saveStatus?: "saving" | "error";
  /** False for archived teams: the content stays visible and selectable, but cannot be changed. */
  editable?: boolean;
  /** Images are stored as attachments of this task. Without it, pasting or dropping images is ignored. */
  issueId?: string;
  onImageUploaded?: (attachment: Attachment) => void;
}

export default function TiptapEditor({ value, onChange, saveStatus, editable = true, issueId, onImageUploaded }: Props) {
  const [imageError, setImageError] = useState("");
  const [uploads, setUploads] = useState(0);
  const uploadRef = useRef<(files: File[]) => void>(() => {});
  const pickRef = useRef<HTMLInputElement>(null);
  const save = useRef(onChange);
  const pending = useRef<string | null>(null);
  const pendingKey = useRef<string | null>(null);
  // The document content last loaded from, or sent to, the server (see editor-content.ts).
  const saved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // A dragged height applies to every task; null lets the box grow with its content.
  const [height, setHeight] = useState<number | null>(() => Number(window.localStorage.getItem(heightKey)) || null);
  const [linking, setLinking] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [edited, setEdited] = useState(false);
  // Built once per editor instance so useEditor never sees a new extensions array.
  const [extensions] = useState(descriptionExtensions);
  useEffect(() => { save.current = onChange; }, [onChange]);

  function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      const html = pending.current;
      saved.current = pendingKey.current;
      pending.current = null;
      setUnsaved(false);
      save.current(html);
    }
  }

  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    content: value,
    editable,
    editorProps: {
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
        if (!view.editable || !files.length || !issueId) return false;
        event.preventDefault();
        uploadRef.current(files);
        return true;
      },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith("image/"));
        if (!view.editable || !files.length || !issueId) return false;
        event.preventDefault();
        uploadRef.current(files);
        return true;
      },
      attributes: {
        "aria-label": "Task description",
        class: "task-prose min-h-full px-3 py-2 text-base leading-6 outline-none md:text-sm",
      },
      handleKeyDown: (view, event) => {
        if (view.editable && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          // Ctrl/Cmd+K is also the workspace command palette (workspace-frame.tsx listens on window and does not
          // check defaultPrevented). Inside the description it means "insert link", so keep it from bubbling there.
          event.stopPropagation();
          setLinking(true);
          return true;
        }
        return false;
      },
    },
    onCreate: ({ editor: e }) => {
      saved.current = editorContentKey(e);
    },
    onUpdate: ({ editor: e }) => {
      const key = editorContentKey(e);
      // The editor adds an empty paragraph after a trailing list, table or code block when it is first used.
      // That is not an edit, so it must not be saved (it would also look like the user changed the task).
      if (pending.current === null && key === saved.current) return;
      pending.current = htmlForSave(e);
      pendingKey.current = key;
      setUnsaved(true);
      setEdited(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 350);
    },
    onBlur: flush,
  });

  useEffect(() => {
    // Incoming server refreshes must not replace an active edit or emit another save.
    if (!editor || editor.isFocused || pending.current !== null) return;
    // Compare content, not HTML text: the server stores sanitized HTML that differs textually from the editor's own,
    // and replacing identical content would reset the selection (for example while the link field has focus).
    if (htmlContentKey(editor, value) !== editorContentKey(editor)) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
    saved.current = editorContentKey(editor);
  }, [editor, value]);

  async function uploadImages(files: File[]) {
    if (!editor || !issueId) return;
    setImageError("");
    for (const file of files) {
      if (!imageTypes.includes(file.type)) { setImageError("Only PNG, JPEG, GIF or WebP images can be added."); continue; }
      if (file.size > MAX_IMAGE_BYTES) { setImageError("Images can be at most 10 MB."); continue; }
      setUploads((n) => n + 1);
      try {
        // Pasted screenshots are all named "image.png"; give them a readable unique name.
        const name = file.name && file.name !== "image.png" ? file.name : `screenshot-${new Date().toISOString().replace(/[:.]/g, "-")}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
        const meta = { name, size: file.size, mimeType: file.type };
        const { key, uploadUrl } = await requestAttachmentUploadAction(issueId, meta);
        const response = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
        if (!response.ok) throw new Error("upload failed");
        const attachment = await confirmAttachmentUploadAction(issueId, key, meta);
        onImageUploaded?.(attachment);
        insertImage(editor, `/api/attachments/${attachment.id}`, name);
      } catch {
        setImageError("Unable to upload this image. Check your connection and try again.");
      } finally {
        setUploads((n) => n - 1);
      }
    }
  }
  useEffect(() => { uploadRef.current = uploadImages; });

  // The team can be archived while the panel is open.
  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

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

  // Only report what this panel knows: a user edit this session, plus the store's save state.
  const status = !editable
    ? "Read-only: this team is archived"
    : unsaved || saveStatus === "saving"
    ? "Saving…"
    : saveStatus === "error"
      ? "Couldn't save this change"
      : edited
        ? "Saved"
        : null;

  return (
    // data-slash-host is where the slash menu mounts, so the menu stays inside the detail dialog.
    <div data-slash-host className="relative">
      {/* Sticky within the description section, on the dialog's own surface colour, so the tools stay reachable while a long description scrolls. */}
      <div className="sticky top-0 z-10 mb-1 flex items-center gap-2 bg-popover py-1">
        <EditorToolbar editor={editor} onLink={() => setLinking(true)} onImage={issueId ? () => pickRef.current?.click() : undefined} disabled={!editable} />
        {status && (
          <span role="status" aria-live="polite" className={`shrink-0 text-xs ${editable && saveStatus === "error" && !unsaved ? "text-destructive" : "text-muted-foreground"}`}>
            {status}
          </span>
        )}
      </div>
      <input
        ref={pickRef}
        type="file"
        multiple
        accept={imageTypes.join(",")}
        className="hidden"
        aria-label="Add an image to the description"
        onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void uploadImages(files); }}
      />
      {(uploads > 0 || imageError) && (
        <p role={imageError ? "alert" : "status"} className={`mb-1 text-xs ${imageError ? "text-destructive" : "text-muted-foreground"}`}>
          {imageError || "Uploading image…"}
        </p>
      )}
      {linking && editable && editor && (
        <div className="mb-1 rounded-lg border border-input bg-card">
          <LinkField editor={editor} onDone={() => { setLinking(false); editor.commands.focus(); }} />
        </div>
      )}
      <div
        ref={box}
        style={height ? { height } : undefined}
        // No overscroll containment: a wheel over the box must reach the panel once the box has nothing (more) to scroll.
        className="min-h-24 overflow-y-auto rounded-lg border border-input bg-card transition-colors duration-150 hover:border-muted-foreground/40 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 [&>div]:h-full"
      >
        <EditorContent editor={editor} />
      </div>
      {editor && editable && <DescriptionBubbleMenu editor={editor} onLink={() => setLinking(true)} />}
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

function insertImage(editor: Editor, src: string, alt: string) {
  editor.chain().focus().insertContent({ type: "image", attrs: { src, alt } }).run();
}
