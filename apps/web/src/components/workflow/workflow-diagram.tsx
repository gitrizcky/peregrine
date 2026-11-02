"use client";

import { Workflow } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/ui/page";
import { useWorkspaceReady } from "@/hooks/use-workspace-ready";
import { layoutWorkflow, nodeHeight, nodeWidth } from "@/lib/workflow/diagram";
import { useWorkspaceStore } from "@/stores/workspace-store";

const categories = { backlog: "Backlog", started: "In progress", completed: "Completed", cancelled: "Cancelled" } as const;

export function WorkflowDiagram({ teamId }: { teamId: string }) {
  const ready = useWorkspaceReady();
  const workspace = useWorkspaceStore((state) => state.workspace);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const issues = useWorkspaceStore((state) => state.issues);
  const teamStatuses = statuses.filter((s) => s.teamId === teamId && s.workflowScope !== "epic");
  if (!ready) return <PageSkeleton variant="board" />;
  const { nodes, edges, width, height } = layoutWorkflow(teamStatuses);
  const counts = new Map<string, number>();
  for (const issue of issues) if (issue.teamId === teamId && issue.workType !== "epic") counts.set(issue.statusId, (counts.get(issue.statusId) ?? 0) + 1);
  const hasCancelled = teamStatuses.some((s) => s.type === "cancelled");

  return (
    <section className="flex h-full min-h-0 flex-col" aria-labelledby="page-title">
      <PageHeader
        title="Workflow"
        description="How tasks flow through this team's statuses. Tasks can also be moved to any status on the board."
        actions={<Button asChild variant="outline"><Link href={`/${workspace.slug}/settings#teams`}>Edit statuses</Link></Button>}
      />
      <div className="workspace-scroll min-h-0 flex-1 overflow-auto px-4 pb-6 sm:px-6">
        {nodes.length === 0 ? (
          <EmptyState className="surface-panel" icon={Workflow} title="No workflow statuses" description="Add statuses to this team to see its workflow." />
        ) : (
          <div className="surface-panel inline-block min-w-full rounded-xl border border-border bg-card p-2">
            <svg width={width} height={height} role="img" aria-label={`Workflow: ${nodes.map((n) => n.name).join(", ")}`}>
              <defs>
                <marker id="wf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 10 5 0 10z" className="fill-muted-foreground" />
                </marker>
              </defs>
              {edges.map((e) => (
                <path key={e.id} d={e.path} fill="none" strokeWidth={1.5} markerEnd="url(#wf-arrow)" className="stroke-muted-foreground" />
              ))}
              {nodes.map((n) => (
                <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
                  <title>{`${n.name} (${categories[n.type]}): ${counts.get(n.id) ?? 0} tasks`}</title>
                  <rect width={nodeWidth} height={nodeHeight} rx={6} fill={n.color} />
                  <text x={12} y={nodeHeight / 2} dominantBaseline="central" fontSize={12} fontWeight={700} fill="#111" className="uppercase">
                    {n.name.length > 20 ? `${n.name.slice(0, 19)}…` : n.name}
                  </text>
                  <text x={nodeWidth - 12} y={nodeHeight / 2} dominantBaseline="central" textAnchor="end" fontSize={12} fill="#111" opacity={0.7}>
                    {counts.get(n.id) ?? 0}
                  </text>
                </g>
              ))}
            </svg>
            <p className="px-4 pb-3 text-xs text-muted-foreground">
              Numbers show open and closed tasks per status.{hasCancelled && " Any status can be moved to Cancelled."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
