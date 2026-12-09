/* Things that are not fish but end up on the hook: junk from the ditch, and the shiba
   that every bluefin hopeful lands sooner or later. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, seeded } from './core_slimshi.js';
import { customTexRecord } from './customtex_slimshi.js';
import { getActivePetId, PET_COMPANIONS } from './profile_slimshi.js';

const junkTexCache = new Map();
function canvasTex(key, w, h, draw) {
  if (junkTexCache.has(key)) return junkTexCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.shared = true;
  junkTexCache.set(key, t);
  return t;
}

const critterGeoCache = new Map();
function sharedGeo(key, make) {
  if (!critterGeoCache.has(key)) {
    const g = make();
    g.userData.shared = true;
    critterGeoCache.set(key, g);
  }
  return critterGeoCache.get(key);
}

const wet = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.5, sheenRoughness: 0.6, ...o });

export function heronFeatherTex({ srgb = true, clampEdge = false } = {}) {
  return customTexRecord('critter_heron_slate_feather_vane_slimshi.jpg', { srgb, clampEdge }).tex;
}

function crumple(geo, amt, seed = 1) {
  const r = seeded(seed);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 37 + r() * 0.5) * Math.cos(y * 29) * Math.sin(z * 31 + 1.3);
    p.setXYZ(i, x + n * amt * (r() - 0.5) * 2, y + n * amt, z + n * amt * (r() - 0.5) * 2);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildJunk(kind) {
  const g = new THREE.Group();
  if (kind === 'sock') {
    const tex = canvasTex('sock', 256, 64, (x, w, h) => {
      const r = seeded(17);
      x.fillStyle = '#c9c2b2'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#8a3b32'; x.fillRect(0, 8, w * 0.28, 8); x.fillRect(0, 24, w * 0.28, 8);
      x.fillStyle = '#6a5a48'; x.fillRect(w * 0.82, 0, w * 0.18, h);
      for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(60,50,30,${r() * 0.15})`; x.fillRect(r() * w, r() * h, 2, 2); }
    });
    const geo = sharedGeo('sock', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0, 0.0, 0.005), new THREE.Vector3(0.0, -0.08, 0.0),
        new THREE.Vector3(0.03, -0.12, 0.0), new THREE.Vector3(0.09, -0.125, 0)
      ]);
      return crumple(new THREE.TubeGeometry(curve, 40, 0.032, 14), 0.004, 3);
    });
    g.add(new THREE.Mesh(geo, wet({ map: tex, color: 0xb0aa9a })));
  } else if (kind === 'rag') {
    const tex = canvasTex('rag', 256, 256, (x, w, h) => {
      const r = seeded(29);
      x.fillStyle = '#7a8c9a'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(30,40,60,0.5)'; x.lineWidth = 6;
      for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
      for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(40,36,20,${r() * 0.12})`; x.fillRect(r() * w, r() * h, 3, 3); }
    });
    const geo = sharedGeo('rag', () => {
      const g0 = new THREE.PlaneGeometry(0.3, 0.32, 24, 24);
      const p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        const gather = (y + 0.16) / 0.32;
        p.setX(i, x * (0.35 + 0.65 * (1 - gather)));
        p.setZ(i, Math.sin(x * 40 + y * 12) * 0.02 + Math.cos(y * 30) * 0.012);
      }
      g0.computeVertexNormals();
      return g0;
    });
    const m = new THREE.Mesh(geo, wet({ map: tex, side: THREE.DoubleSide, color: 0x9aa8b2 }));
    m.position.y = -0.14;
    g.add(m);
  } else if (kind === 'bag') {
    const geo = sharedGeo('bag-body', () => {
      const g0 = crumple(new THREE.SphereGeometry(0.1, 24, 18), 0.03, 7);
      g0.scale(1, 1.5, 0.8);
      return g0;
    });
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xf2f4f0, roughness: 0.25, transparent: true, opacity: 0.72, clearcoat: 1, side: THREE.DoubleSide }));
    m.position.y = -0.12;
    const handle = new THREE.Mesh(sharedGeo('bag-handle', () => new THREE.TorusGeometry(0.03, 0.006, 6, 14)), m.material);
    handle.position.y = 0.04;
    g.add(m, handle);
  } else if (kind === 'slipper') {
    const soleGeo = sharedGeo('slipper-sole', () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.12);
      sh.bezierCurveTo(0.05, -0.12, 0.05, -0.02, 0.04, 0.04);
      sh.bezierCurveTo(0.05, 0.12, -0.05, 0.14, -0.045, 0.05);
      sh.bezierCurveTo(-0.05, -0.02, -0.05, -0.12, 0, -0.12);
      return new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3 });
    });
    const strapGeo = sharedGeo('slipper-strap', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.07, 0.02), new THREE.Vector3(0.03, 0.02, 0.045), new THREE.Vector3(0.042, -0.02, 0.02)]), 12, 0.006, 6));
    const sole = new THREE.Mesh(soleGeo, new THREE.MeshStandardMaterial({ color: 0x2e78b8, roughness: 0.7 }));
    const strapM = new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: 0.6 });
    const s1 = new THREE.Mesh(strapGeo, strapM);
    const s2 = s1.clone(); s2.scale.x = -1;
    g.add(sole, s1, s2);
    g.rotation.x = Math.PI / 2;
  } else if (kind === 'can') {
    const tex = canvasTex('can', 256, 128, (x, w, h) => {
      x.fillStyle = '#c8261e'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#f2f2f2'; x.font = '700 40px sans-serif'; x.fillText('COLA', 70, 80);
      x.strokeStyle = '#f2f2f2'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 100); x.bezierCurveTo(80, 70, 160, 120, 256, 90); x.stroke();
    });
    const geo = sharedGeo('can', () => {
      const g0 = new THREE.CylinderGeometry(0.033, 0.033, 0.12, 24, 6);
      const p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y) < 0.03) { p.setX(i, p.getX(i) * 0.8); } }
      g0.computeVertexNormals();
      return g0;
    });
    const m = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ map: tex, metalness: 0.7, roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 1, roughness: 0.25 })]);
    m.position.y = -0.07;
    g.add(m);
  } else {
    // bones: skull, spine and ribs of a fish long gone
    const bone = new THREE.MeshStandardMaterial({ color: 0xe6dfcc, roughness: 0.65 });
    const bonesGeo = sharedGeo('bones', () => {
      const parts = [];
      const spine = new THREE.CylinderGeometry(0.004, 0.003, 0.3, 6);
      spine.rotateX(Math.PI / 2);
      parts.push(spine.toNonIndexed());
      const skull = new THREE.SphereGeometry(0.035, 12, 10);
      skull.scale(0.6, 0.9, 1.4); skull.translate(0, 0, 0.17);
      parts.push(skull.toNonIndexed());
      for (let i = 0; i < 12; i++) {
        const z = 0.12 - i * 0.022;
        for (const s of [-1, 1]) {
          const rib = new THREE.TorusGeometry(0.035 - i * 0.002, 0.0018, 4, 10, Math.PI * 0.7);
          const m4 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.PI / 2, s > 0 ? Math.PI * 1.15 : Math.PI * 0.15));
          m4.setPosition(0, -0.005, z);
          rib.applyMatrix4(m4);
          parts.push(rib.toNonIndexed());
        }
      }
      const tail = new THREE.ConeGeometry(0.03, 0.05, 3);
      tail.scale(0.15, 1, 1); tail.rotateX(-Math.PI / 2); tail.translate(0, 0, -0.17);
      parts.push(tail.toNonIndexed());
      return mergeGeometries(parts, false);
    });
    g.add(new THREE.Mesh(bonesGeo, bone));
    g.rotation.x = -Math.PI / 2;
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* Kawaii Smooth-SDF plush companions (Surface Nets + Taubin + analytical normals).
   Paws rest on local y=0; neck/hip unions stay watertight. buildShiba remains the public
   entry so aquarium / dex / reveal keep working; pass a breed id to preview any unlock. */
