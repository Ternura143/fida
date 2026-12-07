/* Clipping in the kitchen, measured. Every solid in a station (boards, plates, pans, pots, lids,
   the counter) gets a signed distance from its own shape: a lathed vessel from its profile (the
   wall's cross-section is a closed outline in r, y; an open profile is a shell 2.5 mm thick), a
   box from its size, a cylinder from its radius. The food gets one from its top surface (a fish
   lying on its side is solid between its underside and the height grid of its flank). Then the
   points of everything that moves — the tools' vertices, the hands' skinned surface, the food's
   own vertices — are tested against every solid they come near, and the deepest point is kept.

   A contact is a distance near zero; a negative one is a part inside another. Used by the probe
   (cook_probe_slimshi.py --clip) and by the dev API (cook.clipScan); never in normal play. */

import * as THREE from 'three';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _inv = new THREE.Matrix4(), _s = new THREE.Vector3();

/* signed distance to a closed 2D polygon (pts [[x, y], ...]); negative inside */
function sdPoly(px, py, pts) {
  let d = Infinity, s = 1;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    const ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / Math.max(1e-12, ex * ex + ey * ey)));
    const qx = wx - ex * t, qy = wy - ey * t;
    d = Math.min(d, qx * qx + qy * qy);
    const c1 = py >= ay, c2 = py < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}
/* distance to an open polyline, minus half a thickness */
function sdLine(px, py, pts, half) {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / Math.max(1e-12, ex * ex + ey * ey)));
    const qx = wx - ex * t, qy = wy - ey * t;
    d = Math.min(d, Math.hypot(qx, qy));
  }
  return d - half;
}
function sdBox(p, hx, hy, hz) {
  const qx = Math.abs(p.x) - hx, qy = Math.abs(p.y) - hy, qz = Math.abs(p.z) - hz;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0);
}

/* A solid for a mesh, or null: { name, sd(pWorld) → metres, box (world AABB) } */
export function solidOf(mesh) {
  const g = mesh.geometry;
  if (!g) return null;
  mesh.updateWorldMatrix(true, false);
  const mw = mesh.matrixWorld;
  mw.decompose(_v, new THREE.Quaternion(), _s);
  const k = Math.min(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)) || 1;
  const inv = mw.clone().invert();
  let sdLocal = null;
  const prof = mesh.userData.prof;
  if (prof && prof.length > 2) {
    const closed = prof[0][0] < 1e-3 && prof[prof.length - 1][0] < 1e-3;
    sdLocal = closed ? (q) => sdPoly(Math.hypot(q.x, q.z), q.y, prof) : (q) => sdLine(Math.hypot(q.x, q.z), q.y, prof, 0.00125);
  } else if (g.type === 'BoxGeometry' || g.type === 'RoundedBoxGeometry' || (g.parameters && g.parameters.width !== undefined && g.parameters.depth !== undefined)) {
    // a rounded box is built as a unit box and stretched, so its parameters say 1 x 1 x 1:
    // the bounding box is the true size
    if (!g.boundingBox) g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3()), h = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    sdLocal = (q) => sdBox(_v.copy(q).sub(c), h.x, h.y, h.z);
  } else if (g.type === 'CylinderGeometry') {
    const P = g.parameters;
    const r = Math.max(P.radiusTop, P.radiusBottom), hh = P.height / 2;
    sdLocal = P.openEnded
      ? (q) => { const dr = Math.abs(Math.hypot(q.x, q.z) - r) - 0.00125; const dy = Math.abs(q.y) - hh; return Math.max(dr, dy); }
      : (q) => { const dr = Math.hypot(q.x, q.z) - r; const dy = Math.abs(q.y) - hh; return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)); };
  }
  if (!sdLocal) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox.clone().applyMatrix4(mw);
  let name = g.type;
  for (let q = mesh; q; q = q.parent) if (q.name) { name = q.name; break; }
  return { mesh, name, sd: (p) => sdLocal(_w.copy(p).applyMatrix4(inv)) * k, box };
}

