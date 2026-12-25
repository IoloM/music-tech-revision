"use strict";
/* Mistakes page, and the real exam questions listed on each topic page. All worked out from saved scores. */
/* essays aren't mistakes: almost nobody gets 16, so they have their own page */
const wrongQs = () => Object.values(QBY).filter(q => q.k !== "essay" && S.q[q.id] && S.q[q.id].got < S.q[q.id].max);
/* every part of every paper, with your latest mark if you have one */
const PARTS = Object.values(EXAMS).flatMap(x => x.q.flatMap(q => q.parts.map(p => ({ x, q, p, key: `PP:${x.k}:${pid(q, p)}`, name: `C${x.c} ${x.y}, Question ${q.n}${partName(p.id) ? " " + partName(p.id) : ""}` }))));
const partScore = r => S.q[r.key];
/* how much of the two real papers each topic has been worth, on average across all the years */
const SHARE = (() => { const n = { 3: 0, 4: 0 }, s = {}; TOPICS.forEach(t => s[t.id] = { 3: 0, 4: 0 }); Object.values(EXAMS).forEach(x => n[x.c]++); PARTS.forEach(r => s[r.p.t][r.x.c] += r.p.m); for (const t in s) for (const c of [3, 4]) s[t][c] /= n[c]; return s; })();
function answerOf(q) {
  if (q.o) return `<p><b>${q.o[0]}</b></p>`;
  if (q.k === "gap") return `<p>${q.text.replace(/\{\{(.*?)\}\}/g, (_, a) => `<b>${a.split("|")[0]}</b>`)}</p>`;
  if (q.k === "match") return `<ul>${q.pairs.map(p => `<li>${p[0]}: <b>${p[1]}</b></li>`).join("")}</ul>`;
  if (q.k === "label") return `<div class="dia">${D[q.d](q.order)}</div><p>${q.order.map((k, i) => `${LETTERS[i]}: <b>${DLABELS[q.d][k]}</b>`).join(", ")}</p>`;
  return `<ul>${(q.points || [...q.ao3, ...q.ao4]).map(p => `<li>${p}</li>`).join("")}</ul>`;
}
const redoLink = r => `<a class="btn" href="#/sit/${r.x.k}-${r.q.n}" data-act="one" data-k="${r.x.k}-${r.q.n}">Do again</a>`;
function viewMistakes() {
  const wrong = wrongQs(), done = PARTS.filter(partScore), lost = done.filter(r => partScore(r).got < r.p.m).sort((a, b) => (b.p.m - partScore(b).got) - (a.p.m - partScore(a).got) || partScore(b).at - partScore(a).at);
  const ears = EARS.map(e => [e, earMix(e.id)]).filter(x => x[1]);
  const rows = TOPICS.map(t => { const d = done.filter(r => r.p.t === t.id), got = d.reduce((a, r) => a + partScore(r).got, 0), max = d.reduce((a, r) => a + r.p.m, 0); return { t, got, max, lost: max - got, w: wrong.filter(q => q.t === t.id).length }; });
  const lostRow = (r, i) => `<li class="strip lostq"><span class="name"><b>${esc(r.p.label)}</b><small>${r.name}. ${shortName(r.p.t)}</small></span><span class="meter">${partScore(r).got}/${r.p.m}</span>${redoLink(r)}</li>`;
  const top = Math.max(1, ...rows.map(r => r.lost));
  return `<h1>Mistakes</h1><p class="lead">Everything you dropped marks on last time you tried it. Get it right and it goes from here.</p>
  ${!wrong.length && !lost.length && !ears.length ? `<p>${S.hist.length || hasWork(S.sess) ? "Nothing to fix at the moment." : "Nothing here yet. Answer some questions or mark a past paper first."}</p><a class="btn main" href="#/practice">Practise</a>` : ""}
  ${done.length ? `<section class="card"><h2>Where your past paper marks go</h2><p class="gap">From your latest try at each of ${plural(done.length, "question part")}.</p><div class="scroll"><table><tr><th>Topic</th><th>Marks lost</th><th class="n">You got</th></tr>${rows.filter(r => r.max).sort((a, b) => b.lost - a.lost).map(r => `<tr><td><a href="#/topic/${r.t.id}">${shortName(r.t.id)}</a></td><td class="lostbar"><i style="width:${r.lost / top * 100}%"></i><span>${r.lost}</span></td><td class="n">${r.got}/${r.max}</td></tr>`).join("")}</table></div></section>` : ""}
  ${lost.length ? `<h2 style="margin-top:30px">Past paper questions to redo</h2><ul class="strips" style="margin-top:12px">${lost.slice(0, 6).map(lostRow).join("")}</ul>${lost.length > 6 ? `<details class="gap"><summary>${lost.length - 6} more</summary><ul class="strips" style="margin-top:12px">${lost.slice(6).map(lostRow).join("")}</ul></details>` : ""}` : ""}
  ${wrong.length ? `<h2 style="margin-top:30px">Practice questions to redo</h2><div class="row" style="margin:12px 0"><button class="btn main" data-act="redo" data-t="">Redo ${wrong.length > 20 ? "20 of " + wrong.length : wrong.length === 1 ? "it" : "all " + wrong.length}</button></div>
  ${rows.filter(r => r.w).sort((a, b) => b.w - a.w).map(r => `<details class="card"><summary>${shortName(r.t.id)}: ${r.w}</summary><div class="gap"><button class="btn" data-act="redo" data-t="${r.t.id}">Redo ${r.w === 1 ? "it" : "these " + r.w}</button></div>${wrong.filter(q => q.t === r.t.id).map(q => `<div class="part"><p><b>${q.q}</b> <span class="dimt">${S.q[q.id].got}/${q.m}</span></p><details><summary>Show the answer</summary>${answerOf(q)}${q.why ? `<p>${q.why}</p>` : ""}</details></div>`).join("")}</details>`).join("")}` : ""}
  ${ears.length ? `<h2 style="margin-top:30px">Sounds you mix up</h2><ul class="strips" style="margin-top:12px">${ears.map(([e, m]) => `<li class="strip lostq"><span class="name"><b>${e.name}</b><small>${m}</small></span><span></span><a class="btn" href="#/ears/${e.id}">Practise</a></li>`).join("")}</ul>` : ""}`;
}
/* real exam questions on one topic, newest first */
function topicPast(id) {
  const l = PARTS.filter(r => r.p.t === id).sort((a, b) => b.x.y - a.x.y || a.x.c - b.x.c), sh = SHARE[id], worth = [3, 4].filter(c => sh[c] >= .5).map(c => `${Math.round(sh[c])} of the ${PAPERS[c].max} marks in Component ${c}`);
  return `<section class="card noprint"><h2>In real past papers</h2><p class="gap">${worth.length ? `On average this topic is worth about ${worth.join(" and ")}.` : ""} It has come up in ${plural(l.length, "question part")}. The wording is on the paper itself.</p>
  <details><summary>Show them all</summary><ul class="plain pastq">${l.map(r => { const s = partScore(r); return `<li><span><b>${esc(r.p.label)}</b><br><span class="dimt">${r.name}, ${plural(r.p.m, "mark")}${s ? `. You got ${s.got}` : ""}</span></span><a class="btn" href="#/sit/${r.x.k}-${r.q.n}" data-act="one" data-k="${r.x.k}-${r.q.n}">${s ? "Do again" : "Do it"}</a></li>`; }).join("")}</ul></details></section>`;
}
/* questions where you choose the answer an examiner would credit */
const SCORERS = Object.values(QBY).filter(q => q.k === "mc" && /^‘|Which (sentence|answer|conclusion|statement)|best answer to write/.test(q.q));
const RA = { scorers() { startQuiz("Which answer scores?", pick(SCORERS, 10)); }, redo(b) { const t = b.dataset.t; startQuiz("Mistakes", pick(wrongQs().filter(q => !t || q.t === t), t ? 99 : 20)); } };
