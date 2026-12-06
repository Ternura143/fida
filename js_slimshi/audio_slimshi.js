/* Sound, all synthesised with Web Audio: no files to load, nothing to license.
   Ambience per spot, plus the sounds that answer what the player does.
   The one-shots that have to sound like something (splashes, a fish slapping the deck, the
   drag's ratchet, a rod failing) are generated into buffers once by audiotex_slimshi.js;
   everything that has to follow a continuous quantity is a loop whose gain and pitch are
   rammed, never stepped. */

import { clamp, rand, bus } from './core_slimshi.js';
import { TEXTURES } from './audiotex_slimshi.js';

let ctx = null, master = null, amb = null, sfxBus = null, fightBus = null, duck = null, tensionBus = null, rev = null;
let enabled = true, volume = 0.7;
const loops = {};
let noiseBuf = null;
const tex = {};

function noise(seconds = 2) {
  if (noiseBuf) return noiseBuf;
  const len = ctx.sampleRate * seconds;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  // white plus a darker, filtered part. The filtered part is run round the buffer once first
  // so its state at the end matches its start: the loop has no seam to click on
  const w = new Float32Array(len);
  for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
  let b = 0;
  for (let i = 0; i < len; i++) b = 0.97 * b + 0.03 * w[i];
  for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * w[i]; d[i] = w[i] * 0.6 + b * 2.4; }
  // remove the mean so the looped buffer carries no DC offset
  let mean = 0; for (let i = 0; i < len; i++) mean += d[i]; mean /= len;
  for (let i = 0; i < len; i++) d[i] -= mean;
  return noiseBuf;
}

/* a looping noise source that starts at a random point of the buffer, so layers playing at
   once are not the same noise. The loop itself is the whole buffer (a loopStart part-way in
   would join the buffer's end to its middle: a step, every two seconds) */
function noiseSrc() {
  const s = ctx.createBufferSource();
  s.buffer = noise();
  s.loop = true;
  const start = s.start.bind(s), off = Math.random() * s.buffer.duration;
  s.start = (when = 0) => start(when, off);
  return s;
}

/* a generated texture as an AudioBuffer, made the first time it is asked for */
function T(name, make = TEXTURES[name]) {
  // no context yet (before the first click): nothing to make, and play() then does nothing
  if (!ctx) return null;
  if (tex[name]) return tex[name];
  const x = make(ctx.sampleRate);
  const b = ctx.createBuffer(1, x.length, ctx.sampleRate);
  b.getChannelData(0).set(x);
  tex[name] = b;
  return b;
}

/* a small room for the sounds that happen on a hard surface; built with the first one */
function room() {
  if (rev || !ctx) return rev;
  const len = Math.floor(ctx.sampleRate * 0.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4); }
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
  // the master gain starts at zero and is opened over a frame's worth of samples, so the
  // first sound of the session has no edge either
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(enabled ? volume : 0, ctx.currentTime + 0.05);
  // gentle glue over everything; the places and the score are balanced against it
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3;
  // cut DC and sub-bass rumble from the noise beds before the compressor, or it pumps on
  // energy nobody can hear (a slow throb on headphones)
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 35; hp.Q.value = 0.7;
  const hp2 = ctx.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 35; hp2.Q.value = 0.7;
  master.connect(hp); hp.connect(hp2); hp2.connect(comp); comp.connect(ctx.destination);
  amb = ctx.createGain(); amb.gain.value = 0.0; amb.connect(master);
  // everything that belongs to the place goes through here, so a running fish can duck it
  duck = ctx.createGain(); duck.gain.value = 1; duck.connect(amb);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  // the fight has its own bus, louder than the ambience and never ducked by anything
  fightBus = ctx.createGain(); fightBus.gain.value = 0.9; fightBus.connect(master);
  // the low bed under a fight
  tensionBus = ctx.createGain(); tensionBus.gain.value = 0; tensionBus.connect(fightBus);
  room();
  // make the textures in the background: in a worker when there is one (no frame pays for
  // them), else one every few frames; the line's first, so they are ready before the first
  // fish. Anything asked for before it arrives is made on the spot.
  const order = ['rip', 'fizz', 'wash', 'drops', 'splashB', 'splashS', 'pawl', 'dragLoop', 'reel', 'creak0', 'creak1', 'creak2', 'wallow', 'slap_bank', 'slap_deck', 'lineBreak'];
  let w = null;
  try { w = new Worker(new URL('./audiotexworker_slimshi.js', import.meta.url), { type: 'module' }); } catch (_) { w = null; }
  if (w) {
    w.onmessage = (e) => {
      const { name, sr, x } = e.data;
      if (tex[name] || !ctx || sr !== ctx.sampleRate) return;
      const b = ctx.createBuffer(1, x.length, sr); b.getChannelData(0).set(x); tex[name] = b;
    };
    w.onerror = () => { /* the on-the-spot path still works */ };
    for (const n of order) w.postMessage({ name: n, sr: ctx.sampleRate });
  } else {
    let i = 0;
    const warm = () => { while (i < order.length && tex[order[i]]) i++; if (i >= order.length) return; T(order[i++]); setTimeout(warm, 120); };
    setTimeout(warm, 800);
  }
}

export function audioCtx() { return ctx ? { ctx, master } : null; }

/* dev: a recorder can listen to every call the game makes into the continuous channels, to
   replay a real fight offline (audiolab_slimshi.html) */
let tap = null;
export function audioTap(fn) { tap = fn; }

export function setSound(on, vol = volume) {
  enabled = on; volume = vol;
  if (master) master.gain.setTargetAtTime(enabled ? volume : 0, ctx.currentTime, 0.1);
}

