/* A 9 m center-console sport-fishing boat, built from its lines.

   Hull: lofted through stations from transom to stem; each cross-section has a V bottom with
   about 20° of deadrise, a hard chine, and topsides that flare out to the sheer. The sheer and
   the keel rise toward the bow. Gelcoat above, a raised navy boot stripe at the waterline,
   red antifouling below.
   Inside: a moulded inner liner (coaming) down to a non-slip deck with hatches; a wide gunwale
   cap with a rounded outer lip and a dark shadow seam where it meets the liner; flush rod
   holders whose rims sit in the cap; pop-up cleats; a stainless bow rail on stanchions with
   base plates.
   Console amidships with a tinted, aluminium-framed windscreen, a grab rail and a T-top: legs
   on the console top and on the deck (base plates, never through the deck), a canvas top in a
   frame, rocket-launcher rod holders on the back rail. A padded leaning post behind it, twin
   outboards on a transom bracket, a coil of rope and an anchor forward.

   Frame: bow toward +z, deck at y = 0.42, the waterline near y = 0. Same placement as the old
   boat so the angler and the camera keep their spots. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, damp } from './core_slimshi.js';
import { bakeStatic } from './props_slimshi.js';
import { profile } from './profile_slimshi.js';
import { applyCustomMap } from './customtex_slimshi.js';

/* Three selectable boat & swell stabilization modes (profile.settings.seaMotion || 'comfort'):
   - 'comfort' (default): knee-damping low-pass shock absorption + horizon micro-stabilization
                          (roll: -st.r * 0.38, pitch: st.p * 0.28, wave amp capped ~0.62).
   - 'realistic':         full open-ocean swell excursion with light high-frequency spike filtering.
   - 'steady':            anti-motion-sickness ultra-stable deck (roll 0.15, pitch 0.12). */
export const SEA_MOTION_MODES = {
  comfort: {
    waveBase: 0.58, waveCap: 0.62, waveInit: 0.50,
    hullPitch: 0.78, hullRoll: 0.66,
    kY: 24, dY: 7.4, kP: 18, dP: 6.8, kR: 10.5, dR: 4.8,
    camRoll: 0.38, camPitch: 0.28,
    kneeFollow: 1.5, kneeAbsorb: 0.58, kneeMax: 0.16,
    eyeSmooth: 6.5, angSmooth: 5.5
  },
  realistic: {
    waveBase: 0.85, waveCap: 1.15, waveInit: 0.78,
    hullPitch: 0.90, hullRoll: 0.78,
    kY: 26, dY: 7.1, kP: 20, dP: 6.3, kR: 11.0, dR: 3.5,
    camRoll: 0.56, camPitch: 0.38,
    kneeFollow: 4.5, kneeAbsorb: 0.16, kneeMax: 0.05,
    eyeSmooth: 12.0, angSmooth: 11.0
  },
  steady: {
    waveBase: 0.35, waveCap: 0.38, waveInit: 0.30,
    hullPitch: 0.50, hullRoll: 0.40,
    kY: 20, dY: 8.2, kP: 15, dP: 7.5, kR: 9.5, dR: 6.2,
    camRoll: 0.15, camPitch: 0.12,
    kneeFollow: 0.9, kneeAbsorb: 0.78, kneeMax: 0.24,
    eyeSmooth: 4.2, angSmooth: 3.8
  }
};

export function getSeaMotionMode() {
  const key = (profile && profile.settings && profile.settings.seaMotion) || 'comfort';
  return SEA_MOTION_MODES[key] || SEA_MOTION_MODES.comfort;
}

const L = 9.0, Z0 = -5.58;            // length; the transom's z
const DECK = 0.42, TOE = DECK + 0.05; // the sole's top face
// half-beam at the sheer, the chine and the keel depth, along the length (u: 0 transom .. 1 stem)
const beamAt = (u) => 1.5 * (u < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.55) / 0.45, 2.2))));
const sheerAt = (u) => 1.05 + Math.pow(Math.max(0, u - 0.45) / 0.55, 2) * 0.45;
const keelAt = (u) => -0.85 + Math.pow(Math.max(0, u - 0.62) / 0.38, 1.8) * 0.95;
const chineAt = (u) => -0.32 + Math.pow(Math.max(0, u - 0.55) / 0.45, 1.6) * 0.55;
const uAt = (z) => (z - Z0) / L;

/* ---------- surface maps ---------- */
function canvasTex(w, h, draw, { srgb = true, repeat = [1, 1] } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8;
  return t;
}
/* a height canvas turned into a normal map */
function normalFrom(w, h, draw, strength = 2.5, repeat = [1, 1]) {
  const hc = document.createElement('canvas'); hc.width = w; hc.height = h;
  const hg = hc.getContext('2d', { willReadFrequently: true }); draw(hg, w, h);
  const src = hg.getImageData(0, 0, w, h).data;
  return canvasTex(w, h, (g) => {
    const out = g.createImageData(w, h), d = out.data;
    const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }, { srgb: false, repeat });
}
/* One tile = one metre. The field is a mid grey gelcoat with the moulded diamond non-slip
   pressed into it: a light face, a dark foot under each diamond, so at a metre it reads as
   moulded tread, not as a flat sheet. Deliberately darker than white so a bright sky does
   not clip it to paper. */
