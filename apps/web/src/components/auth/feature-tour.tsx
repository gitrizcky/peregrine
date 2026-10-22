"use client";

import { CalendarRange, Columns3, FolderKanban, ListChecks, Pause, Play } from "lucide-react";
import {
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cn } from "@/lib/utils";
import { BoardScene, CyclesScene, ProjectsScene, TasksScene } from "./tour-scenes";

const ROTATE_MS = 6000;

const features = [
  {
    label: "Tasks",
    icon: ListChecks,
    title: "Tasks",
    description: "Triage, prioritize, and close work from one fast list.",
    Scene: TasksScene,
  },
  {
    label: "Board",
    icon: Columns3,
    title: "Board",
    description: "Move work across statuses and see what is shipping.",
    Scene: BoardScene,
  },
  {
    label: "Projects",
    icon: FolderKanban,
    title: "Projects",
    description: "Track progress toward each target date at a glance.",
    Scene: ProjectsScene,
  },
  {
    label: "Sprints",
    icon: CalendarRange,
    title: "Sprints",
    description: "Plan focused sprints and pull tasks into the current sprint.",
    Scene: CyclesScene,
  },
];

type TourState = { active: number; leaving: number | null; generation: number };
type TourAction = { type: "show"; index: number; animate: boolean } | { type: "settled" };

function tourReducer(state: TourState, action: TourAction): TourState {
  if (action.type === "settled") return { ...state, leaving: null };
  // Re-selecting the current feature replays its scene and restarts its interval.
  if (action.index === state.active) return { ...state, leaving: null, generation: state.generation + 1 };

  return {
    active: action.index,
    leaving: action.animate ? state.active : null,
    generation: state.generation + 1,
  };
}

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function subscribeFocus(onChange: () => void) {
  document.addEventListener("focusin", onChange);
  document.addEventListener("focusout", onChange);
  document.addEventListener("keyup", onChange);
  document.addEventListener("pointerup", onChange);
  return () => {
    document.removeEventListener("focusin", onChange);
    document.removeEventListener("focusout", onChange);
    document.removeEventListener("keyup", onChange);
    document.removeEventListener("pointerup", onChange);
  };
}

function hasKeyboardFocus() {
  const element = document.activeElement;
  if (!element || element === document.body) return false;
  return element.matches(":focus-visible");
}

const getServerFalse = () => false;