/* play a generated texture once: panned, scaled, optionally into a bus */
function play(buf, { gain = 0.5, pan = null, bus = null, rate = 1, at = 0, offset = 0, send = 0 } = {}) {
  if (!ctx || !buf) return null;
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(g);
  let out = g;
  if (pan != null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); out = p; }
  out.connect(bus || sfxBus);
  let sg = null;
  if (send) { const r = room(); if (r) { sg = ctx.createGain(); sg.gain.value = send; out.connect(sg); sg.connect(r); } }
  s.onended = () => { try { s.disconnect(); g.disconnect(); if (out !== g) out.disconnect(); if (sg) sg.disconnect(); } catch (_) { /* gone with the context */ } };
  s.start(t, offset);
  return s;
}

/* ---------- ambience ---------- */

function stopLoops() {
  for (const k of Object.keys(loops)) {
    const l = loops[k];
    try { l.stop(); } catch (_) { /* already stopped */ }
    delete loops[k];
  }
}

function loopNoise(name, { type = 'bandpass', freq = 600, q = 0.7, gain = 0.1, lfo = 0.2, lfoDepth = 0.5 }) {
  const src = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain;
  const l = ctx.createOscillator(); l.frequency.value = lfo;
  const lg = ctx.createGain(); lg.gain.value = gain * lfoDepth;
  l.connect(lg); lg.connect(g.gain);
  src.connect(f); f.connect(g); g.connect(duck);
  src.start(); l.start();
  loops[name] = { stop() { src.stop(); l.stop(); }, g, f };
}

function scheduler(name, every, fn) {
  const tick = () => {
    if (!loops[name]) return;
    fn();
    loops[name].timer = setTimeout(tick, every() * 1000);
  };
  loops[name] = { stop() { clearTimeout(loops[name] && loops[name].timer); } };
  loops[name].timer = setTimeout(tick, every() * 1000);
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
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 1.6); g.gain.linearRampToValueAtTime(0, t + 3.6);
  f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(900, t + 1.7); f.frequency.linearRampToValueAtTime(300, t + 3.6);
  s.connect(f); f.connect(g); g.connect(p); p.connect(duck);
  s.start(t); s.stop(t + 3.7);
}

/* a dipper / wagtail: a sharp double "zit" */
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

/* a tawny owl: hoo .. hoo-hoo */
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

/* the ice sheet settling: a deep descending "pew" that rolls across the lake */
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

/* a wave breaking on rock: a swell of noise that crashes and drains away */
function breaker() {
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass';
  const g = ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = rand(-0.5, 0.5);
  f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(3800, t + 1.1); f.frequency.exponentialRampToValueAtTime(500, t + 3.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.9); g.gain.linearRampToValueAtTime(0.22, t + 1.15); g.gain.exponentialRampToValueAtTime(0.001, t + 3.8);
  s.connect(f); f.connect(g); g.connect(p); p.connect(duck);
  s.start(t); s.stop(t + 3.9);
}

/* the bait bucket at the angler's feet: an aerator trickling, a fish turning over now and
   then. Only where a bucket is actually standing — whoever places one calls setBaitBucket(true)
   (and false when it goes); a sound with nothing in the world making it is wrong */
let bucketL = null;
export function setBaitBucket(on, pan = 0.35) {
  if (!ctx) return;
  if (on && !bucketL) {
    const src = ctx.createBufferSource(); src.buffer = T('aerator'); src.loop = true;
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.01, ctx.currentTime, 0.4);
    src.connect(g); g.connect(p); p.connect(duck); src.start();
    let timer = 0;
    const turn = () => { sfx.bucketSplash(0.4, pan); timer = setTimeout(turn, rand(7, 18) * 1000); };
    timer = setTimeout(turn, rand(4, 10) * 1000);
    bucketL = { src, g, p, stop() { clearTimeout(timer); g.gain.setTargetAtTime(0, ctx.currentTime, 0.2); src.stop(ctx.currentTime + 1.2); } };
  } else if (!on && bucketL) { bucketL.stop(); bucketL = null; }
  else if (on && bucketL) bucketL.p.pan.setTargetAtTime(clamp(pan, -1, 1), ctx.currentTime, 0.2);
}

export function setAmbience(kind, { night = 0, rain = 0 } = {}) {
  if (!ctx) return;
  stopLoops();
  amb.gain.cancelScheduledValues(ctx.currentTime);
  amb.gain.setValueAtTime(0, ctx.currentTime);
  amb.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 2.5);
  duck.gain.cancelScheduledValues(ctx.currentTime);
  duck.gain.setTargetAtTime(1, ctx.currentTime, 0.3);
  if (kind === 'sea') {
    loopNoise('swell', { type: 'lowpass', freq: 520, q: 0.5, gain: 0.22, lfo: 0.11, lfoDepth: 0.8 });
    loopNoise('hiss', { type: 'highpass', freq: 2400, q: 0.3, gain: 0.025, lfo: 0.13, lfoDepth: 0.9 });
    loopNoise('hull', { type: 'bandpass', freq: 220, q: 1.4, gain: 0.06, lfo: 0.4, lfoDepth: 0.9 });
    scheduler('gulls', () => rand(5, 14), gull);
  } else if (kind === 'stream') {
    // the run: broadband rush, a deeper roar from the falls upstream, a burble on top
    loopNoise('rush', { type: 'bandpass', freq: 900, q: 0.35, gain: 0.07, lfo: 0.23, lfoDepth: 0.35 });
    loopNoise('roar', { type: 'lowpass', freq: 260, q: 0.4, gain: 0.09, lfo: 0.09, lfoDepth: 0.3 });
    loopNoise('burble', { type: 'bandpass', freq: 1900, q: 2.5, gain: 0.02, lfo: 3.1, lfoDepth: 0.9 });
    if (night > 0.5) scheduler('owl', () => rand(9, 20), owl);
    else scheduler('birds', () => rand(3, 9), Math.random() < 0.5 ? chirp : dipper);
  } else if (kind === 'ice') {
    // wind over open ice, the lake booming as the sheet settles
    loopNoise('wind', { type: 'bandpass', freq: 520, q: 0.6, gain: 0.07, lfo: 0.06, lfoDepth: 0.9 });
    loopNoise('gust', { type: 'highpass', freq: 2200, q: 0.3, gain: 0.012, lfo: 0.17, lfoDepth: 1 });
    scheduler('boom', () => rand(14, 40), iceBoom);
    if (night > 0.5) scheduler('owl', () => rand(10, 24), owl);
  } else if (kind === 'coast') {
    loopNoise('swell', { type: 'lowpass', freq: 420, q: 0.5, gain: 0.2, lfo: 0.09, lfoDepth: 0.85 });
    loopNoise('hiss', { type: 'highpass', freq: 2000, q: 0.3, gain: 0.04, lfo: 0.09, lfoDepth: 1 });
    scheduler('break', () => rand(5, 9), breaker);
    scheduler('gulls', () => rand(5, 14), gull);
  } else {
    loopNoise('lap', { type: 'bandpass', freq: 650, q: 0.9, gain: 0.045, lfo: 0.55, lfoDepth: 0.85 });
    loopNoise('wind', { type: 'lowpass', freq: 380, q: 0.4, gain: 0.05, lfo: 0.07, lfoDepth: 0.7 });
    if (kind === 'ditch') {
      loopNoise('traffic', { type: 'lowpass', freq: 160, q: 0.5, gain: 0.1, lfo: 0.05, lfoDepth: 0.3 });
      scheduler('cars', () => rand(5, 12), car);
    }
    if (night > 0.5) {
      scheduler('frogs', () => rand(1.5, 4), croak);
      const o = ctx.createOscillator(); o.frequency.value = 4700;
      const am = ctx.createOscillator(); am.frequency.value = 38;
      const ag = ctx.createGain(); ag.gain.value = 0.006;
      const g = ctx.createGain(); g.gain.value = 0.006;
      am.connect(ag); ag.connect(g.gain); o.connect(g); g.connect(duck);
      o.start(); am.start();
      loops.insects = { stop() { o.stop(); am.stop(); } };
    } else {
      scheduler('birds', () => rand(2, 7), chirp);
    }
  }
  if (rain) loopNoise('rain', { type: 'highpass', freq: 1500, q: 0.2, gain: 0.08 * rain, lfo: 0.3, lfoDepth: 0.15 });
}

