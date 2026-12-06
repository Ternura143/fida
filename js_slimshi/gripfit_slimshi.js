/* The grip fit: a hand closed on real surfaces, measured on its own skin, with anatomical
   metacarpal arch cupping and flexor-tendon DIP/PIP coupling (θ_DIP ≈ 0.68 θ_PIP).

   A hand is placed by its holder (the palm obliquely across the handle, the web toward the rod
   tip); this module then finds, together,
     - where the object settles in the palm (a shift of the hand in a plane or in space), and
     - each finger's three joint bends + spread (driving the 4th/5th metacarpal arch), and the
       thumb's four,
   so that every phalanx a finger is meant to hold with rests tangentially ON the surface, no
   skin vertex penetrates into the blank or reel, and no two fingers share space.

   Roles, per finger:
     wrap   all three phalanges on the surface (an oblique power grip round a handle)
     hook   the middle and last on it (an index hooking a baitcaster trigger)
     pad    the fingertip's palmar pad on the surface (pinching a flat crank knob or bail wire)
     curl   nothing to hold: a relaxed tendon-coupled curl that stays clear of everything
     point  laid out lightly along the surface (an index along a blank)
   Thumb: { line: [p, q] } along a line (the top ridge of a handle), { point } a pad feathering a
   spool, { oppose: point } the pad pressed opposite the fingers (a crank knob pinch). */

import * as THREE from 'three';

const PH = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'];

/* Physiological metacarpal arch (Kapandji): as the ulnar fingers flex into a grip, the 4th (ring)
   and 5th (pinky) carpometacarpal joints flex palmarward by ~8°–14° and oppose slightly toward
   the central 3rd-metacarpal pillar, cupping the palm rather than leaving it a flat slab.
   Shared identically with arms_slimshi.js so FK and skinCheck match to 0.00 mm. */
export function metaArch(fingerIdx, mcpFlex, pipFlex) {
  const g = Math.min(1, Math.max(0, (mcpFlex + 0.5 * pipFlex) / 1.85));
  if (fingerIdx === 0) return [-0.015 * g, 0];
  if (fingerIdx === 1) return [0, 0];
  if (fingerIdx === 2) return [0.165 * g, 0.045 * g];   // ~9.5° palmar arch + ~2.6° opposition
  return [0.235 * g, 0.075 * g];                        // ~13.5° palmar arch + ~4.3° opposition
}

/* turned profiles are slow to evaluate (every part of the rod is searched): a table, 0.25 mm */
function tabulate(s) {
  if (s.t !== 'rod' || s.tab) return s;
  const n = Math.max(2, Math.ceil((s.s1 - s.s0) / 0.00025));
  const tab = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) tab[i] = s.R(s.s0 + (s.s1 - s.s0) * i / n);
  const k = n / (s.s1 - s.s0), s0 = s.s0;
  const R = (v) => { const f = Math.min(n, Math.max(0, (v - s0) * k)), i = Math.min(n - 1, f | 0); return tab[i] + (tab[i + 1] - tab[i]) * (f - i); };
  return { ...s, R, tab: true };
}