const DIA = 18;
const deckAlbedo = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#7f7e76'; g.fillRect(0, 0, w, h);
  // mould speckle in the field
  for (let i = 0; i < 5200; i++) {
    const v = 120 + Math.random() * 60;
    g.fillStyle = `rgba(${v},${v},${v - 5},${0.08 + Math.random() * 0.13})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const s = w / DIA;
  for (let y = 0; y < DIA; y++) for (let x = 0; x < DIA; x++) {
    const cx = (x + 0.5) * s, cy = (y + 0.5) * s;
    // the shadowed foot of the diamond, offset down-right
    g.fillStyle = 'rgba(54,52,47,0.30)';
    g.beginPath(); g.moveTo(cx + 1.6, cy - s * 0.34 + 2.0); g.lineTo(cx + s * 0.30 + 1.6, cy + 2.0); g.lineTo(cx + 1.6, cy + s * 0.34 + 2.0); g.lineTo(cx - s * 0.30 + 1.6, cy + 2.0); g.closePath(); g.fill();
    // and the lit face
    const gg = g.createLinearGradient(cx - s * 0.3, cy - s * 0.3, cx + s * 0.3, cy + s * 0.3);
    gg.addColorStop(0, 'rgba(178,176,169,0.6)'); gg.addColorStop(1, 'rgba(136,134,127,0.5)');
    g.fillStyle = gg;
    g.beginPath(); g.moveTo(cx, cy - s * 0.34); g.lineTo(cx + s * 0.30, cy); g.lineTo(cx, cy + s * 0.34); g.lineTo(cx - s * 0.30, cy); g.closePath(); g.fill();
  }
  // scuffs, a few old rust freckles and bait stains
  for (let i = 0; i < 22; i++) {
    g.strokeStyle = `rgba(58,56,50,${0.03 + Math.random() * 0.05})`;
    g.lineWidth = 1 + Math.random() * 3;
    const x = Math.random() * w, y = Math.random() * h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 70, y + (Math.random() - 0.5) * 16); g.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 5 + Math.random() * 16;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${70 + Math.random() * 30},${64 + Math.random() * 20},50,0.10)`); rg.addColorStop(1, 'rgba(70,66,58,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
}, { repeat: [1, 1] });
// the same tread in relief; uv is in metres so one tile = one metre
const nonSlipNormal = () => normalFrom(512, 512, (g, w, h) => {
  g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h);
  const s = w / DIA;
  for (let y = 0; y < DIA; y++) for (let x = 0; x < DIA; x++) {
    const cx = (x + 0.5) * s, cy = (y + 0.5) * s;
    const rg = g.createRadialGradient(cx, cy, s * 0.04, cx, cy, s * 0.32);
    rg.addColorStop(0, '#ececec'); rg.addColorStop(0.72, '#b4b4b4'); rg.addColorStop(1, '#585858');
    g.fillStyle = rg;
    g.beginPath(); g.moveTo(cx, cy - s * 0.34); g.lineTo(cx + s * 0.30, cy); g.lineTo(cx, cy + s * 0.34); g.lineTo(cx - s * 0.30, cy); g.closePath(); g.fill();
  }
}, 2.2, [1, 1]);
// gelcoat: smooth with faint waviness and a few scuffs
const gelcoatRough = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4c4c4c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(200,200,200,${0.05 + Math.random() * 0.1})`; g.lineWidth = 0.5 + Math.random(); const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 40 - 20, y + Math.random() * 6 - 3); g.stroke(); }
}, { srgb: false, repeat: [4, 2] });
// T-top canvas: a woven navy cloth with seams
const canvasMap = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#1c2c42'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(0,0,0,${0.07 + Math.random() * 0.05})`; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(x, 0, 1, h); }
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 126, w, 3); g.fillRect(126, 0, 3, h);
}, { repeat: [2, 2] });
// a soft irregular dark patch for weathering the sole
const stainMap = () => canvasTex(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const rg = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  rg.addColorStop(0, 'rgba(40,40,34,0.5)'); rg.addColorStop(0.55, 'rgba(44,44,36,0.22)'); rg.addColorStop(1, 'rgba(44,44,36,0)');
  g.fillStyle = rg; g.fillRect(0, 0, w, h);
});

/* ---------- the hull ---------- */
/* x on the topsides at a given height (negative side); null if y is off that panel */
function topsidesX(u, y) {
  const b = beamAt(u), sh = sheerAt(u), c = chineAt(u), bc = b * 0.86;
  if (y > sh - 0.01 || y < c + 0.005) return null;
  const s = (sh - y) / Math.max(0.001, sh - c);
  return -(lerp(b, bc, s) + Math.sin(s * Math.PI) * 0.04 * b);
}

/* The skin's half-width at a height y (boat frame) on station u: zero below the keel, the V
   bottom out to the chine, the flared topsides to the sheer, the rubrail's width above it.
   Used for the sea's cut-out and for line and fish contact with the hull. */
function halfWidthAt(u, y) {
  if (u < 0 || u > 1) return 0;
  const b = beamAt(u), sh = sheerAt(u), k = keelAt(u), c = chineAt(u), bc = b * 0.86;
  if (y <= k) return 0;
  if (y < c) { const s = Math.pow((y - k) / Math.max(1e-4, c - k), 1 / 1.1); return bc * s; }
  if (y < sh) { const s = (y - c) / Math.max(1e-4, sh - c); return lerp(bc, b, s) + Math.sin(s * Math.PI) * 0.04 * b; }
  return b + 0.03;
}
export const HULL = { L, Z0, DECK, TOE, beamAt, sheerAt, keelAt, chineAt, uAt, halfWidthAt };

/* A table of the skin's half-width over (station, height), for the sea's fragment shader:
   rows run from just under the keel to well over the sheer; values are metres / 2. */
