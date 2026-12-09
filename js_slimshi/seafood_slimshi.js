/* Shellfish and squid: a prawn, a blue crab, a squid and a scallop. Same contract as buildFish:
   local +z is the front (the way the animal is pulled in and the way it usually travels), the
   body is about 1 long, and animate(t, { speed, struggle, bend, ... }) moves it. These are not
   fish: each is a small rig of jointed parts posed on the CPU (a few dozen transforms a frame). */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, seeded } from './core_slimshi.js';
import { applyOptionalCustomStem, customNormalTex, customTexRecord, OPTIONAL_CUSTOM_STEMS } from './customtex_slimshi.js';

// h: half height (for the hook holder), w: half width; the colours are for anything that tints by look
export const SEAFOOD_LOOKS = {
  shrimp:  { kind: 'shrimp', h: 0.08, w: 0.07, back: '#9c9a8c', flank: '#c4bfae', belly: '#ddd6c6', fin: '#6f86a8' },
  crab:    { kind: 'crab', h: 0.12, w: 0.5, back: '#5d6a4a', flank: '#4a76b4', belly: '#ece6d8', fin: '#3e6fb5' },
  squid:   { kind: 'squid', h: 0.06, w: 0.07, back: '#c98f80', flank: '#e6cfc4', belly: '#f2e6de', fin: '#dcb3a6' },
  scallop: { kind: 'scallop', h: 0.12, w: 0.5, back: '#a8542e', flank: '#d08a58', belly: '#f2ebe0', fin: '#e0a070' }
};

const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smooth01_sf = sm;
const TAU = Math.PI * 2;

/* A closed surface from a function of (u along, v around), with uv = (u, v). */
function sheet(f, nu, nv, closeV = true) {
  const pos = [], uv = [], idx = [];
  const cols = closeV ? nv + 1 : nv + 1;
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const p = f(u, v);
      pos.push(p[0], p[1], p[2]); uv.push(u, v);
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * cols + j, b = a + cols;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* If the winding leaves the surface facing the wrong way, reverse it. */
function flipTo(g, want) {
  g.computeVertexNormals();
  const n = g.attributes.normal, p = g.attributes.position;
  let k = 0, best = -1;
  for (let i = 0; i < p.count; i++) { const d = n.getY(i); if (d > best) { best = d; k = i; } }
  if (Math.abs(n.getY(k)) > 0.3 && n.getY(k) * want.y < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    g.index.needsUpdate = true; g.computeVertexNormals();
  }
  return g;
}

/* A tube swept along a curve through pts with a radius at each point: a limb with a real knee or
   a curl in it, built in one piece. */
function taperedTube(pts, radii, seg = 26, radial = 7) {
  const cv = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
  const frames = cv.computeFrenetFrames(seg, false);
  const pos = [], uv = [], idx = [];
  const rAt = (t) => {
    const f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f));
    return lerp(radii[i], radii[i + 1], f - i);
  };
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const P = cv.getPointAt(t), N = frames.normals[i], B = frames.binormals[i];
    // round the far end (a fingertip, not a cut pipe) and taper the base into the joint
    const cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.9) / 0.1, 2)));
    const r = rAt(t) * (i === seg ? 0.02 : cap);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      pos.push(P.x + (Math.cos(a) * N.x + Math.sin(a) * B.x) * r, P.y + (Math.cos(a) * N.y + Math.sin(a) * B.y) * r, P.z + (Math.cos(a) * N.z + Math.sin(a) * B.z) * r);
      uv.push(t, j / radial);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* A tapered rod from a to b (radii ra, rb), with rounded ends; along +x in local space. */
function rod(len, ra, rb, seg = 7, bulge = 0) {
  return sheet((u, v) => {
    const a = v * TAU;
    // rounded caps: the radius closes over the first and last few per cent
    const cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(u - 0.5) * 2 - 0.84) / 0.16, 2)));
    const r = lerp(ra, rb, u) * (1 + bulge * Math.sin(Math.PI * u)) * cap;
    return [u * len, Math.cos(a) * r, Math.sin(a) * r];
  }, 6, seg);
}

function canvasTex(W, H, paint, srgb = true) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  paint(g, W, H);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const texCache = new Map();
const cached = (k, f) => {
  if (!texCache.has(k)) {
    const t = f();
    if (t && t.userData) t.userData.shared = true;
    texCache.set(k, t);
  }
  return texCache.get(k);
};
export function getSeafoodTextures() { return [...texCache.values()]; }

// speckles and pores: a cheap bump map shared by every shell
function grainTex(seed, dens = 1) {
  return cached(`grain${seed}-${dens}`, () => canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    const r = seeded(seed);
    for (let i = 0; i < 2400 * dens; i++) {
      const v = (r() * 120) | 0;
      g.fillStyle = `rgba(${v + 60},${v + 60},${v + 60},0.5)`;
      g.beginPath(); g.arc(r() * W, r() * H, 0.6 + r() * 1.8, 0, TAU); g.fill();
    }
  }, false));
}

const SHELLFISH_CARAPACE_NORMAL_STEM = 'shellfish_ribbed_carapace_normal_map';

const shellMat = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.22, sheen: 0.2, sheenRoughness: 0.5, ...o });

function applyShellfishCarapaceNormal(mat, repeat = [1, 1], scale = 0.22, clampEdge = false) {
  mat.normalMap = customNormalTex(SHELLFISH_CARAPACE_NORMAL_STEM, { repeat, clampEdge });
  mat.normalScale = new THREE.Vector2(scale, scale);
  return mat;
}

export function lobsterShellTex({ srgb = true, clampEdge = false } = {}) {
  return customTexRecord('skin_lobster_crimson_mottled_shell_slimshi.jpg', { srgb, clampEdge }).tex;
}

/* Fuse zero-mean, non-darkening micro-detail from an optional custom skin onto a procedural shell canvas. */
function fuseSeafoodSkin(texObj, stem, strength = 0.28) {
  if (!texObj || !stem || !OPTIONAL_CUSTOM_STEMS.has(stem) || texObj.userData.customFused) return;
  const rec = customTexRecord(`${stem}_slimshi.jpg`, { srgb: true });
  const apply = (baseTex) => {
    if (texObj.userData.customFused || !baseTex || !baseTex.image || !texObj.image) return;
    texObj.userData.customFused = true;
    const dstC = texObj.image;
    const W = dstC.width, H = dstC.height;
    const g = dstC.getContext('2d', { willReadFrequently: true });
    const sc = document.createElement('canvas'); sc.width = W; sc.height = H;
    const sg = sc.getContext('2d', { willReadFrequently: true });
    sg.drawImage(baseTex.image, 0, 0, W, H);
    const sData = sg.getImageData(0, 0, W, H).data;
    const dImg = g.getImageData(0, 0, W, H), dd = dImg.data;
    let sum = 0;
    const tot = W * H;
    for (let i = 0; i < tot * 4; i += 4) sum += 0.299 * sData[i] + 0.587 * sData[i + 1] + 0.114 * sData[i + 2];
    const mean = sum / tot;
    for (let i = 0; i < tot * 4; i += 4) {
      const sr = sData[i], sg2 = sData[i + 1], sb = sData[i + 2];
      const sLum = 0.299 * sr + 0.587 * sg2 + 0.114 * sb;
      const raw = sLum - mean;
      const dLum = clamp(raw >= 0 ? raw * strength : raw * (strength * 0.68), -15, 24);
      const cScale = strength * 0.55;
      dd[i] = clamp(dd[i] + dLum + (sr - sLum) * cScale, 0, 255);
      dd[i + 1] = clamp(dd[i + 1] + dLum + (sg2 - sLum) * cScale, 0, 255);
      dd[i + 2] = clamp(dd[i + 2] + dLum + (sb - sLum) * cScale, 0, 255);
    }
    g.putImageData(dImg, 0, 0);
    texObj.needsUpdate = true;
  };
  if (rec.loaded) apply(rec.tex);
  else if (!rec.failed) rec.clones.push(apply);
}

/* Merge the static meshes under each joint into one mesh per material, so a shellfish costs a
   few dozen draw calls rather than hundreds. Meshes that animate on their own (vertex-animated
   antennae and fins, eyes that turn, a mantle that pulses) are flagged keep and left alone. */
