/* What the recipes share: the registry they add themselves to, the food materials, and the gear
   only the new dishes use (a long-handled wok, a kettle, a wok shovel, a ladle, a stream of
   liquid, tofu, ginger, scallion). The recipes are in recipes_slimshi.js (fish in liquid),
   recipes2_slimshi.js (fish cut and fried, raw, grilled) and recipes3_slimshi.js (shellfish). */

import * as THREE from 'three';
import { PACK_K_MAPS, applyCustomMap } from './customtex_slimshi.js';

export const RECIPES = {};

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bumpf = (u) => Math.sin(Math.PI * cl(u));

const ELONGATED_COOK_LOOKS = new Set(['hairtail', 'culter', 'pike', 'loach', 'burbot', 'snakehead', 'catfish']);
const DEEP_COOK_LOOKS = new Set(['bream', 'crucian', 'seabream', 'tilapia', 'bighead', 'grouper']);

function cookLookId(cOrLook = null) {
  if (!cOrLook) return 'crucian';
  if (typeof cOrLook === 'string') return cOrLook;
  return cOrLook.look || cOrLook.id || 'crucian';
}

export function fishSilhouetteClass(cOrLook = null) {
  const look = cookLookId(cOrLook);
  if (ELONGATED_COOK_LOOKS.has(look)) return 'elongated';
  if (DEEP_COOK_LOOKS.has(look)) return 'deep';
  return 'fusiform';
}

export function cookFishTuning(cOrLook = null) {
  const look = cookLookId(cOrLook);
  const cls = fishSilhouetteClass(look);
  if (cls === 'elongated') {
    return {
      look, cls,
      bodyY: 0.82, bodyYMid: 0.88, bodyYHead: 0.92,
      bodyX: 0.74, bodyXMid: 0.80, bodyXHead: 0.86,
      pedY: 0.54, pedX: 0.40, pedSpan: [0.00, 0.28],
      tailFanY: 0.34, tailFanX: 0.20, tailFork: 0.055,
      platterRatio: 1.68, platterWidthMul: 1.32,
      poseBend: 0.18, poseLift: 0.16, posePlateShift: 0.030,
      scoreSpread: 1.12
    };
  }
  if (cls === 'deep') {
    return {
      look, cls,
      bodyY: 0.88, bodyYMid: 1.02, bodyYHead: 0.92,
      bodyX: 0.76, bodyXMid: 0.84, bodyXHead: 0.86,
      pedY: 0.50, pedX: 0.36, pedSpan: [0.00, 0.30],
      tailFanY: 0.30, tailFanX: 0.18, tailFork: 0.048,
      platterRatio: 1.56, platterWidthMul: 1.22,
      poseBend: 0.14, poseLift: 0.13, posePlateShift: 0.020,
      scoreSpread: 1.05
    };
  }
  return {
    look, cls,
    bodyY: 0.84, bodyYMid: 0.94, bodyYHead: 0.91,
    bodyX: 0.76, bodyXMid: 0.84, bodyXHead: 0.87,
    pedY: 0.56, pedX: 0.42, pedSpan: [0.00, 0.30],
    tailFanY: 0.32, tailFanX: 0.19, tailFork: 0.050,
    platterRatio: 1.60, platterWidthMul: 1.26,
    poseBend: 0.15, poseLift: 0.14, posePlateShift: 0.024,
    scoreSpread: 1.08
  };
}

export function wholeFishPlatterDims(cOrLook, bodyLen, bodyWid, {
  style = 'whole',
  minRx = 0.16, maxRx = 0.40, minRz = 0.135, maxRz = 0.24
} = {}) {
  const t = cookFishTuning(cOrLook);
  const longMul = style === 'squirrel' ? 0.84 : style === 'steamer' ? 0.70 : style === 'braise' ? 0.78 : 0.76;
  const widthMul = style === 'squirrel' ? Math.max(1.34, t.platterWidthMul * 1.04) : style === 'steamer' ? Math.max(0.92, t.platterWidthMul * 0.96) : t.platterWidthMul;
  let rx = cl(bodyLen * longMul, minRx, maxRx);
  let rz = cl(bodyWid * widthMul, minRz, maxRz);
  const wantRatio = Math.max(1.52, t.platterRatio);
  if (rx / Math.max(1e-4, rz) < wantRatio) rx = cl(rz * wantRatio, minRx, maxRx);
  if (rx / Math.max(1e-4, rz) > wantRatio + 0.42) rz = cl(rx / (wantRatio + 0.30), minRz, maxRz);
  return { rx, rz, ratio: rx / Math.max(1e-4, rz), tune: t };
}

