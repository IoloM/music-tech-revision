"use strict";
/* Real past papers. The PDFs and audio are files the user adds; they're kept in this browser and never uploaded. */

const inApp = location.protocol === "musictech:";      // the Mac app, made by build.sh
/* ───────── files on this device ───────── */
const PDB = {
  open: () => PDB.p || (PDB.p = new Promise((ok, no) => { const r = indexedDB.open("mt9-papers", 1); r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => { PDB.p = null; no(r.error); }; })),
  run: async (mode, f) => { const d = await PDB.open(); return new Promise((ok, no) => { const t = d.transaction("files", mode), r = f(t.objectStore("files")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); }); },
};
/* ids: 2019-3/Q  question paper, M mark scheme, E examiner report, R booklet, T1–T6 tracks, A:name question audio, B:name mark scheme audio */
let pfiles = new Set(), pready = null; const purls = {};
const loadPaperFiles = () => pready || (pready = PDB.run("readonly", s => s.getAllKeys()).then(k => { pfiles = new Set(k); }).catch(() => { pready = null; }));
const has = id => pfiles.has(id);
const under = p => [...pfiles].filter(i => i.startsWith(p)).sort();
async function fileURL(id) { if (!purls[id]) { const f = await PDB.run("readonly", s => s.get(id)); purls[id] = URL.createObjectURL(asBlob(f)); } return purls[id]; }
const MIME = { wav: "audio/wav", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", aif: "audio/aiff", aiff: "audio/aiff", flac: "audio/flac", ogg: "audio/ogg", pdf: "application/pdf", mid: "audio/midi" };
const extOf = n => (n.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();

/* zip reader: the packs, and Pearson's own zips */
async function* unzip(file) {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer());
  let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip");
  const n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), off = tail.getUint32(e + 16, true);
  const d = new DataView(await file.slice(off, off + size).arrayBuffer()), dec = new TextDecoder();
  for (let i = 0, p = 0; i < n; i++) {
    const method = d.getUint16(p + 10, true), clen = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), at = d.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(d.buffer, p + 46, nl)); p += 46 + nl + xl + cl;
    if (name.endsWith("/")) continue;
    yield { name, async blob() {
      const h = new DataView(await file.slice(at, at + 30).arrayBuffer()), s = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(s, s + clen), type = MIME[extOf(name)] || "";
      if (method === 0) return new Blob([await raw.arrayBuffer()], { type });
      if (typeof DecompressionStream === "undefined") throw new Error("old browser");
      return new Blob([await new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()], { type });
    } };
  }
}
const plain = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\bpt\b/g, "part").trim();
/* a loose song file: match it on artist and title */
function matchSong(name, only) {
  const f = plain(name.replace(/\.[^.]+$/, "")), words = new Set(f.split(" ")), core = f.replace(/^\d+ /, ""), out = [];
  for (const x of Object.values(EXAMS)) if (x.songs && (!only || x.k === only)) x.songs.forEach((s, i) => {
    const title = plain(s.title.replace(/\([^)]*\)/g, "")), artist = plain(s.artist).split(" ").filter(w => w.length > 1 && !["the", "ft", "and", "vs"].includes(w));
    if (!(" " + f + " ").includes(" " + title + " ")) return;
    const hits = artist.filter(w => words.has(w)).length; if (!hits && core !== title) return;
    out.push({ id: `${x.k}/T${i + 1}`, score: hits / artist.length + (s.year && words.has(s.year) ? .5 : 0) });
  });
  out.sort((a, b) => b.score - a.score);
  return out.length && (out.length === 1 || out[0].score > out[1].score) ? out[0].id : null;
}
/* work out what a file is from its name; `only` is the paper page it was added on */
function identify(path, only) {
  const name = path.split("/").pop(), ext = extOf(name); if (/__MACOSX/.test(path) || name.startsWith(".") || !MIME[ext]) return "";
  if (/9mt[0o]/i.test(path)) return "";      // full A level, a different exam
  const y = (path.match(/(?<!\d)20(?:1[89]|2\d)(?=\D|\d{4}\D|$)/) || [])[0], c = (path.match(/8mt[0o][ _-]*0?([34])/i) || path.match(/\bC([34])\b/i) || path.match(/(?:paper|component)[ _-]*0?([34])/i) || [])[1];
  const k = y && c ? `${y}-${c}` : only;
  if (EXAMS[k]) {
    if (ext === "pdf") { const t = /resource|booklet|[-_]rb[-_]/i.test(name) ? "R" : /mark.?scheme|rms|msc/i.test(name) ? "M" : /report|[-_]pe?r?f[-_]/i.test(name) ? "E" : /question|[-_]que[-_]/i.test(name) ? "Q" : ""; return t && `${k}/${t}`; }
    if (EXAMS[k].c === 3) { const t = (name.match(/track[ _-]*([1-6])/i) || [])[1]; if (t) return `${k}/T${t}`; }
    else return `${k}/${/(^|[^a-z])ms([^a-z]|$)|mark.?scheme/i.test(path) ? "B" : "A"}:${name}`;
  }
  return ext === "pdf" || ext === "mid" ? "" : matchSong(name, only) || matchSong(name) || "";
}
async function putFile(id, blob) {
  await putBlob(PDB.run, { id, blob }); pfiles.add(id);
  if (purls[id]) { URL.revokeObjectURL(purls[id]); delete purls[id]; } delete docs[id];
}
async function addFiles(list, only, say) {
  const added = new Set(), unknown = []; let n = 0, full = 0;
  const put = async (id, blob) => { await putFile(id, blob); added.add(id.split("/")[0]); say(`Adding files… ${++n} done`); };
  const zip = async (f, path) => { let some = false; for await (const e of unzip(f)) { const p = path + "/" + e.name; if (extOf(e.name) === "zip" && !/__MACOSX/.test(p)) { some = await zip(await e.blob(), p) || some; continue; } const id = identify(p, only); if (id) { await put(id, await e.blob()); some = true; } } return some; };
  await loadPaperFiles(); try { await navigator.storage?.persist?.(); } catch { }
  for (const f of list) {
    const path = f.webkitRelativePath || f.name;
    if (/9mt[0o]/i.test(path)) { full++; continue; }
    if (extOf(f.name) === "zip") { if (!await zip(f, path)) unknown.push(f.name); }
    else if (!f.name.startsWith(".") && extOf(f.name) !== "txt") { const id = identify(path, only); if (id) await put(id, new Blob([f], { type: MIME[extOf(f.name)] })); else unknown.push(f.name); }
  }
  return { n, added, unknown, full };
}

