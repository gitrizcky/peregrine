"use client";

import { ArrowRight, CalendarDays, Check, Flag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { PageSkeleton } from "@/components/ui/page";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { buildMyDay, buildTeamPulse, greeting, localDay, type Need } from "@/lib/today";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

const SHOWN = 5;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** What needs the viewer now, next to where the team's work sits. Every number comes from the loaded workspace. */
export function TodayView() {
  const ready = useWorkspaceReady();
  // The store fills after mount, so the clock is only ever read in the browser.
  return ready ? <TodayContent /> : <PageSkeleton variant="cards" />;
}

function TodayContent() {
  const workspace = useWorkspaceStore((state) => state.workspace);
  const teams = useWorkspaceStore((state) => state.teams);
  const issues = useWorkspaceStore((state) => state.issues);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const users = useWorkspaceStore((state) => state.users);
  const cycles = useWorkspaceStore((state) => state.cycles);
  const cycleIssues = useWorkspaceStore((state) => state.cycleIssues);
  const currentUserId = useWorkspaceStore((state) => state.currentUserId);
  const [teamChoice, setTeamChoice] = useState("");

  const now = new Date();
  const today = localDay(now);
  const activeTeams = teams.filter((team) => !team.archived);
  const team = activeTeams.find((item) => item.id === teamChoice) ?? activeTeams[0];
  const teamId = team?.id ?? "";
  const day = buildMyDay({ issues, statuses, userId: currentUserId, today });
  const pulse = buildTeamPulse({ teamId, issues, statuses, users, cycles, cycleIssues, today });
  const firstName = users.find((user) => user.id === currentUserId)?.name.split(" ")[0];
  const base = `/${workspace.slug}`;

  return (
    <div className="workspace-scroll h-full overflow-y-auto">
      <header className="px-4 pt-4 pb-6 sm:px-6 sm:pt-5">
        <h1 id="page-title" className="text-3xl leading-tight font-bold tracking-[-0.035em] sm:text-4xl">
          {greeting(now.getHours())}{firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="mt-1.5 text-[15px] text-muted-foreground">{summary(day.needs, day.open)}</p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 px-4 pb-8 sm:px-6 lg:grid-cols-2 2xl:grid-cols-[1.25fr_1fr_0.8fr]">
        <section aria-labelledby="needs-you">
          <div className="mb-3 flex h-9 items-center gap-2.5">
            <h2 id="needs-you" className="font-semibold">Needs you</h2>
            {day.needs.length > 0 && (
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-highlight px-1.5 text-xs font-semibold text-highlight-foreground tabular-nums">{day.needs.length}</span>
            )}
            <Button asChild variant="ghost" size="sm" className="ml-auto"><Link href={`${base}/my-issues`}>All my tasks <ArrowRight /></Link></Button>
          </div>
          {day.needs.length > 0 ? (
            <ul className="space-y-2.5">
              {day.needs.slice(0, SHOWN).map((need) => <NeedCard key={need.issue.id} need={need} />)}
            </ul>
          ) : (
            <div className="rounded-panel bg-muted px-5 py-8 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-full bg-highlight text-highlight-foreground"><Check className="size-5" /></span>
              <p className="mt-3 font-semibold">Nothing is waiting on you</p>
              <p className="mt-1 text-sm text-muted-foreground">Overdue, due-today and unstarted high-priority tasks appear here.</p>
            </div>
          )}
          {day.needs.length > SHOWN && (
            <p className="mt-3 text-sm text-muted-foreground">{day.needs.length - SHOWN} more in <Link href={`${base}/my-issues`} className="font-medium text-foreground underline underline-offset-4">My Tasks</Link>.</p>
          )}
        </section>

        {team && (
          <section aria-labelledby="team-pulse" className="min-w-0">
            <div className="mb-3 flex h-9 items-center gap-2.5">
              <h2 id="team-pulse" className="min-w-0 truncate font-semibold">{activeTeams.length > 1 ? "Team" : team.name}</h2>
              {activeTeams.length > 1 && (
                <div className="ml-auto w-44">
                  <NativeSelect aria-label="Team shown" value={team.id} onChange={(event) => setTeamChoice(event.target.value)}>
                    {activeTeams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </NativeSelect>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <SprintTile sprint={pulse.sprint} href={`${base}/team/${team.id}/cycles`} />
              <Link
                href={`${base}/team/${team.id}/issues${pulse.overdue ? "?due=overdue" : ""}`}
                className={cn("rounded-panel p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40", pulse.overdue ? "bg-attention text-attention-foreground" : "bg-muted")}
              >
                <span className="block text-sm font-medium">{pulse.overdue ? "Overdue" : "Open tasks"}</span>
                <span className="mt-1 block text-3xl font-bold tracking-tight tabular-nums">{pulse.overdue || pulse.open}</span>
                <span className="mt-2 block text-xs">{pulse.overdue ? `of ${plural(pulse.open, "open task")}` : "None are overdue"}</span>
              </Link>
            </div>

            <div className="surface-panel mt-2.5 p-5">
              <h3 className="font-semibold">Where work sits</h3>
              <ul className="mt-4 space-y-3.5">
                {pulse.columns.map(({ status, count }) => (
                  <li key={status.id}>
                    <div className="flex justify-between gap-3 text-sm"><span className="truncate">{status.name}</span><span className="font-semibold tabular-nums">{count}</span></div>
                    <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn("progress-fill h-full rounded-full", pulse.busiest?.status.id === status.id ? "bg-attention-strong" : "bg-primary")}
                        style={{ width: `${pulse.open ? (count / pulse.open) * 100 : 0}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              {(pulse.busiest || pulse.unassigned > 0) && (
                <div className="mt-5 rounded-2xl bg-muted px-4 py-3 text-sm">
                  {pulse.busiest && <p>Most started work sits in <span className="font-semibold">{pulse.busiest.status.name}</span>: {plural(pulse.busiest.count, "task")}.</p>}
                  {pulse.unassigned > 0 && <p className={cn(pulse.busiest && "mt-1", "text-muted-foreground")}>{plural(pulse.unassigned, "open task")} {pulse.unassigned === 1 ? "has" : "have"} no owner.</p>}
                </div>
              )}
              <Button asChild variant="outline" size="sm" className="mt-4"><Link href={`${base}/team/${team.id}/board`}>Open board</Link></Button>
            </div>
          </section>
        )}

        <div className="grid min-w-0 gap-4 lg:col-span-2 lg:grid-cols-2 2xl:col-span-1 2xl:grid-cols-1 2xl:pt-12">
          <section aria-labelledby="my-week" className="surface-panel p-5">
            <h2 id="my-week" className="font-semibold">Your week</h2>
            <p className="text-sm text-muted-foreground">Open tasks due each day</p>
            <ol className="mt-4 grid grid-cols-7 gap-1 text-center">
              {day.week.map((entry) => {
                const date = new Date(`${entry.day}T00:00:00`);
                const isToday = entry.day === today;
                return (
                  <li key={entry.day} className="relative" aria-current={isToday ? "date" : undefined}>
                    <span className="sr-only">{date.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}: {plural(entry.due, "task")} due</span>
                    <span
                      aria-hidden
                      className={cn(
                        "mx-auto grid aspect-square w-full max-w-10 place-items-center rounded-lg text-sm font-semibold tabular-nums",
                        entry.due ? (entry.day < today ? "bg-attention text-attention-foreground" : "bg-highlight text-highlight-foreground") : "bg-muted text-muted-foreground",
                        isToday && "ring-2 ring-foreground",
                      )}
                    >
                      {entry.due || ""}
                    </span>
                    <span aria-hidden className={cn("mt-1.5 block text-xs text-muted-foreground", isToday && "font-bold text-foreground")}>{date.toLocaleDateString("en", { weekday: "narrow" })}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          {team && (
            <section aria-labelledby="team-load" className="surface-panel p-5">
              <h2 id="team-load" className="font-semibold">Who has what</h2>
              <p className="text-sm text-muted-foreground">Open tasks per person in {team.name}</p>
              {pulse.load.length ? (
                <ul className="mt-3 divide-y divide-border">
                  {pulse.load.slice(0, 6).map(({ user, count }) => (
                    <li key={user.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <UserAvatar user={user} size="md" />
                      <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
                      <span className="font-semibold tabular-nums">{count}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-4 text-sm">No open task has an owner yet.</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function summary(needs: Need[], open: number) {
  if (!open) return "You have no open tasks right now.";
  if (!needs.length) return `Nothing urgent. You have ${plural(open, "open task")}.`;
  const overdue = needs.filter((need) => need.overdue).length;
  const lead = needs.length === 1 ? "1 task needs you" : `${needs.length} tasks need you`;
  return overdue ? `${lead}, ${overdue === needs.length ? (overdue === 1 ? "and it is" : "all") : overdue} overdue.` : `${lead}. Nothing is overdue.`;
}

function NeedCard({ need }: { need: Need }) {
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);
  const moveIssue = useWorkspaceStore((state) => state.moveIssue);
  const { issue, next, overdue, reason } = need;
  const Icon = issue.dueDate ? CalendarDays : Flag;

  return (
    <li className="flex gap-3.5 rounded-panel bg-muted p-4">
      <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-lg", overdue ? "bg-attention text-attention-foreground" : "bg-accent text-accent-foreground")}><Icon className="size-4" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 leading-5 font-semibold">{issue.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className={cn(overdue && "font-medium text-attention-foreground")}>{reason}</span> · <span className="font-mono text-xs">{issue.identifier}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" aria-haspopup="dialog" aria-label={`Open ${issue.title}`} onClick={() => selectIssue(issue.id)}>Open</Button>
          {next && <Button size="sm" variant="outline" className="border-transparent" aria-label={`Move ${issue.title} to ${next.name}`} onClick={() => moveIssue(issue.id, next.id)}>Move to {next.name}</Button>}
        </div>
      </div>
    </li>
  );
}

function SprintTile({ href, sprint }: { href: string; sprint: ReturnType<typeof buildTeamPulse>["sprint"] }) {
  const progress = sprint?.total ? Math.round((sprint.done / sprint.total) * 100) : 0;
  return (
    <Link href={href} className={cn("min-w-0 rounded-panel p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40", sprint ? "bg-highlight text-highlight-foreground" : "bg-muted")}>
      <span className="block truncate text-sm font-medium">{sprint?.cycle.name ?? "Sprint"}</span>
      {sprint ? (
        <>
          <span className="mt-1 block text-3xl font-bold tracking-tight tabular-nums">{sprint.done}<span className="text-base font-semibold"> of {sprint.total}</span></span>
          <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-black/12"><span className="progress-fill block h-full rounded-full bg-highlight-foreground" style={{ width: `${progress}%` }} /></span>
          <span className="mt-2 block text-xs">Done · {sprint.daysLeft === 0 ? "ends today" : `${plural(sprint.daysLeft, "day")} left`}</span>
        </>
      ) : <span className="mt-2 block text-sm text-muted-foreground">No sprint is running. Plan one.</span>}
    </Link>
  );
}