function mergeStatic(root) {
  const visit = (node) => {
    for (const c of [...node.children]) if (!c.isMesh) visit(c);
    const buckets = new Map();
    for (const c of [...node.children]) {
      if (!c.isMesh || c.userData.keep) continue;
      c.updateMatrix();
      const g = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone());
      g.applyMatrix4(c.matrix);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const k = c.material.uuid;
      if (!buckets.has(k)) buckets.set(k, { m: c.material, gs: [] });
      buckets.get(k).gs.push(g);
      node.remove(c);
    }
    for (const { m, gs } of buckets.values()) {
      const mesh = new THREE.Mesh(gs.length === 1 ? gs[0] : mergeGeometries(gs, false), m);
      mesh.castShadow = true;
      node.add(mesh);
    }
  };
  visit(root);
}

/* the stand-in for the fish's shader uniforms: other code sets these to stop a fish moving */
function fakeUniforms() {
  const u = {};
  for (const k of ['uPhase', 'uAmp', 'uBend', 'uCurl', 'uLift']) u[k] = { value: 0 };
  return u;
}

/* One shared driver: holds the last time so the motion can integrate (phases, tail flips). */
function clock() {
  return { t: null, dt(t) { const d = this.t === null ? 0 : clamp(t - this.t, 0, 0.1); this.t = t; return d; } };
}

/* An event that fires now and then: returns the time since the latest one (or -1), so a motion
   can play out over it. p is the chance per window of length win. */
function every(t, win, p, seed) {
  const n = Math.floor(t / win);
  for (const m of [n, n - 1]) {
    const h = Math.sin((m + seed) * 91.7 + seed * 13.1) * 43758.5453;
    const hh = h - Math.floor(h);
    if (hh > p) continue;
    const h2 = Math.sin((m + seed) * 37.3) * 9157.31; const t0 = m * win + (h2 - Math.floor(h2)) * win * 0.6;
    if (t >= t0 && t - t0 < win) return t - t0;
  }
  return -1;
}


/* ================= PRAWN =================
   Curved abdomen of overlapping tergites, a carapace with rostrum, stalked eyes, long antennae,
   claws, five pairs of walking legs, swimmerets under the tail, a fan of uropods and a telson.
   +z forward (head), +y up, body length 1. */
