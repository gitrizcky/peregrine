import type { ComponentType, ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Page title row rendered beneath the global topbar: 30px title, optional count, page actions. */
export function PageHeader({
  title,
  count,
  description,
  actions,
  className,
}: {
  title: string;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-5 pb-4 sm:px-6 sm:pt-6", className)}>
      <div className="min-w-0 flex-1">
        <h1 id="page-title" className="flex items-center gap-3 text-[26px] leading-8 font-bold tracking-[-0.03em] sm:text-3xl sm:leading-9">
          <span className="truncate">{title}</span>
          {count !== undefined && (
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tracking-normal tabular-nums text-muted-foreground">
              {count}
            </span>
          )}
        </h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Page-specific controls that sit directly under the PageHeader. */
export function PageToolbar({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex flex-wrap items-center gap-2 px-4 pb-4 sm:px-6", className)} {...props} />;
}

export function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("surface-panel", className)} {...props} />;
}

export function PanelHeader({
  title,
  description,
  actions,
  icon: Icon,
  className,
  id,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  className?: string;
  id?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3 border-b border-border px-4 py-4 sm:px-5", className)}>
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Icon className="size-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-base leading-6 font-semibold tracking-tight">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {Icon && (
        <span className="mb-4 grid size-12 place-items-center rounded-xl border border-border bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </span>
      )}
      <p className="text-base font-semibold tracking-tight">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Loading placeholder shaped like the page it stands in for. */
export function PageSkeleton({ variant = "list" }: { variant?: "list" | "board" | "cards" | "settings" }) {
  return (
    <div className="flex h-full min-h-0 flex-col" aria-busy="true" aria-label="Loading">
      <div className="px-4 pt-5 pb-4 sm:px-6 sm:pt-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </div>
      <div className="min-h-0 flex-1 px-4 pb-6 sm:px-6">
        {variant === "board" ? (
          <div className="flex gap-4 overflow-hidden">
            {[0, 1, 2].map((column) => (
              <div key={column} className="w-[82vw] shrink-0 space-y-3 sm:w-[300px]">
                <Skeleton className="h-6 w-32" />
                {[0, 1, 2].map((card) => (
                  <Skeleton key={card} className="h-24 rounded-2xl" />
                ))}
              </div>
            ))}
          </div>
        ) : variant === "cards" ? (
          <div className="grid gap-4 min-[1280px]:grid-cols-2">
            {[0, 1, 2, 3].map((card) => (
              <Skeleton key={card} className="h-56 rounded-panel" />
            ))}
          </div>
        ) : variant === "settings" ? (
          <div className="space-y-4">
            {[0, 1, 2].map((section) => (
              <Skeleton key={section} className="h-40 rounded-panel" />
            ))}
          </div>
        ) : (
          <div className="surface-panel overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex h-[52px] items-center gap-3 border-b border-border px-4 last:border-b-0">
                <Skeleton className="size-4 rounded" />
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="size-6 rounded-full" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
