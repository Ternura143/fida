/* What happens to the food itself in the kitchen: a fish cut into parts (clipped by planes in
   its own frame, with the cut face capped by a real cross-section of flesh, spine and skin),
   the shellfish rigs opened up for the cook (a prawn's tail curls and its feelers can be
   snipped, a scallop's top shell lifts on its hinge), and the small things scattered on a dish
   (chopped chilli, pine nuts, peppercorns, garlic, sesame, scallion) as instanced pieces that
   fall onto whatever surface they are given.

   Everything works in a part's pivot frame: x along the body (head at -x), y up off the board,
   z across (the back toward -z). */

import * as THREE from 'three';
import { applyOptionalCustomStem, customTexRecord } from './customtex_slimshi.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ cutting a fish into parts */

/* Keep only what is on the kept side of each plane: planes are { n: V3, d } in the pivot frame,
   a point p is kept where n·p + d >= 0. The world planes follow the pivot (syncClip, once a frame
   after it moves). F.top is narrowed to the kept part so hands and garnish see the real shape. */
export function cutParts(F, planes) {
  F.clipLocal = planes.map((q) => new THREE.Plane(q.n.clone().normalize(), q.d / q.n.length()));
  F.clipWorld = F.clipLocal.map((q) => q.clone());
  for (const m of F.mats) { m.clippingPlanes = F.clipWorld; m.clipShadows = true; m.needsUpdate = true; }
  if (F.top && !F.topWhole) {
    F.topWhole = F.top;
    F.top = (x, z) => {
      for (const q of F.clipLocal) if (q.normal.x * x + q.normal.z * z + q.constant < -0.001 && Math.abs(q.normal.y) < 0.5) return null;
      return F.topWhole(x, z);
    };
  }
  syncClip(F);
  return F;
}
export function syncClip(F) {
  if (!F || !F.clipLocal) return;
  F.pivot.updateWorldMatrix(true, false);
  const m = F.pivot.matrixWorld;
  for (let i = 0; i < F.clipLocal.length; i++) F.clipWorld[i].copy(F.clipLocal[i]).applyMatrix4(m);
}

/* The opaque part's extent in the world as it is posed now (for resting a curled prawn or a
   shucked lower scallop valve on a pan/steamer/slate by its real lowest visible point) */
export function worldBox(F, step = 1) {
  F.pivot.updateWorldMatrix(true, true);
  const box = new THREE.Box3(), v = V3();
  F.fish.group.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
    if (o.material && o.material.transparent) return;
    let vis = true;
    for (let q = o; q && q !== F.pivot; q = q.parent) {
      if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    }
    if (!vis) return;
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.min(step, Math.floor(p.count / 2400) || 1));
    for (let i = 0; i < p.count; i += st) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
  });
  return box;
}
/* put F so its posed lowest visible point sits cleanly on y (with anti-sink clearance) and its middle over (x, z) */
export function restWorld(F, x, y, z) {
  const b = worldBox(F, 1);
  if (b.isEmpty()) return;
  const c = b.getCenter(V3());
  const pad = F && F.kind === 'scallop' ? 0.0018 : F && F.kind === 'prawn' ? 0.0016 : 0.0008;
  F.pivot.position.add(V3(x - c.x, (y + pad) - b.min.y, z - c.z));
}
/* where F's pivot would be if it were rested so (its pose as it is now), without moving it */
export function restPos(F, x, y, z) {
  const keep = F.pivot.position.clone();
  restWorld(F, x, y, z);
  const r = F.pivot.position.clone();
  F.pivot.position.copy(keep); F.pivot.updateWorldMatrix(true, true);
  return r;
}

/* Exact inner profile of a lathed serving vessel (plate, platter, deepBowl, sandPot, heapedPlate):
   monotonic [[r, y], ...] in the lathe mesh's local space from r = 0 out to the rim. */
const _vp = V3(), _vs = V3(), _vq = new THREE.Quaternion(), _vinv = new THREE.Matrix4();
function vesselInnerProfile(dish) {
  if (!dish) return null;
  if (dish.userData && dish.userData._innerProf) return dish.userData._innerProf;
  let mesh = null;
  dish.traverse((o) => { if (o.isMesh && o.userData && o.userData.prof && !mesh) mesh = o; });
  if (!mesh) return null;
  const prof = mesh.userData.prof;
  // The rim crest is the highest point in y; everything after it in prof runs down the inner wall to the well floor
  let kRim = 0;
  for (let i = 1; i < prof.length; i++) if (prof[i][1] >= prof[kRim][1] - 1e-5) kRim = i;
  const raw = prof.slice(kRim).reverse();
  const inner = raw[0][0] > 1e-4 ? [[0, raw[0][1]], ...raw] : raw.slice();
  // Ensure monotonic non-decreasing radius for clean interpolation
  for (let i = 1; i < inner.length; i++) if (inner[i][0] < inner[i - 1][0]) inner[i] = [inner[i - 1][0], Math.max(inner[i - 1][1], inner[i][1])];
  let rOuter = inner[inner.length - 1][0];
  const yRim = inner[inner.length - 1][1];
  for (let i = 0; i < prof.length; i++) if (prof[i][0] > rOuter) rOuter = prof[i][0];
  const info = { mesh, inner, rOuter, yRim };
  dish.userData._innerProf = info;
  return info;
}

/* World height of a lathed vessel's inner well/wall (and rolled rim crest) at world (wx, wz), or null outside its outer rim. */
export function vesselInnerY(dish, wx, wz) {
  const info = vesselInnerProfile(dish);
  if (!info) return null;
  const { mesh, inner, rOuter, yRim } = info;
  mesh.updateWorldMatrix(true, false);
  _vinv.copy(mesh.matrixWorld).invert();
  _vp.set(wx, dish.position.y, wz).applyMatrix4(_vinv);
  const r = Math.hypot(_vp.x, _vp.z);
  const rMax = inner[inner.length - 1][0];
  if (r > Math.max(rMax * 1.005, rOuter * 1.01)) return null;
  let ly = inner[0][1];
  if (r >= rMax) ly = yRim;
  else {
    for (let i = 1; i < inner.length; i++) {
      if (r <= inner[i][0]) {
        const [r0, y0] = inner[i - 1], [r1, y1] = inner[i];
        ly = mix(y0, y1, (r - r0) / Math.max(1e-6, r1 - r0));
        break;
      }
    }
  }
  return _vp.set(_vp.x, ly, _vp.z).applyMatrix4(mesh.matrixWorld).y;
}

/* World inner semi-axes { rx, rz } of a lathed vessel at world height wy (for fitting soup/sauce pools with 0 gap & 0 poke-through). */
export function vesselInnerRXZ(dish, wy) {
  const info = vesselInnerProfile(dish);
  if (!info) return { rx: 0.08, rz: 0.08 };
  const { mesh, inner } = info;
  mesh.updateWorldMatrix(true, false);
  mesh.matrixWorld.decompose(_vp, _vq, _vs);
  _vinv.copy(mesh.matrixWorld).invert();
  const ly = _vp.set(dish.position.x, wy, dish.position.z).applyMatrix4(_vinv).y;
  let lr = inner[0][0];
  if (ly <= inner[0][1]) lr = inner[1] ? inner[1][0] * 0.92 : inner[0][0];
  else if (ly >= inner[inner.length - 1][1]) lr = inner[inner.length - 1][0];
  else {
    for (let i = 1; i < inner.length; i++) {
      if (ly <= inner[i][1]) {
        const [r0, y0] = inner[i - 1], [r1, y1] = inner[i];
        lr = mix(r0, r1, (ly - y0) / Math.max(1e-6, y1 - y0));
        break;
      }
    }
  }
  return { rx: Math.abs(lr * _vs.x), rz: Math.abs(lr * _vs.z) };
}

