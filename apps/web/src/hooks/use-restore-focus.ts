import { useRef } from "react";

// A dialog opened from another dialog inherits its workspace opener. Weak keys let
// closed portals be collected without losing the handoff during their exit animation.
const dialogOpeners = new WeakMap<HTMLElement, HTMLElement | null>();

/**
 * Radix dialogs return focus to their `DialogTrigger`. Dialogs opened from store state (task details,
 * command search) have no trigger, so remember whatever had focus when they opened and return there.
 */
export function useRestoreFocus() {
  const returnTo = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus: (event: Event) => {
      const active = document.activeElement;
      const parent = active?.closest<HTMLElement>('[role="dialog"]');
      returnTo.current = parent && dialogOpeners.has(parent)
        ? dialogOpeners.get(parent) ?? null
        : active instanceof HTMLElement && active !== document.body ? active : null;
      dialog.current = event.target instanceof HTMLElement ? event.target : null;
      if (dialog.current) dialogOpeners.set(dialog.current, returnTo.current);
    },
    onCloseAutoFocus: (event: Event) => {
      const target = returnTo.current;
      returnTo.current = null;
      const currentDialog = document.activeElement?.closest('[role="dialog"]');
      if (currentDialog && currentDialog !== dialog.current) {
        event.preventDefault();
        return;
      }
      if (target?.isConnected) {
        event.preventDefault();
        target.focus();
      }
    },
  };
}