/* ---------- one-shot sounds ---------- */

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

const splashBuf = (size) => T(size > 0.4 ? 'splashB' : 'splashS');

export const sfx = {
  /* thunder: a crack for a near strike, then a long low roll */
  thunder(near = 0.5) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(300 + near * 2500, t); f.frequency.exponentialRampToValueAtTime(90, t + 3.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25 + near * 0.5, t + 0.04 + (1 - near) * 0.4);
    g.gain.setValueAtTime(0.25 + near * 0.4, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5 + (1 - near) * 2);
    // rolling: a slow wobble in level
    const lfo = ctx.createOscillator(); lfo.frequency.value = 2.2; const lg = ctx.createGain(); lg.gain.value = 0.12;
    lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 7); lfo.start(t); lfo.stop(t + 7);
  },
  /* the auger biting ice: a short gritty scrape */
  crunch(k = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(900, 1800); f.Q.value = 1.4;
    const g = ctx.createGain(); env(g, t, 0.005, 0.09 * k, 0.07);
    const p = ctx.createStereoPanner(); p.pan.value = rand(-0.2, 0.2);
    s.connect(f); f.connect(g); g.connect(p); p.connect(sfxBus); s.start(t); s.stop(t + 0.12);
  },
  /* breaking through: a hollow knock, then water gulping up the hole */
  gurgle() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.25);
    const g = ctx.createGain(); env(g, t, 0.005, 0.4, 0.3);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.4);
    for (let i = 0; i < 6; i++) {
      const t0 = t + 0.15 + i * rand(0.07, 0.13);
      const b = ctx.createOscillator(); b.type = 'sine';
      b.frequency.setValueAtTime(rand(300, 600), t0); b.frequency.exponentialRampToValueAtTime(rand(700, 1100), t0 + 0.05);
      const bg = ctx.createGain(); env(bg, t0, 0.004, 0.08, 0.06);
      b.connect(bg); bg.connect(sfxBus); b.start(t0); b.stop(t0 + 0.1);
    }
  },
  /* the tip-up flag springing up: a twang that wobbles */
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
  whoosh(power = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2400 * (0.6 + power * 0.4), t + 0.18); f.frequency.exponentialRampToValueAtTime(600, t + 0.45);
    const g = ctx.createGain(); env(g, t, 0.06, 0.25 * power + 0.05, 0.4);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + 0.6);
  },
  /* a bait or a small fish entering the water */
  plop(size = 0.3) {
    play(splashBuf(size), { gain: 0.14 + clamp(size, 0.05, 1) * 0.3, rate: 1.25 - clamp(size, 0.05, 1) * 0.3 });
  },
  splash(size = 1) {
    const k = clamp(size, 0.1, 1.5);
    play(splashBuf(k), { gain: 0.2 + k * 0.3, rate: 1.25 - k * 0.25, pan: rand(-0.15, 0.15) });
  },
  /* a fish slapping down on a hard surface: deck planks, the bank, ice, rock */
  deckSlap(size = 0.6, surface = 'deck') {
    play(T('slap_' + (TEXTURES['slap_' + surface] ? surface : 'bank')), { gain: 0.26 + clamp(size, 0, 1.5) * 0.36, rate: 1.1 - size * 0.2, send: surface === 'deck' ? 0.25 : 0, pan: rand(-0.2, 0.2) });
  },
  /* a fish turning over in the bait bucket */
  bucketSplash(k = 0.5, pan = 0.35) {
    play(T('bucket'), { gain: 0.1 + clamp(k, 0, 1) * 0.26, rate: rand(0.95, 1.1), pan });
  },
  /* the butt of the rod skittering over the bank and into the water */
  rodDragged() { play(T('rodDragged'), { gain: 0.45, pan: 0.2, send: 0.15 }); },
  /* the rod breaks: the crack, splinters, the butt knocking, the tip whipping through the air */
  rodSnap() { play(T('rodCrack'), { gain: 0.55, pan: 0.05, send: 0.35 }); },
  /* the line parts: a tick, the whip back, the rod springing up */
  lineSnap() { play(T('lineBreak'), { gain: 0.45, pan: 0.05, send: 0.2 }); },
  /* old name for a lost fish, kept for existing callers */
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
  /* the old per-slice grain. The continuous channel carries the line now; a slice only
     nudges it (a short swell in the rip, ramped like everything else), so callers that still
     fire it every 100 ms cannot turn it into a stutter */
  lineSlice(level = 0.5) {
    if (!ctx || level < 0.05) return;
    line.accent = Math.max(line.accent || 0, clamp(level, 0, 1) * 0.35);
  },
  /* a fish porpoising at the surface: a wet slap with a rounded body, not a splash */
  porpoise(size = 0.5) {
    play(splashBuf(0.8), { gain: 0.16 + size * 0.22, rate: 0.88, pan: rand(-0.3, 0.3) });
  }
};

