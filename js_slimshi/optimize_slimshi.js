/* The last step of building a swim: make it cheap to draw without changing how it looks.
   Every spot builder's result goes through finishSpot() (see SPOT_BUILDERS in spots).

   - static meshes that share a material are merged, per 24 m cell so frustum culling still
     works; anything that moves (found by running the spot's own update for a few frames),
     anything the spot hands out by reference, lights, lines and transparent things stay apart
   - big instanced scatters (grass, reeds, rocks, trees, impostor woods) are split into sectors
     round the angler so what is behind the camera is culled, and their far instances swap to
     a lighter model (half the blades or cards, trunk and main limbs only, decimated rocks)
   - what is under the water, and small things, leave the water mirror's layer; things far
     from the angler stop casting shadows (the shadow box is ~56 m wide anyway)
   - small merged cells are registered for distance culling (core cullBeyond) */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cullBeyond } from './core_slimshi.js';
import { bakeStatic } from './props_slimshi.js';
import { makeWettable } from './nature_slimshi.js';

export const DETAIL = 1;          // the layer the water mirror skips (nature DETAIL_LAYER); no shadows
export const NOMIRROR = 2;        // seen by the eye, the inset and the sun's shadow, not the mirror
const CELL = 24;                  // merge cell, metres
const SHADOW_R = 40;              // casters further than this from the angler stop casting

// Module-level reusable scratch math objects (eliminates inner-loop GC churn during spot build & LOD)
const _OPT_C = new THREE.Vector3();
const _OPT_V = new THREE.Vector3();
const _OPT_SZ = new THREE.Vector3();
const _OPT_BB = new THREE.Box3();
const _OPT_SPH = new THREE.Sphere();
const _OPT_MAT4 = new THREE.Matrix4();
const _OPT_COL = new THREE.Color();

/* the world's quality knobs, set from the engine preset before a swim is built */
export const WORLDQ = { treeNear: 70, grassNear: 13, rockNear: 24, name: 'medium', grassKeep: 1, treeKeep: 1, rockKeep: 1, farKeep: 1 };
export function setWorldQuality(q) {
  const n = (q && q.name) || 'medium';
  const fast = !!(q && q.fastPath);
  const software = !!(q && q.gpuProfile && q.gpuProfile.isSoftware);
  WORLDQ.name = n;
  WORLDQ.treeNear = n === 'low' ? 45 : n === 'high' ? 110 : 70;
  WORLDQ.grassNear = n === 'low' ? 9 : n === 'high' ? 20 : 13;
  WORLDQ.rockNear = n === 'low' ? 16 : n === 'high' ? 40 : 24;
  WORLDQ.grassKeep = software ? 0.46 : fast ? 0.62 : n === 'low' ? 0.78 : 1;
  WORLDQ.treeKeep = software ? 0.68 : fast ? 0.82 : n === 'low' ? 0.90 : 1;
  WORLDQ.rockKeep = software ? 0.72 : fast ? 0.86 : n === 'low' ? 0.94 : 1;
  WORLDQ.farKeep = software ? 0.40 : fast ? 0.52 : n === 'low' ? 0.68 : 1;
}

function stableScatter01(i) {
  const x = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b);
  return ((x >>> 0) & 0xffff) / 0xffff;
}

function scatterKeepRatio(im, kind, isFar) {
  let keep = kind === 'blades' ? WORLDQ.grassKeep : kind === 'rock' ? WORLDQ.rockKeep : WORLDQ.treeKeep;
  if (im.userData.smallScatter) keep = Math.min(keep, isFar ? WORLDQ.farKeep : 0.86 + keep * 0.14);
  if (isFar) keep = Math.min(keep, WORLDQ.farKeep);
  return keep < 0 ? 0 : keep > 1 ? 1 : keep;
}

function keepScatterInstance(im, kind, i, dist, nearR, isFar) {
  const keep = scatterKeepRatio(im, kind, isFar);
  if (keep >= 0.999) return true;
  const protectR = kind === 'blades' ? 5 : kind === 'rock' ? 7 : 9;
  if (dist < Math.max(protectR, nearR > 0 ? nearR * 0.55 : 10)) return true;
  return stableScatter01(i) <= keep;
}