/* The food as a solid. The flank's height comes from the body mesh alone (a fin, a tentacle or a
   tail fan is a membrane a finger may lie on, not a block), raycast once into a grid in the
   pivot frame and cut by any planes the recipe cut the catch with. The underside is the body's
   own: at each station along it (pivot x) the lowest skin, rising toward the back and the belly
   (pivot z) as a round body does, so a spider or a wok cradling the fish is not counted as
   inside it where it only touches the side. */
/* The food as a solid, part by part. Each opaque part of the catch (the body, the head, a claw,
   a shell segment; never the membranes of the fins) is binned on its own over (x, z) of the
   pivot frame: per cell its highest and lowest skin. A point is inside the food if it is
   inside any one part's column. So a round body is solid between its two flanks, while a leg,
   an antenna or an opened valve, being one thin sheet, holds nothing inside — and a tool in the
   gap between two valves, or under a leg, is not counted as being in the food. Parts cut away
   by the recipe's planes are left out. Rebuilt only when a part moves in the pivot. */
const _mk = new THREE.Matrix4(), _pinv = new THREE.Matrix4();
function partGrids(F) {
  const parts = [];
  F.fish.group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.material || o.material.transparent || !o.geometry.attributes.position) return;
    // a part carried in a hidden group (a valve taken off and set aside) is not food any more
    for (let q = o; q && q !== F.pivot; q = q.parent) if (!q.visible || (q.userData && q.userData.noClip)) return;
    parts.push(o);
  });
  if (!parts.length) return null;
  F.pivot.updateMatrixWorld(true);
  _pinv.copy(F.pivot.matrixWorld).invert();
  /* the carcass of a filleted fish is thinned in its own vertex shader (the flank cut down to
     the frame): the meter applies the same displacement, or it would see the whole fish */
  const carve = F.CU && F.CU.carve ? F.CU.carve.value : 0;
  let key = parts.length + carve * 17;
  for (const o of parts) { _mk.copy(_pinv).multiply(o.matrixWorld); const e = _mk.elements; key += e[12] * 7.1 + e[13] * 3.3 + e[14] * 5.7 + e[0] + e[5] * 2 + e[10] * 3 + e[1] * 11 + e[6] * 13; }
  key = key.toFixed(6);
  if (F._partGrids && F._partGrids.key === key) return F._partGrids;
  const NX = 72, NZ = 24;
  let x0 = -0.62 * F.len, x1 = 0.62 * F.len, z0 = -F.w * 0.8, z1 = F.w * 0.8;
  const v = new THREE.Vector3();
  for (const o of parts) {
    _mk.copy(_pinv).multiply(o.matrixWorld);
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.floor(p.count / 2400));
    for (let n = 0; n < p.count; n += st) {
      v.fromBufferAttribute(p, n).applyMatrix4(_mk);
      if (v.x < x0) x0 = v.x - 0.004;
      if (v.x > x1) x1 = v.x + 0.004;
      if (v.z < z0) z0 = v.z - 0.004;
      if (v.z > z1) z1 = v.z + 0.004;
    }
  }
  const keep = (x, z) => { if (!F.clipLocal) return true; for (const q of F.clipLocal) if (Math.abs(q.normal.y) < 0.5 && q.normal.x * x + q.normal.z * z + q.constant < -0.001) return false; return true; };
  const grids = [];
  for (const o of parts) {
    const top = new Float32Array((NX + 1) * (NZ + 1)).fill(NaN), bot = new Float32Array((NX + 1) * (NZ + 1)).fill(NaN);
    _mk.copy(_pinv).multiply(o.matrixWorld);
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.floor(p.count / 12000));
    let n0 = 0;
    const carved = carve > 0.001 && o === F.body && F.CU.zr;
    const zr = carved ? F.CU.zr.value : null, ycs = carved ? F.CU.yc.value : null;
    const sm = (a, b, x) => { const t2 = Math.max(0, Math.min(1, (x - a) / (b - a))); return t2 * t2 * (3 - 2 * t2); };
    for (let n = 0; n < p.count; n += st) {
      v.fromBufferAttribute(p, n);
      if (carved) {
        const zA = zr.x + (zr.y - zr.x) * 0.16, zB = zr.x + (zr.y - zr.x) * 0.76;
        const cut = sm(zA - 0.02, zA + 0.02, v.z) * (1 - sm(zB - 0.02, zB + 0.02, v.z)) * sm(0.004, 0.02, v.x) * carve;
        if (cut > 0) {
          const u2 = Math.max(0, Math.min(1, (v.z - zr.x) / (zr.y - zr.x))) * 15, i2 = Math.min(14, Math.floor(u2));
          const yc = ycs[i2] + (ycs[i2 + 1] - ycs[i2]) * (u2 - i2);
          const spine = Math.exp(-Math.pow((v.y - yc) / 0.018, 2)) * 0.012;
          v.x = v.x + (0.006 + spine + v.x * 0.08 - v.x) * cut;
        }
      }
      v.applyMatrix4(_mk);
      if (!keep(v.x, v.z)) continue;
      const i = Math.round((v.x - x0) / (x1 - x0) * NX), j = Math.round((v.z - z0) / (z1 - z0) * NZ);
      if (i < 0 || j < 0 || i > NX || j > NZ) continue;
      const k = j * (NX + 1) + i;
      if (!(top[k] >= v.y)) top[k] = v.y;
      if (!(bot[k] <= v.y)) bot[k] = v.y;
      n0++;
    }
    if (n0 > 8) grids.push({ top, bot });
  }
  const at = (arr, x, z) => {
    const u = (x - x0) / (x1 - x0) * NX, w = (z - z0) / (z1 - z0) * NZ;
    if (u < 0 || w < 0 || u > NX || w > NZ) return null;
    const i = Math.min(NX - 1, Math.floor(u)), j = Math.min(NZ - 1, Math.floor(w)), fu = u - i, fv = w - j;
    const c = [arr[j * (NX + 1) + i], arr[j * (NX + 1) + i + 1], arr[(j + 1) * (NX + 1) + i], arr[(j + 1) * (NX + 1) + i + 1]];
    const wt = [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv];
    let s2 = 0, ws = 0; for (let k = 0; k < 4; k++) if (!Number.isNaN(c[k])) { s2 += c[k] * wt[k]; ws += wt[k]; }
    // a cell between two skin points counts only if most of its corners are skin
    return ws > 0.6 ? s2 / ws : null;
  };
  F._partGrids = {
    key,
    /* signed distance in the pivot frame: the deepest any part holds the point, else how far
       it is from the nearest part's column (above or below it) */
    sd: (x, y, z) => {
      if (!keep(x, z)) return 0.05;
      // a part split along a level plane (a head halved through its middle) keeps only its side
      let yLo = -1e9, yHi = 1e9;
      if (F.clipLocal) for (const q of F.clipLocal) {
        if (Math.abs(q.normal.y) < 0.5) continue;
        const yp = -(q.normal.x * x + q.normal.z * z + q.constant) / q.normal.y;
        if (q.normal.y > 0) yLo = Math.max(yLo, yp); else yHi = Math.min(yHi, yp);
      }
      let inside = 0, out = 0.05;
      for (const g of grids) {
        let t = at(g.top, x, z), b = at(g.bot, x, z);
        if (t == null || b == null) continue;
        t = Math.min(t, yHi); b = Math.max(b, yLo);
        if (t <= b) continue;
        if (y <= t && y >= b) inside = Math.max(inside, Math.min(t - y, y - b));
        else out = Math.min(out, y > t ? y - t : b - y);
      }
      return inside > 0 ? -inside : out;
    }
  };
  return F._partGrids;
}
function foodSolid(F) {
  if (!F || !F.fish) return null;
  F.pivot.updateMatrixWorld(true);
  F.pivot.matrixWorld.decompose(_v, new THREE.Quaternion(), _s);
  const k = Math.min(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)) || 1;
  const inv = F.pivot.matrixWorld.clone().invert();
  const box = new THREE.Box3().setFromObject(F.pivot);
  const g = partGrids(F);
  if (!g) return null;
  return {
    name: 'food', food: true, box,
    sd: (p) => { const q = _w.copy(p).applyMatrix4(inv); return g.sd(q.x, q.y, q.z) * k; }
  };
}

