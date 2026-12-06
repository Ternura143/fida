/* What the recipes share: the registry they add themselves to, the food materials, and the gear
   only the new dishes use (a long-handled wok, a kettle, a wok shovel, a ladle, a stream of
   liquid, tofu, ginger, scallion). The recipes are in recipes_slimshi.js (fish in liquid),
   recipes2_slimshi.js (fish cut and fried, raw, grilled) and recipes3_slimshi.js (shellfish). */

import * as THREE from 'three';
import { applyCustomMap } from './customtex_slimshi.js';

export const RECIPES = {};

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bumpf = (u) => Math.sin(Math.PI * cl(u));

/* ------------------------------------------------------------------ materials of the food */

/* the cut face of a ginger coin: a fibrous core, a ring a little in from the skin */
let gingerTex = null;
function gingerFace() {
  if (gingerTex) return gingerTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gd.addColorStop(0, '#f0dca0'); gd.addColorStop(0.62, '#e8cf88'); gd.addColorStop(0.7, '#c9a860'); gd.addColorStop(0.76, '#ead290'); gd.addColorStop(1, '#a07a48');
  g.fillStyle = gd; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { const a = Math.random() * TAU, r = Math.random() * 56; g.fillStyle = `rgba(${150 + Math.random() * 60},${120 + Math.random() * 50},60,0.25)`; g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.2, 1.2); }
  gingerTex = new THREE.CanvasTexture(c); gingerTex.colorSpace = THREE.SRGBColorSpace;
  return gingerTex;
}

/* a brushed roughness: fine streaks across, a few wipes */
let brushT = null;
function brushTex() {
  if (brushT) return brushT;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 400; i++) { const v = 90 + Math.random() * 120 | 0; g.fillStyle = `rgba(${v},${v},${v},0.18)`; g.fillRect(0, Math.random() * 64, 256, 0.5 + Math.random()); }
  for (let i = 0; i < 10; i++) { const v = Math.random() > 0.5 ? 200 : 60; g.fillStyle = `rgba(${v},${v},${v},0.12)`; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 64, 30 + Math.random() * 40, 8 + Math.random() * 10, 0, 0, TAU); g.fill(); }
  brushT = new THREE.CanvasTexture(c); brushT.wrapS = brushT.wrapT = THREE.RepeatWrapping;
  return brushT;
}