/* Full kept visual extent of F in its pivot frame (including fin membranes so tail/dorsal tips fit inside vessels). */
export function fullFishBox(F, includeFins = true) {
  F.pivot.updateWorldMatrix(true, true);
  const inv = F.pivot.matrixWorld.clone().invert();
  const box = new THREE.Box3(), v = V3(), m = new THREE.Matrix4();
  const keep = (p) => { if (!F.clipLocal) return true; for (const q of F.clipLocal) if (q.distanceToPoint(p) < -0.0005) return false; return true; };
  F.fish.group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
    if (!includeFins && o.material && o.material.transparent) return;
    let vis = true;
    for (let q = o; q && q !== F.pivot; q = q.parent) if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    if (!vis) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.floor(p.count / 1600));
    for (let i = 0; i < p.count; i += st) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      if (keep(v)) box.expandByPoint(v);
    }
  });
  return box;
}

/* Adaptively scale F.pivot down only when an oversized catch (e.g. giant grass carp, hairtail, tuna, high-backed seabream)
   would poke its snout, caudal lobes or spiny dorsal fin outside the vessel's inner span. */
export function fitFishInSpan(F, maxLen, maxWid = Infinity, maxH = Infinity) {
  if (!F || !F.pivot) return 1;
  F.pivot.scale.setScalar(1);
  const fb = fullFishBox(F, true);
  if (fb.isEmpty()) return 1;
  const sx = fb.max.x - fb.min.x, sz = fb.max.z - fb.min.z, sy = fb.max.y - fb.min.y;
  const s = Math.min(
    1,
    maxLen / Math.max(1e-4, sx),
    maxWid / Math.max(1e-4, sz),
    maxH / Math.max(1e-4, sy)
  );
  if (s < 0.999) {
    F.pivot.scale.setScalar(s);
    F.pivot.updateWorldMatrix(true, true);
    syncClip(F);
  }
  F._fitScale = s;
  return s;
}

/* Exact pivot position to rest F cleanly on a flat cutting board at world (x, bt, z) without sinking or hovering. */
export function boardRestPos(F, x, bt, z, clearance = 0.0006) {
  const keepPos = F.pivot.position.clone(), keepRot = F.pivot.rotation.clone();
  F.pivot.rotation.set(0, 0, 0, 'ZYX');
  F.pivot.position.set(x, bt, z);
  syncClip(F);
  F.pivot.updateWorldMatrix(true, true);
  const opaqueBox = new THREE.Box3(), fullBox = new THREE.Box3(), v = V3();
  const keepW = (pw) => {
    if (!F.clipWorld) return true;
    for (const q of F.clipWorld) if (q.distanceToPoint(pw) < -0.0005) return false;
    return true;
  };
  F.fish.group.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
    let vis = true;
    for (let q = o; q && q !== F.pivot; q = q.parent) if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    if (!vis) return;
    const isFin = !!(o.material && o.material.transparent);
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.floor(p.count / 1500));
    for (let i = 0; i < p.count; i += st) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (!keepW(v)) continue;
      fullBox.expandByPoint(v);
      if (!isFin) opaqueBox.expandByPoint(v);
    }
  });
  const refBox = opaqueBox.isEmpty() ? fullBox : opaqueBox;
  const fc = fullBox.isEmpty() ? V3(x, bt, z) : fullBox.getCenter(V3());
  const minY = refBox.isEmpty() ? bt : refBox.min.y;
  const res = V3(x + (x - fc.x), bt + (bt + clearance - minY), z + (z - fc.z));
  F.pivot.position.copy(keepPos);
  F.pivot.rotation.copy(keepRot);
  F.pivot.updateWorldMatrix(true, true);
  syncClip(F);
  return res;
}

/* Seat posed food F on lathed vessel `dish` centered at (x, z) so no opaque/fin kept vertex goes below
   the vessel's curved inner surface (with vessel- & species-aware anti-sink floor clearance). */
export function restOnVessel(F, dish, x, z, clearance = 0.0006) {
  syncClip(F);
  F.pivot.updateWorldMatrix(true, true);
  const dName = dish && dish.name ? dish.name : '';
  const fKind = F && F.kind ? F.kind : '';
  const minClear = dName === 'sandPot' ? 0.0095
    : dName === 'deepBowl' ? 0.0040
    : dName === 'fishPlatter' ? 0.0024
    : fKind === 'scallop' ? 0.0024
    : fKind === 'prawn' ? 0.0026
    : 0.0012;
  const effClear = Math.max(clearance, minClear);
  const opaqueBox = new THREE.Box3(), fullBox = new THREE.Box3(), v = V3();
  const keepW = (pw) => {
    if (!F.clipWorld) return true;
    for (const q of F.clipWorld) if (q.distanceToPoint(pw) < -0.0005) return false;
    return true;
  };
  const pts = [], finPts = [];
  F.fish.group.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
    let vis = true;
    for (let q = o; q && q !== F.pivot; q = q.parent) if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    if (!vis) return;
    const isFin = !!(o.material && o.material.transparent);
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.floor(p.count / (isFin ? 900 : 3600)));
    for (let i = 0; i < p.count; i += st) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (!keepW(v)) continue;
      fullBox.expandByPoint(v);
      if (isFin) finPts.push(v.clone());
      else {
        opaqueBox.expandByPoint(v);
        pts.push(v.clone());
      }
    }
  });
  if (!pts.length && !finPts.length) return;
  // Center by full visual extent (snout to tail fin, dorsal to belly) so caudal lobes stay inside the rim
  const c = (fullBox.isEmpty() ? opaqueBox : fullBox).getCenter(V3());
  const dx = x - c.x, dz = z - c.z;
  const floorFallback = dish ? (vesselInnerY(dish, x, z) ?? (dish.position.y + (dish.userData.floor || 0.01))) : 0;
  let dyNeed = -1e9;
  for (const p of pts) {
    const sy = dish ? vesselInnerY(dish, p.x + dx, p.z + dz) : floorFallback;
    if (sy != null) dyNeed = Math.max(dyNeed, sy + effClear - p.y);
  }
  for (const p of finPts) {
    const sy = dish ? vesselInnerY(dish, p.x + dx, p.z + dz) : null;
    if (sy != null) dyNeed = Math.max(dyNeed, sy + Math.min(0.0010, effClear * 0.5) - p.y);
  }
  if (dyNeed < -1e8) dyNeed = floorFallback + effClear - (opaqueBox.isEmpty() ? fullBox : opaqueBox).min.y;
  F.pivot.position.add(V3(dx, dyNeed, dz));
  F.pivot.updateWorldMatrix(true, true);
  syncClip(F);
}

export function restVesselPos(F, dish, x, z, clearance = 0.0006) {
  const keep = F.pivot.position.clone();
  restOnVessel(F, dish, x, z, clearance);
  const r = F.pivot.position.clone();
  F.pivot.position.copy(keep);
  F.pivot.updateWorldMatrix(true, true);
  syncClip(F);
  return r;
}

/* The kept part's extent in the pivot frame (opaque meshes only, the fins left out): what rests
   on a plate is its lowest point, not the whole fish's. */
export function partBox(F) {
  F.pivot.updateWorldMatrix(true, true);
  const inv = F.pivot.matrixWorld.clone().invert();
  const box = new THREE.Box3(), v = V3(), m = new THREE.Matrix4();
  const keep = (p) => { if (!F.clipLocal) return true; for (const q of F.clipLocal) if (q.distanceToPoint(p) < 0) return false; return true; };
  F.fish.group.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isInstancedMesh || (o.material && o.material.transparent)) return;
    let vis = true;
    for (let q = o; q && q !== F.pivot; q = q.parent) {
      if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    }
    if (!vis) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); if (keep(v)) box.expandByPoint(v); }
  });
  return box;
}

