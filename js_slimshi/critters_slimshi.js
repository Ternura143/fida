/* Things that are not fish but end up on the hook: junk from the ditch, and the shiba
   that every bluefin hopeful lands sooner or later. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './core_slimshi.js';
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
const critterMatCache = new Map();
function markSharedMaterial(mat) {
  const mats = Array.isArray(mat) ? mat : [mat];
  for (const m of mats) {
    if (!m) continue;
    m.userData = m.userData || {};
    m.userData.shared = true;
    if (m.map) {
      m.map.userData = m.map.userData || {};
      m.map.userData.shared = true;
    }
    if (m.normalMap) {
      m.normalMap.userData = m.normalMap.userData || {};
      m.normalMap.userData.shared = true;
    }
    if (m.roughnessMap) {
      m.roughnessMap.userData = m.roughnessMap.userData || {};
      m.roughnessMap.userData.shared = true;
    }
  }
  return mat;
}
function sharedMat(key, make) {
  if (!critterMatCache.has(key)) critterMatCache.set(key, markSharedMaterial(make()));
  return critterMatCache.get(key);
}
function shadowize(root) {
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}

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
    g.add(new THREE.Mesh(geo, sharedMat('junk-sock', () => wet({ map: tex, color: 0xb0aa9a }))));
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
    const m = new THREE.Mesh(geo, sharedMat('junk-rag', () => wet({ map: tex, side: THREE.DoubleSide, color: 0x9aa8b2 })));
    m.position.y = -0.14;
    g.add(m);
  } else if (kind === 'bag') {
    const geo = sharedGeo('bag-body', () => {
      const g0 = crumple(new THREE.SphereGeometry(0.1, 24, 18), 0.03, 7);
      g0.scale(1, 1.5, 0.8);
      return g0;
    });
    const bagMat = sharedMat('junk-bag', () => new THREE.MeshPhysicalMaterial({
      color: 0xf2f4f0, roughness: 0.25, transparent: true, opacity: 0.72, clearcoat: 1, side: THREE.DoubleSide
    }));
    const m = new THREE.Mesh(geo, bagMat);
    m.position.y = -0.12;
    const gusset = new THREE.Mesh(sharedGeo('bag-gusset', () => {
      const g0 = new THREE.SphereGeometry(0.095, 20, 12);
      g0.scale(0.72, 0.95, 0.42);
      return crumple(g0, 0.008, 72);
    }), bagMat);
    gusset.position.set(0, -0.135, -0.018);
    const handle = new THREE.Mesh(sharedGeo('bag-handle', () => new THREE.TorusGeometry(0.03, 0.006, 6, 14)), bagMat);
    handle.position.y = 0.04;
    const handle2 = new THREE.Mesh(sharedGeo('bag-handle', () => new THREE.TorusGeometry(0.03, 0.006, 6, 14)), bagMat);
    handle2.position.set(0, 0.018, -0.028);
    handle2.scale.set(0.84, 0.82, 0.84);
    g.add(m, gusset, handle, handle2);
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
    const sole = new THREE.Mesh(soleGeo, sharedMat('junk-slipper-sole', () => new THREE.MeshStandardMaterial({ color: 0x2e78b8, roughness: 0.7 })));
    const midsole = new THREE.Mesh(sharedGeo('slipper-midsole', () => {
      const g0 = soleGeo.clone();
      g0.scale(0.98, 0.98, 0.72);
      g0.translate(0, 0, -0.006);
      return g0;
    }), sharedMat('junk-slipper-midsole', () => new THREE.MeshStandardMaterial({ color: 0xd7d1bf, roughness: 0.88 })));
    const strapM = sharedMat('junk-slipper-strap', () => new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: 0.6 }));
    const s1 = new THREE.Mesh(strapGeo, strapM);
    const s2 = s1.clone(); s2.scale.x = -1;
    const toe = new THREE.Mesh(sharedGeo('slipper-toe-post', () => new THREE.CylinderGeometry(0.0048, 0.0048, 0.032, 5)), strapM);
    toe.rotation.x = Math.PI / 2;
    toe.position.set(0, 0.02, 0.03);
    g.add(sole, midsole, s1, s2, toe);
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
    const m = new THREE.Mesh(geo, sharedMat('junk-can-mats', () => [
      new THREE.MeshStandardMaterial({ map: tex, metalness: 0.7, roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 1, roughness: 0.25 })
    ]));
    m.position.y = -0.07;
    const lid = new THREE.Mesh(sharedGeo('junk-can-lid', () => new THREE.CylinderGeometry(0.031, 0.031, 0.006, 24)), sharedMat('junk-can-lid', () => new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 1, roughness: 0.22 })));
    lid.position.y = -0.01;
    const tab = new THREE.Mesh(sharedGeo('junk-can-tab', () => new THREE.TorusGeometry(0.008, 0.0016, 5, 12)), sharedMat('junk-can-tab', () => new THREE.MeshStandardMaterial({ color: 0x95989a, metalness: 1, roughness: 0.3 })));
    tab.rotation.x = Math.PI / 2;
    tab.position.set(0.003, -0.006, 0.006);
    g.add(m, lid, tab);
  } else if (kind === 'bottle') {
    const bottleTex = canvasTex('junk-bottle-glass', 64, 256, (x, w, h) => {
      const grad = x.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#6d8f7e');
      grad.addColorStop(0.5, '#85a08e');
      grad.addColorStop(1, '#3f5b52');
      x.fillStyle = grad;
      x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(210,240,220,0.18)';
      x.fillRect(w * 0.16, 0, w * 0.12, h);
    });
    const body = new THREE.Mesh(sharedGeo('junk-bottle', () => {
      const pts = [
        new THREE.Vector2(0.0, -0.11), new THREE.Vector2(0.032, -0.108), new THREE.Vector2(0.038, -0.06),
        new THREE.Vector2(0.038, 0.015), new THREE.Vector2(0.03, 0.09), new THREE.Vector2(0.016, 0.135),
        new THREE.Vector2(0.012, 0.17), new THREE.Vector2(0.014, 0.205), new THREE.Vector2(0.0, 0.205)
      ];
      return crumple(new THREE.LatheGeometry(pts, 24), 0.0025, 113);
    }), sharedMat('junk-bottle', () => new THREE.MeshPhysicalMaterial({
      map: bottleTex, color: 0x6d8f7e, transparent: true, opacity: 0.82, transmission: 0.18, thickness: 0.12,
      roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12
    })));
    body.rotation.z = 0.18;
    body.position.y = -0.08;
    const lip = new THREE.Mesh(sharedGeo('junk-bottle-lip', () => new THREE.TorusGeometry(0.015, 0.0028, 5, 14)), sharedMat('junk-bottle-lip', () => new THREE.MeshStandardMaterial({ color: 0x86a696, roughness: 0.55, metalness: 0.05 })));
    lip.rotation.x = Math.PI / 2;
    lip.position.set(0.028, 0.125, 0);
    g.add(body, lip);
  } else if (kind === 'box') {
    const body = new THREE.Mesh(sharedGeo('junk-box', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.085, -0.055);
      sh.lineTo(0.085, -0.055);
      sh.quadraticCurveTo(0.1, -0.055, 0.1, -0.04);
      sh.lineTo(0.1, 0.04);
      sh.quadraticCurveTo(0.1, 0.055, 0.085, 0.055);
      sh.lineTo(-0.085, 0.055);
      sh.quadraticCurveTo(-0.1, 0.055, -0.1, 0.04);
      sh.lineTo(-0.1, -0.04);
      sh.quadraticCurveTo(-0.1, -0.055, -0.085, -0.055);
      return new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 3 });
    }), sharedMat('junk-box', () => new THREE.MeshStandardMaterial({ color: 0x6f5842, roughness: 0.92 })));
    body.rotation.set(0.18, -0.14, Math.PI / 2);
    body.position.y = -0.09;
    const lid = new THREE.Mesh(sharedGeo('junk-box-lid', () => new THREE.BoxGeometry(0.18, 0.11, 0.014)), sharedMat('junk-box-lid', () => new THREE.MeshStandardMaterial({ color: 0x7d6248, roughness: 0.88 })));
    lid.position.set(0, -0.03, 0.02);
    lid.rotation.z = 0.08;
    g.add(body, lid);
  } else if (kind === 'boot') {
    const sole = new THREE.Mesh(sharedGeo('junk-boot-sole', () => new THREE.BoxGeometry(0.078, 0.022, 0.21)), sharedMat('junk-boot-rubber', () => new THREE.MeshStandardMaterial({ color: 0x262421, roughness: 0.88 })));
    sole.position.y = -0.13;
    const upper = new THREE.Mesh(sharedGeo('junk-boot-upper', () => {
      const g0 = new THREE.CapsuleGeometry(0.058, 0.16, 5, 10);
      g0.scale(0.78, 1.15, 1.35);
      g0.rotateX(Math.PI / 2);
      return g0;
    }), sharedMat('junk-boot-upper', () => new THREE.MeshPhysicalMaterial({ color: 0x4f5748, roughness: 0.74, sheen: 0.32, sheenColor: new THREE.Color(0x9aa38d) })));
    upper.position.set(0, -0.02, -0.01);
    const cuff = new THREE.Mesh(sharedGeo('junk-boot-cuff', () => new THREE.TorusGeometry(0.046, 0.008, 6, 20)), sharedMat('junk-boot-cuff', () => new THREE.MeshStandardMaterial({ color: 0x857d72, roughness: 0.96 })));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.085, -0.008);
    g.add(sole, upper, cuff);
  } else if (kind === 'branch') {
    const branch = new THREE.Mesh(sharedGeo('junk-branch', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.16, -0.01, -0.02),
        new THREE.Vector3(-0.05, 0.02, 0.02),
        new THREE.Vector3(0.08, -0.015, -0.01),
        new THREE.Vector3(0.17, 0.01, 0.015)
      ]);
      return crumple(new THREE.TubeGeometry(curve, 32, 0.014, 7), 0.0025, 151);
    }), sharedMat('junk-branch', () => new THREE.MeshStandardMaterial({ color: 0x67543a, roughness: 0.95 })));
    const twig = new THREE.Mesh(sharedGeo('junk-branch-twig', () => new THREE.CylinderGeometry(0.004, 0.003, 0.11, 5)), sharedMat('junk-branch-twig', () => new THREE.MeshStandardMaterial({ color: 0x6f5d44, roughness: 0.95 })));
    twig.position.set(0.04, 0.045, 0.01);
    twig.rotation.z = -0.7;
    g.add(branch, twig);
  } else if (kind === 'coin_sword') {
    const coinMat = sharedMat('junk-coin-sword-coins', () => new THREE.MeshStandardMaterial({ color: 0x8c6c2f, roughness: 0.55, metalness: 0.75 }));
    const cordMat = sharedMat('junk-coin-sword-cord', () => new THREE.MeshStandardMaterial({ color: 0x7f1f1f, roughness: 0.82 }));
    for (let i = 0; i < 7; i++) {
      const coin = new THREE.Mesh(sharedGeo('junk-coin-sword-coin', () => new THREE.CylinderGeometry(0.026, 0.026, 0.0042, 20)), coinMat);
      coin.rotation.x = Math.PI / 2;
      coin.position.set(0, -0.14 + i * 0.04, 0);
      g.add(coin);
    }
    const bar = new THREE.Mesh(sharedGeo('junk-coin-sword-bar', () => new THREE.BoxGeometry(0.012, 0.3, 0.006)), cordMat);
    bar.position.y = -0.02;
    const guard = new THREE.Mesh(sharedGeo('junk-coin-sword-guard', () => new THREE.BoxGeometry(0.09, 0.014, 0.014)), cordMat);
    guard.position.y = -0.02;
    g.add(bar, guard);
  } else if (kind === 'jade_seal') {
    const base = new THREE.Mesh(sharedGeo('junk-jade-seal-base', () => new THREE.BoxGeometry(0.1, 0.07, 0.1, 2, 2, 2)), sharedMat('junk-jade-seal', () => new THREE.MeshPhysicalMaterial({
      color: 0xa8c3ad, roughness: 0.36, transmission: 0.08, thickness: 0.24, clearcoat: 0.82, clearcoatRoughness: 0.16
    })));
    base.position.y = -0.11;
    const knob = new THREE.Mesh(sharedGeo('junk-jade-seal-knob', () => {
      const g0 = new THREE.SphereGeometry(0.042, 16, 12);
      g0.scale(0.72, 0.82, 0.95);
      return g0;
    }), base.material);
    knob.position.set(0, -0.03, 0);
    const snout = new THREE.Mesh(sharedGeo('junk-jade-seal-snout', () => new THREE.CapsuleGeometry(0.012, 0.028, 3, 6)), base.material);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.028, 0.04);
    g.add(base, knob, snout);
  } else if (kind === 'porcelain_shard') {
    const shard = new THREE.Mesh(sharedGeo('junk-porcelain-shard', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.09, -0.02);
      sh.lineTo(-0.03, 0.06);
      sh.lineTo(0.05, 0.03);
      sh.lineTo(0.09, -0.04);
      sh.lineTo(0.01, -0.08);
      sh.lineTo(-0.09, -0.02);
      const g0 = new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.002, bevelSegments: 2 });
      g0.rotateX(-Math.PI / 2);
      return g0;
    }), sharedMat('junk-porcelain-shard', () => new THREE.MeshPhysicalMaterial({
      color: 0xe9efe9, roughness: 0.46, clearcoat: 0.92, clearcoatRoughness: 0.08
    })));
    shard.rotation.set(0.18, 0.12, 0.22);
    const glaze = new THREE.Mesh(sharedGeo('junk-porcelain-glaze', () => new THREE.RingGeometry(0.012, 0.05, 18, 1, Math.PI * 0.1, Math.PI * 0.9)), sharedMat('junk-porcelain-glaze', () => new THREE.MeshStandardMaterial({ color: 0x7aa7a0, roughness: 0.34, metalness: 0.06 })));
    glaze.rotation.x = -Math.PI / 2;
    glaze.position.set(-0.005, 0.002, -0.004);
    g.add(shard, glaze);
  } else if (kind === 'ship_compass') {
    const wood = sharedMat('junk-compass-wood', () => new THREE.MeshStandardMaterial({ color: 0x5d452e, roughness: 0.88 }));
    const brass = sharedMat('junk-compass-brass', () => new THREE.MeshStandardMaterial({ color: 0x9c7c34, roughness: 0.34, metalness: 0.82 }));
    const glass = sharedMat('junk-compass-glass', () => new THREE.MeshPhysicalMaterial({ color: 0xdfe7ea, roughness: 0.06, transmission: 0.12, thickness: 0.04, clearcoat: 1 }));
    const body = new THREE.Mesh(sharedGeo('junk-compass-body', () => new THREE.CylinderGeometry(0.072, 0.072, 0.034, 28)), wood);
    body.rotation.x = Math.PI / 2;
    const bezel = new THREE.Mesh(sharedGeo('junk-compass-bezel', () => new THREE.TorusGeometry(0.054, 0.008, 6, 24)), brass);
    bezel.rotation.x = Math.PI / 2;
    const glassLens = new THREE.Mesh(sharedGeo('junk-compass-lens', () => new THREE.CircleGeometry(0.052, 24)), glass);
    glassLens.rotation.x = -Math.PI / 2;
    glassLens.position.y = 0.009;
    const needle = new THREE.Mesh(sharedGeo('junk-compass-needle', () => new THREE.BoxGeometry(0.07, 0.003, 0.012)), brass);
    needle.position.y = 0.002;
    needle.rotation.y = 0.72;
    g.add(body, bezel, glassLens, needle);
  } else {
    // bones: skull, spine and ribs of a fish long gone
    const bone = sharedMat('junk-bones', () => new THREE.MeshStandardMaterial({ color: 0xe6dfcc, roughness: 0.65 }));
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
  return shadowize(g);
}

const HERON_BILL_YELLOW = 0xd4a23a;
const FROG_OLIVE = 0x6f8d43;

function sharedWingFilmTex() {
  return canvasTex('critter-dragonfly-wing', 256, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(255,230,180,0.40)');
    grad.addColorStop(0.3, 'rgba(238,246,250,0.22)');
    grad.addColorStop(1, 'rgba(228,236,242,0.18)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(4, h * 0.52);
    g.quadraticCurveTo(w * 0.12, h * 0.08, w * 0.46, h * 0.16);
    g.quadraticCurveTo(w * 0.98, h * 0.22, w * 0.98, h * 0.5);
    g.quadraticCurveTo(w * 0.96, h * 0.82, w * 0.42, h * 0.84);
    g.quadraticCurveTo(w * 0.12, h * 0.78, 4, h * 0.56);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(42,40,36,0.48)';
    g.lineWidth = 1.0;
    g.beginPath(); g.moveTo(4, h * 0.54); g.quadraticCurveTo(w * 0.34, h * 0.40, w * 0.97, h * 0.49); g.stroke();
    for (let i = 0; i < 6; i++) {
      const x = w * (0.18 + i * 0.11);
      g.beginPath();
      g.moveTo(x, h * 0.48);
      g.quadraticCurveTo(x + w * 0.05, h * (0.16 + i * 0.015), x + w * 0.12, h * 0.16);
      g.stroke();
      g.beginPath();
      g.moveTo(x, h * 0.5);
      g.quadraticCurveTo(x + w * 0.04, h * 0.78, x + w * 0.1, h * 0.79);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,28,18,0.82)';
    g.fillRect(w * 0.82, h * 0.34, w * 0.08, h * 0.12);
  });
}

export function buildDragonfly(kind = 'emerald') {
  const palettes = {
    emerald: { body: 0x1f8f78, accent: 0x56c2a8, eye: 0x2f6d54, tail: 0x0d4f45 },
    amber: { body: 0xc76c25, accent: 0xe59a42, eye: 0x7f3b12, tail: 0x8d3e1a },
    scarlet: { body: 0xc53a24, accent: 0xeb7054, eye: 0x6e2014, tail: 0x8c241b }
  };
  const pal = palettes[kind] || palettes.emerald;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const shell = sharedMat(`dragonfly-shell-${kind}`, () => new THREE.MeshPhysicalMaterial({
    color: pal.body, metalness: 0.34, roughness: 0.24, clearcoat: 0.95, iridescence: 0.78, iridescenceIOR: 1.58
  }));
  const accent = sharedMat(`dragonfly-accent-${kind}`, () => new THREE.MeshPhysicalMaterial({
    color: pal.accent, metalness: 0.28, roughness: 0.2, clearcoat: 0.82
  }));
  const dark = sharedMat('dragonfly-dark', () => new THREE.MeshStandardMaterial({ color: 0x1a1817, roughness: 0.52 }));
  const wingMat = sharedMat('dragonfly-wing-film', () => {
    const m = new THREE.MeshPhysicalMaterial({
      map: sharedWingFilmTex(), transparent: true, opacity: 0.74, roughness: 0.1, metalness: 0.04,
      clearcoat: 0.8, clearcoatRoughness: 0.08, side: THREE.DoubleSide, depthWrite: false
    });
    m.forceSinglePass = true;
    return m;
  });

  const thorax = new THREE.Mesh(sharedGeo('dragonfly-thorax', () => {
    const g0 = new THREE.CapsuleGeometry(0.0075, 0.024, 4, 8);
    g0.scale(1.0, 1.05, 1.32);
    g0.rotateX(Math.PI / 2);
    return g0;
  }), accent);
  const head = new THREE.Mesh(sharedGeo('dragonfly-head', () => new THREE.SphereGeometry(0.0095, 16, 12)), dark);
  head.position.z = 0.02;
  const crown = new THREE.Mesh(sharedGeo('dragonfly-crown', () => {
    const g0 = new THREE.SphereGeometry(0.007, 14, 10);
    g0.scale(1.16, 0.92, 0.84);
    return g0;
  }), shell);
  crown.position.set(0, 0.0015, 0.011);
  bodyPivot.add(thorax, head, crown);
  const eyeMat = sharedMat(`dragonfly-eye-${kind}`, () => new THREE.MeshPhysicalMaterial({
    color: pal.eye, emissive: new THREE.Color(pal.eye).multiplyScalar(0.18), roughness: 0.08, metalness: 0.45, clearcoat: 1
  }));
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sharedGeo('dragonfly-eye', () => new THREE.SphereGeometry(0.0085, 14, 12)), eyeMat);
    eye.position.set(s * 0.0072, 0.003, 0.022);
    bodyPivot.add(eye);
  }
  for (let i = 0; i < 10; i++) {
    const seg = new THREE.Mesh(sharedGeo(`dragonfly-abd-${i}`, () => {
      const r0 = 0.0049 - i * 0.00028;
      const r1 = Math.max(0.0018, r0 * 0.9);
      const g0 = new THREE.CylinderGeometry(r1, r0, 0.0086, 8);
      g0.rotateX(Math.PI / 2);
      return g0;
    }), i % 2 ? shell : sharedMat(`dragonfly-tail-${kind}`, () => new THREE.MeshPhysicalMaterial({
      color: pal.tail, roughness: 0.28, metalness: 0.34, clearcoat: 0.84
    })));
    seg.position.z = -0.012 - i * 0.0085;
    bodyPivot.add(seg);
  }
  const legGeo = sharedGeo('dragonfly-leg', () => new THREE.CylinderGeometry(0.00055, 0.00042, 0.02, 4));
  for (let row = 0; row < 3; row++) {
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, dark);
      leg.position.set(s * 0.0054, -0.0075, 0.008 - row * 0.0105);
      leg.rotation.set(0.18 - row * 0.14, 0, s * (0.74 + row * 0.08));
      bodyPivot.add(leg);
    }
  }
  const wings = [];
  const wingGeoFore = sharedGeo('dragonfly-wing-fore', () => new THREE.PlaneGeometry(0.058, 0.015, 1, 5));
  const wingGeoHind = sharedGeo('dragonfly-wing-hind', () => new THREE.PlaneGeometry(0.052, 0.017, 1, 5));
  for (const s of [-1, 1]) {
    for (const desc of [
      { z: 0.006, x: 0.0038, geo: wingGeoFore, fold: 0.18, hind: false },
      { z: -0.006, x: 0.0026, geo: wingGeoHind, fold: 0.3, hind: true }
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * desc.x, 0.0055, desc.z);
      const w = new THREE.Mesh(desc.geo, wingMat);
      w.position.x = s * (desc.hind ? 0.026 : 0.029);
      w.rotation.x = -Math.PI / 2;
      if (s < 0) w.rotation.z = Math.PI;
      pivot.add(w);
      bodyPivot.add(pivot);
      wings.push({ pivot, side: s, hind: desc.hind, fold: desc.fold });
    }
  }
  root.scale.setScalar(1.36);
  shadowize(root);
  return {
    group: root,
    wings,
    setPerch(k = 1) {
      const tuck = THREE.MathUtils.clamp(k, 0, 1);
      for (let i = 0; i < wings.length; i++) {
        const w = wings[i];
        w.pivot.rotation.y = w.side * tuck * (w.hind ? 0.82 : 0.62);
        w.pivot.rotation.z = w.side * tuck * (w.fold + (w.hind ? 0.12 : 0.06));
      }
    },
    animate(t, mood = null) {
      const perched = mood && mood.perched ? THREE.MathUtils.clamp(mood.perched, 0, 1) : 0;
      const dart = mood && mood.dart ? THREE.MathUtils.clamp(mood.dart, 0, 1) : 0;
      const hover = 1 - perched;
      const freq = 21 + dart * 18;
      const beat = Math.sin(t * freq);
      const beatLag = Math.sin(t * freq + Math.PI * 0.5);
      const ampFore = hover * (0.92 + dart * 0.26);
      const ampHind = hover * (0.78 + dart * 0.22);
      for (let i = 0; i < wings.length; i++) {
        const w = wings[i];
        const flap = (w.hind ? beatLag * ampHind : beat * ampFore);
        w.pivot.rotation.y = w.side * perched * (w.hind ? 0.84 : 0.66);
        w.pivot.rotation.z = w.side * (perched * (w.fold + (w.hind ? 0.12 : 0.06)) + flap * (w.hind ? 0.42 : 0.52));
      }
      bodyPivot.position.y = Math.sin(t * (6.6 + dart * 7.5)) * hover * 0.004 + perched * 0.003;
      bodyPivot.rotation.x = Math.sin(t * 3.2) * hover * 0.05 + dart * 0.12;
      bodyPivot.rotation.z = Math.cos(t * 4.4) * hover * 0.025;
    }
  };
}

export function buildHeron() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);
  const greyMat = sharedMat('heron-grey', () => new THREE.MeshStandardMaterial({
    map: heronFeatherTex(), color: 0x9ca3a9, roughness: 0.92
  }));
  const covertMat = sharedMat('heron-covert', () => new THREE.MeshStandardMaterial({ color: 0x6f7982, roughness: 0.88 }));
  const whiteMat = sharedMat('heron-white', () => new THREE.MeshStandardMaterial({ color: 0xe9e5dd, roughness: 0.9 }));
  const blackMat = sharedMat('heron-black', () => new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.82 }));
  const billMat = sharedMat('heron-bill', () => new THREE.MeshStandardMaterial({ color: HERON_BILL_YELLOW, roughness: 0.42 }));
  const eyeMat = sharedMat('heron-eye', () => new THREE.MeshPhysicalMaterial({ color: 0xf0d164, emissive: 0x312406, roughness: 0.18, clearcoat: 1 }));
  const legMat = sharedMat('heron-leg', () => new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.58 }));

  const body = new THREE.Mesh(sharedGeo('heron-body', () => {
    const g0 = new THREE.SphereGeometry(0.18, 22, 16);
    g0.scale(0.78, 0.72, 1.42);
    return g0;
  }), greyMat);
  body.position.set(0, 0.86, -0.01);
  body.rotation.x = -0.22;
  bodyPivot.add(body);
  const tail = new THREE.Mesh(sharedGeo('heron-tail', () => {
    const g0 = new THREE.ConeGeometry(0.086, 0.22, 8);
    g0.rotateX(-Math.PI / 2);
    return g0;
  }), greyMat);
  tail.position.set(0, 0.79, -0.31);
  tail.rotation.x = -0.38;
  bodyPivot.add(tail);
  const scapularGeo = sharedGeo('heron-scapular', () => {
    const g0 = new THREE.CapsuleGeometry(0.028, 0.18, 4, 8);
    g0.scale(0.55, 1.25, 1.7);
    g0.rotateX(-0.82);
    return g0;
  });
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(sharedGeo('heron-folded-wing', () => {
      const g0 = new THREE.CapsuleGeometry(0.07, 0.22, 5, 10);
      g0.scale(0.48, 1.1, 1.62);
      g0.rotateX(-0.34);
      return g0;
    }), greyMat);
    wing.position.set(s * 0.115, 0.83, -0.04);
    wing.rotation.z = s * 0.08;
    bodyPivot.add(wing);
    for (let i = 0; i < 3; i++) {
      const covert = new THREE.Mesh(scapularGeo, i === 2 ? covertMat : greyMat);
      covert.position.set(s * (0.085 + i * 0.02), 0.85 - i * 0.03, -0.01 - i * 0.055);
      covert.rotation.set(-0.08 - i * 0.06, 0, s * (0.16 + i * 0.06));
      bodyPivot.add(covert);
    }
  }

  const neckBase = new THREE.Group();
  neckBase.position.set(0, 0.78, 0.09);
  bodyPivot.add(neckBase);
  const neckMid = new THREE.Group();
  neckMid.position.set(0, 0.16, 0.06);
  neckBase.add(neckMid);
  const neckTop = new THREE.Group();
  neckTop.position.set(0, 0.17, 0.04);
  neckMid.add(neckTop);
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.15, 0.1);
  neckTop.add(headPivot);

  const neckSegGeo = sharedGeo('heron-neck-seg', () => {
    const g0 = new THREE.CapsuleGeometry(0.028, 0.12, 4, 8);
    g0.scale(0.86, 1.26, 0.92);
    return g0;
  });
  const neckSegA = new THREE.Mesh(neckSegGeo, whiteMat);
  neckSegA.position.y = 0.08;
  neckBase.add(neckSegA);
  const neckSegB = new THREE.Mesh(neckSegGeo, whiteMat);
  neckSegB.position.y = 0.085;
  neckMid.add(neckSegB);
  const neckSegC = new THREE.Mesh(sharedGeo('heron-neck-crown', () => {
    const g0 = new THREE.CapsuleGeometry(0.024, 0.1, 4, 8);
    g0.scale(0.8, 1.15, 0.86);
    return g0;
  }), greyMat);
  neckSegC.position.y = 0.07;
  neckTop.add(neckSegC);

  const head = new THREE.Group();
  const skull = new THREE.Mesh(sharedGeo('heron-skull', () => {
    const g0 = new THREE.SphereGeometry(0.05, 18, 14);
    g0.scale(0.84, 0.9, 1.34);
    return g0;
  }), whiteMat);
  head.add(skull);
  const nape = new THREE.Mesh(sharedGeo('heron-nape', () => {
    const g0 = new THREE.CapsuleGeometry(0.018, 0.12, 3, 6);
    g0.rotateX(-Math.PI / 2);
    return g0;
  }), blackMat);
  nape.position.set(0, 0.02, -0.068);
  head.add(nape);
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(sharedGeo('heron-stripe', () => {
      const g0 = new THREE.CapsuleGeometry(0.012, 0.08, 3, 6);
      g0.rotateX(Math.PI / 2);
      return g0;
    }), blackMat);
    stripe.position.set(s * 0.026, 0.014, -0.004);
    stripe.rotation.z = s * 0.48;
    head.add(stripe);
    const eye = new THREE.Mesh(sharedGeo('heron-eye-ball', () => new THREE.SphereGeometry(0.0075, 8, 8)), eyeMat);
    eye.position.set(s * 0.03, 0.012, 0.034);
    head.add(eye);
    for (let i = 0; i < 2; i++) {
      const plume = new THREE.Mesh(sharedGeo(`heron-plume-${i}`, () => {
        const g0 = new THREE.ConeGeometry(0.007 - i * 0.0016, 0.12 + i * 0.05, 5);
        g0.rotateX(-Math.PI / 2 - 0.18);
        return g0;
      }), blackMat);
      plume.position.set(s * 0.004, 0.028 - i * 0.006, -0.072 - i * 0.016);
      plume.rotation.z = s * (0.04 + i * 0.08);
      head.add(plume);
    }
  }
  const bill = new THREE.Mesh(sharedGeo('heron-bill', () => {
    const g0 = new THREE.ConeGeometry(0.014, 0.18, 8);
    g0.rotateX(Math.PI / 2);
    return g0;
  }), billMat);
  bill.position.z = 0.126;
  head.add(bill);
  headPivot.add(head);

  const legs = [];
  const lowerLegs = [];
  const toes = [];
  for (const s of [-1, 1]) {
    const legRoot = new THREE.Group();
    legRoot.position.set(s * 0.05, 0.67, 0.03);
    bodyPivot.add(legRoot);
    const thigh = new THREE.Mesh(sharedGeo('heron-thigh', () => new THREE.CylinderGeometry(0.011, 0.009, 0.14, 6)), legMat);
    thigh.position.y = -0.07;
    legRoot.add(thigh);
    const shinRoot = new THREE.Group();
    shinRoot.position.y = -0.14;
    legRoot.add(shinRoot);
    const shin = new THREE.Mesh(sharedGeo('heron-shin', () => new THREE.CylinderGeometry(0.008, 0.0062, 0.34, 6)), legMat);
    shin.position.y = -0.17;
    shinRoot.add(shin);
    const foot = new THREE.Group();
    foot.position.y = -0.34;
    shinRoot.add(foot);
    const toeAngles = [-0.55, 0, 0.55, Math.PI];
    for (let i = 0; i < toeAngles.length; i++) {
      const toe = new THREE.Mesh(sharedGeo(`heron-toe-${i}`, () => new THREE.CylinderGeometry(0.0035, 0.0022, i === 3 ? 0.075 : 0.11, 4)), legMat);
      toe.rotation.set(Math.PI / 2, toeAngles[i], 0);
      toe.position.set(Math.sin(toeAngles[i]) * (i === 3 ? -0.018 : 0.022), -0.008, Math.cos(toeAngles[i]) * (i === 3 ? -0.018 : 0.022));
      foot.add(toe);
    }
    legs.push(legRoot);
    lowerLegs.push(shinRoot);
    toes.push(foot);
  }

  const wingsOpen = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.03, 0.87, -0.02);
    bodyPivot.add(pivot);
    const wing = new THREE.Mesh(sharedGeo('heron-open-wing', () => {
      const g0 = new THREE.CapsuleGeometry(0.075, 0.46, 5, 12);
      g0.scale(0.32, 1.06, 2.25);
      g0.rotateX(-0.12);
      return g0;
    }), greyMat);
    wing.position.set(s * 0.22, 0, -0.03);
    wing.rotation.z = s * 0.42;
    pivot.add(wing);
    pivot.visible = false;
    wingsOpen.push(pivot);
  }
  shadowize(group);

  const state = { reach: 0.16, down: 0.12, strike: 0, stalk: 1 };
  const clamp01 = (v) => THREE.MathUtils.clamp(v, 0, 1);
  const applyPose = (reach = state.reach, down = state.down) => {
    state.reach = clamp01(reach);
    state.down = THREE.MathUtils.clamp(down, -0.2, 1.1);
    const r = state.reach, d = state.down;
    neckBase.rotation.x = 0.48 - r * 0.92 + d * 0.22;
    neckBase.rotation.z = 0.08 - r * 0.12;
    neckMid.rotation.x = -0.92 + r * 0.82 - d * 0.34;
    neckTop.rotation.x = 0.82 - r * 0.74 - d * 0.52;
    headPivot.rotation.x = -0.18 + r * 0.32 - d * 0.74;
    headPivot.position.set(0, 0.15 + r * 0.015 - d * 0.05, 0.1 + r * 0.07 + d * 0.04);
  };
  applyPose();

  return {
    group,
    head,
    wingsOpen,
    setNeck: applyPose,
    animate(t, mood = null) {
      const stalk = mood && mood.stalk != null ? clamp01(mood.stalk) : 1;
      const spear = mood && mood.spear != null ? clamp01(mood.spear) : 0;
      const walk = mood && mood.walk != null ? clamp01(mood.walk) : (stalk * 0.35);
      const bob = Math.sin(t * (1.3 + walk * 1.4));
      const nod = Math.sin(t * 2.6) * 0.5 + 0.5;
      const strike = spear > 0 ? Math.sin(Math.min(1, spear) * Math.PI) : 0;
      const reach = 0.18 + walk * 0.1 + bob * 0.035 - strike * 0.18;
      const down = 0.16 + stalk * 0.05 + nod * 0.02 + strike * 0.88;
      applyPose(reach, down);
      bodyPivot.position.y = Math.sin(t * 2.6) * walk * 0.01;
      bodyPivot.rotation.z = Math.sin(t * 1.2) * walk * 0.028;
      head.rotation.z = Math.sin(t * 0.8) * 0.045;
      for (let i = 0; i < legs.length; i++) {
        const phase = i ? Math.PI : 0;
        const step = Math.sin(t * 1.6 + phase) * walk;
        legs[i].rotation.x = 0.06 + step * 0.22;
        lowerLegs[i].rotation.x = -0.08 - step * 0.16;
        toes[i].rotation.x = 0.08 + Math.max(0, -step) * 0.24;
      }
      for (let i = 0; i < wingsOpen.length; i++) wingsOpen[i].visible = false;
    }
  };
}

export function buildFrog() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);
  const skin = sharedMat('frog-skin', () => new THREE.MeshPhysicalMaterial({
    color: FROG_OLIVE, roughness: 0.68, clearcoat: 0.38, clearcoatRoughness: 0.24, sheen: 0.18
  }));
  const pale = sharedMat('frog-belly', () => new THREE.MeshPhysicalMaterial({ color: 0xe2d6a8, roughness: 0.74, clearcoat: 0.22 }));
  const eyeMat = sharedMat('frog-eye', () => new THREE.MeshPhysicalMaterial({ color: 0xc9a53b, emissive: 0x2d2406, roughness: 0.14, clearcoat: 1 }));
  const pupilMat = sharedMat('frog-pupil', () => new THREE.MeshStandardMaterial({ color: 0x11110f, roughness: 0.3 }));
  const sacMat = sharedMat('frog-sac', () => new THREE.MeshPhysicalMaterial({
    color: 0xe8e0b0, transparent: true, opacity: 0.42, transmission: 0.24, thickness: 0.12, roughness: 0.18, clearcoat: 0.8
  }));

  const body = new THREE.Mesh(sharedGeo('frog-body', () => {
    const g0 = new THREE.SphereGeometry(0.16, 20, 16);
    g0.scale(1.18, 0.72, 1.44);
    return g0;
  }), skin);
  body.position.y = 0.1;
  bodyPivot.add(body);
  const belly = new THREE.Mesh(sharedGeo('frog-belly-geo', () => {
    const g0 = new THREE.SphereGeometry(0.11, 14, 10);
    g0.scale(1.1, 0.56, 1.04);
    return g0;
  }), pale);
  belly.position.set(0, 0.032, 0.025);
  bodyPivot.add(belly);
  for (const s of [-1, 1]) {
    const fold = new THREE.Mesh(sharedGeo('frog-dorsal-fold', () => {
      const g0 = new THREE.CapsuleGeometry(0.014, 0.17, 3, 8);
      g0.scale(0.72, 1.08, 0.72);
      g0.rotateZ(Math.PI / 2);
      return g0;
    }), sharedMat('frog-fold', () => new THREE.MeshStandardMaterial({ color: 0x87a65a, roughness: 0.7 })));
    fold.position.set(s * 0.075, 0.16, -0.005);
    fold.rotation.z = s * 0.24;
    bodyPivot.add(fold);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.145, 0.16);
  bodyPivot.add(head);
  for (const s of [-1, 1]) {
    const eyeStem = new THREE.Mesh(sharedGeo('frog-eye-stem', () => new THREE.CylinderGeometry(0.012, 0.015, 0.02, 8)), skin);
    eyeStem.position.set(s * 0.07, 0.012, -0.01);
    head.add(eyeStem);
    const eye = new THREE.Mesh(sharedGeo('frog-eye-ball', () => new THREE.SphereGeometry(0.026, 14, 12)), eyeMat);
    eye.position.set(s * 0.07, 0.03, -0.004);
    head.add(eye);
    const pupil = new THREE.Mesh(sharedGeo('frog-pupil', () => new THREE.SphereGeometry(0.009, 8, 8)), pupilMat);
    pupil.position.set(s * 0.073, 0.034, 0.016);
    head.add(pupil);
  }
  const mouth = new THREE.Mesh(sharedGeo('frog-mouth', () => new THREE.TorusGeometry(0.05, 0.0035, 4, 12, Math.PI * 0.72)), sharedMat('frog-mouth', () => new THREE.MeshStandardMaterial({ color: 0x5b5231, roughness: 0.82 })));
  mouth.position.set(0, -0.01, 0.02);
  mouth.rotation.set(Math.PI * 0.66, 0, Math.PI);
  head.add(mouth);
  const vocalSac = new THREE.Mesh(sharedGeo('frog-vocal-sac', () => new THREE.SphereGeometry(0.038, 14, 12)), sacMat);
  vocalSac.position.set(0, 0.032, 0.17);
  vocalSac.scale.set(1, 0.72, 1.02);
  bodyPivot.add(vocalSac);

  const legs = [];
  const shins = [];
  const feet = [];
  for (const s of [-1, 1]) {
    const legRoot = new THREE.Group();
    legRoot.position.set(s * 0.11, 0.08, -0.05);
    bodyPivot.add(legRoot);
    const thigh = new THREE.Mesh(sharedGeo('frog-thigh', () => {
      const g0 = new THREE.CapsuleGeometry(0.024, 0.11, 4, 8);
      g0.scale(1.0, 1.1, 0.86);
      return g0;
    }), skin);
    thigh.rotation.z = s * 0.32;
    thigh.position.set(s * 0.035, -0.028, -0.032);
    legRoot.add(thigh);
    const shinRoot = new THREE.Group();
    shinRoot.position.set(s * 0.07, -0.05, -0.07);
    legRoot.add(shinRoot);
    const shin = new THREE.Mesh(sharedGeo('frog-shin', () => {
      const g0 = new THREE.CapsuleGeometry(0.016, 0.13, 4, 8);
      g0.scale(0.86, 1.06, 0.8);
      return g0;
    }), skin);
    shin.rotation.z = s * -0.42;
    shin.position.set(s * 0.055, -0.052, -0.028);
    shinRoot.add(shin);
    const foot = new THREE.Group();
    foot.position.set(s * 0.11, -0.11, 0.012);
    shinRoot.add(foot);
    for (let i = 0; i < 4; i++) {
      const toe = new THREE.Mesh(sharedGeo(`frog-toe-${i}`, () => new THREE.CylinderGeometry(0.0045, 0.0028, 0.05 + i * 0.008, 4)), pale);
      toe.rotation.set(Math.PI / 2, -0.32 + i * 0.22, 0);
      toe.position.set(Math.sin(-0.32 + i * 0.22) * 0.03, -0.01, Math.cos(-0.32 + i * 0.22) * 0.032);
      foot.add(toe);
    }
    legs.push(legRoot);
    shins.push(shinRoot);
    feet.push(foot);
  }
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(sharedGeo('frog-forearm', () => {
      const g0 = new THREE.CapsuleGeometry(0.012, 0.072, 3, 6);
      g0.scale(0.82, 1.0, 0.72);
      return g0;
    }), skin);
    arm.position.set(s * 0.09, 0.04, 0.12);
    arm.rotation.z = s * 0.18;
    bodyPivot.add(arm);
  }
  shadowize(group);
  return {
    group,
    vocalSac,
    animate(t, mood = null) {
      const croak = mood && mood.croak != null ? THREE.MathUtils.clamp(mood.croak, 0, 1) : ((Math.sin(t * 2.2) * 0.5 + 0.5) * 0.6);
      const leap = mood && mood.leap != null ? THREE.MathUtils.clamp(mood.leap, 0, 1) : 0;
      const crouch = mood && mood.crouch != null ? THREE.MathUtils.clamp(mood.crouch, 0, 1) : 0.18;
      const leapArc = Math.sin(leap * Math.PI);
      bodyPivot.position.y = leapArc * 0.26 + Math.sin(t * 3.4) * 0.006;
      bodyPivot.rotation.x = 0.16 + crouch * 0.16 - leapArc * 0.18;
      head.rotation.x = -0.06 + Math.sin(t * 1.7) * 0.03;
      vocalSac.scale.set(1 + croak * 0.62, 0.72 + croak * 0.56, 1.02 + croak * 0.72);
      vocalSac.position.y = 0.032 - croak * 0.012;
      for (let i = 0; i < legs.length; i++) {
        const ext = crouch * 0.8 + leap * 1.1;
        legs[i].rotation.x = -0.38 - ext * 0.68 + Math.sin(t * 4.2 + i * Math.PI) * 0.02;
        shins[i].rotation.x = 1.06 + ext * 0.88;
        feet[i].rotation.x = -0.24 - ext * 0.34;
      }
    }
  };
}

/* Artist-sculpted chibi companions.
   Shiba mesh + hand-painted albedo by zixisun02 (https://sketchfab.com/zixisun51),
   CC-BY-4.0 https://creativecommons.org/licenses/by/4.0/
   Corgi / Samoyed / Calico / Orange-tabby / Siamese GLBs are in-engine morphs
   and texture grades of that sculpt so every breed shares the same chibi sit. */

