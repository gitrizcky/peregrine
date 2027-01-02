import type { CSSProperties, ReactNode } from "react";
import { CircleCheck, CircleDashed, CircleDot, RefreshCw } from "lucide-react";
import type { IssuePriority } from "@peregrine/types";
import { PriorityIcon } from "@/components/issues/issue-primitives";
import { cn } from "@/lib/utils";

// Fictional sample workspace shared by every preview so the tour tells one story.
type TaskState = "todo" | "progress" | "done";

type SampleTask = {
  id: string;
  title: string;
  state: TaskState;
  priority: IssuePriority;
  owner: keyof typeof people;
};

const people = {
  MK: "oklch(0.72 0.13 160)",
  JR: "oklch(0.72 0.11 250)",
  SO: "oklch(0.76 0.12 75)",
  LP: "oklch(0.72 0.12 330)",
};

const tasks = {
  onboarding: { id: "ATL-142", title: "Ship onboarding checklist", state: "progress", priority: "High", owner: "MK" },
  shortcuts: { id: "ATL-145", title: "Add keyboard shortcuts sheet", state: "todo", priority: "Medium", owner: "JR" },
  dashboard: { id: "ATL-147", title: "Audit dashboard load time", state: "todo", priority: "Urgent", owner: "SO" },
  dragStates: { id: "ATL-151", title: "Polish board drag states", state: "progress", priority: "Medium", owner: "LP" },
  inviteCopy: { id: "ATL-139", title: "Fix invite email copy", state: "done", priority: "Low", owner: "JR" },
} satisfies Record<string, SampleTask>;

const stateLabels: Record<TaskState, string> = { todo: "Todo", progress: "In Progress", done: "Done" };

/** Completion moment shared by the Tasks and Board scenes. */
const COMPLETE_AT = 1900;

function delay(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

function StateIcon({ state, className }: { state: TaskState; className?: string }) {
  if (state === "done") return <CircleCheck className={cn("size-4 text-chart-1", className)} />;
  if (state === "progress") return <CircleDot className={cn("size-4 text-chart-5", className)} />;
  return <CircleDashed className={cn("size-4 text-muted-foreground", className)} />;
}

function Avatar({ initials }: { initials: keyof typeof people }) {
  return (
    <span
      className="grid size-5 shrink-0 place-items-center rounded-full text-[9px] font-semibold text-black/80"
      style={{ backgroundColor: people[initials] }}
    >
      {initials}
    </span>
  );
}

/** Two stacked states; the first fades out and the second pops in at `at` ms. Static scenes show the second. */
function Swap({ from, to, at, className }: { from: ReactNode; to: ReactNode; at: number; className?: string }) {
  return (
    <span className={cn("grid place-items-center", className)}>
      <span className="tour-fade-out [grid-area:1/1]" style={delay(at)}>
        {from}
      </span>
      <span className="tour-pop [grid-area:1/1]" style={delay(at)}>
        {to}
      </span>
    </span>
  );
}

function SceneHeader({ title, meta }: { title: string; meta: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border/70 px-3 text-xs">
      <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium text-foreground">Atlas</span>
      <span className="truncate font-medium text-foreground">{title}</span>
      <span className="ml-auto shrink-0 text-muted-foreground">{meta}</span>
    </div>
  );
}

export function TasksScene() {
  const rows = [tasks.onboarding, tasks.shortcuts, tasks.dashboard, tasks.dragStates, tasks.inviteCopy];

  return (
    <div className="tour-scene flex h-full flex-col">
      <SceneHeader title="Active tasks" meta="5 tasks" />
      {rows.map((task, index) => {
        const completes = task.id === tasks.onboarding.id;

        return (
          <div
            key={task.id}
            className="tour-rise relative flex h-11 shrink-0 items-center gap-2.5 border-b border-border/50 px-3 text-[13px]"
            style={delay(index * 110 + 80)}
          >
            {completes && <span className="tour-flash absolute inset-0" style={delay(COMPLETE_AT)} />}
            <PriorityIcon priority={task.priority} />
            <span className="hidden w-[3.6rem] shrink-0 font-mono text-[11px] text-muted-foreground min-[400px]:block">{task.id}</span>
            {completes ? (
              <Swap from={<StateIcon state="progress" />} to={<StateIcon state="done" />} at={COMPLETE_AT} />
            ) : (
              <StateIcon state={task.state} />
            )}
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                completes && "tour-strike text-muted-foreground",
                task.state === "done" && "text-muted-foreground",
              )}
              style={completes ? delay(COMPLETE_AT) : undefined}
            >
              {task.title}
            </span>
            <span className="hidden w-[5.5rem] shrink-0 justify-end text-[11px] text-muted-foreground sm:flex">
              {completes ? (
                <Swap
                  className="justify-items-end"
                  from={stateLabels.progress}
                  to={<span className="text-primary">{stateLabels.done}</span>}
                  at={COMPLETE_AT}
                />
              ) : (
                stateLabels[task.state]
              )}
            </span>
            <Avatar initials={task.owner} />
          </div>
        );
      })}
    </div>
  );
}

function BoardCard({ task, state, className, style }: { task: SampleTask; state?: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cn("flex h-[4.5rem] flex-col justify-between rounded-lg border border-border bg-card p-2.5 shadow-(--card-shadow)", className)} style={style}>
      <div className="flex items-center gap-1.5">
        {state ?? <StateIcon state={task.state} className="size-3.5" />}
        <span className="font-mono text-[10.5px] text-muted-foreground">{task.id}</span>
        <span className="ml-auto">
          <Avatar initials={task.owner} />
        </span>
      </div>
      <p className="line-clamp-2 text-[12px] leading-4 text-foreground">{task.title}</p>
    </div>
  );
}