const PET_CUSTOM_DIR = './assets_slimshi/custom_slimshi/';
const PET_FUR_NORMAL_FILE = 'pet_fur_plush_shortcoat_normal_map_slimshi.jpg';
const PET_LOOK = {
  shiba: {
    type: 'dog', coat: 0xc47a38, sheen: 0xf2c08a, cream: 0xf6ead6,
    irisL: 0x3a2412, irisR: 0x3a2412, ear: 'tri', tail: 'curl', acc: 'bell',
    bodyRx: 0.092, bodyRy: 0.086, bodyRz: 0.132, bodyY: 0.164, bodyZ: 0.016,
    chubby: 0.014, ruff: 0, legH: 0.148, pawR: 0.031, neckY: 0.298, headZ: 0.108,
    headS: 1.02, sminK: 0.028, furFile: null, collar: 0xb3352a, paint: 'shiba'
  },
  calico: {
    type: 'cat', coat: 0xf7f1ea, sheen: 0xffe6c8, cream: 0xfffaf4,
    irisL: 0x3a8adf, irisR: 0xe0a028, ear: 'cat', tail: 's', acc: 'omamori',
    bodyRx: 0.090, bodyRy: 0.084, bodyRz: 0.118, bodyY: 0.152, bodyZ: 0.012,
    chubby: 0.022, ruff: 0, legH: 0.132, pawR: 0.028, neckY: 0.286, headZ: 0.100,
    headS: 1.06, sminK: 0.030, furFile: 'pet_fur_calico_tricolor_seamless_uv_slimshi.jpg',
    collar: 0x8e1c24, paint: 'calico'
  },
  corgi: {
    type: 'dog', coat: 0xd4923a, sheen: 0xf3cc84, cream: 0xfff4e4,
    irisL: 0x4a2a12, irisR: 0x4a2a12, ear: 'tri', tail: 'stub', acc: 'sailor',
    bodyRx: 0.086, bodyRy: 0.058, bodyRz: 0.175, bodyY: 0.102, bodyZ: 0.004,
    chubby: 0.012, ruff: 0.018, legH: 0.078, pawR: 0.028, neckY: 0.208, headZ: 0.142,
    headS: 1.04, sminK: 0.020, furFile: 'pet_fur_corgi_sable_fawn_uv_slimshi.jpg',
    collar: 0x1c3568, paint: 'corgi'
  },
  orangecat: {
    type: 'cat', coat: 0xf08c2e, sheen: 0xffd28a, cream: 0xfff4e0,
    irisL: 0xe8a428, irisR: 0xe8a428, ear: 'cat', tail: 's', acc: 'hat',
    bodyRx: 0.102, bodyRy: 0.096, bodyRz: 0.124, bodyY: 0.158, bodyZ: 0.010,
    chubby: 0.034, ruff: 0, legH: 0.118, pawR: 0.032, neckY: 0.292, headZ: 0.096,
    headS: 1.10, sminK: 0.034, furFile: null,
    collar: 0xc45a28, paint: 'ginger', point: 0xe87828
  },
  samoyed: {
    type: 'dog', coat: 0xf6f3ec, sheen: 0xffffff, cream: 0xffffff,
    irisL: 0x1a120e, irisR: 0x1a120e, ear: 'tri', tail: 'plume', acc: 'scarf',
    bodyRx: 0.100, bodyRy: 0.092, bodyRz: 0.130, bodyY: 0.168, bodyZ: 0.010,
    chubby: 0.016, ruff: 0.035, legH: 0.148, pawR: 0.032, neckY: 0.318, headZ: 0.108,
    headS: 1.10, sminK: 0.030, furFile: 'pet_fur_samoyed_cloud_white_uv_slimshi.jpg',
    collar: 0xb83a4a, paint: 'samoyed'
  },
  siamese: {
    type: 'cat', coat: 0xf2e4d0, sheen: 0xffeedc, cream: 0xfff6ea,
    irisL: 0x2a6adf, irisR: 0x2a6adf, ear: 'cat', tail: 's', acc: 'knit',
    bodyRx: 0.082, bodyRy: 0.078, bodyRz: 0.122, bodyY: 0.160, bodyZ: 0.014,
    chubby: 0.006, ruff: 0, legH: 0.150, pawR: 0.026, neckY: 0.302, headZ: 0.112,
    headS: 0.96, sminK: 0.022, furFile: 'pet_fur_siamese_cream_seal_uv_slimshi.jpg',
    collar: 0xc45a3a, paint: 'siamese', point: 0x5a3a28
  }
};

function hexRgb(hex) {
  const n = hex >>> 0;
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function sminPoly(a, b, k) {
  if (!(k > 1e-6)) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function sdSphere(px, py, pz, r) { return Math.hypot(px, py, pz) - r; }
function sdEllipsoid(px, py, pz, rx, ry, rz) {
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k0 * (k0 - 1) / Math.max(1e-6, k1);
}
function sdCapsule(px, py, pz, ax, ay, az, bx, by, bz, r) {
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const den = bax * bax + bay * bay + baz * baz + 1e-9;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / den));
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r;
}

