// Serves the Music Tech revision app on http://localhost:5830 (this Mac only).
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = dirname(fileURLToPath(import.meta.url)), PORT = +process.env.PORT || 5830;
// Past paper packs sit next to the app, outside the public repo. The app loads them by itself on this Mac.
const PACKS = join(ROOT, "..", "music-tech-past-papers", "App packs");
async function packs() { const out = []; for (const n of await readdir(PACKS).catch(() => [])) if (/\.zip$/i.test(n) && !n.startsWith(".")) { const s = await stat(join(PACKS, n)); out.push({ name: n, size: s.size, v: `${s.size}-${Math.round(s.mtimeMs)}` }); } return out.sort((a, b) => b.name.localeCompare(a.name)); }
/* Copies of the scores, in case the browser clears them. One file per browser per day, newest 21 kept. Only this app's own page can use it. */
const SCORES = process.env.SCORES || join(ROOT, "..", "music-tech-past-papers", "Score backups"), SNAME = /^(Safari|Chrome|Firefox|Browser) \d{4}-\d\d-\d\d\.json$/;
const mine = req => [`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host) && (!req.headers.origin || req.headers.origin === "http://" + req.headers.host) && !/cross-site|same-site/.test(req.headers["sec-fetch-site"] || "");
const scoreFiles = async () => (await readdir(SCORES).catch(() => [])).filter(n => SNAME.test(n)).sort((a, b) => b.slice(-15).localeCompare(a.slice(-15)));
async function scores(req, res, name) {
  if (!mine(req)) { res.writeHead(403); return res.end(); }
  const json = v => { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(v)); };
  if (req.method === "GET") { if (!name) return json(await Promise.all((await scoreFiles()).map(async n => { const d = JSON.parse(await readFile(join(SCORES, n), "utf8")); return { name: n, sessions: (d.hist || []).length + (d.sess ? 1 : 0) }; }))); if (!SNAME.test(name)) throw 0; return json(JSON.parse(await readFile(join(SCORES, name), "utf8"))); }
  if (req.method !== "POST" || !SNAME.test(name) || !/^application\/json/.test(req.headers["content-type"] || "")) throw 0;
  const parts = []; let size = 0; for await (const c of req) { if ((size += c.length) > 8e6) throw 0; parts.push(c); }
  const text = Buffer.concat(parts).toString("utf8"), d = JSON.parse(text); if (d.v !== 1 || !Array.isArray(d.hist)) throw 0;
  await mkdir(SCORES, { recursive: true }); const f = join(SCORES, name); await writeFile(f + ".tmp", text); await rename(f + ".tmp", f);
  const who = name.split(" ")[0]; for (const n of (await scoreFiles()).filter(n => n.startsWith(who + " ")).slice(21)) await unlink(join(SCORES, n));
  json({ ok: true });
}
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json" };
createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/packs/index.json") { console.log(new Date().toLocaleTimeString(), "list"); res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(JSON.stringify(await packs())); }
    if (p === "/scores" || p.startsWith("/scores/")) return await scores(req, res, p.slice(8));
    if (p.startsWith("/packs/")) { const k = (await packs()).find(x => "/packs/" + x.name === p); if (!k) throw 0; console.log(new Date().toLocaleTimeString(), "pack", k.name, /Chrome/.test(req.headers["user-agent"]) ? "Chrome" : "Safari or other"); res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": k.size, "Cache-Control": "no-store" }); return void createReadStream(join(PACKS, k.name)).on("error", () => res.destroy()).pipe(res); }
    const file = normalize(join(ROOT, p.endsWith("/") ? p + "index.html" : p));
    if (!file.startsWith(ROOT + sep)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" }); res.end(body);
  } catch { if (!res.headersSent) res.writeHead(404); res.end("Not found"); }
}).listen(PORT, "127.0.0.1", () => console.log(`Music Tech revision: http://localhost:${PORT}`));
