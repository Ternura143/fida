/* The fishing line, one model for every method.

   A line is a rope of a known length between the rod's tip-top and the terminal end (a float, a
   lure's tie, a fish's jaw). Its shape is worked out, not eased toward a guess:
   - length: line.length is the line that is out — the mode's one number for it (spool count,
     cast distance, fish distance). The drawn rope has exactly that length (points are spaced
     by arc length); only a line pulled tighter than its length can be is drawn straight, and
     then it reports the stretch.
   - hanging: between two points a rope of given length hangs as a catenary. The load is its
     weight plus the wind on it, so a slack line bows downwind as well as down; under load
     (length close to the span) the same maths draws it straight.
   - tension: line.loadKg — when a mode knows the pull (a fight), the length follows from it: a
     line of weight w per metre held at T sags w·s²/8T at mid-span, so what the player sees
     sags exactly as much as the fight's tension number says.
   - water: from the tip to where the line goes in, then under the water to the end with a
     belly of its own; slack that reaches the surface lies on the film, and the length it would
     have hung with curls into the S-bends a floating line makes on water.
   - contact: the bed and banks (groundAt), solid tops it cannot pass through (solidTop: decks,
     platform edges, rocks), and colliders (spheres, capsules, or a function — the hull, the
     ice bore). Points pushed by a contact are then re-spaced so the length holds.
   - motion: the shape is kept as offsets from the straight chord, and only the offsets are
     eased (fast when a line comes tight, slower when it falls slack). The ends follow the rod
     tip and the lure exactly every frame; a change of state changes the target shape, never
     the drawn points in one jump. Frame-rate independent (exponential easing in dt).

   step(dt, a, b, { time }): a — the tip-top's ring, b — the terminal end. Returns the line's
   direction at the tip. */

import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const UPV = new THREE.Vector3(0, 1, 0);
const T0 = new THREE.Vector3(), T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), T3 = new THREE.Vector3(), T4 = new THREE.Vector3();

/* sinh(z) = k·z for z > 0 (k ≥ 1): Newton from the right of the root on a convex function */
function solveZ(k) {
  if (k < 1 + 1e-9) return 1e-4;
  k = Math.min(k, 1e8);
  let z = k < 3 ? Math.sqrt(6 * (k - 1)) : Math.log(2 * k) + Math.log(Math.log(2 * k));
  z = Math.max(z, Math.acosh(k) + 1e-3);
  for (let i = 0; i < 40; i++) {
    const f = Math.sinh(z) - k * z, d = Math.cosh(z) - k;
    const nz = z - f / Math.max(1e-9, d);
    if (!(nz > 0)) { z *= 0.5; continue; }
    if (Math.abs(nz - z) < 1e-9 * z) { z = nz; break; }
    z = nz;
  }
  return z;
}

/* A rope of length len hanging from a to b under a uniform load along `down` (unit): returns
   { at(S, out) — the point S metres along it from a; sag — how far it falls below the chord }.
   A rope no longer than the chord is straight (at() runs along the chord, clamped to b). */
const CAT = { a: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3(), e1: new THREE.Vector3() };
export function catenary(a, b, len, down, store = {}) {
  const o = store;
  o.a = (o.a || new THREE.Vector3()).copy(a); o.b = (o.b || new THREE.Vector3()).copy(b);
  o.d = (o.d || new THREE.Vector3()).copy(down); o.e1 = o.e1 || new THREE.Vector3();
  o.len = len;
  const C = T0.subVectors(b, a);
  const chord = C.length();
  o.chord = chord;
  o.straight = !(len > chord * 1.00002) || chord < 1e-6;
  o.sag = 0;
  if (o.straight) {
    o.at = (S, out) => out.lerpVectors(o.a, o.b, chord > 1e-9 ? clamp(S / chord) : 0);
    return o;
  }
  const vd = C.dot(down);
  const Hh = T1.copy(C).addScaledVector(down, -vd);
  let h = Hh.length();
  if (h < 1e-4) {
    o.e1.set(1, 0, 0).addScaledVector(down, -down.x);
    if (o.e1.lengthSq() < 1e-6) o.e1.set(0, 0, 1).addScaledVector(down, -down.z);
    o.e1.normalize(); h = 1e-4;
  } else o.e1.copy(Hh).multiplyScalar(1 / h);
  const v = -vd;                                   // b's height over a, against the load
  const r = Math.sqrt(Math.max(1e-12, len * len - v * v));
  const z = solveZ(r / h);
  const A = h / (2 * z);
  const x0 = h / 2 - A * Math.asinh(v / (2 * A * Math.sinh(z)));
  const s0 = Math.sinh(-x0 / A), c0 = Math.cosh(-x0 / A);
  o.at = (S, out) => {
    const x = x0 + A * Math.asinh(clamp(S, 0, len) / A + s0);
    const y = A * (Math.cosh((x - x0) / A) - c0);
    return out.copy(o.a).addScaledVector(o.e1, x).addScaledVector(o.d, -y);
  };
  // the sag: the furthest the curve falls below the chord (sampled)
  let sag = 0;
  for (let j = 1; j < 24; j++) {
    const x = x0 + A * Math.asinh(len * j / 24 / A + s0);
    const y = A * (Math.cosh((x - x0) / A) - c0);
    sag = Math.max(sag, v * (x / h) - y);
  }
  o.sag = sag;
  return o;
}

/* Points i0..i1 of out[] along a rope (see catenary), spaced by equal arc length. Returns the sag. */
export function hangRope(a, b, len, down, out, i0, i1) {
  const n = i1 - i0;
  if (n <= 0) { out[i0].copy(a); return 0; }
  const c = catenary(a, b, len, down, CAT);
  const L = c.straight ? c.chord : len;
  for (let j = 0; j <= n; j++) c.at(L * j / n, out[i0 + j]);
  out[i0].copy(a); out[i1].copy(b);
  return c.sag;
}

/* how long a line of weight w (kgf/m) must be to hang at tension T (kgf) over a span s:
   mid-span sag d = w·s²/8T, and a shallow catenary is s + 8d²/3s long */
export function lengthAtLoad(span, T, w) {
  const d = Math.min(span * 0.35, w * span * span / (8 * Math.max(0.004, T)));
  return span + 8 * d * d / (3 * Math.max(1e-3, span));
}

