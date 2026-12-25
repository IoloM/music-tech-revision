"use strict";
/* Ear training. Every sound is made here by the app, so there are no recordings to download and it works offline. */
const SR = 44100, TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a), one = a => a[Math.floor(Math.random() * a.length)], hz = m => 440 * 2 ** ((m - 69) / 12);

/* ───────── sound sources, worked out sample by sample ───────── */
const blankBuf = s => new Float32Array(Math.round(s * SR));
const addAt = (o, x, s, g = 1) => { const p = Math.round(s * SR); for (let i = 0; i < x.length && p + i < o.length; i++) o[p + i] += x[i] * g; };
const hit = (d, f) => { const o = blankBuf(d); for (let i = 0; i < o.length; i++) o[i] = f(i / SR, i); return o; };
/* one-pole-pair filter for building sources: kinds lp, hp, bp */
function biquad(x, kind, f, q = .7) {
  const w = TAU * f / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a, b = kind === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === "hp" ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [a, 0, -a], o = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (b[0] * x[i] + b[1] * x1 + b[2] * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; o[i] = v; } return o;
}
const hiss = n => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = Math.random() * 2 - 1; return o; };
const saw = p => 2 * (p % 1) - 1, WAVE = { sine: p => Math.sin(TAU * p), square: p => p % 1 < .5 ? .7 : -.7, saw };
/* harmonics stop below 16 kHz so high notes don't alias */
const osc = (kind, f, t) => { if (kind === "sine") return Math.sin(TAU * f * t); let v = 0; const top = Math.min(40, Math.floor(16000 / f)); for (let k = 1; k <= top; k += kind === "square" ? 2 : 1) v += Math.sin(TAU * f * k * t) / k; return v * .6; };
const kick = () => hit(.32, t => Math.sin(TAU * (48 * t + 9 * (1 - Math.exp(-t * 32)))) * Math.exp(-t * 11) * .95);
const snare = () => { const n = biquad(hiss(SR * .2 | 0), "hp", 1400); return hit(.2, (t, i) => (n[i] * .55 * Math.exp(-t * 22) + Math.sin(TAU * 185 * t) * .45 * Math.exp(-t * 26))); };
const hat = d => { const n = biquad(hiss(SR * d | 0), "hp", 7500); return hit(d, (t, i) => n[i] * .3 * Math.exp(-t * (d > .1 ? 14 : 60))); };
const pluck = (f, d) => { const n = Math.round(SR / f), r = hiss(n); for (let i = 1; i < n; i++) r[i] = r[i] * .6 + r[i - 1] * .4; const o = blankBuf(d); for (let i = 0; i < o.length; i++) { const j = i % n; o[i] = r[j] * Math.min(1, (o.length - i) / 800); r[j] = (r[j] + r[(j + 1) % n]) * .4985; } return o; };
const chord = (root, minor) => [0, minor ? 3 : 4, 7].map(n => hz(root + n));
const pad = (fs, d) => biquad(hit(d, t => fs.reduce((a, f) => a + osc("saw", f, t), 0) * .22 * Math.min(1, t * 20, (d - t) * 12)), "lp", 3800);
const SOURCES = {
  drums: b => { const o = blankBuf(b * 8), k = one([[0, 2, 4, 5, 6], [0, 2.5, 4, 6.5], [0, 1.5, 4, 5.5]]); k.forEach(x => addAt(o, kick(), x * b)); [1, 3, 5, 7].forEach(x => addAt(o, snare(), x * b)); for (let i = 0; i < 16; i++) addAt(o, hat(.06), i * b / 2, i % 2 ? .6 : 1); return o; },
  guitar: (b, r) => { const o = blankBuf(b * 8), run = one([[0, 7, 12, 10, 7, 3], [12, 10, 7, 5, 3, 0], [0, 3, 7, 12, 7, 10]]); run.forEach((n, i) => addAt(o, pluck(hz(r + n), b * .7), i * b, .9)); return o; },
  stabs: (b, r) => { const o = blankBuf(b * 8);[[0, 0, 1], [2.5, 0, 1], [4, -4, 0]].forEach(([x, n, m]) => addAt(o, pad(chord(r + n + 12, m), b * .4), x * b)); return o; },
  pad: (b, r) => { const o = blankBuf(b * 8); addAt(o, pad(chord(r + 12, 1), b * 4), 0); addAt(o, pad(chord(r + 8, 0), b * 4), b * 4); return o; },
  voice: (b, r) => {            // a sung "ah" made from a buzz and three vowel resonances, with s sounds and uneven levels
    const o = blankBuf(b * 8), air = blankBuf(.13), ess = hit(.13, () => 0); air.set(biquad(hiss(air.length), "hp", 5500)); for (let i = 0; i < ess.length; i++) ess[i] = air[i] * .5 * Math.sin(Math.PI * i / ess.length);
    [[0, 7, 1], [1, 10, .28], [2, 12, .95], [4, 10, .25], [5, 7, 1], [6, 3, .3]].forEach(([x, n, g]) => {
      const d = b * .72, f = hz(r + n + (r > 52 ? 0 : 12)); let p = 0; const buzz = hit(d, t => { p += f * (1 + .006 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 4)) / SR; return (saw(p) + saw(p) ** 3) * .5 * Math.min(1, t * 25, (d - t) * 14); });
      const v = blankBuf(d); [[720, 7, 1], [1180, 9, .6], [2700, 11, .32]].forEach(([ff, q, a]) => { const y = biquad(buzz, "bp", ff, q); for (let i = 0; i < v.length; i++) v[i] += y[i] * a; }); addAt(o, v, x * b + .1, g * 1.5); addAt(o, ess, x * b, .8);
    }); return o;
  },
  bass: (b, r) => { const o = blankBuf(b * 8);[0, 1.5, 2, 4, 5.5, 6].forEach((x, i) => addAt(o, biquad(hit(b * .45, t => osc("saw", hz(r - 12 - (i > 2 ? 4 : 0)), t) * .8 * Math.min(1, t * 90, (b * .45 - t) * 40)), "lp", 700), x * b)); return o; },
  note: (b, r) => hit(b * 4, t => osc("saw", hz(r), t) * .5 * Math.min(1, t * 60, (b * 4 - t) * 20)),
};
const mixOf = (...p) => { const o = new Float32Array(Math.max(...p.map(x => x[0].length))); p.forEach(([x, g]) => addAt(o, x, 0, g)); return o; };
SOURCES.band = (b, r) => mixOf([SOURCES.drums(b), .8], [SOURCES.bass(b, r), .5], [SOURCES.guitar(b, r + 12), .45], [SOURCES.pad(b, r), .3]);