const FM = {};
export function fm(name) {
  if (FM[name]) return FM[name];
  let m;
  switch (name) {
    case 'tofu': m = new THREE.MeshPhysicalMaterial({ color: 0xf3ede0, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: new THREE.Color(0xfffaf0), transmission: 0.04, thickness: 0.01 }); break;
    case 'ginger': m = new THREE.MeshPhysicalMaterial({ color: 0xd9be78, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.35, map: gingerFace() }); break;
    case 'gingerSkin': m = new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.85 }); break;
    case 'scallion': m = new THREE.MeshPhysicalMaterial({ color: 0x3f8a2a, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.4, sheenColor: new THREE.Color(0xd8ffa0) }); break;
    case 'scallionWhite': m = new THREE.MeshPhysicalMaterial({ color: 0xe8f0d0, roughness: 0.4, clearcoat: 0.5, transmission: 0.1, thickness: 0.002 }); break;
    case 'chilliFresh': m = new THREE.MeshPhysicalMaterial({ color: 0xc81a10, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.12 }); break;
    case 'chilliDry': m = new THREE.MeshPhysicalMaterial({ color: 0x8e1608, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }); break;
    case 'pepper': m = new THREE.MeshStandardMaterial({ color: 0x6a2a14, roughness: 0.75 }); break;
    case 'garlicMince': m = new THREE.MeshPhysicalMaterial({ color: 0xeedfb8, roughness: 0.45, clearcoat: 0.5 }); break;
    case 'garlicGold': m = new THREE.MeshPhysicalMaterial({ color: 0xd4a050, roughness: 0.4, clearcoat: 0.6 }); break;
    case 'cilantro': m = new THREE.MeshPhysicalMaterial({ color: 0x3a7a24, roughness: 0.45, side: THREE.DoubleSide, clearcoat: 0.4, sheen: 0.4, sheenColor: new THREE.Color(0xcfff9a) }); break;
    case 'water': m = new THREE.MeshPhysicalMaterial({ color: 0xf4f8ff, roughness: 0.02, metalness: 0, transmission: 0.6, thickness: 0.004, ior: 1.33, transparent: true, opacity: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }); break;
    case 'milk': m = new THREE.MeshPhysicalMaterial({ color: 0xf2ece0, roughness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.08, transparent: true, opacity: 0.94, depthWrite: false }); break;
    case 'oilBead': m = new THREE.MeshPhysicalMaterial({ color: 0xe8b84a, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.8, depthWrite: false }); break;
    case 'goji': m = new THREE.MeshPhysicalMaterial({ color: 0xc8301a, roughness: 0.4, clearcoat: 0.6 }); break;
    case 'carbonSteel':
      m = new THREE.MeshPhysicalMaterial({ color: 0x262930, roughness: 0.36, metalness: 0.78, clearcoat: 0.48, clearcoatRoughness: 0.22 });
      applyCustomMap(m, 'map', 'cast_iron_wok_patina_slimshi.jpg', {
        repeat: [2.2, 2.2], srgb: true,
        onApply: (mt) => { mt.color.setHex(0xdce2ea); }
      });
      applyCustomMap(m, 'bumpMap', 'cast_iron_wok_patina_slimshi.jpg', {
        repeat: [2.2, 2.2], srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.0022; }
      });
      break;
    // polished, but not a mirror: a flat blade under a bright room otherwise reads as a white card
    case 'steelPol': m = new THREE.MeshPhysicalMaterial({ color: 0xa9adb3, roughness: 0.3, metalness: 1, clearcoat: 0.2, clearcoatRoughness: 0.2 }); break;
    // a stamped blade: brushed across, a little darker than a mirror, smudged with use
    case 'bladeSteel': m = new THREE.MeshPhysicalMaterial({ color: 0x8c9096, roughness: 0.42, roughnessMap: brushTex(), metalness: 1, clearcoat: 0.1, clearcoatRoughness: 0.4 }); break;
    case 'woodGrip': m = new THREE.MeshPhysicalMaterial({ color: 0x7a4a26, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4 }); break;
    case 'blackHandle': m = new THREE.MeshPhysicalMaterial({ color: 0x141414, roughness: 0.5, clearcoat: 0.3 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.6 });
  }
  m.userData.shared = true;
  FM[name] = m;
  return m;
}

/* ------------------------------------------------------------------ gear only these dishes use */

export function addM(parent, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true;
  parent.add(o);
  return o;
}
export function latheM(pts, m, seg = 56) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), seg);
  g.computeVertexNormals();
  const o = new THREE.Mesh(g, m);
  o.castShadow = true; o.receiveShadow = true;
  o.userData.prof = pts.map(([r, y]) => [r, y]);
  return o;
}
export function tubeM(pts, r, m, seg = 24, rad = 8) {
  const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad, false), m);
  o.castShadow = true;
  return o;
}

/* A carbon-steel wok with a long handle: the bowl, a riveted socket, a steel tube rising off the
   rim and a wooden grip. Handle toward -x (the left hand holds it); bowl bottom at y = 0.
   userData.bottom(r) is the inner surface's height at radius r. */