/* world points of an object's meshes, every `step`-th vertex (instanced meshes skipped) */
function pointsOf(root, step = 2, skip = null) {
  const out = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible || (skip && skip(o))) return;
    // what is marked as not solid (the broth a wok carries, steam, a garnish) is not part of it
    let vis = true; for (let q = o; q; q = q.parent) if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    if (!vis) return;
    const p = o.geometry.attributes.position;
    if (!p) return;
    const n = p.count, st = Math.max(1, Math.floor(step * Math.max(1, n / 1500)));
    for (let i = 0; i < n; i += st) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
  });
  return out;
}

/* What moves and what is solid in a station at this moment.
   movers: [{ name, pts, tol, food }] — tools (anything carrying a handle spec), the hands, the food.
   solids: everything else with a shape, plus the food (for tools and hands only). */
export function collect(station, F, hands) {
  const tools = [], solids = [];
  const isTool = new Set();
  station.group.traverse((o) => { if (o.userData && (o.userData.handle || o.userData.tool)) { isTool.add(o); } });
  const toolOf = (o) => { for (let q = o; q; q = q.parent) if (isTool.has(q)) return q; return null; };
  station.group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.noClip) return;
    let vis = true; for (let q = o; q; q = q.parent) if (!q.visible || (q.userData && q.userData.noClip)) { vis = false; break; }
    if (!vis || toolOf(o)) return;
    const m = o.material;
    if (m && (m.transparent && m.depthWrite === false)) return;
    const s = solidOf(o);
    // a cut piece of the catch (a fillet on the board) counts as food: a knife may go into it
    if (s && o.userData.clipFood) { s.food = true; s.name = o.userData.clipFood; }
    if (s) solids.push(s);
  });
  for (const t of isTool) {
    let vis = true; for (let q = t; q; q = q.parent) if (!q.visible) { vis = false; break; }
    if (!vis) continue;
    tools.push({ name: t.userData.clipName || t.name || (t.userData.handle && t.userData.handle.kind) || 'tool', pts: pointsOf(t, 2), tol: 0.0015, cut: t.userData.cut || 0.0015, tool: t });
  }
  const movers = [...tools];
  for (const side of ['R', 'L']) {
    const H = hands && hands.hand(side);
    const A = hands && hands[side];
    if (H && A && A.root.visible && A.want.w > 0.5 && hands.samples) movers.push({ name: `hand${side}`, pts: hands.samples(side), tol: 0.002, hand: true });
  }
  const food = foodSolid(F);
  if (F && F.pivot.visible) movers.push({ name: 'food', pts: pointsOf(F.pivot, 3, (o) => !!(o.material && o.material.transparent)), tol: 0.0015, food: true });
  return { movers, solids, food };
}

