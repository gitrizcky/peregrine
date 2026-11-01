import { Bug, CheckSquare, GitBranch, Layers, BookOpen } from "lucide-react";
import { workTypeLabels, type WorkType } from "@peregrine/types";
const icons = {
  epic: Layers,
  story: BookOpen,
  task: CheckSquare,
  bug: Bug,
  subtask: GitBranch,
};
export function WorkTypeBadge({ type }: { type?: WorkType | null }) {
  if (!type) return null;
  const Icon = icons[type];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
      title={workTypeLabels[type]}
    >
      <Icon className="size-3.5" aria-hidden />
      <span>{workTypeLabels[type]}</span>
    </span>
  );
}
