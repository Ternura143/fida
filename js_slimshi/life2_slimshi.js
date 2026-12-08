/* Ambient life that makes a swim feel inhabited: a dragonfly that comes to rest on the rod
   tip or the float, a grey heron stalking the shallows, ducks paddling with V-shaped wakes,
   and leaves drifting on the current. Each piece reacts to the angler: a moving rod scares
   the dragonfly, a cast or a splash puts the heron up, ducks steer away from the float. */

import * as THREE from 'three';
import { bakeStatic, bakeColored, disposeTree } from './props_slimshi.js';
import { clamp, lerp, damp, rand, pick } from './core_slimshi.js';
import { SHARED, gustAt } from './nature_slimshi.js';

const T = Array.from({ length: 12 }, () => new THREE.Vector3());

// Pre-allocated state sets & reusable structs for 100% Zero-GC hot loops
const ROD_PERCH_STATES = new Set(['ready', 'waiting', 'drift']);
const BITE_SIG_TYPES = new Set(['dun', 'hei', 'song', 'zou']);
const DISTURBED_STATES = new Set(['fight', 'casting', 'bite', 'back', 'fwd', 'strike', 'striking', 'landing']);
const PERCH_RES = { pos: new THREE.Vector3(), kind: 'float' };

// Precomputed circle tables for Zero-GC in-place heron neck tube updates (radial = 7 -> 8 ring verts)
const NECK_SEGS = 12;
const NECK_RADIAL = 7;
const NECK_RING = NECK_RADIAL + 1;
const NECK_R = 0.026;
const NECK_COS = new Float32Array(NECK_RING);
const NECK_SIN = new Float32Array(NECK_RING);
for (let j = 0; j < NECK_RING; j++) {
  const a = (j / NECK_RADIAL) * Math.PI * 2;
  NECK_COS[j] = Math.cos(a);
  NECK_SIN[j] = Math.sin(a);
}

// Pre-allocated particle descriptors passed to game.fx.normal.spawn (copied immediately, zero heap churn)
const MIST_COLOR = [0.90, 0.95, 0.97];
const MIST_SPEC = {
  life: 4.8, vx: 0, vy: 0.025, vz: 0, grav: -0.006, drag: 0.32,
  size: 0.25, grow: 1.85, alpha: 0.062, color: MIST_COLOR, wobble: 0.055
};
const DIP_DROP_COLOR = [0.88, 0.95, 0.98];
const DIP_DROP_SPEC = {
  life: 0.34, vx: 0, vy: 0.62, vz: 0, grav: 9.8, drag: 0.65,
  size: 0.006, grow: 0, alpha: 0.72, color: DIP_DROP_COLOR, water: 'above'
};
const INSECT_COLOR = [0.94, 0.90, 0.70];
const INSECT_SPEC = {
  life: 1.35, vx: 0, vy: 0.07, vz: 0, grav: 0.04, drag: 0.48,
  size: 0.0085, grow: 0, alpha: 0.76, color: INSECT_COLOR, wobble: 0.28
};
const STREAM_BUB_COLOR = [0.82, 0.96, 0.96];
const STREAM_BUB_SPEC = {
  life: 1.65, vx: 0, vy: 0.26, vz: 0, grav: -0.18, drag: 0.8,
  size: 0.009, grow: 0.2, alpha: 0.54, color: STREAM_BUB_COLOR, water: 'below', wobble: 0.14
};
const FIREFLY_SPOTS = new Set(['reservoir', 'villa', 'ditch', 'stream', 'neighbor']);

