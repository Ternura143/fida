/* Physical acoustic textures synthesised deterministically into AudioBuffers.
   - Line-cutting textures ('rip', 'ripMono', 'ripFluoro', 'ripFly', 'wash', 'drops', 'fizz')
     model continuous hydrodynamic & aerodynamic boundary-layer flow using seamless circularly
     filtered pink + velvet turbulence — zero Minnaert chirping bubbles, zero narrowband formants
     that warble under pitch shift, and zero granular pulsing.
  - Water impact textures ('plopS', 'plopB', 'splashS', 'splashB', 'boilS', 'boilB', 'wallow')
    blend four physical layers: low-frequency hydrodynamic water-mass surge (95-220 Hz),
    upward-chirping Helmholtz air-cavity pinch-off resonance (f0 -> 1.42x over 28-55 ms),
    mid-frequency wet surface slap (300-1650 Hz), and fine droplet scatter tail (1.8-6.0 kHz).
  - Mechanical textures ('pawl*', 'dragLoop*', 'groan', 'reel', 'creak*') model crisp metallic
    spring-pawl transients, inharmonic 1 : 2.72 : 4.65 titanium spool-skirt shell modes,
    and carbon/brass structural resonances. */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TAU = Math.PI * 2;

/* Acoustic air-bubble pulse — used ONLY for the shore bait-bucket aerator pump,
   NEVER for line-cutting shear or splashes. */
function bubble(out, sr, i0, f0, a, { rise = 0.08, loop = false, decayMul = 1, attack = 0.002 } = {}) {
  const r = 3.3 / f0;
  const d = (0.13 / r + 0.0072 * Math.pow(r, -1.5)) * decayMul;
  const len = Math.min(Math.floor(sr * 6.5 / d), sr);
  const sigma = rise * d;
  const att = Math.max(4, Math.floor(sr * attack));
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

/* Raised-cosine windowed broadband micro-burst */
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

/* Damped structural modal resonance with raised-cosine attack */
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

/* Single-pass one-pole filters for one-shots */
function onePoleLP(x, sr, fc) {
  const a = Math.exp(-TAU * fc / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; x[i] = y; }
  return x;
}
function onePoleHP(x, sr, fc) {
  const a = Math.exp(-TAU * fc / sr);
  let y = 0, px = 0;
  for (let i = 0; i < x.length; i++) { y = a * (y + x[i] - px); px = x[i]; x[i] = y; }
  return x;
}

/* Seamless circular one-pole filters for loops (end state wraps cleanly into sample 0) */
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

/* Two-pole resonator (band-pass) */
function reson(x, sr, f, q, gain = 1) {
  const w = TAU * f / sr, r = Math.exp(-w / (2 * q)), a1 = 2 * r * Math.cos(w), a2 = -r * r;
  let y1 = 0, y2 = 0;
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const y = (1 - r) * x[i] + a1 * y1 + a2 * y2;
    y2 = y1; y1 = y;
    out[i] = y * gain;
  }
  return out;
}

/* Seamless circular two-pole resonator for loop buffers */
function circReson(x, sr, f, q, gain = 1) {
  const w = TAU * f / sr, r = Math.exp(-w / (2 * q)), a1 = 2 * r * Math.cos(w), a2 = -r * r;
  let y1 = 0, y2 = 0;
  const n = x.length, out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const y = (1 - r) * x[i] + a1 * y1 + a2 * y2; y2 = y1; y1 = y; }
  for (let i = 0; i < n; i++) {
    const y = (1 - r) * x[i] + a1 * y1 + a2 * y2;
    y2 = y1; y1 = y;
    out[i] = y * gain;
  }
  return out;
}

/* Seamless pink (-3 dB/oct) + dense velvet turbulence bed.
   Combining continuous pink noise with high-density smoothed velvet impulses yields an organic,
   silky fluid/air boundary-layer texture that never sounds like harsh white static or bubbles. */
function seamlessPinkVelvet(n, sr, rnd, velvetMix = 0.28) {
  const x = new Float32Array(n);
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = rnd() * 2 - 1;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const wi = w[i];
      b0 = 0.99886 * b0 + wi * 0.0555179;
      b1 = 0.99332 * b1 + wi * 0.0750759;
      b2 = 0.96900 * b2 + wi * 0.1538520;
      b3 = 0.86650 * b3 + wi * 0.3104856;
      b4 = 0.55000 * b4 + wi * 0.5329522;
      b5 = -0.7616 * b5 - wi * 0.0168980;
      const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + wi * 0.5362;
      b6 = wi * 0.115926;
      if (pass === 1) x[i] = p * 0.11;
    }
  }
  if (velvetMix > 0) {
    // High-density velvet noise (~3400 impulses/s -> <0.3 ms spacing, fused into silky fluid shear)
    const v = new Float32Array(n);
    const step = Math.max(6, Math.floor(sr / 3400));
    for (let i = 0; i < n; i += step) {
      const j = (i + Math.floor(rnd() * step)) % n;
      v[j] = (rnd() < 0.5 ? -1 : 1) * (0.7 + 0.3 * rnd());
    }
    circLP(v, sr, 4200);
    circLP(v, sr, 2800);
    circHP(v, sr, 110);
    for (let i = 0; i < n; i++) x[i] = x[i] * (1 - velvetMix * 0.35) + v[i] * velvetMix * 2.2;
  }
  return x;
}

function addInto(dst, src, k = 1) {
  const m = Math.min(dst.length, src.length);
  for (let i = 0; i < m; i++) dst[i] += src[i] * k;
  return dst;
}
function normalise(x, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  if (m > 0) { const k = peak / m; for (let i = 0; i < x.length; i++) x[i] *= k; }
  return x;
}
function noDC(x) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m += x[i];
  m /= x.length;
  for (let i = 0; i < x.length; i++) x[i] -= m;
  return x;
}
function softTame(x, drive = 1.15) {
  const inv = 1 / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * inv;
  return x;
}
function edges(x, sr, inS = 0.0005, outS = 0.03) {
  const a = Math.max(2, Math.floor(inS * sr)), b = Math.max(2, Math.floor(outS * sr));
  for (let i = 0; i < a && i < x.length; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / a);
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / b);
  return x;
}
const logU = (rnd, lo, hi) => lo * Math.pow(hi / lo, rnd());

/* ---------- Seamless Continuous Loops ---------- */

/* Continuous broadband hydrodynamic & aerodynamic line-shear bed ("呼——呼—— / 嘶——").
   Name `ripBubbles` preserved for 100% module export compatibility, containing smooth,
   high-bandwidth velvety pink/velvet fluid boundary-layer flow up to 5.6 kHz so real-time
   dual-formant meniscus cavitation filters (1.4k-5.2k Hz) have rich, silky harmonic energy. */
