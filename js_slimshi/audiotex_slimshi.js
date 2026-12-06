/* Recorded-sounding textures, synthesised once into buffers and then only played back.
   Water is mostly bubbles: every drop and every torn bit of surface film rings for a few
   milliseconds at its Minnaert pitch (about 3.3 kHz·mm / radius) and that pitch rises as it
   decays (van den Doel's model). A line ripping through the film is a dense bed of tiny high
   bubbles over a fizz of spray; a splash is a slap, a body of water and a tail of bigger,
   slower bubbles. Mechanical things (a drag ratchet, a reel's gears, a creaking rod, a
   cracking blank) are short excitations ringing a few resonant modes.
   Everything is deterministic (seeded) and loops seamlessly where it loops: grains that run
   past the end wrap round to the start, so a loop point has nothing to click on. Every grain
   fades in over at least a few samples, so nothing steps. */

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const TAU = Math.PI * 2;

/* one bubble: f0 Hz, amplitude a, written at sample i0 (wrapping when loop) */
function bubble(out, sr, i0, f0, a, { rise = 0.1, loop = false, decayMul = 1, attack = 0.0012 } = {}) {
  const r = 3.3 / f0;                                        // radius in metres (f0 in Hz)
  const d = (0.13 / r + 0.0072 * Math.pow(r, -1.5)) * decayMul; // damping, 1/s
  const len = Math.min(Math.floor(sr * 7 / d), sr);
  const sigma = rise * d;
  // the onset: a real bubble 'plinks', but a sinusoid switched on at full height inside
  // half a millisecond is a click to the ear; a millisecond-plus rise keeps the plink
  const att = Math.max(3, Math.floor(sr * attack));
  let ph = 0, env = a;
  const n = out.length, step = Math.exp(-d / sr), w0 = TAU * f0 / sr, dw = w0 * sigma / sr;
  for (let k = 0; k < len; k++) {
    ph += w0 + dw * k;
    let v = env * Math.sin(ph);
    env *= step;
    if (k < att) v *= 0.5 - 0.5 * Math.cos(Math.PI * k / att);
    let j = i0 + k;
    if (j >= n) { if (!loop) break; j -= n; }
    out[j] += v;
  }
}

/* one noise grain with a raised-cosine window, length in seconds */
function grain(out, sr, i0, len, a, rnd, { loop = false, hp = 0 } = {}) {
  const N = Math.max(4, Math.floor(len * sr)), n = out.length;
  let prev = 0;
  for (let k = 0; k < N; k++) {
    const w = 0.5 - 0.5 * Math.cos(TAU * k / N);
    let x = rnd() * 2 - 1;
    if (hp) { const y = x - prev * hp; prev = x; x = y; }
    let j = i0 + k;
    if (j >= n) { if (!loop) break; j -= n; }
    out[j] += a * w * x;
  }
}

/* a struck mode: a decaying sinusoid with a short raised-cosine attack */
function mode(out, sr, i0, f, a, decay, { loop = false, att = 0.0002, glide = 0 } = {}) {
  const len = Math.min(Math.floor(sr * decay * 7), out.length);
  const na = Math.max(3, Math.floor(sr * att));
  let ph = 0, env = a;
  const n = out.length, step = Math.exp(-1 / (decay * sr)), w0 = TAU * f / sr, dw = w0 * glide / sr;
  for (let k = 0; k < len; k++) {
    ph += Math.max(0, w0 + dw * k);
    let v = env * Math.sin(ph);
    env *= step;
    if (k < na) v *= 0.5 - 0.5 * Math.cos(Math.PI * k / na);
    let j = i0 + k;
    if (j >= n) { if (!loop) break; j -= n; }
    out[j] += v;
  }
}