/* 10-metre 5-colour PE braid with 5 m midpoint bands and 1 m fine tick marks.
   Arc-length origin `s = 0` is pinned at the terminal tackle end (lure / sinker / swivel):
     0..10 m   Pearl White      10..20 m  Vivid Yellow     20..30 m  Coral Vermilion
     30..40 m  Emerald Green    40..50 m  Cobalt Blue      (cycles every 50 m)
   As line pays out (`L` increases), `s = 0` stays fixed on the lure while new colour bands
   emerge from the reel spool (`s = L + rodGuideLen`), travel up every guide (`L + rodGuideLen .. L`),
   exit the tip-top ring (`s = L`), and push out across the water. */
export const PE_BANDS = [
  [0.96, 0.95, 0.90],
  [1.00, 0.80, 0.16],
  [1.00, 0.34, 0.20],
  [0.22, 0.84, 0.48],
  [0.26, 0.62, 1.00]
];
const BAND_M = 10;
const WHITE_C = new THREE.Color(0xffffff);

export function peBraidColor(sFromEnd, outRGB, offset = 0, { withMarks = true, smoothEdge = 0.14 } = {}) {
  const s = Math.max(0, Number.isFinite(sFromEnd) ? sFromEnd : 0);
  const nB = PE_BANDS.length;
  const bandF = s / BAND_M;
  const idx = ((Math.floor(bandF) % nB) + nB) % nB;
  const frac = bandF - Math.floor(bandF);              // 0..1 inside this 10 m band
  const inBandM = frac * BAND_M;                       // 0..10 m
  const c0 = PE_BANDS[idx];
  let r = c0[0], g = c0[1], b = c0[2];
  // Smooth blend across 10 m colour boundaries (wider on spool surface, crisp on line)
  if (smoothEdge > 0 && BAND_M - inBandM < smoothEdge) {
    const c1 = PE_BANDS[(idx + 1) % nB];
    const t = clamp(1 - (BAND_M - inBandM) / smoothEdge, 0, 1);
    const u = t * t * (3 - 2 * t);
    r += (c1[0] - r) * u; g += (c1[1] - g) * u; b += (c1[2] - b) * u;
  }
  if (withMarks && s > 0.28) {
    // 5-metre midpoint double-contrast mark (black-white-black signature on Japanese PE line)
    const d5 = Math.abs(inBandM - 5.0);
    if (d5 < 0.13) {
      if (d5 < 0.042) {
        r = r * 0.18 + 0.82; g = g * 0.18 + 0.82; b = b * 0.18 + 0.82;
      } else {
        r *= 0.16; g *= 0.16; b *= 0.18;
      }
    } else {
      // 1-metre fine graduation tick marks (at 1, 2, 3, 4, 6, 7, 8, 9 m)
      const nearestM = Math.round(inBandM);
      if (nearestM >= 1 && nearestM <= 9 && nearestM !== 5) {
        const d1 = Math.abs(inBandM - nearestM);
        if (d1 < 0.055) {
          const k = 0.22 + 0.78 * (d1 / 0.055);
          r *= k; g *= k; b *= k;
        }
      }
    }
  }
  if (outRGB && outRGB.isColor) {
    outRGB.setRGB(r, g, b);
    return outRGB;
  }
  outRGB[offset] = r; outRGB[offset + 1] = g; outRGB[offset + 2] = b;
  return outRGB;
}

function bandOf(sFromEnd, arr, o) {
  peBraidColor(sFromEnd, arr, o, { withMarks: true, smoothEdge: 0.12 });
}

