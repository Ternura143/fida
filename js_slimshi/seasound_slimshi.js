/* Sea-fishing physical sound synthesis on the shared Web Audio context (audioCtx):
   - Free-spool machined aluminum drum whirr + thumb-pad friction (zero synth triangle buzz);
   - Two-stage metallic clutch lever throw & engagement;
   - Crisp heavy sea-reel live-bait clicker ratchet with natural mechanical micro-jitter;
   - 3-layer hydrodynamic water impacts for popper chug, pencil spit, pelagic blowup, and
     distant bait-ball boils (low water-mass surge + mid wet slap + fine spray scatter tail,
     with zero plastic sine-wave pitch sweeps);
   - Full Number.isFinite guards on every AudioParam path. */

import { audioCtx, pawl } from './audio_slimshi.js';
import { clamp } from './core_slimshi.js';

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const finClamp = (v, lo, hi, fb = lo) => clamp(Number.isFinite(v) ? v : fb, lo, hi);

let nb = null, outBus = null, lastCtx = null;
function A() {
  const a = audioCtx();
  if (!a || a.ctx.state !== 'running') return null;
  if (a.ctx !== lastCtx) {
    lastCtx = a.ctx;
    nb = null;
    outBus = null;
    loops.whirr = null;
    loops.ratchet = null;
  }
  if (!outBus) {
    outBus = a.ctx.createGain();
    outBus.gain.value = 0.9;
    outBus.connect(a.master);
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

function burst(ctx, t, { freq = 1800, fEnd = null, q = 1.2, peak = 0.1, att = 0.003, dur = 0.05, type = 'bandpass', lp = 0 } = {}) {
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
  g.connect(outBus);
  s.start(t0);
  s.stop(t0 + att + d0 + 0.05);
}

/* Short damped structural modal ping (used strictly for metal clutch detents & carbon blank taps,
   NEVER for water splashes) */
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
     warm thumb-pad skin friction when braking (zero triangle-oscillator electronic buzz). */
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

  /* Heavy sea-reel live-bait clicker ratchet: crisp brass/steel spring pawl with micro-jitter */
  ratchet(rateRaw, dtRaw) {
    const ctx = A(); if (!ctx) return;
    const rate = finClamp(rateRaw, 0, 14, 0);
    const dt = finClamp(dtRaw, 0, 0.25, 0.016);
    if (rate <= 0.02) return;
    const r = Math.max(1, rate * 24);
    ratchetPhase += dt * r;
    let n = 0;
    while (ratchetPhase > 1 && n < 10) {
      ratchetPhase -= 1;
      const jitter = (n + 0.1 + Math.random() * 0.35) / r;
      pawl(0.058 + Math.random() * 0.016, 0.05 + (Math.random() - 0.5) * 0.08, 0.008 + jitter, 1);
      n++;
    }
    ratchetPhase = Math.min(ratchetPhase, 1);
  },

  /* Popper cup throwing water: low pocket heave + wet mid cup slap + fine spray scatter tail */
  chug(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.1, 1.8, 1);
    const t = ctx.currentTime;
    // 1. Hollow water-cup pocket surge (filtered fluid impulse, zero sine sweep)
    burst(ctx, t, { freq: 155, fEnd: 95, q: 1.25, peak: 0.18 * k, att: 0.004, dur: 0.13, type: 'bandpass', lp: 340 });
    // 2. Wet surface cup slap
    burst(ctx, t + 0.006, { freq: 720, fEnd: 420, q: 0.85, peak: 0.14 * k, att: 0.003, dur: 0.18, type: 'bandpass', lp: 2400 });
    // 3. Forward fine spray scatter tail
    burst(ctx, t + 0.028, { freq: 2950, fEnd: 1850, q: 0.9, peak: 0.055 * k, att: 0.008, dur: 0.26, type: 'bandpass', lp: 5200 });
  },

  /* Walk-the-dog pencil lure darting across surface skin: crisp film slash + fine bead spit */
  spit(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.1, 1.8, 1);
    const t = ctx.currentTime;
    burst(ctx, t, { freq: 620, fEnd: 340, q: 0.95, peak: 0.065 * k, att: 0.003, dur: 0.075, type: 'bandpass', lp: 1800 });
    burst(ctx, t + 0.004, { freq: 3150, fEnd: 2100, q: 1.05, peak: 0.058 * k, att: 0.004, dur: 0.12, type: 'bandpass', lp: 5400 });
  },

  /* Pelagic predator exploding on a topwater lure:
     1) Deep water-cavity mass heave (85-190 Hz)
     2) Heavy wet jaw/flank surface smash (360-1350 Hz)
     3) Raining fine droplet & white-water settle tail (1.8-5.4 kHz) */
  blowup(kRaw = 1) {
    const ctx = A(); if (!ctx) return;
    const k = finClamp(kRaw, 0.15, 1.8, 1);
    const t = ctx.currentTime;
    burst(ctx, t, { freq: 135, fEnd: 78, q: 0.95, peak: 0.38 * k, att: 0.006, dur: 0.36, type: 'bandpass', lp: 280 });
    burst(ctx, t + 0.005, { freq: 680, fEnd: 340, q: 0.72, peak: 0.32 * k, att: 0.005, dur: 0.48, type: 'bandpass', lp: 2400 });
    burst(ctx, t + 0.045, { freq: 2650, fEnd: 1550, q: 0.80, peak: 0.15 * k, att: 0.015, dur: 0.78, type: 'bandpass', lp: 5400 });
  },

  /* Distant sea gull cry over a bait ball */
  gull(dRaw = 30) {
    const ctx = A(); if (!ctx) return;
    const d = finClamp(dRaw, 0, 120, 30);
    const t = ctx.currentTime, k = clamp(1.4 - d / 60, 0.15, 1);
    for (let i = 0; i < 2 + ((Math.random() * 2) | 0); i++) {
      const t0 = t + i * (0.16 + Math.random() * 0.06);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f0 = 1500 + Math.random() * 300;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.linearRampToValueAtTime(f0 * 1.15, t0 + 0.04);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t0 + 0.15);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 2.2;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200 + k * 3000;
      const g = ctx.createGain(); env(g, t0, 0.015, 0.035 * k, 0.15);
      o.connect(f); f.connect(lp); lp.connect(g); g.connect(outBus);
      o.start(t0); o.stop(t0 + 0.22);
    }
  },

  /* Pelagic bait-ball boil (distance-attenuated 3-layer surge + wet slap + white-water spray) */
  boil(dRaw = 30) {
    const ctx = A(); if (!ctx) return;
    const d = finClamp(dRaw, 0, 120, 30);
    const t = ctx.currentTime, k = clamp(1.3 - d / 55, 0.1, 1);
    const dur = 0.34 + Math.random() * 0.24;
    // 1. Low water-mass surge
    burst(ctx, t, { freq: 145, fEnd: 92, q: 0.9, peak: 0.13 * k, att: 0.018, dur: dur * 0.9, type: 'bandpass', lp: 280 });
    // 2. Mid wet white-water churn
    burst(ctx, t + 0.012, { freq: 480 + k * 380, fEnd: 290 + k * 180, q: 0.75, peak: 0.11 * k, att: 0.02, dur, type: 'bandpass', lp: 1500 + k * 1400 });
    // 3. Distance-filtered fine droplet scatter tail
    burst(ctx, t + 0.035, { freq: 1950 + k * 1100, fEnd: 1350 + k * 600, q: 0.85, peak: 0.055 * k * k, att: 0.025, dur: dur * 1.15, type: 'bandpass', lp: 2400 + k * 2800 });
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
  }
};