function buildShrimp(detail) {
  const hi = detail > 0.5;
  const group = new THREE.Group();
  const U = fakeUniforms();
  const C = { shell: '#e3c9b9', deep: '#c48f7c', stripe: '#ef9d76', spot: '#694942', leg: '#f1e6d9', claw: '#ceb7a4', eye: '#120d0a', ant: '#efc3ab' };
  const cellTex = cached('shrimpShell', () => canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = C.shell; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(255,248,238,0.30)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)');
    gr.addColorStop(0.72, 'rgba(210,130,92,0.12)'); gr.addColorStop(1, 'rgba(86,50,38,0.22)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const r = seeded(11);
    // a translucent prawn shows its segments and a scatter of dark chromatophores
    for (let i = 0; i < 420; i++) {
      const x = r() * W, y = r() * H * 0.85, s2 = 1.5 + r() * 4;
      g.fillStyle = `rgba(${70 + r() * 30},${50 + r() * 20},${40 + r() * 16},${0.12 + r() * 0.22})`;
      g.beginPath(); g.ellipse(x, y, s2 * 1.3, s2, r() * 3, 0, TAU); g.fill();
    }
    for (let i = 0; i < 60; i++) {
      const x = r() * W, y = H * 0.1 + r() * H * 0.35;
      g.fillStyle = `rgba(60,52,46,0.55)`;
      g.beginPath(); g.arc(x, y, 0.8 + r() * 1.4, 0, TAU); g.fill();
    }
    // segment seams
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.2) * W / 8;
      g.strokeStyle = 'rgba(80,60,45,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, H * 0.25); g.quadraticCurveTo(x + 10, H * 0.5, x, H * 0.85); g.stroke();
      g.strokeStyle = 'rgba(255,245,230,0.3)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x + 5, H * 0.25); g.quadraticCurveTo(x + 15, H * 0.5, x + 5, H * 0.85); g.stroke();
    }
    // warm amber-coral intersegmental banding across the translucent somites
    for (let i = 0; i < 6; i++) {
      const x = (i + 1.25) * W / 8;
      const band = g.createLinearGradient(x - 20, 0, x + 22, 0);
      band.addColorStop(0, 'rgba(0,0,0,0)');
      band.addColorStop(0.5, 'rgba(238,146,108,0.28)');
      band.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = band;
      g.fillRect(x - 22, H * 0.18, 44, H * 0.62);
    }
  }));
  fuseSeafoodSkin(cellTex, 'skin_prawn_translucent_amber', 0.28);
  const shell = shellMat({
    map: cellTex, bumpMap: grainTex(3, 0.6), bumpScale: 0.02, roughness: 0.28, clearcoat: 1.0,
    clearcoatRoughness: 0.10, iridescence: 0.22, iridescenceThicknessRange: [200, 500],
    transparent: true, opacity: 0.94, transmission: 0.22, thickness: 0.012, attenuationDistance: 0.32,
    attenuationColor: new THREE.Color('#ffc6a8')
  });
  applyShellfishCarapaceNormal(shell, [2.2, 1.2], 0.18);
  applyOptionalCustomStem(shell, 'bumpMap', 'skin_prawn_translucent_amber', {
    repeat: [1, 1],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.018; }
  });
  const plain = shellMat({ color: new THREE.Color(C.shell), roughness: 0.4, clearcoat: 0.85, clearcoatRoughness: 0.15 });
  const legMat = shellMat({ color: new THREE.Color(C.leg), roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const clawMat = shellMat({ color: new THREE.Color(C.claw), roughness: 0.3, clearcoat: 0.95, clearcoatRoughness: 0.1 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x0b0906, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 });
  const antMat = shellMat({ color: new THREE.Color(C.ant), transparent: true, opacity: 0.9, roughness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide });
  const memMat = shellMat({ color: new THREE.Color(C.shell), transparent: true, opacity: 0.68, roughness: 0.36, side: THREE.DoubleSide, clearcoat: 0.5, transmission: 0.18, thickness: 0.008 });

  // the cephalothorax: a tube that swells at the back and runs to a short, toothed rostrum
  const carapace = sheet((u, v) => {
    const a = v * TAU;
    const z = lerp(-0.02, 0.44, u);
    const r = (0.085 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.95)), 0.35) + 0.004) * (1 - 0.55 * sm(0.76, 1, u));
    const side = 1 + 0.15 * (1 - u) * Math.cos(a);
    const yy = Math.cos(a) * r * 0.86 + 0.006 * sm(0.7, 1, u);
    const x = Math.sin(a) * r * side;
    return [x, yy, z - Math.pow(Math.abs(x) / 0.11, 2) * 0.02 * (1 - u)];
  }, hi ? 20 : 10, hi ? 20 : 12);
  const cg = new THREE.Mesh(carapace, shell);
  cg.castShadow = true; group.add(cg);
  // the rostrum: a flattened blade with teeth along the top
  const rostrum = new THREE.Group(); rostrum.position.set(0, 0.024, 0.43); rostrum.rotation.x = 0.20; group.add(rostrum);
  const ros = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.2, 6), plain);
  ros.rotation.x = Math.PI / 2 - 0.14; ros.position.z = 0.1; ros.scale.set(0.92, 1, 0.30); rostrum.add(ros);
  for (let k = 0; k < 6; k++) {
    const tth = new THREE.Mesh(new THREE.ConeGeometry(0.0032, 0.011, 4), plain);
    tth.position.set(0, 0.005 - k * 0.0006, 0.02 + k * 0.028); rostrum.add(tth);
    if (k < 4) { const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.0026, 0.008, 4), plain); t2.position.set(0, -0.004 - k * 0.0005, 0.034 + k * 0.028); rostrum.add(t2); }
  }
  // eyes on stalks
  const eyes = [];
  for (const side of [-1, 1]) {
    const st = new THREE.Mesh(rod(0.05, 0.008, 0.007, 5), plain);
    st.position.set(side * 0.045, 0.03, 0.4); st.rotation.set(-0.3, side * 0.55, 0); group.add(st);
    const eb = new THREE.Mesh(new THREE.SphereGeometry(0.023, 12, 10), eyeMat);
    eb.position.set(side * 0.062, 0.048, 0.425); group.add(eb); eb.userData.keep = true;
    eyes.push(eb);
    // a pale cornea ring over the dark eye
    const cr = new THREE.Mesh(new THREE.TorusGeometry(0.0205, 0.004, 5, 12), memMat);
    cr.position.copy(eb.position); cr.lookAt(eb.position.clone().add(new THREE.Vector3(side * 0.6, 0.35, 0.7))); group.add(cr);
  }
  /* Antennae: the long pair springs out to the sides and sweeps back like a whip, the short pair
     folds ahead under it. Each is one tube; its vertices carry a height along the horn so it can
     sway (and trail when the prawn runs) without being rebuilt. */
  const antennae = [];
  for (const side of [-1, 1]) {
    const mk = (pts, rad, segs2, tp) => {
      const cv = new THREE.CatmullRomCurve3(pts);
      const g2 = new THREE.TubeGeometry(cv, segs2, rad, 4, false);
      const nv = (segs2 + 1) * 5;
      const uu = new Float32Array(g2.attributes.position.count);
      for (let k = 0; k < g2.attributes.position.count; k++) uu[k] = Math.min(1, Math.floor(k / 5) / segs2);
      g2.setAttribute('aU', new THREE.BufferAttribute(uu, 1));
      const m2 = new THREE.Mesh(g2, antMat); m2.castShadow = true; m2.userData.keep = true;
      const base = g2.attributes.position.array.slice();
      group.add(m2);
      antennae.push({ mesh: m2, base, side, tp });
      void nv;
      return m2;
    };
    // the long pair loops forward and out, then sweeps back over the flanks like a whip
    // from the base by the eye it swings out, rises a little, then sweeps back over the flank
    const pts = [];
    for (let k = 0; k <= 16; k++) {
      const u = k / 16;
      const out = Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5);
      pts.push(new THREE.Vector3(
        side * (0.035 + 0.2 * out * (1 - 0.3 * u) + 0.06 * u),
        0.03 + 0.05 * Math.sin(u * Math.PI) - 0.02 * u,
        0.44 - 0.05 * out - 0.5 * u * u));
    }
    mk(pts, 0.0026, 32, 1);
    const spts = [];
    for (let k = 0; k <= 7; k++) {
      const u = k / 7;
      spts.push(new THREE.Vector3(side * (0.03 + u * 0.12 + u * u * 0.03), 0.012 - u * u * 0.03, 0.43 + u * 0.2 - u * u * 0.08));
    }
    mk(spts, 0.0026, 10, 0.5);
  }
  // claws and walking legs under the carapace
  const legs = [];
  const segTo = (a0, a1, r0, r1, mat) => {
    const v = new THREE.Vector3().subVectors(a1, a0), L = v.length();
    const m = new THREE.Mesh(rod(L, r0, r1, 6), mat);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), v.normalize());
    m.position.copy(a0).addScaledVector(v, L * 0.5);
    return m;
  };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const legSpec = [
    // [z, len, claw]
    [0.40, 0.085, 1], [0.36, 0.11, 0], [0.31, 0.12, 0], [0.25, 0.125, 0], [0.19, 0.115, 0]
  ];
  for (const side of [-1, 1]) legSpec.forEach(([z, len, cl], i) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.028, -0.035, z);
    // a short thin limb: out and down to a knee, then forward and in, so the legs gather under
    // the body like a prawn's rather than bristling out to the sides
    const kneeP = V3(side * len * 0.22, -len * 0.24, 0.008);
    const footP = V3(side * len * 0.26, -len * 0.4, len * 0.75);
    hip.add(segTo(V3(0, 0, 0), kneeP, 0.0042, 0.0032, legMat));
    const knee = new THREE.Group(); knee.position.copy(kneeP);
    knee.add(segTo(V3(0, 0, 0), footP.clone().sub(kneeP), 0.0032, 0.0016, legMat));
    hip.add(knee);
    if (cl) {
      // the chela: a small palm and two fingers, held forward
      const palmP = footP.clone().add(V3(0, -0.005, 0.012));
      const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), clawMat);
      hand.scale.set(0.009, 0.007, 0.016); hand.position.copy(palmP); knee.add(hand);
      for (const sgn of [-1, 1]) {
        const fing = new THREE.Mesh(new THREE.ConeGeometry(0.0032, 0.03, 4), clawMat);
        fing.position.copy(palmP).add(V3(sgn * 0.003, 0, 0.02));
        fing.rotation.set(Math.PI / 2, 0, sgn * 0.16); knee.add(fing);
      }
    }
    group.add(hip);
    legs.push({ hip, knee, side, i, z, phase: i * 0.7 + (side > 0 ? 0 : Math.PI) });
  });
  // abdomen: six segments, each a rounded ring; the chain bends
  const segs = [];
  let parent = new THREE.Group();
  parent.position.set(0, 0, -0.02);
  group.add(parent);
  for (let k = 0; k < 6; k++) {
    const g2 = new THREE.Group();
    g2.position.set(0, 0, k === 0 ? 0 : -0.085);
    const len = k === 0 ? 0.10 : 0.092;
    const r0 = 0.082 - k * 0.007, r1 = 0.082 - (k + 1) * 0.007;
    const seg = sheet((u, v) => {
      const a = v * TAU;
      const r = lerp(r0, r1, u) * (0.94 + 0.06 * Math.sin(Math.PI * u));
      // the tergite: the shell is high and rounded on top, and the pleura hang down the sides
      const yy = Math.cos(a);
      const yv = yy * r * (yy > 0 ? 0.95 : 1.15);
      const x = Math.sin(a) * r * 1.02;
      const z = lerp(0.016, -len, u);
      return [x, yv, z];
    }, hi ? 8 : 4, hi ? 20 : 12);
    const sm2 = new THREE.Mesh(seg, shell);
    sm2.castShadow = true; g2.add(sm2);
    parent.add(g2);
    parent = g2;
    segs.push(g2);
  }
  // the sixth segment carries the tail fan: telson + two pairs of uropods
  const tail = new THREE.Group(); tail.position.set(0, 0, -0.09); parent.add(tail);
  const telson = new THREE.Mesh(sheet((u, v) => {
    const a = v * TAU;
    const w2 = 0.03 * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.004;
    return [Math.sin(a) * w2 * 0.6, Math.cos(a) * w2 * 0.35, -u * 0.15];
  }, 8, 8), plain);
  telson.castShadow = true; tail.add(telson);
  const uropods = [];
  for (const side of [-1, 1]) for (const [ang, len2] of [[0.42, 0.19], [0.95, 0.21]]) {
    const ur = new THREE.Mesh(sheet((u, v) => {
      const a = v * TAU;
      const w2 = 0.045 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.002;
      return [Math.sin(a) * w2 * 0.3, Math.cos(a) * w2 * 0.1, -u * len2];
    }, 8, 8), memMat);
    ur.position.set(side * 0.012, -0.004, 0.0); ur.rotation.y = side * ang; ur.rotation.x = 0.06;
    tail.add(ur);
    uropods.push({ mesh: ur, side, baseY: side * ang, baseX: 0.06 });
    // a dark rim on each uropod
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.002, 4, 10), plain);
    rim.rotation.x = Math.PI / 2; rim.position.set(0, 0, -len2 * 0.7); rim.scale.set(0.5, 1, 1);
    ur.add(rim);
  }
  // pleopods (swimmerets) under the abdomen, one pair per segment
  const pleo = [];
  for (let k = 1; k < 6; k++) {
    for (const side of [-1, 1]) {
      const pl = new THREE.Mesh(rod(0.055, 0.006, 0.003, 4), legMat);
      pl.position.set(side * 0.025, -0.06, -0.045);
      pl.rotation.set(1.15, 0, side * 0.5);
      segs[k].add(pl);
      pl.userData.keep = true;
      pleo.push({ mesh: pl, side, k, base: pl.rotation.clone() });
    }
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  mergeStatic(group);
  const clk = clock();
  let thrash = 0;
  return {
    group, U, look: SEAFOOD_LOOKS.shrimp, headZ: 0.42,
    mouthLocal: new THREE.Vector3(0, -0.01, 0.4),
    animate(t, o = {}) {
      const speed = o.speed ?? 0.5, st = clamp(o.struggle ?? 0, 0, 1.5);
      const dt = clk.dt(t);
      const run = sm(0.3, 1.6, speed);
      const hover = 1 - sm(0.05, 0.4, speed);
      // the tail-flick: a backwards escape, played over 0.5 s
      const fl = every(t, 3.2, 0.35 + 0.4 * clamp(st, 0, 1), 1.7);
      const kick = fl >= 0 ? Math.sin(Math.PI * clamp(fl / 0.5, 0, 1)) : 0;
      const thrashT = smooth01_sf(0.25, 1.1, st) * (0.55 + 0.45 * Math.sin(t * 15.5));
      thrash += (thrashT - thrash) * (dt > 0 ? 1 - Math.exp(-dt * 12) : 1);
      // the abdomen curls in a travelling wave when it swims (tail beating), and flat when it
      // hangs; each tergite joint is soft-limited so a tail-flick cups cleanly beneath the thorax
      // (~145 deg max total arc) without spiraling into the carapace or walking legs
      const amp = 0.045 + 0.14 * run + 0.07 * st;
      segs.forEach((g2, k) => {
        const base = -0.028 - 0.014 * k;
        const ph = t * (1.2 + speed * 3.0) * TAU - k * 0.85;
        const rawX = base + Math.sin(ph) * amp * (0.28 + k * 0.10) - kick * 0.38 * (0.62 + k * 0.08) - thrash * 0.14;
        g2.rotation.x = rawX < 0 ? -0.44 * Math.tanh(-rawX / 0.44) : 0.06 * Math.tanh(rawX / 0.06);
        g2.rotation.y = Math.sin(t * 0.7 + k) * 0.018;
      });
      tail.rotation.x = clamp(kick * 0.34 + Math.sin(t * 0.9) * 0.02, -0.1, 0.42);
      uropods.forEach(({ mesh, side, baseY, baseX }) => {
        mesh.rotation.y = side * (Math.abs(baseY) * (1 - 0.32 * kick) + 0.05 * Math.sin(t * 1.3));
        mesh.rotation.x = baseX + kick * 0.12;
      });
      group.rotation.z = Math.sin(t * 1.3) * (0.03 + 0.045 * run) + Math.sin(t * 0.4) * 0.02;
      group.rotation.x = -0.04 + Math.sin(t * 0.8) * 0.02 + kick * 0.08;
      // swimmerets ripple back-to-front; bounded so left and right pairs never cross the midline
      pleo.forEach(({ mesh, side, k }) => {
        const ph = t * (2.2 + 3.8 * run) * TAU - k * 0.75 + (side > 0 ? 0 : 0.4);
        const a = clamp((0.12 * (0.4 + hover) + 0.08 * st) * Math.sin(ph) + kick * 0.18, -0.24, 0.32);
        mesh.rotation.z = side * (0.68 - a);
        mesh.rotation.x = 0.62 + Math.sin(ph + 1) * 0.08;
      });
      // walking legs paddle in non-overlapping radial sectors when hovering, streamline back-and-down when running
      legs.forEach(({ hip, knee, side, i }) => {
        const ph = t * (1.4 + 2.6 * run) * TAU + i * 0.55 + (side > 0 ? 0 : Math.PI);
        const tuck = 0.24 * run;
        hip.rotation.x = Math.sin(ph) * (0.075 + 0.095 * hover) + tuck;
        hip.rotation.y = -side * (0.04 + i * 0.038);
        knee.rotation.z = side * (0.38 + Math.sin(ph + 1.2) * 0.09 * hover - 0.14 * run);
      });
      // antennae sway all the time, sweep back when the prawn runs, and lash when it thrashes
      antennae.forEach(({ mesh, base, side, tp }, i) => {
        const p = mesh.geometry.attributes.position;
        const au = mesh.geometry.attributes.aU;
        const sway = t * (1.6 + 2 * run + 6 * thrash) + i * 2.1;
        for (let k = 0; k < p.count; k++) {
          const u = au.getX(k);
          p.setY(k, base[k * 3 + 1] + Math.sin(sway + u * 4.5) * (0.01 + 0.018 * thrash) * u * tp - (0.02 * run) * u * u);
          p.setX(k, base[k * 3] + side * Math.sin(sway * 0.7 + u * 3) * 0.006 * u * tp);
        }
        p.needsUpdate = true;
      });
      // eyes turn a little, and stay wide when spooked
      eyes.forEach((e, i) => { e.rotation.y = Math.sin(t * 0.6 + i) * 0.2; });
    },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  };
}



