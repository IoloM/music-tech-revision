"use strict";
/* ───────── storage ───────── */
const KEY = "mt9.v1";
const blank = () => ({ v: 1, conf: {}, q: {}, sess: null, hist: [], drafts: {}, att: {}, run: null });
/* fill in anything missing or damaged, and keep a copy of a save that can't be read instead of writing over it */
function tidy(d) { const b = blank(), o = Object.assign({}, b, d), obj = v => v && typeof v === "object" && !Array.isArray(v); for (const k of ["conf", "q", "drafts", "att"]) if (!obj(o[k])) o[k] = b[k]; for (const k of ["dr", "kt", "wrote", "ear"]) if (k in o && !obj(o[k])) delete o[k]; if (!Array.isArray(o.hist)) o.hist = []; const ok = s => obj(s) && obj(s.topics) && Array.isArray(s.papers) && s.date; o.hist = o.hist.filter(ok); if (o.sess && !ok(o.sess)) o.sess = null; return o; }
function load() { const raw = localStorage.getItem(KEY); try { return tidy(JSON.parse(raw || "{}")); } catch { try { localStorage.setItem(KEY + ".damaged", raw); } catch { } return blank(); } }
let S = load();
let saveFailed = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; }
  catch { if (!saveFailed) toast("Couldn't save. This browser is blocking storage."); saveFailed = true; }
}
/* text typed here in the last moment may not be in what the other tab saved, so put it back */
function keepTyping() { const x = document.activeElement, d = x && x.dataset, a = d && d.ans && att(route().arg); if (!d || !x.value) return; if (d.draft && S.drafts[d.draft] !== x.value || a && a.state === "sit" && a.ans[d.ans] !== x.value) x.dispatchEvent(new Event("input", { bubbles: true })); }
/* keep two open tabs in step */
addEventListener("storage", e => { if (e.key === KEY) { S = load(); keepTyping(); drawClock(); if (["home", "session", "papers"].includes(route().name)) render(false); } });

/* ───────── helpers ───────── */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const nice = s => new Date(s + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const pct = (a, b) => b ? Math.round(a / b * 100) : null;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
const clampInt = (v, lo, hi) => { const n = Math.round(Number(v)); return String(v).trim() !== "" && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2600); }
const nameParts = l => { const m = l.match(/^(.*?)\s*(\([^()]*\))$/); return m ? [m[1], m[2]] : [l, ""]; };
const shortName = id => nameParts(T[id].label)[0];

/* ───────── session and timer ───────── */
const IDLE = 5 * 60e3;        // stop the clock after 5 minutes with no input
let lastInput = Date.now(), lastTick = Date.now(), curTopic = null, sinceSave = 0;
["pointerdown", "keydown", "scroll", "touchstart", "input"].forEach(ev => addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));

function sess() {
  if (!S.sess) S.sess = { date: ymd(), start: Date.now(), last: Date.now(), topics: {}, papers: [], copied: 0, changed: 0 };
  return S.sess;
}
const tp = (s, id) => s.topics[id] || (s.topics[id] = { s: 0, n: 0, got: 0, max: 0 });
const hasWork = s => !!s && (s.papers.length > 0 || Object.values(s.topics).some(counts));
const counts = t => t.n > 0 || t.s >= 30;
function closeSession() { if (hasWork(S.sess)) S.hist.push(S.sess); S.sess = null; save(); }
/* a session left over from an earlier day goes into the history by itself */
function rollover() { if (S.sess && S.sess.date !== ymd() && Date.now() - S.sess.last > 3 * 3600e3) closeSession(); }
function touch(s) { s.last = s.changed = Date.now(); }

setInterval(() => {
  const now = Date.now(), dt = Math.min(2, (now - lastTick) / 1000); lastTick = now;
  const playing = $$("audio").some(a => !a.paused);
  if (!curTopic || document.hidden || (now - lastInput > IDLE && !playing)) return;
  rollover();
  const s = sess(); tp(s, curTopic).s += dt; touch(s);
  if ((sinceSave += dt) >= 5) { sinceSave = 0; save(); }
  drawClock();
}, 1000);
addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); else { if (!saveFailed) S = load(); rollover(); drawClock(); } });

function record(topic, qid, got, max) {
  const s = sess(), t = tp(s, topic); t.n++; t.got += got; t.max += max; touch(s);
  const p = S.q[qid]; S.q[qid] = { got, max, n: (p ? p.n : 0) + 1, at: Date.now() };
  save(); drawClock();
}
function amend(topic, qid, diff) { const s = sess(); tp(s, topic).got += diff; S.q[qid].got += diff; touch(s); save(); }

/* ───────── numbers, all worked out from stored sessions ───────── */
const everySession = () => S.sess ? [...S.hist, S.sess] : S.hist;
function allTime(id) { const r = { s: 0, n: 0, got: 0, max: 0 }; everySession().forEach(x => { const t = x.topics[id]; if (t) for (const k in r) r[k] += t[k]; }); r.acc = pct(r.got, r.max); return r; }
/* whole minutes per topic that add up to the rounded total */
function wholeMinutes(s) {
  const ids = TOPICS.map(t => t.id).filter(id => s.topics[id] && counts(s.topics[id]));
  const secs = ids.reduce((a, id) => a + s.topics[id].s, 0);
  const total = secs > 0 ? Math.max(1, Math.round(secs / 60)) : 0, out = {};
  let left = total; ids.forEach(id => { out[id] = Math.floor(s.topics[id].s / 60); left -= out[id]; });
  const byRest = [...ids].sort((a, b) => s.topics[b].s % 60 - s.topics[a].s % 60);
  for (let i = 0; left > 0 && byRest.length; i++, left--) out[byRest[i % byRest.length]]++;
  return { ids, out, total };
}
/* papers logged before the move to AS were out of the A level maximum */
const paperMax = p => p.max || { 3: 75, 4: 105 }[p.c];
/* The block for the planner. Every line must match the agreed format exactly.
   A topic that was only read has no score from this session, so its all-time accuracy is used;
   with no score at all it's left out, because "acc:0" would turn it red in the planner. */
function summary(s) {
  const w = wholeMinutes(s);
  const rows = w.ids.map(id => { const t = s.topics[id]; return { id, mins: w.out[id], qs: t.n, acc: t.max ? pct(t.got, t.max) : allTime(id).acc, scored: t.max > 0 }; });
  const listed = rows.filter(r => r.acc !== null), unscored = rows.filter(r => r.acc === null);
  const weak = listed.filter(r => r.scored && r.acc < 100).sort((a, b) => a.acc - b.acc).slice(0, 2).map(r => T[r.id].label);
  const minutes = w.total + s.papers.reduce((a, p) => a + p.mins - (p.pre || 0), 0);   // pre: minutes an earlier session already counted
  const text = ["IOLO MUSIC TECH SUMMARY v1", `date: ${s.date}`, `session_minutes: ${minutes}`, "papers:",
    ...s.papers.map(p => `- C${p.c} ${p.y} | mins:${p.mins} | mark:${p.mark}/${paperMax(p)}`), "topics:",
    ...listed.map(r => `- ${T[r.id].label} | mins:${r.mins} | qs:${r.qs} | acc:${r.acc}`),
    `weakest: ${weak.join(", ") || "none"}`, "END"].join("\n");
  return { text, rows, unscored, minutes };
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* fall through */ }
  const a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { } a.remove(); return ok;
}
function drawClock() {
  const s = S.sess, e = $("#clock");
  if (!hasWork(s)) { e.textContent = "No session yet"; return; }
  const n = Object.values(s.topics).reduce((a, t) => a + t.n, 0);
  e.innerHTML = `<b>${summary(s).minutes}</b> min, <b>${n}</b> q`;
}

