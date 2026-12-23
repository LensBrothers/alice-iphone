"use strict";
/* Garde l'app et le moteur sur le téléphone pour jouer sans Internet. */
const V = "alice-6", FICHIERS = ["./", "index.html", "style.css", "sync.js", "retouches.js", "gpu.js", "app.js", "icone.png", "manifest.webmanifest", "moteur/jszip.min.js", "moteur/browserfs.min.js", "moteur/boxedwine-shell.js", "moteur/boxedwine.js", "moteur/boxedwine.wasm", "moteur/boxedwine.zip", "moteur/alice.dll", "moteur/d3d8.dll"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const moteur = u.pathname.includes("/moteur/");
  e.respondWith(caches.open(V).then(async c => {
    const g = await c.match(e.request, { ignoreSearch: true });
    if (moteur && g) return g;
    try { const r = await fetch(e.request, { cache: "no-cache" }); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { if (g) return g; throw x; }
  }));
});
