/* What happens to the food itself in the kitchen: a fish cut into parts (clipped by planes in
   its own frame, with the cut face capped by a real cross-section of flesh, spine and skin),
   the shellfish rigs opened up for the cook (a prawn's tail curls and its feelers can be
   snipped, a scallop's top shell lifts on its hinge), and the small things scattered on a dish
   (chopped chilli, pine nuts, peppercorns, garlic, sesame, scallion) as instanced pieces that
   fall onto whatever surface they are given.

   Everything works in a part's pivot frame: x along the body (head at -x), y up off the board,
   z across (the back toward -z). */

import * as THREE from 'three';
import {
  PACK_K_MAPS, applyCustomMap, applyOptionalCustomStem, customTexRecord
} from './customtex_slimshi.js';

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
  const full = fullFishBox(F, true);
  if (full.isEmpty()) return 1;
  const body = fullFishBox(F, false);
  const fb = body.isEmpty() ? full : body;
  const sxFull = full.max.x - full.min.x, szFull = full.max.z - full.min.z, syFull = full.max.y - full.min.y;
  const sxBody = fb.max.x - fb.min.x, szBody = fb.max.z - fb.min.z, syBody = fb.max.y - fb.min.y;
  /* Whole fish read short and stubby when platter fit shrinks them for every dorsal/caudal fin tip.
     Respect the true head-to-tail span, but let soft fins spill a little in width/height so the
     body keeps its proud teleost aspect ratio on the serving vessel. */
  const sx = Math.max(sxBody, sxFull * 0.985);
  const sz = Math.max(szBody, szBody + Math.max(0, szFull - szBody) * 0.42);
  const sy = Math.max(syBody, syBody + Math.max(0, syFull - syBody) * 0.38);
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
   [x, zMin, zMax] samples, extracted in a single triangle-plane pass (<0.3ms instead of 82 raycasts). */