/* ───────── effects ─────────  o: {c context, out, x source samples, b seconds per beat, r root note} */
const node = (o, x, y) => { const l = x.length, f = o.c.createBuffer(y ? 2 : 1, l, SR); f.copyToChannel(x, 0); if (y) f.copyToChannel(y, 1); const s = o.c.createBufferSource(); s.buffer = f; s.start(); return s; };
const gn = (o, v) => { const g = o.c.createGain(); g.gain.value = v; return g; };
const chain = (...n) => n.reduce((a, b) => (a.connect(b), b));
const dry = (o, g = 1) => chain(node(o, o.x), gn(o, g), o.out);
const filt = (o, type, f, q = .7, g = 0) => { const n = o.c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
const lfo = (o, rate, depth, to, type = "sine") => { const l = o.c.createOscillator(); l.type = type; l.frequency.value = rate; chain(l, gn(o, depth)).connect(to); l.start(); return l; };
const dly = (o, t) => { const d = o.c.createDelay(2); d.delayTime.value = t; return d; };
const panTo = (o, v) => { const p = o.c.createStereoPanner(); p.pan.value = v; return p; };
const shape = (o, f) => { const w = o.c.createWaveShaper(), n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = f(i / (n - 1) * 2 - 1); w.curve = c; w.oversample = "4x"; return w; };
const unit = x => { let s = 0; for (const v of x) s += v * v; s = Math.sqrt(s); return x.map(v => v / s); };      // so `wet` means the same for every reverb
function reverb(o, len, env, wet, tone) {
  const f = o.c.createBuffer(2, Math.round(len * SR), SR); for (let ch = 0; ch < 2; ch++) { let n = hiss(f.length); for (const [k, v] of tone || []) n = biquad(n, k, v); for (let i = 0; i < n.length; i++) n[i] *= env(i / SR); f.copyToChannel(unit(n), ch); }
  const v = o.c.createConvolver(); v.normalize = false; v.buffer = f; dry(o); chain(node(o, o.x), v, gn(o, wet), o.out);
}
const tail = t => x => 10 ** (-3 * x / t);        // falls by 60 dB in t seconds
function spring(o) {                              // short, metallic, bouncing echoes in a narrow band
  const l = Math.round(2.2 * SR), a = new Float32Array(l); for (let k = 1; k < 26; k++) for (let i = 0; i < 1700; i++) { const p = Math.round(k * .043 * SR) + i; if (p < l) { const t = i / SR; a[p] += Math.sin(TAU * (3600 * t - 40000 * t * t)) * Math.exp(-t * 60) * .84 ** k * (k % 2 ? 1 : -1); } }
  const f = o.c.createBuffer(1, l, SR); f.copyToChannel(unit(biquad(biquad(a, "hp", 350), "lp", 3600)), 0); const v = o.c.createConvolver(); v.normalize = false; v.buffer = f; dry(o, .9); chain(node(o, o.x), v, gn(o, .75), o.out);
}
const taps = (o, list) => { dry(o); list.forEach(([t, g, p = 0]) => chain(node(o, o.x), dly(o, t), gn(o, g), panTo(o, p), o.out)); };
const env = (x, a, r) => { const o = new Float32Array(x.length), A = Math.exp(-1 / (a * SR)), R = Math.exp(-1 / (r * SR)); let e = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); e = v > e ? A * e + (1 - A) * v : R * e + (1 - R) * v; o[i] = e; } return o; };
const map = (o, f) => { const y = new Float32Array(o.x.length); for (let i = 0; i < y.length; i++) y[i] = f(o.x[i], i, i / SR); return y; };
const send = (o, y) => node(o, y).connect(o.out);
const plus = (o, y, g) => { dry(o); chain(node(o, y), gn(o, g), o.out); };
const crackle = n => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = Math.random() < .0004 ? rnd(-1, 1) : (o[i - 1] || 0) * .55; return o; };
const tone = (o, kind, f, a) => map(o, (v, i, t) => { const p = t % (o.b * 2), d = o.b * 1.7; return p > d ? 0 : osc(kind, f(t), t) * a * Math.min(1, p * 80, (d - p) * 60); });
/* play a note list on a saw synth, following pitch smoothly for glides */
function lead(o, glide, voices) { const ns = [0, 7, 3, 10].map(n => hz(o.r + n)), step = o.b * 2, ph = voices.map(() => 0); return map(o, (v, i, t) => { const k = Math.min(3, Math.floor(t / step)), p = t - k * step, f = glide && k ? ns[k - 1] * (ns[k] / ns[k - 1]) ** Math.min(1, p / .28) : ns[k], g = glide ? Math.min(1, t * 60) : Math.min(1, p * 90, (step - p) * 25); return voices.reduce((a, d, j) => { ph[j] += f * d / SR; return a + saw(ph[j]); }, 0) * .28 * Math.max(0, g); }); }
const swing = (o, late, loose, vel) => { const y = new Float32Array(o.x.length); for (let i = 0; i < 16; i++) { const t = i * o.b / 2 + (i % 2 ? late * o.b / 2 : 0) + (loose ? rnd(0, .05) : 0), g = vel ? (i % 4 === 0 ? 1 : i % 2 ? .22 : .5) : .8; addAt(y, hat(.06), t, g * 1.3); if (i % 4 === 0) addAt(y, kick(), t, vel ? g : .8); if (i % 4 === 2) addAt(y, snare(), t, .8); } return y; };

