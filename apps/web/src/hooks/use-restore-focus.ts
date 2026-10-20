import { useRef } from "react";

/**
 * Radix dialogs return focus to their `DialogTrigger`. Dialogs opened from store state (task details,
 * command search) have no trigger, so remember whatever had focus when they opened and return there.
 */
export function useRestoreFocus() {
  const returnTo = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus: () => {
      const active = document.activeElement;
      returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
    },
    onCloseAutoFocus: (event: Event) => {
      const target = returnTo.current;
      returnTo.current = null;
      if (target?.isConnected) {
        event.preventDefault();
        target.focus();
      }
    },
  };
}