function silhouetteAt(F, y0, x0, x1, n = 40) {
  F.pivot.updateWorldMatrix(true, true);
  const inv = F.pivot.matrixWorld.clone().invert();
  const toPivot = new THREE.Matrix4();
  const segs = [];
  F.fish.group.traverse((o) => {
    if (!o.isMesh || (o.material && o.material.transparent)) return;
    const geo = o.geometry;
    const pos = geo && geo.attributes && geo.attributes.position;
    if (!pos || pos.count < 3) return;
    toPivot.multiplyMatrices(inv, o.matrixWorld);
    const e = toPivot.elements;
    const idxAttr = geo.index;
    const triEnd = idxAttr ? idxAttr.count : pos.count;
    for (let t = 0; t + 2 < triEnd; t += 3) {
      const ia = idxAttr ? idxAttr.getX(t) : t;
      const ib = idxAttr ? idxAttr.getX(t + 1) : t + 1;
      const ic = idxAttr ? idxAttr.getX(t + 2) : t + 2;
      const pax = pos.getX(ia), pay = pos.getY(ia), paz = pos.getZ(ia);
      const pbx = pos.getX(ib), pby = pos.getY(ib), pbz = pos.getZ(ib);
      const pcx = pos.getX(ic), pcy = pos.getY(ic), pcz = pos.getZ(ic);
      const ay = e[1] * pax + e[5] * pay + e[9] * paz + e[13];
      const by = e[1] * pbx + e[5] * pby + e[9] * pbz + e[13];
      const cy = e[1] * pcx + e[5] * pcy + e[9] * pcz + e[13];
      if ((ay < y0 && by < y0 && cy < y0) || (ay > y0 && by > y0 && cy > y0)) continue;
      const ax = e[0] * pax + e[4] * pay + e[8] * paz + e[12];
      const bx = e[0] * pbx + e[4] * pby + e[8] * pbz + e[12];
      const cx = e[0] * pcx + e[4] * pcy + e[8] * pcz + e[12];
      if (Math.max(ax, bx, cx) < x0 || Math.min(ax, bx, cx) > x1) continue;
      const az = e[2] * pax + e[6] * pay + e[10] * paz + e[14];
      const bz = e[2] * pbx + e[6] * pby + e[10] * pbz + e[14];
      const cz = e[2] * pcx + e[6] * pcy + e[10] * pcz + e[14];
      const pts = [];
      const edge = (xA, yA, zA, xB, yB, zB) => {
        if ((yA <= y0 && yB >= y0) || (yB <= y0 && yA >= y0)) {
          const dy = yB - yA;
          const u = Math.abs(dy) < 1e-9 ? 0.5 : (y0 - yA) / dy;
          pts.push(xA + (xB - xA) * u, zA + (zB - zA) * u);
        }
      };
      edge(ax, ay, az, bx, by, bz);
      edge(bx, by, bz, cx, cy, cz);
      edge(cx, cy, cz, ax, ay, az);
      if (pts.length >= 4) segs.push(pts[0], pts[1], pts[2], pts[3]);
    }
  });
  const out = [];
  for (let i = 0; i <= n; i++) {
    const x = mix(x0, x1, i / n);
    let zMin = Infinity, zMax = -Infinity;
    for (let k = 0; k < segs.length; k += 4) {
      const xA = segs[k], zA = segs[k + 1], xB = segs[k + 2], zB = segs[k + 3];
      if ((xA <= x && xB >= x) || (xB <= x && xA >= x)) {
        const dx = xB - xA;
        const z = Math.abs(dx) < 1e-9 ? (zA + zB) * 0.5 : zA + (zB - zA) * ((x - xA) / dx);
        if (z < zMin) zMin = z;
        if (z > zMax) zMax = z;
      }
    }
    if (zMax > zMin && zMax - zMin > 0.002) out.push([x, zMin, zMax]);
  }
  return out;
}
/* Normal map generator from grayscale height canvas for crisp 3D food surface relief */
function foodNormalsFrom(canvas, strength = 2.6) {
  const w = canvas.width, h = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const out = g.createImageData(w, h);
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      out.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/* Culinary-grade 512x512 split fish head texture + bump relief:
   pearlescent ivory-blush muscle myomere chevrons, mother-of-pearl opercular inner bone,
   clean ivory vertebral centrum, tender plump cheek medallion (鱼脸月牙肉), and natural dermis rim. */
function headSplitTexture(sil) {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const bh = document.createElement('canvas'); bh.width = bh.height = S;
  const gh = bh.getContext('2d');
  gh.fillStyle = '#808080'; gh.fillRect(0, 0, S, S);

  const x0 = sil[0][0], x1 = sil[sil.length - 1][0];
  let z0 = Infinity, z1 = -Infinity;
  for (const [, a, b] of sil) { z0 = Math.min(z0, a); z1 = Math.max(z1, b); }
  const X = (x) => ((x - x0) / Math.max(1e-6, x1 - x0)) * S;
  const Z = (z) => ((z - z0) / Math.max(1e-6, z1 - z0)) * S;
  const traceSil = (ctx) => {
    ctx.beginPath();
    sil.forEach(([x, a], i) => (i ? ctx.lineTo(X(x), Z(a)) : ctx.moveTo(X(x), Z(a))));
    for (let i = sil.length - 1; i >= 0; i--) ctx.lineTo(X(sil[i][0]), Z(sil[i][2]));
    ctx.closePath();
  };

  // Calibrated photographic midtones so split-head anatomy never clips to white under overhead key light!
  g.fillStyle = '#dcb0a2'; g.fillRect(0, 0, S, S);
  traceSil(g);
  const baseGrad = g.createLinearGradient(0, 0, S, S * 0.85);
  baseGrad.addColorStop(0, '#e6c2b6');
  baseGrad.addColorStop(0.52, '#d8a496');
  baseGrad.addColorStop(1, '#c88e80');
  g.fillStyle = baseGrad; g.fill();

  g.save(); traceSil(g); g.clip();
  gh.save(); traceSil(gh); gh.clip();

  // 1) Posterior nape & collar muscle myomere chevrons (肌隔纹理 toward the neck cut x1)
  for (let k = 0; k < 22; k++) {
    const cx = S * (0.44 + k * 0.028);
    const alpha = 0.32 + (k % 3) * 0.08;
    g.strokeStyle = `rgba(255, 248, 244, ${alpha})`;
    g.lineWidth = 2.1;
    g.beginPath();
    g.moveTo(cx - 20, S * 0.06);
    g.quadraticCurveTo(cx + 26, S * 0.34, cx - 10, S * 0.62);
    g.quadraticCurveTo(cx + 18, S * 0.80, cx - 14, S * 0.94);
    g.stroke();

    gh.strokeStyle = 'rgba(215, 215, 215, 0.38)';
    gh.lineWidth = 2.0;
    gh.beginPath();
    gh.moveTo(cx - 20, S * 0.06);
    gh.quadraticCurveTo(cx + 26, S * 0.34, cx - 10, S * 0.62);
    gh.stroke();
  }

  // 2) Mother-of-pearl opercular inner bone & cleithrum arch (珍珠母光泽鳃盖内骨)
  const nacreGrad = g.createRadialGradient(S * 0.56, S * 0.54, S * 0.03, S * 0.56, S * 0.54, S * 0.26);
  nacreGrad.addColorStop(0, 'rgba(252, 249, 242, 0.88)');
  nacreGrad.addColorStop(0.55, 'rgba(242, 236, 226, 0.72)');
  nacreGrad.addColorStop(0.85, 'rgba(226, 228, 232, 0.36)');
  nacreGrad.addColorStop(1, 'rgba(240, 225, 218, 0)');
  g.fillStyle = nacreGrad;
  g.beginPath(); g.ellipse(S * 0.56, S * 0.55, S * 0.17, S * 0.25, -0.18, 0, TAU); g.fill();
  // Subtle nacre growth rings on inner operculum
  for (let r = 18; r <= 78; r += 15) {
    g.strokeStyle = 'rgba(255, 253, 249, 0.42)';
    g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(S * 0.55, S * 0.55, r * 0.82, r * 1.18, -0.18, -1.1, 1.3); g.stroke();
  }

  // 3) Neat culinary-trimmed ruby-coral gill arch tucked cleanly behind opercular rim
  for (let k = 0; k < 3; k++) {
    const gx = S * (0.69 + k * 0.036);
    g.strokeStyle = `rgba(${168 + k * 12}, ${58 + k * 8}, ${56 + k * 6}, 0.52)`;
    g.lineWidth = 5.5 - k * 0.8;
    g.lineCap = 'round';
    g.beginPath(); g.ellipse(gx, S * 0.60, S * 0.048, S * 0.21, 0.06, -1.05, 1.08); g.stroke();
    // Clean ivory cartilaginous gill arch spine
    g.strokeStyle = 'rgba(250, 244, 236, 0.78)';
    g.lineWidth = 2.0;
    g.beginPath(); g.ellipse(gx - 3.5, S * 0.60, S * 0.044, S * 0.20, 0.06, -1.0, 1.02); g.stroke();
  }

  // 4) Dorsal cranial vault, translucent brain-case cartilage (鱼头软骨胶质), and jaw bone
  const skullGrad = g.createLinearGradient(S * 0.12, S * 0.08, S * 0.76, S * 0.26);
  skullGrad.addColorStop(0, '#faf6ee');
  skullGrad.addColorStop(0.5, '#f3ece0');
  skullGrad.addColorStop(1, '#ede2d2');
  g.fillStyle = skullGrad;
  g.beginPath();
  g.moveTo(S * 0.08, S * 0.26);
  g.quadraticCurveTo(S * 0.34, S * 0.07, S * 0.76, S * 0.16);
  g.quadraticCurveTo(S * 0.68, S * 0.27, S * 0.36, S * 0.26);
  g.closePath(); g.fill();
  gh.fillStyle = 'rgba(228,228,228,0.65)';
  gh.beginPath(); g.ellipse && gh.ellipse(S * 0.44, S * 0.18, S * 0.28, S * 0.065, 0.04, 0, TAU); gh.fill();

  // Translucent pearly cartilage pocket inside cranium
  const cartG = g.createRadialGradient(S * 0.42, S * 0.22, 4, S * 0.42, S * 0.22, S * 0.09);
  cartG.addColorStop(0, 'rgba(255, 250, 242, 0.92)');
  cartG.addColorStop(0.7, 'rgba(235, 224, 212, 0.55)');
  cartG.addColorStop(1, 'rgba(235, 224, 212, 0)');
  g.fillStyle = cartG;
  g.beginPath(); g.ellipse(S * 0.42, S * 0.22, S * 0.095, S * 0.045, 0.05, 0, TAU); g.fill();

  // Clean lower jaw & premaxilla ivory bone plate
  g.fillStyle = 'rgba(248, 242, 232, 0.88)';
  g.beginPath(); g.ellipse(S * 0.22, S * 0.72, S * 0.16, S * 0.038, -0.30, 0, TAU); g.fill();

  // 5) Articulated ivory vertebral centra at posterior neck section (洁白颈椎骨节)
  for (let v = 0; v < 4; v++) {
    const vx = S * (0.78 + v * 0.052), vy = S * (0.24 + v * 0.012);
    g.fillStyle = '#fbf8f1';
    g.beginPath(); g.roundRect ? g.roundRect(vx - 10, vy - 11, 20, 22, 5) : g.rect(vx - 10, vy - 11, 20, 22); g.fill();
    g.strokeStyle = 'rgba(216, 204, 188, 0.7)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(vx, vy - 11); g.lineTo(vx - 6, vy - 32); g.stroke();
    g.fillStyle = 'rgba(232, 216, 198, 0.75)';
    g.beginPath(); g.arc(vx, vy, 4.2, 0, TAU); g.fill();
    gh.fillStyle = '#ececec';
    gh.beginPath(); gh.arc(vx, vy, 10, 0, TAU); gh.fill();
  }

  // 6) Tender plump cheek medallion (鱼脸月牙肉 / 核桃肉) with concentric pearlescent septa
  const chkX = S * 0.37, chkY = S * 0.48;
  const chkG = g.createRadialGradient(chkX - 6, chkY - 6, 4, chkX, chkY, S * 0.125);
  chkG.addColorStop(0, '#fae0d6');
  chkG.addColorStop(0.65, '#f0c2b4');
  chkG.addColorStop(1, 'rgba(236, 186, 174, 0)');
  g.fillStyle = chkG;
  g.beginPath(); g.ellipse(chkX, chkY, S * 0.115, S * 0.128, -0.22, 0, TAU); g.fill();
  for (let r = 14; r <= 48; r += 11) {
    g.strokeStyle = 'rgba(255, 249, 245, 0.52)';
    g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(chkX, chkY, r * 0.92, r * 1.05, -0.22, -2.2, 1.2); g.stroke();
  }
  gh.fillStyle = 'rgba(218, 218, 218, 0.55)';
  gh.beginPath(); gh.ellipse(chkX, chkY, S * 0.10, S * 0.11, -0.22, 0, TAU); gh.fill();

  // Clean orbital rim (delicate ivory scleral ring, no harsh black cartoon dot)
  g.fillStyle = 'rgba(246, 240, 232, 0.9)';
  g.beginPath(); g.arc(S * 0.20, S * 0.34, S * 0.044, 0, TAU); g.fill();
  g.fillStyle = 'rgba(196, 182, 174, 0.65)';
  g.beginPath(); g.arc(S * 0.20, S * 0.34, S * 0.024, 0, TAU); g.fill();

  // Subdermal pearlescent collagen layer just inside the cut perimeter
  g.strokeStyle = 'rgba(252, 247, 240, 0.85)';
  g.lineWidth = 5.0;
  traceSil(g); g.stroke();

  g.restore();
  gh.restore();

  // Thin natural silver-pearl dermis rim (2.2px, NEVER a thick grey cartoon border!)
  g.strokeStyle = 'rgba(156, 162, 168, 0.65)';
  g.lineWidth = 2.2;
  traceSil(g); g.stroke();

  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 8;
  const bumpTx = new THREE.CanvasTexture(bh);
  bumpTx.colorSpace = THREE.NoColorSpace;
  bumpTx.anisotropy = 4;
  return { tx, bumpTx, x0, x1, z0, z1 };
}
/* A cap over a horizontal cut at y = y0 between x0 and x1, facing up (dir 1) or down (-1). It
   takes the part's clipping planes, so it is cut where the part is. */
export function splitCap(F, y0, x0, x1, dir = 1) {
  const sil = silhouetteAt(F, y0, x0, x1);
  if (sil.length < 3) return null;
  const { tx, bumpTx } = headSplitTexture(sil);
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
  const m = new THREE.MeshPhysicalMaterial({
    map: tx, bumpMap: bumpTx, bumpScale: 0.0018,
    roughness: 0.22, clearcoat: 0.92, clearcoatRoughness: 0.08,
    sheen: 0.38, sheenColor: new THREE.Color(0xfff0e6), side: THREE.DoubleSide
  });
  if (F.clipWorld) { m.clippingPlanes = F.clipWorld; m.clipShadows = true; }
  const cap = new THREE.Mesh(geo, m);
  cap.castShadow = true; cap.receiveShadow = true;
  F.pivot.add(cap);
  // the part's top is now this face where it covers, so garnish and hands land on it
  const inside = (x, z) => { if (x < xa || x > xb) return false; const u = (x - xa) / (xb - xa) * (sil.length - 1); const i = Math.min(sil.length - 2, Math.floor(u)), f = u - i; const a = mix(sil[i][1], sil[i + 1][1], f), b = mix(sil[i][2], sil[i + 1][2], f); return z >= a && z <= b; };
  cap.userData.inside = inside;
  cap.userData.contour = contour; cap.userData.tris = tris; cap.userData.y0 = y0; cap.userData.dir = dir;
  cap.userData.isSplitHead = true;
  return cap;
}

/* Hand-chopped Hunan 双色剁椒 · 金银蒜蓉 · 豆豉 512x512 albedo + normal/bump relief maps */
let pasteMaps = null;
export function chilliPasteMaps() {
  if (pasteMaps) return pasteMaps;
  const S = 512;
  const ca = document.createElement('canvas'); ca.width = ca.height = S;
  const ga = ca.getContext('2d');
  const ch = document.createElement('canvas'); ch.width = ch.height = S;
  const gh = ch.getContext('2d');

  // Rich glistening ruby chili-oil base
  ga.fillStyle = '#9e170a'; ga.fillRect(0, 0, S, S);
  gh.fillStyle = '#585858'; gh.fillRect(0, 0, S, S);

  // Subtle chili-oil pools & sauce depth variations
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 18 + Math.random() * 44;
    const gd = ga.createRadialGradient(x, y, 2, x, y, r);
    const dark = i % 2 === 0;
    gd.addColorStop(0, dark ? 'rgba(122,14,5,0.45)' : 'rgba(208,42,18,0.38)');
    gd.addColorStop(1, 'rgba(158,23,10,0)');
    ga.fillStyle = gd; ga.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Hand-chopped glistening ruby-red & jade-green chilies (双色剁椒)
  const drawFlake = (x, y, w, h, rot, fill, hiFill, hVal) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -28 || x + ox > S + 28 || y + oy < -28 || y + oy > S + 28) continue;
      ga.save(); ga.translate(x + ox, y + oy); ga.rotate(rot);
      ga.fillStyle = fill;
      ga.beginPath(); ga.moveTo(-w * 0.5, -h * 0.35); ga.quadraticCurveTo(0, -h * 0.6, w * 0.5, -h * 0.25);
      ga.quadraticCurveTo(w * 0.42, h * 0.45, -w * 0.45, h * 0.42); ga.closePath(); ga.fill();
      ga.fillStyle = hiFill;
      ga.beginPath(); ga.ellipse(-w * 0.08, -h * 0.1, w * 0.26, h * 0.14, 0.1, 0, TAU); ga.fill();
      ga.restore();

      gh.save(); gh.translate(x + ox, y + oy); gh.rotate(rot);
      gh.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
      gh.beginPath(); gh.ellipse(0, 0, w * 0.52, h * 0.46, 0, 0, TAU); gh.fill();
      gh.restore();
    }
  };

  for (let i = 0; i < 1350; i++) {
    const x = Math.random() * S, y = Math.random() * S, rot = Math.random() * TAU;
    const w = 9 + Math.random() * 15, h = 5.5 + Math.random() * 9.5;
    const roll = Math.random();
    if (roll < 0.72) {
      // Vivid crimson / ruby chopped Erjingtiao & Xiaomila red chili
      const r = 195 + (Math.random() * 56 | 0), g = 22 + (Math.random() * 32 | 0), b = 10 + (Math.random() * 16 | 0);
      drawFlake(x, y, w, h, rot, `rgb(${r},${g},${b})`, 'rgba(255,130,95,0.42)', 150 + (Math.random() * 75 | 0));
    } else if (roll < 0.91) {
      // Bright jade-green & pickled olive-green chopped pepper (双色青剁椒 / 野山椒)
      const gCol = Math.random() < 0.65 ? `rgb(${64 + (Math.random() * 32 | 0)},${138 + (Math.random() * 42 | 0)},${32 + (Math.random() * 20 | 0)})` : `rgb(${156 + (Math.random() * 34 | 0)},${152 + (Math.random() * 30 | 0)},${36 + (Math.random() * 20 | 0)})`;
      drawFlake(x, y, w * 0.92, h * 0.92, rot, gCol, 'rgba(215,255,165,0.38)', 165 + (Math.random() * 65 | 0));
    } else {
      // Bright amber-orange pickled lantern chili accent
      drawFlake(x, y, w * 0.85, h * 0.85, rot, `rgb(${228 + (Math.random() * 25 | 0)},${132 + (Math.random() * 38 | 0)},20)`, 'rgba(255,224,140,0.45)', 160 + (Math.random() * 60 | 0));
    }
  }

  // Golden sautéed & ivory steamed minced garlic granules (金银蒜蓉)
  for (let i = 0; i < 360; i++) {
    const x = Math.random() * S, y = Math.random() * S, rot = Math.random() * TAU;
    const rx = 3.2 + Math.random() * 4.6, ry = 2.4 + Math.random() * 3.4;
    const gold = i % 2 === 0;
    ga.fillStyle = gold ? 'rgba(232,174,68,0.94)' : 'rgba(248,236,204,0.92)';
    ga.beginPath(); ga.ellipse(x, y, rx, ry, rot, 0, TAU); ga.fill();
    gh.fillStyle = 'rgb(228,228,228)';
    gh.beginPath(); gh.ellipse(x, y, rx, ry, rot, 0, TAU); gh.fill();
  }

  // Pale cream teardrop chili seeds
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * S, y = Math.random() * S, rot = Math.random() * TAU;
    ga.fillStyle = 'rgba(254,234,168,0.95)';
    ga.beginPath(); ga.ellipse(x, y, 3.1, 1.9, rot, 0, TAU); ga.fill();
    gh.fillStyle = 'rgb(236,236,236)';
    gh.beginPath(); gh.ellipse(x, y, 3.1, 1.9, rot, 0, TAU); gh.fill();
  }

  // Glossy dark fermented black beans (浏阳豆豉)
  for (let i = 0; i < 52; i++) {
    const x = Math.random() * S, y = Math.random() * S, rot = Math.random() * TAU;
    ga.fillStyle = '#20100b';
    ga.beginPath(); ga.ellipse(x, y, 7.2, 5.0, rot, 0, TAU); ga.fill();
    ga.fillStyle = 'rgba(145,88,62,0.55)';
    ga.beginPath(); ga.ellipse(x - 1.6, y - 1.2, 3.2, 1.8, rot, 0, TAU); ga.fill();
    gh.fillStyle = 'rgb(248,248,248)';
    gh.beginPath(); gh.ellipse(x, y, 7.4, 5.2, rot, 0, TAU); gh.fill();
  }

  const map = new THREE.CanvasTexture(ca);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.4, 2.4);
  map.anisotropy = 8;
  map.userData.shared = true;

  const normalMap = foodNormalsFrom(ch, 2.8);
  normalMap.repeat.set(2.4, 2.4);
  normalMap.userData.shared = true;

  pasteMaps = { map, normalMap };
  return pasteMaps;
}