export function wholeFishPose(cOrLook, style = 'whole') {
  const t = cookFishTuning(cOrLook);
  const bendK = style === 'squirrel' ? 1.22 : style === 'braise' ? 1.08 : 1.0;
  const liftK = style === 'squirrel' ? 1.35 : style === 'steamer' ? 1.10 : 1.0;
  return {
    bend: t.poseBend * bendK,
    lift: t.poseLift * liftK,
    plateShift: t.posePlateShift,
    scoreSpread: t.scoreSpread
  };
}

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
  brushT.userData.shared = true;
  return brushT;
}

/* Silken tofu micro-pore curd maps: warm soy-ivory albedo + delicate coagulation micro-dimples */
let tofuMaps = null;
function tofuPoreMaps() {
  if (tofuMaps) return tofuMaps;
  const S = 256;
  const ca = document.createElement('canvas'); ca.width = ca.height = S;
  const ga = ca.getContext('2d');
  ga.fillStyle = '#faf5ea'; ga.fillRect(0, 0, S, S);
  const cb = document.createElement('canvas'); cb.width = cb.height = S;
  const gb = cb.getContext('2d');
  gb.fillStyle = '#c8c8c8'; gb.fillRect(0, 0, S, S);
  // Subtle soy-milk curd clouding
  for (let i = 0; i < 48; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 14 + Math.random() * 34;
    const gd = ga.createRadialGradient(x, y, 0, x, y, r);
    const warm = i % 2 ? 'rgba(244,235,216,0.22)' : 'rgba(255,253,248,0.24)';
    gd.addColorStop(0, warm); gd.addColorStop(1, 'rgba(250,245,234,0)');
    ga.fillStyle = gd; ga.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Delicate natural micro-pores on cut silken tofu faces
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const rx = 0.7 + Math.random() * 2.1, ry = rx * (0.65 + Math.random() * 0.5);
    const rot = Math.random() * TAU;
    ga.fillStyle = `rgba(228,218,198,${0.14 + Math.random() * 0.18})`;
    ga.beginPath(); ga.ellipse(x, y, rx, ry, rot, 0, TAU); ga.fill();
    const bgd = gb.createRadialGradient(x, y, 0, x, y, rx * 1.5);
    bgd.addColorStop(0, `rgba(68,68,68,${0.45 + Math.random() * 0.35})`);
    bgd.addColorStop(0.75, 'rgba(185,185,185,0.25)');
    bgd.addColorStop(1, 'rgba(200,200,200,0)');
    gb.fillStyle = bgd; gb.beginPath(); gb.arc(x, y, rx * 1.5, 0, TAU); gb.fill();
  }
  const map = new THREE.CanvasTexture(ca);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4; map.userData.shared = true;
  const bumpMap = new THREE.CanvasTexture(cb);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4; bumpMap.userData.shared = true;
  tofuMaps = { map, bumpMap };
  return tofuMaps;
}

