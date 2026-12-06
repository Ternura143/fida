/* Sound, all synthesised with Web Audio: no files to load, nothing to license.
   Ambience per spot, plus the physical sounds that answer what the player does.
   - Line cutting water ('cut') uses a 2-layer continuous fluid-dynamics model:
     (1) Low-Q (0.65-1.2) velocity-following broadband pink/velvet boundary-layer whoosh
         gliding smoothly from 240 Hz to 980 Hz (tc = 0.07 s) — full-bodied "呼——呼——"
         with zero bubbling, zero random grain chopping, and zero high-Q resonant warble;
     (2) High-tension fast-sweep silky filament air-shear ("咻——") tailored per line
         material (nylon monofilament, fluorocarbon, 8-carrier PE braid, coated fly line).
   - Drag ratchets, rod-cast air-compression whoosh, and 3-layer water splashes/plops/boils
     are physically synthesised with full Number.isFinite AudioParam guards throughout. */

import { clamp, rand, bus } from './core_slimshi.js';
import { TEXTURES } from './audiotex_slimshi.js';

let ctx = null, master = null, amb = null, sfxBus = null, fightBus = null, duck = null, tensionBus = null, rev = null;
let enabled = true, volume = 0.7;
const loops = {};
let noiseBuf = null;
const tex = {};

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
const finClamp = (v, lo, hi, fb = lo) => clamp(Number.isFinite(v) ? v : fb, lo, hi);
const posGain = (v, floor = 0.0001) => Math.max(floor, Number.isFinite(v) ? v : floor);

function safeTarget(param, val, t, tc = 0.07, fb = 0) {
  if (!param) return;
  param.setTargetAtTime(fin(val, fb), Math.max(0, fin(t, 0)), Math.max(0.005, fin(tc, 0.07)));
}

/* Seamless circular pink + velvet turbulence buffer (zero DC offset, zero loop seam click) */
function noise(seconds = 3) {
  if (noiseBuf) return noiseBuf;
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  noiseBuf = ctx.createBuffer(1, len, sr);
  const d = noiseBuf.getChannelData(0);
  const w = new Float32Array(len);
  for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
  // Circularly wrapped Paul-Kellet pink filter + smooth velvet air-shear micro-impulses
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
      if (pass === 1) d[i] = p * 0.14 + wi * 0.14;
    }
  }
  let mean = 0;
  for (let i = 0; i < len; i++) mean += d[i];
  mean /= len;
  for (let i = 0; i < len; i++) d[i] -= mean;
  return noiseBuf;
}

/* Looping noise source starting at a random phase offset over the full seamless buffer */
function noiseSrc() {
  const s = ctx.createBufferSource();
  s.buffer = noise();
  s.loop = true;
  const start = s.start.bind(s), off = Math.random() * s.buffer.duration;
  s.start = (when = 0) => start(Math.max(0, fin(when, 0)), off);
  return s;
}

/* Generated texture as an AudioBuffer, cached on first request */
function T(name, make = TEXTURES[name]) {
  if (!ctx || !make) return null;
  if (tex[name]) return tex[name];
  const x = make(ctx.sampleRate);
  const b = ctx.createBuffer(1, x.length, ctx.sampleRate);
  b.getChannelData(0).set(x);
  tex[name] = b;
  return b;
}

/* Small early-reflection space for hard-surface impacts */
function room() {
  if (rev || !ctx) return rev;
  const len = Math.floor(ctx.sampleRate * 0.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
  }
  rev = ctx.createConvolver(); rev.buffer = ir;
  const g = ctx.createGain(); g.gain.value = 0.5; rev.connect(g); g.connect(master);
  return rev;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(enabled ? finClamp(volume, 0, 1.5, 0.7) : 0, ctx.currentTime + 0.05);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 35; hp.Q.value = 0.7;
  const hp2 = ctx.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 35; hp2.Q.value = 0.7;
  master.connect(hp); hp.connect(hp2); hp2.connect(comp); comp.connect(ctx.destination);

  amb = ctx.createGain(); amb.gain.value = 0.0; amb.connect(master);
  duck = ctx.createGain(); duck.gain.value = 1; duck.connect(amb);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  fightBus = ctx.createGain(); fightBus.gain.value = 0.9; fightBus.connect(master);
  tensionBus = ctx.createGain(); tensionBus.gain.value = 0; tensionBus.connect(fightBus);
  room();

  const order = [
    'rip', 'ripMono', 'ripFluoro', 'ripFly', 'fizz', 'wash',
    'plopS', 'plopB', 'splashB', 'splashS',
    'pawl', 'pawl1', 'pawl2', 'pawlH', 'pawlH1', 'pawlH2',
    'dragLoop', 'dragLoopH', 'groan', 'reel',
    'boilS', 'boilB', 'creak0', 'creak1', 'creak2',
    'wallow', 'slap_bank', 'slap_deck', 'lineBreak'
  ];
  let w = null;
  try { w = new Worker(new URL('./audiotexworker_slimshi.js', import.meta.url), { type: 'module' }); } catch (_) { w = null; }
  if (w) {
    w.onmessage = (e) => {
      const { name, sr, x } = e.data;
      if (tex[name] || !ctx || sr !== ctx.sampleRate) return;
      const b = ctx.createBuffer(1, x.length, sr); b.getChannelData(0).set(x); tex[name] = b;
    };
    w.onerror = () => { /* fallback on-demand synthesis still works */ };
    for (const n of order) w.postMessage({ name: n, sr: ctx.sampleRate });
  } else {
    let i = 0;
    const warm = () => { while (i < order.length && tex[order[i]]) i++; if (i >= order.length) return; T(order[i++]); setTimeout(warm, 120); };
    setTimeout(warm, 800);
  }
}

export function audioCtx() { return ctx ? { ctx, master } : null; }

let tap = null;
export function audioTap(fn) { tap = fn; }

export function setSound(on, vol = volume) {
  enabled = !!on;
  volume = finClamp(vol, 0, 1.5, 0.7);
  if (master && ctx) safeTarget(master.gain, enabled ? volume : 0, ctx.currentTime, 0.1);
}

/* Play a cached texture AudioBuffer once with full AudioParam guards */
function play(buf, { gain = 0.5, pan = null, bus = null, rate = 1, at = 0, offset = 0, send = 0 } = {}) {
  if (!ctx || !buf) return null;
  const t = ctx.currentTime + Math.max(0, fin(at, 0));
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = finClamp(rate, 0.2, 4, 1);
  const g = ctx.createGain();
  g.gain.value = Math.max(0, fin(gain, 0.5));
  s.connect(g);
  let out = g;
  if (pan != null && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = finClamp(pan, -1, 1, 0);
    g.connect(p);
    out = p;
  }
  out.connect(bus || sfxBus);
  let sg = null;
  const sendVal = fin(send, 0);
  if (sendVal > 0) {
    const r = room();
    if (r) { sg = ctx.createGain(); sg.gain.value = sendVal; out.connect(sg); sg.connect(r); }
  }
  s.onended = () => {
    try { s.disconnect(); g.disconnect(); if (out !== g) out.disconnect(); if (sg) sg.disconnect(); } catch (_) {}
  };
  const safeOff = finClamp(offset, 0, Math.max(0, buf.duration - 0.01), 0);
  s.start(t, safeOff);
  return s;
}

/* ---------- ambience ---------- */

function stopLoops() {
  for (const k of Object.keys(loops)) {
    const l = loops[k];
    try { l.stop(); } catch (_) {}
    delete loops[k];
  }
}

