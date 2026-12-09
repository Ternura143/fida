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