export function longWok(r = 0.19) {
  const g = new THREE.Group(); g.name = 'wok';
  const k = r / 0.196;
  const pts = [[0, 0], [0.05, 0.004], [0.09, 0.018], [0.13, 0.045], [0.16, 0.08], [0.178, 0.11], [0.19, 0.128], [0.196, 0.132], [0.2, 0.126], [0.192, 0.112], [0.175, 0.085], [0.15, 0.05], [0.11, 0.024], [0.06, 0.01], [0, 0.006]].map(([x, y]) => [x * k, y * k]);
  const bowl = latheM(pts, fm('carbonSteel'), 64);
  {
    const pos = bowl.geometry.attributes.position, uv = bowl.geometry.attributes.uv;
    const invR = 1 / Math.max(1e-4, 0.2 * k);
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + 0.49 * pos.getX(i) * invR, 0.5 + 0.49 * pos.getZ(i) * invR);
    uv.needsUpdate = true;
  }
  g.add(bowl);
  /* the surface food lies on (radius → height): the profile is drawn as two curves, the top
     face and the underside, and they cross near the middle, so the iron's top is the higher of
     the two at every radius (one curve alone left food sunk into the wall by up to 8 mm) */
  const curve = (c, rr) => {
    for (let i = 1; i < c.length; i++) if (rr <= c[i][0]) { const [r0, y0] = c[i - 1], [r1, y1] = c[i]; return mix(y0, y1, (rr - r0) / Math.max(1e-6, r1 - r0)); }
    return c[c.length - 1][1];
  };
  const top = pts.slice(0, 8), under = pts.slice(7).reverse();
  g.userData.bottom = (rr) => Math.max(curve(top, rr), curve(under, rr));
  // and back: the radius at which a liquid standing at height y meets the wall
  g.userData.radiusAt = (y) => {
    const R = pts[7][0];
    let r0 = 0;
    for (let i = 1; i <= 64; i++) { const r = (i / 64) * R; if (g.userData.bottom(r) >= y) return mix(r0, r, 0.5); r0 = r; }
    return R;
  };
  // the long handle: a socket on the rim, a tube out and up, a wooden grip
  const rim = V3(-0.19 * k, 0.118 * k, 0);
  const sock = addM(g, new THREE.CylinderGeometry(0.011, 0.013, 0.05, 12), fm('carbonSteel'), rim.x - 0.018, rim.y - 0.004, 0);
  sock.rotation.z = Math.PI / 2 - 0.25;
  const a = rim.clone().add(V3(-0.035, 0.006, 0)), b = rim.clone().add(V3(-0.12, 0.03, 0));
  g.add(tubeM([a, a.clone().lerp(b, 0.5).add(V3(0, 0.004, 0)), b], 0.0085, fm('steelPol'), 12, 10));
  const gl = 0.15, dir = V3(-Math.cos(0.22), Math.sin(0.22), 0);
  const grip = addM(g, new THREE.CylinderGeometry(0.0135, 0.0125, gl, 16), fm('woodGrip'), 0, 0, 0);
  grip.position.copy(b).addScaledVector(dir, gl / 2);
  grip.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
  const end = addM(g, new THREE.CylinderGeometry(0.0142, 0.0142, 0.012, 16), fm('steelPol'), 0, 0, 0);
  end.position.copy(b).addScaledVector(dir, gl + 0.004); end.quaternion.copy(grip.quaternion);
  // the helper loop on the far side
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03 * k, 0.005, 8, 18, Math.PI), fm('carbonSteel'));
  loop.position.set(0.19 * k + 0.004, 0.112 * k, 0); loop.rotation.set(Math.PI / 2, 0, -Math.PI / 2); loop.castShadow = true; g.add(loop);
  const hc = b.clone().addScaledVector(dir, gl * 0.55);
  g.userData.handle = { c: hc, axis: dir.clone().negate(), up: V3(0, 1, 0), r: 0.013, kind: 'grip' };
  g.userData.r = r; g.userData.k = k; g.userData.rimY = 0.132 * k;
  return g;
}

/* a stainless kettle: lathed body, a curved spout, a top handle; spout toward +x */
export function kettle() {
  const g = new THREE.Group(); g.name = 'kettle';
  const body = latheM([[0, 0], [0.085, 0.0], [0.092, 0.01], [0.095, 0.05], [0.088, 0.1], [0.07, 0.13], [0.045, 0.145], [0.04, 0.15], [0.0, 0.15]], fm('steelPol'), 48);
  g.add(body);
  const spout = tubeM([V3(0.08, 0.04, 0), V3(0.11, 0.07, 0), V3(0.135, 0.11, 0), V3(0.15, 0.135, 0)], 0.009, fm('steelPol'), 16, 10);
  g.add(spout);
  const lid = latheM([[0, 0.165], [0.03, 0.163], [0.042, 0.152], [0.0, 0.152]], fm('steelPol'), 32);
  g.add(lid);
  addM(g, new THREE.SphereGeometry(0.009, 12, 8), fm('blackHandle'), 0, 0.17, 0);
  // the handle arcs over the lid, a black grip on its top run
  g.add(tubeM([V3(-0.06, 0.12, 0), V3(-0.055, 0.2, 0), V3(0.0, 0.225, 0), V3(0.055, 0.2, 0), V3(0.065, 0.13, 0)], 0.0045, fm('steelPol'), 24, 8));
  const grip = addM(g, new THREE.CylinderGeometry(0.0115, 0.0115, 0.08, 14), fm('blackHandle'), 0, 0.222, 0); grip.rotation.z = Math.PI / 2;
  g.userData.handle = { c: V3(0, 0.222, 0), axis: V3(1, 0, 0), up: V3(0, 1, 0), r: 0.0115, kind: 'grip' };
  g.userData.spout = V3(0.152, 0.137, 0);
  return g;
}