/* The head's outline where a horizontal plane y = y0 (pivot frame) cuts it, for x in [x0, x1]:
   [x, zMin, zMax] samples, by rays across the body along z. */
function silhouetteAt(F, y0, x0, x1, n = 40) {
  F.pivot.updateWorldMatrix(true, true);
  const meshes = [];
  F.fish.group.traverse((o) => { if (o.isMesh && !(o.material && o.material.transparent)) meshes.push(o); });
  const inv = F.pivot.matrixWorld.clone().invert();
  const hit = (from, dir) => {
    _rc.set(F.pivot.localToWorld(from.clone()), dir.clone().transformDirection(F.pivot.matrixWorld));
    _rc.far = 10;
    const hs = safeHits(_rc, meshes);
    return hs.length ? hs[0].point.clone().applyMatrix4(inv).z : null;
  };
  const out = [];
  for (let i = 0; i <= n; i++) {
    const x = mix(x0, x1, i / n);
    const a = hit(V3(x, y0, -F.w * 2), V3(0, 0, 1)), b = hit(V3(x, y0, F.w * 2), V3(0, 0, -1));
    if (a != null && b != null && b - a > 0.002) out.push([x, a, b]);
  }
  return out;
}
/* The inside of a fish's head, split down the middle: pale flesh, the bony plates of the jaw and
   the gill cover, the dark red gills in their arch behind the eye, the halved eye, the skull. */
function headSplitTexture(sil) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const x0 = sil[0][0], x1 = sil[sil.length - 1][0];
  let z0 = Infinity, z1 = -Infinity; for (const [, a, b] of sil) { z0 = Math.min(z0, a); z1 = Math.max(z1, b); }
  const X = (x) => ((x - x0) / Math.max(1e-6, x1 - x0)) * S, Z = (z) => ((z - z0) / Math.max(1e-6, z1 - z0)) * S;
  g.fillStyle = '#e6c2b4';
  g.beginPath(); sil.forEach(([x, a], i) => (i ? g.lineTo(X(x), Z(a)) : g.moveTo(X(x), Z(a)))); for (let i = sil.length - 1; i >= 0; i--) g.lineTo(X(sil[i][0]), Z(sil[i][2])); g.closePath(); g.fill();
  g.save(); g.clip();
  // the snout end (x0) to the cut (x1); the back (the skull) at small z, the throat at large z
  const gd = g.createLinearGradient(0, 0, S, 0); gd.addColorStop(0, 'rgba(240,225,215,0.6)'); gd.addColorStop(1, 'rgba(220,150,140,0.3)'); g.fillStyle = gd; g.fillRect(0, 0, S, S);
  // gills: a dark red arch of filaments behind the eye, toward the cut
  for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(${110 + k * 10},${30 + k * 6},${30},0.55)`; g.lineWidth = 6 + Math.random() * 3; g.beginPath(); g.ellipse(S * (0.66 + k * 0.05), S * 0.58, S * 0.07, S * 0.28, 0, -1.2, 1.2); g.stroke(); }
  // wet, uneven flesh: soft blotches and fibres over everything
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${200 + Math.random() * 50},${140 + Math.random() * 60},${130 + Math.random() * 50},0.18)`; g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, 4 + Math.random() * 16, 3 + Math.random() * 9, Math.random() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 90; i++) { const a = -1.2 + Math.random() * 2.4, r = S * (0.25 + Math.random() * 0.08); g.strokeStyle = 'rgba(90,10,14,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(S * 0.72 + Math.cos(a) * S * 0.06, S * 0.58 + Math.sin(a) * r); g.lineTo(S * 0.72 + Math.cos(a) * S * 0.11, S * 0.58 + Math.sin(a) * r); g.stroke(); }
  // the skull and the bony plates: off-white, along the back and the jaw
  g.fillStyle = 'rgba(244,236,224,0.85)';
  g.beginPath(); g.ellipse(S * 0.48, S * 0.16, S * 0.32, S * 0.08, 0.05, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(S * 0.22, S * 0.72, S * 0.18, S * 0.05, -0.35, 0, TAU); g.fill();
  // the eye, halved: a white lens in a dark socket
  g.fillStyle = '#3a2420'; g.beginPath(); g.ellipse(S * 0.2, S * 0.36, S * 0.06, S * 0.06, 0, 0, TAU); g.fill();
  g.fillStyle = '#f2eee6'; g.beginPath(); g.ellipse(S * 0.2, S * 0.36, S * 0.03, S * 0.03, 0, 0, TAU); g.fill();
  // the cheek meat, the best of the head, thick and pink
  g.fillStyle = 'rgba(232,170,155,0.6)'; g.beginPath(); g.ellipse(S * 0.4, S * 0.5, S * 0.12, S * 0.14, 0, 0, TAU); g.fill();
  g.restore();
  g.strokeStyle = '#6a6c68'; g.lineWidth = 5;
  g.beginPath(); sil.forEach(([x, a], i) => (i ? g.lineTo(X(x), Z(a)) : g.moveTo(X(x), Z(a)))); for (let i = sil.length - 1; i >= 0; i--) g.lineTo(X(sil[i][0]), Z(sil[i][2])); g.closePath(); g.stroke();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return { tx, x0, x1, z0, z1 };
}
/* A cap over a horizontal cut at y = y0 between x0 and x1, facing up (dir 1) or down (-1). It
   takes the part's clipping planes, so it is cut where the part is. */
export function splitCap(F, y0, x0, x1, dir = 1) {
  const sil = silhouetteAt(F, y0, x0, x1);
  if (sil.length < 3) return null;
  const { tx } = headSplitTexture(sil);
  const xa = sil[0][0], xb = sil[sil.length - 1][0];
  let za = Infinity, zb = -Infinity; for (const [, a, b] of sil) { za = Math.min(za, a); zb = Math.max(zb, b); }
  const contour = [];
  for (const [x, a] of sil) contour.push(new THREE.Vector2(x, a));
  for (let i = sil.length - 1; i >= 0; i--) contour.push(new THREE.Vector2(sil[i][0], sil[i][2]));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const pos = [], uv = [], nrm = [], idx = [];
  // a hair inside the kept side of the cut, or its own clipping plane takes it away
  for (const p of contour) { pos.push(p.x, y0 - dir * 0.0004, p.y); uv.push((p.x - xa) / Math.max(1e-6, xb - xa), 1 - (p.y - za) / Math.max(1e-6, zb - za)); nrm.push(0, dir, 0); }
  for (const [a, b, c] of tris) { if (dir > 0) idx.push(a, c, b); else idx.push(a, b, c); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  const m = new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.32, clearcoat: 0.85, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  if (F.clipWorld) { m.clippingPlanes = F.clipWorld; m.clipShadows = true; }
  const cap = new THREE.Mesh(geo, m);
  cap.castShadow = true; cap.receiveShadow = true;
  F.pivot.add(cap);
  // the part's top is now this face where it covers, so garnish and hands land on it
  const inside = (x, z) => { if (x < xa || x > xb) return false; const u = (x - xa) / (xb - xa) * (sil.length - 1); const i = Math.min(sil.length - 2, Math.floor(u)), f = u - i; const a = mix(sil[i][1], sil[i + 1][1], f), b = mix(sil[i][2], sil[i + 1][2], f); return z >= a && z <= b; };
  cap.userData.inside = inside;
  cap.userData.contour = contour; cap.userData.tris = tris; cap.userData.y0 = y0; cap.userData.dir = dir;
  return cap;
}

/* chopped chilli seen close: red flesh, paler seeds, darker bits of skin, an oily sheen */
let pasteT = null;
function chilliPasteTex() {
  if (pasteT) return pasteT;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const v = 150 + Math.random() * 105 | 0; g.fillStyle = `rgb(${v},${v * 0.85 | 0},${v * 0.8 | 0})`; g.save(); g.translate(Math.random() * 256, Math.random() * 256); g.rotate(Math.random() * TAU); g.fillRect(-3, -1.5, 4 + Math.random() * 6, 2 + Math.random() * 3); g.restore(); }
  for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(255,236,170,0.95)'; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 2.2, 1.4, Math.random() * 3, 0, TAU); g.fill(); }
  pasteT = new THREE.CanvasTexture(c); pasteT.colorSpace = THREE.SRGBColorSpace; pasteT.wrapS = pasteT.wrapT = THREE.RepeatWrapping; pasteT.repeat.set(3, 3);
  return pasteT;
}

/* A heap of wet chopped chilli over a cut face: the face's own outline drawn in a little,
   swelling up into a lumpy mound, glossy red. grow(k) raises it from nothing. */
export function pasteOn(F, cap, height = 0.012, color = 0xb81608) {
  if (!cap) return null;
  const { contour, tris, y0, dir } = cap.userData;
  let cx = 0, cz = 0; for (const p of contour) { cx += p.x; cz += p.y; } cx /= contour.length; cz /= contour.length;
  // a finer mesh: subdivide each triangle so the mound can be lumpy
  const pos = [], idx = [];
  const N = 6;
  for (const [a, b, c] of tris) {
    const A = contour[a], B = contour[b], C = contour[c], base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const u = i / N, v = j / N, w = 1 - u - v;
      let x = A.x * w + B.x * u + C.x * v, z = A.y * w + B.y * u + C.y * v;
      x = cx + (x - cx) * 0.93; z = cz + (z - cz) * 0.93;
      pos.push(x, 0, z);
    }
    const row = (i) => { let k = 0; for (let r = 0; r < i; r++) k += N + 1 - r; return k; };
    for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
      const p0 = base + row(i) + j, p1 = base + row(i + 1) + j, p2 = p0 + 1;
      idx.push(p0, p2, p1);
      if (j < N - i - 1) { const p3 = base + row(i + 1) + j + 1; idx.push(p2, p3, p1); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 0 ? [v * 12] : i % 3 === 2 ? [v * 12] : [])), 2));
  geo.setIndex(idx);
  // the mound: highest in the middle, lumpy, back down to the face at its edge
  const base = geo.attributes.position.array.slice();
  let rMax = 0; for (let i = 0; i < base.length; i += 3) rMax = Math.max(rMax, Math.hypot(base[i] - cx, base[i + 2] - cz));
  const lump = (x, z) => 0.55 + 0.25 * Math.sin(x * 260) * Math.sin(z * 230) + 0.2 * Math.sin(x * 610 + z * 470);
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3, sheenColor: new THREE.Color(0xff6040), side: THREE.DoubleSide, map: chilliPasteTex() });
  // the heap stands on the cut face: only the part's cross cuts apply to it, not the face's own plane
  if (F.clipWorld) { m.clippingPlanes = F.clipWorld.filter((q, i) => Math.abs(F.clipLocal[i].normal.y) < 0.5); m.clipShadows = true; }
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.noClip = true;
  F.pivot.add(mesh);
  mesh.userData.grow = (k) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      const r = Math.hypot(x - cx, z - cz) / Math.max(1e-6, rMax);
      const hgt = height * k * Math.pow(Math.max(0, 1 - r * r), 0.6) * lump(x, z);
      p.setXYZ(i, x, y0 - dir * 0.0006 + dir * hgt, z);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
    mesh.visible = k > 0.01;
  };
  mesh.userData.grow(0);
  mesh.userData.height = (x, z) => { const r = Math.hypot(x - cx, z - cz) / Math.max(1e-6, rMax); return r >= 1 ? 0 : height * Math.pow(Math.max(0, 1 - r * r), 0.6) * lump(x, z); };
  return mesh;
}

