/* The landing net (抄网), built like the real thing and posed by two points.

   Head: a teardrop hoop of anodised tube with a rubber rim strip, joined to the handle by a
   moulded yoke with a hinge pin; the head is bent up a little from the handle so the hoop
   lies flatter than the pole. Handle: three telescoping carbon sections with locking collars,
   an EVA grip and an end cap; the sections slide out to whatever length the reach needs.
   Bag: a knotless rubber mesh that hangs from the rim. Every frame it is rebuilt from the
   rim: it hangs along gravity in air, floats back and up in water, sways, and stretches round
   a fish lying curled in it (a bent-spine multi-capsule push-out), so even a 1.2 m+ giant fish
   never pokes tail or fins through the mesh.

   Dynamic sizing: fitTo(lengthM) scales only the hoop & bag (s = clamp(effL / 0.50, 0.90, 1.68))
   anchored right at the yoke's clamp nose while keeping the carbon shaft & EVA grip at true
   hand-diameter, and multiplies the bag texture repeat by s so individual rubberized mesh cells
   stay at ~2.0–2.4 cm physical size rather than coarsening into thick rope.

   Frame: the root sits at the yoke; +z runs up the handle toward the hand; the head lies
   along -z. pose(grip, hoop) places it; update(dt, t, opts) moves the bag. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, smooth } from './core_slimshi.js';
import {
  PACK_K_MAPS, applyCustomMap, packKSiliconeNetCutoutTex, packKSiliconeNetNormalTex
} from './customtex_slimshi.js';
import { sampleNetObstacle } from './contact_slimshi.js';

const UP = new THREE.Vector3(0, 1, 0);
const T = Array.from({ length: 64 }, () => new THREE.Vector3());
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4();
const CRADLE_ARC_STATIONS = [-0.06, 0.10, 0.26, 0.42, 0.58, 0.76, 0.96, 1.16];
const LEGACY_ARC_STATIONS = [-0.03, 0.26, 0.50, 0.78, 1.10];

const _netSpH = new Float64Array(8);
const _netSpDiag = new Float64Array(8);
const _netSpUpper = new Float64Array(8);
const _netSpRhs = new Float64Array(8);
const _netSpM = new Float64Array(8);
const _netSpY = new Float64Array(8);

function quinticNet(a, b, x) {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function evalNetSpline1D(knots, vals, n, u) {
  for (let i = 0; i < n - 1; i++) _netSpH[i] = Math.max(1e-5, knots[i + 1] - knots[i]);
  _netSpDiag[0] = 2.0;
  _netSpUpper[0] = 1.0;
  _netSpRhs[0] = (6.0 * (vals[1] - vals[0])) / (_netSpH[0] * _netSpH[0]);
  for (let i = 1; i < n - 1; i++) {
    const hm = _netSpH[i - 1], hp = _netSpH[i];
    _netSpDiag[i] = 2.0 * (hm + hp);
    _netSpUpper[i] = hp;
    _netSpRhs[i] = 6.0 * ((vals[i + 1] - vals[i]) / hp - (vals[i] - vals[i - 1]) / hm);
  }
  const hLast = _netSpH[n - 2];
  _netSpDiag[n - 1] = 2.0;
  _netSpUpper[n - 1] = 0.0;
  _netSpRhs[n - 1] = (-6.0 * (vals[n - 1] - vals[n - 2])) / (hLast * hLast);
  for (let i = 1; i < n; i++) {
    const sub = i === n - 1 ? 1.0 : _netSpH[i - 1];
    const w = sub / _netSpDiag[i - 1];
    _netSpDiag[i] -= w * _netSpUpper[i - 1];
    _netSpRhs[i] -= w * _netSpRhs[i - 1];
  }
  _netSpM[n - 1] = _netSpRhs[n - 1] / _netSpDiag[n - 1];
  for (let i = n - 2; i >= 0; i--) {
    _netSpM[i] = (_netSpRhs[i] - _netSpUpper[i] * _netSpM[i + 1]) / _netSpDiag[i];
  }
  const uc = clamp(u, knots[0], knots[n - 1]);
  let k = 0;
  while (k < n - 2 && uc > knots[k + 1]) k++;
  const h = _netSpH[k];
  const a = (knots[k + 1] - uc) / h;
  const b = (uc - knots[k]) / h;
  return a * vals[k] + b * vals[k + 1] + ((a * a * a - a) * _netSpM[k] + (b * b * b - b) * _netSpM[k + 1]) * (h * h / 6.0);
}

function evalNetSpline3D(knots, pts, n, u, outPos) {
  for (let i = 0; i < n; i++) _netSpY[i] = pts[i].x;
  outPos.x = evalNetSpline1D(knots, _netSpY, n, u);
  for (let i = 0; i < n; i++) _netSpY[i] = pts[i].y;
  outPos.y = evalNetSpline1D(knots, _netSpY, n, u);
  for (let i = 0; i < n; i++) _netSpY[i] = pts[i].z;
  outPos.z = evalNetSpline1D(knots, _netSpY, n, u);
  return outPos;
}

// Base UV tiling at s = 1.0 (hoop ~0.60 x 0.62 m, circumference ~1.88 m, arc depth ~0.68 m).
// `net_mesh_clear_silicone_honeycomb_cutout_slimshi.png` spans ~6x6 hexagonal clear-silicone cells per tile,
// so (10, 7) yields ~60 cells round the rim (~3.1 cm physical cell width) with crisp mipmaps and zero moiré.
const BASE_REP_U = 10.0;
const BASE_REP_V = 7.0;

let sharedMeshTex = null;
let sharedEvaTex = null;

function isFiniteVec3(v) {
  return !!(v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));
}

function getSharedMeshTexture() {
  if (sharedMeshTex) return sharedMeshTex;
  const SZ = 512, STEP = 128; // 4 diamond cells across SZ
  const c = document.createElement('canvas'); c.width = c.height = SZ;
  const g = c.getContext('2d');
  g.clearRect(0, 0, SZ, SZ);
  // Pre-fill RGB in transparent texels to match rubber strand tone so mipmaps never produce dark/light fringes
  const img = g.createImageData(SZ, SZ);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = 30; d[i + 1] = 40; d[i + 2] = 35; d[i + 3] = 0; }
  g.putImageData(img, 0, 0);

  // Softly feathered knotless silicone/rubber-coated mesh: multi-pass AA gradient eliminates FBO subpixel noise
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, col] of [
    [28, 'rgba(22,30,26,0.24)'],
    [20, 'rgba(26,36,31,0.62)'],
    [12.5, 'rgba(36,48,41,0.90)'],
    [5.0, 'rgba(68,84,75,0.48)']
  ]) {
    g.lineWidth = w; g.strokeStyle = col;
    for (let k = -SZ; k <= SZ * 2; k += STEP) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + SZ, SZ); g.stroke();
      g.beginPath(); g.moveTo(k, SZ); g.lineTo(k + SZ, 0); g.stroke();
    }
  }
  // Soft moulded knotless intersections
  const half = STEP / 2;
  for (const [rad, col] of [
    [12.0, 'rgba(28,38,33,0.34)'],
    [8.2, 'rgba(42,56,48,0.86)']
  ]) {
    g.fillStyle = col;
    for (let y = 0; y <= SZ; y += half) {
      const odd = ((y / half) | 0) & 1;
      for (let x = odd ? half : 0; x <= SZ; x += STEP) {
        g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { shared: true };
  sharedMeshTex = t;
  return t;
}

function getSharedEvaTexture() {
  if (sharedEvaTex) return sharedEvaTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#26282a'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 64, Math.random() * 64, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 6);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { shared: true };
  sharedEvaTex = t;
  return t;
}

function markSharedGeo(g) {
  if (g) g.userData = { ...g.userData, shared: true };
  return g;
}

/* a flat outline with rounded edges, centred on z (the net's own copy) */
function shapeSlabNet(shape, depth, mat, bevel = 0.003) {
  const g = markSharedGeo(new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-4, depth - 2 * bevel),
    bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16
  }));
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true;
  return m;
}

/* Exact centerline point of a fish at body station s in [0..1] (0 = snout +0.5, 1 = tail -0.5)
   under shader curvature kap = 1.8 * bend, matching FISH_GLSL in fish_slimshi.js. */
function fishArcUnit(s, kap, out) {
  const SH = 0.03, d = s - SH, dp = Math.max(d, 0), th = kap * dp;
  const x = Math.abs(kap) < 1e-3 ? 0.5 * kap * dp * dp : (1 - Math.cos(th)) / kap;
  const z = (0.5 - SH) - (Math.abs(kap) < 1e-3 ? dp : Math.sin(th) / kap) - Math.min(d, 0);
  return out.set(x, 0, z);
}

