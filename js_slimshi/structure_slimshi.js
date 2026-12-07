/* 结构区 (Underwater & Emergent Cover Structures):
   Visible obstacle zones — drowned fallen timber & stumps ('snag'), submerged/awash mossy
   rock reefs ('reef'), lotus stem & emergent weed beds ('weeds'), and weathered pier/bridge
   pilings ('piling').

   - populateSpotStructures(spot, opts): builds permanent 3D cover inside spot.root and exposes
     spot.structures + spot.nearestCover(pos) across every fishing method.
   - nearestCover(spot, pos): queries the nearest cover obstacle ('snag' | 'reef' | 'weeds' | 'piling'),
     returning signed edge distance, centre distance, world coordinates and abrasion factor for
     both lure casting and big-fish structure-run line-control mechanics.
   - createStructures(spot, opts): lure-mode handle; reuses spot.structures when already built
     (supplying lightweight invisible line-collider proxies so switching modes never duplicates
     or tears down permanent spot geometry), or builds standalone cover if none exists. */

import * as THREE from 'three';
import { scanProp, scanRocks, scanSize, wetRock } from './scan_slimshi.js';
import { bladeClump, foliageMaterial, scatterInstances, lilyPads, rockGeometry, rockMaterial, seeded, cardGeometry } from './nature_slimshi.js';
import { tex } from './core_slimshi.js';
import { applyCustomMap, customCutoutAlphaTex } from './customtex_slimshi.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const COVER_TYPES = ['snag', 'reef', 'weeds', 'piling'];

export const STRUCTURE_NAMES = {
  snag: ['枯木沉桩', 'Submerged snag'],
  reef: ['乱石暗礁', 'Rocky reef'],
  weeds: ['荷叶水草区', 'Lotus & weed bed'],
  piling: ['老木桥桩', 'Timber pilings'],
  timber: ['倒木', 'Fallen timber'],
  stumps: ['树桩群', 'Drowned stumps'],
  rocks: ['乱石堆', 'Rock pile']
};

/* Shared unit primitives (userData.shared = true so disposeTree keeps them resident in VRAM) */
let GEO_LIMB = null, GEO_STEM = null, GEO_PILE = null, GEO_BRACE = null, GEO_PROXY_CYL = null, GEO_PROXY_SPH = null;
function sharedGeos() {
  if (!GEO_LIMB) {
    GEO_LIMB = new THREE.CylinderGeometry(0.42, 1.0, 1.0, 7);
    GEO_LIMB.userData.shared = true;
    GEO_STEM = new THREE.CylinderGeometry(0.008, 0.013, 1.0, 5);
    GEO_STEM.translate(0, -0.5, 0);
    GEO_STEM.userData.shared = true;
    GEO_PILE = new THREE.CylinderGeometry(0.095, 0.115, 1.0, 10);
    GEO_PILE.userData.shared = true;
    GEO_BRACE = new THREE.BoxGeometry(0.05, 1.0, 0.11);
    GEO_BRACE.userData.shared = true;
    GEO_PROXY_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 6);
    GEO_PROXY_CYL.userData.shared = true;
    GEO_PROXY_SPH = new THREE.BoxGeometry(1, 1, 1);
    GEO_PROXY_SPH.userData.shared = true;
  }
  return { GEO_LIMB, GEO_STEM, GEO_PILE, GEO_BRACE, GEO_PROXY_CYL, GEO_PROXY_SPH };
}

