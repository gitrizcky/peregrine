import { cn } from "@/lib/utils";

/** Native `<select>` styled to match Input; keeps platform pickers on touch devices. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "native-select h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground outline-none transition-colors duration-150 hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-50 md:h-10 md:text-sm",
        className,
      )}
      {...props}
    />
  );
}