export function hullFootprint() {
  const W = 128, H = 64, y0 = -0.9, hgt = 2.6;
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W, y = y0 + (j + 0.5) / H * hgt;
    const v = Math.round(clamp(halfWidthAt(u, y) / 2, 0, 1) * 255);
    const k = (j * W + i) * 4; data[k] = v; data[k + 1] = v; data[k + 2] = v; data[k + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { texture: tex, rect: new THREE.Vector4(Z0, L, y0, hgt) };
}

/* The boat riding the sea it floats in. Every frame the sea's own height function (the one its
   shader draws) is sampled over the waterplane — seven stations, three points across — and a
   plane is fitted through it: its height is the heave, its slopes the pitch and roll the hull
   wants. The hull follows that plane like a body with mass (a stiff, well-damped spring that
   also feels the plane's speed), in fixed 1/120 s substeps so a slow frame rides the same way.
   A 9 m hull spans the short chop, so the fit averages it out; the long swell it rides. Last,
   freeboard: the sea at the hull's sides may never stand above the deck's level — if a steep
   crest would put it there, the hull lifts with it (a light boat is carried up a breaking
   face; green water over the gunwale is not modelled), so the deck stays dry. The test is the
   sea against the sole's height on the outside of the skin, the strictest line there is.
   angler: the eye's rest point in the boat frame (world while the boat sits at its origin). */
export function boatRide(boat, water, { angler }) {
  if (profile && profile.settings && !profile.settings.seaMotion) profile.settings.seaMotion = 'comfort';
  const st = {
    y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0, ty: 0, tp: 0, tr: 0,
    primed: false, eyePrimed: false, acc: 0,
    kneeBaseY: 0, eyeX: 0, eyeY: 0, eyeZ: 0, camP: 0, camR: 0
  };
  const eye = new THREE.Vector3(), offset = new THREE.Vector3(), q = new THREE.Vector3(), m = new THREE.Matrix4();
  const SAMPLES = [];
  for (let i = 0; i < 7; i++) {
    const u = 0.08 + i / 6 * 0.8, z = Z0 + u * L, b = beamAt(u);
    for (const f of [-0.8, 0, 0.8]) SAMPLES.push([f * b, z, b]);
  }
  // the plane through the sea under the waterplane: h = h0 + ax·x + az·z (least squares, weighted
  // by the waterplane's width there)
  function fit(t, mode) {
    const bx = boat.position.x, bz = boat.position.z;
    let sw = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0, sh = 0, sxh = 0, szh = 0;
    for (const [x, z, w] of SAMPLES) {
      const h = water.heightAt(bx + x, bz + z, t);
      sw += w; sx += w * x; sz += w * z; sxx += w * x * x; szz += w * z * z; sxz += w * x * z; sh += w * h; sxh += w * x * h; szh += w * z * h;
    }
    // centred normal equations (x and z are nearly independent over the symmetric samples)
    const mx = sx / sw, mz = sz / sw, mh = sh / sw;
    const cxx = sxx / sw - mx * mx, czz = szz / sw - mz * mz, cxz = sxz / sw - mx * mz;
    const cxh = sxh / sw - mx * mh, czh = szh / sw - mz * mh;
    const det = cxx * czz - cxz * cxz || 1e-6;
    const ax = (cxh * czz - czh * cxz) / det, az = (czh * cxx - cxh * cxz) / det;
    // height of the plane under the boat's origin
    // a hull does not lie flat on every slope it spans: its own inertia and the wave's curvature
    // across the beam take a share off (more in roll, where the beam is short against the swell)
    return { h: mh - ax * mx - az * mz, pitch: -Math.atan(az) * mode.hullPitch, roll: Math.atan(ax) * mode.hullRoll };
  }
  function freeboard(t) {
    // the lowest clearance between the deck's level on the outside of the skin and the sea, along
    // both sides: the sea standing higher than the sole just outboard of it is a flooded deck
    boat.updateMatrixWorld(true);
    let worst = 9;
    for (let i = 0; i <= 12; i++) {
      const u = 0.03 + i / 12 * 0.92, z = Z0 + u * L, b = halfWidthAt(u, TOE) + 0.02;
      for (const sd of [-1, 1]) {
        q.set(sd * b, TOE, z).applyMatrix4(boat.matrixWorld);
        worst = Math.min(worst, q.y - water.heightAt(q.x, q.z, t));
      }
    }
    return worst;
  }
  const H = 1 / 120;
  return {
    state: st,
    modes: SEA_MOTION_MODES,
    update(dt, t) {
      const mode = getSeaMotionMode();
      const want = fit(t, mode);
      if (!st.primed) { st.y = want.h; st.p = want.pitch; st.r = want.roll; st.ty = want.h; st.tp = want.pitch; st.tr = want.roll; st.primed = true; }
      // the plane's own speed (the hull feels the water rising, not just where it is)
      const k = 1 / Math.max(1e-3, dt);
      const vty = (want.h - st.ty) * k, vtp = (want.pitch - st.tp) * k, vtr = (want.roll - st.tr) * k;
      st.acc += Math.min(dt, 0.25);
      const n = Math.max(1, Math.round(st.acc / H)); st.acc -= n * H; if (st.acc < 0) st.acc = 0;
      for (let i = 0; i < n; i++) {
        const u = (i + 1) / n;
        const ty = lerp(st.ty, want.h, u), tp = lerp(st.tp, want.pitch, u), tr = lerp(st.tr, want.roll, u);
        st.vy += (mode.kY * (ty - st.y) + mode.dY * (vty - st.vy)) * H; st.y += st.vy * H;
        st.vp += (mode.kP * (tp - st.p) + mode.dP * (vtp - st.vp)) * H; st.p += st.vp * H;
        st.vr += (mode.kR * (tr - st.r) + mode.dR * (vtr - st.vr)) * H; st.r += st.vr * H;
      }
      st.ty = want.h; st.tp = want.pitch; st.tr = want.roll;
      boat.position.y = st.y;
      boat.rotation.set(st.p, 0, st.r);
      // freeboard: lift the hull with a crest that would come over the side
      const fb = freeboard(t);
      if (fb < 0.06) { st.y += 0.06 - fb; st.vy = Math.max(st.vy, 0); boat.position.y = st.y; }
      boat.updateMatrixWorld(true);
      st.freeboard = Math.max(fb, 0.06);
      // Angler deck follow + knee-damping low-pass stabilization:
      // The angler stands on the deck and turns with the hull horizontally (so the console never
      // swings into the lens), while flexed knees absorb rapid vertical surge and the inner ear
      // stabilizes horizon roll/pitch according to seaMotion ('comfort' | 'realistic' | 'steady').
      m.makeRotationFromEuler(boat.rotation);
      eye.copy(angler).applyMatrix4(m);
      const rawX = eye.x - angler.x;
      const rawY = st.y + eye.y - angler.y;
      const rawZ = eye.z - angler.z;
      if (!st.eyePrimed || dt <= 0) {
        st.kneeBaseY = rawY;
        st.eyeX = rawX; st.eyeY = rawY; st.eyeZ = rawZ;
        st.camP = st.p; st.camR = st.r;
        st.eyePrimed = true;
      } else {
        st.kneeBaseY = damp(st.kneeBaseY, rawY, mode.kneeFollow, dt);
        const surgeY = rawY - st.kneeBaseY;
        const flexY = clamp(surgeY * mode.kneeAbsorb, -mode.kneeMax, mode.kneeMax);
        st.eyeX = damp(st.eyeX, rawX, mode.eyeSmooth, dt);
        st.eyeY = damp(st.eyeY, rawY - flexY, mode.eyeSmooth, dt);
        st.eyeZ = damp(st.eyeZ, rawZ, mode.eyeSmooth, dt);
        st.camP = damp(st.camP, st.p, mode.angSmooth, dt);
        st.camR = damp(st.camR, st.r, mode.angSmooth, dt);
      }
      offset.set(st.eyeX, st.eyeY, st.eyeZ);
      return { offset, roll: -st.camR * mode.camRoll, pitch: st.camP * mode.camPitch };
    }
  };
}

function hullGeometry() {
  const S = 56, P = 17;                                // stations, points per side profile
  const pos = [], uv = [], col = [], idx = [];
  const white = new THREE.Color(0xc6c7bf), red = new THREE.Color(0x5e1f1b);
  const prof = (u) => {
    const b = beamAt(u), sh = sheerAt(u), k = keelAt(u), c = chineAt(u);
    const bc = b * 0.86;
    const out = [];
    for (let j = 0; j <= P; j++) {
      const t = j / P;
      let x, y;
      if (t < 0.35) { const s = t / 0.35; x = -lerp(b, bc, s) - Math.sin(s * Math.PI) * 0.04 * b; y = lerp(sh, c, s); }
      else if (t < 0.5) { const s = (t - 0.35) / 0.15; x = -lerp(bc, 0, s); y = lerp(c, k, Math.pow(s, 0.9)); }
      else if (t < 0.65) { const s = (t - 0.5) / 0.15; x = lerp(0, bc, s); y = lerp(k, c, Math.pow(s, 1.1)); }
      else { const s = (t - 0.65) / 0.35; x = lerp(bc, b, s) + Math.sin(s * Math.PI) * 0.04 * b; y = lerp(c, sh, s); }
      out.push([x, y]);
    }
    return out;
  };
  for (let i = 0; i <= S; i++) {
    const u = i / S, z = Z0 + u * L;
    const pr = prof(u);
    for (let j = 0; j <= P; j++) {
      const [x, y] = pr[j];
      pos.push(x, y, z);
      uv.push(u * 4, j / P);
      const cc = y < -0.04 ? red : white;
      col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < P; j++) { const a = i * (P + 1) + j, b0 = a + P + 1; idx.push(a, b0, a + 1, b0, b0 + 1, a + 1); }
  // the transom: a flat panel closing the stern, fanned from the first station's profile
  const base = pos.length / 3, pr0 = prof(0);
  pos.push(0, (pr0[0][1] + keelAt(0)) * 0.5, Z0); uv.push(0.5, 0.5); col.push(white.r, white.g, white.b);
  for (let j = 0; j < P; j++) idx.push(base, j, j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* The boot stripe as real geometry on the topsides: two ribbons that follow the hull, so the
   line is crisp instead of smeared across one row of hull vertices. */
function bootStripe(y0, y1, off, mat, S = 56) {
  const out = [];
  for (const sd of [-1, 1]) {
    const pos = [], idx = [];
    for (let i = 0; i <= S; i++) {
      const u = i / S, z = Z0 + u * L;
      // the stripe narrows toward the bow with the topsides, so it never overshoots the chine
      const yb = Math.max(y0, chineAt(u) + 0.02), yt = Math.max(y1, yb + 0.015);
      const xa = topsidesX(u, yb), xb = topsidesX(u, yt);
      if (xa === null || xb === null) { pos.push(0, -50, z, 0, -50, z); continue; }
      pos.push(sd * (xa - sd * off), yb, z, sd * (xb - sd * off), yt, z);
    }
    for (let i = 0; i < S; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = false; out.push(m);
  }
  return out;
}

/* the liner: from the gunwale down to the deck, inset from the hull, with a deck inside */
function linerAndDeck(mats) {
  const S = 44;
  const pos = [], idx = [], luv = [];
  const inset = 0.10, foot = 0.15;
  for (let i = 0; i <= S; i++) {
    const u = 0.02 + i / S * 0.93, z = Z0 + u * L;
    const b = Math.max(0.05, beamAt(u)), sh = sheerAt(u) - 0.06;
    // from under the cap's inner edge, down and slightly in to the sole
    for (const [x, y] of [[-b + inset, sh], [-b + foot, TOE + 0.004], [b - foot, TOE + 0.004], [b - inset, sh]]) { pos.push(x, y, z); luv.push(u * 6, y); }
  }
  for (let i = 0; i < S; i++) {
    const a = i * 4, b0 = a + 4;
    idx.push(a, a + 1, b0, b0, a + 1, b0 + 1);               // port side
    idx.push(a + 2, a + 3, b0 + 2, b0 + 2, a + 3, b0 + 3);   // starboard side
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const liner = new THREE.Mesh(g, mats.liner); liner.receiveShadow = true;

  // the deck: a flat sheet following the liner's foot, uv in metres, vertex-coloured with
  // occlusion so the corners under the coaming stay a shade darker than the open sole
  const shape = new THREE.Shape();
  const halfW = (u) => Math.max(0.05, beamAt(u) - 0.145);
  for (let i = 0; i <= S; i++) { const u = 0.02 + i / S * 0.93; const b = halfW(u), z = Z0 + u * L; i ? shape.lineTo(-b, z) : shape.moveTo(-b, z); }
  for (let i = S; i >= 0; i--) { const u = 0.02 + i / S * 0.93; shape.lineTo(halfW(u), Z0 + u * L); }
  const dg = new THREE.ShapeGeometry(shape, 2);
  dg.rotateX(Math.PI / 2);
  const p = dg.attributes.position, duv = new Float32Array(p.count * 2), dcol = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    duv[i * 2] = x; duv[i * 2 + 1] = z;
    const b = halfW(uAt(z));
    // distance to the coaming on either side, plus a little on the ends
    const edge = Math.min(1, (b - Math.abs(x)) / 0.30, (z - Z0 - 0.15) / 0.4, (Z0 + L * 0.98 - z) / 0.6);
    const k = 0.74 + 0.26 * clamp(edge, 0, 1);
    dcol[i * 3] = k; dcol[i * 3 + 1] = k; dcol[i * 3 + 2] = k * 0.99;
    p.setY(i, TOE);
  }
  dg.setAttribute('uv', new THREE.BufferAttribute(duv, 2));
  dg.setAttribute('color', new THREE.BufferAttribute(dcol, 3));
  // the shape was rotated face-down: flip it to face up
  dg.index.array.reverse(); dg.computeVertexNormals();
  const deck = new THREE.Mesh(dg, mats.deck); deck.receiveShadow = true;
  return [liner, deck];
}

/* the gunwale cap: a wide moulded rail along the sheer with a rounded outer lip and an inner
   return, so hull and deck are separated by something you can see and put a hand on */
function gunwaleCaps(mats) {
  const S = 60, out = [];
  // cross-section, measured outward from the sheer line: [outward, up]
  const sec = [[0.014, -0.085], [0.012, -0.012], [0.000, 0.004], [-0.052, 0.012], [-0.098, 0.006], [-0.104, -0.070]];
  for (const sd of [-1, 1]) {
    const pos = [], idx = [];
    for (let i = 0; i <= S; i++) {
      const u = i / S * 0.985, z = Z0 + u * L, b = beamAt(u), sh = sheerAt(u);
      for (const [dx, dy] of sec) pos.push(sd * (b + dx), sh + dy, z);
    }
    const n = sec.length;
    for (let i = 0; i < S; i++) for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b0 = a + n;
      idx.push(a, b0, a + 1, b0, b0 + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats.gel); m.castShadow = true; m.receiveShadow = true;
    out.push(m);
    // the shadow seam under the cap's inner lip: the line the eye reads as hull/deck
    const sp = [];
    for (let i = 0; i <= S; i++) {
      const u = i / S * 0.985;
      sp.push(new THREE.Vector3(sd * (beamAt(u) - 0.098), sheerAt(u) - 0.062, Z0 + u * L));
    }
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 120, 0.0075, 5), mats.seam);
    seam.castShadow = false; out.push(seam);
  }
  return out;
}

function stainless() { return new THREE.MeshStandardMaterial({ color: 0xa9b0b6, metalness: 1, roughness: 0.2 }); }

export function sportBoat() {
  const g = new THREE.Group();
  const deckMap = deckAlbedo(), deckN = nonSlipNormal();
  const cz = 1.4;                       // the console's station
  const mats = {
    hull: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, roughnessMap: gelcoatRough(), clearcoat: 0.9, clearcoatRoughness: 0.12, side: THREE.DoubleSide }),
    gel: new THREE.MeshPhysicalMaterial({ color: 0xa9aa9f, roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.16 }),
    liner: new THREE.MeshPhysicalMaterial({ color: 0x8d8c83, roughness: 0.52, clearcoat: 0.3, side: THREE.DoubleSide }),
    deck: new THREE.MeshStandardMaterial({ color: 0xe4e3db, vertexColors: true, map: deckMap, roughness: 0.8, normalMap: deckN, normalScale: new THREE.Vector2(1.0, 1.0) }),
    deckPlain: new THREE.MeshStandardMaterial({ color: 0xb9b8b0, map: deckMap, roughness: 0.8, normalMap: deckN, normalScale: new THREE.Vector2(1.0, 1.0) }),
    tube: new THREE.MeshStandardMaterial({ color: 0x34373a, roughness: 0.7, side: THREE.DoubleSide }),
    ss: stainless(),
    black: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5 }),
    darkGel: new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.62, metalness: 0.08 }),
    seam: new THREE.MeshStandardMaterial({ color: 0x30322f, roughness: 0.85 }),
    navy: new THREE.MeshPhysicalMaterial({ color: 0x16294a, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.15, side: THREE.DoubleSide }),
    pin: new THREE.MeshStandardMaterial({ color: 0x7d1f1c, roughness: 0.4, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x14222a, roughness: 0.05, metalness: 0.25, transparent: true, opacity: 0.58, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
    alu: new THREE.MeshStandardMaterial({ color: 0xaab0b6, metalness: 1, roughness: 0.3 }),
    canvas: new THREE.MeshStandardMaterial({ map: canvasMap(), roughness: 0.92, side: THREE.DoubleSide }),
    cushion: new THREE.MeshPhysicalMaterial({ color: 0x9d9784, roughness: 0.6, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) }),
    rope: new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.95 }),
    rub: new THREE.MeshStandardMaterial({ color: 0x33352f, roughness: 0.7, metalness: 0.1 }),
    stain: new THREE.MeshBasicMaterial({ map: stainMap(), transparent: true, opacity: 0.5, depthWrite: false, color: 0x6a6a54 })
  };
  applyCustomMap(mats.hull, 'map', 'boat_hull_gelcoat_salt_waterline_slimshi.jpg', {
    repeat: [1.05, 1.35],
    srgb: true,
    onApply: (m) => { m.color.setHex(0xffffff); }
  });
  applyCustomMap(mats.hull, 'bumpMap', 'boat_hull_gelcoat_salt_waterline_slimshi.jpg', {
    repeat: [1.05, 1.35],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.0028; }
  });
  // Mount Vol.6 moulded white gelcoat fiberglass diamond non-skid PBR texture onto sole & flush deck hatches
  applyCustomMap(mats.deck, 'map', 'boat_fiberglass_diamond_nonskid_slimshi.jpg', {
    repeat: [1.5, 1.5], srgb: true,
    onApply: (m) => { m.color.setHex(0xd4d5ce); }
  });
  applyCustomMap(mats.deck, 'bumpMap', 'boat_fiberglass_diamond_nonskid_slimshi.jpg', {
    repeat: [1.5, 1.5], srgb: false,
    onApply: (m) => { m.bumpScale = 0.0038; }
  });
  applyCustomMap(mats.deckPlain, 'map', 'boat_fiberglass_diamond_nonskid_slimshi.jpg', {
    repeat: [1.1, 1.1], srgb: true,
    onApply: (m) => { m.color.setHex(0xc4c5be); }
  });
  applyCustomMap(mats.deckPlain, 'bumpMap', 'boat_fiberglass_diamond_nonskid_slimshi.jpg', {
    repeat: [1.1, 1.1], srgb: false,
    onApply: (m) => { m.bumpScale = 0.0034; }
  });
  applyCustomMap(mats.cushion, 'map', 'boat_upholstery_diamond_stitched_vinyl_slimshi.jpg', {
    repeat: [2, 1], srgb: true,
    onApply: (m) => { m.color.setHex(0xdcd7ca); }
  });
  applyCustomMap(mats.cushion, 'bumpMap', 'boat_upholstery_diamond_stitched_vinyl_slimshi.jpg', {
    repeat: [2, 1], srgb: false,
    onApply: (m) => { m.bumpScale = 0.0026; }
  });
  const hull = new THREE.Mesh(hullGeometry(), mats.hull); hull.castShadow = true; hull.receiveShadow = true;
  g.add(hull, ...linerAndDeck(mats), ...gunwaleCaps(mats));
  // the boot stripe and a thin pinstripe above it, on the topsides
  for (const m of bootStripe(0.02, 0.15, 0.006, mats.navy)) g.add(m);
  for (const m of bootStripe(0.21, 0.245, 0.006, mats.pin)) g.add(m);

  /* the rubrail: a heavy rubber fender along the sheer, which is the thing you actually see
     from the deck and the one line that separates hull from deck on a real boat */
  for (const sd of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 44; i++) {
      const u = i / 44 * 0.985, b = beamAt(u);
      pts.push(new THREE.Vector3(sd * (b + 0.008), sheerAt(u) - 0.055, Z0 + u * L));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 150, 0.024, 10), mats.rub);
    tube.castShadow = true; g.add(tube);
    // and a stainless insert strip just above it
    const ins = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x * 0.9995, p.y + 0.036, p.z))), 150, 0.007, 6), mats.ss);
    g.add(ins);
  }

  // deck seams: recessed dark lines that break the sole into panels
  for (const z of [-4.35, -1.95, 0.15, 2.3]) {
    const u = uAt(z), w = Math.max(0.2, (beamAt(u) - 0.15) * 2 - 0.02);
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, 0.018), mats.seam);
    s.position.set(0, TOE - 0.002, z); g.add(s);
  }
  // the centre gutter from the console aft to the scuppers
  {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.006, 3.4), mats.seam);
    s.position.set(0, TOE - 0.002, -2.9); g.add(s);
  }
  // hatches on the deck: a dark gasket, a raised lid and a flush pull ring
  for (const [x, z, w, d] of [[0, -3.6, 1.0, 0.8], [0, 2.6, 0.8, 0.7], [-0.62, -1.2, 0.5, 0.5]]) {
    const gasket = new THREE.Mesh(new THREE.BoxGeometry(w + 0.025, 0.005, d + 0.025), mats.seam);
    gasket.position.set(x, TOE + 0.001, z); g.add(gasket);
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.deckPlain);
    lid.rotation.x = -Math.PI / 2; lid.position.set(x, TOE + 0.004, z); lid.receiveShadow = true; g.add(lid);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 14), mats.ss); ring.rotation.x = Math.PI / 2; ring.position.set(x, TOE + 0.019, z + d / 2 - 0.07); g.add(ring);
  }
  // occlusion under the console and the leaning post: the one thing that makes the sole
  // read as a deck under a structure rather than a flat white sheet
  for (const [x, z, sx, sz, op] of [[0, cz, 2.0, 1.6, 0.85], [0, cz + 1.25, 1.8, 1.3, 0.7]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshBasicMaterial({ map: stainMap(), transparent: true, depthWrite: false, opacity: op, color: 0x2c2c26 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, TOE + 0.003, z); g.add(m);
  }
  // weathering: bait stains and grime in the corners, a little darker than the tread
  for (const [x, z, sx, sz] of [[0.6, -2.9, 2.4, 1.6], [-0.7, 0.2, 1.9, 2.2], [0.1, -4.6, 1.8, 1.0]]) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mats.stain);
    st.rotation.x = -Math.PI / 2; st.rotation.z = Math.random() * 6; st.position.set(x, TOE + 0.004, z); g.add(st);
  }

  // flush rod holders in the caps: a stainless rim, a tube angled down and out, dark inside
  for (const sd of [-1, 1]) {
    for (const u of [0.10, 0.22, 0.34, 0.46]) {
      const x = sd * (beamAt(u) - 0.045), z = Z0 + u * L;
      const holder = new THREE.Group();
      holder.position.set(x, sheerAt(u) + 0.010, z);
      holder.rotation.set(-0.14, 0, -sd * 0.30);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 20), mats.ss); rim.rotation.x = Math.PI / 2; holder.add(rim);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.30, 16, 1, true), mats.tube);
      tube.position.y = -0.15; holder.add(tube);
      const bot = new THREE.Mesh(new THREE.CircleGeometry(0.040, 16), mats.black); bot.rotation.x = -Math.PI / 2; bot.position.y = -0.29; holder.add(bot);
      g.add(holder);
    }
    // pop-up cleats: a flush plate and two horns
    for (const u of [0.04, 0.60, 0.92]) {
      const cl = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.004, 0.055), mats.gel); plate.position.y = 0.002; cl.add(plate);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.004, 0.014), mats.seam); slot.position.y = 0.006; cl.add(slot);
      for (const s2 of [-1, 1]) { const horn = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.07, 4, 8), mats.ss); horn.rotation.z = Math.PI / 2; horn.position.set(s2 * 0.045, 0.012, 0); cl.add(horn); }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.024, 8), mats.ss); stem.position.y = 0.012; cl.add(stem);
      cl.position.set(sd * (beamAt(u) - 0.05), sheerAt(u) - 0.012, Z0 + u * L);
      cl.rotation.y = Math.PI / 2;
      g.add(cl);
    }
  }

  // bow rail: stainless tube on stanchions with base plates standing on the cap
  {
    const put = (pts, y) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.0115, 8), mats.ss);
    const railAt = (hAbove) => {
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28, side = t < 0.5 ? -1 : 1, s = t < 0.5 ? t * 2 : (1 - t) * 2;
        const u = lerp(0.57, 0.985, s);
        pts.push(new THREE.Vector3(side * Math.max(0.02, beamAt(u) - 0.06), sheerAt(u) + hAbove, Z0 + u * L));
      }
      return pts;
    };
    const top = railAt(0.60), mid = railAt(0.33);
    const t1 = put(top); t1.castShadow = true; g.add(t1);
    g.add(put(mid));
    for (let i = 0; i <= 28; i += 3) {
      const p = top[i], base = sheerAt(uAt(p.z)) - 0.01;
      const h = p.y - base;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, h, 8), mats.ss); st.position.set(p.x, base + h / 2, p.z); st.castShadow = true; g.add(st);
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.012, 14), mats.ss); pl.position.set(p.x, base + 0.008, p.z); g.add(pl);
    }
  }

  // console with windscreen, grab rail and a T-top
  {
    const con = new THREE.Mesh(new RoundedBoxGeometry(1.15, 1.1, 1.0, 4, 0.08), mats.gel);
    con.position.set(0, TOE + 0.55, cz); con.castShadow = true; g.add(con);
    // a moulded plinth so the console does not just grow out of the sole
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(1.23, 0.05, 1.08, 2, 0.02), mats.gel);
    plinth.position.set(0, TOE + 0.02, cz); g.add(plinth);
    // the dash: a sloped panel with gauges, a plotter and a wheel
    // the console's aft face carries a dark moulded panel, a glovebox and the dash; without
    // them the body is one white slab
    const face = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.52, 0.03, 2, 0.02), mats.darkGel);
    face.position.set(0, TOE + 0.44, cz + 0.502); g.add(face);
    const glove = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.16, 0.02, 2, 0.01), mats.seam);
    glove.position.set(0.22, TOE + 0.30, cz + 0.512); g.add(glove);
    const dash = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.04, 0.44, 2, 0.015), mats.black); dash.position.set(0, TOE + 0.76, cz - 0.40); dash.rotation.x = 0.5; g.add(dash);
    const dashPanelMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.82,
      clearcoatRoughness: 0.08
    });
    applyCustomMap(dashPanelMat, 'map', 'boat_console_radar_gauge_panel_slimshi.jpg', {
      repeat: [1, 1],
      srgb: true,
      onApply: (mat) => {
        mat.color.setHex(0xe9eef5);
        mat.emissive.setHex(0x102229);
        mat.emissiveIntensity = 0.22;
      }
    });
    applyCustomMap(dashPanelMat, 'bumpMap', 'boat_console_radar_gauge_panel_slimshi.jpg', {
      repeat: [1, 1],
      srgb: false,
      onApply: (mat) => { mat.bumpScale = 0.0022; }
    });
    const dashPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.28), dashPanelMat);
    dashPanel.position.set(0.02, TOE + 0.806, cz - 0.392);
    dashPanel.rotation.x = 0.5;
    g.add(dashPanel);
    for (const x of [-0.30, -0.12]) { const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 18), mats.alu); gauge.rotation.x = 0.5 + Math.PI / 2; gauge.position.set(x, TOE + 0.78, cz - 0.40); g.add(gauge); }
    const plot = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.22, 0.02, 2, 0.01), mats.black); plot.position.set(0.28, TOE + 0.80, cz - 0.38); plot.rotation.x = 0.5; g.add(plot);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.18), new THREE.MeshStandardMaterial({ color: 0x123028, roughness: 0.25, emissive: 0x0d2a26, emissiveIntensity: 0.6 }));
    scr.position.set(0.28, TOE + 0.805, cz - 0.394); scr.rotation.x = 0.5; g.add(scr);
    // the helm stands aft of the console, facing forward: the wheel is on the aft face
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.014, 8, 28), mats.black); wheel.position.set(-0.16, TOE + 0.90, cz + 0.53); wheel.rotation.set(0.42, 0, 0); g.add(wheel);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), mats.alu); sp.rotation.set(0.42, 0, k * Math.PI / 3); sp.position.set(-0.16, TOE + 0.90, cz + 0.53); g.add(sp); }
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.05, 14), mats.alu); boss.rotation.set(0.42 + Math.PI / 2, 0, 0); boss.position.set(-0.16, TOE + 0.90, cz + 0.55); g.add(boss);
    // windscreen: dark glass in an aluminium frame, raked back; one centre panel, two wings
    const ws = new THREE.Group(); ws.position.set(0, TOE + 0.72, cz - 0.50); ws.rotation.x = -0.34; g.add(ws);
    const centre = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.40), mats.glass); centre.position.set(0, 0.20, 0); ws.add(centre);
    for (const x of [-0.46, 0.46]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.40), mats.glass); side.position.set(x + Math.sign(x) * 0.14, 0.20, -0.11); side.rotation.y = -Math.sign(x) * 0.95; ws.add(side); }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.20, 8), mats.alu); top.rotation.z = Math.PI / 2; top.position.y = 0.41; ws.add(top);
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.16, 8), mats.alu); bot.rotation.z = Math.PI / 2; bot.position.y = -0.01; ws.add(bot);
    for (const x of [-0.47, 0.47]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.022), mats.alu); post.position.set(x, 0.20, 0); post.rotation.z = Math.sign(x) * 0.02; ws.add(post); }
    // a grab rail on the console's top edge, aft of the screen
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.5, TOE + 0.72, cz + 0.44), new THREE.Vector3(0, TOE + 0.80, cz + 0.46), new THREE.Vector3(0.5, TOE + 0.72, cz + 0.44)
    ]), 20, 0.011, 8), mats.ss); g.add(rail);

    // T-top: front legs stand on the console's top, rear legs on base plates in the sole —
    // nothing passes through the deck
    const topY = TOE + 1.95;
    for (const x of [-0.47, 0.47]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, topY - (TOE + 1.10), 12), mats.ss);
      l.position.set(x, (topY + TOE + 1.10) / 2, cz - 0.42); g.add(l);
    }
    for (const x of [-0.62, 0.62]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, topY - TOE, 12), mats.ss);
      l.position.set(x, (topY + TOE) / 2, cz + 0.62); g.add(l);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.016, 14), mats.ss); base.position.set(x, TOE + 0.008, cz + 0.62); g.add(base);
    }
    // a tube frame round the canvas, not a slab: the canvas is what you see from below
    const fw = 0.02;
    for (const [w, d, x, z] of [[1.56, fw, 0, cz - 0.9], [1.56, fw, 0, cz + 0.9], [fw, 1.82, -0.77, cz], [fw, 1.82, 0.77, cz]]) {
      const t = new THREE.Mesh(new RoundedBoxGeometry(w, 0.05, d, 2, 0.02), mats.ss); t.position.set(x, topY + 0.01, z); g.add(t);
    }
    const canopy = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.03, 1.78, 2, 0.01), mats.canvas); canopy.position.set(0, topY + 0.01, cz); canopy.castShadow = true; g.add(canopy);
    // rocket launchers on the aft rail, standing on the frame tube: the rims are above the
    // canvas and clear of it, the tubes never pass through the cloth
    for (const x of [-0.45, -0.15, 0.15, 0.45]) {
      const rh = new THREE.Group(); rh.position.set(x, topY + 0.035, cz + 0.90); rh.rotation.x = -0.30;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.027, 0.30, 14, 1, true), mats.ss); t.position.y = 0.15; rh.add(t);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0045, 6, 16), mats.ss); rim.rotation.x = Math.PI / 2; rim.position.y = 0.30; rh.add(rim);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.05, 12), mats.ss); foot.position.y = 0.01; rh.add(foot);
      g.add(rh);
    }
    // leaning post with a cushion, a backrest and a cooler under it
    const lp = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.72, 0.52, 3, 0.05), mats.gel); lp.position.set(0, TOE + 0.36, cz + 1.28); lp.castShadow = true; g.add(lp);
    const cush = new THREE.Mesh(new RoundedBoxGeometry(0.94, 0.16, 0.4, 4, 0.06), mats.cushion); cush.position.set(0, TOE + 0.79, cz + 1.24); cush.castShadow = true; g.add(cush);
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.34, 0.12, 3, 0.05), mats.cushion); back.position.set(0, TOE + 1.02, cz + 1.48); back.rotation.x = -0.12; g.add(back);
    const cool = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.34, 0.40, 3, 0.05), new THREE.MeshPhysicalMaterial({ color: 0xd8d6cc, roughness: 0.45, clearcoat: 0.5 })); cool.position.set(0, TOE + 0.18, cz + 0.86); g.add(cool);
    const coolLid = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.06, 0.42, 3, 0.03), mats.navy); coolLid.position.set(0, TOE + 0.37, cz + 0.86); g.add(coolLid);
    // a footrest rail across the post
    const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.86, 8), mats.ss); fr.rotation.z = Math.PI / 2; fr.position.set(0, TOE + 0.30, cz + 1.0); g.add(fr);
  }

  // the transom: a moulded cap with engines hung on a bracket, all outside the cockpit
  {
    const sh = sheerAt(0);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(2.55, 0.10, 0.42, 3, 0.03), mats.cushion);
    seat.position.set(0, 0.90, Z0 + 0.22); seat.castShadow = true; g.add(seat);
    const seatFace = new THREE.Mesh(new RoundedBoxGeometry(2.55, 0.40, 0.06, 3, 0.02), mats.gel);
    seatFace.position.set(0, 0.70, Z0 + 0.40); g.add(seatFace);
    // the bracket both engines hang from
    const br = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.22, 0.18, 2, 0.03), mats.darkGel);
    br.position.set(0, 0.72, Z0 - 0.05); g.add(br);
  }
  // twin outboards
  for (const x of [-0.42, 0.42]) {
    const eng = new THREE.Group(); eng.position.set(x, 0.55, Z0 - 0.30);
    const cowlM = new THREE.MeshPhysicalMaterial({ color: 0x191b1e, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 });
    applyCustomMap(cowlM, 'map', 'boat_outboard_cowling_metallic_slimshi.jpg', {
      repeat: [1.2, 1.2],
      srgb: true,
      onApply: (m) => { m.color.setHex(0xf2f5f8); }
    });
    applyCustomMap(cowlM, 'bumpMap', 'boat_outboard_cowling_metallic_slimshi.jpg', {
      repeat: [1.2, 1.2],
      srgb: false,
      onApply: (m) => { m.bumpScale = 0.0016; }
    });
    const cowl = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.68, 0.70, 5, 0.16), cowlM);
    cowl.position.y = 0.36; eng.add(cowl);
    const topC = new THREE.Mesh(new RoundedBoxGeometry(0.40, 0.12, 0.62, 3, 0.05), cowlM); topC.position.y = 0.72; eng.add(topC);
    const stripeM = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.05, 0.58, 2, 0.02), mats.alu); stripeM.position.set(0, 0.24, 0.02); eng.add(stripeM);
    const mid = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.62, 0.32, 3, 0.05), cowlM); mid.position.set(0, -0.30, 0.06); eng.add(mid);
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.03, 0.46, 2, 0.012), mats.darkGel); plate.position.set(0, -0.62, 0.02); eng.add(plate);
    const skeg = new THREE.Mesh(new RoundedBoxGeometry(0.10, 0.30, 0.52, 3, 0.04), cowlM); skeg.position.set(0, -0.80, -0.02); eng.add(skeg);
    const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), mats.alu); prop.rotation.x = Math.PI / 2; prop.position.set(0, -0.82, 0.30); eng.add(prop);
    eng.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.add(eng);
  }
  // a coil of rope and an anchor on the foredeck
  {
    const coil = new THREE.Group(); coil.position.set(0.25, TOE + 0.02, 3.2);
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.16 - i * 0.012, 0.012, 6, 28), mats.rope); r.rotation.x = Math.PI / 2; r.position.y = i * 0.016; coil.add(r); }
    coil.rotation.y = 0.4;
    g.add(coil);
    const anchor = new THREE.Group(); anchor.position.set(-0.3, TOE + 0.02, 3.0); anchor.rotation.set(-Math.PI / 2, 0, 0.6);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), mats.ss); anchor.add(shank);
    for (const sd of [-1, 1]) { const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.18), mats.ss); fluke.position.set(sd * 0.08, -0.2, 0); fluke.rotation.z = sd * 0.5; anchor.add(fluke); }
    g.add(anchor);
  }
  g.traverse((o) => { if (o.isMesh && o.castShadow === false && o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 0.2) o.castShadow = true; });
  const out = bakeStatic(g);
  // what the sea needs to cut the hull out of itself, and what tells the swim this is a hull
  out.userData.footprint = hullFootprint();
  out.userData.isHull = true;
  out.userData.keep = true;
  return out;
}
