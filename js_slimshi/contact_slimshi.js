/* Contact shapes: the surfaces a hand closes on and a sleeve keeps out of, as signed distance
   functions (negative inside). The rod gives its turned profile (grip, seat, hoods, blank), a reel
   its body as a few capsules, boxes and cylinders in its own frame. The same shapes drive the
   finger fit (arms_slimshi.js), the arm solver (body_slimshi.js) and the clipping checks in
   tools_slimshi, so what is measured is what is fitted.

   Shapes:
     { t: 'cap', a, b, r }               capsule
     { t: 'cyl', a, b, r }               cylinder with flat ends
     { t: 'box', c, x, y, z, h, rr }     rounded box: centre, unit axes, half sizes [hx, hy, hz], edge radius
     { t: 'sph', c, r }                  sphere
     { t: 'rod', p, d, s0, s1, R }       a turned part along p + s d, outer radius R(s) for s0 <= s <= s1
   Every shape may carry a name `n` (what it is) for the reports. */

import * as THREE from 'three';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
const GP = new THREE.Vector3();

export function sdShape(p, s) {
  switch (s.t) {
    case 'cap': {
      const ba = A.subVectors(s.b, s.a), pa = B.subVectors(p, s.a);
      const h = Math.min(1, Math.max(0, pa.dot(ba) / Math.max(1e-12, ba.lengthSq())));
      return pa.addScaledVector(ba, -h).length() - s.r;
    }
    case 'cyl': {
      const ba = A.subVectors(s.b, s.a), L = ba.length();
      ba.multiplyScalar(1 / Math.max(1e-9, L));
      const pa = B.subVectors(p, s.a);
      const y = pa.dot(ba);
      const x = pa.addScaledVector(ba, -y).length();
      const dx = x - s.r, dy = Math.abs(y - L / 2) - L / 2;
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    }
    case 'box': {
      const d = A.subVectors(p, s.c);
      const rr = s.rr || 0;
      const qx = Math.abs(d.dot(s.x)) - s.h[0] + rr, qy = Math.abs(d.dot(s.y)) - s.h[1] + rr, qz = Math.abs(d.dot(s.z)) - s.h[2] + rr;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr;
    }
    case 'sph': return p.distanceTo(s.c) - s.r;
    case 'rod': {
      const pa = A.subVectors(p, s.p);
      const y = pa.dot(s.d);
      const yc = Math.min(s.s1, Math.max(s.s0, y));
      const x = pa.addScaledVector(s.d, -y).length();
      const dx = x - s.R(yc), dy = Math.max(s.s0 - y, y - s.s1);
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    }
  }
  return 1e9;
}

/* the nearest shape: { d, s } */
export function sdScene(p, list) {
  let d = 1e9, best = null;
  for (const s of list) { const v = sdShape(p, s); if (v < d) { d = v; best = s; } }
  return { d, s: best };
}
export function sdMin(p, list) {
  let d = 1e9;
  for (const s of list) { const v = sdShape(p, s); if (v < d) d = v; }
  return d;
}

/* Outward unit gradient of the signed distance field at p, used for pad surface alignment
   and contact push-out without sinking fingertips into grips. */
export function sdGrad(p, list, out = new THREE.Vector3()) {
  if (!list || !list.length) return out.set(0, 1, 0);
  const e = 0.0005;
  const dx = sdMin(GP.set(p.x + e, p.y, p.z), list) - sdMin(GP.set(p.x - e, p.y, p.z), list);
  const dy = sdMin(GP.set(p.x, p.y + e, p.z), list) - sdMin(GP.set(p.x, p.y - e, p.z), list);
  const dz = sdMin(GP.set(p.x, p.y, p.z + e), list) - sdMin(GP.set(p.x, p.y, p.z - e), list);
  out.set(dx, dy, dz);
  const len = out.length();
  return len > 1e-9 ? out.multiplyScalar(1 / len) : out.set(0, 1, 0);
}

/* a copy of a shape moved by matrix m (rigid, no scale) */
export function moveShape(s, m) {
  const o = { ...s };
  const P = (v) => v.clone().applyMatrix4(m);
  const D = (v) => v.clone().transformDirection(m);
  if (s.t === 'cap' || s.t === 'cyl') { o.a = P(s.a); o.b = P(s.b); }
  else if (s.t === 'box') { o.c = P(s.c); o.x = D(s.x); o.y = D(s.y); o.z = D(s.z); }
  else if (s.t === 'sph') o.c = P(s.c);
  else if (s.t === 'rod') { o.p = P(s.p); o.d = D(s.d); }
  return o;
}
export function moveShapes(list, m) { return list.map((s) => moveShape(s, m)); }

/* signed distance between a capsule (a-b, radius r) and a scene: the segment is sampled */
export function sdSegment(a, b, r, list, n = 6) {
  let d = 1e9;
  for (let k = 0; k <= n; k++) { C.lerpVectors(a, b, k / n); const v = sdMin(C, list); if (v < d) d = v; }
  return d - r;
}

/* closest distance between two segments p0-p1 and q0-q1 */
const U = new THREE.Vector3(), W = new THREE.Vector3(), R0 = new THREE.Vector3();
export function segSeg(p0, p1, q0, q1) {
  const u = U.subVectors(p1, p0), v = W.subVectors(q1, q0), w = R0.subVectors(p0, q0);
  const a = u.dot(u), b = u.dot(v), c = v.dot(v), d = u.dot(w), e = v.dot(w);
  const D = a * c - b * b;
  let sN, sD = D, tN, tD = D;
  if (D < 1e-10) { sN = 0; sD = 1; tN = e; tD = c; }
  else {
    sN = b * e - c * d; tN = a * e - b * d;
    if (sN < 0) { sN = 0; tN = e; tD = c; } else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
  }
  if (tN < 0) { tN = 0; if (-d < 0) sN = 0; else if (-d > a) sN = sD; else { sN = -d; sD = a; } }
  else if (tN > tD) { tN = tD; if (-d + b < 0) sN = 0; else if (-d + b > a) sN = sD; else { sN = -d + b; sD = a; } }
  const sc = Math.abs(sN) < 1e-10 ? 0 : sN / sD, tc = Math.abs(tN) < 1e-10 ? 0 : tN / tD;
  const dx = w.x + sc * u.x - tc * v.x, dy = w.y + sc * u.y - tc * v.y, dz = w.z + sc * u.z - tc * v.z;
  return Math.hypot(dx, dy, dz);
}