/* a wok shovel: a broad steel blade with a turned lip, a long neck, a wooden grip. Blade at the
   origin lying flat, handle toward +z. */
export function shovel() {
  const g = new THREE.Group(); g.name = 'shovel';
  const sh = new THREE.Shape();
  sh.moveTo(-0.045, 0); sh.lineTo(0.045, 0); sh.quadraticCurveTo(0.05, 0.055, 0.035, 0.085); sh.lineTo(-0.035, 0.085); sh.quadraticCurveTo(-0.05, 0.055, -0.045, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.0012, bevelEnabled: false, curveSegments: 10 });
  geo.rotateX(Math.PI / 2); geo.translate(0, 0.0012, 0);
  // the sides turn up a little: a shovel scoops
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + Math.pow(Math.abs(x) / 0.045, 3) * 0.008); }
  geo.computeVertexNormals();
  const blade = new THREE.Mesh(geo, fm('bladeSteel')); blade.castShadow = true; g.add(blade);
  g.add(tubeM([V3(0, 0.002, 0.08), V3(0, 0.012, 0.11), V3(0, 0.04, 0.17), V3(0, 0.055, 0.22)], 0.0045, fm('steelPol'), 14, 8));
  const gl = 0.13, dir = V3(0, 0.28, 1).normalize();
  const grip = addM(g, new THREE.CylinderGeometry(0.0115, 0.0105, gl, 14), fm('woodGrip'));
  grip.position.set(0, 0.055, 0.22).addScaledVector(dir, gl / 2); grip.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
  const hc = V3(0, 0.055, 0.22).addScaledVector(dir, gl * 0.5);
  g.userData.handle = { c: hc, axis: dir.clone().negate(), up: V3(0, 1, 0), r: 0.011, kind: 'grip' };
  g.userData.len = 0.085;
  return g;
}

/* a ladle: a deep round bowl and a long handle rising from it; bowl centre at the origin */
export function ladle(r = 0.042) {
  const g = new THREE.Group(); g.name = 'ladle';
  const bowl = latheM([[0, -r * 0.8], [r * 0.6, -r * 0.7], [r * 0.92, -r * 0.35], [r, 0], [r * 0.97, 0.001], [r * 0.9, -r * 0.33], [r * 0.56, -r * 0.66], [0, -r * 0.76]], fm('steelPol'), 32);
  g.add(bowl);
  g.add(tubeM([V3(0, 0, r * 0.95), V3(0, 0.03, r + 0.05), V3(0, 0.07, r + 0.14), V3(0, 0.09, r + 0.26)], 0.005, fm('steelPol'), 20, 8));
  const grip = addM(g, new THREE.CylinderGeometry(0.011, 0.01, 0.1, 12), fm('woodGrip'));
  const dir = V3(0, 0.2, 1).normalize();
  grip.position.set(0, 0.09, r + 0.26).addScaledVector(dir, 0.05); grip.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
  g.userData.handle = { c: V3(0, 0.09, r + 0.26).addScaledVector(dir, 0.05), axis: dir.clone().negate(), up: V3(0, 1, 0), r: 0.0105, kind: 'grip' };
  g.userData.r = r;
  // what is in the bowl: a disc of liquid, shown only while it carries something
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 24), fm('milk').clone());
  fill.rotation.x = -Math.PI / 2; fill.position.y = -r * 0.12; fill.visible = false; fill.userData.noClip = true;
  g.add(fill); g.userData.fill = fill;
  return g;
}