const SHEAR_PROFILE = {
  braid:  { hp: 95,  lp1: 4200, lp2: 5800, velvet: 0.36, airF: 2150, airQ: 0.78, airG: 0.20 },
  fluoro: { hp: 90,  lp1: 3600, lp2: 5200, velvet: 0.30, airF: 1750, airQ: 0.80, airG: 0.16 },
  mono:   { hp: 85,  lp1: 3200, lp2: 4800, velvet: 0.25, airF: 1480, airQ: 0.74, airG: 0.14 },
  fly:    { hp: 75,  lp1: 2100, lp2: 3200, velvet: 0.18, airF: 920,  airQ: 0.68, airG: 0.09 }
};
export function ripBubbles(sr, seconds = 3.2, seed = 11, kind = 'braid') {
  const P = SHEAR_PROFILE[kind] || SHEAR_PROFILE.braid;
  const rnd = rng(seed), n = Math.floor(sr * seconds);
  const x = seamlessPinkVelvet(n, sr, rnd, P.velvet);
  circHP(x, sr, P.hp);
  circLP(x, sr, P.lp1);
  circLP(x, sr, P.lp2);

  if (P.airG > 0) {
    const sheen = seamlessPinkVelvet(n, sr, rnd, P.velvet * 0.85);
    circHP(sheen, sr, P.airF * 0.5);
    circLP(sheen, sr, Math.min(sr * 0.45, P.airF * 2.35));
    addInto(x, circReson(sheen, sr, P.airF, P.airQ, 1), P.airG);
  }
  return normalise(softTame(noDC(x), 1.2), 0.78);
}

/* Silky continuous high-frequency airflow & taut-filament meniscus shear ("呲——嘶——咻——").
   Extended up to 6.0 kHz for crisp silk-ripping surface-tension film cleavage. */
export function fizz(sr, seconds = 3.0, seed = 12) {
  const rnd = rng(seed), n = Math.floor(sr * seconds);
  const x = seamlessPinkVelvet(n, sr, rnd, 0.40);
  const fine = seamlessPinkVelvet(n, sr, rnd, 0.48);
  circHP(x, sr, 720);
  circLP(x, sr, 5600);
  circHP(fine, sr, 1550);
  circLP(fine, sr, 6400);
  addInto(x, fine, 0.58);
  return normalise(softTame(noDC(x), 1.25), 0.78);
}

/* Meniscus cavitation micro-bubble zipper loop (650-1900 Hz "呲啦——嘶——" ventilated wake):
   Models dense, fine air-entraining capillary pockets shed along the trailing edge of a taut
   fishing line slicing laterally through the water surface film. Seamless circular loop. */
function meniscusZip(sr, seconds = 2.6, seed = 18) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  // Dense Poisson-clustered micro-cavitation zipper grains (550-900 micro-events/s, fused into a zipper sheen)
  const clusters = Math.floor(seconds * 68);
  for (let c = 0; c < clusters; c++) {
    const baseT = rnd() * seconds;
    const subN = 6 + Math.floor(rnd() * 9);
    const baseF = 680 + rnd() * 1120;
    const ampC = 0.45 + rnd() * 0.55;
    for (let k = 0; k < subN; k++) {
      const tOff = baseT + k * (0.0014 + rnd() * 0.0024);
      const i0 = Math.floor(tOff * sr) % n;
      const f = Math.min(2100, baseF * (0.88 + 0.045 * k + (rnd() - 0.5) * 0.12));
      const a = ampC * Math.sin(Math.PI * (k + 0.5) / subN) * (0.65 + rnd() * 0.35);
      mode(x, sr, i0, f, a * 0.28, 0.0018 + rnd() * 0.0016, { loop: true, att: 0.00035, glide: 0.35 });
      grain(x, sr, i0, 0.0012 + rnd() * 0.0014, a * 0.22, rnd, { loop: true, hp: 0.62 });
    }
  }
  const silk = seamlessPinkVelvet(n, sr, rnd, 0.36);
  circHP(silk, sr, 650);
  circLP(silk, sr, 2100);
  addInto(x, silk, 0.42);
  circHP(x, sr, 580);
  circLP(x, sr, 2450);
  return normalise(softTame(noDC(x), 1.22), 0.78);
}

/* 8-Carrier PE braided line gliding over Fuji SiC / Torzite ceramic guide inserts:
   Silky woven carrier micro-harmonics + ultra-smooth ceramic torus whisper (zero harsh buzz). */
function sicBraidLoop(sr, seconds = 2.4, seed = 19) {
  const rnd = rng(seed), n = Math.floor(sr * seconds);
  const x = seamlessPinkVelvet(n, sr, rnd, 0.44);
  circHP(x, sr, 1350);
  circLP(x, sr, 5400);
  const weave = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ph = TAU * i / n;
    const mod = 0.78 + 0.14 * Math.sin(ph * 43) + 0.08 * Math.sin(ph * 71 + 1.1);
    weave[i] = x[i] * mod;
  }
  const sic1 = circReson(weave, sr, 2480, 2.2, 0.55);
  const sic2 = circReson(weave, sr, 4150, 2.6, 0.34);
  addInto(weave, sic1, 0.65);
  addInto(weave, sic2, 0.45);
  circLP(weave, sr, 5800);
  return normalise(softTame(noDC(weave), 1.18), 0.76);
}

/* Organic bamboo & reed leaf rustle swish (zero white-noise static floor):
   Multi-blade dry/green leaf friction micro-strokes with natural gust envelope. */
function bambooLeafSwish(sr, seed = 26) {
  const rnd = rng(seed), dur = 1.35, n = Math.floor(sr * dur), x = new Float32Array(n);
  const blades = 18;
  for (let b = 0; b < blades; b++) {
    const u0 = 0.04 + Math.pow(rnd(), 0.9) * 0.72;
    const lenS = 0.06 + rnd() * 0.16;
    const N = Math.floor(lenS * sr), i0 = Math.floor(u0 * dur * sr);
    const leaf = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const w = Math.sin(Math.PI * i / N);
      leaf[i] = (rnd() * 2 - 1) * w * w;
    }
    const fBlade = 1650 + rnd() * 2250;
    const res = reson(leaf, sr, fBlade, 1.5 + rnd() * 1.1, 0.55 + rnd() * 0.45);
    onePoleHP(res, sr, 950);
    onePoleLP(res, sr, 4900);
    const gustEnv = Math.sin(Math.PI * Math.min(1, u0 * 1.15));
    for (let i = 0; i < N && i0 + i < n; i++) x[i0 + i] += res[i] * gustEnv;
  }
  return edges(normalise(softTame(noDC(x), 1.15), 0.80), sr, 0.02, 0.08);
}

/* Shoreline stone/wooden-hull wavelet lap + cedar wood fiber whisper:
   Replaces static bandpass noise with realistic liquid wavelet crest + wooden chine resonance. */
