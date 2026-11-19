"use client";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { WorkTypeBadge } from "@/components/issues/work-type-badge";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type UIEvent,
} from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Download,
  FileJson,
  GripVertical,
  ImageDown,
  Upload,
  IndentIncrease,
  IndentDecrease,
  Plus,
  Trash2,
  Diamond,
  Undo2,
} from "lucide-react";
import {
  applyScheduleDraft,
  discardScheduleDraft,
  loadProjectSchedule,
  saveScheduleDraft,
} from "@/actions/scheduling-actions";
import {
  timelineWindow,
  timelineLastDate,
  timelineOffsetFor,
  type TimelineView,
} from "@/lib/scheduling/timeline";
import {
  formatScheduleDate,
  formatScheduleDateTime,
} from "@/lib/scheduling/format";
import { resolveDrop } from "@/lib/scheduling/reorder";
import { Gantt } from "./project-schedule-gantt";
import { ScheduleExportDialog } from "./schedule-export-dialog";
import {
  GRID_COLUMNS,
  GRID_DEFAULT_WIDTH,
  GRID_MIN_PANE,
  GRID_MIN_WIDTH,
  GRID_TEMPLATE,
  GRID_WIDTH_STORAGE_KEY,
  HEADER_HEIGHT,
  ROW_HEIGHT,
  TIMELINE_MIN_PANE,
} from "./schedule-layout";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { PageSkeleton } from "@/components/ui/page";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  schedulePlan,
  validatePlan,
  outline,
  descendants,
  indentTask,
  outdentTask,
  moveTask,
  formatPredecessors,
  parsePredecessors,
  workingCalendar,
  importSchedule,
  withPublicHolidays,
  type SchedulePlan,
  type ScheduleTask,
  type ScheduleSnapshot,
  type PrivateScheduleDraft,
} from "@peregrine/scheduling";