/* A stream of liquid poured from a lip: a tube that follows the fall from p0 with velocity v0
   until it reaches y = floor. Rebuilt every frame it is shown; it necks as it falls. */
export class Stream {
  constructor(parent, m, r0 = 0.005) {
    this.m = m.clone(); this.m.userData.shared = false; this.r0 = r0;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.m);
    this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.userData.noClip = true; this.mesh.userData.noAO = true;
    parent.add(this.mesh);
    this.t = 0;
    this.end = V3();
  }
  set(p0, v0, floor, flow = 1, dt = 0) {
    this.t += dt;
    if (flow <= 0.01) { this.mesh.visible = false; return; }
    const pts = [], g = 9.8;
    for (let i = 0; i < 40; i++) {
      const s = i * 0.012;
      const p = V3(p0.x + v0.x * s, p0.y + v0.y * s - 0.5 * g * s * s, p0.z + v0.z * s);
      p.x += Math.sin(this.t * 17 + i * 0.7) * 0.0008 * i / 40; p.z += Math.cos(this.t * 13 + i * 0.5) * 0.0008 * i / 40;
      pts.push(p);
      if (p.y < floor) { p.y = floor; break; }
    }
    if (pts.length < 2) { this.mesh.visible = false; return; }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 24, this.r0 * Math.sqrt(flow), 8, false);
    const pa = geo.attributes.position, n = 25;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), c = curve.getPoint(u), k = 1 / Math.sqrt(1 + u * 3);
      for (let j = 0; j < 9; j++) { const q = i * 9 + j; pa.setXYZ(q, c.x + (pa.getX(q) - c.x) * k, c.y + (pa.getY(q) - c.y) * k, c.z + (pa.getZ(q) - c.z) * k); }
    }
    geo.computeVertexNormals();
    this.mesh.geometry.dispose(); this.mesh.geometry = geo; this.mesh.visible = true;
    this.end.copy(pts[pts.length - 1]);
  }
  dispose() { this.mesh.geometry.dispose(); this.m.dispose(); }
}

/* ------------------------------------------------------------------ the food that goes with it */

/* a small rounded box without the addon: a box with its corners pulled round */
export function roundBox(w, h, d, seg = 4) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, r = Math.min(w, h, d) * 0.18;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ix = Math.max(0, Math.abs(x) - (w / 2 - r)), iy = Math.max(0, Math.abs(y) - (h / 2 - r)), iz = Math.max(0, Math.abs(z) - (d / 2 - r));
    const l = Math.hypot(ix, iy, iz);
    if (l > 1e-6) { const k = r / l; x = Math.sign(x) * (Math.abs(x) - ix + ix * k); y = Math.sign(y) * (Math.abs(y) - iy + iy * k); z = Math.sign(z) * (Math.abs(z) - iz + iz * k); }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
/* tofu cut in cubes: silken, a little irregular */
export function tofuCubes(n, s = 0.024) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const k = s * (0.9 + Math.random() * 0.2);
    const m = new THREE.Mesh(roundBox(k, k * 0.92, k), fm('tofu'));
    m.castShadow = true; m.receiveShadow = true;
    m.rotation.y = Math.random() * TAU;
    g.add(m); g.userData.s = k;
    out.push(g);
  }
  return out;
}
/* ginger sliced into coins, the fibrous rim a shade darker */
export function gingerCoins(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const r = 0.011 + Math.random() * 0.005;
    const c = addM(g, new THREE.CylinderGeometry(r, r * 0.97, 0.0022, 14), [fm('gingerSkin'), fm('ginger'), fm('ginger')]);
    c.scale.set(1, 1, 0.75 + Math.random() * 0.3);
    out.push(g);
  }
  return out;
}
/* scallion cut into rings: green tubes and a few pale ones */
export function scallionRings(n) {
  const out = [];
  const geo = new THREE.CylinderGeometry(0.0034, 0.0034, 0.0035, 10, 1, true);
  const green = fm('scallion').clone(); green.side = THREE.DoubleSide;
  const pale = fm('scallionWhite').clone(); pale.side = THREE.DoubleSide;
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo, Math.random() < 0.2 ? pale : green);
    m.rotation.set(Math.random() * Math.PI, 0, Math.random() * Math.PI); m.castShadow = true;
    g.add(m);
    out.push(g);
  }
  return out;
}
export const bob = (t, ph, a = 0.0012) => Math.sin(t * 2.3 + ph) * a;