/* ================= BLUE CRAB =================
   A wide, flat carapace with two spines at the front and nine teeth down each anterolateral
   margin, stalked eyes, four pairs of walking legs, a paddle pair, and a pair of big claws. Each
   leg is a hip → knee → dactyl chain built along a nominal axis (+x for the legs, +z for the
   claws), so the joints are real pivots and swing about the knee. +z forward, +y up. */
function buildCrab(detail) {
  const hi = detail > 0.5;
  const group = new THREE.Group();
  const U = fakeUniforms();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const shellTex = cached('crabShell', () => canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = '#6a6b45'; g.fillRect(0, 0, W, H);
    const r = seeded(23);
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(${96 + r() * 38},${104 + r() * 28},${58 + r() * 26},${0.08 + r() * 0.12})`;
      g.beginPath(); g.ellipse(r() * W, r() * H, 6 + r() * 40, 4 + r() * 24, r() * 3, 0, TAU); g.fill();
    }
    for (let i = 0; i < 700; i++) {
      const x = r() * W, y = r() * H;
      g.fillStyle = `rgba(${34 + r() * 26},${46 + r() * 20},${26 + r() * 18},${0.12 + r() * 0.24})`;
      g.beginPath(); g.arc(x, y, 0.8 + r() * 2.2, 0, TAU); g.fill();
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(235,240,235,${0.15 + r() * 0.35})`;
      g.beginPath(); g.arc(r() * W, r() * H * 0.6, 0.6 + r() * 1.6, 0, TAU); g.fill();
    }
    // the front third carries most of the white; the back is olive
    const gr = g.createLinearGradient(0, H, 0, 0);
    gr.addColorStop(0, 'rgba(74,76,44,0.42)'); gr.addColorStop(0.55, 'rgba(74,76,44,0)'); gr.addColorStop(1, 'rgba(240,245,240,0.15)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }));
  const shell = shellMat({ map: shellTex, bumpMap: grainTex(5, 1.2), bumpScale: 0.03, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.14, sheen: 0.24, sheenColor: new THREE.Color('#d1cbaa') });
  applyShellfishCarapaceNormal(shell, [1.2, 1.2], 0.24);
  applyOptionalCustomStem(shell, 'map', 'crab_carapace_calcified_bumps', { repeat: [1, 1], srgb: true });
  applyOptionalCustomStem(shell, 'bumpMap', 'crab_carapace_calcified_bumps', {
    repeat: [1, 1],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.038; }
  });
  const legMat = shellMat({ color: new THREE.Color('#708660'), roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.16 });
  const clawMat = shellMat({ color: new THREE.Color('#6779c8'), roughness: 0.26, clearcoat: 0.92, clearcoatRoughness: 0.10 });
  const tipMat = shellMat({ color: new THREE.Color('#f1ece4'), roughness: 0.22, clearcoat: 0.96, clearcoatRoughness: 0.08 });
  const bellyMat = shellMat({ color: new THREE.Color('#efe8d8'), roughness: 0.5, clearcoat: 0.5 });
  const toothMat = shellMat({ color: new THREE.Color('#d8dcc8'), roughness: 0.30, clearcoat: 0.72, clearcoatRoughness: 0.14 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x0c0a08, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });

  /* carapace: a polar dome over an oval outline, wider than long, spines at the front, teeth
     down the sides; a flat under-plate closes it */
  const Hc = 0.135;
  const A = hi ? 128 : 60, vN = hi ? 14 : 7;
  const RIM = (a) => {
    const sa = Math.sin(a), ca = Math.cos(a);
    const rx = 0.5, rz = ca > 0 ? 0.33 : 0.35;
    let r = 1 / Math.sqrt((sa / rx) ** 2 + (ca / rz) ** 2);
    const ant = Math.max(0, ca) * Math.abs(sa) + 0.03;                 // anterolateral margin
    r *= 1 + 0.03 * Math.pow(Math.max(0, Math.min(1, ant * 1.6)), 1.2) * (0.7 + 0.3 * Math.sin(sa * 42));
    return r;
  };
  const dome = (below) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= vN; j++) for (let i = 0; i <= A; i++) {
      const a = (i / A) * TAU, v = j / vN;
      const r = RIM(a) * v;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const y = below ? -0.05 + 0.035 * (1 - v * v) : Hc * Math.sqrt(Math.max(0, 1 - Math.pow(v, 3.2))) - 0.035 - 0.02 * (1 - v);
      pos.push(x, y, z); uv.push(0.5 + x * 0.95, 0.5 - z * 0.95);
    }
    for (let j = 0; j < vN; j++) for (let i = 0; i < A; i++) {
      const a0 = j * (A + 1) + i, b0 = a0 + A + 1;
      idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return flipTo(g, below ? V3(0, -1, 0) : V3(0, 1, 0));
  };
  const capM = new THREE.Mesh(dome(false), shell); capM.receiveShadow = true; group.add(capM);
  group.add(new THREE.Mesh(dome(true), bellyMat));
  // the rim between the two shells: a thin band, so the edge is not a knife
  {
    const NR = A * 2;
    const pos = [], idx = [];
    for (let i = 0; i <= NR; i++) {
      const a = (i / NR) * TAU;
      const r = RIM(a), x = Math.sin(a) * r, z = Math.cos(a) * r;
      pos.push(x, -0.019 + 0.0, z, x * 0.995, -0.045, z * 0.995);
    }
    for (let i = 0; i < NR; i++) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, legMat));
  }
  // two pointed spines either side of the front, projecting forward and slightly up
  for (const side of [-1, 1]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 7), legMat);
    sp.position.set(side * 0.18, 0.03, 0.31); sp.rotation.set(1.5, 0, side * 0.95);
    group.add(sp);
    for (let k = 0; k < 4; k++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.014 - k * 0.0018, 0.06 - k * 0.006, 5), toothMat);
      tooth.position.set(side * (0.23 + k * 0.07), 0.018 + k * 0.003, 0.22 - k * 0.085);
      tooth.rotation.set(1.46, 0, side * (0.88 - k * 0.08));
      group.add(tooth);
    }
  }
  // eyes: a short stalk from the notch, a globular eye with a pale rim, aimed forward
  const eyes = [];
  for (const side of [-1, 1]) {
    const st = new THREE.Mesh(rod(0.055, 0.013, 0.01, 6), legMat);
    st.position.set(side * 0.1, 0.06, 0.3); st.rotation.set(-1.28, 0, side * 0.1); group.add(st);
    const eb = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 11), eyeMat);
    eb.position.set(side * 0.104, 0.11, 0.315); group.add(eb); eyes.push(eb); eb.userData.keep = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0042, 5, 14), bellyMat);
    ring.position.copy(eb.position); ring.rotation.set(-1.2, 0, side * 0.2); group.add(ring);
  }
  // a folded abdomen tucked under the rear (crab space: the blue crab's flap)
  const flap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), bellyMat);
  flap.scale.set(0.13, 0.012, 0.09); flap.position.set(0, -0.048, -0.22); group.add(flap);

  /* legs: one bent limb per leg (out and up from the hip, then down and in to the foot), built as
     a single tapered tube so the knee is a bend in the tube, turned at the hip to walk */
  const GY = -0.135;
  const legs = [];
  // the walking legs come off the anterolateral margin, which curves back and in
  const LEGS = [[0.41, 0.14], [0.43, -0.01], [0.35, -0.17]];
  for (const side of [-1, 1]) {
    LEGS.forEach(([hx, z], i) => {
      const hipX = side * hx;
      const hip = new THREE.Group();
      hip.position.set(hipX, -0.02, z);
      // the leg reaches out over the shell's rim, bends down at a raised knee and walks on a
      // flattened, pointed dactyl a little inboard of the rim
      // out and down from the rim: the merus drops, the knee is a low bend, the dactyl is the foot
      const ext = 0.13 + i * 0.008;
      const pts = [
        [0, 0.0, 0], [side * ext * 0.5, -0.055, -0.01 - 0.01 * i],
        [side * ext, -0.1, -0.02 - 0.015 * i],
        [side * (ext + 0.05), GY + 0.01, -0.04 - 0.02 * i],
        [side * (ext + 0.04), GY, -0.05 - 0.02 * i]
      ];
      const rads = [0.024, 0.022, 0.018, 0.012, 0.007];
      const fm = new THREE.Mesh(taperedTube(pts, rads, hi ? 30 : 14, hi ? 8 : 5), legMat);
      hip.add(fm);
      // the dactyl: a dark point at the foot, flattened along the body
      const dac = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 5), tipMat);
      dac.position.set(side * (ext + 0.04), GY - 0.01, -0.05 - 0.02 * i); dac.rotation.set(2.65, 0, side * 0.5);
      dac.scale.set(1, 1, 0.6);
      hip.add(dac);
      group.add(hip);
      legs.push({ hip, side, i, phase: i * 0.55, z });
    });
    // the paddle pair: a flattened last leg held back along the shell
    const hip = new THREE.Group();
    hip.position.set(side * 0.3, -0.03, -0.22);
    const sh = new THREE.Mesh(taperedTube([[0, 0, 0], [side * 0.06, -0.01, -0.06], [side * 0.12, -0.03, -0.12]], [0.016, 0.012, 0.008], 14, 6), legMat);
    hip.add(sh);
    const blade = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), legMat);
    blade.scale.set(0.075, 0.009, 0.05); blade.position.set(side * 0.15, -0.045, -0.17); blade.rotation.set(-0.2, side * 0.9, side * 0.2);
    hip.add(blade);
    group.add(hip);
    legs.push({ hip, side, i: 4, phase: 2.2, z: -0.22, paddle: blade });

    /* the claw: an arm that reaches forward and out, a wrist that turns up, a fat palm, a tooth
       ridge along the top and two fingers that cross at their tips; the lower finger opens */
    const ch = new THREE.Group();
    const major = side > 0 ? 1.12 : 0.92;
    ch.position.set(side * (0.19 + (major - 1) * 0.03), -0.04, 0.2);
    // out to the side, up, and forward: a crab carries its claws in front of its face
    const armPts = [[0, 0, 0], [side * 0.04, -0.01, 0.06], [side * 0.05, 0.02, 0.13], [side * 0.02, 0.07, 0.17]];
    ch.add(new THREE.Mesh(taperedTube(armPts, [0.026 * major, 0.024 * major, 0.024 * major, 0.026 * major], 20, 8), clawMat));
    const wrist = new THREE.Group(); wrist.position.set(side * 0.02, 0.07, 0.17);
    wrist.rotation.x = -0.4;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), clawMat);
    palm.scale.set(0.042 * major, 0.03 * major, 0.08 * major); palm.position.set(0, 0.015, 0.07); wrist.add(palm);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.09), bellyMat);
    ridge.position.set(0, 0.042, 0.08); wrist.add(ridge);
    const fixF = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.1, 6), tipMat);
    fixF.position.set(0, 0.022, 0.19); fixF.rotation.x = Math.PI / 2 - 0.12; fixF.scale.set(1.0, 1.0, 0.88); wrist.add(fixF);
    const movF = new THREE.Group(); movF.position.set(0, 0.008, 0.09);
    const mf = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.08, 6), tipMat);
    mf.position.set(0, 0, 0.05); mf.rotation.x = Math.PI / 2 - 0.16; mf.scale.set(1.0, 1.0, 0.90); movF.add(mf);
    wrist.add(movF);
    ch.add(wrist); group.add(ch);
    legs.push({ hip: ch, claw: true, movF, wrist, side, i: 5, phase: 0.3, z: 0.22 });
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  mergeStatic(group);
  const clk = clock();
  return {
    group, U, look: SEAFOOD_LOOKS.crab, headZ: 0.3,
    mouthLocal: new THREE.Vector3(0, 0.03, 0.28),
    animate(t, o = {}) {
      const speed = o.speed ?? 0.3, st = clamp(o.struggle ?? 0, 0, 1.5);
      clk.dt(t);
      const scuttle = clamp(sm(0.1, 1.2, speed) + 0.62 * Math.min(1, st), 0, 1.22);
      const beat = t * (1.4 + 2.4 * scuttle) * TAU;
      const threat = 0.25 + 0.6 * clamp(st + 0.3 * Math.max(0, Math.sin(t * 0.5)), 0, 1);
      legs.forEach((L) => {
        const { hip, side, i, phase, claw, movF, wrist, paddle } = L;
        if (claw) {
          // claws held forward in separate lateral sectors so left/right chelae never collide; lower dactyl strictly >= 0.04
          const pinch = Math.max(0, Math.sin(t * 2.4 + (side > 0 ? 0 : 0.8)));
          hip.rotation.x = Math.sin(t * 1.3 + (side > 0 ? 0 : 1)) * 0.04 - threat * 0.12;
          hip.rotation.y = -side * (0.06 + threat * 0.08);
          hip.rotation.z = Math.sin(t * 0.9) * 0.025 - side * 0.05;
          wrist.rotation.x = -0.38 - threat * 0.30 + Math.sin(t * 1.1) * 0.035;
          wrist.rotation.y = side * (0.03 + pinch * 0.04);
          movF.rotation.x = clamp((0.06 + 0.18 * pinch + 0.18 * Math.max(0, Math.sin(t * 2.1 + side))) * threat, 0.04, 0.40);
          return;
        }
        if (paddle) {
          // paddle sculls in its rear sector behind the 4th walking leg without sweeping into it
          const ph = beat * 0.5 + 1.1 + (side > 0 ? 0 : Math.PI);
          hip.rotation.x = Math.sin(ph) * 0.16 * scuttle;
          hip.rotation.y = side * (0.14 - 0.08 * Math.cos(ph) * scuttle);
          hip.rotation.z = Math.cos(ph) * 0.06 * scuttle;
          return;
        }
        // sideways walk: each leg stays in its own radial fan sector so adjacent femora/dactyls never cross
        const ph = beat + phase * 1.65 + (side > 0 ? 0 : Math.PI);
        const sw = Math.sin(ph), lift = Math.max(0, Math.cos(ph));
        const baseYaw = -side * (0.13 - i * 0.085);
        hip.rotation.y = baseYaw + side * sw * (0.065 + 0.045 * scuttle);
        hip.rotation.x = sw * (0.075 + 0.065 * scuttle) * (0.8 + 0.05 * i);
        hip.rotation.z = side * lift * (0.095 + 0.095 * scuttle);
      });
      // the body rides up and down with the steps and leans into the run
      group.position.y = Math.abs(Math.sin(beat)) * 0.012 * scuttle;
      group.rotation.z = Math.sin(beat) * 0.03 * scuttle - 0.008;
      group.rotation.x = -0.02 * scuttle + Math.sin(t * 0.8) * 0.012;
      group.rotation.y = Math.sin(t * 0.37) * 0.03;
      eyes.forEach((e, i) => { e.scale.y = 1 + Math.sin(t * 2 + i) * 0.03; });
    },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  };
}