/* ---------- light models for far instances ---------- */

/* connected pieces of an indexed geometry (a card, a blade, a branch tube): union-find on
   the triangles' vertices, positions welded so a tube's seam counts as one piece */
function pieces(geo) {
  const pos = geo.attributes.position, n = pos.count;
  const parent = new Int32Array(n); for (let i = 0; i < n; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  const key = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    if (key.has(k)) join(key.get(k), i); else key.set(k, i);
  }
  const idx = geo.index ? geo.index.array : null;
  const T = idx ? idx.length : n;
  for (let t = 0; t < T; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
    join(a, b); join(a, c);
  }
  const groups = new Map();
  for (let t = 0; t < T; t += 3) {
    const a = idx ? idx[t] : t;
    const r = find(a);
    if (!groups.has(r)) groups.set(r, { tris: [], verts: new Set() });
    const g = groups.get(r);
    g.tris.push(t);
    g.verts.add(a); g.verts.add(idx ? idx[t + 1] : t + 1); g.verts.add(idx ? idx[t + 2] : t + 2);
  }
  return [...groups.values()];
}

/* keep some pieces, scaled about their own centre: keep(piece, i) → scale or 0 */
function keepPieces(geo, keep) {
  const P = pieces(geo);
  const pos = geo.attributes.position;
  const out = geo.clone();
  const op = out.attributes.position;
  const idx = geo.index ? geo.index.array : null;
  const tris = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    _OPT_BB.makeEmpty();
    for (const k of p.verts) _OPT_BB.expandByPoint(_OPT_V.fromBufferAttribute(pos, k));
    const sc = keep(p, i, _OPT_BB);
    if (!sc) continue;
    _OPT_BB.getCenter(_OPT_C);
    if (sc !== 1) {
      for (const k of p.verts) {
        _OPT_V.fromBufferAttribute(pos, k).sub(_OPT_C).multiplyScalar(sc).add(_OPT_C);
        op.setXYZ(k, _OPT_V.x, _OPT_V.y, _OPT_V.z);
      }
    }
    for (let ti = 0; ti < p.tris.length; ti++) {
      const t = p.tris[ti];
      tris.push(idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2);
    }
  }
  out.setIndex(tris);
  out.computeBoundingSphere();
  return out;
}

/* vertex clustering: snap vertices to a grid, weld each cell, drop collapsed triangles.
   Coarse but shape-true for a rock seen from thirty metres. */
