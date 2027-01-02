// Service worker: houdt Aantekeningen offline bruikbaar. Verhoog VERSIE na elke wijziging.
const VERSIE = "aantekeningen-v56";
const BESTANDEN = ["./", "index.html", "style.css", "app.js", "boodschappen.js", "doorzetten.js", "lijsten.js", "templater.js", "vendor/codemirror.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  // cache: "reload" → altijd vers van de server, nooit uit de browsercache
  e.waitUntil(caches.open(VERSIE).then((c) => c.addAll(BESTANDEN.map((u) => new Request(u, { cache: "reload" })))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSIE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Eerst uit de cache (snel en offline), op de achtergrond verversen.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSIE).then(async (c) => {
      const bewaard = await c.match(e.request, { ignoreSearch: true });
      const netwerk = fetch(e.request, { cache: "no-cache" })
        .then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })
        .catch(() => bewaard);
      return bewaard || netwerk;
    })
  );
});