const MOVE_START = 500;
const MOVE_DURATION = 1800;

export function BoardScene() {
  const landed = MOVE_START + MOVE_DURATION - 150;

  return (
    <div className="tour-scene grid h-full grid-cols-2 gap-3 p-3 sm:grid-cols-3">
      <BoardColumn className="hidden sm:flex" state="todo" count="2">
        <BoardCard task={tasks.shortcuts} className="tour-rise" style={delay(60)} />
        <BoardCard task={tasks.dashboard} className="tour-rise" style={delay(140)} />
      </BoardColumn>
      <BoardColumn state="progress" count={<Swap from="2" to="1" at={landed} />}>
        <BoardCard task={tasks.dragStates} className="tour-rise" style={delay(100)} />
        {/* Reserved slot: the moving card starts here, then the column keeps its height. */}
        <div aria-hidden className="h-[4.5rem]" />
      </BoardColumn>
      <BoardColumn state="done" count={<Swap from="1" to="2" at={landed} />}>
        <BoardCard task={tasks.inviteCopy} className="tour-rise" style={delay(180)} />
        <BoardCard
          task={tasks.onboarding}
          className="tour-card-move relative z-10 border-primary/50"
          style={{ ...delay(MOVE_START), animationDuration: `${MOVE_DURATION}ms` }}
          state={<Swap from={<StateIcon state="progress" className="size-3.5" />} to={<StateIcon state="done" className="size-3.5" />} at={landed} />}
        />
      </BoardColumn>
    </div>
  );
}

function BoardColumn({ state, count, className, children }: { state: TaskState; count: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex h-6 items-center gap-1.5 px-0.5 text-xs font-medium">
        <StateIcon state={state} className="size-3.5" />
        <span className="truncate">{stateLabels[state]}</span>
        <span className="text-muted-foreground">{count}</span>
      </div>
      {children}
    </div>
  );
}

const projects = [
  { name: "Onboarding revamp", lead: "MK", status: "In Progress", target: "Jun 14", progress: 72 },
  { name: "Mobile beta", lead: "SO", status: "In Progress", target: "Jul 2", progress: 45 },
  { name: "Help center refresh", lead: "JR", status: "Completed", target: "May 28", progress: 100 },
] as const;

export function ProjectsScene() {
  return (
    <div className="tour-scene flex h-full flex-col gap-2 p-3">
      {projects.map((project, index) => (
        <div key={project.name} className="tour-rise rounded-lg border border-border/80 bg-card px-3 py-2.5" style={delay(index * 160 + 60)}>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{project.name}</span>
            <span
              className={cn(
                "shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px]",
                project.progress === 100 ? "border-primary/40 text-primary" : "border-border text-muted-foreground",
              )}
            >
              {project.status}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
            <Avatar initials={project.lead} />
            <span>Target {project.target}</span>
            <span className="ml-auto tabular-nums text-foreground">{project.progress}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="tour-fill h-full rounded-full bg-primary"
              style={{ width: `${project.progress}%`, ...delay(index * 160 + 450) }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

const cycles = [
  { name: "Sprint 11", note: "Done", selected: false },
  { name: "Sprint 12", note: "Jun 3 – 16", selected: true },
  { name: "Sprint 13", note: "Upcoming", selected: false },
];

const SELECT_AT = 500;
const ENTER_AT = 1000;

export function CyclesScene() {
  const inCycle = [tasks.onboarding, tasks.shortcuts, tasks.dashboard, tasks.dragStates];

  return (
    <div className="tour-scene grid h-full grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:grid-rows-1">
      <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-col">
        {cycles.map((cycle) => (
          <div key={cycle.name} className="relative rounded-lg border border-border/70 px-2.5 py-2">
            {cycle.selected && (
              <span className="tour-fade-in absolute inset-0 rounded-lg border border-primary/60 bg-primary/10" style={delay(SELECT_AT)} />
            )}
            <span className="relative flex items-center gap-1.5 text-[12px] font-medium">
              <RefreshCw className={cn("hidden size-3 shrink-0 sm:block", cycle.selected ? "text-primary" : "text-muted-foreground")} />
              <span className="truncate">{cycle.name}</span>
            </span>
            <span className="relative mt-0.5 block truncate text-[10.5px] text-muted-foreground">{cycle.note}</span>
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border/70">
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border/70 px-3 text-xs">
          <span className="font-medium">In Sprint</span>
          <span className="text-muted-foreground">Sprint 12</span>
          <span className="ml-auto text-muted-foreground">
            <Swap from="0 tasks" to="4 tasks" at={ENTER_AT + 3 * 180} className="justify-items-end" />
          </span>
        </div>
        {inCycle.map((task, index) => (
          <div
            key={task.id}
            className="tour-slide-in flex h-9 shrink-0 items-center gap-2.5 border-b border-border/50 px-3 text-[12.5px] last:border-b-0"
            style={delay(ENTER_AT + index * 180)}
          >
            <PriorityIcon priority={task.priority} />
            <span className="hidden w-[3.4rem] shrink-0 font-mono text-[10.5px] text-muted-foreground min-[400px]:block">{task.id}</span>
            <span className="min-w-0 flex-1 truncate">{task.title}</span>
            <Avatar initials={task.owner} />
          </div>
        ))}
      </div>
    </div>
  );
}