export function decimate(geo, cells = 14) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox; bb.getSize(_OPT_SZ);
  const step = Math.max(_OPT_SZ.x, _OPT_SZ.y, _OPT_SZ.z) / cells;
  const pos = geo.attributes.position;
  const rep = new Map(), map = new Int32Array(pos.count);
  const keepV = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.floor((pos.getX(i) - bb.min.x) / step)},${Math.floor((pos.getY(i) - bb.min.y) / step)},${Math.floor((pos.getZ(i) - bb.min.z) / step)}`;
    let r = rep.get(k);
    if (r === undefined) { r = keepV.length; rep.set(k, r); keepV.push(i); }
    map[i] = r;
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    if (name === 'normal') continue;
    const a = geo.attributes[name];
    const arr = new a.array.constructor(keepV.length * a.itemSize);
    for (let j = 0; j < keepV.length; j++) {
      const src = keepV[j];
      for (let c = 0; c < a.itemSize; c++) arr[j * a.itemSize + c] = a.array[src * a.itemSize + c];
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  const idx = geo.index ? geo.index.array : null;
  const T = idx ? idx.length : pos.count, tri = [];
  for (let t = 0; t < T; t += 3) {
    const a = map[idx ? idx[t] : t], b = map[idx ? idx[t + 1] : t + 1], c = map[idx ? idx[t + 2] : t + 2];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  out.setIndex(tri);
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

/* the far model for an instanced geometry, made once and cached on the geometry */
export function lodFor(geo) {
  if (geo.userData.lodGeo !== undefined) return geo.userData.lodGeo;
  let out = null;
  const kind = geo.userData.lodKind;
  if (Object.values(geo.attributes).some((a) => a.isInterleavedBufferAttribute)) { geo.userData.lodGeo = null; return null; }
  try {
    if (kind === 'leaves' || kind === 'blades') {
      // every other card or blade, a little larger, so the mass and the outline stay
      const grow = kind === 'leaves' ? 1.38 : 1.25;
      out = keepPieces(geo, (p, i) => (i % 2 === 0 ? grow : 0));
    } else if (kind === 'wood') {
      // the trunk and the main limbs; twigs inside the crown go
      geo.computeBoundingBox();
      const H = geo.boundingBox.max.y - geo.boundingBox.min.y;
      out = keepPieces(geo, (p, i, bb) => { bb.getSize(_OPT_SZ); return Math.max(_OPT_SZ.x, _OPT_SZ.y, _OPT_SZ.z) > H * 0.3 ? 1 : 0; });
    } else if (kind === 'rock') {
      out = decimate(geo, 12);
    }
    if (out) {
      const before = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      const after = out.index.count / 3;
      if (after > before * 0.8) { out.dispose(); out = null; }        // not worth a draw call
    }
  } catch (e) { out = null; }
  geo.userData.lodGeo = out;
  return out;
}

/* ---------- the pass ---------- */

function refsOf(spot) {
  // every Object3D the spot hands out by reference (the swim, the boat, the keepnet...) keeps
  // its own identity: code elsewhere moves or reads it
  const out = new Set();
  const visit = (v, depth) => {
    if (!v || typeof v !== 'object' || depth > 2) return;
    if (v.isObject3D) { if (v !== spot.root) out.add(v); return; }
    if (v.isVector3 || v.isColor || ArrayBuffer.isView(v) || v instanceof Map || v instanceof Set) return;
    if (Array.isArray(v)) {
      const lim = Math.min(64, v.length);
      for (let i = 0; i < lim; i++) visit(v[i], depth + 1);
      return;
    }
    if (Object.getPrototypeOf(v) !== Object.prototype) return;
    for (const k of Object.keys(v)) visit(v[k], depth + 1);
  };
  // (the angler's swim is only read for its numbers; its update, if any, is caught by dynamicSet)
  for (const k of Object.keys(spot)) if (!['root', 'water', 'fog', 'swim'].includes(k)) visit(spot[k], 0);
  if (spot.water && spot.water.mesh) out.add(spot.water.mesh);
  for (const w of spot.extraWater || []) if (w && w.mesh) out.add(w.mesh);
  return out;
}

function dynamicSet(spot) {
  // run the spot's own animation for a few frames and see what moves or blinks
  const root = spot.root;
  root.updateMatrixWorld(true);
  const before = new Map();
  root.traverse((o) => { before.set(o, { m: o.matrixWorld.clone(), l: o.matrix.clone(), v: o.visible }); });
  const moved = new Set();
  const look = () => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const b = before.get(o);
      if (!b) { moved.add(o); return; }                  // made on the fly
      if (b.v !== o.visible || !b.m.equals(o.matrixWorld)) moved.add(o);
      if (b.v !== o.visible || !b.l.equals(o.matrix)) o.userData._selfMoved = true;
    });
  };
  // materials whose look is driven per frame (a lamp's glow) mark their meshes as live too
  const matState = new Map();
  const mstate = (m) => `${m.emissiveIntensity}|${m.opacity}|${m.color ? m.color.getHex() : ''}|${m.emissive ? m.emissive.getHex() : ''}|${m.visible}`;
  root.traverse((o) => { if (o.material && !Array.isArray(o.material)) matState.set(o.material, mstate(o.material)); });
  try {
    for (let i = 0; i < 6; i++) { if (spot.update) spot.update(1 / 30, 3 + i / 30); }
    look();
    if (spot.setNight) { spot.setNight(1); look(); spot.setNight(0); look(); }
  } catch (e) { /* an update that needs the game: leave it be */ }
  root.traverse((o) => {
    if (o.material && !Array.isArray(o.material) && matState.has(o.material) && matState.get(o.material) !== mstate(o.material)) moved.add(o);
  });
  return moved;
}

function sig(g) {
  return Object.keys(g.attributes).sort().map((k) => `${k}${g.attributes[k].itemSize}${g.attributes[k].normalized ? 'n' : ''}`).join(',');
}

/* geometry in root space, always indexed, winding fixed for mirrored transforms */
function toRoot(o, inv) {
  const g = o.geometry.clone();
  for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
  _OPT_MAT4.multiplyMatrices(inv, o.matrixWorld);
  g.applyMatrix4(_OPT_MAT4);
  if (!g.index) { const n = g.attributes.position.count; const a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
  if (_OPT_MAT4.determinant() < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
  g.groups = [];
  return g;
}

/* Identical materials made separately (every metal() or plastic() call is a new one) become
   one, so their meshes can merge and the GPU switches state less. Only plain materials:
   one with its own shader patch may hold per-material values in a closure. */
const MAT_KEYS = ['type', 'roughness', 'metalness', 'emissiveIntensity', 'opacity', 'transparent', 'alphaTest', 'side', 'vertexColors', 'flatShading',
  'depthWrite', 'depthTest', 'clearcoat', 'clearcoatRoughness', 'sheen', 'transmission', 'iridescence', 'envMapIntensity', 'wireframe', 'fog', 'toneMapped', 'alphaToCoverage'];
const MAP_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'clearcoatNormalMap', 'sheenColorMap'];
function matKey(m) {
  if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) return null;
  if (m.isShaderMaterial || m.userData.keep || m.isMeshBasicMaterial) return null;
  // anything that glows is usually turned up and down by its owner at night
  if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 && m.emissiveIntensity > 0) return null;
  const parts = MAT_KEYS.map((k) => m[k]);
  for (const k of ['color', 'emissive', 'sheenColor', 'specularColor']) parts.push(m[k] ? m[k].getHexString() : '');
  for (const k of MAP_KEYS) { const t = m[k]; parts.push(t ? t.uuid : ''); }
  if (m.normalScale) parts.push(m.normalScale.x, m.normalScale.y);
  return parts.join('|');
}
function shareMaterials(root, skip) {
  const canon = new Map();
  let shared = 0;
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || skip.has(o)) return;
    for (let p = o; p && p !== root; p = p.parent) if (p.userData.keep) return;
    const k = matKey(o.material);
    if (!k) return;
    const c = canon.get(k);
    if (!c) canon.set(k, o.material);
    else if (c !== o.material) { o.material = c; shared++; }
  });
  return shared;
}

function mergeStatic(spot, pinned, moving) {
  const root = spot.root;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const skipUnder = new Set();
  root.traverse((o) => {
    if (pinned.has(o) || moving.has(o) || o.isLight || o.isCamera || o.userData.keep || o.userData.anglerPole || o.userData.noMerge) skipUnder.add(o);
  });
  const sph = new THREE.Sphere();
  const defaultOBR = THREE.Object3D.prototype.onBeforeRender;
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
    for (let p = o; p; p = p.parent) { if (skipUnder.has(p)) return; if (!p.visible) return; if (p === root) break; }
    const m = o.material, g = o.geometry;
    if (!m || !g || !g.attributes.position || m.transparent || m.isShaderMaterial && !m.isRawShaderMaterial && m.uniforms && Object.keys(m.uniforms).length > 12) return;
    if (o.onBeforeRender !== defaultOBR || o.userData.terrain || o.userData.water || o.userData.ridge || o.userData.impostor) return;
    if (Object.keys(g.morphAttributes).length) return;
    // glTF scans may come interleaved; mergeGeometries cannot take those
    if (Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute)) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    const cx = Math.floor(sph.center.x / CELL), cz = Math.floor(sph.center.z / CELL);
    const key = `${m.uuid}|${sig(g)}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.layers.mask}|${o.renderOrder}|${o.frustumCulled ? 1 : 0}|${cx},${cz}|${o.customDepthMaterial ? o.customDepthMaterial.uuid : ''}`;
    if (!buckets.has(key)) buckets.set(key, { list: [], m, cast: o.castShadow, recv: o.receiveShadow, layers: o.layers.mask, ro: o.renderOrder, fc: o.frustumCulled, depth: o.customDepthMaterial, maxR: 0 });
    const b = buckets.get(key);
    b.list.push(o); b.maxR = Math.max(b.maxR, sph.radius);
  });
  let merged = 0, removed = 0;
  for (const b of buckets.values()) {
    if (b.list.length < 2) continue;
    let geo = null;
    try { geo = mergeGeometries(b.list.map((o) => toRoot(o, inv)), false); } catch (e) { geo = null; }
    if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.m);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.layers.mask = b.layers; mesh.renderOrder = b.ro; mesh.frustumCulled = b.fc;
    if (b.depth) mesh.customDepthMaterial = b.depth;
    mesh.userData.merged = { count: b.list.length, maxR: b.maxR };
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    for (const o of b.list) o.removeFromParent();
    root.add(mesh);
    merged++; removed += b.list.length;
  }
  return { merged, removed };
}

/* split one instanced mesh into sectors round the eye, near and far (far on the light model) */
function splitInstanced(im, eye, nearR, sectors, kind) {
  const n = im.count;
  const lod = nearR > 0 ? lodFor(im.geometry) : null;
  const bins = new Map();
  let kept = 0;
  for (let i = 0; i < n; i++) {
    im.getMatrixAt(i, _OPT_MAT4); _OPT_V.setFromMatrixPosition(_OPT_MAT4);
    const dx = _OPT_V.x - eye.x, dz = _OPT_V.z - eye.z, d = Math.hypot(dx, dz);
    const far = lod && d > nearR ? 1 : 0;
    if (!keepScatterInstance(im, kind, i, d, nearR, !!far)) continue;
    const sec = sectors > 1 && d > 10 ? Math.floor(((Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2)) * sectors) % sectors : -1;
    const k = `${far}|${sec}`;
    if (!bins.has(k)) bins.set(k, { far, list: [] });
    bins.get(k).list.push(i);
    kept++;
  }
  if (!kept) return null;
  if (bins.size < 2 && kept === n) return null;
  const out = [];
  for (const b of bins.values()) {
    if (!b.list.length) continue;
    const m = new THREE.InstancedMesh(b.far ? lod : im.geometry, im.material, b.list.length);
    for (let j = 0; j < b.list.length; j++) {
      const src = b.list[j];
      im.getMatrixAt(src, _OPT_MAT4); m.setMatrixAt(j, _OPT_MAT4);
      if (im.instanceColor) { im.getColorAt(src, _OPT_COL); m.setColorAt(j, _OPT_COL); }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.layers.mask = im.layers.mask;
    m.castShadow = im.castShadow && !b.far; m.receiveShadow = im.receiveShadow;
    if (im.customDepthMaterial) m.customDepthMaterial = im.customDepthMaterial;
    m.renderOrder = im.renderOrder; m.frustumCulled = im.frustumCulled;
    m.userData = { ...im.userData, split: true, far: !!b.far };
    m.position.copy(im.position); m.quaternion.copy(im.quaternion); m.scale.copy(im.scale);
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    m.computeBoundingSphere();
    out.push(m);
  }
  return out;
}

function splitScatters(spot, pinned, moving) {
  const eye = spot.angler;
  const list = [];
  spot.root.traverse((o) => { if (o.isInstancedMesh && o.userData.scatter && !pinned.has(o) && !moving.has(o) && o.count > 1) list.push(o); });
  let made = 0;
  for (const im of list) {
    const g = im.geometry;
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const kind = g.userData.lodKind;
    const nearR = !kind || tris < 120 ? 0 : kind === 'blades' ? WORLDQ.grassNear * (g.boundingSphere && g.boundingSphere.radius > 0.8 ? 1.7 : 1) : kind === 'rock' ? WORLDQ.rockNear : 30;
    const thinScatter = scatterKeepRatio(im, kind, false) < 0.999 || scatterKeepRatio(im, kind, true) < 0.999;
    // sectors only pay for themselves on very large sets (the whole-valley impostor woods):
    // each one is a draw call, and only the one behind the camera is culled
    const sectors = im.count * tris >= 120000 && im.count >= 3000 ? 4 : 1;
    if (!nearR && sectors === 1 && !thinScatter) continue;
    // a far model is worth its draw call only if it saves real triangles
    if (nearR && sectors === 1 && !thinScatter) {
      const lod = lodFor(g);
      if (!lod) continue;
      let nFar = 0;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, _OPT_MAT4);
        _OPT_V.setFromMatrixPosition(_OPT_MAT4);
        if (Math.hypot(_OPT_V.x - eye.x, _OPT_V.z - eye.z) > nearR) nFar++;
      }
      if (nFar * (tris - lod.index.count / 3) < 20000) continue;
    }
    const parts = splitInstanced(im, eye, nearR, sectors, kind);
    if (!parts) continue;
    const parent = im.parent;
    for (const m of parts) parent.add(m);
    im.removeFromParent();
    im.dispose();
    made += parts.length - 1;
  }
  return made;
}

/* the world bounds of an object (instances included) */
function worldSphere(o, out) {
  if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); out.copy(o.boundingSphere); }
  else { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); out.copy(g.boundingSphere); }
  return out.applyMatrix4(o.matrixWorld);
}

function isSingleMatLit(m) {
  return !!(m && ((m.emissive && m.emissiveIntensity > 0 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) || m.isMeshBasicMaterial || m.blending === THREE.AdditiveBlending));
}
function isLitMaterial(mat) {
  if (!mat) return false;
  if (Array.isArray(mat)) {
    for (let i = 0; i < mat.length; i++) if (isSingleMatLit(mat[i])) return true;
    return false;
  }
  return isSingleMatLit(mat);
}

function assignLayersAndShadows(spot, pinned) {
  const root = spot.root;
  root.updateMatrixWorld(true);
  const level = spot.water && spot.water.level != null ? spot.water.level : 0;
  const eye = spot.angler;
  let under = 0, small = 0, noShadow = 0, culled = 0;
  root.traverse((o) => {
    if (!(o.isMesh || o.isInstancedMesh) || !o.geometry || !o.geometry.attributes.position) return;
    if (o.userData.terrain || o.userData.water || o.userData.ridge || pinned.has(o) || o === (spot.water && spot.water.mesh)) return;
    worldSphere(o, _OPT_SPH);
    // wholly under the surface: no reflection, no shadow, no AO (seen through water only)
    if (!o.isInstancedMesh) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); _OPT_BB.copy(g.boundingBox).applyMatrix4(o.matrixWorld); }
    else { _OPT_SZ.setScalar(_OPT_SPH.radius * 2); _OPT_BB.setFromCenterAndSize(_OPT_SPH.center, _OPT_SZ); }
    if (!spot.frozen && _OPT_BB.max.y < level - 0.04 && _OPT_BB.max.y > -500) {
      o.layers.set(DETAIL); o.castShadow = false; o.userData.noAO = true; under++;
      return;
    }
    // small things are lost in the soft, low-resolution mirror: keep them out of it
    const memberR = o.userData.merged ? o.userData.merged.maxR : o.isInstancedMesh ? 0 : _OPT_SPH.radius;
    // (except lit things: a lantern's glow is what the water shows from far away)
    const lit = isLitMaterial(o.material);
    if (!o.isInstancedMesh && !lit && memberR < 0.7 && o.layers.mask === 1) { o.layers.set(NOMIRROR); small++; }
    if (o.isInstancedMesh && o.userData.scatter && o.userData.smallScatter && o.layers.mask === 1) { o.layers.set(o.castShadow ? NOMIRROR : DETAIL); small++; }
    // grass and reed blades: thin, alpha-free geometry with a lot of triangles; ambient
    // occlusion on them is noise, so they stay out of its pre-pass
    if (o.isInstancedMesh && o.geometry.userData.lodKind === 'blades') o.userData.noAO = true;
    // far from the angler: outside the shadow box anyway
    const d = Math.hypot(_OPT_SPH.center.x - eye.x, _OPT_SPH.center.z - eye.z) - _OPT_SPH.radius;
    if (o.castShadow && d > SHADOW_R) { o.castShadow = false; noShadow++; }
    // small static pieces drop out with distance
    if (!o.isInstancedMesh && !o.userData.noCull) {
      const far = memberR < 0.35 ? 45 : memberR < 1.2 ? 110 : memberR < 3 ? 260 : 0;
      if (far) { cullBeyond(o, far); culled++; }
    }
  });
  return { under, small, noShadow, culled };
}

export function finishSpot(spot) {
  if (!spot || !spot.root || spot.userData_finished) return spot;
  const t0 = performance.now();
  const root = spot.root;
  const pinned = refsOf(spot);
  // everything under a pinned object is pinned too
  const pinnedAll = new Set();
  for (const p of pinned) p.traverse((o) => pinnedAll.add(o));
  const moving = dynamicSet(spot);
  const movingAll = new Set();
  for (const m of moving) m.traverse((o) => movingAll.add(o));
  // a thing that moves as one rigid piece (the ship on the horizon, a bobbing buoy) is merged
  // inside itself: its parts never move against each other
  let rigid = 0;
  for (const m of moving) {
    if (moving.has(m.parent) || pinnedAll.has(m) || !m.isGroup) continue;
    let ok = true, meshes = 0;
    m.traverse((o) => { if (o !== m && (o.userData._selfMoved || o.userData.keep || o.isLight)) ok = false; if (o.isMesh) meshes++; });
    if (ok && meshes > 2) { bakeStatic(m); rigid++; }
  }
  root.traverse((o) => { delete o.userData._selfMoved; });
  // things whose material is driven by the spot keep their own (a lamp's glow must not light
  // every other mesh that happened to share its look)
  const sharedMats = shareMaterials(root, new Set([...pinnedAll, ...movingAll]));
  const a = mergeStatic(spot, pinnedAll, movingAll);
  a.sharedMats = sharedMats;
  a.rigid = rigid;
  const split = splitScatters(spot, pinnedAll, movingAll);
  const b = assignLayersAndShadows(spot, pinnedAll);
  // everything out in the weather gets wet in the rain; freeze static transforms so Three.js
  // skips per-frame matrix recomposition on unchanging terrain tiles, rocks, trees & merged cells
  let wet = 0, frozenMats = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.material && !Array.isArray(o.material) && !o.userData.water && !o.material.userData.wet && o.material.isMeshStandardMaterial) {
      makeWettable(o.material);
      wet++;
    }
    if ((o.isMesh || o.isInstancedMesh) && o !== root && !pinnedAll.has(o) && !movingAll.has(o) && !o.userData.water && o.matrixAutoUpdate) {
      let dynAnc = false;
      for (let p = o.parent; p && p !== root; p = p.parent) {
        if (pinnedAll.has(p) || movingAll.has(p)) { dynAnc = true; break; }
      }
      if (!dynAnc) {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
        frozenMats++;
      }
    }
  });
  b.wet = wet;
  b.frozenMats = frozenMats;
  spot.userData_finished = true;
  // the pond's mirror render target (framebuffer, depth buffer) is not part of the scene
  // graph, so freeing the tree leaves it on the GPU: free it with the swim
  const own = spot.dispose ? spot.dispose.bind(spot) : null;
  spot.dispose = () => {
    if (own) own();
    const w = spot.water, rt = w && w.mirror && w.mirror.rt;
    if (rt && rt.dispose) rt.dispose();
  };
  spot.perfInfo = { ...a, split, ...b, ms: Math.round(performance.now() - t0) };
  return spot;
}