function download(plan: SchedulePlan) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "kanbankita-schedule-v1.json";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Cell({
  value,
  label,
  onCommit,
  type = "text",
  disabled = false,
  className,
  placeholder,
}: {
  value: string;
  label: string;
  onCommit: (value: string) => void;
  type?: string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}) {
  return (
    <input
      key={value}
      defaultValue={value}
      type={type}
      step={type === "datetime-local" ? 60 : "any"}
      aria-label={label}
      disabled={disabled}
      placeholder={placeholder}
      className={cn(
        "h-10 w-full min-w-0 rounded border border-transparent bg-transparent px-2 text-xs outline-none hover:border-border focus:border-ring focus:bg-background disabled:opacity-60",
        className,
      )}
      onBlur={(e) => {
        if (e.currentTarget.value !== value) {
          onCommit(e.currentTarget.value);
          e.currentTarget.value = value;
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.value = value;
          e.currentTarget.blur();
        }
      }}
    />
  );
}
export function ProjectScheduleEditor({
  initialSnapshot,
  initialDraft,
}: {
  initialSnapshot: ScheduleSnapshot;
  initialDraft: PrivateScheduleDraft | null;
}) {
  const router = useRouter();
  const ready = useWorkspaceReady();
  const [, startTransition] = useTransition();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [plan, setPlan] = useState(initialDraft?.plan ?? initialSnapshot.plan);
  const [baseRevision, setBaseRevision] = useState(
    initialDraft?.baseRevision ?? initialSnapshot.revision,
  );
  const [error, setError] = useState("");
  const [saveStatus, setSaveStatus] = useState(
    initialDraft ? "Private draft recovered" : "All changes applied",
  );
  const [busy, setBusy] = useState(false),
    [critical, setCritical] = useState(false),
    [showLinks, setShowLinks] = useState(true),
    [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [confirmation, setConfirmation] = useState<"apply" | "discard" | null>(
      null,
    ),
    [acknowledged, setAcknowledged] = useState(false);
  const [imported, setImported] = useState<SchedulePlan | null>(null),
    [template, setTemplate] = useState(false),
    [importText, setImportText] = useState<unknown>(null);
  const [comparison, setComparison] = useState<ScheduleSnapshot | null>(null);
  const [historyCount, setHistoryCount] = useState(0),
    [timelineView, setTimelineView] = useState<TimelineView>("days"),
    [timelineOffset, setTimelineOffset] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null),
    [draggingId, setDraggingId] = useState<string | null>(null),
    [exportOpen, setExportOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: "auto",
    }),
  );
  // Resizable divider between the task grid and the timeline (per-viewer preference).
  const split = useRef<HTMLDivElement>(null),
    [splitWidth, setSplitWidth] = useState(0),
    // The grid renders only after `ready`, so reading storage here cannot cause a hydration mismatch.
    [gridWidth, setGridWidth] = useState(() =>
      typeof localStorage === "undefined"
        ? GRID_DEFAULT_WIDTH
        : Number(localStorage.getItem(GRID_WIDTH_STORAGE_KEY)) || GRID_DEFAULT_WIDTH,
    ),
    resizing = useRef<{ x: number; width: number } | null>(null);
  const observeSplit = useCallback((node: HTMLDivElement | null) => {
    split.current = node;
    if (!node) return;
    const observer = new ResizeObserver(() => setSplitWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Until the container is measured, don't clamp (avoids a first-paint jump to the minimum).
  const gridMax = splitWidth
    ? Math.max(GRID_MIN_PANE, splitWidth - TIMELINE_MIN_PANE - 6)
    : Math.max(GRID_MIN_PANE, gridWidth);
  const clampGrid = (width: number) =>
    Math.round(Math.min(gridMax, Math.max(GRID_MIN_PANE, width)));
  const paneWidth = clampGrid(gridWidth);
  function resizeGrid(width: number | null) {
    if (width === null) {
      localStorage.removeItem(GRID_WIDTH_STORAGE_KEY);
      setGridWidth(GRID_DEFAULT_WIDTH);
      return;
    }
    const next = clampGrid(width);
    setGridWidth(next);
    localStorage.setItem(GRID_WIDTH_STORAGE_KEY, String(next));
  }
  const history = useRef<SchedulePlan[]>([]),
    revision = useRef(initialDraft?.draftRevision ?? 0),
    saved = useRef(
      initialDraft
        ? JSON.stringify(initialDraft.plan)
        : JSON.stringify(initialSnapshot.plan),
    );
  const inFlight = useRef<Promise<boolean> | null>(null),
    blocked = useRef(false),
    planRef = useRef(plan),
    baseRef = useRef(baseRevision);
  planRef.current = plan;
  baseRef.current = baseRevision;
  const gridPane = useRef<HTMLDivElement | null>(null),
    timelinePane = useRef<HTMLDivElement>(null),
    [gridScrollbar, setGridScrollbar] = useState(0);
  // The grid and timeline scroll vertically together; only the timeline shows that scrollbar.
  const observeGridPane = useCallback((node: HTMLDivElement) => {
    gridPane.current = node;
    const observer = new ResizeObserver(() =>
      setGridScrollbar(node.offsetWidth - node.clientWidth),
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      gridPane.current = null;
    };
  }, []);
  const syncScroll =
    (target: RefObject<HTMLDivElement | null>) =>
    (event: UIEvent<HTMLDivElement>) => {
      const top = event.currentTarget.scrollTop;
      if (target.current && target.current.scrollTop !== top)
        target.current.scrollTop = top;
    };
  useEffect(() => {
    if (timelinePane.current) timelinePane.current.scrollLeft = 0;
  }, [timelineView, timelineOffset]);
  const dirty = JSON.stringify(plan) !== JSON.stringify(snapshot.plan);
  const stale =
    baseRevision !== Math.max(snapshot.revision, initialSnapshot.revision);
  const result = useMemo(() => {
    try {
      return { schedule: schedulePlan(plan), error: "" };
    } catch (e) {
      return {
        schedule: null,
        error: e instanceof Error ? e.message : "Invalid schedule.",
      };
    }
  }, [plan]);
  const rows = useMemo(() => {
    try {
      return outline(plan.tasks);
    } catch {
      return [];
    }
  }, [plan.tasks]);
  const order = rows.map((r) => r.task);
  const visible = rows.filter((row) => {
    let parent = row.task.parentId;
    const seen = new Set<string>();
    while (parent && !seen.has(parent)) {
      // While a phase is dragged its subtree travels with it.
      if (collapsed.has(parent) || parent === draggingId) return false;
      seen.add(parent);
      parent = plan.tasks.find((t) => t.id === parent)?.parentId ?? null;
    }
    return true;
  });
  const removed = snapshot.plan.tasks.filter(
    (t) => !plan.tasks.some((n) => n.id === t.id),
  );
  const changed = plan.tasks.filter(
    (t) =>
      !t.isNew &&
      JSON.stringify(t) !==
        JSON.stringify(snapshot.plan.tasks.find((p) => p.id === t.id)),
  ).length;
  const warnings = result.schedule?.warnings ?? [];
  const timeline = timelineWindow(
    plan.start ?? "2000-01-03",
    timelineView,
    timelineOffset,
  );
  async function saveLatest(): Promise<boolean> {
    if (inFlight.current) await inFlight.current;
    if (blocked.current) return false;
    const current = planRef.current,
      serialized = JSON.stringify(current);
    if (saved.current === serialized) return true;
    setSaveStatus("Saving private draft…");
    const pending = (async () => {
      const response = await saveScheduleDraft(
        current,
        baseRef.current,
        revision.current,
      );
      if (!response.ok) {
        setError(response.error);
        setSaveStatus("Private draft could not be saved");
        blocked.current = true;
        return false;
      }
      revision.current = response.data.draftRevision;
      saved.current = serialized;
      setSaveStatus("Private draft saved");
      return true;
    })();
    inFlight.current = pending;
    try {
      return await pending;
    } finally {
      if (inFlight.current === pending) inFlight.current = null;
    }
  }
  useEffect(() => {
    if (snapshot.archived || blocked.current) return;
    const timer = setTimeout(() => {
      void saveLatest();
    }, 700);
    return () => clearTimeout(timer);
    // The ref-backed queue serializes private draft versions across edits.
  }, [plan, snapshot.archived]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  useEffect(() => {
    const navigate = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element).closest("a");
      if (
        !anchor ||
        anchor.target ||
        anchor.download ||
        anchor.origin !== window.location.origin ||
        anchor.href === window.location.href ||
        saved.current === JSON.stringify(planRef.current)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      void saveLatest().then((ok) => {
        if (ok) router.push(anchor.pathname + anchor.search + anchor.hash);
      });
    };
    document.addEventListener("click", navigate, true);
    return () => document.removeEventListener("click", navigate, true);
  }, [router]);
  function commit(next: SchedulePlan) {
    if (busy || snapshot.archived) return;
    try {
      validatePlan(next);
      if (next.start) schedulePlan(next);
      history.current = [...history.current.slice(-29), plan];
      setHistoryCount(history.current.length);
      setError("");
      setAcknowledged(false);
      setPlan(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid edit.");
    }
  }
  function change(id: string, patch: Partial<ScheduleTask>) {
    commit({
      ...plan,
      tasks: plan.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  }
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid edit.");
    }
  }
  /** Milestones are zero-day tasks; the shortcut saves typing 0 into Days. */
  function newTask(milestone = false) {
    commit({
      ...plan,
      tasks: [
        ...plan.tasks,
        {
          id: crypto.randomUUID(),
          name: milestone ? "New milestone" : "New task",
          parentId: null,
          order: plan.tasks.length
            ? Math.max(...plan.tasks.map((t) => t.order)) + 1
            : 0,
          mode: "auto",
          duration: milestone ? 0 : 1,
          manualStart: null,
          manualFinish: null,
          predecessors: [],
          isNew: true,
        },
      ],
    });
  }
  function drop({ active, over }: DragEndEvent) {
    setDraggingId(null);
    if (!over || active.id === over.id) return;
    const id = String(active.id);
    const anchor = resolveDrop(
      visible,
      id,
      visible.findIndex((row) => row.task.id === over.id),
    );
    if (anchor) attempt(() => commit(moveTask(plan, id, anchor)));
  }
  function indent(task: ScheduleTask) {
    attempt(() => commit(indentTask(plan, task.id)));
  }
  function outdent(task: ScheduleTask) {
    attempt(() => commit(outdentTask(plan, task.id)));
  }
  function remove(task: ScheduleTask) {
    const ids = descendants(plan.tasks, task.id);
    if (
      !window.confirm(
        `Remove ${ids.size} task(s) from this project when applied? Existing tasks and their comments will remain in KanbanKita.`,
      )
    )
      return;
    commit({
      ...plan,
      tasks: plan.tasks
        .filter((t) => !ids.has(t.id))
        .map((t) => ({
          ...t,
          predecessors: t.predecessors.filter((d) => !ids.has(d.taskId)),
        })),
    });
  }
  function duration(task: ScheduleTask, value: string) {
    const duration = value.trim() ? Number(value) : NaN;
    const patch: Partial<ScheduleTask> = { duration };
    if (
      task.mode === "manual" &&
      task.manualStart &&
      Number.isFinite(duration) &&
      duration >= 0
    ) {
      const cal = workingCalendar(
        plan.start ?? task.manualStart.slice(0, 10),
        plan.calendar.holidays,
      );
      patch.manualFinish =
        duration === 0
          ? task.manualStart
          : cal.at(
              cal.offset(task.manualStart) + Math.round(duration * 480),
              true,
            );
    }
    change(task.id, patch);
  }
  function manualDate(task: ScheduleTask, value: string, finish: boolean) {
    const from = finish ? task.manualStart : value,
      to = finish ? value : task.manualFinish;
    if (!from || !to) return;
    const cal = workingCalendar(
      plan.start ?? from.slice(0, 10),
      plan.calendar.holidays,
    );
    change(task.id, {
      manualStart: from,
      manualFinish: to,
      duration:
        from === to
          ? 0
          : Math.max(1 / 480, (cal.offset(to) - cal.offset(from)) / 480),
    });
  }
  function acceptSnapshot(next: ScheduleSnapshot) {
    setSnapshot(next);
    setPlan(next.plan);
    planRef.current = next.plan;
    setBaseRevision(next.revision);
    baseRef.current = next.revision;
    revision.current = 0;
    saved.current = JSON.stringify(next.plan);
    history.current = [];
    setHistoryCount(0);
    setError("");
    setComparison(null);
    blocked.current = false;
    setSaveStatus("All changes applied");
  }
  async function apply() {
    setBusy(true);
    try {
      if (!(await saveLatest())) return;
      const response = await applyScheduleDraft(
        planRef.current,
        baseRef.current,
        revision.current,
        acknowledged,
      );
      if (!response.ok) {
        setError(response.error);
        const latest = await loadProjectSchedule(planRef.current.projectId);
        if (latest.ok) setSnapshot(latest.data.snapshot);
        setConfirmation(null);
        return;
      }
      acceptSnapshot(response.data);
      setConfirmation(null);
      startTransition(() => router.refresh());
    } finally {
      setBusy(false);
    }
  }
  async function discard() {
    setBusy(true);
    try {
      if (inFlight.current) await inFlight.current;
      const response = await discardScheduleDraft(
        plan.projectId,
        revision.current,
      );
      if (!response.ok) {
        setError(response.error);
        return;
      }
      const loaded = await loadProjectSchedule(plan.projectId);
      if (!loaded.ok) {
        setError(loaded.error);
        return;
      }
      acceptSnapshot(loaded.data.snapshot);
      setConfirmation(null);
    } finally {
      setBusy(false);
    }
  }
  function previewImport(raw: unknown, asTemplate: boolean) {
    try {
      setImported(
        importSchedule(raw, plan, asTemplate, () => crypto.randomUUID()),
      );
    } catch (error) {
      setImported(null);
      setError(
        error instanceof Error ? error.message : "Invalid schedule import.",
      );
    }
  }
  async function recoverSavedDraft() {
    if (
      !window.confirm(
        "Reload your saved private draft? Export first if you want to keep local edits.",
      )
    )
      return;
    setBusy(true);
    try {
      if (inFlight.current) await inFlight.current;
      const loaded = await loadProjectSchedule(plan.projectId);
      if (!loaded.ok) {
        setError(loaded.error);
        return;
      }
      acceptSnapshot(loaded.data.snapshot);
      if (loaded.data.draft) {
        const draft = loaded.data.draft;
        setPlan(draft.plan);
        planRef.current = draft.plan;
        setBaseRevision(draft.baseRevision);
        baseRef.current = draft.baseRevision;
        revision.current = draft.draftRevision;
        saved.current = JSON.stringify(draft.plan);
        setSaveStatus("Private draft recovered");
      }
    } finally {
      setBusy(false);
    }
  }
  const readOnly = busy || snapshot.archived;
  if (!ready) return <PageSkeleton variant="cards" />;
  const scheduledById = new Map(result.schedule?.tasks.map((t) => [t.id, t]));
  const exportModel = (schedule: NonNullable<typeof result.schedule>) => {
    const byId = new Map(schedule.tasks.map((t) => [t.id, t]));
    const now = new Date();
    return {
      title: snapshot.projectName,
      holidays: plan.calendar.holidays,
      targetDate: snapshot.targetDate,
      forecast: schedule.finishDate,
      today: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
      critical: critical && schedule.cpmAvailable,
      links: showLinks,
      // Exactly what the grid shows, so collapsed phases export as one summary row.
      rows: visible.flatMap((row) => {
        const t = byId.get(row.task.id);
        return t
          ? [
              {
                id: t.id,
                predecessors: t.predecessors.map((p) => ({ taskId: p.taskId, type: p.type })),
                wbs: row.wbs,
                name: t.name,
                depth: row.depth,
                start: t.startDate,
                finish: t.finishDate,
                duration: t.duration,
                summary: t.summary,
                critical: t.critical,
                manual: t.mode === "manual",
              },
            ]
          : [];
      }),
    };
  };
  return (
    <div
      className="flex h-full min-w-0 flex-col overflow-hidden"
      aria-label="Project schedule"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Project / Schedule</p>
          <h1 className="truncate text-xl font-semibold">
            {snapshot.projectName}
          </h1>
          <p className="text-xs text-muted-foreground" role="status">
            {saveStatus} · {plan.tasks.length} tasks
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={readOnly || !historyCount}
            onClick={() => {
              const previous = history.current.pop();
              if (previous) {
                setPlan(previous);
                setHistoryCount(history.current.length);
                setAcknowledged(false);
              }
            }}
          >
            <Undo2 className="size-4" />
            Undo
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                <Download className="size-4" />
                Export
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-60">
              <DropdownMenuItem
                disabled={!result.schedule}
                onSelect={() => setExportOpen(true)}
              >
                <ImageDown className="size-4" />
                Image for slides (PNG/SVG)…
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => download(plan)}>
                <FileJson className="size-4" />
                Schedule JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            size="sm"
            variant="outline"
            disabled={readOnly}
            onClick={() => importInput.current?.click()}
          >
            <Upload className="size-4" />
            Import JSON
          </Button>
          <input
            ref={importInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Import schedule JSON"
            disabled={readOnly}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              attempt(() => {
                if (file.size > 500000)
                  throw new Error("Schedule JSON must be at most 500 KB.");
              });
              if (file.size > 500000) return;
              try {
                const raw = JSON.parse(await file.text());
                setImportText(raw);
                const foreign =
                  (raw as { projectId?: string }).projectId !== plan.projectId;
                setTemplate(foreign);
                previewImport(raw, foreign);
              } catch {
                setError("Unable to read schedule JSON.");
              }
            }}
          />
          {error && (
            <Button
              size="sm"
              variant="outline"
              disabled={readOnly}
              onClick={() => void recoverSavedDraft()}
            >
              Reload saved draft
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={readOnly || !dirty}
            onClick={() => setConfirmation("discard")}
          >
            Discard draft
          </Button>
          <Button
            size="sm"
            disabled={readOnly || !dirty || !result.schedule || stale}
            onClick={() => setConfirmation("apply")}
          >
            Apply schedule
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3 border-b border-border bg-muted/30 px-4 py-3 text-xs sm:px-6">
        <label>
          Project start
          <Input
            type="date"
            aria-label="Project start"
            className="mt-1 w-40"
            value={plan.start ?? ""}
            disabled={readOnly}
            onChange={(e) => commit({ ...plan, start: e.target.value || null })}
          />
        </label>
        <label className="min-w-48 flex-1">
          Holidays <span className="text-muted-foreground">(YYYY-MM-DD, comma separated)</span>
          <Cell
            value={plan.calendar.holidays.join(", ")}
            label="Project holidays"
            className="mt-1 border-input bg-card px-3 hover:border-muted-foreground/40"
            placeholder="e.g. 2026-12-25, 2026-12-26"
            disabled={readOnly}
            onCommit={(value) =>
              commit({
                ...plan,
                calendar: {
                  holidays: value
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean),
                },
              })
            }
          />
        </label>
        <Button
          size="sm"
          variant="outline"
          className="mb-0.5"
          title="Adds the 2026–2027 Indonesian national holidays (excluding cuti bersama)"
          disabled={
            readOnly ||
            withPublicHolidays(plan.calendar.holidays).length ===
              plan.calendar.holidays.length
          }
          onClick={() =>
            commit({
              ...plan,
              calendar: { holidays: withPublicHolidays(plan.calendar.holidays) },
            })
          }
        >
          Add national holidays
        </Button>
        <p className="text-muted-foreground">
          Mon–Fri · 8 hours/day
          <br />
          Target:{" "}
          {snapshot.targetDate ? formatScheduleDate(snapshot.targetDate) : "Not set"}{" "}
          · Forecast:{" "}
          {result.schedule?.finishDate
            ? formatScheduleDate(result.schedule.finishDate)
            : "—"}
        </p>
        <label className="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            checked={critical}
            disabled={!result.schedule?.cpmAvailable}
            onChange={(e) => setCritical(e.target.checked)}
          />
          Critical path
        </label>
        <label className="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            checked={showLinks}
            onChange={(e) => setShowLinks(e.target.checked)}
          />
          Links
        </label>
        <label>
          Timeline scale
          <NativeSelect
            aria-label="Timeline scale"
            value={timelineView}
            onChange={(e) => {
              setTimelineView(e.target.value as TimelineView);
              setTimelineOffset(0);
            }}
          >
            <option value="days">30 days</option>
            <option value="weeks">12 weeks</option>
            <option value="months">3 months</option>
            <option value="year">1 year</option>
          </NativeSelect>
        </label>
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Timeline navigation"
        >
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Previous timeline window"
            disabled={!plan.start}
            onClick={() => setTimelineOffset((value) => value - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-label="Reset timeline to project start"
            disabled={!plan.start || timelineOffset === 0}
            onClick={() => setTimelineOffset(0)}
          >
            Project start
          </Button>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Next timeline window"
            disabled={!plan.start}
            onClick={() => setTimelineOffset((value) => value + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
          <p
            className="px-2 text-muted-foreground"
            aria-live="polite"
            aria-label="Visible timeline range"
          >
            {plan.start
              ? `${formatScheduleDate(timeline.start)} – ${formatScheduleDate(timelineLastDate(timeline))}`
              : "Choose a project start"}
          </p>
        </div>
      </div>
      {snapshot.archived && (
        <p className="px-4 py-2 text-sm">
          Archived team: schedule is read-only.
        </p>
      )}
      {(error || result.error) && (
        <p
          role="alert"
          className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive"
        >
          {error || result.error} Shared tasks have not been changed.
        </p>
      )}
      {stale && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm">
          The project changed after this draft began. Export or compare before
          discarding and reloading.
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const response = await loadProjectSchedule(plan.projectId);
              if (response.ok) setComparison(response.data.snapshot);
              else setError(response.error);
            }}
          >
            Compare current
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirmation("discard")}
          >
            Discard and reload
          </Button>
        </div>
      )}
      {warnings.length > 0 && (
        <details className="border-b border-border px-4 py-2 text-sm">
          <summary>
            {warnings.length} scheduling warning(s)
            {!result.schedule?.cpmAvailable ? " · CPM unavailable" : ""}
          </summary>
          <ul className="list-disc space-y-1 pl-5">
            {warnings.map((w, i) => (
              <li key={i}>{w.message}</li>
            ))}
          </ul>
        </details>
      )}
      {snapshot.targetDate &&
        result.schedule?.finishDate &&
        result.schedule.finishDate.slice(0, 10) > snapshot.targetDate && (
          <p className="border-b border-border px-4 py-2 text-sm text-amber-600 dark:text-amber-400">
            Forecast exceeds the committed target. The target date is unchanged.
          </p>
        )}
      <div
        ref={observeSplit}
        className="flex min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
        aria-label="Schedule grid and timeline"
      >
        <div
          className={cn(
            "overflow-hidden",
            result.schedule ? "shrink-0" : "min-w-0 flex-1",
          )}
          style={result.schedule ? { width: paneWidth } : undefined}
        >
          <div
            ref={observeGridPane}
            onScroll={syncScroll(timelinePane)}
            style={{ marginRight: result.schedule ? -gridScrollbar : 0 }}
            className="workspace-scroll h-full overflow-x-scroll overflow-y-auto"
            aria-label="Task grid"
            data-horizontal-scroll
            tabIndex={0}
          >
            <div
              role="grid"
              aria-label="Schedule task grid"
              aria-rowcount={visible.length + 1}
              className="text-left text-xs"
              style={{ minWidth: GRID_MIN_WIDTH }}
              onMouseLeave={() => setHoveredId(null)}
            >
              <div
                role="row"
                data-grid-header
                className="sticky top-0 z-10 grid box-border border-b border-border bg-card"
                style={{ gridTemplateColumns: GRID_TEMPLATE, height: HEADER_HEIGHT }}
              >
                {GRID_COLUMNS.map((column) => (
                  <div
                    key={column.key}
                    role="columnheader"
                    className="flex items-center border-r border-border px-2 font-medium"
                  >
                    {column.label}
                  </div>
                ))}
              </div>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={({ active }) => setDraggingId(String(active.id))}
                onDragCancel={() => setDraggingId(null)}
                onDragEnd={drop}
              >
                <SortableContext
                  items={visible.map((row) => row.task.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {/* Rows are absolutely positioned at index × ROW_HEIGHT (like the Gantt's SVG rows), so
                      sub-pixel rounding under zoom can never accumulate into a visible offset. */}
                  <div
                    className="relative"
                    style={{ height: visible.length * ROW_HEIGHT }}
                  >
                  {visible.map((row, index) => {
                    const task = row.task,
                      calculated = scheduledById.get(task.id);
                    return (
                      <SortableRow
                        key={task.id}
                        id={task.id}
                        index={index}
                        disabled={readOnly}
                        hovered={hoveredId === task.id}
                        onHover={setHoveredId}
                        handle={(props) => (
                          <div role="gridcell" className="flex items-center gap-0.5 pl-1 text-muted-foreground">
                            <button
                              type="button"
                              {...props}
                              aria-label={`Reorder task ${row.row}`}
                              title="Drag to reorder (or focus and press Space, then arrow keys)"
                              disabled={readOnly}
                              className="cursor-grab touch-none rounded p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-default disabled:opacity-30"
                            >
                              <GripVertical className="size-3.5" />
                            </button>
                            <span>{row.row}</span>
                          </div>
                        )}
                      >
                        <div role="gridcell" className="min-w-0">
                          <div
                            className="flex h-full items-center"
                            style={{ paddingLeft: Math.min(row.depth, 12) * 12 }}
                          >
                            {row.summary ? (
                              <button
                                aria-label={`${collapsed.has(task.id) ? "Expand" : "Collapse"} ${task.name}`}
                                className="shrink-0 p-1"
                                onClick={() =>
                                  setCollapsed((current) => {
                                    const next = new Set(current);
                                    if (next.has(task.id)) next.delete(task.id);
                                    else next.add(task.id);
                                    return next;
                                  })
                                }
                              >
                                {collapsed.has(task.id) ? (
                                  <ChevronRight className="size-3" />
                                ) : (
                                  <ChevronDown className="size-3" />
                                )}
                              </button>
                            ) : (
                              <span className="w-5 shrink-0" />
                            )}
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {row.wbs}
                            </span>
                            <ScheduleWorkBadge id={task.id} />
                            {!row.summary && task.duration === 0 && (
                              <Diamond
                                className="ml-1 size-3 shrink-0 fill-primary text-primary"
                                aria-label="Milestone"
                                role="img"
                              />
                            )}
                            <Cell
                              label={`Task name ${row.row}`}
                              value={task.name}
                              disabled={readOnly}
                              className={row.summary ? "font-semibold" : undefined}
                              onCommit={(name) => change(task.id, { name })}
                            />
                          </div>
                        </div>
                        <div role="gridcell" className="flex items-center">
                          {!row.summary && task.mode === "manual" ? (
                            <Cell
                              type="datetime-local"
                              label={`Start ${row.row}`}
                              value={task.manualStart ?? ""}
                              disabled={readOnly}
                              onCommit={(v) =>
                                attempt(() => manualDate(task, v, false))
                              }
                            />
                          ) : (
                            <span className="px-2" aria-label={`Start ${row.row}`}>
                              {calculated ? formatScheduleDateTime(calculated.startDate) : "—"}
                            </span>
                          )}
                        </div>
                        <div role="gridcell" className="flex items-center">
                          {!row.summary && task.mode === "manual" ? (
                            <Cell
                              type="datetime-local"
                              label={`Finish ${row.row}`}
                              value={task.manualFinish ?? ""}
                              disabled={readOnly}
                              onCommit={(v) =>
                                attempt(() => manualDate(task, v, true))
                              }
                            />
                          ) : (
                            <span className="px-2" aria-label={`Finish ${row.row}`}>
                              {calculated ? formatScheduleDateTime(calculated.finishDate) : "—"}
                            </span>
                          )}
                        </div>
                        <div role="gridcell" className="flex items-center">
                          {row.summary ? (
                            <span className="px-2">
                              {calculated?.duration ?? "—"}
                            </span>
                          ) : (
                            <Cell
                              label={`Duration ${row.row}`}
                              value={String(
                                task.mode === "manual"
                                  ? (calculated?.duration ?? task.duration)
                                  : task.duration,
                              )}
                              type="number"
                              disabled={readOnly}
                              onCommit={(v) => attempt(() => duration(task, v))}
                            />
                          )}
                        </div>
                        <div role="gridcell" className="flex items-center">
                          <Cell
                            label={`Predecessors ${row.row}`}
                            value={formatPredecessors(task, order)}
                            disabled={readOnly || row.summary}
                            onCommit={(v) =>
                              attempt(() =>
                                change(task.id, {
                                  predecessors: parsePredecessors(v, order),
                                }),
                              )
                            }
                          />
                        </div>
                        <div role="gridcell" className="flex items-center px-1">
                          {row.summary ? (
                            <span className="px-1 text-muted-foreground">Summary</span>
                          ) : (
                            <select
                              aria-label={`Scheduling mode ${row.row}`}
                              className="w-full rounded border border-border bg-background p-1"
                              value={task.mode}
                              disabled={readOnly}
                              onChange={(e) =>
                                attempt(() => {
                                  if (e.target.value === "manual") {
                                    if (!calculated)
                                      throw new Error(
                                        "Choose a project start first.",
                                      );
                                    change(task.id, {
                                      mode: "manual",
                                      manualStart: calculated.startDate,
                                      manualFinish: calculated.finishDate,
                                    });
                                  } else
                                    change(task.id, {
                                      mode: "auto",
                                      duration:
                                        calculated?.duration ?? task.duration,
                                    });
                                })
                              }
                            >
                              <option value="auto">Auto</option>
                              <option value="manual">Manual</option>
                            </select>
                          )}
                        </div>
                        <div role="gridcell" className="flex items-center">
                          {[
                            {
                              label: "Indent",
                              icon: IndentIncrease,
                              action: () => indent(task),
                            },
                            {
                              label: "Outdent",
                              icon: IndentDecrease,
                              action: () => outdent(task),
                            },
                            {
                              label: task.duration === 0 ? "Make task" : "Make milestone",
                              aria: `Milestone task ${row.row}`,
                              icon: Diamond,
                              // Flip between a milestone (0 days) and a 1-day task; manual start dates are kept.
                              action: () =>
                                attempt(() => duration(task, task.duration === 0 ? "1" : "0")),
                              // Summary dates come from their children.
                              disabled: row.summary,
                              pressed: !row.summary && task.duration === 0,
                            },
                            {
                              label: "Remove",
                              icon: Trash2,
                              action: () => remove(task),
                            },
                          ].map(({ label, aria, icon: Icon, action, disabled, pressed }) => (
                            <button
                              key={aria ?? label}
                              className={cn(
                                "rounded p-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30",
                                pressed && "text-primary",
                              )}
                              title={label}
                              aria-label={aria ?? `${label} task ${row.row}`}
                              aria-pressed={pressed}
                              disabled={readOnly || disabled}
                              onClick={action}
                            >
                              <Icon className={cn("size-3.5", pressed && "fill-current")} />
                            </button>
                          ))}
                        </div>
                      </SortableRow>
                    );
                  })}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
            {!plan.tasks.length && (
              <p className="p-6 text-sm text-muted-foreground">
                Draft your WBS by adding tasks, then indent them under phases.
              </p>
            )}
          </div>
        </div>
        {result.schedule && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize task grid"
            aria-valuemin={GRID_MIN_PANE}
            aria-valuemax={gridMax}
            aria-valuenow={paneWidth}
            tabIndex={0}
            title="Drag to resize · double-click to reset"
            className="group relative w-1.5 shrink-0 cursor-col-resize touch-none bg-border/60 outline-none hover:bg-primary/40 focus-visible:bg-primary/60"
            onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              resizing.current = { x: event.clientX, width: paneWidth };
            }}
            onPointerMove={(event) => {
              if (!resizing.current) return;
              setGridWidth(
                clampGrid(resizing.current.width + event.clientX - resizing.current.x),
              );
            }}
            onPointerUp={(event) => {
              if (!resizing.current) return;
              resizing.current = null;
              event.currentTarget.releasePointerCapture(event.pointerId);
              resizeGrid(paneWidth);
            }}
            onDoubleClick={() => resizeGrid(null)}
            onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
              const step = event.shiftKey ? 96 : 24;
              const next =
                event.key === "ArrowLeft"
                  ? paneWidth - step
                  : event.key === "ArrowRight"
                    ? paneWidth + step
                    : event.key === "Home"
                      ? GRID_MIN_PANE
                      : event.key === "End"
                        ? gridMax
                        : null;
              if (next === null) return;
              event.preventDefault();
              resizeGrid(next);
            }}
          />
        )}
        {result.schedule && (
          <div
            ref={timelinePane}
            onScroll={syncScroll(gridPane)}
            className="workspace-scroll min-w-[360px] flex-1 overflow-x-scroll overflow-y-auto"
            aria-label="Timeline"
            data-horizontal-scroll
            tabIndex={0}
          >
            <Gantt
              tasks={visible.flatMap((row) => scheduledById.get(row.task.id) ?? [])}
              critical={critical}
              links={showLinks}
              cpmAvailable={result.schedule.cpmAvailable}
              window={timeline}
              plan={plan}
              targetDate={snapshot.targetDate}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onJump={(date) =>
                plan.start &&
                setTimelineOffset(timelineOffsetFor(plan.start, timelineView, date))
              }
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs">
        <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={readOnly || plan.tasks.length >= 1000}
          onClick={() => newTask()}
        >
          <Plus className="size-4" />
          Add task
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={readOnly || plan.tasks.length >= 1000}
          onClick={() => newTask(true)}
        >
          <Diamond className="size-4" />
          Add milestone
        </Button>
        </div>
        <span className="text-muted-foreground">
          Drag ⠿ to reorder (dates follow predecessors, not row order) · Enter
          commits · Escape cancels · 2FS+1d · ◆ or Duration 0 = milestone · Apply
          publishes to existing tasks
        </span>
      </div>
      <Dialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmation(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmation === "apply"
                ? "Apply schedule to project?"
                : "Discard your private draft?"}
            </DialogTitle>
            <DialogDescription>
              {confirmation === "apply"
                ? `${plan.tasks.filter((t) => t.isNew).length} new tasks, ${changed} updated tasks, ${removed.length} tasks unlinked. Existing task comments and execution status are preserved.`
                : "Your unapplied edits will be removed and the latest shared project schedule loaded."}
            </DialogDescription>
          </DialogHeader>
          {confirmation === "apply" && warnings.length > 0 && (
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              I acknowledge the scheduling warnings and want to preserve fixed
              dates.
            </label>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setConfirmation(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                busy ||
                (confirmation === "apply" &&
                  warnings.length > 0 &&
                  !acknowledged)
              }
              onClick={() =>
                void (confirmation === "apply" ? apply() : discard())
              }
            >
              {busy
                ? "Saving…"
                : confirmation === "apply"
                  ? "Apply changes"
                  : "Discard and reload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={imported !== null}
        onOpenChange={(open) => {
          if (!open) setImported(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Preview schedule import</DialogTitle>
            <DialogDescription>
              Review this import before replacing draft data. Shared tasks
              change only after Apply.
            </DialogDescription>
          </DialogHeader>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={template}
              onChange={(e) => {
                setTemplate(e.target.checked);
                previewImport(importText, e.target.checked);
              }}
            />
            Import as template (create new tasks)
          </label>
          <p className="text-sm">
            Result: {imported?.tasks.length} tasks.{" "}
            {template
              ? "Adds new tasks with remapped links."
              : "Updates matching IDs and retains additional current tasks."}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImported(null)}>
              Cancel
            </Button>
            <Button
              disabled={readOnly}
              onClick={() => {
                if (imported) commit(imported);
                setImported(null);
              }}
            >
              Replace draft with preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={comparison !== null}
        onOpenChange={(open) => {
          if (!open) setComparison(null);
        }}
      >
        <DialogContent className="max-h-[80dvh] overflow-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Compare with current project</DialogTitle>
            <DialogDescription>
              Your draft remains available. Export it before discarding.
            </DialogDescription>
          </DialogHeader>
          <table className="text-left text-xs">
            <thead>
              <tr>
                <th>Task</th>
                <th>Your draft</th>
                <th>Current project</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...new Set(
                  [...plan.tasks, ...(comparison?.plan.tasks ?? [])].map(
                    (t) => t.id,
                  ),
                ),
              ].map((id) => {
                const a = plan.tasks.find((t) => t.id === id),
                  b = comparison?.plan.tasks.find((t) => t.id === id);
                return (
                  <tr key={id} className="border-t border-border">
                    <td className="p-2">{a?.name ?? b?.name}</td>
                    <td className="p-2">
                      {a
                        ? `${a.duration}d · ${a.mode} · ${a.manualStart ?? "Calculated"}`
                        : "Removed"}
                    </td>
                    <td className="p-2">
                      {b
                        ? `${b.duration}d · ${b.mode} · ${b.manualStart ?? "Calculated"}`
                        : "Missing"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Button onClick={() => download(plan)}>Export my draft</Button>
        </DialogContent>
      </Dialog>
      {result.schedule && (
        <ScheduleExportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          model={exportModel(result.schedule)}
          currentRange={{
            start: timeline.start,
            end: timeline.end,
            label: `${formatScheduleDate(timeline.start)} – ${formatScheduleDate(timelineLastDate(timeline))}`,
          }}
        />
      )}
    </div>
  );
}

function ScheduleWorkBadge({ id }: { id: string }) {
  const type = useWorkspaceStore(s => s.issues.find(i => i.id === id)?.workType);
  return <WorkTypeBadge type={type} />;
}

type HandleProps = Record<string, unknown> & { ref: (node: HTMLElement | null) => void };
function SortableRow({
  id,
  index,
  disabled,
  hovered,
  onHover,
  handle,
  children,
}: {
  id: string;
  index: number;
  disabled: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
  handle: (props: HandleProps) => ReactNode;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  const style: CSSProperties = {
    gridTemplateColumns: GRID_TEMPLATE,
    height: ROW_HEIGHT,
    top: index * ROW_HEIGHT,
    // Vertical only: rows never drift sideways out of their columns.
    transform: CSS.Translate.toString(transform && { ...transform, x: 0 }),
    transition,
  };
  return (
    <div
      ref={setNodeRef}
      role="row"
      data-task-id={id}
      style={style}
      onMouseEnter={() => onHover(id)}
      onFocusCapture={() => onHover(id)}
      className={cn(
        "absolute inset-x-0 grid box-border border-b border-border bg-background",
        hovered && "bg-primary/[0.07]",
        isDragging && "z-20 shadow-lg ring-1 ring-primary/40",
      )}
    >
      {handle({ ref: setActivatorNodeRef, ...attributes, ...listeners })}
      {children}
    </div>
  );
}