/* On the Mac that holds the packs (the local server), load new or changed ones without being asked. */
let packMsg = "";
const packSay = t => { packMsg = t; const e = $("#packmsg"); if (e) { e.textContent = t; e.hidden = !t; } };
async function autoPacks() {
  if (!inApp && !["localhost", "127.0.0.1"].includes(location.hostname)) return;
  let list, seen = {}; try { const r = await fetch("packs/index.json"); if (!r.ok) return; list = await r.json(); } catch { return; }
  try { seen = JSON.parse(localStorage.getItem("mt9.packs")) || {}; } catch { }
  const todo = list.filter(p => seen[p.name] !== p.v); if (!todo.length) return;
  try {
    for (const [i, p] of todo.entries()) {
      packSay(`Loading your papers and songs: ${i + 1} of ${todo.length}…`);
      const r = await fetch("packs/" + encodeURIComponent(p.name)); if (!r.ok) throw 0;
      await addFiles([new File([await r.blob()], p.name)], null, () => { });
      seen[p.name] = p.v; localStorage.setItem("mt9.packs", JSON.stringify(seen));
      if (route().name === "papers" && !document.activeElement?.closest("form")) render(false);
    }
    packSay(""); toast("All papers and songs are ready"); if (["papers", "paper"].includes(route().name)) render(false);
  } catch { packSay("Some papers didn't load. Refresh the page to try again."); }
}

/* ───────── PDF pane ───────── */
let pdfLib = null, pdfWorker = null; const docs = {}; let zoom = 1, paneTok = 0;
const getLib = () => pdfLib || (pdfLib = import("./vendor/pdf.min.mjs").then(m => { m.GlobalWorkerOptions.workerSrc = new URL("vendor/pdf.worker.min.mjs", document.baseURI).href; pdfWorker = new m.PDFWorker(); return m; }).catch(e => { pdfLib = null; throw e; }));
const getDoc = id => docs[id] || (docs[id] = (async () => { const lib = await getLib(), f = await PDB.run("readonly", s => s.get(id)); return lib.getDocument({ data: await asBlob(f).arrayBuffer(), worker: pdfWorker, isEvalSupported: false, standardFontDataUrl: new URL("vendor/fonts/", document.baseURI).href }).promise; })().catch(e => { delete docs[id]; throw e; }));
const DOCN = { Q: "Question paper", M: "Mark scheme", E: "Examiner report", R: "Booklet" };
async function showDoc(t, page) {
  const host = $("#pdf"); if (!host) return;
  const { x } = cur(), id = `${x.k}/${t}`, tok = ++paneTok;
  host.dataset.t = t; $$("[data-act=doc]").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === t));
  if (!has(id)) { host.innerHTML = `<div class="pad"><p>The ${DOCN[t].toLowerCase()} isn't on this device yet.</p><div class="row">${addBtn(x.k, "Add files")}${x.urls[t] ? `<a class="btn" href="${x.urls[t]}#page=${page || 1}" target="_blank" rel="noopener">Open it on Pearson's site</a>` : ""}</div></div>`; return; }
  host.innerHTML = `<p class="pad">Opening…</p>`;
  try {
    const doc = await getDoc(id), first = await doc.getPage(1), v = first.getViewport({ scale: 1 }); if (tok !== paneTok) return;
    host.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `<div class="pg" data-n="${i + 1}" style="width:${zoom * 100}%;aspect-ratio:${v.width}/${v.height}" role="img" aria-label="Page ${i + 1} of ${doc.numPages}"></div>`).join("");
    const draw = async el => {
      if (el.dataset.on) return; el.dataset.on = 1;
      const p = await doc.getPage(+el.dataset.n), b = p.getViewport({ scale: 1 }), w = el.clientWidth; if (!w) { delete el.dataset.on; return; }
      const vp = p.getViewport({ scale: w / b.width * Math.min(2.5, devicePixelRatio || 1) }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
      el.style.aspectRatio = `${b.width}/${b.height}`; await p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; el.replaceChildren(c);
    };
    const go = $(`.pg[data-n="${page || 1}"]`, host); host.scrollTop = go ? go.offsetTop : 0;
    if (go) await draw(go).catch(() => { }); if (tok !== paneTok) return;
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) draw(e.target).catch(() => { }); }), { root: host, rootMargin: "400px" });
    $$(".pg", host).forEach(p => io.observe(p));
  } catch { if (tok === paneTok) host.innerHTML = `<div class="pad"><p>That PDF wouldn't open here.</p><a class="btn" href="${await fileURL(id)}" target="_blank">Open it in a new tab</a></div>`; }
}

