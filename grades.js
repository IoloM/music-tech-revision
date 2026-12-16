"use strict";
/* Pearson's own AS grade boundaries (8MT0), from its "Notional Component Grade Boundaries" PDFs for each June.
   Lowest mark for A, B, C, D, E. Component 3 is out of 60 and Component 4 out of 84. AS has no A*. */
const GB = {
  2026: { 3: [34, 29, 25, 21, 17], 4: [50, 43, 37, 31, 25] },
  2025: { 3: [37, 32, 27, 22, 18], 4: [53, 46, 39, 32, 26] },
  2024: { 3: [38, 33, 28, 23, 19], 4: [51, 44, 37, 30, 24] },
  2023: { 3: [38, 32, 27, 22, 17], 4: [50, 43, 36, 30, 24] },
  2022: { 3: [36, 31, 26, 21, 17], 4: [49, 42, 35, 29, 23] },
  2019: { 3: [37, 32, 28, 24, 20], 4: [51, 44, 37, 31, 25] },
  2018: { 3: [35, 30, 26, 22, 18], 4: [55, 48, 41, 35, 29] },
};
/* Whole AS, out of 300: both written papers count x1.25 (75 + 105) and the two coursework components 60 each. */
const GB_AS = [198, 174, 150, 126, 102], GB_NEW = 2026, LET = "ABCDE", PAPER_W = 1.25;
const gradeOf = (mark, b) => { const i = b.findIndex(v => mark >= v); return i < 0 ? "U" : LET[i]; };
const gradeFor = (c, y, mark) => GB[y] ? gradeOf(mark, GB[y][c]) : "";
const toNext = (mark, b) => { const up = [...b].reverse().find(v => v > mark); return up === undefined ? null : { need: Math.ceil(up - mark), g: gradeOf(up, b) }; };
/* Grade points: 0 to 1 is U, 1 to 2 is E, up to 5 to 6 for A. They let papers from easier and harder years be compared. */
const steps = (c, y) => [0, ...[...GB[y][c]].reverse(), PAPERS[c].max];
function toPts(c, y, mark) { const s = steps(c, y); let i = 0; while (i < 5 && mark >= s[i + 1]) i++; return i + (mark - s[i]) / (s[i + 1] - s[i]); }
function fromPts(c, y, p) { const s = steps(c, y), i = Math.min(5, Math.floor(p)); return s[i] + (p - i) * (s[i + 1] - s[i]); }

/* every logged AS paper with boundaries, oldest first; `again` marks a repeat of a paper already done */
function gradedPapers() {
  const seen = new Set();
  return everySession().flatMap(s => s.papers.map(p => ({ ...p, date: s.date }))).filter(p => GB[p.y] && paperMax(p) === PAPERS[p.c].max)
    .map(p => { const k = p.c + "-" + p.y, again = seen.has(k); seen.add(k); return { ...p, again, g: gradeFor(p.c, p.y, p.mark), pts: toPts(p.c, p.y, p.mark) }; });
}
/* prediction: the average position of the last 3 different papers, turned into a mark on the newest boundaries */
function predict(c, all = gradedPapers()) {
  const l = all.filter(p => p.c === c && !p.again).slice(-3); if (!l.length) return null;
  const mark = Math.round(fromPts(c, GB_NEW, l.reduce((a, p) => a + p.pts, 0) / l.length) + 1e-9), b = GB[GB_NEW][c];
  return { n: l.length, mark, max: PAPERS[c].max, g: gradeOf(mark, b), next: toNext(mark, b) };
}
const nextText = n => n ? `${plural(n.need, "more mark")} for ${/[AE]/.test(n.g) ? "an" : "a"} ${n.g}` : "Top grade";
const SNAME = { 3: "Listening", 4: "Producing" };