const FM = {};
export function fm(name) {
  if (FM[name]) return FM[name];
  let m;
  switch (name) {
    case 'tofu': {
      const tm = tofuPoreMaps();
      m = new THREE.MeshPhysicalMaterial({
        color: 0xfbf7ee, map: tm.map, bumpMap: tm.bumpMap, bumpScale: 0.00048,
        roughness: 0.26, clearcoat: 0.74, clearcoatRoughness: 0.12,
        sheen: 0.55, sheenColor: new THREE.Color(0xfffdf6),
        transmission: 0.12, thickness: 0.016, ior: 1.36
      });
      applyCustomMap(m, 'map', PACK_K_MAPS.cookTofuSilken, {
        repeat: [1.4, 1.4],
        srgb: true,
        onApply: (mt) => { mt.color.setHex(0xfffcf6); }
      });
      applyCustomMap(m, 'bumpMap', PACK_K_MAPS.cookTofuSilken, {
        repeat: [1.4, 1.4],
        srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.00055; }
      });
      break;
    }
    case 'ginger': m = new THREE.MeshPhysicalMaterial({ color: 0xebd284, roughness: 0.34, clearcoat: 0.68, clearcoatRoughness: 0.16, transmission: 0.18, thickness: 0.003, map: gingerFace() }); break;
    case 'gingerThread': m = new THREE.MeshPhysicalMaterial({ color: 0xf2d882, roughness: 0.24, clearcoat: 0.86, clearcoatRoughness: 0.1, transmission: 0.28, thickness: 0.0016, ior: 1.38, sheen: 0.3, sheenColor: new THREE.Color(0xfff4c8) }); break;
    case 'gingerSkin': m = new THREE.MeshStandardMaterial({ color: 0xa47d4e, roughness: 0.78 }); break;
    case 'scallion': m = new THREE.MeshPhysicalMaterial({ color: 0x2e8f24, roughness: 0.26, clearcoat: 0.82, clearcoatRoughness: 0.14, transmission: 0.12, thickness: 0.0012, sheen: 0.45, sheenColor: new THREE.Color(0xcaff96) }); break;
    case 'scallionWhite': m = new THREE.MeshPhysicalMaterial({ color: 0xe6f2cf, roughness: 0.28, clearcoat: 0.78, clearcoatRoughness: 0.14, transmission: 0.22, thickness: 0.002 }); break;
    case 'chilliFresh': m = new THREE.MeshPhysicalMaterial({ color: 0xd61e12, roughness: 0.2, clearcoat: 0.94, clearcoatRoughness: 0.07, transmission: 0.1, thickness: 0.0015 }); break;
    case 'chilliDry': m = new THREE.MeshPhysicalMaterial({ color: 0x8e1608, roughness: 0.38, clearcoat: 0.68, clearcoatRoughness: 0.2 }); break;
    case 'pepper': m = new THREE.MeshStandardMaterial({ color: 0x6a2a14, roughness: 0.68 }); break;
    case 'garlicMince': m = new THREE.MeshPhysicalMaterial({ color: 0xf4e7c4, roughness: 0.34, clearcoat: 0.78, clearcoatRoughness: 0.12 }); break;
    case 'garlicGold': m = new THREE.MeshPhysicalMaterial({ color: 0xdca03c, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.08 }); break;
    case 'cilantro': m = new THREE.MeshPhysicalMaterial({ color: 0x358220, roughness: 0.36, side: THREE.DoubleSide, clearcoat: 0.55, sheen: 0.45, sheenColor: new THREE.Color(0xcfff9a), transmission: 0.14, thickness: 0.0006 }); break;
    case 'water': m = new THREE.MeshPhysicalMaterial({ color: 0xf4f8ff, roughness: 0.02, metalness: 0, transmission: 0.6, thickness: 0.004, ior: 1.33, transparent: true, opacity: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }); break;
    case 'milk':
      m = new THREE.MeshPhysicalMaterial({ color: 0xf7f1e3, roughness: 0.08, clearcoat: 0.92, clearcoatRoughness: 0.05, sheen: 0.35, sheenColor: new THREE.Color(0xfffdf6), transparent: true, opacity: 0.95, depthWrite: false });
      applyCustomMap(m, 'map', PACK_K_MAPS.cookLiquidMilkySoup, {
        repeat: [1.4, 1.4],
        srgb: true,
        onApply: (mt) => { mt.color.setHex(0xfffdf8); }
      });
      break;
    case 'oilBead': m = new THREE.MeshPhysicalMaterial({ color: 0xf4be44, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.015, ior: 1.47, specularIntensity: 1, transparent: true, opacity: 0.86, depthWrite: false }); break;
    case 'goji': m = new THREE.MeshPhysicalMaterial({ color: 0xd12616, roughness: 0.22, clearcoat: 0.92, clearcoatRoughness: 0.06, transmission: 0.14, thickness: 0.003 }); break;
    case 'carbonSteel':
      m = new THREE.MeshPhysicalMaterial({ color: 0x262930, roughness: 0.32, metalness: 0.82, clearcoat: 0.56, clearcoatRoughness: 0.18 });
      applyCustomMap(m, 'map', 'cook_seasoned_carbon_wok_hammered_slimshi.jpg', {
        repeat: [2.0, 2.0], srgb: true,
        onApply: (mt) => { mt.color.setHex(0xd8e0e8); }
      });
      applyCustomMap(m, 'bumpMap', 'cook_seasoned_carbon_wok_hammered_slimshi.jpg', {
        repeat: [2.0, 2.0], srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.0018; }
      });
      break;
    // polished, but not a mirror: a flat blade under a bright room otherwise reads as a white card
    case 'steelPol': m = new THREE.MeshPhysicalMaterial({ color: 0xb6bac0, roughness: 0.26, metalness: 1, clearcoat: 0.28, clearcoatRoughness: 0.16 }); break;
    // a stamped blade: brushed across, a little darker than a mirror, smudged with use
    case 'bladeSteel': m = new THREE.MeshPhysicalMaterial({ color: 0x989ca4, roughness: 0.36, roughnessMap: brushTex(), metalness: 1, clearcoat: 0.18, clearcoatRoughness: 0.28 }); break;
    case 'woodGrip': m = new THREE.MeshPhysicalMaterial({ color: 0x7c4b26, roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.3 }); break;
    case 'blackHandle': m = new THREE.MeshPhysicalMaterial({ color: 0x18191b, roughness: 0.45, clearcoat: 0.35 }); break;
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
export function roundBox(w, h, d, seg = 5, bevelFrac = 0.16) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, r = Math.min(w, h, d) * bevelFrac;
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
/* tofu cut in cubes: bevel-edged soft silken tofu with subtle custardy top cushion & micro-pore bump */
export function tofuCubes(n, s = 0.024) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const k = s * (0.92 + Math.random() * 0.16);
    const geo = roundBox(k, k * 0.9, k * (0.95 + Math.random() * 0.1), 6, 0.14);
    const pa = geo.attributes.position;
    for (let j = 0; j < pa.count; j++) {
      const x = pa.getX(j), y = pa.getY(j), z = pa.getZ(j);
      // Silken tofu settles slightly on its bottom and swells into a gentle moist pillow on top
      const uTop = cl((y + k * 0.45) / (k * 0.9));
      const dome = (1 - Math.min(1, (x * x + z * z) / (k * k * 0.25))) * 0.0009 * uTop;
      pa.setY(j, y + dome);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, fm('tofu'));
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
    const geo = new THREE.CylinderGeometry(r, r * 0.97, 0.0022, 20, 1);
    const pa = geo.attributes.position;
    for (let j = 0; j < pa.count; j++) {
      const x = pa.getX(j), z = pa.getZ(j);
      pa.setY(j, pa.getY(j) + (x * x - z * z * 0.4) * 1.4);
    }
    geo.computeVertexNormals();
    const c = addM(g, geo, [fm('gingerSkin'), fm('ginger'), fm('ginger')]);
    c.scale.set(1, 1, 0.72 + Math.random() * 0.28);
    out.push(g);
  }
  return out;
}
/* scallion cut on a slight bias into delicate emerald & jade-ivory rings with real wall thickness */
let _scalRingGeo = null;
function scallionRingGeo() {
  if (_scalRingGeo) return _scalRingGeo;
  const sh = new THREE.Shape();
  sh.absellipse(0, 0, 0.0038, 0.0029, 0, TAU, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, 0.0027, 0.0019, 0, TAU, true, 0);
  sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0018, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.00025, bevelSegments: 1, curveSegments: 16 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.0009, 0);
  g.userData.shared = true;
  _scalRingGeo = g;
  return g;
}
export function scallionRings(n) {
  const out = [];
  const geo = scallionRingGeo();
  const green = fm('scallion');
  const pale = fm('scallionWhite');
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo, Math.random() < 0.24 ? pale : green);
    m.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * TAU, (Math.random() - 0.5) * 0.35);
    const sc = 0.84 + Math.random() * 0.32;
    m.scale.set(sc, sc * (0.85 + Math.random() * 0.3), sc);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    out.push(g);
  }
  return out;
}