/* filters run in place over a whole buffer */
function onePoleLP(x, sr, fc) { const a = Math.exp(-TAU * fc / sr); let y = 0; for (let i = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; x[i] = y; } return x; }
function onePoleHP(x, sr, fc) { const a = Math.exp(-TAU * fc / sr); let y = 0, px = 0; for (let i = 0; i < x.length; i++) { y = a * (y + x[i] - px); px = x[i]; x[i] = y; } return x; }
/* a two-pole resonator (band-pass), for bodies: a bucket, a deck plank */
function reson(x, sr, f, q, gain = 1) {
  const w = TAU * f / sr, r = Math.exp(-w / (2 * q)), a1 = 2 * r * Math.cos(w), a2 = -r * r;
  let y1 = 0, y2 = 0;
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const y = (1 - r) * x[i] + a1 * y1 + a2 * y2; y2 = y1; y1 = y; out[i] = y * gain; }
  return out;
}
function addInto(dst, src, k = 1) { for (let i = 0; i < dst.length; i++) dst[i] += src[i] * k; return dst; }
function normalise(x, peak = 0.9) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); if (m > 0) { const k = peak / m; for (let i = 0; i < x.length; i++) x[i] *= k; } return x; }
function noDC(x) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length; for (let i = 0; i < x.length; i++) x[i] -= m; return x; }
/* a fade at both ends of a one-shot so it starts and ends on silence */
function edges(x, sr, inS = 0.0005, outS = 0.03) {
  const a = Math.max(2, Math.floor(inS * sr)), b = Math.max(2, Math.floor(outS * sr));
  for (let i = 0; i < a && i < x.length; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / a);
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / b);
  return x;
}
const logU = (rnd, lo, hi) => lo * Math.pow(hi / lo, rnd());

/* ---------- loops ---------- */

/* The film tearing under a line, as a bed of bubbles. What the line is made of changes the
   bubbles, so it changes the sound:
     braid — a woven multifilament, rough and slightly flattened, tears the film into a great
             many very small bubbles: dense, bright, dry;
     mono  — round, smooth and thicker for the same strength: fewer and larger bubbles, so
             the bed is lower and softer, more of a cut than a hiss;
     fly   — a 1.4 mm coated line, fat and slow: large bubbles, few of them, almost no fizz. */
const RIP = { braid: { lo: 900, hi: 5200, n: 420, tilt: 0.45 }, mono: { lo: 480, hi: 2600, n: 260, tilt: 0.3 }, fly: { lo: 280, hi: 1500, n: 170, tilt: 0.25 } };
export function ripBubbles(sr, seconds = 2.5, seed = 11, kind = 'braid') {
  const P = RIP[kind] || RIP.braid;
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  const count = Math.floor(seconds * P.n);
  for (let i = 0; i < count; i++) {
    const f = logU(rnd, P.lo, P.hi);
    bubble(x, sr, Math.floor(rnd() * n), f, (0.25 + rnd() * 0.75) * Math.pow(P.lo / f, P.tilt), { rise: 0.08 + rnd() * 0.1, loop: true });
  }
  return normalise(noDC(x), 0.8);
}
/* spray: noise grains with a turbulent, clumpy envelope (exponential amplitudes) */
export function fizz(sr, seconds = 2.5, seed = 12) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  // clumpy, but never one grain standing far out of the rest: a lone loud grain is a tick
  // that comes round every loop
  const count = Math.floor(seconds * 900);
  for (let i = 0; i < count; i++) grain(x, sr, Math.floor(rnd() * n), 0.0015 + rnd() * 0.005, Math.min(0.75, -Math.log(1 - rnd() * 0.95) * 0.25), rnd, { loop: true, hp: 0.6 });
  return normalise(noDC(x), 0.8);
}
/* a one-pole filter on a loop with no seam: run once over the loop only to learn the filter's
   state at the end, then filter the same input again starting from that state, so the output
   at sample 0 follows the output at the last sample exactly as any other pair of samples */
function circLP(x, sr, fc) {
  const a = Math.exp(-TAU * fc / sr), n = x.length;
  let y = 0;
  for (let i = 0; i < n; i++) y = (1 - a) * x[i] + a * y;
  for (let i = 0; i < n; i++) { y = (1 - a) * x[i] + a * y; x[i] = y; }
  return x;
}
function circHP(x, sr, fc) {
  const a = Math.exp(-TAU * fc / sr), n = x.length;
  let y = 0, px = x[n - 1];
  for (let i = 0; i < n; i++) { y = a * (y + x[i] - px); px = x[i]; }
  px = x[n - 1];
  for (let i = 0; i < n; i++) { const xi = x[i]; y = a * (y + xi - px); px = xi; x[i] = y; }
  return x;
}