/* ------------------------------------------------------------------ shared station parts */

/* the kitchen's room and the station skeleton */
export function room(K, kitchen) {
  const root = new THREE.Group();
  root.add(K.buildRoom(kitchen, () => K.sizedMat('stone', 2.4, 1.1)).group);
  return root;
}
/* serveware for each kitchen: what a soup goes into. userData: top (rim height), rIn (inner
   radius at the rim), floor (inside bottom height) */
export function soupVessel(K, kitchen, r) {
  if (kitchen === 'niuti') {
    const h = r * 0.62;
    const p = K.sandPot(r, h);
    const sandM = K.mat('clay').clone(); sandM.userData.shared = false; sandM.color.setHex(0x9a8478); sandM.roughness = 0.9; sandM.clearcoat = 0.05;
    p.traverse((o) => { if (o.isMesh) o.material = sandM; });
    p.userData.top = h; p.userData.rIn = r * 0.8; p.userData.floor = 0.006 * (h / 0.15) + 0.002;
    return p;
  }
  const b = K.deepBowl(r);
  b.userData.top = 0.114 * (r / 0.106); b.userData.rIn = r * 0.92; b.userData.floor = 0.006 * (r / 0.106) + 0.002;
  return b;
}


/* ------------------------------------------------------------------ fire */

/* Flame off a wok's lip or a grill: a pool of soft glowing particles that lick up, white-gold at
   the root, orange, then a thin red at their tips, each living a third of a second. One draw call.
   update(dt, origin, strength, spread) keeps it burning while strength > 0. */
export class Flame {
  constructor(parent, n = 90) {
    this.n = n;
    this.pos = new Float32Array(n * 3); this.age = new Float32Array(n).fill(2); this.life = new Float32Array(n).fill(0.35);
    this.vel = new Float32Array(n * 3); this.size = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 900 } },
      vertexShader: `attribute float aAge; attribute float aSize; uniform float uScale; varying float vAge;
        void main(){ vAge = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float grow = aAge < 1.0 ? (0.45 + 1.1 * aAge) * (1.0 - 0.55 * aAge * aAge) : 0.0;
          gl_PointSize = aSize * grow * uScale / max(0.05, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vAge;
        void main(){ if (vAge >= 1.0) discard; vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;
          float a = smoothstep(1.0, 0.0, d); a *= a;
          vec3 c = mix(vec3(1.0, 0.92, 0.6), vec3(1.0, 0.45, 0.08), smoothstep(0.0, 0.45, vAge));
          c = mix(c, vec3(0.55, 0.08, 0.02), smoothstep(0.5, 1.0, vAge));
          gl_FragColor = vec4(c * 2.4, a * (1.0 - vAge) * 0.85); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.userData.noClip = true; this.points.userData.noAO = true;
    parent.add(this.points);
    this.i = 0; this.acc = 0;
  }
  update(dt, origin, strength = 1, spread = 0.06) {
    this.acc += dt * 260 * strength;
    while (this.acc > 1) {
      this.acc -= 1;
      const i = this.i; this.i = (this.i + 1) % this.n;
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * spread;
      this.pos[i * 3] = origin.x + Math.cos(a) * r; this.pos[i * 3 + 1] = origin.y; this.pos[i * 3 + 2] = origin.z + Math.sin(a) * r * 0.6;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.08; this.vel[i * 3 + 1] = 0.25 + Math.random() * 0.3; this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
      this.age[i] = 0; this.life[i] = 0.22 + Math.random() * 0.2; this.size[i] = 0.02 + Math.random() * 0.025;
    }
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] >= 1) continue;
      this.age[i] = Math.min(1, this.age[i] + dt / this.life[i]);
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aAge.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
}