function loopNoise(name, { type = 'bandpass', freq = 600, q = 0.7, gain = 0.1, lfo = 0.2, lfoDepth = 0.5 }) {
  const src = noiseSrc();
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = finClamp(freq, 30, 16000, 600);
  f.Q.value = finClamp(q, 0.1, 12, 0.7);
  const g = ctx.createGain();
  const baseG = Math.max(0, fin(gain, 0.1));
  g.gain.value = baseG;
  const l = ctx.createOscillator();
  l.frequency.value = finClamp(lfo, 0.02, 12, 0.2);
  const lg = ctx.createGain();
  lg.gain.value = baseG * finClamp(lfoDepth, 0, 1, 0.5);
  l.connect(lg); lg.connect(g.gain);
  src.connect(f); f.connect(g); g.connect(duck);
  src.start(); l.start();
  loops[name] = { stop() { src.stop(); l.stop(); }, g, f };
}

function scheduler(name, every, fn) {
  const tick = () => {
    if (!loops[name]) return;
    fn();
    loops[name].timer = setTimeout(tick, Math.max(0.2, fin(every(), 4)) * 1000);
  };
  loops[name] = { stop() { clearTimeout(loops[name] && loops[name].timer); } };
  loops[name].timer = setTimeout(tick, Math.max(0.2, fin(every(), 4)) * 1000);
}

function chirp() {
  const t = ctx.currentTime;
  const n = 2 + ((Math.random() * 4) | 0);
  const base = rand(2600, 4200);
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator(); o.type = 'sine';
    const g = ctx.createGain();
    const p = ctx.createStereoPanner(); p.pan.value = rand(-0.8, 0.8);
    const t0 = t + i * rand(0.09, 0.16);
    o.frequency.setValueAtTime(base * rand(0.9, 1.1), t0);
    o.frequency.exponentialRampToValueAtTime(base * rand(1.2, 1.6), t0 + 0.05);
    o.frequency.exponentialRampToValueAtTime(base * rand(0.8, 1.0), t0 + 0.09);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.11);
    o.connect(g); g.connect(p); p.connect(duck);
    o.start(t0); o.stop(t0 + 0.13);
  }
}

function croak() {
  const t = ctx.currentTime;
  const n = 3 + ((Math.random() * 4) | 0);
  const pan = rand(-0.9, 0.9);
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = rand(140, 190);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 3;
    const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = pan;
    const t0 = t + i * 0.13;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.05, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    o.connect(f); f.connect(g); g.connect(p); p.connect(duck);
    o.start(t0); o.stop(t0 + 0.1);
  }
}

function gull() {
  const t = ctx.currentTime;
  const n = 2 + ((Math.random() * 3) | 0);
  const pan = rand(-0.8, 0.8);
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 2;
    const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = pan;
    const t0 = t + i * 0.32;
    o.frequency.setValueAtTime(1100, t0); o.frequency.exponentialRampToValueAtTime(700, t0 + 0.25);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.03, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
    o.connect(f); f.connect(g); g.connect(p); p.connect(duck);
    o.start(t0); o.stop(t0 + 0.3);
  }
}

function car() {
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
  const g = ctx.createGain(); const p = ctx.createStereoPanner();
  const dir = Math.random() < 0.5 ? -1 : 1;
  p.pan.setValueAtTime(-dir, t); p.pan.linearRampToValueAtTime(dir, t + 3.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 1.6); g.gain.linearRampToValueAtTime(0, t + 3.6);
  f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(900, t + 1.7); f.frequency.linearRampToValueAtTime(300, t + 3.6);
  s.connect(f); f.connect(g); g.connect(p); p.connect(duck);
  s.start(t); s.stop(t + 3.7);
}

function dipper() {
  const t = ctx.currentTime;
  for (let i = 0; i < 2 + ((Math.random() * 3) | 0); i++) {
    const o = ctx.createOscillator(); o.type = 'square';
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 4;
    const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = rand(-0.6, 0.6);
    const t0 = t + i * 0.11;
    o.frequency.setValueAtTime(5400, t0); o.frequency.exponentialRampToValueAtTime(4300, t0 + 0.04);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.02, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.05);
    o.connect(f); f.connect(g); g.connect(p); p.connect(duck);
    o.start(t0); o.stop(t0 + 0.06);
  }
}

function owl() {
  const t = ctx.currentTime;
  const pan = rand(-0.9, 0.9);
  [[0, 0.5], [0.9, 0.18], [1.15, 0.6]].forEach(([d, len]) => {
    const o = ctx.createOscillator(); o.type = 'sine';
    const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = pan;
    const t0 = t + d;
    o.frequency.setValueAtTime(400, t0); o.frequency.linearRampToValueAtTime(440, t0 + len * 0.3); o.frequency.linearRampToValueAtTime(380, t0 + len);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.03, t0 + 0.06); g.gain.linearRampToValueAtTime(0, t0 + len);
    o.connect(g); g.connect(p); p.connect(duck);
    o.start(t0); o.stop(t0 + len + 0.05);
  });
}

function iceBoom() {
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine';
  const g = ctx.createGain(); const p = ctx.createStereoPanner();
  const dir = Math.random() < 0.5 ? -1 : 1;
  p.pan.setValueAtTime(dir * 0.8, t); p.pan.linearRampToValueAtTime(-dir * 0.5, t + 1.6);
  o.frequency.setValueAtTime(1600, t); o.frequency.exponentialRampToValueAtTime(90, t + 1.2);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 1.6);
  const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 120;
  const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.12, t + 0.05); g2.gain.exponentialRampToValueAtTime(0.0005, t + 1.8);
  s.connect(f); f.connect(g2); g2.connect(p);
  o.connect(g); g.connect(p); p.connect(duck);
  o.start(t); o.stop(t + 1.7); s.start(t); s.stop(t + 1.9);
}

function breaker() {
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass';
  const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = rand(-0.5, 0.5);
  f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(3600, t + 1.1); f.frequency.exponentialRampToValueAtTime(480, t + 3.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.055, t + 0.9); g.gain.linearRampToValueAtTime(0.20, t + 1.15); g.gain.exponentialRampToValueAtTime(0.001, t + 3.8);
  s.connect(f); f.connect(g); g.connect(p); p.connect(duck);
  s.start(t); s.stop(t + 3.9);
}

let bucketL = null;
export function setBaitBucket(on, pan = 0.35) {
  if (!ctx) return;
  const pVal = finClamp(pan, -1, 1, 0.35);
  if (on && !bucketL) {
    const src = ctx.createBufferSource(); src.buffer = T('aerator'); src.loop = true;
    const p = ctx.createStereoPanner(); p.pan.value = pVal;
    const g = ctx.createGain(); g.gain.value = 0; safeTarget(g.gain, 0.01, ctx.currentTime, 0.4);
    src.connect(g); g.connect(p); p.connect(duck); src.start();
    let timer = 0;
    const turn = () => { sfx.bucketSplash(0.4, pVal); timer = setTimeout(turn, rand(7, 18) * 1000); };
    timer = setTimeout(turn, rand(4, 10) * 1000);
    bucketL = {
      src, g, p,
      stop() { clearTimeout(timer); safeTarget(g.gain, 0, ctx.currentTime, 0.2); src.stop(ctx.currentTime + 1.2); }
    };
  } else if (!on && bucketL) {
    bucketL.stop(); bucketL = null;
  } else if (on && bucketL) {
    safeTarget(bucketL.p.pan, pVal, ctx.currentTime, 0.2);
  }
}