/* ───────── quiz engine ───────── */
let Z = null;     // { title, items:[{q, ...}], i, res:[], back }
/* how much is probably still remembered: half after 5 days, then 10, 20, 40 and 80 as you answer it more often */
const kept = p => .5 ** (Math.max(0, Date.now() - (p.at || 0)) / 864e5 / (5 * 2 ** Math.min(4, Math.max(0, p.n - 1))));
/* weakest first: unseen and recently wrong questions come before ones already right */
function pick(pool, n) {
  const w = q => { const p = S.q[q.id]; return (p ? p.got / p.max * 2 * kept(p) + Math.min(p.n, 4) * .15 : .6) + Math.random() * .5; };
  return shuffle(pool.map(q => [w(q), q]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]));
}
const prep = q => ({
  q, done: false,
  opts: q.o ? shuffle(q.o) : null,
  rights: q.k === "match" ? shuffle(q.pairs.map(p => p[1])) : null,
  names: q.k === "label" ? shuffle(DLABELS[q.d]) : null,
});
function startQuiz(title, qs, back) { if (!qs.length) { toast("No questions match that choice."); return; } Z = { title, items: qs.map(prep), i: 0, res: [], back }; if (location.hash === "#/quiz") render(); else location.hash = "#/quiz"; }
function weakTopics() { return [...TOPICS].map(t => { const a = allTime(t.id), c = S.conf[t.id]; return { id: t.id, v: (a.acc === null ? 45 : a.acc) + ({ r: -25, a: 0, g: 20 }[c] || 0) }; }).sort((a, b) => a.v - b.v).map(x => x.id); }

const KIND = { mc: "Multiple choice", tech: "Identify the technique", match: "Match", gap: "Fill the gap", label: "Label the diagram", short: "Short answer", essay: "Extended answer" };
const norm = s => { let v = String(s).toLowerCase().replace(/[−–—]/g, "-").replace(/[’']/g, "").replace(/\s+/g, " ").replace(/[.,;:]+$/, "").trim(); if (/^[01]{4,}$/.test(v)) v = v.replace(/^0+(?=.)/, ""); return v.replace(/^the /, "").replace(/(\d),(?=\d{3})/g, "$1"); };
/* Spelling isn't marked in the exam, so one wrong letter in a long word is fine, and so are units after a number. */
const oneOff = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[1] === y[0] && x[0] === y[1] && x.slice(2) === y.slice(2)); };
const gapOK = (given, alts) => alts.split("|").some(alt => {
  const flat = s => norm(s).replace(/[-‑]/g, " ").replace(/ +/g, " "), a = flat(alt), g = flat(given); if (!g) return false; if (a === g || a.replace(/ /g, "") === g.replace(/ /g, "")) return true;
  if (/^\d+$/.test(a)) { const m = g.match(/^(\d+(?:\.\d+)?) ?(ms|msec|milliseconds?|k?hz|khz|kilohertz|bits?|db|dbfs|marks?|secs?|seconds?|s|%)?$/); return !!m && +m[1] === +a; }
  return a.length > 5 && !/\d/.test(a) && (a + "s" === g || a === g + "s" || (a[0] === g[0] && oneOff(a, g)));
});
const blanks = q => [...q.text.matchAll(/\{\{(.*?)\}\}/g)].map(m => m[1]);

function qBody(it) {
  const q = it.q;
  if (q.o) return `<div class="opts">${it.opts.map((o, i) => `<button class="opt" data-act="opt" data-i="${i}"><span><kbd>${i + 1}</kbd> ${o}</span></button>`).join("")}</div>`;
  const sel = (list, i, what) => `<select data-sel="${i}" aria-label="${esc(what)}"><option value="">Choose…</option>${list.map(x => `<option>${esc(x)}</option>`).join("")}</select>`;
  if (q.k === "match") return `<div class="pairs">${q.pairs.map((p, i) => `<div class="pair"><span>${p[0]}</span>${sel(it.rights, i, "Match for " + p[0])}</div>`).join("")}</div>`;
  if (q.k === "label") return `<div class="dia">${D[q.d](q.order)}</div><div class="pairs gap">${q.order.map((_, i) => `<div class="pair"><span><b class="ltr">${LETTERS[i]}</b></span>${sel(it.names, i, "Label " + LETTERS[i])}</div>`).join("")}</div>`;
  if (q.k === "gap") { let i = 0; return `<p class="gaptext">${q.text.replace(/\{\{.*?\}\}/g, () => `<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-gap="${i}" aria-label="Gap ${++i}">`)}</p>`; }
  const d = esc(S.drafts[q.id] || "");
  return `<label><span class="dimt">${q.k === "essay" ? "Write it here, or on paper and then mark it" : "Your answer"}</span><textarea data-draft="${q.id}" class="${q.k === "essay" ? "long" : ""}">${d}</textarea></label>${q.k === "essay" ? `<p class="dimt" id="emeter" style="margin:8px 0 0"></p>` : ""}`;
}
/* does a typed answer seem to cover a mark-scheme point? Matches word stems, so it's only a hint and never ticks anything */
const STOP = new Set("the and for with that this from into onto than then they them their there are was were can could would has have had its it's not cant dont doesnt isnt but you your one two any all some more less very when where which what how each both same other such only over under about between because since while also use used using give gives make makes made get gets sound sounds point points name named says say reason advantage disadvantage strength weakness effect result example like may might must should will out off too much many so or if in on at to of by is be as an a it".split(" "));
const stems = s => [...new Set(String(s).replace(/<[^>]+>/g, "").toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w) && (w.length > 2 || /\d/.test(w))).map(w => /\d/.test(w) || w.length < 5 ? w : w.replace(/(ations?|ings?|ed|er|es|ly|s|e)$/, "").replace(/(.)\1$/, "$1")))];
function covers(text, point, question) { const inQ = new Set(stems(question)), all = stems(point), own = all.filter(w => !inQ.has(w)), need = own.length ? own : all, t = new Set(stems(text)); if (!need.length || !t.size) return false; const hit = need.filter(w => t.has(w) || w.length > 3 && [...t].some(x => x.length > 3 && (x.startsWith(w) || w.startsWith(x)))).length; return hit / need.length >= .4 && (hit > 1 || need.length <= 2); }
function markForm(q, points, m, essayish) {
  const typed = ($("[data-draft]") || {}).value || "";
  if (!essayish) return `<fieldset class="ticks"><legend>Tick what your answer included</legend>${typed.trim() ? `<p class="dimt">The green hints only match words, so they can miss a point or be wrong. You decide.</p>` : ""}${points.map(p => `<label><input type="checkbox" data-tick><span>${p}${covers(typed, p, q.q) ? "<small>Your answer seems to have this</small>" : ""}</span></label>`).join("")}</fieldset>
    <p class="dimt gap">Up to ${plural(m, "mark")}. <b id="tickn">0 / ${m}</b></p><button class="btn main" data-act="selfmark">Save mark</button>`;
  return `<h3 class="gap">Which band fits?</h3><div class="scroll"><table><tr><th>Marks</th><th>What it looks like</th></tr>${BANDS[m].map(b => `<tr><td style="white-space:nowrap">${b[0]}</td><td>${b[1]}</td></tr>`).join("")}</table></div>
    <div class="row gap"><label>Your mark out of ${m} <input type="number" id="emark" min="0" max="${m}" inputmode="numeric" style="width:5.5em"></label><button class="btn main" data-act="essaymark">Save mark</button></div><p class="err" id="eerr" role="alert"></p>`;
}
const modelHTML = t => `<div class="model">${t.split("\n\n").map(p => `<p>${p}</p>`).join("")}</div>`;