export function createLine({ points = 64, color = 0xe8efe8, opacity = 0.85, weight = 0.00012 } = {}) {
  const N = points;
  const p = Array.from({ length: N }, () => new THREE.Vector3());
  const goal = Array.from({ length: N }, () => new THREE.Vector3());
  const off = Array.from({ length: N }, () => new THREE.Vector3());
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage));
  // the line is drawn as a braid in coloured bands (see bandOf), so the material takes vertex
  // colours; the base colour tints the whole thing (a dark line at dusk)
  const rgb = new Float32Array(N * 3);
  const colAttr = new THREE.BufferAttribute(rgb, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('color', colAttr);
  const baseTint = new THREE.Color(color).lerp(WHITE_C, 0.86);
  const mat = new THREE.LineBasicMaterial({ color: baseTint, vertexColors: true, transparent: true, opacity, fog: true });
  const mesh = new THREE.Line(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const cumArc = new Float32Array(N);
  const E = new THREE.Vector3(), Hd = new THREE.Vector3(), Es = new THREE.Vector3(), down = new THREE.Vector3(), downW = new THREE.Vector3();
  const lastA = new THREE.Vector3(), lastB = new THREE.Vector3();
  let primed = false, wasWet = false;
  const CA = {}, CW = {};
  const line = {
    mesh, p, N, length: 6, waterY: 0, tension: 0, pinEnd: true, pinStart: true, sink: false,
    heightAt: null, wind: new THREE.Vector3(0.6, 0, 0.2), current: null,
    weight,                      // kgf per metre in air (line weight plus a share of the wind's drag)
    loadKg: null,                // when set: the pull on the line (kgf); length follows from it
    groundAt: null,              // (x, z) => bed / bank height, or null
    solidTop: null,              // (x, z, y) => the top of a solid the point is inside, or null
    colliders: [],               // { c, r } spheres, { a, b, r } capsules, { fn(p) } custom
    floatOnFilm: true,           // slack that reaches the water lies on it (floating mono, braid)
    sunkDepth: 0.06,             // a sunk line (floatOnFilm false) lies this far under the film
    sag: 0, slack: 0, drawn: 0, stretch: 0, onFilm: 0,
    reset(a, b) { for (let i = 0; i < N; i++) { p[i].lerpVectors(a, b, i / (N - 1)); off[i].set(0, 0, 0); } primed = false; wasWet = false; },
    // a change of tackle (another rod, another rig): the next frame takes its shape at once
    snap() { primed = false; wasWet = false; },
    step(dt, a, b, { time = 0 } = {}) {
      if (!Number.isFinite(a.x + a.y + a.z + b.x + b.y + b.z)) return T4.set(0, -1, 0);
      const wyAt = (x, z) => (line.heightAt ? line.heightAt(x, z, time) : line.waterY);
      const span = a.distanceTo(b);
      // the one length: from the tension when a fight knows it, from the mode otherwise
      if (line.loadKg != null) line.length = lengthAtLoad(span, line.loadKg, line.weight * 1.6);
      const L = Math.max(0.02, line.length);
      const slack = Math.max(0, L - span);
      line.slack = slack;
      line.tension = clamp(1 - slack / 0.25, 0, 1);
      line.stretch = Math.max(0, span - L);
      const wyB = wyAt(b.x, b.z), wyA = wyAt(a.x, a.z);
      const depthB = wyB - b.y;
      const wet = depthB > 0.005 && a.y > wyA;
      // ---- where the line goes in ----
      let airEnd = b, la = span, lw = 0;
      if (wet) {
        const tStraight = clamp((a.y - wyA) / Math.max(1e-4, a.y - b.y), 0, 1);
        E.lerpVectors(a, b, tStraight);
        // slack lets the line drop in nearer the end, on the side facing the rod
        Hd.subVectors(a, b); Hd.y = 0;
        const hl = Hd.length() || 1; Hd.multiplyScalar(1 / hl);
        const nearEnd = T3.copy(b).addScaledVector(Hd, Math.min(hl * 0.9, depthB * 0.7 + 0.1));
        E.lerp(nearEnd, clamp(slack / Math.max(0.5, span * 0.08), 0, 1));
        E.y = wyAt(E.x, E.z);
        // the entry slides along the surface instead of jumping (a line cuts through water)
        if (!primed || !wasWet) Es.copy(E); else Es.lerp(E, 1 - Math.exp(-6 * dt));
        Es.y = wyAt(Es.x, Es.z);
        E.copy(Es);
        airEnd = E;
        la = a.distanceTo(E); lw = E.distanceTo(b);
      }
      wasWet = wet;
      // ---- the slack shared between the legs: a sinking line takes more of it under water ----
      let La = la, Lw = lw;
      if (wet) {
        const extra = Math.max(0, L - la - lw);
        const wShare = clamp(lw / Math.max(1e-3, la + lw), 0, 1) * (line.sink ? 0.85 : 0.45);
        Lw = lw + extra * wShare; La = la + extra * (1 - wShare);
      } else La = Math.max(L, la);
      // ---- the shape: a catenary in the air under weight and wind, another under the water
      // with the line's sinking and the current; the whole rope sampled at equal arc length, so
      // the surface crossing falls between points and nothing hops from one leg to the other ----
      const wv = line.wind;
      const windK = clamp((wv ? Math.hypot(wv.x, wv.z) : 0) * 0.55, 0, 1.6);
      down.set(0, -1, 0);
      if (wv && windK > 0) { T3.set(wv.x, 0, wv.z).normalize(); down.addScaledVector(T3, windK); down.normalize(); }
      const ca = catenary(a, airEnd, La, down, CA);
      const Lair = ca.straight ? ca.chord : La;
      let cw = null, Lwat = 0;
      if (wet) {
        downW.set(0, -1, 0);
        const cur = line.current;
        if (cur) { downW.x += cur.x * 0.8; downW.z += cur.z * 0.8; downW.normalize(); }
        cw = catenary(E, b, Math.max(Lw, lw), downW, CW);
        Lwat = cw.straight ? cw.chord : Math.max(Lw, lw);
      }
      const Ltot = Lair + Lwat;
      let iAir = N - 1;
      for (let i = 0; i < N; i++) {
        const S = Ltot * i / (N - 1);
        if (!cw || S <= Lair) ca.at(S, goal[i]);
        else { cw.at(S - Lair, goal[i]); if (iAir === N - 1) iAir = i - 1; }
      }
      line.sag = ca.sag;
      // slack that reaches the water lies on the film (a floating line) or a hand's width under it
      // (a sunk one: in water a line weighs an eighth of what it does in air, so it does not hang
      // on down); the length it would have hung curls into S-bends there instead
      line.onFilm = 0;
      {
        const lay = line.floatOnFilm ? 0.002 : -line.sunkDepth;
        let r0 = -1, r1 = -1;
        for (let i = 1; i <= iAir && i < N - 1; i++) {
          const g = goal[i], fy = wyAt(g.x, g.z) + lay;
          if (g.y < fy) { g.y = fy; if (r0 < 0) r0 = i; r1 = i; line.onFilm++; }
        }
        // the run that lies flat, with one point either side as its anchors
        if (r0 > 0 && line.onFilm > 2) curlOnFilm(goal, r0 - 1, Math.min(r1 + 1, N - 1), Lair / Math.max(1, iAir), wv, wyAt, lay);
      }
      // nothing under the film may rise out of it
      for (let i = iAir + 1; i < N - 1; i++) { const g = goal[i], wy = wyAt(g.x, g.z); if (g.y > wy - 0.004) g.y = wy - 0.004; }
      goal[0].copy(a); goal[N - 1].copy(b);
      // ---- motion: ease the shape (offsets from the chord), not the points ----
      // a line comes tight fast and falls slack slowly (it has to fall through the air); neither
      // faster than a line really moves sideways — a strike snaps it straight at a few metres a
      // second, not in a frame — so a slack belly is wiped out over several frames
      const tight = line.tension > 0.9 || line.stretch > 0;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        T3.lerpVectors(a, b, t);
        const o = T4.subVectors(goal[i], T3);
        if (!primed) off[i].copy(o);
        else {
          const falling = o.lengthSq() > off[i].lengthSq();
          const k = tight ? 40 : falling ? 7 : 22;
          const d = T2.subVectors(o, off[i]).multiplyScalar(1 - Math.exp(-k * dt));
          const vmax = (falling ? 4 : 7) * dt, dl = d.length();
          if (dl > vmax) d.multiplyScalar(vmax / dl);
          off[i].add(d);
        }
        p[i].copy(T3).add(off[i]);
      }
      primed = true;
      p[0].copy(a); if (line.pinEnd) p[N - 1].copy(b);
      // ---- contact ----
      contact(wyAt, iAir);
      // the length actually drawn
      let dl = 0;
      cumArc[0] = 0;
      for (let i = 1; i < N; i++) {
        dl += p[i].distanceTo(p[i - 1]);
        cumArc[i] = dl;
      }
      line.drawn = dl;
      // Keep base tint bright-neutral even if a mode resets material.color (e.g. sea rig switch)
      // so all five 10 m PE colours render vividly without green/dark channel crushing.
      if (mat.color.r < 0.78 || mat.color.g < 0.78 || mat.color.b < 0.78) mat.color.lerp(WHITE_C, 0.86);
      // ---- the buffer, with the singing vibration of a line under load ----
      line.t = (line.t || 0) + dt;
      const vib = line.vib || 0;
      const Lout = Math.max(0.02, line.length || 0);
      const invDl = dl > 1e-5 ? 1 / dl : 0;
      for (let i = 0; i < N; i++) {
        const kk = vib ? Math.sin(Math.PI * i / (N - 1)) * vib * Math.sin(line.t * 90 + i * 0.9) : 0;
        arr[i * 3] = p[i].x + kk; arr[i * 3 + 1] = p[i].y + kk * 0.7; arr[i * 3 + 2] = p[i].z;
        // Exact arc-length conservation: s = 0 is pinned at terminal end p[N-1] (lure/sinker),
        // s = Lout at p[0] (rod tip-top ring).
        const sFromEnd = invDl > 0 ? (dl - cumArc[i]) * invDl * Lout : Lout * (1 - i / Math.max(1, N - 1));
        bandOf(sFromEnd, rgb, i * 3);
      }
      geo.attributes.position.needsUpdate = true;
      colAttr.needsUpdate = true;
      // Synchronise shared arc-length origin with the active rodLine and reel spool automatically
      if (a && a._rodLine && a._rodLine.syncFromLine) a._rodLine.syncFromLine(Lout, line.tension);
      // the surface crossing: the first point under the film, and how fast it slides along it
      line.entryPrev.copy(line.entry);
      line.entryOnFilm = wet && iAir < N - 1;
      if (line.entryOnFilm) line.entry.copy(E);
      line.entrySpeed = line.entryOnFilm ? line.entry.distanceTo(line.entryPrev) / Math.max(1e-3, dt) : 0;
      lastA.copy(a); lastB.copy(b);
      return T4.subVectors(p[1], p[0]).normalize();
    },
    entry: new THREE.Vector3(), entryPrev: new THREE.Vector3(), entrySpeed: 0, entryOnFilm: false,
    setVisible(v) { mesh.visible = v; }
  };

  /* the S-bends of slack line lying on water: the run on the film gets a gentle sideways wave
     whose extra arc length is the length the run lost when it was laid flat */
  let curlTmp = [];
  function curlOnFilm(g, i0, i1, seg, wv, wyAt, lay = 0.002) {
    if (i1 - i0 < 3) return;
    let have = 0;
    for (let i = i0 + 1; i <= i1; i++) have += g[i].distanceTo(g[i - 1]);
    const want = seg * (i1 - i0);
    const excess = want - have;
    if (excess < 0.01) return;
    const run = T3.subVectors(g[i1], g[i0]); run.y = 0;
    const rl = run.length(); if (rl < 0.05) return;
    run.multiplyScalar(1 / rl);
    const side = T4.set(-run.z, 0, run.x);
    if (wv && side.dot(wv) < 0) side.negate();
    const bends = clamp(Math.round(rl / 1.6), 1, 4);
    // a sine of amplitude A over length l adds about (πkA)²/4l of arc
    const A = Math.min(rl * 0.22, rl / (Math.PI * bends) * 2 * Math.sqrt(excess / rl));
    // lay the bends, then correct the amplitude once (the arc they add goes as A²)
    const base = curlTmp.length >= g.length ? curlTmp : (curlTmp = g.map((v) => v.clone()));
    for (let i = i0; i <= i1; i++) base[i].copy(g[i]);
    let amp = A;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = i0 + 1; i < i1; i++) {
        const u = (i - i0) / (i1 - i0);
        g[i].copy(base[i]).addScaledVector(side, amp * Math.sin(Math.PI * bends * u));
        g[i].y = wyAt(g[i].x, g[i].z) + lay;
      }
      let got = 0;
      for (let i = i0 + 1; i <= i1; i++) got += g[i].distanceTo(g[i - 1]);
      const added = got - have;
      if (pass === 0 && added > 1e-4) amp = Math.min(rl * 0.3, amp * Math.sqrt(excess / added));
    }
  }

  /* push points out of what they cannot pass through, then re-space so the length holds; two
     rounds, so re-spacing never leaves a point back inside what it was pushed out of */
  function contact(wyAt, nAir) {
    for (let round = 0; round < 3; round++) {
      let moved = false;
      for (let i = 1; i < N - 1; i++) if (pushOut(p[i], i, wyAt, nAir)) moved = true;
      if (!moved || round === 2) return;
      // re-space: no segment longer than its share of the length (a rope does not stretch round
      // a rock; it takes the length from either side), the ends pinned
      const seg = Math.max(line.length, p[0].distanceTo(p[N - 1])) / (N - 1);
      for (let it = 0; it < 3; it++) {
        for (let i = 0; i < N - 1; i++) {
          const d = T0.subVectors(p[i + 1], p[i]); const l = d.length();
          if (l <= seg || l < 1e-9) continue;
          const wa = i === 0 ? 0 : 0.5, wb = i + 1 === N - 1 ? 0 : 0.5, s2 = wa + wb;
          if (!s2) continue;
          const k = (l - seg) / l;
          p[i].addScaledVector(d, k * wa / s2); p[i + 1].addScaledVector(d, -k * wb / s2);
        }
      }
    }
  }
  function pushOut(q, i, wyAt, nAir) {
    let moved = false;
    if (i <= nAir) { const fy = wyAt(q.x, q.z) + (line.floatOnFilm ? 0.0015 : -line.sunkDepth - 0.01); if (q.y < fy) q.y = fy; }
    if (line.groundAt) { const gy = line.groundAt(q.x, q.z); if (gy != null && q.y < gy + 0.006) { q.y = gy + 0.006; moved = true; } }
    if (line.solidTop) { const top = line.solidTop(q.x, q.z, q.y); if (top != null && q.y < top + 0.004) { q.y = top + 0.004; moved = true; } }
    for (const c of line.colliders) {
      if (c.fn) { if (c.fn(q, i)) moved = true; continue; }
      let cx, cy, cz;
      if (c.b) {
        const ab = T0.subVectors(c.b, c.a), t = clamp(T1.subVectors(q, c.a).dot(ab) / Math.max(1e-9, ab.lengthSq()));
        T2.copy(c.a).addScaledVector(ab, t); cx = T2.x; cy = T2.y; cz = T2.z;
      } else { cx = c.c.x; cy = c.c.y; cz = c.c.z; }
      const dx = q.x - cx, dy = q.y - cy, dz = q.z - cz, d = Math.hypot(dx, dy, dz);
      if (d < c.r) {
        // out the shortest way; straight up if the point is at the centre
        if (d < 1e-6) q.y = cy + c.r; else { const k = c.r / d; q.set(cx + dx * k, cy + dy * k, cz + dz * k); }
        moved = true;
      }
    }
    return moved;
  }
  return line;
}