/* Tapered ribbon julienne builder: pinched tips, flattened blade cross-section, graceful curl */
function taperedRibbonGeo(pts, rx = 0.00085, ry = 0.00038, seg = 20, rad = 6) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const pa = g.attributes.position, ring = rad + 1;
  const c = V3(), d = V3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    curve.getPoint(u, c);
    // Taper smoothly to a fine knife-cut tip at both ends
    const taper = Math.sin(Math.PI * cl(u * 0.92 + 0.04)) * 0.78 + 0.22;
    const w = rx * taper, th = ry * taper;
    for (let j = 0; j < ring; j++) {
      const idx = i * ring + j;
      d.set(pa.getX(idx) - c.x, pa.getY(idx) - c.y, pa.getZ(idx) - c.z);
      pa.setXYZ(idx, c.x + d.x * w, c.y + d.y * th, c.z + d.z * w);
    }
  }
  g.computeVertexNormals();
  return g;
}

/* Gracefully curled emerald julienned scallion ribbons (打卷青葱丝) */
export function curledScallionRibbons(n = 14, len = 0.038) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const L = len * (0.82 + Math.random() * 0.36);
    const dir = i % 2 ? 1 : -1;
    const curlR = 0.0045 + Math.random() * 0.0045;
    const lift = 0.0018 + Math.random() * 0.0024;
    const pts = [
      V3(-L * 0.48, 0.0005, -dir * curlR * 0.9),
      V3(-L * 0.34, lift * 0.7, dir * curlR * 0.55),
      V3(-L * 0.12, lift, dir * curlR * 0.15),
      V3(L * 0.14, lift * 0.85, -dir * curlR * 0.35),
      V3(L * 0.36, lift * 0.55, -dir * curlR * 1.05),
      V3(L * 0.44, 0.0008, -dir * curlR * 0.35)
    ];
    const geo = taperedRibbonGeo(pts, 0.00085, 0.00038, 22, 6);
    const m = new THREE.Mesh(geo, i % 4 === 0 ? fm('scallionWhite') : fm('scallion'));
    m.castShadow = true; m.userData.noClip = true;
    const g = new THREE.Group(); g.userData.noClip = true; g.add(m);
    out.push(g);
  }
  return out;
}

