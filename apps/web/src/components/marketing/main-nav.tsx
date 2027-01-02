"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [["/fitur", "Fitur"], ["/harga", "Harga"], ["/panduan", "Panduan"], ["/template", "Template"]] as const;

/** Public header navigation. One capsule, like the List/Board/Sprints switch in the workspace: the section being read is the white pill. */
export function MainNav() {
  const path = usePathname();
  return <nav aria-label="Navigasi utama">
    {items.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : path.startsWith(`${href}/`) ? "true" : undefined}>{label}</Link>)}
  </nav>;
}
