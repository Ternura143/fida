/* Things that are not fish but end up on the hook: junk from the ditch, and the shiba
   that every bluefin hopeful lands sooner or later. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './core_slimshi.js';
import { applyOptionalCustomStem, customTexRecord, petFurCanvasTex } from './customtex_slimshi.js';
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

/* Lifelike pondside companions: sculpted LatheGeometry anatomy, wet-cornea eyes, breed
   coats, and cat/dog-specific animation (including 小猫扒水). buildShiba stays the public
   entry so aquarium / dex / reveal keep working; pass a breed id to preview any unlock. */
const PET_LOOK = {
  shiba:     { type: 'dog', coat: 0xc97a3a, sheen: 0xf0b070, cream: 0xf3e6d0, irisL: 0x3a2412, irisR: 0x3a2412, ear: 'tri', tail: 'curl', acc: 'bell', bodyZ: 1.02, bodyY: 1.16, legY: 1.0,  ruff: 0.0, chubby: 0.02, furKey: 'shiba',    furStem: 'critter_shiba_sesame_red_fur', collar: 0xb3352a },
  calico:    { type: 'cat', coat: 0xf4ece3, sheen: 0xffe6c4, cream: 0xfff8f2, irisL: 0x2eaa6a, irisR: 0xd4a024, ear: 'cat', tail: 's',    acc: 'omamori', bodyZ: 0.92, bodyY: 1.05, legY: 0.92, ruff: 0.0, chubby: 0.08, furKey: 'calico',   furStem: 'pet_fur_calico_tricolor_seamless_uv', collar: 0x8e1c24 },
  corgi:     { type: 'dog', coat: 0xd4923a, sheen: 0xf0c878, cream: 0xfff4e4, irisL: 0x4a2a12, irisR: 0x4a2a12, ear: 'tri', tail: 'stub', acc: 'sailor', bodyZ: 1.28, bodyY: 0.92, legY: 0.58, ruff: 0.0, chubby: 0.10, furKey: 'corgi',    furStem: 'pet_fur_corgi_sable_fawn_uv', collar: 0x1c3568 },
  orangecat: { type: 'cat', coat: 0xe09038, sheen: 0xffc878, cream: 0xffe8c8, irisL: 0xd4841a, irisR: 0xd4841a, ear: 'cat', tail: 's',    acc: 'hat', bodyZ: 0.96, bodyY: 1.12, legY: 0.84, ruff: 0.0, chubby: 0.16, furKey: 'ginger',   furStem: 'pet_fur_ginger_mackerel_tabby_uv', collar: 0x6b4a22 },
  samoyed:   { type: 'dog', coat: 0xf4f1ea, sheen: 0xffffff, cream: 0xffffff, irisL: 0x1a120e, irisR: 0x1a120e, ear: 'tri', tail: 'plume', acc: 'scarf', bodyZ: 1.08, bodyY: 1.22, legY: 1.02, ruff: 0.16, chubby: 0.08, furKey: 'samoyed',  furStem: 'pet_fur_samoyed_cloud_white_uv', collar: 0x7ec8e8 },
  siamese:   { type: 'cat', coat: 0xf0e0c8, sheen: 0xffe8d0, cream: 0xfff6ea, irisL: 0x2a6adf, irisR: 0x2a6adf, ear: 'cat', tail: 's',    acc: 'goldbell', bodyZ: 0.90, bodyY: 1.08, legY: 0.96, ruff: 0.0, chubby: 0.0, furKey: 'siamese', furStem: 'pet_fur_siamese_cream_seal_uv', collar: 0xc9a44a, point: 0x5a3a28 }
};

function lathePts(pairs) {
  return pairs.map(([x, y]) => new THREE.Vector2(Math.max(0.0008, x), y));
}