function chilliPasteTex() {
  return chilliPasteMaps().map;
}

/* A heap of wet hand-chopped 双色剁椒 over a cut face: organic spoon-heaped relief (no sine-wave grid),
   vivid red/green chili + golden garlic + black bean texture & wet chili-oil clearcoat. */
export function pasteOn(F, cap, height = 0.012, color = 0xfff2ee) {
  if (!cap) return null;
  const { contour, tris, y0, dir } = cap.userData;
  let cx = 0, cz = 0; for (const p of contour) { cx += p.x; cz += p.y; } cx /= contour.length; cz /= contour.length;
  // Fine subdivision so organic spoon-heaped mounds curve naturally without faceting
  const pos = [], idx = [];
  const N = 8;
  for (const [a, b, c] of tris) {
    const A = contour[a], B = contour[b], C = contour[c], base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const u = i / N, v = j / N, w = 1 - u - v;
      let x = A.x * w + B.x * u + C.x * v, z = A.y * w + B.y * u + C.y * v;
      x = cx + (x - cx) * 0.94; z = cz + (z - cz) * 0.94;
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
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 0 ? [v * 9.5] : i % 3 === 2 ? [v * 9.5] : [])), 2));
  geo.setIndex(idx);
  const base = geo.attributes.position.array.slice();
  let rMax = 0; for (let i = 0; i < base.length; i += 3) rMax = Math.max(rMax, Math.hypot(base[i] - cx, base[i + 2] - cz));
  // Multi-octave rotated non-orthogonal waves: reads as three spoonfuls heaped organically, never an egg-carton!
  const lump = (x, z) => {
    const q1 = x * 95 + z * 62, q2 = -x * 74 + z * 112;
    const q3 = x * 215 - z * 168, q4 = x * 340 + z * 290;
    return 0.68
      + 0.16 * Math.sin(q1 + 0.7) * Math.cos(q2 - 0.4)
      + 0.10 * Math.sin(q3 + 1.9)
      + 0.06 * Math.cos(q4 - 1.1);
  };
  const pm = chilliPasteMaps();
  // Preserve multi-color green/gold/ruby contrast even if legacy dark-red hex was passed
  const tint = (color === 0xb81608 || color === 0xb01406) ? 0xfff0ea : color;
  const m = new THREE.MeshPhysicalMaterial({
    color: tint, map: pm.map, normalMap: pm.normalMap, normalScale: new THREE.Vector2(0.92, 0.92),
    roughness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.04,
    sheen: 0.35, sheenColor: new THREE.Color(0xff7848), side: THREE.DoubleSide
  });
  applyCustomMap(m, 'map', PACK_K_MAPS.cookPasteDuojiao, {
    repeat: [1.6, 1.6],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xfff6f2); }
  });
  applyCustomMap(m, 'normalMap', PACK_K_MAPS.cookPasteDuojiaoNormal, {
    repeat: [1.6, 1.6],
    srgb: false
  });
  if (F.clipWorld) { m.clippingPlanes = F.clipWorld.filter((q, i) => Math.abs(F.clipLocal[i].normal.y) < 0.5); m.clipShadows = true; }
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.noClip = true;
  F.pivot.add(mesh);
  mesh.userData.grow = (k) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      const r = Math.hypot(x - cx, z - cz) / Math.max(1e-6, rMax);
      const env = Math.pow(Math.max(0, 1 - r * r), 0.72);
      const hgt = height * k * env * lump(x, z);
      p.setXYZ(i, x, y0 - dir * 0.0005 + dir * hgt, z);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
    mesh.visible = k > 0.01;
  };
  mesh.userData.grow(0);
  mesh.userData.height = (x, z) => { const r = Math.hypot(x - cx, z - cz) / Math.max(1e-6, rMax); return r >= 1 ? 0 : height * Math.pow(Math.max(0, 1 - r * r), 0.72) * lump(x, z); };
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
  const inv = F.pivot.matrixWorld.clone().invert();
  const toPivot = new THREE.Matrix4();
  const segs = [];
  F.fish.group.traverse((o) => {
    if (!o.isMesh || (o.material && o.material.transparent)) return;
    const geo = o.geometry;
    const pos = geo && geo.attributes && geo.attributes.position;
    if (!pos || pos.count < 3) return;
    toPivot.multiplyMatrices(inv, o.matrixWorld);
    const e = toPivot.elements;
    const idxAttr = geo.index;
    const triEnd = idxAttr ? idxAttr.count : pos.count;
    for (let t = 0; t + 2 < triEnd; t += 3) {
      const ia = idxAttr ? idxAttr.getX(t) : t;
      const ib = idxAttr ? idxAttr.getX(t + 1) : t + 1;
      const ic = idxAttr ? idxAttr.getX(t + 2) : t + 2;
      const pax = pos.getX(ia), pay = pos.getY(ia), paz = pos.getZ(ia);
      const pbx = pos.getX(ib), pby = pos.getY(ib), pbz = pos.getZ(ib);
      const pcx = pos.getX(ic), pcy = pos.getY(ic), pcz = pos.getZ(ic);
      const ax = e[0] * pax + e[4] * pay + e[8] * paz + e[12];
      const bx = e[0] * pbx + e[4] * pby + e[8] * pbz + e[12];
      const cx = e[0] * pcx + e[4] * pcy + e[8] * pcz + e[12];
      if ((ax < x && bx < x && cx < x) || (ax > x && bx > x && cx > x)) continue;
      const ay = e[1] * pax + e[5] * pay + e[9] * paz + e[13];
      const by = e[1] * pbx + e[5] * pby + e[9] * pbz + e[13];
      const cy = e[1] * pcx + e[5] * pcy + e[9] * pcz + e[13];
      const az = e[2] * pax + e[6] * pay + e[10] * paz + e[14];
      const bz = e[2] * pbx + e[6] * pby + e[10] * pbz + e[14];
      const cz = e[2] * pcx + e[6] * pcy + e[10] * pcz + e[14];
      const pts = [];
      const edge = (xA, yA, zA, xB, yB, zB) => {
        if ((xA <= x && xB >= x) || (xB <= x && xA >= x)) {
          const dx = xB - xA;
          const u = Math.abs(dx) < 1e-9 ? 0.5 : (x - xA) / dx;
          pts.push(zA + (zB - zA) * u, yA + (yB - yA) * u);
        }
      };
      edge(ax, ay, az, bx, by, bz);
      edge(bx, by, bz, cx, cy, cz);
      edge(cx, cy, cz, ax, ay, az);
      if (pts.length >= 4) segs.push(pts[0], pts[1], pts[2], pts[3]);
    }
  });
  const out = [];
  const zr = F.w * 0.75;
  for (let i = 0; i <= n; i++) {
    const z = mix(-zr, zr, i / n);
    let yMin = Infinity, yMax = -Infinity;
    for (let k = 0; k < segs.length; k += 4) {
      const zA = segs[k], yA = segs[k + 1], zB = segs[k + 2], yB = segs[k + 3];
      if ((zA <= z && zB >= z) || (zB <= z && zA >= z)) {
        const dz = zB - zA;
        const y = Math.abs(dz) < 1e-9 ? (yA + yB) * 0.5 : yA + (yB - yA) * ((z - zA) / dz);
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    }
    if (yMax > yMin && yMax - yMin > 0.0008) out.push([z, yMax, yMin]);
  }
  return out;
}