/* pushed water: a soft, slowly churning low wash under the rip */
export function wash(sr, seconds = 3, seed = 13) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rnd() * 2 - 1;
  circLP(x, sr, 1400); circLP(x, sr, 1400);
  // slow churn: a few low-frequency amplitude swells that complete whole cycles in the loop
  for (let i = 0; i < n; i++) { const t = i / n; x[i] *= 0.65 + 0.2 * Math.sin(TAU * 3 * t) + 0.15 * Math.sin(TAU * 7 * t + 1.3); }
  return normalise(noDC(x), 0.8);
}

/* the drag's ratchet: a pawl flicking over a toothed wheel, at clicks per second */
export function ratchet(sr, rate, seconds = 1, seed = 21, heavy = 0) {
  const rnd = rng(seed);
  const clicks = Math.max(1, Math.round(rate * seconds));
  const n = Math.floor(sr * clicks / rate), x = new Float32Array(n);
  const modes = heavy
    ? [[1180, 0.0075], [1960, 0.0048], [3250, 0.0026], [5400, 0.0013]]
    : [[2350, 0.0026], [3980, 0.0018], [6100, 0.0011], [8900, 0.0007]];
  for (let c = 0; c < clicks; c++) {
    // a few per cent of jitter on each tooth, so a fast run is a rattle and not a buzz saw
    // half a tooth in, so the loop point itself falls between two clicks
    const i0 = Math.floor((c + 0.5 + (rnd() - 0.5) * 0.12) / clicks * n + n) % n;
    const a = 0.6 + rnd() * 0.4 * (c % 7 === 0 ? 1.4 : 1);
    for (const [f, d] of modes) mode(x, sr, i0, f * (0.97 + rnd() * 0.06), a * (0.4 + rnd() * 0.6), d, { loop: true, att: 0.00015 });
    grain(x, sr, i0, heavy ? 0.0012 : 0.0006, a * 0.5, rnd, { loop: true, hp: 0.9 });
  }
  return normalise(noDC(x), 0.8);
}
/* the reel turning: gear teeth meshing (soft ticks), the bail roller and a little whirr */
export function reelLoop(sr, seed = 22) {
  const rnd = rng(seed), turns = 4, perTurn = 0.5, teeth = 18;
  const n = Math.floor(sr * turns * perTurn), x = new Float32Array(n);
  for (let k = 0; k < turns * teeth; k++) {
    const i0 = Math.floor((k + (rnd() - 0.5) * 0.08) / (turns * teeth) * n + n) % n;
    mode(x, sr, i0, 1650 + rnd() * 120, 0.22 + rnd() * 0.1, 0.0035, { loop: true, att: 0.0004 });
    mode(x, sr, i0, 3100 + rnd() * 200, 0.12, 0.002, { loop: true, att: 0.0003 });
  }
  // the bail roller: a softer double tick once a turn
  for (let tn = 0; tn < turns; tn++) { const i0 = Math.floor((tn + 0.37) / turns * n); mode(x, sr, i0, 2600, 0.3, 0.004, { loop: true }); mode(x, sr, (i0 + Math.floor(sr * 0.006)) % n, 2900, 0.2, 0.003, { loop: true }); }
  // a whirr that swells once a turn
  const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = rnd() * 2 - 1;
  circLP(w, sr, 900); circHP(w, sr, 200);
  for (let i = 0; i < n; i++) x[i] += w[i] * 0.35 * (0.6 + 0.4 * Math.sin(TAU * turns * i / n));
  return normalise(noDC(x), 0.8);
}
/* an aerator in a bait bucket: a steady stream of small bubbles bursting at the top, and a
   faint pump buzz */