export function setAmbience(kind, { night = 0, rain = 0 } = {}) {
  if (!ctx) return;
  const nightK = finClamp(night, 0, 1, 0);
  const rainK = finClamp(rain, 0, 1.5, 0);
  stopLoops();
  amb.gain.cancelScheduledValues(ctx.currentTime);
  amb.gain.setValueAtTime(0, ctx.currentTime);
  amb.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 2.5);
  duck.gain.cancelScheduledValues(ctx.currentTime);
  safeTarget(duck.gain, 1, ctx.currentTime, 0.3);
  if (kind === 'sea') {
    loopNoise('swell', { type: 'lowpass', freq: 500, q: 0.5, gain: 0.20, lfo: 0.11, lfoDepth: 0.75 });
    loopNoise('hiss', { type: 'highpass', freq: 2400, q: 0.35, gain: 0.022, lfo: 0.13, lfoDepth: 0.85 });
    loopNoise('hull', { type: 'bandpass', freq: 220, q: 1.2, gain: 0.055, lfo: 0.38, lfoDepth: 0.8 });
    scheduler('gulls', () => rand(5, 14), gull);
  } else if (kind === 'stream') {
    loopNoise('rush', { type: 'bandpass', freq: 900, q: 0.4, gain: 0.068, lfo: 0.22, lfoDepth: 0.32 });
    loopNoise('roar', { type: 'lowpass', freq: 260, q: 0.45, gain: 0.085, lfo: 0.09, lfoDepth: 0.28 });
    loopNoise('riffle', { type: 'bandpass', freq: 1850, q: 0.9, gain: 0.018, lfo: 0.48, lfoDepth: 0.45 });
    if (nightK > 0.5) scheduler('owl', () => rand(9, 20), owl);
    else scheduler('birds', () => rand(3, 9), Math.random() < 0.5 ? chirp : dipper);
  } else if (kind === 'ice') {
    loopNoise('wind', { type: 'bandpass', freq: 520, q: 0.6, gain: 0.068, lfo: 0.06, lfoDepth: 0.85 });
    loopNoise('gust', { type: 'highpass', freq: 2200, q: 0.35, gain: 0.012, lfo: 0.17, lfoDepth: 0.9 });
    scheduler('boom', () => rand(14, 40), iceBoom);
    if (nightK > 0.5) scheduler('owl', () => rand(10, 24), owl);
  } else if (kind === 'coast') {
    loopNoise('swell', { type: 'lowpass', freq: 420, q: 0.5, gain: 0.19, lfo: 0.09, lfoDepth: 0.8 });
    loopNoise('hiss', { type: 'highpass', freq: 2000, q: 0.35, gain: 0.036, lfo: 0.09, lfoDepth: 0.9 });
    scheduler('break', () => rand(5, 9), breaker);
    scheduler('gulls', () => rand(5, 14), gull);
  } else {
    loopNoise('lap', { type: 'bandpass', freq: 640, q: 0.85, gain: 0.042, lfo: 0.5, lfoDepth: 0.78 });
    loopNoise('wind', { type: 'lowpass', freq: 380, q: 0.45, gain: 0.048, lfo: 0.07, lfoDepth: 0.68 });
    if (kind === 'ditch') {
      loopNoise('traffic', { type: 'lowpass', freq: 160, q: 0.5, gain: 0.095, lfo: 0.05, lfoDepth: 0.3 });
      scheduler('cars', () => rand(5, 12), car);
    }
    if (nightK > 0.5) {
      scheduler('frogs', () => rand(1.5, 4), croak);
      const o = ctx.createOscillator(); o.frequency.value = 4700;
      const am = ctx.createOscillator(); am.frequency.value = 38;
      const ag = ctx.createGain(); ag.gain.value = 0.0055;
      const g = ctx.createGain(); g.gain.value = 0.0055;
      am.connect(ag); ag.connect(g.gain); o.connect(g); g.connect(duck);
      o.start(); am.start();
      loops.insects = { stop() { o.stop(); am.stop(); } };
    } else {
      scheduler('birds', () => rand(2, 7), chirp);
    }
  }
  if (rainK > 0) loopNoise('rain', { type: 'highpass', freq: 1500, q: 0.25, gain: 0.075 * rainK, lfo: 0.3, lfoDepth: 0.15 });
}

/* ---------- one-shot sounds ---------- */

function env(g, t, a, peak, d) {
  const t0 = Math.max(0, fin(t, 0));
  const att = Math.max(0.001, fin(a, 0.01));
  const dec = Math.max(0.005, fin(d, 0.05));
  const pk = posGain(peak, 0.0002);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(pk, t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + att + dec);
}

const splashBuf = (size) => T(fin(size, 0.5) > 0.45 ? 'splashB' : 'splashS');
const plopBuf = (size) => T(fin(size, 0.3) > 0.36 ? 'plopB' : 'plopS');