/* 256x256 culinary fish cross-section + bump relief: pearlescent W-myomere muscle chevrons,
   lateral red muscle (血合肉), clean ivory vertebral centrum with neural/hemal arches, and thin dermis. */
const _secTexCache = new Map();
function sectionTexture(sec, { cavity = true, cooked = false } = {}) {
  const z0 = sec[0][0], z1 = sec[sec.length - 1][0];
  let y0 = Infinity, y1 = -Infinity;
  for (const [, t, b] of sec) { y0 = Math.min(y0, b); y1 = Math.max(y1, t); }
  const cacheKey = `${cavity ? 1 : 0}_${cooked ? 1 : 0}_${Math.round((z1 - z0) * 60)}_${Math.round((y1 - y0) * 60)}`;
  const hit = _secTexCache.get(cacheKey);
  if (hit) {
    return { tx: hit.tx, bumpTx: hit.bumpTx, z0, z1, y0, y1 };
  }
  const S = 192;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const bh = document.createElement('canvas'); bh.width = bh.height = S;
  const gh = bh.getContext('2d');
  gh.fillStyle = '#808080'; gh.fillRect(0, 0, S, S);
  const X = (z) => ((z - z0) / Math.max(1e-6, z1 - z0)) * S;
  const Y = (y) => S - ((y - y0) / Math.max(1e-6, y1 - y0)) * S;
  const traceSec = (ctx) => {
    ctx.beginPath();
    sec.forEach(([z, t], i) => (i ? ctx.lineTo(X(z), Y(t)) : ctx.moveTo(X(z), Y(t))));
    for (let i = sec.length - 1; i >= 0; i--) ctx.lineTo(X(sec[i][0]), Y(sec[i][2]));
    ctx.closePath();
  };

  const baseTone = cooked ? '#faf5eb' : '#f1cac0';
  g.fillStyle = baseTone; g.fillRect(0, 0, S, S);
  traceSec(g);
  const sz = mix(z0, z1, 0.4), sy = (y0 + y1) / 2;
  const sx = X(sz), syy = Y(sy);
  const fg = g.createRadialGradient(sx, syy, S * 0.03, sx, syy, S * 0.48);
  fg.addColorStop(0, cooked ? '#fffdf8' : '#f7dcd4');
  fg.addColorStop(0.6, cooked ? '#f8f1e4' : '#efc3b6');
  fg.addColorStop(1, cooked ? '#efe5d4' : '#e5b3a6');
  g.fillStyle = fg; g.fill();

  g.save(); traceSec(g); g.clip();
  gh.save(); traceSec(gh); gh.clip();

  // Concentric pearlescent W-myomere septa rings around the spine
  for (let r = 16; r < S * 0.92; r += 15) {
    const a = cooked ? 0.55 : 0.52;
    g.strokeStyle = cooked ? `rgba(255,255,252,${a})` : `rgba(255,245,240,${a})`;
    g.lineWidth = 2.0;
    g.beginPath(); g.ellipse(sx, syy, r * 1.24, r * 0.72, 0, 0, TAU); g.stroke();

    gh.strokeStyle = 'rgba(216,216,216,0.45)';
    gh.lineWidth = 2.0;
    gh.beginPath(); gh.ellipse(sx, syy, r * 1.24, r * 0.72, 0, 0, TAU); gh.stroke();
  }
  // Horizontal myoseptum dividing epaxial & hypaxial muscle
  g.strokeStyle = cooked ? 'rgba(255,252,246,0.65)' : 'rgba(255,240,235,0.62)';
  g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx, S); g.stroke();

  // Subcutaneous lateral red muscle (血合肉) triangles at mid-flank under the skin
  for (const yy of [y0, y1]) {
    const py = Y(yy);
    const rg = g.createRadialGradient(sx, py, 2, sx, py, 44);
    rg.addColorStop(0, cooked ? 'rgba(176,134,104,0.48)' : 'rgba(168,54,54,0.52)');
    rg.addColorStop(1, 'rgba(168,54,54,0)');
    g.fillStyle = rg;
    g.beginPath(); g.ellipse(sx, py, 46, 18, 0, 0, TAU); g.fill();
  }

  // Clean abdominal cavity lined with pearly peritoneum
  if (cavity) {
    const cxC = X(mix(z0, z1, 0.73)), rxC = S * 0.12, ryC = Math.abs(Y(y0) - Y(y1)) * 0.20;
    const cg = g.createRadialGradient(cxC, syy, 2, cxC, syy, Math.max(rxC, ryC));
    cg.addColorStop(0, cooked ? 'rgba(116,94,76,0.72)' : 'rgba(104,52,52,0.70)');
    cg.addColorStop(0.82, cooked ? 'rgba(182,164,146,0.55)' : 'rgba(176,126,122,0.50)');
    cg.addColorStop(1, 'rgba(235,215,205,0)');
    g.fillStyle = cg;
    g.beginPath(); g.ellipse(cxC, syy, rxC, ryC, 0, 0, TAU); g.fill();
    // Pearly rib arch lining cavity
    g.strokeStyle = 'rgba(250,245,238,0.75)';
    g.lineWidth = 3.0;
    g.beginPath(); g.ellipse(cxC - 3, syy, rxC * 1.02, ryC * 1.02, 0, 1.8, 4.48); g.stroke();
  }

  // Clean ivory vertebral centrum (椎骨截面), neural spine, and tiny aorta dot
  g.fillStyle = cooked ? 'rgba(142,88,68,0.68)' : 'rgba(148,32,34,0.78)';
  g.beginPath(); g.ellipse(sx + 22, syy, 7, 6, 0, 0, TAU); g.fill();
  g.strokeStyle = '#faf5eb'; g.lineWidth = 5.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(sx - 12, syy); g.lineTo(sx - 58, syy); g.stroke();
  g.fillStyle = '#fcf9f2';
  g.beginPath(); g.ellipse(sx, syy, 16, 15, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(214,202,186,0.75)'; g.lineWidth = 2.0;
  g.beginPath(); g.ellipse(sx, syy, 11, 10.5, 0, 0, TAU); g.stroke();
  g.fillStyle = cooked ? '#d6c8b4' : '#e2a698';
  g.beginPath(); g.ellipse(sx, syy, 4.8, 4.5, 0, 0, TAU); g.fill();
  gh.fillStyle = '#f2f2f2';
  gh.beginPath(); gh.arc(sx, syy, 16, 0, TAU); gh.fill();

  // Subdermal pearlescent collagen layer inside skin
  g.strokeStyle = 'rgba(252,248,242,0.82)';
  g.lineWidth = 5.5;
  traceSec(g); g.stroke();

  g.restore();
  gh.restore();

  // Thin clean natural skin edge (2.4px, never a thick cartoon outline)
  g.strokeStyle = cooked ? 'rgba(154,142,126,0.72)' : 'rgba(120,128,136,0.72)';
  g.lineWidth = 2.4;
  traceSec(g); g.stroke();

  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.userData = { shared: true };
  const bumpTx = new THREE.CanvasTexture(bh); bumpTx.colorSpace = THREE.NoColorSpace; bumpTx.anisotropy = 4; bumpTx.userData = { shared: true };
  if (_secTexCache.size < 24) _secTexCache.set(cacheKey, { tx, bumpTx });
  return { tx, bumpTx, z0, z1, y0, y1 };
}