/* Push point (x, y, z) outside a tapered capsule segment A -> B (s0..s1 along fish length). */
function pushOutSegment(px, py, pz, ax, ay, az, bx, by, bz, lr, s0, s1, margin, out) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const L2 = abx * abx + aby * aby + abz * abz || 1e-6;
  const t = clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / L2, 0, 1);
  const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
  const dx = px - cx, dy = py - cy, dz = pz - cz;
  const d = Math.hypot(dx, dy, dz);
  const sBody = s0 + (s1 - s0) * t;
  // Girth along body: generous over high dorsal & belly (s = 0.25..0.68) and flaring across caudal lobes (s > 0.82)
  const uMid = clamp(sBody, 0, 1);
  const bodyEnv = 1.08 - Math.pow(Math.abs(uMid * 2 - 0.90), 2.3) * 0.48;
  const tailFlare = sBody > 0.80 ? clamp((sBody - 0.80) / 0.30, 0, 1) * 0.42 : 0;
  const snoutGuard = sBody < 0.08 ? 0.56 : 0;
  const rr = lr * Math.max(0.52, snoutGuard, bodyEnv + tailFlare) + margin;
  if (d < rr) {
    if (d > 1e-5) {
      const k = rr / d;
      out.set(cx + dx * k, cy + dy * k, cz + dz * k);
    } else {
      out.set(cx, cy - rr, cz);
    }
    return true;
  }
  out.set(px, py, pz);
  return false;
}