const PET_IDS = ['shiba', 'calico', 'corgi', 'orangecat', 'samoyed', 'siamese'];
const PET_LOOK = {
  shiba: { type: 'dog' },
  calico: { type: 'cat' },
  corgi: { type: 'dog' },
  orangecat: { type: 'cat' },
  samoyed: { type: 'dog' },
  siamese: { type: 'cat' }
};
const PET_GLB = {
  shiba: './assets_slimshi/models_slimshi/pet_shiba_slimshi.glb?v=chibi2',
  calico: './assets_slimshi/models_slimshi/pet_calico_slimshi.glb?v=chibi2',
  corgi: './assets_slimshi/models_slimshi/pet_corgi_slimshi.glb?v=chibi2',
  orangecat: './assets_slimshi/models_slimshi/pet_orangecat_slimshi.glb?v=chibi2',
  samoyed: './assets_slimshi/models_slimshi/pet_samoyed_slimshi.glb?v=chibi2',
  siamese: './assets_slimshi/models_slimshi/pet_siamese_slimshi.glb?v=chibi2'
};

const glbCache = new Map();
const glbReady = new Map();
let petLoader = null;
function getPetLoader() {
  if (!petLoader) petLoader = new GLTFLoader();
  return petLoader;
}

export function preloadPetGlb(id) {
  const key = PET_LOOK[id] ? id : 'shiba';
  if (glbCache.has(key)) return glbCache.get(key);
  const p = new Promise((res, rej) => {
    getPetLoader().load(PET_GLB[key], (gltf) => {
      const scene = gltf.scene || gltf.scenes[0];
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        if (o.geometry) {
          o.geometry.userData = o.geometry.userData || {};
          o.geometry.userData.shared = true;
        }
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          m.userData.shared = true;
          if (m.map) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.userData.shared = true;
            m.map.anisotropy = 8;
          }
          m.side = THREE.DoubleSide;
        }
      });
      glbReady.set(key, scene);
      res(scene);
    }, undefined, (err) => {
      glbCache.delete(key);
      rej(err);
    });
  });
  glbCache.set(key, p);
  return p;
}

