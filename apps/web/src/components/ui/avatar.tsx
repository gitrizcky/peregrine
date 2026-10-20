import type { User } from "@peregrine/types";
import { userInitials } from "@/lib/domain";
import { cn } from "@/lib/utils";

// Mid-lightness hues that stay legible as tints on both the light and graphite surfaces.
const hues = [
  "oklch(0.7 0.13 163)",
  "oklch(0.68 0.12 245)",
  "oklch(0.76 0.13 75)",
  "oklch(0.68 0.13 305)",
  "oklch(0.7 0.14 25)",
  "oklch(0.72 0.11 200)",
];

const sizes = {
  xs: "size-5 text-[9px]",
  sm: "size-6 text-[10px]",
  md: "size-8 text-xs",
  lg: "size-10 text-sm",
};

function hueFor(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return hues[Math.abs(hash) % hues.length];
}

/** Initials avatar. Decorative by default; pass `label` when no visible name sits next to it. */
export function UserAvatar({
  user,
  size = "sm",
  label,
  className,
}: {
  user?: User | null;
  size?: keyof typeof sizes;
  label?: string;
  className?: string;
}) {
  const hue = user ? hueFor(user.id) : null;

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold uppercase tracking-tight ring-1 ring-inset ring-foreground/10",
        !hue && "bg-muted text-muted-foreground",
        sizes[size],
        className,
      )}
      style={hue ? { backgroundColor: `color-mix(in oklch, ${hue} 32%, var(--card))`, color: "var(--foreground)" } : undefined}
    >
      {user ? userInitials(user) : "–"}
    </span>
  );
}
