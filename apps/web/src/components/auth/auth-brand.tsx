import Link from "next/link";
import { BrandMark } from "@/components/marketing/brand-mark";

/** Logo lockup for the account pages; leads back to the public home page. */
export function AuthBrand() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg text-[17px] font-bold tracking-[-0.03em] outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
      <span className="grid size-9 place-items-center rounded-lg bg-foreground text-highlight dark:bg-highlight dark:text-highlight-foreground">
        <BrandMark />
      </span>
      KanbanKita
    </Link>
  );
}
