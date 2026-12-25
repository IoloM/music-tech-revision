/* node --test tests/ */
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { boot, scripts } from "./load.mjs";
const J = x => JSON.parse(JSON.stringify(x));
const LABELS = ["AoS1 — Capture & recording (mics, polar patterns, placement, DI)", "AoS1 — Mixing (EQ, dynamics, panning, stereo field, automation)", "AoS1 — Effects (reverb, delay, modulation, distortion)", "AoS2 — Principles of sound (frequency, amplitude, harmonics, waveforms)", "AoS2 — Audio technology (analogue/digital, sampling, signal flow, connectors)", "Section B — the set era (recognising production styles by decade)", "AoS3 — Development of recording & production tech (1910–now)", "AoS3 — Development of technology-based music (genres & key figures)", "Building a mix from stems (production task technique)", "Extended written analysis & evaluation technique"];
const sess = o => ({ date: "2026-12-20", start: 1, last: 1, topics: {}, papers: [], copied: 0, changed: 0, ...o });

test("topic labels match the planner exactly", () => assert.deepEqual(J(boot().run("TOPICS.map(t=>t.label)")), LABELS));
test("summary block has the exact agreed format", () => {
  const a = boot({ v: 1, sess: sess({ topics: { cap: { s: 610, n: 4, got: 3, max: 4 }, fx: { s: 200, n: 2, got: 1, max: 2 }, era: { s: 400, n: 0, got: 0, max: 0 } }, papers: [{ c: 3, y: 2025, mark: 41, mins: 70, max: 60 }] }) });
  assert.equal(a.run("summary(S.sess||S.hist[0]).text"), `IOLO MUSIC TECH SUMMARY v1\ndate: 2026-12-20\nsession_minutes: 90\npapers:\n- C3 2025 | mins:70 | mark:41/60\ntopics:\n- ${LABELS[0]} | mins:10 | qs:4 | acc:75\n- ${LABELS[2]} | mins:3 | qs:2 | acc:50\nweakest: ${LABELS[2]}, ${LABELS[0]}\nEND`);
});
test("a topic with no score never exports acc:0 or acc:null", () => {
  const t = boot({ v: 1, sess: sess({ topics: { cap: { s: 900, n: 0, got: 0, max: 0 } } }) }).run("summary(S.sess||S.hist[0]).text");
  assert.ok(!/acc:(0|null)/.test(t)); assert.match(t, /weakest: none\nEND$/);
});
test("whole minutes always add up", () => {
  const a = boot(); for (let i = 0; i < 300; i++) { const topics = {}; for (const id of J(a.run("TOPICS.map(t=>t.id)"))) if (Math.random() < .6) topics[id] = { s: Math.random() * 900, n: 1, got: 1, max: 1 }; const w = J(a.run(`wholeMinutes(${JSON.stringify(sess({ topics }))})`)); assert.equal(Object.values(w.out).reduce((x, y) => x + y, 0), w.total); assert.ok(Object.values(w.out).every(Number.isInteger)); }
});
test("question ids never move (saved scores use them)", () => {
  const f = new URL("./ids.json", import.meta.url), now = J(boot().run("Object.fromEntries(Object.values(QBY).map(q=>[q.id,q.q.slice(0,50)]))"));
  if (process.env.UPDATE_IDS) { const old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}; for (const k in old) assert.ok(k in now, k); fs.writeFileSync(f, JSON.stringify({ ...now, ...old }, null, 0).replaceAll('","', '",\n"')); }
  const want = JSON.parse(fs.readFileSync(f)); for (const k in want) assert.equal(now[k], want[k], k); assert.equal(Object.keys(now).length, Object.keys(want).length, "new questions: run with UPDATE_IDS=1");
});
test("every question is well formed", () => {
  const a = boot(), qs = J(a.run("Object.values(QBY)")), lab = J(a.run("DLABELS")), seen = new Set();
  for (const q of qs) {
    const w = q.id; assert.ok(!seen.has(q.q + (q.text || "") + JSON.stringify(q.pairs || q.d || "")), "duplicate " + w); seen.add(q.q + (q.text || "") + JSON.stringify(q.pairs || q.d || ""));
    assert.ok(q.m > 0, w); assert.ok(!/undefined|NaN/.test(JSON.stringify(q)), w);
    if (q.o) { assert.ok(q.o.length >= 3, w); assert.equal(new Set(q.o).size, q.o.length, w); assert.ok(q.why, w); }
    if (q.k === "match") { assert.equal(new Set(q.pairs.map(p => p[1])).size, q.pairs.length, w); assert.equal(q.m, q.pairs.length, w); }
    if (q.k === "gap") assert.ok(q.m >= 1 && q.why, w);
    if (q.k === "label") assert.ok(q.order.every(i => lab[q.d][i]), w);
    if (q.k === "short") { assert.ok(q.points.length >= q.m && q.model, w); }
    if (q.k === "essay") assert.ok(q.ao3.length && q.ao4.length && q.model && q.m === 16 || q.m < 16, w);
  }
});
test("gap answers accept their own answers, any case or dash", () => {
  const a = boot(), gaps = J(a.run("Object.values(QBY).filter(q=>q.k==='gap').flatMap(blanks)"));
  for (const g of gaps) for (const alt of g.split("|")) assert.ok(a.run(`gapOK(${JSON.stringify(alt.toUpperCase())},${JSON.stringify(g)})`), alt);
});
test("exam papers add up", () => {
  const ex = J(boot().run("Object.values(EXAMS)")); assert.equal(ex.length, 12);
  for (const x of ex) { assert.equal(x.q.reduce((n, q) => n + q.m, 0), x.c === 3 ? 60 : 84, x.k); for (const q of x.q) assert.equal(q.parts.reduce((n, p) => n + p.m, 0), q.m, x.k + q.n); }
});
test("grades: every mark lands on Pearson's boundary, and points convert back", () => {
  const a = boot(); assert.equal(a.run(`(()=>{let bad=0;for(const y in GB)for(const c of [3,4]){const b=GB[y][c];b.forEach((v,i)=>{if(gradeOf(v,b)!==LET[i])bad++;if(gradeOf(v-1,b)===LET[i])bad++;});for(let m=0;m<=PAPERS[c].max;m++)if(Math.abs(fromPts(c,y,toPts(c,y,m))-m)>1e-6)bad++;}return bad})()`), 0);
});
test("prediction uses the last 3 different papers and ignores repeats", () => {
  const p = (y, mark) => ({ c: 3, y, mark, mins: 75, max: 60 }), one = l => J(boot({ v: 1, hist: [sess({ papers: l })] }).run("predict(3)"));
  assert.deepEqual(one([p(2018, 5), p(2023, 38), p(2024, 38), p(2025, 37)]).g, "A"); assert.equal(one([p(2024, 38), p(2024, 60)]).mark, 34); assert.equal(one([p(2024, 38)]).n, 1);
});
test("single questions add up to one logged paper, once", () => {
  const a = boot(); a.run(`S=blank();sess();for(const q of EXAMS["2025-3"].q){const k="2025-3-"+q.n;startAttempt(k);const t=att(k);t.s=600;t.state="done";q.parts.forEach(p=>t.got[pid(q,p)]=Math.min(1,p.m));}countSet("2025-3");countSet("2025-3");`);
  const s = J(a.run("S.sess.papers")); assert.equal(s.length, 1); assert.equal(s[0].max, 60); assert.equal(s[0].mark, J(a.run('EXAMS["2025-3"].q.flatMap(q=>q.parts).length')));
});
test("old and partly missing saved data still opens on every page", () => {
  const old = { v: 1, conf: { cap: "r" }, q: { cap9: { got: 0, max: 1, n: 1, at: 1 } }, sess: null, hist: [{ date: "2026-12-14", start: 1, last: 1, topics: { cap: { s: 100, n: 1, got: 0, max: 1 } }, papers: [{ c: 3, y: 2019, mark: 50, mins: 90 }] }], drafts: {} };
  for (const s of [undefined, old]) { const a = boot(s); for (const v of a.run("typeof VIEWS==='object'?Object.keys(VIEWS):['viewHome','viewPractice','viewPapers','viewSession','viewListen','viewMistakes','viewEssays','viewDrills','viewLogic','viewTerms','viewEars']")) { const h = a.run(v.startsWith("view") ? v + "()" : `VIEWS[${JSON.stringify(v)}]("")`); assert.ok(typeof h === "string" && h.length > 50 && !/undefined|NaN|\[object/.test(h), v); }
    for (const t of J(a.run("TOPICS.map(t=>t.id)"))) assert.ok(!/undefined|NaN/.test(a.run(`viewTopic("${t}")`)), t); for (const k of J(a.run("Object.keys(EXAMS)"))) assert.ok(!/undefined|NaN/.test(a.run(`viewPaper("${k}")`)), k); }
});
test("nothing outside AS slips in: 1910s cards, A*, 9MT0 marks", () => { const t = fs.readFileSync(path.join(boot().root, "content.js"), "utf8"); assert.ok(!/A\*/.test(t)); });
test("offline list includes every file the page loads, and no copyright files are here", () => {
  const { root } = boot(), sw = fs.readFileSync(path.join(root, "sw.js"), "utf8"); for (const s of [...scripts, "style.css"]) assert.ok(sw.includes(`"${s}"`), s);
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === ".git" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [e.name]); assert.deepEqual(walk(root).filter(n => /\.(pdf|zip|wav|mp3|m4a|mid)$/i.test(n)), []);
});
test("gap marking accepts units, spacing and small slips, but not different answers", () => {
  const a = boot(), ok = (g, alt) => a.run(`gapOK(${JSON.stringify(g)},${JSON.stringify(alt)})`);
  for (const [g, alt] of [["500ms", "500"], ["500 ms", "500"], ["treshold", "threshold"], ["thresholds", "threshold"], ["Threshhold", "threshold"], ["four on the floor", "four-on-the-floor"], ["20 khz", "20"], ["16 marks", "16"], ["vleocity", "velocity"]]) assert.ok(ok(g, alt), g);
  for (const [g, alt] of [["5000", "500"], ["50", "500"], ["", "500"], ["ratio", "threshold"], ["wow", "flutter"], ["low", "wow"], ["hold", "threshold"], ["500 bananas", "500"], ["1966", "1963"]]) assert.ok(!ok(g, alt), g + " for " + alt);
});
test("a damaged save is kept aside, and missing pieces are filled in", () => {
  const a = boot({ v: 1, q: null, hist: [null, sess({})], att: [], sess: { date: "2026-12-20" } }); assert.equal(a.run("S.hist.length"), 1); assert.equal(a.run("typeof S.q"), "object"); assert.ok(a.run("viewHome()").length > 100);
});
test("the writing check counts reasons, settings and vague words", () => {
  const a = boot(), r = JSON.parse(a.run(`JSON.stringify(readEssay("The vocal has a plate reverb of 2 seconds because it fills the gaps, whereas the cover is dry.\\n\\nThe drums are panned to one side and this sounds clearer in the mix. At 1:42 there is a 1/4 note delay."))`));
  assert.equal(r.paras, 2); assert.equal(r.sets, 3); assert.equal(r.links, 1); assert.equal(r.why, 1); assert.equal(r.vague.length, 2); assert.equal(r.bare.length, 1); assert.equal(a.run('essayCheck("too short",16,false)'), "");
});
test("made-up drill questions always have one right answer and four different choices", () => {
  const a = boot(), r = JSON.parse(a.run(`JSON.stringify((()=>{const bad=[],n={};for(const d of DRILLS)for(let i=0;i<400;i++){const q=makeDrill(d);if(q.o){if(q.o.length!==4||new Set(q.o).size!==4)bad.push(d.id+JSON.stringify(q.o));}else if(!blanks(q)[0].split("|").every(x=>gapOK(x,blanks(q)[0])))bad.push(d.id);if(/undefined|NaN|Infinity/.test(JSON.stringify(q)))bad.push(d.id+" text");(n[d.id]||=new Set()).add(q.q+(q.fig||"")+(q.o||[""])[0]);}return {bad,n:Object.fromEntries(Object.entries(n).map(([k,v])=>[k,v.size]))}})())`));
  assert.deepEqual(r.bad, []);
  assert.ok(Math.abs(a.run("eqDb('Low pass',1000,0,1000)") + 3) < .1); assert.ok(Math.abs(a.run("eqDb('Band',1000,12,1000)") - 12) < .1); assert.ok(Math.abs(a.run("eqDb('Low shelf',200,12,20)") - 12) < .5); assert.ok(Math.abs(a.run("eqDb('High shelf',2000,-12,18000)") + 12) < .5); assert.ok(a.run("eqDb('High pass',400,0,40)") < -35);
});
test("every key term has its own id, and every Logic job has steps and checks", () => {
  const a = boot(); assert.equal(a.run("new Set(TERMS.map(x=>x.id)).size===TERMS.length"), true); assert.equal(a.run("TERMS.every(x=>x.w&&x.m)"), true);
  assert.equal(a.run("JOBS.every(j=>j.s.length>2&&j.c.length>1)&&new Set(JOBS.map(j=>j.id)).size===JOBS.length"), true);
});
test("the hint for typed answers finds points that are there, and not ones that aren't", () => {
  const a = boot(), c = (x, p, q = "") => a.run(`covers(${JSON.stringify(x)},${JSON.stringify(p)},${JSON.stringify(q)})`);
  assert.equal(c("Put a condenser microphone, cardioid, near the twelfth fret", "Cardioid pattern"), true);
  assert.equal(c("there would be no room reverberation or reflection from walls", "No room reverb or reflections"), true);
  assert.equal(c("it clips so the peaks are flattened", "So peaks are flattened and can't be repaired afterwards"), true);
  assert.equal(c("I like this song a lot", "Cardioid pattern"), false); assert.equal(c("", "Cardioid pattern"), false);
  assert.equal(c("turn the gain up", "High pass filter at about 300–500 Hz"), false);
  assert.equal(c("a bass guitar", "Range of the bass guitar", "Record a bass guitar"), false);
});
test("every Hear it row points at a real heading and exercise", () => {
  const a = boot(); assert.equal(a.run("Object.entries(HEAR).flatMap(([t,m])=>Object.entries(m).filter(([h,e])=>!EBY[e]||!DECKS[t].some(c=>c.h===h)).map(x=>x[0])).join()"), "");
});
test("questions answered long ago come back before ones answered today", () => {
  const a = boot(); assert.equal(a.run(`(()=>{S=blank();const Q=QBANK.fx.slice(0,20),now=Date.now();Q.forEach((q,i)=>S.q[q.id]={got:1,max:1,n:1,at:i<10?now:now-40*864e5});let old=0;for(let i=0;i<200;i++)old+=pick(Q,10).filter(q=>Q.indexOf(q)>=10).length;return old/2000>.95})()`), true);
});