function hullStoneLap(sr, hull = false, seed = 28) {
  const rnd = rng(seed), dur = hull ? 0.92 : 0.78, n = Math.floor(sr * dur), x = new Float32Array(n);
  // Liquid wavelet swell & wet stone/chine kiss
  const wLen = Math.floor(sr * (hull ? 0.36 : 0.30));
  const wave = new Float32Array(wLen);
  for (let i = 0; i < wLen; i++) {
    const u = i / wLen;
    wave[i] = (rnd() * 2 - 1) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.52)), 1.2) * Math.exp(-u * 2.1);
  }
  addInto(x, reson(wave, sr, hull ? 235 : 390, 1.05, 1), 0.95);
  addInto(x.subarray(Math.floor(sr * 0.018)), reson(wave, sr, hull ? 520 : 780, 1.15, 1), 0.58);
  if (hull) {
    // Hollow cedar/fiberglass hull cavity & wood-plank fiber micro-groan
    mode(x, sr, Math.floor(sr * 0.008), 118 + rnd() * 24, 0.42, 0.085, { att: 0.006, glide: -0.4 });
    mode(x, sr, Math.floor(sr * 0.014), 268 + rnd() * 35, 0.24, 0.055, { att: 0.004 });
    for (let k = 0; k < 5; k++) {
      const tk = Math.floor(sr * (0.04 + k * (0.032 + rnd() * 0.025)));
      mode(x, sr, tk, 420 + rnd() * 260, 0.075 * Math.pow(0.8, k), 0.018, { att: 0.001 });
    }
  } else {
    // Receding pebble/reed trickle droplets
    for (let k = 0; k < 9; k++) {
      const tk = Math.floor(sr * (0.08 + Math.pow(rnd(), 1.3) * 0.48));
      grain(x, sr, tk, 0.002 + rnd() * 0.003, 0.14 * (1 - tk / n), rnd, { hp: 0.42 });
    }
  }
  onePoleLP(x, sr, hull ? 2400 : 3400);
  onePoleHP(x, sr, hull ? 68 : 115);
  return edges(normalise(softTame(noDC(x), 1.15), 0.84), sr, 0.004, 0.06);
}

/* Deep, full-bodied hydrodynamic water-film cleavage bed ("浑厚破水底层").
   Steady continuous broadband low-mid flow with zero periodic pulsing. */
export function wash(sr, seconds = 3.2, seed = 13) {
  const rnd = rng(seed), n = Math.floor(sr * seconds);
  const x = seamlessPinkVelvet(n, sr, rnd, 0.22);
  circHP(x, sr, 82);
  circLP(x, sr, 960);
  circLP(x, sr, 1320);
  return normalise(softTame(noDC(x), 1.18), 0.78);
}

/* Smooth mid-band wake slip bed (replaces legacy bubbly drops loop so nothing in the
   continuous line channel can ever pop or blub). */
export function drops(sr, seconds = 3.0, seed = 14) {
  const rnd = rng(seed), n = Math.floor(sr * seconds);
  const x = seamlessPinkVelvet(n, sr, rnd, 0.25);
  circHP(x, sr, 190);
  circLP(x, sr, 1450);
  addInto(x, circReson(x, sr, 540, 0.72, 1), 0.28);
  return normalise(noDC(x), 0.75);
}

/* Drag ratchet loop:
   - Spinning reel (heavy = 0): crisp stainless leaf-spring pawl (~1.6-2.4 ms transient) +
     CNC forged titanium-lip spool-skirt shell modes in 1 : 2.72 : 4.65 ratios (~1.96 kHz, ~5.33 kHz, ~9.11 kHz).
     Irregular micro-jitter prevents harmonic buzzsaw fusion on fast runs!
   - Heavy baitcaster / sea conventional clicker (heavy = 1): crisp machined brass ratchet tooth +
     steel dog spring with 1 : 2.72 : 4.65 shell modes (~1.18 kHz, ~3.21 kHz, ~5.49 kHz). */
export function ratchet(sr, rate, seconds = 1.6, seed = 21, heavy = 0) {
  const rnd = rng(seed);
  const targetRate = heavy ? 54 : 88;
  const rUse = rate ? (rate > 100 ? 88 : rate < 80 ? 54 : rate) : targetRate;
  const clicks = Math.max(1, Math.round(rUse * seconds));
  const n = Math.floor(sr * clicks / rUse), x = new Float32Array(n);
  const nyqCap = sr * 0.43;

  const fCup = heavy ? 1180 : 1960;
  const pawlModes = heavy
    ? [[720, 0.0028, 0.24], [1620, 0.0021, 0.52], [3380, 0.0013, 0.42]]
    : [[3420, 0.0018, 0.58], [6180, 0.0011, 0.40]];
  // Inharmonic titanium/duralumin spool-skirt flexural shell ratios 1 : 2.72 : 4.65
  const spoolBell = [
    [fCup,        heavy ? 0.0064 : 0.0068, heavy ? 0.24 : 0.28],
    [fCup * 2.72, heavy ? 0.0034 : 0.0036, heavy ? 0.18 : 0.22],
    [Math.min(nyqCap, fCup * 4.65), heavy ? 0.0015 : 0.0016, heavy ? 0.09 : 0.12]
  ];

  for (let c = 0; c < clicks; c++) {
    // Realistic tooth-profile + spring rebound jitter (±6.5%) eliminates electronic pitch buzz
    const jitter = (rnd() - 0.5) * 0.13 + 0.03 * Math.sin(TAU * (c / 11.0));
    const i0 = Math.floor((c + 0.5 + jitter) / clicks * n + n) % n;
    const rotAccent = 0.86 + 0.14 * Math.sin(TAU * (c / 12.0) + 0.4);
    const a = (0.72 + rnd() * 0.28) * rotAccent;

    // Crisp metallic spring-tip contact impulse
    grain(x, sr, i0, heavy ? 0.00072 : 0.00046, a * (heavy ? 0.36 : 0.32), rnd, { loop: true, hp: 0.85 });

    for (const [f, d, g] of pawlModes) {
      const detune = 0.972 + rnd() * 0.056;
      mode(x, sr, i0, Math.min(nyqCap, f * detune), a * g * (0.84 + rnd() * 0.32), d, { loop: true, att: 0.00008 });
    }
    const cupDet = 0.988 + rnd() * 0.024;
    for (const [f, d, g] of spoolBell) {
      mode(x, sr, (i0 + 2) % n, Math.min(nyqCap, f * cupDet), a * g, d, { loop: true, att: 0.00020 });
    }
  }
  circHP(x, sr, heavy ? 280 : 680);
  return normalise(softTame(noDC(x), 1.16), 0.82);
}

/* Reel retrieve loop: precision helical Micromodule brass main-gear mesh + silky bearing whirr */
export function reelLoop(sr, seed = 22) {
  const rnd = rng(seed), turns = 4, perTurn = 0.5, teeth = 26;
  const n = Math.floor(sr * turns * perTurn), x = new Float32Array(n);
  for (let k = 0; k < turns * teeth; k++) {
    const i0 = Math.floor((k + (rnd() - 0.5) * 0.05) / (turns * teeth) * n + n) % n;
    mode(x, sr, i0, 1560 + rnd() * 75, 0.12 + rnd() * 0.04, 0.0028, { loop: true, att: 0.00055 });
    mode(x, sr, i0, 3180 + rnd() * 120, 0.058, 0.0016, { loop: true, att: 0.00040 });
  }
  for (let tn = 0; tn < turns; tn++) {
    const i0 = Math.floor((tn + 0.37) / turns * n);
    mode(x, sr, i0, 2180, 0.12, 0.0038, { loop: true, att: 0.0005 });
    mode(x, sr, (i0 + Math.floor(sr * 0.007)) % n, 2760, 0.085, 0.0026, { loop: true, att: 0.00045 });
  }
  const w = seamlessPinkVelvet(n, sr, rnd, 0.24);
  circLP(w, sr, 1280);
  circHP(w, sr, 210);
  const silk = circReson(w, sr, 690, 0.95, 0.55);
  for (let i = 0; i < n; i++) {
    const mod = 0.74 + 0.26 * Math.sin(TAU * turns * i / n);
    x[i] += (w[i] * 0.36 + silk[i] * 0.28) * mod;
  }
  return normalise(softTame(noDC(x), 1.12), 0.78);
}

