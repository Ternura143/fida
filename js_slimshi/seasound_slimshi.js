/* Sea-fishing sounds that the shared sound set does not have: a conventional reel's drum
   running free (a soft whirr that rises with the drum's speed), the clutch lever thrown and
   re-engaged (a two-part clack), the clicker ratchet a live bait rig screams with when a fish
   takes, a popper's chug, a pencil's spit, gulls over a boil, and a boil itself. Synthesised
   with Web Audio on the game's own context (audioCtx), so it follows the master volume. */

import { audioCtx, pawl } from './audio_slimshi.js';
import { clamp } from './core_slimshi.js';

let nb = null, outBus = null, lastCtx = null;
function A() {
  const a = audioCtx();
  if (!a || a.ctx.state !== 'running') return null;
  if (a.ctx !== lastCtx) { lastCtx = a.ctx; nb = null; outBus = null; loops.whirr = null; loops.ratchet = null; }
  if (!outBus) { outBus = a.ctx.createGain(); outBus.gain.value = 0.9; outBus.connect(a.master); }
  return a.ctx;
}
function noiseBuf(ctx) {
  if (nb) return nb;
  const len = ctx.sampleRate * 2;
  nb = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = nb.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return nb;
}
// start at a random point, loop the whole buffer (a loopStart part-way in makes a seam)
function noise(ctx) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); s.loop = true; const st = s.start.bind(s), off = Math.random() * s.buffer.duration; s.start = (when = 0) => st(when, off); return s; }
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function burst(ctx, t, { freq = 2000, q = 4, peak = 0.1, dur = 0.03, type = 'bandpass' } = {}) {
  const s = noise(ctx), f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.001, peak, dur);
  s.connect(f); f.connect(g); g.connect(outBus); s.start(t); s.stop(t + dur + 0.05);
}
function tone(ctx, t, { f0 = 600, f1 = 300, peak = 0.08, dur = 0.08, type = 'sine' } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); env(g, t, 0.002, peak, dur);
  o.connect(g); g.connect(outBus); o.start(t); o.stop(t + dur + 0.05);
}

const loops = { whirr: null, ratchet: null };
let ratchetPhase = 0;

export const seaSfx = {
  /* the clutch: thrown, a light metallic snick; engaged, a heavier clack with a spring ring */
  lever(open) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime;
    if (open) {
      burst(ctx, t, { freq: 4200, q: 6, peak: 0.09, dur: 0.02 });
      tone(ctx, t + 0.004, { f0: 2400, f1: 1500, peak: 0.03, dur: 0.05, type: 'triangle' });
    } else {
      burst(ctx, t, { freq: 2600, q: 3, peak: 0.16, dur: 0.025 });
      burst(ctx, t + 0.028, { freq: 1800, q: 4, peak: 0.1, dur: 0.03 });
      tone(ctx, t + 0.01, { f0: 1100, f1: 700, peak: 0.05, dur: 0.12, type: 'triangle' });
    }
  },
  /* a free drum spinning: k 0..1 is how fast; a thumb on the spool (brake 0..1) lowers and
     roughens it */
  whirr(k, brake = 0) {
    const ctx = A(); if (!ctx) return;
    if (!loops.whirr) {
      const s = noise(ctx), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.value = 900;
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 180;
      const og = ctx.createGain(); og.gain.value = 0.25;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f); o.connect(og); og.connect(f); f.connect(g); g.connect(outBus); s.start(); o.start();
      loops.whirr = { f, o, g };
    }
    const L = loops.whirr, t = ctx.currentTime;
    L.f.frequency.setTargetAtTime(500 + k * 1700 - brake * 300, t, 0.05);
    L.o.frequency.setTargetAtTime(90 + k * 260, t, 0.05);
    L.g.gain.setTargetAtTime(k > 0.02 ? (0.018 + k * 0.05) * (1 + brake * 0.4) : 0, t, k > 0.02 ? 0.04 : 0.09);
  },
  /* the clicker: a ratchet that runs while line goes out (rate in m/s) */
  ratchet(rate, dt) {
    const ctx = A(); if (!ctx) return;
    if (rate <= 0.02) return;
    ratchetPhase += dt * clamp(rate, 0, 12) * 22;
    let n = 0;
    // the same pawl as the spinning reel's drag, a touch brighter and spread across the frame
    const r = clamp(rate, 0, 12) * 22;
    while (ratchetPhase > 1 && n < 12) { ratchetPhase -= 1; pawl(0.06, 0.05, 0.01 + n / r); n++; }
  },
  /* a popper's cup throwing water: a deep bloop with a splashy tail */
  chug(k = 1) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime;
    tone(ctx, t, { f0: 320, f1: 110, peak: 0.12 * k, dur: 0.14 });
    burst(ctx, t + 0.01, { freq: 1300, q: 0.9, peak: 0.12 * k, dur: 0.22, type: 'bandpass' });
    burst(ctx, t + 0.05, { freq: 3200, q: 1.2, peak: 0.05 * k, dur: 0.3 });
  },
  /* a pencil darting: a short hiss of spray */
  spit(k = 1) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime;
    burst(ctx, t, { freq: 4200, q: 1.4, peak: 0.06 * k, dur: 0.12 });
    tone(ctx, t, { f0: 520, f1: 260, peak: 0.03 * k, dur: 0.06 });
  },
  /* a big fish exploding on a surface lure */
  blowup(k = 1) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime;
    tone(ctx, t, { f0: 160, f1: 45, peak: 0.3 * k, dur: 0.35 });
    burst(ctx, t, { freq: 900, q: 0.6, peak: 0.35 * k, dur: 0.6, type: 'lowpass' });
    burst(ctx, t + 0.08, { freq: 2600, q: 0.8, peak: 0.16 * k, dur: 0.9 });
  },
  /* a gull: a falling, nasal two-part cry; d = distance, which takes the top off it */
  gull(d = 30) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime, k = clamp(1.4 - d / 60, 0.15, 1);
    for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) {
      const t0 = t + i * (0.16 + Math.random() * 0.06);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f0 = 1500 + Math.random() * 300;
      o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * 1.15, t0 + 0.04); o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t0 + 0.15);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 2.2;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200 + k * 3000;
      const g = ctx.createGain(); env(g, t0, 0.015, 0.035 * k, 0.15);
      o.connect(f); f.connect(lp); lp.connect(g); g.connect(outBus); o.start(t0); o.stop(t0 + 0.22);
    }
  },
  /* far-off white water: fish busting bait */
  boil(d = 30) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime, k = clamp(1.3 - d / 55, 0.1, 1);
    burst(ctx, t, { freq: 700 + k * 900, q: 0.7, peak: 0.12 * k, dur: 0.35 + Math.random() * 0.3, type: 'lowpass' });
  },
  /* the rod tip knocking: a dull tap carried down the blank */
  knock(k = 1) {
    const ctx = A(); if (!ctx) return;
    const t = ctx.currentTime;
    tone(ctx, t, { f0: 260, f1: 120, peak: 0.07 * k, dur: 0.07 });
  },
  stop() {
    const ctx = A(); if (!ctx) return;
    if (loops.whirr) loops.whirr.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }
};
