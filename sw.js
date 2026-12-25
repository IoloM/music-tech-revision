/* Network first, so updates show up straight away; saved copy when offline. */
const CACHE = "mt9-v24";
const FILES = ["./", "index.html", "style.css", "diagrams.js", "content.js", "questions.js", "exams.js", "grades.js", "papers.js", "ears.js", "review.js", "essays.js", "drills.js", "logic.js", "app.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs", "vendor/fonts/LiberationSans-Regular.ttf", "vendor/fonts/LiberationSans-Bold.ttf", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("mt9-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin || /\/packs\//.test(e.request.url)) return;
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request, { cache: "no-cache" }).then(r => {      // always checks for a newer file, so old and new ones never mix
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  });
  /* very slow connection: after 2.5 seconds use the saved copy, if there is one */
  const slow = new Promise(ok => setTimeout(ok, 2500)).then(saved).then(r => r || net);
  e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r || caches.match("index.html"))));
});