/* ───────── attempts ─────────  key "2019-3" is the whole paper, "2019-3-2" is Question 2 alone */
const parseKey = a => { const m = String(a).match(/^(\d{4}-[34])(?:-([1-6]))?$/); return m && EXAMS[m[1]] ? { key: a, x: EXAMS[m[1]], whole: !m[2], qs: m[2] ? [EXAMS[m[1]].q[m[2] - 1]] : EXAMS[m[1]].q } : null; };
const cur = () => parseKey(route().arg);
const att = k => S.att[k];
const pid = (q, p) => `${q.n}.${p.id}`;
const allParts = r => r.qs.flatMap(q => q.parts.map(p => ({ q, p, id: pid(q, p) })));
const lastScore = (x, q) => { const r = q.parts.map(p => S.q[`PP:${x.k}:${pid(q, p)}`]).filter(Boolean); return r.length ? [r.reduce((a, v) => a + v.got, 0), r.reduce((a, v) => a + v.max, 0)] : null; };
const clockText = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), z = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${z}` : `${m}:${z}`; };
function startAttempt(key) { S.att[key] = { state: "sit", s: 0, ans: {}, got: {}, qn: parseKey(key).qs[0].n, at: Date.now() }; }
/* The paper clock runs on real time, because Component 4 is done in another app. A long gap (laptop asleep) is asked about. */
const AWAY = 300; let exSave = 0;
function runClock(on) { const k = route().arg; S.run = on ? { k, last: Date.now() } : null; save(); drawExam(); }
setInterval(() => {
  const r = S.run, a = r && att(r.k); if (!a || sitHere !== r.k) return;      // only the tab showing the paper counts
  const now = Date.now(), gap = (now - r.last) / 1000;
  if (gap > AWAY) { a.away = Math.round(gap); S.run = null; save(); if (route().name === "sit") { drawExam(); } return; }
  a.s += gap; r.last = now; if (document.hidden || ++exSave % 5 === 0) save(); drawExam();
}, 1000);
function drawExam() {
  const e = $("#xclock"); if (!e) return; const c = cur(), a = att(c.key); if (!a) return;
  const left = c.x.mins * 60 - a.s; e.textContent = !c.whole ? clockText(a.s) : left >= 0 ? `${clockText(left)} left` : `${clockText(-left)} over`;
  e.classList.toggle("late", c.whole && left < 0); const b = $("[data-act=xpause]"); if (b) b.textContent = S.run ? "Pause" : a.s ? "Resume" : "Start";
  const w = $("#xaway"); if (w) w.innerHTML = a.away ? `<div class="note"><p>The clock stopped because this page was asleep for ${plural(Math.round(a.away / 60), "minute")}. Were you still working?</p><div class="row"><button class="btn" data-act="away" data-y="1">Yes, count it</button><button class="btn" data-act="away">No</button></div></div>` : "";
}

/* ───────── pages ───────── */
const addBtn = (k, text, main, one) => `<label class="btn ${main ? "main" : ""}" style="cursor:pointer">${text}<input type="file" multiple data-paperfile data-k="${k || ""}" ${one ? `data-one="${one}" accept="audio/*"` : ""} style="position:absolute;width:1px;height:1px;opacity:0"></label>`;
const audioReady = x => x.c === 3 ? [1, 2, 3, 4, 5, 6].filter(t => has(`${x.k}/T${t}`)).length : under(`${x.k}/A:`).length;
function readyText(x) {
  const q = has(x.k + "/Q") && has(x.k + "/M"), n = audioReady(x), aud = x.c === 3 ? (n === 6 ? "all 6 tracks" : n ? `${n} of 6 tracks` : "no audio") : n ? "audio files" : "no audio";
  return q || n ? `${q ? "Paper" : "No paper"}, ${aud}` : "Not added yet";
}
function viewPapers() {
  const log = everySession().flatMap(s => s.papers.map(p => ({ ...p, date: s.date }))).reverse(), yr = new Date().getFullYear(), years = []; for (let y = yr; y >= 2018; y--) years.push(y);
  const best = {}; log.filter(p => paperMax(p) === PAPERS[p.c].max).forEach(p => { const k = `${p.y}-${p.c}`; best[k] = Math.max(best[k] || 0, p.mark); });
  const cell = k => { const x = EXAMS[k], a = att(k), busy = a && a.state !== "done", dn = x.q.filter(q => singleDone(x, q)).length; return `<a class="sitting" href="#/paper/${k}"><b>Component ${x.c}</b><span>${best[k] !== undefined ? `Best ${best[k]}/${PAPERS[x.c].max}, grade ${gradeFor(x.c, x.y, best[k])}${busy && a.s >= 60 ? ", another try in progress" : ""}` : busy && (a.s >= 60 || !dn) ? `In progress, ${Math.round(a.s / 60)} min` : dn ? `${dn} of ${x.q.length} questions done` : "Not done yet"}</span><small>${[...LET].map((l, i) => `${l}&nbsp;${GB[x.y][x.c][i]}`).join(" · ")}</small><small>${readyText(x)}</small></a>`; };
  const files = `<section class="card"><h2>Your paper files</h2><p id="packmsg" role="status" class="gap" ${packMsg ? "" : "hidden"}>${packMsg}</p><p class="gap">Choose the pack files (one for each year), Pearson's own zips, or MP3s. They stay on this device and work offline.</p><div class="row">${addBtn("", "Add files", !pfiles.size)}${pfiles.size ? `<button class="btn bare" data-act="clearfiles">Remove all files</button>` : ""}</div><p id="addmsg" role="status" class="gap" hidden></p></section>`;
  return `<h1>Past papers</h1><p class="lead">Every public AS paper (8MT0), 2018 to 2025. Sit one against the clock, or pick out single questions.</p>
  ${viewGrades()}${pfiles.size ? "" : files}
  ${[2025, 2024, 2023, 2022, 2019, 2018].map(y => `<section class="year"><h2>${EXAMS[y + "-3"].when}</h2><div class="sittings">${cell(y + "-3")}${cell(y + "-4")}</div></section>`).join("")}
  ${pfiles.size ? files : ""}${boundaryTable()}
  <details class="card"><summary>2026 papers, and missing audio</summary><p class="gap">Pearson keeps the 2026 papers and the 2023–2025 audio behind a teacher login, so ask your teacher for those. It published no AS papers for 2020 or 2021. Schools often save the newest paper for a mock. Their zips load here with Add files.</p></details>
  <details class="card" ${log.length ? "" : ""}><summary>Log a paper you did somewhere else</summary><form class="gap" data-form="paper" novalidate><div class="form"><label>Component<select name="c">${[3, 4].map(c => `<option value="${c}" ${PF.c === c ? "selected" : ""}>${c}: ${PAPERS[c].title}</option>`).join("")}</select></label>
  <label>Year<select name="y">${years.map(y => `<option ${PF.y === y ? "selected" : ""}>${y}</option>`).join("")}</select></label>
  <label><span id="mlab">Mark out of ${PAPERS[PF.c].max}</span><input type="number" name="mark" min="0" max="${PAPERS[PF.c].max}" inputmode="numeric"></label><label>Minutes taken<input type="number" name="mins" min="1" max="600" inputmode="numeric"></label><button class="btn main">Log paper</button></div><p class="err" role="alert" id="perr"></p></form></details>
  ${log.length ? `<section class="card"><h2>Papers logged</h2><div class="scroll"><table><tr><th>Paper</th><th>Date</th><th class="n">Minutes</th><th class="n">Mark</th><th class="n">%</th><th class="n">Grade</th></tr>${log.map(p => `<tr><td>C${p.c} ${p.y}</td><td>${nice(p.date)}</td><td class="n">${p.mins}</td><td class="n">${p.mark}/${paperMax(p)}</td><td class="n">${pct(p.mark, paperMax(p))}%</td><td class="n">${paperMax(p) === PAPERS[p.c].max && gradeFor(p.c, p.y, p.mark) || "–"}</td></tr>`).join("")}</table></div></section>` : ""}`;
}
function viewPaper(k) {
  const x = EXAMS[k]; if (!x) return `<h1>Paper not found</h1><a class="btn main gap" href="#/papers">Back to papers</a>`;
  const a = att(k), busy = a && (a.state === "mark" || a.state === "sit" && (a.s > 0 || Object.keys(a.ans).length > 0)), links = [["Q", "Question paper"], ["R", "Booklet"], ["M", "Mark scheme"], ["E", "Examiner report"], ["A", x.c === 3 ? "Audio (about 300 MB)" : "Question audio"], ["B", "Mark scheme audio"]].filter(([t]) => x.urls[t]);
  const marks = everySession().flatMap(s => s.papers).filter(p => p.c === x.c && p.y === x.y && paperMax(p) === PAPERS[x.c].max).map(p => p.mark);
  const missing = x.songs ? x.songs.map((s, i) => [s, i + 1]).filter(([, t]) => !has(`${k}/T${t}`)) : [];
  return `<p class="lead"><a href="#/papers">Past papers</a></p><h1>${x.when}, Component ${x.c}</h1><p class="lead">${PAPERS[x.c].title}. ${PAPERS[x.c].max} marks, ${PAPERS[x.c].time}. Now on this device: ${readyText(x).toLowerCase()}.</p>
  <div class="row"><a class="btn main" href="#/sit/${k}">${busy ? "Carry on with this paper" : a && a.state === "done" ? "Open your marked paper" : "Sit the whole paper"}</a>${busy || a && a.state === "done" ? `<button class="btn" data-act="again" data-k="${k}">Start again</button>` : ""}${addBtn(k, "Add files")}</div><p id="addmsg" role="status" class="gap" hidden></p>
  ${x.c === 4 && x.locked && !under(k + "/A:").length ? `<div class="note"><p>The audio for this paper is only available to teachers, and there's no substitute for it. You can still do the written questions. Ask your teacher for “8MT0 04 Question Paper Audio ${x.y}”${x.noFigure ? " and the resource booklet, which has the picture for the essay" : ""}, then add them here.</p></div>` : ""}
  ${missing.length ? `<section class="card"><h2>Missing tracks</h2><p class="gap">${x.locked ? "The official audio for this paper isn't public, so use your own copies. Timings in the questions may be slightly out if your version is different." : `Add the ${x.y} pack, or add the tracks one at a time.`}</p><ul class="plain">${missing.map(([s, t]) => `<li><span>${t}. ${esc(s.artist)}: ${esc(s.title)}${s.year ? ` (${s.year})` : ""}</span>${addBtn(k, "Add", false, `${k}/T${t}`)}</li>`).join("")}</ul></section>` : ""}
  ${boundaryCard(x.c, x.y, marks.length ? Math.max(...marks) : undefined)}
  <h2 class="gap" style="margin-top:30px">One question at a time</h2><ul class="strips" style="margin-top:12px">${x.q.map(q => { const l = lastScore(x, q), o = att(`${k}-${q.n}`), on = o && (o.state === "mark" || o.state === "sit" && (o.s > 0 || Object.keys(o.ans).length > 0)); return `<li class="strip"><span class="name"><b>${q.n}. ${esc(q.name)}</b><small>${[...new Set(q.parts.map(p => shortName(p.t).replace(/^AoS\d — /, "")))].slice(0, 3).join(", ")}</small></span><span class="meter">${l ? `${l[0]}/${l[1]} last time` : plural(q.m, "mark")}</span><span></span><div class="acts row"><a class="btn" href="#/sit/${k}-${q.n}" data-act="one" data-k="${k}-${q.n}">${on ? "Carry on" : l ? "Do again" : "Start"}</a></div></li>`; }).join("")}</ul>
  <section class="card"><h2>On Pearson's site</h2><ul class="toc" style="margin-top:10px">${links.map(([t, n]) => `<li><a href="${x.urls[t]}" target="_blank" rel="noopener">${n}</a></li>`).join("")}</ul>${x.urls.E ? "" : `<p class="dimt">The examiner report for this paper is only available to teachers.</p>`}</section>`;
}
const player = (id, name, save) => /\.mid$/i.test(id) ? `<div class="trk"><b>${esc(name)}</b><a class="btn" data-save="${esc(id)}" download="${esc(name)}">Save</a></div>` : `<div class="trk"><b>${esc(name)}</b><audio controls preload="none" data-file="${esc(id)}"></audio>${save ? `<a class="btn" data-save="${esc(id)}" download="${esc(name)}">Save</a>` : ""}</div>`;
function sounds(x, q, marking) {
  if (x.c === 3) return q.tracks.map(t => { const s = x.songs[t - 1], id = `${x.k}/T${t}`, n = `Track ${t}. ${s.artist}: ${s.title}${s.year ? ` (${s.year})` : ""}`; return has(id) ? player(id, n) : `<div class="trk"><b>${esc(n)}</b><span class="dimt">Not on this device.</span>${addBtn(x.k, "Add this track", false, id)}</div>`; }).join("");
  const f = under(x.k + "/A:"), b = marking ? under(x.k + "/B:").filter(i => new RegExp(`q${q.n}(?!\\d)`, "i").test(i)) : [];
  return `${b.length ? `<h3>How it should sound</h3>${b.map(i => player(i, i.split(":")[1])).join("")}` : ""}
   ${f.length ? `<details ${q.n === 1 && !marking ? "open" : ""}><summary>Audio and MIDI files for Logic</summary>${f.map(i => player(i, i.split(":")[1], true)).join("")}</details>` : `<p class="dimt">The audio for this paper isn't on this device.</p>`}`;
}
function partRow(c, a, q, p) {
  const id = pid(q, p), ans = a.ans[id] || "", long = p.m >= 8, head = `<h3><span>${partName(p.id) || (p.id.length > 1 ? "" : "Question " + q.n)} ${esc(p.label)}</span><em>${plural(p.m, "mark")}</em></h3>`;
  const how = p.kind === "draw" ? "Draw this one on paper." : p.kind === "daw" ? "Do this in Logic and bounce it." : "";
  if (a.state === "sit") return `<div class="part">${head}${how ? `<label class="chk"><input type="checkbox" data-did="${id}" ${ans ? "checked" : ""}>${how} Tick when it's done.</label>` : `<textarea data-ans="${id}" aria-label="Answer to ${partName(p.id) || q.n}" class="${long ? "long" : p.m < 3 ? "tiny" : ""}">${esc(ans)}</textarea>`}</div>`;
  const g = a.got[id], lock = a.state === "done";
  return `<div class="part">${head}<div class="yours">${how ? (ans ? how.replace(/^Draw this one/, "You drew this one").replace(/^Do this in Logic and bounce it/, "You did this in Logic") : "You didn't tick this one as done.") : ans ? esc(ans) : "No answer"}</div>${long && ans && a.state === "mark" ? essayCheck(ans, p.m, x5(c.x, q)) : ""}
   ${lock ? `<p class="got">${g === "skip" ? "Not done" : `${g} out of ${p.m}`}</p>` : `<div class="marks" role="group" aria-label="Mark for ${partName(p.id) || q.n}">${p.m > 9 ? `<label>Mark out of ${p.m} <input type="number" min="0" max="${p.m}" inputmode="numeric" data-gotn="${id}" data-max="${p.m}" value="${typeof g === "number" ? g : ""}"></label>` : Array.from({ length: p.m + 1 }, (_, i) => `<button data-act="got" data-id="${id}" data-v="${i}" aria-pressed="${g === i}">${i}</button>`).join("")}${c.whole ? "" : `<button data-act="got" data-id="${id}" data-v="skip" aria-pressed="${g === "skip"}">Didn't do it</button>`}</div>`}</div>`;
}
const x5 = (x, q) => x.c === 3 && q.n === 5;
const totals = (c, a) => { let got = 0, max = 0, left = 0; allParts(c).forEach(({ p, id }) => { const g = a.got[id]; if (g === undefined) left++; else if (g !== "skip") { got += g; max += p.m; } }); return { got, max, left }; };
function viewSit(key) {
  const c = parseKey(key); if (!c) return viewPaper("");
  if (!att(key)) { startAttempt(key); save(); }
  const a = att(key), x = c.x, q = c.qs.find(q => q.n === a.qn) || c.qs[0], i = c.qs.indexOf(q), marking = a.state !== "sit", tabs = ["Q", ...(x.urls.R || has(x.k + "/R") ? ["R"] : []), ...(marking ? ["M", ...(x.urls.E ? ["E"] : [])] : [])];
  const t = totals(c, a);
  return `<div class="xbar"><a href="#/paper/${x.k}">${x.when}, C${x.c}</a>${c.whole ? `<div class="qtabs" role="group" aria-label="Question">${c.qs.map(y => `<button data-act="goq" data-n="${y.n}" aria-pressed="${y === q}" aria-label="Question ${y.n}">${y.n}</button>`).join("")}</div>` : ""}
   ${a.state === "sit" ? `<span id="xclock" role="timer"></span><button class="btn" data-act="xpause">Start</button>` : `<span id="xtot" class="tot">${totText(a, t)}</span>`}
   <div class="seg" role="group" aria-label="Show"><button data-act="side" data-v="pdf" aria-pressed="true">Paper</button><button data-act="side" data-v="ans" aria-pressed="false">${marking ? "Marks" : "Answers"}</button></div></div>
  <div id="xaway"></div>
  <div class="sit" data-side="pdf"><section class="pane" aria-label="Paper"><div class="ptools"><div class="seg always">${tabs.map(d => `<button data-act="doc" data-t="${d}" aria-pressed="false">${DOCN[d]}</button>`).join("")}</div><span><button class="btn bare" data-act="zoom" data-d="-1" aria-label="Smaller">−</button><button class="btn bare" data-act="zoom" data-d="1" aria-label="Bigger">+</button></span></div><div id="pdf" tabindex="0"></div></section>
  <section class="answers"><h1>Question ${q.n}</h1><p class="lead">${esc(q.name)}. ${plural(q.m, "mark")}.</p>
   ${x.c === 4 && !marking && q.n === 1 ? `<div class="note"><p><b>Before you start:</b> make a new Logic project at 44.1 kHz, 16 bit and ${x.bpm} bpm. Put ${x.first} on a track at bar 1.</p></div>` : ""}
   ${marking && a.state !== "done" ? `<p>Compare each answer with the mark scheme and give yourself a mark.</p>` : ""}
   ${x.noFigure && q.n === 6 ? `<div class="note"><p>This essay is about a picture in a separate booklet that only teachers can download. Ask yours for the ${x.y} 8MT0 04 resource booklet before you try it.</p></div>` : ""}
   <div class="sounds">${sounds(x, q, marking)}</div>
   ${q.parts.map(p => partRow(c, a, q, p)).join("")}
   <div class="row gap">${i > 0 ? `<button class="btn" data-act="goq" data-n="${c.qs[i - 1].n}">Question ${c.qs[i - 1].n}</button>` : ""}${i < c.qs.length - 1 ? `<button class="btn ${a.state === "done" ? "" : "main"}" data-act="goq" data-n="${c.qs[i + 1].n}">Question ${c.qs[i + 1].n}</button>` : ""}
    ${a.state === "sit" && i === c.qs.length - 1 ? `<button class="btn main" data-act="tomark">Finish and mark it</button>` : ""}</div>
   ${a.state === "sit" && i < c.qs.length - 1 ? `<button class="btn bare gap" data-act="tomark">Finish the paper now</button>` : ""}
   ${a.state === "mark" && i === c.qs.length - 1 ? `<div class="card"><h2>Save your marks</h2><div class="form gap">${c.whole ? `<label>Minutes taken<input type="number" id="xmins" min="1" max="600" inputmode="numeric" value="${a.mins || Math.max(1, Math.round(a.s / 60))}"></label>` : ""}<button class="btn main" data-act="savemarks">Save ${c.whole ? "paper" : "marks"}</button></div><p class="err" role="alert" id="xerr"></p><button class="btn bare" data-act="backsit">Go back to my answers</button></div>` : ""}
   ${a.state === "done" ? `<div class="card"><h2>${t.got} out of ${t.max}${t.max ? ` (${pct(t.got, t.max)}%)` : ""}</h2>${c.whole ? `<p class="gap"><b>Grade ${gradeFor(x.c, x.y, t.got)}.</b> ${nextText(toNext(t.got, GB[x.y][x.c]))}.</p>` : ""}<p class="gap">Saved to this session, ready for your planner summary.</p><div class="row"><a class="btn main" href="#/paper/${x.k}">Back to this paper</a><a class="btn" href="#/session">See session</a></div></div>` : ""}
  </section></div>`;
}
const totText = (a, t) => `${t.got}/${t.max}${a.state === "done" || !t.left ? "" : `, ${plural(t.left, "part")} left`}`;
/* after a sit page is drawn: open the right PDF page and connect the audio */
function afterSit() {
  const c = cur(), a = att(c.key), q = c.qs.find(q => q.n === a.qn) || c.qs[0];
  showDoc(a.state === "sit" ? "Q" : "M", a.state === "sit" ? q.qp : q.ms); drawExam();
  $$("[data-save]").forEach(async l => { l.href = await fileURL(l.dataset.save); });
  $$("audio[data-file]").forEach(async l => { l.src = await fileURL(l.dataset.file).catch(() => ""); });
}
/* Every question of a paper done one at a time adds up to the whole paper. "Didn't do it" scores 0, as it would in the exam.
   S.sets remembers which attempts have been counted, so a paper is only logged again when every question has been redone. */