const FIREFLY_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uPixScale, uWind, uWaterLevel;
varying float vGlow;
varying float vWarmth;
void main() {
  float t = uTime;
  float ph = aSeed.x * 6.2831853;
  float rad = 0.42 + aSeed.y * 0.78;
  vec3 wp = position;
  // Gentle figure-8 hovering & reed-skimming bob with light wind sway
  wp.x += sin(t * (0.48 + aSeed.z * 0.26) + ph) * rad + cos(t * 0.23 + ph * 1.7) * 0.28 + uWind * 0.08 * sin(t * 0.7 + ph);
  wp.z += cos(t * (0.41 + aSeed.y * 0.24) + ph * 1.3) * rad + sin(t * 0.29 + ph * 0.8) * 0.26;
  wp.y += sin(t * (1.15 + aSeed.z * 0.55) + ph * 2.1) * 0.22 + cos(t * 0.52 + ph) * 0.12;
  wp.y = max(wp.y, uWaterLevel + 0.14);
  // Organic Luciola courtship lantern pulse (soft swell + warm linger + restful pause)
  float cyc = fract(t * (0.16 + aSeed.z * 0.15) + aSeed.x);
  float pulse = smoothstep(0.04, 0.26, cyc) * (1.0 - smoothstep(0.46, 0.86, cyc));
  vGlow = 0.10 + 0.90 * pow(pulse, 1.2);
  vWarmth = aSeed.w;
  vec4 mv = modelViewMatrix * vec4(wp, 1.0);
  float distFade = 1.0 - smoothstep(18.0, 30.0, -mv.z);
  vGlow *= distFade;
  gl_PointSize = clamp((0.052 + 0.028 * aSeed.y) * uPixScale / max(1.1, -mv.z), 2.2, 24.0);
  gl_Position = projectionMatrix * mv;
}`;

const FIREFLY_FRAG = /* glsl */`
uniform float uAlpha;
varying float vGlow;
varying float vWarmth;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float halo = pow(max(0.0, 1.0 - r), 2.6);
  float core = exp(-r * r * 14.0);
  float a = (halo * 0.58 + core * 0.92) * vGlow * uAlpha;
  if (a < 0.004) discard;
  // Warm chartreuse-gold lantern palette
  vec3 outerCol = mix(vec3(1.38, 1.92, 0.40), vec3(1.92, 1.62, 0.34), vWarmth);
  vec3 col = mix(outerCol, vec3(2.25, 2.42, 1.08), core * 0.72);
  gl_FragColor = vec4(col * a, a);
}`;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- the dragonfly ---------- */

/* Veined, faintly amber wings with a dark pterostigma near the tip (shared across swims). */
let sharedWingTex = null;
function wingTexture() {
  if (sharedWingTex) return sharedWingTex;
  const t = canvasTex(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(220,200,150,.55)'); grad.addColorStop(0.3, 'rgba(235,240,245,.28)'); grad.addColorStop(1, 'rgba(235,240,245,.2)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(0, h * 0.45); g.quadraticCurveTo(w * 0.2, 2, w * 0.95, h * 0.3); g.quadraticCurveTo(w, h * 0.5, w * 0.95, h * 0.7); g.quadraticCurveTo(w * 0.3, h - 2, 0, h * 0.55); g.fill();
    g.strokeStyle = 'rgba(40,40,30,.55)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, h * 0.5); g.quadraticCurveTo(w * 0.5, h * (0.25 + i * 0.12), w * 0.96, h * (0.32 + i * 0.09)); g.stroke(); }
    g.lineWidth = 0.6;
    for (let x = 10; x < w * 0.95; x += 7) { g.beginPath(); g.moveTo(x, h * 0.2); g.lineTo(x + 3, h * 0.8); g.stroke(); }
    g.fillStyle = 'rgba(30,24,18,.85)'; g.fillRect(w * 0.82, h * 0.28, w * 0.06, h * 0.12);
  });
  t.userData.shared = true;
  sharedWingTex = t;
  return t;
}

export function dragonflyModel(color = 0x2a7ab8) {
  const root = new THREE.Group();
  const g = new THREE.Group();      // the body: baked into one mesh per material
  const shell = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.25, clearcoat: 1, iridescence: 0.8, iridescenceIOR: 1.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
  // abdomen: ten tapering segments with dark rings
  for (let i = 0; i < 10; i++) {
    const r = 0.0034 * (1 - i * 0.05);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.0062, 8), i % 2 ? shell : dark);
    seg.rotation.x = Math.PI / 2; seg.position.z = -0.012 - i * 0.0062;
    g.add(seg);
  }
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 12, 10), shell); thorax.scale.set(0.9, 0.95, 1.4); thorax.position.z = 0.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), dark); head.position.z = 0.011;
  g.add(thorax, head);
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x3a6a4a, roughness: 0.15, metalness: 0.3, clearcoat: 1, iridescence: 1 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 12, 10), eyeM); e.position.set(s * 0.0035, 0.0015, 0.012); g.add(e); }
  // six thin legs
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0004, 0.011, 3), dark);
    leg.position.set(s * 0.004, -0.005, 0.004 - k * 0.004); leg.rotation.set(0.3 - k * 0.3, 0, s * 0.7);
    g.add(leg);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  bakeStatic(g);
  root.add(g);
  const wm = new THREE.MeshStandardMaterial({ map: wingTexture(), transparent: true, side: THREE.DoubleSide, roughness: 0.15, metalness: 0.1, depthWrite: false });
  wm.forceSinglePass = true;     // thin film: one pass, not a back pass and a front pass
  const wings = [];
  for (const s of [-1, 1]) for (const [f, len] of [[0.003, 0.046], [-0.006, 0.042]]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.003, 0.004, f);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(len, len * 0.24), wm);
    w.rotation.x = -Math.PI / 2; w.position.x = s * len / 2;
    if (s < 0) w.rotation.z = Math.PI;
    pivot.add(w); root.add(pivot); wings.push({ pivot, s, f });
  }
  root.scale.setScalar(1.35);
  return { group: root, wings };
}

/* ---------- the heron ---------- */

function featherTex(base, dark) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.lineWidth = 1;
      const x = Math.random() * w, y = Math.random() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-3, 3), y + rand(4, 12)); g.stroke();
    }
    if (dark) { g.fillStyle = dark; g.fillRect(0, h * 0.7, w, h * 0.3); }
  });
}

export function heronModel() {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ map: featherTex('#9aa0a6', '#3a3e44'), roughness: 0.95 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.9 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.8 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xd8a83a, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), grey); body.scale.set(0.75, 0.7, 1.35); body.position.y = 0.78;
  body.rotation.x = -0.35;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 8), grey); tail.rotation.x = -Math.PI / 2 - 0.5; tail.position.set(0, 0.7, -0.25);
  g.add(body, tail);
  // neck: an S-curve; its tip (the head) is animated by moving the control points
  const neckGroup = new THREE.Group(); g.add(neckGroup);
  const neckMat = white;
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), white); skull.scale.set(0.8, 0.85, 1.3);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.16, 5), black); crest.rotation.x = -Math.PI / 2 - 0.3; crest.position.set(0, 0.02, -0.09);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8, 0, Math.PI * 2, 0, 0.6), black); stripe.scale.set(0.82, 0.6, 1.25); stripe.position.y = 0.006;
  const bill = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.16, 8), yellow); bill.rotation.x = Math.PI / 2; bill.position.z = 0.12;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), new THREE.MeshStandardMaterial({ color: 0xf0d040, emissive: 0x302000 })); eye.position.set(0.03, 0.01, 0.03);
  const eye2 = eye.clone(); eye2.position.x = -0.03;
  head.add(skull, crest, stripe, bill, eye, eye2);
  g.add(head);
  // legs
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.62, 6), yellow); leg.position.set(s * 0.05, 0.36, 0.02); g.add(leg);
    for (let t = -1; t <= 1; t++) { const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.09, 4), yellow); toe.rotation.set(Math.PI / 2, t * 0.5, 0); toe.position.set(s * 0.05 + t * 0.02, 0.05, 0.05); g.add(toe); }
  }
  // folded wings: long dark primaries along the sides
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), grey); w.scale.set(0.25, 0.5, 1.6); w.position.set(s * 0.1, 0.8, -0.04); w.rotation.x = -0.35;
    g.add(w);
  }
  let neck = null;
  const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  function evalSplineYZ(u, outVec) {
    // Open uniform Catmull-Rom over 4 points in x = 0 plane (3 segments)
    const segF = clamp(u, 0, 1) * 3;
    const seg = Math.min(2, segF | 0);
    const t = segF - seg;
    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[seg + 1];
    const p3 = pts[Math.min(3, seg + 2)];
    const t2 = t * t, t3 = t2 * t;
    const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    const z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
    return outVec.set(0, y, z);
  }
  function setNeck(reach, down) {
    // reach 0 = coiled S, 1 = stretched forward; down lowers the head toward the water
    pts[0].set(0, 0.86, 0.15);
    pts[1].set(0, 1.02 + reach * 0.05, 0.12 - (1 - reach) * 0.08);
    pts[2].set(0, 1.12 + reach * 0.08 - down * 0.5, 0.22 + reach * 0.3);
    pts[3].set(0, 1.18 + reach * 0.02 - down * 0.95, 0.27 + reach * 0.45 + down * 0.15);
    if (neck && Math.abs(reach - neck.userData.r) < 0.002 && Math.abs(down - neck.userData.d) < 0.002) return;
    if (!neck) {
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), NECK_SEGS, NECK_R, NECK_RADIAL, false);
      tube.attributes.position.setUsage(THREE.DynamicDrawUsage);
      tube.attributes.normal.setUsage(THREE.DynamicDrawUsage);
      neck = new THREE.Mesh(tube, neckMat);
      neck.castShadow = true;
      neckGroup.add(neck);
    } else {
      // Zero-GC in-place vertex & normal update (eliminates per-frame CatmullRomCurve3 + TubeGeometry churn)
      const posArr = neck.geometry.attributes.position.array;
      const nrmArr = neck.geometry.attributes.normal.array;
      for (let i = 0; i <= NECK_SEGS; i++) {
        const u = i / NECK_SEGS;
        evalSplineYZ(u, T[8]);
        const uA = Math.max(0, u - 0.02), uB = Math.min(1, u + 0.02);
        evalSplineYZ(uA, T[9]);
        evalSplineYZ(uB, T[10]);
        let ty = T[10].y - T[9].y, tz = T[10].z - T[9].z;
        const tl = Math.hypot(ty, tz) || 1;
        ty /= tl; tz /= tl;
        // Normal in YZ plane orthogonal to tangent; binormal is (+1, 0, 0)
        const nyAxisY = -tz, nyAxisZ = ty;
        const baseIdx = i * NECK_RING * 3;
        for (let j = 0; j < NECK_RING; j++) {
          const c = NECK_COS[j], s = NECK_SIN[j];
          const nx = c;
          const ny = s * nyAxisY;
          const nz = s * nyAxisZ;
          const o = baseIdx + j * 3;
          posArr[o] = nx * NECK_R;
          posArr[o + 1] = T[8].y + ny * NECK_R;
          posArr[o + 2] = T[8].z + nz * NECK_R;
          nrmArr[o] = nx;
          nrmArr[o + 1] = ny;
          nrmArr[o + 2] = nz;
        }
      }
      neck.geometry.attributes.position.needsUpdate = true;
      neck.geometry.attributes.normal.needsUpdate = true;
    }
    neck.userData.r = reach; neck.userData.d = down;
    head.position.copy(pts[3]);
    head.rotation.x = down * 1.1 - 0.15;
  }
  setNeck(0, 0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // the parts that never move against each other become one mesh per material; the head and
  // the neck keep theirs (they are animated)
  head.userData.keep = true; neckGroup.userData.keep = true;
  bakeStatic(g);
  bakeColored(head);
  const wingsOpen = [];
  // flight wings, hidden until it takes off
  const fw = new THREE.BufferGeometry();
  fw.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.18, 0.85, 0, -0.1, 0.7, 0, 0.12], 3));
  fw.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
  fw.setIndex([0, 1, 2, 0, 2, 3]); fw.computeVertexNormals();
  const fwm = new THREE.MeshStandardMaterial({ map: featherTex('#8a9096', '#2a2e34'), side: THREE.DoubleSide, roughness: 0.95 });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(fw, fwm); m.scale.x = s; m.position.set(0, 0.85, 0); m.visible = false; g.add(m); wingsOpen.push(m); }
  return { group: g, setNeck, head, wingsOpen };
}

/* ---------- ducks ---------- */

export function duckModel(kind = 'mallard', male = true) {
  const g = new THREE.Group();
  const cols = kind === 'mandarin'
    ? (male ? { body: 0xb86a3a, head: 0x3a5a3a, cheek: 0xe8d8b0, bill: 0xd83a2a, back: 0x5a3a2a } : { body: 0x8a7a6a, head: 0x7a6a5a, cheek: 0xd8d0c0, bill: 0x6a5a4a, back: 0x6a5a4a })
    : (male ? { body: 0xb8b0a8, head: 0x1a5a3a, cheek: 0x1a5a3a, bill: 0xe0c040, back: 0x6a5040 } : { body: 0x9a7a5a, head: 0x8a6a4a, cheek: 0x8a6a4a, bill: 0xc08a3a, back: 0x7a5a3a });
  const cache = new Map();
  const m = (c, r = 0.8) => { const k = `${c}|${r}`; if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: r })); return cache.get(k); };
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), m(cols.body)); body.scale.set(0.85, 0.62, 1.35); body.position.y = 0.035;
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), m(cols.back)); back.scale.set(0.8, 0.5, 1.3); back.position.set(0, 0.05, -0.02);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 6), m(cols.back)); tail.rotation.x = -Math.PI / 2 - 0.5; tail.position.set(0, 0.07, -0.17);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.1, 8), m(cols.head, 0.4)); neck.position.set(0, 0.11, 0.11); neck.rotation.x = 0.3;
  const head = new THREE.Group(); head.position.set(0, 0.17, 0.13);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), m(cols.head, male ? 0.35 : 0.8)); skull.scale.set(0.85, 0.95, 1.15);
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), m(cols.cheek)); cheek.position.set(0, -0.01, 0.015); cheek.scale.set(1.5, 0.8, 1);
  const bill = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.055), m(cols.bill, 0.5)); bill.position.set(0, -0.008, 0.06);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), m(0x0a0a0a, 0.2)); eye.position.set(0.032, 0.01, 0.018);
  const eye2 = eye.clone(); eye2.position.x = -0.032;
  head.add(skull, cheek, bill, eye, eye2);
  if (kind === 'mallard' && male) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 6, 14), m(0xf0f0f0)); ring.position.set(0, 0.07, 0.115); ring.rotation.x = Math.PI / 2 + 0.3; g.add(ring); }
  if (kind === 'mandarin' && male) {
    for (const s of [-1, 1]) { const sail = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10, 0, Math.PI), m(0xd8782a)); sail.position.set(s * 0.06, 0.1, -0.04); sail.rotation.set(0, s * Math.PI / 2, 0); g.add(sail); }
  }
  g.add(body, back, tail, neck);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  bakeColored(g);
  bakeColored(head);
  head.userData.keep = true;
  g.add(head);
  return { group: g, head };
}

/* a slender willow / bamboo leaf silhouette (shared across swims) */
let sharedLeafTex = null;
function leafTexture() {
  if (sharedLeafTex) return sharedLeafTex;
  const t = canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    const gr = g.createLinearGradient(0, 4, 0, 60);
    gr.addColorStop(0, '#f4f6ea');
    gr.addColorStop(0.55, '#ffffff');
    gr.addColorStop(1, '#dce2cc');
    g.fillStyle = gr;
    // Tapered lanceolate bamboo / willow blade with natural slight curve
    g.beginPath();
    g.moveTo(32, 2);
    g.quadraticCurveTo(47, 22, 33, 62);
    g.quadraticCurveTo(18, 24, 32, 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,.32)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(32, 4); g.quadraticCurveTo(33, 32, 33, 60); g.stroke();
    g.lineWidth = 0.75;
    for (let i = 0; i < 5; i++) {
      const y = 14 + i * 8;
      g.beginPath();
      g.moveTo(32.5, y); g.lineTo(25, y - 5);
      g.moveTo(32.5, y); g.lineTo(40, y - 5);
      g.stroke();
    }
  });
  t.userData.shared = true;
  sharedLeafTex = t;
  return t;
}

/* slender azure/emerald damselflies (豆娘) in 2 instanced draws (body + fluttering wings) */
let sharedDamselBodyGeo = null;
let sharedDamselWingGeo = null;
function createDamselflies(count) {
  if (!sharedDamselBodyGeo) {
    const bg = new THREE.CylinderGeometry(0.0018, 0.0010, 0.044, 5);
    bg.rotateX(Math.PI / 2);
    sharedDamselBodyGeo = bg;
    sharedDamselBodyGeo.userData.shared = true;
  }
  if (!sharedDamselWingGeo) {
    const wg = new THREE.PlaneGeometry(0.044, 0.011, 2, 1);
    wg.rotateX(-Math.PI / 2);
    sharedDamselWingGeo = wg;
    sharedDamselWingGeo.userData.shared = true;
  }
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x18b49a, metalness: 0.55, roughness: 0.25 });
  const wingMat = new THREE.MeshStandardMaterial({
    map: wingTexture(), transparent: true, opacity: 0.65,
    side: THREE.DoubleSide, roughness: 0.15, depthWrite: false
  });
  wingMat.forceSinglePass = true;
  const body = new THREE.InstancedMesh(sharedDamselBodyGeo, bodyMat, count);
  const wings = new THREE.InstancedMesh(sharedDamselWingGeo, wingMat, count * 2);
  const c0 = new THREE.Color(0x18b89c), c1 = new THREE.Color(0x2896e0);
  for (let i = 0; i < count; i++) body.setColorAt(i, i % 2 === 0 ? c0 : c1);
  if (body.instanceColor) body.instanceColor.needsUpdate = true;
  body.frustumCulled = false; wings.frustumCulled = false;
  body.castShadow = false; wings.castShadow = false;
  return { body, wings };
}

/* ---------- the life manager ---------- */

export function createLife2(game, spot) {
  const scene = game.scene;
  const water = spot.water;
  const cfg = spot.life2 || {};
  const L = { items: [] };
  const isFresh = !spot.frozen && spot.id !== 'harbor' && spot.id !== 'coast';
  const anglerXZ = new THREE.Vector2(spot.angler.x, spot.angler.z);
  const look = new THREE.Vector2(spot.look.x, spot.look.z).normalize();
  const isWater = (x, z) => (spot.fishZone ? spot.fishZone(x, z) : true) && (spot.depthAt ? spot.depthAt(x, z) > 0.3 : true);
  const isShallowMargin = (x, z) => {
    const d = spot.depthAt ? spot.depthAt(x, z) : 0.6;
    return d > 0.08 && d < 1.35 && (spot.fishZone ? spot.fishZone(x, z) : true);
  };
  const isNearBankCanopy = (x, z) => {
    if (!spot.depthAt) return isWater(x, z);
    const d = spot.depthAt(x, z);
    return d > 0.12 && d < 2.2 && (spot.fishZone ? spot.fishZone(x, z) : true);
  };

  // Zero-GC point sampler writing directly into `outVec` (returns true if found)
  function findPointInto(outVec, dMin, dMax, test, tries = 200) {
    for (let i = 0; i < tries; i++) {
      const a = rand(-1.1, 1.1), d = rand(dMin, dMax);
      const ca = Math.cos(a), sa = Math.sin(a);
      const dirX = look.x * ca - look.y * sa;
      const dirZ = look.x * sa + look.y * ca;
      const x = anglerXZ.x + dirX * d, z = anglerXZ.y + dirZ * d;
      if (test(x, z)) {
        outVec.set(x, 0, z);
        return true;
      }
    }
    return false;
  }
  function findPoint(dMin, dMax, test, tries = 200) {
    const out = new THREE.Vector3();
    return findPointInto(out, dMin, dMax, test, tries) ? out : null;
  }

  /* the dragonfly that skims the water surface and visits the tai float tip (or a still rod tip) */
  game.dragonflyOnFloat = null;
  const floatPerchState = { weight: 1.0, t: 0 };
  let fly = null;
  if (cfg.dragonfly !== false && isFresh) {
    // Kingfisher emerald-blue or cardinal crimson-red iridescent dragonfly
    const m = dragonflyModel(pick([0x188cc8, 0xd42e24, 0x1aa084]));
    scene.add(m.group);
    fly = {
      m,
      pos: new THREE.Vector3(spot.angler.x + 3, 1.5, spot.angler.z - 6),
      target: new THREE.Vector3(),
      state: 'away',
      t: rand(3.5, 8.5),
      perchKind: null,
      perchElapsed: 0,
      hover: 0,
      lt: 0,
      skimElapsed: 0,
      dipCooldown: rand(1.5, 3.2)
    };
    fly.m.group.visible = false;
  }
  function perchTarget() {
    const md = game.mode;
    if (!md || game.state !== 'play') return null;
    // In 台钓 (tai) while waiting for a bite, perch delicately right atop the float's tip cap
    if (game.modeId === 'tai' && md.float && md.state === 'waiting') {
      const tipL = md.float.tipLocal || T[2].set(0, 0.16, 0);
      md.float.group.updateMatrixWorld(true);
      md.float.group.localToWorld(PERCH_RES.pos.copy(tipL));
      PERCH_RES.pos.y += 0.006;
      PERCH_RES.kind = 'float';
      return PERCH_RES;
    }
    if (game.modeId !== 'tai' && md.rod && ROD_PERCH_STATES.has(md.state)) {
      PERCH_RES.pos.copy(md.rod.tipPos);
      PERCH_RES.kind = 'rod';
      return PERCH_RES;
    }
    return null;
  }
  function clearFloatPerch(startled = false) {
    if (game.dragonflyOnFloat) {
      if (startled && fly && water && water.addRipple) {
        water.addRipple(fly.pos.x, fly.pos.z, 0.045);
      }
      game.dragonflyOnFloat = null;
    }
  }
  function setFlyWingBeat(wings, time, freq, amp, yRot) {
    for (let wi = 0; wi < wings.length; wi++) {
      const w = wings[wi];
      w.pivot.rotation.z = w.s * Math.sin(time * freq + (w.f > 0 ? 0 : 1.55)) * amp;
      w.pivot.rotation.y = yRot;
    }
  }
  function updateFly(dt, time, night) {
    if (!fly) { clearFloatPerch(false); return; }
    const f = fly;
    const md = game.mode;
    const tgt = perchTarget();
    const perch = tgt ? tgt.pos : null;
    const perchKind = tgt ? tgt.kind : null;
    const tipMoving = md && md.rod && md.rod.tipVel && md.rod.tipVel.length() > 0.32;
    const playerStruck = game.input && (game.input.pressed || (game.input.keys && game.input.keys.has('Space')));
    const disturbed = tipMoving
      || (f.state === 'perched' && f.perchKind === 'float' && (playerStruck || game.modeId !== 'tai' || !md || md.state !== 'waiting'))
      || (md && md.signal && BITE_SIG_TYPES.has(md.signal.type))
      || (md && DISTURBED_STATES.has(md.state))
      || game.scared;

    if (night > 0.4) {
      clearFloatPerch(false);
      f.m.group.visible = false;
      f.state = 'away';
      f.t = rand(10, 22);
      return;
    }

    if (f.state === 'away') {
      clearFloatPerch(false);
      f.m.group.visible = false;
      f.t -= dt;
      if (f.t <= 0) {
        if (perch && !disturbed && Math.random() < 0.58) {
          f.state = 'approach';
          f.perchKind = perchKind;
          f.hover = 0;
          f.lt = 0;
          f.pos.copy(perch).add(T[3].set(rand(-3.2, 3.2), rand(0.65, 1.45), rand(-3.5, -1.2)));
          f.target.copy(perch).add(T[3].set(rand(-0.5, 0.5), 0.28, rand(-0.5, 0.5)));
          f.m.group.position.copy(f.pos);
          f.m.group.visible = true;
        } else if (!game.scared && water && findPointInto(T[3], 3.8, 12.5, isWater, 24)) {
          // Skim low over the water surface, darting and dipping its tail to dimple the film
          f.state = 'skim';
          f.skimElapsed = 0;
          f.t = rand(6.5, 11.5);
          f.hover = 0;
          f.dipCooldown = rand(1.2, 2.6);
          const wy = water.heightAt(T[3].x, T[3].z, time);
          f.pos.set(T[3].x + rand(-2.2, 2.2), wy + rand(0.25, 0.55), T[3].z + rand(-1.5, 1.5));
          f.target.set(T[3].x, wy + rand(0.06, 0.18), T[3].z);
          f.m.group.position.copy(f.pos);
          f.m.group.visible = true;
        } else {
          f.t = rand(3.5, 7.5);
        }
      }
      return;
    }

    if (f.state === 'skim') {
      clearFloatPerch(false);
      if (game.scared) {
        f.state = 'leave'; f.hover = 0; f.lt = 0;
        return;
      }
      f.t -= dt;
      f.skimElapsed += dt;
      f.hover -= dt;
      f.dipCooldown -= dt;
      // Transition from water-skimming straight onto a waiting float/rod if available
      if (f.skimElapsed > 3.2 && perch && !disturbed && Math.random() < dt * 0.45) {
        f.state = 'approach';
        f.perchKind = perchKind;
        f.hover = 0.2;
        return;
      }
      if (f.hover <= 0) {
        f.hover = rand(0.65, 1.55);
        if (findPointInto(T[3], 3.4, 12.8, isWater, 16)) {
          const wy = water ? water.heightAt(T[3].x, T[3].z, time) : 0;
          const willDip = f.dipCooldown <= 0;
          f.target.set(T[3].x, wy + (willDip ? 0.012 : rand(0.05, 0.22)), T[3].z);
          if (willDip) f.dipCooldown = rand(2.2, 4.4);
        }
      }
      f.pos.lerp(f.target, 1 - Math.exp(-dt * 4.6));
      const wyNow = water ? water.heightAt(f.pos.x, f.pos.z, time) : 0;
      if (f.pos.y < wyNow + 0.016) {
        f.pos.y = wyNow + 0.014;
        if (f.dipCooldown > 1.8 && water && water.addRipple) {
          f.dipCooldown = 1.75;
          water.addRipple(f.pos.x, f.pos.z, 0.042);
          if (game.fx && game.fx.normal) {
            DIP_DROP_SPEC.vx = rand(-0.18, 0.18);
            DIP_DROP_SPEC.vz = rand(-0.18, 0.18);
            game.fx.normal.spawn(f.pos.x, wyNow + 0.01, f.pos.z, DIP_DROP_SPEC);
          }
          f.target.y = wyNow + rand(0.14, 0.28);
        }
      }
      f.m.group.position.copy(f.pos);
      f.m.group.position.y += Math.sin(time * 11) * 0.005;
      T[4].subVectors(f.target, f.pos); T[4].y = 0;
      if (T[4].lengthSq() > 1e-5) f.m.group.lookAt(f.pos.x + T[4].x, f.pos.y, f.pos.z + T[4].z);
      const glide = Math.sin(time * 2.4) > 0.35 ? 0.18 : 0.56;
      setFlyWingBeat(f.m.wings, time, 84, glide, 0);
      if (f.t <= 0) {
        f.state = 'leave'; f.hover = 0; f.lt = 0;
      }
      return;
    }

    if (f.state === 'approach') {
      clearFloatPerch(false);
      if (!perch || disturbed) {
        f.state = 'leave'; f.hover = 0; f.lt = 0;
      } else {
        f.hover -= dt;
        const d = f.pos.distanceTo(perch);
        if (d < 0.32) {
          // Final poised hover directly over the float tip before touching down
          f.state = 'settle';
          f.t = rand(0.38, 0.68);
        } else if (f.hover <= 0) {
          f.hover = rand(0.28, 0.65);
          f.target.copy(perch).add(T[3].set(rand(-0.8, 0.8), rand(0.12, 0.38), rand(-0.8, 0.8)).multiplyScalar(Math.min(1, d * 0.36)));
        }
        f.pos.lerp(f.target, 1 - Math.exp(-dt * 5.5));
        f.m.group.position.copy(f.pos);
        f.m.group.position.y += Math.sin(time * 13) * 0.006;
        T[4].subVectors(perch, f.pos); T[4].y = 0;
        if (T[4].lengthSq() > 1e-5) f.m.group.lookAt(f.pos.x + T[4].x, f.pos.y, f.pos.z + T[4].z);
        setFlyWingBeat(f.m.wings, time, 88, 0.55, 0);
      }
      return;
    }

    if (f.state === 'settle') {
      clearFloatPerch(false);
      if (!perch || disturbed) {
        f.state = 'leave'; f.hover = 0; f.lt = 0;
        return;
      }
      f.t -= dt;
      // Hover 6 cm above float tip, descending gently onto the tip cap
      const u = clamp(1 - f.t / 0.55, 0, 1);
      f.target.copy(perch);
      f.target.y += (1 - u) * 0.065;
      f.pos.lerp(f.target, 1 - Math.exp(-dt * 9));
      f.m.group.position.copy(f.pos);
      setFlyWingBeat(f.m.wings, time, 95, 0.48 - 0.25 * u, 0);
      if (f.t <= 0 || f.pos.distanceTo(perch) < 0.015) {
        f.state = 'perched';
        f.perchKind = perchKind;
        f.perchElapsed = 0;
        // Perch on tai float tip for 2.5 ~ 5.0 seconds (longer on rod tip)
        f.t = perchKind === 'float' ? rand(2.5, 5.0) : rand(4.5, 9.5);
        if (perchKind === 'float' && water && water.addRipple) water.addRipple(perch.x, perch.z, 0.035);
      }
      return;
    }

    if (f.state === 'perched') {
      f.t -= dt;
      f.perchElapsed += dt;
      if (!perch || disturbed || f.t <= 0) {
        clearFloatPerch(true);
        f.state = 'leave';
        f.t = 0;
        f.hover = 0;
        f.lt = 0;
        // Startled upward-away burst vector
        f.target.copy(f.pos).add(T[3].set(rand(-3.2, 3.2), rand(0.65, 1.4), rand(-3.6, 1.2)));
        return;
      }
      f.pos.copy(perch);
      f.m.group.position.copy(perch);
      if (f.perchKind === 'float' && game.modeId === 'tai') {
        floatPerchState.weight = 1.0;
        floatPerchState.t = Math.round(f.perchElapsed * 1000) * 0.001;
        game.dragonflyOnFloat = floatPerchState;
      } else {
        clearFloatPerch(false);
      }
      // Wings settle flat and droop slightly forward, with an occasional crisp twitch
      const flick = Math.sin(time * 42) * Math.max(0, Math.sin(time * 1.15) - 0.92) * 6;
      const wings = f.m.wings;
      for (let wi = 0; wi < wings.length; wi++) {
        const w = wings[wi];
        w.pivot.rotation.z = w.s * (-0.07 + flick * 0.32);
        w.pivot.rotation.y = w.s * (w.f > 0 ? -0.24 : 0.19);
      }
      f.m.group.rotation.y += Math.sin(time * 0.8) * 0.0025;
      return;
    }

    if (f.state === 'leave') {
      clearFloatPerch(false);
      f.lt = (f.lt || 0) + dt;
      f.hover -= dt;
      if (f.hover <= 0) {
        f.hover = rand(0.32, 0.72);
        f.target.copy(f.pos).add(T[3].set(rand(-4.5, 4.5), rand(0.35, 1.25), rand(-4.8, -0.8)));
      }
      f.pos.lerp(f.target, 1 - Math.exp(-dt * 6.8));
      f.m.group.position.copy(f.pos);
      T[4].subVectors(f.target, f.pos); T[4].y = 0;
      if (T[4].lengthSq() > 1e-4) f.m.group.lookAt(f.pos.x + T[4].x, f.pos.y, f.pos.z + T[4].z);
      setFlyWingBeat(f.m.wings, time, 105, 0.62, 0);
      if (f.lt > 2.2) {
        f.state = 'away';
        f.m.group.visible = false;
        f.t = game.modeId === 'tai' ? rand(6, 14) : rand(7, 16);
      }
    }
  }

  /* slender damselflies (豆娘) skimming reed margins & shallow water film */
  let damsels = null;
  const o3 = new THREE.Object3D();
  if (cfg.damselflies !== false && isFresh) {
    const N_DAM = 3;
    const dm = createDamselflies(N_DAM);
    scene.add(dm.body, dm.wings);
    const items = [];
    for (let i = 0; i < N_DAM; i++) {
      const p0 = findPoint(3.2, 13.5, isShallowMargin, 40) || findPoint(3.5, 13.5, isWater, 40) || new THREE.Vector3(spot.angler.x + 2, 0.3, spot.angler.z - 5);
      items.push({
        pos: p0.clone().setY(0.18),
        goal: p0.clone().setY(0.14),
        yaw: rand(0, 6.28),
        t: rand(0.4, 1.8),
        dipT: rand(2.5, 6.0),
        seed: rand(0, 20)
      });
    }
    damsels = { mesh: dm, items };
  }
  function updateDamselflies(dt, time, night) {
    if (!damsels) return;
    const vis = night < 0.38 && !game.scared && (game.sky ? (game.sky.weather.rain || 0) < 0.45 : true);
    damsels.mesh.body.visible = vis;
    damsels.mesh.wings.visible = vis;
    if (!vis) return;
    const items = damsels.items;
    for (let i = 0; i < items.length; i++) {
      const d = items[i];
      d.t -= dt;
      d.dipT -= dt;
      if (d.t <= 0) {
        d.t = rand(0.85, 2.3);
        if (findPointInto(T[6], 3.0, 14.0, isShallowMargin, 14) || findPointInto(T[6], 3.5, 13.5, isWater, 12)) {
          const wy = water ? water.heightAt(T[6].x, T[6].z, time) : 0;
          const dipNow = d.dipT <= 0;
          d.goal.set(T[6].x, wy + (dipNow ? 0.014 : rand(0.06, 0.26)), T[6].z);
          if (dipNow) d.dipT = rand(3.2, 7.2);
        }
      }
      d.pos.lerp(d.goal, 1 - Math.exp(-dt * 3.8));
      const wy = water ? water.heightAt(d.pos.x, d.pos.z, time) : 0;
      if (d.pos.y < wy + 0.018) {
        d.pos.y = wy + 0.015;
        if (d.dipT > 2.8 && water && water.addRipple) {
          d.dipT = 2.7;
          water.addRipple(d.pos.x, d.pos.z, 0.032);
          d.goal.y = wy + rand(0.12, 0.24);
        }
      }
      const dx = d.goal.x - d.pos.x, dz = d.goal.z - d.pos.z;
      if (dx * dx + dz * dz > 1e-4) d.yaw = Math.atan2(dx, dz);
      const bob = Math.sin(time * 9.5 + d.seed) * 0.006;
      o3.position.set(d.pos.x, d.pos.y + bob, d.pos.z);
      o3.rotation.set(0, d.yaw, 0);
      o3.scale.setScalar(1.25);
      o3.updateMatrix();
      damsels.mesh.body.setMatrixAt(i, o3.matrix);
      // Fore & hind delicate fluttering wings
      for (let wIdx = 0; wIdx < 2; wIdx++) {
        const flap = Math.sin(time * 68 + d.seed + wIdx * 1.3) * 0.52;
        o3.position.set(d.pos.x, d.pos.y + bob + 0.003, d.pos.z + (wIdx === 0 ? 0.005 : -0.003));
        o3.rotation.set(0, d.yaw, flap);
        o3.scale.setScalar(1.25);
        o3.updateMatrix();
        damsels.mesh.wings.setMatrixAt(i * 2 + wIdx, o3.matrix);
      }
    }
    damsels.mesh.body.instanceMatrix.needsUpdate = true;
    damsels.mesh.wings.instanceMatrix.needsUpdate = true;
  }

  /* the heron stalking a shallow margin */
  let heron = null;
  if (cfg.heron) {
    const p = findPoint(14, 40, (x, z) => { const d = spot.depthAt(x, z); return d > 0.05 && d < 0.35; }) || findPoint(14, 40, (x, z) => spot.heightFn(x, z) > -0.3 && spot.heightFn(x, z) < 0.1);
    if (p) {
      const m = heronModel();
      m.group.scale.setScalar(1.15);
      scene.add(m.group);
      heron = { m, pos: p.clone(), home: p.clone(), dir: rand(0, 6.28), state: 'stalk', t: rand(3, 8), reach: 0, down: 0, flyT: 0, flyDir: new THREE.Vector3() };
      heron.pos.y = water.heightAt(p.x, p.z, 0) - 0.2;
    }
  }
  function updateHeron(dt, time) {
    if (!heron) return;
    const h = heron, g = h.m.group;
    h.t -= dt;
    if (h.state === 'stalk') {
      // one slow step at a time, neck coiled, peering
      const stepping = Math.sin(time * 0.8) > 0.6;
      if (stepping) {
        const nx = h.pos.x + Math.sin(h.dir) * dt * 0.18, nz = h.pos.z + Math.cos(h.dir) * dt * 0.18;
        const d = spot.depthAt(nx, nz);
        if (d > 0.45 || d < 0.02 || Math.hypot(nx - h.home.x, nz - h.home.z) > 8) h.dir += Math.PI * 0.7; else { h.pos.x = nx; h.pos.z = nz; }
        if (Math.random() < dt * 2) water.addRipple(h.pos.x, h.pos.z, 0.15);
      }
      h.reach = damp(h.reach, 0.15, 2, dt); h.down = damp(h.down, 0.15 + Math.sin(time * 0.5) * 0.05, 2, dt);
      if (h.t <= 0) { h.state = Math.random() < 0.45 ? 'strike' : 'stalk'; h.t = h.state === 'strike' ? 1.2 : rand(4, 9); if (h.state === 'stalk') h.dir += rand(-1, 1); }
    } else if (h.state === 'strike') {
      const k = 1.2 - h.t;
      if (k < 0.5) { h.reach = damp(h.reach, 0, 6, dt); h.down = damp(h.down, 0.35, 6, dt); }
      else if (k < 0.65) { h.reach = 1; h.down = 1; if (!h.splashed) { h.splashed = true; game.fx.splash(h.pos.x + Math.sin(h.dir) * 0.55, h.pos.z + Math.cos(h.dir) * 0.55, 0.35); } }
      else { h.reach = damp(h.reach, 0.2, 4, dt); h.down = damp(h.down, 0.1, 4, dt); }
      if (h.t <= 0) { h.state = 'stalk'; h.t = rand(5, 12); h.splashed = false; }
    } else if (h.state === 'flee') {
      // takes off: big slow wingbeats, legs trailing, away from the angler
      h.flyT += dt;
      const u = h.flyT;
      h.pos.addScaledVector(h.flyDir, dt * Math.min(7, 1 + u * 3));
      h.pos.y += dt * Math.min(3, 0.6 + u);
      const wOpen = h.m.wingsOpen;
      for (let wi = 0; wi < wOpen.length; wi++) {
        wOpen[wi].visible = true;
        wOpen[wi].rotation.z = (wi ? -1 : 1) * Math.sin(time * 4.2) * 0.8;
      }
      h.reach = damp(h.reach, 0, 3, dt); h.down = damp(h.down, -0.2, 3, dt);
      if (u > 14) { g.visible = false; }
    }
    h.m.setNeck(h.reach, h.down);
    g.position.copy(h.pos);
    g.rotation.set(0, h.state === 'flee' ? Math.atan2(h.flyDir.x, h.flyDir.z) : h.dir, 0);
    if (h.state !== 'flee') {
      g.position.y = water.heightAt(h.pos.x, h.pos.z, time) - 0.22;
      // a splash or a cast nearby puts it up
      const md = game.mode;
      const near = md && md.floatPos ? md.floatPos : md && md.lurePos ? md.lurePos : null;
      if ((near && near.distanceTo(h.pos) < 6 && md.state === 'casting') || game.scared) {
        h.state = 'flee';
        h.flyT = 0;
        h.flyDir.set(h.pos.x - spot.angler.x, 0, h.pos.z - spot.angler.z);
        if (h.flyDir.lengthSq() < 1e-4) h.flyDir.set(0, 0, -1);
        else h.flyDir.normalize();
        game.fx.splash(h.pos.x, h.pos.z, 0.4);
      }
    }
  }

  /* a few ducks paddling about */
  const ducks = [];
  if (cfg.ducks) {
    const n = cfg.ducks === true ? 3 : cfg.ducks;
    const start = findPoint(18, 45, (x, z) => isWater(x, z) && spot.depthAt(x, z) > 0.6);
    if (start) {
      for (let i = 0; i < n; i++) {
        const d = duckModel(cfg.duckKind || 'mallard', i % 2 === 0);
        d.group.scale.setScalar(1.4);
        scene.add(d.group);
        ducks.push({ d, pos: start.clone().add(T[0].set(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), dir: rand(0, 6.28), turn: 0, dabble: -1, t: rand(0, 5), wake: 0 });
      }
    }
  }
  function updateDucks(dt, time) {
    if (!ducks.length) return;
    const lead = ducks[0];
    for (let i = 0; i < ducks.length; i++) {
      const k = ducks[i];
      k.t -= dt;
      if (k.t <= 0) { k.t = rand(2, 6); k.turn = rand(-0.4, 0.4); if (Math.random() < 0.25) k.dabble = 0; }
      // followers keep near the lead
      if (i > 0) {
        const to = T[0].subVectors(lead.pos, k.pos); to.y = 0;
        const want = Math.atan2(to.x, to.z);
        if (to.length() > 1.6) k.dir = lerp(k.dir, want, dt * 1.2);
      }
      k.dir += k.turn * dt;
      const speed = k.dabble >= 0 ? 0 : 0.22;
      const nx = k.pos.x + Math.sin(k.dir) * speed * dt, nz = k.pos.z + Math.cos(k.dir) * speed * dt;
      // keep to open water, away from the angler's float
      const md = game.mode;
      const avoid = md && (md.floatPos || md.lurePos);
      if (!isWater(nx, nz) || Math.hypot(nx - spot.angler.x, nz - spot.angler.z) < 9 || (avoid && Math.hypot(nx - avoid.x, nz - avoid.z) < 3)) k.dir += Math.PI * dt * 2.5;
      else { k.pos.x = nx; k.pos.z = nz; }
      const g = k.d.group;
      g.position.set(k.pos.x, water.heightAt(k.pos.x, k.pos.z, time) - 0.01, k.pos.z);
      g.rotation.set(0, k.dir, 0);
      // dabbling: tail up, head under, for a couple of seconds
      if (k.dabble >= 0) {
        k.dabble += dt;
        const u = k.dabble;
        g.rotation.x = Math.sin(Math.min(1, u / 0.3) * Math.PI / 2) * 1.2 * (u < 1.8 ? 1 : Math.max(0, 1 - (u - 1.8) * 3));
        if (u < 0.05) water.addRipple(k.pos.x, k.pos.z, 0.35);
        if (u > 2.2) { k.dabble = -1; g.rotation.x = 0; }
      } else {
        g.rotation.z = Math.sin(time * 1.3 + i) * 0.04;
        k.d.head.rotation.y = Math.sin(time * 0.6 + i * 2) * 0.4;
      }
      // V-shaped wake: small rings left behind as it paddles
      k.wake -= dt;
      if (speed > 0 && k.wake <= 0) { k.wake = 0.45; water.addRipple(k.pos.x - Math.sin(k.dir) * 0.2, k.pos.z - Math.cos(k.dir) * 0.2, 0.12); }
    }
  }

  /* bamboo & willow leaves drifting on the surface AND occasionally fluttering down from bankside trees with micro-ripples */
  let leaves = null;
  const leafCount = cfg.leaves === false || !isFresh
    ? 0
    : cfg.leaves === true ? 40 : (typeof cfg.leaves === 'number' ? cfg.leaves : 18);
  if (leafCount > 0 && water) {
    const N = leafCount;
    const geo = new THREE.PlaneGeometry(0.036, 0.088); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: leafTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.58, vertexColors: false });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    const cols = spot.id === 'villa' || spot.id === 'stream'
      ? [0x92b44a, 0xb8b844, 0xd8a030, 0x7ea042, 0xc87832]
      : [0xd8a030, 0xc86a2a, 0xa8b040, 0x88a642, 0xe0c050];
    const colTmp = new THREE.Color();
    const items = [];
    for (let i = 0; i < N; i++) {
      mesh.setColorAt(i, colTmp.setHex(pick(cols)));
      const p = findPoint(2.5, 22, isWater) || new THREE.Vector3(spot.angler.x, 0, spot.angler.z - 8);
      const startAir = i < Math.min(4, (N * 0.16) | 0);
      if (startAir) p.y = (water.heightAt ? water.heightAt(p.x, p.z, 0) : 0) + rand(1.4, 3.2);
      items.push({
        p,
        air: startAir,
        age: rand(0, 18),
        maxAge: rand(18, 36),
        rot: rand(0, 6.28),
        spin: rand(-0.35, 0.35),
        swayPh: rand(0, 6.28),
        s: rand(0.72, 1.35)
      });
    }
    mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    leaves = { mesh, items };
  }
  function respawnLeaf(it, time, wind) {
    // When a traveling wind gust crests along the bank, ~42% of recycled leaves detach airborne from willow/bamboo canopy
    const wantAir = Math.random() < (0.28 + 0.24 * clamp(wind, 0, 1.2));
    if (wantAir && (findPointInto(it.p, 3.5, 20, isNearBankCanopy, 18) || findPointInto(it.p, 4.0, 22, isWater, 16))) {
      const wy = water.heightAt(it.p.x, it.p.z, time);
      it.p.y = wy + rand(1.85, 3.55);
      it.air = true;
      it.age = 0;
      it.maxAge = rand(20, 38);
      it.swayPh = rand(0, 6.28);
      return;
    }
    if (findPointInto(it.p, 3.5, 24, isWater, 20)) {
      it.p.y = water.heightAt(it.p.x, it.p.z, time) + 0.004;
    }
    it.air = false;
    it.age = 0;
    it.maxAge = rand(20, 40);
  }
  function updateLeaves(dt, time) {
    if (!leaves) return;
    const wind = game.sky ? game.sky.weather.wind : 0.5;
    const items = leaves.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const gust = gustAt(it.p.x, it.p.z, time, wind);
      if (it.air) {
        // Gently fluttering airborne willow / bamboo leaf descending onto the water
        it.swayPh += dt * (2.5 + 0.8 * gust);
        const swing = Math.sin(it.swayPh);
        const driftWind = (0.16 + 0.52 * gust) * wind;
        it.p.x += (driftWind * 0.82 + swing * 0.34) * dt;
        it.p.z += (driftWind * 0.55 + Math.cos(it.swayPh * 0.78 + i) * 0.24) * dt;
        it.p.y -= (0.34 - 0.10 * gust + 0.08 * Math.abs(swing)) * dt;
        it.rot += (it.spin * 2.2 + swing * 0.6) * dt;
        const wy = water.heightAt(it.p.x, it.p.z, time);
        if (it.p.y <= wy + 0.005) {
          it.p.y = wy + 0.004;
          it.air = false;
          // Delicate micro-ripple as the falling leaf kisses the surface film
          if (isWater(it.p.x, it.p.z) && water.addRipple) {
            water.addRipple(it.p.x, it.p.z, rand(0.032, 0.062));
          } else {
            respawnLeaf(it, time, wind);
          }
        }
        o3.position.set(it.p.x, it.p.y, it.p.z);
        o3.rotation.set(swing * 0.52, it.rot, Math.cos(it.swayPh) * 0.44);
        o3.scale.setScalar(it.s);
        o3.updateMatrix();
        leaves.mesh.setMatrixAt(i, o3.matrix);
        continue;
      }

      it.age += dt;
      let vx = 0, vz = 0;
      if (spot.flowAt) { const f = spot.flowAt(it.p.x, it.p.z); vx = f.x; vz = f.y; }
      const windPush = (0.018 + 0.055 * gust) * wind;
      vx += Math.sin(time * 0.12 + i) * 0.025 * wind + windPush * 0.82;
      vz += Math.cos(time * 0.15 + i * 1.7) * 0.025 * wind + windPush * 0.55;
      it.p.x += vx * dt; it.p.z += vz * dt;
      it.rot += (it.spin + gust * 0.18) * dt;
      if (it.age > it.maxAge || !isWater(it.p.x, it.p.z) || Math.hypot(it.p.x - spot.angler.x, it.p.z - spot.angler.z) > 38) {
        respawnLeaf(it, time, wind);
      }
      if (!it.air) {
        o3.position.set(it.p.x, water.heightAt(it.p.x, it.p.z, time) + 0.004, it.p.z);
        o3.rotation.set(Math.sin(time + i) * 0.05, it.rot, 0);
        o3.scale.setScalar(it.s);
        o3.updateMatrix();
        leaves.mesh.setMatrixAt(i, o3.matrix);
      }
    }
    leaves.mesh.instanceMatrix.needsUpdate = true;
  }

  /* drifting dawn/morning surface mist wisps + midge/mayfly surface dips (triggering fish-star rings in mountain streams) */
  let mistTimer = rand(0.3, 0.9);
  let insectTimer = rand(1.4, 3.2);
  function updateMistAndInsects(dt, time, night) {
    if (!isFresh || !water || !game.fx || !game.fx.normal) return;
    const hour = SHARED.uHour.value;
    const wind = game.sky ? (game.sky.weather.wind || 0.5) : 0.5;
    const rain = game.sky ? (game.sky.weather.rain || 0) : 0;

    // 1. Morning / mountain gorge drifting surface mist wisps (晨雾随阵风轻拂水面)
    const morningK = smoothStepWindow(hour, 4.4, 5.8, 8.2, 9.6);
    const streamMistK = spot.id === 'stream' ? 0.45 : 0;
    const mistAmt = Math.max(morningK, streamMistK) * clamp(1.15 - wind * 0.65, 0.15, 1);
    if (mistAmt > 0.08 && night < 0.75) {
      mistTimer -= dt * (0.6 + mistAmt * 1.3);
      if (mistTimer <= 0) {
        mistTimer = rand(0.42, 0.95);
        if (findPointInto(T[7], 4.5, 24.0, isWater, 14)) {
          const wy = water.heightAt(T[7].x, T[7].z, time);
          const g = gustAt(T[7].x, T[7].z, time, wind);
          MIST_SPEC.vx = (0.10 + 0.28 * g) * wind;
          MIST_SPEC.vz = (0.06 + 0.18 * g) * wind;
          MIST_SPEC.alpha = (0.042 + 0.038 * mistAmt);
          MIST_SPEC.size = rand(0.20, 0.34);
          game.fx.normal.spawn(T[7].x, wy + rand(0.05, 0.22), T[7].z, MIST_SPEC);
        }
      }
    }

    // 2. Flying insects / mayflies dipping the surface & triggering trout/stream fish-star rings (飞虫点水触发山溪鱼星圈)
    if (night < 0.52 && rain < 0.35 && !game.scared) {
      const hatchBoost = (hour >= 5.2 && hour <= 8.5) || (hour >= 16.5 && hour <= 19.5) ? 1.45 : 1.0;
      insectTimer -= dt * hatchBoost;
      if (insectTimer <= 0) {
        insectTimer = spot.id === 'stream' ? rand(1.2, 2.8) : rand(2.2, 4.8);
        if (findPointInto(T[7], 3.8, 18.5, isWater, 16)) {
          const ix = T[7].x, iz = T[7].z;
          const wy = water.heightAt(ix, iz, time);
          INSECT_SPEC.vx = rand(-0.16, 0.16);
          INSECT_SPEC.vz = rand(-0.16, 0.16);
          game.fx.normal.spawn(ix, wy + 0.035, iz, INSECT_SPEC);
          if (water.addRipple) {
            // Tiny primary ring where the mayfly/midge touches the water film
            water.addRipple(ix, iz, 0.034);
            const dep = spot.depthAt ? spot.depthAt(ix, iz) : 0.8;
            const riseProb = spot.id === 'stream' ? 0.68 : 0.26;
            if (dep >= 0.35 && Math.random() < riseProb) {
              // Delayed fish-star / trout sipping rise ring right underneath the dipped insect!
              const delay = rand(0.36, 0.76);
              const rStr = spot.id === 'stream' ? rand(0.15, 0.27) : rand(0.09, 0.16);
              water.addRipple(ix, iz, rStr, delay);
              if (spot.id === 'stream') water.addRipple(ix, iz, rStr * 0.55, delay + 0.16);
              game.fx.normal.spawn(ix + rand(-0.03, 0.03), wy - 0.12, iz + rand(-0.03, 0.03), STREAM_BUB_SPEC);
            }
          }
        }
      }
    }
  }
  function smoothStepWindow(v, a0, a1, b0, b1) {
    if (v <= a0 || v >= b1) return 0;
    if (v < a1) { const u = (v - a0) / (a1 - a0); return u * u * (3 - 2 * u); }
    if (v > b0) { const u = (b1 - v) / (b1 - b0); return u * u * (3 - 2 * u); }
    return 1;
  }

  /* other anglers: a pole lifted to check the bait now and then; ice anglers jig */
  const poles = [];
  spot.root.traverse((o) => { if (o.userData.anglerPole) poles.push({ o, ...o.userData.anglerPole, next: rand(4, 20), t: -1, ph: Math.random() * 10 }); });
  function updatePoles(dt, time) {
    for (let i = 0; i < poles.length; i++) {
      const p = poles[i];
      if (p.kind === 'jig') {
        // lift, flutter down, pause
        const c = (time + p.ph) % 4;
        p.o.rotation.x = c < 0.25 ? -0.35 * (c / 0.25) : c < 1.2 ? -0.35 * (1 - (c - 0.25) / 0.95) : 0;
        continue;
      }
      p.next -= dt;
      if (p.t < 0 && p.next <= 0) { p.t = 0; p.next = rand(12, 40); }
      if (p.t >= 0) {
        p.t += dt;
        const u = p.t;
        // raise the pole, hold to look, lower it back
        p.o.rotation.x = u < 0.6 ? -0.5 * (u / 0.6) : u < 2.2 ? -0.5 : u < 3.2 ? -0.5 * (1 - (u - 2.2)) : 0;
        if (u > 3.2) p.t = -1;
      } else p.o.rotation.x = Math.sin(time * 0.4 + p.ph) * 0.015;
    }
  }

  /* Dusk / Night Shoreline Reed Fireflies (1 THREE.Points mesh, zero draw-call bloat!) */
  let fireflies = null;
  if (cfg.fireflies !== false && FIREFLY_SPOTS.has(spot.id)) {
    const fastPath = !!(game.engine && game.engine.quality && game.engine.quality.fastPath);
    const N_FF = fastPath ? 18 : 32;
    const ffPos = new Float32Array(N_FF * 3);
    const ffSeed = new Float32Array(N_FF * 4);
    const baseWl = water && typeof water.level === 'number' ? water.level : 0;
    const isReedMargin = (x, z) => {
      if (typeof spot.heightFn === 'function') {
        const relH = spot.heightFn(x, z) - baseWl;
        return relH > -0.65 && relH < 0.58;
      }
      if (typeof spot.depthAt === 'function') {
        const d = spot.depthAt(x, z);
        return d >= 0 && d < 0.88;
      }
      return isShallowMargin(x, z);
    };
    const sampleReedPoint = (idx) => {
      for (let tr = 0; tr < 64; tr++) {
        const a = rand(-1.48, 1.48);
        const d = rand(2.6, 23.5);
        const ca = Math.cos(a), sa = Math.sin(a);
        const x = anglerXZ.x + (look.x * ca - look.y * sa) * d;
        const z = anglerXZ.y + (look.x * sa + look.y * ca) * d;
        if (isReedMargin(x, z)) {
          T[11].set(x, baseWl + rand(0.28, 1.28), z);
          return T[11];
        }
      }
      const side = (idx & 1) ? 1 : -1;
      const sideAng = side * rand(0.55, 1.32);
      const ca = Math.cos(sideAng), sa = Math.sin(sideAng);
      const dist = rand(3.5, 15.0);
      const fx = anglerXZ.x + (look.x * ca - look.y * sa) * dist;
      const fz = anglerXZ.y + (look.x * sa + look.y * ca) * dist;
      const wy = water && water.heightAt ? water.heightAt(fx, fz, 0) : baseWl;
      return T[11].set(fx, wy + rand(0.32, 1.18), fz);
    };
    for (let i = 0; i < N_FF; i++) {
      const p = sampleReedPoint(i);
      ffPos[i * 3] = p.x;
      ffPos[i * 3 + 1] = p.y;
      ffPos[i * 3 + 2] = p.z;
      ffSeed[i * 4] = Math.random();
      ffSeed[i * 4 + 1] = Math.random();
      ffSeed[i * 4 + 2] = Math.random();
      ffSeed[i * 4 + 3] = Math.random();
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeed, 4));
    const ffUniforms = {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uPixScale: { value: 720 },
      uWind: { value: 0.5 },
      uWaterLevel: { value: baseWl }
    };
    const ffMat = new THREE.ShaderMaterial({
      uniforms: ffUniforms,
      vertexShader: FIREFLY_VERT,
      fragmentShader: FIREFLY_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const ffMesh = new THREE.Points(ffGeo, ffMat);
    ffMesh.name = 'shoreline-reed-fireflies';
    ffMesh.frustumCulled = false;
    ffMesh.visible = false;
    ffMesh.renderOrder = 7.2;
    ffMesh.userData.noAO = true;
    scene.add(ffMesh);
    fireflies = { mesh: ffMesh, uniforms: ffUniforms, alpha: 0, count: N_FF };
  }

  function updateFireflies(dt, time, night) {
    if (!fireflies) return;
    const rain = game.sky ? (game.sky.weather.rain || 0) : 0;
    const wind = game.sky ? (game.sky.weather.wind || 0.5) : 0.5;
    const activeWant = (night > 0.25 && rain < 0.65 && !game.scared)
      ? clamp((night - 0.25) / 0.20, 0, 1) * (1 - clamp(rain * 1.35, 0, 1))
      : 0;
    fireflies.alpha = damp(fireflies.alpha, activeWant, 2.4, dt);
    if (fireflies.alpha <= 0.006) {
      fireflies.mesh.visible = false;
      return;
    }
    fireflies.mesh.visible = true;
    const eng = game.engine;
    const pr = eng && eng.renderer && eng.renderer.getPixelRatio ? eng.renderer.getPixelRatio() : 1;
    fireflies.uniforms.uPixScale.value = Math.max(360, ((eng && eng.height) || 720) * pr);
    fireflies.uniforms.uTime.value = time;
    fireflies.uniforms.uAlpha.value = fireflies.alpha;
    fireflies.uniforms.uWind.value = wind;
    if (water && typeof water.level === 'number') {
      fireflies.uniforms.uWaterLevel.value = water.level;
    }
  }

  L.debug = () => ({
    fly: fly && { state: fly.state, t: +fly.t.toFixed(1), pos: fly.pos.toArray().map((v) => +v.toFixed(2)) },
    damsels: damsels ? damsels.items.length : 0,
    heron: heron && { state: heron.state, pos: heron.pos.toArray().map((v) => +v.toFixed(1)) },
    ducks: ducks.length,
    leaves: leaves ? leaves.items.length : 0,
    fireflies: fireflies ? { count: fireflies.count, visible: fireflies.mesh.visible, alpha: +fireflies.alpha.toFixed(2) } : null
  });
  L.update = (dt, time, opts) => {
    const night = opts ? (opts.night || 0) : 0;
    updateFly(dt, time, night);
    updateDamselflies(dt, time, night);
    updateHeron(dt, time);
    updateDucks(dt, time);
    updateLeaves(dt, time);
    updateMistAndInsects(dt, time, night);
    updateFireflies(dt, time, night);
    updatePoles(dt, time);
  };
  L.owns = (o) => (fly && o === fly.m.group)
    || (damsels && (o === damsels.mesh.body || o === damsels.mesh.wings))
    || (heron && o === heron.m.group)
    || ducks.some((k) => k.d.group === o)
    || (leaves && o === leaves.mesh)
    || (fireflies && o === fireflies.mesh);
  L.dispose = () => {
    game.dragonflyOnFloat = null;
    const drop = (o) => { scene.remove(o); disposeTree(o); };
    if (fly) drop(fly.m.group);
    if (damsels) { drop(damsels.mesh.body); drop(damsels.mesh.wings); }
    if (heron) drop(heron.m.group);
    for (let i = 0; i < ducks.length; i++) drop(ducks[i].d.group);
    if (leaves) drop(leaves.mesh);
    if (fireflies) drop(fireflies.mesh);
  };
  return L;
}
