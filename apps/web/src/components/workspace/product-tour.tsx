"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { completeTourAction } from "@/actions/tour-actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

type TourStep = {
  id: string;
  // Matches `data-tour` on the element to spotlight. Omitted for centered steps.
  target?: string;
  title: string;
  body: string;
  // Sidebar steps need the mobile drawer open.
  nav?: boolean;
  // The user acts on the spotlighted element, so the step has no Next button.
  interactive?: boolean;
  next?: string;
};

const PADDING = 6;
const CARD_WIDTH = 320;

function findTarget(target: string | undefined) {
  if (!target) return null;
  // Desktop and mobile sidebars both mount; only one is laid out at a time.
  const candidates = document.querySelectorAll<HTMLElement>(
    target === "create-trigger" ? "[data-create-issue-trigger='true']" : `[data-tour="${target}"]`,
  );
  return Array.from(candidates).find((node) => node.getBoundingClientRect().width > 0) ?? null;
}

export function ProductTour({ onMobileNavChange, onFinish }: { onMobileNavChange: (open: boolean) => void; onFinish: () => void }) {
  const slug = useWorkspaceStore((state) => state.workspace.slug);
  const hasTeam = useWorkspaceStore((state) => state.teams.length > 0);
  const epicsEnabled = useWorkspaceStore((state) => Boolean(state.workspace.classificationActivatedAt));
  const issueCount = useWorkspaceStore((state) => state.issues.length);

  const steps = useMemo<TourStep[]>(() => {
    const list: TourStep[] = [
      { id: "welcome", title: "Welcome to KanbanKita", body: "A 1-minute tour of where things live, then you'll create your first task.", next: "Start tour" },
      { id: "my-tasks", target: "nav-my-tasks", nav: true, title: "My Tasks", body: "Everything assigned to you, across all teams, in one place." },
    ];
    if (hasTeam) {
      list.push(
        { id: "tasks", target: "nav-tasks", nav: true, title: "Tasks", body: "Your team's backlog. Filter by type, status, assignee or Epic, and save views." },
        { id: "board", target: "nav-board", nav: true, title: "Board", body: "Drag tasks between statuses to move work forward." },
        { id: "sprints", target: "nav-sprints", nav: true, title: "Sprints", body: "Plan time-boxed cycles and track what the team commits to." },
        { id: "projects", target: "nav-projects", nav: true, title: "Projects", body: "Group related work with a lead, target date and progress." },
      );
      if (epicsEnabled) {
        list.push({ id: "epics", target: "nav-epics", nav: true, title: "Epics", body: "Large goals that group Stories, Tasks and Bugs, with rolled-up progress and points." });
      }
    }
    list.push(
      { id: "timeline", target: "nav-timeline", nav: true, title: "Timeline", body: "Schedule work with dates and dependencies." },
      { id: "reports", target: "nav-reports", nav: true, title: "Reports", body: "Velocity, workload and progress for your workspace." },
      { id: "settings", target: "nav-settings", nav: true, title: "Settings", body: "Manage members, workflows and workspace options." },
    );
    if (hasTeam) {
      list.push(
        { id: "create", target: "create-trigger", title: "Create your first task", body: "This button (or the C key) opens the new task dialog.", next: "Open it" },
        { id: "create-title", target: "create-title", interactive: true, title: "Give it a title", body: "Type what needs to be done, for example “Draft the launch checklist”." },
        { id: "create-submit", target: "create-submit", interactive: true, title: "Create it", body: "Press the button to add the task to your team." },
      );
    }
    list.push({ id: "done", title: "You're all set", body: "Replay this tour any time from Settings. Press C anywhere to add another task.", next: "Finish" });
    return list;
  }, [epicsEnabled, hasTeam]);

  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardHeight, setCardHeight] = useState(180);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });
  const cardRef = useRef<HTMLDivElement>(null);
  const baselineIssues = useRef(issueCount);
  const missingSince = useRef<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const step = steps[Math.min(index, steps.length - 1)];

  const finish = useCallback(() => {
    setFinished(true);
    onMobileNavChange(false);
    onFinish();
    void completeTourAction().catch(() => {});
  }, [onMobileNavChange, onFinish]);

  const go = useCallback(
    (to: number) => setIndex(Math.max(0, Math.min(to, steps.length - 1))),
    [steps.length],
  );

  // Let the page settle after hydration before the first step appears.
  useEffect(() => {
    if (!slug) return;
    const timer = window.setTimeout(() => {
      setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      setStarted(true);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [slug]);

  // The mobile drawer holds the sidebar links; open it only for those steps.
  useEffect(() => {
    if (!started || finished) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) onMobileNavChange(Boolean(step.nav));
  }, [started, finished, step.nav, onMobileNavChange]);

  useEffect(() => {
    if (step.id === "create-title") baselineIssues.current = issueCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id]);

  // Creating a task ends the walkthrough.
  useEffect(() => {
    if (step.id === "create-submit" && issueCount > baselineIssues.current) go(steps.length - 1);
  }, [issueCount, step.id, steps.length, go]);

  // Creating a task opens its detail panel, a modal that would hide the closing card from the page.
  useEffect(() => {
    if (step.id === "done") useWorkspaceStore.getState().selectIssue(null);
  }, [step.id]);

  // Track the target every frame: layout shifts from drawer animation, resizing, and dialogs are all handled.
  useEffect(() => {
    if (!started || finished) return;
    let frame = 0;
    const tick = () => {
      const node = findTarget(step.target);
      const next = node?.getBoundingClientRect() ?? null;
      setViewport((current) =>
        current.width === window.innerWidth && current.height === window.innerHeight
          ? current
          : { width: window.innerWidth, height: window.innerHeight },
      );
      setRect((current) =>
        current && next && current.x === next.x && current.y === next.y && current.width === next.width && current.height === next.height
          ? current
          : next,
      );
      const height = cardRef.current?.offsetHeight;
      if (height) setCardHeight((current) => (current === height ? current : height));

      if (step.id === "create-title" && node instanceof HTMLInputElement && node.value.trim()) go(index + 1);

      if (step.target && !node && (step.interactive || step.id === "create")) {
        missingSince.current ??= performance.now();
        const waited = performance.now() - missingSince.current;
        if (step.interactive && waited > 400) go(steps.findIndex((s) => s.id === "create"));
        // No create button on this page: finish rather than strand the user.
        if (step.id === "create" && waited > 1500) go(steps.length - 1);
      } else {
        missingSince.current = null;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [started, finished, step, index, steps, go]);

  const advance = useCallback(() => {
    if (step.id === "create") {
      document.querySelector<HTMLButtonElement>("[data-create-issue-trigger='true']")?.click();
    }
    if (step.id === "done") return finish();
    go(index + 1);
  }, [step.id, index, go, finish]);

  useEffect(() => {
    if (!started || finished) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
      // Enter is left alone: it must keep working inside the dialog form.
      else if (event.key === "ArrowRight" && !step.interactive) advance();
      else if (event.key === "ArrowLeft" && index > 0 && !step.interactive) go(index - 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [started, finished, step.interactive, index, advance, go, finish]);

  // Move focus to the card for guided steps so keyboard and screen-reader users land on it.
  // Interactive steps leave focus in the dialog field.
  useEffect(() => {
    if (!started || finished || step.interactive) return;
    cardRef.current?.focus({ preventScroll: true });
  }, [started, finished, step.id, step.interactive]);

  if (!started || finished) return null;

  const compact = viewport.width < 640;
  const hole = rect
    ? { x: rect.x - PADDING, y: rect.y - PADDING, w: rect.width + PADDING * 2, h: rect.height + PADDING * 2 }
    : { x: viewport.width / 2, y: viewport.height / 2, w: 0, h: 0 };

  let cardLeft = (viewport.width - CARD_WIDTH) / 2;
  let cardTop = (viewport.height - cardHeight) / 2;
  if (rect && compact) {
    cardLeft = 16;
    cardTop = hole.y + hole.h / 2 > viewport.height / 2 ? 16 : viewport.height - cardHeight - 16;
  } else if (rect) {
    if (step.nav) {
      cardLeft = hole.x + hole.w + 16;
      cardTop = hole.y + hole.h / 2 - cardHeight / 2;
    } else {
      const below = hole.y + hole.h + 16;
      cardTop = below + cardHeight < viewport.height ? below : hole.y - cardHeight - 16;
      cardLeft = hole.x + hole.w / 2 - CARD_WIDTH / 2;
    }
    cardLeft = Math.max(16, Math.min(cardLeft, viewport.width - CARD_WIDTH - 16));
    cardTop = Math.max(16, Math.min(cardTop, viewport.height - cardHeight - 16));
  }

  const transition = reducedMotion ? "none" : "all 320ms cubic-bezier(0.2, 0.7, 0.2, 1)";
  // The task dialog already dims the page, so interactive steps only outline the field.
  const outlineOnly = Boolean(step.interactive);

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[200]" data-product-tour="true">
      <div
        aria-hidden
        className={cn("absolute rounded-lg", outlineOnly ? "ring-2 ring-primary" : "ring-2 ring-primary/70")}
        style={{
          left: hole.x,
          top: hole.y,
          width: hole.w,
          height: hole.h,
          boxShadow: outlineOnly ? undefined : "0 0 0 9999px rgba(0, 0, 0, 0.55)",
          opacity: !rect && outlineOnly ? 0 : 1,
          transition,
        }}
      />
      {/* Blocks stray clicks while the user is being guided; interactive steps leave the page usable. */}
      {!outlineOnly && <div aria-hidden className="pointer-events-auto absolute inset-0" />}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={`Product tour: ${step.title}`}
        tabIndex={-1}
        // Radix modals treat pointer events outside themselves as dismissals; keep them away from the drawer and dialog.
        onPointerDown={(event) => event.stopPropagation()}
        className="pointer-events-auto absolute rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl outline-none"
        style={{ left: cardLeft, top: cardTop, width: compact ? viewport.width - 32 : CARD_WIDTH, transition }}
      >
        <div aria-live="polite">
          <p className="text-sm font-semibold">{step.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {Math.min(index + 1, steps.length)} / {steps.length}
          </span>
          <div className="flex items-center gap-2">
            {step.id !== "done" && (
              <Button type="button" variant="ghost" size="sm" onClick={finish}>
                Skip
              </Button>
            )}
            {index > 0 && !step.interactive && step.id !== "done" && (
              <Button type="button" variant="outline" size="sm" onClick={() => go(index - 1)}>
                Back
              </Button>
            )}
            {!step.interactive && (
              <Button type="button" size="sm" onClick={advance}>
                {step.next ?? "Next"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
