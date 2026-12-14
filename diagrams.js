/* Diagrams, drawn as inline SVG/HTML so they work offline and follow light/dark mode.
   Each takes an optional `order` array. With it, captions become letters (A, B, C…)
   in that order, which is how the label-the-diagram questions reuse them. */
const LETTERS = "ABCDEFGH";
const svg = (w, h, inner, label) =>
  `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${inner}</svg>`;
const path = (pts, cls = "ln") =>
  `<path class="${cls}" d="${pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("")}"/>`;
const plot = (fn, x0, x1, n = 120, cls) =>
  path(Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, fn((x - x0) / (x1 - x0))]; }), cls);
const line = (x1, y1, x2, y2, cls = "ax") => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const txt = (x, y, s, a = "middle", cls = "tx") => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
const dot = (x, y, s) => `<circle class="mk" cx="${x}" cy="${y}" r="11"/><text class="mkt" x="${x}" y="${y + 4}" text-anchor="middle">${s}</text>`;

/* small multiples: items = [{c: caption, s: svg inner}] */
function multi(items, order, w = 160, h = 110) {
  const seq = order || items.map((_, i) => i);
  return `<div class="multi">${seq.map((k, i) =>
    `<figure>${svg(w, h, items[k].s, order ? "Diagram " + LETTERS[i] : items[k].c)}<figcaption>${order ? `<b class="ltr">${LETTERS[i]}</b>` : items[k].c}</figcaption></figure>`).join("")}</div>`;
}
/* a row of boxes joined by arrows */
function flow(items, order) {
  return `<ol class="flow">${items.map((s, i) => {
    const k = order ? order.indexOf(i) : -1;
    return `<li>${k >= 0 ? `<b class="ltr">${LETTERS[k]}</b>` : s}</li>`;
  }).join("")}</ol>`;
}
const noise = i => { const x = Math.sin(i * 127.1 + 3.3) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };

/* item sets are kept separately so questions can read the right answers from them */
const SETS = {};
{
  const polar = f => {
    const p = []; for (let i = 0; i <= 120; i++) { const t = i / 120 * 2 * Math.PI, r = Math.abs(f(t)) * 42; p.push([80 + r * Math.sin(t), 55 - r * Math.cos(t)]); }
    return `<circle class="gr" cx="80" cy="55" r="42"/><circle class="gr" cx="80" cy="55" r="21"/>` + line(80, 8, 80, 102, "gr") + line(33, 55, 127, 55, "gr") + path(p, "ln fl") + `<circle class="pt" cx="80" cy="55" r="3"/>`;
  };
  SETS.polar = [
    { c: "Cardioid", s: polar(t => 0.5 + 0.5 * Math.cos(t)) },
    { c: "Hypercardioid", s: polar(t => 0.25 + 0.75 * Math.cos(t)) },
    { c: "Figure of 8", s: polar(t => Math.cos(t)) },
    { c: "Omnidirectional", s: polar(() => 1) },
  ];
  const base = line(8, 55, 152, 55, "gr"), W = fn => base + plot(u => 55 - 38 * fn(u * 2 % 1, u), 8, 152, 400);
  SETS.waves = [
    { c: "Sine", s: W(p => Math.sin(p * 2 * Math.PI)) },
    { c: "Triangle", s: W(p => p < .25 ? 4 * p : p < .75 ? 2 - 4 * p : 4 * p - 4) },
    { c: "Square", s: W(p => p < .5 ? 1 : -1) },
    { c: "Sawtooth", s: W(p => 1 - 2 * p) },
    { c: "White noise", s: base + path(Array.from({ length: 110 }, (_, i) => [8 + i * 1.32, 55 - 38 * noise(i)])) },
  ];
  const eq = fn => line(8, 55, 152, 55, "gr") + line(8, 8, 8, 100) + line(8, 100, 152, 100) + plot(u => Math.min(99, 55 - fn(u)), 8, 152, 160) + txt(152, 109, "Hz →", "end", "ts") + txt(13, 17, "dB", "start", "ts");
  const sig = (u, c, k) => 1 / (1 + Math.exp(-(u - c) * k));
  SETS.eq = [
    { c: "High pass filter", s: eq(u => u < .35 ? -(0.35 - u) * 190 : 0) },
    { c: "Low pass filter", s: eq(u => u > .65 ? -(u - .65) * 190 : 0) },
    { c: "Low shelf boost", s: eq(u => 28 * (1 - sig(u, .33, 28))) },
    { c: "High shelf boost", s: eq(u => 28 * sig(u, .67, 28)) },
    { c: "Band (bell) cut", s: eq(u => -30 * Math.exp(-Math.pow((u - .5) / .09, 2))) },
    { c: "Band pass filter", s: eq(u => u < .35 ? -(0.35 - u) * 190 : u > .65 ? -(u - .65) * 190 : 0) },
  ];
  const tap = (x, h, y = 80, cls = "bar") => `<rect class="${cls}" x="${x}" y="${y - h}" width="6" height="${h}"/>`;
  const tl = line(8, 80, 152, 80) + txt(150, 95, "time →", "end", "ts");
  SETS.delay = [
    { c: "Slapback", s: tl + tap(14, 60) + tap(36, 44) },
    { c: "Timed delay with feedback", s: tl + [60, 46, 35, 26, 18].map((h, i) => tap(14 + i * 30, h)).join("") },
    { c: "Multi-tap", s: tl + [[14, 60], [38, 30], [52, 48], [92, 22], [112, 40]].map(a => tap(...a)).join("") },
    { c: "Ping pong", s: line(8, 55, 152, 55) + txt(150, 14, "L", "end", "ts") + txt(150, 104, "R", "end", "ts") + [40, 32, 25, 18, 12].map((h, i) => i % 2 ? `<rect class="bar2" x="${14 + i * 28}" y="55" width="6" height="${h}"/>` : tap(14 + i * 28, h, 55)).join("") },
  ];
  const clip = f => base + plot(u => 55 - f(Math.sin(u * 4 * Math.PI)), 8, 152, 400);
  SETS.dist = [
    { c: "Clean", s: clip(v => 40 * v) },
    { c: "Soft clipping", s: clip(v => 34 * Math.tanh(2.4 * v)) },
    { c: "Hard clipping", s: clip(v => 34 * Math.max(-1, Math.min(1, 2.2 * v))) },
    { c: "Bit-crushed", s: clip(v => 40 * Math.round(v * 2.5) / 2.5) },
  ];
  const mic = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect class="mic" x="-6" y="-16" width="12" height="32" rx="5"/><line class="ln" x1="-6" y1="-8" x2="6" y2="-8"/></g>`;
  const src = `<ellipse class="gr" cx="80" cy="16" rx="52" ry="9"/>` + txt(80, 20, "source", "middle", "ts");
  SETS.pairs = [
    { c: "Coincident pair (XY)", s: src + mic(74, 74, 45) + mic(86, 74, -45) },
    { c: "Near-coincident (ORTF)", s: src + mic(62, 74, -50) + mic(98, 74, 50) },
    { c: "Spaced pair (AB)", s: src + mic(26, 74, 0) + mic(134, 74, 0) },
  ];
}

const D = {
  polar: o => multi(SETS.polar, o),
  waves: o => multi(SETS.waves, o),
  eq: o => multi(SETS.eq, o),
  delay: o => multi(SETS.delay, o),
  dist: o => multi(SETS.dist, o),
  pairs: o => multi(SETS.pairs, o),

  chain: o => flow(["Microphone", "Mic preamp", "A/D converter", "DAW", "D/A converter", "Monitor speakers"], o),
  insert: () => `<div class="two"><div><h4>Insert: the whole signal goes through</h4>${flow(["Vocal track", "EQ", "Compressor", "Mix bus"])}</div><div><h4>Send: a copy goes out, the dry stays</h4>${flow(["Vocal track", "Aux send", "Reverb, 100% wet", "Aux return", "Mix bus"])}</div></div>`,
  mixflow: () => flow(["Import and line up", "Edit and clean", "Rough balance", "Pan", "EQ", "Compress", "Effects", "Automate", "Check, bounce, listen back"]),

  wave: () => svg(340, 170,
    line(30, 85, 330, 85) + line(30, 15, 30, 155) + plot(u => 85 - 50 * Math.sin(u * 4 * Math.PI), 30, 330, 200) +
    line(67.5, 35, 67.5, 85, "dm") + txt(34, 101, "amplitude", "start") + line(105, 148, 255, 148, "dm") + line(105, 85, 105, 152, "gr") + line(255, 85, 255, 152, "gr") +
    txt(180, 164, "one cycle = period (T)") + txt(330, 80, "time", "end", "ts"), "Sine wave showing amplitude and period"),

  harmonics: () => multi([
    ["Sine: fundamental only", [1]],
    ["Sawtooth: all harmonics, 1/n", [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7]],
    ["Square: odd only, 1/n", [1, 0, 1 / 3, 0, 1 / 5, 0, 1 / 7]],
    ["Triangle: odd only, 1/n²", [1, 0, 1 / 9, 0, 1 / 25, 0, 1 / 49]]].map(([c, a]) => ({
      c, s: line(8, 92, 152, 92) + a.map((v, i) => v ? `<rect class="bar" x="${14 + i * 19}" y="${92 - 76 * v}" width="9" height="${76 * v}"/>` : "").join("") + [1, 2, 3, 4, 5, 6, 7].map(i => txt(-1 + i * 19, 104, i, "middle", "ts")).join("") })) ),

  adsr: o => {
    const P = [[30, 140], [80, 30], [130, 75], [230, 75], [310, 140]], L = ["Attack", "Decay", "Sustain", "Release"], X = [55, 105, 180, 270];
    return svg(340, 175, line(30, 15, 30, 140) + line(30, 140, 330, 140) + path(P) + [80, 130, 230].map(x => line(x, 20, x, 140, "gr")).join("") +
      L.map((s, i) => o ? dot(X[i], 158, LETTERS[o.indexOf(i)]) : txt(X[i], 157, s)).join("") + (o ? "" : txt(230, 14, "key released", "middle", "ts")) + txt(34, 12, "level", "start", "ts"), o ? "Amplitude envelope with lettered stages" : "ADSR amplitude envelope");
  },

  comp: o => {
    const lab = (x, y, s, i, a) => o ? dot(x, y, LETTERS[o.indexOf(i)]) : txt(x, y, s, a);
    return svg(340, 240, line(40, 15, 40, 205) + line(40, 205, 330, 205) + line(40, 205, 230, 15, "ln dash thin") +
      path([[40, 205], [130, 115], [230, 90], [310, 70]]) + path([[130, 115], [230, 115], [310, 115]], "ln dash") + line(130, 115, 130, 205, "dm") +
      lab(130, 224, "threshold", 0, "middle") + lab(272, 62, "4:1 ratio", 1, "middle") + lab(290, 136, "limiter (∞:1)", 2, "end") + lab(80, o ? 138 : 135, o ? "" : "1:1", 3, "middle") +
      txt(330, 236, "input dB →", "end", "ts") + txt(45, 14, "output dB ↑", "start", "ts") + txt(236, 25, "no processing", "start", "ts"), o ? "Compressor graph with letters" : "Compressor transfer graph");
  },
  gate: () => svg(340, 215, line(40, 15, 40, 185) + line(40, 185, 330, 185) + line(40, 185, 210, 15, "gr") + path([[40, 184], [120, 184], [120, 105], [210, 15]]) + line(120, 105, 120, 185, "dm") +
    txt(120, 203, "threshold") + txt(80, 178, "closed", "middle", "ts") + txt(180, 80, "open: passes unchanged", "start", "ts") + txt(330, 203, "input dB →", "end", "ts") + txt(45, 14, "output dB ↑", "start", "ts"), "Noise gate transfer graph"),
  comptime: () => svg(340, 170, line(30, 85, 330, 85, "gr") + plot(u => { const loud = u > .25 && u < .65, a = loud ? (u - .25 < .07 ? 1 - .5 * (u - .25) / .07 : .5) : u >= .65 ? Math.min(.35, .14 + .21 * (u - .65) / .2) : .35; return 85 - 62 * a * Math.sin(u * 60 * Math.PI); }, 30, 330, 900, "ln thin") +
    txt(112, 14, "attack: the transient gets through", "start", "ts") + line(105, 18, 126, 18, "dm") + txt(330, 160, "release: level climbs back", "end", "ts") + line(225, 145, 285, 145, "dm") + txt(140, 160, "gain reduced", "middle", "ts"), "Compressed signal over time showing attack and release"),

  reverb: o => {
    const lab = (x, y, s, i) => o ? dot(x, y, LETTERS[o.indexOf(i)]) : txt(x, y, s);
    let tail = ""; for (let i = 0; i < 48; i++) { const x = 150 + i * 3.7, h = 62 * Math.exp(-i / 17) * (.75 + .25 * noise(i)); tail += `<rect class="bar thinb" x="${x}" y="${150 - h}" width="2" height="${h}"/>`; }
    return svg(340, 190, line(25, 150, 332, 150) + line(25, 15, 25, 150) + `<rect class="bar2" x="38" y="35" width="6" height="115"/>` +
      [[92, 84], [104, 70], [114, 78], [127, 60], [138, 66]].map(([x, h]) => `<rect class="bar" x="${x}" y="${150 - h}" width="4" height="${h}"/>`).join("") + tail + line(45, 166, 91, 166, "dm") +
      lab(o ? 41 : 72, o ? 24 : 28, "direct sound", 0) + lab(68, 182 - (o ? 4 : 0), "pre-delay", 1) + lab(118, 54, "early reflections", 2) + lab(235, 84, "reverb tail", 3) + txt(332, 166, "time →", "end", "ts"), o ? "Reverb response with letters" : "Reverb response: direct sound, pre-delay, early reflections and tail");
  },
  modrange: () => `<div class="bars">${[["Flanger", 1, 10, "1–10 ms, with feedback"], ["Chorus", 15, 30, "15–30 ms, little feedback"], ["ADT", 20, 50, "20–50 ms, often panned"], ["Slapback", 70, 150, "70–150 ms, 1 repeat"], ["¼ note, 120 bpm", 490, 510, "500 ms"]].map(([n, a, b, t]) => {
    const p = v => Math.log(v) / Math.log(600) * 100; return `<div class="rbar"><span>${n}</span><i><b style="left:${p(a)}%;width:${Math.max(2, p(b) - p(a))}%"></b></i><em>${t}</em></div>`; }).join("")}</div>`,
  sampling: () => svg(340, 170, line(25, 85, 330, 85, "gr") + plot(u => 85 - 55 * Math.sin(u * 2 * Math.PI), 25, 330, 200, "ln dash") +
    path(Array.from({ length: 17 }, (_, i) => { const y = 85 - Math.round(4 * Math.sin(i / 16 * 2 * Math.PI)) * 14, x = 25 + i * 17.94; return [[x, y], [x + 17.94, y]]; }).flat()) +
    txt(330, 18, "steps across = sample rate", "end", "ts") + txt(330, 162, "steps up and down = bit depth", "end", "ts"), "Sampled waveform: stepped line approximating a sine wave"),
  balanced: () => svg(340, 170, txt(8, 14, "At the source", "start") + txt(180, 14, "At the desk", "start") +
    [[50, 1, "hot"], [115, -1, "cold"]].map(([y, s, n]) => txt(8, y - 22, n, "start", "ts") + plot(u => y - s * 16 * Math.sin(u * 4 * Math.PI), 10, 130, 100) + plot(u => y - s * 16 * Math.sin(u * 4 * Math.PI) - (u > .4 && u < .5 ? 14 : 0), 180, 300, 200)).join("") + line(138, 82, 170, 82, "dm") + txt(154, 74, "noise", "middle", "ts") +
    txt(8, 150, "The desk flips cold and adds it to hot:", "start", "ts") + txt(8, 165, "the signal doubles and the noise cancels.", "start", "ts"), "Balanced connection: noise added equally to hot and cold is cancelled"),

  eras: o => `<div class="bars eras">${[["Direct to mono", 1930, 1963, "c.1930–1963"], ["Early multitrack", 1964, 1969, "c.1964–1969"], ["Large-scale analogue multitrack", 1969, 1995, "c.1969–1995"], ["Digital recording and sequencing", 1980, 2026, "c.1980–now"], ["DAW and emerging technology", 1996, 2026, "c.1996–now"]].map(([n, a, b, t], i) =>
    `<div class="rbar"><span>${o ? `<b class="ltr">${LETTERS[o.indexOf(i)]}</b>` : n}</span><i><b style="left:${a - 1930}%;width:${b - a}%"></b></i><em>${t}</em></div>`).join("")}</div>`,
  timeline: () => tline([["1910s", "Acoustic recording: players crowd round a horn that cuts straight to disc"], ["1925", "Electrical recording: microphones, valve amps, electric cutters"], ["1931", "Blumlein patents stereo at EMI"], ["1935", "AEG Magnetophon: magnetic tape"], ["1948", "33⅓ rpm vinyl LP; Ampex tape machines reach US studios"], ["1950s", "Les Paul overdubs; sound-on-sound; first 8-track built for him"], ["1957", "EMT 140 plate reverb; stereo LPs follow in 1958"], ["1963", "Philips compact cassette"], ["1964–67", "4-track pop; Moog modular; ADT at Abbey Road (1966)"], ["1968–75", "8, then 16, then 24 tracks"], ["1979–80", "Fairlight CMI, Linn LM-1, TR-808"], ["1982–83", "CD, MIDI, Yamaha DX7"], ["1985–88", "Atari ST, Akai S900 and MPC60"], ["1991", "Pro Tools; affordable ADAT digital 8-track announced"], ["1996–97", "VST plug-ins; Auto-Tune"], ["1999–2003", "Napster, iPod, iTunes Store; laptop studios"], ["2008 on", "Streaming, then loudness normalisation"], ["2020s", "Spatial audio, AI stem separation and mix assistants"]]),
  genres: () => tline([["1920s–40s", "Theremin, ondes Martenot; jazz and blues cut live"], ["1948", "Musique concrète: Pierre Schaeffer cuts up recorded sound"], ["1950s", "Elektronische Musik in Cologne; rock ’n’ roll slapback"], ["1963", "Delia Derbyshire realises the Doctor Who theme from tape"], ["1968", "Wendy Carlos, Switched-On Bach"], ["Early 70s", "King Tubby and Lee Perry: dub, the mixing desk as instrument"], ["1974–77", "Kraftwerk; Donna Summer and Giorgio Moroder, I Feel Love"], ["1979–82", "Synth-pop; Afrika Bambaataa, Planet Rock (TR-808)"], ["Mid 80s", "Chicago house, Detroit techno; sampled hip-hop"], ["1987–88", "Acid house and the TB-303"], ["Early 90s", "Jungle and drum & bass: chopped breakbeats; trip-hop"], ["Late 90s", "Big beat, French house, UK garage"], ["2000s", "Grime and dubstep; Auto-Tuned pop"], ["2010s", "EDM drops, trap 808s, bedroom producers"], ["2020s", "Hyperpop, lo-fi, AI-assisted production"]]),
  freqmap: () => `<div class="bars">${[["Sub and kick", 40, 100, "40–100 Hz"], ["Bass body", 60, 250, "60–250 Hz"], ["Mud, boxiness", 200, 500, "200–500 Hz"], ["Vocal body", 150, 1000, "150 Hz–1 kHz"], ["Presence, bite", 2000, 5000, "2–5 kHz"], ["Sibilance", 5000, 8000, "5–8 kHz"], ["Air, cymbals", 10000, 18000, "10 kHz up"]].map(([n, a, b, t]) => { const p = v => Math.log(v / 20) / Math.log(1000) * 100; return `<div class="rbar"><span>${n}</span><i><b style="left:${p(a)}%;width:${p(b) - p(a)}%"></b></i><em>${t}</em></div>`; }).join("")}</div>`,
  chainreason: () => flow(["Name it precisely", "Give the setting", "Say what it does to the sound", "Say why, or judge it"]),
};
function tline(rows) { return `<ol class="tline">${rows.map(([y, t]) => `<li><b>${y}</b><span>${t}</span></li>`).join("")}</ol>`; }
/* right answers for each lettered diagram */
const DLABELS = {
  polar: SETS.polar.map(x => x.c), waves: SETS.waves.map(x => x.c), eq: SETS.eq.map(x => x.c), delay: SETS.delay.map(x => x.c), dist: SETS.dist.map(x => x.c), pairs: SETS.pairs.map(x => x.c),
  chain: ["Microphone", "Mic preamp", "A/D converter", "DAW", "D/A converter", "Monitor speakers"],
  adsr: ["Attack", "Decay", "Sustain", "Release"],
  comp: ["Threshold", "Ratio slope (4:1)", "Limiter line (∞:1)", "Unity gain (1:1)"],
  reverb: ["Direct sound", "Pre-delay", "Early reflections", "Reverb tail"],
  eras: ["Direct to mono", "Early multitrack", "Large-scale analogue multitrack", "Digital recording and sequencing", "DAW and emerging technology"],
};