function viewQuiz() {
  if (!Z) return `<h1>Practice</h1><p class="lead">No questions are running.</p><a class="btn main" href="#/practice">Choose questions</a>`;
  if (Z.i >= Z.items.length) return viewResult();
  const it = Z.items[Z.i], q = it.q;
  const self = q.k === "short" || q.k === "essay";
  return `<h1 class="sr" style="font-size:1.3rem">${esc(Z.title)}</h1><div class="qhead gap"><span>${Z.i + 1} of ${Z.items.length}</span><button class="btn bare" data-act="quit">Stop here</button></div>
  <div class="prog"><b style="width:${Z.i / Z.items.length * 100}%"></b></div>
  <section class="card" id="qcard"><p class="dimt">${KIND[q.k]}, ${plural(q.m, "mark")}<br>${shortName(q.t)}</p><h2 class="q">${q.q}</h2>${q.fig ? `<div class="figs">${q.fig}</div>` : ""}${qBody(it)}
  <div id="qfoot" class="gap" aria-live="polite">${q.o ? "" : `<button class="btn main" data-act="${self ? "reveal" : "check"}">${self ? "Show model answer" : "Check"}</button>`}</div></section>`;
}
function finishQ(got, extra) {
  const it = Z.items[Z.i], q = it.q; if (it.done) return; it.done = true; it.got = got;
  if (/^DR:/.test(q.id)) { const d = S.dr || (S.dr = {}), s = d[q.id.slice(3)] || (d[q.id.slice(3)] = [0, 0]); s[0] += got; s[1]++; }
  /* a marked answer leaves the box, so the next try starts blank. Essays are kept to read again. */
  const wrote = S.drafts[q.id]; if (wrote) { clearTimeout(draftT); if (q.k === "essay") (S.wrote || (S.wrote = {}))[q.id] = { text: wrote, got, at: Date.now() }; delete S.drafts[q.id]; }
  record(q.t, q.id, got, q.m); Z.res.push({ q, got });
  $("#qfoot").innerHTML = `${extra || ""}<div class="row gap"><button class="btn main" data-act="next">${Z.i + 1 < Z.items.length ? "Next question" : "See results"}</button></div>`;
  const b = $('[data-act="next"]'); b.focus({ preventScroll: true }); $("#qfoot").scrollIntoView({ block: "nearest", behavior: "smooth" });
}
const fb = (got, q, more = "") => `<div class="fb"><strong>${got === q.m ? "Correct" : got ? `${got} out of ${q.m}` : "Not this time"}</strong><p>${q.why}</p>${more}</div>`;
function checkQ() {
  const it = Z.items[Z.i], q = it.q; let got = 0, missed = [];
  if (q.k === "gap") {
    const inputs = $$("[data-gap]"), b = blanks(q);
    if (inputs.every(x => !x.value.trim())) { toast("Fill in at least one gap first."); inputs[0].focus(); return; }
    inputs.forEach((x, i) => { const ok = gapOK(x.value, b[i]); got += ok; x.classList.add(ok ? "ok" : "no"); x.disabled = true; if (!ok) missed.push([i, b[i].split("|")[0], x.value.trim()]); });
    finishQ(got, fb(got, q, missed.map(m => `<p>Gap ${m[0] + 1}: <b>${m[1]}</b>${m[2] ? ` <button class="btn bare" data-act="allow">I wrote the same thing, count it</button>` : ""}</p>`).join("")));
    return;
  }
  const sels = $$("[data-sel]"), right = q.k === "match" ? q.pairs.map(p => p[1]) : q.order.map(i => DLABELS[q.d][i]);
  if (sels.some(x => !x.value)) { toast("Choose an answer for each one first."); sels.find(x => !x.value).focus(); return; }
  sels.forEach((x, i) => { const ok = x.value === right[i]; got += ok; x.disabled = true; x.parentNode.classList.add(ok ? "ok" : "no"); if (!ok) x.insertAdjacentHTML("afterend", `<p>Answer: ${esc(right[i])}</p>`); });
  finishQ(got, fb(got, q));
}
function reveal() {
  const q = Z.items[Z.i].q;
  const ess = q.k === "essay", mine = ess ? essayCheck($("[data-draft]").value, q.m, /compar|both|versions/i.test(q.q)) : "";
  $("#qfoot").innerHTML = `${mine}<div class="fb"><h3>Model answer</h3>${modelHTML(q.model)}${ess ? `<div class="cols"><div><h4>Knowledge (AO3)</h4><ul>${q.ao3.map(x => `<li>${x}</li>`).join("")}</ul></div><div><h4>Analysis and judgement (AO4)</h4><ul>${q.ao4.map(x => `<li>${x}</li>`).join("")}</ul></div></div>` : ""}</div><div class="gap">${markForm(q, q.points, q.m, ess)}</div>`;
}
function viewResult() {
  const got = Z.res.reduce((a, r) => a + r.got, 0), max = Z.res.reduce((a, r) => a + r.q.m, 0), miss = Z.res.filter(r => r.got < r.q.m);
  if (!Z.res.length) return `<h1>Stopped</h1><p class="lead">You didn't answer any questions, so nothing was recorded.</p><a class="btn main" href="#/practice">Choose questions</a>`;
  const by = {}; Z.res.forEach(r => { const b = by[r.q.t] = by[r.q.t] || [0, 0]; b[0] += r.got; b[1] += r.q.m; });
  return `<h1>${got} out of ${max}</h1><p class="lead">${pct(got, max)}% across ${plural(Z.res.length, "question")}. Saved to this session.</p>
  <section class="card"><div class="scroll"><table><tr><th>Topic</th><th class="n">Marks</th><th class="n">Accuracy</th></tr>${Object.entries(by).map(([id, b]) => `<tr><td>${shortName(id)}</td><td class="n">${b[0]}/${b[1]}</td><td class="n">${pct(...b)}%</td></tr>`).join("")}</table></div></section>
  <div class="row gap">${miss.length ? `<button class="btn main" data-act="retry">Retry the ${miss.length} you dropped marks on</button>` : ""}<a class="btn" href="#/practice">More practice</a><a class="btn" href="#/session">See session</a></div>`;
}

/* ───────── views ───────── */
const rag = id => `<div class="rag" role="group" aria-label="Confidence">${[["r", "Red"], ["a", "Amber"], ["g", "Green"]].map(([c, n]) => `<button class="${c}" data-act="rag" data-t="${id}" data-c="${c}" aria-pressed="${S.conf[id] === c}">${n}</button>`).join("")}</div>`;
const meter = id => { const a = allTime(id); return `<div class="meter"><i aria-hidden="true"><b style="width:${a.acc || 0}%"></b></i>${a.acc === null ? "No questions yet" : `${a.acc}% over ${plural(a.n, "question")}`}</div>`; };