function furMat(look, key) {
  const map = petFurCanvasTex(look.furKey || key);
  const m = new THREE.MeshPhysicalMaterial({
    color: look.coat, map, roughness: 0.72, sheen: 1,
    sheenColor: new THREE.Color(look.sheen), sheenRoughness: 0.48,
    clearcoat: 0.22, clearcoatRoughness: 0.62
  });
  if (look.furStem) {
    applyOptionalCustomStem(m, 'map', look.furStem, { repeat: [2.0, 1.5], srgb: true });
    applyOptionalCustomStem(m, 'bumpMap', look.furStem, { repeat: [2.0, 1.5], srgb: false, onApply: (mat) => { mat.bumpScale = 0.016; } });
  }
  applyOptionalCustomStem(m, 'normalMap', 'pet_fur_plush_shortcoat_normal_map', {
    repeat: [2.4, 1.8], srgb: false, onApply: (mat) => { mat.normalScale = new THREE.Vector2(0.42, 0.42); }
  });
  return m;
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

  const tan = furMat(look, look.furKey);
  const cream = new THREE.MeshPhysicalMaterial({
    color: look.cream, roughness: 0.78, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.5,
    map: petFurCanvasTex(look.furKey === 'samoyed' ? 'samoyed' : 'shiba')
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

  const sg = (k, fn) => sharedGeo('pet-' + k, fn);
  const addTo = (parent, geo, mat, p, s = [1, 1, 1], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...s); m.rotation.set(...r);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const torsoGeo = sg('torso', () => {
    const geo = new THREE.LatheGeometry(lathePts([
      [0.001, 0.38], [0.05, 0.36], [0.078, 0.32], [0.118, 0.26],
      [0.155, 0.20], [0.162, 0.14], [0.138, 0.08], [0.155, 0.03],
      [0.12, -0.01], [0.055, -0.04], [0.001, -0.05]
    ]), 32);
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
  addTo(bodyPivot, torsoGeo, tan, [0, 0.22, 0.02], [1.05 + look.chubby, look.bodyY, look.bodyZ]);
  addTo(bodyPivot, sg('chest', () => new THREE.SphereGeometry(0.12, 22, 16)), cream, [0, 0.21, 0.08], [0.92, 1.05, 0.72 + look.chubby]);
  if (look.ruff > 0) {
    addTo(bodyPivot, sg('ruff', () => new THREE.SphereGeometry(0.14, 20, 14)), cream, [0, 0.34, 0.04], [1.15 + look.ruff, 0.85, 1.05]);
  }
  if (id === 'corgi') {
    addTo(bodyPivot, sg('saddle', () => new THREE.SphereGeometry(0.11, 18, 14)), cream, [0, 0.26, -0.12], [1.05, 0.55, 0.7]);
    addTo(bodyPivot, sg('heartbutt', () => new THREE.SphereGeometry(0.07, 14, 12)), cream, [0, 0.16, -0.18], [1.15, 0.7, 0.55]);
  }

  addTo(bodyPivot, sg('col', () => new THREE.TorusGeometry(0.108, 0.013, 10, 24)), collarMat, [0, 0.355, 0.04], [1, 1, 1.05], [Math.PI * 0.46, 0, 0]);
  let bell = addTo(bodyPivot, sg('bel', () => new THREE.SphereGeometry(0.018, 12, 10)), metalMat, [0, 0.332, 0.148]);

  if (look.acc === 'omamori') {
    const charm = addTo(bodyPivot, sg('oma', () => new THREE.BoxGeometry(0.034, 0.046, 0.012)), new THREE.MeshStandardMaterial({ color: 0xb01c28, roughness: 0.45 }), [0, 0.30, 0.16]);
    addTo(charm, sg('oma-knot', () => new THREE.TorusGeometry(0.008, 0.0025, 6, 10)), metalMat, [0, 0.026, 0]);
    bell = charm;
  } else if (look.acc === 'sailor') {
    const ker = addTo(bodyPivot, sg('sail', () => new THREE.ConeGeometry(0.09, 0.05, 4)), new THREE.MeshStandardMaterial({ color: 0x1c3568, roughness: 0.55, side: THREE.DoubleSide }), [0, 0.33, 0.12], [1.1, 0.7, 0.45], [0.55, 0, 0]);
    addTo(ker, sg('sail-flap', () => new THREE.PlaneGeometry(0.05, 0.07)), new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.5, side: THREE.DoubleSide }), [0, -0.04, 0.01]);
    bell = ker;
  } else if (look.acc === 'scarf') {
    const scarf = addTo(bodyPivot, sg('scarf', () => new THREE.TorusGeometry(0.11, 0.022, 8, 20)), new THREE.MeshStandardMaterial({ color: 0x7ec8e8, roughness: 0.62 }), [0, 0.34, 0.05], [1, 1, 1.1], [Math.PI * 0.42, 0, 0]);
    addTo(scarf, sg('scarf-end', () => new THREE.BoxGeometry(0.04, 0.09, 0.012)), new THREE.MeshStandardMaterial({ color: 0x9ad4ee, roughness: 0.6 }), [0.04, -0.06, 0.02], [1, 1, 1], [0.3, 0, 0.2]);
    bell = scarf;
  } else if (look.acc === 'goldbell') {
    bell.material = new THREE.MeshStandardMaterial({ color: 0xf0d48a, roughness: 0.2, metalness: 0.92 });
  }

  const frontY = 0.17 * look.legY + (isCat ? 0.02 : 0);
  const hindY = 0.11 * look.legY;
  const frontLegs = [], hindLegs = [];
  const pawGeo = sg('paw', () => new THREE.SphereGeometry(0.038, 14, 12));
  const toeGeo = sg('toe', () => new THREE.SphereGeometry(0.011, 8, 6));
  const padGeo = sg('pad', () => new THREE.SphereGeometry(0.012, 8, 6));
  const capGeo = sg('legcap', () => new THREE.CapsuleGeometry(0.032, 0.13, 8, 12));
  const haunchGeo = sg('haunch', () => new THREE.SphereGeometry(0.068, 16, 14));
  for (const s of [-1, 1]) {
    const fPivot = new THREE.Group();
    fPivot.position.set(s * 0.072, frontY, 0.12);
    bodyPivot.add(fPivot);
    const legMat = (look.point && isCat) ? pointMat : cream;
    addTo(fPivot, capGeo, legMat, [0, -0.075 * look.legY, 0.01], [1, look.legY, 1], [0.12, 0, 0]);
    const paw = addTo(fPivot, pawGeo, cream, [0, -0.15 * look.legY, 0.038], [1.05, 0.58, 1.28]);
    addTo(paw, padGeo, padMat, [0, -0.55, 0.15], [1.4, 0.5, 1.1]);
    for (let i = -1; i <= 1; i++) addTo(paw, toeGeo, padMat, [i * 0.45, -0.35, 0.55], [1, 0.7, 1]);
    frontLegs.push(fPivot);

    const hPivot = new THREE.Group();
    hPivot.position.set(s * (0.10 + (id === 'corgi' ? 0.02 : 0)), hindY, -0.08 - (id === 'corgi' ? 0.04 : 0));
    bodyPivot.add(hPivot);
    addTo(hPivot, haunchGeo, tan, [0, -0.03, 0], [0.85, 0.82 * look.legY, 1.15]);
    addTo(hPivot, pawGeo, cream, [0, -0.09 * look.legY, 0.05], [0.95, 0.52, 1.2]);
    hindLegs.push(hPivot);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.455 + look.chubby * 0.08, 0.055);
  bodyPivot.add(head);
  const headGeo = sg('head', () => {
    const geo = new THREE.LatheGeometry(lathePts([
      [0.001, 0.11], [0.055, 0.10], [0.10, 0.06], [0.112, 0.015],
      [0.10, -0.02], [0.072, -0.05], [0.042, -0.075], [0.018, -0.095], [0.001, -0.10]
    ]), 28);
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
  addTo(head, headGeo, tan, [0, 0.01, 0.01], [1.08 + look.chubby, 0.96 + look.chubby, 1.02]);
  addTo(head, sg('cheek', () => new THREE.SphereGeometry(0.055, 16, 14)), cream, [-0.055, -0.02, 0.055], [1.05 + look.chubby * 2, 0.82, 0.9]);
  addTo(head, sg('cheek', () => new THREE.SphereGeometry(0.055, 16, 14)), cream, [0.055, -0.02, 0.055], [1.05 + look.chubby * 2, 0.82, 0.9]);
  addTo(head, sg('muzzle', () => new THREE.SphereGeometry(0.048, 16, 12)), isCat && look.point ? pointMat : cream, [0, -0.035, 0.095], [isCat ? 0.85 : 1.12, 0.7, isCat ? 0.95 : 1.15]);
  addTo(head, sg('nose', () => new THREE.SphereGeometry(0.016, 12, 10)), dark, [0, -0.02, 0.155], [1.15, 0.8, 0.7]);
  addTo(head, sg('brow', () => new THREE.SphereGeometry(0.016, 10, 8)), cream, [-0.048, 0.05, 0.09], [1.35, 0.55, 0.55]);
  addTo(head, sg('brow', () => new THREE.SphereGeometry(0.016, 10, 8)), cream, [0.048, 0.05, 0.09], [1.35, 0.55, 0.55]);
  addTo(head, sg('smile', () => new THREE.TorusGeometry(0.018, 0.0035, 6, 12, Math.PI)), dark, [0, -0.055, 0.14], [1, 1, 1], [0, 0, Math.PI]);
  const tongue = addTo(head, sg('tongue', () => new THREE.SphereGeometry(0.017, 10, 8)), tongueMat, [0, -0.078, 0.132], [1, isCat ? 0.15 : 0.5, 0.9]);
  tongue.visible = !isCat;

  const eyeGeo = sg('eye-ball', () => new THREE.SphereGeometry(0.018, 16, 12));
  const irisGeo = sg('eye-iris', () => new THREE.SphereGeometry(0.012, 14, 10));
  const pupilGeo = sg('eye-pupil', () => new THREE.SphereGeometry(0.006, 10, 8));
  const corneaGeo = sg('eye-cornea', () => new THREE.SphereGeometry(0.019, 14, 10));
  const glintGeo = sg('eye-glint', () => new THREE.SphereGeometry(0.0042, 8, 6));
  const sclera = new THREE.MeshPhysicalMaterial({ color: 0xf8f6f2, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
  const corneaMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transmission: 0.55, thickness: 0.02, ior: 1.38, transparent: true, opacity: 0.22, clearcoat: 1 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const makeEye = (sx, irisHex) => {
    const wrap = new THREE.Group();
    wrap.position.set(sx * 0.046, 0.028, 0.108);
    head.add(wrap);
    addTo(wrap, eyeGeo, sclera, [0, 0, 0], [1, 1, 0.72]);
    const irisM = new THREE.MeshPhysicalMaterial({ color: irisHex, roughness: 0.22, clearcoat: 0.6, emissive: new THREE.Color(irisHex), emissiveIntensity: 0.07 });
    addTo(wrap, irisGeo, irisM, [0, 0, 0.006], [1, 1, 0.55]);
    addTo(wrap, pupilGeo, dark, [0, 0, 0.011], [isCat ? 0.7 : 1, 1, 0.45]);
    addTo(wrap, corneaGeo, corneaMat, [0, 0, 0.002], [1, 1, 0.78]);
    addTo(wrap, glintGeo, glintMat, [-0.005, 0.006, 0.016]);
    addTo(wrap, glintGeo, glintMat, [0.004, -0.002, 0.015], [0.55, 0.55, 0.55]);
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
    earPivot.position.set(s * (isCat ? 0.055 : 0.062), isCat ? 0.078 : 0.07, isCat ? -0.01 : -0.008);
    earPivot.rotation.z = s * (isCat ? -0.18 : -0.22);
    head.add(earPivot);
    addTo(earPivot, earOuter, (look.point && isCat) ? pointMat : tan, [0, 0, 0], [1, 1, 0.42]);
    addTo(earPivot, earInner, pink, [0, 0.004, 0.012], [1, 1, 0.28]);
    ears.push(earPivot);
  }

  if (isCat) {
    const whiskGeo = sg('whisk', () => new THREE.CylinderGeometry(0.0012, 0.0008, 0.085, 4));
    const whiskMat = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.4 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const w = addTo(head, whiskGeo, whiskMat, [s * 0.055, -0.03 + i * 0.012, 0.12], [1, 1, 1], [0, 0, s * (1.15 + i * 0.12)]);
        w.castShadow = false;
      }
    }
  }

  if (look.acc === 'hat') {
    const hat = new THREE.Group();
    hat.position.set(0.02, 0.10, 0.01);
    hat.rotation.z = -0.18;
    head.add(hat);
    const straw = new THREE.MeshStandardMaterial({ color: 0xd2b36a, roughness: 0.7 });
    addTo(hat, sg('hat-brim', () => new THREE.CylinderGeometry(0.09, 0.09, 0.008, 20)), straw, [0, 0, 0]);
    addTo(hat, sg('hat-crown', () => new THREE.ConeGeometry(0.055, 0.045, 16)), straw, [0, 0.024, 0]);
    bell = hat;
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.20, -0.16 - (id === 'corgi' ? 0.04 : 0));
  bodyPivot.add(tailPivot);
  const tailSegs = [];
  let tail = tailPivot;
  if (look.tail === 'curl') {
    tail = addTo(tailPivot, sg('tail-curl', () => new THREE.TorusGeometry(0.058, 0.028, 12, 22, Math.PI * 1.55)), tan, [0, 0.05, -0.04], [1, 1, 1], [0.32, Math.PI / 2, 0]);
  } else if (look.tail === 'stub') {
    tail = addTo(tailPivot, sg('tail-stub', () => new THREE.SphereGeometry(0.04, 12, 10)), cream, [0, 0.02, -0.02], [1.15, 0.7, 0.85]);
  } else if (look.tail === 'plume') {
    tail = addTo(tailPivot, sg('tail-plume', () => new THREE.TorusGeometry(0.07, 0.038, 12, 22, Math.PI * 1.35)), cream, [0, 0.07, -0.03], [1.1, 1.15, 1], [0.15, Math.PI / 2, 0]);
  } else {
    const segGeo = sg('tail-seg', () => new THREE.CapsuleGeometry(0.022, 0.055, 6, 10));
    let parent = tailPivot;
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, 0.01, i === 0 ? 0 : -0.052);
      parent.add(seg);
      addTo(seg, segGeo, (look.point && i > 2) ? pointMat : tan, [0, 0, -0.028], [1 - i * 0.1, 1, 1], [Math.PI / 2, 0, 0]);
      tailSegs.push(seg);
      parent = seg;
    }
    tail = tailSegs[0] || tailPivot;
  }

  const baseFrontY = frontY;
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
        if (!isCat) tongue.position.set(0, -0.075 + Math.sin(t * 7) * 0.004, 0.13);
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
        tongue.position.y = -0.074 - pant * 0.011 + pantWave * (0.0035 + pant * 0.0055);
        tongue.position.z = 0.13 + pant * 0.015 + ex * 0.005;
      }
      bell.rotation.z = strideSin * 0.26 * trot + wagVal * 0.12 * ex;
    }
  };
}

export function buildShiba(petId = getActivePetId()) {
  return buildPet(petId);
}