/* Where the body is at pivot-local x: the section's outline as [z, yTop, yBottom] samples,
   by raycasting every opaque mesh of the fish from above and below. */
const _rc = new THREE.Raycaster();
/* each mesh on its own, so one degenerate triangle (three throws on it) costs only that mesh */
function safeHits(ray, meshes) {
  const out = [];
  for (const m of meshes) { try { ray.intersectObject(m, false, out); } catch (_) { /* skip */ } }
  return out.sort((a, b) => a.distance - b.distance);
}
function sectionAt(F, x, n = 28) {
  F.pivot.updateWorldMatrix(true, true);
  const meshes = [];
  F.fish.group.traverse((o) => { if (o.isMesh && !(o.material && o.material.transparent)) meshes.push(o); });
  const inv = F.pivot.matrixWorld.clone().invert();
  const hit = (from, dir) => {
    _rc.set(F.pivot.localToWorld(from.clone()), dir.clone().transformDirection(F.pivot.matrixWorld));
    _rc.far = 10;
    const hs = safeHits(_rc, meshes);
    return hs.length ? hs[0].point.clone().applyMatrix4(inv).y : null;
  };
  const out = [];
  const zr = F.w * 0.75;
  for (let i = 0; i <= n; i++) {
    const z = mix(-zr, zr, i / n);
    const top = hit(V3(x, F.h * 2 + 0.05, z), V3(0, -1, 0));
    const bot = hit(V3(x, -F.h * 2 - 0.05, z), V3(0, 1, 0));
    if (top != null && bot != null && top - bot > 0.0008) out.push([z, top, bot]);
  }
  return out;
}

/* the cut face of a fish: pink-white flesh in concentric rings round the spine, the skin a dark
   line round the edge, a white knuckle of spine with its marrow, the dark blood line under it and,
   in the gut, the empty cavity. Drawn on a canvas in the section's own box. */