/* Bait-bucket aerator loop (only active when a physical bait bucket stands on shore) */
export function aeratorLoop(sr, seconds = 3, seed = 23) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), x = new Float32Array(n);
  const count = Math.floor(seconds * 130);
  for (let i = 0; i < count; i++) bubble(x, sr, Math.floor(rnd() * n), logU(rnd, 1800, 4800), 0.18 + rnd() * 0.4, { rise: 0.12, loop: true, attack: 0.002 });
  for (let i = 0; i < seconds * 12; i++) bubble(x, sr, Math.floor(rnd() * n), logU(rnd, 650, 1300), 0.24 + rnd() * 0.25, { rise: 0.09, loop: true, attack: 0.003 });
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    x[i] += 0.05 * (Math.sin(TAU * 100 * t) + 0.45 * Math.sin(TAU * 200 * t));
  }
  return normalise(noDC(x), 0.78);
}

/* ---------- Physical One-Shot Textures ---------- */

/* Upward-chirping Helmholtz / Minnaert submerged water-bubble cavity pinch-off resonance:
   When a sinker, bait, lure, or fish pierces the surface, hydrostatic pressure pinches off the
   entrained air neck into a contracting cavity whose resonant frequency sweeps cleanly upward
   (f0 -> f0 * chirpRatio, ~1.42x over 28-55 ms), giving water its unmistakable liquid "啵 / 咕咚" depth. */
function helmholtzCavity(out, sr, i0, f0, chirpRatio = 1.42, durS = 0.038, amp = 0.32) {
  const N = Math.max(12, Math.floor(sr * durS));
  const att = Math.max(6, Math.floor(sr * 0.0022));
  const n = out.length;
  let ph1 = 0, ph2 = 0;
  for (let k = 0; k < N; k++) {
    const j = i0 + k;
    if (j >= n) break;
    const u = k / N;
    const fInst = f0 * (1 + (chirpRatio - 1) * Math.pow(u, 0.74));
    const w = TAU * fInst / sr;
    ph1 += w;
    ph2 += w * 1.98;
    const wAtt = k < att ? (0.5 - 0.5 * Math.cos(Math.PI * k / att)) : 1;
    const wTail = Math.sin(Math.PI * Math.min(1, (1 - u) * 3.5 > 1 ? 1 : (1 - u) * 3.5 * 0.5));
    const env = amp * wAtt * wTail * Math.exp(-u * 3.15);
    out[j] += env * (Math.sin(ph1) + 0.11 * Math.exp(-u * 2.4) * Math.sin(ph2));
  }
}

/* Dedicated water-entry plop for baits, floats, flies & lures:
   Built from four natural fluid components:
   1) Low-frequency water-pocket displacement surge (105-240 Hz damped fluid impulse)
   2) Mid-frequency wet surface-film puncture & pocket closure (360-1350 Hz)
   3) Upward-chirping Helmholtz air-cavity pinch-off (520->740 Hz "啵/叮咚" for small baits,
      225->320 Hz "咕咚" for floats/lures)
   4) Fine water-bead crown settle (1.8-5.0 kHz) */
function plopEntry(sr, size = 0.3, seed = 35) {
  const rnd = rng(seed);
  const k = Math.max(0.08, Math.min(1, size));
  const dur = 0.16 + k * 0.14, n = Math.floor(sr * dur), x = new Float32Array(n);

  // 1. Low-frequency water-pocket mass displacement (105-240 Hz, filtered fluid surge)
  const surgeLen = Math.floor(sr * (0.048 + k * 0.052));
  const surge = new Float32Array(surgeLen);
  for (let i = 0; i < surgeLen; i++) {
    const u = i / surgeLen;
    const att = Math.min(1, i / Math.max(4, sr * 0.0022));
    surge[i] = (rnd() * 2 - 1) * att * Math.exp(-u * 4.4);
  }
  const pocketF = 235 - k * 95;
  addInto(x.subarray(Math.floor(sr * 0.002)), reson(surge, sr, pocketF, 1.35, 1), 1.25 + k * 0.48);
  onePoleLP(surge, sr, 280);
  onePoleHP(surge, sr, 95);
  addInto(x.subarray(Math.floor(sr * 0.001)), surge, 0.76 + k * 0.30);

  // 2. Mid-frequency wet surface puncture & cavity closure slap (360-1350 Hz)
  const slapLen = Math.floor(sr * (0.028 + k * 0.028));
  const slapMid = new Float32Array(slapLen);
  for (let i = 0; i < slapLen; i++) {
    const u = i / slapLen;
    const att = Math.min(1, i / Math.max(3, sr * 0.0012));
    slapMid[i] = (rnd() * 2 - 1) * att * Math.exp(-u * 5.2);
  }
  addInto(x, reson(slapMid, sr, 540 - k * 150, 1.15, 1), 0.88);
  addInto(x.subarray(Math.floor(sr * (0.006 + k * 0.005))), reson(slapMid, sr, 880 - k * 240, 1.25, 1), 0.54);

  // 3. Liquid Helmholtz water-bubble cavity pinch-off (f0 -> 1.42x over 29-46 ms):
  //    k = 0.18 (plopS) -> 528 -> 750 Hz crisp "啵/叮咚"; k = 0.55 (plopB) -> 228 -> 324 Hz liquid "咕咚"
  const cavF0 = k <= 0.30
    ? (628 - (k / 0.30) * 165)
    : Math.max(185, 463 - ((k - 0.30) / 0.70) * 410);
  const cavDur = 0.029 + k * 0.026;
  const cavDelay = Math.floor(sr * (0.0045 + k * 0.0075));
  helmholtzCavity(x, sr, cavDelay, cavF0 * (0.98 + rnd() * 0.04), 1.42, cavDur, 0.34 + k * 0.08);
  // Subtle secondary Worthington-jet daughter droplet pinch ("叮咚" liquid double-bloom)
  const jetDelay = cavDelay + Math.floor(sr * (0.018 + k * 0.014));
  helmholtzCavity(x, sr, jetDelay, Math.min(1180, cavF0 * 1.56), 1.36, cavDur * 0.62, 0.11);

  // 4. Delicate crown micro-droplet settle (1.8-5.0 kHz)
  const dropsN = Math.floor(8 + k * 18);
  const tail = new Float32Array(n);
  for (let i = 0; i < dropsN; i++) {
    const u = Math.pow(rnd(), 1.7);
    const t = 0.014 + u * (dur - 0.03);
    grain(tail, sr, Math.floor(t * sr), 0.0015 + rnd() * 0.0026, (0.14 + rnd() * 0.18) * Math.exp(-u * 3.2), rnd, { hp: 0.48 });
  }
  onePoleHP(tail, sr, 1550);
  onePoleLP(tail, sr, 4900);
  addInto(x, tail, 0.72);

  return edges(normalise(softTame(noDC(x), 1.15), 0.86), sr, 0.0004, 0.025);
}

