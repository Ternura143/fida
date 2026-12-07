/* Things that are not fish but end up on the hook: junk from the ditch, and the shiba
   that every bluefin hopeful lands sooner or later. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './core_slimshi.js';
import { applyOptionalCustomStem, customTexRecord } from './customtex_slimshi.js';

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

/* A wet shiba, sitting or trotting along the pond bank. Built from soft rounded parts
   with a two-tone coat, crimson collar + brass bell, and zero-GC articulated limbs/ears/tail. */
export function buildShiba() {
  const g = new THREE.Group();
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  const tan = new THREE.MeshPhysicalMaterial({ color: 0xc97a3a, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(0xf0b070), sheenRoughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.6 });
  const cream = new THREE.MeshPhysicalMaterial({ color: 0xf2e6d0, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.3 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xb3352a, roughness: 0.55 });
  const bellMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.25, metalness: 0.88 });
  const tongueMat = new THREE.MeshPhysicalMaterial({ color: 0xe06a6a, roughness: 0.35, clearcoat: 1 });

  applyOptionalCustomStem(tan, 'map', 'critter_shiba_sesame_red_fur', { repeat: [2.1, 1.6], srgb: true });
  applyOptionalCustomStem(tan, 'bumpMap', 'critter_shiba_sesame_red_fur', {
    repeat: [2.1, 1.6],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.018; }
  });
  applyOptionalCustomStem(cream, 'bumpMap', 'critter_shiba_sesame_red_fur', {
    repeat: [2.1, 1.6],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.010; }
  });

  const sg = (k, fn) => sharedGeo('shiba-' + k, fn);
  const addTo = (parent, geo, mat, p, s = [1, 1, 1], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...s); m.rotation.set(...r);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // torso & fluffy chest
  addTo(bodyPivot, sg('b0', () => new THREE.SphereGeometry(0.16, 24, 18)), tan, [0, 0.2, 0], [1, 1.25, 1.05]);
  addTo(bodyPivot, sg('b1', () => new THREE.SphereGeometry(0.13, 20, 16)), cream, [0, 0.22, 0.07], [0.85, 1.2, 0.7]);
  addTo(bodyPivot, sg('b2', () => new THREE.SphereGeometry(0.15, 20, 16)), tan, [0, 0.1, -0.06], [1.1, 0.75, 1.15]);

  // woven red collar & tiny brass bell
  addTo(bodyPivot, sg('col', () => new THREE.TorusGeometry(0.106, 0.014, 8, 20)), collarMat, [0, 0.355, 0.032], [1, 1, 1.04], [Math.PI * 0.46, 0, 0]);
  const bell = addTo(bodyPivot, sg('bel', () => new THREE.SphereGeometry(0.019, 10, 8)), bellMat, [0, 0.332, 0.142]);

  // articulated front & hind leg pivots for cute rapid pondside steps ("小碎步")
  const frontLegs = [], hindLegs = [];
  for (const s of [-1, 1]) {
    const fPivot = new THREE.Group();
    fPivot.position.set(s * 0.07, 0.17, 0.11);
    bodyPivot.add(fPivot);
    addTo(fPivot, sg('l0', () => new THREE.CapsuleGeometry(0.035, 0.14, 6, 10)), cream, [0, -0.08, 0.01], [1, 1, 1], [0.1, 0, 0]);
    addTo(fPivot, sg('l1', () => new THREE.SphereGeometry(0.04, 12, 10)), cream, [0, -0.15, 0.04], [1, 0.6, 1.3]);
    frontLegs.push(fPivot);

    const hPivot = new THREE.Group();
    hPivot.position.set(s * 0.12, 0.11, -0.06);
    bodyPivot.add(hPivot);
    addTo(hPivot, sg('l2', () => new THREE.SphereGeometry(0.07, 14, 12)), tan, [0, -0.04, 0], [0.8, 0.8, 1.2]);
    addTo(hPivot, sg('l3', () => new THREE.SphereGeometry(0.036, 10, 8)), cream, [0, -0.09, 0.055], [0.95, 0.55, 1.25]);
    hindLegs.push(hPivot);
  }

  // head & perkable triangular Shiba ears
  const head = new THREE.Group();
  head.position.set(0, 0.46, 0.04);
  bodyPivot.add(head);
  addTo(head, sg('h0', () => new THREE.SphereGeometry(0.12, 24, 18)), tan, [0, 0, 0], [1.05, 0.95, 1]);
  addTo(head, sg('h1', () => new THREE.SphereGeometry(0.075, 18, 14)), cream, [0, -0.04, 0.08], [1.1, 0.75, 1.1]);
  addTo(head, sg('h2', () => new THREE.SphereGeometry(0.05, 14, 12)), cream, [-0.06, -0.02, 0.07], [1, 0.8, 0.8]);
  addTo(head, sg('h2', () => new THREE.SphereGeometry(0.05, 14, 12)), cream, [0.06, -0.02, 0.07], [1, 0.8, 0.8]);
  addTo(head, sg('h3', () => new THREE.SphereGeometry(0.018, 12, 10)), dark, [0, -0.015, 0.16], [1.2, 0.85, 0.8]);
  addTo(head, sg('h4', () => new THREE.SphereGeometry(0.014, 12, 10)), dark, [-0.045, 0.03, 0.105], [1, 1, 0.6]);
  addTo(head, sg('h4', () => new THREE.SphereGeometry(0.014, 12, 10)), dark, [0.045, 0.03, 0.105], [1, 1, 0.6]);
  addTo(head, sg('h5', () => new THREE.SphereGeometry(0.014, 10, 8)), cream, [-0.045, 0.058, 0.09], [1.4, 0.6, 0.6]);
  addTo(head, sg('h5', () => new THREE.SphereGeometry(0.014, 10, 8)), cream, [0.045, 0.058, 0.09], [1.4, 0.6, 0.6]);
  addTo(head, sg('hm', () => new THREE.TorusGeometry(0.02, 0.004, 6, 12, Math.PI)), dark, [0, -0.05, 0.135], [1, 1, 1], [0, 0, Math.PI]);
  const tongue = addTo(head, sg('ht', () => new THREE.SphereGeometry(0.018, 10, 8)), tongueMat, [0, -0.075, 0.13], [1, 0.5, 0.9]);

  const ears = [];
  for (const s of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(s * 0.064, 0.072, -0.006);
    earPivot.rotation.z = s * -0.25;
    head.add(earPivot);
    addTo(earPivot, sg('he0', () => new THREE.ConeGeometry(0.045, 0.09, 4)), tan, [0, 0.038, -0.004], [1, 1, 0.5]);
    addTo(earPivot, sg('he1', () => new THREE.ConeGeometry(0.028, 0.06, 4)), cream, [0, 0.033, 0.014], [1, 1, 0.3]);
    ears.push(earPivot);
  }

  // curled Shiba tail on a wag pivot at the base of the spine
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.19, -0.15);
  bodyPivot.add(tailPivot);
  const tail = addTo(tailPivot, sg('tail', () => new THREE.TorusGeometry(0.06, 0.03, 10, 20, Math.PI * 1.5)), tan, [0, 0.05, -0.05], [1, 1, 1], [0.3, Math.PI / 2, 0]);

  return {
    group: g, bodyPivot, head, tail, tailPivot, tongue, ears, frontLegs, hindLegs,
    animate(t, mood) {
      if (!mood) {
        bodyPivot.position.set(0, 0, 0);
        bodyPivot.rotation.set(0, 0, 0);
        tailPivot.rotation.set(0, 0, 0);
        tail.rotation.z = Math.sin(t * 14) * 0.35;
        head.rotation.set(Math.sin(t * 0.9) * 0.06, 0, Math.sin(t * 1.3) * 0.12);
        ears[0].rotation.set(0, 0, 0.25);
        ears[1].rotation.set(0, 0, -0.25);
        frontLegs[0].rotation.x = 0; frontLegs[1].rotation.x = 0;
        frontLegs[0].position.y = 0.17; frontLegs[1].position.y = 0.17;
        hindLegs[0].rotation.x = 0; hindLegs[1].rotation.x = 0;
        tongue.position.set(0, -0.075 + Math.sin(t * 7) * 0.004, 0.13);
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

      // Body bounce & forward crouch during cute rapid steps ("小碎步") + gentle panting breath when sitting
      const breath = Math.sin(t * (4.2 + pant * 7.5)) * (0.0025 + pant * 0.004);
      const strideSin = Math.sin(sp);
      const strideBounce = Math.abs(strideSin) * 0.022 * trot;
      bodyPivot.position.y = breath + trot * 0.022 + strideBounce;
      bodyPivot.rotation.x = trot * 0.28 + ex * 0.08 * (1 - trot);
      bodyPivot.rotation.z = strideSin * 0.048 * trot;

      // Rapid alternating paw patter while trotting + happy front-paw tippy-taps when peering eagerly
      const tapAmt = ex > 0.35 && trot < 0.15 ? (ex - 0.35) * 0.024 : 0;
      const tapL = tapAmt > 0 ? Math.max(0, Math.sin(t * 15)) * tapAmt : 0;
      const tapR = tapAmt > 0 ? Math.max(0, -Math.sin(t * 15)) * tapAmt : 0;
      frontLegs[0].position.y = 0.17 + tapL;
      frontLegs[1].position.y = 0.17 + tapR;
      frontLegs[0].rotation.x = -0.26 * trot + strideSin * 0.56 * trot - tapL * 3.5;
      frontLegs[1].rotation.x = -0.26 * trot - strideSin * 0.56 * trot - tapR * 3.5;
      hindLegs[0].rotation.x = 0.20 * trot - strideSin * 0.44 * trot;
      hindLegs[1].rotation.x = 0.20 * trot + strideSin * 0.44 * trot;

      // Perked alert ears ("竖耳") + subtle flutter
      const earPerkIn = 0.15 * perk;
      const earPitch = 0.18 * perk + Math.sin(t * 10.5) * 0.035 * ex;
      ears[0].rotation.set(earPitch, 0.08 * perk, 0.25 - earPerkIn);
      ears[1].rotation.set(earPitch, -0.08 * perk, -0.25 + earPerkIn);

      // Curious head-tilt ("歪头") & gaze toward feeding koi / prized fish
      const idleTilt = Math.sin(t * 1.15) * 0.06 * (1 - ex * 0.5);
      const idleNod = Math.sin(t * 0.85) * 0.035 * (1 - ex * 0.5);
      head.rotation.set(
        idleNod - trot * 0.22 + lookPitch,
        lookYaw,
        idleTilt + tilt * 0.28
      );

      // Cheerful curled tail wag ("欢快摇尾巴")
      const wagRate = 8.5 + ex * 19.0 + trot * 8.0 + pant * 4.5;
      const wagAmp = 0.22 + ex * 0.44 + trot * 0.14 + pant * 0.10;
      const wagVal = Math.sin(t * wagRate);
      tailPivot.rotation.y = wagVal * wagAmp * 0.85;
      tailPivot.rotation.z = wagVal * wagAmp * 0.45;
      tail.rotation.z = wagVal * (0.28 + ex * 0.28);

      // Happy panting tongue ("悠闲坐下喘气") & jingling brass bell
      const pantWave = Math.sin(t * (6.5 + pant * 8.5 + ex * 4.0));
      tongue.position.y = -0.074 - pant * 0.011 + pantWave * (0.0035 + pant * 0.0055);
      tongue.position.z = 0.13 + pant * 0.015 + ex * 0.005;
      bell.rotation.z = strideSin * 0.26 * trot + wagVal * 0.12 * ex;
    }
  };
}
