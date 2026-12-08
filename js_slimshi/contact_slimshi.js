/* Contact shapes & World Anti-Clipping Constraints:
   1. Signed Distance Functions (SDF) for grips, reel seats, hoods, blanks & reel bodies, driving
      anatomical finger fit (arms_slimshi.js) and sleeve clearance (body_slimshi.js).
   2. Full-scene anti-clipping solvers (Zero-GC in hot loops):
      - enforceCameraSafeShell: keeps retracted lures, swung fish, and landing net / gaff / harpoon
        outside the camera's spherical safety shell (r >= 0.36m) so nothing clips the near plane.
      - obstacleRodLift: detects yacht cabin/windscreen/leaning-post/outboards and shore walls,
        pavilion pillars, bridges & cliffs along the rod blank ray, returning a smooth upward pitch
        lift so a 2–5m rod naturally rises clear of obstacles as the angler looks around.
      - resolveFishRestHeight: computes exact dry ground / timber platform / yacht non-skid deck
        elevation + fish half-thickness so landed fish never sink into the floor.

   Shapes:
     { t: 'cap', a, b, r }               capsule
     { t: 'cyl', a, b, r }               cylinder with flat ends
     { t: 'box', c, x, y, z, h, rr }     rounded box: centre, unit axes, half sizes [hx, hy, hz], edge radius
     { t: 'sph', c, r }                  sphere
     { t: 'rod', p, d, s0, s1, R }       a turned part along p + s d, outer radius R(s) for s0 <= s <= s1
   Every shape may carry a name `n` (what it is) for the reports. */

import * as THREE from 'three';
import { HULL } from './boat_slimshi.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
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

/* ---------- Full-Scene Anti-Clipping Solvers (Zero-GC) ---------- */

const CS = new THREE.Vector3();
const RD = new THREE.Vector3();
const RP = new THREE.Vector3();

/* 1. Camera Spherical Safety Shell (r >= 0.36m):
      Guarantees held tackle, retrieved lures, swung fish, and retracted landing gear
      never enter the near-clipping lens sphere or pass through the player's face. */
export function enforceCameraSafeShell(pos, eyePos, minRadius = 0.36, fallbackYaw = 0) {
  if (!pos || !eyePos) return false;
  const rSafe = Math.max(0.36, minRadius);
  CS.subVectors(pos, eyePos);
  const dist = CS.length();
  if (dist >= rSafe) return false;
  if (dist > 1e-5) {
    pos.copy(eyePos).addScaledVector(CS, rSafe / dist);
  } else {
    pos.set(
      eyePos.x - Math.sin(fallbackYaw) * rSafe,
      eyePos.y - 0.18,
      eyePos.z - Math.cos(fallbackYaw) * rSafe
    );
  }
  return true;
}

/* Analytical penetration check of a world point (px, py, pz) against yacht cabin/console/outboards
   and spot architectural structures, returning vertical clearance deficit (metres > 0 if inside). */