/* Four-layer physical splash (fish jump, tail slap, heavy lure plunge, landing net break):
   Layer 1: Low-frequency hydrodynamic water-mass surge (95-225 Hz)
   Layer 2: Rich liquid Helmholtz air-pocket collapse (185->263 Hz "咕咚/哗" upward cavity sweep)
   Layer 3: Mid-frequency wet slap & water-sheet collapse (320-1650 Hz)
   Layer 4: High-frequency fine water-droplet scatter tail (1.8-6.0 kHz) */
export function splash(sr, size = 0.6, seed = 31) {
  const rnd = rng(seed);
  const k = Math.max(0.15, Math.min(1.4, size));
  const dur = 0.44 + k * 0.58, n = Math.floor(sr * dur), x = new Float32Array(n);

  // Layer 1: Low-frequency water-mass surge (95-225 Hz)
  const surgeLen = Math.floor(sr * (0.17 + k * 0.23));
  const surgeRaw = new Float32Array(surgeLen);
  for (let i = 0; i < surgeLen; i++) {
    const u = i / surgeLen;
    const envS = Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.42))), 1.05) * Math.exp(-u * 2.15);
    surgeRaw[i] = (rnd() * 2 - 1) * envS;
  }
  onePoleLP(surgeRaw, sr, 230);
  onePoleHP(surgeRaw, sr, 92);
  const surgeRes = reson(surgeRaw, sr, 148 - Math.min(1, k) * 34, 1.0, 1);
  addInto(x.subarray(Math.floor(sr * 0.003)), surgeRaw, 1.14 + k * 0.58);
  addInto(x.subarray(Math.floor(sr * 0.005)), surgeRes, 0.84 + k * 0.48);

  // Layer 2: Submerged Helmholtz air-cavity collapse ("咕咚/哗", 185->263 Hz for splashB, 235->334 Hz for splashS)
  const cavF0 = Math.max(182, 268 - Math.min(1.1, k) * 90);
  const cavDur = Math.min(0.055, 0.036 + k * 0.020);
  helmholtzCavity(x, sr, Math.floor(sr * (0.011 + k * 0.005)), cavF0 * (0.98 + rnd() * 0.04), 1.42, cavDur, 0.28 + Math.min(1, k) * 0.12);
  helmholtzCavity(x, sr, Math.floor(sr * (0.046 + rnd() * 0.018)), cavF0 * 1.62, 1.38, cavDur * 0.68, 0.12 + Math.min(1, k) * 0.05);

  // Layer 3: Mid-frequency wet slap & secondary cavity collapse (320-1650 Hz)
  const crests = k > 0.6 ? 2 : 1;
  for (let c = 0; c < crests; c++) {
    const tOff = c === 0 ? 0 : Math.floor(sr * (0.046 + rnd() * 0.034));
    const amp = c === 0 ? 1.0 : 0.60;
    const slapLen = Math.floor(sr * (0.078 + k * 0.086));
    const mid = new Float32Array(slapLen);
    for (let i = 0; i < slapLen; i++) {
      const u = i / slapLen;
      const att = Math.min(1, i / Math.max(4, sr * (0.0028 + c * 0.0035)));
      mid[i] = (rnd() * 2 - 1) * att * Math.exp(-u * (4.1 - c * 0.75));
    }
    const midLo = reson(mid, sr, 470 - k * 85, 0.88, 1);
    const midHi = reson(mid, sr, 1080 - k * 170, 1.0, 1);
    onePoleLP(mid, sr, 2350 - k * 450);
    onePoleHP(mid, sr, 250);
    if (tOff < n) {
      addInto(x.subarray(tOff), mid, amp * 0.74);
      addInto(x.subarray(tOff), midLo, amp * (0.80 + k * 0.24));
      addInto(x.subarray(tOff), midHi, amp * 0.50);
    }
  }

  // Layer 3: High-frequency fine water-droplet scatter tail (1.8-6.0 kHz)
  const dropTail = new Float32Array(n);
  const dropCount = Math.floor(90 + k * 185);
  for (let i = 0; i < dropCount; i++) {
    const u = Math.pow(rnd(), 1.65);
    const t = 0.020 + u * (dur - 0.048);
    const dLen = 0.0015 + rnd() * 0.0034;
    const dAmp = (0.12 + rnd() * 0.25) * Math.exp(-u * 3.0) * (0.65 + k * 0.35);
    grain(dropTail, sr, Math.floor(t * sr), dLen, dAmp, rnd, { hp: 0.50 });
  }
  onePoleHP(dropTail, sr, 1550);
  onePoleLP(dropTail, sr, 5700);
  addInto(x, dropTail, 0.82);

  // Gentle displaced-water settle wash (200-720 Hz)
  const settleLen = Math.floor(sr * Math.min(dur - 0.04, 0.24 + k * 0.26));
  const settle = new Float32Array(settleLen);
  for (let i = 0; i < settleLen; i++) {
    const u = i / settleLen;
    settle[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.6)) * Math.exp(-u * 2.35);
  }
  onePoleLP(settle, sr, 700);
  onePoleHP(settle, sr, 185);
  addInto(x.subarray(Math.floor(sr * 0.035)), settle, 0.44 + k * 0.20);

  return edges(normalise(softTame(noDC(x), 1.2), 0.88), sr, 0.0005, 0.045);
}

/* Fish slapping on deck planks, earthy bank, ice, or rock */
export function slap(sr, surface = 'deck', flops = 3, seed = 41) {
  const rnd = rng(seed);
  const S = {
    deck: { body: [[165, 0.05], [410, 0.03], [780, 0.015]], lp: 3400, thump: 95 },
    bank: { body: [[120, 0.03], [300, 0.012]], lp: 1750, thump: 80 },
    ice:  { body: [[580, 0.04], [1280, 0.024], [2500, 0.011]], lp: 5200, thump: 128 },
    rock: { body: [[460, 0.02], [1050, 0.012]], lp: 3900, thump: 108 }
  }[surface] || { body: [[165, 0.05]], lp: 3400, thump: 95 };
  const dur = 0.25 + flops * 0.28, n = Math.floor(sr * dur), x = new Float32Array(n);
  let t = 0;
  for (let k = 0; k < flops; k++) {
    const a = Math.pow(0.62, k) * (0.8 + rnd() * 0.3);
    const i0 = Math.floor(t * sr);
    const s = new Float32Array(Math.floor(sr * 0.04));
    grain(s, sr, 0, 0.007 + rnd() * 0.006, 1, rnd);
    onePoleLP(s, sr, S.lp);
    for (let i = 0; i < s.length && i0 + i < n; i++) x[i0 + i] += s[i] * a * 1.15;
    mode(x, sr, i0, S.thump * (0.9 + rnd() * 0.2), a * 0.85, 0.035, { att: 0.0015, glide: -2.2 });
    for (const [f, d] of S.body) mode(x, sr, i0 + 2, f * (0.95 + rnd() * 0.1), a * 0.32, d, { att: 0.0008 });
    t += 0.16 + rnd() * 0.12 + k * 0.05;
  }
  return edges(normalise(noDC(x), 0.88), sr, 0.0003, 0.04);
}

