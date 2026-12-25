/* Browser check, run in a tab that has no real scores in it:  await import("/tests/crawl.js"); await crawl()
   Answers every question right and then wrong, opens every page, and lists anything that looks broken. */
globalThis.crawl = async (part = "all") => {      // part: right, wrong, pages or all, so they can run side by side
  if (hasWork(S.sess) || S.hist.length) return "This tab has saved work. Not touching it.";
  const bad = [], errs = [], ch = new MessageChannel(), wait = ms => new Promise(r => { const t = performance.now(); ch.port1.onmessage = () => performance.now() - t >= ms ? r() : ch.port2.postMessage(0); ch.port2.postMessage(0); })      /* not setTimeout: Safari runs it once a second in a hidden window */, look = w => { const h = $("#main").innerHTML, t = $("#main").innerText; if (/undefined|NaN|\[object|null/.test(t)) bad.push(w + ": " + (t.match(/.{0,40}(undefined|NaN|\[object|null).{0,40}/) || [""])[0]); if (document.documentElement.scrollWidth > innerWidth + 1) bad.push(w + ": too wide " + document.documentElement.scrollWidth); if (h.length < 80) bad.push(w + ": empty"); $$("#main button,#main a,#main input,#main select,#main textarea").forEach(b => { if (!(b.textContent || b.getAttribute("aria-label") || b.closest("label") || b.title || "").toString().trim() && !(b.id && $(`label[for="${b.id}"]`))) bad.push(w + ": no name " + b.outerHTML.slice(0, 90)); }); };
  addEventListener("error", e => errs.push(e.message)); addEventListener("unhandledrejection", e => errs.push(String(e.reason)));
  const all = Object.values(QBY); let full = 0;
  for (const right of { right: [true], wrong: [false], pages: [], all: [true, false] }[part]) {
    Z = { title: "t", items: all.map(prep), i: 0, res: [], back: "" }; if (location.hash !== "#/quiz") { location.hash = "#/quiz"; await wait(150); } else render(false);
    for (const q of all) {
      const it = Z.items[Z.i]; look(q.id);
      if (q.o) $$(".opt")[it.opts.findIndex(o => (o === q.o[0]) === right)].click();
      else if (q.k === "gap") { $$("[data-gap]").forEach((x, i) => { x.value = right ? blanks(q)[i].split("|")[0] : "zzz"; }); $("[data-act=check]").click(); }
      else if (q.k === "match" || q.k === "label") { const want = q.k === "match" ? q.pairs.map(p => p[1]) : q.order.map(i => DLABELS[q.d][i]); $$("[data-sel]").forEach((x, i) => { x.value = right ? want[i] : [...x.options].map(o => o.value).find(v => v && v !== want[i]); }); $("[data-act=check]").click(); }
      else { $("[data-act=reveal]").click(); if (q.k === "essay") { $("#emark").value = right ? q.m : 0; $("[data-act=essaymark]").click(); } else { if (right) $$("[data-tick]").forEach(x => { x.checked = true; }); $("[data-act=selfmark]").click(); } }
      if (it.got !== (right ? q.m : 0)) bad.push(`${q.id}: ${right ? "right" : "wrong"} answer gave ${it.got}/${q.m}`); else full++;
      look(q.id + " after"); const nx = $("[data-act=next]"); if (!nx) { bad.push(q.id + ": stuck"); return { bad, errs }; } nx.click(); await 0;
    }
    look("result");
  }
  const hashes = ["", ...TOPICS.map(t => "topic/" + t.id), "practice", "listen", "ears", ...EARS.map(e => "ears/" + e.id), "papers", ...Object.keys(EXAMS).flatMap(k => ["paper/" + k]), "session", "mistakes", "essays", "drills", "terms", "logic", "nonsense", "topic/zzz", "paper/zzz", "sit/zzz", "ears/zzz"];
  if (part === "pages" || part === "all") for (const h of hashes) { location.hash = "#/" + h; await wait(h.startsWith("ears/") ? 500 : 90); look("#/" + h); }
  const text = S.sess && part === "all" ? summary(S.sess).text : ""; S = blank(); save(); location.hash = "#/"; return { questions: full, of: all.length * { right: 1, wrong: 1, pages: 0, all: 2 }[part], bad: bad.slice(0, 40), nbad: bad.length, errs, text };
};