export function createLandingNet({ hoopW = 0.6, hoopL = 0.62, depth = 0.58, maxReach = 4.2 } = {}) {
  const baseHoopW = hoopW, baseHoopL = hoopL, baseDepth = depth, baseMaxReach = maxReach;
  const NOSE_Z = -0.03;

  const root = new THREE.Group();
  const head = new THREE.Group();
  const BEND = 0.32;
  head.rotation.x = BEND;
  root.add(head);

  // Clear knotless silicone honeycomb mesh cutout (`net_mesh_clear_silicone_honeycomb_cutout_slimshi.png`)
  // + matching tubular silicone rib normal map (`net_mesh_silicone_honeycomb_normal_map_slimshi.jpg`).
  // castShadow & alphaToCoverage stay strictly disabled for zero shadow-map moiré.
  const bagMap = packKSiliconeNetCutoutTex({
    size: 512,
    low: 8,
    high: 36,
    chromaWeight: 0.45,
    feather: 1,
    bgRGB: [0, 0, 0],
    clampEdge: false,
    repeat: [BASE_REP_U, BASE_REP_V],
    fallbackKind: 'net'
  });
  bagMap.wrapS = bagMap.wrapT = THREE.RepeatWrapping;
  bagMap.minFilter = THREE.LinearMipmapLinearFilter;
  bagMap.magFilter = THREE.LinearFilter;
  bagMap.generateMipmaps = true;
  bagMap.anisotropy = 8;
  bagMap.colorSpace = THREE.SRGBColorSpace;
  bagMap.userData = { shared: true };
  bagMap.repeat.set(BASE_REP_U, BASE_REP_V);

  const bagNorm = packKSiliconeNetNormalTex({
    repeat: [BASE_REP_U, BASE_REP_V],
    clampEdge: false
  });

  const mats = {
    frame: new THREE.MeshStandardMaterial({ color: 0x2b302e, metalness: 0.72, roughness: 0.36 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.68 }),
    yoke: new THREE.MeshPhysicalMaterial({ color: 0x121416, roughness: 0.45, clearcoat: 0.3 }),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x17191b, roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    collar: (() => {
      const m = new THREE.MeshStandardMaterial({
        color: 0x8c6a2a, metalness: 0.9, roughness: 0.32,
        normalScale: new THREE.Vector2(0.78, 0.78)
      });
      applyCustomMap(m, 'normalMap', PACK_K_MAPS.tridentCollarKnurlNormal, {
        repeat: [2, 1],
        clampT: true,
        srgb: false
      });
      return m;
    })(),
    eva: new THREE.MeshStandardMaterial({ map: getSharedEvaTexture(), roughness: 0.92 }),
    bag: new THREE.MeshStandardMaterial({
      map: bagMap,
      normalMap: bagNorm,
      normalScale: new THREE.Vector2(0.82, 0.82),
      color: 0xf0f5f7,
      transparent: true,
      opacity: 0.88,
      alphaTest: 0.22,
      alphaToCoverage: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      roughness: 0.36,
      metalness: 0.04
    })
  };

  /* hoop: θ = 0 at the yoke nose, π at the front; narrow at the yoke, round in front.
     hoopGroup pivots at (0, 0, NOSE_Z) so scaling hoopGroup keeps the hoop arms seated
     right inside the yoke's clamp collar while handle & grip diameter remain untouched. */
  const hoopGroup = new THREE.Group();
  hoopGroup.position.set(0, 0, NOSE_Z);
  head.add(hoopGroup);

  const N = 64;
  const rimBase = [];
  const rim = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const f = Math.pow(Math.abs(Math.sin(th / 2)), 0.42);
    const rx = (baseHoopW / 2) * Math.sin(th) * f;
    const rz = -(baseHoopL / 2) * (1 - Math.cos(th)); // relative to NOSE_Z
    rimBase.push(new THREE.Vector3(rx, 0, rz));
    rim.push(new THREE.Vector3(rx, 0, NOSE_Z + rz));
  }
  const curve = new THREE.CatmullRomCurve3(rimBase, true, 'centripetal');
  const hoop = new THREE.Mesh(markSharedGeo(new THREE.TubeGeometry(curve, 128, 0.0062, 10, true)), mats.frame);
  // the rubber strip the bag hangs from: a moulded band round the hoop's underside
  const strip = new THREE.Mesh(markSharedGeo(new THREE.TubeGeometry(curve, 128, 0.0068, 6, true)), mats.rim);
  strip.scale.set(1.0, 0.62, 1.0);
  strip.position.y = -0.0048;
  hoopGroup.add(hoop, strip);

  const centre = new THREE.Vector3(0, 0, NOSE_Z - baseHoopL / 2);
  let curScale = 1.0;
  let curHoopW = baseHoopW;
  let curHoopL = baseHoopL;
  let curDepth = baseDepth;
  let fitFishLen = 0.45;

  /* yoke: the moulded head the hoop's nose clamps into and the handle screws into, with a hinge
     pin across it — the hoop's two arms enter the front, the handle's spigot the back */
  {
    const yk = new THREE.Shape();
    yk.moveTo(-0.013, -0.030); yk.lineTo(0.013, -0.030);
    yk.bezierCurveTo(0.017, -0.022, 0.018, 0.004, 0.014, 0.026);
    yk.lineTo(0.0115, 0.034); yk.lineTo(-0.0115, 0.034);
    yk.lineTo(-0.014, 0.026);
    yk.bezierCurveTo(-0.018, 0.004, -0.017, -0.022, -0.013, -0.030);
    const m = shapeSlabNet(yk, 0.024, mats.yoke, 0.0035);
    m.rotation.y = Math.PI / 2; root.add(m);
    const cl = new THREE.Mesh(markSharedGeo(new THREE.TorusGeometry(0.014, 0.0042, 8, 20)), mats.yoke);
    cl.position.set(0, 0, -0.031); root.add(cl);
    const pin = new THREE.Mesh(markSharedGeo(new THREE.CylinderGeometry(0.0042, 0.0042, 0.036, 12)), mats.collar);
    pin.rotation.z = Math.PI / 2; pin.position.set(0, 0.002, -0.012); root.add(pin);
    const cheekGeo = markSharedGeo(new THREE.CylinderGeometry(0.0072, 0.0072, 0.0042, 14));
    for (const sd of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, mats.yoke);
      cheek.rotation.z = Math.PI / 2; cheek.position.set(sd * 0.0125, 0.002, -0.012); root.add(cheek);
    }
    const lc = new THREE.Mesh(markSharedGeo(new THREE.CylinderGeometry(0.0165, 0.0175, 0.028, 18)), mats.collar);
    lc.rotation.x = Math.PI / 2; lc.position.z = 0.03; root.add(lc);
  }

  /* handle: three telescoping sections along +z with locking collars over the joints; the
     collars are wider than either tube so they cover the step, and each carries a clamp screw.
     Radii remain true hand-scale regardless of hoop size! */
  const unit = markSharedGeo(new THREE.CylinderGeometry(1, 1, 1, 20, 1));
  unit.rotateX(Math.PI / 2); unit.translate(0, 0, 0.5);
  const R_SECT = [0.0112, 0.0132, 0.0152];
  const sections = R_SECT.map((r) => {
    const m = new THREE.Mesh(unit, mats.carbon);
    m.scale.set(r, r, 1); root.add(m); return m;
  });
  const leverGeo = markSharedGeo(new RoundedBoxGeometry(0.009, 0.0042, 0.014, 2, 0.0014));
  const collars = [1, 2].map((i) => {
    const c = new THREE.Group();
    const body = new THREE.Mesh(markSharedGeo(new THREE.CylinderGeometry(R_SECT[i] + 0.0032, R_SECT[i] + 0.0036, 0.046, 22)), mats.collar);
    body.rotation.x = Math.PI / 2; c.add(body);
    const mouth = new THREE.Mesh(markSharedGeo(new THREE.CylinderGeometry(R_SECT[i - 1] + 0.0042, R_SECT[i] + 0.0032, 0.007, 22)), mats.collar);
    mouth.rotation.x = -Math.PI / 2; mouth.position.z = -0.0265; c.add(mouth);
    const lever = new THREE.Mesh(leverGeo, mats.frame);
    lever.position.set(R_SECT[i] + 0.0055, 0, 0.004); c.add(lever);
    root.add(c); return c;
  });
  const grip = new THREE.Mesh(unit, mats.eva); grip.scale.set(0.0205, 0.0205, 1); root.add(grip);
  const capl = new THREE.Mesh(markSharedGeo(new THREE.CylinderGeometry(0.0212, 0.0206, 0.016, 18)), mats.yoke);
  capl.rotation.x = Math.PI / 2; root.add(capl);
  const capD = new THREE.Mesh(markSharedGeo(new THREE.SphereGeometry(0.0208, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mats.yoke);
  capD.rotation.x = Math.PI / 2; root.add(capD);

  function applyLength(L) {
    L = clamp(L, 0.9, net.maxReach);
    const j1 = Math.min(0.028 + (L - 0.075) * 0.30, L - 0.62);
    const j2 = Math.min(0.028 + (L - 0.075) * 0.64, L - 0.47);
    const seg = [[0.024, j1 + 0.024], [j1 - 0.024, j2 + 0.024], [j2 - 0.024, L]];
    sections.forEach((m, i) => {
      const [a, b] = seg[i];
      m.position.z = a; m.scale.set(R_SECT[i], R_SECT[i], Math.max(0.05, b - a));
    });
    collars[0].position.z = j1; collars[1].position.z = j2;
    grip.position.z = L - 0.40; grip.scale.set(0.0205, 0.0205, 0.38);
    capl.position.z = L - 0.008; capD.position.z = L + 0.0002;
    net.length = L;
  }

  /* bag: rings from the rim down to the bottom, rebuilt every frame */
  const R = 16, S = N;
  const pos = new Float32Array((R + 1) * (S + 1) * 3);
  const uv = new Float32Array((R + 1) * (S + 1) * 2);
  const idx = [];
  for (let i = 0; i <= R; i++) {
    for (let j = 0; j <= S; j++) {
      const k = i * (S + 1) + j;
      uv[k * 2] = j / S;
      uv[k * 2 + 1] = 1 - i / R;
    }
  }
  for (let i = 0; i < R; i++) {
    for (let j = 0; j < S; j++) {
      const a = i * (S + 1) + j, b = a + S + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const bagGeo = markSharedGeo(new THREE.BufferGeometry());
  bagGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  bagGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  bagGeo.setIndex(idx);
  const bag = new THREE.Mesh(bagGeo, mats.bag);
  bag.frustumCulled = false;
  head.add(bag);

  function insideLocal(v, out) {
    const ii = clamp(Math.round(v * R), 0, R);
    const o0 = (ii * (S + 1)) * 3, o1 = (ii * (S + 1) + (S >> 1)) * 3;
    return out.set((pos[o0] + pos[o1]) / 2, (pos[o0 + 1] + pos[o1 + 1]) / 2, (pos[o0 + 2] + pos[o1 + 2]) / 2);
  }

  // Only solid aluminum hoop, yoke, and carbon pole cast clean shadows; the fine mesh bag must
  // never enter the sun shadow map (Nyquist moiré cobwebs) or planar water reflection FBO.
  root.traverse((o) => { if (o.isMesh && o !== bag) o.castShadow = true; });
  bag.castShadow = false;
  bag.receiveShadow = false;
  bag.userData.noReflect = true;

  const net = {
    group: root,
    root,
    head,
    hoopGroup,
    bag,
    length: 2,
    scale: 1,
    centre,
    maxReach: baseMaxReach,
    spot: null,
    water: null,
    gameTime: 0,
    solidTopAt: null,
    airWeightFrac: 0,
    pocketSag: 0,
    wristDipY: 0,
    _pocketSagVel: 0,
    _wristDipVel: 0,
    _prevAirWeight: 0,
    _cachedSceneSpot: null,
    resetDynamics() {
      net.airWeightFrac = 0;
      net.pocketSag = 0;
      net.wristDipY = 0;
      net._pocketSagVel = 0;
      net._wristDipVel = 0;
      net._prevAirWeight = 0;
    },
    /* Advance buoyancy -> gravity wet-weight transfer (0 submerged .. 1 airborne), driving damped
       silicone pocket sag & wrist/hoop dip with zero per-frame allocations. */
    stepWetWeight(dt, rawAirFrac = 0, massFactor = 0.45) {
      const dtSafe = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
      const targetAir = clamp(Number(rawAirFrac) || 0, 0, 1);
      const mK = clamp(Number(massFactor) || 0.45, 0.08, 1.15);
      if (dtSafe <= 0) {
        net.airWeightFrac = targetAir;
        net._prevAirWeight = targetAir;
        net.pocketSag = clamp(targetAir * (0.085 + 0.165 * mK), 0, 0.28);
        net.wristDipY = clamp(targetAir * (0.024 + 0.048 * mK), 0, 0.14);
        net._pocketSagVel = 0;
        net._wristDipVel = 0;
        return net;
      }
      const blendAir = 1 - Math.exp(-dtSafe * 9.5);
      net.airWeightFrac += (targetAir - net.airWeightFrac) * blendAir;
      const dAirRate = Math.max(0, (net.airWeightFrac - net._prevAirWeight) / dtSafe);
      net._prevAirWeight = net.airWeightFrac;

      // Damped silicone pocket stretch oscillator (buoyant neutral -> full wet gravity dead-weight)
      const eqSag = net.airWeightFrac * (0.085 + 0.165 * mK);
      const sagImpulse = dAirRate * (0.095 + 0.145 * mK);
      const sagAcc = (eqSag - net.pocketSag) * 34.0 - net._pocketSagVel * 7.6 + sagImpulse;
      net._pocketSagVel += sagAcc * dtSafe;
      net.pocketSag = clamp(net.pocketSag + net._pocketSagVel * dtSafe, 0, 0.28);

      // Damped angler wrist / carbon-handle wet-weight dip as catch emerges through waterline
      const eqDip = net.airWeightFrac * (0.024 + 0.052 * mK);
      const dipImpulse = dAirRate * (0.14 + 0.22 * mK);
      const dipAcc = (eqDip - net.wristDipY) * 28.0 - net._wristDipVel * 6.8 + dipImpulse;
      net._wristDipVel += dipAcc * dtSafe;
      net.wristDipY = clamp(net.wristDipY + net._wristDipVel * dtSafe, -0.02, 0.15);
      return net;
    },
    _resolveEnv(opts) {
      const sp = (opts && opts.spot) || net.spot || (() => {
        const sc = root.parent;
        if (!sc || !sc.children) return null;
        if (net._cachedSceneSpot && net._cachedSceneSpot.root && net._cachedSceneSpot.root.parent === sc) {
          return net._cachedSceneSpot;
        }
        for (let i = 0; i < sc.children.length; i++) {
          const ud = sc.children[i].userData;
          if (ud && ud.spot) {
            net._cachedSceneSpot = ud.spot;
            return ud.spot;
          }
        }
        return null;
      })();
      const wt = (opts && opts.water) || net.water || (sp && sp.water) || null;
      const fn = (opts && typeof opts.solidTopAt === 'function' && opts.solidTopAt)
        || (typeof net.solidTopAt === 'function' && net.solidTopAt)
        || null;
      const wyOpt = opts && Number.isFinite(opts.waterY) ? opts.waterY : null;
      return { sp, wt, fn, wyOpt };
    },
    setLength(L) {
      applyLength(L);
      net.update(0, 0, { sway: 0 });
      return net;
    },

    /* Dynamically resize the hoop & bag to fit a fish of `lengthM` metres:
       ensures hoop diameter >= Math.max(0.46, fishLen * 0.94) and bag sag depth >= Math.max(0.38, fishLen * 0.68). */
    fitTo(lengthM = 0.45, opts = null) {
      const nLen = Number(lengthM);
      const rawL = Number.isFinite(nLen) && nLen > 0 ? Math.max(0.15, nLen) : 0.45;
      fitFishLen = rawL;
      const nBodyD = opts && typeof opts === 'object' ? Number(opts.bodyDepth) : 0;
      const bodyD = Number.isFinite(nBodyD) && nBodyD > 0 ? nBodyD : 0;
      const effL = Math.max(rawL, bodyD * 2.65);
      const minHoopDia = Math.max(0.46, rawL * 0.94);
      const sMin = minHoopDia / Math.min(baseHoopW, baseHoopL);
      const s = clamp(Math.max(effL / 0.50, sMin), 0.90, 2.40);
      curScale = s;
      net.scale = s;
      curHoopW = baseHoopW * s;
      curHoopL = baseHoopL * s;
      // Ensure bag sag depth >= Math.max(0.38, fishLen * 0.68) while scaling smoothly with hoop size
      const minBagDepth = Math.max(0.38, rawL * 0.68);
      curDepth = Math.max(baseDepth * Math.pow(s, 0.80) * 1.08, minBagDepth);
      const depthScale = curDepth / baseDepth;
      // Tube gauge thickens modestly (sqrt) on heavy specimen hoops without looking bloated
      const sTube = Math.pow(s, 0.48);
      hoopGroup.scale.set(s, sTube, s);
      for (let i = 0; i < N; i++) {
        rim[i].set(rimBase[i].x * s, 0, NOSE_Z + rimBase[i].z * s);
      }
      centre.set(0, 0, NOSE_Z - curHoopL / 2);
      // Extend reach moderately so a large hoop clears banks and boat gunwales cleanly (or full 8.8m+ reach in raid)
      const customReach = opts && typeof opts === 'object' && Number.isFinite(opts.maxReach) ? opts.maxReach : 0;
      net.maxReach = Math.max(baseMaxReach + Math.max(0, s - 1) * 0.95, customReach);
      // Scale mesh UV repeat proportionally so single honeycomb cell stays ~2.8–3.2 cm physically
      const repU = Math.round(BASE_REP_U * s * 20) / 20;
      const repV = Math.round(BASE_REP_V * depthScale * 20) / 20;
      bagMap.repeat.set(repU, repV);
      mats.bag.normalMap = packKSiliconeNetNormalTex({
        repeat: [repU, repV],
        clampEdge: false
      });
      net.resetDynamics();
      applyLength(net.length);
      net.update(0, 0, { sway: 0 });
      return s;
    },

    /* Compute a natural, gentle C-arc cradle pose for a fish of `fishLengthM` inside `head` local space
       (and world space if `head` has been posed). Uses analytical unloaded bag geometry so repeated
       per-frame calls never accumulate sag feedback or read stale buffers from a previous catch. */
    cradlePose(fishLengthM = 0.45, outObj = {}) {
      const L = Math.max(0.12, Number(fishLengthM) || 0.45);
      const side = outObj.side === -1 ? -1 : 1;
      const wet = clamp(Number(outObj.wet) || 0, 0, 1);
      const hoopSpan = 0.5 * (curHoopW + curHoopL);
      const ratio = L / Math.max(0.28, hoopSpan);
      // Smooth, organic C-arc curvature (never an abrupt kink on slender fish)
      const bendMag = clamp(0.42 + smooth(0.45, 1.18, ratio) * 0.34 + smooth(0.85, 1.55, L) * 0.06, 0.42, 0.78);
      const bend = bendMag * side;
      const kap = 1.8 * bend;

      // Full anatomical spine stations in fish unit space (from snout guard s=-0.06 to tail fork tip s=1.16)
      const arcLocal = CRADLE_ARC_STATIONS.map((s0, i) => fishArcUnit(s0, kap, T[20 + i]));
      const pJawTip = arcLocal[0];
      const pSnout = fishArcUnit(0.04, kap, T[40]);
      const pMid = fishArcUnit(0.50, kap, T[41]);
      const pTail = fishArcUnit(0.96, kap, T[42]);
      const pTailTip = arcLocal[arcLocal.length - 1];

      const pChordMid = T[15].addVectors(pJawTip, pTailTip).multiplyScalar(0.5);
      const pCenter = T[16].addVectors(pChordMid, pMid).multiplyScalar(0.5);

      const uChord = T[17].subVectors(pJawTip, pTailTip);
      if (uChord.lengthSq() < 1e-8) uChord.set(0, 0, 1); else uChord.normalize();
      const uBulge = T[18].subVectors(pMid, pChordMid);
      uBulge.addScaledVector(uChord, -uBulge.dot(uChord));
      if (uBulge.lengthSq() < 1e-8) uBulge.set(side, 0, 0); else uBulge.normalize();
      const uNorm = T[19].crossVectors(uChord, uBulge).normalize();
      M2.makeBasis(uChord, uBulge, uNorm);

      const sinDip = 0.52, cosDip = Math.sqrt(1 - sinDip * sinDip);
      const cx = 0.938 * side, cz = -0.346;
      const tChord = T[0].set(cx, 0, cz).normalize();
      const tBulge = T[1].set(cz * side * cosDip, -sinDip, -cx * side * cosDip).normalize();
      tBulge.addScaledVector(tChord, -tBulge.dot(tChord)).normalize();
      const tNorm = T[2].crossVectors(tChord, tBulge).normalize();
      M3.makeBasis(tChord, tBulge, tNorm);
      M3.multiply(M2.transpose());

      const localQuat = outObj.localQuat || (outObj.localQuat = new THREE.Quaternion());
      localQuat.setFromRotationMatrix(M3);

      // Generous protective radius covering high-backed seabream / bream dorsal fins & caudal lobes
      const depthHint = outObj.bodyDepth ? Number(outObj.bodyDepth) : L * 0.32;
      const girthR = Math.max(L * 0.235, depthHint * 0.65, 0.056);

      // Analytical hang direction & wet-weight pocket (matches net.update hydrodynamic drag -> air gravity sag)
      const extraSag = clamp(Number(outObj.extraSag) || 0, 0, 0.28);
      head.updateMatrixWorld(true);
      Q.copy(head.getWorldQuaternion(Q)).invert();
      const gDir = T[6].set(0, -1, 0).applyQuaternion(Q);
      const backDir = T[7].set(0, 0.38, 1).normalize();
      const hydroBlend = wet * 0.62;
      const hangDir = T[8].copy(gDir).multiplyScalar(1 - hydroBlend).addScaledVector(backDir, hydroBlend).normalize();
      const effDep = Math.max(
        curDepth * (1 - wet * 0.32) * (1 + extraSag * 0.55 * (1 - wet * 0.65)),
        Math.max(0.38, L * 0.68)
      );

      const depthFrac = clamp(0.58 + 0.10 * smooth(0.40, 1.45, L), 0.58, 0.70);
      const downPocket = Math.sin(depthFrac * Math.PI / 2) * effDep;
      const pocket = T[3].copy(centre).addScaledVector(hangDir, downPocket);
      const botLocal = T[4].copy(centre).addScaledVector(hangDir, effDep);
      pocket.lerp(botLocal, 0.20);
      pocket.z -= curHoopL * 0.065;
      if (hangDir.y < -0.25) {
        pocket.y = Math.max(pocket.y, botLocal.y + girthR * 0.85);
      }

      const centerOff = T[5].copy(pCenter).multiplyScalar(L).applyQuaternion(localQuat);
      const localPos = outObj.localPos || (outObj.localPos = new THREE.Vector3());
      localPos.subVectors(pocket, centerOff);

      // Keep jaw tip, mid dorsal back and caudal lobe tips strictly inside the teardrop horizontal span & well below the aluminum hoop
      const jawHead = T[24].copy(pJawTip).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      const midHead = T[25].copy(pMid).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      const tailHead = T[26].copy(pTailTip).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);

      const zSafeRear = NOSE_Z - curHoopL * 0.20 - girthR * 0.55;
      const overRearZ = Math.max(jawHead.z, midHead.z, tailHead.z) - zSafeRear;
      if (overRearZ > 0) {
        const zSafeFront = NOSE_Z - curHoopL * 0.86 + girthR * 0.55;
        const availFront = Math.max(0, Math.min(jawHead.z, midHead.z, tailHead.z) - zSafeFront);
        localPos.z -= Math.min(overRearZ, availFront);
      }

      // Ensure all 8 spine stations clear Ring 0 (the rigid aluminum hoop plane y = 0) by their full capsule radius + skinMargin
      {
        const skinM0 = 0.036 * curScale;
        let maxRimOver = 0;
        for (let k = 0; k < arcLocal.length; k++) {
          const sB = CRADLE_ARC_STATIONS[k];
          const uMid = clamp(sB, 0, 1);
          const bodyEnv = 1.08 - Math.pow(Math.abs(uMid * 2 - 0.90), 2.3) * 0.48;
          const tailFlare = sB > 0.80 ? clamp((sB - 0.80) / 0.30, 0, 1) * 0.42 : 0;
          const snoutGuard = sB < 0.08 ? 0.56 : 0;
          const rrStation = girthR * Math.max(0.52, snoutGuard, bodyEnv + tailFlare) + skinM0;
          const stHead = T[35].copy(arcLocal[k]).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
          const over = (stHead.y + rrStation) - (-0.018 * curScale);
          if (over > maxRimOver) maxRimOver = over;
        }
        if (maxRimOver > 0) localPos.y -= maxRimOver;
      }

      // World-space pose & high-resolution curved spine capsule chain for net.update({ load })
      head.updateMatrixWorld(true);
      head.getWorldQuaternion(Q2);
      const worldPos = outObj.pos || (outObj.pos = new THREE.Vector3());
      head.localToWorld(worldPos.copy(localPos));
      const worldQuat = outObj.quat || (outObj.quat = new THREE.Quaternion());
      worldQuat.multiplyQuaternions(Q2, localQuat);

      const load = outObj.load || (outObj.load = {
        head: new THREE.Vector3(), mid: new THREE.Vector3(), tail: new THREE.Vector3(), r: girthR, arc: [], arcS: []
      });
      if (!load.mid) load.mid = new THREE.Vector3();
      if (!load.arc || load.arc.length !== CRADLE_ARC_STATIONS.length) {
        load.arc = Array.from({ length: CRADLE_ARC_STATIONS.length }, () => new THREE.Vector3());
      }
      load.arcS = CRADLE_ARC_STATIONS.slice();
      load.head.copy(pSnout).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      load.mid.copy(pMid).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      load.tail.copy(pTail).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      for (let k = 0; k < load.arc.length; k++) {
        load.arc[k].copy(arcLocal[k]).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
        head.localToWorld(load.arc[k]);
      }
      head.localToWorld(load.head);
      head.localToWorld(load.mid);
      head.localToWorld(load.tail);
      load.r = girthR;

      outObj.bend = bend;
      outObj.bendMag = bendMag;
      outObj.depthFrac = depthFrac;
      outObj.scale = curScale;
      return outObj;
    },

    /* place the net so the hoop's centre is at `hoopWp` and the handle runs to the hand at
       `gripW` (the hand ~18 cm from the butt), lifting the shaft cleanly over bank/platform lips
       accounting for the yoke's upward head bend (BEND = 0.32 rad). */
    pose(gripW, hoopWp, opts = null) {
      if (!isFiniteVec3(gripW) || !isFiniteVec3(hoopWp)) return;
      const rimPitch = opts && Number.isFinite(opts.rimPitchOffset) ? clamp(opts.rimPitchOffset, -0.42, 0.32) : 0;
      head.rotation.x = BEND + rimPitch;
      const gEff = T[56].copy(gripW);
      const hEff = T[57].copy(hoopWp);
      const solveYoke = (gV, hV) => {
        const p = T[0].copy(hV);
        for (let it = 0; it < 3; it++) {
          const z = T[1].subVectors(gV, p);
          if (z.lengthSq() < 1e-6) z.set(0, 0, 1);
          else z.normalize();
          let x = T[2].crossVectors(UP, z);
          if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
          x.normalize();
          const y = T[3].crossVectors(z, x);
          M.makeBasis(x, y, z); root.quaternion.setFromRotationMatrix(M);
          root.position.copy(p); root.updateMatrixWorld(true);
          const c = head.localToWorld(T[4].copy(centre));
          if (isFiniteVec3(c)) p.add(T[5].subVectors(hV, c));
        }
        if (!isFiniteVec3(p)) p.copy(hV);
        root.position.copy(p); root.updateMatrixWorld(true);
        return p;
      };

      let p = solveYoke(gEff, hEff);
      const env = net._resolveEnv(opts);
      if (env.sp || env.fn) {
        const obsTmp = net._obsTmp || (net._obsTmp = { topY: -1e9, bedY: -1e9, structY: -1e9, waterY: 0, isStructure: false });
        const queryObs = (qx, qz) => {
          if (env.fn) {
            const sy = env.fn(qx, qz);
            const wy = env.wyOpt != null ? env.wyOpt : 0;
            obsTmp.topY = Number.isFinite(sy) ? sy : -1e9;
            obsTmp.waterY = wy;
            obsTmp.isStructure = obsTmp.topY > wy - 0.14;
            return obsTmp;
          }
          return sampleNetObstacle(env.sp, env.wt, qx, qz, net.gameTime || 0, obsTmp);
        };
        let liftGrip = 0;
        let liftHoop = 0;
        for (const s of [0.0, 0.14, 0.28, 0.42, 0.56, 0.70, 0.84]) {
          const qx = p.x + (gEff.x - p.x) * s;
          const qy = p.y + (gEff.y - p.y) * s;
          const qz = p.z + (gEff.z - p.z) * s;
          const obs = queryObs(qx, qz);
          if (!obs.isStructure) continue;
          const gap = obs.topY + 0.042 - qy;
          if (gap <= 0) continue;
          if (s >= 0.22) {
            liftGrip = Math.max(liftGrip, Math.min(0.62, gap / s));
          } else if (hEff.y > obs.waterY + 0.05) {
            liftHoop = Math.max(liftHoop, Math.min(0.28, gap));
          } else {
            liftGrip = Math.max(liftGrip, Math.min(0.48, gap * 2.2));
          }
        }
        if (liftGrip > 1e-4 || liftHoop > 1e-4) {
          gEff.y += liftGrip;
          hEff.y += liftHoop;
          p = solveYoke(gEff, hEff);
        }
      }

      const span = gEff.distanceTo(p);
      applyLength((Number.isFinite(span) ? span : 1.5) + 0.18);
    },

    /* wet: 0 in air .. 1 under water; load: { head, [mid], tail, [arc], [arcS], r } in world space or null */
    update(dt, t, opts = {}) {
      const { wet = 0, load = null, sway = 1, extraSag = null, airWeightFrac = null } = opts || {};
      const wetSafe = Number.isFinite(wet) ? clamp(wet, 0, 1) : 0;
      const airSafe = Number.isFinite(airWeightFrac) ? clamp(airWeightFrac, 0, 1) : clamp(1 - wetSafe, 0, 1);
      const rawExtra = extraSag != null && Number.isFinite(extraSag)
        ? extraSag
        : (load ? Math.max(net.pocketSag || 0, airSafe * 0.14) : 0);
      const extraSagSafe = clamp(rawExtra, 0, 0.28);
      const swaySafe = Number.isFinite(sway) ? sway : 0;
      const tSafe = Number.isFinite(t) ? t : 0;
      head.updateMatrixWorld(true);
      Q.copy(head.getWorldQuaternion(Q)).invert();
      const g = T[6].set(0, -1, 0).applyQuaternion(Q);
      const back = T[7].set(0, 0.38, 1).normalize();
      const hydroBlend = wetSafe * 0.62;
      const dir = T[8].copy(g).multiplyScalar(1 - hydroBlend).addScaledVector(back, hydroBlend);
      if (!isFiniteVec3(dir) || dir.lengthSq() < 1e-6) dir.set(0, -1, 0);
      else dir.normalize();

      let la = null, lm = null, lb = null, lArc = null, lArcS = null, lr = 0, sag = 1, lmid = null;
      if (load && isFiniteVec3(load.head) && isFiniteVec3(load.tail)) {
        la = head.worldToLocal(T[9].copy(load.head));
        lb = head.worldToLocal(T[10].copy(load.tail));
        lr = Number.isFinite(load.r) && load.r > 0 ? load.r : 0.05;
        if (isFiniteVec3(la) && isFiniteVec3(lb)) {
          const validArc = Array.isArray(load.arc) && load.arc.length >= 2 && load.arc.every(isFiniteVec3);
          if (validArc) {
            lArc = load.arc.map((pt, idx) => head.worldToLocal(T[27 + idx].copy(pt)));
            lArcS = Array.isArray(load.arcS) && load.arcS.length === load.arc.length
              ? load.arcS.slice()
              : load.arc.length === LEGACY_ARC_STATIONS.length
                ? LEGACY_ARC_STATIONS.slice()
                : load.arc.map((_, idx) => -0.06 + (1.22 * idx) / Math.max(1, load.arc.length - 1));
            if (lArc.every(isFiniteVec3)) {
              lm = lArc[(lArc.length / 2) | 0];
              lmid = T[45].copy(lArc[0]).add(lArc[lArc.length - 1]).multiplyScalar(0.25).addScaledVector(lm, 0.5);
            } else {
              lArc = null; lArcS = null;
              lmid = T[45].copy(la).lerp(lb, 0.5);
            }
          } else if (isFiniteVec3(load.mid)) {
            lm = head.worldToLocal(T[11].copy(load.mid));
            lmid = isFiniteVec3(lm)
              ? T[45].copy(la).add(lb).multiplyScalar(0.25).addScaledVector(lm, 0.5)
              : T[45].copy(la).lerp(lb, 0.5);
          } else {
            lmid = T[45].copy(la).lerp(lb, 0.5);
          }
          sag = (1 + Math.min(0.32, (lr / Math.max(0.5, curScale)) * 2.2) * (1 - wetSafe * 0.52))
            * (1 + extraSagSafe * 0.62 * (1 - wetSafe * 0.65));
        } else {
          la = null; lb = null; lm = null; lArc = null; lmid = null;
        }
      }

      const depRaw = curDepth * (1 - wetSafe * 0.32) * sag;
      const dep = la ? Math.max(depRaw, Math.max(0.38, fitFishLen * 0.68)) : depRaw;
      const pocketSigma2 = Math.max(1e-4, 0.030 * curScale * curScale);
      const pocketStretch = 0.26 + extraSagSafe * 0.55 * (1 - wetSafe * 0.65);
      const skinMargin = 0.032 * curScale;
      const pushed = T[46];

      // Multi-pass spine capsule push-out helper so adjacent C-arc segments never leave residual sub-mm overlap
      const pushOutLoad = (sx, sy, sz, margin, out) => {
        let x = sx, y = sy, z = sz;
        for (let pass = 0; pass < 4; pass++) {
          let hit = false;
          if (lArc) {
            for (let segIdx = 0; segIdx < lArc.length - 1; segIdx++) {
              const A = lArc[segIdx], B = lArc[segIdx + 1];
              if (pushOutSegment(x, y, z, A.x, A.y, A.z, B.x, B.y, B.z, lr, lArcS[segIdx], lArcS[segIdx + 1], margin, pushed)) {
                x = pushed.x; y = pushed.y; z = pushed.z;
                hit = true;
              }
            }
          } else if (lm) {
            if (pushOutSegment(x, y, z, la.x, la.y, la.z, lm.x, lm.y, lm.z, lr, 0.02, 0.50, margin, pushed)) {
              x = pushed.x; y = pushed.y; z = pushed.z; hit = true;
            }
            if (pushOutSegment(x, y, z, lm.x, lm.y, lm.z, lb.x, lb.y, lb.z, lr, 0.50, 1.04, margin, pushed)) {
              x = pushed.x; y = pushed.y; z = pushed.z; hit = true;
            }
          } else if (pushOutSegment(x, y, z, la.x, la.y, la.z, lb.x, lb.y, lb.z, lr, 0.02, 1.02, margin, pushed)) {
            x = pushed.x; y = pushed.y; z = pushed.z; hit = true;
          }
          if (!hit) break;
        }
        return out.set(x, y, z);
      };

      for (let i = 0; i <= R; i++) {
        const v = i / R;
        // Wide U-shaped hammock basket bottom so curled slender & high-backed fish nestle with ample clearance
        const bottomRound = curScale > 1.1 ? 0.83 : 0.88;
        const rad = 1 - Math.pow(v, 2.28) * bottomRound;
        const down0 = Math.sin(v * Math.PI / 2) * dep;
        for (let j = 0; j <= S; j++) {
          const rp = rim[j % S];
          let down = down0;
          if (lmid && isFiniteVec3(lmid)) {
            const bx = centre.x + (rp.x - centre.x) * rad, bz = centre.z + (rp.z - centre.z) * rad;
            const d2 = (bx - lmid.x) ** 2 + (bz - lmid.z) ** 2;
            down = down0 * (1 + pocketStretch * Math.exp(-d2 / pocketSigma2) * v);
          }
          let x = centre.x + (rp.x - centre.x) * rad + dir.x * down;
          let y = rp.y * rad + dir.y * down;
          let z = centre.z + (rp.z - centre.z) * rad + dir.z * down;

          // Soft vertical fabric pleats + gentle drift sway
          const ph = j * Math.PI * 2 * 8 / S;
          const pleat = Math.cos(ph) * 0.068 * Math.pow(v, 1.25) + Math.cos(ph * 2 + 1.1) * 0.018 * v;
          const dx0 = x - centre.x, dz0 = z - centre.z;
          x = centre.x + dx0 * (1 + pleat);
          z = centre.z + dz0 * (1 + pleat);
          const sw = Math.sin(tSafe * 1.7 + j * 0.2) * 0.012 * curScale * v * swaySafe;
          x += sw + dx0 * 0.02 * Math.sin(ph) * v;
          z += Math.cos(tSafe * 1.3 + j * 0.15) * 0.008 * curScale * v * swaySafe;

          if (la && i > 0) {
            pushOutLoad(x, y, z, skinMargin + 0.0045, T[44]);
            x = T[44].x; y = T[44].y; z = T[44].z;
            // Keep stretched mesh rings cleanly below the aluminum hoop tube plane when hanging down
            if (dir.y < -0.3 && y > rp.y - 0.008 * v) {
              const yTry = rp.y - 0.008 * v;
              pushOutLoad(x, yTry, z, skinMargin + 0.0045, T[44]);
              x = T[44].x; y = T[44].y; z = T[44].z;
            }
          }

          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            x = Number.isFinite(rp.x) ? centre.x + (rp.x - centre.x) * rad : 0;
            y = Number.isFinite(down0) ? -down0 : -0.25 * v;
            z = Number.isFinite(rp.z) ? centre.z + (rp.z - centre.z) * rad : -0.3;
          }
          const o = (i * (S + 1) + j) * 3;
          pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
        }
      }
      if (la) {
        const smoothPos = net._smoothPos || (net._smoothPos = new Float32Array(pos.length));
        const repushed = T[44];
        smoothPos.set(pos);
        for (let i = 1; i <= R; i++) {
          const v = i / R;
          const blend = 0.18 + 0.30 * v;
          for (let j = 0; j < S; j++) {
            const o = (i * (S + 1) + j) * 3;
            const jl = j === 0 ? S - 1 : j - 1;
            const jr = j === S - 1 ? 0 : j + 1;
            const ol = (i * (S + 1) + jl) * 3;
            const or = (i * (S + 1) + jr) * 3;
            const ou = ((i - 1) * (S + 1) + j) * 3;
            const od = (((i < R ? i + 1 : i) * (S + 1)) + j) * 3;
            const avgX = (pos[ol] + pos[or] + pos[ou] + pos[od]) * 0.25;
            const avgY = (pos[ol + 1] + pos[or + 1] + pos[ou + 1] + pos[od + 1]) * 0.25;
            const avgZ = (pos[ol + 2] + pos[or + 2] + pos[ou + 2] + pos[od + 2]) * 0.25;
            let x = pos[o] * (1 - blend) + avgX * blend;
            let y = pos[o + 1] * (1 - blend) + avgY * blend;
            let z = pos[o + 2] * (1 - blend) + avgZ * blend;
            if (dir.y < -0.3) {
              const rp = rim[j % S];
              const yCap = rp.y - 0.006 * v;
              if (y > yCap) y = yCap;
            }
            pushOutLoad(x, y, z, skinMargin + 0.0045, repushed);
            x = repushed.x; y = repushed.y; z = repushed.z;
            smoothPos[o] = x; smoothPos[o + 1] = y; smoothPos[o + 2] = z;
          }
          const seam = (i * (S + 1) + S) * 3;
          const base = (i * (S + 1)) * 3;
          smoothPos[seam] = smoothPos[base];
          smoothPos[seam + 1] = smoothPos[base + 1];
          smoothPos[seam + 2] = smoothPos[base + 2];
        }
        pos.set(smoothPos);
      }

      // World-space bank, wooden platform, gunwale & bed anti-clipping drape pass (Zero-GC)
      const env = net._resolveEnv(opts);
      if (env.sp || env.fn) {
        const obsTmp = net._obsTmp || (net._obsTmp = { topY: -1e9, bedY: -1e9, structY: -1e9, waterY: 0, isStructure: false });
        const queryObs = (qx, qz) => {
          if (env.fn) {
            const sy = env.fn(qx, qz);
            const wy = env.wyOpt != null ? env.wyOpt : 0;
            obsTmp.topY = Number.isFinite(sy) ? sy : -1e9;
            obsTmp.waterY = wy;
            obsTmp.isStructure = obsTmp.topY > wy - 0.14;
            return obsTmp;
          }
          return sampleNetObstacle(env.sp, env.wt, qx, qz, net.gameTime || 0, obsTmp);
        };
        const me = head.matrixWorld.elements;
        const ie = M.copy(head.matrixWorld).invert().elements;
        const m0 = me[0], m1 = me[1], m2 = me[2], m4 = me[4], m5 = me[5], m6 = me[6], m8 = me[8], m9 = me[9], m10 = me[10], m12 = me[12], m13 = me[13], m14 = me[14];
        const i0 = ie[0], i1 = ie[1], i2 = ie[2], i4 = ie[4], i5 = ie[5], i6 = ie[6], i8 = ie[8], i9 = ie[9], i10 = ie[10], i12 = ie[12], i13 = ie[13], i14 = ie[14];
        const cxW = m0 * centre.x + m4 * centre.y + m8 * centre.z + m12;
        const cyW = m1 * centre.x + m5 * centre.y + m9 * centre.z + m13;
        const czW = m2 * centre.x + m6 * centre.y + m10 * centre.z + m14;
        const obsCenter = queryObs(cxW, czW);
        const hoopOverWater = !obsCenter.isStructure;
        const bagClear = 0.024;
        const repushed2 = T[44];

        for (let i = 1; i <= R; i++) {
          let rowChanged = false;
          for (let j = 0; j < S; j++) {
            const o = (i * (S + 1) + j) * 3;
            let lx = pos[o], ly = pos[o + 1], lz = pos[o + 2];
            let wx = m0 * lx + m4 * ly + m8 * lz + m12;
            let wyV = m1 * lx + m5 * ly + m9 * lz + m13;
            let wz = m2 * lx + m6 * ly + m10 * lz + m14;
            let obs = queryObs(wx, wz);
            // When a fish is cradled (`la`), only clamp against emergent bank/platform/gunwale structures
            // so underwater silt beds never push mesh vertices inward against the cradled fish spine.
            if (wyV < obs.topY + bagClear && (!la || obs.isStructure)) {
              rowChanged = true;
              if (obs.isStructure && hoopOverWater && (obs.topY - wyV > 0.18) && (cyW < obs.topY + 0.06)) {
                // Grazing a vertical bank/canal/platform face underwater: tuck horizontally into open water
                const wOrigX = wx, wOrigZ = wz;
                for (const pull of [0.36, 0.70, 1.0]) {
                  wx = wOrigX + (cxW - wOrigX) * pull;
                  wz = wOrigZ + (czW - wOrigZ) * pull;
                  obs = queryObs(wx, wz);
                  if (!obs.isStructure) break;
                }
                if (!la && wyV < obs.topY + bagClear) wyV = obs.topY + bagClear;
              } else {
                // Horizontal platform, bank, boat deck, or (when unloaded) shallow streambed beneath the bag
                wyV = obs.topY + bagClear;
              }
              lx = i0 * wx + i4 * wyV + i8 * wz + i12;
              ly = i1 * wx + i5 * wyV + i9 * wz + i13;
              lz = i2 * wx + i6 * wyV + i10 * wz + i14;
              if (la) {
                for (let extra = 0; extra < 2; extra++) {
                  pushOutLoad(lx, ly, lz, skinMargin + 0.0045, repushed2);
                  lx = repushed2.x; ly = repushed2.y; lz = repushed2.z;
                }
              }
              pos[o] = lx; pos[o + 1] = ly; pos[o + 2] = lz;
            }
          }
          if (rowChanged) {
            const seam = (i * (S + 1) + S) * 3;
            const base = (i * (S + 1)) * 3;
            pos[seam] = pos[base];
            pos[seam + 1] = pos[base + 1];
            pos[seam + 2] = pos[base + 2];
          }
        }
      }

      bagGeo.attributes.position.needsUpdate = true;
      bagGeo.computeVertexNormals();
      if (dt <= 0 || !bagGeo.boundingBox || !bagGeo.boundingSphere) {
        bagGeo.computeBoundingBox();
        bagGeo.computeBoundingSphere();
      }
    },

    /* the lowest point of the bag in world space (drips, the fish's resting place) */
    bottom(out = new THREE.Vector3()) {
      const o = (R * (S + 1)) * 3;
      return head.localToWorld(out.set(pos[o], pos[o + 1], pos[o + 2]));
    },
    /* a point inside the bag at fraction v of its depth */
    inside(v, out = new THREE.Vector3()) {
      return head.localToWorld(insideLocal(v, out));
    },
    /* estimated world-vertical drop from hoop centre to the lowest loaded mesh belly (including heavy-fish sag) */
    bagDropDepth(wet = 0, extraSag = 0) {
      const wetSafe = Number.isFinite(wet) ? clamp(wet, 0, 1) : 0;
      const extraSafe = Number.isFinite(extraSag) ? clamp(extraSag, 0, 0.28) : 0;
      const effD = Math.max(curDepth * (1 - wetSafe * 0.28), Math.max(0.38, fitFishLen * 0.68));
      return effD * (1.08 + extraSafe * 0.36) + 0.035 * curScale;
    },
    /* the dipped front lip where a fish should enter from the water-side */
    frontLip(out = new THREE.Vector3(), rise = 0.04) {
      return head.localToWorld(out.set(0, rise, NOSE_Z - curHoopL * 0.90));
    },
    /* central opening just aft of the front lip, used as the second guide point into the pocket */
    mouthCenter(out = new THREE.Vector3(), rise = 0.015) {
      return head.localToWorld(out.set(0, rise, NOSE_Z - curHoopL * 0.62));
    },
    /* the hoop's long axis (yoke → front) in world space */
    axis(out = new THREE.Vector3()) { return out.set(0, 0, -1).transformDirection(head.matrixWorld); }
  };

  applyLength(2);
  net.update(0, 0, { sway: 0 });
  return net;
}

export function landingNetGeometrySelfCheck({ frames = 100 } = {}) {
  const net = createLandingNet();
  const eye = new THREE.Vector3(0, 1.62, 0.18);
  const dirF = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3(1, 0, 0);
  const bagWorld = new THREE.Vector3();
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
  const tmpN = new THREE.Vector3(), tmpBi = new THREE.Vector3(), tmpT = new THREE.Vector3();
  const sample = new THREE.Vector3(), ctrl = new THREE.Vector3();
  const specs = [
    { label: 'crucian-0.25m', length: 0.25, bodyDepth: 0.085 },
    { label: 'carp-0.65m', length: 0.65, bodyDepth: 0.22 },
    { label: 'grasscarp-1.05m', length: 1.05, bodyDepth: 0.31 }
  ];
  const scenarios = [
    {
      label: 'shore-rail',
      side: 1,
      waterY: 0,
      sinkD: 0.18,
      solidTop(x, z) {
        if (z > -0.78 && z < -0.34 && Math.abs(x) < 0.16) return 0.31;
        if (z > -0.34 && z < 0.08 && Math.abs(x) < 0.20) return 0.36;
        return -0.85;
      }
    },
    {
      label: 'boat-deck',
      side: -1,
      waterY: 0.06,
      sinkD: 0.22,
      solidTop(x, z) {
        if (z > -0.74 && z < 0.20 && Math.abs(x) < 0.16) return 0.48;
        if (z > -0.98 && z < -0.74 && Math.abs(x) < 0.18) return 0.53;
        return -0.90;
      }
    }
  ];
  const curvatureEnv = (sBody) => {
    const uMid = clamp(sBody, 0, 1);
    const bodyEnv = 1.08 - Math.pow(Math.abs(uMid * 2 - 0.90), 2.3) * 0.48;
    const tailFlare = sBody > 0.80 ? clamp((sBody - 0.80) / 0.30, 0, 1) * 0.42 : 0;
    const snoutGuard = sBody < 0.08 ? 0.56 : 0;
    return Math.max(0.52, snoutGuard, bodyEnv + tailFlare);
  };
  const capsuleClearance = (point, load, margin = 0.032 * (net.scale || 1)) => {
    if (!load || !Array.isArray(load.arc) || load.arc.length < 2) return Infinity;
    const arcS = Array.isArray(load.arcS) && load.arcS.length === load.arc.length
      ? load.arcS
      : load.arc.map((_, idx) => -0.06 + (1.22 * idx) / Math.max(1, load.arc.length - 1));
    let minClear = Infinity;
    for (let i = 0; i < load.arc.length - 1; i++) {
      const A = load.arc[i], B = load.arc[i + 1];
      const abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z;
      const L2 = abx * abx + aby * aby + abz * abz || 1e-6;
      const t = clamp(((point.x - A.x) * abx + (point.y - A.y) * aby + (point.z - A.z) * abz) / L2, 0, 1);
      const cx = A.x + abx * t, cy = A.y + aby * t, cz = A.z + abz * t;
      const dx = point.x - cx, dy = point.y - cy, dz = point.z - cz;
      const dist = Math.hypot(dx, dy, dz);
      const sBody = arcS[i] + (arcS[i + 1] - arcS[i]) * t;
      const rr = load.r * curvatureEnv(sBody) + margin;
      minClear = Math.min(minClear, dist - rr);
    }
    return minClear;
  };
  const nearestBagDistance = (point, bagArray) => {
    let best = Infinity;
    for (let i = 0; i < bagArray.length; i += 3) {
      net.head.localToWorld(bagWorld.set(bagArray[i], bagArray[i + 1], bagArray[i + 2]));
      const d = bagWorld.distanceTo(point);
      if (d < best) best = d;
    }
    return best;
  };
  const safeHover = (side, bagDrop, base, scenario, forwardMin, sideBias) => {
    const offsets = [
      [0.00, sideBias],
      [0.20 * (net.scale || 1), sideBias * 0.68],
      [-0.14 * (net.scale || 1), sideBias * 0.95],
      [0.24 * (net.scale || 1), sideBias * 0.24],
      [-0.22 * (net.scale || 1), sideBias * 1.18]
    ];
    let best = null;
    for (const [fw, lat] of offsets) {
      const p = tmpA.copy(base).addScaledVector(dirF, fw).addScaledVector(right, side * lat);
      const solidTop = scenario.solidTop(p.x, p.z);
      const wetClear = scenario.waterY - solidTop;
      const forward = (p.x - eye.x) * dirF.x + (p.z - eye.z) * dirF.z;
      const y = Math.max(scenario.waterY + bagDrop + 0.16, solidTop + bagDrop + 0.12);
      const camDist = Math.hypot(p.x - eye.x, y - eye.y, p.z - eye.z);
      const score = wetClear * 8 - Math.max(0, forwardMin - forward) * 6 - Math.abs(lat - sideBias) * 1.2 - Math.abs(fw) * 1.4 - Math.max(0, 0.52 - camDist) * 12;
      if (!best || score > best.score) best = { score, x: p.x, y, z: p.z };
    }
    return base.set(best.x, best.y, best.z);
  };
  const knots6 = [0.0, 0.15, 0.27, 0.50, 0.74, 1.0];
  const gPts = Array.from({ length: 6 }, () => new THREE.Vector3());
  const hPts = Array.from({ length: 6 }, () => new THREE.Vector3());
  const poseAt = (scenario, spec, u) => {
    const s = net.scale || 1;
    const sExtra = Math.max(0, s - 1) * 0.52;
    const side = scenario.side;
    const bagDrop = net.bagDropDepth(u < 0.54 ? 1 : 0.2, net.pocketSag);
    const at = tmpA.set(side * 0.10, scenario.waterY, -1.86 - spec.length * 0.18);
    gPts[0].set(eye.x + side * 0.32, eye.y - 0.58, eye.z - 0.16);
    gPts[1].set(eye.x + side * 0.22, eye.y - 0.38, eye.z - 0.42);
    gPts[2].set(eye.x + side * 0.20, eye.y - 0.40, eye.z - 0.46);
    gPts[3].set(eye.x + side * 0.19, eye.y - 0.41, eye.z - 0.52);
    gPts[4].set(eye.x + side * 0.22, eye.y - 0.45, eye.z - 0.40);
    gPts[5].set(eye.x + side * 0.24, eye.y - 0.48, eye.z - 0.34);

    hPts[0].set(eye.x + side * (0.48 + sExtra * 0.20), eye.y - 1.02, eye.z - (0.88 + sExtra * 0.38));
    hPts[1].set(at.x, scenario.waterY + 0.20, at.z + 0.12);
    hPts[2].set(at.x, scenario.waterY - scenario.sinkD * 0.92, at.z + 0.04);
    hPts[3].set(at.x, scenario.waterY - scenario.sinkD, at.z - 0.18);
    const lifted = safeHover(side, bagDrop, hPts[4].set(at.x + side * (0.08 + 0.04 * s), 0, at.z + 0.14 + sExtra * 0.08), scenario, 1.26 + sExtra * 0.45, 0.12 + 0.05 * s);
    const inFront = safeHover(side, bagDrop, hPts[5].set(eye.x + side * (0.18 + 0.06 * s), 0, eye.z - (1.26 + sExtra)), scenario, 1.08 + sExtra * 0.55, 0.18 + 0.06 * s);
    lifted.y = Math.max(lifted.y, scenario.waterY + bagDrop + 0.18);
    inFront.y = Math.min(eye.y - 0.48, Math.max(eye.y - 0.88, inFront.y));

    const grip = evalNetSpline3D(knots6, gPts, 6, u, new THREE.Vector3());
    const hoop = evalNetSpline3D(knots6, hPts, 6, u, new THREE.Vector3());
    grip.y -= net.wristDipY * 0.38;
    hoop.y -= net.wristDipY;

    const phase = u < 0.16 ? 'reach' : u < 0.28 ? 'sink' : u < 0.52 ? 'lead' : u < 0.74 ? 'lift' : 'home';
    const hoistW = quinticNet(0.54, 0.72, u);
    if (hoistW > 0) {
      let maxSolidTop = -1e9;
      for (const [fw, lat] of [[0, 0], [0.22 * s, 0], [-0.22 * s, 0], [0, 0.18 * s], [0, -0.18 * s]]) {
        maxSolidTop = Math.max(maxSolidTop, scenario.solidTop(hoop.x + fw, hoop.z + lat));
      }
      const reqY = Math.max(maxSolidTop + bagDrop + 0.12 + 0.22 * spec.length, scenario.waterY + bagDrop + 0.16);
      const floorY = (scenario.waterY - scenario.sinkD - 0.10) * (1 - hoistW) + reqY * hoistW;
      hoop.y = Math.max(hoop.y, floorY);
    }
    const rimPitchOffset = -0.24 * Math.sin(quinticNet(0.08, 0.32, u) * Math.PI) + 0.09 * quinticNet(0.56, 0.80, u);
    return { grip, hoop, phase, bagDrop, rimPitchOffset };
  };

  const results = [];
  for (const scenario of scenarios) {
    for (const spec of specs) {
      net.fitTo(spec.length, { bodyDepth: spec.bodyDepth });
      let fishSurfaceViolations = 0;
      let bagVertexPenetrations = 0;
      let groundViolations = 0;
      let minGroundClear = Infinity;
      let minFishClear = Infinity;
      for (let frame = 0; frame < frames; frame++) {
        const u = frames <= 1 ? 1 : frame / (frames - 1);
        const dtSim = frames <= 1 ? 0 : 3.6 / (frames - 1);
        const rawAir = u < 0.48 ? 0 : quinticNet(0.50, 0.68, u);
        net.stepWetWeight(dtSim, rawAir, clamp(spec.length / 0.9, 0.15, 1.0));
        const pose = poseAt(scenario, spec, u);
        net.pose(pose.grip, pose.hoop, { rimPitchOffset: pose.rimPitchOffset, solidTopAt: scenario.solidTop, waterY: scenario.waterY });
        const wetTarget = clamp(1 - net.airWeightFrac * 0.82, 0.15, 1);
        let load = null;
        if (u >= 0.36) {
          load = net.cradlePose(spec.length, {
            side: scenario.side,
            bodyDepth: spec.bodyDepth,
            wet: wetTarget,
            extraSag: net.pocketSag,
            solidTopAt: scenario.solidTop,
            waterY: scenario.waterY
          }).load;
        }
        const bottomPre = net.bottom(tmpA);
        const wet = load ? wetTarget : clamp((scenario.waterY - bottomPre.y) / 0.25 + (pose.hoop.y < scenario.waterY ? 1 : 0), 0, 1);
        net.update(dtSim, u * 3.6, {
          wet,
          load,
          extraSag: net.pocketSag,
          airWeightFrac: net.airWeightFrac,
          sway: pose.phase === 'home' ? 0.68 : pose.phase === 'lead' ? 0.56 : 0.82,
          solidTopAt: scenario.solidTop,
          waterY: scenario.waterY
        });
        const bottom = net.bottom(tmpB);
        const groundClear = bottom.y - scenario.solidTop(bottom.x, bottom.z);
        minGroundClear = Math.min(minGroundClear, groundClear);
        if (groundClear <= 0) groundViolations++;
        if (!load) continue;

        const bagArray = net.bag.geometry.attributes.position.array;
        for (let i = 0; i < bagArray.length; i += 3) {
          net.head.localToWorld(bagWorld.set(bagArray[i], bagArray[i + 1], bagArray[i + 2]));
          if (capsuleClearance(bagWorld, load) < -1e-4) bagVertexPenetrations++;
        }

        const arcS = load.arcS || CRADLE_ARC_STATIONS;
        for (let seg = 0; seg < load.arc.length - 1; seg++) {
          const A = load.arc[seg], B = load.arc[seg + 1];
          tmpT.subVectors(B, A);
          if (tmpT.lengthSq() < 1e-8) continue;
          tmpT.normalize();
          tmpN.crossVectors(tmpT, UP);
          if (tmpN.lengthSq() < 1e-8) tmpN.set(1, 0, 0);
          tmpN.normalize();
          tmpBi.crossVectors(tmpT, tmpN).normalize();
          for (const lt of [0, 0.5, 1]) {
            sample.lerpVectors(A, B, lt);
            const sBody = arcS[seg] + (arcS[seg + 1] - arcS[seg]) * lt;
            const rr = load.r * curvatureEnv(sBody);
            for (const ang of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
              ctrl.copy(sample)
                .addScaledVector(tmpN, Math.cos(ang) * rr)
                .addScaledVector(tmpBi, Math.sin(ang) * rr);
              const d = nearestBagDistance(ctrl, bagArray);
              minFishClear = Math.min(minFishClear, d);
              if (d < 0.022) fishSurfaceViolations++;
            }
          }
        }
      }
      results.push({
        scenario: scenario.label,
        specimen: spec.label,
        frames,
        fishSurfaceViolations,
        bagVertexPenetrations,
        groundViolations,
        minGroundClear,
        minFishClear: Number.isFinite(minFishClear) ? minFishClear : null
      });
    }
  }
  return {
    ok: results.every((r) => r.fishSurfaceViolations === 0 && r.bagVertexPenetrations === 0 && r.groundViolations === 0 && r.minGroundClear > 0),
    results
  };
}