function sdfSurfaceNets(sdf, bmin, bmax, res, colorFn) {
  const nx = res[0] | 0, ny = res[1] | 0, nz = res[2] | 0;
  const dx = (bmax[0] - bmin[0]) / nx, dy = (bmax[1] - bmin[1]) / ny, dz = (bmax[2] - bmin[2]) / nz;
  const sx = nx + 1, sy = ny + 1, sz = nz + 1;
  const grid = new Float32Array(sx * sy * sz);
  const gi = (i, j, k) => i + sx * (j + sy * k);
  for (let k = 0; k < sz; k++) {
    const z = bmin[2] + k * dz;
    for (let j = 0; j < sy; j++) {
      const y = bmin[1] + j * dy;
      for (let i = 0; i < sx; i++) grid[gi(i, j, k)] = sdf(bmin[0] + i * dx, y, z);
    }
  }
  const cellV = new Int32Array(nx * ny * nz).fill(-1);
  const ci = (i, j, k) => i + nx * (j + ny * k);
  const pos = [], nrm = [], col = [], idx = [];
  const EDGES = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const eps = Math.min(dx, dy, dz) * 0.45;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let nIn = 0;
    const vs = new Float32Array(8);
    for (let c = 0; c < 8; c++) {
      vs[c] = grid[gi(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
      if (vs[c] < 0) nIn++;
    }
    if (!nIn || nIn === 8) continue;
    let ax = 0, ay = 0, az = 0, cnt = 0;
    for (let e = 0; e < 12; e++) {
      const a = EDGES[e][0], b = EDGES[e][1], va = vs[a], vb = vs[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      ax += (a & 1) + t * ((b & 1) - (a & 1));
      ay += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
      az += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1));
      cnt++;
    }
    if (!cnt) continue;
    const px = bmin[0] + (i + ax / cnt) * dx;
    const py = bmin[1] + (j + ay / cnt) * dy;
    const pz = bmin[2] + (k + az / cnt) * dz;
    cellV[ci(i, j, k)] = pos.length / 3;
    pos.push(px, py, pz);
    const gx = sdf(px + eps, py, pz) - sdf(px - eps, py, pz);
    const gy = sdf(px, py + eps, pz) - sdf(px, py - eps, pz);
    const gz = sdf(px, py, pz + eps) - sdf(px, py, pz - eps);
    const gl = Math.hypot(gx, gy, gz) || 1;
    nrm.push(gx / gl, gy / gl, gz / gl);
    const rgb = colorFn ? colorFn(px, py, pz) : [1, 1, 1];
    col.push(rgb[0], rgb[1], rgb[2]);
  }
  const indexOf = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) ? -1 : cellV[ci(i, j, k)];
  const pushQuad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) { idx.push(a, c, b, a, d, c); } else { idx.push(a, b, c, a, c, d); }
  };
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    if (i < nx && j > 0 && k > 0) {
      const g0 = grid[gi(i, j, k)], g1 = grid[gi(i + 1, j, k)];
      if ((g0 < 0) !== (g1 < 0)) {
        pushQuad(indexOf(i, j - 1, k - 1), indexOf(i, j, k - 1), indexOf(i, j, k), indexOf(i, j - 1, k), g0 > 0);
      }
    }
    if (j < ny && i > 0 && k > 0) {
      const g0 = grid[gi(i, j, k)], g1 = grid[gi(i, j + 1, k)];
      if ((g0 < 0) !== (g1 < 0)) {
        pushQuad(indexOf(i - 1, j, k - 1), indexOf(i - 1, j, k), indexOf(i, j, k), indexOf(i, j, k - 1), g0 > 0);
      }
    }
    if (k < nz && i > 0 && j > 0) {
      const g0 = grid[gi(i, j, k)], g1 = grid[gi(i, j, k + 1)];
      if ((g0 < 0) !== (g1 < 0)) {
        pushQuad(indexOf(i - 1, j - 1, k), indexOf(i, j - 1, k), indexOf(i, j, k), indexOf(i - 1, j, k), g0 > 0);
      }
    }
  }
  if (!pos.length || !idx.length) {
    const g = new THREE.SphereGeometry(0.04, 10, 8);
    g.userData.shared = true;
    return g;
  }
  taubinSmooth(pos, idx, 7, 0.31, -0.33);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const gx = sdf(x + eps, y, z) - sdf(x - eps, y, z);
    const gy = sdf(x, y + eps, z) - sdf(x, y - eps, z);
    const gz = sdf(x, y, z + eps) - sdf(x, y, z - eps);
    const gl = Math.hypot(gx, gy, gz) || 1;
    const vx = n.getX(i), vy = n.getY(i), vz = n.getZ(i);
    n.setXYZ(i, vx * 0.35 + gx / gl * 0.65, vy * 0.35 + gy / gl * 0.65, vz * 0.35 + gz / gl * 0.65);
  }
  geo.normalizeNormals();
  const box = new THREE.Box3().setFromBufferAttribute(geo.attributes.position);
  const size = new THREE.Vector3(); box.getSize(size);
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - box.min.x) / Math.max(1e-4, size.x) * 1.8 + p.getZ(i) * 2.2;
    uv[i * 2 + 1] = (p.getY(i) - box.min.y) / Math.max(1e-4, size.y) * 1.6 + p.getZ(i) * 0.8;
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.userData.shared = true;
  return geo;
}

function taubinSmooth(pos, idx, iters, lambda, mu) {
  const n = pos.length / 3;
  const adj = Array.from({ length: n }, () => []);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    adj[a].push(b, c); adj[b].push(a, c); adj[c].push(a, b);
  }
  const step = (amt) => {
    const nx = new Float32Array(pos.length);
    for (let i = 0; i < n; i++) {
      const nbr = adj[i];
      if (!nbr.length) { nx[i * 3] = pos[i * 3]; nx[i * 3 + 1] = pos[i * 3 + 1]; nx[i * 3 + 2] = pos[i * 3 + 2]; continue; }
      let sx = 0, sy = 0, sz = 0, c = 0;
      const seen = new Set();
      for (const j of nbr) {
        if (seen.has(j)) continue;
        seen.add(j); c++;
        sx += pos[j * 3]; sy += pos[j * 3 + 1]; sz += pos[j * 3 + 2];
      }
      const lx = sx / c - pos[i * 3], ly = sy / c - pos[i * 3 + 1], lz = sz / c - pos[i * 3 + 2];
      nx[i * 3] = pos[i * 3] + lx * amt;
      nx[i * 3 + 1] = pos[i * 3 + 1] + ly * amt;
      nx[i * 3 + 2] = pos[i * 3 + 2] + lz * amt;
    }
    for (let i = 0; i < nx.length; i++) pos[i] = nx[i];
  };
  for (let i = 0; i < iters; i++) { step(lambda); step(mu); }
}