/* ───────── the exercises ─────────  option: [name, how to recognise it, how to make it] */
const EARS = [
  { id: "wave", t: "snd", name: "Waveforms", q: "Which waveform is playing?", src: ["note"], solo: 1, o: [
    ["Sine", "Smooth and pure, with nothing above the note itself.", o => send(o, tone(o, "sine", () => hz(o.r), .5))],
    ["Square", "Hollow and buzzy, a bit like a clarinet or an old game.", o => send(o, tone(o, "square", () => hz(o.r), .5))],
    ["Sawtooth", "The brightest and buzziest. Full of harmonics.", o => send(o, tone(o, "saw", () => hz(o.r), .5))],
    ["White noise", "A hiss with no note you could sing.", o => { const n = hiss(o.x.length); send(o, map(o, (v, i, t) => t % (o.b * 2) > o.b * 1.7 ? 0 : n[i] * .3)); }]] },
  { id: "sweep", t: "snd", name: "Filter sweeps", q: "B has a moving filter. What is it doing?", src: ["pad", "band"], o: [
    ["Low pass opening", "Starts dull and muffled, then the highs come in.", o => sweep(o, "lowpass", 160, 12000)],
    ["Low pass closing", "Starts normal, then the highs go until only the low part is left.", o => sweep(o, "lowpass", 12000, 160)],
    ["High pass rising", "Starts full, then the bass goes and it turns thin.", o => sweep(o, "highpass", 25, 4000)],
    ["High pass falling", "Starts thin, then the bass comes back.", o => sweep(o, "highpass", 4000, 25)]] },
  { id: "lfo", t: "snd", name: "Where is the LFO going?", q: "B has an LFO on one setting. Which one?", src: ["pad"], o: [
    ["Pitch (vibrato)", "The note itself wobbles up and down.", o => { const d = dly(o, .012); lfo(o, 5.5, .0011, d.delayTime); chain(node(o, o.x), d, o.out); }],
    ["Volume (tremolo)", "Same note, same tone, but it gets louder and quieter.", o => { const g = gn(o, .55); lfo(o, 5.5, .45, g.gain); chain(node(o, o.x), g, o.out); }],
    ["Filter cut-off (wobble)", "It goes dull then bright, like ‘wow wow’.", o => { const f = filt(o, "lowpass", 900, 4); lfo(o, 4, 2600, f.detune); chain(node(o, o.x), f, o.out); }],
    ["Pan (auto-pan)", "It moves between left and right. You need headphones.", o => { const p = panTo(o, 0); lfo(o, 1.2, 1, p.pan); chain(node(o, o.x), p, o.out); }]] },
  { id: "synth", t: "snd", name: "How the synth is set", q: "How has this synth been set up?", src: ["note"], solo: 1, o: [
    ["One oscillator", "Plain and still. Each note starts cleanly.", o => send(o, lead(o, 0, [1]))],
    ["Two detuned oscillators", "Thicker, with a slow beating movement inside the note.", o => send(o, lead(o, 0, [1.006, .994]))],
    ["Portamento", "The pitch slides from each note to the next.", o => send(o, lead(o, 1, [1]))],
    ["Second oscillator an octave down", "The same tune with a deeper copy underneath. No beating.", o => send(o, lead(o, 0, [1, .5]))]] },
  { id: "eq", t: "mix", name: "EQ: which range is boosted?", q: "One range is boosted in B. Which one?", src: ["band", "drums"], o: [
    ["Lows, around 100 Hz", "Heavier and boomier. Listen to the kick and bass.", o => bell(o, 100)],
    ["Low mids, around 400 Hz", "Boxy and muddy.", o => bell(o, 400)],
    ["High mids, around 3 kHz", "Forward and harsh. Attack and picking stick out.", o => bell(o, 3000)],
    ["Highs, around 10 kHz", "Airy and fizzy. Listen to the hi-hats.", o => bell(o, 10000)]] },
  { id: "eqtype", t: "mix", name: "EQ shapes", q: "Which EQ has been used on B?", src: ["band"], o: [
    ["High pass filter", "The bass has gone, but the highs are the same.", o => chain(node(o, o.x), filt(o, "highpass", 450), filt(o, "highpass", 450), o.out)],
    ["Low pass filter", "The highs have gone, as if it's in the next room.", o => chain(node(o, o.x), filt(o, "lowpass", 900), filt(o, "lowpass", 900), o.out)],
    ["Band pass filter", "Lows and highs have both gone. The telephone sound.", o => chain(node(o, o.x), filt(o, "highpass", 500), filt(o, "highpass", 500), filt(o, "lowpass", 2600), filt(o, "lowpass", 2600), o.out)],
    ["High shelf boost", "Everything is still there, and the top is brighter.", o => chain(node(o, o.x), filt(o, "highshelf", 4000, .7, 13), o.out)],
    ["Low shelf boost", "Everything is still there, and the bottom is heavier.", o => chain(node(o, o.x), filt(o, "lowshelf", 220, .7, 12), o.out)]] },
  { id: "pan", t: "mix", name: "Pan position", q: "Where is this part panned?", src: ["guitar", "stabs", "voice"], solo: 1, phones: 1, o: [["Hard left", -1], ["Part left", -.45], ["Centre", 0], ["Part right", .45], ["Hard right", 1]].map(([n, v]) => [n, v === 0 ? "The same in both ears, so it seems to be inside your head." : Math.abs(v) === 1 ? `Only in the ${v < 0 ? "left" : "right"} ear.` : `In both ears, but stronger in the ${v < 0 ? "left" : "right"}.`, o => chain(node(o, o.x), panTo(o, v), o.out)]) },
  { id: "dyn", t: "mix", name: "Compressor, gate or de-esser", q: "The vocal in B has been processed. With what?", src: ["voice"], pre: o => { const n = hiss(o.x.length); return map(o, (v, i) => v + n[i] * .012); }, o: [
    ["Compressor", "Quiet notes come up close to the loud ones, and so does the hiss.", o => { const e = env(o.x, .004, .12), t = .05; send(o, map(o, (v, i) => e[i] > t ? v * (e[i] / t) ** -.8 : v)); }],
    ["Gate", "The hiss vanishes between notes.", o => { const e = env(o.x, .002, .03); let g = 0; send(o, map(o, (v, i) => { g += ((e[i] > .03 ? 1 : 0) - g) * .003; return v * g; })); }],
    ["De-esser", "Only the s sounds are softer. The notes are the same.", o => { const h = biquad(o.x, "hp", 5000), e = env(h, .002, .03); send(o, map(o, (v, i) => v - h[i] * Math.min(.95, Math.max(0, (e[i] - .015) * 40)))); }]] },
  { id: "move", t: "mix", name: "Automation and pumping", q: "The level or position in B changes over time. How?", src: ["pad"], pre: o => { const y = o.x.slice(); for (let i = 0; i < 8; i++) addAt(y, kick(), i * o.b, .5); return y; }, o: [
    ["Fade in", "Slowly gets louder all the way through.", o => ride(o, t => (t / (o.b * 8)) ** 1.5)],
    ["Fade out", "Slowly gets quieter all the way through.", o => ride(o, t => Math.max(0, 1 - t / (o.b * 8)) ** 1.5)],
    ["Pumping", "Ducks each time the kick hits, then swells back up.", o => ride(o, t => { const p = t % o.b / o.b; return p < .06 ? 1 : .12 + .88 * Math.min(1, (p - .06) * 1.25); })],
    ["Pan automation", "Travels from one side to the other. You need headphones.", o => { const p = panTo(o, -1), d = one([-1, 1]); p.pan.setValueAtTime(d, 0); p.pan.linearRampToValueAtTime(-d, o.b * 8); chain(node(o, o.x), p, o.out); }]] },
  { id: "bal", t: "mix", name: "Balance: what changed?", q: "One part is louder in B. Which one?", src: ["band"], parts: 1, keep: 1, o: ["Drums", "Bass", "Guitar", "Synth pad"].map((n, k) => [n, ["Follow the kick and snare.", "Follow the lowest notes.", "Follow the plucked tune.", "Follow the long held chords."][k], o => send(o, mixOf(...o.p.map(([x, g], i) => [x, g * (i === k ? 2.3 : 1)])))]) },
  { id: "rev", t: "fx", name: "Reverb types", q: "Which reverb is on B?", src: ["drums", "stabs", "guitar"], tail: 2.5, o: [
    ["Room", "Short and natural, like clapping in a bedroom.", o => reverb(o, .5, tail(.38), .6, [["lp", 6000]])],
    ["Hall", "Long and smooth, with a small gap before it starts.", o => reverb(o, 3.6, t => t < .045 ? 0 : tail(3.4)(t - .045), .6, [["lp", 4200]])],
    ["Plate", "Bright and dense straight away, with no sense of a real room.", o => reverb(o, 1.9, tail(1.7), .6, [["hp", 500]])],
    ["Spring", "Twangy and metallic, with a boing in it.", spring],
    ["Gated", "A big burst that stops dead.", o => reverb(o, .26, t => t < .25 ? 1 : 0, .9, [["hp", 200]])],
    ["Reversed", "Swells up after each note, then cuts off.", o => reverb(o, .75, t => (t / .75) ** 2.4, .75, [["lp", 7000]])]] },
  { id: "rtime", t: "fx", name: "Reverb time", q: "How long is the reverb on B?", src: ["drums", "stabs"], tail: 3, o: [["About 0.5 seconds", .5, "Gone before the next beat."], ["About 1.5 seconds", 1.5, "Hangs over the next beat or two."], ["About 4 seconds", 4, "Still ringing long after the last note."]].map(([n, t, w]) => [n, w, o => reverb(o, t, tail(t), .55, [["lp", 6500]])]) },
  { id: "delay", t: "fx", name: "Delay types", q: "Which delay is on B?", src: ["stabs", "voice", "guitar"], tail: 1.5, thin: 1, o: [
    ["Slapback", "One quick repeat, almost joined to the note.", o => taps(o, [[.115, .65]])],
    ["Ping pong", "Repeats swap from side to side. You need headphones.", o => taps(o, [1, 2, 3, 4, 5].map(k => [o.b * k / 2, .7 * .68 ** (k - 1), k % 2 ? -1 : 1]))],
    ["Timed, one place", "Even repeats that fade, all in the middle.", o => taps(o, [1, 2, 3, 4, 5].map(k => [o.b * k / 2, .7 * .68 ** (k - 1)]))],
    ["Multi-tap", "Repeats at uneven times and levels.", o => taps(o, [[.19, .4, -.4], [.31, .7, .5], [.62, .35, -.2], [.7, .55, .3]])]] },
  { id: "dnote", t: "fx", name: "Delay time as a note", q: "The click is the beat. What note length is the delay on B?", src: ["stabs"], tail: 1, thin: 1, o: [["1/4 note", 1, "The repeat lands on the next click."], ["1/8 note", .5, "The repeat lands halfway between clicks."], ["1/16 note", .25, "The repeat comes very quickly, a quarter of the way to the next click."]].map(([n, k, w]) => [n, w, o => taps(o, [[o.b * k, .7], [o.b * k * 2, .32]])]), click: 1 },
  { id: "mod", t: "fx", name: "Chorus, flanger, phaser, tremolo", q: "Which effect is on B?", src: ["guitar", "pad"], o: [
    ["Chorus", "Thicker and shimmery, as if two people are playing.", o => { dry(o, .8);[[.021, -.7, .8], [.027, .7, 1.1]].forEach(([t, p, r]) => { const d = dly(o, t); lfo(o, r, .0035, d.delayTime); chain(node(o, o.x), d, gn(o, .7), panTo(o, p), o.out); }); }],
    ["Flanger", "A metallic whoosh, like a jet going past.", o => { const y = new Float32Array(o.x.length); send(o, map(o, (v, i, t) => { const d = (.0033 - .0029 * Math.cos(TAU * .3 * t)) * SR, p = i - d, j = Math.floor(p), w = j > 0 ? y[j] + (y[j + 1] - y[j]) * (p - j) : 0; y[i] = v + w * .7; return v + w; })); }],
    ["Phaser", "A soft, watery swirl. Less metallic than a flanger.", o => { dry(o, .7); let n = node(o, o.x); for (let i = 0; i < 6; i++) { const a = filt(o, "allpass", 750, .6); lfo(o, .5, 1900, a.detune); n = chain(n, a); } chain(n, gn(o, .7), o.out); }],
    ["Tremolo", "The volume pulses. The tone doesn't change.", o => { const g = gn(o, .5); lfo(o, 6, .48, g.gain); chain(node(o, o.x), g, o.out); }]] },
  { id: "dirt", t: "fx", name: "Distortion, wah and lo-fi", q: "Which effect is on B?", src: ["guitar"], o: [
    ["Overdrive", "Warm and slightly rough. You can still hear each note well.", o => chain(node(o, o.x), gn(o, 5), shape(o, v => Math.tanh(2.2 * v)), filt(o, "lowpass", 5200), o.out)],
    ["Fuzz", "Heavy, buzzy and sustained, almost like a synth.", o => chain(node(o, o.x), gn(o, 60), shape(o, v => Math.max(-.8, Math.min(.8, v * 30))), filt(o, "lowpass", 6500), o.out)],
    ["Bit-crusher", "Gritty and digital, like an old game or a broken speaker.", o => { let h = 0; const pk = o.x.reduce((a, v) => Math.max(a, Math.abs(v)), 0) || 1; send(o, map(o, (v, i) => { if (i % 9 === 0) h = Math.round(v / pk * 6) / 6 * pk; return h; })); }],
    ["Wah wah", "A narrow filter that opens and closes, like saying ‘wah’.", o => { const f = filt(o, "bandpass", 850, 4.5); lfo(o, 1 / o.b, 1500, f.detune); dry(o, .06); chain(node(o, o.x), f, gn(o, 3), o.out); }],
    ["Telephone effect", "Thin and boxed in, with no lows and no highs.", o => chain(node(o, o.x), filt(o, "highpass", 600), filt(o, "highpass", 600), filt(o, "lowpass", 2600), filt(o, "lowpass", 2600), o.out)]] },
  { id: "fault", t: "aud", name: "What's wrong with it?", q: "Something is wrong with B. What is it?", src: ["voice", "guitar"], keep: 1, o: [
    ["Hiss", "A steady ‘shhh’ behind everything. Often gain set too low, then turned up.", o => plus(o, hiss(o.x.length), .035)],
    ["Mains hum", "A low steady buzz, at 50 Hz and above. Often an earth loop or an unbalanced lead.", o => plus(o, map(o, (v, i, t) => Math.sin(TAU * 50 * t) + .6 * Math.sin(TAU * 100 * t) + .5 * Math.sin(TAU * 150 * t) + .3 * Math.sin(TAU * 250 * t)), .07)],
    ["Digital clipping", "Harsh crackle on the loud notes only. The gain was too high.", o => { const pk = o.x.reduce((a, v) => Math.max(a, Math.abs(v)), 0); send(o, map(o, v => Math.max(-.34, Math.min(.34, v / pk)) * pk * 1.9)); }],
    ["Clicks from bad edits", "Single sharp ticks. The cuts needed short crossfades.", o => { const y = new Float32Array(o.x.length); for (let i = 1; i < 7; i++) { const p = Math.round((i + rnd(-.3, .3)) * o.b * SR); for (let j = 0; j < 40; j++) y[p + j] = (1 - j / 40) * .9; } plus(o, y, .6); }]] },
  { id: "feel", t: "aud", name: "Quantise, swing and velocity", q: "How has this drum part been programmed?", src: ["drums"], solo: 1, keep: 1, o: [
    ["Hard quantised, one velocity", "Exactly even, and every hi-hat is the same.", o => send(o, swing(o, 0, 0, 0))],
    ["Swing quantise", "Every second hi-hat is late, so it shuffles: long, short, long, short.", o => send(o, swing(o, .34, 0, 0))],
    ["Hard quantised, varied velocity", "Exactly even, but some hits are louder, which gives accents.", o => send(o, swing(o, 0, 0, 1))],
    ["Not quantised", "The timing is loose and uneven. Hits land a little late.", o => send(o, swing(o, 0, 1, 0))]] },
  { id: "media", t: "rec", name: "Tape and vinyl faults", q: "What does B have that A doesn't?", src: ["pad", "guitar"], keep: 1, o: [
    ["Tape hiss", "A steady, even ‘shhh’.", o => plus(o, hiss(o.x.length), .03)],
    ["Vinyl crackle", "Random little pops and ticks.", o => plus(o, crackle(o.x.length), .5)],
    ["Wow and flutter", "The pitch wavers, because the tape speed isn't steady.", o => { const d = dly(o, .03); lfo(o, .9, .0032, d.delayTime); lfo(o, 7, .00025, d.delayTime); chain(node(o, o.x), d, o.out); }],
    ["Dropouts", "The sound dips and dulls for a moment where the tape is damaged.", o => { const f = filt(o, "lowpass", 16000), g = gn(o, 1);[1.4, 3.7, 6.2].forEach(k => { const t = k * o.b; g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(.12, t + .03); g.gain.setValueAtTime(.12, t + .22); g.gain.linearRampToValueAtTime(1, t + .32); f.frequency.setValueAtTime(16000, t); f.frequency.setValueAtTime(700, t + .03); f.frequency.setValueAtTime(16000, t + .3); }); chain(node(o, o.x), f, g, o.out); }]] },
];
function sweep(o, type, a, b) { const f = filt(o, type, a, 1.5), l = o.x.length / SR; f.frequency.setValueAtTime(a, 0); f.frequency.exponentialRampToValueAtTime(b, l * .92); chain(node(o, o.x), f, o.out); }
const bell = (o, f) => chain(node(o, o.x), filt(o, "peaking", f, 1, 13), o.out);
const ride = (o, f) => send(o, map(o, (v, i, t) => v * f(t)));
const EBY = Object.fromEntries(EARS.map(e => [e.id, e]));