/* the hull of a boat as a line collider: any point inside its skin (in the hull's own frame) is
   pushed out through the nearer side, a centimetre clear of it */
export function hullCollider(hull, halfWidthAt, { Z0, L, top = 2.2 }) {
  const inv = new THREE.Matrix4(), q = new THREE.Vector3();
  return {
    // call before a line's step: the hull's frame this frame
    sync() { inv.copy(hull.matrixWorld).invert(); },
    fn(pt) {
      q.copy(pt).applyMatrix4(inv);
      const u = (q.z - Z0) / L;
      if (u < 0 || u > 1 || q.y > top) return false;
      const hw = halfWidthAt(u, q.y);
      if (!(Math.abs(q.x) < hw + 0.01)) return false;
      q.x = Math.sign(q.x || 1) * (hw + 0.012);
      pt.copy(q.applyMatrix4(hull.matrixWorld));
      return true;
    }
  };
}

/* ---------- the line along the rod ----------
   reel → (the line hand, on a fly rod) → every guide → the tip-top's ring, drawn as the line
   really runs, replacing the rod's own straight guide line (which stays, hidden, as the
   reference the hand checks read):
   - it leaves the reel where the line really leaves it: a spinning reel's line roller (which
     goes round with the rotor) or, bail open, the point of the spool lip facing the butt guide;
     the others from their level-wind / drum face;
   - it runs round what it meets on the way to the first guide: the knuckles and fingers of
     both hands (every finger bone a capsule), so it never passes through a hand;
   - between guides on a loaded rod the straight chord can cut through a bent blank (always on
     the outside of the bend, where a casting rod's guides sit): there it lies on the blank;
   - it is rebuilt just before it is drawn, after the hands have been posed this frame.
   rodLine.ring is the tip-top ring's centre: the fishing line starts there. */