export function aeratorLoop(sr, seconds = 3, seed = 23) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  const count = Math.floor(seconds * 160);
  for (let i = 0; i < count; i++) bubble(x, sr, Math.floor(rnd() * n), logU(rnd, 1800, 5200), 0.2 + rnd() * 0.5, { rise: 0.15, loop: true, attack: 0.002 });
  for (let i = 0; i < seconds * 14; i++) bubble(x, sr, Math.floor(rnd() * n), logU(rnd, 600, 1400), 0.3 + rnd() * 0.3, { rise: 0.1, loop: true, attack: 0.003 });
  // pump: 100 Hz and its overtones, rough (the loop length is a whole number of periods)
  for (let i = 0; i < n; i++) { const t = i / sr; x[i] += 0.06 * (Math.sin(TAU * 100 * t) + 0.5 * Math.sin(TAU * 200 * t) + 0.25 * Math.sin(TAU * 300 * t + 0.4)); }
  return normalise(noDC(x), 0.8);
}

/* ---------- one-shots ---------- */

/* a splash: the slap of the body or tail on the film, a short heavy wash, then the tail of
   bubbles and the drops falling back. size 0..1.5 */
export function splash(sr, size = 0.6, seed = 31) {
  const rnd = rng(seed);
  const dur = 0.45 + size * 0.7, n = Math.floor(sr * dur), x = new Float32Array(n);
  // slap: a short broadband burst, darker for a bigger body
  const s = new Float32Array(Math.floor(sr * 0.05));
  grain(s, sr, 0, 0.012 + size * 0.012, 1, rnd);
  onePoleLP(s, sr, 5200 - size * 2400);
  addInto(x.subarray(0, s.length), s, 0.9);
  // the body of water thrown up: low wash, a few ms in
  const b = new Float32Array(Math.floor(sr * (0.16 + size * 0.2)));
  for (let i = 0; i < b.length; i++) b[i] = (rnd() * 2 - 1) * Math.exp(-i / (sr * (0.05 + size * 0.06)));
  onePoleLP(b, sr, 900 + (1 - Math.min(1, size)) * 900); onePoleLP(b, sr, 1600);
  const bo = Math.floor(sr * 0.004);
  for (let i = 0; i < b.length && bo + i < n; i++) x[bo + i] += b[i] * (1.4 + size);
  // a cavity collapsing: one big low bubble
  bubble(x, sr, Math.floor(sr * 0.02), 180 + (1 - Math.min(1, size)) * 260, 0.5 + size * 0.3, { rise: 0.25, decayMul: 1.2 });
  // the tail: drops falling back, bubbles of all sizes thinning out
  const count = Math.floor(60 + size * 160);
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rnd(), 1.8) * (dur - 0.05) + 0.03;
    const f = logU(rnd, 500, 4200);
    bubble(x, sr, Math.floor(t * sr), f, (0.15 + rnd() * 0.5) * Math.exp(-t * 2.2), { rise: 0.1 + rnd() * 0.15 });
  }
  // drops: tiny fizz grains through the tail
  for (let i = 0; i < count * 1.5; i++) { const t = Math.pow(rnd(), 1.5) * dur; grain(x, sr, Math.floor(t * sr), 0.001 + rnd() * 0.002, 0.15 * Math.exp(-t * 3), rnd, { hp: 0.7 }); }
  return edges(normalise(noDC(x), 0.9), sr, 0.0004, 0.05);
}
/* a fish slapping on a hard surface: deck (planks ring a little), bank (dull, earthy), ice
   (hard and bright), rock. flops: how many times it bounces */
