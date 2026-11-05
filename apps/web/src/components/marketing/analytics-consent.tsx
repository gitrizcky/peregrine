"use client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { origin, publicPaths } from "@/lib/marketing/site";
const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const consentKey = "kanbankita-analytics-consent";
declare global { interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; } }
export function hasAnalyticsConsent() {
  try { return localStorage.getItem(consentKey) === "granted"; } catch { return false; }
}
export function trackMilestone(name: "sign_up_completed" | "first_task_created" | "workspace_active", localKey: string) {
  if (!measurementId || !hasAnalyticsConsent() || !window.gtag) return;
  try {
    if (localStorage.getItem(localKey)) return;
    window.gtag("event", name, { page_location: origin + "/app", page_title: "KanbanKita workspace", page_referrer: "", send_to: measurementId });
    localStorage.setItem(localKey, "1");
  } catch { /* Analytics must never interrupt work. */ }
}
function subscribeConsent(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("kanbankita:consent", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("kanbankita:consent", callback); };
}
function readConsent() { try { return localStorage.getItem(consentKey); } catch { return "denied"; } }
export function AnalyticsConsent() {
  const path = usePathname();
  const choice = useSyncExternalStore(subscribeConsent, readConsent, () => null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (measurementId) (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = choice !== "granted";
    if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId) || choice !== "granted") return;
    window.dataLayer ??= [];
    window.gtag ??= function () {
      // gtag's command queue expects an Arguments object.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    const publicPage = publicPaths.includes(path) || /^\/panduan\/[a-z0-9-]+$/.test(path);
    if (!document.getElementById("kanbankita-ga")) {
      window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      window.gtag("js", new Date());
      window.gtag("config", measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: origin + (publicPage ? path : "/app"), page_title: "KanbanKita", page_referrer: "", cookie_domain: "kanbankita.my.id" });
      const script = document.createElement("script"); script.id = "kanbankita-ga"; script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`; document.head.appendChild(script);
    }
    if (publicPage) {
      let referrer = "";
      try { const ref = new URL(document.referrer); if (ref.hostname !== location.hostname) referrer = ref.origin + "/"; } catch {}
      window.gtag("event", "page_view", { page_location: origin + path, page_title: document.title, page_referrer: referrer });
    }
    window.dispatchEvent(new Event("kanbankita:analytics-ready"));
  }, [choice, path]);
  if (!measurementId) return null;
  function choose(value: string) {
    try { localStorage.setItem(consentKey, value); } catch {}
    document.cookie = `kanbankita_analytics=${value}; Path=/; SameSite=Lax; Max-Age=15552000${location.protocol === "https:" ? "; Secure" : ""}`;
    if (value === "denied" && window.gtag) {
      window.gtag("consent", "update", { analytics_storage: "denied" });
      for (const cookie of document.cookie.split(";")) {
        const name = cookie.trim().split("=")[0];
        if (name === "_ga" || name.startsWith("_ga_")) {
          for (const domain of ["", `; Domain=${location.hostname}`, "; Domain=.kanbankita.my.id"]) document.cookie = `${name}=; Max-Age=0; Path=/${domain}`;
        }
      }
      location.reload();
    }
    window.dispatchEvent(new Event("kanbankita:consent")); setShow(false);
  }
  return <><button className="consent-settings" onClick={() => setShow(true)}>Analytics / Analitik</button>{(show || !choice) && <section lang="id" className="consent-panel" aria-label="Preferensi analitik"><strong>Bantu kami memahami penggunaan KanbanKita</strong><p>Dengan izin Anda, Google Analytics mengukur kunjungan dan aktivasi akun. Isi tugas dan alamat halaman privat tidak dikirim. <Link href="/privasi">Kebijakan privasi</Link>.</p><button onClick={() => choose("denied")}>Tolak</button><button onClick={() => choose("granted")}>Izinkan analitik</button></section>}</>;
}