/* one graph for both papers: up the side is the grade, so the two can share a scale */
function gradeGraph(all) {
  const small = innerWidth < 700, pts = all.slice(small ? -8 : -12), W = small ? 330 : 640, H = small ? 270 : 300, L = small ? 26 : 34, R = small ? 4 : 96, T = 12, B = 34, n = pts.length;
  const x = i => n === 1 ? (L + W - R) / 2 : L + 22 + i * (W - L - R - 40) / (n - 1), y = p => H - B - p / 6 * (H - T - B);
  const ends = [3, 4].map(c => { const l = pts.map((p, i) => ({ ...p, i })).filter(p => p.c === c); return l.length ? { c, l, e: l[l.length - 1] } : null; }).filter(Boolean);
  const ly = ends.map(s => y(s.e.pts)); if (ly.length === 2 && Math.abs(ly[0] - ly[1]) < 18) { const m = (ly[0] + ly[1]) / 2, up = ly[0] <= ly[1] ? 0 : 1; ly[up] = m - 9; ly[1 - up] = m + 9; }
  const say = p => `${SNAME[p.c]} ${p.y}: ${p.mark}/${PAPERS[p.c].max}, grade ${p.g}${p.again ? ", repeat" : ""}. ${nice(p.date)}`;
  return `<div class="graph"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Graph of your grade in each paper, oldest first">
   ${[0, 1, 2, 3, 4, 5].map(k => `<line class="hair" x1="${L}" x2="${W - R}" y1="${y(k)}" y2="${y(k)}"/><text class="gl" x="${L - 12}" y="${y(k + .5) + 5}" text-anchor="middle">${"UEDCBA"[k]}</text>`).join("")}
   ${ends.map(s => `<polyline class="s${s.c}" points="${s.l.map(p => `${x(p.i).toFixed(1)},${y(p.pts).toFixed(1)}`).join(" ")}"/>`).join("")}
   ${pts.map((p, i) => `<g class="dot" tabindex="0" role="img" data-tip="${esc(say(p))}" aria-label="${esc(say(p))}"><circle class="hit" cx="${x(i)}" cy="${y(p.pts)}" r="20"/><circle class="d${p.c} ${p.again ? "rep" : ""}" cx="${x(i)}" cy="${y(p.pts)}" r="5.5"/></g><text class="gt" x="${x(i)}" y="${H - 12}" text-anchor="middle">${n > (small ? 6 : 8) ? "’" + String(p.y).slice(2) : p.y}</text>`).join("")}
   ${small ? "" : ends.map((s, i) => `<text class="gn" x="${W - R + 10}" y="${ly[i] + 4}">${SNAME[s.c]}</text>`).join("")}
  </svg><p class="tip" role="status" hidden></p></div>
  <p class="keys">${ends.map(s => `<span><i class="k${s.c}"></i>${SNAME[s.c]} (C${s.c})</span>`).join("")}${pts.some(p => p.again) ? `<span><i class="rep"></i>Paper you'd done before</span>` : ""}</p><p class="dimt">Oldest on the left. The year of the paper is underneath. Tap a dot for the mark.</p>`;
}
const tile = (name, g, big, small) => `<div class="tile"><span>${name}</span><b>${g}</b><strong>${big}</strong><small>${small}</small></div>`;
function viewGrades() {
  const all = gradedPapers(), a = predict(3, all), b = predict(4, all), cw = S.cw || [], N = GB[GB_NEW];
  if (!all.length) return `<section class="card"><h2>Predicted grade</h2><p class="gap">Finish and mark a whole paper, all at once or one question at a time, and your predicted grade and graph show up here.</p></section>`;
  const one = (p, c) => p ? tile(SNAME[c], p.g, `${p.mark}/${p.max}`, nextText(p.next)) : tile(SNAME[c], "–", "No mark yet", "Do a whole C" + c + " paper");
  let both = tile("Both papers", "–", "Needs both", `Do a whole ${a ? "C4" : "C3"} paper`), over = "";
  if (a && b) {
    const w = (a.mark + b.mark) * PAPER_W, wb = N[3].map((v, i) => (v + N[4][i]) * PAPER_W); both = tile("Both papers", gradeOf(w, wb), `${Math.round(w / 180 * 100)}%`, "60% of the whole AS");
    if (cw.length === 2) { const t = Math.round(w + cw[0] + cw[1]); over = tile("Whole AS", gradeOf(t, GB_AS), `${t}/300`, nextText(toNext(t, GB_AS))); }
  }
  const few = [[a, "Listening"], [b, "Producing"]].filter(([p]) => p && p.n < 3).map(([p, n]) => `${n} is based on only ${plural(p.n, "paper")}`);
  return `<section class="card"><h2>Predicted grade</h2><div class="tiles">${one(a, 3)}${one(b, 4)}${both}${over}</div>
   ${few.length ? `<p class="gap"><b>Rough so far.</b> ${few.join(" and ")}. It settles after 3.</p>` : ""}
   ${gradeGraph(all)}
   <details class="gap"><summary>Add coursework marks for your whole AS grade</summary><form class="gap" data-form="cw" novalidate><div class="form">${[1, 2].map(c => `<label>Component ${c} mark out of 60<input type="number" name="c${c}" min="0" max="60" inputmode="numeric" value="${cw[c - 1] ?? ""}"></label>`).join("")}<button class="btn">Save</button></div><p class="err" role="alert" id="cwerr"></p></form><p class="dimt">Use your teacher's marks. You also need a mark in both written papers. Leave both empty to take them out.</p></details>
   <details class="gap"><summary>How this is worked out</summary><p class="gap">Each mark is placed on that year's boundaries, so a hard year counts fairly. The prediction averages your last 3 papers of each type and shows the mark that would be in June ${GB_NEW}, the newest boundaries. Papers you repeat show on the graph but don't count, because you've seen the mark scheme.</p><p>It relies on you marking yourself strictly, and boundaries move by a few marks each year.</p></details></section>`;
}
/* boundaries on a paper's own page */
function boundaryCard(c, y, best) {
  const b = GB[y] && GB[y][c]; if (!b) return ""; const g = best === undefined ? "" : gradeOf(best, b), nx = best === undefined ? null : toNext(best, b);
  return `<section class="card"><h2>Grade boundaries</h2><ul class="gb">${b.map((v, i) => `<li class="${g === LET[i] ? "me" : ""}"><b>${LET[i]}</b><span>${v}</span></li>`).join("")}<li class="${g === "U" ? "me" : ""}"><b>U</b><span>0</span></li></ul><p class="gap">${best === undefined ? `Lowest mark for each grade, out of ${PAPERS[c].max}.` : `Your best is ${best}/${PAPERS[c].max}, ${g === "U" ? "below grade E" : `grade ${g}`}${nx ? `. ${nextText(nx)}.` : "."}`}</p></section>`;
}
const boundaryTable = () => `<details class="card"><summary>All grade boundaries</summary><div class="scroll gap"><table><tr><th>Paper</th>${[...LET].map(l => `<th class="n">${l}</th>`).join("")}<th class="n">Out of</th></tr>${Object.keys(GB).sort((a, b) => b - a).flatMap(y => [3, 4].map(c => `<tr><td>C${c} ${y}</td>${GB[y][c].map(v => `<td class="n">${v}</td>`).join("")}<td class="n">${PAPERS[c].max}</td></tr>`)).join("")}</table></div><p class="dimt gap">From Pearson's published AS boundaries for each paper. Pearson calls these a guide, because your real grade comes from all four components added together.</p></details>`;
const showTip = e => { const g = e.target.closest?.(".dot"), box = g && g.closest(".graph"); $$(".graph .tip").forEach(t => { t.hidden = true; }); if (!g) return; const t = $(".tip", box), r = g.lastElementChild.getBoundingClientRect(), o = box.getBoundingClientRect(); t.textContent = g.dataset.tip; t.hidden = false; const w = t.offsetWidth, up = r.top - o.top - t.offsetHeight - 10; t.style.left = Math.max(0, Math.min(o.width - w, r.left - o.left + r.width / 2 - w / 2)) + "px"; t.style.top = (up < 0 ? r.bottom - o.top + 10 : up) + "px"; };
["pointerover", "focusin", "click"].forEach(ev => document.addEventListener(ev, showTip));
