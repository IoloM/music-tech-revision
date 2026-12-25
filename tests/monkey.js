/* Clicks and types at random, and reports any error or broken text. Only for a tab with no scores you want to keep.
   await import("/tests/monkey.js"); await monkey(30) */
globalThis.monkey = async (secs = 30, seed = 1) => {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, any = l => l[Math.floor(rnd() * l.length)], bad = new Set(), ch = new MessageChannel(), W = ms => new Promise(r => { const t = performance.now(); ch.port1.onmessage = () => performance.now() - t >= ms ? r() : ch.port2.postMessage(0); ch.port2.postMessage(0); });      // not setTimeout, which Safari slows down in the background
  let last = "", n = 0; const err = e => bad.add(`${last}: ${e.message || e.reason && (e.reason.stack || e.reason)}`.slice(0, 260)); addEventListener("error", err); addEventListener("unhandledrejection", err);
  /* silent: this presses every play button */
  const con = AudioNode.prototype.connect; AudioNode.prototype.connect = function (t, ...a) { if (t instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) { const g = this.context.createGain(); g.gain.value = 0; con.call(g, t); con.call(this, g, ...a); return t; } return con.call(this, t, ...a); };
  const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.muted = true; return pl.call(this); };
  window.confirm = () => rnd() < .6; window.print = () => { }; HTMLInputElement.prototype.click = () => { }; HTMLAnchorElement.prototype.click = () => { };
  const pages = ["", "practice", "mistakes", "essays", "drills", "terms", "logic", "listen", "clip/P2025-3T5", "clip/P2025-3T2", "ears", "ears/mixed", "papers", "session", "quiz", "topic/mix", "topic/fx", "paper/2025-3", "sit/2025-3", "sit/2025-4-2", "sit/2019-3-5"], end = Date.now() + secs * 1000;
  while (Date.now() < end) {
    const els = [...document.querySelectorAll("button:not(:disabled), a[href^='#'], input:not([type=file]):not(:disabled), textarea, select, summary")].filter(e => e.offsetParent && !/clearfiles|usecopy|backup/.test(e.dataset.act || "")), act = els.filter(e => e.closest("#main") && e.matches("[data-act]:not([data-act=finish]):not([data-act=quit]), input, select, textarea")), go = act.filter(e => /opt|check|reveal|next|got|tomark|savemarks|selfmark|essaymark|earans|earnext|fopen|fknow/.test(e.dataset.act || "")), r1 = rnd(), e = any(go.length && r1 < .5 ? go : act.length && r1 < .92 ? act : els);
    if (rnd() < .04 || !e) { last = "go " + any(pages); location.hash = "#/" + last.slice(3); } else {
      last = `${location.hash} ${e.tagName} ${e.dataset.act || e.id || e.name || ""} ${(e.textContent || "").trim().slice(0, 30)}`;
      if (/^(INPUT|TEXTAREA)$/.test(e.tagName) && !/checkbox/.test(e.type)) { e.value = e.type === "number" ? any(["", "-3", "5", "12", "999", "7.5"]) : any(["", "reverb 2 s because it is wet", "<b>x</b>&\"'", "400", "  "]); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }
      else if (e.tagName === "SELECT") { e.selectedIndex = Math.floor(rnd() * e.options.length); e.dispatchEvent(new Event("change", { bubbles: true })); } else e.click();
    }
    n++; await W(rnd() < .1 ? 60 : 4);
    const t = document.querySelector("#main").innerText, m = t.match(/.{0,30}(undefined|NaN|\[object|Infinity).{0,20}/); if (m && !bad.has(m[0])) bad.add(`${last}: shows "${m[0]}"`); if (!t.trim()) bad.add(last + ": blank page");
    if (document.querySelector("#main b") && [...document.querySelectorAll("#main b")].some(b => b.textContent === "x")) bad.add(last + ": typed HTML was not escaped");
    try { const s = S.sess && summary(S.sess).text; if (s && !/^IOLO MUSIC TECH SUMMARY v1\n[\s\S]*\nEND$/.test(s) || /undefined|NaN|acc:(null|-|\d{4})/.test(s || "")) bad.add(last + ": bad summary"); } catch (x) { bad.add(last + ": summary " + x.message); }
  }
  removeEventListener("error", err); return { actions: n, answered: Object.keys(S.q).length, papers: [...S.hist, S.sess].filter(Boolean).reduce((a, s) => a + s.papers.length, 0), bad: [...bad].slice(0, 25), saved: JSON.stringify(S).length };
};
