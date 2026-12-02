// Keeps the game's big files (3D models and the three.js library) on this device after the first
// visit, so the game opens instantly next time. Change VERSION when a model file changes.
const VERSION = "dustbound-v2";
const BIG = (url) => /\/assets\/models\/.+\.glb$/.test(url.pathname) || url.hostname === "cdn.jsdelivr.net";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !BIG(url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(e.request.url);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && res.type !== "opaque") cache.put(e.request.url, res.clone()).catch(() => {});
    return res;
  })());
});