/* Carbon blank failing under extreme load */
export function rodCrack(sr, seed = 51) {
  const rnd = rng(seed), n = Math.floor(sr * 0.9), x = new Float32Array(n);
  grain(x, sr, 0, 0.0016, 1.5, rnd);
  for (const [f, d] of [[1820, 0.024], [3280, 0.017], [5600, 0.009], [7800, 0.005]]) {
    mode(x, sr, 0, f * (0.97 + rnd() * 0.06), 0.42, d, { att: 0.0001 });
  }
  for (let k = 0; k < 14; k++) {
    const t = 0.004 + Math.pow(rnd(), 1.6) * 0.09;
    grain(x, sr, Math.floor(t * sr), 0.0006 + rnd() * 0.001, 0.48 * (1 - t * 8), rnd, { hp: 0.75 });
  }
  mode(x, sr, Math.floor(sr * 0.012), 320, 0.48, 0.05, { att: 0.001, glide: -1.4 });
  mode(x, sr, Math.floor(sr * 0.012), 740, 0.2, 0.03, { att: 0.001 });
  const w = new Float32Array(Math.floor(sr * 0.34));
  for (let i = 0; i < w.length; i++) {
    const t = i / w.length;
    w[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(t, 0.55)) * 0.38;
  }
  const sw = reson(w, sr, 520, 0.95, 1);
  addInto(x.subarray(Math.floor(sr * 0.04)), sw, 1);
  return edges(normalise(noDC(x), 0.92), sr, 0.0001, 0.08);
}

/* Line parting under tension: sharp snap, slack recoil whoosh, blank unloading thump */
export function lineBreak(sr, seed = 52) {
  const rnd = rng(seed), n = Math.floor(sr * 0.6), x = new Float32Array(n);
  grain(x, sr, 0, 0.0009, 0.95, rnd, { hp: 0.85 });
  mode(x, sr, 0, 3900 + rnd() * 350, 0.45, 0.011, { att: 0.0001 });
  mode(x, sr, 0, 6400, 0.22, 0.0055, { att: 0.0001 });
  const w = new Float32Array(Math.floor(sr * 0.26));
  for (let i = 0; i < w.length; i++) {
    const t = i / w.length;
    w[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(t, 0.42)) * 0.48;
  }
  const sw = reson(w, sr, 780, 1.0, 1);
  addInto(x.subarray(Math.floor(sr * 0.01)), sw, 1);
  mode(x, sr, Math.floor(sr * 0.028), 118, 0.52, 0.06, { att: 0.004, glide: -1.1 });
  return edges(normalise(noDC(x), 0.88), sr, 0.0001, 0.06);
}

/* Rod and reel dragged off the bank into water */
export function rodDragged(sr, seed = 53) {
  const rnd = rng(seed), n = Math.floor(sr * 2.0), x = new Float32Array(n);
  let t = 0;
  for (let k = 0; k < 6; k++) {
    const a = 0.5 + rnd() * 0.4;
    const i0 = Math.floor(t * sr);
    grain(x, sr, i0, 0.003, a * 0.6, rnd);
    for (const f of [620, 1340, 2280]) mode(x, sr, i0, f * (0.9 + rnd() * 0.2), a * 0.24, 0.012 + rnd() * 0.01, { att: 0.0003 });
    t += 0.06 + rnd() * 0.12 - k * 0.006;
  }
  const scr = new Float32Array(Math.floor(sr * 0.5));
  for (let i = 0; i < scr.length; i++) {
    const u = i / scr.length;
    scr[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * u) * (0.55 + 0.45 * Math.sin(TAU * 19 * u)) * 0.38;
  }
  const ss = reson(scr, sr, 1550, 1.6, 1);
  addInto(x.subarray(Math.floor(sr * 0.15)), ss, 1);
  const pl = splash(sr, 0.75, seed + 1), p0 = Math.floor(sr * 0.62);
  for (let i = 0; i < pl.length && p0 + i < n; i++) x[p0 + i] += pl[i] * 0.9;
  return edges(normalise(noDC(x), 0.88), sr, 0.0003, 0.1);
}

/* Fish turning inside a bait bucket */
export function bucket(sr, seed = 54) {
  const rnd = rng(seed), n = Math.floor(sr * 0.9), x = new Float32Array(n);
  const sp = splash(sr, 0.32, seed + 3);
  addInto(x, sp, 0.8);
  const exc = new Float32Array(n);
  grain(exc, sr, 0, 0.01, 1, rnd);
  for (const [f, q, g] of [[310, 14, 0.45], [620, 18, 0.26], [1150, 20, 0.15]]) addInto(x, reson(exc, sr, f, q, 1), g * 5.5);
  for (let k = 0; k < 3; k++) {
    const t0 = 0.18 + k * 0.17;
    const s = new Float32Array(Math.floor(sr * 0.14));
    for (let i = 0; i < s.length; i++) s[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * i / s.length) * 0.24 * Math.pow(0.6, k);
    onePoleLP(s, sr, 680);
    addInto(x.subarray(Math.floor(t0 * sr)), s, 1);
  }
  return edges(normalise(noDC(x), 0.84), sr, 0.0003, 0.06);
}

/* Heavy fish vortex boil (three natural layers: deep 80-210 Hz hydrodynamic heave,
   280-920 Hz rolling dome slap, and subtle fine surface droplets — zero sine sweeps). */
export function boil(sr, size = 0.7, seed = 57) {
  const rnd = rng(seed);
  const k = Math.max(0.2, Math.min(1.4, size));
  const dur = 0.50 + k * 0.46, n = Math.floor(sr * dur), x = new Float32Array(n);

  // Layer 1: Deep underwater pressure heave (80-200 Hz)
  const heaveLen = Math.floor(sr * (0.28 + k * 0.28));
  const heave = new Float32Array(heaveLen);
  for (let i = 0; i < heaveLen; i++) {
    const u = i / heaveLen;
    heave[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.48)) * Math.exp(-u * 1.85);
  }
  onePoleLP(heave, sr, 210);
  onePoleHP(heave, sr, 65);
  addInto(x, heave, 1.15 + k * 0.52);
  addInto(x, reson(heave, sr, 124 - Math.min(1, k) * 26, 1.1, 1), 0.92 + k * 0.42);

  // Layer 2: Mid-frequency vortex dome roll & wet fold (260-880 Hz)
  const rollLen = Math.floor(sr * (0.32 + k * 0.26));
  const roll = new Float32Array(rollLen);
  for (let i = 0; i < rollLen; i++) {
    const u = i / rollLen;
    roll[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.62)) * Math.exp(-u * 1.65);
  }
  onePoleLP(roll, sr, 620 + k * 180);
  onePoleHP(roll, sr, 195);
  addInto(x.subarray(Math.floor(sr * 0.022)), roll, 0.58 + k * 0.34);

  // Layer 3: Subtle fine bead scatter when vortex breaks the surface skin (1.6-4.4 kHz)
  const spray = new Float32Array(n);
  const dropsN = Math.floor(14 + k * 28);
  for (let i = 0; i < dropsN; i++) {
    const u = Math.pow(rnd(), 1.5);
    const t = 0.045 + u * (dur - 0.09);
    grain(spray, sr, Math.floor(t * sr), 0.0016 + rnd() * 0.0028, (0.07 + rnd() * 0.12) * Math.exp(-u * 2.8), rnd, { hp: 0.45 });
  }
  onePoleHP(spray, sr, 1450);
  onePoleLP(spray, sr, 4300);
  addInto(x, spray, 0.48);

  return edges(normalise(softTame(noDC(x), 1.15), 0.84), sr, 0.004, 0.08);
}