/* A cap over a cut at pivot-local x = xc, facing +x (dir = 1) or -x (dir = -1), parented to the
   pivot. Its material follows the fish's cook state through capCook(cap, k, col). */
export function sectionCap(F, xc, dir = 1, opts = {}) {
  const sec = sectionAt(F, xc);
  if (sec.length < 3) return null;
  const { tx, bumpTx, z0, z1, y0, y1 } = sectionTexture(sec, opts);
  const cookedBase = sectionTexture(sec, { ...opts, cooked: true });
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
  const m = new THREE.MeshPhysicalMaterial({
    map: tx, bumpMap: bumpTx, bumpScale: 0.0016,
    roughness: 0.24, clearcoat: 0.88, clearcoatRoughness: 0.09,
    sheen: 0.35, sheenColor: new THREE.Color(0xffe8dc), side: THREE.DoubleSide
  });
  if (opts.clip && F.clipWorld) { m.clippingPlanes = F.clipWorld; m.clipShadows = true; }
  const cap = new THREE.Mesh(geo, m);
  cap.castShadow = true; cap.receiveShadow = true;
  cap.userData.raw = new THREE.Color(1, 1, 1);
  cap.userData.rawTx = tx;
  cap.userData.cookedTx = cookedBase.tx;
  // Composite Pack K2 photographic cooked snow-white flaky cross-section into cookedTx while preserving silhouette & spine centrum
  const flakeRec = customTexRecord(PACK_K_MAPS.cookCrossSectionWhite, { srgb: true });
  const paintCookedFlake = (flakeTex) => {
    const img = flakeTex && flakeTex.image;
    const cv = cookedBase.tx && cookedBase.tx.image;
    if (!img || !cv || !cv.getContext) return;
    const S = cv.width || 512;
    const g = cv.getContext('2d');
    const X = (z) => ((z - z0) / Math.max(1e-6, z1 - z0)) * S;
    const Y = (y) => S - ((y - y0) / Math.max(1e-6, y1 - y0)) * S;
    const traceSec = () => {
      g.beginPath();
      sec.forEach(([z, t], i) => (i ? g.lineTo(X(z), Y(t)) : g.moveTo(X(z), Y(t))));
      for (let i = sec.length - 1; i >= 0; i--) g.lineTo(X(sec[i][0]), Y(sec[i][2]));
      g.closePath();
    };
    g.save();
    traceSec();
    g.clip();
    g.globalAlpha = 0.86;
    try { g.drawImage(img, 0, 0, S, S); } catch (_) { /* ignore */ }
    g.globalAlpha = 1.0;
    const sx = X(mix(z0, z1, 0.4)), syy = Y((y0 + y1) / 2);
    g.fillStyle = 'rgba(252,249,242,0.92)';
    g.beginPath(); g.ellipse(sx, syy, 15, 14, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(214,200,180,0.75)';
    g.beginPath(); g.ellipse(sx, syy, 4.6, 4.3, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(252,248,242,0.82)';
    g.lineWidth = 5.0;
    traceSec(); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(154,142,126,0.72)';
    g.lineWidth = 2.4;
    traceSec(); g.stroke();
    cookedBase.tx.needsUpdate = true;
  };
  if (flakeRec.loaded) paintCookedFlake(flakeRec.tex);
  else if (!flakeRec.failed) flakeRec.clones.push(paintCookedFlake);
  F.pivot.add(cap);
  return cap;
}
/* the cut face cooks with the fish: moist flaky snow-ivory steamed (`cook_crosssection_cooked_white_flake_uv_slimshi.jpg`), golden-amber Maillard fried */
export function capCook(cap, k, col, crust = 0) {
  if (!cap) return;
  if (cap.userData.rawTx && cap.userData.cookedTx) {
    const wantMap = k > 0.35 ? cap.userData.cookedTx : cap.userData.rawTx;
    if (cap.material.map !== wantMap) cap.material.map = wantMap;
  }
  const c = cap.material.color;
  const target = new THREE.Color(col);
  // Keep cooked cut-faces in crisp photographic ivory or golden-amber midtones without overexposing!
  if (crust > 0.05) {
    c.setRGB(0.96, 0.93, 0.89).lerp(new THREE.Color(0xe6b45c), cl(crust * 0.72)).lerp(target, cl(k * 0.18));
    cap.material.roughness = mix(0.24, 0.22, crust);
    cap.material.clearcoat = mix(0.88, 0.84, crust);
    cap.material.clearcoatRoughness = mix(0.09, 0.10, crust);
  } else {
    c.setRGB(0.97, 0.95, 0.92).lerp(new THREE.Color(0xf8f4ec), cl(k)).lerp(target, cl(k * 0.14));
    cap.material.roughness = mix(0.24, 0.17, cl(k));
    cap.material.clearcoat = mix(0.88, 0.95, cl(k));
  }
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
    case 'chopChilli': m = new THREE.MeshPhysicalMaterial({ color: 0xd61e0e, roughness: 0.18, clearcoat: 0.96, clearcoatRoughness: 0.05, transmission: 0.08, thickness: 0.002, sheen: 0.3, sheenColor: new THREE.Color(0xff7850), side: THREE.DoubleSide }); break;
    case 'greenChilli': m = new THREE.MeshPhysicalMaterial({ color: 0x4c9822, roughness: 0.2, clearcoat: 0.94, clearcoatRoughness: 0.06, transmission: 0.08, thickness: 0.002, sheen: 0.32, sheenColor: new THREE.Color(0xc8ff88), side: THREE.DoubleSide }); break;
    case 'yellowChilli': m = new THREE.MeshPhysicalMaterial({ color: 0xe69c18, roughness: 0.22, clearcoat: 0.92, clearcoatRoughness: 0.08, side: THREE.DoubleSide }); break;
    case 'dryChilli': m = new THREE.MeshPhysicalMaterial({ color: 0x861408, roughness: 0.32, clearcoat: 0.78, clearcoatRoughness: 0.14, side: THREE.DoubleSide, sheen: 0.35, sheenColor: new THREE.Color(0xff6842) }); break;
    case 'douchi': m = new THREE.MeshPhysicalMaterial({ color: 0x1e100a, roughness: 0.16, clearcoat: 0.96, clearcoatRoughness: 0.05, sheen: 0.35, sheenColor: new THREE.Color(0x7c4830) }); break;
    case 'seed': m = new THREE.MeshStandardMaterial({ color: 0xf4dca0, roughness: 0.45 }); break;
    case 'pepper': m = new THREE.MeshStandardMaterial({ color: 0x622412, roughness: 0.65 }); break;
    case 'pineNut': m = new THREE.MeshPhysicalMaterial({ color: 0xf6e3b6, vertexColors: true, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.07, sheen: 0.45, sheenColor: new THREE.Color(0xfff6dc) }); break;
    case 'pea': m = new THREE.MeshPhysicalMaterial({ color: 0x48b42a, roughness: 0.18, clearcoat: 0.96, clearcoatRoughness: 0.05, sheen: 0.38, sheenColor: new THREE.Color(0xd2ff96) }); break;
    case 'garlic': m = new THREE.MeshPhysicalMaterial({ color: 0xf7ebca, roughness: 0.28, clearcoat: 0.88, clearcoatRoughness: 0.1 }); break;
    case 'garlicGold': m = new THREE.MeshPhysicalMaterial({ color: 0xdfa238, roughness: 0.22, clearcoat: 0.95, clearcoatRoughness: 0.06 }); break;
    case 'sesame': m = new THREE.MeshPhysicalMaterial({ color: 0xf6e8c2, roughness: 0.32, clearcoat: 0.58, sheen: 0.35, sheenColor: new THREE.Color(0xfff8e2) }); break;
    case 'scallion': m = new THREE.MeshPhysicalMaterial({ color: 0x2f9424, roughness: 0.24, clearcoat: 0.88, clearcoatRoughness: 0.1, sheen: 0.42, sheenColor: new THREE.Color(0xcaff96), side: THREE.DoubleSide }); break;
    case 'scallionPale': m = new THREE.MeshPhysicalMaterial({ color: 0xdcf0bc, roughness: 0.28, clearcoat: 0.78, side: THREE.DoubleSide }); break;
    case 'cilantro': m = new THREE.MeshPhysicalMaterial({ color: 0x388422, roughness: 0.36, clearcoat: 0.56, clearcoatRoughness: 0.22, side: THREE.DoubleSide, sheen: 0.45, sheenColor: new THREE.Color(0xd4ff9e) }); break;
    case 'cumin': m = new THREE.MeshStandardMaterial({ color: 0x826032, roughness: 0.76 }); break;
    case 'chilliFlake': m = new THREE.MeshStandardMaterial({ color: 0xb82812, roughness: 0.62, side: THREE.DoubleSide }); break;
    case 'salt': m = new THREE.MeshPhysicalMaterial({ color: 0xfaf8f4, roughness: 0.22, transmission: 0.38, thickness: 0.001, clearcoat: 0.65 }); break;
    case 'ginger': m = new THREE.MeshPhysicalMaterial({ color: 0xf0d686, roughness: 0.28, clearcoat: 0.82, clearcoatRoughness: 0.12, transmission: 0.24, thickness: 0.0016 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0x888888 });
  }
  m.userData.shared = true;
  GM[name] = m;
  return m;
}
/* the small shapes: a chopped chilli piece is a thick curved fleshy pod flake, a pine nut a plump
   tapered teardrop, a fermented black bean an oval pebble, a curled scallion ribbon an S-curl */
function pieceGeo(kind) {
  switch (kind) {
    case 'chop': return geo('chop', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.0036, -0.0024);
      sh.quadraticCurveTo(0, -0.0032, 0.0038, -0.0020);
      sh.quadraticCurveTo(0.0042, 0.0005, 0.0032, 0.0026);
      sh.quadraticCurveTo(-0.0004, 0.0032, -0.0038, 0.0020);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0013, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0003, bevelSegments: 1, curveSegments: 6 });
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        p.setY(i, p.getY(i) + (x * x + z * z * 0.6) * 32);
      }
      g.computeVertexNormals();
      return g;
    });
    case 'ring': return geo('ring', () => {
      const sh = new THREE.Shape();
      sh.absellipse(0, 0, 0.0037, 0.0029, 0, TAU, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, 0.0026, 0.0019, 0, TAU, true, 0);
      sh.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0017, bevelEnabled: true, bevelThickness: 0.00025, bevelSize: 0.0002, bevelSegments: 1, curveSegments: 14 });
      g.rotateX(-Math.PI / 2);
      g.translate(0, -0.0008, 0);
      return g;
    });
    case 'curledScallion': return geo('curledScallion', () => {
      const pts = [
        V3(-0.015, 0.0005, -0.0036),
        V3(-0.009, 0.0018, 0.0022),
        V3(0.0, 0.0024, 0.0004),
        V3(0.009, 0.0017, -0.0025),
        V3(0.015, 0.0006, 0.0032)
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(curve, 18, 1, 5, false);
      const pa = g.attributes.position, c = V3();
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        curve.getPoint(u, c);
        const tp = Math.sin(Math.PI * cl(u * 0.9 + 0.05)) * 0.78 + 0.22;
        for (let j = 0; j < 6; j++) {
          const q = i * 6 + j;
          pa.setXYZ(q, c.x + (pa.getX(q) - c.x) * 0.00082 * tp, c.y + (pa.getY(q) - c.y) * 0.00036 * tp, c.z + (pa.getZ(q) - c.z) * 0.00082 * tp);
        }
      }
      g.computeVertexNormals();
      return g;
    });
    case 'gingerJulienne': return geo('gingerJulienne', () => {
      const pts = [V3(-0.014, 0.0002, -0.0014), V3(-0.004, 0.0013, 0.0012), V3(0.005, 0.0011, 0.0016), V3(0.014, 0.0002, -0.0008)];
      const curve = new THREE.CatmullRomCurve3(pts);
      const g = new THREE.TubeGeometry(curve, 14, 1, 5, false);
      const pa = g.attributes.position, c = V3();
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        curve.getPoint(u, c);
        const tp = Math.sin(Math.PI * cl(u * 0.9 + 0.05)) * 0.76 + 0.24;
        for (let j = 0; j < 6; j++) {
          const q = i * 6 + j;
          pa.setXYZ(q, c.x + (pa.getX(q) - c.x) * 0.00066 * tp, c.y + (pa.getY(q) - c.y) * 0.00050 * tp, c.z + (pa.getZ(q) - c.z) * 0.00066 * tp);
        }
      }
      g.computeVertexNormals();
      return g;
    });
    case 'chilliRing': return geo('chilliRing', () => new THREE.TorusGeometry(0.0042, 0.0013, 8, 16));
    // a dried chilli cut in a segment: a hollow, slightly flattened red tube, a little bent
    case 'seg': return geo('seg', () => {
      const g = new THREE.CylinderGeometry(0.0034, 0.0038, 0.022, 10, 4, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.pow(y / 0.011, 2) * 0.0018); p.setZ(i, p.getZ(i) * 0.75); }
      g.computeVertexNormals(); g.rotateZ(Math.PI / 2); return g;
    });
    case 'pepper': return geo('pepper', () => new THREE.IcosahedronGeometry(0.0022, 1));
    case 'bean': return geo('bean', () => {
      const g = new THREE.SphereGeometry(0.0036, 12, 8);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        p.setXYZ(i, x * 1.18, y * 0.62 + (x * x) * 14, z * 0.82);
      }
      g.computeVertexNormals();
      return g;
    });
    case 'pineNut': return geo('pineNut', () => {
      // Plump tapered Northeast pine nut (东北松仁): rounded belly at -x, tapered ivory-gold tip at +x
      const g = new THREE.SphereGeometry(1, 16, 12);
      const p = g.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const u = x * 0.5 + 0.5; // 0 blunt base .. 1 tapered tip
        const widthEnv = (1 - 0.56 * Math.pow(u, 1.55)) * (0.88 + 0.22 * Math.sin(Math.PI * Math.pow(u, 0.75)));
        const px = x * 0.0056;
        const py = (y * 0.0025 * widthEnv) + (u * u * 0.00035);
        const pz = z * 0.0029 * widthEnv;
        p.setXYZ(i, px, py, pz);
        // Subtle toasted golden-amber tip at the narrow end
        const tipToast = ss(0.76, 1.0, u);
        col.push(mix(1.0, 0.84, tipToast), mix(0.98, 0.66, tipToast), mix(0.94, 0.42, tipToast));
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    });
    case 'pea': return geo('pea', () => {
      const g = new THREE.SphereGeometry(0.0045, 16, 12);
      g.scale(1.05, 0.90, 0.98);
      g.computeVertexNormals();
      return g;
    });
    case 'mince': return geo('mince', () => {
      const g = new THREE.DodecahedronGeometry(0.0017, 0);
      g.scale(1.15, 0.78, 1.05);
      return g;
    });
    case 'sesame': return geo('sesame', () => {
      const g = new THREE.SphereGeometry(0.0014, 8, 6);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), u = x / 0.0014 * 0.5 + 0.5;
        const tp = 1 - 0.42 * u * u;
        p.setXYZ(i, x * 1.15, p.getY(i) * 0.42 * tp, p.getZ(i) * 0.68 * tp);
      }
      g.computeVertexNormals();
      return g;
    });
    case 'leaf': return geo('leaf', () => {
      const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.006, 0.002, 0.008, 0.01, 0, 0.014); s.bezierCurveTo(-0.008, 0.01, -0.006, 0.002, 0, 0);
      const g = new THREE.ShapeGeometry(s, 8); g.rotateX(-Math.PI / 2); return g;
    });
    case 'flake': return geo('flake', () => { const g = new THREE.CircleGeometry(0.0012, 6); g.rotateX(-Math.PI / 2); return g; });
    case 'thread': return geo('thread', () => { const g = new THREE.CylinderGeometry(0.0005, 0.00075, 0.03, 6); g.rotateZ(Math.PI / 2); return g; });
    case 'dice': return geo('dice', () => new THREE.BoxGeometry(0.004, 0.004, 0.004));
    default: return geo('dot', () => new THREE.SphereGeometry(0.002, 8, 6));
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

