/* Things that are not fish but end up on the hook: junk from the ditch, and the shiba
   that every bluefin hopeful lands sooner or later. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './core_slimshi.js';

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

/* A wet shiba, sitting. Built from soft rounded parts with a two-tone coat. */
export function buildShiba() {
  const g = new THREE.Group();
  const tan = new THREE.MeshPhysicalMaterial({ color: 0xc97a3a, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(0xf0b070), sheenRoughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.6 });
  const cream = new THREE.MeshPhysicalMaterial({ color: 0xf2e6d0, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.3 });
  const sg = (k, fn) => sharedGeo('shiba-' + k, fn);
  const add = (geo, mat, p, s = [1, 1, 1], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true; g.add(m); return m;
  };
  // body: sitting upright
  add(sg('b0', () => new THREE.SphereGeometry(0.16, 24, 18)), tan, [0, 0.2, 0], [1, 1.25, 1.05]);
  add(sg('b1', () => new THREE.SphereGeometry(0.13, 20, 16)), cream, [0, 0.22, 0.07], [0.85, 1.2, 0.7]);
  add(sg('b2', () => new THREE.SphereGeometry(0.15, 20, 16)), tan, [0, 0.1, -0.06], [1.1, 0.75, 1.15]);
  // legs
  for (const s of [-1, 1]) {
    add(sg('l0', () => new THREE.CapsuleGeometry(0.035, 0.14, 6, 10)), cream, [s * 0.07, 0.09, 0.12], [1, 1, 1], [0.1, 0, 0]);
    add(sg('l1', () => new THREE.SphereGeometry(0.04, 12, 10)), cream, [s * 0.07, 0.02, 0.15], [1, 0.6, 1.3]);
    add(sg('l2', () => new THREE.SphereGeometry(0.07, 14, 12)), tan, [s * 0.12, 0.07, -0.06], [0.8, 0.8, 1.2]);
  }
  // head
  const head = new THREE.Group();
  head.position.set(0, 0.46, 0.04);
  g.add(head);
  const hadd = (geo, mat, p, s = [1, 1, 1], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true; head.add(m); return m;
  };
  hadd(sg('h0', () => new THREE.SphereGeometry(0.12, 24, 18)), tan, [0, 0, 0], [1.05, 0.95, 1]);
  hadd(sg('h1', () => new THREE.SphereGeometry(0.075, 18, 14)), cream, [0, -0.04, 0.08], [1.1, 0.75, 1.1]);
  hadd(sg('h2', () => new THREE.SphereGeometry(0.05, 14, 12)), cream, [-0.06, -0.02, 0.07], [1, 0.8, 0.8]);
  hadd(sg('h2', () => new THREE.SphereGeometry(0.05, 14, 12)), cream, [0.06, -0.02, 0.07], [1, 0.8, 0.8]);
  hadd(sg('h3', () => new THREE.SphereGeometry(0.018, 12, 10)), dark, [0, -0.015, 0.16], [1.2, 0.85, 0.8]);
  hadd(sg('h4', () => new THREE.SphereGeometry(0.014, 12, 10)), dark, [-0.045, 0.03, 0.105], [1, 1, 0.6]);
  hadd(sg('h4', () => new THREE.SphereGeometry(0.014, 12, 10)), dark, [0.045, 0.03, 0.105], [1, 1, 0.6]);
  hadd(sg('h5', () => new THREE.SphereGeometry(0.014, 10, 8)), cream, [-0.045, 0.058, 0.09], [1.4, 0.6, 0.6]);
  hadd(sg('h5', () => new THREE.SphereGeometry(0.014, 10, 8)), cream, [0.045, 0.058, 0.09], [1.4, 0.6, 0.6]);
  hadd(sg('hm', () => new THREE.TorusGeometry(0.02, 0.004, 6, 12, Math.PI)), dark, [0, -0.05, 0.135], [1, 1, 1], [0, 0, Math.PI]);
  const tongue = hadd(sg('ht', () => new THREE.SphereGeometry(0.018, 10, 8)), new THREE.MeshPhysicalMaterial({ color: 0xe06a6a, roughness: 0.35, clearcoat: 1 }), [0, -0.075, 0.13], [1, 0.5, 0.9]);
  for (const s of [-1, 1]) {
    hadd(sg('he0', () => new THREE.ConeGeometry(0.045, 0.09, 4)), tan, [s * 0.065, 0.11, -0.01], [1, 1, 0.5], [0, 0, s * -0.25]);
    hadd(sg('he1', () => new THREE.ConeGeometry(0.028, 0.06, 4)), cream, [s * 0.064, 0.105, 0.008], [1, 1, 0.3], [0, 0, s * -0.25]);
  }
  // the curled tail
  const tail = add(sg('tail', () => new THREE.TorusGeometry(0.06, 0.03, 10, 20, Math.PI * 1.5)), tan, [0, 0.24, -0.2], [1, 1, 1], [0.3, Math.PI / 2, 0]);
  return {
    group: g, head, tail, tongue,
    animate(t) {
      tail.rotation.z = Math.sin(t * 14) * 0.35;
      head.rotation.z = Math.sin(t * 1.3) * 0.12;
      head.rotation.x = Math.sin(t * 0.9) * 0.06;
      tongue.position.y = -0.075 + Math.sin(t * 7) * 0.004;
    }
  };
}