/* Tired fish rolling & gulping at the surface film (pure fluid heave + wet slap, zero sine bubble) */
export function wallow(sr, seed = 55) {
  const rnd = rng(seed), n = Math.floor(sr * 0.68), x = new Float32Array(n);
  const gulpLen = Math.floor(sr * 0.095);
  const gulp = new Float32Array(gulpLen);
  for (let i = 0; i < gulpLen; i++) {
    const u = i / gulpLen;
    gulp[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.45)) * Math.exp(-u * 3.4);
  }
  addInto(x.subarray(Math.floor(sr * 0.006)), reson(gulp, sr, 240 + rnd() * 45, 1.45, 1), 0.85);
  const roll = boil(sr, 0.42, seed + 2);
  addInto(x, roll, 0.68);
  const sp = splash(sr, 0.28, seed + 5), o = Math.floor(sr * 0.092);
  if (o < n) addInto(x.subarray(o), sp, 0.68);
  return edges(normalise(noDC(x), 0.84), sr, 0.001, 0.05);
}

/* Carbon blank & reel-seat stick-slip creak under heavy bend */
export function creak(sr, seed = 61) {
  const rnd = rng(seed), dur = 0.18 + rnd() * 0.22, n = Math.floor(sr * dur), e = new Float32Array(n);
  let t = 0.01;
  const k0 = 0.0045 + rnd() * 0.0055;
  while (t < dur - 0.02) {
    const u = t / dur;
    e[Math.floor(t * sr)] += (0.4 + rnd() * 0.6) * Math.sin(Math.PI * u);
    t += k0 * (0.65 + rnd() * 0.7) * (1 + 0.75 * Math.sin(TAU * u * (1 + rnd())));
  }
  const x = new Float32Array(n);
  for (const [f, q, g] of [[240 + rnd() * 75, 12, 1], [540 + rnd() * 110, 15, 0.68], [1180 + rnd() * 180, 16, 0.32], [2350, 10, 0.10]]) {
    addInto(x, reson(e, sr, f, q, 1), g);
  }
  return edges(normalise(noDC(x), 0.78), sr, 0.002, 0.03);
}

/* Single discrete drag pawl click:
   - Spinning (heavy = 0): crisp stainless spring-pawl transient + CNC forged titanium-lip
     spool-skirt shell modes in 1 : 2.72 : 4.65 ratios (~1.96 kHz, ~5.33 kHz, ~9.11 kHz).
   - Baitcast / Sea Conventional (heavy = 1): solid machined brass ratchet tooth + steel dog
     spring snap with 1 : 2.72 : 4.65 shell modes (~1.18 kHz, ~3.21 kHz, ~5.49 kHz). */
export function pawlClick(sr, seed = 71, heavy = 0) {
  const rnd = rng(seed);
  const n = Math.floor(sr * (heavy ? 0.042 : 0.032)), x = new Float32Array(n);
  const a = 0.86 + rnd() * 0.14;
  const nyqCap = sr * 0.43;
  const fCup = (heavy ? 1180 : 1960) * (0.988 + rnd() * 0.024);
  const pawlModes = heavy
    ? [[720, 0.0030, 0.24], [1620, 0.0022, 0.52], [3380, 0.0014, 0.42]]
    : [[3420, 0.0019, 0.58], [6180, 0.0012, 0.40]];
  const spoolBell = [
    [fCup,        heavy ? 0.0074 : 0.0080, heavy ? 0.28 : 0.32],
    [fCup * 2.72, heavy ? 0.0040 : 0.0044, heavy ? 0.20 : 0.24],
    [Math.min(nyqCap, fCup * 4.65), heavy ? 0.0017 : 0.0019, heavy ? 0.10 : 0.13]
  ];

  grain(x, sr, 2, heavy ? 0.00072 : 0.00046, a * (heavy ? 0.36 : 0.32), rnd, { hp: 0.85 });
  for (const [f, d, g] of pawlModes) {
    mode(x, sr, 2, Math.min(nyqCap, f * (0.976 + rnd() * 0.048)), a * g * (0.86 + rnd() * 0.28), d, { att: 0.00008 });
  }
  for (const [f, d, g] of spoolBell) {
    mode(x, sr, 4, f, a * g, d, { att: 0.00020 });
  }
  onePoleHP(x, sr, heavy ? 280 : 680);
  return edges(normalise(softTame(noDC(x), 1.15), 0.88), sr, 0.00005, heavy ? 0.006 : 0.004);
}

/* Carbon-matrix / oiled-felt drag washer stack friction under load */
export function dragGroan(sr, seconds = 2, seed = 81) {
  const rnd = rng(seed), n = Math.floor(sr * seconds), e = new Float32Array(n);
  let t = 0;
  while (t < seconds) {
    const i = Math.floor(t * sr) % n;
    e[i] += (0.35 + rnd() * 0.65) * (rnd() < 0.05 ? 1.5 : 1);
    t += (1 / 280) * (0.55 + rnd() * 0.9);
  }
  const x = new Float32Array(n);
  for (const [f, q, g] of [[95, 4.2, 0.85], [172, 4.8, 0.68], [320, 5.0, 0.42], [590, 4.2, 0.20], [1150, 3.6, 0.10]]) {
    addInto(x, circReson(e, sr, f, q, 1), g);
  }
  const h = seamlessPinkVelvet(n, sr, rnd, 0.22);
  circLP(h, sr, 2100);
  circHP(h, sr, 420);
  for (let i = 0; i < n; i++) x[i] += h[i] * 0.26 * (0.82 + 0.18 * Math.sin(TAU * 3 * i / n));
  return normalise(noDC(x), 0.78);
}

/* Topwater popper concave cup air-pocket collapse & forward spray ("啵——哗！"):
   1) Hollow Helmholtz air-hemisphere pinch-off ("啵！" 195 -> 88 Hz damped bubble-pocket resonance)
   2) Crisp rim water-film tear (420-1280 Hz)
   3) Forward-thrown white-water spray curtain (1.8-4.8 kHz) */