/* The deepest point of each mover in each solid it overlaps. Pairs are named mover→solid. */
export function measure(station, F, hands, { pairs = null } = {}) {
  const { movers, solids, food } = collect(station, F, hands);
  const res = [];
  for (const m of movers) {
    const mb = new THREE.Box3().setFromPoints(m.pts).expandByScalar(0.004);
    const targets = [...solids];
    if (food && !m.food) targets.push(food);
    for (const s of targets) {
      if (!mb.intersectsBox(s.box)) continue;
      // the food's own meshes are not tested against themselves, a tool against what it is
      // part of, nor a hand against the tool it holds
      if (m.food && s.food) continue;
      let worst = Infinity, wp = null;
      for (const p of m.pts) {
        if (!s.box.containsPoint(p) && s.box.distanceToPoint(p) > 0.004) continue;
        const d = s.sd(p);
        if (d < worst) { worst = d; wp = p; }
      }
      // where the deepest point is (mm, world), so a case can be found and photographed
      if (worst < Infinity) res.push({ p: wp ? [wp.x, wp.y, wp.z].map((v) => Math.round(v * 1000)) : null, a: m.name, b: s.name, d: worst, tol: m.tol, toolCut: m.cut, hand: !!m.hand, tool: !!m.tool, food: !!m.food, bFood: !!s.food });
    }
  }
  return res;
}