const coverCutoutCache = new Map();
function coverCutoutPair(stem, {
  sway = 0.12,
  translucency = 0.22,
  color = 0xd6ceb8,
  texOpts = {}
} = {}) {
  if (coverCutoutCache.has(stem)) return coverCutoutCache.get(stem);
  const map = customCutoutAlphaTex(stem, {
    size: 512,
    low: 8,
    high: 38,
    chromaWeight: 0.58,
    clampEdge: true,
    ...texOpts
  });
  const pair = foliageMaterial(map, { sway, translucency, color });
  pair.mat.side = THREE.DoubleSide;
  pair.mat.alphaTest = 0.30;
  pair.mat.needsUpdate = true;
  if (pair.depth) {
    pair.depth.side = THREE.DoubleSide;
    pair.depth.alphaTest = 0.30;
    pair.depth.needsUpdate = true;
  }
  const out = { map, mat: pair.mat, depth: pair.depth };
  coverCutoutCache.set(stem, out);
  return out;
}

function canonicalType(raw) {
  if (raw === 'snag' || raw === 'timber' || raw === 'stumps') return 'snag';
  if (raw === 'reef' || raw === 'rocks') return 'reef';
  if (raw === 'piling') return 'piling';
  return 'weeds';
}

function normalizeItem(it, wy = 0) {
  const cType = canonicalType(it.type || it.kind);
  const kind = it.kind || it.type || cType;
  const y = it.y != null ? it.y : wy;
  const labels = STRUCTURE_NAMES[cType] || STRUCTURE_NAMES.snag;
  const r = it.r || 2.4;
  return {
    ...it,
    type: cType,
    coverType: cType,
    kind,
    x: it.x,
    y,
    z: it.z,
    pos: it.pos && it.pos.isVector3 ? it.pos : new THREE.Vector3(it.x, y, it.z),
    r,
    radius: r,
    depth: it.depth != null ? it.depth : 1.2,
    snag: it.snag != null ? it.snag : (cType === 'snag' ? 0.56 : cType === 'piling' ? 0.52 : cType === 'reef' ? 0.42 : 0.48),
    abrasion: it.abrasion != null ? it.abrasion : (cType === 'reef' ? 0.92 : cType === 'piling' ? 0.88 : cType === 'snag' ? 0.84 : 0.38),
    bonus: it.bonus != null ? it.bonus : (cType === 'snag' ? 2.15 : cType === 'piling' ? 2.05 : cType === 'reef' ? 1.9 : 1.75),
    weeds: cType === 'weeds',
    yaw: it.yaw || 0,
    long: it.long || 0,
    zh: it.zh || labels[0],
    en: it.en || labels[1]
  };
}

/* Query the nearest obstacle cover to world position `pos` ({ x, z }).
   Returns null if the spot has no structures, otherwise:
   { item, type: 'snag'|'reef'|'weeds'|'piling', x, y, z, pos, r, dist, edge, inside, snag, abrasion, bonus }
   where `edge < 0` means `pos` is inside the obstacle's snag/abrasion footprint. */
export function nearestCover(spotOrList, pos) {
  if (!spotOrList || !pos) return null;
  const list = Array.isArray(spotOrList)
    ? spotOrList
    : Array.isArray(spotOrList.structures)
      ? spotOrList.structures
      : (spotOrList.items || null);
  if (!list || !list.length) return null;

  let best = null, bestEdge = Infinity, bestDist = Infinity;
  for (const it of list) {
    if (!it || !Number.isFinite(it.x + it.z)) continue;
    let edge, centerDist;
    if (it.long && it.long > 1.2) {
      // Elongated fallen trunk or timber piling row: distance to its axis segment
      const dx = Math.cos(it.yaw || 0), dz = -Math.sin(it.yaw || 0);
      const rx = pos.x - it.x, rz = pos.z - it.z;
      const t = clamp(rx * dx + rz * dz, -it.long * 0.5, it.long * 0.5);
      centerDist = Math.hypot(rx - dx * t, rz - dz * t);
      edge = centerDist - (it.halfWidth || 0.95);
    } else {
      centerDist = Math.hypot(pos.x - it.x, pos.z - it.z);
      edge = centerDist - (it.r || 2.2);
    }
    if (edge < bestEdge) {
      bestEdge = edge;
      bestDist = centerDist;
      best = it;
    }
  }
  if (!best) return null;
  return {
    item: best,
    type: best.type,
    x: best.x,
    y: best.y,
    z: best.z,
    pos: best.pos,
    r: best.r,
    dist: bestDist,
    edge: bestEdge,
    inside: bestEdge < 0,
    snag: best.snag,
    abrasion: best.abrasion,
    bonus: best.bonus
  };
}