export function slap(sr, surface = 'deck', flops = 3, seed = 41) {
  const rnd = rng(seed);
  const S = { deck: { body: [[165, 0.05], [410, 0.03], [780, 0.015]], lp: 3600, thump: 95 },
              bank: { body: [[120, 0.03], [300, 0.012]], lp: 1800, thump: 80 },
              ice:  { body: [[620, 0.04], [1350, 0.025], [2700, 0.012]], lp: 6000, thump: 130 },
              rock: { body: [[480, 0.02], [1100, 0.012]], lp: 4200, thump: 110 } }[surface] || null;
  const P = S || { body: [[165, 0.05]], lp: 3600, thump: 95 };
  const dur = 0.25 + flops * 0.28, n = Math.floor(sr * dur), x = new Float32Array(n);
  let t = 0;
  for (let k = 0; k < flops; k++) {
    const a = Math.pow(0.62, k) * (0.8 + rnd() * 0.3);
    const i0 = Math.floor(t * sr);
    // the wet flesh: a short broadband smack
    const s = new Float32Array(Math.floor(sr * 0.04)); grain(s, sr, 0, 0.007 + rnd() * 0.006, 1, rnd); onePoleLP(s, sr, P.lp);
    for (let i = 0; i < s.length && i0 + i < n; i++) x[i0 + i] += s[i] * a * 1.2;
    // the weight landing: a low thump with a falling pitch
    mode(x, sr, i0, P.thump * (0.9 + rnd() * 0.2), a * 0.9, 0.035, { att: 0.0015, glide: -2.5 });
    // the surface answering
    for (const [f, d] of P.body) mode(x, sr, i0 + 2, f * (0.95 + rnd() * 0.1), a * 0.35, d, { att: 0.0008 });
    // water and slime squeezed out: a few small bubbles
    for (let b = 0; b < 5; b++) bubble(x, sr, i0 + Math.floor(sr * (0.005 + rnd() * 0.05)), logU(rnd, 700, 2600), a * 0.12, { rise: 0.2 });
    t += 0.16 + rnd() * 0.12 + k * 0.05;
  }
  return edges(normalise(noDC(x), 0.9), sr, 0.0003, 0.04);
}
/* a carbon blank failing under load: a hard crack, splinters, the butt section's hollow
   knock as the tension comes off, and the broken tip and line whipping through the air */
export function rodCrack(sr, seed = 51) {
  const rnd = rng(seed), n = Math.floor(sr * 0.9), x = new Float32Array(n);
  grain(x, sr, 0, 0.0015, 1.6, rnd);
  for (const [f, d] of [[1850, 0.025], [3320, 0.018], [5750, 0.01], [8200, 0.006]]) mode(x, sr, 0, f * (0.97 + rnd() * 0.06), 0.45, d, { att: 0.0001 });
  for (let k = 0; k < 14; k++) { const t = 0.004 + Math.pow(rnd(), 1.6) * 0.09; grain(x, sr, Math.floor(t * sr), 0.0005 + rnd() * 0.001, 0.5 * (1 - t * 8), rnd, { hp: 0.8 }); }
  mode(x, sr, Math.floor(sr * 0.012), 340, 0.5, 0.05, { att: 0.001, glide: -1.5 });
  mode(x, sr, Math.floor(sr * 0.012), 760, 0.2, 0.03, { att: 0.001 });
  // the whip: noise swept down
  const w = new Float32Array(Math.floor(sr * 0.35));
  for (let i = 0; i < w.length; i++) { const t = i / w.length; w[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(t, 0.6)) * 0.35; }
  const sw = reson(w, sr, 2600, 1.4, 1); onePoleHP(sw, sr, 900);
  addInto(x.subarray(Math.floor(sr * 0.05), Math.floor(sr * 0.05) + sw.length), sw, 1);
  return edges(normalise(noDC(x), 0.95), sr, 0.0001, 0.08);
}
/* a line parting: a bright tick where it goes, the slack whipping back, the rod tip
   springing up with a dull 'thwup' */
export function lineBreak(sr, seed = 52) {
  const rnd = rng(seed), n = Math.floor(sr * 0.6), x = new Float32Array(n);
  grain(x, sr, 0, 0.0008, 1.0, rnd, { hp: 0.9 });
  mode(x, sr, 0, 4300 + rnd() * 400, 0.5, 0.012, { att: 0.0001 });
  mode(x, sr, 0, 7100, 0.25, 0.006, { att: 0.0001 });
  const w = new Float32Array(Math.floor(sr * 0.28));
  for (let i = 0; i < w.length; i++) { const t = i / w.length; w[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(t, 0.4)) * 0.5; }
  const sw = reson(w, sr, 3200, 1.2, 1);
  addInto(x.subarray(Math.floor(sr * 0.01), Math.floor(sr * 0.01) + sw.length), sw, 1);
  mode(x, sr, Math.floor(sr * 0.03), 115, 0.55, 0.06, { att: 0.004, glide: -1.2 });
  return edges(normalise(noDC(x), 0.9), sr, 0.0001, 0.06);
}
/* a rod and reel dragged off the bank: the butt skittering over stones, a scrape, then the
   plunge and the bubbles as it goes under */
