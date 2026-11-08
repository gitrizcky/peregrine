"use client";

import { Download, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

/** Set once the prompt has been answered on this device, so it only appears on the first sign-in here. */
const promptedKey = "kanbankita-install-prompted";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Chrome can fire beforeinstallprompt before React mounts this component, so catch it as soon as the module loads.
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();
function subscribePrompt(listener: () => void) {
  promptListeners.add(listener);
  return () => { promptListeners.delete(listener); };
}
const noSubscribe = () => () => {};
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    promptListeners.forEach((listener) => listener());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    try { localStorage.setItem(promptedKey, "installed"); } catch {}
    promptListeners.forEach((listener) => listener());
  });
}

type Platform = "ios" | "android" | "other";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support tells them apart.
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function hasBeenPrompted() {
  // Storage that cannot be read (private mode, blocked) counts as prompted so the card never nags.
  try { return localStorage.getItem(promptedKey) !== null; } catch { return true; }
}

function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Offers to install KanbanKita on Android and iOS the first time someone signs in on that device.
 * Android gets the browser's native install dialog; iOS Safari has none, so it shows the Share → Add to Home Screen steps.
 */
export function InstallAppPrompt({ enabled }: { enabled: boolean }) {
  const platform = useSyncExternalStore(noSubscribe, detectPlatform, () => "other" as Platform);
  const alreadyHandled = useSyncExternalStore(noSubscribe, () => isInstalled() || hasBeenPrompted(), () => true);
  const nativeAvailable = useSyncExternalStore(subscribePrompt, () => deferredPrompt !== null, () => false);
  const [closed, setClosed] = useState(false);
  const [fallbackDue, setFallbackDue] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);

  // Browsers without beforeinstallprompt (Firefox, some WebViews) still install from their menu; show those steps after a short wait.
  useEffect(() => {
    if (!enabled || platform !== "android") return;
    const timer = window.setTimeout(() => setFallbackDue(true), 4000);
    return () => window.clearTimeout(timer);
  }, [enabled, platform]);

  const mode =
    !enabled || closed || alreadyHandled ? "hidden"
    : platform === "ios" ? "ios"
    : nativeAvailable ? "native"
    : platform === "android" && fallbackDue ? "android-manual"
    : "hidden";

  function remember(value: "installed" | "dismissed") {
    try { localStorage.setItem(promptedKey, value); } catch {}
    setClosed(true);
  }

  const close = () => remember("dismissed");

  async function install() {
    const event = deferredPrompt;
    if (!event) return close();
    deferredPrompt = null;
    await event.prompt();
    const { outcome } = await event.userChoice;
    remember(outcome === "accepted" ? "installed" : "dismissed");
  }

  if (mode === "hidden") return null;

  return (
    <section
      role="dialog"
      aria-labelledby="install-app-title"
      aria-describedby="install-app-body"
      className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[95] mx-auto max-w-md rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl animate-in fade-in slide-in-from-top-4 md:inset-x-auto md:right-4 md:top-auto md:bottom-4"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 48px app icon needs no optimisation */}
        <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h2 id="install-app-title" className="text-base font-semibold">Install KanbanKita</h2>
          <p id="install-app-body" className="mt-1 text-sm text-muted-foreground">
            Add KanbanKita to your home screen to open your board in one tap, full screen, like any other app.
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close} className="-mr-2 -mt-2">
          <X />
        </Button>
      </div>

      {mode === "ios" && (
        <ol className="mt-3 space-y-2 rounded-xl bg-muted/60 p-3 text-sm">
          <li className="flex items-center gap-2">
            <span className="font-medium">1.</span> Tap <Share className="size-4 text-primary" aria-label="Share" /> <strong>Share</strong> in the browser bar
          </li>
          <li className="flex items-center gap-2">
            <span className="font-medium">2.</span> Choose <SquarePlus className="size-4 text-primary" aria-hidden /> <strong>Add to Home Screen</strong>
          </li>
          <li className="flex items-center gap-2">
            <span className="font-medium">3.</span> Tap <strong>Add</strong>
          </li>
        </ol>
      )}

      {mode === "android-manual" && (
        <ol className="mt-3 space-y-2 rounded-xl bg-muted/60 p-3 text-sm">
          <li className="flex items-center gap-2">
            <span className="font-medium">1.</span> Open the browser menu <EllipsisVertical className="size-4 text-primary" aria-label="menu" />
          </li>
          <li className="flex items-center gap-2">
            <span className="font-medium">2.</span> Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>
          </li>
        </ol>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={close}>
          {mode === "native" ? "Not now" : "Got it"}
        </Button>
        {mode === "native" && (
          <Button size="sm" onClick={install}>
            <Download /> Install
          </Button>
        )}
      </div>
    </section>
  );
}