/* Fine translucent golden ginger threads (细嫩姜丝) */
export function gingerThreads(n = 10, len = 0.032) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const L = len * (0.85 + Math.random() * 0.3);
    const bend = (Math.random() - 0.5) * 0.006;
    const arch = 0.001 + Math.random() * 0.0016;
    const pts = [
      V3(-L * 0.5, 0.0002, -bend * 0.4),
      V3(-L * 0.16, arch, bend * 0.6),
      V3(L * 0.18, arch * 0.8, bend),
      V3(L * 0.5, 0.0002, bend * 0.3)
    ];
    const geo = taperedRibbonGeo(pts, 0.00068, 0.00052, 16, 6);
    const m = new THREE.Mesh(geo, fm('gingerThread'));
    m.castShadow = true; m.userData.noClip = true;
    const g = new THREE.Group(); g.userData.noClip = true; g.add(m);
    out.push(g);
  }
  return out;
}

/* Curled crimson chili threads (红椒丝) */
export function chiliThreads(n = 8, len = 0.03) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const L = len * (0.84 + Math.random() * 0.32);
    const dir = i % 2 ? 1 : -1;
    const cR = 0.0038 + Math.random() * 0.0035;
    const pts = [
      V3(-L * 0.46, 0.0004, dir * cR * 0.7),
      V3(-L * 0.15, 0.0016, -dir * cR * 0.25),
      V3(L * 0.2, 0.0018, -dir * cR * 0.65),
      V3(L * 0.46, 0.0006, dir * cR * 0.45)
    ];
    const geo = taperedRibbonGeo(pts, 0.00075, 0.00048, 18, 6);
    const m = new THREE.Mesh(geo, fm('chilliFresh'));
    m.castShadow = true; m.userData.noClip = true;
    const g = new THREE.Group(); g.userData.noClip = true; g.add(m);
    out.push(g);
  }
  return out;
}

