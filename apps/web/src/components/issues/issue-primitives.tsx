"use client";

import { AlertCircle, ChevronsUp, Circle, Equal, Minus, SignalHigh } from "lucide-react";
import type { IssuePriority, WorkflowStatus } from "@peregrine/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function StatusChip({ status }: { status: WorkflowStatus }) {
  return (
    <Badge variant="outline" className="h-6 gap-1.5 rounded-full border-transparent bg-muted px-2.5 font-medium text-foreground">
      <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
      {status.name}
    </Badge>
  );
}

export function PriorityIcon({ priority, className: extraClassName }: { priority: IssuePriority; className?: string }) {
  const className = cn(
    "size-4 shrink-0",
    priority === "Urgent" && "text-priority-urgent",
    priority === "High" && "text-priority-high",
    priority === "Medium" && "text-priority-medium",
    priority === "Low" && "text-priority-low",
    priority === "No Priority" && "text-muted-foreground",
    extraClassName,
  );

  const label = `${priority} priority`;
  if (priority === "Urgent") return <AlertCircle className={className} aria-label={label} role="img" />;
  if (priority === "High") return <ChevronsUp className={className} aria-label={label} role="img" />;
  if (priority === "Medium") return <SignalHigh className={className} aria-label={label} role="img" />;
  if (priority === "Low") return <Minus className={className} aria-label={label} role="img" />;
  if (priority === "No Priority") return <Circle className={cn(className, "opacity-60")} aria-label={label} role="img" />;

  return <Equal className={className} aria-label={label} role="img" />;
}
