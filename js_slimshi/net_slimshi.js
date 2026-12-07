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
import { customCutoutAlphaTex } from './customtex_slimshi.js';

const UP = new THREE.Vector3(0, 1, 0);
const T = Array.from({ length: 34 }, () => new THREE.Vector3());
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4();

// Base UV tiling at s = 1.0 (hoop ~0.60 x 0.62 m, circumference ~1.88 m, arc depth ~0.68 m).
// `net_rubber_mesh_closeup_slimshi.jpg` spans ~5.8 hexagonal silicone cells per tile, so (13.5, 5.0)
// yields ~78 cells round the rim (~2.4 cm physical cell width) with silky mipmaps and zero Nyquist moiré.
const BASE_REP_U = 13.5;
const BASE_REP_V = 5.0;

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
  if (d < rr && d > 1e-5) {
    const k = rr / d;
    out.set(cx + dx * k, cy + dy * k, cz + dz * k);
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

  // Softly feathered translucent silicone honeycomb mesh cutout (`net_rubber_mesh_closeup_slimshi.jpg`)
  // with independent per-net repeat transform; castShadow & alphaToCoverage stay strictly disabled for zero moiré.
  const bagMap = customCutoutAlphaTex('net_rubber_mesh_closeup', {
    size: 512,
    low: 10,
    high: 54,
    chromaWeight: 0.55,
    feather: 1,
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

  const mats = {
    frame: new THREE.MeshStandardMaterial({ color: 0x2b302e, metalness: 0.72, roughness: 0.36 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.68 }),
    yoke: new THREE.MeshPhysicalMaterial({ color: 0x121416, roughness: 0.45, clearcoat: 0.3 }),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x17191b, roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    collar: new THREE.MeshStandardMaterial({ color: 0x8c6a2a, metalness: 0.9, roughness: 0.35 }),
    eva: new THREE.MeshStandardMaterial({ map: getSharedEvaTexture(), roughness: 0.92 }),
    bag: new THREE.MeshStandardMaterial({
      map: bagMap,
      color: 0xe8dfd0,
      transparent: true,
      opacity: 0.86,
      alphaTest: 0.12,
      alphaToCoverage: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0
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

  function setLength(L) {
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
    head,
    hoopGroup,
    bag,
    length: 2,
    scale: 1,
    centre,
    maxReach: baseMaxReach,

    /* Dynamically resize the hoop & bag to fit a fish of `lengthM` metres (s in [0.90..1.68],
       up to ~1.0 m hoop span — giants >= 16 kg use heavy gaff / bronze harpoon). */
    fitTo(lengthM = 0.45, opts = null) {
      const nLen = Number(lengthM);
      const rawL = Number.isFinite(nLen) && nLen > 0 ? Math.max(0.15, nLen) : 0.45;
      const nBodyD = opts && typeof opts === 'object' ? Number(opts.bodyDepth) : 0;
      const bodyD = Number.isFinite(nBodyD) && nBodyD > 0 ? nBodyD : 0;
      const effL = Math.max(rawL, bodyD * 2.65);
      const s = clamp(effL / 0.50, 0.90, 1.68);
      curScale = s;
      net.scale = s;
      curHoopW = baseHoopW * s;
      curHoopL = baseHoopL * s;
      // Roomy but proportional cradle depth (scales gently by s^0.80 so large hoops never drag on the bank)
      const depthScale = Math.pow(s, 0.80) * 1.08;
      curDepth = baseDepth * depthScale;
      // Tube gauge thickens modestly (sqrt) on heavy specimen hoops without looking bloated
      const sTube = Math.pow(s, 0.48);
      hoopGroup.scale.set(s, sTube, s);
      for (let i = 0; i < N; i++) {
        rim[i].set(rimBase[i].x * s, 0, NOSE_Z + rimBase[i].z * s);
      }
      centre.set(0, 0, NOSE_Z - curHoopL / 2);
      // Extend reach moderately so a large hoop clears banks and boat gunwales cleanly
      net.maxReach = baseMaxReach + Math.max(0, s - 1) * 0.85;
      // Scale mesh UV repeat proportionally so single mesh cell stays ~2.0–2.4 cm physically
      bagMap.repeat.set(BASE_REP_U * s, BASE_REP_V * depthScale);
      setLength(net.length);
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

      // Full anatomical spine stations in fish unit space (from jaw tip s=-0.03 to caudal lobe tip s=1.10)
      const pJawTip = fishArcUnit(-0.03, kap, T[20]);
      const pSnout = fishArcUnit(0.04, kap, T[12]);
      const pQ1 = fishArcUnit(0.26, kap, T[21]);
      const pMid = fishArcUnit(0.50, kap, T[13]);
      const pQ3 = fishArcUnit(0.78, kap, T[22]);
      const pTail = fishArcUnit(0.96, kap, T[14]);
      const pTailTip = fishArcUnit(1.10, kap, T[23]);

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
      const girthR = Math.max(L * 0.165, depthHint * 0.52, 0.042);

      // Analytical hang direction & unloaded bag pocket (matches net.update exactly, immune to sag feedback)
      head.updateMatrixWorld(true);
      Q.copy(head.getWorldQuaternion(Q)).invert();
      const gDir = T[6].set(0, -1, 0).applyQuaternion(Q);
      const backDir = T[7].set(0, 0.35, 1).normalize();
      const hangDir = T[8].copy(gDir).multiplyScalar(1 - wet * 0.55).addScaledVector(backDir, wet * 0.55).normalize();
      const effDep = curDepth * (1 - wet * 0.3);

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

      const topLim = -0.075 * curScale - girthR * 0.62;
      const highestY = Math.max(jawHead.y, midHead.y, tailHead.y);
      if (highestY > topLim && botLocal.y < -0.12) {
        localPos.y -= (highestY - topLim);
      }

      // World-space pose & 5-station curved spine capsule for net.update({ load })
      head.updateMatrixWorld(true);
      head.getWorldQuaternion(Q2);
      const worldPos = outObj.pos || (outObj.pos = new THREE.Vector3());
      head.localToWorld(worldPos.copy(localPos));
      const worldQuat = outObj.quat || (outObj.quat = new THREE.Quaternion());
      worldQuat.multiplyQuaternions(Q2, localQuat);

      const load = outObj.load || (outObj.load = {
        head: new THREE.Vector3(), mid: new THREE.Vector3(), tail: new THREE.Vector3(), r: girthR
      });
      if (!load.mid) load.mid = new THREE.Vector3();
      if (!load.arc || load.arc.length !== 5) {
        load.arc = Array.from({ length: 5 }, () => new THREE.Vector3());
      }
      load.head.copy(pSnout).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      load.mid.copy(pMid).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      load.tail.copy(pTail).multiplyScalar(L).applyQuaternion(localQuat).add(localPos);
      const arcLocal = [pJawTip, pQ1, pMid, pQ3, pTailTip];
      for (let k = 0; k < 5; k++) {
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
       `gripW` (the hand ~18 cm from the butt) */
    pose(gripW, hoopWp) {
      if (!isFiniteVec3(gripW) || !isFiniteVec3(hoopWp)) return;
      const p = T[0].copy(hoopWp);
      for (let it = 0; it < 3; it++) {
        const z = T[1].subVectors(gripW, p);
        if (z.lengthSq() < 1e-6) z.set(0, 0, 1);
        else z.normalize();
        let x = T[2].crossVectors(UP, z);
        if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
        x.normalize();
        const y = T[3].crossVectors(z, x);
        M.makeBasis(x, y, z); root.quaternion.setFromRotationMatrix(M);
        root.position.copy(p); root.updateMatrixWorld(true);
        const c = head.localToWorld(T[4].copy(centre));
        if (isFiniteVec3(c)) p.add(T[5].subVectors(hoopWp, c));
      }
      if (!isFiniteVec3(p)) p.copy(hoopWp);
      root.position.copy(p); root.updateMatrixWorld(true);
      const span = gripW.distanceTo(p);
      setLength((Number.isFinite(span) ? span : 1.5) + 0.18);
    },

    /* wet: 0 in air .. 1 under water; load: { head, [mid], tail, [arc], r } in world space or null */
    update(dt, t, { wet = 0, load = null, sway = 1 } = {}) {
      const wetSafe = Number.isFinite(wet) ? clamp(wet, 0, 1) : 0;
      const swaySafe = Number.isFinite(sway) ? sway : 0;
      const tSafe = Number.isFinite(t) ? t : 0;
      head.updateMatrixWorld(true);
      Q.copy(head.getWorldQuaternion(Q)).invert();
      const g = T[6].set(0, -1, 0).applyQuaternion(Q);
      const back = T[7].set(0, 0.35, 1).normalize();
      const dir = T[8].copy(g).multiplyScalar(1 - wetSafe * 0.55).addScaledVector(back, wetSafe * 0.55);
      if (!isFiniteVec3(dir) || dir.lengthSq() < 1e-6) dir.set(0, -1, 0);
      else dir.normalize();

      let la = null, lm = null, lb = null, lArc = null, lr = 0, sag = 1, lmid = null;
      if (load && isFiniteVec3(load.head) && isFiniteVec3(load.tail)) {
        la = head.worldToLocal(T[9].copy(load.head));
        lb = head.worldToLocal(T[10].copy(load.tail));
        lr = Number.isFinite(load.r) && load.r > 0 ? load.r : 0.05;
        if (isFiniteVec3(la) && isFiniteVec3(lb)) {
          const validArc = Array.isArray(load.arc) && load.arc.length === 5 && load.arc.every(isFiniteVec3);
          if (validArc) {
            lArc = [
              head.worldToLocal(T[27].copy(load.arc[0])),
              head.worldToLocal(T[28].copy(load.arc[1])),
              head.worldToLocal(T[29].copy(load.arc[2])),
              head.worldToLocal(T[30].copy(load.arc[3])),
              head.worldToLocal(T[31].copy(load.arc[4]))
            ];
            if (lArc.every(isFiniteVec3)) {
              lm = lArc[2];
              lmid = T[32].copy(lArc[0]).add(lArc[4]).multiplyScalar(0.25).addScaledVector(lm, 0.5);
            } else {
              lArc = null;
              lmid = T[32].copy(la).lerp(lb, 0.5);
            }
          } else if (isFiniteVec3(load.mid)) {
            lm = head.worldToLocal(T[11].copy(load.mid));
            lmid = isFiniteVec3(lm)
              ? T[32].copy(la).add(lb).multiplyScalar(0.25).addScaledVector(lm, 0.5)
              : T[32].copy(la).lerp(lb, 0.5);
          } else {
            lmid = T[32].copy(la).lerp(lb, 0.5);
          }
          sag = 1 + Math.min(0.32, (lr / Math.max(0.5, curScale)) * 2.2) * (1 - wetSafe * 0.48);
        } else {
          la = null; lb = null; lm = null; lArc = null; lmid = null;
        }
      }

      const dep = curDepth * (1 - wetSafe * 0.3) * sag;
      const pocketSigma2 = Math.max(1e-4, 0.030 * curScale * curScale);
      const skinMargin = 0.018 * Math.min(1.5, Math.max(0.9, curScale));
      const pushed = T[33];
      const arcSegS = [-0.03, 0.26, 0.50, 0.78, 1.10];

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
            down = down0 * (1 + 0.26 * Math.exp(-d2 / pocketSigma2) * v);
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
            if (lArc) {
              for (let segIdx = 0; segIdx < 4; segIdx++) {
                const A = lArc[segIdx], B = lArc[segIdx + 1];
                if (pushOutSegment(x, y, z, A.x, A.y, A.z, B.x, B.y, B.z, lr, arcSegS[segIdx], arcSegS[segIdx + 1], skinMargin, pushed)) {
                  x = pushed.x; y = pushed.y; z = pushed.z;
                }
              }
            } else if (lm) {
              if (pushOutSegment(x, y, z, la.x, la.y, la.z, lm.x, lm.y, lm.z, lr, 0.02, 0.50, skinMargin, pushed)) {
                x = pushed.x; y = pushed.y; z = pushed.z;
              }
              if (pushOutSegment(x, y, z, lm.x, lm.y, lm.z, lb.x, lb.y, lb.z, lr, 0.50, 1.04, skinMargin, pushed)) {
                x = pushed.x; y = pushed.y; z = pushed.z;
              }
            } else if (pushOutSegment(x, y, z, la.x, la.y, la.z, lb.x, lb.y, lb.z, lr, 0.02, 1.02, skinMargin, pushed)) {
              x = pushed.x; y = pushed.y; z = pushed.z;
            }
            // Keep stretched mesh rings cleanly below the aluminum hoop tube plane when hanging down
            if (dir.y < -0.3 && y > rp.y - 0.008 * v) y = rp.y - 0.008 * v;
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
      bagGeo.attributes.position.needsUpdate = true;
      bagGeo.computeVertexNormals();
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
    /* the hoop's long axis (yoke → front) in world space */
    axis(out = new THREE.Vector3()) { return out.set(0, 0, -1).transformDirection(head.matrixWorld); }
  };

  setLength(2);
  net.update(0, 0);
  return net;
}