export const sfx = {
  /* thunder: a crack for a near strike, then a long low roll */
  thunder(near = 0.5) {
    if (!ctx) return;
    const nr = finClamp(near, 0, 1, 0.5);
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(300 + nr * 2500, t); f.frequency.exponentialRampToValueAtTime(90, t + 3.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25 + nr * 0.5, t + 0.04 + (1 - nr) * 0.4);
    g.gain.setValueAtTime(0.25 + nr * 0.4, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5 + (1 - nr) * 2);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 2.2; const lg = ctx.createGain(); lg.gain.value = 0.12;
    lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 7); lfo.start(t); lfo.stop(t + 7);
  },
  /* the auger biting ice: a short gritty scrape */
  crunch(k = 1) {
    if (!ctx) return;
    const kv = finClamp(k, 0.05, 2, 1);
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(900, 1800); f.Q.value = 1.4;
    const g = ctx.createGain(); env(g, t, 0.005, 0.09 * kv, 0.07);
    const p = ctx.createStereoPanner(); p.pan.value = rand(-0.2, 0.2);
    s.connect(f); f.connect(g); g.connect(p); p.connect(sfxBus); s.start(t); s.stop(t + 0.12);
  },
  /* breaking through ice: hollow low surge + water rushing up the bore */
  gurgle() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(140, t);
    f.frequency.exponentialRampToValueAtTime(340, t + 0.18);
    f.frequency.exponentialRampToValueAtTime(160, t + 0.52);
    const g = ctx.createGain(); env(g, t, 0.015, 0.34, 0.52);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(t); s.stop(t + 0.62);
    play(T('plopB'), { gain: 0.24, rate: 0.85, at: 0.08 });
  },
  /* the tip-up flag springing up: a metallic spring twang */
  boing() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.08);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 18; const lg = ctx.createGain(); lg.gain.value = 60;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain(); env(g, t, 0.005, 0.22, 0.6);
    o.connect(g); g.connect(sfxBus); o.start(t); lfo.start(t); o.stop(t + 0.7); lfo.stop(t + 0.7);
  },
  /* Carbon blank compressing air on the cast or strike ("呼——！"):
     Layer 1: Solid low-mid blank & forearm air-compression core (155 -> 490..780 -> 175 Hz, Q = 0.82)
     Layer 2: Fast rod-tip whip shear peaking just behind the blank load (480 -> 1250..1920 -> 390 Hz, Q = 1.0) */
  whoosh(power = 1) {
    if (!ctx) return;
    const p = finClamp(power, 0.05, 1.8, 0.7);
    const t = ctx.currentTime;
    const dur = 0.28 + Math.min(1.2, p) * 0.20;
    const apex = 0.065 + Math.min(1.2, p) * 0.05;

    // Layer 1: Low-mid carbon blank air-compression body ("呼——！")
    const sBody = noiseSrc();
    const fBody = ctx.createBiquadFilter(); fBody.type = 'bandpass'; fBody.Q.value = 0.82;
    fBody.frequency.setValueAtTime(155, t);
    fBody.frequency.exponentialRampToValueAtTime(460 + p * 270, t + apex);
    fBody.frequency.exponentialRampToValueAtTime(175, t + dur);
    const gBody = ctx.createGain();
    env(gBody, t, apex * 0.85, 0.16 + p * 0.24, dur - apex * 0.65);
    sBody.connect(fBody); fBody.connect(gBody); gBody.connect(sfxBus);
    sBody.start(t); sBody.stop(t + dur + 0.06);

    // Layer 2: Crisp tip-section aerodynamic cut
    const sTip = noiseSrc();
    const fTip = ctx.createBiquadFilter(); fTip.type = 'bandpass'; fTip.Q.value = 1.02;
    const tTip = t + 0.015;
    fTip.frequency.setValueAtTime(480, tTip);
    fTip.frequency.exponentialRampToValueAtTime(1180 + p * 680, tTip + apex * 0.9);
    fTip.frequency.exponentialRampToValueAtTime(380, tTip + dur * 0.88);
    const lpTip = ctx.createBiquadFilter(); lpTip.type = 'lowpass'; lpTip.frequency.value = 3400;
    const gTip = ctx.createGain();
    env(gTip, tTip, apex * 0.7, 0.04 + p * 0.085, dur * 0.82);
    sTip.connect(fTip); fTip.connect(lpTip); lpTip.connect(gTip); gTip.connect(sfxBus);
    sTip.start(tTip); sTip.stop(tTip + dur + 0.05);
  },
  /* Bait, sinker, float or lure entering the water (3-layer physical plop, zero sine sweep) */
  plop(size = 0.3) {
    const k = finClamp(size, 0.04, 1.2, 0.3);
    play(plopBuf(k), {
      gain: 0.14 + Math.min(1, k) * 0.28,
      rate: finClamp(1.22 - Math.min(1, k) * 0.28 + rand(-0.04, 0.04), 0.72, 1.45, 1),
      pan: rand(-0.1, 0.1)
    });
  },
  /* Fish jump, surface break, or net splash (low surge + mid wet slap + fine droplet tail) */
  splash(size = 1) {
    const k = finClamp(size, 0.08, 1.6, 0.8);
    play(splashBuf(k), {
      gain: 0.18 + k * 0.28,
      rate: finClamp(1.18 - k * 0.22 + rand(-0.04, 0.04), 0.68, 1.35, 1),
      pan: rand(-0.15, 0.15)
    });
  },
  /* Fish slapping down on deck planks, bank, ice, or rock */
  deckSlap(size = 0.6, surface = 'deck') {
    const k = finClamp(size, 0, 1.5, 0.6);
    const sf = TEXTURES['slap_' + surface] ? surface : 'bank';
    play(T('slap_' + sf), { gain: 0.26 + k * 0.36, rate: 1.1 - k * 0.2, send: surface === 'deck' ? 0.25 : 0, pan: rand(-0.2, 0.2) });
  },
  /* Fish turning over in the bait bucket */
  bucketSplash(k = 0.5, pan = 0.35) {
    const kv = finClamp(k, 0, 1, 0.5);
    play(T('bucket'), { gain: 0.1 + kv * 0.26, rate: rand(0.95, 1.1), pan: finClamp(pan, -1, 1, 0.35) });
  },
  rodDragged() { play(T('rodDragged'), { gain: 0.45, pan: 0.2, send: 0.15 }); },
  rodSnap() { play(T('rodCrack'), { gain: 0.55, pan: 0.05, send: 0.35 }); },
  lineSnap() { play(T('lineBreak'), { gain: 0.45, pan: 0.05, send: 0.2 }); },
  snap() { sfx.lineSnap(); },
  tick() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 1900;
    const g = ctx.createGain(); env(g, t, 0.002, 0.05, 0.04);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.06);
  },
  click() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(560, t + 0.05);
    const g = ctx.createGain(); env(g, t, 0.003, 0.06, 0.06);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.08);
  },
  chime() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((fq, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fq;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = fq * 2.01;
      const g = ctx.createGain(); env(g, t + i * 0.09, 0.005, 0.09, 1.4);
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(sfxBus);
      o.start(t + i * 0.09); o2.start(t + i * 0.09); o.stop(t + i * 0.09 + 1.6); o2.stop(t + i * 0.09 + 1.6);
    });
  },
  thud() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.18);
    const g = ctx.createGain(); env(g, t, 0.002, 0.5, 0.2);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.25);
  },
  coin() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [1318, 1760].forEach((fq, i) => {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fq;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3000;
      const g = ctx.createGain(); env(g, t + i * 0.07, 0.002, 0.05, 0.25);
      o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.3);
    });
  },
  wrong() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.25);
    const g = ctx.createGain(); env(g, t, 0.005, 0.12, 0.25);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.3);
  },
  boom() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(2000, t); f.frequency.exponentialRampToValueAtTime(90, t + 2.2);
    const g = ctx.createGain(); env(g, t, 0.005, 1.0, 2.4);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 2.6);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.2);
    const g2 = ctx.createGain(); env(g2, t, 0.003, 0.9, 1.3);
    o.connect(g2); g2.connect(sfxBus); o.start(t); o.stop(t + 1.4);
    setTimeout(() => sfx.splash(1.6), 350);
  },
  /* Legacy per-slice caller hook: sets a gentle sustained floor without injecting periodic
     4 Hz sawtooth bumps (which previously caused "blub-blub" amplitude/pitch pumping). */
  lineSlice(level = 0.5) {
    const lv = finClamp(level, 0, 1, 0);
    if (!ctx || lv < 0.05) return;
    line.sliceFloor = Math.max(line.sliceFloor || 0, lv * 0.35);
    line.sliceHold = 0.32;
  },
  /* Fish porpoising at the surface: wet rounded flank roll */
  porpoise(size = 0.5) {
    const k = finClamp(size, 0.1, 1.4, 0.5);
    play(splashBuf(0.8), { gain: 0.16 + k * 0.22, rate: 0.88, pan: rand(-0.3, 0.3) });
  }
};

/* ---------- continuous sounds: reel, drag, line, rod, heart ----------
   Each channel is a small persistent WebAudio graph faded smoothly via setTargetAtTime. */

const cont = { reel: 0, gear: 3, drag: 0, creak: 0, cut: 0, sing: 0, heart: 0 };
const line = { pan: 0, v: 0, d: 0.25, sliceFloor: 0, sliceHold: 0 };
const fight = { on: false, paid: 0, tension: 0, lineKg: 1, near: 0, t: 0, behaviour: null, kg: 0 };
const rig = { reel: 'spin', size: 1, line: 'braid' };
let vBad = 0, paidPrev = 0, payRate = 0, vSmooth = 0, panSmooth = 0, excite = 0, creakT = 0, duckCur = 1, heartPhase = 0;
const nodes = {};

export function setLineState(pan, v, d) {
  if (tap) tap('line', [pan, v, d]);
  line.pan = finClamp(pan, -1, 1, 0);
  line.v = Math.max(0, fin(v, 0));
  if (d && Number.isFinite(d) && d > 0) line.d = clamp(d, 0.06, 2.0);
}

