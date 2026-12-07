/* Offshore Sea-Fishing Physical Sound Synthesis on the shared Web Audio context (audioCtx):
   - Free-spool machined aluminum drum whirr + thumb-pad friction (zero synth triangle buzz);
   - Two-stage metallic clutch lever throw & engagement;
   - Crisp heavy sea-reel live-bait clicker ratchet with natural mechanical micro-jitter;
   - Topwater popper concave-cup Helmholtz air-cavity collapse ("啵——哗！"), alternating Z-glide
     walk-the-dog pencil spit, pelagic blowup, tuna/marlin high-speed breach & gill-plate
     cavitation wash ("高速破水洗鳃声"), and spatial boat-hull wave slap early reflections;
   - Full Number.isFinite guards on every AudioParam path. */

import { audioCtx, pawl } from './audio_slimshi.js';
import { clamp, bus } from './core_slimshi.js';

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const finClamp = (v, lo, hi, fb = lo) => clamp(Number.isFinite(v) ? v : fb, lo, hi);

let nb = null, outBus = null, hullRev = null, lastCtx = null;
let isSeaActive = false, zigSide = 1;

bus.on('spot-loaded', (ev) => {
  if (!ev) return;
  const sid = ev.spot && ev.spot.id;
  isSeaActive = ev.mode === 'sea' || sid === 'harbor' || sid === 'coast';
});
bus.on('fish-jump', () => {
  if (isSeaActive) seaSfx.gillWash(1.0);
});

function A() {
  const a = audioCtx();
  if (!a || a.ctx.state !== 'running') return null;
  if (a.ctx !== lastCtx) {
    lastCtx = a.ctx;
    nb = null;
    outBus = null;
    hullRev = null;
    loops.whirr = null;
    loops.ratchet = null;
  }
  if (!outBus) {
    outBus = a.ctx.createGain();
    outBus.gain.value = 0.92;
    outBus.connect(a.master);

    // Compact offshore boat-cockpit & gunwale early-reflection space (adds realistic open-deck depth)
    const sr = a.ctx.sampleRate;
    const len = Math.floor(sr * 0.46);
    const ir = a.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        // Early gunwale & water-plane reflections at ~11 ms and ~27 ms + smooth decay
        const early = (Math.abs(i - sr * (c ? 0.013 : 0.010)) < 18 ? 0.55 : 0)
                    + (Math.abs(i - sr * (c ? 0.026 : 0.029)) < 24 ? 0.34 : 0);
        const raw = ((Math.random() * 2 - 1) * Math.pow(1 - u, 3.6) * 0.42 + (Math.random() * 2 - 1) * early);
        lp = 0.48 * raw + 0.52 * lp;
        d[i] = lp;
      }
    }
    hullRev = a.ctx.createConvolver();
    hullRev.buffer = ir;
    const revG = a.ctx.createGain();
    revG.gain.value = 0.24;
    hullRev.connect(revG);
    revG.connect(outBus);
  }
  return a.ctx;
}

/* Seamless circular pink + velvet noise buffer (DC-free, zero loop seam, zero harsh white hiss) */
function noiseBuf(ctx) {
  if (nb) return nb;
  const len = Math.floor(ctx.sampleRate * 2.5);
  nb = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = nb.getChannelData(0);
  const w = new Float32Array(len);
  for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < len; i++) {
      const wi = w[i];
      b0 = 0.99886 * b0 + wi * 0.0555179;
      b1 = 0.99332 * b1 + wi * 0.0750759;
      b2 = 0.96900 * b2 + wi * 0.1538520;
      b3 = 0.86650 * b3 + wi * 0.3104856;
      b4 = 0.55000 * b4 + wi * 0.5329522;
      b5 = -0.7616 * b5 - wi * 0.0168980;
      const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + wi * 0.5362;
      b6 = wi * 0.115926;
      if (pass === 1) d[i] = p * 0.14 + wi * 0.16;
    }
  }
  let mean = 0;
  for (let i = 0; i < len; i++) mean += d[i];
  mean /= len;
  for (let i = 0; i < len; i++) d[i] -= mean;
  return nb;
}

function noise(ctx) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf(ctx);
  s.loop = true;
  const st = s.start.bind(s), off = Math.random() * s.buffer.duration;
  s.start = (when = 0) => st(Math.max(0, fin(when, 0)), off);
  return s;
}