/* ================= SQUID =================
   A torpedo mantle with a fleshy tail fin, a head with two big eyes, eight arms and two longer
   tentacles with suckers, and a siphon: it jets backwards with the arms trailing ahead of it.
   +z is the pointed tip of the mantle (the way it jetted); the arms are at -z. */
function buildSquid(detail) {
  const hi = detail > 0.5;
  const group = new THREE.Group();
  const U = fakeUniforms();
  const skinTex = cached('squidSkin', () => canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = '#e4ddd4'; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(154,178,170,0.38)'); gr.addColorStop(0.45, 'rgba(240,220,210,0)'); gr.addColorStop(1, 'rgba(255,250,245,0.35)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const r = seeded(31);
    // chromatophores: fine spots and clusters
    for (let i = 0; i < 1400; i++) {
      const x = r() * W, y = r() * H, s2 = 0.6 + r() * 2.2;
      g.fillStyle = `rgba(${132 + r() * 54},${88 + r() * 34},${72 + r() * 28},${0.05 + r() * 0.24})`;
      g.beginPath(); g.arc(x, y, s2, 0, TAU); g.fill();
    }
    for (let i = 0; i < 40; i++) {
      const x = r() * W, y = r() * H;
      g.fillStyle = `rgba(170,90,70,0.25)`;
      g.beginPath(); g.ellipse(x, y, 8 + r() * 20, 4 + r() * 10, r() * 3, 0, TAU); g.fill();
    }
    // the dorsal midline is darker
    const dl = g.createLinearGradient(0, H * 0.42, 0, H * 0.58);
    dl.addColorStop(0, 'rgba(120,150,132,0)'); dl.addColorStop(0.5, 'rgba(108,150,126,0.28)'); dl.addColorStop(1, 'rgba(120,150,132,0)');
    g.fillStyle = dl; g.fillRect(0, H * 0.42, W, H * 0.16);
  }));
  const skin = shellMat({ map: skinTex, bumpMap: grainTex(9, 0.4), bumpScale: 0.012, roughness: 0.34, clearcoat: 0.95, clearcoatRoughness: 0.1, sheen: 0.35, sheenColor: new THREE.Color('#f0c8b4') });
  applyOptionalCustomStem(skin, 'map', 'skin_squid_chromatophore_mantle', { repeat: [1, 1], srgb: true });
  applyOptionalCustomStem(skin, 'bumpMap', 'skin_squid_chromatophore_mantle', {
    repeat: [1, 1],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.016; }
  });
  const flesh = shellMat({ color: new THREE.Color('#e8c8bc'), roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const armMat = shellMat({ color: new THREE.Color('#e6bcae'), roughness: 0.42, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const suckerMat = new THREE.MeshPhysicalMaterial({ color: 0xe8d4c8, roughness: 0.35, clearcoat: 0.6 });
  const skinSided = (() => { const c = skin.clone(); c.side = THREE.DoubleSide; return c; })();
  const armSided = (() => { const c = armMat.clone(); c.side = THREE.DoubleSide; return c; })();
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x0d0c0a, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.4, iridescenceIOR: 1.4, iridescenceThicknessRange: [200, 500] });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: 0xa2dcc2, roughness: 0.08, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.9, iridescenceIOR: 1.45, iridescenceThicknessRange: [220, 520] });

  // the mantle: a pointed torpedo about 0.62 long
  const mantle = sheet((u, v) => {
    const a = v * TAU;
    const z = lerp(-0.02, 0.62, u);
    const r = 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + u * 0.98)), 0.5) * (1 - 0.25 * sm(0.7, 1, u));
    return [Math.sin(a) * r, Math.cos(a) * r * 0.94, z];
  }, hi ? 26 : 12, hi ? 22 : 12);
  const mm = new THREE.Mesh(mantle, skin); mm.castShadow = true; mm.userData.keep = true; group.add(mm);
  // the tail fin: two rhomboid blades edged with a soft skin, rippling
  const fins = [];
  for (const side of [-1, 1]) {
    const fg = new THREE.BufferGeometry();
    const pos = [], uv = [], idx = [];
    const NU = hi ? 10 : 5, NV = hi ? 6 : 3;
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = j / NV;
      // a rhombus across the tail: from the mantle's flank out to a point, then back to the tip
      const out = 0.13 * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.85)) * (1 - 0.45 * u);
      pos.push(side * (0.028 + out), -0.012 + u * 0.01, lerp(0.6, 0.36, u) - v * 0.03);
      uv.push(u, v);
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = i * (NV + 1) + j, b = a + NV + 1;
      if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    fg.setIndex(idx); fg.computeVertexNormals();
    const fm2 = new THREE.Mesh(fg, (() => { const c = skinSided.clone(); c.opacity = 0.94; c.transparent = true; return c; })());
    fm2.castShadow = true; fm2.userData.keep = true; group.add(fm2);
    fins.push({ mesh: fm2, base: fg.attributes.position.array.slice(), side });
  }
  // head: a shorter, wider tube between the mantle and the arms, with the eyes on the sides
  const head = sheet((u, v) => {
    const a = v * TAU;
    const z = lerp(-0.04, 0.1, u);
    const r = lerp(0.058, 0.05, u) * (1 + 0.12 * Math.sin(Math.PI * u));
    return [Math.sin(a) * r, Math.cos(a) * r * 0.9, z];
  }, 10, hi ? 18 : 10);
  const hm = new THREE.Mesh(head, skin); hm.castShadow = true; group.add(hm);
  const eyes = [];
  for (const side of [-1, 1]) {
    const eb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), eyeMat);
    eb.position.set(side * 0.045, 0.004, 0.01); eb.scale.set(0.75, 1.0, 1.05); group.add(eb); eyes.push(eb); eb.userData.keep = true;
    const iris = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 18), irisMat);
    iris.position.copy(eb.position); iris.rotation.y = side * 1.1; group.add(iris);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 16), skin);
    lid.position.copy(eb.position); lid.rotation.y = side * 1.1; group.add(lid);
  }
  // the siphon: a folded funnel under the head that aims the jet
  const siphon = new THREE.Group(); siphon.position.set(0, -0.05, 0.06); siphon.rotation.x = 0.5; group.add(siphon);
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.08, 10, 1, true), skinSided);
  sp.rotation.x = Math.PI / 2; sp.position.z = -0.04; siphon.add(sp);
  /* Arms: eight short ones in two rings of four, and two long tentacles. Each arm is a chain of
     four short segments so it can curl as a whole; the tentacles carry clubs with suckers. */
  const arms = [], clubs = [];
  const armBase = (side, y, z) => new THREE.Vector3(side, y, z);
  const mkArm = (side, y, off, len, rad, tentacle) => {
    const root = new THREE.Group();
    root.position.set(side * off * 0.8, y, -0.045);
    let parent = root;
    const segs2 = [];
    const n = tentacle ? 5 : 4;
    const sl = len / n;
    // one chain: every segment hangs off the previous one's tip, each a tapered tube, thick at
    // its joint and thin at its tip
    for (let k = 0; k < n; k++) {
      const g2 = new THREE.Group();
      g2.position.set(0, 0, k === 0 ? 0 : -sl * 0.94);
      const r0 = rad * (1 - k / (n + 1.5)), r1 = rad * (1 - (k + 1) / (n + 1.5));
      const seg = new THREE.Mesh(rod(sl * 1.06, r0, r1, 8), armSided);
      // rod() runs along +x: turn it to run from the joint back along -z
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1));
      seg.position.z = -sl * 0.5;
      g2.add(seg);
      parent.add(g2);
      g2.userData.baseZ = g2.position.z;
      segs2.push(g2);
      parent = g2;
    }
    // suckers in two rows as small cups, denser toward the tip
    const suckers = [];
    if (hi) for (let k = 0; k < (tentacle ? 22 : 12); k++) {
      const u = 0.2 + 0.75 * k / (tentacle ? 22 : 12);
      const sg = segs2[Math.min(segs2.length - 1, Math.floor(u * segs2.length))];
      const su = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.28, 6, 4), suckerMat);
      su.position.set((k % 2 ? 1 : -1) * rad * 0.55, rad * 0.35, -len / n * 0.5 + ((u * len) % (len / n)));
      su.scale.set(1, 0.8, 1);
      sg.add(su); suckers.push(su);
    }
    if (tentacle) {
      // the club: a flattened tip with a wider fan of suckers
      const club = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), armSided);
      club.scale.set(rad * 0.9, rad * 0.5, len / n * 0.7);
      club.userData.baseScale = club.scale.clone();
      club.position.set(0, 0, -len / n * 0.4); segs2[segs2.length - 1].add(club);
      clubs.push(club);
    }
    group.add(root);
    arms.push({ root, segs: segs2, side, y, off, tentacle, len, sl, phase: Math.random() * 0 });
    return root;
  };
  const offs = [0.016, 0.024, 0.012, 0.022];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) mkArm(side, 0.018 - k * 0.013, offs[k], 0.26 - k * 0.014, 0.0115 - k * 0.0008, false);
    mkArm(side, -0.026, 0.022, 0.46, 0.009, true);
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  mergeStatic(group);
  const clk = clock();
  return {
    group, U, look: SEAFOOD_LOOKS.squid, headZ: -0.05,
    mouthLocal: new THREE.Vector3(0, 0, -0.06),
    animate(t, o = {}) {
      const speed = o.speed ?? 0.5, st = clamp(o.struggle ?? 0, 0, 1.5);
      const dt = clk.dt(t);
      const jet = sm(0.4, 1.6, speed);
      // a jet every second or so when moving: the mantle fills, then contracts and the squid
      // shoots backwards while the arms trail
      const jt = every(t, 1.15 + 0.5 * (1 - jet), 0.25 + 0.5 * jet, 3.3);
      const pulse = jt >= 0 ? Math.pow(Math.sin(Math.PI * Math.min(1, jt / 0.45)), 2) : 0;
      const squash = 1 - 0.12 * pulse + 0.06 * Math.sin(t * 2.2) * (1 - jet);
      mm.scale.set(1 / Math.sqrt(squash), 1 / Math.sqrt(squash), squash);
      group.rotation.x = 0.06 * pulse - 0.02 + Math.sin(t * 0.8) * 0.02;
      group.rotation.z = Math.sin(t * 1.1) * 0.05;
      fins.forEach(({ mesh, base, side }) => {
        const p = mesh.geometry.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const z = base[k * 3 + 2], x = base[k * 3];
          p.setY(k, base[k * 3 + 1] + (Math.abs(x) * 0.35) * Math.sin(t * (4.4 + 0.9 * jet) - z * 14 + (side > 0 ? 0 : 1.2)) * (0.09 + 0.03 * pulse));
        }
        p.needsUpdate = true;
      });
      // arms: radially splayed outward around the mouth when slow (dorsal +y, ventral -y, right +x, left -x),
      // and smoothly converged into a streamlined trailing cone when jetting — never crossing the midline
      const stW = 0.05 * st;
      arms.forEach(({ segs: sg, side, y, tentacle, sl }, ai) => {
        const spread = (1 - jet) * (tentacle ? 0.45 : 0.78);
        const yBias = tentacle ? -0.85 : clamp(y / 0.020, -1, 1);
        sg.forEach((g2, k) => {
          const u = (k + 1) / sg.length;
          const wave = Math.sin(t * (2.0 + 4.2 * jet + 3.0 * st) - k * 0.85 + ai * 0.65) * (0.05 + 0.08 * (1 - jet) + stW);
          if (tentacle && g2.userData.baseZ != null && k > 0) {
            const ext = 1 + (0.16 + 0.22 * pulse + 0.08 * st) * u;
            g2.position.z = g2.userData.baseZ * ext;
          } else if (g2.userData.baseZ != null) {
            g2.position.z = g2.userData.baseZ;
          }
          // +rx bends -z upward (+y), -rx bends -z downward (-y); -side*ry bends -z outward (±x away from x=0)
          g2.rotation.x = yBias * spread * (0.14 + 0.06 * u) - yBias * jet * 0.025 + wave * 0.45 - pulse * yBias * 0.06;
          g2.rotation.y = -side * (spread * (0.065 + 0.045 * k) * (tentacle ? 0.55 : 0.85) - jet * (tentacle ? 0.04 : 0.015)) + Math.sin(t * 1.4 + ai - k * 0.5) * 0.028;
          g2.rotation.z = -side * spread * 0.04 * k * (tentacle ? 0.4 : 0.85);
        });
      });
      clubs.forEach((club, i) => {
        const flare = 1 + pulse * 0.22 + 0.06 * st;
        const baseScale = club.userData.baseScale;
        club.scale.x = baseScale.x * flare;
        club.scale.y = baseScale.y * (1 + pulse * 0.08);
        club.scale.z = baseScale.z * (1 + pulse * 0.14);
        club.rotation.y = Math.sin(t * 1.6 + i) * 0.08;
      });
      eyes.forEach((e, i) => { e.rotation.y = Math.sin(t * 0.5 + i * 2) * 0.25; });
      siphon.rotation.x = 0.5 + Math.sin(t * 0.6) * 0.15 + pulse * 0.2;
    },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  };
}