/* A squirrel-cut fillet (松鼠鳜鱼花刀肉瓣): scored in a deep 45° diamond crosshatch down to the skin,
   so in hot oil each diamond-section petal curls organically outward with tapered bevelled tips,
   crisped golden-amber in starch batter and lacquered in glossy ruby-amber sweet-and-sour glaze. */
export function bloomFillet(L, W, T, { rows = 14, cols = 5 } = {}) {
  const g = new THREE.Group();
  const cellL = L / rows, cellW = W / cols;
  /* Sculpted diamond-cut petal: rhomboid cross-section with soft bevelled corners, wider at the
     skin root, tapering to a bevelled tip, with a subtle organic outward curl along its height. */
  const blockGeo = new THREE.CylinderGeometry(0.36, 0.72, 1, 12, 7);
  {
    const p = blockGeo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const u = cl(y + 0.5, 0, 1);
      const ang = Math.atan2(z, x);
      const rad = Math.hypot(x, z);
      const dia = 1 / Math.max(0.65, Math.pow(Math.abs(Math.cos(ang)), 1.32) + Math.pow(Math.abs(Math.sin(ang)), 1.32));
      const shapeFactor = mix(1, dia * 0.94, 0.76);
      const taper = u > 0.52 ? 1 - Math.pow((u - 0.52) / 0.48, 1.65) * 0.46 : (0.96 + 0.08 * Math.sin(Math.PI * (u / 0.52)));
      // Stronger organic outward chrysanthemum curl as each diamond lozenge blooms in hot oil!
      const curlOut = Math.pow(u, 1.65) * 0.40;
      const sx = Math.cos(ang) * rad * shapeFactor * taper;
      const sz = (Math.sin(ang) * rad * shapeFactor * taper) + curlOut;
      const dome = rad < 0.05 && u > 0.95 ? 0.055 : (1 - Math.min(1, rad / 0.5)) * 0.038 * ss(0.65, 1.0, u);
      p.setXYZ(i, sx * cellL * 0.96, (u + dome) * T, sz * cellW * 0.96);
      const tipGlow = ss(0.38, 0.96, u);
      col.push(
        mix(0.86, 1.08, tipGlow),
        mix(0.80, 1.04, tipGlow),
        mix(0.74, 1.00, tipGlow)
      );
    }
    blockGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    blockGeo.computeVertexNormals();
  }
  const makeBloomTexPair = (filename) => {
    const phC = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    phC.wrapS = phC.wrapT = THREE.RepeatWrapping;
    phC.colorSpace = THREE.SRGBColorSpace;
    phC.needsUpdate = true; phC.userData.shared = true;
    const phB = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
    phB.wrapS = phB.wrapT = THREE.RepeatWrapping;
    phB.colorSpace = THREE.NoColorSpace;
    phB.needsUpdate = true; phB.userData.shared = true;
    const pair = { map: phC, bump: phB, ready: false };
    const recC = customTexRecord(filename, { srgb: true });
    const recB = customTexRecord(filename, { srgb: false });
    const promote = (srcTex, srgb) => {
      const img = srcTex && srcTex.image;
      if (!img || ((img.width || img.naturalWidth || 0) <= 1)) return srcTex;
      const hd = srcTex.clone();
      hd.source = new THREE.Source(img);
      hd.flipY = srcTex.flipY;
      hd.premultiplyAlpha = srcTex.premultiplyAlpha;
      hd.wrapS = hd.wrapT = THREE.RepeatWrapping;
      hd.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      hd.anisotropy = srcTex.anisotropy || 8;
      hd.userData = { shared: true };
      hd.needsUpdate = true;
      return hd;
    };
    const onC = () => { pair.map = promote(recC.tex, true); pair.ready = true; };
    const onB = () => { pair.bump = promote(recB.tex, false); };
    if (recC.loaded) onC(); else if (!recC.failed) recC.clones.push(onC);
    if (recB.loaded) onB(); else if (!recB.failed) recB.clones.push(onB);
    return pair;
  };
  const rawPair = makeBloomTexPair(PACK_K_MAPS.cookFleshSashimi);
  const crustPair = makeBloomTexPair('food_crispy_fried_golden_crust_slimshi.jpg');
  const squirrelPair = makeBloomTexPair(PACK_K_MAPS.cookFilletSquirrel);
  const mat = new THREE.MeshPhysicalMaterial({
    map: rawPair.map, bumpMap: rawPair.bump, bumpScale: 0.0012,
    color: 0xf6dcd2, roughness: 0.36, clearcoat: 0.72, clearcoatRoughness: 0.16,
    sheen: 0.38, sheenColor: new THREE.Color(0xffe6cc), vertexColors: true
  });
  const im = new THREE.InstancedMesh(blockGeo, mat, rows * cols);
  im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  // Natural variation in petal height, splay, and crisp Maillard gold shade
  const jit = [];
  for (let i = 0; i < rows * cols; i++) {
    const v = 0.92 + Math.random() * 0.16;
    im.setColorAt(i, new THREE.Color(v, v * (0.96 + Math.random() * 0.04), v * (0.90 + Math.random() * 0.06)));
    jit.push({
      h: 0.90 + Math.random() * 0.22,
      a: (Math.random() - 0.5) * 0.22,
      b: (Math.random() - 0.5) * 0.22,
      diaYaw: Math.PI * 0.25 + (Math.random() - 0.5) * 0.28
    });
  }
  im.instanceColor.needsUpdate = true;
  g.add(im);
  // the uncut fillet: one slab of flesh over the cells not yet scored, cut back as the knife goes
  const slabM = new THREE.MeshPhysicalMaterial({ color: 0xf8e6de, roughness: 0.30, clearcoat: 0.82, clearcoatRoughness: 0.11, sheen: 0.35, sheenColor: new THREE.Color(0xffe8dc), map: fleshLines() });
  applyCustomMap(slabM, 'map', PACK_K_MAPS.cookFleshSashimi, { repeat: [2.0, 1.0], srgb: true });
  applyCustomMap(slabM, 'bumpMap', PACK_K_MAPS.cookFleshSashimi, {
    repeat: [2.0, 1.0],
    srgb: false,
    onApply: (m2) => { m2.bumpScale = 0.0012; }
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(L, T * 0.98, W, 1, 1, 1), slabM);
  slab.position.y = T * 0.49; slab.castShadow = true; slab.receiveShadow = true;
  slab.userData.clipFood = 'fillet';
  g.add(slab);
  // the skin underneath: a thin strip with the scale pattern, silver-pearl raw, then crisp amber-gold
  const skinM = new THREE.MeshPhysicalMaterial({ color: 0xb0b4ae, roughness: 0.32, clearcoat: 0.76, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
  applyCustomMap(skinM, 'map', PACK_K_MAPS.cookSkinPanseared, { repeat: [2.2, 1.0], srgb: true });
  applyCustomMap(skinM, 'bumpMap', PACK_K_MAPS.cookSkinPanseared, {
    repeat: [2.2, 1.0],
    srgb: false,
    onApply: (m2) => { m2.bumpScale = 0.0015; }
  });
  const skin = new THREE.Mesh(new THREE.PlaneGeometry(L, W, rows * 2, 2), skinM);
  skin.rotation.x = -Math.PI / 2;
  skin.castShadow = true;
  g.add(skin);
  const base = skin.geometry.attributes.position.array.slice();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), p = V3(), s = V3(1, 1, 1), e = new THREE.Euler();
  let scoreK = 0;
  const place = (k, curlR) => {
    const R = curlR;
    const cutRows = Math.round(scoreK * rows);
    slab.visible = cutRows < rows && k < 0.01;
    if (slab.visible) { const keep = (rows - cutRows) / rows; slab.scale.set(keep, 1, 1); slab.position.x = -L / 2 + keep * L / 2; }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const u = (i + 0.5) * cellL - L / 2, v = (j + 0.5) * cellW - W / 2;
      const a = u / R;
      p.set(Math.sin(a) * R, -R + Math.cos(a) * R, v);
      const J = jit[i * cols + j];
      // Splay across & curl outward from the center spine like blooming chrysanthemum / pine-cone petals
      const splayX = (v / Math.max(1e-4, W)) * 1.04 * k + J.a * k;
      const splayZ = -a * 1.06 + J.b * k;
      e.set(splayX, 0, splayZ, 'XYZ');
      q.setFromEuler(e);
      qYaw.setFromAxisAngle(V3(0, 1, 0), J.diaYaw * (0.25 + 0.75 * k));
      q.multiply(qYaw);
      const cut = i >= rows - cutRows ? 1 : 0;
      const sep = 1 - 0.10 * k;
      s.set(sep, cut ? (1 + 0.22 * k) * mix(1, J.h, k) : 0.0001, sep);
      m.compose(p, q, s);
      im.setMatrixAt(i * cols + j, m);
    }
    im.instanceMatrix.needsUpdate = true;
    const sp = skin.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const u = base[i * 3], v = base[i * 3 + 1];
      const a = u / R;
      sp.setXYZ(i, Math.sin(a) * R, -v, -R + Math.cos(a) * R - 0.0006);
    }
    sp.needsUpdate = true; skin.geometry.computeVertexNormals();
  };
  g.userData.bloom = (k) => {
    const R = mix(50, L / (Math.PI * 0.75), ss(0, 1, k));
    place(k, R);
    g.userData.k = k;
    g.userData.sag = R - R * Math.cos(L / 2 / R);
  };
  g.userData.score = (k) => { scoreK = k; place(g.userData.k || 0, mix(50, L / (Math.PI * 0.75), ss(0, 1, g.userData.k || 0))); };
  g.userData.colour = (fry, sauce = 0) => {
    const c = mat.color;
    if (fry <= 0) {
      // Raw blush-ivory -> velvety white cornstarch dusting
      c.setHex(0xf8e2d8).lerp(new THREE.Color(0xfaf6ee), -fry);
      mat.roughness = mix(0.32, 0.88, -fry);
      mat.clearcoat = mix(0.76, 0.04, -fry);
      mat.clearcoatRoughness = mix(0.14, 0.45, -fry);
      mat.map = rawPair.map;
      mat.bumpMap = rawPair.bump;
      mat.bumpScale = mix(0.0012, 0.0002, -fry);
      slabM.color.copy(c);
    } else {
      // Appetizing Maillard honey-gold -> toasted amber batter, then Pack K2 sweet-and-sour ruby-amber lacquer!
      c.setHex(0xf8f3e8)
        .lerp(new THREE.Color(0xf4c66c), ss(0, 0.65, fry))
        .lerp(new THREE.Color(0xeaa84c), ss(0.55, 1, fry) * 0.55);
      mat.roughness = mix(0.75, 0.24, fry);
      mat.clearcoat = mix(0.1, 0.80, fry);
      mat.clearcoatRoughness = mix(0.3, 0.10, fry);
      mat.sheen = mix(0.25, 0.42, fry);
      mat.sheenColor.setHex(0xffe0a0);
      if (sauce > 0.08 && squirrelPair.ready) {
        // `cook_fillet_squirrel_golden_sweet_sour_uv_slimshi.jpg` already carries rich hawthorn-ruby & honey-gold glaze!
        mat.map = squirrelPair.map;
        mat.bumpMap = squirrelPair.bump;
        mat.bumpScale = mix(0.0032, 0.0062, sauce);
        c.lerp(new THREE.Color(0xf8dcc8), sauce * 0.78);
      } else {
        mat.map = crustPair.map;
        mat.bumpMap = crustPair.bump;
        mat.bumpScale = mix(0.0024, 0.0058, Math.max(fry, sauce * 0.7));
        if (sauce > 0) c.lerp(new THREE.Color(0xd24818), sauce * 0.56);
      }
      if (sauce > 0) {
        mat.roughness = mix(mat.roughness, 0.07, sauce);
        mat.clearcoat = mix(mat.clearcoat, 1.0, sauce);
        mat.clearcoatRoughness = mix(mat.clearcoatRoughness, 0.035, sauce);
        mat.sheen = mix(mat.sheen, 0.52, sauce);
        mat.sheenColor.setHex(0xffb45c);
        mat.envMapIntensity = mix(1.05, 1.42, sauce);
      }
    }
    skinM.color.setHex(0xb0b4ae).lerp(new THREE.Color(0xf6ecd8), Math.max(0, fry)).lerp(new THREE.Color(0xe27248), sauce * 0.55);
    skinM.clearcoat = sauce > 0 ? 0.96 : 0.76;
    skinM.clearcoatRoughness = sauce > 0 ? 0.05 : 0.12;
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