function sectionTexture(sec, { cavity = true, cooked = false } = {}) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const z0 = sec[0][0], z1 = sec[sec.length - 1][0];
  let y0 = Infinity, y1 = -Infinity;
  for (const [, t, b] of sec) { y0 = Math.min(y0, b); y1 = Math.max(y1, t); }
  const X = (z) => ((z - z0) / Math.max(1e-6, z1 - z0)) * S, Y = (y) => S - ((y - y0) / Math.max(1e-6, y1 - y0)) * S;
  g.fillStyle = cooked ? '#efe6d6' : '#e8b8a8';
  g.beginPath();
  sec.forEach(([z, t], i) => (i ? g.lineTo(X(z), Y(t)) : g.moveTo(X(z), Y(t))));
  for (let i = sec.length - 1; i >= 0; i--) g.lineTo(X(sec[i][0]), Y(sec[i][2]));
  g.closePath(); g.fill();
  g.save(); g.clip();
  // the spine sits at mid-thickness, about two fifths of the way from the back
  const sz = mix(z0, z1, 0.4), sy = (y0 + y1) / 2;
  const sx = X(sz), syy = Y(sy);
  // muscle rings round the spine, the septa pale
  for (let r = 10; r < S; r += 9 + Math.random() * 4) {
    g.strokeStyle = cooked ? `rgba(255,255,250,${0.35 + Math.random() * 0.2})` : `rgba(250,225,215,${0.4 + Math.random() * 0.25})`;
    g.lineWidth = 1.2 + Math.random();
    g.beginPath(); g.ellipse(sx, syy, r * 1.25, r * 0.7, 0, 0, TAU); g.stroke();
  }
  // the darker red muscle along the lateral line, under the skin at mid-height
  g.fillStyle = cooked ? 'rgba(160,120,90,0.35)' : 'rgba(150,40,40,0.45)';
  for (const yy of [y0, y1]) { g.beginPath(); g.ellipse(sx, Y(yy), 26, 9, 0, 0, TAU); g.fill(); }
  // the gut cavity: a dark hollow below the spine, toward the belly (+z)
  if (cavity) {
    g.fillStyle = cooked ? 'rgba(90,70,50,0.8)' : 'rgba(60,20,20,0.85)';
    g.beginPath(); g.ellipse(X(mix(z0, z1, 0.72)), syy, S * 0.13, (Y(y0) - Y(y1)) * 0.22, 0, 0, TAU); g.fill();
  }
  // blood line, then the spine: a white ring with its marrow dot and the neural spine up
  g.fillStyle = cooked ? 'rgba(120,70,50,0.8)' : 'rgba(110,10,12,0.9)';
  g.beginPath(); g.ellipse(sx + 13, syy, 5, 4, 0, 0, TAU); g.fill();
  g.fillStyle = '#f4efe6'; g.beginPath(); g.ellipse(sx, syy, 8, 7.5, 0, 0, TAU); g.fill();
  g.fillStyle = cooked ? '#b8a890' : '#d88a7a'; g.beginPath(); g.ellipse(sx, syy, 3, 2.8, 0, 0, TAU); g.fill();
  g.strokeStyle = '#f0e8dc'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx - 8, syy); g.lineTo(sx - 30, syy); g.stroke();
  /* the scoring a cook puts in a split head: two cuts each side of the middle, through the
     flesh to the bone, so the chilli and the steam get into the meat and the halves open out
     instead of sitting as one solid slab. They are darker than the face, a cut into wet flesh. */
  if (cavity) {
    const yTop = Y(y1), yBot = Y(y0), midY = (yTop + yBot) / 2;
    for (const u of [0.2, 0.32, 0.66, 0.8]) {
      const xx = mix(X(z0), X(z1), u);
      const up = u > 0.5;
      g.strokeStyle = cooked ? 'rgba(120,92,74,0.55)' : 'rgba(120,40,44,0.6)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(xx, midY);
      g.quadraticCurveTo(xx + 3, up ? midY - (midY - yTop) * 0.6 : midY + (yBot - midY) * 0.6, xx - 2, up ? yTop + 6 : yBot - 6);
      g.stroke();
      // the cut's lip: a pale line beside it
      g.strokeStyle = cooked ? 'rgba(250,244,232,0.5)' : 'rgba(236,190,180,0.5)';
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(xx + 2.4, midY); g.quadraticCurveTo(xx + 5.4, up ? midY - (midY - yTop) * 0.6 : midY + (yBot - midY) * 0.6, xx + 0.4, up ? yTop + 7 : yBot - 7); g.stroke();
    }
  }
  g.restore();
  // the skin round the edge
  g.strokeStyle = cooked ? '#8a7a68' : '#5a6068'; g.lineWidth = 5;
  g.beginPath();
  sec.forEach(([z, t], i) => (i ? g.lineTo(X(z), Y(t)) : g.moveTo(X(z), Y(t))));
  for (let i = sec.length - 1; i >= 0; i--) g.lineTo(X(sec[i][0]), Y(sec[i][2]));
  g.closePath(); g.stroke();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return { tx, z0, z1, y0, y1 };
}

/* A cap over a cut at pivot-local x = xc, facing +x (dir = 1) or -x (dir = -1), parented to the
   pivot. Its material follows the fish's cook state through capCook(cap, k, col). */
export function sectionCap(F, xc, dir = 1, opts = {}) {
  const sec = sectionAt(F, xc);
  if (sec.length < 3) return null;
  const { tx, z0, z1, y0, y1 } = sectionTexture(sec, opts);
  const contour = [];
  for (const [z, t] of sec) contour.push(new THREE.Vector2(z, t));
  for (let i = sec.length - 1; i >= 0; i--) contour.push(new THREE.Vector2(sec[i][0], sec[i][2]));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const pos = [], uv = [], nrm = [];
  for (const p of contour) { pos.push(xc + dir * 0.0004, p.y, p.x); uv.push((p.x - z0) / Math.max(1e-6, z1 - z0), (p.y - y0) / Math.max(1e-6, y1 - y0)); nrm.push(dir, 0, 0); }
  const idx = [];
  for (const [a, b, c] of tris) { if (dir > 0) idx.push(a, c, b); else idx.push(a, b, c); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  const m = new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.15, sheen: 0.3, sheenColor: new THREE.Color(0xffe0d0), side: THREE.DoubleSide });
  applyOptionalCustomStem(m, 'map', 'food_fish_fillet_translucent_myomere', { srgb: true });
  applyOptionalCustomStem(m, 'bumpMap', 'food_fish_fillet_translucent_myomere', { srgb: false, onApply: (mat) => { mat.bumpScale = 0.001; } });
  if (opts.clip && F.clipWorld) { m.clippingPlanes = F.clipWorld; m.clipShadows = true; }
  const cap = new THREE.Mesh(geo, m);
  cap.castShadow = true; cap.receiveShadow = true;
  cap.userData.raw = new THREE.Color(1, 1, 1);
  F.pivot.add(cap);
  return cap;
}
/* the cut face cooks with the fish: whiter and drier steamed, gold fried, dark braised */
export function capCook(cap, k, col, crust = 0) {
  if (!cap) return;
  const c = cap.material.color;
  c.setRGB(1, 1, 1).lerp(new THREE.Color(col), k * 0.55 + crust * 0.35);
  cap.material.roughness = mix(0.34, 0.6, crust);
}

/* ------------------------------------------------------------------ shellfish rigs */

/* The prawn's parts as built by seafood_slimshi.js: the abdomen is a chain of six groups hung off
   a group at z = -0.02 under the root; the antennae and swimmerets are their own meshes. */
export function prawnRig(F) {
  const root = F.fish.group;
  let chain = null;
  for (const c of root.children) if (c.isGroup && Math.abs(c.position.z + 0.02) < 1e-4 && c.children.some((k) => k.isGroup)) chain = c;
  const segs = [];
  let p = chain;
  while (p) { const n = p.children.find((k) => k.isGroup && !k.children.some((m) => m.isMesh && m.geometry.type === 'ConeGeometry')); if (!n) break; segs.push(n); p = n; }
  const antennae = [];
  root.traverse((o) => { if (o.isMesh && o.geometry.getAttribute && o.geometry.getAttribute('aU')) antennae.push(o); });
  const base = segs.map((s) => s.rotation.x);
  if (!segs.length) return { segs: [], antennae: [], base: [], curl() {}, snip() {} };
  return {
    segs, antennae, base,
    /* k 0..1: the tail curls under, as a cooked prawn's does */
    // negative x turns a segment's tail end down, toward the legs: the curl of a cooked prawn
    // (measured: +x lifts the tail fan 6.7 cm over the carapace, -x tucks it under)
    curl(k) { segs.forEach((s, i) => { s.rotation.x = base[i] - k * (0.2 + 0.03 * i); }); },
    /* k 0..1: the long feelers are snipped short */
    snip(k) { antennae.forEach((a) => { a.scale.setScalar(Math.max(0.12, 1 - k * 0.88)); }); }
  };
}
/* the scallop's two valves: the upper turns on the hinge (local -z), the lower holds the meat */
export function scallopRig(F) {
  const root = F.fish.group;
  const groups = root.children.filter((c) => c.isGroup);
  // a catch that is not a scallop has neither valve: hand back empty groups, so a recipe asked
  // for the wrong animal shows nothing rather than throwing
  return { upper: groups[0] || new THREE.Group(), lower: groups[1] || new THREE.Group() };
}
/* the squid's mantle (the big torpedo mesh) */
export function squidRig(F) {
  let mantle = null;
  F.fish.group.traverse((o) => { if (o.isMesh && !mantle && o.geometry.attributes.position.count > 200 && !o.material.transparent) mantle = o; });
  return { mantle: mantle || new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()) };
}