const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const JOINTS = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
const JR = [0.0105, 0.0088, 0.0076, 0.0068, 0.006];
export function createRodLine(rod, game, { color = 0xe8efe8, opacity = 0.8 } = {}) {
  const MAXP = 480;
  const pos = new Float32Array(MAXP * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  // the rod line wears the same coloured bands as the water line: one colour every ten metres
  const rgb = new Float32Array(MAXP * 3);
  const colAttr = new THREE.BufferAttribute(rgb, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('color', colAttr);
  const isFly = rod.kind === 'fly';
  const rodTint = isFly ? new THREE.Color(color) : new THREE.Color(color).lerp(WHITE_C, 0.86);
  const mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: rodTint, vertexColors: true, transparent: true, opacity }));
  mesh.frustumCulled = false;
  mesh.layers.set(1);                 // like the hardware: not in the water's mirror
  rod.group.add(mesh);
  rod.guideLine.visible = false;
  rod.guideLine.userData.keepHidden = true;
  const ring = new THREE.Vector3(), exit = new THREE.Vector3(), GS = new THREE.Vector3();
  const coneAxis = new THREE.Vector3(), coneE1 = new THREE.Vector3(), coneE2 = new THREE.Vector3(), coneSpool = new THREE.Vector3(), coneRel = new THREE.Vector3();
  const rodCumArc = new Float32Array(MAXP);
  const pts = [];
  const tmp = Array.from({ length: 8 }, () => new THREE.Vector3());
  const caps = [];                    // hand capsules this frame: { a, b, r }
  // the blank's radius per station, read from its own mesh (ring i, first vertex vs the axis)
  const blankR = [];
  const bpos = rod.mesh && rod.mesh.geometry ? rod.mesh.geometry.attributes.position : null;
  const segs = rod.P.length - 1, radial = bpos ? Math.round(bpos.count / (segs + 1)) : 0;
  // where the line leaves the reel is the reel's own business (the line roller as it rides round
  // with the rotor, the spool lip with the bail open, the level-wind, the drum's face): the rod
  // puts that point at the head of its guide line, and this follows it.
  const reel = rod.reel;
  const handBones = (side) => {
    const a = game.arms && game.arms[side];
    if (!a || !a.group.visible) return null;
    if (!a._lineBones) { const b = {}; a.hand.group.traverse((o) => { if (o.isBone) b[o.name] = o; }); if (Object.keys(b).length) a._lineBones = b; else return null; }
    return a;
  };
  let lineSideNow = null;
  function gatherHands() {
    caps.length = 0;
    // the hand that holds the line (a fly caster's line hand) is not an obstacle: the line runs
    // through its fingers by design. Everything else the line must go round.
    let lineSide = null;
    if (rod.lineVia) {
      let bd = 1e9;
      for (const side of ['right', 'left']) {
        const a = handBones(side); if (!a) continue;
        const d = a.hand.group.getWorldPosition(T0).distanceTo(rod.lineVia);
        if (d < bd) { bd = d; lineSide = side; }
      }
    }
    lineSideNow = lineSide;
    for (const side of ['right', 'left']) {
      if (side === lineSide) continue;
      const a = handBones(side);
      if (!a) continue;
      a.hand.group.updateMatrixWorld(true);
      const sc = a.hand.group.scale.x || 1;
      for (const f of FINGERS) {
        let prev = null, pr = 0;
        JOINTS.forEach((j, k) => {
          const b = a._lineBones[f + '-' + j];
          if (!b) return;
          const p = b.getWorldPosition(new THREE.Vector3());
          const r = JR[k] * sc;
          if (prev) caps.push({ a: prev, b: p, r: Math.max(r, pr) * 0.95 });
          prev = p; pr = r;
        });
      }
    }
  }
  /* the fist as one convex ball per hand: a point squeezed between two fingers has nowhere to
     go, and the straight run between two pushed points can still cut a knuckle. The line runs
     past a gripping hand on the guide side of the blank, so a point inside the ball is lifted
     straight out along that side — a convex push, which the chords between points also clear. */
  const fists = [];
  function gatherFists() {
    fists.length = 0;
    for (const side of ['right', 'left']) {
      const a = handBones(side);
      if (!a || side === lineSideNow) continue;
      const B = a._lineBones;
      const c = new THREE.Vector3();
      let n = 0;
      for (const f of FINGERS) { const b = B[f + '-phalanx-proximal']; if (b) { c.add(b.getWorldPosition(T0)); n++; } }
      const w = B.wrist && B.wrist.getWorldPosition(T0);
      if (!n) continue;
      c.multiplyScalar(1 / n);
      if (w) c.lerp(w, 0.25);
      let r = 0;
      for (const f of FINGERS) for (const j of JOINTS) { const b = B[f + '-' + j]; if (b) r = Math.max(r, c.distanceTo(b.getWorldPosition(T0))); }
      fists.push({ c: c.clone(), r: r * 0.92 + 0.004 });
    }
  }
  const FD = new THREE.Vector3();
  function pushOutOfFists(q, side) {
    let hit = false;
    for (const f of fists) {
      const d = FD.subVectors(q, f.c);
      if (d.lengthSq() >= f.r * f.r) continue;
      // along the guide side: solve |d + t·side| = r for t > 0
      const b = d.dot(side), cc = d.lengthSq() - f.r * f.r;
      const t = -b + Math.sqrt(Math.max(0, b * b - cc));
      q.addScaledVector(side, t + 0.001);
      hit = true;
    }
    return hit;
  }
  function pushOutOfHands(q) {
    let hit = false;
    for (let it = 0; it < 3; it++) for (const c of caps) {
      const ab = tmp[0].subVectors(c.b, c.a), t = clamp(tmp[1].subVectors(q, c.a).dot(ab) / Math.max(1e-12, ab.lengthSq()));
      const cp = tmp[2].copy(c.a).addScaledVector(ab, t);
      const d = q.distanceTo(cp), need = c.r + 0.0012;
      if (d < need) {
        if (d < 1e-6) q.y += need; else q.sub(cp).multiplyScalar(need / d).add(cp);
        hit = true;
      }
    }
    return hit;
  }
  /* nearest blank station to q (index along rod.P, fraction) and the push-out */
  function pushOutOfBlank(q) {
    const P = rod.P;
    let bi = 0, bd = 1e9;
    for (let i = 0; i < P.length; i += 2) { const d = P[i].distanceToSquared(q); if (d < bd) { bd = d; bi = i; } }
    const i0 = Math.max(0, bi - 2), i1 = Math.min(P.length - 1, bi + 2);
    let best = null, bt = 0, bseg = 0; bd = 1e9;
    for (let i = i0; i < i1; i++) {
      const ab = tmp[3].subVectors(P[i + 1], P[i]);
      const t = clamp(tmp[4].subVectors(q, P[i]).dot(ab) / Math.max(1e-12, ab.lengthSq()));
      const cp = tmp[5].copy(P[i]).addScaledVector(ab, t);
      const d = cp.distanceToSquared(q);
      if (d < bd) { bd = d; best = tmp[6].copy(cp); bt = t; bseg = i; }
    }
    if (!best) return false;
    const st = bseg + bt;
    if (st <= 0.01 * segs) return false;               // the butt end: the reel seat area, not blank
    const r = radiusAt(st) + 0.0009;
    const d = Math.sqrt(bd);
    if (d >= r) return false;
    if (d < 1e-7) return false;
    q.sub(best).multiplyScalar(r / d).add(best);
    return true;
  }
  function radiusAt(st) {
    if (!bpos) return 0.004;
    const i = Math.min(segs, Math.max(0, Math.floor(st))), j = Math.min(segs, i + 1), f = st - i;
    const r = (k) => {
      if (blankR[k] == null || rod._bent !== rod.bend) {
        const vx = bpos.getX(k * radial) - rod.P[k].x, vy = bpos.getY(k * radial) - rod.P[k].y, vz = bpos.getZ(k * radial) - rod.P[k].z;
        blankR[k] = Math.hypot(vx, vy, vz);
      }
      return blankR[k];
    };
    return r(i) * (1 - f) + r(j) * f;
  }
  let drawnCount = 0;
  function paintRodColors(Lout) {
    const m = drawnCount;
    if (m <= 0) return;
    const gLen = rl.guideLen || 0;
    if (isFly) {
      for (let i = 0; i < m; i++) {
        rgb[i * 3] = 0.96; rgb[i * 3 + 1] = 0.97; rgb[i * 3 + 2] = 0.92;
      }
    } else {
      for (let i = 0; i < m; i++) {
        // Exact continuity with water line: at tip-top (i = m-1), rodCumArc = gLen -> s = Lout;
        // moving back down the blank toward the reel (i -> 0), s grows to Lout + gLen.
        const sFromEnd = Lout + (gLen - rodCumArc[i]);
        bandOf(sFromEnd, rgb, i * 3);
      }
    }
    colAttr.needsUpdate = true;
    if (reel && reel.syncLineColor) reel.syncLineColor(Lout + gLen, Lout);
  }

  const rl = {
    mesh, ring, exit, rod, reel, points: pts, handHits: 0, blankHits: 0, guideLen: 0,
    _syncedL: null, _tension: 0,
    syncFromLine(L, tension = 0) {
      rl._syncedL = L;
      rl._tension = tension;
      paintRodColors(L);
    },
    update() {
      const gp = rod.guideLine.geometry.attributes.position;
      const n = gp.count;
      // a pole has no guides: the line is tied to the connector at the tip
      if (!reel || !n) { ring.copy(rod.tipPos); drawnCount = 0; geo.setDrawRange(0, 0); return; }
      ring.fromBufferAttribute(gp, n - 1);
      blankR.length = 0;
      exit.fromBufferAttribute(gp, 0);
      // the coarse path: exit -> [lineVia] -> G_0 (stripper guide) -> G_1 .. G_{k-1} -> tip-top ring
      pts.length = 0;
      pts.push(exit.clone());
      if (rod.lineVia) pts.push(rod.lineVia.clone());
      // a fly line is trapped against the cork under the rod hand's index finger before it reaches
      // the line hand: the second via point makes it run there instead of straight to the guides
      const via2 = rod.lineVia2 && rod.lineVia2.clone();
      if (via2) pts.push(via2);
      for (let i = 2; i < n; i++) pts.push(new THREE.Vector3().fromBufferAttribute(gp, i));
      pts[pts.length - 1].copy(ring);

      gatherHands();
      gatherFists();
      // the guide side of the blank: where the line must pass a hand (down on spinning, up on casting)
      const gside = GS.set(0, 1, 0).addScaledVector(rod.axis, -rod.axis.y);
      if (gside.lengthSq() < 1e-8) gside.set(0, 0, 1);
      gside.normalize(); if (!rod.guidesUp) gside.negate();

      // Seat intermediate running guides snugly against their inner SiC load-bearing wall (toward blank)
      // while G_0 on a spinning rod takes the choked end of the rotating reel-to-stripper spiral cone.
      const firstGuide = (rod.lineVia ? 1 : 0) + (rod.lineVia2 ? 1 : 0) + 1;
      const isSpinCone = reel.kind === 'spin' && !rod.lineVia && pts.length > firstGuide + 1;
      const gHoles = rod.guideHoles || null;
      let spinConeCfg = null;

      if (isSpinCone) {
        const g0Center = pts[firstGuide];
        if (reel.spoolFrontWorld) reel.spoolFrontWorld(coneSpool);
        else reel.group.getWorldPosition(coneSpool);
        coneAxis.subVectors(g0Center, coneSpool);
        const axLen = coneAxis.length();
        if (axLen > 0.03) {
          coneAxis.multiplyScalar(1 / axLen);
          coneE1.copy(gside).addScaledVector(coneAxis, -gside.dot(coneAxis));
          if (coneE1.lengthSq() < 1e-6) coneE1.set(1, 0, 0).addScaledVector(coneAxis, -coneAxis.x);
          coneE1.normalize();
          coneE2.crossVectors(coneAxis, coneE1).normalize();
          coneRel.subVectors(exit, coneSpool);
          const z0 = coneRel.dot(coneAxis);
          const rx0 = coneRel.dot(coneE1), ry0 = coneRel.dot(coneE2);
          const r0 = Math.hypot(rx0, ry0);
          const phi0 = r0 > 1e-5 ? Math.atan2(ry0, rx0) : (reel.conePhase ? reel.conePhase() : 0);
          const hole0 = (gHoles && gHoles[0]) || 0.0092;
          const act = reel.coneActivity ? reel.coneActivity() : 0;
          const open = !!reel.bailOpen;
          const tens = clamp(rl._tension || 0, 0, 1);
          // Choke radius inside the 1st Stripper Guide's SiC ring (never exceeds inner hole!)
          const r1 = hole0 * (open ? (0.28 + 0.36 * act) : (0.22 + 0.30 * act) * (1 - 0.55 * tens));
          // Conical helix twist ONLY between reel and 1st Stripper Guide; choked to zero thereafter
          const twist = open ? (0.35 + 2.15 * act) * Math.PI : (0.12 + 1.08 * act * (1 - 0.5 * tens)) * Math.PI;
          const balloon = open ? (0.0025 + 0.0085 * act) : (0.0032 * act * (1 - 0.6 * tens));
          const phi1 = phi0 - twist;
          pts[firstGuide].copy(g0Center)
            .addScaledVector(coneE1, Math.cos(phi1) * r1)
            .addScaledVector(coneE2, Math.sin(phi1) * r1);
          spinConeCfg = { z0, z1: axLen, r0, r1, phi0, twist, balloon };
        }
      }

      // Seat subsequent running guides (G_1 .. G_{k-1}) steadily against the blank-side inner SiC rim:
      // ZERO rotation or spiral past the 1st Stripper Guide!
      if (gHoles) {
        const tens = clamp(rl._tension || 0, 0.2, 1);
        for (let gi = (isSpinCone ? 1 : 0); gi < gHoles.length; gi++) {
          const pIdx = firstGuide + gi;
          if (pIdx >= pts.length - 1) break;
          // Slight steady seating toward blank-side inner SiC wall under tension
          pts[pIdx].addScaledVector(gside, -gHoles[gi] * 0.32 * tens);
        }
      }

      // refine: subdivide each span, push out of hands (reel → first guide) and the blank
      const out = [pts[0]];
      rl.handHits = 0; rl.blankHits = 0;
      for (let s = 0; s + 1 < pts.length; s++) {
        const a = pts[s], b = pts[s + 1];
        const len = a.distanceTo(b);
        const nearHands = s < firstGuide;
        if (s === 0 && spinConeCfg) {
          // Spinning reel -> 1st Stripper Guide: rotating conical helix choked at G_0
          const k = 40;
          const { z0, z1, r0, r1, phi0, twist, balloon } = spinConeCfg;
          for (let j = 1; j < k; j++) {
            const u = j / k;
            const z = z0 + (z1 - z0) * u;
            const rEnv = r0 * Math.pow(1 - u, 0.88) + r1 * u + Math.sin(Math.PI * u) * balloon;
            const phi = phi0 - twist * Math.pow(u, 0.92);
            const q = new THREE.Vector3().copy(coneSpool)
              .addScaledVector(coneAxis, z)
              .addScaledVector(coneE1, Math.cos(phi) * rEnv)
              .addScaledVector(coneE2, Math.sin(phi) * rEnv);
            if (pushOutOfFists(q, gside)) rl.handHits++;
            if (caps.length && pushOutOfHands(q)) rl.handHits++;
            if (pushOutOfBlank(q)) rl.blankHits++;
            out.push(q);
          }
          out.push(b);
          continue;
        }
        // fine steps past the hands (a finger is 16 mm across), coarse ones along the blank
        const k = nearHands ? Math.min(90, Math.max(1, Math.ceil(len / 0.006))) : Math.min(24, Math.max(1, Math.ceil(len / 0.02)));
        for (let j = 1; j < k; j++) {
          const q = new THREE.Vector3().lerpVectors(a, b, j / k);
          let moved = false;
          // (not where the line hand holds it: the line lies in that hand's fingers by design)
          const held = (rod.lineVia && q.distanceTo(rod.lineVia) < 0.035) || (via2 && q.distanceTo(via2) < 0.03);
          if (nearHands && !held && pushOutOfFists(q, gside)) { rl.handHits++; moved = true; }
          if (nearHands && caps.length && !held && pushOutOfHands(q)) { rl.handHits++; moved = true; }
          if (pushOutOfBlank(q)) { rl.blankHits++; moved = true; }
          if (moved || nearHands) out.push(q);
          else if (s >= firstGuide) { /* straight taut segment between guides: no extra point needed */ }
        }
        out.push(b);
      }

      const m = Math.min(MAXP, out.length);
      drawnCount = m;
      let arc = 0;
      rodCumArc[0] = 0;
      for (let i = 0; i < m; i++) {
        pos[i * 3] = out[i].x; pos[i * 3 + 1] = out[i].y; pos[i * 3 + 2] = out[i].z;
        if (i) {
          arc += out[i].distanceTo(out[i - 1]);
          rodCumArc[i] = arc;
        }
      }
      rl.guideLen = arc;
      if (reel) reel._guideLen = arc;
      const Lout = rl._syncedL != null ? rl._syncedL : ((reel && reel.log && reel.log.out) || 0);
      paintRodColors(Lout);
      geo.setDrawRange(0, m);
      geo.attributes.position.needsUpdate = true;
      rl.path = out;
    }
  };
  ring._rodLine = rl;
  rod._rodLine = rl;
  if (reel) reel._rodLine = rl;
  mesh.onBeforeRender = () => rl.update();
  return rl;
}