export function setRig(reel, size = 1, lineKind = 'braid') {
  rig.reel = RIGS[reel] ? reel : 'spin';
  rig.size = finClamp(size, 0.4, 4, 1);
  rig.line = LINEKIND[lineKind] ? lineKind : 'braid';
}

export function setFightState(st) {
  if (!st) { fight.on = false; return; }
  fight.on = true;
  Object.assign(fight, st);
  fight.paid = Math.max(0, fin(fight.paid, 0));
  fight.tension = Math.max(0, fin(fight.tension, 0));
  fight.lineKg = Math.max(0.1, fin(fight.lineKg, 1));
  fight.near = finClamp(fight.near, 0, 1, 0);
  fight.t = Math.max(0, fin(fight.t, 0));
  fight.kg = Math.max(0, fin(fight.kg, 0));
}

export function setContinuous(o = {}) {
  if (tap) tap('cont', o);
  cont.reel = Math.max(0, fin(o.reel, 0));
  cont.drag = Math.max(0, fin(o.drag, 0));
  cont.creak = Math.max(0, fin(o.creak, 0));
  cont.cut = Math.max(0, fin(o.cut, 0));
  cont.sing = o.sing != null ? Math.max(0, fin(o.sing, cont.creak)) : cont.creak;
  cont.heart = finClamp(o.heart, 0, 1.5, 0);
  if (o.gear && Number.isFinite(o.gear)) cont.gear = clamp(Math.round(o.gear), 1, 5);
}

function fadeNode(name, gainNode, target, tc = 0.05) {
  if (!ctx || !gainNode) return;
  safeTarget(gainNode.gain, Math.max(0, fin(target, 0)), ctx.currentTime, tc);
}

function ensure(name, build) {
  if (!nodes[name]) nodes[name] = build();
  return nodes[name];
}

export function fightMix() { return { pay: payRate, excite, duck: duckCur }; }

/* Crisp discrete metallic drag pawl click (spinning spool bell vs heavy conventional brass clicker) */
export function pawl(gain = 0.06, pan = 0, at = 0, heavy = 0) {
  if (!ctx) return;
  const n = (Math.random() * 3) | 0;
  play(T((heavy ? 'pawlH' : 'pawl') + (n ? n : '')), {
    gain: finClamp(gain, 0, 0.8, 0.06),
    bus: fightBus,
    rate: rand(0.95, 1.06),
    pan: finClamp(pan, -1, 1, 0),
    at: Math.max(0, fin(at, 0))
  });
}