/* Glistening 3D lens-meniscus golden oil droplet (油花珠) geometry */
let _oilDomeGeo = null;
export function oilDropletGeo() {
  if (_oilDomeGeo) return _oilDomeGeo;
  const g = new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI * 0.5);
  g.scale(1, 0.28, 1);
  g.computeVertexNormals();
  g.userData.shared = true;
  _oilDomeGeo = g;
  return g;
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
    const h = r * 0.50;
    const p = K.sandPot(r, h);
    const sandM = K.mat('clay').clone(); sandM.userData.shared = false; sandM.color.setHex(0x8e7668); sandM.roughness = 0.86; sandM.clearcoat = 0.08;
    p.traverse((o) => { if (o.isMesh) o.material = sandM; });
    p.userData.top = h; p.userData.rIn = r * 0.82; p.userData.floor = 0.006 * (h / 0.15) + 0.002;
    return p;
  }
  // Wide, open Cantonese celadon soup tureen (宽口浅腹青瓷汤碗) so the golden-seared fish, milky broth,
  // silken tofu cubes, ruby goji berries and oil droplets sit openly in full view!
  const g = new THREE.Group(); g.name = 'deepBowl';
  const h = r * 0.44;
  const pts = [
    [0, 0.003], [r * 0.44, 0.004], [r * 0.50, 0.011], [r * 0.68, h * 0.30],
    [r * 0.84, h * 0.62], [r * 0.95, h * 0.88], [r * 1.0, h * 0.98],
    [r * 1.012, h], [r * 0.985, h * 0.99], [r * 0.92, h * 0.84],
    [r * 0.80, h * 0.56], [r * 0.62, h * 0.26], [r * 0.40, 0.013], [0, 0.011]
  ];
  const m = K.lathe(pts, 'ceramicCream', 64);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  g.userData.r = r;
  g.userData.top = h;
  g.userData.rIn = r * 0.94;
  g.userData.floor = 0.012;
  return g;
}


/* ------------------------------------------------------------------ fire */

/* Shared soft vertical + radial feathering alphaMap so gas burner crowns have ZERO polygon edges */
let _flameFeatherTex = null;
function flameFeatherAlpha() {
  if (_flameFeatherTex) return _flameFeatherTex;
  const W = 128, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const v = 1 - y / (H - 1); // 0 at base, 1 at top tip
    const vEnv = Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(v, 0.72))), 1.35) * (1 - ss(0.68, 1.0, v));
    for (let x = 0; x < W; x++) {
      const u = x / W;
      // Soft multi-port laminar scalloping around the burner circumference
      const portWave = 0.68 + 0.32 * Math.pow(0.5 + 0.5 * Math.cos(u * TAU * 18), 1.4);
      const val = Math.round(cl(vEnv * portWave, 0, 1) * 255);
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.userData.shared = true;
  _flameFeatherTex = t;
  return t;
}

let _brassBurnerMat = null, _burnerSlotMat = null;
function brassBurnerMaterials() {
  if (!_brassBurnerMat) {
    _brassBurnerMat = new THREE.MeshStandardMaterial({ color: 0xc9a252, roughness: 0.28, metalness: 0.96 });
    _brassBurnerMat.userData.shared = true;
    _burnerSlotMat = new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.65, metalness: 0.85 });
    _burnerSlotMat.userData.shared = true;
  }
  return { brass: _brassBurnerMat, dark: _burnerSlotMat };
}

/* Realistic Multi-Crown Laminar Gas Burner Flame (100% cone-free continuous feathered corona):
   - Machined CNC brass multi-port burner cap + dark port collar
   - Inner bright-cyan laminar premix corona ring + outer feathered royal-blue translucent crown
   - Smooth continuous port-scalloped alpha feathering (ZERO discrete polygon cone spikes!)
   - Subtle warm amber-orange flame tips dancing smoothly */
