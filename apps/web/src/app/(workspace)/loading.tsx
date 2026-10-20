import { PageSkeleton } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown while the workspace layout loads its data on the server. */
export default function WorkspaceLoading() {
  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground" aria-busy="true">
      <div className="hidden w-[264px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-16 items-center gap-3 px-4">
          <Skeleton className="size-9 rounded-lg" />
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="space-y-2 px-3 pt-2">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <Skeleton key={item} className="h-10 rounded-lg" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="ml-auto h-10 w-28 rounded-lg" />
        </div>
        <div className="min-h-0 flex-1">
          <PageSkeleton variant="list" />
        </div>
      </div>
      <span className="sr-only">Loading workspace…</span>
    </div>
  );
}