function safeTarget(param, val, t, tc = 0.05, fb = 0) {
  if (!param) return;
  param.setTargetAtTime(fin(val, fb), Math.max(0, fin(t, 0)), Math.max(0.005, fin(tc, 0.05)));
}

function env(g, t, a, peak, d) {
  const t0 = Math.max(0, fin(t, 0));
  const att = Math.max(0.001, fin(a, 0.005));
  const dec = Math.max(0.004, fin(d, 0.04));
  const pk = Math.max(0.0002, fin(peak, 0.05));
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(pk, t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + att + dec);
}

function burst(ctx, t, { freq = 1800, fEnd = null, q = 1.2, peak = 0.1, att = 0.003, dur = 0.05, type = 'bandpass', lp = 0, pan = null, space = 0 } = {}) {
  const t0 = Math.max(0, fin(t, ctx.currentTime));
  const d0 = Math.max(0.005, fin(dur, 0.05));
  const s = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  const fStart = finClamp(freq, 35, 14000, 1200);
  f.frequency.setValueAtTime(fStart, t0);
  if (fEnd != null && Number.isFinite(fEnd)) {
    f.frequency.exponentialRampToValueAtTime(finClamp(fEnd, 35, 14000, fStart), t0 + d0);
  }
  f.Q.value = finClamp(q, 0.2, 12, 1.0);
  const g = ctx.createGain();
  env(g, t0, att, peak, d0);
  if (lp > 0) {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = finClamp(lp, 120, 14000, 4500);
    s.connect(f); f.connect(lpf); lpf.connect(g);
  } else {
    s.connect(f); f.connect(g);
  }
  let tailNode = g;
  if (pan != null && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = finClamp(pan, -1, 1, 0);
    g.connect(p);
    tailNode = p;
  }
  tailNode.connect(outBus);
  if (space > 0 && hullRev) {
    const sg = ctx.createGain();
    sg.gain.value = finClamp(space, 0, 0.8, 0.18);
    tailNode.connect(sg);
    sg.connect(hullRev);
  }
  s.start(t0);
  s.stop(t0 + att + d0 + 0.05);
}

/* Short damped structural modal ping (metal clutch detents & blank taps) */
function modalPing(ctx, t, freq, peak, dur) {
  const t0 = Math.max(0, fin(t, ctx.currentTime));
  const d0 = Math.max(0.006, fin(dur, 0.035));
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(finClamp(freq, 45, 9000, 800), t0);
  const g = ctx.createGain();
  env(g, t0, 0.0008, peak, d0);
  o.connect(g); g.connect(outBus);
  o.start(t0); o.stop(t0 + d0 + 0.03);
}

/* Damped hydrodynamic Helmholtz air-cavity pocket resonance ( strictly short <= 55 ms bubble-cup
   pinch-off for concave popper mouth "啵！", never long plastic laser sweeps! ) */
function cavityPop(ctx, t, fStart, fEnd, peak, dur, pan = 0) {
  const t0 = Math.max(0, fin(t, ctx.currentTime));
  const d0 = finClamp(dur, 0.015, 0.068, 0.042);
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(finClamp(fStart, 65, 520, 195), t0);
  o.frequency.exponentialRampToValueAtTime(finClamp(fEnd, 52, 340, 88), t0 + d0);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const g = ctx.createGain();
  env(g, t0, 0.0022, peak, d0);
  o.connect(lp); lp.connect(g);
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = finClamp(pan, -0.9, 0.9, 0);
    g.connect(p); p.connect(outBus);
  } else {
    g.connect(outBus);
  }
  o.start(t0); o.stop(t0 + d0 + 0.02);
}

const loops = { whirr: null, ratchet: null };
let ratchetPhase = 0;