/* ================= SCALLOP =================
   Two fan-shaped, dished valves hinged at the back, each with radial ribs, a flat ear either side
   of the hinge, a ligament between the ears; inside, a mantle band with a fringe and a row of
   eyes along the opening. It swims by clapping the upper valve against the lower. +z is the
   opening, -z the hinge; +y up. */
function buildScallop(detail) {
  const hi = detail > 0.5;
  const group = new THREE.Group();
  const U = fakeUniforms();
  const shellTex = cached('scallopShell', () => canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = '#b0582e'; g.fillRect(0, 0, W, H);
    const r = seeded(47);
    // ribs: light and dark rays from the hinge, each with a ridge line down its middle
    const cx = W * 0.5, cy = H * 1.0;
    for (let i = 0; i < 26; i += 2) {
      const a = Math.PI * (0.03 + 0.94 * i / 25);
      g.strokeStyle = i % 4 ? '#c06c3c' : '#9a4826'; g.lineWidth = 7 + r() * 5;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * H * 1.1, cy - Math.sin(a) * H * 1.1); g.stroke();
      g.strokeStyle = 'rgba(255,220,190,0.35)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * H * 1.1, cy - Math.sin(a) * H * 1.1); g.stroke();
      g.strokeStyle = 'rgba(50,16,8,0.4)'; g.lineWidth = 1.4;
      const a2 = a + Math.PI / 25;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a2) * H * 1.1, cy - Math.sin(a2) * H * 1.1); g.stroke();
    }
    // growth rings across the ribs
    for (let k = 1; k < 20; k++) {
      g.strokeStyle = `rgba(60,24,12,${0.05 + r() * 0.08})`; g.lineWidth = 1;
      g.beginPath(); g.arc(cx, cy, H * (k / 20), Math.PI, TAU); g.stroke();
    }
    for (let i = 0; i < 80; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(245,225,195,${0.08 + r() * 0.22})` : `rgba(80,24,20,${0.05 + r() * 0.12})`;
      g.beginPath(); g.ellipse(r() * W, r() * H, 10 + r() * 30, 5 + r() * 14, Math.PI * (0.5 + r() * 0.5), 0, TAU); g.fill();
    }
  }));
  const ribTex = cached('scallopRib', () => canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = '#888'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) {
      const x = W * (i + 0.5) / 26;
      const gr = g.createLinearGradient(x - W / 52, 0, x + W / 52, 0);
      gr.addColorStop(0, '#555'); gr.addColorStop(0.5, '#c8c8c8'); gr.addColorStop(1, '#555');
      g.fillStyle = gr; g.fillRect(x - W / 52, 0, W / 26, H);
    }
  }, false));
  fuseSeafoodSkin(shellTex, 'skin_scallop_ribbed_coral', 0.30);
  const outer = shellMat({ map: shellTex, bumpMap: ribTex, bumpScale: 0.008, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.22, side: THREE.DoubleSide });
  applyShellfishCarapaceNormal(outer, [1, 1], 0.32, true);
  applyOptionalCustomStem(outer, 'bumpMap', 'skin_scallop_ribbed_coral', {
    repeat: [1, 1],
    srgb: false,
    clampEdge: true,
    onApply: (m) => { m.bumpScale = 0.012; }
  });
  const inner = shellMat({ color: new THREE.Color('#f4ebe2'), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, sheen: 0.7, sheenColor: new THREE.Color('#ffffff'), iridescence: 0.3, iridescenceThicknessRange: [180, 620], side: THREE.DoubleSide });
  const flesh = shellMat({ color: new THREE.Color('#e8a07c'), roughness: 0.5, clearcoat: 0.4, side: THREE.DoubleSide });
  const muscleMat = shellMat({ color: new THREE.Color('#f2ece2'), roughness: 0.22, clearcoat: 0.65, clearcoatRoughness: 0.14, sheen: 0.18 });
  const fringeM = shellMat({ color: new THREE.Color('#c8603a'), roughness: 0.55, clearcoat: 0.35, side: THREE.DoubleSide });
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.15, clearcoat: 1 });
  const eyeBlueMat = new THREE.MeshPhysicalMaterial({ color: 0x5ca8ff, emissive: 0x173d7c, emissiveIntensity: 0.35, roughness: 0.10, clearcoat: 1, iridescence: 0.85, iridescenceIOR: 1.45, iridescenceThicknessRange: [200, 520] });

  const R = 0.34, HALF = Math.PI * 0.5;           // fan half-angle
  /* one valve: the outline is a fan about the hinge (origin), dished by d in +y (the outer face
     looks up); the rim rolls down to meet the other valve. u runs across the fan, v hinge → rim. */
  const valve = (flip, depth, nu, nv) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const a = (u - 0.5) * 2 * HALF;
      // ribs: the outline scallops a little, one wave per rib
      const rr = R * (0.06 + 0.94 * v) * (1 + 0.022 * Math.sin(u * Math.PI * 26) * v);
      const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      // the dish: highest at the middle, falling to the rim; plus the flat disc of the umbo
      const dish = depth * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.5 + 0.18)), 1.4) * Math.cos(a * 0.55) * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - Math.pow(u * 2 - 1, 2))));
      const y = (flip ? -1 : 1) * (dish + 0.004) * (1 - 0.15 * Math.pow(v, 6));
      pos.push(x, y, z - 0.2);
      uv.push(u, v);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + nu + 1;
      if (!flip) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  // both valves in hinge space; the upper one turns on the hinge
  const upper = new THREE.Group(); group.add(upper);
  const lower = new THREE.Group(); group.add(lower);
  const nu = hi ? 56 : 24, nv = hi ? 14 : 7;
  for (const [grp, flip] of [[upper, false], [lower, true]]) {
    grp.add(new THREE.Mesh(valve(flip, 0.075, nu, nv), outer));
    // the inside of each valve is the nacre, seen through the opening
    const inn = new THREE.Mesh(valve(flip, 0.072, nu, nv), inner);
    inn.position.y = (flip ? 1 : -1) * 0.0025;
    grp.add(inn);
    // ears: flat triangular tabs either side of the hinge
    for (const e of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.006, 0.07), outer);
      ear.position.set(e * 0.16, (flip ? -1 : 1) * 0.002, -0.17); ear.rotation.y = e * 0.2;
      grp.add(ear);
    }
  }
  // hinge ligament, a dark elastic band between the ears
  const lig = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8), shellMat({ color: new THREE.Color('#3a1e12'), roughness: 0.65 }));
  lig.rotation.z = Math.PI / 2; lig.position.set(0, 0, -0.205); group.add(lig);
  /* inside: the mantle band with its fringe and eyes, on the opening side of the disc */
  const NE = hi ? 34 : 14;
  const eyes = [];
  {
    const bp = [], bi = [];
    for (let k = 0; k <= NE; k++) {
      const u = k / NE, a = (u - 0.5) * 2 * HALF * 0.94;
      const rr = R * 0.93;
      bp.push(Math.sin(a) * rr, -0.006, Math.cos(a) * rr - 0.2, Math.sin(a) * rr * 0.86, 0.012, Math.cos(a) * rr * 0.86 - 0.2);
    }
    for (let k = 0; k < NE; k++) { const a = k * 2; bi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(bp.length / 3 * 2), 2));
    bg.setIndex(bi); bg.computeVertexNormals();
    lower.add(new THREE.Mesh(bg, flesh));
    for (let k = 0; k < NE * 2; k++) {
      const u = (k + 0.5) / (NE * 2), a = (u - 0.5) * 2 * HALF * 0.95, rr = R * 0.95;
      const fr = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), fringeM);
      fr.scale.set(1.4, 0.5, 0.7); fr.position.set(Math.sin(a) * rr, 0.004, Math.cos(a) * rr - 0.2); fr.rotation.y = -a;
      lower.add(fr);
      if (hi && k % 2 === 0) {
        const eb = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 6, 5), eyeBlueMat);
        eb.position.set(Math.sin(a) * rr, 0.016, Math.cos(a) * rr - 0.2); lower.add(eb);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 5, 4), eyeM);
        pupil.position.set(0, 0.0006, 0.0026); eb.add(pupil);
        eyes.push(eb);
      }
    }
  }
  const adductor = new THREE.Mesh(new THREE.SphereGeometry(0.056, 20, 14), muscleMat);
  adductor.scale.set(1.08, 0.46, 0.80);
  adductor.position.set(0, -0.010, -0.008);
  lower.add(adductor);
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  mergeStatic(group);
  const clk = clock();
  return {
    group, U, look: SEAFOOD_LOOKS.scallop, headZ: 0.15,
    mouthLocal: new THREE.Vector3(0, 0.01, 0.15),
    animate(t, o = {}) {
      const speed = o.speed ?? 0.3, st = clamp(o.struggle ?? 0, 0, 1.5);
      clk.dt(t);
      const sw = Math.min(1, sm(0.15, 1.4, speed) + st);
      const f = 0.35 + 1.1 * sw + 1.2 * Math.min(1, st);
      const ph = t * f * TAU;
      const swimBeat = Math.pow(0.5 + 0.5 * Math.sin(ph), 1.25);
      const hopT = every(t, 2.8 - 1.0 * sw, 0.16 + 0.22 * sw + 0.24 * Math.min(1, st), 8.3);
      const jetHop = hopT >= 0 ? Math.pow(Math.sin(Math.PI * clamp(hopT / 0.42, 0, 1)), 2) : 0;
      // at rest the valves sit slightly parted; swimming adds clap cycles and occasional jet hops
      // around the true rear hinge so the ears and ligament stay pinned together.
      const gap = clamp(0.026 + 0.04 * sw + 0.12 * swimBeat * sw + 0.16 * jetHop, 0.02, 0.28);
      upper.rotation.x = -gap;
      upper.position.set(0, 0.2 * Math.sin(gap), -0.2 * (1 - Math.cos(gap)));
      adductor.scale.y = 0.46 - gap * 0.55 + jetHop * 0.10;
      group.rotation.x = -0.04 * Math.sin(ph + 0.8) - jetHop * 0.08;
      group.rotation.z = Math.sin(t * 1.2) * 0.05 + jetHop * 0.04;
      group.position.y = 0.004 + swimBeat * 0.006 + jetHop * 0.030;
      group.position.z = -jetHop * 0.018;
      eyes.forEach((e, i) => {
        e.scale.setScalar(1 + Math.sin(t * 5.2 + i * 0.7) * 0.05 + jetHop * 0.10);
      });
    },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  };
}

/* the entry: a look with a kind is one of these */
export function buildSeafood(lookId, L, { variant = 0, detail = 1 } = {}) {
  switch (L.kind) {
    case 'shrimp': return buildShrimp(detail);
    case 'crab': return buildCrab(detail);
    case 'squid': return buildSquid(detail);
    case 'scallop': return buildScallop(detail);
    default: return null;
  }
}