if (typeof window !== 'undefined') {
  for (const id of PET_IDS) preloadPetGlb(id).catch(() => {});
}

function makeDummy(name) {
  const g = new THREE.Group();
  g.name = name;
  return g;
}

let PROXY_GEO = null;
let PROXY_MAT = null;
function makeProxy() {
  const g = new THREE.Group();
  g.name = 'pet_proxy';
  if (!PROXY_GEO) {
    PROXY_GEO = new THREE.BoxGeometry(0.26, 0.44, 0.34);
    PROXY_GEO.userData.shared = true;
  }
  if (!PROXY_MAT) {
    PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0, depthWrite: false });
    PROXY_MAT.userData.shared = true;
  }
  const hull = new THREE.Mesh(PROXY_GEO, PROXY_MAT);
  hull.position.y = 0.22;
  hull.name = 'pet_proxy_hull';
  g.add(hull);
  return g;
}

/** Drop a cloned pet instance without disposing the shared GLB template. */
export function disposePetInstance(group) {
  if (!group) return;
  if (group.parent) group.parent.remove(group);
  const seenGeo = new Set();
  const seenMat = new Set();
  group.traverse((o) => {
    if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared) && !seenGeo.has(o.geometry)) {
      seenGeo.add(o.geometry);
      o.geometry.dispose();
    }
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (!m || seenMat.has(m) || (m.userData && m.userData.shared)) continue;
      seenMat.add(m);
      if (m.dispose) m.dispose();
    }
  });
}