/* ---------- continuous sounds: reel, drag, line, rod, heart ----------
   Each channel is a small graph created on first use and faded, never cut. */

const cont = { reel: 0, gear: 3, drag: 0, creak: 0, cut: 0, sing: 0, heart: 0 };
/* where the line cuts the water (stereo, -1 left .. 1 right), how fast it moves (m/s) and its
   diameter (mm); set by the game every frame, kept between setContinuous calls */
const line = { pan: 0, v: 0, d: 0.25, crackle: 0 };
/* the fight as the game sees it: line paid out (m, cumulative), tension (kgf), the line's
   rating, how near the end, the fish's behaviour. Optional — everything falls back to what
   setContinuous carries when it is absent. */
const fight = { on: false, paid: 0, tension: 0, lineKg: 1, near: 0, t: 0, behaviour: null, kg: 0 };
/* the tackle in the angler's hands: which reel (see RIGS), its size (1 = a 2500), and what
   the line is made of — braid and mono sound nothing alike in the water */
const rig = { reel: 'spin', size: 1, line: 'braid' };
let vBad = 0, paidPrev = 0, payRate = 0, vSmooth = 0, panSmooth = 0, excite = 0, creakT = 0, duckCur = 1, heartPhase = 0;
const nodes = {};

const fin = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
export function setLineState(pan, v, d) { if (tap) tap('line', [pan, v, d]); line.pan = fin(pan); line.v = fin(v); if (d && Number.isFinite(d)) line.d = d; }
/* called by the game every frame while a fight runs; null when it ends */
/* called by the game when the method or the tackle changes (cheap enough to call every frame) */
export function setRig(reel, size = 1, lineKind = 'braid') {
  rig.reel = RIGS[reel] ? reel : 'spin'; rig.size = fin(size, 1) || 1; rig.line = lineKind;
}

export function setFightState(st) {
  if (!st) { fight.on = false; return; }
  fight.on = true;
  Object.assign(fight, st);
  fight.paid = fin(fight.paid);
  fight.tension = fin(fight.tension);
  fight.lineKg = fin(fight.lineKg, 1) || 1;
  fight.near = fin(fight.near);
  fight.t = fin(fight.t);
}

export function setContinuous(o = {}) {
  if (tap) tap('cont', o);
  cont.reel = fin(o.reel); cont.drag = fin(o.drag); cont.creak = fin(o.creak);
  cont.cut = fin(o.cut); cont.sing = o.sing != null ? fin(o.sing, cont.creak) : cont.creak; cont.heart = fin(o.heart);
  if (o.gear) cont.gear = o.gear;
}

function fadeNode(name, gainNode, target, tc = 0.05) {
  gainNode.gain.setTargetAtTime(fin(target), ctx.currentTime, tc);
}

function ensure(name, build) {
  if (!nodes[name]) nodes[name] = build();
  return nodes[name];
}
/* how the fight is mixed right now, for the score to sit under it: line leaving the spool
   (m/s) and the excitement 0..1 the sound has built up */
export function fightMix() { return { pay: payRate, excite, duck: duckCur }; }

/* a pawl click for other modules' ratchets (the sea clicker), on the fight bus */
export function pawl(gain = 0.06, pan = 0, at = 0, heavy = 0) {
  if (!ctx) return;
  // a round robin of three takes, each at a slightly different pitch: a run rattles, it does
  // not repeat
  const n = (Math.random() * 3) | 0;
  play(T((heavy ? 'pawlH' : 'pawl') + (n ? n : '')), { gain, bus: fightBus, rate: rand(0.93, 1.08), pan, at });
}

