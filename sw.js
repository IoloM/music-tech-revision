/* Network first, so updates show up straight away; saved copy when offline. */
const CACHE = "mt9-v14";
const FILES = ["./", "index.html", "style.css", "diagrams.js", "content.js", "questions.js", "exams.js", "grades.js", "papers.js", "ears.js", "review.js", "essays.js", "drills.js", "logic.js", "app.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs", "vendor/fonts/LiberationSans-Regular.ttf", "vendor/fonts/LiberationSans-Bold.ttf", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("mt9-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin || /\/packs\//.test(e.request.url)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
