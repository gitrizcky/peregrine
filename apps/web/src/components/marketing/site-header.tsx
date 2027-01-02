"use client";

import { useEffect, useRef, useState } from "react";

/** Public header. It stays in view while scrolling, and lifts onto its own white bar once the page moves under it. */
export function SiteHeader({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [floating, setFloating] = useState(false);
  useEffect(() => {
    const update = () => {
      const header = ref.current;
      // The pinned position comes from the stylesheet: on phones only the menu row stays.
      if (header) setFloating(window.scrollY > 4 && header.getBoundingClientRect().top <= parseFloat(getComputedStyle(header).top) + 1);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  return <header ref={ref} className="mk-header mk-header-sticky" data-floating={floating || undefined}>{children}</header>;
}