/* Solid tops near the angler (platforms, jetties, rock ledges, decks that do not move), for
   line contact: game.surfacesBelow() raycasts, cached on a 5 cm grid (the world does not move).
   (x, z, y) → the top surface a point at height y is inside of (within `depth` under it), or null. */
export function solidTopSampler(game, { cell = 0.1, depth = 0.35, from = 3, near = 9, budget = 8 } = {}) {
  const cache = new Map();
  const spot = game.spot;
  let frame = -1, spent = 0;
  return (x, z, y) => {
    if (!game.surfacesBelow || game.spot !== spot) return null;
    // only near the angler: the bank, the platform and the rocks at your feet are what a line
    // lies on; out in the swim it is over open water
    const c = game.camera && game.camera.position;
    if (c && (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) > near * near) return null;
    const ix = Math.round(x / cell), iz = Math.round(z / cell);
    const key = ix * 100003 + iz;
    let tops = cache.get(key);
    if (!tops) {
      // a few fresh rays per frame: the rest of the line uses what is already known (the world
      // does not move, so a cell's answer keeps)
      if (game.time !== frame) { frame = game.time; spent = 0; }
      if (spent++ > budget) return null;
      const eyeY = c ? c.y : 2;
      tops = game.surfacesBelow(ix * cell, iz * cell, eyeY + from, from + 6).slice(0, 4);
      if (cache.size > 40000) cache.clear();
      cache.set(key, tops);
    }
    for (const t of tops) if (y < t && y > t - depth) return t;
    return null;
  };
}