/* ------------------------------------------------------------------ scattered garnish */

const GEO = {};
const geo = (k, f) => {
  if (!GEO[k]) {
    const g = f();
    g.userData.shared = true;
    GEO[k] = g;
  }
  return GEO[k];
};
const GM = {};
export function gm(name) {
  if (GM[name]) return GM[name];
  let m;
  switch (name) {
    case 'chopChilli': m = new THREE.MeshPhysicalMaterial({ color: 0xc41a0c, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.1, transmission: 0.06, thickness: 0.002 }); break;
    case 'yellowChilli': m = new THREE.MeshPhysicalMaterial({ color: 0xe0a018, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.12 }); break;
    case 'dryChilli': m = new THREE.MeshPhysicalMaterial({ color: 0x7a1006, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide, sheen: 0.3, sheenColor: new THREE.Color(0xff6040) }); break;
    case 'seed': m = new THREE.MeshStandardMaterial({ color: 0xe8d098, roughness: 0.6 }); break;
    case 'pepper': m = new THREE.MeshStandardMaterial({ color: 0x5a2010, roughness: 0.7 }); break;
    case 'pineNut': m = new THREE.MeshPhysicalMaterial({ color: 0xf0dcb0, roughness: 0.4, clearcoat: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xfff2d0) }); break;
    case 'pea': m = new THREE.MeshPhysicalMaterial({ color: 0x5aa030, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1 }); break;
    case 'garlic': m = new THREE.MeshPhysicalMaterial({ color: 0xf4e6be, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.12 }); break;
    case 'garlicGold': m = new THREE.MeshPhysicalMaterial({ color: 0xd89a34, roughness: 0.28, clearcoat: 0.94, clearcoatRoughness: 0.08 }); break;
    case 'sesame': m = new THREE.MeshPhysicalMaterial({ color: 0xf3e4bc, roughness: 0.38, clearcoat: 0.45, sheen: 0.35, sheenColor: new THREE.Color(0xfff6dc) }); break;
    case 'scallion': m = new THREE.MeshPhysicalMaterial({ color: 0x3b8c26, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.14, side: THREE.DoubleSide }); break;
    case 'scallionPale': m = new THREE.MeshPhysicalMaterial({ color: 0xd6e8b0, roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide }); break;
    case 'cilantro': m = new THREE.MeshPhysicalMaterial({ color: 0x3a7a22, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color(0xd0ff9a) }); break;
    case 'cumin': m = new THREE.MeshStandardMaterial({ color: 0x7a5a30, roughness: 0.8 }); break;
    case 'chilliFlake': m = new THREE.MeshStandardMaterial({ color: 0xa82410, roughness: 0.7, side: THREE.DoubleSide }); break;
    case 'salt': m = new THREE.MeshPhysicalMaterial({ color: 0xf8f6f2, roughness: 0.3, transmission: 0.3, thickness: 0.001 }); break;
    case 'ginger': m = new THREE.MeshPhysicalMaterial({ color: 0xe8cf90, roughness: 0.5, clearcoat: 0.4 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0x888888 });
  }
  m.userData.shared = true;
  GM[name] = m;
  return m;
}
/* the small shapes: a chopped chilli piece is a curved flake of skin with seeds, a peppercorn a
   wrinkled ball split open, a pine nut a teardrop, a scallion ring a short open tube */
function pieceGeo(kind) {
  switch (kind) {
    case 'chop': return geo('chop', () => {
      const g = new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 8, 1, true, 0, Math.PI * 0.9);
      g.rotateZ(Math.PI / 2); return g;
    });
    case 'ring': return geo('ring', () => new THREE.CylinderGeometry(0.0036, 0.0036, 0.0035, 10, 1, true));
    case 'chilliRing': return geo('chilliRing', () => new THREE.TorusGeometry(0.0042, 0.0013, 6, 14));
    // a dried chilli cut in a segment: a hollow, slightly flattened red tube, a little bent
    case 'seg': return geo('seg', () => {
      const g = new THREE.CylinderGeometry(0.0034, 0.0038, 0.022, 10, 4, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.pow(y / 0.011, 2) * 0.0018); p.setZ(i, p.getZ(i) * 0.75); }
      g.computeVertexNormals(); g.rotateZ(Math.PI / 2); return g;
    });
    case 'pepper': return geo('pepper', () => new THREE.IcosahedronGeometry(0.0022, 1));
    case 'pineNut': return geo('pineNut', () => { const g = new THREE.SphereGeometry(0.0035, 10, 8); g.scale(1, 0.55, 0.6); return g; });
    case 'pea': return geo('pea', () => new THREE.SphereGeometry(0.0042, 12, 10));
    case 'mince': return geo('mince', () => new THREE.BoxGeometry(0.0022, 0.0016, 0.0022));
    case 'sesame': return geo('sesame', () => { const g = new THREE.SphereGeometry(0.0013, 6, 4); g.scale(1, 0.4, 0.62); return g; });
    case 'leaf': return geo('leaf', () => {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.006, 0.002, 0.008, 0.01, 0, 0.014); s.bezierCurveTo(-0.008, 0.01, -0.006, 0.002, 0, 0);
      const g = new THREE.ShapeGeometry(s, 6); g.rotateX(-Math.PI / 2); return g;
    });
    case 'flake': return geo('flake', () => { const g = new THREE.CircleGeometry(0.0012, 5); g.rotateX(-Math.PI / 2); return g; });
    case 'thread': return geo('thread', () => { const g = new THREE.CylinderGeometry(0.0008, 0.0008, 0.03, 5); g.rotateZ(Math.PI / 2); return g; });
    case 'dice': return geo('dice', () => new THREE.BoxGeometry(0.004, 0.004, 0.004));
    default: return geo('dot', () => new THREE.SphereGeometry(0.002, 6, 4));
  }
}

/* A scatter of n pieces of one kind that fall onto a surface: at(i) → { p: world point on the
   surface, t0: when it starts falling, ry, s }. Each lands on p (raised by its half height) and
   stays. update(t) moves the instances; hidden until their t0. */
export function scatter(parent, kind, mat, n, at, { fall = 0.08, dur = 0.35, lift = 0.0015, tilt = 0.6 } = {}) {
  const im = new THREE.InstancedMesh(pieceGeo(kind), typeof mat === 'string' ? gm(mat) : mat, n);
  im.castShadow = true; im.receiveShadow = true;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.userData.noClip = true;
  parent.add(im);
  const items = [];
  for (let i = 0; i < n; i++) {
    const a = at(i);
    if (!a) { items.push(null); continue; }
    items.push({ ...a, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-tilt, tilt), a.ry ?? rnd(0, TAU), rnd(-tilt, tilt))), s: a.s ?? rnd(0.8, 1.2) });
  }
  const m = new THREE.Matrix4(), pp = V3(), sc = V3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  im.userData.items = items;
  im.userData.update = (t) => {
    for (let i = 0; i < n; i++) {
      const it = items[i];
      if (!it || t < it.t0) { im.setMatrixAt(i, zero); continue; }
      const e = ss(it.t0, it.t0 + dur, t);
      pp.copy(it.p); pp.y += lift + (1 - e) * (1 - e) * fall;
      sc.setScalar(it.s);
      m.compose(pp, it.q, sc);
      im.setMatrixAt(i, m);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  im.userData.update(-1);
  return im;
}

/* A random point on a dish: on the food's top (F.topWorld) if it is over the food, else on the
   plate floor y0, within an ellipse (cx, cz, rx, rz). bias pulls points toward the middle. */
export function onDish(F, cx, cz, rx, rz, y0, bias = 0.5) {
  const a = Math.random() * TAU, r = Math.pow(Math.random(), 0.5 + bias);
  const x = cx + Math.cos(a) * rx * r, z = cz + Math.sin(a) * rz * r;
  let y = y0;
  if (F && F.topWorld) { const t = F.topWorld(x, z); if (t != null) y = Math.max(y, t); }
  return V3(x, y, z);
}

/* ------------------------------------------------------------------ fried, scored, bloomed */

/* raw flesh seen from the cut side: pale lines of connective tissue in arcs along the fillet */
let fleshT = null;
function fleshLines() {
  if (fleshT) return fleshT;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128);
  for (let x = -20; x < 280; x += 9 + Math.random() * 4) {
    g.strokeStyle = `rgba(255,${235 + Math.random() * 20},${225 + Math.random() * 20},0.9)`; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 14, 64, x, 128); g.stroke();
    g.strokeStyle = 'rgba(200,120,110,0.25)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + 4, 0); g.quadraticCurveTo(x + 18, 64, x + 4, 128); g.stroke();
  }
  fleshT = new THREE.CanvasTexture(c); fleshT.colorSpace = THREE.SRGBColorSpace;
  return fleshT;
}