function buildStructureVisual(group, it, spot, water, rng) {
  const { GEO_LIMB, GEO_STEM, GEO_PILE, GEO_BRACE } = sharedGeos();
  const wy = (x, z) => (water && water.heightAt ? water.heightAt(x, z, 0) : 0);
  const y = wy(it.x, it.z);
  const bed = y - it.depth;
  const colliders = [];

  if (it.kind === 'timber') {
    // Fallen dead trunk angling from the shallow bed up through the surface, with wet gnarled limbs
    const s = scanSize('dead_tree_trunk');
    const len = Math.max(s.x, s.z, 0.1);
    const want = 6.2 + rng() * 3.0;
    const trunk = scanProp('dead_tree_trunk', { scale: want / len, ry: 0 });
    const holder = new THREE.Group();
    holder.add(trunk);
    holder.position.set(it.x, bed + 0.06, it.z);
    holder.rotation.set(0, it.yaw, -Math.atan2(it.depth + 0.42, want) * 0.88);
    group.add(holder);

    const limbDry = new THREE.MeshStandardMaterial({ map: tex('bark_albedo_slimshi.jpg'), color: 0x5c5346, roughness: 0.94 });
    const limbWet = wetRock(limbDry, { waterY: y, wet: 0.36, moss: 0.25 });
    for (let i = 0; i < 6; i++) {
      const u = 0.20 + i * 0.13;
      const px = it.x + Math.cos(it.yaw) * (u - 0.5) * want + (rng() - 0.5) * 0.55;
      const pz = it.z - Math.sin(it.yaw) * (u - 0.5) * want + (rng() - 0.5) * 0.55;
      const h = it.depth + 0.28 + rng() * 1.05;
      const r0 = 0.042 + rng() * 0.028;
      const m = new THREE.Mesh(GEO_LIMB, i % 2 ? limbDry : limbWet);
      m.scale.set(r0, h, r0);
      m.position.set(px, bed + h * 0.5, pz);
      m.rotation.set((rng() - 0.5) * 0.65, rng() * 3.14, (rng() - 0.5) * 0.65);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
      colliders.push({ kind: 'cyl', x: px, y: bed + h * 0.5, z: pz, r: 0.12, h });
    }
    const snagCutout = coverCutoutPair('foliage_drowned_cedar_snag_branch_cutout', {
      sway: 0.04,
      translucency: 0.16,
      color: 0xd1c4b4,
      texOpts: { high: 42 }
    });
    const snagCards = [];
    for (let i = 0; i < 6; i++) {
      const u = 0.16 + i * 0.14;
      snagCards.push({
        x: (u - 0.5) * want,
        y: 0.45 + i * 0.11 + rng() * 0.14,
        z: (rng() - 0.5) * 0.75,
        ry: rng() * Math.PI * 2,
        rx: -0.25 + rng() * 0.2,
        rz: (rng() - 0.5) * 0.18,
        s: 0.85 + rng() * 0.42,
        sy: 0.9 + rng() * 0.25
      });
    }
    holder.add(scatterInstances(cardGeometry(1.35, 1.05, 3), snagCutout.mat, snagCutout.depth, snagCards, { castShadow: false, tint: 0.12 }));
    colliders.push({ kind: 'beam', x: it.x, y: y - it.depth * 0.35, z: it.z, yaw: it.yaw, len: want * 0.9, r: 0.28 });
    it.r = want * 0.5; it.long = want; it.halfWidth = 0.95;
    it.snag = 0.58; it.abrasion = 0.86; it.bonus = 2.2;
  } else if (it.kind === 'stumps') {
    const n = 4 + ((rng() * 4) | 0);
    const s = scanSize('tree_stump_01');
    const snagCutout = coverCutoutPair('foliage_drowned_cedar_snag_branch_cutout', {
      sway: 0.04,
      translucency: 0.16,
      color: 0xcabcae,
      texOpts: { high: 42 }
    });
    const stumpBranchPts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.6, d = 0.4 + rng() * 2.1;
      const px = it.x + Math.cos(a) * d, pz = it.z + Math.sin(a) * d;
      const top = wy(px, pz) + (i < 3 ? 0.12 + rng() * 0.36 : -0.18 + rng() * 0.22);
      const bedHere = wy(px, pz) - spot.depthAt(px, pz);
      const h = Math.max(0.35, top - bedHere);
      const sc = Math.max(0.42, h / Math.max(0.1, s.y)) * (0.82 + rng() * 0.32);
      const st = scanProp('tree_stump_01', { scale: sc, ry: rng() * 6.28, wet: { waterY: y, wet: 0.32, moss: 0.38 } });
      st.position.set(px, bedHere - 0.05, pz);
      group.add(st);
      stumpBranchPts.push({
        x: px,
        y: Math.min(top, y + 0.18) + 0.18 + rng() * 0.12,
        z: pz,
        ry: rng() * Math.PI * 2,
        s: 0.52 + rng() * 0.22,
        sy: 0.8 + rng() * 0.25
      });
      colliders.push({ kind: 'sph', x: px, y: bedHere + h * 0.5, z: pz, r: 0.28 });
    }
    if (stumpBranchPts.length) group.add(scatterInstances(cardGeometry(0.95, 0.75, 3), snagCutout.mat, snagCutout.depth, stumpBranchPts, { castShadow: false, tint: 0.10 }));
    it.r = 2.9; it.snag = 0.46; it.abrasion = 0.78; it.bonus = 1.95;
  } else if (it.kind === 'piling') {
    // Old weathered wooden pier/bridge pilings with waterline algae & diagonal cross-braces
    const woodBase = new THREE.MeshStandardMaterial({
      map: tex('wood_albedo_slimshi.jpg', { repeat: 1 }),
      normalMap: tex('wood_normal_slimshi.jpg', { srgb: false, repeat: 1 }),
      color: 0x9c8b74,
      roughness: 0.9
    });
    applyCustomMap(woodBase, 'map', 'weathered_dock_wood_slimshi.jpg', { repeat: [1, 2] });
    const pileMat = wetRock(woodBase, { waterY: y, wet: 0.34, moss: 0.28 });
    const nP = 3 + ((rng() * 2) | 0);
    const span = (nP - 1) * 1.35;
    const dx = Math.cos(it.yaw), dz = -Math.sin(it.yaw);
    let prevTop = null, prevBot = null;
    for (let i = 0; i < nP; i++) {
      const off = -span * 0.5 + i * 1.35;
      for (const side of [-0.42, 0.42]) {
        const px = it.x + dx * off - dz * side;
        const pz = it.z + dz * off + dx * side;
        const bedHere = wy(px, pz) - spot.depthAt(px, pz);
        const topY = y + 0.35 + (rng() * 0.42);
        const h = Math.max(0.8, topY - bedHere + 0.3);
        const p = new THREE.Mesh(GEO_PILE, pileMat);
        p.scale.set(1, h, 1);
        p.position.set(px, bedHere - 0.15 + h * 0.5, pz);
        p.rotation.set((rng() - 0.5) * 0.05, rng() * 6.28, (rng() - 0.5) * 0.05);
        p.castShadow = true; p.receiveShadow = true;
        group.add(p);
        colliders.push({ kind: 'cyl', x: px, y: y, z: pz, r: 0.14, h: h });
      }
      const cx = it.x + dx * off, cz = it.z + dz * off;
      const curTop = new THREE.Vector3(cx, y + 0.18, cz);
      const curBot = new THREE.Vector3(cx, Math.max(bed + 0.15, y - 0.55), cz);
      // Submerged/semi-emergent crossbeam & diagonal brace
      const cross = new THREE.Mesh(GEO_BRACE, pileMat);
      cross.scale.set(1, 0.96, 1);
      cross.position.set(cx, y + 0.22, cz);
      cross.rotation.set(Math.PI * 0.5, 0, it.yaw + Math.PI * 0.5);
      cross.castShadow = true; cross.receiveShadow = true;
      group.add(cross);
      if (prevTop && prevBot) {
        const lenB = prevTop.distanceTo(curBot);
        const br = new THREE.Mesh(GEO_BRACE, pileMat);
        br.scale.set(1, lenB, 1);
        br.position.copy(prevTop).add(curBot).multiplyScalar(0.5);
        br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(curBot, prevTop).normalize());
        group.add(br);
      }
      prevTop = curTop; prevBot = curBot;
    }
    it.r = Math.max(2.4, span * 0.6 + 0.9);
    it.long = span + 1.0; it.halfWidth = 0.85;
    it.snag = 0.54; it.abrasion = 0.88; it.bonus = 2.1;
  } else if (it.kind === 'rocks' || it.type === 'reef') {
    // Mossy wet reef boulders: 2-3 awash crown stones + 5-7 shallow submerged boulders visible through clear water
    const pts = [];
    const n = 6 + ((rng() * 5) | 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.5, d = (i < 2 ? rng() * 0.9 : 0.8 + rng() * 1.9);
      const px = it.x + Math.cos(a) * d, pz = it.z + Math.sin(a) * d;
      const depHere = spot.depthAt(px, pz);
      const b = wy(px, pz) - depHere;
      const awash = i < 2;
      const s = (awash ? 1.05 + rng() * 0.75 : 0.65 + rng() * 0.75) * (0.65 + Math.min(1, depHere / 2.2));
      const sy = awash ? (depHere + 0.32) / Math.max(0.35, s) * 0.92 : 0.58 + rng() * 0.25;
      pts.push({ x: px, y: b, z: pz, s, ry: rng() * 6.28, sy });
      if (awash || depHere < 1.2) colliders.push({ kind: 'sph', x: px, y: b + s * sy * 0.45, z: pz, r: Math.min(0.42, s * 0.38) });
    }
    group.add(scanRocks(pts, { kit: 'mixed', waterY: y, wet: 0.52, moss: 0.42, sink: 0.12 }));
    // Crown rock with custom wet_moss_rock_slimshi.jpg detail
    const heroBase = rockMaterial(0xb4b0a6);
    applyCustomMap(heroBase, 'map', 'wet_moss_rock_slimshi.jpg', { repeat: [1.6, 1.6] });
    const heroMat = wetRock(heroBase, { waterY: y, wet: 0.45, moss: 0.38 });
    const heroGeo = rockGeometry(Math.floor(Math.abs(it.x * 13 + it.z * 7)) + 3, 3);
    const hero = new THREE.Mesh(heroGeo, heroMat);
    const hs = Math.min(1.35, 0.7 + it.depth * 0.32);
    hero.scale.set(hs * 1.15, Math.max(0.45, it.depth * 0.72 + 0.26), hs);
    hero.position.set(it.x, bed + hero.scale.y * 0.38, it.z);
    hero.rotation.y = rng() * 6.28;
    hero.castShadow = true; hero.receiveShadow = true;
    group.add(hero);
    it.r = 2.8; it.snag = 0.40; it.abrasion = 0.92; it.bonus = 1.9;
  } else {
    // Lotus pad & emergent weed bed WITH visible underwater stems reaching the lakebed!
    const geo = bladeClump({ seed: 17 + ((rng() * 50) | 0), blades: 28, radius: 0.35, hMin: 0.9, hMax: 1.85, wBase: 0.018, lean: 0.26, dryShare: 0.15 });
    const mat = foliageMaterial(null, { sway: 0.3, translucency: 0.3, vertexColors: true, roughness: 0.7 });
    const pts = [];
    const hornwortPts = [];
    for (let i = 0; i < 20; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 2.6;
      const px = it.x + Math.cos(a) * d * 1.25, pz = it.z + Math.sin(a) * d;
      pts.push({ x: px, y: wy(px, pz) - 0.28, z: pz, s: 0.7 + rng() * 0.6, ry: rng() * 6.28 });
      hornwortPts.push({
        x: px,
        y: wy(px, pz) - 0.42 - rng() * 0.18,
        z: pz,
        ry: rng() * 6.28,
        s: 0.72 + rng() * 0.52,
        sy: 0.85 + rng() * 0.35
      });
    }
    group.add(scatterInstances(geo, mat.mat, mat.depth, pts, { tint: 0.25 }));
    const hornwort = coverCutoutPair('foliage_hornwort_feathery_weed_cutout', {
      sway: 0.16,
      translucency: 0.26,
      color: 0xbfdcb8
    });
    if (hornwortPts.length) group.add(scatterInstances(cardGeometry(0.92, 1.18, 3), hornwort.mat, hornwort.depth, hornwortPts, { castShadow: false, tint: 0.18 }));

    const pads = [];
    const stemTransforms = [];
    const lilyStemPts = [];
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2, d = 1.4 + rng() * 2.5;
      const px = it.x + Math.cos(a) * d * 1.18, pz = it.z + Math.sin(a) * d;
      const py = wy(px, pz) + 0.008;
      pads.push({ x: px, y: py, z: pz, s: 0.30 + rng() * 0.32, ry: rng() * 6.28 });
      const depP = Math.max(0.25, spot.depthAt(px, pz));
      stemTransforms.push({ x: px, y: py, z: pz, h: depP + 0.05, rx: (rng() - 0.5) * 0.16, rz: (rng() - 0.5) * 0.16 });
      lilyStemPts.push({
        x: px,
        y: py - depP * 0.46,
        z: pz,
        ry: rng() * 6.28,
        s: 0.42 + rng() * 0.18,
        sy: Math.max(0.65, depP * 0.88)
      });
    }
    group.add(lilyPads(pads));
    if (stemTransforms.length) {
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x384d26, roughness: 0.75 });
      const stems = new THREE.InstancedMesh(GEO_STEM, stemMat, stemTransforms.length);
      const o = new THREE.Object3D();
      stemTransforms.forEach((st, idx) => {
        o.position.set(st.x, st.y, st.z);
        o.rotation.set(st.rx, 0, st.rz);
        o.scale.set(1, st.h, 1);
        o.updateMatrix();
        stems.setMatrixAt(idx, o.matrix);
      });
      stems.instanceMatrix.needsUpdate = true;
      stems.castShadow = false; stems.receiveShadow = false;
      stems.computeBoundingSphere();
      group.add(stems);
    }
    const lilyStem = coverCutoutPair('foliage_lily_stem_underwater_cutout', {
      sway: 0.10,
      translucency: 0.22,
      color: 0xd3e2bf
    });
    if (lilyStemPts.length) group.add(scatterInstances(cardGeometry(0.48, 1.22, 3), lilyStem.mat, lilyStem.depth, lilyStemPts, { castShadow: false, tint: 0.10 }));
    it.r = 3.4; it.snag = 0.48; it.abrasion = 0.42; it.bonus = 1.78; it.weeds = true;
  }

  group.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  it._colliders = colliders;
}