export function rodDragged(sr, seed = 53) {
  const rnd = rng(seed), n = Math.floor(sr * 2.0), x = new Float32Array(n);
  let t = 0;
  for (let k = 0; k < 6; k++) {
    const a = 0.5 + rnd() * 0.4;
    const i0 = Math.floor(t * sr);
    grain(x, sr, i0, 0.003, a * 0.6, rnd);
    for (const f of [620, 1340, 2280]) mode(x, sr, i0, f * (0.9 + rnd() * 0.2), a * 0.25, 0.012 + rnd() * 0.01, { att: 0.0003 });
    t += 0.06 + rnd() * 0.12 - k * 0.006;
  }
  const scr = new Float32Array(Math.floor(sr * 0.5));
  for (let i = 0; i < scr.length; i++) { const u = i / scr.length; scr[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(TAU * 23 * u)) * 0.4; }
  const ss = reson(scr, sr, 1700, 2, 1);
  addInto(x.subarray(Math.floor(sr * 0.15), Math.floor(sr * 0.15) + ss.length), ss, 1);
  const pl = splash(sr, 0.7, seed + 1), p0 = Math.floor(sr * 0.62);
  for (let i = 0; i < pl.length && p0 + i < n; i++) x[p0 + i] += pl[i] * 0.9;
  for (let k = 0; k < 26; k++) { const tt = 0.85 + Math.pow(rnd(), 1.3) * 1.0; bubble(x, sr, Math.floor(tt * sr), logU(rnd, 280, 1100), 0.25 * Math.exp(-(tt - 0.85) * 2), { rise: 0.2 }); }
  return edges(normalise(noDC(x), 0.9), sr, 0.0003, 0.1);
}
/* a fish dropped into a bait bucket: a small enclosed splash, the plastic answering, water
   sloshing against the walls */
export function bucket(sr, seed = 54) {
  const rnd = rng(seed), n = Math.floor(sr * 0.9), x = new Float32Array(n);
  const sp = splash(sr, 0.35, seed + 3);
  addInto(x.subarray(0, sp.length), sp, 0.8);
  const exc = new Float32Array(n); grain(exc, sr, 0, 0.01, 1, rnd);
  for (const [f, q, g] of [[310, 18, 0.5], [620, 22, 0.3], [1170, 25, 0.18]]) addInto(x, reson(exc, sr, f, q, 1), g * 6);
  for (let k = 0; k < 3; k++) { const t0 = 0.18 + k * 0.17; const s = new Float32Array(Math.floor(sr * 0.14)); for (let i = 0; i < s.length; i++) s[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * i / s.length) * 0.25 * Math.pow(0.6, k); onePoleLP(s, sr, 700); addInto(x.subarray(Math.floor(t0 * sr), Math.floor(t0 * sr) + s.length), s, 1); }
  return edges(normalise(noDC(x), 0.85), sr, 0.0003, 0.06);
}
/* The water shoving aside when a big fish turns under the surface: a boil. Felt more than
   heard — a low pressure thump with a cloud of coarse bubbles rolling up after it, and no
   bright spray at all, because it never leaves the water. size 0..1.5 */
export function boil(sr, size = 0.7, seed = 57) {
  const rnd = rng(seed), dur = 0.5 + size * 0.5, n = Math.floor(sr * dur), x = new Float32Array(n);
  // the shove: a short low pulse that falls in pitch as the water closes behind the fish
  mode(x, sr, 0, 95 - size * 35, 0.9, 0.09 + size * 0.06, { att: 0.012, glide: -1.8 });
  mode(x, sr, Math.floor(sr * 0.01), 150 - size * 40, 0.4, 0.05, { att: 0.008, glide: -2.2 });
  // the body of water rolling over: low noise swelling and dying
  const b = new Float32Array(Math.floor(sr * (0.3 + size * 0.3)));
  for (let i = 0; i < b.length; i++) { const u = i / b.length; b[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.7)); }
  circLP(b, sr, 420 + size * 220);
  for (let i = 0; i < b.length && i < n; i++) x[i] += b[i] * (0.5 + size * 0.5);
  // big, slow bubbles coming up behind it — all low, none of the fine spray of a splash
  const count = Math.floor(18 + size * 30);
  for (let i = 0; i < count; i++) {
    const t = 0.03 + Math.pow(rnd(), 1.4) * (dur - 0.1);
    bubble(x, sr, Math.floor(t * sr), logU(rnd, 160, 900), (0.2 + rnd() * 0.5) * Math.exp(-t * 1.6), { rise: 0.2 + rnd() * 0.2, attack: 0.003 });
  }
  return edges(normalise(noDC(x), 0.85), sr, 0.002, 0.08);
}

