// Service Worker der VIP-App: zeigt Push-Nachrichten zu neuen Aufträgen, auch wenn die App geschlossen oder das Handy gesperrt ist.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "VIP-Service", body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || "Neuer VIP-Auftrag", {
      body: d.body || "",
      tag: d.tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200, 100, 200],
      icon: "/vip-icon-192.png",
      badge: "/vip-badge.png",
      data: { url: d.url || "/vip" },
    });
    // Offene App sofort neu laden lassen
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    list.forEach((c) => c.postMessage({ type: "vip-push" }));
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/vip", self.location.origin).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if (new URL(c.url).pathname.startsWith("/vip")) { await c.focus(); if (c.url !== url) c.navigate(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});