export function updateAudio(dt) {
  if (tap) tap('upd', dt);
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;

  /* the line the fish is taking, m/s, from the fight's own paid-out total (or from the drag
     channel when the game has not been wired for it); smoothed over ~0.2 s so a frame's
     step never becomes a sound */
  if (fight.on) {
    const dp = fight.paid - paidPrev; paidPrev = fight.paid;
    payRate = payRate + (clamp(dp / Math.max(dt, 1e-3), 0, 16) - payRate) * Math.min(1, dt * 7);
  } else { paidPrev = fight.paid; payRate = payRate * Math.max(0, 1 - dt * 3); }

  // reel: gears meshing, rate set by how fast line comes in
  const gearMul = [0.45, 0.7, 1, 1.35, 1.75][(cont.gear || 3) - 1];
  const reelRate = cont.reel * gearMul;
  if (reelRate > 0.03) {
    const r = ensure('reel', () => {
      const src = ctx.createBufferSource(); src.buffer = T('reel'); src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 300; f.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(fightBus); src.start();
      return { src, f, g };
    });
    r.src.playbackRate.setTargetAtTime(clamp(0.55 + reelRate * 0.9, 0.5, 2.1), now, 0.06);
    r.g.gain.setTargetAtTime(0.035 * Math.min(1.2, reelRate), now, reelRate > 0.06 ? 0.07 : 0.14);
  } else if (nodes.reel) nodes.reel.g.gain.setTargetAtTime(0, now, 0.1);

  /* ---- the drag, tied to the line actually leaving the spool ----
     A spinning reel makes two sounds at once: a click pawl on the toothed ring under the
     spool, and the washer stack slipping. The pawl's rate is geometry, not taste: a 2500's
     spool is 14.8 cm round and the click ring has about a dozen teeth, so a metre of line is
     roughly 80 clicks — a fish leaning on the drag ticks, and a run at 1 m/s is 80 a second,
     which the ear hears as a tone, not as clicks (click trains fuse around 20/s and are a
     clear pitch by 50). So: single pawl takes below ~20/s, a loop of them above, crossfaded.
     A baitcaster's clicker has fewer, coarser teeth and a heavier spring: slower, louder,
     more of a rattle. A conventional lever/star drag has no pawl at all — just the carbon
     stack groaning, which is what makes a big-fish run sound different from a bass run.
     As the spool empties its radius shrinks, so the same line speed clicks faster: a run
     that goes on accelerates on its own. */
  const geom = RIGS[rig.reel] || RIGS.spin;
  const empty = clamp((fight.paid || 0) / 45, 0, 1);                 // how far down the spool is
  const perM = geom.perM / Math.max(0.6, rig.size) * (1 + 0.16 * empty);
  const toothRate = geom.teeth ? Math.max(payRate * perM, (cont.drag || 0) * perM * 1.2) : 0;
  const slip = Math.max(payRate, (cont.drag || 0) * 1.2);            // m/s of line going out
  const single = clamp((26 - toothRate) / 10, 0, 1), loopK = clamp((toothRate - 16) / 14, 0, 1);
  if (toothRate > 0.8 && single > 0) {
    // clicks spread through the coming frame, a few ms ahead, never bunched on its start,
    // and a different take each time so a slow tick never machine-guns one sample
    dragAcc += dt * toothRate;
    let k = 0;
    while (dragAcc > 1 && k < 3) { dragAcc -= 1; pawl(geom.gain * single, rand(-0.12, 0.12), 0.01 + k / toothRate + rand(0, 0.2) / toothRate, geom.heavy); k++; }
    dragAcc = Math.min(dragAcc, 1);
  } else dragAcc = Math.max(0, dragAcc - dt);
  if (loopK > 0 || nodes.drag) {
    // a loop per pawl weight, crossfaded: a source's buffer cannot be swapped after it is set
    const dr = ensure('drag', () => {
      const mk = (buf) => {
        const src = ctx.createBufferSource(); src.buffer = T(buf); src.loop = true;
        // a long run is a high-duty-cycle sound: take the very top off it so it does not tire
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.6;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(lp); lp.connect(g); g.connect(fightBus); src.start();
        return { src, lp, g };
      };
      return { loops: { 0: mk('dragLoop'), 1: mk('dragLoopH') }, k: 0 };
    });
    for (const h of [0, 1]) {
      const L2 = dr.loops[h], on = h === geom.heavy;
      L2.src.playbackRate.setTargetAtTime(clamp(toothRate / (h ? 60 : 150), 0.3, 2.2), now, 0.08);
      L2.lp.frequency.setTargetAtTime(9000 - 2600 * clamp(runT / 8, 0, 1), now, 1.5);
      // in fast (a fish bolting takes line at once), out a little slower (the spool coasts)
      L2.g.gain.setTargetAtTime(on ? geom.gain * 1.5 * loopK : 0, now, loopK > dr.k ? 0.05 : 0.12);
    }
    dr.k = loopK;
  }
  /* The line tearing through the guides as a fish takes it. A run pays line out axially, with
     no cross-flow across the line, so there is no aeolian tone to be had: what you hear is the
     line rasping over the guide rings and the tip, which is braid's whole reputation (anglers
     call it a bandsaw, a horrid deep scratching noise) and why mono is quiet. Louder and
     rougher the faster it goes. */
  if (slip > 0.05 || nodes.rasp) {
    const rs = ensure('rasp', () => {
      const src = ctx.createBufferSource(); src.buffer = T('fizz'); src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6; bp.frequency.value = 2600;
      const am = ctx.createOscillator(); am.type = 'square'; am.frequency.value = 9;
      const amg = ctx.createGain(); amg.gain.value = 0.35;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(fightBus);
      am.connect(amg); amg.connect(g.gain);
      src.start(); am.start();
      return { src, bp, g, am };
    });
    const k = clamp(slip / 3, 0, 1);
    const LK2 = LINEKIND[rig.line] || LINEKIND.braid;
    // braid rasps broadband and loud; mono is a damped, quiet passing of string
    const rough = rig.line === 'braid' ? 0.085 : rig.line === 'fly' ? 0.02 : 0.03;
    rs.bp.frequency.setTargetAtTime((rig.line === 'braid' ? 2100 : 1200) + k * 2200, now, 0.12);
    rs.am.frequency.setTargetAtTime(6 + k * 18, now, 0.2);
    rs.g.gain.setTargetAtTime(slip > 0.05 ? rough * clamp(slip / 0.6, 0, 1.2) : 0, now, slip > 0.05 ? 0.06 : 0.2);
  }

  /* the washers themselves: a low stick-slip groan under the clicks, and the whole sound of
     a lever drag. It rises in pitch and opens up as the stack slips faster. */
  if (slip > 0.02 || nodes.groan) {
    const gr = ensure('groan', () => {
      const src = ctx.createBufferSource(); src.buffer = T('groan'); src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 900; bp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(fightBus); src.start();
      return { src, bp, g };
    });
    const k = clamp(slip / 1.6, 0, 1);
    gr.src.playbackRate.setTargetAtTime(0.7 + k * 0.9, now, 0.12);
    gr.bp.frequency.setTargetAtTime(600 + k * 2600, now, 0.15);
    gr.g.gain.setTargetAtTime(slip > 0.02 ? geom.groan * (0.3 + 0.7 * k) : 0, now, slip > 0.02 ? 0.08 : 0.25);
  }
  runT = slip > 0.25 ? runT + dt : Math.max(0, runT - dt * 0.5);

  /* the line through the water.
       - rip: the bed of tiny bubbles the line tears off the film;
       - spray: the same, high-passed, only at speed;
       - body: the water pushed aside, and above ~2.4 m/s the vortex whistle (f ≈ 0.2 v / d),
         which a real line only has when it is moving fast enough to shed cleanly.
     Pitch and level follow the film's measured speed and are ramped, never stepped: the
     level rises over a fifth of a second and falls over a third, and the whistle has its own
     slower ramp, because a hiss that jumps is what a cut-off does. */
  if (nodes.cut || cont.cut > 0.02 || (line.v > 0.1 && line.v < 14)) {
  const cut = ensure('cut', () => {
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    pan.connect(fightBus);
    const g = ctx.createGain(); g.gain.value = 0; g.connect(pan);
    // one bed per line material, all running, crossfaded: a buffer source's buffer cannot be
    // swapped once it is set, and a swap must not step anyway
    const rips = {};
    for (const k of Object.keys(LINEKIND)) {
      const L0 = LINEKIND[k];
      const src = ctx.createBufferSource(); src.buffer = T(L0.tex); src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 4000; f.Q.value = 0.5;
      const gg = ctx.createGain(); gg.gain.value = 0;
      src.connect(f); f.connect(gg); gg.connect(g); src.start();
      rips[k] = { src, f, g: gg };
    }
    const fz = ctx.createBufferSource(); fz.buffer = T('fizz'); fz.loop = true;
    const fzF = ctx.createBiquadFilter(); fzF.type = 'highpass'; fzF.frequency.value = 2600; fzF.Q.value = 0.5;
    const fzG = ctx.createGain(); fzG.gain.value = 0;
    fz.connect(fzF); fzF.connect(fzG); fzG.connect(g);
    const bw = ctx.createBufferSource(); bw.buffer = T('wash'); bw.loop = true;
    const bwF = ctx.createBiquadFilter(); bwF.type = 'lowpass'; bwF.frequency.value = 850; bwF.Q.value = 0.7;
    const bwG = ctx.createGain(); bwG.gain.value = 0;
    const bwH = ctx.createBiquadFilter(); bwH.type = 'highpass'; bwH.frequency.value = 140; bwH.Q.value = 0.6;
    bw.connect(bwH); bwH.connect(bwF); bwF.connect(bwG); bwG.connect(g);
    // the zip: the line's vortex 'singing' at speed — the spray itself, narrowed to a band
    // round 0.2 v/d. Noise through a resonance, never an oscillator: a real line's tone is
    // never steady enough to be a pitch, and a steady pitch is what reads as a synth
    const zs = ctx.createBufferSource(); zs.buffer = T('fizz'); zs.loop = true;
    const ob = ctx.createBiquadFilter(); ob.type = 'bandpass'; ob.Q.value = 3.2; ob.frequency.value = 1200;
    const og = ctx.createGain(); og.gain.value = 0;
    zs.connect(ob); ob.connect(og); og.connect(g);
    const dp = ctx.createBufferSource(); dp.buffer = T('drops'); dp.loop = true;
    const dpG = ctx.createGain(); dpG.gain.value = 0;
    dp.connect(dpG); dpG.connect(g);
    fz.start(); bw.start(); zs.start(0, 1.1); dp.start();
    return { g, ob, og, rips, fzG, bwG, dpG, pan, fz, bw, dp, zs, line: null };
  });
  {
    const vRaw = line.v || 0;
    /* the measured entry speed is honest per frame but noisy: the entry point hops between
       samples of the line, so single frames spike (up to 500 m/s). Hold the last good value
       through a spike and let it settle back, rather than chase it. */
    if (vRaw >= 0 && vRaw < 14) { vSmooth = vSmooth + (vRaw - vSmooth) * Math.min(1, dt * 9); vBad = 0; }
    else if ((vBad += dt) > 0.08) { vSmooth = Math.max(0, vSmooth - dt * 3); vBad = 0.08; }
    panSmooth = panSmooth + (clamp(line.pan || 0, -0.9, 0.9) - panSmooth) * Math.min(1, dt * 6);
    // when the game only sends a cut amount (a retrieve, a jig falling) let that drive it
    const v = Math.max(vSmooth, cont.cut > 0.02 ? 0.5 + cont.cut * 3.2 : 0);
    // a slice from the old per-slice callers adds a little, and dies away over ~0.3 s
    line.accent = (line.accent || 0) * Math.max(0, 1 - dt * 3.5);
    const s = clamp((v - 0.12) / 2.4 + line.accent * 0.25, 0, 1.0);
    const d = (line.d || 0.25) / 1000;
    const fv = clamp(0.2 * v / d, 500, 4600) * 0.7;
    // the line in use: its own bed comes up, the others go quiet (a slow crossfade, so a
    // tackle change in the middle of a session does not produce a step)
    const LK = LINEKIND[rig.line] || LINEKIND.braid;
    // level: quiet at a drift, a full rip on a run, and still rising at the top — a fish at
    // 5 m/s must not sound the same as one at 2.5. The rip's own pitch rises with speed too:
    // the tearing gets higher as the line goes faster.
    const lv = Math.pow(s, 1.5) * (1 + 0.5 * clamp((v - 2.5) / 4, 0, 1));
    for (const k of Object.keys(cut.rips)) {
      const R = cut.rips[k], on = k === rig.line;
      R.g.gain.setTargetAtTime(on ? LINEKIND[k].rip * lv : 0, now, on ? 0.12 : 0.3);
      if (on) {
        R.src.playbackRate.setTargetAtTime(0.75 + s * 0.55 + clamp((v - 2.5) / 5, 0, 0.3), now, 0.2);
        R.f.frequency.setTargetAtTime(LK.lp[0] + s * LK.lp[1], now, 0.2);
      }
    }
    cut.fzG.gain.setTargetAtTime(LK.fizz * s * s * s, now, 0.18);
    cut.bwG.gain.setTargetAtTime(LK.wash * Math.pow(s, 1.1), now, 0.22);
    const zip = clamp((v - Math.max(3.0, LK.zipV)) / 2.6, 0, 1);
    cut.ob.Q.setTargetAtTime(LK.zipQ, now, 0.2);
    cut.ob.frequency.setTargetAtTime(fv, now, 0.14);
    // spray, not a signal: a few decibels of narrowband edge on the fastest runs only
    cut.og.gain.setTargetAtTime(0.5 * LK.zip * zip, now, 0.3);
    if (cut.pan.pan) cut.pan.pan.setTargetAtTime(panSmooth, now, 0.15);
    // the channel itself opens only once there is water moving, and closes slowly
    const open = s > 0.012 || cont.cut > 0.03;
    cut.g.gain.setTargetAtTime(open ? 1.8 : 0, now, open ? 0.1 : 0.35);
    // droplets coming off the cut: a sparse loop of bigger bubbles, in only at speed
    cut.dpG.gain.setTargetAtTime(LK.drops * s * s, now, 0.2);

    /* the cut itself. When the line suddenly accelerates — the fish bolts, the angler sweeps
       the rod — the film tears rather than parts, and that is a short sharp sound, not a
       louder hiss. One short swept-noise transient per surge of acceleration, rate-limited
       so a shaky frame cannot stutter it. */
    const acc = (vSmooth - vPrev) / Math.max(dt, 1e-3); vPrev = vSmooth;
    cutT -= dt;
    if (acc > 3.5 && cutT <= 0 && s > 0.25) {
      cutT = 0.22;
      const k = clamp((acc - 3.5) / 9, 0.2, 1);
      const src = ctx.createBufferSource(); src.buffer = T('fizz'); src.playbackRate.value = 1.1 + k * 0.5;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(900, now); bp.frequency.exponentialRampToValueAtTime(3200 + k * 2600, now + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.05 + k * 0.1, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16 + k * 0.1);
      const p = ctx.createStereoPanner(); p.pan.value = panSmooth;
      src.connect(bp); bp.connect(g); g.connect(p); p.connect(fightBus);
      src.onended = () => { try { src.disconnect(); bp.disconnect(); g.disconnect(); p.disconnect(); } catch (_) {} };
      src.start(now, Math.random() * 1.8); src.stop(now + 0.3 + k * 0.1);
    }
  }
  }

  /* the fish turning under the surface: a boil. A big fish shoving a bodyful of water aside
     is a low thump and a cloud of coarse bubbles, and you hear it through the hull or the
     bank as much as through the air — so it is low-passed and never bright. */
  if (fight.on) {
    const b = fight.behaviour;
    if (b !== behPrev) {
      const turn = (behPrev === 'run' && b !== 'jump') || b === 'dig';
      if (turn && fight.near < 0.85 && boilT <= 0) {
        boilT = 1.2;
        const big = clamp((fight.kg || 1) / 6, 0, 1);
        play(T(big > 0.45 ? 'boilB' : 'boilS'), { gain: 0.1 + big * 0.26, bus: fightBus, rate: 1.15 - big * 0.3, pan: panSmooth * 0.7 });
      }
      behPrev = b;
    }
    boilT = Math.max(0, boilT - dt);
  } else behPrev = null;

  /* a line near its limit sings: the wind and the water make a taut line hum. A narrow band
     of noise round a pitch that rises with the load — a hum you feel more than hear, never a
     steady sine */
  const sing = ensure('sing', () => {
    const src = noiseSrc();
    // Q low enough that it stays a hum and never becomes a note, and the band wanders a
    // little the whole time: a line under load is never steady
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5; f.frequency.value = 400;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 5; f2.frequency.value = 1200;
    const wob = noiseSrc(); const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 1.6;
    const wg = ctx.createGain(); wg.gain.value = 90; wob.connect(wf); wf.connect(wg); wg.connect(f.frequency); wg.connect(f2.frequency);
    const g = ctx.createGain(); g.gain.value = 0;
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    src.connect(f); f.connect(g); src.connect(f2); f2.connect(g2); g2.connect(g); g.connect(fightBus); src.start(); wob.start();
    return { f, f2, g };
  });
  // 150-390 Hz: the rod's own low resonance, where a strummed span actually rings
  const sf = 150 + cont.sing * 240;
  sing.f.frequency.setTargetAtTime(sf, now, 0.25); sing.f2.frequency.setTargetAtTime(sf * 2.98, now, 0.25);
  fadeNode('sing', sing.g, cont.sing > 0.6 ? 0.2 * Math.min(1, (cont.sing - 0.6) / 0.35) : 0, 0.2);

  /* the rod working under load: a stick-slip creak, irregular, its rate and level rising as
     the tension closes on the line's rating */
  {
    const load = fight.on ? fight.tension / Math.max(0.1, fight.lineKg) : cont.creak;
    const over = clamp((load - 0.5) / 0.55, 0, 1);
    creakT -= dt;
    if (over > 0.02 && creakT <= 0) {
      creakT = rand(0.5, 1.4) / (0.35 + over * 2.4);
      play(T('creak' + ((Math.random() * 3) | 0)), { gain: 0.035 + over * 0.13, bus: fightBus, pan: rand(-0.25, 0.25) });
    }
  }

  /* the fight's tension bed: a low root with a fifth over it, breathing, in the mix only
     while a fish is on and climbing as the fight nears its end */
  const bed = ensure('bed', () => {
    // soft: low-passed so it is felt under the water sounds rather than heard as a synth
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
    tensionBus.gain.setTargetAtTime(0.05 * excite * breath, now, 0.5);
    bed.voices[3].o.frequency.setTargetAtTime(bed.voices[3].base * (1 + excite * 0.05), now, 0.8);
  } else if (endHold <= 0) {
    excite = excite * Math.max(0, 1 - dt * 0.3);
    if (nodes.bed) tensionBus.gain.setTargetAtTime(0.004 * excite, now, 1.4);
  }

  /* duck the place under a fish that is taking line, and lift it again slowly */
  {
    const activity = fight.on ? clamp(payRate / 5 + (cont.reel > 0.2 ? 0.25 : 0) + (cont.cut > 0.3 ? 0.2 : 0), 0, 1) : 0;
    const target = 1 - 0.38 * activity;
    duck.gain.setTargetAtTime(target, now, target < duckCur ? 0.15 : 0.7);
    duckCur = target;
  }

  // a heartbeat when the line is close to breaking
  if (cont.heart > 0.05) {
    heartPhase += dt * (1.1 + cont.heart * 0.9);
    if (heartPhase > 1) {
      heartPhase -= 1;
      for (const [d, k] of [[0, 1], [0.16, 0.7]]) {
        const t = now + d;
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        const g = ctx.createGain(); env(g, t, 0.004, 0.2 * cont.heart * k, 0.14);
        o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.2);
      }
    }
  } else heartPhase = 0.8;
}
let dragAcc = 0, runT = 0, vPrev = 0, cutT = 0, boilT = 0, behPrev = null;