/* ───────── rendering and playing ───────── */
/* one question's raw material, so A, B and "hear the others" all share the same notes */
function newTake(e) {
  const b = 60 / rnd(88, 118), r = Math.round(rnd(45, 53)), s = one(e.src), o = { b, r };
  if (e.parts) { o.p = [[SOURCES.drums(b), .7], [SOURCES.bass(b, r), .5], [SOURCES.guitar(b, r + 12), .5], [SOURCES.pad(b, r), .32]]; o.x = mixOf(...o.p); }
  else o.x = SOURCES[s](b, e.t === "snd" && s === "note" ? r + 4 : r);
  if (e.thin) { const cut = Math.round(b * 5 * SR), y = o.x.slice(); for (let i = 0; i < y.length; i++) { const p = i / SR / b; if (p % 4 > .95) y[i] = 0; else if (p % 4 > .85) y[i] *= (.95 - p % 4) * 10; } o.x = y; o.cut = cut; }
  if (e.pre) o.x = e.pre(o);
  return o;
}
const energy = b => { let s = 0, p = 0; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) { s += v * v; p = Math.max(p, Math.abs(v)); } return { rms: Math.sqrt(s / b.length / b.numberOfChannels) || 1e-6, peak: p || 1e-6 }; };
async function renderEar(e, take, make) {
  const secs = take.b * 8 + (e.tail || 0), c = new OfflineAudioContext(2, Math.round(secs * SR), SR), out = c.createGain(); out.connect(c.destination);
  make({ ...take, c, out });
  if (e.click) { const y = blankBuf(secs); for (let t = 0; t < secs; t += take.b) addAt(y, hit(.03, x => Math.sin(TAU * 1600 * x) * Math.exp(-x * 160)), t, .16); node({ c }, y).connect(c.destination); }
  return c.startRendering();
}
const scaled = (b, g) => { for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; } return b; };
/* A and B are matched in level, so nobody can answer by picking the louder one */
async function renderPair(e, take, k) {
  const b = await renderEar(e, take, e.o[k][2]), a = e.solo ? null : await renderEar(e, take, o => dry(o)), eb = energy(b), ea = a && energy(a);
  let ga = 1, gb = 1; if (a && !e.keep) gb = ea.rms / eb.rms; const pk = Math.max(eb.peak * gb, a ? ea.peak * ga : 0), n = Math.min(.89 / pk, .14 / (eb.rms * gb)); return { a: a && scaled(a, ga * n), b: scaled(b, gb * n) };
}
const EP = { ctx: null, src: [], g: {}, on: "", start: 0 };
function earStop() { EP.src.forEach(s => { try { s.stop(); } catch { } }); EP.src = []; EP.on = ""; markEar(); }
function earPlay(which) {
  if (!Y || !Y.pair) return; const c = EP.ctx || (EP.ctx = new (window.AudioContext || window.webkitAudioContext)());
  if (navigator.audioSession) try { navigator.audioSession.type = "playback"; } catch { }       // so an iPhone on silent still plays
  c.resume(); if (EP.on === which) { earStop(); return; }
  if (EP.on && EP.src.length) { for (const k in EP.g) EP.g[k].gain.setTargetAtTime(k === which ? 1 : 0, c.currentTime, .008); EP.on = which; markEar(); return; }
  EP.g = {}; EP.src = Object.entries(Y.pair).filter(([, b]) => b).map(([k, b]) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = k === which ? 1 : 0; s.connect(g); g.connect(c.destination); s.start(c.currentTime + .05); EP.g[k] = g; return s; });
  EP.on = which; markEar(); clearTimeout(EP.t); EP.t = setTimeout(earStop, 120e3);       // so a loop left on doesn't play for ever
}
const markEar = () => $$("[data-act=earplay]").forEach(b => { const on = b.dataset.v === EP.on; b.setAttribute("aria-pressed", on); b.querySelector("i").textContent = on ? "■" : "▶"; });