/* a tired fish at the top: it rolls, gulps air (a hollow slurp) and slaps the film with its tail */
export function wallow(sr, seed = 55) {
  const rnd = rng(seed), n = Math.floor(sr * 0.7), x = new Float32Array(n);
  bubble(x, sr, 0, 260 + rnd() * 80, 0.6, { rise: 0.6, decayMul: 0.6 });
  bubble(x, sr, Math.floor(sr * 0.03), 420 + rnd() * 100, 0.4, { rise: 0.5, decayMul: 0.7 });
  const sp = splash(sr, 0.25, seed + 5), o = Math.floor(sr * 0.11);
  for (let i = 0; i < sp.length && o + i < n; i++) x[o + i] += sp[i] * 0.7;
  return edges(normalise(noDC(x), 0.85), sr, 0.0005, 0.05);
}
/* a rod under heavy load: the joints, reel seat and the blank working against the hand.
   Stick-slip: a quick run of tiny impulses through a few low resonances */
export function creak(sr, seed = 61) {
  const rnd = rng(seed), dur = 0.18 + rnd() * 0.22, n = Math.floor(sr * dur), e = new Float32Array(n);
  let t = 0.01;
  const k0 = 0.004 + rnd() * 0.006;
  while (t < dur - 0.02) {
    const u = t / dur;
    e[Math.floor(t * sr)] += (0.4 + rnd() * 0.6) * Math.sin(Math.PI * u);
    t += k0 * (0.6 + rnd() * 0.8) * (1 + 0.8 * Math.sin(TAU * u * (1 + rnd())));
  }
  const x = new Float32Array(n);
  for (const [f, q, g] of [[230 + rnd() * 80, 14, 1], [520 + rnd() * 120, 18, 0.7], [1150 + rnd() * 200, 20, 0.35], [2400, 12, 0.12]]) addInto(x, reson(e, sr, f, q, 1), g);
  return edges(normalise(noDC(x), 0.8), sr, 0.002, 0.03);
}

/* One pawl click. A spring pawl flicking off a tooth: a dry impulse ringing the reel's own
   modes. A spinning reel's click gear has fine teeth and a light pawl (short, bright); a
   conventional or fly reel has coarse teeth and a heavier spring tongue, so it is lower,
   longer and louder — the "rattlesnake" tick. Three takes of each, so a fast run never
   machine-guns one sample. */
export function pawlClick(sr, seed = 71, heavy = 0) {
  const rnd = rng(seed), n = Math.floor(sr * (heavy ? 0.06 : 0.03)), x = new Float32Array(n);
  const a = 0.8 + rnd() * 0.2;
  const modes = heavy
    ? [[1180, 0.0075], [1960, 0.0048], [3250, 0.0026], [5400, 0.0013]]
    : [[2350, 0.0026], [3980, 0.0018], [6100, 0.0011], [8900, 0.0007]];
  for (const [f, d] of modes) mode(x, sr, 2, f * (0.95 + rnd() * 0.1), a * (0.4 + rnd() * 0.6), d, { att: 0.00015 });
  grain(x, sr, 2, heavy ? 0.0012 : 0.0006, a * (heavy ? 0.6 : 0.5), rnd, { hp: 0.9 });
  // the frame answering the knock: a touch of body on the heavy pawl
  if (heavy) mode(x, sr, 3, 420 * (0.95 + rnd() * 0.1), a * 0.25, 0.012, { att: 0.0006 });
  return edges(normalise(noDC(x), 0.9), sr, 0.00004, heavy ? 0.008 : 0.004);
}