/* fast signed distances (no allocation) for the shapes in contact_slimshi.js */
function sd(px, py, pz, s) {
  switch (s.t) {
    case 'cap': {
      const bx = s.b.x - s.a.x, by = s.b.y - s.a.y, bz = s.b.z - s.a.z;
      const ax = px - s.a.x, ay = py - s.a.y, az = pz - s.a.z;
      let h = (ax * bx + ay * by + az * bz) / Math.max(1e-12, bx * bx + by * by + bz * bz);
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      return Math.hypot(ax - bx * h, ay - by * h, az - bz * h) - s.r;
    }
    case 'cyl': {
      let bx = s.b.x - s.a.x, by = s.b.y - s.a.y, bz = s.b.z - s.a.z;
      const L = Math.hypot(bx, by, bz) || 1e-9; bx /= L; by /= L; bz /= L;
      const ax = px - s.a.x, ay = py - s.a.y, az = pz - s.a.z;
      const y = ax * bx + ay * by + az * bz;
      const x = Math.hypot(ax - bx * y, ay - by * y, az - bz * y);
      const dx = x - s.r, dy = Math.abs(y - L / 2) - L / 2;
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    }
    case 'box': {
      const dx = px - s.c.x, dy = py - s.c.y, dz = pz - s.c.z;
      const rr = s.rr || 0;
      const qx = Math.abs(dx * s.x.x + dy * s.x.y + dz * s.x.z) - s.h[0] + rr;
      const qy = Math.abs(dx * s.y.x + dy * s.y.y + dz * s.y.z) - s.h[1] + rr;
      const qz = Math.abs(dx * s.z.x + dy * s.z.y + dz * s.z.z) - s.h[2] + rr;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr;
    }
    case 'sph': return Math.hypot(px - s.c.x, py - s.c.y, pz - s.c.z) - s.r;
    case 'rod': {
      const ax = px - s.p.x, ay = py - s.p.y, az = pz - s.p.z;
      const y = ax * s.d.x + ay * s.d.y + az * s.d.z;
      const yc = y < s.s0 ? s.s0 : y > s.s1 ? s.s1 : y;
      const x = Math.hypot(ax - s.d.x * y, ay - s.d.y * y, az - s.d.z * y);
      const dx = x - s.R(yc), dy = Math.max(s.s0 - y, y - s.s1);
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    }
  }
  return 1e9;
}
function sdList(px, py, pz, list) {
  let d = 1e9;
  for (let i = 0; i < list.length; i++) { const v = sd(px, py, pz, list[i]); if (v < d) d = v; }
  return d;
}
/* closest distance between segments p0-p1 and q0-q1 (plain numbers) */
function segSeg(p0, p1, q0, q1) {
  const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z, vx = q1.x - q0.x, vy = q1.y - q0.y, vz = q1.z - q0.z;
  const wx = p0.x - q0.x, wy = p0.y - q0.y, wz = p0.z - q0.z;
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b;
  let s = D > 1e-12 ? (b * e - c * d) / D : 0;
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  let t = c > 1e-12 ? (b * s + e) / c : 0;
  if (t < 0) { t = 0; s = a > 1e-12 ? Math.min(1, Math.max(0, -d / a)) : 0; }
  else if (t > 1) { t = 1; s = a > 1e-12 ? Math.min(1, Math.max(0, (b - d) / a)) : 0; }
  return Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t);
}