function pointObstacleDeficit(spot, px, py, pz, margin = 0.06) {
  if (!spot) return 0;
  let deficit = 0;

  // A. Offshore Sport-Fishing Yacht (9m center-console: console, windscreen, leaning post, outboards, gunwales)
  if (spot.boat && spot.boat.hull) {
    const hull = spot.boat.hull;
    const lx = px - hull.position.x;
    const ly = py - hull.position.y;
    const lz = pz - hull.position.z;
    const TOE = 0.47;

    // Center console + raked windscreen + grab rail (cz = 1.4, x in [-0.66, 0.66], z in [0.78, 2.02])
    if (Math.abs(lx) < 0.66 + margin && lz > 0.78 - margin && lz < 2.02 + margin) {
      const consoleTop = TOE + 1.20 + margin;
      if (ly < consoleTop) deficit = Math.max(deficit, consoleTop - ly);
    }
    // Padded leaning post & backrest (x in [-0.52, 0.52], z in [2.32, 3.00])
    if (Math.abs(lx) < 0.52 + margin && lz > 2.32 - margin && lz < 3.00 + margin) {
      const postTop = TOE + 1.12 + margin;
      if (ly < postTop) deficit = Math.max(deficit, postTop - ly);
    }
    // T-top stainless pillars (front x=±0.47 z=0.98; rear x=±0.62 z=2.02) up to canopy y=2.42
    if (ly < TOE + 2.02) {
      const dFront = Math.min(Math.hypot(lx - 0.47, lz - 0.98), Math.hypot(lx + 0.47, lz - 0.98));
      const dRear = Math.min(Math.hypot(lx - 0.62, lz - 2.02), Math.hypot(lx + 0.62, lz - 2.02));
      if (Math.min(dFront, dRear) < 0.09 + margin) {
        deficit = Math.max(deficit, (TOE + 1.98) - ly);
      }
    }
    // Transom bench & twin outboard engine cowls (z in [-6.28, -5.12], x in [-1.28, 1.28])
    if (lz < -5.12 + margin && lz > -6.32 - margin && Math.abs(lx) < 1.28 + margin) {
      const sternTop = (Math.abs(lx) < 0.76 ? 1.38 : 1.08) + margin;
      if (ly < sternTop) deficit = Math.max(deficit, sternTop - ly);
    }
    // Gunwale cap sheer along hull sides
    const uHull = HULL.uAt(lz);
    if (uHull >= 0 && uHull <= 0.99) {
      const bm = HULL.beamAt(uHull);
      const ax = Math.abs(lx);
      if (ax >= bm - 0.12 - margin * 0.5 && ax <= bm + 0.03 + margin) {
        const sheerTop = HULL.sheerAt(uHull) + margin;
        if (ly < sheerTop) deficit = Math.max(deficit, sheerTop - ly);
      }
    }
    // Cockpit deck floor
    if (lz > -5.45 && lz < 3.30 && Math.abs(lx) < 1.38 && ly < TOE + margin) {
      deficit = Math.max(deficit, TOE + margin - ly);
    }
    return deficit;
  }

  // B. Shore, Canal & Garden Spots: terrain banks, concrete walls, railings, pavilions & bridges
  if (typeof spot.heightFn === 'function') {
    const gy = spot.heightFn(px, pz) + margin;
    if (py < gy) deficit = Math.max(deficit, gy - py);
  }
  if (typeof spot.solidTopAt === 'function') {
    const sy = spot.solidTopAt(px, pz);
    if (Number.isFinite(sy) && sy > -50 && py < sy + margin) {
      deficit = Math.max(deficit, sy + margin - py);
    }
  }

  if (spot.id === 'ditch') {
    // Guardrail & kerb along right-side carriageway (x ≈ 6.2, top y ≈ 2.25) and upstream culvert headwall (z >= 9.9)
    const Wd = spot.channelHalfW || 3.6;
    if (px > Wd + 2.35 - margin && px < Wd + 2.85 + margin && py < 2.28 + margin) {
      deficit = Math.max(deficit, 2.28 + margin - py);
    }
    if (pz > 9.85 - margin && Math.abs(px) < Wd + 0.5 && py < 1.65 + margin) {
      deficit = Math.max(deficit, 1.65 + margin - py);
    }
  } else if (spot.id === 'villa') {
    // Lakeside pavilion pillars/roof (9, -38), west arch bridge (-23.5, -18), & courtyard garden walls
    const dPav = Math.hypot(px - 9, pz + 38);
    if (dPav < 3.8 + margin && py < 3.4) deficit = Math.max(deficit, 3.4 - py);
    if (Math.abs(px + 23.5) < 1.5 + margin && Math.abs(pz + 18) < 3.8 + margin && py < 2.2 + margin) {
      deficit = Math.max(deficit, 2.2 + margin - py);
    }
    // Stone lanterns near the timber deck: (-4, 0.5), (4, 0.5), (-6.5, -0.5), (7, -0.8)
    if (Math.hypot(px + 4, pz - 0.5) < 0.35 + margin || Math.hypot(px - 4, pz - 0.5) < 0.35 + margin) {
      if (py < 2.35) deficit = Math.max(deficit, 2.35 - py);
    }
  } else if (spot.id === 'reservoir') {
    // Angler's bankside umbrella at (-2.3, shoreZ + 2.6)
    const sz = spot.shoreZ || 0;
    if (Math.hypot(px + 2.3, pz - (sz + 2.6)) < 1.25 + margin && py < 2.35) {
      deficit = Math.max(deficit, 2.35 - py);
    }
  } else if (spot.id === 'surge') {
    // Chain-link perimeter fence behind angler at z = shoreZ + 5 (height 2.2m)
    const fz = (spot.shoreZ || 0) + 5.0;
    if (Math.abs(pz - fz) < 0.35 + margin && Math.abs(px) < 30) {
      const fy = (spot.heightFn ? spot.heightFn(px, fz) : 1.0) + 2.15 + margin;
      if (py < fy) deficit = Math.max(deficit, fy - py);
    }
  } else if (spot.id === 'neighbor') {
    // Picket fence at z = 4 (top y ≈ 1.42) & farmhouse at (0, -19)
    if (Math.abs(pz - 4.0) < 0.28 + margin && Math.abs(px) < 18 && py < 1.46 + margin) {
      deficit = Math.max(deficit, 1.46 + margin - py);
    }
    if (Math.abs(px) < 6.8 + margin && pz < -12.8 + margin && pz > -23.2 - margin && py < 3.8) {
      deficit = Math.max(deficit, 3.8 - py);
    }
  }

  return deficit;
}

/* 2. Obstacle Rod Lift:
      Checks whether the held rod blank along (yaw, pitch) from `base` (length `rodLen`)
      approaches any boat cabin/windscreen/railing or shore wall/pillar/bank, returning the
      smooth upward pitch offset (0 .. maxLift rad) needed to clear the obstacle cleanly. */