export function laminarGasFlame(parent, x = 0, z = 0, r = 0.075, { y = 0.024, scale = 1, withCap = true } = {}) {
  const g = new THREE.Group();
  g.name = 'laminarGasFlame';
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  g.userData.noClip = true;
  g.userData.noAO = true;

  if (withCap) {
    const { brass, dark } = brassBurnerMaterials();
    const capG = new THREE.Group();
    capG.userData.noClip = true;
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 1.02, 0.006, 40), dark);
    baseCollar.position.y = -0.002;
    const outerCap = new THREE.Mesh(new THREE.TorusGeometry(r * 0.90, Math.max(0.0030, r * 0.07), 10, 48), brass);
    outerCap.rotation.x = Math.PI / 2; outerCap.position.y = 0.002;
    const innerCap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.40, 0.0055, 32), brass);
    innerCap.position.y = 0.002;
    capG.add(baseCollar, outerCap, innerCap);
    capG.traverse((o) => { o.userData.noClip = true; });
    g.add(capG);
  }

  const U = {
    uTime: { value: 0.35 },
    uStrength: { value: 1.0 },
    uAlphaMap: { value: flameFeatherAlpha() }
  };

  const makeCoronaSheet = (rad, flareOut, hgt, ports, isInner) => {
    const pts = [];
    const NV = 14;
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      const rr = rad + flareOut * Math.pow(v, 1.15);
      const yy = 0.002 + hgt * Math.sin(Math.PI * 0.5 * Math.pow(v, 0.82));
      pts.push(new THREE.Vector2(Math.max(1e-4, rr), yy));
    }
    const geo = new THREE.LatheGeometry(pts, 72);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime,
        uStrength: U.uStrength,
        uAlphaMap: U.uAlphaMap,
        uPorts: { value: ports },
        uInner: { value: isInner ? 1.0 : 0.0 }
      },
      vertexShader: `
        uniform float uTime, uStrength, uPorts;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vVP;
        void main() {
          vUv = uv;
          vec3 p = position;
          float ang = uv.x * 6.2831853;
          float wave = sin(uTime * 13.0 + ang * 4.0) * 0.06 + cos(uTime * 19.0 - ang * 6.0) * 0.04;
          p.y *= (1.0 + wave * uv.y) * (0.35 + 0.65 * uStrength);
          p.xz *= 1.0 + wave * 0.08 * uv.y;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vVP = -mv.xyz;
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uStrength, uPorts, uInner;
        uniform sampler2D uAlphaMap;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vVP;
        void main() {
          float v = vUv.y;
          float ang = vUv.x * 6.2831853;
          float feather = texture2D(uAlphaMap, vec2(vUv.x + sin(uTime * 2.0) * 0.012, v)).r;
          float ndv = abs(dot(normalize(vN), normalize(vVP)));
          float edgeSoft = smoothstep(0.02, 0.42, ndv);
          float baseIn = smoothstep(0.0, 0.16, v);
          float tipFade = exp(-pow(max(0.0, v - 0.14) * 2.35, 2.0)) * (1.0 - smoothstep(0.78, 1.0, v));
          float portMod = mix(0.82, 1.0, feather) * (0.76 + 0.24 * (0.5 + 0.5 * cos(ang * uPorts)));
          float coreBand = smoothstep(0.04, 0.22, v) * (1.0 - smoothstep(0.24, 0.56, v));

          vec3 cyanCore = vec3(0.16, 0.86, 1.00);
          vec3 royalBlue = vec3(0.06, 0.28, 0.96);
          vec3 warmTip = vec3(1.00, 0.48, 0.10);

          vec3 col = mix(royalBlue, cyanCore, coreBand * (0.65 + 0.35 * uInner));
          float lick = smoothstep(0.54, 0.92, v) * smoothstep(0.42, 0.96, 0.5 + 0.5 * sin(uTime * 11.0 + ang * 5.0));
          col = mix(col, warmTip, lick * 0.48 * (1.0 - uInner * 0.5));

          float a = baseIn * tipFade * edgeSoft * portMod * (uInner > 0.5 ? 0.52 : 0.38) * uStrength;
          gl_FragColor = vec4(col * a * 1.45, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.userData.noClip = true;
    m.userData.noAO = true;
    return m;
  };

  g.add(makeCoronaSheet(r * 0.89, r * 0.18, Math.max(0.015, r * 0.22), 28.0, true));
  g.add(makeCoronaSheet(r * 0.91, r * 0.32, Math.max(0.022, r * 0.32), 14.0, false));
  g.add(makeCoronaSheet(r * 0.36, r * 0.10, Math.max(0.011, r * 0.16), 16.0, true));

  const haloGeo = new THREE.CircleGeometry(r * 1.32, 36);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uStrength: U.uStrength },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uStrength; varying vec2 vUv;
      void main(){
        float d = length(vUv - 0.5) * 2.0;
        float ring = exp(-pow((d - 0.62) / 0.28, 2.0)) * (1.0 - smoothstep(0.82, 1.0, d));
        float pulse = 0.94 + 0.06 * sin(uTime * 14.0);
        vec3 col = vec3(0.08, 0.42, 0.98) * ring * 0.22 * pulse * uStrength;
        gl_FragColor = vec4(col, ring * 0.18 * uStrength);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 0.003;
  halo.userData.noClip = true;
  halo.userData.noAO = true;
  g.add(halo);

  g.userData.U = U;
  g.userData.tick = (t, strength = 1) => {
    U.uTime.value = t;
    U.uStrength.value = cl(strength, 0, 1.5);
  };
  if (parent) parent.add(g);
  return g;
}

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
