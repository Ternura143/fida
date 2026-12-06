/* A generative score that follows the fishing. Everything is synthesised:
   - calm: a guzheng-like pluck (Karplus–Strong) wandering a pentatonic scale over a soft
     pad, with a bamboo-flute phrase now and then; sparser and lower at night;
   - bite: the pad drops away, a low drone swells, a held breath;
   - fight: taiko on the beat, a fast plucked ostinato in a minor mode, tempo rising with
     the tension on the line;
   - win: a bright run up the scale and a gong;
   - lost: the ostinato falls away down the scale over a sinking low note, and the place
     comes back.
   The fight builds: it starts with a heartbeat drum and a quiet ostinato and adds voices as
   the excitement rises (a run, line leaving the spool, the fish near the end), and the whole
   score steps back a little while the drag is screaming so the reel is heard.
   The mood crossfades; nothing loops audibly because every bar is rolled fresh. */

import { audioCtx, setFightState, setRig, fightMix } from './audio_slimshi.js';
import { clamp, rand, pick, bus as events } from './core_slimshi.js';

const LOST = new Set(['snap', 'unhook', 'spooled', 'straighten', 'lurker']);

const MAJ = [0, 2, 4, 7, 9];          // gong-shang-jue-zhi-yu
const MIN = [0, 3, 5, 7, 10];
const ROOT = 50;                       // D3
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createMusic() {
  const M = { mood: 'calm', target: 'calm', tension: 0, excite: 0, night: 0, on: true, vol: 0.4 };
  let A = null, bus = null, rev = null, padBus = null, next = 0, beat = 0, bar = 0, pads = [], drone = null, timer = null, breathBuf = null;

  function init() {
    const a = audioCtx();
    if (!a || A) return !!A;
    A = a.ctx;
    bus = A.createGain(); bus.gain.value = M.on ? M.vol : 0;
    // a simple reverb from a decaying noise impulse
    rev = A.createConvolver();
    const len = A.sampleRate * 2.6, ir = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    rev.buffer = ir;
    const wet = A.createGain(); wet.gain.value = 0.35;
    rev.connect(wet); wet.connect(bus);
    // nothing in the score belongs below ~65 Hz; a steep high-pass keeps it from adding a hum
    const hp1 = A.createBiquadFilter(); hp1.type = 'highpass'; hp1.frequency.value = 65; hp1.Q.value = 0.7;
    const hp2 = A.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 65; hp2.Q.value = 0.7;
    bus.connect(hp1); hp1.connect(hp2); hp2.connect(a.master);
    padBus = A.createGain(); padBus.gain.value = 0; padBus.connect(bus); padBus.connect(rev);
    timer = setInterval(schedule, 90);
    return true;
  }

  /* guzheng-ish pluck. Karplus–Strong computed in JS into a buffer, once per note and
     brightness: a Web Audio feedback loop through a DelayNode is clamped to at least one
     render quantum (128 samples), which drags every note down to a ~40 Hz buzz. */
  const plucks = new Map();
  function pluckBuffer(m, bright) {
    const key = `${m}|${bright > 0.65 ? 1 : 0}`;
    if (plucks.has(key)) return plucks.get(key);
    const sr = A.sampleRate, f = hz(m);
    const len = Math.floor(sr * 2.6);
    const buf = A.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const P = sr / f - 0.5, N = Math.floor(P), frac = P - N;      // the averaging adds half a sample of delay
    const ring = new Float32Array(N + 2);
    for (let i = 0; i < ring.length; i++) ring[i] = Math.random() * 2 - 1;
    // the averaging loop keeps DC almost forever, so a random excitation with a non-zero mean
    // turns every note into a low thump at its start and end: remove the mean first
    let mean = 0; for (let i = 0; i < ring.length; i++) mean += ring[i]; mean /= ring.length;
    for (let i = 0; i < ring.length; i++) ring[i] -= mean;
    // decay per period so high notes do not ring forever and low ones not too short
    const decay = Math.pow(0.001, 1 / (f * (2.2 - (m - 50) * 0.02)));
    const mix = bright > 0.65 ? 0.35 : 0.5;          // more averaging = darker tone
    let idx = 0, prev = 0;
    for (let i = 0; i < len; i++) {
      const a = ring[idx], b = ring[(idx + 1) % ring.length];
      const v = (a * (1 - frac) + b * frac);
      const y = ((1 - mix) * v + mix * prev) * decay;
      prev = v;
      ring[idx] = y;
      out[i] = v;
      idx = (idx + 1) % ring.length;
    }
    // a soft attack click removed, and a slight fade at the very end
    for (let i = 0; i < 64; i++) out[i] *= i / 64;
    for (let i = 0; i < 2000; i++) out[len - 1 - i] *= i / 2000;
    plucks.set(key, buf);
    return buf;
  }
  function pluck(m, t, vel = 0.5, bright = 0.6) {
    const src = A.createBufferSource();
    src.buffer = pluckBuffer(m, bright);
    const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800 + bright * 4000;
    const out = A.createGain(); out.gain.value = vel * 0.32;
    const pan = A.createStereoPanner(); pan.pan.value = clamp((m - 62) / 24, -0.6, 0.6);
    src.connect(lp); lp.connect(out); out.connect(pan); pan.connect(bus); pan.connect(rev);
    src.start(t);
  }

  /* bamboo flute: a sine with breath, a slow vibrato and a soft attack */
  function flute(m, t, dur) {
    const o = A.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m);
    const v = A.createOscillator(); v.frequency.value = 5.2; const vg = A.createGain(); vg.gain.value = hz(m) * 0.008;
    v.connect(vg); vg.connect(o.frequency);
    const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.18); g.gain.setValueAtTime(0.08, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    // breath: band-passed noise riding the note
    if (!breathBuf) { const len = A.sampleRate * 2; breathBuf = A.createBuffer(1, len, A.sampleRate); const d = breathBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    const nb = A.createBufferSource(); nb.buffer = breathBuf; nb.loop = true;
    const bp = A.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = hz(m) * 2; bp.Q.value = 3;
    const ng = A.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.02, t + 0.1); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    nb.connect(bp); bp.connect(ng); ng.connect(bus); ng.connect(rev);
    o.connect(g); g.connect(bus); g.connect(rev);
    o.start(t); v.start(t); nb.start(t); o.stop(t + dur + 0.05); v.stop(t + dur + 0.05); nb.stop(t + dur + 0.05);
  }

  /* taiko: a pitched thump plus a slap */
  function drum(t, vel = 0.6, low = true) {
    const o = A.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(low ? 130 : 200, t); o.frequency.exponentialRampToValueAtTime(low ? 62 : 100, t + 0.16);
    const g = A.createGain(); g.gain.setValueAtTime(vel * 0.55, t); g.gain.exponentialRampToValueAtTime(0.0008, t + (low ? 0.38 : 0.22));
    o.connect(g); g.connect(bus); g.connect(rev);
    o.start(t); o.stop(t + 0.6);
    const n = A.createBufferSource(); const len = Math.floor(A.sampleRate * 0.05); const b = A.createBuffer(1, len, A.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    n.buffer = b; const hp = A.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 900; const ng = A.createGain(); ng.gain.value = vel * 0.25;
    n.connect(hp); hp.connect(ng); ng.connect(bus); n.start(t);
  }

  /* gong: inharmonic partials with a long, slightly rising-then-falling shimmer */
  function gong(t) {
    for (const [r, a, dcy] of [[1, 0.25, 6], [1.48, 0.12, 4.5], [2.1, 0.08, 3.5], [2.76, 0.06, 2.8], [3.9, 0.04, 2]]) {
      const o = A.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(82 * r, t); o.frequency.linearRampToValueAtTime(82 * r * 1.01, t + 0.6); o.frequency.linearRampToValueAtTime(82 * r * 0.995, t + dcy);
      const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dcy);
      o.connect(g); g.connect(bus); g.connect(rev); o.start(t); o.stop(t + dcy + 0.1);
    }
  }

  /* pad: two slow detuned voices per chord tone, filtered */
  function setPad(notes, level, when) {
    for (const p of pads) { p.g.gain.setTargetAtTime(0.0001, when, 1.2); p.o.stop(when + 6); }
    pads = [];
    for (const m of notes) for (const det of [-3, 3]) {
      // a soft pad: triangle voices, an octave up from the written chord, gently filtered
      const o = A.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(Math.max(m + 12, 52)); o.detune.value = det;
      const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.Q.value = 0.3;
      const g = A.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(level, when, 1.6);
      o.connect(f); f.connect(g); g.connect(padBus);
      o.start(when);
      pads.push({ o, g });
    }
  }

  function scaleNote(scale, deg, oct = 0) {
    const n = scale.length;
    const o = Math.floor(deg / n);
    return ROOT + scale[((deg % n) + n) % n] + 12 * (o + oct);
  }

  let melDeg = 5, warmIdx = 0;
  const WARM_NOTES = [];
  for (let d = 0; d <= 14; d++) {
    WARM_NOTES.push([scaleNote(MIN, d, 0), 0], [scaleNote(MIN, d, 0), 1], [scaleNote(MAJ, d, 0), 1]);
  }
  function schedule() {
    if (!A || A.state !== 'running') return;
    if (M.mood === 'calm' && warmIdx < WARM_NOTES.length) {
      while (warmIdx < WARM_NOTES.length) {
        const [wm, wb] = WARM_NOTES[warmIdx++];
        const wk = `${wm}|${wb}`;
        if (!plucks.has(wk)) { pluckBuffer(wm, wb ? 0.9 : 0.4); break; }
      }
    }
    const now = A.currentTime;
    if (next < now) next = now + 0.05;
    // crossfade the mood
    if (M.mood !== M.target) {
      M.mood = M.target;
      bar = 0; beat = 0;
      if (M.mood === 'calm') { padBus.gain.setTargetAtTime(M.night > 0.5 ? 0.05 : 0.08, now, 2); setPad([ROOT - 12, ROOT - 5, ROOT + 4], 0.05, now); }
      if (M.mood === 'bite') { padBus.gain.setTargetAtTime(0.03, now, 0.4); setPad([ROOT - 12, ROOT - 5], 0.06, now); }
      if (M.mood === 'fight') { padBus.gain.setTargetAtTime(0.05, now, 0.5); setPad([ROOT - 12, ROOT - 9, ROOT - 5], 0.05, now); }
      if (M.mood === 'win') { padBus.gain.setTargetAtTime(0.09, now, 0.3); setPad([ROOT, ROOT + 4, ROOT + 7, ROOT + 12], 0.05, now); winT = 0; }
      if (M.mood === 'lost') { padBus.gain.setTargetAtTime(0.04, now, 0.8); setPad([ROOT - 12, ROOT - 9], 0.04, now); lostT = 0; sink(now); }
    }
    while (next < now + 0.25) {
      const t = next;
      if (M.mood === 'calm') {
        const spb = 60 / (M.night > 0.5 ? 52 : 64) / 2;      // eighth notes
        const dens = M.night > 0.5 ? 0.18 : 0.3;
        if (Math.random() < dens) {
          melDeg = clamp(melDeg + pick([-2, -1, -1, 1, 1, 2, 0, 3, -3]), 0, 11);
          pluck(scaleNote(MAJ, melDeg, M.night > 0.5 ? -1 : 0), t, rand(0.25, 0.5), 0.5);
          if (Math.random() < 0.18) pluck(scaleNote(MAJ, melDeg - 5, M.night > 0.5 ? -1 : 0), t + spb * 0.5, 0.2, 0.3);   // a grace note below
        }
        if (beat % 32 === 0 && Math.random() < 0.35 && M.night < 0.5) flute(scaleNote(MAJ, pick([7, 8, 9, 10]), 0), t, rand(1.6, 3));
        if (beat % 64 === 0) setPad(pick([[ROOT - 12, ROOT - 5, ROOT + 4], [ROOT - 15, ROOT - 8, ROOT + 2], [ROOT - 10, ROOT - 3, ROOT + 7]]), 0.05, t);
        next += spb; beat++;
      } else if (M.mood === 'bite') {
        const spb = 0.5;
        if (beat % 4 === 0) pluck(ROOT - 12, t, 0.18, 0.2);
        next += spb; beat++;
      } else if (M.mood === 'fight') {
        // e: the excitement, 0..1. Tempo, density and register all follow it
        const e = M.excite;
        const bpm = 104 + e * 34 + M.tension * 12;
        const spb = 60 / bpm / 2;
        const step = beat % 8;
        if (step === 0) drum(t, 0.3 + e * 0.35, true);
        if ((step === 3 || step === 6) && e > 0.3) drum(t, 0.22 + e * 0.3, true);
        if (step === 4 && e > 0.45) drum(t, 0.2 + e * 0.15, false);
        if (e > 0.75 && step % 2 === 1) drum(t, 0.1 + (e - 0.75) * 0.3, false);
        // ostinato in the minor mode, climbing with the tension; sparse at first
        const deg = [0, 2, 3, 2, 4, 3, 2, 1][step] + Math.round(M.tension * 2 + e * 2);
        if (e > 0.35 || step % 2 === 0) pluck(scaleNote(MIN, deg, 0), t, 0.12 + e * 0.22, 0.45 + e * 0.35);
        if (step === 0 && bar % 2 === 1 && e > 0.5) pluck(scaleNote(MIN, deg + 5, 0), t, 0.2 + e * 0.15, 0.9);
        next += spb; beat++; if (step === 7) bar++;
      } else if (M.mood === 'lost') {
        // the ostinato's last notes, slowing and falling, then the place again
        if (lostT < 5) pluck(scaleNote(MIN, 4 - lostT, 0), t, 0.22 - lostT * 0.03, 0.4);
        lostT++;
        next += 0.24 + lostT * 0.05;
        if (lostT > 12) M.target = 'calm';
      } else if (M.mood === 'win') {
        if (winT < 9) { pluck(scaleNote(MAJ, 5 + winT, 0), t, 0.45, 0.9); if (winT === 0) gong(t); }
        winT++;
        next += 0.09;
        if (winT > 40) M.target = 'calm';
      }
    }
  }
  let winT = 0, lostT = 0;
  /* a lost fish: one low note bending down a tone as it fades — the air going out */
  function sink(t) {
    const o = A.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(hz(ROOT - 12), t); o.frequency.exponentialRampToValueAtTime(hz(ROOT - 14), t + 1.8);
    const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(250, t + 2);
    const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(f); f.connect(g); g.connect(bus); g.connect(rev); o.start(t); o.stop(t + 2.3);
  }

  M.update = (dt, game) => {
    // the sound effects need the fight's numbers too (line paid out, how near the end): this
    // is the one place that sees the game every frame after the fight has stepped
    const m = game.mode, f = m && m.fight;
    /* the tackle, for the sound of the drag and of the line in the water: a pole has no reel,
       a jigging outfit is a conventional lever drag, a fly reel is a loud click pawl, and
       everything else is what the tackle box says. 台钓 and ice fishing are mono, the rest
       braid (fly is a coated line, which sounds different again). */
    const tk = m && m.tackle, rk = tk && tk.reel ? tk.reel.kind : 'spin';
    const id = game.modeId;
    setRig(id === 'tai' ? 'none' : id === 'fly' ? 'fly' : rk,
      tk && tk.reel ? tk.reel.size || 1 : 1,
      id === 'tai' || id === 'ice' ? 'mono' : id === 'fly' ? 'fly' : 'braid');
    const fighting = !!(f && m && (m.state === 'fight' || m.state === 'hand' || m.state === 'landing') && game.state === 'play');
    setFightState(fighting ? { paid: f.paid || 0, tension: f.tension || 0, lineKg: f.lineKg || 1, near: f.close || 0, t: f.t || 0, behaviour: f.behaviour, kg: f.c ? f.c.weightKg : f.kg || 0 } : null);
    if (!init()) return;
    M.night = game.sky ? game.sky.current.night : 0;
    let target = 'calm';
    if (game.state === 'reveal') target = M.mood === 'win' || M.target === 'win' ? 'win' : 'calm';
    else if (fighting && m.state !== 'landing' || (m && m.state === 'hand' && f)) { target = 'fight'; M.tension = clamp(f.tension / f.lineKg * 1.3, 0, 1); }
    else if (fighting) target = 'fight';
    else if (m && (m.state === 'bite' || (m.signal && ['dun', 'hei', 'song'].includes(m.signal.type)) || (m.rise && m.rise.phase === 'up'))) target = 'bite';
    if (M.target !== 'win' && !(M.target === 'lost' && target === 'calm')) M.target = target;
    const mix = fightMix();
    M.excite = mix.excite;
    // step back while line is pouring off the spool, so the drag is what you hear
    const under = 1 - 0.3 * clamp(mix.pay / 4, 0, 1);
    bus.gain.setTargetAtTime(M.on ? M.vol * under * (game.view === 'aquarium' ? 0.6 : 1) : 0, A.currentTime, under < 0.95 ? 0.2 : 0.8);
  };
  events.on('result', (why) => { if (LOST.has(why) && (M.mood === 'fight' || M.target === 'fight')) M.target = 'lost'; });
  M.win = () => { M.target = 'win'; };
  M.setOn = (on) => { M.on = on; };
  return M;
}
