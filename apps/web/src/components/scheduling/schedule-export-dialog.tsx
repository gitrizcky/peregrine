"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  ROWS_PER_SLIDE,
  buildScheduleSlides,
  canvasMeasure,
  rasterizeSlide,
  type ExportModel,
} from "@/lib/scheduling/export-image";

const PNG_SCALE = 2;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "project";

export function ScheduleExportDialog({
  open,
  onOpenChange,
  model,
  currentRange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: Omit<ExportModel, "range">;
  currentRange: { start: string; end: string; label: string };
}) {
  const [range, setRange] = useState<"project" | "view">("project");
  const [format, setFormat] = useState<"png" | "svg">("png");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The parent rebuilds `model` on every render (e.g. hover); key the expensive render on content.
  const key = open ? JSON.stringify(model) : "";
  const { start, end } = currentRange;
  const slides = useMemo(
    () =>
      key
        ? buildScheduleSlides(
            { ...(JSON.parse(key) as typeof model), range: range === "view" ? { start, end } : undefined },
            canvasMeasure(),
          )
        : [],
    [key, range, start, end],
  );
  const preview = useMemo(
    () =>
      slides[0]
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(slides[0])}`
        : "",
    [slides],
  );
  async function download() {
    setBusy(true);
    setError("");
    try {
      const base = `${slug(model.title)}-schedule`;
      for (const [i, svg] of slides.entries()) {
        const name = `${base}${slides.length > 1 ? `-${i + 1}` : ""}.${format}`;
        save(
          format === "png"
            ? await rasterizeSlide(svg, PNG_SCALE)
            : new Blob([svg], { type: "image/svg+xml" }),
          name,
        );
      }
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export the image.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export schedule image for slides</DialogTitle>
          <DialogDescription>
            Sized for a 16:9 PowerPoint slide. Insert it with Insert › Pictures and it
            fills the slide edge to edge.
          </DialogDescription>
        </DialogHeader>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img
            src={preview}
            alt="Preview of the first exported slide"
            className="aspect-video w-full rounded-md border border-border bg-white"
          />
        )}
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium">Date range</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="export-range"
                checked={range === "project"}
                onChange={() => setRange("project")}
              />
              Whole project
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="export-range"
                checked={range === "view"}
                onChange={() => setRange("view")}
              />
              Current timeline ({currentRange.label})
            </label>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium">Format</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="export-format"
                checked={format === "png"}
                onChange={() => setFormat("png")}
              />
              PNG · {SLIDE_WIDTH * PNG_SCALE}×{SLIDE_HEIGHT * PNG_SCALE} (recommended)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="export-format"
                checked={format === "svg"}
                onChange={() => setFormat("svg")}
              />
              SVG · vector, PowerPoint 365
            </label>
          </fieldset>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {model.rows.length} visible rows → {slides.length} slide
          {slides.length === 1 ? "" : "s"} (up to {ROWS_PER_SLIDE} rows each). Collapse
          phases to fit a summary on one slide.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={busy || !slides.length} onClick={() => void download()}>
            <Download className="size-4" />
            {busy
              ? "Rendering…"
              : `Download ${slides.length > 1 ? `${slides.length} images` : "image"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