export function obstacleRodLift(game, base, yaw, pitch, rodLen, maxLift = 0.92) {
  const spot = game && game.spot;
  if (!spot || !base || !Number.isFinite(yaw + pitch + rodLen)) return 0;
  const L = clamp(rodLen || 2.1, 0.7, 6.5);

  const testClear = (pTest) => {
    const cp = Math.cos(pTest), sp = Math.sin(pTest);
    RD.set(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp);
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const s = L * (i / steps);
      RP.copy(base).addScaledVector(RD, s);
      if (pointObstacleDeficit(spot, RP.x, RP.y, RP.z, i === steps ? 0.08 : 0.05) > 0) return false;
    }
    return true;
  };

  if (testClear(pitch)) return 0;

  for (let k = 1; k <= 22; k++) {
    const lift = (k / 22) * maxLift;
    if (pitch + lift > 1.38) return Math.max(0, 1.38 - pitch);
    if (testClear(pitch + lift)) return lift;
  }
  return clamp(1.28 - pitch, 0, maxLift);
}

/* 3. Exact Dry Surface + Fish Half-Thickness Rest Elevation:
      Ensures a swung/landed fish rests flush on top of terrain, wooden platforms, concrete
      walkways, or yacht non-skid fiberglass decks without sinking half its body into the floor. */
export function resolveFishRestHeight(spot, water, surfacesBelowFn, x, z, eyeY, time, fishHalfThickness = 0.035) {
  const halfT = Math.max(0.018, Number.isFinite(fishHalfThickness) ? fishHalfThickness : 0.035);
  let topY = -1e9;

  if (spot) {
    if (typeof spot.heightFn === 'function') {
      const gy = spot.heightFn(x, z);
      if (Number.isFinite(gy)) topY = Math.max(topY, gy);
    }
    if (typeof spot.solidTopAt === 'function') {
      const sy = spot.solidTopAt(x, z);
      if (Number.isFinite(sy) && sy > -50 && sy < eyeY - 0.25) topY = Math.max(topY, sy);
    }
    if (spot.boat && spot.boat.hull) {
      const hull = spot.boat.hull;
      const lx = x - hull.position.x;
      const lz = z - hull.position.z;
      if (lz > -5.35 && lz < 3.15 && Math.abs(lx) < 1.30) {
        const deckY = hull.position.y + 0.474; // HULL.TOE + hatch pad
        topY = Math.max(topY, deckY);
      }
    }
  }

  if (typeof surfacesBelowFn === 'function') {
    const list = surfacesBelowFn(x, z, eyeY + 0.25, 5.5);
    if (list && list.length) {
      for (let i = 0; i < list.length; i++) {
        const y = list[i];
        if (y < eyeY - 0.30 && y > topY) topY = y;
      }
    }
  }

  const wy = water && water.heightAt ? water.heightAt(x, z, time || 0) : -1e9;
  return {
    surfaceY: topY,
    restY: topY + halfT + 0.008,
    isDry: topY > wy + 0.025 && topY < eyeY - 0.32 && topY > eyeY - 2.65
  };
}

/* 4. Zero-GC Landing Net Surface & Rim Obstacle Query:
      Evaluates both emergent structures (platforms, canal walls, pond curbs, boat gunwales/decks)
      and submerged bed height at (x, z) so `net.pose` and `net.update` keep the carbon handle,
      hoop, and draping rubber mesh bag cleanly clear of banks/lips without allocation. */
const _netObsOut = { topY: -1e9, bedY: -1e9, structY: -1e9, waterY: 0, isStructure: false };
export function sampleNetObstacle(spot, water, x, z, time = 0, out = _netObsOut) {
  const wy = water && typeof water.heightAt === 'function' ? water.heightAt(x, z, time || 0) : 0;
  let bedY = -1e9;
  let structY = -1e9;

  if (spot) {
    if (!spot.boat && typeof spot.heightFn === 'function') {
      const gy = spot.heightFn(x, z);
      if (Number.isFinite(gy)) bedY = gy;
    }
    if (typeof spot.solidTopAt === 'function') {
      const sy = spot.solidTopAt(x, z);
      if (Number.isFinite(sy) && sy > -50) structY = sy;
    }
    if (spot.boat && spot.boat.hull) {
      const hull = spot.boat.hull;
      const lx = x - hull.position.x;
      const lz = z - hull.position.z;
      const hy = hull.position.y;
      const u = HULL.uAt(lz);
      if (u >= 0 && u <= 0.99) {
        const bm = HULL.beamAt(u);
        const ax = Math.abs(lx);
        if (ax <= bm + 0.03) {
          const hullTop = ax >= bm - 0.12 ? (hy + HULL.sheerAt(u) + 0.012) : (hy + HULL.TOE + 0.008);
          if (hullTop > structY) structY = hullTop;
        }
      }
      if (lz < -5.12 && lz > -6.30 && Math.abs(lx) < 1.26) {
        const sternTop = hy + (Math.abs(lx) < 0.74 ? 1.32 : 0.96);
        if (sternTop > structY) structY = sternTop;
      }
    }
  }

  const topY = Math.max(bedY, structY);
  out.topY = topY;
  out.bedY = bedY;
  out.structY = structY;
  out.waterY = wy;
  out.isStructure = (structY > wy - 0.14) || (bedY > wy - 0.06);
  return out;
}