/* ctx: { skinned, bones, rest, relRest, chains, axes, handToHolder, side, fingers } */
export const PROF = [];
export function createFitter(ctx) {
  const { skinned, bones, rest, relRest, chains, axes, handToHolder, side, fingers: FINGERS } = ctx;
  const bl = skinned.skeleton.bones;
  const nB = bl.length;
  const boneIdx = Object.fromEntries(bl.map((b, i) => [b.name, i]));
  const base = bl.map((b) => new THREE.Matrix4().copy(handToHolder).multiply(rest[b.name] || b.matrix));
  const M = base.map((m) => m.clone());

  /* ---- skin samples ---- */
  const geo = skinned.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const binv = skinned.skeleton.boneInverses, bindM = skinned.bindMatrix;
  const owner = new Int16Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    let k = 0, best = -1;
    for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > best) { best = w; k = si.getComponent(i, c); } }
    owner[i] = k;
  }
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  function pack(list, max) {
    const pick = list.length <= max ? list : list.filter((_, j) => j % Math.ceil(list.length / max) === 0);
    const out = new Float32Array(pick.length * 20);
    pick.forEach((i, j) => {
      v.fromBufferAttribute(pos, i).applyMatrix4(bindM);
      for (let c = 0; c < 4; c++) {
        const b = si.getComponent(i, c), w = sw.getComponent(i, c);
        q.copy(v).applyMatrix4(binv[b]);
        out.set([b, w, q.x, q.y, q.z], j * 20 + c * 5);
      }
    });
    return out;
  }
  const byBone = Array.from({ length: nB }, () => []);
  for (let i = 0; i < pos.count; i++) byBone[owner[i]].push(i);
  /* Drop interdigital webbing vertices on proximal phalanges so thin handles are not pushed off by web skin */
  {
    const bwv = bl.map((b, i) => new THREE.Vector3().setFromMatrixPosition(binv[i].clone().invert()));
    const nextOf = {};
    for (const c of chains) for (let i = 0; i + 1 < c.length; i++) nextOf[c[i]] = c[i + 1];
    const u = new THREE.Vector3(), w = new THREE.Vector3();
    for (const f of FINGERS) {
      const n = f + '-phalanx-proximal', a = boneIdx[n], b = boneIdx[nextOf[n]];
      if (a == null || b == null) continue;
      byBone[a] = byBone[a].filter((i) => {
        v.fromBufferAttribute(pos, i).applyMatrix4(bindM);
        u.subVectors(bwv[b], bwv[a]); w.subVectors(v, bwv[a]);
        const t = Math.max(0, Math.min(1, w.dot(u) / Math.max(1e-12, u.lengthSq())));
        return w.addScaledVector(u, -t).length() < 0.0125;
      });
    }
  }
  const S = {};
  const add = (key, names, nC, nF) => {
    const ids = names.flatMap((n) => (boneIdx[n] != null ? byBone[boneIdx[n]] : []));
    S[key] = { coarse: pack(ids, nC), fine: pack(ids, nF), n: ids.length };
  };
  FINGERS.forEach((f) => {
    add(f + '/0', [f + '-phalanx-proximal'], 16, 44);
    add(f + '/1', [f + '-phalanx-intermediate'], 12, 32);
    add(f + '/2', [f + '-phalanx-distal', f + '-tip'], 14, 40);
  });
  add('thumb/m', ['thumb-metacarpal'], 18, 48);
  add('thumb/0', ['thumb-phalanx-proximal'], 14, 36);
  add('thumb/1', ['thumb-phalanx-distal', 'thumb-tip'], 14, 40);
  add('palm', ['wrist', ...FINGERS.map((f) => f + '-metacarpal')], 36, 120);

  const medR = {};
  {
    const bw = bl.map((b, i) => new THREE.Vector3().setFromMatrixPosition(binv[i].clone().invert()));
    const nextOf = {};
    for (const c of chains) for (let i = 0; i + 1 < c.length; i++) nextOf[c[i]] = c[i + 1];
    const u = new THREE.Vector3(), w = new THREE.Vector3();
    for (const [n, nx] of Object.entries(nextOf)) {
      const a = boneIdx[n], b = boneIdx[nx];
      if (a == null || b == null) continue;
      const ds = [];
      for (const i of byBone[a]) {
        v.fromBufferAttribute(pos, i).applyMatrix4(bindM);
        u.subVectors(bw[b], bw[a]); w.subVectors(v, bw[a]);
        const t = Math.max(0, Math.min(1, w.dot(u) / Math.max(1e-12, u.lengthSq())));
        ds.push(w.addScaledVector(u, -t).length());
      }
      ds.sort((x, y) => x - y);
      medR[n] = ds.length ? ds[Math.floor(ds.length * 0.5)] : 0.008;
    }
  }

  /* ---- forward kinematics into M (including Metacarpal Arch) ---- */
  const QF = new THREE.Quaternion(), QS = new THREE.Quaternion(), RM = new THREE.Matrix4(), FM = new THREE.Matrix4();
  function rot(name, flex, spread, spreadAxis) {
    const A = axes[name];
    if (!A) return RM.identity();
    QF.setFromAxisAngle(A.flex, flex);
    if (spread) {
      QS.setFromAxisAngle(spreadAxis === 'palmar' ? A.spread : A.flex, spread * side * (spreadAxis === 'palmar' ? -1 : 1));
      QS.multiply(QF);
      return RM.makeRotationFromQuaternion(QS);
    }
    return RM.makeRotationFromQuaternion(QF);
  }
  /* a finger chain: [meta, prox, inter, dist, tip]; ang = [a0, a1, a2, spread] */
  function fkFinger(c, ang, fi = 1) {
    const arch = metaArch(fi, ang[0], ang[1]);
    FM.copy(handToHolder).multiply(rest[c[0]]);
    if (arch[0] || arch[1]) FM.multiply(rot(c[0], arch[0], arch[1], 'palmar'));
    M[boneIdx[c[0]]].copy(FM);
    FM.multiply(relRest[c[1]]).multiply(rot(c[1], ang[0], ang[3], 'palmar')); M[boneIdx[c[1]]].copy(FM);
    FM.multiply(relRest[c[2]]).multiply(rot(c[2], ang[1], 0)); M[boneIdx[c[2]]].copy(FM);
    FM.multiply(relRest[c[3]]).multiply(rot(c[3], ang[2], 0)); M[boneIdx[c[3]]].copy(FM);
    if (c[4]) { FM.multiply(relRest[c[4]]); M[boneIdx[c[4]]].copy(FM); }
  }
  /* the thumb: [meta, prox, dist, tip]; ang = [tm, ts, t1, t2] */
  function fkThumb(c, ang) {
    FM.copy(handToHolder).multiply(rest[c[0]]).multiply(rot(c[0], ang[0], ang[1], 'palmar')); M[boneIdx[c[0]]].copy(FM);
    FM.multiply(relRest[c[1]]).multiply(rot(c[1], ang[2], 0)); M[boneIdx[c[1]]].copy(FM);
    FM.multiply(relRest[c[2]]).multiply(rot(c[2], ang[3], 0)); M[boneIdx[c[2]]].copy(FM);
    if (c[3]) { FM.multiply(relRest[c[3]]); M[boneIdx[c[3]]].copy(FM); }
  }
  const jp = (n, out) => out.setFromMatrixPosition(M[boneIdx[n]]);

  /* ---- scoring a sample set ---- */
  const OFF = new THREE.Vector3();
  function scan(packArr, list, res) {
    let mn = 1e9, pen2 = 0, n = 0;
    for (let j = 0; j < packArr.length; j += 20) {
      let x = 0, y = 0, z = 0;
      for (let c = 0; c < 20; c += 5) {
        const w = packArr[j + c + 1];
        if (w <= 0) continue;
        const e = M[packArr[j + c]].elements, qx = packArr[j + c + 2], qy = packArr[j + c + 3], qz = packArr[j + c + 4];
        x += w * (e[0] * qx + e[4] * qy + e[8] * qz + e[12]);
        y += w * (e[1] * qx + e[5] * qy + e[9] * qz + e[13]);
        z += w * (e[2] * qx + e[6] * qy + e[10] * qz + e[14]);
      }
      const d = sdList(x + OFF.x, y + OFF.y, z + OFF.z, list);
      if (d < mn) mn = d;
      if (d < 0.00015) { const p = (0.00015 - d) * 1000; pen2 += p * p; }
      n++;
    }
    res.min = mn;
    res.pen2 = n ? pen2 * 20 / n : 0;
    return mn;
  }
  const R1 = { min: 0, pen2: 0 }, R2 = { min: 0, pen2: 0 };
  const VOL = 26;

  /* Strict anti-penetration wall: skin may compress ~0.15 mm on EVA/cork, never sink into blank */
  const PEN = 260, CLR = 0.5;
  const penC = (d) => (d < 0.00015 ? PEN * ((0.00015 - d) * 1000) ** 2 + (d < -0.0016 ? 7000 * ((-0.0016 - d) * 1000) ** 2 : 0) : 0);
  const gapC = (d, w) => (d > 0.00035 ? w * Math.min(((d - 0.00035) * 1000) ** 2, 225) : 0);
  const clrC = (d) => (d < CLR / 1000 ? 22 * ((CLR / 1000 - d) * 1000) ** 2 : 0);

  const WANT = { wrap: [0.95, 1.85, 1.35], hook: [0.18, 1.15, 1.35], pad: [0, 0.12, 1.75], curl: [0, 0, 0], point: [0.85, 0.65, 0.45] };
  // Anatomical priors strictly satisfying θ_DIP ≈ 0.68 θ_PIP
  const NAT = {
    curl: [0.78, 1.10, 0.75],
    point: [0.12, 0.16, 0.11],
    wrap: [1.00, 1.25, 0.85],
    hook: [0.62, 1.28, 0.87],
    pad: [0.62, 0.85, 0.58]
  };
  const TV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const PAD_P = new THREE.Vector3();

  /* one finger's cost for angles ang; prev: the finger before it (its joint points), or null */
  function fingerCost(i, ang, role, hold, clear, prev, fine, prior) {
    const f = FINGERS[i], c = chains[i];
    fkFinger(c, ang, i);
    const want = WANT[role] || WANT.wrap;
    let cost = 0;
    for (let k = 0; k < 3; k++) {
      const P = S[f + '/' + k][fine ? 'fine' : 'coarse'];
      const d = hold.length ? scan(P, hold, R1) : 1;
      cost += penC(d) + gapC(d, want[k]) + (hold.length ? VOL * R1.pen2 : 0);
      if (clear.length) { const dc = scan(P, clear, R2); cost += clrC(dc) + penC(dc + 0.0002) * 2 + VOL * 2 * R2.pen2; }
    }
    jp(c[1], TV[0]); jp(c[2], TV[1]); jp(c[3], TV[2]); jp(c[4] || c[3], TV[3]);
    // For 'pad' role (pinching a flat crank knob or bail wire), pull the distal pad midpoint onto the target surface
    if (role === 'pad' && hold.length) {
      PAD_P.lerpVectors(TV[2], TV[3], 0.55);
      const dp = sdList(PAD_P.x + OFF.x, PAD_P.y + OFF.y, PAD_P.z + OFF.z, hold) - (medR[c[3]] || 0.0068);
      if (dp > 0.0005) cost += 1.6 * Math.min((dp * 1000) ** 2, 300);
    }
    if (prev) {
      for (let k = 0; k < 3; k++) for (let m = 0; m < 3; m++) {
        const r = (medR[c[k + 1]] || 0.008) + (prev.r[m] || 0.008);
        const o = r * 0.94 - segSeg(TV[k], TV[k + 1], prev.p[m], prev.p[m + 1]);
        if (o > 0) cost += 42 * (o * 1000) ** 2;
      }
    }
    // Physiological flexor-digitorum-profundus + Landsmeer retinacular coupling: θ_DIP ≈ 0.68 θ_PIP
    const pr = prior || NAT[role] || NAT.wrap;
    const dipErr = ang[2] - 0.68 * ang[1];
    cost += 24 * dipErr * dipErr * (role === 'point' ? 0.35 : 1);
    // Prevent fingertip hyperextension or straight stabbing into grips when PIP is flexed
    if (ang[1] > 0.35 && ang[2] < 0.42 * ang[1]) cost += 80 * (0.42 * ang[1] - ang[2]) ** 2;
    cost += (role === 'curl' || role === 'point' ? 6.5 : 0.20) * ((ang[0] - pr[0]) ** 2 + (ang[1] - pr[1]) ** 2 + (ang[2] - pr[2]) ** 2);
    return cost;
  }

  const LIM = [[-0.28, 1.62], [0.02, 1.90], [0.0, 1.32]];
  function clampAng(a, sp0) {
    a[0] = Math.min(LIM[0][1], Math.max(LIM[0][0], a[0]));
    a[1] = Math.min(LIM[1][1], Math.max(LIM[1][0], a[1]));
    // Physiological tendon band around 0.68 * θ_PIP (±0.24 rad compliance for pad conformance)
    const dipMid = 0.68 * a[1];
    const dipLo = Math.max(LIM[2][0], dipMid - 0.24);
    const dipHi = Math.min(LIM[2][1], dipMid + 0.24);
    a[2] = Math.min(dipHi, Math.max(dipLo, a[2]));
    a[3] = Math.min(sp0 + 0.22, Math.max(sp0 - 0.22, a[3]));
    return a;
  }

  function refine(costFn, x, steps, iters, clampFn) {
    if (clampFn) clampFn(x);
    let best = costFn(x);
    const st = steps.slice();
    for (let it = 0; it < iters; it++) {
      let moved = false;
      for (let j = 0; j < x.length; j++) {
        if (!st[j]) continue;
        for (const sg of [-1, 1]) {
          const tr = x.slice(); tr[j] += sg * st[j];
          if (clampFn) clampFn(tr);
          const c = costFn(tr);
          if (c < best) { best = c; x = tr; moved = true; break; }
        }
      }
      if (!moved) for (let j = 0; j < st.length; j++) st[j] *= 0.5;
    }
    return { x, cost: best };
  }

  function fitFinger(i, role, hold, clear, prev, sp0, warm, fine, quick = false) {
    // Cascade relaxation for curled fingers (ring & pinky curl slightly tighter than middle/index)
    const curlPrior = role === 'curl' ? [0.72 + i * 0.08, 1.04 + i * 0.07, (1.04 + i * 0.07) * 0.68] : null;
    const cf = (a) => fingerCost(i, a, role, hold, clear, prev, fine, curlPrior);
    let x;
    if (!warm) {
      let best = 1e18;
      x = [0.55, 0.85, 0.58, sp0];
      if (role === 'curl' || role === 'point') x = [...(curlPrior || NAT[role]), sp0];
      else {
        for (let a = 0; a <= 8; a++) for (let b = 0; b <= 6; b++) for (const k of [0.60, 0.68, 0.76]) {
          const pip = 0.05 + b * 0.29;
          const t = [-0.20 + a * 0.22, pip, pip * k, sp0];
          const c = cf(t);
          if (c < best) { best = c; x = t; }
        }
      }
    } else x = warm.slice();
    return refine(cf, x, warm ? [0.05, 0.06, 0.05, 0.04] : [0.08, 0.09, 0.07, 0.06], quick ? 2 : warm ? 7 : 14, (a) => clampAng(a, sp0));
  }

  const TP = new THREE.Vector3(), TQ = new THREE.Vector3(), TT = new THREE.Vector3();
  function thumbCost(ang, tgt, hold, clear, idx, fine, dbg = null) {
    const c = chains[4];
    fkThumb(c, ang);
    let cost = 0;
    const press = tgt && (tgt.point || tgt.oppose) ? (tgt.clearT || clear) : clear;
    const all = press.length ? hold.concat(press) : hold;
    clear = press;
    for (const k of ['m', '0', '1']) {
      const P = S['thumb/' + k][fine ? 'fine' : 'coarse'];
      if (!all.length) break;
      const d = scan(P, all, R1);
      cost += penC(d) * (k === 'm' ? 1.5 : 1) + VOL * R1.pen2;
      if (dbg) dbg['pen' + k] = [+(d * 1000).toFixed(1), +(penC(d) * (k === 'm' ? 1.5 : 1) + VOL * R1.pen2).toFixed(1)];
      if (k === '1' && tgt && tgt.press) {
        const on = tgt.on && tgt.on.length ? tgt.on : hold;
        if (on.length) cost += gapC(scan(P, on, R2), 1.35);
      }
      if (k === '0' && tgt && tgt.line && hold.length) cost += gapC(scan(P, hold, R2), 0.32);
    }
    jp(c[2], TP); jp(c[3] || c[2], TT);
    TQ.lerpVectors(TP, TT, 0.55);
    if (tgt && tgt.line) {
      const [p, qq] = tgt.line;
      const dl = (pt) => {
        const ux = qq.x - p.x, uy = qq.y - p.y, uz = qq.z - p.z;
        let t = ((pt.x + OFF.x - p.x) * ux + (pt.y + OFF.y - p.y) * uy + (pt.z + OFF.z - p.z) * uz) / Math.max(1e-12, ux * ux + uy * uy + uz * uz);
        t = Math.min(1, Math.max(0, t));
        return Math.hypot(pt.x + OFF.x - p.x - ux * t, pt.y + OFF.y - p.y - uy * t, pt.z + OFF.z - p.z - uz * t);
      };
      cost += 1.25 * ((dl(TQ) * 1000) ** 2 * 0.32 + (dl(TP) * 1000) ** 2 * 0.08);
      if (dbg) { dbg.tgt = [+(dl(TQ) * 1000).toFixed(1), +(dl(TP) * 1000).toFixed(1)]; dbg.c0 = +cost.toFixed(1); }
    } else if (tgt && (tgt.point || tgt.oppose)) {
      const pt = tgt.point || tgt.oppose;
      cost += (tgt.oppose ? 1.45 : 0.42) * ((TQ.x + OFF.x - pt.x) ** 2 + (TQ.y + OFF.y - pt.y) ** 2 + (TQ.z + OFF.z - pt.z) ** 2) * 1e6;
    }
    if (idx) {
      jp(c[0], TV[0]); jp(c[1], TV[1]); jp(c[2], TV[2]); jp(c[3] || c[2], TV[3]);
      const tr = [medR[c[0]] || 0.014, medR[c[1]] || 0.01, medR[c[2]] || 0.009];
      for (let k = 1; k < 3; k++) for (let m = 0; m < 3; m++) {
        const o = (tr[k] + idx.r[m]) * 0.94 - segSeg(TV[k], TV[k + 1], idx.p[m], idx.p[m + 1]);
        if (o > 0) { cost += 42 * (o * 1000) ** 2; if (dbg) dbg['idx' + k + m] = +(o * 1000).toFixed(1); }
      }
    }
    if (dbg) dbg.c1 = +cost.toFixed(1);
    // Natural thumb IP flexion coupling (avoid reverse-snapped thumb IP joint)
    cost += 0.35 * ((ang[2] - 0.32) ** 2 + (ang[3] - 0.38) ** 2) + 6 * Math.max(0, -ang[3] - 0.08) ** 2;
    return cost;
  }

  const TLIM = [[-0.48, 1.28], [-0.68, 0.88], [-0.24, 1.15], [-0.15, 1.28]];
  const clampT = (a) => { for (let k = 0; k < 4; k++) a[k] = Math.min(TLIM[k][1], Math.max(TLIM[k][0], a[k])); return a; };
  function fitThumb(tgt, hold, clear, idx, warm, fine, quick = false) {
    const cf = (a) => thumbCost(a, tgt, hold, clear, idx, fine);
    let x = warm ? warm.slice() : null;
    if (!x) {
      let best = 1e18;
      for (let m = 0; m <= 5; m++) for (let s = 0; s <= 5; s++) for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) {
        const t = [-0.42 + m * 0.29, -0.62 + s * 0.28, -0.20 + a * 0.42, -0.12 + b * 0.42];
        const c = cf(t);
        if (c < best) { best = c; x = t; }
      }
    }
    return refine(cf, x, warm ? [0.04, 0.04, 0.05, 0.05] : [0.08, 0.08, 0.08, 0.08], quick ? 2 : warm ? 7 : 14, clampT);
  }

  function palmCost(hold, clear, want, fine) {
    const P = S.palm[fine ? 'fine' : 'coarse'];
    let cost = 0;
    if (hold.length) { const d = scan(P, hold, R1); cost += penC(d) * 1.6 + gapC(d, want) + VOL * 2 * R1.pen2; }
    if (clear.length) { const d = scan(P, clear, R1); cost += penC(d) * 2 + clrC(d) + VOL * 2 * R1.pen2; }
    return cost;
  }

  function hand(shift, o, warm, fine, quick = false) {
    OFF.copy(shift);
    const out = { f: [], t: null, cost: 0, parts: [], roles: [] };
    let prev = null, idx = null;
    out.cost += palmCost(o.hold, o.clear, o.palmWant, fine);
    for (let i = 0; i < 4; i++) {
      let role = (warm && warm.roles ? warm.roles[i] : null) || o.roles[i] || 'wrap';
      let r = fitFinger(i, role, o.hold, o.clear, prev, o.sp[i], warm ? warm.f[i] : null, fine, quick && !!warm);
      if (o.mayCurl && (role === 'wrap' || role === 'hook') && o.hold.length) {
        fkFinger(chains[i], r.x, i);
        const d = scan(S[FINGERS[i] + '/2'][fine ? 'fine' : 'coarse'], o.hold, R1);
        if (d > 0.012) { role = 'curl'; r = fitFinger(i, role, o.hold, o.clear, prev, o.sp[i], null, fine, false); }
      }
      out.roles.push(role);
      out.f.push(r.x); out.parts.push(r.cost); out.cost += r.cost * (o.fw ? o.fw[i] : 1);
      fkFinger(chains[i], r.x, i);
      const c = chains[i];
      prev = { p: [jp(c[1], new THREE.Vector3()), jp(c[2], new THREE.Vector3()), jp(c[3], new THREE.Vector3()), jp(c[4] || c[3], new THREE.Vector3())], r: [medR[c[1]] || 0.009, medR[c[2]] || 0.0075, medR[c[3]] || 0.007] };
      if (i === 0) idx = prev;
    }
    const t = fitThumb(o.thumb, o.hold, o.clear, idx, warm ? warm.t : null, fine, quick && !!warm);
    out.t = t.x; out.parts.push(t.cost); out.cost += t.cost;
    return out;
  }

  const REACH_C = new THREE.Vector3(0, -0.01, 0.03);
  const far = (q0) => sd(REACH_C.x, REACH_C.y, REACH_C.z, q0) > 0.16;
  function fit(o) {
    o.hold = o.hold.filter((q0) => !far(q0)).map(tabulate);
    o.clear = o.clear.filter((q0) => !far(q0)).map(tabulate);
    const dirs = o.search || [];
    let shift = (o.shift0 || new THREE.Vector3()).clone();
    const T0 = performance.now();
    let best = o.warm ? { f: o.warm.f.map((x) => x.slice()), t: o.warm.t.slice() } : hand(shift, o, null, false);
    const T1 = performance.now();
    let nEval = 0;
    const fixedCostOf = (sh) => {
      OFF.copy(sh);
      let c = palmCost(o.hold, o.clear, o.palmWant, false);
      let prev = null, idx = null;
      for (let i = 0; i < 4; i++) {
        c += fingerCost(i, best.f[i], o.roles[i] || 'wrap', o.hold, o.clear, prev, false) * (o.fw ? o.fw[i] : 1);
        const cc = chains[i];
        prev = { p: [jp(cc[1], new THREE.Vector3()), jp(cc[2], new THREE.Vector3()), jp(cc[3], new THREE.Vector3()), jp(cc[4] || cc[3], new THREE.Vector3())], r: [medR[cc[1]] || 0.009, medR[cc[2]] || 0.0075, medR[cc[3]] || 0.007] };
        if (i === 0) idx = prev;
      }
      c += thumbCost(best.t, o.thumb, o.hold, o.clear, idx, false);
      nEval++;
      return c;
    };
    if (!o.warm && dirs.length && o.palmWant > 0) {
      let bC = fixedCostOf(shift), bS = shift.clone();
      for (const d of dirs) for (const k of [-0.009, 0.009]) {
        const s2 = shift.clone().addScaledVector(d, k);
        const c = fixedCostOf(s2);
        if (c < bC) { bC = c; bS = s2; }
      }
      shift = bS;
    }
    const rounds = dirs.length ? (o.warm ? 1 : 3) : 0;
    for (let rd = 0; rd < rounds; rd++) {
      let step = rd === 0 ? (o.step || 0.004) : 0.0015;
      const lim = o.range || 0.02;
      let cBest = fixedCostOf(shift);
      for (let it = 0; it < 24 && step > 0.0005; it++) {
        let moved = false;
        for (const d of dirs) for (const sg of [-1, 1]) {
          const s2 = shift.clone().addScaledVector(d, sg * step);
          if (o.shift0 && s2.distanceTo(o.shift0) > lim) continue;
          const c = fixedCostOf(s2);
          if (c < cBest) { cBest = c; shift = s2; moved = true; }
        }
        if (!moved) step *= 0.5;
      }
      best = hand(shift, o, best, false, rd < rounds - 1);
    }
    const T2 = performance.now();
    const fin = hand(shift, o, best, true);
    fin.shift = shift;
    fin.prof = [+(T1 - T0).toFixed(0), +(T2 - T1).toFixed(0), nEval, +(performance.now() - T2).toFixed(0), o.hold.length, o.clear.length];
    PROF.push(fin.prof); if (PROF.length > 200) PROF.shift();
    return fin;
  }

  function idxCaps(a) {
    const c = chains[0]; fkFinger(c, a, 0);
    return { p: [jp(c[1], new THREE.Vector3()), jp(c[2], new THREE.Vector3()), jp(c[3], new THREE.Vector3()), jp(c[4] || c[3], new THREE.Vector3())], r: [medR[c[1]] || 0.009, medR[c[2]] || 0.0075, medR[c[3]] || 0.007] };
  }
  return { fit, medR, S, fkFinger, fkThumb, M, base, scan, OFF, boneIdx, thumbCost, fingerCost, chains, idxCaps, metaArch };
}
