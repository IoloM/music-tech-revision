/* Loads the app's plain scripts into Node with a stand-in page, so the logic can be tested without a browser. */
import vm from "node:vm"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const scripts = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
export function boot(saved, hash = "#/") {
  const el = () => new Proxy(function () { }, { get: (t, k) => k in t ? t[k] : k === "classList" ? { add() { }, remove() { }, toggle() { } } : k === "dataset" ? (t.dataset = {}) : k === "style" ? (t.style = {}) : k === Symbol.toPrimitive ? () => "" : k === "innerHTML" || k === "textContent" ? "" : () => null, set: (t, k, v) => { t[k] = v; return true; } });
  const store = new Map(saved ? [["mt9.v1", JSON.stringify(saved)]] : []), main = el(), els = {};
  const g = { console, URL, Blob, TextDecoder, structuredClone, Date, Math, JSON, setTimeout: () => 0, clearTimeout() { }, setInterval: () => 0, clearInterval() { }, confirm: () => true, scrollTo() { }, scrollY: 0, innerWidth: 1200, devicePixelRatio: 1, performance,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    location: { hash, hostname: "test", protocol: "file:" }, navigator: {}, indexedDB: { open: () => ({}) }, addEventListener() { }, matchMedia: () => ({ matches: false, addEventListener() { } }),
    document: { hidden: false, baseURI: "http://test/", addEventListener() { }, querySelector: s => s === "#main" ? main : (els[s] ||= el()), querySelectorAll: () => [], createElement: el, body: el() } };
  g.window = g.globalThis = g; const ctx = vm.createContext(g);
  for (const s of scripts) vm.runInContext(fs.readFileSync(path.join(root, s), "utf8"), ctx, { filename: s });
  return { run: code => vm.runInContext(code, ctx), html: () => main.innerHTML, store, root };
}
