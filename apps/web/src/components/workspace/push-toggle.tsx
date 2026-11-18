"use client";

import { BellRing, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { removePushSubscriptionAction, savePushSubscriptionAction } from "@/actions/notification-actions";
import { Button } from "@/components/ui/button";

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function keyToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

type State = "unsupported" | "needs-install" | "blocked" | "off" | "on" | "busy";

async function currentState(): Promise<State> {
  if (!publicKey || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    // iOS only exposes Web Push to a PWA that is on the home screen.
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    return ios && !standalone ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.ready;
  return (await registration.pushManager.getSubscription()) && Notification.permission === "granted" ? "on" : "off";
}

/** Opt-in switch for push notifications on this device. Permission is only requested from the click. */
export function PushToggle() {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    let active = true;
    currentState().then((next) => active && setState(next)).catch(() => active && setState("unsupported"));
    return () => { active = false; };
  }, []);

  if (!state || state === "unsupported") return null;

  async function enable() {
    setState("busy");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState(Notification.permission === "denied" ? "blocked" : "off");
      const registration = await navigator.serviceWorker.ready;
      const subscription = (await registration.pushManager.getSubscription())
        ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey!) }));
      await savePushSubscriptionAction(subscription.toJSON(), navigator.userAgent);
      setState("on");
    } catch {
      setState("off");
    }
  }

  async function disable() {
    setState("busy");
    try {
      const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (subscription) {
        await removePushSubscriptionAction(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setState("off");
    } catch {
      setState("on");
    }
  }

  return (
    <div className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
      {state === "needs-install" && <p>To get push notifications on iPhone, add KanbanKita to your Home Screen first.</p>}
      {state === "blocked" && <p>Notifications are blocked for this site. Allow them in your browser settings to turn push on.</p>}
      {(state === "off" || state === "busy") && (
        <div className="flex items-center gap-2">
          <span className="flex-1">Get notified on this device even when KanbanKita is closed.</span>
          <Button size="sm" variant="outline" disabled={state === "busy"} onClick={enable}><BellRing /> Turn on</Button>
        </div>
      )}
      {state === "on" && (
        <div className="flex items-center gap-2">
          <span className="flex-1">Push notifications are on for this device.</span>
          <Button size="sm" variant="ghost" onClick={disable}><BellOff /> Turn off</Button>
        </div>
      )}
    </div>
  );
}