/* A lever-drag's carbon washer stack slipping: no pawl, no teeth — stick-slip friction. A
   rough low groan whose roughness comes from the stack catching and releasing a few hundred
   times a second, with the reel's frame ringing faintly over it. Looped; the game plays it
   faster and brighter as the fish takes line harder. */
export function dragGroan(sr, seconds = 2, seed = 81) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), e = new Float32Array(n);
  // the stick-slip events themselves: ~180 a second, uneven, each a tiny impulse
  let t = 0;
  while (t < seconds) {
    const i = Math.floor(t * sr) % n;
    e[i] += (0.3 + rnd() * 0.7) * (rnd() < 0.08 ? 2.2 : 1);          // the odd bigger catch
    t += (1 / 180) * (0.45 + rnd() * 1.1);
  }
  // the stack and the frame: a few low resonances, broad enough to stay a groan not a note
  const x = new Float32Array(n);
  for (const [f, q, g] of [[78, 7, 1], [132, 9, 0.75], [214, 11, 0.45], [430, 8, 0.18], [900, 6, 0.08]]) addInto(x, reson(e, sr, f, q, 1), g);
  // and the hiss of the surfaces themselves
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = rnd() * 2 - 1;
  circLP(h, sr, 2600); circHP(h, sr, 500);
  for (let i = 0; i < n; i++) x[i] += h[i] * 0.25 * (0.7 + 0.3 * Math.sin(TAU * 5 * i / n));
  return normalise(noDC(x), 0.8);
}

/* droplets: sparse, bigger bubbles lifting off where the line cuts in (a loop) */
export function drops(sr, seconds = 3, seed = 14) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  for (let i = 0; i < seconds * 22; i++) bubble(x, sr, Math.floor(rnd() * n), logU(rnd, 650, 2600), 0.3 + rnd() * 0.7, { rise: 0.12 + rnd() * 0.1, loop: true, attack: 0.0025 });
  return normalise(noDC(x), 0.8);
}

/* every texture the game uses, by name: the sound module and the worker that makes them in
   the background share this one table */
export const TEXTURES = {
  rip: (sr) => ripBubbles(sr, 2.5, 11, 'braid'), ripMono: (sr) => ripBubbles(sr, 2.5, 15, 'mono'), ripFly: (sr) => ripBubbles(sr, 2.5, 16, 'fly'), fizz: (sr) => fizz(sr, 2.5, 12), wash: (sr) => wash(sr, 3, 13), drops: (sr) => drops(sr, 3, 14),
  splashS: (sr) => splash(sr, 0.35, 31), splashB: (sr) => splash(sr, 0.9, 31),
  pawl: (sr) => pawlClick(sr, 71), pawl1: (sr) => pawlClick(sr, 72), pawl2: (sr) => pawlClick(sr, 73),
  pawlH: (sr) => pawlClick(sr, 74, 1), pawlH1: (sr) => pawlClick(sr, 75, 1), pawlH2: (sr) => pawlClick(sr, 76, 1),
  groan: (sr) => dragGroan(sr, 2, 81), boilS: (sr) => boil(sr, 0.4, 57), boilB: (sr) => boil(sr, 1.1, 58),
  dragLoop: (sr) => ratchet(sr, 150, 1, 21), dragLoopH: (sr) => ratchet(sr, 60, 1, 24, 1), reel: (sr) => reelLoop(sr, 22), wallow: (sr) => wallow(sr, 55),
  creak0: (sr) => creak(sr, 61), creak1: (sr) => creak(sr, 62), creak2: (sr) => creak(sr, 63),
  slap_deck: (sr) => slap(sr, 'deck', 3, 41), slap_bank: (sr) => slap(sr, 'bank', 3, 41), slap_ice: (sr) => slap(sr, 'ice', 3, 41), slap_rock: (sr) => slap(sr, 'rock', 3, 41),
  bucket: (sr) => bucket(sr, 54), aerator: (sr) => aeratorLoop(sr, 3, 23), rodCrack: (sr) => rodCrack(sr), lineBreak: (sr) => lineBreak(sr), rodDragged: (sr) => rodDragged(sr)
};