/* What the angler is holding, set by the game each frame (see setRig). Clicks per metre is
   geometry: 100 cm / spool circumference x teeth on the click ring.
   spin  2500: 14.8 cm round, ~12 teeth -> 81 clicks/m, light bright pawl, washers audible.
   bait  low-profile: ~10.5 cm round, ~8 coarse teeth -> 76/m, heavy pawl, the free-spool
         clicker rather than the drag, so it is louder and rattles.
   conv  lever/star drag: no pawl at all, only the carbon stack groaning.
   fly   a click-pawl fly reel: ~22 cm round, 12 teeth -> 54/m, heavy and loud.
   none  a pole: no reel, no drag. */
/* What the line itself does in the water. Braid is rough and tears a bright, dry, dense
   bed of fine bubbles with real spray; mono is smooth and thicker, so it is lower and
   softer, more cut than hiss; a fly line is fat and coated — a slow, low wash with big
   droplets and almost no fizz. `zip` is how much the line sings at speed: braid, with its
   rough woven surface, is the only one that really does. */
const LINEKIND = {
  braid: { tex: 'rip', rate: 1, lp: [3000, 3800], rip: 0.16, fizz: 0.035, wash: 0.075, drops: 0.055, zip: 0.3, zipQ: 3.2, zipV: 2.0 },
  mono: { tex: 'ripMono', rate: 1, lp: [1700, 2200], rip: 0.15, fizz: 0.014, wash: 0.1, drops: 0.05, zip: 0.12, zipQ: 2.2, zipV: 3.0 },
  fly: { tex: 'ripFly', rate: 1, lp: [1100, 1500], rip: 0.17, fizz: 0.008, wash: 0.14, drops: 0.075, zip: 0.05, zipQ: 1.8, zipV: 3.6 }
};
const RIGS = {
  spin: { perM: 81, teeth: 1, heavy: 0, gain: 0.05, groan: 0.05 },
  bait: { perM: 76, teeth: 1, heavy: 1, gain: 0.07, groan: 0.03 },
  conv: { perM: 0, teeth: 0, heavy: 1, gain: 0, groan: 0.13 },
  fly: { perM: 54, teeth: 1, heavy: 1, gain: 0.075, groan: 0.015 },
  none: { perM: 0, teeth: 0, heavy: 0, gain: 0, groan: 0 }
};