function projectSdfPoint(sdf, x, y, z, push = 0.012) {
  let nx = 0, ny = 1, nz = 0;
  for (let i = 0; i < 8; i++) {
    const d = sdf(x, y, z);
    const gx = sdf(x + 0.0025, y, z) - sdf(x - 0.0025, y, z);
    const gy = sdf(x, y + 0.0025, z) - sdf(x, y - 0.0025, z);
    const gz = sdf(x, y, z + 0.0025) - sdf(x, y, z - 0.0025);
    const gl = Math.hypot(gx, gy, gz) || 1;
    nx = gx / gl; ny = gy / gl; nz = gz / gl;
    x -= nx * d; y -= ny * d; z -= nz * d;
  }
  return { x: x + nx * push, y: y + ny * push, z: z + nz * push, nx, ny, nz };
}

function bodySdfFor(look) {
  const k = look.sminK, ch = look.chubby, ruff = look.ruff;
  return (x, y, z) => {
    let d = sdEllipsoid(x, y - look.bodyY, z - look.bodyZ, look.bodyRx + ch, look.bodyRy + ch * 0.6, look.bodyRz);
    d = sminPoly(d, sdSphere(x, y - look.bodyY * 0.94, z - look.bodyZ - look.bodyRz * 0.48, look.bodyRx * 0.55 + ch), k);
    d = sminPoly(d, sdSphere(x, y - look.bodyY * 0.90, z - look.bodyZ + look.bodyRz * 0.52, look.bodyRx * 0.48 + ch * 0.5), k);
    d = sminPoly(d, sdCapsule(x, y, z, 0, look.bodyY + look.bodyRy * 0.28, look.bodyZ + look.bodyRz * 0.18, 0, look.neckY + 0.01, look.headZ * 0.22, 0.038 + ch * 0.25), k);
    if (ruff > 0) d = sminPoly(d, sdSphere(x, y - look.neckY * 0.88, z - look.headZ * 0.08, 0.055 + ruff), k);
    if (look.paint === 'corgi') d = sminPoly(d, sdSphere(x, y - look.bodyY * 0.62, z + look.bodyRz * 0.78, 0.042 + ch), k);
    return d;
  };
}
function headSdfFor(look) {
  const k = look.sminK, s = look.headS, ch = look.chubby, isCat = look.type === 'cat';
  const crx = (isCat ? 0.068 : 0.072) * s + ch;
  const cry = (isCat ? 0.062 : 0.066) * s + ch * 0.5;
  const crz = (isCat ? 0.070 : 0.076) * s;
  return (x, y, z) => {
    let d = sdEllipsoid(x, y - 0.016, z - 0.006, crx, cry, crz);
    d = sminPoly(d, sdSphere(x - crx * 0.62, y - 0.002, z - crz * 0.48, crx * 0.42 + ch), k);
    d = sminPoly(d, sdSphere(x + crx * 0.62, y - 0.002, z - crz * 0.48, crx * 0.42 + ch), k);
    const mz = isCat ? 0.032 : 0.040;
    d = sminPoly(d, sdEllipsoid(x, y + 0.006, z - crz * 0.88, mz * (isCat ? 0.82 : 1.05), mz * 0.68, mz * (isCat ? 0.90 : 1.10)), k * 0.72);
    d = sminPoly(d, sdSphere(x, y + 0.028, z - crz * 0.22, 0.032 + ch * 0.4), k);
    return d;
  };
}
function pawSdfFor(look) {
  const r = look.pawR;
  return (x, y, z) => {
    let d = sdEllipsoid(x, y - r * 0.92, z - r * 0.15, r * 1.05, r * 0.72, r * 1.22);
    d = sminPoly(d, sdSphere(x, y - r * 0.55, z - r * 0.85, r * 0.42), 0.012);
    for (const t of [-0.55, 0, 0.55]) d = sminPoly(d, sdSphere(x - t * r * 0.7, y - r * 0.42, z - r * 1.05, r * 0.28), 0.01);
    return d;
  };
}

function paintCoat(look, part, x, y, z) {
  const coat = hexRgb(look.coat), cream = hexRgb(look.cream), sheen = hexRgb(look.sheen);
  const point = look.point ? hexRgb(look.point) : coat;
  const n1 = Math.sin(x * 17.3 + z * 13.1) * Math.cos(y * 11.7 + x * 7.2);
  const n2 = Math.sin(x * 9.4 + y * 8.1 + z * 12.6);
  if (look.paint === 'shiba') {
    if (part === 'head' && z > 0.02 && Math.abs(x) < 0.055 && y < 0.03) return cream;
    if (part === 'head' && Math.hypot(x, y - 0.05, z - 0.05) < 0.028) return cream;
    if (part === 'body' && z > 0.02 && y < look.bodyY + 0.02) return cream;
    if (part === 'paw' || (part === 'leg' && y < 0.07)) return cream;
    return mixRgb(coat, sheen, 0.12 + n1 * 0.08);
  }
  if (look.paint === 'calico') {
    if (n1 > 0.38) return hexRgb(0xe09038);
    if (n1 < -0.44 || (n2 > 0.50 && z < 0.02)) return hexRgb(0x2c2420);
    return hexRgb(0xfff8f2);
  }
  if (look.paint === 'corgi') {
    if (part === 'head' && Math.abs(x) < 0.03 && z > 0.02 && y > -0.01) return cream;
    if (part === 'body' && (y < look.bodyY * 0.7 || z > 0.04)) return cream;
    if (part === 'paw' || part === 'leg') return cream;
    if (part === 'body' && z < -look.bodyRz * 0.35) return cream;
    return mixRgb(coat, sheen, 0.1);
  }
  if (look.paint === 'ginger') {
    const stripe = hexRgb(0xc45a12);
    const tabby = 0.5 + 0.5 * Math.sin(x * 30 + z * 8.5) * Math.cos(y * 18 + x * 6);
    let c = mixRgb(coat, stripe, tabby * 0.52);
    c = mixRgb(c, sheen, 0.10 + n1 * 0.06);
    if (part === 'head' && y > 0.012 && Math.abs(x) < 0.05 && z > -0.01) {
      const m = Math.abs(Math.abs(x) * 22 - (y - 0.026) * 13);
      if (m < 0.42 || Math.abs(x) < 0.0065) c = mixRgb(stripe, coat, 0.18);
    }
    if (part === 'head' && z > 0.02 && Math.abs(x) < 0.042 && y < 0.01) return cream;
    if (part === 'body' && z > 0.038 && y < look.bodyY * 0.92) return cream;
    if (part === 'paw' || (part === 'leg' && y < 0.055)) return cream;
    return c;
  }
  if (look.paint === 'samoyed') return mixRgb(cream, sheen, 0.18 + n1 * 0.06);
  if (look.paint === 'siamese') {
    if (part === 'head' && (y > 0.03 || z > 0.06 || Math.hypot(x, y + 0.01) > 0.055)) return mixRgb(point, coat, 0.22);
    if (part === 'paw' || (part === 'leg' && y < 0.06) || part === 'tail') return point;
    return mixRgb(cream, coat, 0.25);
  }
  return coat;
}