/* A squirrel-cut fillet: the flesh scored in a deep crosshatch down to the skin, so in the hot
   oil each little block stands up off the skin and the fillet curls back on itself, the blocks
   splaying like the bristles of a tail. Built as a skin strip (a bent plane) with an instanced
   block on each cell. bloom(k): 0 a flat scored fillet, 1 fully opened and curled. colour(k):
   raw pink to the fried gold. */
export function bloomFillet(L, W, T, { rows = 14, cols = 5 } = {}) {
  const g = new THREE.Group();
  const cellL = L / rows, cellW = W / cols;
  /* each cut piece is a finger of flesh, wider at the skin, rounding off at its tip; the vertex
     colour darkens toward the tip, which is where the oil browns it first */
  const blockGeo = new THREE.CylinderGeometry(0.5, 0.62, 1, 6, 3);
  {
    const p = blockGeo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const u = y + 0.5;
      // a rounded tip: the top ring pulls in
      const k = u > 0.66 ? 1 - Math.pow((u - 0.66) / 0.34, 2) * 0.45 : 1;
      x *= k; z *= k;
      p.setXYZ(i, x * cellL * 0.84, u * T, z * cellW * 0.84);
      const c = 1 - Math.pow(u, 2.2) * 0.32;
      col.push(c, c * 0.97, c * 0.94);
    }
    blockGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    blockGeo.computeVertexNormals();
  }
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xe8b8a8, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.3, sheenColor: new THREE.Color(0xffe0c8), vertexColors: true });
  const crustMap = customTexRecord('food_crispy_fried_golden_crust_slimshi.jpg', { srgb: true }).tex;
  const crustBump = customTexRecord('food_crispy_fried_golden_crust_slimshi.jpg', { srgb: false }).tex;
  const im = new THREE.InstancedMesh(blockGeo, mat, rows * cols);
  im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  // no two pieces fry alike: each its own shade, height and lean
  const jit = [];
  for (let i = 0; i < rows * cols; i++) {
    const v = 0.86 + Math.random() * 0.22;
    im.setColorAt(i, new THREE.Color(v, v * (0.97 + Math.random() * 0.04), v * (0.94 + Math.random() * 0.06)));
    jit.push({ h: 0.86 + Math.random() * 0.24, a: (Math.random() - 0.5) * 0.24, b: (Math.random() - 0.5) * 0.24, r: Math.random() * TAU });
  }
  im.instanceColor.needsUpdate = true;
  g.add(im);
  // the uncut fillet: one slab of flesh over the cells not yet scored, cut back as the knife goes
  const slabM = new THREE.MeshPhysicalMaterial({ color: 0xe8b4a4, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2, sheen: 0.3, sheenColor: new THREE.Color(0xffe0d0), map: fleshLines() });
  applyOptionalCustomStem(slabM, 'map', 'food_fish_fillet_translucent_myomere', { repeat: [2.2, 1.1], srgb: true });
  applyOptionalCustomStem(slabM, 'bumpMap', 'food_fish_fillet_translucent_myomere', {
    repeat: [2.2, 1.1],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.0012; }
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(L, T * 0.98, W, 1, 1, 1), slabM);
  slab.position.y = T * 0.49; slab.castShadow = true; slab.receiveShadow = true;
  slab.userData.clipFood = 'fillet';
  g.add(slab);
  // the skin underneath: a thin strip with the scale pattern, silver-grey raw, then fried
  const skinM = new THREE.MeshPhysicalMaterial({ color: 0x8a8e88, roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide });
  applyOptionalCustomStem(skinM, 'map', 'food_steamed_fish_scallion_ginger', { repeat: [2.4, 1], srgb: true });
  applyOptionalCustomStem(skinM, 'bumpMap', 'food_steamed_fish_scallion_ginger', {
    repeat: [2.4, 1],
    srgb: false,
    onApply: (m) => { m.bumpScale = 0.0014; }
  });
  const skin = new THREE.Mesh(new THREE.PlaneGeometry(L, W, rows * 2, 2), skinM);
  skin.rotation.x = -Math.PI / 2;
  skin.castShadow = true;
  g.add(skin);
  const base = skin.geometry.attributes.position.array.slice();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3(), s = V3(1, 1, 1), e = new THREE.Euler();
  /* the strip bends round an arc in the x-y plane: a point at distance u along it sits at angle
     u / R; the block on it points along the arc's outward normal and fans out from its neighbours */
  let scoreK = 0;
  const place = (k, curlR) => {
    const R = curlR;
    // the knife works from the tail end (+x) toward the head: rows behind it are cut
    const cutRows = Math.round(scoreK * rows);
    slab.visible = cutRows < rows && k < 0.01;
    if (slab.visible) { const keep = (rows - cutRows) / rows; slab.scale.set(keep, 1, 1); slab.position.x = -L / 2 + keep * L / 2; }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const u = (i + 0.5) * cellL - L / 2, v = (j + 0.5) * cellW - W / 2;
      // an arch (the middle up, the ends down): the skin shrinks in the oil and the cut flesh
      // opens on the outside of the curve, each block standing out along the normal
      const a = u / R;
      p.set(Math.sin(a) * R, -R + Math.cos(a) * R, v);
      const J = jit[i * cols + j];
      // splay across too: the outer columns lean out; every piece leans its own way a little
      e.set(v / W * 0.9 * k + J.a * k, J.r * 0.0, -a + J.b * k);
      q.setFromEuler(e);
      const cut = i >= rows - cutRows ? 1 : 0;
      s.set(1, cut ? (1 + 0.15 * k) * mix(1, J.h, k) : 0.0001, 1);
      m.compose(p, q, s);
      im.setMatrixAt(i * cols + j, m);
    }
    im.instanceMatrix.needsUpdate = true;
    // the skin under it on the same arc
    const sp = skin.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const u = base[i * 3], v = base[i * 3 + 1];
      const a = u / R;
      // plane is rotated -90° about x: its local (x, y, z) is the group's (x, -z, y)
      sp.setXYZ(i, Math.sin(a) * R, -v, -R + Math.cos(a) * R - 0.0006);
    }
    sp.needsUpdate = true; skin.geometry.computeVertexNormals();
  };
  g.userData.bloom = (k) => {
    // a flat fillet is an arc of huge radius; fried, it curls to about a third of a turn
    const R = mix(50, L / (Math.PI * 0.75), ss(0, 1, k));
    place(k, R);
    g.userData.k = k;
    // how far its ends hang below its middle: it rests on them
    g.userData.sag = R - R * Math.cos(L / 2 / R);
  };
  g.userData.score = (k) => { scoreK = k; place(g.userData.k || 0, mix(50, L / (Math.PI * 0.75), ss(0, 1, g.userData.k || 0))); };
  g.userData.colour = (fry, sauce = 0) => {
    // raw: wet pink flesh; dusted: chalky white; fried: gold, the edges darker; sauced: glossy red
    const c = mat.color;
    if (fry <= 0) { c.setHex(0xe8b8a8).lerp(new THREE.Color(0xf4efe6), -fry); mat.roughness = mix(0.45, 0.9, -fry); mat.clearcoat = mix(0.6, 0, -fry); slabM.color.copy(c); }
    else {
      c.setHex(0xf4efe6).lerp(new THREE.Color(0xd8952a), ss(0, 0.7, fry)).lerp(new THREE.Color(0xb86a1c), ss(0.6, 1, fry) * 0.6);
      mat.roughness = mix(0.9, 0.55, fry); mat.clearcoat = mix(0, 0.4, fry);
      if (sauce > 0) { c.lerp(new THREE.Color(0xc8381a), sauce * 0.75); mat.roughness = mix(mat.roughness, 0.12, sauce); mat.clearcoat = mix(mat.clearcoat, 1, sauce); mat.clearcoatRoughness = mix(0.25, 0.05, sauce); }
    }
    const crustOn = fry > 0.04 || sauce > 0.12;
    mat.map = crustOn ? crustMap : null;
    mat.bumpMap = crustOn ? crustBump : null;
    mat.bumpScale = crustOn ? mix(0.0035, 0.0105, Math.max(fry, sauce)) : 0;
    mat.needsUpdate = true;
    skinM.color.setHex(0x8a8e88).lerp(new THREE.Color(0x8a5a22), Math.max(0, fry));
  };
  g.userData.bloom(0); g.userData.colour(0);
  g.userData.dims = { L, W, T };
  return g;
}