export function updateAudio(dtRaw) {
  const dt = finClamp(dtRaw, 0, 0.25, 0.016);
  if (tap) tap('upd', dt);
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  /* Line payout speed (m/s) smoothed cleanly across frames */
  if (fight.on) {
    const dp = fight.paid - paidPrev; paidPrev = fight.paid;
    payRate = payRate + (clamp(dp / Math.max(dt, 1e-3), 0, 16) - payRate) * Math.min(1, dt * 7);
  } else {
    paidPrev = fight.paid;
    payRate = payRate * Math.max(0, 1 - dt * 3);
  }

  /* ---- Reel retrieve gear mesh ---- */
  const gearIdx = clamp((cont.gear || 3) - 1, 0, 4);
  const gearMul = [0.45, 0.7, 1, 1.35, 1.75][gearIdx];
  const reelRate = cont.reel * gearMul;
  if (reelRate > 0.03) {
    const r = ensure('reel', () => {
      const src = ctx.createBufferSource(); src.buffer = T('reel'); src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 300; f.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(fightBus); src.start();
      return { src, f, g };
    });
    safeTarget(r.src.playbackRate, clamp(0.55 + reelRate * 0.9, 0.5, 2.1), now, 0.06, 1);
    safeTarget(r.g.gain, 0.035 * Math.min(1.2, reelRate), now, reelRate > 0.06 ? 0.07 : 0.14);
  } else if (nodes.reel) {
    safeTarget(nodes.reel.g.gain, 0, now, 0.1);
  }

  /* ---- Drag ratchet + spool bell resonance + carbon washer stack ----
     Discrete crisp spring-pawl clicks at low speed crossfade into jittered metallic spool-ratchet
     loops at high speed (zero electronic buzzsaw pitch fusion). */
  const geom = RIGS[rig.reel] || RIGS.spin;
  const empty = clamp((fight.paid || 0) / 45, 0, 1);
  const perM = geom.perM / Math.max(0.6, rig.size) * (1 + 0.16 * empty);
  const toothRate = geom.teeth ? Math.max(payRate * perM, (cont.drag || 0) * perM * 1.2) : 0;
  const slip = Math.max(payRate, (cont.drag || 0) * 1.2);
  const single = clamp((28 - toothRate) / 12, 0, 1);
  const loopK = clamp((toothRate - 16) / 16, 0, 1);

  if (toothRate > 0.8 && single > 0) {
    dragAcc += dt * toothRate;
    let k = 0;
    while (dragAcc > 1 && k < 4) {
      dragAcc -= 1;
      const jitterAt = 0.008 + (k + rand(0.05, 0.35)) / Math.max(1, toothRate);
      pawl(geom.gain * single * rand(0.88, 1.12), rand(-0.1, 0.1), jitterAt, geom.heavy);
      k++;
    }
    dragAcc = Math.min(dragAcc, 1);
  } else {
    dragAcc = Math.max(0, dragAcc - dt);
  }

  if (loopK > 0 || nodes.drag) {
    const dr = ensure('drag', () => {
      const mk = (buf, heavyMode) => {
        const src = ctx.createBufferSource(); src.buffer = T(buf); src.loop = true;
        // Subtle anodized spool-skirt / brass-housing metallic resonance
        const bell = ctx.createBiquadFilter();
        bell.type = 'peaking';
        bell.frequency.value = heavyMode ? 1320 : 3050;
        bell.Q.value = 1.15;
        bell.gain.value = 2.2;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9200; lp.Q.value = 0.55;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(bell); bell.connect(lp); lp.connect(g); g.connect(fightBus); src.start();
        return { src, bell, lp, g };
      };
      return { loops: { 0: mk('dragLoop', 0), 1: mk('dragLoopH', 1) }, k: 0 };
    });
    for (const h of [0, 1]) {
      const L2 = dr.loops[h], on = h === geom.heavy;
      const baseRate = h ? 54 : 88;
      safeTarget(L2.src.playbackRate, clamp(toothRate / baseRate, 0.42, 1.75), now, 0.07, 1);
      safeTarget(L2.lp.frequency, 9200 - 2000 * clamp(runT / 8, 0, 1), now, 1.2, 8000);
      safeTarget(L2.g.gain, on ? geom.gain * 1.45 * loopK : 0, now, loopK > dr.k ? 0.045 : 0.11);
    }
    dr.k = loopK;
  }

  /* Smooth ceramic-guide filament glide while line pays out under load (no square-wave AM!) */
  if (slip > 0.05 || nodes.rasp) {
    const rs = ensure('rasp', () => {
      const src = ctx.createBufferSource(); src.buffer = T('fizz'); src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.95; bp.frequency.value = 2200;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4600; lp.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(fightBus);
      src.start();
      return { src, bp, lp, g };
    });
    const k = clamp(slip / 3.0, 0, 1);
    const rough = rig.line === 'braid' ? 0.068 : rig.line === 'fluoro' ? 0.032 : rig.line === 'fly' ? 0.018 : 0.024;
    const baseF = rig.line === 'braid' ? 1950 : rig.line === 'fluoro' ? 1480 : 1150;
    safeTarget(rs.bp.frequency, baseF + k * 1550, now, 0.09, 1800);
    safeTarget(rs.g.gain, slip > 0.05 ? rough * clamp(slip / 0.65, 0, 1.15) : 0, now, slip > 0.05 ? 0.06 : 0.18);
  }

  /* Carbon/felt drag washer stack smooth mechanical resistance under load */
  if (slip > 0.02 || nodes.groan) {
    const gr = ensure('groan', () => {
      const src = ctx.createBufferSource(); src.buffer = T('groan'); src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 900; bp.Q.value = 0.65;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(fightBus); src.start();
      return { src, bp, g };
    });
    const k = clamp(slip / 1.6, 0, 1);
    safeTarget(gr.src.playbackRate, 0.72 + k * 0.85, now, 0.12, 1);
    safeTarget(gr.bp.frequency, 580 + k * 2300, now, 0.14, 900);
    safeTarget(gr.g.gain, slip > 0.02 ? geom.groan * (0.3 + 0.7 * k) : 0, now, slip > 0.02 ? 0.08 : 0.24);
  }
  runT = slip > 0.25 ? runT + dt : Math.max(0, runT - dt * 0.5);

  /* ---- Two-Layer Continuous Fluid-Dynamics Line Cutting Water ("呼——呼—— / 咻——") ----
     Layer 1 (Broadband Hydrodynamic Whoosh):
       Continuous pink/velvet turbulence at unit pitch (zero formant warble) routed through a
       smooth low-Q (0.65 ~ 1.2) velocity- & tension-tracking bandpass filter gliding seamlessly
       from 240 Hz to 980 Hz (setTargetAtTime tc = 0.07 s), paired with a warm low-mid water-body
       foundation so a taut main line or rod tip slicing water sounds full and airy ("呼——呼——").
     Layer 2 (High-Tension Taut-Line Silk Shear):
       Engages smoothly ONLY during high-tension fast lateral sweeps, layering a soft, non-harsh
       airflow/filament friction sheen tailored to monofilament (warm/steady), fluorocarbon
       (crisp/dense), 8-strand PE braid (silky micro-weave), and coated fly line (mellow/round). */
  if (line.sliceHold > 0) {
    line.sliceHold = Math.max(0, line.sliceHold - dt);
  } else {
    line.sliceFloor = (line.sliceFloor || 0) * Math.max(0, 1 - dt * 4.5);
  }

  if (nodes.cut || cont.cut > 0.015 || (line.v > 0.08 && line.v < 16) || line.sliceFloor > 0.02) {
    const cut = ensure('cut', () => {
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      pan.connect(fightBus);
      const outG = ctx.createGain(); outG.gain.value = 0; outG.connect(pan);

      // Layer 1A: Material-matched pink/velvet shear beds summed into smooth velocity-tracking bandpass
      const mixBed = ctx.createGain(); mixBed.gain.value = 1;
      const beds = {};
      for (const k of Object.keys(LINEKIND)) {
        const L0 = LINEKIND[k];
        const src = ctx.createBufferSource(); src.buffer = T(L0.tex); src.loop = true;
        const gg = ctx.createGain(); gg.gain.value = 0;
        src.connect(gg); gg.connect(mixBed); src.start();
        beds[k] = { src, g: gg };
      }
      // Primary low-Q (0.65-1.2) velocity-following whoosh bandpass (240 Hz -> 980 Hz)
      const whooshBP = ctx.createBiquadFilter();
      whooshBP.type = 'bandpass';
      whooshBP.frequency.value = 280;
      whooshBP.Q.value = 0.78;
      const whooshG = ctx.createGain(); whooshG.gain.value = 0;
      mixBed.connect(whooshBP); whooshBP.connect(whooshG); whooshG.connect(outG);

      // Layer 1B: Companion broadband low-mid water-cleavage body (115-680 Hz, Q = 0.68) for natural weight
      const bodySrc = ctx.createBufferSource(); bodySrc.buffer = T('wash'); bodySrc.loop = true;
      const bodyHP = ctx.createBiquadFilter(); bodyHP.type = 'highpass'; bodyHP.frequency.value = 115; bodyHP.Q.value = 0.65;
      const bodyLP = ctx.createBiquadFilter(); bodyLP.type = 'lowpass'; bodyLP.frequency.value = 460; bodyLP.Q.value = 0.68;
      const bodyG = ctx.createGain(); bodyG.gain.value = 0;
      bodySrc.connect(bodyHP); bodyHP.connect(bodyLP); bodyLP.connect(bodyG); bodyG.connect(outG);
      bodySrc.start();

      // Layer 2: Taut-line high-tension silky airflow friction ("咻——")
      const silkSrc = ctx.createBufferSource(); silkSrc.buffer = T('fizz'); silkSrc.loop = true;
      const silkBP = ctx.createBiquadFilter(); silkBP.type = 'bandpass'; silkBP.frequency.value = 1650; silkBP.Q.value = 0.88;
      const silkLP = ctx.createBiquadFilter(); silkLP.type = 'lowpass'; silkLP.frequency.value = 4400; silkLP.Q.value = 0.55;
      const silkG = ctx.createGain(); silkG.gain.value = 0;
      silkSrc.connect(silkBP); silkBP.connect(silkLP); silkLP.connect(silkG); silkG.connect(outG);
      silkSrc.start(0, 0.9);

      return { pan, outG, beds, whooshBP, whooshG, bodyLP, bodyG, silkBP, silkLP, silkG };
    });

    const vRaw = line.v || 0;
    if (vRaw >= 0 && vRaw < 15) {
      // Asymmetric smooth envelope follower: responsive rise, silky release so noisy catenary hops never warble
      const alpha = vRaw > vSmooth ? Math.min(1, dt * 11) : Math.min(1, dt * 6.5);
      vSmooth = vSmooth + (vRaw - vSmooth) * alpha;
      vBad = 0;
    } else if ((vBad += dt) > 0.08) {
      vSmooth = Math.max(0, vSmooth - dt * 3.2);
      vBad = 0.08;
    }

    panSmooth = panSmooth + (clamp(line.pan || 0, -0.88, 0.88) - panSmooth) * Math.min(1, dt * 7);

    // Combine physical film-cutting speed with explicit retrieve/drop cut signal and floor
    const vFromCont = cont.cut > 0.015 ? 0.42 + cont.cut * 3.1 : 0;
    const vFromSlice = line.sliceFloor > 0.02 ? 0.35 + line.sliceFloor * 1.6 : 0;
    const v = Math.max(vSmooth, vFromCont, vFromSlice);

    // Normalized tension (0..1): taut lines cleave water crisply and unlock the high silk layer
    const rawTens = fight.on ? fight.tension / Math.max(0.15, fight.lineKg) : Math.max(cont.sing, cont.creak, cont.cut * 0.65);
    const tensK = clamp(rawTens, 0, 1);

    // Effective material: distinguish mono (nylon) vs fluoro (stiffer leader/finesse) vs PE braid vs fly
    let matKey = LINEKIND[rig.line] ? rig.line : 'braid';
    if (matKey === 'mono' && line.d >= 0.22 && tensK > 0.45) matKey = 'fluoro';
    const LK = LINEKIND[matKey];

    // Normalized speed factor 0..1 across realistic 0.08..3.8 m/s cutting speeds
    const s = clamp((v - 0.08) / 3.4, 0, 1);
    const diamFactor = clamp(0.22 / Math.max(0.1, line.d || 0.22), 0.78, 1.18);

    // Layer 1 center frequency glides smoothly from 240 Hz -> 980 Hz with tc = 0.07 s
    const drive = clamp(Math.pow(s, 0.82) * 0.80 + tensK * 0.20, 0, 1);
    const fWhoosh = clamp((LK.fMin + (LK.fMax - LK.fMin) * drive) * (0.92 + 0.08 * diamFactor), 240, 980);
    const qWhoosh = clamp(LK.qMin + (LK.qMax - LK.qMin) * (0.45 * s + 0.55 * tensK), 0.65, 1.2);

    safeTarget(cut.whooshBP.frequency, fWhoosh, now, 0.07, 320);
    safeTarget(cut.whooshBP.Q, qWhoosh, now, 0.07, 0.8);

    // Crossfade active material bed cleanly (unit playbackRate = zero formant warble!)
    for (const k of Object.keys(cut.beds)) {
      safeTarget(cut.beds[k].g.gain, k === matKey ? 1 : 0, now, k === matKey ? 0.09 : 0.22);
    }

    const whooshLevel = Math.pow(s, 1.22) * (0.72 + 0.28 * tensK) * (1 + 0.35 * clamp((v - 2.6) / 3.5, 0, 1));
    safeTarget(cut.whooshG.gain, LK.whoosh * whooshLevel, now, 0.07);

    // Companion low-mid water-sheet fullness ("竹梢/主线破水浑厚底色")
    safeTarget(cut.bodyLP.frequency, 320 + s * 460, now, 0.07, 420);
    safeTarget(cut.bodyG.gain, LK.body * Math.pow(s, 1.15), now, 0.07);

    // Layer 2: High-tension fast lateral cutting silk airflow sheen ("咻——")
    // Strictly gated to fast cutting + tension, low Q (0.70-1.02), soft lowpass ceiling
    const fastCut = clamp((v - LK.silkV) / 2.5, 0, 1);
    const silkGate = fastCut * fastCut * (0.22 + 0.78 * tensK);
    const silkFreq = clamp((LK.silkF[0] + (LK.silkF[1] - LK.silkF[0]) * clamp(s * 0.75 + tensK * 0.25, 0, 1)) * diamFactor, 820, 3600);
    safeTarget(cut.silkBP.frequency, silkFreq, now, 0.07, 1650);
    safeTarget(cut.silkBP.Q, LK.silkQ, now, 0.09, 0.88);
    safeTarget(cut.silkLP.frequency, LK.silkLP, now, 0.09, 4200);
    safeTarget(cut.silkG.gain, LK.silk * silkGate, now, 0.07);

    if (cut.pan.pan) safeTarget(cut.pan.pan, panSmooth, now, 0.08);
    const open = s > 0.01 || cont.cut > 0.02;
    safeTarget(cut.outG.gain, open ? 1.55 : 0, now, open ? 0.07 : 0.24);

    // Smooth rod-sweep surge ("呼——！"): broad low-Q whoosh accent on major acceleration only,
    // long cooldown so frame jitter can NEVER chatter or bubble
    const acc = (vSmooth - vPrev) / Math.max(dt, 1e-3);
    vPrev = vSmooth;
    cutT = Math.max(0, cutT - dt);
    if (acc > 5.2 && cutT <= 0 && s > 0.32) {
      cutT = 0.65;
      const k = clamp((acc - 5.2) / 10, 0.15, 1);
      const src = noiseSrc();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.78;
      bp.frequency.setValueAtTime(260, now);
      bp.frequency.exponentialRampToValueAtTime(580 + k * 340, now + 0.08);
      bp.frequency.exponentialRampToValueAtTime(280, now + 0.30);
      const g = ctx.createGain();
      env(g, now, 0.038, 0.045 + k * 0.075, 0.24 + k * 0.08);
      const p = ctx.createStereoPanner(); p.pan.value = finClamp(panSmooth, -1, 1, 0);
      src.connect(bp); bp.connect(g); g.connect(p); p.connect(fightBus);
      src.start(now); src.stop(now + 0.38 + k * 0.08);
    }
  } else {
    vPrev = vSmooth;
  }

  /* Sub-surface heavy fish turn boil */
  if (fight.on) {
    const b = fight.behaviour;
    if (b !== behPrev) {
      const turn = (behPrev === 'run' && b !== 'jump') || b === 'dig';
      if (turn && fight.near < 0.85 && boilT <= 0) {
        boilT = 1.2;
        const big = clamp((fight.kg || 1) / 6, 0, 1);
        play(T(big > 0.45 ? 'boilB' : 'boilS'), { gain: 0.12 + big * 0.26, bus: fightBus, rate: 1.12 - big * 0.26, pan: panSmooth * 0.7 });
      }
      behPrev = b;
    }
    boilT = Math.max(0, boilT - dt);
  } else {
    behPrev = null;
  }

  /* Taut line & loaded blank aerodynamic tension hum near breaking strain:
     Low-Q (0.85-1.1) steady wind-shear tension hum with ZERO random pitch wobble
     (eliminates the old Q=5 wobbling filter that sounded like underwater bubbling). */
  const sing = ensure('sing', () => {
    const src = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.05; f.frequency.value = 320;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 0.88; f2.frequency.value = 920;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const g = ctx.createGain(); g.gain.value = 0;
    const g2 = ctx.createGain(); g2.gain.value = 0.32;
    src.connect(f); f.connect(g);
    src.connect(f2); f2.connect(lp); lp.connect(g2); g2.connect(g);
    g.connect(fightBus);
    src.start();
    return { f, f2, g };
  });
  const sf = clamp(220 + cont.sing * 260, 200, 620);
  safeTarget(sing.f.frequency, sf, now, 0.14, 320);
  safeTarget(sing.f2.frequency, sf * 2.65, now, 0.14, 850);
  fadeNode('sing', sing.g, cont.sing > 0.58 ? 0.13 * Math.min(1, (cont.sing - 0.58) / 0.36) : 0, 0.16);

  /* Carbon blank stick-slip creak under heavy bend */
  {
    const load = fight.on ? fight.tension / Math.max(0.1, fight.lineKg) : cont.creak;
    const over = clamp((load - 0.5) / 0.55, 0, 1);
    creakT -= dt;
    if (over > 0.02 && creakT <= 0) {
      creakT = rand(0.5, 1.4) / (0.35 + over * 2.4);
      play(T('creak' + ((Math.random() * 3) | 0)), { gain: 0.035 + over * 0.13, bus: fightBus, pan: rand(-0.25, 0.25) });
    }
  }

  /* Low harmonic tension bed under an active fight */
  const bed = ensure('bed', () => {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.5;
    lp.connect(tensionBus);
    const g = ctx.createGain(); g.gain.value = 1; g.connect(lp);
    const voices = [[55, 0.5], [82.5, 0.26], [110, 0.14], [164.8, 0.06]].map(([f, a]) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = a;
      o.connect(og); og.connect(g); o.start();
      return { o, og, base: f };
    });
    const br = noiseSrc(); const brF = ctx.createBiquadFilter(); brF.type = 'bandpass'; brF.frequency.value = 420; brF.Q.value = 0.8;
    const brG = ctx.createGain(); brG.gain.value = 0.4; br.connect(brF); brF.connect(brG); brG.connect(g); br.start();
    return { g, voices };
  });
  endHold = Math.max(0, endHold - dt);
  if (fight.on && endHold <= 0) {
    const b = fight.behaviour;
    const target = clamp(0.2 + Math.min(0.12, (fight.t || 0) / 45 * 0.12) + fight.near * 0.45 + (b === 'run' ? 0.22 : b === 'jump' || b === 'rise' ? 0.28 : 0) + Math.min(0.2, payRate * 0.08), 0, 1);
    excite = excite + (target - excite) * Math.min(1, dt * 0.8);
    const breath = 0.75 + 0.25 * Math.sin(now * 0.9);
    safeTarget(tensionBus.gain, 0.05 * excite * breath, now, 0.5);
    safeTarget(bed.voices[3].o.frequency, bed.voices[3].base * (1 + excite * 0.05), now, 0.8, bed.voices[3].base);
  } else if (endHold <= 0) {
    excite = excite * Math.max(0, 1 - dt * 0.3);
    if (nodes.bed) safeTarget(tensionBus.gain, 0.004 * excite, now, 1.4);
  }

  /* Duck background ambience while a fish is running hard */
  {
    const activity = fight.on ? clamp(payRate / 5 + (cont.reel > 0.2 ? 0.25 : 0) + (cont.cut > 0.3 ? 0.2 : 0), 0, 1) : 0;
    const target = 1 - 0.38 * activity;
    safeTarget(duck.gain, target, now, target < duckCur ? 0.15 : 0.7, 1);
    duckCur = target;
  }

  /* Heartbeat when the line is close to parting */
  if (cont.heart > 0.05) {
    heartPhase += dt * (1.1 + cont.heart * 0.9);
    if (heartPhase > 1) {
      heartPhase -= 1;
      for (const [d, k] of [[0, 1], [0.16, 0.7]]) {
        const t = now + d;
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        const g = ctx.createGain(); env(g, t, 0.004, 0.2 * cont.heart * k, 0.14);
        o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.2);
      }
    }
  } else {
    heartPhase = 0.8;
  }
}