function popperCup(sr, seed = 65) {
  const rnd = rng(seed), dur = 0.42, n = Math.floor(sr * dur), x = new Float32Array(n);
  // 1. Concave cup trapped air-bubble cavity pinch-off ("啵！")
  mode(x, sr, Math.floor(sr * 0.002), 188, 0.92, 0.026, { att: 0.0018, glide: -3.2 });
  mode(x, sr, Math.floor(sr * 0.005), 315, 0.44, 0.016, { att: 0.0012, glide: -2.4 });
  const pocket = new Float32Array(Math.floor(sr * 0.075));
  for (let i = 0; i < pocket.length; i++) {
    const u = i / pocket.length;
    pocket[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.36)) * Math.exp(-u * 3.8);
  }
  addInto(x, reson(pocket, sr, 138, 1.55, 1), 1.15);
  // 2. Wet surface-tension rim tear ("哗！")
  const rim = new Float32Array(Math.floor(sr * 0.14));
  for (let i = 0; i < rim.length; i++) {
    const u = i / rim.length;
    rim[i] = (rnd() * 2 - 1) * Math.min(1, i / Math.max(4, sr * 0.003)) * Math.exp(-u * 3.5);
  }
  addInto(x.subarray(Math.floor(sr * 0.012)), reson(rim, sr, 680, 0.92, 1), 0.78);
  // 3. Forward fine spray droplet fan
  const spray = new Float32Array(n);
  for (let i = 0; i < 42; i++) {
    const u = Math.pow(rnd(), 1.5);
    const t = 0.022 + u * (dur - 0.05);
    grain(spray, sr, Math.floor(t * sr), 0.0016 + rnd() * 0.0028, (0.15 + rnd() * 0.22) * Math.exp(-u * 3.1), rnd, { hp: 0.52 });
  }
  onePoleHP(spray, sr, 1600);
  onePoleLP(spray, sr, 4800);
  addInto(x, spray, 0.75);
  return edges(normalise(softTame(noDC(x), 1.18), 0.88), sr, 0.0005, 0.035);
}

/* Pelagic tuna / marlin high-speed surface breach & violently rattling gill-plate wash ("哗啦——咕啦哗！"):
   Models rapid 12-15 Hz operculum/head-shake aerated water cavitations + heavy tail spray. */
function gillWashTex(sr, seed = 66) {
  const rnd = rng(seed), dur = 0.86, n = Math.floor(sr * dur), x = new Float32Array(n);
  const shakes = 5;
  for (let s = 0; s < shakes; s++) {
    const t0 = 0.018 + s * (0.072 + rnd() * 0.022);
    const i0 = Math.floor(t0 * sr);
    const amp = Math.sin(Math.PI * (s + 0.6) / (shakes + 0.4)) * (0.78 + rnd() * 0.26);
    const bLen = Math.floor(sr * (0.068 + rnd() * 0.025));
    const gBurst = new Float32Array(bLen);
    for (let i = 0; i < bLen; i++) {
      const u = i / bLen;
      gBurst[i] = (rnd() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.45)) * Math.exp(-u * 2.4);
    }
    if (i0 < n) {
      addInto(x.subarray(i0), reson(gBurst, sr, 165 + (s % 2) * 35, 1.25, 1), amp * 0.92);
      addInto(x.subarray(i0), reson(gBurst, sr, 540 + rnd() * 240, 1.05, 1), amp * 0.85);
      addInto(x.subarray(i0), reson(gBurst, sr, 1380 + rnd() * 420, 1.2, 1), amp * 0.52);
    }
  }
  const mist = splash(sr, 0.65, seed + 4);
  addInto(x.subarray(Math.floor(sr * 0.04)), mist, 0.62);
  return edges(normalise(softTame(noDC(x), 1.2), 0.88), sr, 0.002, 0.06);
}

/* Shared texture lookup table (used by audio_slimshi.js and audiotexworker_slimshi.js) */
export const TEXTURES = {
  rip: (sr) => ripBubbles(sr, 3.2, 11, 'braid'),
  ripMono: (sr) => ripBubbles(sr, 3.2, 15, 'mono'),
  ripFluoro: (sr) => ripBubbles(sr, 3.2, 17, 'fluoro'),
  ripFly: (sr) => ripBubbles(sr, 3.2, 16, 'fly'),
  fizz: (sr) => fizz(sr, 3.0, 12),
  meniscusZip: (sr) => meniscusZip(sr, 2.6, 18),
  sicBraid: (sr) => sicBraidLoop(sr, 2.4, 19),
  bambooRustle: (sr) => bambooLeafSwish(sr, 26),
  bambooRustle2: (sr) => bambooLeafSwish(sr, 27),
  stoneLap: (sr) => hullStoneLap(sr, false, 28),
  stoneLap2: (sr) => hullStoneLap(sr, false, 29),
  hullLap: (sr) => hullStoneLap(sr, true, 30),
  hullLap2: (sr) => hullStoneLap(sr, true, 33),
  popperCup: (sr) => popperCup(sr, 65),
  gillWash: (sr) => gillWashTex(sr, 66),
  wash: (sr) => wash(sr, 3.2, 13),
  drops: (sr) => drops(sr, 3.0, 14),
  plopS: (sr) => plopEntry(sr, 0.18, 35),
  plopB: (sr) => plopEntry(sr, 0.55, 36),
  splashS: (sr) => splash(sr, 0.36, 31),
  splashB: (sr) => splash(sr, 0.92, 32),
  pawl: (sr) => pawlClick(sr, 71, 0),
  pawl1: (sr) => pawlClick(sr, 72, 0),
  pawl2: (sr) => pawlClick(sr, 73, 0),
  pawlH: (sr) => pawlClick(sr, 74, 1),
  pawlH1: (sr) => pawlClick(sr, 75, 1),
  pawlH2: (sr) => pawlClick(sr, 76, 1),
  groan: (sr) => dragGroan(sr, 2, 81),
  boilS: (sr) => boil(sr, 0.45, 57),
  boilB: (sr) => boil(sr, 1.05, 58),
  dragLoop: (sr) => ratchet(sr, 88, 1.6, 21, 0),
  dragLoopH: (sr) => ratchet(sr, 54, 1.6, 24, 1),
  reel: (sr) => reelLoop(sr, 22),
  wallow: (sr) => wallow(sr, 55),
  creak0: (sr) => creak(sr, 61),
  creak1: (sr) => creak(sr, 62),
  creak2: (sr) => creak(sr, 63),
  slap_deck: (sr) => slap(sr, 'deck', 3, 41),
  slap_bank: (sr) => slap(sr, 'bank', 3, 41),
  slap_ice: (sr) => slap(sr, 'ice', 3, 41),
  slap_rock: (sr) => slap(sr, 'rock', 3, 41),
  bucket: (sr) => bucket(sr, 54),
  aerator: (sr) => aeratorLoop(sr, 3, 23),
  rodCrack: (sr) => rodCrack(sr),
  lineBreak: (sr) => lineBreak(sr),
  rodDragged: (sr) => rodDragged(sr)
};