/* ------------------------------------------------------------------ Michelin garnish pieces */

/* Plump ruby-red goji berries (枸杞) soaked in milky fish soup */
export function gojiBerries(n = 12) {
  const out = [];
  const berryM = new THREE.MeshPhysicalMaterial({
    color: 0xc92416, roughness: 0.22, clearcoat: 0.95, clearcoatRoughness: 0.06,
    transmission: 0.14, thickness: 0.004, sheen: 0.35, sheenColor: new THREE.Color(0xff6848)
  });
  berryM.userData.shared = true;
  const tipM = new THREE.MeshStandardMaterial({ color: 0xe8d09a, roughness: 0.7 });
  tipM.userData.shared = true;
  const bGeo = geo('gojiBerry', () => {
    const g = new THREE.SphereGeometry(1, 12, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const taper = 1 - 0.35 * x * x;
      p.setXYZ(i, x * 0.0056, (y * 0.0024 + x * x * 0.0006) * taper, z * 0.0025 * taper);
    }
    g.computeVertexNormals();
    return g;
  });
  const tGeo = geo('gojiTip', () => new THREE.SphereGeometry(0.0007, 6, 4));
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    g.userData.noClip = true;
    const m = new THREE.Mesh(bGeo, berryM);
    m.castShadow = true;
    const tp = new THREE.Mesh(tGeo, tipM);
    tp.position.x = 0.0052;
    g.add(m, tp);
    const sc = 0.88 + Math.random() * 0.28;
    g.scale.setScalar(sc);
    g.userData.h = 0.0024 * sc;
    g.userData.ph = Math.random() * TAU;
    out.push(g);
  }
  return out;
}

/* Thick bevelled slices of braised shiitake mushroom (香菇片): dark velvety glazed cap, cream-amber flesh */
export function shiitakeSlices(n = 6) {
  const out = [];
  const capM = new THREE.MeshPhysicalMaterial({
    color: 0x2c150a, roughness: 0.2, clearcoat: 0.95, clearcoatRoughness: 0.06,
    sheen: 0.45, sheenColor: new THREE.Color(0x8a4824)
  });
  const fleshM = new THREE.MeshPhysicalMaterial({
    color: 0xd8b484, roughness: 0.32, clearcoat: 0.85, clearcoatRoughness: 0.1
  });
  capM.userData.shared = true; fleshM.userData.shared = true;
  const sGeo = geo('shiitakeSlice', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.016, 0);
    sh.quadraticCurveTo(-0.017, 0.006, -0.010, 0.0085);
    sh.quadraticCurveTo(0, 0.0105, 0.010, 0.0085);
    sh.quadraticCurveTo(0.017, 0.006, 0.016, 0);
    sh.quadraticCurveTo(0, 0.0018, -0.016, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0065, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.0009, bevelSegments: 2, curveSegments: 12 });
    g.translate(0, 0, -0.00325);
    g.rotateX(Math.PI / 2);
    if (g.groups.length >= 2) {
      const gs = g.groups.slice();
      g.clearGroups();
      g.addGroup(gs[0].start, gs[0].count, 1);
      for (let k = 1; k < gs.length; k++) g.addGroup(gs[k].start, gs[k].count, 0);
    }
    return g;
  });
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    g.userData.noClip = true;
    const sc = 0.88 + Math.random() * 0.25;
    const m = new THREE.Mesh(sGeo, [capM, fleshM]);
    m.scale.setScalar(sc);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    g.userData.h = 0.0044 * sc;
    out.push(g);
  }
  return out;
}

/* Crisp amber-ivory winter bamboo shoot slices (冬笋片) glazed in red-braise sauce */
export function bambooSlices(n = 6) {
  const out = [];
  const bamM = new THREE.MeshPhysicalMaterial({
    color: 0xe2be78, roughness: 0.24, clearcoat: 0.92, clearcoatRoughness: 0.07,
    transmission: 0.06, thickness: 0.003
  });
  bamM.userData.shared = true;
  const bGeo = geo('bambooSlice', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.009, -0.013);
    sh.lineTo(0.009, -0.013);
    sh.lineTo(0.0055, 0.014);
    sh.quadraticCurveTo(0, 0.016, -0.0055, 0.014);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0026, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.0013, 0);
    return g;
  });
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    g.userData.noClip = true;
    const sc = 0.88 + Math.random() * 0.24;
    const m = new THREE.Mesh(bGeo, bamM);
    m.scale.setScalar(sc);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    g.userData.h = 0.0018 * sc;
    out.push(g);
  }
  return out;
}

/* Whole caramelized golden-amber garlic cloves (红烧蒜瓣) */
export function braisedGarlicCloves(n = 6) {
  const out = [];
  const clvM = new THREE.MeshPhysicalMaterial({
    color: 0xcf9444, roughness: 0.22, clearcoat: 0.95, clearcoatRoughness: 0.06,
    sheen: 0.35, sheenColor: new THREE.Color(0xffe0a8)
  });
  clvM.userData.shared = true;
  const cGeo = geo('garlicClove', () => {
    const g = new THREE.SphereGeometry(1, 14, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const t = 1 - 0.38 * Math.max(0, x);
      p.setXYZ(i, x * 0.0105, (y * 0.0058 + x * x * 0.0012) * t, z * 0.0065 * t);
    }
    g.computeVertexNormals();
    return g;
  });
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    g.userData.noClip = true;
    const sc = 0.85 + Math.random() * 0.28;
    const m = new THREE.Mesh(cGeo, clvM);
    m.scale.setScalar(sc);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    g.userData.h = 0.0058 * sc;
    out.push(g);
  }
  return out;
}

