"use client";

import { AlertCircle, ChevronsUp, Circle, Equal, Minus, SignalHigh } from "lucide-react";
import type { IssuePriority, WorkflowStatus } from "@peregrine/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function StatusChip({ status }: { status: WorkflowStatus }) {
  return (
    <Badge variant="outline" className="gap-1.5 rounded-md border-border/70 bg-background/45 font-normal">
      <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
      {status.name}
    </Badge>
  );
}

export function PriorityIcon({ priority }: { priority: IssuePriority }) {
  const className = cn(
    "size-4",
    priority === "Urgent" && "text-red-400",
    priority === "High" && "text-orange-300",
    priority === "Medium" && "text-yellow-300",
    priority === "Low" && "text-sky-300",
    priority === "No Priority" && "text-muted-foreground",
  );

  if (priority === "Urgent") return <AlertCircle className={className} />;
  if (priority === "High") return <ChevronsUp className={className} />;
  if (priority === "Medium") return <SignalHigh className={className} />;
  if (priority === "Low") return <Minus className={className} />;
  if (priority === "No Priority") return <Circle className={className} />;

  return <Equal className={className} />;
}