const petTexCache = new Map();
function petCustomTex(file, { srgb = true, repeat = [2.2, 1.7] } = {}) {
  const key = `${file}|${srgb}|${repeat[0]}|${repeat[1]}`;
  if (petTexCache.has(key)) return petTexCache.get(key);
  const t = new THREE.TextureLoader().load(`${PET_CUSTOM_DIR}${file}`);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  t.userData.shared = true;
  petTexCache.set(key, t);
  return t;
}
function sesameFurTex() {
  return canvasTex('pet-sesame-fur', 256, 256, (x, w, h) => {
    const r = seeded(11);
    x.fillStyle = '#c47a38'; x.fillRect(0, 0, w, h);
    const ug = x.createRadialGradient(w * 0.5, h * 0.72, 8, w * 0.5, h * 0.72, w * 0.55);
    ug.addColorStop(0, '#f3e6d0'); ug.addColorStop(1, 'rgba(196,122,56,0)');
    x.fillStyle = ug; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      x.fillStyle = `rgba(90,50,20,${r() * 0.16})`;
      x.fillRect(r() * w, r() * h, 2, 2);
    }
  });
}

function plushMat(look, key) {
  const grain = (look.paint === 'calico' || look.paint === 'samoyed' || look.paint === 'ginger')
    ? null
    : (look.furFile ? petCustomTex(look.furFile, { srgb: true, repeat: [1.8, 1.4] }) : sesameFurTex());
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: grain || undefined, vertexColors: true,
    roughness: 0.74, sheen: 1, sheenColor: new THREE.Color(look.sheen), sheenRoughness: 0.48,
    clearcoat: 0.10, clearcoatRoughness: 0.72
  });
  m.color.setRGB(look.paint === 'ginger' ? 1.28 : 1.22, look.paint === 'ginger' ? 1.10 : 1.16, look.paint === 'ginger' ? 0.88 : 1.10);
  const nrm = petCustomTex(PET_FUR_NORMAL_FILE, { srgb: false, repeat: [2.6, 2.0] });
  m.normalMap = nrm;
  m.normalScale = new THREE.Vector2(0.18, 0.18);
  m.customProgramCacheKey = () => `pet-plush-rim-${key}`;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
        float petRim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6);
        outgoingLight += vec3(0.20, 0.17, 0.14) * petRim;
      }
      #include <opaque_fragment>`
    );
  };
  return m;
}

function lathePts(pairs) {
  return pairs.map(([x, y]) => new THREE.Vector2(Math.max(0.0008, x), y));
}

function flattenPawGeo(geo) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
  p.needsUpdate = true;
  return geo;
}

