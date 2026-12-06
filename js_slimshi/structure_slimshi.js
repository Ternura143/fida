/* 结构区: the things in the water a lure angler casts at — a fallen tree lying out from the
   bank, a stand of drowned stumps, a rock pile breaking the surface, a weed bed with pads.
   Predators hold tight to them. A lure that lands close and works past the edge gets more and
   bigger strikes; one thrown into the middle of it snags. So the cast itself is the skill.

   Built per lure swim from the swim's own shape (fishZone, depthAt, the angler and the way
   they face), so it works everywhere without editing the places. */

import * as THREE from 'three';
import { scanProp, scanRocks, scanSize } from './scan_slimshi.js';
import { bladeClump, foliageMaterial, scatterInstances, lilyPads, seeded } from './nature_slimshi.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const STRUCTURE_NAMES = {
  timber: ['倒木', 'Fallen timber'], stumps: ['树桩群', 'Drowned stumps'], rocks: ['乱石堆', 'Rock pile'], weeds: ['草洲', 'Weed bed']
};

export function createStructures(spot, { water, seed = 11 } = {}) {
  const group = new THREE.Group();
  const items = [];
  if (!spot || !spot.fishZone || !spot.depthAt || !spot.angler) return { group, items, near: () => null, dispose() {} };
  const rng = seeded(seed + (spot.id || '').length * 31);
  const A = spot.angler;
  const look = spot.look ? new THREE.Vector3(spot.look.x, 0, spot.look.z).normalize() : new THREE.Vector3(0, 0, -1);
  const yaw0 = Math.atan2(-look.x, -look.z);
  const wy = (x, z) => (water ? water.heightAt(x, z, 0) : 0);
  const maxD = Math.min(34, (spot.cast && spot.cast.maxDist) || 34);
  // candidate points in the water in front of the angler, spread across the view
  const kinds = spot.id === 'stream' ? ['rocks', 'timber', 'rocks'] : spot.id === 'coast' ? ['rocks', 'rocks', 'rocks'] : ['timber', 'weeds', 'stumps', 'rocks', 'weeds'];
  const want = Math.min(kinds.length, spot.id === 'ditch' ? 2 : 5);
  const tries = 400;
  for (let k = 0, n = 0; k < tries && n < want; k++) {
    const a = yaw0 + (rng() - 0.5) * 1.75, d = 8 + rng() * (maxD - 8);
    const x = A.x - Math.sin(a) * d, z = A.z - Math.cos(a) * d;
    if (!spot.fishZone(x, z)) continue;
    const depth = spot.depthAt(x, z);
    if (depth < 0.5 || depth > 4.5) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < 7)) continue;
    const type = kinds[n];
    const it = { type, x, z, r: 1.6, depth, snag: 0.5, bonus: 1.8, yaw: rng() * Math.PI * 2 };
    build(it);
    items.push(it); n++;
  }

  function build(it) {
    const y = wy(it.x, it.z);
    const bed = y - it.depth;
    if (it.type === 'timber') {
      // a dead trunk lying from the bed up through the surface, its crown of bare limbs out of
      // the water; the part under the surface is what the fish sit in
      const s = scanSize('dead_tree_trunk');
      const len = Math.max(s.x, s.z, 0.1);
      const want = 6.5 + rng() * 3;
      const trunk = scanProp('dead_tree_trunk', { scale: want / len, ry: 0 });
      const holder = new THREE.Group();
      holder.add(trunk);
      holder.position.set(it.x, bed + 0.05, it.z);
      holder.rotation.set(0, it.yaw, -Math.atan2(it.depth + 0.4, want) * 0.9);
      group.add(holder);
      // drowned limbs sticking up through the surface, so the tree reads from the bank
      const limbMat = new THREE.MeshStandardMaterial({ color: 0x4a443a, roughness: 0.95 });
      const wetMat = new THREE.MeshStandardMaterial({ color: 0x2e2b25, roughness: 0.4 });
      for (let i = 0; i < 6; i++) {
        const u = 0.25 + i * 0.12;
        const px = it.x + Math.cos(it.yaw) * (u - 0.5) * want, pz = it.z - Math.sin(it.yaw) * (u - 0.5) * want;
        const h = it.depth + 0.3 + rng() * 1.1;
        const geo = new THREE.CylinderGeometry(0.018 + rng() * 0.01, 0.05 + rng() * 0.03, h, 7);
        const m = new THREE.Mesh(geo, i % 2 ? limbMat : wetMat);
        m.position.set(px + (rng() - 0.5) * 0.6, bed + h / 2, pz + (rng() - 0.5) * 0.6);
        m.rotation.set((rng() - 0.5) * 0.7, rng() * 3, (rng() - 0.5) * 0.7);
        m.castShadow = true;
        group.add(m);
      }
      it.r = want * 0.5; it.snag = 0.55; it.bonus = 2.2; it.long = want;
    } else if (it.type === 'stumps') {
      const n = 4 + ((rng() * 4) | 0);
      const s = scanSize('tree_stump_01');
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, d = rng() * 2.4;
        const px = it.x + Math.cos(a) * d, pz = it.z + Math.sin(a) * d;
        const top = wy(px, pz) + 0.05 + rng() * 0.35;
        const bedHere = wy(px, pz) - spot.depthAt(px, pz);
        const h = top - bedHere;
        const st = scanProp('tree_stump_01', { scale: Math.max(0.4, h / Math.max(0.1, s.y)) * (0.8 + rng() * 0.3), ry: rng() * 6 });
        st.position.set(px, bedHere - 0.05, pz);
        group.add(st);
      }
      it.r = 3; it.snag = 0.4; it.bonus = 1.9;
    } else if (it.type === 'rocks') {
      const pts = [];
      const n = 5 + ((rng() * 6) | 0);
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, d = rng() * 2.2;
        const px = it.x + Math.cos(a) * d, pz = it.z + Math.sin(a) * d;
        const b = wy(px, pz) - spot.depthAt(px, pz);
        // the middle ones break the surface; the outer ones stay just under it
        const s = (i < 3 ? 1.0 + rng() * 0.8 : 0.5 + rng() * 0.6) * (0.6 + Math.min(1, it.depth / 2));
        pts.push({ x: px, y: b, z: pz, s, ry: rng() * 6, sy: i < 3 ? (it.depth + 0.4) / Math.max(0.3, s) * 0.9 : 0.6 });
      }
      group.add(scanRocks(pts, { kit: 'mixed', waterY: wy(it.x, it.z), wet: 0.5, moss: 0.4, sink: 0.1 }));
      it.r = 2.6; it.snag = 0.35; it.bonus = 1.8;
    } else {
      // weeds: an emergent stand with lily pads round it; soft plastics come through, trebles do not
      const geo = bladeClump({ seed: 17 + ((rng() * 50) | 0), blades: 30, radius: 0.35, hMin: 0.9, hMax: 1.8, wBase: 0.018, lean: 0.25, dryShare: 0.15 });
      const mat = foliageMaterial(null, { sway: 0.3, translucency: 0.3, vertexColors: true, roughness: 0.7 });
      const pts = [];
      for (let i = 0; i < 22; i++) {
        const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 2.8;
        const px = it.x + Math.cos(a) * d * 1.3, pz = it.z + Math.sin(a) * d;
        pts.push({ x: px, y: wy(px, pz) - 0.25, z: pz, s: 0.7 + rng() * 0.6, ry: rng() * 6 });
      }
      group.add(scatterInstances(geo, mat.mat, mat.depth, pts, { tint: 0.25 }));
      const pads = [];
      for (let i = 0; i < 26; i++) {
        const a = rng() * Math.PI * 2, d = 2.6 + rng() * 2.2;
        const px = it.x + Math.cos(a) * d * 1.2, pz = it.z + Math.sin(a) * d;
        pads.push({ x: px, y: wy(px, pz) + 0.006, z: pz, s: 0.28 + rng() * 0.3, ry: rng() * 6 });
      }
      group.add(lilyPads(pads));
      it.r = 3.4; it.snag = 0.5; it.bonus = 1.7; it.weeds = true;
    }
    group.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  }

  /* how far a point is from the nearest structure's edge (negative = inside it) */
  function near(p) {
    let best = null, bd = Infinity;
    for (const it of items) {
      let d;
      if (it.type === 'timber') {
        // distance to the trunk's line, not its centre
        const dx = Math.cos(it.yaw), dz = -Math.sin(it.yaw);
        const rx = p.x - it.x, rz = p.z - it.z;
        const t = clamp(rx * dx + rz * dz, -it.long / 2, it.long / 2);
        d = Math.hypot(rx - dx * t, rz - dz * t) - 0.9;
      } else d = Math.hypot(p.x - it.x, p.z - it.z) - it.r;
      if (d < bd) { bd = d; best = it; }
    }
    return best ? { item: best, edge: bd } : null;
  }

  return {
    group, items, near,
    dispose() { group.removeFromParent(); }
  };
}