/* Colliders from a group of props in the water (structure: stumps, rocks, timber): instanced
   rocks become spheres, long meshes capsules along their long axis, compact ones spheres.
   Foliage (alpha-tested or transparent) is soft: the line goes through weed. */
/* (maxR: a clump of blades, a pad field or a wide scatter is something the line passes by, not
   a rock it wraps round; anything bigger than a boulder's half-width is left out) */
export function collidersFrom(group, { shrink = 0.8, maxR = 0.45 } = {}) {
  const out = [];
  if (!group) return out;
  group.updateMatrixWorld(true);
  const m = new THREE.Matrix4(), bb = new THREE.Box3(), sz = new THREE.Vector3(), c = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const mt = Array.isArray(o.material) ? o.material[0] : o.material;
    if (mt && (mt.transparent || mt.alphaTest > 0 || mt.alphaMap)) return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    if (o.isInstancedMesh) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (g.boundingSphere.radius < 0.05) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); m.premultiply(o.matrixWorld);
        bb.copy(g.boundingBox).applyMatrix4(m);
        bb.getCenter(c); bb.getSize(sz);
        const r = Math.min(sz.x, sz.z) * 0.5 * shrink;
        if (r < 0.04 || r > maxR) continue;
        out.push({ c: c.clone(), r });
      }
      return;
    }
    bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    bb.getCenter(c); bb.getSize(sz);
    const big = Math.max(sz.x, sz.y, sz.z), small = [sz.x, sz.y, sz.z].sort((a, b) => a - b);
    if (big < 0.05) return;
    if (big > small[1] * 2.2) {
      // a long thing: a capsule from end to end along its long local axis
      const ax = new THREE.Vector3();
      const lb = g.boundingBox, ls = lb.getSize(new THREE.Vector3());
      const lc = lb.getCenter(new THREE.Vector3());
      if (ls.x >= ls.y && ls.x >= ls.z) ax.set(ls.x / 2, 0, 0); else if (ls.y >= ls.z) ax.set(0, ls.y / 2, 0); else ax.set(0, 0, ls.z / 2);
      const a = lc.clone().sub(ax).applyMatrix4(o.matrixWorld), b = lc.clone().add(ax).applyMatrix4(o.matrixWorld);
      const rad = (small[0] + small[1]) * 0.25 * shrink;
      if (rad <= maxR) out.push({ a, b, r: Math.max(0.02, rad) });
    } else { const r = (small[0] + small[1]) * 0.25 * shrink; if (r <= maxR) out.push({ c: c.clone(), r }); }
  });
  return out;
}

/* When a state change moves the line's end (a fish handed to the net and gone, a rig coming back
   to the tip, another rod taken up), the drawn end slides to the new place over a third of a
   second instead of jumping there. Only on the frame the state changes: ordinary motion — a lure
   in flight, a fish swung in — is followed exactly. */
export function endEaser(dur = 0.35) {
  const from = new THREE.Vector3(), out = new THREE.Vector3(), last = new THREE.Vector3();
  let t = 1, primed = false;
  return {
    get active() { return t < 1; },
    step(target, dt, changed) {
      if (primed && changed && target.distanceTo(last) > 0.15) { from.copy(last); t = 0; }
      if (t < 1) {
        t = Math.min(1, t + dt / dur);
        const k = t * t * (3 - 2 * t);
        out.lerpVectors(from, target, k);
      } else out.copy(target);
      last.copy(out); primed = true;
      return out;
    },
    reset() { primed = false; t = 1; }
  };
}