export function buildPet(petId) {
  const id = (petId && PET_LOOK[petId]) ? petId : (getActivePetId() || 'shiba');
  const look = PET_LOOK[id] || PET_LOOK.shiba;
  const isCat = look.type === 'cat';
  const def = PET_COMPANIONS[id] || PET_COMPANIONS.shiba;
  const g = new THREE.Group();
  g.userData.petId = id;
  g.userData.speciesType = look.type;
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  const tan = plushMat(look, id);
  const tanSolid = tan.clone();
  tanSolid.vertexColors = false;
  tanSolid.color = new THREE.Color(look.coat);
  const cream = new THREE.MeshPhysicalMaterial({
    color: look.cream, roughness: 0.78, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.5
  });
  const pointMat = look.point
    ? new THREE.MeshPhysicalMaterial({ color: look.point, roughness: 0.7, sheen: 0.8, sheenColor: new THREE.Color(0x8a5a3a) })
    : tan;
  const dark = new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.28 });
  const pink = new THREE.MeshPhysicalMaterial({ color: 0xf2a8a0, roughness: 0.42, clearcoat: 0.55 });
  const tongueMat = new THREE.MeshPhysicalMaterial({ color: 0xe06a6a, roughness: 0.35, clearcoat: 1 });
  const collarMat = new THREE.MeshStandardMaterial({ color: look.collar, roughness: 0.5 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.22, metalness: 0.9 });
  const padMat = new THREE.MeshPhysicalMaterial({ color: 0xe88990, roughness: 0.4, clearcoat: 0.4 });
  const blushMat = new THREE.MeshPhysicalMaterial({ color: 0xf4a0a8, roughness: 0.55, transparent: true, opacity: 0.38, depthWrite: false });

  const sg = (k, fn) => sharedGeo('pet-' + k, fn);
  const addTo = (parent, geo, mat, p, s = [1, 1, 1], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...s); m.rotation.set(...r);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const bodySdf = bodySdfFor(look);
  const headSdf = headSdfFor(look);
  const pawSdf = pawSdfFor(look);
  const bodyGeo = sg('sdf-body-' + id, () => sdfSurfaceNets(
    bodySdf,
    [-look.bodyRx - 0.14, 0.01, -look.bodyRz - 0.16],
    [look.bodyRx + 0.14, look.neckY + 0.10, look.bodyRz + 0.18],
    [26, 20, 28],
    (x, y, z) => paintCoat(look, 'body', x, y, z)
  ));
  addTo(bodyPivot, bodyGeo, tan, [0, 0, 0]);

  const collarY = look.neckY - 0.012;
  const collarZ = look.headZ * 0.28;
  addTo(bodyPivot, sg('col', () => new THREE.TorusGeometry(0.072, 0.012, 10, 24)), collarMat, [0, collarY, collarZ], [1, 1, 1.08], [Math.PI * 0.46, 0, 0]);
  let bell = addTo(bodyPivot, sg('bel', () => new THREE.SphereGeometry(0.016, 12, 10)), metalMat, [0, collarY - 0.018, collarZ + 0.078]);

  if (look.acc === 'omamori') {
    const charm = addTo(bodyPivot, sg('oma', () => new THREE.BoxGeometry(0.032, 0.044, 0.012)), new THREE.MeshStandardMaterial({ color: 0xb01c28, roughness: 0.45 }), [0, collarY - 0.04, collarZ + 0.09]);
    addTo(charm, sg('oma-knot', () => new THREE.TorusGeometry(0.008, 0.0025, 6, 10)), metalMat, [0, 0.026, 0]);
    addTo(charm, sg('oma-tassel', () => new THREE.BoxGeometry(0.012, 0.028, 0.004)), new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.4 }), [0, -0.03, 0]);
    bell = charm;
  } else if (look.acc === 'sailor') {
    const ker = addTo(bodyPivot, sg('sail', () => new THREE.ConeGeometry(0.08, 0.046, 4)), new THREE.MeshStandardMaterial({ color: 0x1c3568, roughness: 0.55, side: THREE.DoubleSide }), [0, collarY - 0.01, collarZ + 0.07], [1.15, 0.7, 0.5], [0.55, 0, 0]);
    addTo(ker, sg('sail-flap', () => new THREE.PlaneGeometry(0.048, 0.065)), new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.5, side: THREE.DoubleSide }), [0, -0.036, 0.01]);
    bell = ker;
  } else if (look.acc === 'scarf') {
    const scarf = addTo(bodyPivot, sg('scarf', () => new THREE.TorusGeometry(0.078, 0.02, 8, 20)), new THREE.MeshStandardMaterial({ color: 0xb83a4a, roughness: 0.62 }), [0, collarY, collarZ], [1.05, 1, 1.12], [Math.PI * 0.42, 0, 0]);
    addTo(scarf, sg('scarf-end', () => new THREE.BoxGeometry(0.038, 0.09, 0.012)), new THREE.MeshStandardMaterial({ color: 0xc44a58, roughness: 0.6 }), [0.04, -0.055, 0.02], [1, 1, 1], [0.3, 0, 0.2]);
    bell = scarf;
  } else if (look.acc === 'knit') {
    const knit = addTo(bodyPivot, sg('knit', () => new THREE.TorusGeometry(0.07, 0.016, 8, 18)), new THREE.MeshStandardMaterial({ color: look.collar, roughness: 0.68 }), [0, collarY, collarZ], [1, 1, 1.08], [Math.PI * 0.44, 0, 0]);
    bell = knit;
  }

  if (id === 'shiba') {
    const buoy = addTo(bodyPivot, sg('buoy', () => new THREE.TorusGeometry(0.034, 0.009, 8, 16)), new THREE.MeshStandardMaterial({ color: 0xd92c2c, roughness: 0.45 }), [0.09, look.bodyY + 0.02, -0.02], [1, 1, 1], [0.6, 0.4, 0.2]);
    addTo(buoy, sg('buoy-w', () => new THREE.TorusGeometry(0.034, 0.005, 6, 16, Math.PI * 0.4)), new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.5 }), [0, 0, 0]);
  }

  const pawGeo = sg('sdf-paw-' + id, () => flattenPawGeo(sdfSurfaceNets(
    pawSdf,
    [-look.pawR * 1.7, -0.004, -look.pawR * 1.9],
    [look.pawR * 1.7, look.pawR * 2.1, look.pawR * 1.7],
    [12, 10, 12],
    (x, y, z) => paintCoat(look, 'paw', x, y, z)
  )));
  const capGeo = sg('legcap-' + id, () => new THREE.CapsuleGeometry(look.pawR * 0.78, Math.max(0.02, look.legH - look.pawR * 2.1), 6, 10));
  const haunchGeo = sg('haunch-' + id, () => new THREE.SphereGeometry(look.pawR * 1.65, 14, 12));
  const frontLegs = [], hindLegs = [];
  const hipX = look.bodyRx * 0.58;
  const frontZ = look.bodyZ + look.bodyRz * 0.38;
  const hindZ = look.bodyZ - look.bodyRz * 0.42;
  for (const s of [-1, 1]) {
    const fPivot = new THREE.Group();
    fPivot.position.set(s * hipX, 0, frontZ);
    bodyPivot.add(fPivot);
    addTo(fPivot, capGeo, (look.point && isCat) ? pointMat : tanSolid, [0, look.pawR + (look.legH - look.pawR * 2.1) * 0.5, 0.01], [1, 1, 1], [0.12, 0, 0]);
    addTo(fPivot, pawGeo, tan, [0, 0, 0.012]);
    addTo(fPivot, sg('pad', () => new THREE.SphereGeometry(0.011, 8, 6)), padMat, [0, 0.006, 0.018], [1.35, 0.4, 1.1]);
    frontLegs.push(fPivot);

    const hPivot = new THREE.Group();
    hPivot.position.set(s * (hipX + (id === 'corgi' ? 0.012 : 0)), 0, hindZ - (id === 'corgi' ? 0.02 : 0));
    bodyPivot.add(hPivot);
    addTo(hPivot, haunchGeo, tanSolid, [0, look.legH * 0.82, 0], [0.9, 0.85, 1.12]);
    addTo(hPivot, capGeo, look.point && isCat ? pointMat : tanSolid, [0, look.pawR + (look.legH - look.pawR * 2.1) * 0.42, 0.01], [0.92, 0.85, 0.95], [0.18, 0, 0]);
    addTo(hPivot, pawGeo, tan, [0, 0, 0.01], [0.95, 1, 1.05]);
    hindLegs.push(hPivot);
  }

  const head = new THREE.Group();
  head.position.set(0, look.neckY, look.headZ);
  bodyPivot.add(head);
  const headGeo = sg('sdf-head-' + id, () => sdfSurfaceNets(
    headSdf,
    [-0.14, -0.09, -0.12],
    [0.14, 0.13, 0.14],
    [22, 20, 22],
    (x, y, z) => paintCoat(look, 'head', x, y, z)
  ));
  addTo(head, headGeo, tan, [0, 0, 0]);

  const noseP = projectSdfPoint(headSdf, 0, 0.004, 0.082, 0.006);
  addTo(head, sg('nose', () => new THREE.ConeGeometry(0.012, 0.016, 3)), dark, [noseP.x, noseP.y, noseP.z], [1.15, 0.7, 0.85], [Math.PI * 0.55, 0, 0]);
  const smileP = projectSdfPoint(headSdf, 0, -0.012, 0.072, 0.004);
  addTo(head, sg('smile', () => new THREE.TorusGeometry(0.016, 0.0032, 6, 12, Math.PI)), dark, [smileP.x, smileP.y, smileP.z], [1, 1, 1], [0.15, 0, Math.PI]);
  const tongue = addTo(head, sg('tongue', () => new THREE.SphereGeometry(0.015, 10, 8)), tongueMat, [0, smileP.y - 0.016, smileP.z - 0.002], [1, isCat ? 0.15 : 0.48, 0.85]);
  tongue.visible = !isCat;
  addTo(head, sg('blush', () => new THREE.SphereGeometry(0.018, 10, 8)), blushMat, [-0.048, -0.006, 0.05], [1.1, 0.55, 0.5]);
  addTo(head, sg('blush', () => new THREE.SphereGeometry(0.018, 10, 8)), blushMat, [0.048, -0.006, 0.05], [1.1, 0.55, 0.5]);
  addTo(head, sg('brow', () => new THREE.SphereGeometry(0.014, 8, 6)), cream, [-0.032, 0.042, 0.055], [1.25, 0.45, 0.5]);
  addTo(head, sg('brow', () => new THREE.SphereGeometry(0.014, 8, 6)), cream, [0.032, 0.042, 0.055], [1.25, 0.45, 0.5]);

  const eyeGeo = sg('eye-ball', () => new THREE.SphereGeometry(0.016, 16, 12));
  const irisGeo = sg('eye-iris', () => new THREE.SphereGeometry(0.011, 14, 10));
  const pupilGeo = sg('eye-pupil', () => new THREE.SphereGeometry(0.0055, 10, 8));
  const corneaGeo = sg('eye-cornea', () => new THREE.SphereGeometry(0.017, 14, 10));
  const glintGeo = sg('eye-glint', () => new THREE.SphereGeometry(0.0038, 8, 6));
  const sclera = new THREE.MeshPhysicalMaterial({ color: 0xf8f6f2, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 });
  const corneaMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transmission: 0.55, thickness: 0.02, ior: 1.38, transparent: true, opacity: 0.22, clearcoat: 1 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const makeEye = (sx, irisHex) => {
    const hint = projectSdfPoint(headSdf, sx * 0.034, 0.020, 0.052, 0.008);
    const wrap = new THREE.Group();
    wrap.position.set(hint.x, hint.y, hint.z);
    wrap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(hint.nx, hint.ny, hint.nz).normalize());
    head.add(wrap);
    addTo(wrap, eyeGeo, sclera, [0, 0, 0], [0.88, 0.88, 0.68]);
    const irisM = new THREE.MeshPhysicalMaterial({ color: irisHex, roughness: 0.2, clearcoat: 0.65, emissive: new THREE.Color(irisHex), emissiveIntensity: 0.08 });
    addTo(wrap, irisGeo, irisM, [0, 0, 0.005], [1, 1, 0.55]);
    addTo(wrap, pupilGeo, dark, [0, 0, 0.01], [isCat ? 0.68 : 1, 1, 0.45]);
    addTo(wrap, corneaGeo, corneaMat, [0, 0, 0.002], [1, 1, 0.78]);
    addTo(wrap, glintGeo, glintMat, [-0.0045, 0.0055, 0.014]);
    addTo(wrap, glintGeo, glintMat, [0.0035, -0.002, 0.0135], [0.55, 0.55, 0.55]);
    return wrap;
  };
  makeEye(-1, look.irisL);
  makeEye(1, look.irisR);

  const ears = [];
  const earOuter = sg(isCat ? 'ear-cat' : 'ear-dog', () => {
    const geo = new THREE.LatheGeometry(lathePts(isCat
      ? [[0.001, 0.10], [0.018, 0.09], [0.032, 0.05], [0.028, 0.01], [0.001, 0]]
      : [[0.001, 0.085], [0.028, 0.07], [0.042, 0.03], [0.032, 0.0], [0.001, -0.01]]
    ), 14);
    geo.computeVertexNormals();
    return geo;
  });
  const earInner = sg(isCat ? 'ear-cat-in' : 'ear-dog-in', () => {
    const geo = new THREE.LatheGeometry(lathePts(isCat
      ? [[0.001, 0.07], [0.012, 0.062], [0.02, 0.03], [0.001, 0]]
      : [[0.001, 0.055], [0.016, 0.045], [0.024, 0.015], [0.001, 0]]
    ), 12);
    geo.computeVertexNormals();
    return geo;
  });
  for (const s of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(s * (isCat ? 0.052 : 0.058), isCat ? 0.072 : 0.066, isCat ? -0.012 : -0.01);
    earPivot.rotation.z = s * (isCat ? -0.18 : -0.22);
    head.add(earPivot);
    addTo(earPivot, earOuter, (look.point && isCat) ? pointMat : tanSolid, [0, 0, 0], [1, 1, 0.42]);
    addTo(earPivot, earInner, pink, [0, 0.004, 0.012], [1, 1, 0.28]);
    ears.push(earPivot);
  }

  if (isCat) {
    const whiskGeo = sg('whisk', () => new THREE.CylinderGeometry(0.0012, 0.0008, 0.08, 4));
    const whiskMat = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.4 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const w = addTo(head, whiskGeo, whiskMat, [s * 0.052, -0.01 + i * 0.011, 0.07], [1, 1, 1], [0, 0, s * (1.15 + i * 0.12)]);
        w.castShadow = false;
      }
    }
  }

  if (look.acc === 'hat') {
    const hat = new THREE.Group();
    hat.position.set(0, 0.068, -0.006);
    head.add(hat);
    const straw = new THREE.MeshStandardMaterial({ color: 0xd2b36a, roughness: 0.7 });
    addTo(hat, sg('hat-brim', () => new THREE.CylinderGeometry(0.046, 0.046, 0.007, 18)), straw, [0, 0, 0]);
    addTo(hat, sg('hat-crown', () => new THREE.ConeGeometry(0.028, 0.028, 14)), straw, [0, 0.016, 0]);
    addTo(hat, sg('hat-band', () => new THREE.TorusGeometry(0.027, 0.003, 6, 14)), new THREE.MeshStandardMaterial({ color: 0x6b4a22, roughness: 0.55 }), [0, 0.006, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    bell = hat;
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, look.bodyY * 0.92, -look.bodyRz * 0.72);
  bodyPivot.add(tailPivot);
  const tailSegs = [];
  let tail = tailPivot;
  if (look.tail === 'curl') {
    tail = addTo(tailPivot, sg('tail-curl', () => new THREE.TorusGeometry(0.05, 0.024, 12, 22, Math.PI * 1.55)), tanSolid, [0, 0.046, -0.03], [1, 1, 1], [0.32, Math.PI / 2, 0]);
  } else if (look.tail === 'stub') {
    tail = addTo(tailPivot, sg('tail-stub', () => new THREE.SphereGeometry(0.036, 12, 10)), cream, [0, 0.018, -0.016], [1.2, 0.7, 0.85]);
  } else if (look.tail === 'plume') {
    tail = addTo(tailPivot, sg('tail-plume', () => new THREE.TorusGeometry(0.062, 0.034, 12, 22, Math.PI * 1.35)), cream, [0, 0.062, -0.024], [1.12, 1.18, 1], [0.15, Math.PI / 2, 0]);
  } else {
    const segGeo = sg('tail-seg', () => new THREE.CapsuleGeometry(0.02, 0.05, 6, 10));
    let parent = tailPivot;
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, 0.008, i === 0 ? 0 : -0.048);
      parent.add(seg);
      addTo(seg, segGeo, (look.point && i > 2) ? pointMat : tanSolid, [0, 0, -0.026], [1 - i * 0.1, 1, 1], [Math.PI / 2, 0, 0]);
      tailSegs.push(seg);
      parent = seg;
    }
    tail = tailSegs[0] || tailPivot;
  }

  g.updateMatrixWorld(true);
  const snapBox = new THREE.Box3().setFromObject(g);
  const dy = -snapBox.min.y;
  if (Math.abs(dy) > 1e-4) {
    for (const ch of bodyPivot.children) ch.position.y += dy;
  }
  const baseFrontY = frontLegs[0].position.y;

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  return {
    group: g, bodyPivot, head, tail, tailPivot, tongue, ears, frontLegs, hindLegs, petId: id, speciesType: look.type, def,
    animate(t, mood) {
      const earZ0 = isCat ? 0.18 : 0.25;
      if (!mood) {
        bodyPivot.position.set(0, 0, 0);
        bodyPivot.rotation.set(0, 0, 0);
        tailPivot.rotation.set(0, 0, 0);
        if (look.tail === 's') {
          for (let i = 0; i < tailSegs.length; i++) {
            tailSegs[i].rotation.set(Math.sin(t * 2.2 + i * 0.5) * 0.12, Math.sin(t * 2.0) * 0.22, 0);
          }
        } else {
          tail.rotation.z = Math.sin(t * 14) * 0.35;
        }
        head.rotation.set(Math.sin(t * 0.9) * 0.06, 0, Math.sin(t * 1.3) * 0.12);
        ears[0].rotation.set(0, 0, earZ0);
        ears[1].rotation.set(0, 0, -earZ0);
        frontLegs[0].rotation.set(0, 0, 0); frontLegs[1].rotation.set(0, 0, 0);
        frontLegs[0].position.y = baseFrontY; frontLegs[1].position.y = baseFrontY;
        hindLegs[0].rotation.x = 0; hindLegs[1].rotation.x = 0;
        if (!isCat) tongue.position.set(0, smileP.y - 0.016 + Math.sin(t * 7) * 0.004, smileP.z - 0.002);
        bell.rotation.z = Math.sin(t * 7) * 0.08;
        return;
      }

      const trot = mood.trot || 0;
      const sp = mood.stepPhase || 0;
      const ex = mood.excite || 0;
      const perk = mood.perk || 0;
      const tilt = mood.tilt || 0;
      const lookYaw = mood.lookYaw || 0;
      const lookPitch = mood.lookPitch || 0;
      const pant = mood.pant || 0;
      const breath = Math.sin(t * (4.2 + pant * 7.5)) * (0.0025 + pant * 0.004);
      const strideSin = Math.sin(sp);
      const strideBounce = Math.abs(strideSin) * 0.022 * trot;
      bodyPivot.position.y = breath + trot * 0.022 + strideBounce;
      bodyPivot.rotation.x = trot * 0.28 + ex * 0.08 * (1 - trot);
      bodyPivot.rotation.z = strideSin * 0.048 * trot;

      const tapAmt = ex > 0.35 && trot < 0.15 ? (ex - 0.35) * 0.024 : 0;
      const tapL = tapAmt > 0 ? Math.max(0, Math.sin(t * 15)) * tapAmt : 0;
      const tapR = tapAmt > 0 ? Math.max(0, -Math.sin(t * 15)) * tapAmt : 0;
      frontLegs[0].position.y = baseFrontY + tapL;
      frontLegs[1].position.y = baseFrontY + tapR;
      frontLegs[0].rotation.x = -0.26 * trot + strideSin * 0.56 * trot - tapL * 3.5;
      frontLegs[1].rotation.x = -0.26 * trot - strideSin * 0.56 * trot - tapR * 3.5;
      frontLegs[0].rotation.z = 0;
      frontLegs[1].rotation.z = 0;
      hindLegs[0].rotation.x = 0.20 * trot - strideSin * 0.44 * trot;
      hindLegs[1].rotation.x = 0.20 * trot + strideSin * 0.44 * trot;

      if (isCat && ex > 0.35 && trot < 0.22) {
        const bat = (ex - 0.35) * 1.55;
        const cycle = 0.5 + 0.5 * Math.sin(t * 7.2);
        frontLegs[0].rotation.x = -0.85 * bat * cycle;
        frontLegs[0].rotation.z = 0.32 * bat * cycle;
        frontLegs[0].position.y = baseFrontY + 0.012 * bat * cycle;
      }

      const earPerkIn = 0.15 * perk;
      const twitch = isCat ? Math.sin(t * 14.5) * 0.08 * (0.35 + ex) : 0;
      const earPitch = 0.18 * perk + Math.sin(t * 10.5) * 0.035 * ex + twitch;
      ears[0].rotation.set(earPitch, 0.08 * perk, earZ0 - earPerkIn);
      ears[1].rotation.set(earPitch * 0.92, -0.08 * perk, -earZ0 + earPerkIn);

      const idleTilt = Math.sin(t * 1.15) * 0.06 * (1 - ex * 0.5);
      const idleNod = Math.sin(t * 0.85) * 0.035 * (1 - ex * 0.5);
      head.rotation.set(idleNod - trot * 0.22 + lookPitch, lookYaw, idleTilt + tilt * 0.28);

      const wagRate = (isCat ? 3.6 : 8.5) + ex * (isCat ? 8 : 19) + trot * 8.0 + pant * 4.5;
      const wagAmp = (isCat ? 0.18 : 0.22) + ex * 0.44 + trot * 0.14 + pant * 0.10;
      const wagVal = Math.sin(t * wagRate);
      if (look.tail === 's') {
        for (let i = 0; i < tailSegs.length; i++) {
          tailSegs[i].rotation.y = wagVal * wagAmp * (0.35 + i * 0.22);
          tailSegs[i].rotation.x = Math.sin(t * 2.5 + i * 0.6) * 0.16 + ex * 0.08;
        }
      } else if (look.tail === 'stub') {
        tailPivot.rotation.y = wagVal * wagAmp * 1.15;
        tailPivot.rotation.z = wagVal * wagAmp * 0.35;
      } else {
        tailPivot.rotation.y = wagVal * wagAmp * 0.85;
        tailPivot.rotation.z = wagVal * wagAmp * 0.45;
        tail.rotation.z = wagVal * (0.28 + ex * 0.28);
      }

      if (!isCat) {
        const pantWave = Math.sin(t * (6.5 + pant * 8.5 + ex * 4.0));
        tongue.position.y = smileP.y - 0.016 - pant * 0.011 + pantWave * (0.0035 + pant * 0.0055);
        tongue.position.z = smileP.z - 0.002 + pant * 0.015 + ex * 0.005;
      }
      bell.rotation.z = strideSin * 0.26 * trot + wagVal * 0.12 * ex;
    }
  };
}

export function buildShiba(petId = getActivePetId()) {
  return buildPet(petId);
}