/* how a fight ends, in the bed under it: a landed fish lets it rise to the fifth and breathe
   out; a lost one sags a whole tone and is gone in a second — the air going out of it */
function fightEnd(lost) {
  if (!ctx || !nodes.bed) return;
  const now = ctx.currentTime;
  for (const v of nodes.bed.voices) {
    const f = v.o.frequency.value;
    v.o.frequency.cancelScheduledValues(now); v.o.frequency.setValueAtTime(f, now);
    v.o.frequency.exponentialRampToValueAtTime(f * (lost ? 0.89 : 1.5), now + (lost ? 0.9 : 1.6));
    // and back where it was once it is silent, ready for the next fish
    v.o.frequency.setTargetAtTime(v.base, now + 3.5, 0.1);
  }
  tensionBus.gain.cancelScheduledValues(now); tensionBus.gain.setValueAtTime(tensionBus.gain.value, now);
  if (lost) tensionBus.gain.setTargetAtTime(0, now + 0.15, 0.3);
  else { tensionBus.gain.linearRampToValueAtTime(tensionBus.gain.value * 1.3 + 0.004, now + 0.4); tensionBus.gain.setTargetAtTime(0, now + 0.5, 0.7); }
  excite = 0; endHold = 3;
}
let endHold = 0;
const LOST = new Set(['snap', 'unhook', 'spooled', 'straighten', 'lurker']);
bus.on('result', (why) => { if (LOST.has(why)) fightEnd(true); });
bus.on('landed', () => fightEnd(false));

/* one-shots that belong to the fight */
export const fightSfx = {
  run(power = 1) {
    // a low underwater swoosh as the fish bolts
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.25); f.frequency.exponentialRampToValueAtTime(180, t + 0.8);
    const g = ctx.createGain(); env(g, t, 0.05, 0.2 * Math.min(1.3, power), 0.8);
    s.connect(f); f.connect(g); g.connect(fightBus); s.start(t); s.stop(t + 1);
  },
  /* a fish rolling at the top: it takes air, the film closes over it */
  gulp() { play(T('wallow'), { gain: 0.18, bus: fightBus, rate: rand(0.9, 1.1) }); },
  zip(len = 0.6) {
    // line peeling off the spool on the cast
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 4;
    f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(1600, t + len);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + len + 0.05);
  },
  thrash(size = 0.5) {
    play(splashBuf(0.9), { gain: 0.12 + size * 0.28, bus: fightBus, rate: 1.1 - size * 0.2, pan: rand(-0.4, 0.4) });
    setTimeout(() => sfx.splash(0.2 + size * 0.3), 120 + Math.random() * 120);
  }
};