function buildColliderProxies(items) {
  const { GEO_PROXY_CYL, GEO_PROXY_SPH } = sharedGeos();
  const proxyGroup = new THREE.Group();
  proxyGroup.visible = false; // invisible to renderer (0 draw calls); traversed by collidersFrom()
  const proxyMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (const it of items) {
    if (!it._colliders) continue;
    for (const c of it._colliders) {
      if (c.kind === 'beam') {
        const m = new THREE.Mesh(GEO_PROXY_CYL, proxyMat);
        m.scale.set(c.r * 2, c.len, c.r * 2);
        m.position.set(c.x, c.y, c.z);
        m.rotation.set(0, c.yaw, Math.PI * 0.5);
        proxyGroup.add(m);
      } else if (c.kind === 'cyl') {
        const m = new THREE.Mesh(GEO_PROXY_CYL, proxyMat);
        m.scale.set(c.r * 2, c.h, c.r * 2);
        m.position.set(c.x, c.y, c.z);
        proxyGroup.add(m);
      } else {
        const m = new THREE.Mesh(GEO_PROXY_SPH, proxyMat);
        m.scale.setScalar(c.r * 2);
        m.position.set(c.x, c.y, c.z);
        proxyGroup.add(m);
      }
    }
  }
  return proxyGroup;
}

