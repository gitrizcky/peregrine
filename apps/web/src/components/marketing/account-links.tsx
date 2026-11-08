"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Session = { name: string; href: string };

/**
 * Header account area for the static marketing pages. Renders the sign-in buttons on the server (and without
 * JavaScript), then swaps in the signed-in person's name and a link to their workspace.
 */
export function AccountLinks() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/session", { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { name: string | null; href?: string } | null) => { if (body?.name && body.href) setSession({ name: body.name, href: body.href }); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!session) return <div className="mk-auth"><Link className="mk-button secondary" href="/login">Masuk</Link><Link className="mk-button" href="/register">Buat akun <span aria-hidden>↗</span></Link></div>;
  return <div className="mk-auth">
    <span className="mk-account" title={session.name}><span className="mk-account-initial" aria-hidden>{session.name.trim().charAt(0).toUpperCase()}</span><span className="mk-account-name">{session.name}</span></span>
    <Link className="mk-button" href={session.href}>Buka workspace <span aria-hidden>→</span></Link>
  </div>;
}