export const seaSfx = {
  /* Conventional lever/clutch mechanism: crisp machined cam & dog-spring detent */
  lever(open) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime;
    if (open) {
      burst(ctx, t, { freq: 3400, q: 2.6, peak: 0.085, att: 0.0008, dur: 0.018 });
      modalPing(ctx, t + 0.001, 2680, 0.028, 0.024);
      modalPing(ctx, t + 0.002, 4350, 0.016, 0.015);
    } else {
      burst(ctx, t, { freq: 2150, q: 1.8, peak: 0.14, att: 0.001, dur: 0.024 });
      burst(ctx, t + 0.024, { freq: 1580, q: 2.2, peak: 0.095, att: 0.001, dur: 0.026 });
      modalPing(ctx, t + 0.002, 920, 0.038, 0.045);
      modalPing(ctx, t + 0.025, 1840, 0.026, 0.032);
    }
  },

  /* Free-running machined aluminum spool drum: smooth bearing spin + spool-lip air shear +
     warm thumb-pad skin friction when braking. */
  whirr(kRaw, brakeRaw = 0) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0, 1.5, 0);
    const brake = finClamp(brakeRaw, 0, 1, 0);
    if (!loops.whirr) {
      const sAir = noise(ctx);
      const fAir = ctx.createBiquadFilter(); fAir.type = 'bandpass'; fAir.Q.value = 1.15; fAir.frequency.value = 780;
      const fBearing = ctx.createBiquadFilter(); fBearing.type = 'bandpass'; fBearing.Q.value = 2.4; fBearing.frequency.value = 1850;
      const gBearing = ctx.createGain(); gBearing.gain.value = 0.32;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
      const g = ctx.createGain(); g.gain.value = 0;

      sAir.connect(fAir); fAir.connect(lp);
      sAir.connect(fBearing); fBearing.connect(gBearing); gBearing.connect(lp);
      lp.connect(g); g.connect(outBus);
      sAir.start();
      loops.whirr = { fAir, fBearing, lp, g };
    }
    const L = loops.whirr, t = ctx.currentTime;
    safeTarget(L.fAir.frequency, 360 + k * 1150 - brake * 220, t, 0.06, 680);
    safeTarget(L.fBearing.frequency, 1180 + k * 1950 - brake * 380, t, 0.06, 1800);
    safeTarget(L.lp.frequency, 4200 - brake * 1400, t, 0.07, 3600);
    const targetG = k > 0.02 ? (0.016 + k * 0.046) * (1 + brake * 0.45) : 0;
    safeTarget(L.g.gain, targetG, t, k > 0.02 ? 0.045 : 0.09, 0);
  },

  /* Multi-velocity offshore sea-reel live-bait & lever-drag clicker ratchet */
  ratchet(rateRaw, dtRaw) {
    const ctx = A(); if (!ctx) return;
    const rate = finClamp(rateRaw, 0, 14, 0);
    const dt = finClamp(dtRaw, 0, 0.25, 0.016);
    if (rate <= 0.02) return;
    const t = ctx.currentTime;
    const r = Math.max(1, rate * 25);
    const vel = clamp(rate / 4.2, 0, 1.15);
    const singleW = clamp((42 - r) / 20, 0.15, 1);
    const singW = clamp((r - 22) / 26, 0, 1);

    ratchetPhase += dt * r;
    let n = 0;
    while (ratchetPhase > 1 && n < 7) {
      ratchetPhase -= 1;
      const jitter = (n + 0.08 + Math.random() * 0.32) / r;
      pawl((0.056 + Math.random() * 0.016) * singleW, 0.05 + (Math.random() - 0.5) * 0.08, 0.006 + jitter, 1, vel);
      n++;
    }
    ratchetPhase = Math.min(ratchetPhase, 1);

    if (singW > 0.01) {
      if (!loops.ratchet) {
        const sSing = noise(ctx);
        const m1 = ctx.createBiquadFilter(); m1.type = 'bandpass'; m1.Q.value = 3.2; m1.frequency.value = 1320;
        const m2 = ctx.createBiquadFilter(); m2.type = 'bandpass'; m2.Q.value = 3.6; m2.frequency.value = 2480;
        const m3 = ctx.createBiquadFilter(); m3.type = 'bandpass'; m3.Q.value = 2.8; m3.frequency.value = 3680;
        const g1 = ctx.createGain(); g1.gain.value = 0.55;
        const g2 = ctx.createGain(); g2.gain.value = 0.36;
        const g3 = ctx.createGain(); g3.gain.value = 0.18;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6200;
        const g = ctx.createGain(); g.gain.value = 0;
        sSing.connect(m1); m1.connect(g1); g1.connect(lp);
        sSing.connect(m2); m2.connect(g2); g2.connect(lp);
        sSing.connect(m3); m3.connect(g3); g3.connect(lp);
        lp.connect(g); g.connect(outBus);
        sSing.start();
        loops.ratchet = { m1, m2, m3, lp, g };
      }
      const R2 = loops.ratchet;
      const pitchK = 0.94 + 0.18 * clamp(vel, 0, 1);
      safeTarget(R2.m1.frequency, 1320 * pitchK, t, 0.04, 1320);
      safeTarget(R2.m2.frequency, 2480 * pitchK, t, 0.04, 2480);
      safeTarget(R2.m3.frequency, 3680 * pitchK, t, 0.04, 3680);
      R2.g.gain.cancelScheduledValues(t);
      R2.g.gain.setTargetAtTime(0.052 * singW * (0.85 + 0.25 * clamp(vel, 0, 1)), t, 0.025);
      R2.g.gain.setTargetAtTime(0, t + 0.065, 0.048);
    }
  },

  /* Topwater Popper Concave-Cup Cavitation Resonance ("啵——哗！"):
     1) Hollow Helmholtz air-pocket entrainment & bubble pinch-off ("啵！", 198 -> 84 Hz + 158 -> 78 Hz surge)
     2) Crisp surface-tension rim tear & stereo white-water sheet throw ("哗——！", 840 -> 380 Hz)
     3) Forward fine spray droplet fan & gunwale reflection */
  chug(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.1, 1.8, 1);
    const t = ctx.currentTime;
    const pan0 = (Math.random() - 0.5) * 0.14;

    // 1. Concave cup trapped air-pocket Helmholtz thump ("啵！")
    cavityPop(ctx, t + 0.002, 198 - k * 14, 86, 0.16 * k, 0.046, pan0);
    cavityPop(ctx, t + 0.008, 325, 168, 0.065 * k, 0.028, pan0);
    burst(ctx, t, { freq: 162, fEnd: 82, q: 1.55, peak: 0.22 * k, att: 0.003, dur: 0.145, type: 'bandpass', lp: 330, pan: pan0, space: 0.22 });

    // 2. Stereo wet cup-lip tear & churning white-water wake ("哗——！")
    burst(ctx, t + 0.011, { freq: 860, fEnd: 390, q: 0.88, peak: 0.135 * k, att: 0.004, dur: 0.19, type: 'bandpass', lp: 2450, pan: pan0 - 0.22, space: 0.18 });
    burst(ctx, t + 0.017, { freq: 780, fEnd: 355, q: 0.90, peak: 0.125 * k, att: 0.004, dur: 0.21, type: 'bandpass', lp: 2350, pan: pan0 + 0.22, space: 0.18 });

    // 3. Forward fine spray shower & falling beads (<= 4.8 kHz)
    burst(ctx, t + 0.030, { freq: 2920, fEnd: 1680, q: 0.95, peak: 0.068 * k, att: 0.008, dur: 0.29, type: 'bandpass', lp: 4850, pan: pan0 + (Math.random() - 0.5) * 0.28, space: 0.14 });
    for (let i = 0; i < 3; i++) {
      const td = t + 0.065 + i * (0.032 + Math.random() * 0.022);
      burst(ctx, td, { freq: 2200 + Math.random() * 950, fEnd: 1450, q: 1.15, peak: 0.026 * k * Math.pow(0.78, i), att: 0.003, dur: 0.075, type: 'bandpass', lp: 4600, pan: (Math.random() - 0.5) * 0.5 });
    }
  },

  /* Walk-the-dog pencil lure Z-darting across surface skin: alternating stereo slash + bead spit */
  spit(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.1, 1.8, 1);
    const t = ctx.currentTime;
    zigSide = -zigSide;
    const side = zigSide * (0.14 + Math.random() * 0.08);
    burst(ctx, t, { freq: 680, fEnd: 350, q: 1.05, peak: 0.072 * k, att: 0.0025, dur: 0.082, type: 'bandpass', lp: 1950, pan: side, space: 0.12 });
    burst(ctx, t + 0.005, { freq: 3150, fEnd: 1920, q: 1.15, peak: 0.058 * k, att: 0.0035, dur: 0.125, type: 'bandpass', lp: 4850, pan: -side * 0.85 });
  },

  /* Tuna / Marlin / Dorado high-speed surface breach & violently rattling gill-plate wash ("高速破水洗鳃声"):
     1) High-momentum sub-surface water-column breach heave (64-142 Hz)
     2) Rapid 12-15 Hz 5-pulse operculum / gill-plate aerated cavitation rattle ("哗啦—咕啦—哗！")
     3) Tail-rooster spray curtain & boat-hull spatial reflection */
  gillWash(kRaw = 1, panHint = null) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.2, 1.8, 1);
    const t = ctx.currentTime;
    const basePan = panHint != null ? finClamp(panHint, -0.75, 0.75, 0) : (Math.random() - 0.5) * 0.35;

    // 1. Heavy pelagic body breaching the water plane
    burst(ctx, t, { freq: 142, fEnd: 64, q: 0.95, peak: 0.30 * k, att: 0.005, dur: 0.34, type: 'bandpass', lp: 265, pan: basePan * 0.6, space: 0.28 });

    // 2. Rapid 5-stroke gill-plate & open-jaw aerated cavitation head-shake ("洗鳃哗啦声")
    const shakes = 5;
    for (let i = 0; i < shakes; i++) {
      const ts = t + 0.022 + i * (0.068 + Math.random() * 0.018);
      const envS = Math.sin(Math.PI * (i + 0.6) / (shakes + 0.4));
      const side = basePan + (i % 2 === 0 ? -0.26 : 0.26);
      // Hollow operculum & buccal water-pocket rattle
      burst(ctx, ts, { freq: 245 + (i % 2) * 55, fEnd: 145, q: 1.45, peak: 0.16 * k * envS, att: 0.003, dur: 0.072, type: 'bandpass', lp: 580, pan: side, space: 0.24 });
      // Wet gill-slit white-water sheet shred
      burst(ctx, ts + 0.004, { freq: 880 + Math.random() * 420, fEnd: 460, q: 1.05, peak: 0.145 * k * envS, att: 0.003, dur: 0.085, type: 'bandpass', lp: 2800, pan: -side * 0.75, space: 0.20 });
    }

    // 3. High-velocity rooster-tail spray curtain & falling droplets
    burst(ctx, t + 0.05, { freq: 2680, fEnd: 1520, q: 0.88, peak: 0.11 * k, att: 0.015, dur: 0.58, type: 'bandpass', lp: 4700, pan: basePan, space: 0.22 });
  },

  /* Pelagic predator exploding on a topwater lure (giant cavity implosion + gill-thrash eruption) */
  blowup(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.15, 1.8, 1);
    const t = ctx.currentTime;
    // 1. Deep engulfing vortex cavity implosion + mass heave
    cavityPop(ctx, t + 0.003, 155, 68, 0.22 * k, 0.058, 0);
    burst(ctx, t, { freq: 136, fEnd: 68, q: 0.94, peak: 0.42 * k, att: 0.005, dur: 0.40, type: 'bandpass', lp: 275, pan: 0, space: 0.30 });
    // 2. Wide stereo churning surface smash & initial gill-shake
    burst(ctx, t + 0.006, { freq: 760, fEnd: 330, q: 0.72, peak: 0.25 * k, att: 0.005, dur: 0.50, type: 'bandpass', lp: 2400, pan: -0.32, space: 0.24 });
    burst(ctx, t + 0.015, { freq: 680, fEnd: 300, q: 0.75, peak: 0.23 * k, att: 0.006, dur: 0.54, type: 'bandpass', lp: 2300, pan: 0.32, space: 0.24 });
    burst(ctx, t + 0.095, { freq: 980, fEnd: 460, q: 1.05, peak: 0.14 * k, att: 0.004, dur: 0.16, type: 'bandpass', lp: 2600, pan: -0.22, space: 0.20 });
    // 3. Falling spray & scattered water beads
    burst(ctx, t + 0.045, { freq: 2550, fEnd: 1480, q: 0.84, peak: 0.135 * k, att: 0.016, dur: 0.78, type: 'bandpass', lp: 4650, pan: 0, space: 0.20 });
    for (let i = 0; i < 5; i++) {
      const td = t + 0.075 + i * (0.045 + Math.random() * 0.035);
      burst(ctx, td, {
        freq: 2100 + Math.random() * 1150,
        fEnd: 1350 + Math.random() * 450,
        q: 1.12,
        peak: 0.050 * k * Math.pow(0.82, i),
        att: 0.004,
        dur: 0.11 + Math.random() * 0.08,
        type: 'bandpass',
        lp: 4550,
        pan: (Math.random() - 0.5) * 0.80
      });
    }
  },

  /* Ocean swell slapping against the boat chine & hull planks with spatial stereo width */
  hullSlap(kRaw = 0.7) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.1, 1.5, 0.7);
    const t = ctx.currentTime;
    const beamSide = (Math.random() < 0.5 ? -1 : 1) * (0.42 + Math.random() * 0.36);
    burst(ctx, t, { freq: 138, fEnd: 82, q: 1.35, peak: 0.14 * k, att: 0.008, dur: 0.24, type: 'bandpass', lp: 280, pan: beamSide * 0.7, space: 0.32 });
    burst(ctx, t + 0.014, { freq: 490, fEnd: 260, q: 1.05, peak: 0.095 * k, att: 0.006, dur: 0.26, type: 'bandpass', lp: 1850, pan: beamSide, space: 0.26 });
    modalPing(ctx, t + 0.008, 124, 0.045 * k, 0.095);
  },

  /* Distant sea gull cry over a bait ball */
  gull(dRaw = 30) {
    const ctx = A(); if (!ctx) return;
    const d = finClamp(dRaw, 0, 120, 30);
    const t = ctx.currentTime, k = clamp(1.4 - d / 60, 0.15, 1);
    const panG = (Math.random() - 0.5) * 1.3;
    for (let i = 0; i < 2 + ((Math.random() * 2) | 0); i++) {
      const t0 = t + i * (0.17 + Math.random() * 0.07);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f0 = 1480 + Math.random() * 280;
      o.frequency.setValueAtTime(f0 * 0.92, t0);
      o.frequency.linearRampToValueAtTime(f0 * 1.16, t0 + 0.045);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t0 + 0.17);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1680; f.Q.value = 2.4;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100 + k * 2800;
      const g = ctx.createGain(); env(g, t0, 0.016, 0.034 * k, 0.16);
      o.connect(f); f.connect(lp); lp.connect(g);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = finClamp(panG, -0.88, 0.88, 0);
        g.connect(p); p.connect(outBus);
      } else {
        g.connect(outBus);
      }
      o.start(t0); o.stop(t0 + 0.23);
    }
  },

  /* Pelagic bait-ball boil (distance-attenuated surge + tuna slashing wake + white-water spray) */
  boil(dRaw = 30) {
    const ctx = A(); if (!ctx) return;
    const d = finClamp(dRaw, 0, 120, 30);
    const t = ctx.currentTime, k = clamp(1.3 - d / 55, 0.1, 1);
    const dur = 0.36 + Math.random() * 0.24;
    const panB = (Math.random() - 0.5) * 0.9;
    // 1. Low water-mass surge
    burst(ctx, t, { freq: 145, fEnd: 88, q: 0.95, peak: 0.14 * k, att: 0.016, dur: dur * 0.9, type: 'bandpass', lp: 280, pan: panB * 0.6, space: 0.22 });
    // 2. Mid wet white-water churn & gill slash
    burst(ctx, t + 0.012, { freq: 520 + k * 380, fEnd: 290 + k * 180, q: 0.78, peak: 0.12 * k, att: 0.018, dur, type: 'bandpass', lp: 1550 + k * 1450, pan: panB, space: 0.18 });
    // 3. Distance-filtered fine droplet scatter tail
    burst(ctx, t + 0.035, { freq: 1950 + k * 1100, fEnd: 1350 + k * 600, q: 0.88, peak: 0.058 * k * k, att: 0.024, dur: dur * 1.15, type: 'bandpass', lp: 2400 + k * 2800, pan: panB });
  },

  /* Nervous live-bait or sinker knock transmitted up the carbon blank */
  knock(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.1, 2, 1);
    const t = ctx.currentTime;
    burst(ctx, t, { freq: 240, fEnd: 135, q: 1.8, peak: 0.075 * k, att: 0.0012, dur: 0.045, type: 'bandpass', lp: 780 });
    modalPing(ctx, t + 0.001, 185, 0.045 * k, 0.055);
  },

  stop() {
    const ctx = A(); if (!ctx) return;
    if (loops.whirr) safeTarget(loops.whirr.g.gain, 0, ctx.currentTime, 0.05, 0);
    if (loops.ratchet) safeTarget(loops.ratchet.g.gain, 0, ctx.currentTime, 0.04, 0);
  }
};
