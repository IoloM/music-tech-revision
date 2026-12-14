// Serves the Music Tech revision app on http://localhost:5830 (this Mac only).
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = dirname(fileURLToPath(import.meta.url)), PORT = 5830;
// Past paper packs sit next to the app, outside the public repo. The app loads them by itself on this Mac.
const PACKS = join(ROOT, "..", "music-tech-past-papers", "App packs");
async function packs() { const out = []; for (const n of await readdir(PACKS).catch(() => [])) if (/\.zip$/i.test(n) && !n.startsWith(".")) { const s = await stat(join(PACKS, n)); out.push({ name: n, size: s.size, v: `${s.size}-${Math.round(s.mtimeMs)}` }); } return out.sort((a, b) => b.name.localeCompare(a.name)); }
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json" };
createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/packs/index.json") { console.log(new Date().toLocaleTimeString(), "list"); res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(JSON.stringify(await packs())); }
    if (p.startsWith("/packs/")) { const k = (await packs()).find(x => "/packs/" + x.name === p); if (!k) throw 0; console.log(new Date().toLocaleTimeString(), "pack", k.name, /Chrome/.test(req.headers["user-agent"]) ? "Chrome" : "Safari or other"); res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": k.size, "Cache-Control": "no-store" }); return void createReadStream(join(PACKS, k.name)).on("error", () => res.destroy()).pipe(res); }
    const file = normalize(join(ROOT, p.endsWith("/") ? p + "index.html" : p));
    if (!file.startsWith(ROOT + sep)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" }); res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
}).listen(PORT, "127.0.0.1", () => console.log(`Music Tech revision: http://localhost:${PORT}`));