function groundGroup(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-4) root.position.y -= box.min.y;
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
  bodyPivot.name = 'pet_bodyPivot';
  g.add(bodyPivot);

  const head = makeDummy('pet_head_api');
  const tailPivot = makeDummy('pet_tail_api');
  const tail = tailPivot;
  const ears = [makeDummy('pet_ear_l'), makeDummy('pet_ear_r')];
  const frontLegs = [makeDummy('pet_leg_fl'), makeDummy('pet_leg_fr')];
  const hindLegs = [makeDummy('pet_leg_hl'), makeDummy('pet_leg_hr')];
  const tongue = makeDummy('pet_tongue');
  head.add(ears[0], ears[1]);
  bodyPivot.add(head, tailPivot, frontLegs[0], frontLegs[1], hindLegs[0], hindLegs[1]);

  let proxy = null;
  let mounted = false;
  const anim = { head, tail: tailPivot };

  const applyTemplate = (scene) => {
    if (mounted || !scene) return;
    mounted = true;
    if (proxy && proxy.parent) proxy.parent.remove(proxy);
    proxy = null;
    const clone = scene.clone(true);
    clone.name = 'pet_glb';
    bodyPivot.add(clone);
    const namedHead = clone.getObjectByName('pet_head');
    const namedTail = clone.getObjectByName('pet_tail');
    if (namedHead) anim.head = namedHead;
    if (namedTail) anim.tail = namedTail;
    groundGroup(g);
  };

  if (glbReady.has(id)) applyTemplate(glbReady.get(id));
  else {
    proxy = makeProxy();
    bodyPivot.add(proxy);
    preloadPetGlb(id).then(applyTemplate).catch(() => {});
  }

  return {
    group: g, bodyPivot, head, tail, tailPivot, tongue, ears, frontLegs, hindLegs,
    petId: id, speciesType: look.type, def,
    animate(t, mood) {
      const hNode = anim.head;
      const tNode = anim.tail;
      if (!mood) {
        bodyPivot.position.set(0, Math.sin(t * 2.2) * 0.004, 0);
        bodyPivot.rotation.set(Math.sin(t * 0.9) * 0.02, 0, Math.sin(t * 1.3) * 0.03);
        hNode.rotation.set(Math.sin(t * 0.9) * 0.06, 0, Math.sin(t * 1.3) * 0.10);
        tNode.rotation.set(0, Math.sin(t * (isCat ? 2.6 : 5.2)) * (isCat ? 0.12 : 0.18), Math.sin(t * 2.4) * 0.04);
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
      const strideBounce = Math.abs(strideSin) * 0.018 * trot;
      bodyPivot.position.y = breath + trot * 0.018 + strideBounce;
      bodyPivot.rotation.x = trot * 0.16 + ex * 0.05 * (1 - trot);
      bodyPivot.rotation.z = strideSin * 0.04 * trot;
      const idleTilt = Math.sin(t * 1.15) * 0.06 * (1 - ex * 0.5);
      const idleNod = Math.sin(t * 0.85) * 0.035 * (1 - ex * 0.5);
      hNode.rotation.set(idleNod - trot * 0.12 + lookPitch, lookYaw, idleTilt + tilt * 0.22);
      const wagRate = (isCat ? 3.6 : 8.5) + ex * (isCat ? 8 : 19) + trot * 8.0 + pant * 4.5;
      const wagAmp = (isCat ? 0.16 : 0.22) + ex * 0.36 + trot * 0.12;
      const wagVal = Math.sin(t * wagRate);
      tNode.rotation.y = wagVal * wagAmp;
      tNode.rotation.z = wagVal * wagAmp * 0.22;
      frontLegs[0].rotation.x = -0.22 * trot + strideSin * 0.4 * trot;
      frontLegs[1].rotation.x = -0.22 * trot - strideSin * 0.4 * trot;
      hindLegs[0].rotation.x = 0.16 * trot - strideSin * 0.32 * trot;
      hindLegs[1].rotation.x = 0.16 * trot + strideSin * 0.32 * trot;
      ears[0].rotation.z = (isCat ? 0.16 : 0.22) - 0.12 * perk;
      ears[1].rotation.z = -((isCat ? 0.16 : 0.22) - 0.12 * perk);
    }
  };
}

export function buildShiba(petId = getActivePetId()) {
  return buildPet(petId);
}
