/* Paste-in check for ears.js, run in the browser: measures each made sound, because nobody can listen in a test.
   In the console:  await import("./tests/earcheck.js"); await earcheck("rev") */
const bandE = (x, f1, f2) => { let y = x; if (f1) y = biquad(biquad(y, "hp", f1), "hp", f1); if (f2) y = biquad(biquad(y, "lp", f2), "lp", f2); let s = 0; for (const v of y) s += v * v; return 10 * Math.log10(s / y.length + 1e-12); };
globalThis.earcheck = async id => {
  const out = []; for (const e of EARS.filter(e => !id || e.id === id)) for (const s of e.src) {
    const take = newTake({ ...e, src: [s] }); for (let k = 0; k < e.o.length; k++) {
      const t0 = performance.now(), { a, b } = await renderPair(e, take, k), ms = Math.round(performance.now() - t0), L = b.getChannelData(0), R = b.getChannelData(1), M = L.map((v, i) => (v + R[i]) / 2), A = a && a.getChannelData(0);
      const { rms, peak } = energy(b), bands = [[0, 200], [200, 800], [800, 3000], [3000, 7000], [7000, 0]].map(([p, q]) => Math.round(bandE(M, p, q) - (A ? bandE(A, p, q) : 0)));
      let l = 0, r = 0, sd = 0, bad = 0; for (let i = 0; i < L.length; i++) { l += L[i] ** 2; r += R[i] ** 2; sd += (L[i] - R[i]) ** 2; if (!(Math.abs(L[i]) <= 1)) bad++; }
      const w = Math.round(.02 * SR), en = []; for (let i = 0; i + w < M.length; i += w) { let z = 0; for (let j = i; j < i + w; j++) z += M[j] ** 2; en.push(10 * Math.log10(z / w + 1e-9)); }
      const so = [...en].sort((x, y) => x - y), q = p => Math.round(so[Math.floor(p * (so.length - 1))]);
      out.push(`${e.id}/${s}/${e.o[k][0].slice(0, 18)}: ${ms}ms pk${peak.toFixed(2)} rms${rms.toFixed(3)}${bad ? " BAD" + bad : ""} bands[${bands}] LR${Math.round(10 * Math.log10((l + 1e-9) / (r + 1e-9)))} side${Math.round(10 * Math.log10((sd + 1e-9) / (l + r + 1e-9)))} env p10/50/90 ${q(.1)}/${q(.5)}/${q(.9)}`);
    }
  } return out.join("\n");
};
/* level of each beat after the last note, in dB below the loudest moment: shows how long a tail really lasts */
globalThis.tailcheck = async (id, s) => { const e = EBY[id], take = newTake({ ...e, src: [s] }), r = []; for (let k = 0; k < e.o.length; k++) { const { b } = await renderPair(e, take, k), x = b.getChannelData(0), w = Math.round(.1 * SR), en = []; for (let i = 0; i + w < x.length; i += w) { let z = 0; for (let j = i; j < i + w; j++) z += x[j] ** 2; en.push(Math.round(10 * Math.log10(z / w + 1e-9))); } r.push(e.o[k][0] + ": " + en.slice(0, 60).join(" ")); } return r.join("\n"); };