function singleDone(x, q) {
  const a = att(`${x.k}-${q.n}`), s = a ? a.s : 0;
  if (a && a.state === "done") return { id: a.at, at: a.at, s, mark: q.parts.reduce((n, p) => n + (+a.got[pid(q, p)] || 0), 0) };
  /* reopened since it was marked: use the saved marks, unless they could have come from a logged whole paper */
  if (everySession().some(h => h.papers.some(p => p.c === x.c && p.y === x.y))) return null;
  const r = q.parts.map(p => S.q[`PP:${x.k}:${pid(q, p)}`]).filter(Boolean); if (!r.length) return null;
  const at = Math.max(...r.map(v => v.at)); return { id: "m" + at, at, s: 0, mark: r.reduce((n, v) => n + v.got, 0) };
}
function countSet(k) {
  const x = EXAMS[k], ds = x.q.map(q => singleDone(x, q)); if (ds.some(d => !d)) return null;
  const sets = S.sets || (S.sets = {}), old = sets[k] || []; if (ds.some(d => old.includes(d.id))) return null;
  rollover(); const s = sess(), max = PAPERS[x.c].max, mark = ds.reduce((n, d) => n + d.mark, 0), secs = ds.reduce((n, d) => n + d.s, 0); let before = 0;
  ds.forEach((d, i) => {
    if (d.at < s.start) before += d.s;        // already counted in an earlier session
    else { const r = s.topics[x.q[i].parts[0].t]; if (r) r.s -= Math.min(r.s, d.s); }   // move the time from the topic to the paper
  });
  const mins = Math.max(1, Math.round(secs / 60)); sets[k] = ds.map(d => d.id);
  s.papers.push({ c: x.c, y: x.y, mark, mins, max, pre: Math.min(mins, Math.round(before / 60)) }); touch(s); save(); return { mark, max };
}
/* papers finished this way before the app counted them */
function countOldSets() { const n = Object.keys(EXAMS).filter(k => countSet(k)); if (n.length) setTimeout(() => toast(`${n.map(k => `C${k.slice(5)} ${k.slice(0, 4)}`).join(", ")} logged as a whole paper`), 300); }
const PA = {
  goq(b) { att(route().arg).qn = +b.dataset.n; save(); render(); },
  one(b) { const k = b.dataset.k; if (att(k) && att(k).state === "done") { startAttempt(k); save(); } },
  again(b) { if (!confirm("Start this paper again? Your typed answers for it will be cleared. Logged marks stay in your history.")) return; startAttempt(b.dataset.k); save(); location.hash = "#/sit/" + b.dataset.k; },
  xpause() { const a = att(route().arg); delete a.away; runClock(!S.run); },
  away(b) { const a = att(route().arg); if (b.dataset.y) a.s += a.away; delete a.away; runClock(true); },
  doc(b) { const c = cur(), a = att(c.key), q = c.qs.find(q => q.n === a.qn) || c.qs[0]; showDoc(b.dataset.t, { Q: q.qp, M: q.ms }[b.dataset.t] || 1); },
  zoom(b) { zoom = Math.min(2.5, Math.max(1, zoom + .3 * b.dataset.d)); const h = $("#pdf"), top = [...$$(".pg", h)].find(p => p.offsetTop + p.offsetHeight > h.scrollTop); showDoc(h.dataset.t, top ? +top.dataset.n : 1); },
  side(b) { $(".sit").dataset.side = b.dataset.v; $$("[data-act=side]").forEach(x => x.setAttribute("aria-pressed", x === b)); const h = $("#pdf"); if (b.dataset.v === "pdf" && !$("canvas", h)) PA.doc({ dataset: { t: h.dataset.t } }); scrollTo(0, 0); },
  tomark() { const c = cur(), a = att(c.key), empty = allParts(c).filter(({ id }) => !a.ans[id]).length; if (empty && !confirm(`${plural(empty, "part")} without an answer. Finish and go to the mark scheme?`)) return; S.run = null; a.state = "mark"; a.qn = c.qs[0].n; save(); render(); },
  backsit() { att(route().arg).state = "sit"; save(); render(); },
  got(b) { const a = att(route().arg), v = b.dataset.v; a.got[b.dataset.id] = v === "skip" ? v : +v; save(); $$(`[data-act=got][data-id="${b.dataset.id}"]`).forEach(x => x.setAttribute("aria-pressed", x === b)); syncTot(); },
  savemarks() {
    const c = cur(), a = att(c.key), t = totals(c, a), first = allParts(c).find(({ id }) => a.got[id] === undefined), e = $("#xerr");
    if (first) { e.innerHTML = `${plural(t.left, "part")} still to mark, starting with Question ${first.q.n}${partName(first.p.id) ? " " + partName(first.p.id) : ""}. <button class="btn bare" data-act="zeros">Give the rest 0</button>`; return; }
    if (!t.max) { e.textContent = "Mark at least one part."; return; }
    const mins = c.whole ? clampInt($("#xmins").value, 1, 600) : 0; if (mins === null) { e.textContent = "Enter the minutes, from 1 to 600."; return; }
    rollover(); allParts(c).forEach(({ p, id }) => { if (a.got[id] !== "skip") record(p.t, `PP:${c.x.k}:${id}`, a.got[id], p.m); });
    if (c.whole) { const s = sess(); s.papers.push({ c: c.x.c, y: c.x.y, mark: t.got, mins, max: PAPERS[c.x.c].max }); touch(s); }
    a.state = "done"; a.mins = mins; save(); const set = c.whole ? null : countSet(c.x.k); render(); toast(c.whole ? `C${c.x.c} ${c.x.y} logged, grade ${gradeFor(c.x.c, c.x.y, t.got)}` : set ? `That's the whole paper: ${set.mark}/${set.max}, grade ${gradeFor(c.x.c, c.x.y, set.mark)}` : "Marks saved");
  },
  zeros() { const c = cur(), a = att(c.key); allParts(c).forEach(({ id }) => { if (a.got[id] === undefined) a.got[id] = 0; }); save(); render(false); },
  async clearfiles() { if (!confirm("Remove all the papers and audio from this app? Your own copies, scores and answers aren't affected.")) return; await PDB.run("readwrite", s => s.clear()); pfiles.clear(); Object.keys(purls).forEach(k => { URL.revokeObjectURL(purls[k]); delete purls[k]; }); Object.keys(docs).forEach(k => delete docs[k]); render(false); },
};
function syncTot() { const c = cur(), e = $("#xtot"); if (e) e.textContent = totText(att(c.key), totals(c, att(c.key))); }
/* typing or playing a track starts the clock if it hasn't been started */
function autoClock() { const r = route(), a = r.name === "sit" && att(r.arg); if (a && a.state === "sit" && !S.run && !a.s && !a.away) runClock(true); }
document.addEventListener("play", autoClock, true);
let ansT;
document.addEventListener("input", e => {
  const d = e.target.dataset, a = d.ans || d.did || d.gotn ? att(route().arg) : null; if (!a) return;
  autoClock();
  if (d.ans) { if (e.target.value) a.ans[d.ans] = e.target.value; else delete a.ans[d.ans]; }
  if (d.did) { if (e.target.checked) a.ans[d.did] = "✓"; else delete a.ans[d.did]; }
  if (d.gotn) { const v = clampInt(e.target.value, 0, +d.max); if (v === null) delete a.got[d.gotn]; else a.got[d.gotn] = v; e.target.setAttribute("aria-invalid", v === null && e.target.value !== ""); syncTot(); }
  clearTimeout(ansT); ansT = setTimeout(save, 300);
});
document.addEventListener("change", async e => {
  const x = e.target; if (!("paperfile" in x.dataset) || !x.files.length) return;
  const files = [...x.files], k = x.dataset.k, one = x.dataset.one, m = $("#addmsg"), say = t => { if (m) { m.hidden = false; m.textContent = t; } else toast(t); };
  say("Reading files…"); let msg;
  try {
    if (one) { await loadPaperFiles(); await putFile(one, new Blob([files[0]], { type: MIME[extOf(files[0].name)] || files[0].type })); msg = "Track added."; }
    else { const r = await addFiles(files, k, say); msg = r.full && !r.n && !r.unknown.length ? "That's from the full A level (9MT0). This app only uses AS papers (8MT0)." : r.n ? `Added ${plural(r.n, "file")} for ${[...r.added].sort().map(i => `C${i.slice(5)} ${i.slice(0, 4)}`).join(", ")}.` : "Nothing was added."; if (r.unknown.length) msg += ` Couldn't tell what ${r.unknown.length === 1 ? "this is" : "these are"}: ${r.unknown.slice(0, 6).join(", ")}${r.unknown.length > 6 ? "…" : ""}. For a song, open its paper and use the Add button next to it.`; }
  } catch (err) { msg = err && err.name === "QuotaExceededError" ? "This device is out of space for more files." : err && err.message === "old browser" ? "Update your browser to open this zip." : "Something stopped those files loading. Try one at a time."; }
  await render(false); const n = $("#addmsg"); if (n) { n.hidden = false; n.textContent = msg; } else toast(msg);
});