/* Populate visible underwater & semi-emergent obstacle zones directly inside `spot.root`
   and attach `spot.structures` (Array of { type: 'snag'|'reef'|'weeds'|'piling', x, y, z, pos, r, ... })
   plus `spot.nearestCover(pos)` onto `spot`. */
export function populateSpotStructures(spot, {
  water = spot && spot.water,
  seed = 23,
  landmarks = [],
  spawnCount = null,
  kinds = null
} = {}) {
  const items = [];
  if (!spot || !spot.root) return items;
  const wy = (x, z) => (water && water.heightAt ? water.heightAt(x, z, 0) : 0);

  // 1. Register spot-specific hand-placed landmarks (piers, bridges, lotus beds, boulder reefs, carts, buoys)
  for (const lm of landmarks) {
    const depth = lm.depth != null ? lm.depth : (spot.depthAt ? Math.max(0.3, spot.depthAt(lm.x, lm.z)) : 1.5);
    const entry = normalizeItem({ ...lm, depth }, wy(lm.x, lm.z));
    if (!entry._colliders) {
      entry._colliders = entry.type === 'weeds' ? [] : [{ kind: 'sph', x: entry.x, y: entry.y, z: entry.z, r: Math.min(0.42, entry.r * 0.3) }];
    }
    items.push(entry);
  }

  // 2. Procedurally place visible 3D cover structures in front of the angler in fishable water
  const defaultWant = spot.id === 'harbor' || spot.id === 'ice' || spot.id === 'neighbor' ? 0 : spot.id === 'ditch' ? 2 : spot.id === 'stream' ? 3 : spot.id === 'coast' ? 3 : 4;
  const want = spawnCount != null ? spawnCount : defaultWant;

  if (want > 0 && spot.fishZone && spot.depthAt && spot.angler) {
    const group = new THREE.Group();
    group.name = `structures-${spot.id || 'spot'}`;
    const rng = seeded(seed + (spot.id || '').length * 31);
    const A = spot.angler;
    const look = spot.look ? new THREE.Vector3(spot.look.x, 0, spot.look.z).normalize() : new THREE.Vector3(0, 0, -1);
    const yaw0 = Math.atan2(-look.x, -look.z);
    const maxD = Math.min(34, (spot.cast && spot.cast.maxDist) || 30);
    const pool = kinds || (
      spot.id === 'stream' ? ['rocks', 'timber', 'rocks']
      : spot.id === 'coast' ? ['rocks', 'rocks', 'rocks']
      : spot.id === 'ditch' ? ['weeds', 'stumps']
      : spot.id === 'villa' ? ['rocks', 'weeds', 'stumps']
      : ['timber', 'piling', 'weeds', 'rocks', 'stumps']
    );

    for (let k = 0, n = 0; k < 420 && n < Math.min(want, pool.length); k++) {
      const a = yaw0 + (rng() - 0.5) * 1.72;
      const d = 7.5 + rng() * Math.max(4, maxD - 8.5);
      const x = A.x - Math.sin(a) * d, z = A.z - Math.cos(a) * d;
      if (!spot.fishZone(x, z)) continue;
      const depth = spot.depthAt(x, z);
      if (depth < 0.45 || depth > 4.6) continue;
      if (items.some((it) => Math.hypot(it.x - x, it.z - z) < 6.8)) continue;
      const rawKind = pool[n];
      const it = normalizeItem({
        type: canonicalType(rawKind),
        kind: rawKind,
        x, y: wy(x, z), z,
        r: 2.2,
        depth,
        yaw: rng() * Math.PI * 2
      }, wy(x, z));
      buildStructureVisual(group, it, spot, water, rng);
      // Sync final normalized fields after buildStructureVisual sets r/snag/abrasion/bonus
      it.radius = it.r;
      items.push(it);
      n++;
    }
    if (group.children.length) spot.root.add(group);
  }

  Object.defineProperty(items, 'items', { value: items, enumerable: false });
  Object.defineProperty(items, 'near', { value: (p) => nearestCover(items, p), enumerable: false });
  spot.structures = items;
  spot.nearestCover = (pos) => nearestCover(spot, pos);
  return items;
}

