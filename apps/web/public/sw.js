// KanbanKita service worker. It exists so browsers treat the site as an installable app and so a
// launch without a connection shows an offline notice instead of the browser's error page.
// Pages are never cached: workspace data is private and must always come from the server.
const OFFLINE_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KanbanKita – Offline</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#214c3b;color:#e1edb5;font-family:system-ui,sans-serif;text-align:center;padding:24px}button{margin-top:16px;padding:10px 18px;border-radius:8px;border:0;background:#e1edb5;color:#214c3b;font-weight:600}</style></head>
<body><main><h1>Anda sedang offline</h1><p>KanbanKita membutuhkan koneksi internet. Periksa koneksi lalu coba lagi.</p><button onclick="location.reload()">Coba lagi</button></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } })),
  );
});

// Web Push: the server sends { title, body, url, tag }. A same-tag notification replaces the earlier one.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(
    self.registration.showNotification(data.title || "KanbanKita", {
      body: data.body || "",
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      await client.focus();
      if ("navigate" in client) await client.navigate(target);
      return;
    }
    await self.clients.openWindow(target);
  })());
});