const mistakeLink = () => { const n = wrongQs().length + PARTS.filter(r => partScore(r) && partScore(r).got < r.p.m).length; return n ? `<a class="btn" href="#/mistakes">Mistakes to fix (${n})</a>` : ""; };
/* Safari deletes a site's saved data after 7 days of use without a visit. Apps on the Home Screen or in the Dock are exempt, but keep their own separate scores. */
const agent = navigator.userAgent || "", inSafari = /Safari\//.test(agent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android|Electron/.test(agent) && !navigator.standalone && !(window.matchMedia && matchMedia("(display-mode: standalone)").matches);
const onPhone = /iPhone|iPad|iPod/.test(agent) || /Mac/.test(agent) && navigator.maxTouchPoints > 1;
const safariNote = () => `<p><b>Safari can delete your scores</b> if you use it for 7 days without opening this site. To stop that:</p><ol><li>Save a backup file from the Session page.</li><li>${onPhone ? "Tap Share, then Add to Home Screen" : "Choose File, then Add to Dock"}.</li><li>Open the app from there and restore the backup. It keeps its own scores, so always use that one from then on.</li></ol>`;
function viewHome() {
  return `${inApp && !S.hist.length && !hasWork(S.sess) ? `<div class="note"><p><b>Already have scores in Safari?</b> Bring them with you:</p><ol><li>Open Music Tech in Safari, go to Session and choose Save backup file.</li><li>Here, go to Session, choose Restore from file and pick it.</li></ol><a class="btn" href="#/session">Go to Session</a></div>` : ""}${inSafari && !S.seen7 && (S.hist.length || hasWork(S.sess)) ? `<div class="note">${safariNote()}<div class="row"><a class="btn" href="#/session">Go to Session</a><button class="btn bare" data-act="seen7">Don't show this again</button></div></div>` : ""}<h1>AS Music Technology revision</h1><p class="lead">The two written papers for AS (8MT0). Read a deck, answer questions, then copy your summary into the planner.</p>
  <div class="row"><button class="btn main" data-act="quick">Quick 10 on my weakest topics</button>${S.hist.length || hasWork(S.sess) ? "" : `<span class="dimt">With no scores yet, this starts as a mix.</span>`}${mistakeLink()}</div>
  ${[3, 4].map(p => `<section class="paper"><h2>${PAPERS[p].name}: ${PAPERS[p].title}</h2><p>${PAPERS[p].max} marks, ${PAPERS[p].time}. ${PAPERS[p].shape}</p>
  ${p === 4 ? `<p>Pearson examines AoS3 history in Component 3, so revise the two AoS3 topics before that paper too.</p>` : ""}
  <ul class="strips">${TOPICS.filter(t => t.paper === p).map(t => { const [a, b] = nameParts(t.label); return `<li class="strip"><a class="name" href="#/topic/${t.id}"><b>${a}</b><small>${b}</small></a>${meter(t.id)}${rag(t.id)}<div class="row acts"><a class="btn" href="#/topic/${t.id}">Revise</a><button class="btn" data-act="quiz1" data-t="${t.id}">Practise</button></div></li>`; }).join("")}</ul></section>`).join("")}`;
}
const TRY = { cap: [["essays", "Essays"]], mix: [["drills", "Graphs and sums"], ["ears", "Ear training"], ["logic", "Logic jobs"]], fx: [["drills", "Delay time sums"], ["ears", "Ear training"]], snd: [["ears", "Ear training"]], aud: [["drills", "Quantise grids"], ["logic", "Logic jobs"]], gen: [["drills", "Drum patterns"]], stem: [["logic", "Logic jobs"]], ess: [["essays", "Essays"]] };
let hideDefs = false;
const termHTML = ([k, v]) => `<div><dt>${k}</dt><dd>${hideDefs ? `<button class="hid" data-act="showdef" data-d="${esc(v)}">Show</button>` : v}</dd></div>`;
function viewTopic(id) {
  const t = T[id]; if (!t) return viewHome();
  const [a, b] = nameParts(t.label), next = TOPICS[(TOPICS.indexOf(t) + 1) % TOPICS.length];
  return `<h1>${a}</h1><p class="lead">${b ? b + "<br>" : ""}${PAPERS[t.paper].name}</p>
  <div class="row">${rag(id)}<button class="btn main" data-act="quiz1" data-t="${id}">Practise this topic</button><button class="btn" data-act="hidedefs" aria-pressed="${hideDefs}">${hideDefs ? "Show definitions" : "Hide definitions to test yourself"}</button><button class="btn" data-act="print">Print these notes</button></div>
  <ul class="toc gap">${DECKS[id].map((c, i) => `<li><a href="#c${i}" data-act="jump" data-i="${i}">${c.h}</a></li>`).join("")}</ul>
  ${DECKS[id].map((c, i) => `<section class="card" id="c${i}"><h2>${c.h}</h2>${(c.d || []).map(d => `<div class="dia">${D[d]()}</div>`).join("")}${hearRow(id, c.h)}<ul>${c.b.map(x => `<li>${x}</li>`).join("")}</ul>${c.t ? `<dl class="terms">${c.t.map(termHTML).join("")}</dl>` : ""}</section>`).join("")}
  ${TRY[id] ? `<section class="card noprint"><h2>Other practice</h2><div class="row gap">${TRY[id].map(([h, n]) => `<a class="btn" href="#/${h}">${n}</a>`).join("")}</div></section>` : ""}
  ${topicPast(id)}
  <div class="row gap"><button class="btn main" data-act="quiz1" data-t="${id}">Practise this topic</button><a class="btn" href="#/topic/${next.id}">Next: ${shortName(next.id)}</a></div>`;
}
const P = { topics: new Set(TOPICS.map(t => t.id)), kinds: new Set(Object.keys(KIND).filter(k => k !== "essay")), n: "10", missed: false };
function viewPractice() {
  const pool = practicePool();
  return `<h1>Practice</h1><p class="lead">Questions you haven't seen, got wrong or answered a while ago come up first.</p><div class="row" style="margin-bottom:18px"><a class="btn" href="#/drills">Graphs and sums</a><a class="btn" href="#/terms">Key terms</a><a class="btn" href="#/essays">Essays</a><button class="btn" data-act="scorers">Which answer scores?</button><a class="btn" href="#/logic">Logic jobs</a><a class="btn" href="#/ears">Ear training</a>${mistakeLink()}</div>
  <form class="card" data-form="practice"><fieldset><legend>Topics</legend><div class="row"><button type="button" class="btn" data-act="ptop" data-v="all">All</button><button type="button" class="btn" data-act="ptop" data-v="3">Component 3</button><button type="button" class="btn" data-act="ptop" data-v="4">Component 4</button><button type="button" class="btn" data-act="ptop" data-v="none">None</button></div>
  ${TOPICS.map(t => `<label class="chk"><input type="checkbox" data-pt="${t.id}" ${P.topics.has(t.id) ? "checked" : ""}><span>${shortName(t.id)}</span><small>${QBANK[t.id].length}</small></label>`).join("")}</fieldset>
  <fieldset><legend>Question types</legend>${Object.entries(KIND).map(([k, n]) => `<label class="chk"><input type="checkbox" data-pk="${k}" ${P.kinds.has(k) ? "checked" : ""}><span>${n}</span></label>`).join("")}</fieldset>
  <div class="form"><label>How many<select data-pn>${[["5", "5"], ["10", "10"], ["20", "20"], ["all", "All of them"]].map(([v, n]) => `<option value="${v}" ${P.n === v ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
  <label class="chk"><input type="checkbox" data-pm ${P.missed ? "checked" : ""}><span>Only ones I dropped marks on last time</span></label>
  <div class="row gap"><button class="btn main" id="pstart" ${pool.length ? "" : "disabled"}>Start</button><span class="dimt" id="pcount">${plural(pool.length, "question")} to choose from</span></div></form>`;
}
const practicePool = () => Object.values(QBY).filter(q => P.topics.has(q.t) && P.kinds.has(q.k) && (!P.missed || (S.q[q.id] && S.q[q.id].got < S.q[q.id].max)));
function syncPractice() { const n = practicePool().length; $("#pcount").textContent = `${plural(n, "question")} to choose from`; $("#pstart").disabled = !n; }

/* Safari's private windows refuse to store files but will store their raw bytes */
const putBlob = async (run, o) => { try { await run("readwrite", s => s.put(o)); } catch (e) { if (e && e.name === "QuotaExceededError") throw e; const { blob, ...rest } = o, buf = await blob.arrayBuffer(); await run("readwrite", s => s.put({ ...rest, buf, type: blob.type })); } };
const asBlob = f => f.blob || new Blob([f.buf], { type: f.type });
/* listening: clips live in IndexedDB on this device only */
const DB = {
  open: () => DB.p || (DB.p = new Promise((ok, no) => { const r = indexedDB.open("mt9-clips", 1); r.onupgradeneeded = () => r.result.createObjectStore("clips", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })),
  run: async (mode, f) => { const d = await DB.open(); return new Promise((ok, no) => { const t = d.transaction("clips", mode), r = f(t.objectStore("clips")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); },
};
let clips = [], clipsReady = null, urls = {};
const loadClips = () => clipsReady || (clipsReady = DB.run("readonly", s => s.getAll()).then(r => { clips = r.map(({ buf, type, ...c }) => c.blob ? c : { ...c, blob: asBlob({ buf, type }) }); }).catch(() => { toast("Clips can't be saved in this browser, but they'll work until you close the tab."); }));
const clipURL = c => urls[c.id] || (urls[c.id] = URL.createObjectURL(c.blob));
const clipName = c => esc(c.title) + (c.artist ? `, ${esc(c.artist)}` : "") + (c.year ? ` (${c.year})` : "");
/* songs already here for past papers can be used too, once you've marked the question they belong to */
const paperClips = () => Object.values(EXAMS).filter(x => x.songs).sort((a, b) => b.y - a.y).flatMap(x => x.songs.map((s, i) => { const q = x.q.find(q => q.tracks && q.tracks.includes(i + 1)); return { id: `P${x.k}T${i + 1}`, file: `${x.k}/T${i + 1}`, title: s.title, artist: s.artist, year: s.year || "", from: `C3 ${x.y}`, ok: q && q.parts.some(p => S.q[`PP:${x.k}:${pid(q, p)}`]) }; })).filter(c => c.ok && has(c.file));
const allClips = () => [...clips, ...paperClips()], findClip = id => allClips().find(c => c.id === id);
async function readyClip(id) { const c = id && findClip(id); if (c && c.file && !urls[c.id]) try { urls[c.id] = await fileURL(c.file); } catch { } }
const decadeSongs = () => allClips().filter(c => c.year);
function viewListen() {
  const pc = paperClips(), years = decadeSongs().length;
  return `<h1>Listening</h1><p class="lead">Train your ears on single effects, then use them on real songs.</p>
  <section class="card"><h2>Ear training</h2><p class="gap">Name the reverb, delay, EQ, compressor or waveform you hear. ${EARS.length} exercises, no files needed.</p><div class="row"><a class="btn main" href="#/ears">Choose an exercise</a><a class="btn" href="#/ears/mixed">Mixed 10</a></div></section>
  ${years > 2 ? `<section class="card"><h2>Guess the decade</h2><p class="gap">A song from your collection plays with its name hidden. Name the decade, then the evidence.</p><button class="btn main" data-act="guess">Play a mystery song</button></section>` : ""}
  ${pc.length ? `<h2 style="margin-top:34px">Songs from papers you've done</h2><p class="lead">Practise describing the production, or compare any two.</p><details class="card"><summary>Show ${plural(pc.length, "song")}</summary><ul class="plain gap">${pc.map(c => `<li><span><b>${esc(c.title)}</b><br><span class="dimt">${esc(c.artist)}${c.year ? `, ${c.year}` : ""}. ${c.from}</span></span><a class="btn" href="#/clip/${c.id}">Listen</a></li>`).join("")}</ul></details>` : ""}
  <h2 style="margin-top:34px">Your own songs</h2><p class="lead">Load tracks and answer Component 3 style questions about them. They stay on this device and are never uploaded.</p>
  <label class="btn" style="cursor:pointer">Add audio files<input type="file" accept="audio/*,.mp3,.m4a,.wav,.aif,.aiff,.flac" multiple data-clipfile style="position:absolute;width:1px;height:1px;opacity:0"></label>
  ${clips.length ? `<ul class="strips gap">${clips.map(c => `<li class="strip"><a class="name" href="#/clip/${c.id}"><b>${esc(c.title)}</b><small>${[c.artist, c.year].filter(Boolean).map(esc).join(", ") || "No details added"}</small></a><span></span><button class="btn bare" data-act="delclip" data-id="${c.id}">Remove</button><div class="row acts"><a class="btn" href="#/clip/${c.id}">Listen</a></div></li>`).join("")}</ul>`
      : `<p class="gap dimt">No clips yet. Good choices are a 1950s single, a mid-1960s stereo mix, a 1970s rock or disco track, an 1980s hit and something recent.</p>`}`;
}
let cq = null, cmpId = "";
function viewClip(id) {
  const c = findClip(id); if (!c) return `<h1>Clip not found</h1><p class="lead">It may have been removed from this device.</p><a class="btn main" href="#/listen">Back to clips</a>`;
  const other = cmpId !== id && findClip(cmpId), rest = allClips().filter(x => x.id !== id);
  const aud = (x, n) => `<h2 ${n ? 'class="gap"' : ""} style="font-size:1.1rem">${clipName(x)}</h2><audio controls preload="metadata" src="${clipURL(x)}" data-aud="${n}"></audio><div class="row"><button class="btn" data-act="seek" data-n="${n}" data-s="-5">Back 5 s</button><button class="btn" data-act="seek" data-n="${n}" data-s="5">On 5 s</button></div>`;
  let body;
  if (cq) body = clipQuestion(c);
  else body = `<h2>Questions</h2><ul class="strips" style="margin-top:12px">${c.year ? `<li class="strip"><span class="name"><b>Which decade is it from?</b><small>Marked automatically from the year you entered</small></span><span class="meter">1 mark</span><span></span><button class="btn" data-act="clipq" data-q="dec">Answer</button></li>` : ""}
    ${CLIPQ.map(q => `<li class="strip"><span class="name"><b>${q.q}</b><small>${shortName(q.t)}</small></span><span class="meter">${plural(q.m, "mark")}</span><span></span><button class="btn" data-act="clipq" data-q="${q.id}">Answer</button></li>`).join("")}</ul>
    <section class="card"><h2>Compare with another clip</h2><p class="gap">Like Section B, Question 5: 16 marks.</p>${rest.length ? `<div class="row"><select data-cmp aria-label="Second clip"><option value="">Choose a clip…</option>${rest.map(x => `<option value="${x.id}" ${x.id === cmpId ? "selected" : ""}>${clipName(x)}</option>`).join("")}</select><button class="btn main" data-act="clipq" data-q="LC">Compare</button></div>` : `<p class="dimt">Add a second clip to use this.</p>`}</section>
    ${c.file ? "" : `<details class="card"><summary>Clip details</summary><form class="form gap" data-form="clip" data-id="${id}"><label>Title<input type="text" name="title" required value="${esc(c.title)}"></label><label>Artist<input type="text" name="artist" value="${esc(c.artist)}"></label><label>Year<input type="number" name="year" min="1900" max="2100" value="${esc(c.year)}"></label><button class="btn">Save details</button></form></details>`}`;
  return `<h1 class="lead"><a href="#/listen">Clips</a></h1><div class="player">${cq === "dec" ? aud({ ...c, artist: "", year: "", title: "Mystery clip" }, 0) : aud(c, 0)}${cq === "LC" && other ? aud(other, 1) : ""}</div><div id="clipbody">${body}</div>`;
}
const clipQ = () => cq === "LC" ? CLIPCOMPARE : CLIPQ.find(q => q.id === cq);
function clipQuestion(c) {
  if (cq === "dec") {
    const y = Math.floor(c.year / 10) * 10, now = Math.floor(new Date().getFullYear() / 10) * 10, ds = []; for (let d = Math.min(1950, y); d <= Math.max(now, y); d += 10) ds.push(d);
    return `<section class="card"><h2 class="q">Which decade is it from?</h2><div class="row">${ds.map(d => `<button class="btn" data-act="dec" data-d="${d}">${d}s</button>`).join("")}</div><div id="qfoot" aria-live="polite"></div></section>`;
  }
  const q = clipQ();
  return `<section class="card"><p class="dimt">${shortName(q.t)}, ${plural(q.m, "mark")}</p><h2 class="q">${q.q}</h2><p>${q.tip}</p><textarea aria-label="Your answer" data-draft="${cq}:${c.id}" class="${q.essay ? "long" : ""}">${esc(S.drafts[cq + ":" + c.id] || "")}</textarea><div id="qfoot" class="gap" aria-live="polite"><div class="row"><button class="btn main" data-act="cliprev">Mark my answer</button><button class="btn" data-act="clipback">Back to questions</button></div></div></section>`;
}
const clipDone = html => { $("#qfoot").innerHTML = `${html}<div class="row gap"><button class="btn main" data-act="clipback">Back to questions</button></div>`; $("#qfoot .btn").focus({ preventScroll: true }); };

const PF = { c: 3, y: new Date().getFullYear() - 1 };
function viewSession() {
  const s = S.sess, live = hasWork(s), x = live ? summary(s) : null;
  const again = live && s.copied, newer = again && s.changed > s.copied + 1500;
  return `<h1>Session</h1>${live ? `<p class="lead">Started ${nice(s.date)} at ${new Date(s.start).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. The clock pauses when you leave this tab or stop for 5 minutes.</p>
  <section class="card"><h2>What you did</h2><div class="scroll"><table><tr><th>Topic</th><th class="n">Minutes</th><th class="n">Questions</th><th class="n">Accuracy</th></tr>${x.rows.map(r => `<tr><td>${shortName(r.id)}</td><td class="n"><input type="number" min="0" max="600" value="${r.mins}" data-mins="${r.id}" aria-label="Minutes on ${esc(shortName(r.id))}"></td><td class="n">${r.qs}</td><td class="n">${r.scored ? r.acc + "%" : "–"}</td></tr>`).join("")}${s.papers.map((p, i) => `<tr><td>C${p.c} ${p.y} <button class="btn bare" data-act="delpaper" data-i="${i}" aria-label="Remove C${p.c} ${p.y}">Remove</button></td><td class="n">${p.mins}</td><td class="n">–</td><td class="n">${p.mark}/${paperMax(p)}</td></tr>`).join("")}</table></div><p class="dimt gap">Change the minutes if you worked away from the screen.</p></section>
  <section class="card"><h2>Summary for the planner</h2>
  ${x.unscored.length ? `<div class="note"><p>${x.unscored.map(r => shortName(r.id)).join(", ")}: not in the summary yet, because you haven't answered any questions on ${x.unscored.length === 1 ? "it" : "them"} and the planner needs an accuracy.</p><button class="btn" data-act="five" data-t="${x.unscored.map(r => r.id).join()}">Answer 5 quick questions</button></div>` : ""}
  ${again ? `<div class="note"><p>${newer ? "You've done more since you copied this. Pasting it again would add the earlier minutes to your planner twice." : "Copied. Finish this session so the next summary starts from zero. Pasting the same work twice counts it twice in your planner."}</p></div>` : ""}
  <pre id="sumtext">${esc(x.text)}</pre><div class="row"><button class="btn ${again ? "" : "main"}" data-act="copy">Copy summary</button><button class="btn ${again ? "main" : ""}" data-act="finish">Finish session</button></div></section>`
    : `<p class="lead">Nothing yet. Open a deck or answer a question, and the clock starts.</p><a class="btn main" href="#/">Choose a topic</a>`}
  ${S.hist.length ? `<section class="card"><h2>Earlier sessions</h2><div class="scroll"><table><tr><th>Date</th><th class="n">Minutes</th><th class="n">Questions</th><th class="n">Accuracy</th><th></th></tr>${S.hist.map((h, i) => { const v = Object.values(h.topics), n = v.reduce((a, t) => a + t.n, 0), acc = pct(v.reduce((a, t) => a + t.got, 0), v.reduce((a, t) => a + t.max, 0)); return `<tr><td>${nice(h.date)}${h.papers.length ? `<br><span class="dimt">${h.papers.map(p => `C${p.c} ${p.y}`).join(", ")}</span>` : ""}</td><td class="n">${summary(h).minutes}</td><td class="n">${n}</td><td class="n">${acc === null ? "–" : acc + "%"}</td><td class="n"><button class="btn bare" data-act="copyold" data-i="${i}">${h.copied ? "Copy again" : "Copy (not copied yet)"}</button></td></tr>`; }).reverse().join("")}</table></div></section>` : ""}
  <section class="card"><h2>Backup</h2><p class="gap">Your history is stored only in this ${inApp ? "app" : "browser"}. Save a file now and then, or use one to move to another device. Audio clips aren't included.</p>${inSafari ? safariNote() : ""}<div id="maccopies"></div><div class="row"><button class="btn" data-act="backup">Save backup file</button><label class="btn" style="cursor:pointer">Restore from file<input type="file" accept="application/json,.json" data-restore style="position:absolute;width:1px;height:1px;opacity:0"></label></div></section>`;
}

/* ───────── routing ───────── */
function route() { const [n, a] = (location.hash.replace(/^#\/?/, "") || "home").split("/"); return { name: n || "home", arg: a }; }
let sitHere = null;
async function render(scroll = true) {
  const r = route();
  if (r.name === "listen" || r.name === "clip") { await Promise.all([loadClips(), loadPaperFiles()]); if (r.name === "clip") { await readyClip(r.arg); await readyClip(cmpId); } }
  if (["papers", "paper", "sit"].includes(r.name)) await loadPaperFiles();
  /* leaving the paper stops its clock, but only in the tab that was showing it */
  if (S.run && sitHere === S.run.k && !(r.name === "sit" && r.arg === S.run.k)) { S.run = null; save(); }
  sitHere = r.name === "sit" ? r.arg : null;
  if (r.name !== "clip") { cq = null; }
  if (r.name !== "ears" || !r.arg) { if (EP.on) earStop(); Y = null; }
  hearStop();
  if (beatSrc) { try { beatSrc.stop(); } catch { } beatSrc = null; }
  const v = { home: viewHome, topic: () => viewTopic(r.arg), practice: viewPractice, quiz: viewQuiz, listen: viewListen, mistakes: viewMistakes, essays: viewEssays, drills: viewDrills, logic: viewLogic, terms: viewTerms, ears: () => viewEars(r.arg), clip: () => viewClip(r.arg), papers: viewPapers, paper: () => viewPaper(r.arg), sit: () => viewSit(r.arg), session: viewSession }[r.name] || viewHome;
  setTopic(r);
  $("#main").classList.toggle("wide", r.name === "sit"); $("#main").innerHTML = v();
  if (r.name === "sit" && parseKey(r.arg)) afterSit();
  if (r.name === "session") showCopies();
  const nav = { topic: "home", quiz: "practice", mistakes: "practice", essays: "practice", drills: "practice", logic: "practice", terms: "practice", clip: "listen", ears: "listen", paper: "papers", sit: "papers" }[r.name] || r.name;
  $$("[data-nav]").forEach(a => a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  drawClock();
  if (scroll) { scrollTo(0, 0); $("#main").focus({ preventScroll: true }); }
}
function setTopic(r = route()) {
  curTopic = r.name === "topic" && T[r.arg] ? r.arg : r.name === "quiz" && Z && Z.i < Z.items.length ? Z.items[Z.i].q.t : r.name === "ears" && r.arg && Y && Y.e && Y.i < Y.n ? Y.e.t : r.name === "clip" && cq ? (cq === "dec" ? "era" : clipQ().t) : r.name === "sit" && /-[1-6]$/.test((r.arg || "").slice(6)) && parseKey(r.arg) ? parseKey(r.arg).qs[0].parts[0].t : null;
}
addEventListener("hashchange", () => { if (/^#c\d+$/.test(location.hash)) return; render(); });

/* ───────── actions ───────── */
const A = {
  seen7(b) { S.seen7 = 1; save(); b.closest(".note").remove(); },
  print() { if (hideDefs) { hideDefs = false; render(false); } window.print(); },
  rag(b) { const { t, c } = b.dataset; if (S.conf[t] === c) delete S.conf[t]; else S.conf[t] = c; save(); $$(`[data-act=rag][data-t=${t}]`).forEach(x => x.setAttribute("aria-pressed", S.conf[t] === x.dataset.c)); },
  quick() { startQuiz("Quick 10", pick(weakTopics().slice(0, 4).flatMap(t => QBANK[t]).filter(q => q.k !== "essay"), 10)); },
  quiz1(b) { const t = b.dataset.t; startQuiz(shortName(t), pick(QBANK[t].filter(q => q.k !== "essay"), 10)); },
  five(b) { const ts = b.dataset.t.split(","); const n = Math.max(5, ts.length); const auto = ts.map(t => shuffle(QBANK[t].filter(q => q.o || q.k === "gap" || q.k === "match"))); const out = []; for (let i = 0; out.length < n; i++) out.push(auto[i % ts.length][Math.floor(i / ts.length)]); startQuiz("Quick check", out); },
  opt(b) { const it = Z.items[Z.i], q = it.q, ch = it.opts[+b.dataset.i], ok = ch === q.o[0]; $$(".opt").forEach((x, i) => { x.disabled = true; if (it.opts[i] === q.o[0]) { x.classList.add("ok"); x.insertAdjacentHTML("beforeend", "<span>Right answer</span>"); } else if (x === b) { x.classList.add("no"); x.insertAdjacentHTML("beforeend", "<span>You chose this</span>"); } }); finishQ(ok ? 1 : 0, fb(ok ? 1 : 0, q)); },
  check: checkQ, reveal,
  allow(b) { const it = Z.items[Z.i], q = it.q; it.got++; Z.res[Z.res.length - 1].got++; const d = /^DR:/.test(q.id) && S.dr[q.id.slice(3)]; if (d) d[0]++; amend(q.t, q.id, 1); b.replaceWith("Counted."); $(".fb strong").textContent = it.got === q.m ? "Correct" : `${it.got} out of ${q.m}`; },
  selfmark() { const got = Math.min($$("[data-tick]:checked").length, curMax()); if (cq) { record(clipQ().t, cq, got, clipQ().m); clipDone(`<div class="fb"><strong>${got} out of ${clipQ().m} saved</strong></div>`); } else finishQ(got, `<div class="fb"><strong>${got} out of ${Z.items[Z.i].q.m} saved</strong></div>`); },
  essaymark() { const m = curMax(), v = clampInt($("#emark").value, 0, m); if (v === null) { $("#eerr").textContent = `Enter a whole number from 0 to ${m}.`; $("#emark").focus(); return; } if (cq) { record(clipQ().t, cq, v, m); clipDone(`<div class="fb"><strong>${v} out of ${m} saved</strong></div>`); } else finishQ(v, `<div class="fb"><strong>${v} out of ${m} saved</strong></div>`); },
  next() { Z.i++; render(); },
  quit() { Z.i = Z.items.length; render(); },
  retry() { startQuiz("Retry", shuffle(Z.res.filter(r => r.got < r.q.m).map(r => r.q))); },
  hidedefs() { hideDefs = !hideDefs; const y = scrollY; render(false); scrollTo(0, y); },
  showdef(b) { b.replaceWith(b.dataset.d); },
  jump(b, e) { e.preventDefault(); $("#c" + b.dataset.i).scrollIntoView({ behavior: "smooth" }); },
  ptop(b) { const v = b.dataset.v; P.topics = new Set(TOPICS.filter(t => v === "all" || String(t.paper) === v).map(t => t.id)); $$("[data-pt]").forEach(x => x.checked = P.topics.has(x.dataset.pt)); syncPractice(); },
  async delclip(b) { const c = clips.find(x => x.id === b.dataset.id); if (!confirm(`Remove “${c.title}” from this app? Your original file isn't affected.`)) return; await DB.run("readwrite", s => s.delete(c.id)).catch(() => { }); clips = clips.filter(x => x !== c); if (urls[c.id]) { URL.revokeObjectURL(urls[c.id]); delete urls[c.id]; } render(false); },
  seek(b) { const a = $(`[data-aud="${b.dataset.n}"]`); a.currentTime = Math.max(0, a.currentTime + Number(b.dataset.s)); },
  async clipq(b) { if (b.dataset.q === "LC" && !findClip(cmpId)) { toast("Choose a second clip first."); $("[data-cmp]").focus(); return; } if (b.dataset.q === "LC") await readyClip(cmpId); cq = b.dataset.q; clipSwap(); },
  guess() { const l = decadeSongs(), now = route().arg, c = one(l.filter(x => x.id !== now)); cq = "dec"; location.hash = "#/clip/" + c.id; },
  clipback() { cq = null; clipSwap(); },
  cliprev() { const q = clipQ(); $("#qfoot").innerHTML = q.essay ? `<h3>What a strong answer covers</h3><ul>${q.points.map(p => `<li>${p}</li>`).join("")}</ul>${markForm(q, q.points, q.m, true)}` : markForm(q, q.points, q.m, false); },
  dec(b) { const c = findClip(route().arg), y = Math.floor(c.year / 10) * 10, ok = +b.dataset.d === y; $$("[data-act=dec]").forEach(x => x.disabled = true); record("era", "DEC", ok ? 1 : 0, 1); clipDone(`<div class="fb"><strong>${ok ? "Correct" : "Not this time"}</strong><p>${clipName(c)}. Now list the evidence that points to the ${y}s.</p>${decadeSongs().length > 2 ? `<button class="btn" data-act="guess">Another mystery song</button>` : ""}</div>`); },
  async copy() { const s = S.sess, ok = await copyText(summary(s).text); if (!ok) { toast("Couldn't copy. Select the text and copy it yourself."); return; } s.copied = Date.now(); save(); render(false); toast("Summary copied"); },
  async copyold(b) { const h = S.hist[+b.dataset.i], ok = await copyText(summary(h).text); if (ok) { h.copied = Date.now(); save(); render(false); } toast(ok ? "Summary copied" : "Couldn't copy"); },
  finish() { if (!S.sess.copied && !confirm("You haven't copied this summary yet. Finish anyway? You can still copy it from Earlier sessions.")) return; closeSession(); Z = null; render(); toast("Session saved"); },
  delpaper(b) { S.sess.papers.splice(+b.dataset.i, 1); touch(S.sess); save(); render(false); },
  async usecopy(b) { const f = b.dataset.f || $("#whichcopy").value; if ((hasWork(S.sess) || S.hist.length) && !confirm("Replace everything saved in this browser with that copy?")) return; try { const n = await (await fetch("scores/" + encodeURIComponent(f))).json(); S = tidy(n); save(); render(); toast("Scores restored"); } catch { toast("That copy couldn't be opened."); } },
  backup() { const u = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = `music-tech-backup-${ymd()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); },
};
Object.assign(A, PA, EA, RA, SA, DA, LA);
const curMax = () => cq ? clipQ().m : Z.items[Z.i].q.m;
/* swap the question under the player without restarting the audio */
async function clipSwap() {
  const id = route().arg; await readyClip(id); await readyClip(cmpId); if (route().name !== "clip" || route().arg !== id) return;      // moved on while the song was loading
  const a = $('[data-aud="0"]'), t = a ? a.currentTime : 0, p = a && !a.paused;
  setTopic(); $("#main").innerHTML = viewClip(route().arg);
  const b = $('[data-aud="0"]'); if (b) { const go = () => { b.currentTime = t; if (p) b.play().catch(() => { }); }; b.readyState ? go() : b.addEventListener("loadedmetadata", go, { once: true }); }
  scrollTo(0, 0);
}
document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b && !b.disabled && A[b.dataset.act]) A[b.dataset.act](b, e); });

let draftT;
document.addEventListener("input", e => {
  const x = e.target;
  if (x.dataset.draft) { if (x.value) S.drafts[x.dataset.draft] = x.value; else delete S.drafts[x.dataset.draft]; clearTimeout(draftT); draftT = setTimeout(save, 400); }
  if (x.matches("[data-tick]")) $("#tickn").textContent = `${Math.min($$("[data-tick]:checked").length, curMax())} / ${curMax()}`;
});
document.addEventListener("change", async e => {
  const x = e.target, d = x.dataset;
  if (d.pt) { x.checked ? P.topics.add(d.pt) : P.topics.delete(d.pt); syncPractice(); }
  if (d.pk) { x.checked ? P.kinds.add(d.pk) : P.kinds.delete(d.pk); syncPractice(); }
  if ("pm" in d) { P.missed = x.checked; syncPractice(); }
  if ("pn" in d) P.n = x.value;
  if ("cmp" in d) cmpId = x.value;
  if (d.mins) { const v = clampInt(x.value, 0, 600); if (v === null) { toast("Enter whole minutes, 0 to 600."); render(false); return; }
    const w = wholeMinutes(S.sess); w.ids.forEach(id => { S.sess.topics[id].s = (id === d.mins ? v : w.out[id]) * 60; }); touch(S.sess); save(); render(false); }
  if (x.name === "c" && x.form.dataset.form === "paper") { PF.c = +x.value; $("#mlab").textContent = `Mark out of ${PAPERS[PF.c].max}`; x.form.mark.max = PAPERS[PF.c].max; }
  if ("clipfile" in d) {
    const before = clips.length;
    for (const f of x.files) {
      if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|wav|aiff?|flac|ogg)$/i.test(f.name)) { toast(`${f.name} isn't an audio file.`); continue; }
      const c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: f.name.replace(/\.[^.]+$/, ""), artist: "", year: "", blob: f };
      clips.push(c); try { await putBlob(DB.run, c); } catch { toast("That clip is too big to keep, but works until you close the tab."); }
    }
    if (clips.length === before + 1) location.hash = "#/clip/" + clips[before].id; else render(false);
  }
  if ("restore" in d && x.files[0]) {
    try { const n = JSON.parse(await x.files[0].text()); if (n.v !== 1 || !Array.isArray(n.hist) || !n.q || typeof n.q !== "object") throw 0;
      if (!confirm("Replace everything saved in this browser with the backup?")) return; S = tidy(n); save(); render(); toast("Backup restored"); } catch { toast("That isn't a backup file from this app."); }
  }
});
document.addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, k = f.dataset.form;
  if (k === "practice") { const pool = practicePool(); startQuiz("Practice", pick(pool, P.n === "all" ? pool.length : +P.n)); }
  if (k === "paper") {
    const c = +f.c.value, y = +f.y.value, mark = clampInt(f.mark.value, 0, PAPERS[c].max), mins = clampInt(f.mins.value, 1, 600);
    if (mark === null || mins === null) { $("#perr").textContent = mark === null ? `Enter a mark from 0 to ${PAPERS[c].max}.` : "Enter the minutes, from 1 to 600."; (mark === null ? f.mark : f.mins).focus(); return; }
    rollover(); const s = sess(); s.papers.push({ c, y, mark, mins, max: PAPERS[c].max }); touch(s); save(); Object.assign(PF, { c, y }); render(false); toast(`C${c} ${y} logged`);
  }
  if (k === "cw") {
    const raw = [f.c1.value.trim(), f.c2.value.trim()], v = raw.map(r => clampInt(r, 0, 60));
    if (raw.every(r => !r)) delete S.cw; else if (v.some(n => n === null)) { $("#cwerr").textContent = "Enter both marks, from 0 to 60."; return; } else S.cw = v;
    save(); render(false); toast(S.cw ? "Coursework marks saved" : "Coursework marks removed");
  }
  if (k === "clip") { const c = clips.find(x => x.id === f.dataset.id); Object.assign(c, { title: f.title.value.trim() || c.title, artist: f.artist.value.trim(), year: clampInt(f.year.value, 1900, 2100) || "" }); await putBlob(DB.run, c).catch(() => { }); clipSwap(); toast("Saved"); }
});
/* number keys choose an option */
document.addEventListener("keydown", e => { if (route().name !== "quiz" || !Z || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const b = $$(".opt")[+e.key - 1]; if (/^[1-9]$/.test(e.key) && b && !b.disabled) { e.preventDefault(); b.click(); } });
/* Enter in a gap checks the answer */
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-gap]") && !e.target.disabled) { e.preventDefault(); checkQ(); } });

/* On the Mac, the local server also keeps a daily copy in the Score backups folder. */
const onMac = inApp || ["localhost", "127.0.0.1"].includes(location.hostname) && !/Electron|Claude/.test(navigator.userAgent || "") && !navigator.webdriver;
const browserName = () => { if (inApp) return "App"; const u = navigator.userAgent || ""; return /Firefox/.test(u) ? "Firefox" : /Chrome/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "Browser"; };
let lastCopy = "", copies = null;
async function macCopy() {
  if (!onMac || !(hasWork(S.sess) || S.hist.length)) return; const t = JSON.stringify(S); if (t === lastCopy) return;
  try { const r = await fetch(`scores/${browserName()} ${ymd()}.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: t, keepalive: t.length < 6e4 }); if (r.ok) lastCopy = t; } catch { }
}
if (onMac) { setInterval(macCopy, 60e3); document.addEventListener("visibilitychange", () => { if (document.hidden) macCopy(); }); setTimeout(macCopy, 4000); }
async function showCopies() {
  if (!onMac) return; try { const r = await fetch("scores"); copies = r.ok ? await r.json() : null; } catch { copies = null; }
  const e = $("#maccopies"); if (!e || !copies || !copies.length) return;
  e.innerHTML = `<p>This Mac also keeps a copy for each day.</p><div class="row" style="margin-bottom:14px"><select id="whichcopy" aria-label="Saved copy">${copies.map(c => `<option value="${esc(c.name)}">${nice(c.name.slice(-15, -5))}, ${c.name.split(" ")[0]}, ${plural(c.sessions, "session")}</option>`).join("")}</select><button class="btn" data-act="usecopy">Restore this copy</button></div>`;
}
/* scores gone, but this Mac has a copy: say so on the front page */
async function offerCopy() { if (!onMac || hasWork(S.sess) || S.hist.length) return; try { const l = await (await fetch("scores")).json(), c = l.sort((a, b) => b.sessions - a.sessions)[0]; if (c && c.sessions && route().name === "home") $("#main").insertAdjacentHTML("afterbegin", `<div class="note"><p>There are no scores in this ${inApp ? "app" : "browser"}, but this Mac has a copy from ${nice(c.name.slice(-15, -5))} with ${plural(c.sessions, "session")}.</p><button class="btn" data-act="usecopy" data-f="${esc(c.name)}">Restore it</button></div>`); } catch { } }

if (S.hist.length && navigator.storage && navigator.storage.persist && !/Firefox/.test(agent)) navigator.storage.persist().catch(() => { });      // Firefox would show a pop-up
rollover(); countOldSets(); render(false); offerCopy();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => { });
autoPacks();