/* ───────── pages ───────── */
let Y = null;      // { list of exercises, i, right, e, k, take, pair, done }
const earStat = id => (S.ear && S.ear[id]) || { n: 0, got: 0, mix: {} };
/* the pair you confuse most, once it has happened twice */
function earMix(id) { const m = Object.entries(earStat(id).mix).sort((a, b) => b[1] - a[1])[0]; if (!m || m[1] < 2) return ""; const [a, b] = m[0].split(">").map(i => EBY[id].o[i]?.[0]); return a && b ? `You've called ${a.toLowerCase()} “${b.toLowerCase()}” ${m[1]} times.` : ""; }
function viewEars(id) {
  if (id && EBY[id] || id === "mixed") return viewEar(id);
  return `<p class="lead"><a href="#/listen">Listening</a></p><h1>Ear training</h1><p class="lead">Learn to name what you hear in Component 3. The app makes every sound itself. Use headphones.</p>
  <a class="btn main" href="#/ears/mixed">Mixed 10</a>
  ${["fx", "mix", "snd", "aud", "rec"].map(t => `<h2 style="margin-top:30px">${shortName(t)}</h2><ul class="strips gap" style="margin-top:12px">${EARS.filter(e => e.t === t).map(e => { const s = earStat(e.id), m = earMix(e.id); return `<li class="strip ear"><a class="name" href="#/ears/${e.id}"><b>${e.name}</b><small>${m || e.o.map(o => o[0].replace(/, around.*| \(.*/, "")).join(", ")}</small></a><div class="meter"><i aria-hidden="true"><b style="width:${pct(s.got, s.n) || 0}%"></b></i>${s.n ? `${pct(s.got, s.n)}% over ${s.n}` : "Not tried yet"}</div><a class="btn" href="#/ears/${e.id}">Start</a></li>`; }).join("")}</ul>`).join("")}`;
}
const newEar = id => ({ id, i: 0, right: 0, n: 10, last: -1, learn: false });
async function nextEar() {
  earStop(); const me = Y; if (!me) return; let e = EBY[me.id]; if (!e) { const w = EARS.map(x => { const s = earStat(x.id); return [(s.n ? s.got / s.n : .4) + Math.random() * .6, x]; }).filter(x => x[1] !== me.e).sort((a, b) => a[0] - b[0]); e = w[0][1]; }
  let k; do k = Math.floor(Math.random() * e.o.length); while (e.o.length > 3 && me.e === e && k === me.last && Math.random() < .7);
  Object.assign(me, { e, k, last: k, done: null, pair: null, heard: k, take: newTake(e) }); render(false);
  try { const pair = await renderPair(e, me.take, k); if (Y !== me || me.k !== k) return; me.pair = pair; } catch { if (Y === me) me.fail = true; }
  if (route().name === "ears") render(false);
}
const playBtn = (v, t) => `<button class="btn play" data-act="earplay" data-v="${v}" aria-pressed="false"><i aria-hidden="true">▶</i> ${t}</button>`;
function viewEar(id) {
  if (!Y || Y.id !== id) { earStop(); Y = newEar(id); setTimeout(nextEar); }
  if (Y.i >= Y.n) return `<p class="lead"><a href="#/ears">Ear training</a></p><h1>${Y.right} out of ${Y.n}</h1><p class="lead">Saved to this session.${EBY[id] && earMix(id) ? " " + earMix(id) : ""}</p><div class="row"><button class="btn main" data-act="earagain">Do 10 more</button><a class="btn" href="#/ears">Choose another</a><a class="btn" href="#/session">See session</a></div>`;
  const e = Y.e; if (!e) return `<h1>Ear training</h1><p class="lead">Making the sound…</p>`;
  const head = `<p class="lead"><a href="#/ears">Ear training</a></p><h1 style="font-size:1.4rem">${e.name}</h1><div class="qhead gap"><span>${Y.i + 1} of ${Y.n}</span><span>${Y.right} right</span></div><div class="prog"><b style="width:${Y.i / Y.n * 100}%"></b></div>`;
  const wait = Y.fail ? `<p>This browser can't make the sounds. Try updating it.</p>` : Y.pair ? "" : `<p class="dimt" role="status">Making the sound…</p>`;
  const deck = `<div class="row deckrow">${e.solo ? playBtn("b", "Play") : playBtn("a", "A: before") + playBtn("b", Y.done ? "B: " + e.o[Y.heard][0].toLowerCase() : "B: after")}</div>`;
  const ans = Y.done === null ? `<div class="opts gap">${e.o.map((o, i) => `<button class="opt" data-act="earans" data-i="${i}" ${Y.pair ? "" : "disabled"}><span><kbd>${i + 1}</kbd> ${o[0]}</span></button>`).join("")}</div>`
    : `<div class="fb" aria-live="polite"><strong>${Y.done === Y.k ? "Correct" : "Not this time"}: ${e.o[Y.k][0].toLowerCase()}</strong><p>${e.o[Y.k][1]}</p>${Y.done === Y.k ? "" : `<p>You said ${e.o[Y.done][0].toLowerCase()}. ${e.o[Y.done][1]}</p>`}</div>
      <h3 class="gap">Hear the others on the same notes</h3><div class="row" style="margin-top:10px">${e.o.map((o, i) => `<button class="btn" data-act="earhear" data-i="${i}" aria-pressed="${Y.heard === i}">${o[0]}</button>`).join("")}</div>
      <div class="row gap"><button class="btn main" data-act="earnext">${Y.i + 1 < Y.n ? "Next sound" : "See results"}</button></div>`;
  return `${head}<section class="card"><p class="dimt">${shortName(e.t)}${e.phones ? ". Headphones needed" : ""}</p><h2 class="q">${e.q}</h2>${wait}${deck}${ans}</section>
   <details class="card"><summary>What to listen for</summary><dl class="terms">${e.o.map(o => `<div><dt>${o[0]}</dt><dd>${o[1]}</dd></div>`).join("")}</dl></details>`;
}
const EA = {
  earplay(b) { earPlay(b.dataset.v); },
  earans(b) {
    if (Y.done !== null || !Y.pair) return; const k = +b.dataset.i, ok = k === Y.k, e = Y.e; Y.done = k; Y.right += ok;
    const all = S.ear || (S.ear = {}), s = all[e.id] || (all[e.id] = { n: 0, got: 0, mix: {} }); s.n++; s.got += ok; if (!ok) { const m = Y.k + ">" + k; s.mix[m] = (s.mix[m] || 0) + 1; }
    record(e.t, "EAR:" + e.id, ok ? 1 : 0, 1); render(false); markEar(); $("[data-act=earnext]").focus({ preventScroll: true });
  },
  async earhear(b) { const me = Y, i = +b.dataset.i, was = me.i; b.textContent = "Making it…"; const pair = await renderPair(me.e, me.take, i); if (Y !== me || me.i !== was) return; earStop(); me.pair = pair; me.heard = i; render(false); earPlay("b"); },
  earnext() { Y.i++; if (Y.i >= Y.n) { earStop(); render(); } else nextEar(); },
  earagain() { Y = newEar(Y.id); render(); nextEar(); },
};
document.addEventListener("keydown", e => { if (route().name !== "ears" || !Y || !Y.e || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const n = +e.key; if (n >= 1 && Y.done === null && n <= Y.e.o.length && Y.pair) { e.preventDefault(); EA.earans({ dataset: { i: n - 1 } }); } else if (/^[ab]$/i.test(e.key)) earPlay(Y.e.solo ? "b" : e.key.toLowerCase()); });

/* ───────── "Hear it" buttons in the notes ─────────  topic: { heading: exercise } */
const HEAR = {
  fx: { "Reverb types": "rev", "Describing a reverb": "rtime", "Delay types": "delay", "Flange, chorus, phaser and tremolo": "mod", "Distortion": "dirt" },
  mix: { "EQ shapes": "eqtype", "Where things live": "eq", "Gates, expanders, limiters and de-essers": "dyn", "Automation, balance and mastering": "move" },
  snd: { "Waveforms": "wave", "Filters and LFOs on a synth": "lfo" }, aud: { "Sequencing": "feel" }, cap: { "Gain structure": "fault" }, rec: { "Analogue equipment": "media" },
};
const hearRow = (t, h) => { const e = EBY[(HEAR[t] || {})[h]]; return e ? `<div class="hear noprint" role="group" aria-label="Hear these"><b>Hear it</b>${e.solo ? "" : `<button class="btn" data-act="hear" data-e="${e.id}" data-i="-1" aria-pressed="false">Without</button>`}${e.o.map((o, i) => `<button class="btn" data-act="hear" data-e="${e.id}" data-i="${i}" aria-pressed="false">${o[0]}</button>`).join("")}</div>` : ""; };
const HP = { e: "", take: null, made: {}, src: null, btn: null, tok: 0 };
function hearStop() { HP.tok++; if (HP.src) { HP.src.onended = null; try { HP.src.stop(); } catch { } HP.src = null; } if (HP.btn) { HP.btn.setAttribute("aria-pressed", "false"); HP.btn = null; } }
EA.hear = async b => {
  const same = HP.btn === b; hearStop(); if (same) return; const tok = HP.tok, e = EBY[b.dataset.e], i = +b.dataset.i;
  const c = EP.ctx || (EP.ctx = new (window.AudioContext || window.webkitAudioContext)()); if (navigator.audioSession) try { navigator.audioSession.type = "playback"; } catch { } c.resume();
  HP.btn = b; b.setAttribute("aria-pressed", "true");
  if (HP.e !== e.id) { HP.e = e.id; HP.take = newTake(e); HP.made = {}; }      // the same notes for every button in a row, so only the effect changes
  try {
    const buf = HP.made[i] || (HP.made[i] = i < 0 ? (await renderPair(e, HP.take, 0)).a : (await renderPair(e, HP.take, i)).b); if (tok !== HP.tok) return;
    const s = HP.src = c.createBufferSource(); s.buffer = buf; s.connect(c.destination); s.onended = hearStop; s.start();
  } catch { if (tok === HP.tok) { hearStop(); toast("This browser can't make that sound."); } }
};