export function FeatureTour({ className, variant = "auth" }: { className?: string; variant?: "auth" | "homepage" }) {
  const expanded = variant === "homepage";
  const baseId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const timing = useRef({ generation: 0, remaining: ROTATE_MS });

  const [{ active, leaving, generation }, dispatch] = useReducer(tourReducer, { active: 0, leaving: null, generation: 0 });
  const [playback, setPlayback] = useState<"auto" | "playing" | "paused" | "finished">("auto");
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(true);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    getServerFalse,
  );
  const pageHidden = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "hidden", getServerFalse);
  const focusInPage = useSyncExternalStore(subscribeFocus, hasKeyboardFocus, getServerFalse);

  const wantsPlay = !reducedMotion && (playback === "auto" || playback === "playing");
  const running = wantsPlay && !hovered && !focusInPage && !pageHidden && inView;

  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio >= 0.25),
      { threshold: [0, 0.25] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Rotation keeps the unused part of the six seconds across pauses, so resuming does not restart the clock.
  useEffect(() => {
    if (timing.current.generation !== generation) timing.current = { generation, remaining: ROTATE_MS };
    if (!running) return;

    const startedAt = Date.now();
    let fired = false;
    const timeout = window.setTimeout(() => {
      fired = true;
      if (active === features.length - 1) {
        setPlayback("finished");
        return;
      }
      dispatch({ type: "show", index: active + 1, animate: !reducedMotion });
    }, timing.current.remaining);

    return () => {
      window.clearTimeout(timeout);
      if (!fired && timing.current.generation === generation) {
        timing.current.remaining = Math.max(0, timing.current.remaining - (Date.now() - startedAt));
      }
    };
  }, [active, generation, running, reducedMotion]);

  // Clean up outgoing scenes even if the user changes their motion preference mid-transition.
  useEffect(() => {
    if (leaving === null) return;
    const timeout = window.setTimeout(() => dispatch({ type: "settled" }), reducedMotion ? 0 : 300);
    return () => window.clearTimeout(timeout);
  }, [leaving, generation, reducedMotion]);

  function select(index: number) {
    setPlayback("paused");
    dispatch({ type: "show", index, animate: !reducedMotion });
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = features.length - 1;
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;

    if (next === null) return;
    event.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  }

  function onPointerHover(event: PointerEvent<HTMLElement>, value: boolean) {
    if (event.pointerType === "mouse") setHovered(value);
  }

  const tabId = (index: number) => `${baseId}-tab-${index}`;
  const panelId = `${baseId}-panel`;
  const feature = features[active];

  return (
    <section
      ref={sectionRef}
      aria-labelledby={`${baseId}-heading`}
      lang="en"
      data-tour-variant={variant}
      data-tour-running={running}
      data-tour-static={!wantsPlay}
      className={cn("auth-showcase relative flex min-w-0 flex-col rounded-2xl border p-3 min-[360px]:p-4 sm:p-6 lg:p-8", expanded && "dark homepage-tour", className)}
      onPointerEnter={(event) => onPointerHover(event, true)}
      onPointerLeave={(event) => onPointerHover(event, false)}
    >
      {!expanded && <p className="flex items-center gap-2 text-xs font-medium text-primary">
        <span className="size-1.5 rounded-full bg-primary" aria-hidden />
        PMFlow workspace
      </p>}
      <h2 id={`${baseId}-heading`} className={expanded ? "sr-only" : "mt-3 text-2xl font-semibold tracking-tight text-balance sm:text-3xl lg:text-[2.5rem] lg:leading-[1.1]"}>
        {expanded ? "PMFlow interactive feature preview" : "Your team’s work, moving forward."}
      </h2>
      {!expanded && <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-[15px]">
        Plan sprints, track projects, and move tasks from idea to done in one fast, keyboard-friendly workspace your team owns.
      </p>}

      <div className={cn("flex items-center gap-2", !expanded && "mt-6 lg:mt-8")}>
        <div
          role="tablist"
          aria-label="Product features"
          className="grid min-w-0 flex-1 grid-cols-4 gap-0.5 rounded-xl border border-border/80 bg-background/60 p-1"
        >
          {features.map((item, index) => {
            const selected = index === active;

            return (
              <button
                key={item.label}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                id={tabId(index)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(index)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={cn(
                  "relative flex h-10 min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-0.5 text-[11.5px] font-medium tracking-tight min-[360px]:text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60 sm:text-[13px]",
                  selected ? "bg-muted text-foreground shadow-[inset_0_0_0_1px_var(--border)]" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <item.icon className={cn("hidden size-4 shrink-0 sm:block", selected && "text-primary")} aria-hidden />
                <span className="truncate">{item.label}</span>
                {selected && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-2 bottom-0.5 h-0.5 overflow-hidden rounded-full bg-border transition-opacity",
                      !wantsPlay && "opacity-0",
                    )}
                  >
                    <span
                      key={generation}
                      className="tour-progress block h-full rounded-full bg-primary"
                      style={{ animationDuration: `${ROTATE_MS}ms`, animationPlayState: running ? "running" : "paused" }}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label={wantsPlay ? "Pause feature tour" : playback === "finished" ? "Replay feature tour" : "Play feature tour"}
          disabled={reducedMotion}
          title={reducedMotion ? "Automatic playback is off because reduced motion is enabled" : undefined}
          onClick={() => {
            if (!wantsPlay) dispatch({ type: "show", index: playback === "finished" ? 0 : active, animate: false });
            setPlayback(wantsPlay ? "paused" : "playing");
          }}
          className="flex h-12 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-background/60 sm:w-auto sm:px-3.5 text-[13px] font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-60"
        >
          {wantsPlay ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          <span className="hidden sm:inline">{wantsPlay ? "Pause" : playback === "finished" ? "Replay" : "Play"}</span>
        </button>
      </div>

      <div id={panelId} role="tabpanel" aria-labelledby={tabId(active)} className="mt-3">
        <div className="tour-frame overflow-hidden rounded-xl border">
          <div aria-hidden className="flex h-8 items-center gap-1.5 border-b border-border/70 px-3">
            <span className="size-2 rounded-full bg-muted-foreground/30" />
            <span className="size-2 rounded-full bg-muted-foreground/30" />
            <span className="size-2 rounded-full bg-muted-foreground/30" />
            <span className="ml-2 truncate text-[11px] text-muted-foreground">Atlas · {feature.label}</span>
          </div>
          {/* Preview only: inert so nothing inside can take focus, submit, or navigate. */}
          <div aria-hidden inert className={cn("tour-canvas grid grid-cols-[minmax(0,1fr)] overflow-hidden", !expanded && "h-[18.5rem] lg:h-[20rem]")}>
            {leaving !== null && (
              <div
                key={generation - 1}
                className="tour-exit min-w-0 [grid-area:1/1]"
              >
                <SceneFor index={leaving} />
              </div>
            )}
            <div key={generation} className={cn("min-w-0 [grid-area:1/1]", generation > 0 && "tour-enter")}>
              <SceneFor index={active} />
            </div>
          </div>
        </div>
        <p className="mt-3 min-h-10 text-sm leading-5 text-muted-foreground">
          <span className="font-medium text-foreground">{feature.title}.</span> {feature.description}
        </p>
      </div>
    </section>
  );
}

function SceneFor({ index }: { index: number }) {
  const { Scene } = features[index];
  return <Scene />;
}