/* Lure-mode structure interface: seamlessly reuses `spot.structures` when present (returning
   invisible line-collider proxies so mode switches never duplicate or destroy permanent spot cover),
   or builds standalone structures if called on an unpopulated spot. */
export function createStructures(spot, { water, seed = 11 } = {}) {
  if (spot && Array.isArray(spot.structures) && spot.structures.length) {
    const proxyGroup = buildColliderProxies(spot.structures);
    return {
      group: proxyGroup,
      items: spot.structures,
      near: (p) => nearestCover(spot.structures, p),
      dispose() { proxyGroup.removeFromParent(); }
    };
  }

  const group = new THREE.Group();
  const items = [];
  if (!spot || !spot.fishZone || !spot.depthAt || !spot.angler) {
    return { group, items, near: () => null, dispose() {} };
  }
  const rng = seeded(seed + (spot.id || '').length * 31);
  const A = spot.angler;
  const look = spot.look ? new THREE.Vector3(spot.look.x, 0, spot.look.z).normalize() : new THREE.Vector3(0, 0, -1);
  const yaw0 = Math.atan2(-look.x, -look.z);
  const wy = (x, z) => (water ? water.heightAt(x, z, 0) : 0);
  const maxD = Math.min(34, (spot.cast && spot.cast.maxDist) || 34);
  const kinds = spot.id === 'stream' ? ['rocks', 'timber', 'rocks'] : spot.id === 'coast' ? ['rocks', 'rocks', 'rocks'] : ['timber', 'weeds', 'stumps', 'rocks', 'piling'];
  const want = Math.min(kinds.length, spot.id === 'ditch' ? 2 : 5);
  for (let k = 0, n = 0; k < 400 && n < want; k++) {
    const a = yaw0 + (rng() - 0.5) * 1.75, d = 8 + rng() * (maxD - 8);
    const x = A.x - Math.sin(a) * d, z = A.z - Math.cos(a) * d;
    if (!spot.fishZone(x, z)) continue;
    const depth = spot.depthAt(x, z);
    if (depth < 0.5 || depth > 4.5) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < 7)) continue;
    const rawKind = kinds[n];
    const it = normalizeItem({ type: canonicalType(rawKind), kind: rawKind, x, y: wy(x, z), z, r: 2.0, depth, yaw: rng() * Math.PI * 2 }, wy(x, z));
    buildStructureVisual(group, it, spot, water, rng);
    it.radius = it.r;
    items.push(it);
    n++;
  }
  return {
    group,
    items,
    near: (p) => nearestCover(items, p),
    dispose() { group.removeFromParent(); }
  };
}