let dragAcc = 0, runT = 0, vPrev = 0, cutT = 0, boilT = 0, behPrev = null;

/* Physical acoustic parameters per line material:
   - braid (PE 八编): full 250-980 Hz whoosh + silky, fine 8-strand high-frequency sheen ("咻——")
   - fluoro (碳线): dense, crisp 250-920 Hz cut + tight, focused mid-high taut shear
   - mono (尼龙单丝): warm, steady, damped 240-840 Hz cleavage + gentle soft airflow
   - fly (飞蝇涂塑线): deep, heavy, rounded 240-740 Hz water-film sweep */
const LINEKIND = {
  braid:  { tex: 'rip',       fMin: 250, fMax: 980, qMin: 0.72, qMax: 1.15, whoosh: 0.24, body: 0.11, silk: 0.072, silkF: [1680, 3350], silkQ: 0.96, silkLP: 4900, silkV: 0.95 },
  fluoro: { tex: 'ripFluoro', fMin: 250, fMax: 920, qMin: 0.76, qMax: 1.12, whoosh: 0.23, body: 0.12, silk: 0.050, silkF: [1350, 2600], silkQ: 0.90, silkLP: 4100, silkV: 1.10 },
  mono:   { tex: 'ripMono',   fMin: 240, fMax: 840, qMin: 0.68, qMax: 0.98, whoosh: 0.22, body: 0.13, silk: 0.032, silkF: [1050, 1980], silkQ: 0.78, silkLP: 3300, silkV: 1.25 },
  fly:    { tex: 'ripFly',    fMin: 240, fMax: 740, qMin: 0.65, qMax: 0.88, whoosh: 0.23, body: 0.16, silk: 0.020, silkF: [820,  1520], silkQ: 0.70, silkLP: 2600, silkV: 1.45 }
};

const RIGS = {
  spin: { perM: 81, teeth: 1, heavy: 0, gain: 0.052, groan: 0.048 },
  bait: { perM: 76, teeth: 1, heavy: 1, gain: 0.072, groan: 0.030 },
  conv: { perM: 0,  teeth: 0, heavy: 1, gain: 0,     groan: 0.125 },
  fly:  { perM: 54, teeth: 1, heavy: 1, gain: 0.076, groan: 0.015 },
  none: { perM: 0,  teeth: 0, heavy: 0, gain: 0,     groan: 0 }
};

function fightEnd(lost) {
  if (!ctx || !nodes.bed) return;
  const now = ctx.currentTime;
  for (const v of nodes.bed.voices) {
    const f = finClamp(v.o.frequency.value, 20, 2000, v.base);
    v.o.frequency.cancelScheduledValues(now);
    v.o.frequency.setValueAtTime(f, now);
    v.o.frequency.exponentialRampToValueAtTime(Math.max(20, f * (lost ? 0.89 : 1.5)), now + (lost ? 0.9 : 1.6));
    safeTarget(v.o.frequency, v.base, now + 3.5, 0.1, v.base);
  }
  const curG = finClamp(tensionBus.gain.value, 0, 1, 0);
  tensionBus.gain.cancelScheduledValues(now);
  tensionBus.gain.setValueAtTime(curG, now);
  if (lost) {
    safeTarget(tensionBus.gain, 0, now + 0.15, 0.3);
  } else {
    tensionBus.gain.linearRampToValueAtTime(curG * 1.3 + 0.004, now + 0.4);
    safeTarget(tensionBus.gain, 0, now + 0.5, 0.7);
  }
  excite = 0; endHold = 3;
}
let endHold = 0;
const LOST = new Set(['snap', 'unhook', 'spooled', 'straighten', 'lurker']);
bus.on('result', (why) => { if (LOST.has(why)) fightEnd(true); });
bus.on('landed', () => fightEnd(false));

/* One-shots belonging to the active fight */
export const fightSfx = {
  run(power = 1) {
    if (!ctx) return;
    const p = finClamp(power, 0.1, 1.6, 1);
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.75;
    f.frequency.setValueAtTime(210, t);
    f.frequency.exponentialRampToValueAtTime(780, t + 0.22);
    f.frequency.exponentialRampToValueAtTime(175, t + 0.78);
    const g = ctx.createGain(); env(g, t, 0.05, 0.2 * Math.min(1.3, p), 0.78);
    s.connect(f); f.connect(g); g.connect(fightBus); s.start(t); s.stop(t + 0.95);
  },
  gulp() {
    play(T('wallow'), { gain: 0.18, bus: fightBus, rate: rand(0.92, 1.08) });
  },
  /* Line peeling smoothly off the spool lip & through guides on the cast */
  zip(len = 0.6) {
    if (!ctx) return;
    const dur = finClamp(len, 0.08, 2.5, 0.6);
    const t = ctx.currentTime;
    const s = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.25;
    f.frequency.setValueAtTime(3100, t);
    f.frequency.exponentialRampToValueAtTime(1350, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4800;
    const g = ctx.createGain();
    env(g, t, Math.min(0.045, dur * 0.25), 0.075, Math.max(0.04, dur - 0.03));
    s.connect(f); f.connect(lp); lp.connect(g); g.connect(sfxBus);
    s.start(t); s.stop(t + dur + 0.06);
  },
  thrash(size = 0.5) {
    const k = finClamp(size, 0.1, 1.5, 0.5);
    play(splashBuf(0.9), { gain: 0.12 + k * 0.28, bus: fightBus, rate: 1.1 - k * 0.2, pan: rand(-0.4, 0.4) });
    setTimeout(() => sfx.splash(0.2 + k * 0.3), 120 + Math.random() * 120);
  }
};
