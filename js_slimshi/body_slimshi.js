/* The first-person angler's upper body: a torso under the camera, shoulders, two-bone arms
   with continuous jacket sleeves, and the skinned gloved hands placed by contact points.

   Every hold is described by where a hand must be and how it is turned:
     { at, thumb, palm, pose }
       at    — the contact point: the rod's axis inside a fist ('grip'), the knob between thumb
               and index ('pinch'), the line between them ('line'), the palm centre ('rest', 'open')
       thumb — the direction that runs out of the fist on the thumb side (for a grip: along the
               rod toward its tip); for a pinch: roughly where the thumb points
       palm  — the direction the palm faces
   The arm then reaches it from the shoulder by two-bone IK, with the elbow swivelled so it
   stays off the centreline and clear of the rod and reel.

   Handedness (a right-handed angler):
     spinning, inline (ice), fly — the right hand holds the rod at the reel seat, the left hand
                                   cranks; the handle is on the reel's left
     baitcaster                  — the left hand palms the reel, the right hand cranks
     conventional (jigging)      — the left hand holds the foregrip, the right hand cranks
     pole                        — the right hand holds the butt, the left helps when lifting */

import * as THREE from 'three';
import { clamp, lerp, tex } from './core_slimshi.js';
import { nearFade, clothMaterial, clothTube, knitMaterial } from './cloth_slimshi.js';
import { makeHand } from './arms_slimshi.js';
import { POSE as LOWER } from './lowerbody_slimshi.js';

const UP = new THREE.Vector3(0, 1, 0);
const tmp = Array.from({ length: 24 }, () => new THREE.Vector3());
const tq = new THREE.Quaternion(), tm = new THREE.Matrix4();

/* ---------- materials ----------
   The jacket is a waxed-cotton field jacket (olive, dull sheen); its cloth, the fold normals
   and the tube a sleeve is built from live in cloth_slimshi.js, shared with the trousers. */
const jacketMaterial = (color = 0x34402f) => clothMaterial({ color, sheenColor: 0x8e9a72, roughness: 0.8, sheen: 0.5, kind: 'jacket', thread: 0x6c6448, patch: 0x2a3326, patchRough: 0.72 });

/* ---------- a sleeve ----------
   One cloth tube from inside the shoulder through the elbow to the wrist; its last 5 cm run on
   the hand's own axis and flatten to the wrist's section, and the hem is gathered by elastic
   onto the glove's knit wrist (which belongs to the hand, see arms_slimshi.js). Folds: ridges
   on the inside of the bent elbow, the outside pulled taut, the slack stacked in soft rings
   above the hem (more of it the more the elbow bends), and the upper arm bagging a little. */
function sleeve(mat) {
  const tube = clothTube(mat, {
    r0: 0.058, r1: 0.05, r2: 0.0365, corner: 0.1,
    joint: 0.0085, jointLen: 0.034, jointSpan: 0.085,
    stack: 0.0036, stackLen: 0.019, stackSpan: 0.1, bag: 0.009, twist: 0.0022,
    hem: [1.06, 1.0], lip: 0.031, endBack: 0.047, endLeg: 0.05, flat: 0.15, seamJ: 7,
    patch: { at: 0.0, len: 0.07, wide: 0.05, round: 0.025 }
  });
  const HX = new THREE.Vector3();
  return {
    mesh: tube.mesh, tube,
    set(s, e, w, up, hdir, handX) {
      tube.handX = handX ? HX.copy(handX) : null;
      tube.set(s, e, w, up, hdir);
    }
  };
}

/* ---------- torso ---------- */
function torso(mat, liningMat) {
  // a jacketed chest: a lathe profile with sloping shoulders, squashed front to back
  const prof = [[0.108, -0.70], [0.126, -0.63], [0.143, -0.55], [0.156, -0.46], [0.164, -0.37],
    [0.169, -0.28], [0.171, -0.20], [0.169, -0.13], [0.163, -0.07], [0.152, -0.02], [0.136, 0.025],
    [0.116, 0.062], [0.097, 0.092], [0.083, 0.115], [0.074, 0.132]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 36);
  g.scale(1, 1, 0.64);
  // a chest is not a surface of revolution: the breastbone pushes forward, the back is flat,
  // and the collar bones make a shallow hollow below the neck
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i), x = p.getX(i);
    if (z < 0) {
      p.setZ(i, z * (1 + 0.18 * Math.max(0, 1 - Math.abs(y + 0.18) * 2.0)) - 0.004);
      if (y > 0.02 && y < 0.09 && Math.abs(x) < 0.05) p.setZ(i, p.getZ(i) + 0.006);   // the throat hollow
    }
  }
  // shoulders: a lathe is round, a torso is wide at the shoulder line and slopes to the neck
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const yoke = Math.exp(-Math.pow((y + 0.03) / 0.085, 2));
    p.setX(i, p.getX(i) * (1 + 0.24 * yoke));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  const grp = new THREE.Group(); grp.add(m);
  // a stand-up collar with a rolled top edge, open at the throat
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.079, 0.068, 28, 3, true, Math.PI + 0.42, Math.PI * 2 - 0.84), mat);
  const cu3 = collar.geometry.attributes.uv;
  for (let i = 0; i < cu3.count; i++) cu3.setX(i, cu3.getX(i) * 2);
  collar.scale.set(1, 1, 0.90); collar.position.set(0, 0.126, -0.006); grp.add(collar);
  const croll = new THREE.Mesh(new THREE.TorusGeometry(0.0615, 0.0055, 8, 28, Math.PI * 2 - 0.9), mat);
  croll.rotation.x = -Math.PI / 2; croll.rotation.z = Math.PI + 0.45;
  croll.position.set(0, 0.159, -0.006); croll.scale.set(1, 0.9, 1); grp.add(croll);
  // a hood, folded behind the collar: cloth rolled down the upper back, seen at the bottom of
  // the frame when the angler looks down
  {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 16, 0, Math.PI * 1.6, Math.PI * 0.18, Math.PI * 0.46), mat);
    hood.scale.set(1.18, 0.92, 0.95); hood.rotation.y = Math.PI; hood.position.set(0, 0.055, 0.052);
    hood.castShadow = true; grp.add(hood);
    const hoodRoll = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 8, 24, Math.PI * 1.15), mat);
    hoodRoll.rotation.x = Math.PI / 2; hoodRoll.rotation.z = Math.PI * 0.42;
    hoodRoll.position.set(0, 0.10, 0.048); hoodRoll.scale.set(1.15, 1, 0.9); grp.add(hoodRoll);
  }
  // the neck opening: a dark liner that, like the cloth, dissolves near the lens (the eye is
  // inside the head; the collar's inside is never something the angler sees)
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.062, 20), nearFade(new THREE.MeshStandardMaterial({ color: 0x1c201b, roughness: 0.9, side: THREE.DoubleSide }), null, 0.26, 0.4));
  hole.rotation.x = -Math.PI / 2; hole.position.set(0, 0.121, -0.008); hole.scale.set(1, 0.85, 1); grp.add(hole);
  // the zip placket and a storm flap
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.62, 0.006), nearFade(new THREE.MeshStandardMaterial({ color: 0x1a1f1a, roughness: 0.55, metalness: 0.3 }), null, 0.26, 0.4));
  zip.position.set(0, -0.20, -0.104); grp.add(zip);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.5, 0.008), mat);
  flap.position.set(0, -0.16, -0.104); grp.add(flap);
  // two chest pockets with flaps, set on the curve
  for (const sd of [-1, 1]) {
    const pk = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.088, 0.009), mat);
    pk.position.set(sd * 0.088, -0.20, -0.098); pk.rotation.y = sd * 0.42; grp.add(pk);
    const pf = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.026, 0.013), mat);
    pf.position.set(sd * 0.086, -0.152, -0.101); pf.rotation.y = sd * 0.42; grp.add(pf);
  }
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

/* ---------- two-bone IK ---------- */
const IK = Array.from({ length: 16 }, () => new THREE.Vector3());
/* distance between the segment a-b and the infinite line p + t d */
function segLine(a, b, p, d) {
  const u = IK[10].subVectors(b, a), v = IK[11].copy(d), w0 = IK[12].subVectors(a, p);
  const A = u.dot(u), B = u.dot(v), C = v.dot(v), D = u.dot(w0), E = v.dot(w0);
  const den = A * C - B * B;
  let sc = Math.abs(den) < 1e-9 ? 0 : clamp((B * E - C * D) / den, 0, 1);
  const tc = C > 1e-9 ? (E + sc * B) / C : 0;
  return IK[13].copy(a).addScaledVector(u, sc).distanceTo(IK[14].copy(p).addScaledVector(v, tc));
}
function segPoint(a, b, p) {
  const u = IK[10].subVectors(b, a), w = IK[12].subVectors(p, a);
  const t = clamp(w.dot(u) / Math.max(1e-9, u.dot(u)), 0, 1);
  return IK[13].copy(a).addScaledVector(u, t).distanceTo(p);
}

/* shoulder S, wrist target Wt (pulled in if out of reach), upper a, fore b.
   The elbow is free to swing round the shoulder-wrist axis: pick the swing that keeps it at
   least 0.22 m off the centreline, below the shoulder, and clear of the rod and reel. */
function reachElbow(S, Wt, a, b, body, side, avoid, out, fore = null) {
  const d = IK[0].subVectors(Wt, S);
  let L = d.length();
  if (!isFinite(L) || !isFinite(S.x + Wt.x)) { Wt.copy(S); d.set(0, -1, 0); L = 0; }
  if (L < 1e-4) { Wt.copy(S).add(IK[1].set(0, -1, 0)); d.subVectors(Wt, S); L = 1e-4; }
  const maxL = (a + b) * 0.995, minL = Math.abs(a - b) + 0.03;
  if (L > maxL) { Wt.copy(S).addScaledVector(d.normalize(), maxL); d.subVectors(Wt, S); L = maxL; }
  if (L < minL) { Wt.copy(S).addScaledVector(d.normalize(), minL); d.subVectors(Wt, S); L = minL; }
  const u = IK[1].copy(d).multiplyScalar(1 / L);
  const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
  const C0 = IK[2].copy(S).addScaledVector(u, a * cosA);
  const rho = a * Math.sqrt(Math.max(0, 1 - cosA * cosA));
  // the swing the arm would take on its own: out to the side, down, a little back
  const pref = IK[3].set(0, -1, 0).addScaledVector(body.right, side * 0.5).addScaledVector(body.fwd, -0.35).normalize();
  const e1 = IK[4].copy(pref).addScaledVector(u, -pref.dot(u));
  if (e1.lengthSq() < 1e-8) e1.set(1, 0, 0).addScaledVector(u, -u.x);
  e1.normalize();
  const e2 = IK[5].crossVectors(u, e1).normalize();
  const mid = body.neck || S;
  const br = body.right, fw = body.fwd;
  // the camera: an arm is judged by how much of the picture it takes, weighted toward the
  // centre (where the line and the fish are) and heavily if it comes near the lens
  const cam = body.cam;
  let cR = null, cU = null, cF = null, tH = 0, tV = 0;
  if (cam) {
    cR = IK[8].set(1, 0, 0).applyQuaternion(cam.quaternion);
    cU = IK[9].set(0, 1, 0).applyQuaternion(cam.quaternion);
    cF = IK[15].set(0, 0, -1).applyQuaternion(cam.quaternion);
    tV = Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5); tH = tV * cam.aspect;
  }
  // looking well down (at the auger, at the knees on the bucket) the player is looking AT the
  // arms: they keep their natural pose (elbows down and out) instead of being pushed up out of
  // the picture. Leading a fish in still clears the lower centre at full strength.
  const viewK = cam ? clamp((cF.y + 0.62) / 0.3, 0.15, 1) : 1;
  const view = (A, B, rA, rB) => {
    let c = 0;
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      VS.lerpVectors(A, B, t).sub(cam.position);
      const r = rA + (rB - rA) * t;
      const z = VS.dot(cF), dist = VS.length();
      if (dist < 0.16) { c += (0.16 - dist) * 40; continue; }        // at the lens: never
      if (z < 0.03) continue;
      const x = VS.dot(cR) / z / tH, y = VS.dot(cU) / z / tV;
      const ax = Math.abs(x), ay = Math.abs(y);
      if (ax > 1.05 || ay > 1.05) continue;
      const centre = 1 - Math.max(ax, ay);
      c += (r / z) * (1 + 2.5 * centre * centre) * viewK;
      // while a fish is led in, the lower centre (50 % wide, from the horizon to near the
      // bottom) is where it is: keep the arms out of it
      // (the sleeve's own thickness on screen counts: an edge in the box is an arm in the box)
      const rx = r / (z * tH), ry = r / (z * tV);
      // ...and whenever the rod is up (lifted, cast, fought): the box is where the fish and the
      // line are, so no forearm is allowed to lie across it in any pose, not only the fight
      if (boxNow > 0 && ax - rx < 0.5 && y - ry < 0 && y + ry > -0.9) c += (r / z) * 12 * boxNow * (1 + 4 * Math.max(0, 0.5 - ax + rx));
    }
    return c;
  };
  // only the second arm solved (the left) looks at the first, so the pair cannot oscillate
  const other = side < 0 && body.fore ? body.fore[0] : null;
  let best = 1e9, bx = 0, by = 0, bz = 0;
  for (let k = 0; k < 32; k++) {
    const th = (k / 32) * Math.PI * 2;
    const E = IK[6].copy(C0).addScaledVector(e1, Math.cos(th) * rho).addScaledVector(e2, Math.sin(th) * rho);
    const lat = (E.x - mid.x) * br.x + (E.z - mid.z) * br.z;
    // when the rod is up (lift, cast, fight) the elbows are held further out to the sides, so
    // the forearms climb the frame's edges instead of standing in front of the fish
    let s = Math.max(0, (0.225 + 0.14 * boxNow) - Math.abs(lat)) * 900;
    s += Math.max(0, E.y - (S.y - 0.03)) * 300;
    s += Math.max(0, (E.x - Wt.x) * fw.x + (E.z - Wt.z) * fw.z) * 30;
    if (avoid) {
      // the sleeve is thick: the upper arm needs the elbow radius clear, the forearm less
      // the nearer the wrist the thinner the sleeve, so a grip can sit close to the rod
      // the rod as the piece that is really there (butt end to foregrip), as thick as its grip
      let g1 = 1e9, g2 = 1e9;
      for (let q = 0; q <= 6; q++) {
        VS.copy(avoid.p).addScaledVector(avoid.d, avoid.from + (avoid.to - avoid.from) * q / 6);
        g1 = Math.min(g1, segPoint(S, E, VS)); g2 = Math.min(g2, segPoint(E, Wt, VS));
      }
      g1 -= avoid.r; g2 -= avoid.r;
      // the forearm may lie along the grip (a jigging butt under the arm) but not into it
      s += Math.max(0, 0.07 - g1) * 300 + Math.max(0, 0.05 - g2) * 700;
      for (const sp of avoid.spheres) {
        const c1 = segPoint(S, E, sp.c) - sp.r, c2 = segPoint(E, Wt, sp.c) - sp.r;
        s += Math.max(0, 0.078 - c1) * 220 + Math.max(0, 0.056 - c2) * 200;
      }
    }
    if (cam) s += (view(S, E, 0.058, 0.052) + view(E, Wt, 0.052, 0.042)) * 9;
    /* Everything solid the arm has to be kept out of, as capsules: the chest and the belly,
       both segments of the other arm, the reel and the rod. A capsule is a line with a radius,
       so the test is the distance between the arm's own segment and that line, and it holds
       for the whole length of both — a sphere at the chest's centre lets a forearm pass
       through the chest's side, which is what the old single-sphere term did. */
    if (avoid && avoid.caps) {
      for (let ci = 0; ci < avoid.caps.length; ci++) {
        const cp = avoid.caps[ci];
        // the upper arm carries the thicker sleeve; the forearm's is thinner near the wrist
        const d1 = segSeg(S, E, cp.a, cp.b), d2 = segSeg(E, Wt, cp.a, cp.b);
        s += Math.max(0, cp.r + 0.062 - d1) * (cp.w || 120) + Math.max(0, cp.r + 0.046 - d2) * (cp.w2 || (cp.w || 120) * 0.9);
        if (cp.soft) s -= Math.min(cp.soft, Math.max(0, d2 - cp.r - 0.05)) * 8;   // rest near it
      }
    }
    // the torso: neither segment may pass through the chest
    if (avoid && avoid.chest) {
      const ch = avoid.chest;
      s += Math.max(0, ch.r + 0.05 - segPoint(E, Wt, ch.c)) * 300 + Math.max(0, ch.r + 0.03 - segPoint(S, E, ch.c)) * 120;
    }
    // the other arm, both of its bones (the first arm is solved before this one)
    if (other) {
      let m = 1e9;
      for (let k = 0; k <= 4; k++) m = Math.min(m, segPoint(E, Wt, VS.lerpVectors(other[0], other[1], k / 4)));
      s += Math.max(0, 0.11 - m) * 400;
      if (body.foreOther) for (const [a2, b2] of body.foreOther) {
        const d = segSeg(E, Wt, a2, b2);
        s += Math.max(0, 0.085 - d) * 500;
      }
    }
    const dir = IK[7].subVectors(E, S).normalize();
    s += (1 - dir.dot(pref)) * 0.55;
    // the forearm continues the hand (a relaxed wrist): the elbow on the hand's own forearm line
    if (fore) s += 400 * FOREV.copy(Wt).addScaledVector(fore, -b).distanceToSquared(E);
    if (s < best) { best = s; bx = E.x; by = E.y; bz = E.z; }
  }
  out.set(bx, by, bz);
  if (body.fore) { const f = body.fore[side > 0 ? 0 : 1]; f[0].copy(out); f[1].copy(Wt); }
  return out;
}
const VS = new THREE.Vector3(), FOREV = new THREE.Vector3();
const segSeg = (p0, p1, q0, q1) => {
  // closest distance between two segments (plain numbers; no allocation)
  const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z;
  const vx = q1.x - q0.x, vy = q1.y - q0.y, vz = q1.z - q0.z;
  const wx = p0.x - q0.x, wy = p0.y - q0.y, wz = p0.z - q0.z;
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b;
  let sN = D > 1e-12 ? (b * e - c * d) / D : 0; sN = sN < 0 ? 0 : sN > 1 ? 1 : sN;
  let tN = c > 1e-12 ? (b * sN + e) / c : 0;
  if (tN < 0) { tN = 0; sN = a > 1e-12 ? Math.min(1, Math.max(0, -d / a)) : 0; }
  else if (tN > 1) { tN = 1; sN = a > 1e-12 ? Math.min(1, Math.max(0, (b - d) / a)) : 0; }
  return Math.hypot(wx + ux * sN - vx * tN, wy + uy * sN - vy * tN, wz + uz * sN - vz * tN);
};

/* ---------- one arm ---------- */
function makeArm(side, mats) {
  const hand = makeHand(side);
  hand.group.scale.setScalar(1.0);
  const sl = sleeve(mats.jacket);
  const group = new THREE.Group();
  // the shoulder: a deltoid the sleeve emerges from, so no open ring is ever seen there
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), mats.capMat);
  cap.scale.set(0.068, 0.078, 0.074);
  cap.castShadow = true;
  group.add(hand.group, sl.mesh, cap);
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3();
  // where the hand was drawn last frame, so it can move to a new hold instead of jumping to it
  const eased = { on: false, id: '', t: null, p: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), wq: new THREE.Quaternion() };
  // the grip kept on a crank knob: where the hand sits relative to the knob, in the rod's frame
  const rigid = { id: null, n: 0, p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const RQ = new THREE.Quaternion(), RQI = new THREE.Quaternion(), Q0 = new THREE.Quaternion();
  const EV = new THREE.Vector3(), EV2 = new THREE.Vector3(), EB1 = new THREE.Vector3(), EB2 = new THREE.Vector3(), EB3 = new THREE.Vector3();
  const EM = new THREE.Matrix4(), EQ = new THREE.Quaternion(), EQI = new THREE.Quaternion(), EQ2 = new THREE.Quaternion(), EA = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const S = Array.from({ length: 8 }, () => new THREE.Vector3());
  return {
    side, hand, group, shoulder, elbow, wrist,
    /* place the hand from a hold, then reach it from the shoulder */
    reach(hold, body, avoid) {
      const H = hand;
      // a hold built from a degenerate frame (a rod posed before its base is known, a fish at
      // the origin) can arrive non-finite; posing from it would write NaN into the sleeve and
      // the geometry never recovers. Skip the frame instead, and say so.
      // (a hold carries either xAx/yAx or thumb/palm; neither may be missing or non-finite)
      const tA = hold.thumb || hold.xAx || hold.rod, pA = hold.palm || hold.yAx || hold.back;
      if (!hold.at || !tA || !pA || !isFinite(hold.at.x + hold.at.y + hold.at.z + tA.x + pA.x)) {
        if (window.__armNaN) window.__armNaN.push({ arm: side, at: hold.at && hold.at.toArray(), pose: hold.pose });
        return;
      }
      let x, y, z;
      if (hold.rod && H.loaded) {
        /* a hand round a rod: the handle runs diagonally across the palm, from the web (toward
           the tip) to the heel; the back of the hand faces `back`; the fingers wrap the far side.
           In the hand's frame the rod runs along (sigma cos θ, 0, sin θ): toward the index side
           and a little toward the fingers. */
        const th = hold.theta != null ? hold.theta : 0.5;
        const dh = S[0].set(H.sigma * Math.cos(th), 0, Math.sin(th));
        const yl = S[1].set(0, 1, 0), el = S[2].crossVectors(dh, yl);
        const a = S[3].copy(hold.rod).normalize();
        const b = S[4].copy(hold.back).addScaledVector(a, -hold.back.dot(a)).normalize();
        const e = S[5].crossVectors(a, b);
        basis.makeBasis(a, b, e).multiply(tm.makeBasis(dh, yl, el).transpose());
        H.group.quaternion.setFromRotationMatrix(basis);
        // the handle's axis passes under the fingers' first segments, the palm's skin on it
        const c = H.contact('grip', hold.r || 0.014);
        H.group.position.copy(hold.at).sub(S[6].copy(c).applyQuaternion(H.group.quaternion));
        // the reel's stem (or the trigger) between two fingers: slide along the rod until the
        // gap between their knuckles sits over it
        if (hold.stem && hold.between) {
          const gp = H.gap(hold.between[0], hold.between[1]).sub(c);
          const along = gp.dot(dh);
          const stemS = S[7].subVectors(hold.stem, hold.at).dot(a);
          H.group.position.addScaledVector(a, stemS - along);
        }
        H.group.updateMatrixWorld(true);
        const fitOpts = { thumb: hold.thumbT || null, roles: hold.roles || null, clear: hold.clear || null, search: 'perp', axis: a, id: hold.id || (side > 0 ? 'R' : 'L') + ':rod' };
        let sh = H.fit(hold.pose || 'wrap', hold.shapes, fitOpts);
        H.group.position.add(S[6].copy(sh).applyQuaternion(H.group.quaternion));
        H.group.updateMatrixWorld(true);
        // the reel's stem between two fingers: slide along the blank until the gap where those
        // two fingers really close (under the handle, where the fit has just put them) sits over
        // it, then settle the hand again at its new station
        if (hold.stem && hold.between && H.loaded) {
          const sAt = (fi) => {
            const f = ['index', 'middle', 'ring', 'pinky'][fi] + '-finger-';
            const js = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((n) => H.jointLocal(f + n).applyMatrix4(H.group.matrixWorld));
            let best = 1e9, bs = 0;
            for (let k = 0; k < 3; k++) for (let q = 0; q <= 4; q++) {
              const p = S[5].lerpVectors(js[k], js[k + 1], q / 4);
              const d = p.distanceTo(hold.stem);
              if (d < best) { best = d; bs = S[7].subVectors(p, hold.stem).dot(a); }
            }
            return bs;
          };
          const mid = (sAt(hold.between[0]) + sAt(hold.between[1])) / 2;
          // the hand walks to its station: a fit that answers a few millimetres differently
          // from one frame to the next must not slide the whole hand along the blank
          if (Math.abs(mid) > 0.002) {
            H.group.position.addScaledVector(a, -Math.max(-0.004, Math.min(0.004, mid)));
            H.group.updateMatrixWorld(true);
            sh = H.fit(hold.pose || 'wrap', hold.shapes, fitOpts);
            H.group.position.add(S[6].copy(sh).applyQuaternion(H.group.quaternion));
            H.group.updateMatrixWorld(true);
          }
        }
      } else if (hold.crank && rigid.id === hold.id && rigid.n < 120 && H.loaded) {
        /* a hand already closed on this crank's knob: it rides with the knob. The grip it found
           is kept and the hand is put back at the same place relative to the knob (in the rod's
           frame, since the knob turns freely in the fingers and the hand does not roll with it),
           so the knob and the hand move as one. It is re-fitted every 120 frames, and whenever
           the hold changes, so a changing reel or a new grip still settles. */
        rigid.n++;
        RQ.copy(body.rodQ || Q0);
        H.group.position.copy(rigid.p).applyQuaternion(RQ).add(hold.at);
        H.group.quaternion.copy(RQ).multiply(rigid.q);
        H.group.updateMatrixWorld(true);
        H.reapply();
      } else {
        // a hand closes on the handle it holds (its radius comes with the hold; 16 mm otherwise)
        const gr = hold.r != null ? hold.r : ((hold.pose || 'grip') === 'grip' ? 0.016 : 0);
        H.pose(hold.pose || 'grip', body.t || 0, gr);
        // the hand's frame: x toward the index side, y out of the back of the hand, z at the fingers
        if (hold.xAx) {
          y = S[1].copy(hold.yAx).normalize();
          x = S[0].copy(hold.xAx);
          // the crank is turned by the LEFT hand (the right one holds the reel): its index side
          // is its own −x, and the knob's axle points out of the reel to the left, so the hand's
          // channel is built from the axle and the back of the hand, with no sign flip
          if (hold.knobKind === 'barrel' && side > 0) x.multiplyScalar(-1);
          x.addScaledVector(y, -x.dot(y));
          if (x.lengthSq() < 1e-8) x.crossVectors(y, UP);
        } else {
          x = S[0].copy(hold.thumb).normalize();
          if (side > 0) x.negate();               // a right hand's index side is its -x
          y = S[1].copy(hold.palm).negate();
          y.addScaledVector(x, -y.dot(x));
        }
        if (y.lengthSq() < 1e-6) y.copy(UP).addScaledVector(x, -x.y);
        y.normalize();
        x.normalize();
        z = S[2].crossVectors(x, y).normalize();
        basis.makeBasis(x, y, z);
        H.group.quaternion.setFromRotationMatrix(basis);
        // where the thing starts in the hand: in the fist's channel for a grip it closes round,
        // between the thumb and index pads for one it pinches
        const pinching = hold.roles && hold.roles[0] === 'pad';
        const c = pinching ? H.contact('pinch') : H.contact(hold.pose || 'grip', gr);
        H.group.position.copy(hold.at).sub(S[3].copy(c).multiplyScalar(H.group.scale.x).applyQuaternion(H.group.quaternion));
        // a knob's stem between two fingers: slide across the fist until their gap is over it
        if (hold.between && H.loaded) {
          const gx = H.gap(hold.between[0], hold.between[1]).x;
          H.group.position.addScaledVector(x, c.x - gx);
        }
        H.group.updateMatrixWorld(true);
        // a hold that names what it holds is fitted to it (the crank knob, the line, the net).
        // A knob is held in space, not on a long handle, so the whole hand is free to settle
        // round it (search 'free'): the palm's channel and the finger curl are solved together.
        if (hold.shapes && H.loaded) {
          const sh = H.fit(hold.pose || 'grip', hold.shapes, { thumb: hold.thumbT || null, roles: hold.roles || null, clear: hold.clear || null,
            palmWant: hold.palmWant, mayCurl: hold.mayCurl, search: hold.search || null, axis: hold.fitAxis || null, range: hold.range,
            id: hold.id || (side > 0 ? 'R' : 'L') + ':free' });
          H.group.position.add(S[6].copy(sh).applyQuaternion(H.group.quaternion));
          H.group.updateMatrixWorld(true);
        }
        // remember the grip on a crank knob, so the next frames ride it instead of re-solving
        if (hold.crank && hold.id) {
          RQ.copy(body.rodQ || Q0); RQI.copy(RQ).invert();
          rigid.id = hold.id; rigid.n = 0;
          rigid.p.subVectors(H.group.position, hold.at).applyQuaternion(RQI);
          rigid.q.copy(RQI).multiply(H.group.quaternion);
        } else rigid.id = null;
      }
      /* The hand arrives where it is going; it does not teleport there. A hold can change in one
         frame (the left hand comes onto the pole for a lift, a fit answers a centimetre
         differently as the rod turns), and a hand that snaps reads as a bug however right its
         new place is. What is eased is the hand's place IN THE HOLD'S OWN FRAME — on the rod,
         or on the crank's knob — so the hand still follows a rod being swung or a knob going
         round its circle exactly, and only its adjustment within that frame is smoothed:
         50 ms, capped at 0.9 m/s and 12 rad/s. A hand not drawn last frame appears where it
         belongs, with no slide in. */
      {
        const now = body.t || 0;
        const dt = Math.min(0.12, Math.max(1 / 240, now - (eased.t != null ? eased.t : now - 1 / 60)));
        eased.t = now;
        /* the hold's frame: anchored on the ROD's butt where there is one (so the hand follows
           the rod exactly, while a change of station along the handle — the left hand coming up
           the pole for a lift, the crank hand taking the butt for a cast — is eased like any
           other move of the hand), on the knob itself otherwise */
        EA.copy(hold.base || hold.at);
        if (hold.rod) {
          EB1.copy(hold.rod).normalize();
          EB2.set(0, 1, 0).addScaledVector(EB1, -EB1.y);
          if (EB2.lengthSq() < 1e-6) EB2.set(0, 0, 1);
          EB2.normalize();
          EB3.crossVectors(EB1, EB2);
          EM.makeBasis(EB1, EB2, EB3);
        } else EM.identity();
        EQ.setFromRotationMatrix(EM);
        EQI.copy(EQ).invert();
        // the hand's place in that frame
        EV.subVectors(H.group.position, EA).applyQuaternion(EQI);
        EQ2.copy(EQI).multiply(H.group.quaternion);
        // the hand has changed what it holds (the crank hand taking the butt for a cast, or
        // giving it back): the frame the easing works in changes with it, so where the hand
        // WAS is carried into the new frame — otherwise it would snap to the new hold
        const hid = hold.id || hold.pose || '';
        if (eased.on && hid !== eased.id) {
          eased.p.copy(eased.w).sub(EA).applyQuaternion(EQI);
          eased.q.copy(EQI).multiply(eased.wq);
        }
        eased.id = hid;
        // the whole rig has moved (a new swim, a teleport): the hand belongs at its hold at
        // once, not sliding across the world to get there
        if (eased.on && eased.a && EA.distanceTo(eased.a) > 0.5) eased.on = false;
        (eased.a || (eased.a = new THREE.Vector3())).copy(EA);
        if (eased.on && dt < 0.12) {
          const k = 1 - Math.exp(-dt / 0.05);
          EV2.subVectors(EV, eased.p).multiplyScalar(k);
          const lim = 0.9 * dt;
          if (EV2.length() > lim) EV2.setLength(lim);
          eased.p.add(EV2);
          const ang = eased.q.angleTo(EQ2);
          eased.q.slerp(EQ2, Math.min(1, ang > 1e-6 ? Math.min(k, 12 * dt / ang) : 1));
        } else { eased.p.copy(EV); eased.q.copy(EQ2); }
        eased.on = true;
        H.group.position.copy(eased.p).applyQuaternion(EQ).add(EA);
        H.group.quaternion.copy(EQ).multiply(eased.q);
        eased.w.copy(H.group.position); eased.wq.copy(H.group.quaternion);
        H.group.updateMatrixWorld(true);
      }
      wrist.copy(H.wristLocal).applyMatrix4(H.group.matrixWorld);
      shoulder.copy(body.shoulder[side > 0 ? 0 : 1]);
      const w2 = S[4].copy(wrist);
      // the forearm a relaxed wrist would give this hand: its own axis turned a little toward the
      // little finger
      const hz = S[5].set(0, 0, 1).applyQuaternion(H.group.quaternion), hx = S[6].set(1, 0, 0).applyQuaternion(H.group.quaternion);
      const fore = S[7].copy(hz).multiplyScalar(Math.cos(WRIST_DEV)).addScaledVector(hx, -H.sigma * Math.sin(WRIST_DEV)).normalize();
      reachElbow(shoulder, w2, 0.30, 0.27, body, side, avoid, elbow, hold.foreFree ? null : fore);
      // out of reach: the hand stays at the hold and the shoulder leans in instead of the hand
      // leaving the rod
      if (w2.distanceToSquared(wrist) > 1e-6) {
        // a hold just out of reach leans the angler into it — a little: leaning far enough puts
        // the shoulder at the lens and the sleeve across the whole picture
        const lean = S[5].subVectors(wrist, w2);
        const ll = lean.length();
        if (ll > 0.10) lean.multiplyScalar(0.10 / ll);
        shoulder.add(lean); elbow.add(lean);
      }
      // the sleeve ends on the hand's own axis, so its cuff can never part from the glove; it
      // starts INSIDE the torso, 55 mm in from the shoulder joint, so its open end is never seen
      const s0 = S[6].copy(shoulder).addScaledVector(S[7].subVectors(body.neck || shoulder, shoulder), 0.20);
      sl.set(s0, elbow, wrist, body.up, S[2].set(0, 0, 1).applyQuaternion(H.group.quaternion), S[0].set(1, 0, 0).applyQuaternion(H.group.quaternion));
      cap.position.copy(shoulder);
    },
    /* the arm down at the side, relaxed: no sleeve is solved (the arm is hidden), only the hand
       and the joints are put where a hanging arm would have them */
    hang(body) {
      eased.on = false;                                   // it reappears where it belongs
      rigid.id = null;
      shoulder.copy(body.shoulder[side > 0 ? 0 : 1]);
      elbow.copy(shoulder).addScaledVector(body.right, side * 0.04).add(S[0].set(0, -0.29, 0));
      wrist.copy(elbow).addScaledVector(body.fwd, 0.06).add(S[0].set(0, -0.26, 0));
      hand.group.position.copy(wrist).add(S[0].set(0, -0.08, 0));
      hand.group.quaternion.setFromUnitVectors(S[1].set(0, 0, 1), S[2].set(0, -1, 0));
    }
  };
}

/* ---------- the rig ---------- */
export function createBody(scene, { jacket = 0x34402f } = {}) {
  const mats = { jacket: jacketMaterial(jacket) };
  // the shoulder cap and the chest: the same cloth without the per-vertex seam and patch marks
  mats.capMat = clothMaterial({ color: jacket, sheenColor: 0x8e9a72, roughness: 0.8, sheen: 0.5, marks: false, side: THREE.FrontSide, near: 0.24, far: 0.36 });
  const right = makeArm(1, mats), left = makeArm(-1, mats);
  const chestMat = clothMaterial({ color: jacket, sheenColor: 0x8e9a72, roughness: 0.8, sheen: 0.5, marks: false, side: THREE.FrontSide, near: 0.26, far: 0.4 });
  const chest = torso(chestMat);
  scene.add(right.group, left.group, chest);
  // the angler's own body never shows in the water mirror at this angle: keep it out of that pass
  for (const o of [right.group, left.group, chest]) o.traverse((x) => { if (x.isMesh) x.layers.set(1); });
  const body = { shoulder: [new THREE.Vector3(), new THREE.Vector3()], fore: [[new THREE.Vector3(), new THREE.Vector3()], [new THREE.Vector3(), new THREE.Vector3()]], neck: new THREE.Vector3(), right: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), t: 0, yaw: 0 };
  let yawS = null, crouchS = null;
  const B = {
    right, left, chest, visible: true, body,
    setVisible(v) { right.group.visible = v; left.group.visible = v; chest.visible = v; B.visible = v; },
    /* the body frame: shoulders below and a little behind the eye, turned with the body's yaw
       (which lags the head a little), never pitched with the head */
    frame(cam, yaw, t, { lean = 0, crouch = 0 } = {}) {
      yawS = yawS == null ? yaw : yawS + (((yaw - yawS + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * 0.25;
      body.yaw = yawS; body.t = t;
      body.fwd.set(-Math.sin(yawS), 0, -Math.cos(yawS));
      body.right.set(Math.cos(yawS), 0, -Math.sin(yawS));
      // the eyes are ~8 cm in front of the neck's axis: the torso sits back from the camera, so
      // looking down shows the chest's front and not the inside of the collar
      const neck = body.neck.copy(cam.position).add(tmp[23].set(0, -0.2 - crouch, 0)).addScaledVector(body.fwd, -0.075 + lean);
      // shoulders a shoulder-width apart, at the top of the chest, a little ahead of the spine
      body.shoulder[0].copy(neck).addScaledVector(body.right, 0.19).add(tmp[23].set(0, -0.05, 0)).addScaledVector(body.fwd, 0.045);
      body.shoulder[1].copy(neck).addScaledVector(body.right, -0.19).add(tmp[23].set(0, -0.05, 0)).addScaledVector(body.fwd, 0.045);
      body.cam = cam;
      // the other arm's bones as they were when it was solved (this frame's, for the left)
      if (body.armBones) body.foreOther = body.armBones;
      chest.position.copy(neck).add(tmp[23].set(0, -0.04, 0));
      chest.rotation.set(0, yawS, 0);
      chest.scale.set(1, 1, 1);
      // the torso runs from the neck to the hips wherever the legs have put them: seated on the
      // ice bucket the angler hunches forward over the hole, and the jacket must not go down
      // through the seat
      if (LOWER.has) {
        const dn = tmp[22].subVectors(LOWER.hip, chest.position);
        const len = dn.length();
        if (len > 0.2) {
          dn.multiplyScalar(1 / len);
          tq.setFromUnitVectors(tmp[21].set(0, -1, 0), dn);
          chest.quaternion.premultiply(tq);
          chest.scale.y = clamp((len - 0.02) / 0.6, 0.72, 1.05);
        }
      }
      return body;
    },
    /* holds: { right, left } — a hand with no hold hangs out of view at the side */
    solve(cam, yaw, holds, t = 0, opts = {}) {
      B.lastHolds = holds;                 // the tools read the capsule list from here
      // the body turns toward where the rod points (the head can look elsewhere): aiming a rod
      // 30° to the side with a square torso would swing its butt into the belly
      if (holds.avoid && holds.avoid.d) {
        const d = holds.avoid.d, h = Math.hypot(d.x, d.z);
        if (h > 0.2) {
          const ry = Math.atan2(-d.x, -d.z);
          const diff = ((ry - yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          yaw += clamp(diff * 0.7, -0.55, 0.55);
        }
      }
      B.frame(cam, yaw, t, opts);
      const avoid = holds.avoid || null;
      body.armBones = [];
      for (const [arm, h] of [[right, holds.right], [left, holds.left]]) {
        arm.group.visible = B.visible && !!h;
        if (h) arm.reach(h, body, avoid);
        // both bones of the arm just solved, for the arm after it to keep out of
        if (arm.group.visible) body.armBones.push([arm.shoulder.clone(), arm.elbow.clone()], [arm.elbow.clone(), arm.wrist.clone()]);
        // a hand with nothing to hold hangs at the angler's side (hidden); it is still moved
        // there, so nothing that reads its position finds it where it last held something
        else arm.hang(body, cam);
      }
      // leading a fish in: the hand that is not on the rod lets go of the crank if its arm would
      // cross the lower centre of the picture (it drops to the angler's side, out of view)
      // (only a hold made by holdsFor: a hand the game gave the landing net keeps it)
      if (leadNow > 0.25 && holds.free && holds[holds.free] && holds[holds.free].free) {
        const arm = holds.free === 'right' ? right : left;
        if (arm.group.visible && B.inBox(cam, arm)) arm.group.visible = false;
      }
      if (avoid) B.check(cam, avoid);
    },
    /* does any of this arm (upper arm, forearm, hand) fall in the lower-centre box? */
    inBox(cam, arm, why = false) {
      // centreline samples, tested against the box grown by the sleeve's thickness on screen
      // each sample with the sleeve's radius there (upper arm 58 → 50 mm, forearm 50 → 37 mm,
      // the hand about 45 mm across its knuckles)
      const pts = [], rad = [];
      for (let k = 0; k <= 10; k++) {
        pts.push(VS.lerpVectors(arm.shoulder, arm.elbow, k / 10).clone(), VS.lerpVectors(arm.elbow, arm.wrist, k / 10).clone());
        rad.push(0.058 - 0.008 * k / 10, 0.05 - 0.013 * k / 10);
      }
      pts.push(arm.hand.group.getWorldPosition(new THREE.Vector3())); rad.push(0.045);
      const cf = VS.set(0, 0, -1).applyQuaternion(cam.quaternion).clone();
      const tV = Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const z = p.clone().sub(cam.position).dot(cf);
        // cloth within 17 cm of the lens is dissolved (nearFade), so it covers nothing
        if (z < 0.02 || p.distanceTo(cam.position) < 0.17) continue;
        const m = rad[i] / (z * tV);           // the sleeve's radius, in NDC
        p.project(cam);
        if (Math.abs(p.x) < 0.5 + m / cam.aspect && p.y < m && p.y > -0.9 - m) return why ? { k: i, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +z.toFixed(3), m: +m.toFixed(2) } : true;
      }
      return false;
    },
    /* per-frame self-check: a hand, or the thin end of a sleeve, must not sit inside the reel,
       the reel seat, the rod butt or the angler's own chest. Counts offences (the tools read
       these counters); the elbow solver above is what keeps clear of them. */
    check(cam, avoid) {
      const r = B.lastCheck || (B.lastCheck = { frames: 0, hand: 0, sleeve: 0, capsule: 0, worst: '', minGap: 1 });
      r.frames++;
      // a hand legitimately touches the reel (a fist on the crank, a palm on the baitcaster),
      // so only the body, the seat and a hand arriving from the far side are offences
      const spheres = [];
      if (avoid.chest) spheres.push({ c: avoid.chest.c, r: avoid.chest.r, n: 'chest' });
      for (const arm of [right, left]) {
        const palm = arm.hand.group.position;
        for (const sp of spheres) {
          const d = palm.distanceTo(sp.c) - sp.r - 0.028;
          if (d < 0) { r.hand++; if (d < r.minGap) { r.minGap = d; r.worst = 'hand/' + sp.n; } }
        }
        // the forearm near the wrist, where the sleeve is thin, against the blank
        let d = 1e9;
        for (let q = 0; q <= 8; q++) d = Math.min(d, segPoint(arm.wrist, arm.elbow, VS.copy(avoid.p).addScaledVector(avoid.d, avoid.from + (avoid.to - avoid.from) * q / 8)));
        d -= avoid.r;
        // the sleeve's radius at mid-forearm is ~45 mm: closer than that is cloth in the grip
        if (d < 0.045) { r.sleeve++; if (d < r.minGap) { r.minGap = d; r.worst = 'sleeve/grip'; } }
      }
      /* the arms against the body's capsules and the rod, every frame: the minimum clearance
         found, and how many frames went through one. What the tools read to say whether the
         arms are really kept out. */
      if (avoid && avoid.caps) {
        for (const arm of [right, left]) {
          if (!arm.group.visible) continue;
          for (const cp of avoid.caps) {
            // from 30% along the upper arm: the shoulder joint itself sits inside the chest, and
            // measuring from it would report a penetration no arm can ever avoid
            const sx = arm.shoulder.x + (arm.elbow.x - arm.shoulder.x) * 0.3, sy = arm.shoulder.y + (arm.elbow.y - arm.shoulder.y) * 0.3, sz = arm.shoulder.z + (arm.elbow.z - arm.shoulder.z) * 0.3;
            const d1 = segSeg({ x: sx, y: sy, z: sz }, arm.elbow, cp.a, cp.b) - cp.r - 0.058;
            const d2 = segSeg(arm.elbow, arm.wrist, cp.a, cp.b) - cp.r - 0.042;
            const d = Math.min(d1, d2);
            // a capsule the hand itself is on (the reel, the handle) is judged at the upper arm
            // only: a forearm that ends on a grip is touching it, not passing through it
            const dd = cp.hand ? d1 : d;
            if (dd < r.minGap) { r.minGap = dd; r.worst = (arm.side > 0 ? 'R' : 'L') + (cp.hand ? '/grip' : '/capsule'); }
            if (dd < 0) r.capsule = (r.capsule || 0) + 1;
          }
        }
      }
      // the rod's butt (its rear grip) against the chest
      if (avoid.chest && avoid.butt) {
        const d = avoid.butt.distanceTo(avoid.chest.c) - avoid.chest.r;
        if (d < 0) { r.butt = (r.butt || 0) + 1; if (d < r.minGap) { r.minGap = d; r.worst = 'butt/chest'; } }
      }
    },
    /* compatibility for methods that place hands themselves (the auger, pulling line):
       { right, left: { at, axis, palm, pose } }, axis being the held bar's direction */
    free(cam, holds = {}) {
      // a resting hand pressed palm-down on something (the auger's top knob) cups round it
      // (the auger's turning grip is a 38 mm foam sleeve)
      const conv = (h) => h && { at: h.at, thumb: h.axis, palm: h.palm, pose: h.pose === 'rest' && h.palm.y < -0.8 ? 'cup' : (h.pose || 'grip'), r: h.r || 0.019 };
      // work held low in front (the auger's brace sinking into the ice) is reached by bending
      // over it, not by hanging the arms straight down: the shoulders drop and come forward
      // with the hands, so the elbows stay bent and out to the sides
      let low = 0;
      for (const h of [holds.right, holds.left]) if (h) low = Math.max(low, (cam.position.y - h.at.y) - 0.5);
      const k = clamp(low / 0.35, 0, 1);
      crouchS = crouchS == null ? k : crouchS + (k - crouchS) * 0.2;
      B.solve(cam, B.lastYaw || 0, { right: conv(holds.right), left: conv(holds.left) }, body.t, { crouch: 0.16 * crouchS, lean: 0.05 * crouchS });
    },
    dispose() { scene.remove(right.group, left.group, chest); }
  };
  const solve0 = B.solve;
  B.solve = (cam, yaw, holds, t, opts) => { B.lastYaw = yaw; solve0(cam, yaw, holds, t, opts); };
  return B;
}

/* ---------- holds for each tackle ---------- */
/* rod: the rod object (base, axis, reel, reelMount); kind: 'pole' | 'spin' | 'bait' | 'conv' | 'fly' | 'inline'
   returns { right, left } holds; state flags: lift (0..1), cranking (bool), body (frame) */
export function holdsFor(rod, kind, body, opts = {}) {
  const out = holdsFor0(rod, kind, body, opts);
  if (out.free && out[out.free]) out[out.free].free = true;
  return out;
}
/* ---------- the grip geometry ----------
   Every hand on a rod is described the same way: a point on the blank, the direction the
   palm faces, and how far the hand is rolled about the blank. A hand that holds a rod must
   have its web (虎口, the skin between thumb and index) facing the rod tip — the rod leaves
   the hand between those two fingers — so the palm lies ALONG the blank with the index laid
   out straight along it and the other three fingers hooked underneath. That pose ('idx',
   'pistol', 'pole', 'cork') runs the blank along the hand's own finger direction; giving the
   hand a fist whose channel runs across the palm (the old grip) turned the knuckle row down
   the blank and read as a hand playing a trumpet. */
const GV = Array.from({ length: 12 }, () => new THREE.Vector3());
const RODM = new THREE.Matrix4(), RODQ0 = new THREE.Quaternion();
/* the rod's frame at its own axis: up (out of the reel foot side) and right */
function rodFrame(axis, up, right) {
  up.copy(UP).addScaledVector(axis, -axis.y);
  if (up.lengthSq() < 1e-6) up.set(0, 0, 1);
  up.normalize();
  right.crossVectors(axis, up).normalize();
}
/* a hand round a rod at station `sAt` (metres from the base along the axis): the back of the
   hand faces `back`; theta: how far the handle leans across the palm from the knuckle row
   (radians); thumb: along the top of the handle on `top`'s side, from 1.5 to 6 cm ahead */
/* The hand's roll about the rod. A fist on a handle fixes the hand's orientation up to one turn
   about the rod; the forearm then follows from the wrist (a relaxed wrist, a little ulnar
   deviation). The roll is chosen so that forearm ends at an elbow a real arm can have: one
   upper-arm length from the shoulder, below it and out to the side; `pref` (the back of the hand's
   preferred direction) breaks ties, and the last choice is kept unless another is clearly
   better, so the hand never flips between two rolls. */
const ROLLS = new Map();
// how far a relaxed wrist turns the hand toward the little finger off the forearm (ulnar deviation)
const WRIST_DEV = 0.45;
// how far a grip may roll about the handle in one frame (2 rad/s at 60 Hz)
const ROLL_STEP = 2 / 60;
function chooseBack(id, a, pref, at, theta, hs, body) {
  const S0 = body && body.shoulder ? body.shoulder[hs > 0 ? 0 : 1] : null;
  if (!S0 || !isFinite(S0.x)) return pref;
  const u = GV[8].copy(UP).addScaledVector(a, -a.y);
  if (u.lengthSq() < 1e-6) u.set(0, 0, 1);
  u.normalize();
  const r = GV[9].crossVectors(a, u).normalize();
  const s = Math.sin(theta), c = Math.cos(theta), dev = WRIST_DEV;
  const b = new THREE.Vector3(), z = new THREE.Vector3(), x = new THREE.Vector3(), f = new THREE.Vector3(), w = new THREE.Vector3(), e = new THREE.Vector3();
  const prev = ROLLS.get(id);
  const pa = Math.atan2(pref.dot(r), pref.dot(u));
  let best = 1e9, bp = pa;
  for (let k = 0; k < 48; k++) {
    const ph = pa + (k / 48 - 0.5) * Math.PI * 2;
    b.copy(u).multiplyScalar(Math.cos(ph)).addScaledVector(r, Math.sin(ph));
    z.crossVectors(a, b).multiplyScalar(hs * c).addScaledVector(a, s).normalize();
    x.crossVectors(b, z).normalize();
    // the forearm: the hand's own axis turned a little toward the little finger
    f.copy(z).multiplyScalar(Math.cos(dev)).addScaledVector(x, -hs * Math.sin(dev)).normalize();
    w.copy(at).addScaledVector(f, -0.075).addScaledVector(b, 0.012);
    e.copy(w).addScaledVector(f, -0.27);
    const dS = e.distanceTo(S0);
    let cost = 300 * Math.max(0, Math.abs(dS - 0.29) - 0.015) ** 2;
    cost += 20 * Math.max(0, e.y - (S0.y - 0.12)) ** 2;
    const lat = (e.x - S0.x) * body.right.x + (e.z - S0.z) * body.right.z;
    cost += 20 * Math.max(0, 0.02 - lat * hs) ** 2 + 6 * Math.max(0, lat * hs - 0.22) ** 2;
    // the palm does not face the sky, and the roll stays near its preference and its last value
    cost += 0.3 * Math.max(0, -b.y - 0.35) ** 2;
    const dp = Math.atan2(Math.sin(ph - pa), Math.cos(ph - pa));
    cost += 0.04 * dp * dp;
    if (prev != null) { const dq = Math.atan2(Math.sin(ph - prev), Math.cos(ph - prev)); cost += 0.25 * dq * dq; }
    if (cost < best) { best = cost; bp = ph; }
  }
  // refine round the best sample
  for (let st = Math.PI / 48; st > 0.002; st *= 0.5) {
    for (const sg of [-1, 1]) {
      const ph = bp + sg * st;
      b.copy(u).multiplyScalar(Math.cos(ph)).addScaledVector(r, Math.sin(ph));
      z.crossVectors(a, b).multiplyScalar(hs * c).addScaledVector(a, s).normalize();
      x.crossVectors(b, z).normalize();
      f.copy(z).multiplyScalar(Math.cos(dev)).addScaledVector(x, -hs * Math.sin(dev)).normalize();
      w.copy(at).addScaledVector(f, -0.075).addScaledVector(b, 0.012);
      e.copy(w).addScaledVector(f, -0.27);
      const dS = e.distanceTo(S0);
      let cost = 300 * Math.max(0, Math.abs(dS - 0.29) - 0.015) ** 2 + 20 * Math.max(0, e.y - (S0.y - 0.12)) ** 2;
      const lat = (e.x - S0.x) * body.right.x + (e.z - S0.z) * body.right.z;
      cost += 20 * Math.max(0, 0.02 - lat * hs) ** 2 + 6 * Math.max(0, lat * hs - 0.22) ** 2 + 0.3 * Math.max(0, -b.y - 0.35) ** 2;
      const dp = Math.atan2(Math.sin(ph - pa), Math.cos(ph - pa)); cost += 0.04 * dp * dp;
      if (prev != null) { const dq = Math.atan2(Math.sin(ph - prev), Math.cos(ph - prev)); cost += 0.25 * dq * dq; }
      if (cost < best) { best = cost; bp = ph; }
    }
  }
  /* the roll is a choice between minima that can swap as the rod moves, and a swap turns the
     whole hand round the handle in one frame. So it is held: a new choice within a few
     hundredths of a radian is ignored, and a larger one is walked to at 2 rad/s — the hand
     visibly rolls its grip rather than flicking to the other side of the handle. */
  if (prev != null) {
    const d = Math.atan2(Math.sin(bp - prev), Math.cos(bp - prev));
    bp = Math.abs(d) < 0.03 ? prev : prev + Math.max(-ROLL_STEP, Math.min(ROLL_STEP, d));
  }
  ROLLS.set(id, bp);
  return b.copy(u).multiplyScalar(Math.cos(bp)).addScaledVector(r, Math.sin(bp)).clone();
}
let CUR_BODY = null;
/* a hand round a rod at station `sAt` (metres from the base along the axis); `back`: the back of
   the hand's preferred direction (the roll is then chosen for the arm, chooseBack); theta: how far
   the handle leans across the palm from the knuckle row (radians: a power grip lays a handle
   about 25° off the knuckles, from the heel of the hand to the base of the index); thumb: along
   the top of the handle on the back's side, from 1.5 to 6 cm ahead */
/* where each hold sat on the blank last frame, so a hand that changes station slides there */
const STATION = new Map();
function wrapHold(rod, shapes, sAt, back, { theta = 0.75, top = null, stem = null, between = null, thumbPoint = null, pose = 'wrap', roles = null, hand = 0, id = null, fixed = false } = {}) {
  const axis = rod.axis;
  /* The hand SLIDES to a new station; it does not appear at it. A hold's station can step in one
     frame (the pole's second hand coming up for the lift, the crank hand taking the butt for a
     cast, a strike changing the pose): the anchor the hand is placed from moves at 0.7 m/s,
     so the hand walks the handle instead of jumping along it. A hold seen for the first time
     starts where it asks for. */
  if (id) {
    const prev = STATION.get(id);
    if (prev != null) sAt = prev + clamp(sAt - prev, -0.7 / 60, 0.7 / 60);
    STATION.set(id, sAt);
  }
  const at = new THREE.Vector3().copy(rod.base).addScaledVector(axis, sAt);
  if (hand && !fixed) back = chooseBack(id || (hand > 0 ? 'R' : 'L'), axis, back.clone().normalize(), at, theta, hand, CUR_BODY);
  // The thumb lies along the top of the handle, the face a quarter turn from the palm's toward
  // the thumb's side (a hand on the right of the handle: the palm on its right face, the fingers
  // round under it, the thumb on top)
  if (!top) top = new THREE.Vector3().crossVectors(axis, back).multiplyScalar(-(hand || 1)).normalize();
  const R = rod.surfaceR ? rod.surfaceR(sAt) : 0.014;
  // the fingers close on the handle and (on a baitcaster) its trigger — the turned seat is part
  // of the handle's own profile; the reel itself they only keep clear of, its stem passing
  // between two fingers (the hand is slid along until it does, in reach())
  const HOLDS = ['rod', 'trigger'];
  const hold = shapes.filter((q) => HOLDS.includes(q.n));
  const h = { at, base: rod.base.clone(), rod: axis.clone(), back: back.clone().normalize(), theta, r: R, pose, shapes: hold, clear: shapes.filter((q) => !HOLDS.includes(q.n)), roles, id };
  if (stem) { h.stem = stem.clone(); h.between = between || [1, 2]; }
  if (thumbPoint) h.thumbT = { point: thumbPoint.clone(), press: true };
  else if (top) {
    const u = top.clone().addScaledVector(axis, -top.dot(axis)).normalize();
    const rT = 0.0092;
    const p = at.clone().addScaledVector(axis, 0.012), q = at.clone().addScaledVector(axis, 0.055);
    p.addScaledVector(u, (rod.surfaceR ? rod.surfaceR(sAt + 0.012) : R) + rT);
    q.addScaledVector(u, (rod.surfaceR ? rod.surfaceR(sAt + 0.055) : R) + rT);
    h.thumbT = { line: [p, q], press: true };
  }
  // the old pair of directions, for methods that blend holds themselves (sea's thumb move)
  h.thumb = axis.clone(); h.palm = h.back.clone().negate();
  return h;
}
/* where a named part of the reel sits along the rod (its shape's centre) */
function partAt(shapes, name) {
  const s = shapes.find((q) => q.n === name);
  if (!s) return null;
  return (s.c || s.a).clone();
}

function holdsFor0(rod, kind, body, opts = {}) {
  const { lift = 0, lineHand = null, cast = false } = opts;
  CUR_BODY = body;
  const axis = rod.axis;
  const rup = GV[3].copy(UP).addScaledVector(axis, -axis.y).normalize();       // the rod's up
  const rright = GV[4].crossVectors(axis, rup).normalize();                    // the rod's right
  // a rod at rest also points up: only a rod cocked BACK over the shoulder (a cast, a lift) or
  // one that is being led in counts, not every rod held at an angle
  const fwdA = body && body.fwd ? axis.x * body.fwd.x + axis.z * body.fwd.z : 1;
  const cocked = clamp((axis.y - 0.45) / 0.35, 0, 1) * clamp(0.25 - fwdA * 1.6, 0, 1);
  // after a cast the rod comes down fast, but the hands are not snapped back to the middle of the
  // picture: the cocked share lets go over about a second (the lure is still in the air)
  const raw = Math.max(leadNow, clamp((lift - 0.05) / 0.3, 0, 1), cocked);
  // the hands leave the picture's lower centre over about a fifth of a second and come back
  // over a second: a rod jigged up and down (the ice) crosses this several times a second, and
  // a step change here moves the whole rod — and both hands — sideways in one frame
  boxHeld += clamp(raw - boxHeld, -1 / 70, 1 / 12);
  boxNow = boxHeld;
  const out = { right: null, left: null };
  // what the arms must keep their sleeves out of: the blank near the hands, the reel's body
  // and its crank knob. Both hands legitimately touch these, the forearms do not.
  // the rod from its butt end to just past the foregrip, with the rear grip's radius
  const handleLen = kind === 'pole' ? 0.45 : kind === 'fly' ? 0.05 : kind === 'conv' ? 0.38 : 0.27;
  const avoid = { p: new THREE.Vector3().copy(rod.base), d: new THREE.Vector3().copy(axis), r: kind === 'pole' ? 0.014 : 0.019, from: -handleLen, to: 0.55, spheres: [] };
  const shapes = rod.shapes ? rod.shapes([]) : [];
  avoid.shapes = shapes;
  /* the cranking hand: a fist round the knob whose wrist is rolled by the crank's own axle.
     The knob's position comes from the crank, so the hand rides the circle with it; the palm
     direction is taken in the hand's rotating frame, so the back of the hand turns as it winds
     (a fixed palm direction left the wrist staring at the same point while the arm swung). The
     fingers close on the knob itself (its shape), never through it or the crank arm. */
  /* The cranking hand on the reel's knob.

     A knob is held in one of two ways, and which one is decided by how big it is:
       a power knob (a sea reel's 27 mm barrel, an 18 mm paddle) is taken in the whole fist, the
       knob in the palm's channel and all four fingers closed round it, the thumb laid over the
       top — the grip you can wind a 10 kg fish in with;
       a small knob (a fly reel's 12 mm barrel, an ice reel's 8 mm one) is pinched between the
       thumb's pad and the pads of the index and middle fingers, the ring and little finger
       curled out of the way — the grip you trot line in with.
     In both cases the hand is only placed roughly here; the fit then settles the knob into the
     hand (search 'free'), so the palm and every finger end up on the knob's real surface rather
     than beside it. The hand rides the crank's circle and rolls with it (the knob turns in the
     fingers, which is why the knob is a free-turning part on its stem). */
  const knob = () => {
    const reel = rod.reel;
    reel.handle.updateWorldMatrix(true, true);
    const at = new THREE.Vector3().copy(reel.knobLocal).applyMatrix4(reel.handle.matrixWorld);
    const hq = reel.handle.getWorldQuaternion(new THREE.Quaternion());
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(hq).normalize();
    if (ax.dot(axis) < 0 && Math.abs(ax.dot(axis)) > 0.9) ax.negate();
    // the axle points out of the reel, toward the knob's side
    const rq = reel.group.getWorldQuaternion(new THREE.Quaternion());
    const outA = new THREE.Vector3(1, 0, 0).applyQuaternion(rq);
    if (ax.dot(outA) < 0) ax.negate();
    // the hand holds the KNOB; the crank arm it is bolted to is something the fingers must stay
    // off, not something to rest on (a finger lying along the arm satisfied the fit while its
    // middle segment bridged the knob)
    const ks = shapes.filter((q) => q.n === 'knob');
    const kn = ks[0];
    const h = { at, pose: 'crank', shapes: ks, clear: shapes.filter((q) => q.n !== 'knob' && q.n !== 'paddle'),
      crank: true, search: 'free', range: 0.03, mayCurl: true, id: 'L:knob' };
    // the knob's own size: a box knob by its smaller half-width, a barrel by its radius
    const kr = kn ? (kn.t === 'box' ? Math.min(kn.h[0], kn.h[2]) : kn.r) : 0.006;
    // the knob's long axis and its two ends (a barrel runs along the crank's axle, a paddle
    // across it) — the hand closes across that axis, and the thumb lies along it
    const kA = kn && kn.t === 'cyl' ? kn.b.clone().sub(kn.a).normalize() : kn && kn.t === 'box'
      ? new THREE.Vector3(0, 1, 0).applyQuaternion(reel.knobG ? reel.knobG.getWorldQuaternion(new THREE.Quaternion()) : hq) : ax.clone();
    const kC = kn && kn.t === 'cyl' ? kn.a.clone().lerp(kn.b, 0.5) : kn && kn.c ? kn.c.clone() : at.clone();
    const kLen = kn && kn.t === 'cyl' ? kn.a.distanceTo(kn.b) : kn && kn.t === 'box' ? kn.h[1] * 2 : 0.02;
    h.at = kC;
    h.r = kr;
    // the fist's channel runs across the knob; the back of the hand faces away from the reel's
    // body, so the fingers close on the knob's far side and nothing reaches into the reel
    const y = GV[9].copy(rup).addScaledVector(ax, -rup.dot(ax));
    if (y.lengthSq() < 1e-6) y.copy(rup);
    y.normalize();
    const x = new THREE.Vector3().copy(kA);
    if (x.dot(ax) < 0 && Math.abs(x.dot(ax)) > 0.5) x.negate();
    h.yAx = y.clone(); h.xAx = x.addScaledVector(y, -x.dot(y)).normalize().clone();

    h.knobKind = reel.knobKind === 'T' ? 'T' : 'barrel';
    if (kr >= 0.0085) {
      /* a power knob: the fist closes on it. Only as many fingers as fit along it hold it —
         a 20 mm barrel is two fingers wide — and the rest curl in against the palm beside it,
         which is what a hand on a short knob really does. */
      /* only as many fingers as fit along the knob hold it, and they are the ones in the MIDDLE
         of the hand: a 20 mm barrel takes the middle and ring fingers, with the index and little
         curling in at its ends — which is where a hand really closes on a power knob. Putting
         the index on it instead left its middle segment bridging the knob's end by 18 mm. */
      const nHold = Math.min(4, Math.max(2, 1 + Math.round(kLen / 0.019)));
      const order = [1, 2, 0, 3];                       // middle, ring, index, little
      const on = new Set(order.slice(0, nHold));
      h.roles = [0, 1, 2, 3].map((i) => (on.has(i) ? 'wrap' : 'curl'));
      h.palmWant = 0.8;
      const e0 = kC.clone().addScaledVector(kA, -kLen * 0.25), e1 = kC.clone().addScaledVector(kA, kLen * 0.25);
      h.thumbT = { line: [e0.addScaledVector(y, kr + 0.009), e1.addScaledVector(y, kr + 0.009)], press: true };
    } else {
      /* A small knob (a spinning reel's T-knob, a fly reel's, an ice reel's) is taken in the
         fist with the knob in the palm's channel and the thumb over its end — the same hold as
         a power knob, scaled down. A two-finger pinch put the pads 50 mm off it and left the
         hand hanging open beside the reel, which is not how anyone winds. */
      h.roles = ['wrap', 'wrap', 'curl', 'curl'];
      h.palmWant = 0.7;
      const e0 = kC.clone().addScaledVector(kA, -kLen * 0.3), e1 = kC.clone().addScaledVector(kA, kLen * 0.3);
      h.thumbT = { line: [e0.addScaledVector(y, kr + 0.008), e1.addScaledVector(y, kr + 0.008)], press: true };
    }
    h.thumb = h.xAx.clone(); h.palm = h.yAx.clone().negate();
    return h;
  };
  /* The hand that flips the bail. It is the cranking hand: it lets go of the knob, comes over
     the front of the reel and pushes the wire over with the pads of the index and middle
     fingers, then goes back to the knob. The hold puts those two pads ON the wire (the fit's
     'pad' role) with the rest of the hand curled and clear of the rotor and the spool; `at` is
     the wire itself, so wherever the mode has pushed the bail to, the fingers are on it. */
  out.bailHold = () => {
    const reel = rod.reel;
    if (!reel || !reel.bailPoint) return null;
    const bp = reel.bailPoint(new THREE.Vector3());
    const rq = reel.group.getWorldQuaternion(new THREE.Quaternion());
    const outA = new THREE.Vector3(1, 0, 0).applyQuaternion(rq);        // out of the reel's handle side
    const up = GV[9].copy(rup).clone();
    const h = {
      at: bp, pose: 'pinch',
      // the wire is what the pads land on; the reel's housing and the rod are what the hand must
      // not reach into. The spool and the rotor are deliberately NOT in that list: the bail sits
      // a couple of millimetres off the spool's lip, and a finger flipping it brushes them.
      shapes: shapes.filter((q) => q.n === 'bail'),
      clear: shapes.filter((q) => q.n === 'body' || q.n === 'rod' || q.n === 'stem'),
      roles: ['pad', 'pad', 'curl', 'curl'], palmWant: 0, id: 'L:bail',
      thumbT: { point: bp.clone().addScaledVector(up, 0.030), press: false },
      xAx: outA.clone(), yAx: up.clone()
    };
    h.thumb = h.xAx.clone(); h.palm = h.yAx.clone().negate();
    return h;
  };
  if (rod.reel && rod.reel.knobLocal) {
    rod.reel.handle.updateWorldMatrix(true, true);
    const k = new THREE.Vector3().copy(rod.reel.knobLocal).applyMatrix4(rod.reel.handle.matrixWorld);
    avoid.spheres.push({ c: new THREE.Vector3().copy(rod.reelMount), r: 0.052 });
    avoid.spheres.push({ c: k, r: 0.03 });
  }
  // the angler's chest, as a sphere the solution keeps the hands out of
  if (body && body.neck) {
    avoid.chest = { c: new THREE.Vector3().copy(body.neck).add(new THREE.Vector3(0, -0.22, 0)), r: 0.15 };
    avoid.seat = new THREE.Vector3().copy(rod.reelMount).addScaledVector(axis, -0.03);
    avoid.butt = new THREE.Vector3().copy(rod.base).addScaledVector(axis, -handleLen);
  }
  out.avoid = avoid;
  /* The capsules an arm must not pass through, in world space, built fresh every frame:
       the chest and belly  from the neck down to the seat, two capsules (fat at the chest,
                            slimmer at the waist)
       the rod              its handle, as a capsule of the grip's own radius
       the reel             a capsule across its body
     The other arm's two bones are added by createBody's solve() once the first arm is solved,
     because only then are they known for this frame. */
  if (body && body.neck) {
    const hip = LOWER.has ? LOWER.hip : GV[10].copy(body.neck).add(new THREE.Vector3(0, -0.62, 0));
    const chest2 = GV[10].copy(body.neck).addScaledVector(body.fwd, 0.02).add(new THREE.Vector3(0, -0.30, 0));
    avoid.caps = [
      { a: body.neck.clone().add(new THREE.Vector3(0, -0.03, 0)), b: chest2.clone(), r: 0.135, w: 420, w2: 320 },
      { a: chest2.clone(), b: hip.clone(), r: 0.115, w: 380, w2: 280 }
    ];
    if (rod.reelMount) {
      const rm = GV[10].copy(rod.reelMount);
      const side1 = new THREE.Vector3(1, 0, 0).applyQuaternion(body.rodQ || RODQ0).multiplyScalar(0.05);
      avoid.caps.push({ a: rm.clone().add(side1), b: rm.clone().sub(side1), r: 0.045, w: 260, w2: 200, hand: true });
    }
    // the handle, as the sleeve sees it (thin, so a jigging butt can still lie under the forearm)
    const hb = GV[10].copy(rod.base).addScaledVector(axis, -handleLen), hf = GV[11].copy(rod.base).addScaledVector(axis, 0.18);
    avoid.caps.push({ a: hb.clone(), b: hf.clone(), r: 0.016, w: 160, w2: 90, hand: true });
  }
  // the rod's orientation this frame: the frame a crank hold's grip is remembered in
  if (body) { RODM.makeBasis(rright, rup, GV[10].crossVectors(rright, rup)); body.rodQ = (body.rodQ || new THREE.Quaternion()).setFromRotationMatrix(RODM); }
  // the hand that is not on the rod (it may let go while a fish is led in, see solve())
  out.free = 'left';                               // the left hand is the one that cranks
  // how far along the blank a point is, from the front of the rear grip
  const along = (p) => GV[5].copy(p).sub(rod.base).dot(axis);
  // where the reel's seat sits along the blank
  const seatS = rod.reelMount ? along(rod.reelMount) : 0;
  const side = (r, u) => GV[6].copy(rright).multiplyScalar(r).addScaledVector(rup, u).clone();
  if (kind === 'pole') {
    /* 台钓, as the user holds it:
       REST — the right hand is on the pole with the 虎口 (the web between thumb and index) and
       the THUMB facing back toward the angler's own face, and the four fingers wrapping round
       the blank from the side. That is `theta` mirrored (`-0.7`): the handle lies across the
       palm from the web toward the heel, so the thumb comes back along the blank toward the
       player instead of pointing up the rod.
       CAST — one handed. The left hand stays off the pole while the rod is swung.
       STRIKE / 提竿 — the left hand comes up ABOVE the right, further along the blank toward
       the tip, its four fingers pointing across (to the right), the thumb straight forward and
       the web forward: the same grip as the right hand's, mirrored, and higher up. */
    const sR = -0.12 - 0.03 * lift;
    out.right = wrapHold(rod, shapes, sR, side(0.78, 0.62), { hand: 1, id: 'R:pole', theta: -0.7 });
    const kL = clamp((lift - 0.04) / 0.35, 0, 1);
    if (kL > 0.001 && !opts.cast) {
      // above the right hand: further along the blank toward the tip
      const sL = sR + 0.16 + 0.03 * kL;
      const h = wrapHold(rod, shapes, sL, side(-0.78, 0.62), { hand: -1, id: 'L:pole', theta: 0.7 });
      h.lift = kL;
      out.left = h;
    }
    return out;
  }
  if (kind === 'spin' || kind === 'inline') {
    // right hand round the handle at the reel: the stem between the middle and ring fingers, the
    // thumb along the top, the back of the hand up and to the right; the reel hangs below the
    // fingers, so from the eye it is seen under the hand, not hidden by it
    const stem = partAt(shapes, 'stem') || rod.reelMount;
    const sh = along(stem);
    if (kind === 'inline') {
      /* An ice rod is 0.86 m of blank on a 16 cm cork handle with a tiny inline reel hung at the
         front of it. You do not put the reel's stem between your fingers as you would on a
         spinning rod — there is no room: the fist closes on the cork BEHIND the seat, the reel
         hangs just ahead of the hand where the other hand can reach its knob, and the index lies
         forward along the blank, which is how a short jigging rod is held and how the bite is
         felt. The reel's body is something to keep clear of, not to hold. */
      out.right = wrapHold(rod, shapes, sh - 0.085, side(0.7, 0.72), { hand: 1, id: 'R:ice', top: side(0.25, 0.97), roles: ['point', 'wrap', 'wrap', 'wrap'] });
    } else {
      /* A spinning reel, held as the user holds one: the right hand closes on the REEL at its
         foot, the index and middle fingers ABOVE the reel and the ring and little fingers
         BELOW it, the stem running between the two pairs, the thumb wrapping round the near
         side. The hand is at the foot of the reel (not up the handle), so the reel is clamped
         between the fingers rather than hanging from them. */
      out.right = wrapHold(rod, shapes, sh - 0.028, side(0.70, 0.71), { hand: 1, id: 'R:spin', stem, between: [1, 2], theta: -0.62 });
    }
    // a cast or a lifted rod is a two-handed move: the cranking hand leaves the knob and takes
    // the butt behind the rod hand, which also keeps it out of the picture's lower centre
    // an ice rod is 0.86 m long and is never cast: the second hand stays on the reel, jigging
    // the rod up and down with the first. Only a rod that is really swung takes two hands.
    if (kind !== 'inline' && knobOff(boxNow, rod)) out.left = wrapHold(rod, shapes, sh - lerp(0.12, 0.19, boxNow), side(-0.75, 0.55), { hand: -1, id: 'L:butt' });
    else out.left = knob();                                // the left hand cranks, below the reel
    return out;
  }
  if (kind === 'bait') {
    /* A baitcaster is PALMED, which is the grip the user described: the reel's left side plate
       lies in the palm, the hand above the blank rather than under it; the index hooks down
       round the trigger under the seat with the middle finger beside it; the ring and little
       fingers close under the foregrip behind them; and the thumb comes over the top onto the
       spool, where it brakes the cast and throws the clutch. Two fingers above the reel's
       centre line, two below, the rod running out through the web — a pistol in the hand.
       The roll is fixed (`fixed`), not solved for the elbow: this grip is defined by the palm
       being ON the side plate, and letting the arm choose rolled the hand back under the blank. */
    const reel = rod.reel;
    const trig = shapes.find((q) => q.n === 'trigger');
    const tAt = trig ? trig.a.clone() : rod.reelMount.clone();
    const tS = along(tAt);
    let thumbP = null;
    if (reel && reel.spool) {
      /* The thumb's pad goes on the near EDGE of the spool, just behind the thumb bar — where a
         thumb really sits on a baitcaster, and where it brakes the cast by touching the line on
         the spool. The top of the spool's centre, which this used to aim at, is 56 mm above the
         blank and a thumb on a fist under the reel seat cannot reach it: it ended up waving in
         the air 40 mm away. The near edge is on the palm's own side of the reel. */
      reel.group.updateWorldMatrix(true, true);
      const sp = reel.spool.getWorldPosition(new THREE.Vector3());
      const rl = reel.lineOnSpool ? reel.lineOnSpool() : 0.0128;
      // the reel's own across-axis, toward the hand (the palming plate's side)
      const across = new THREE.Vector3(1, 0, 0).applyQuaternion(reel.group.getWorldQuaternion(new THREE.Quaternion()));
      if (across.dot(rright) > 0) across.negate();
      // pressed: the mode's thumb (0..1) pushes the pad down onto the spool and the clutch bar
      const press = (opts.thumbPress || 0) * 0.005;
      thumbP = sp.addScaledVector(rup, rl * 0.72 - press).addScaledVector(across, 0.0135).addScaledVector(axis, -0.004);
    }
    // the RIGHT hand palms the reel (a pistol grip, the thumb above it); the LEFT hand cranks
    const h = wrapHold(rod, shapes, tS + 0.002, side(0.47, -0.88), {
      theta: -0.7, fixed: true, hand: 1, id: 'R:palm',
      stem: GV[7].copy(rod.base).addScaledVector(axis, tS).clone(), between: [0, 1],
      top: side(0.30, 0.95), thumbPoint: thumbP,
      roles: ['hook', 'wrap', 'wrap', 'wrap'] });
    h.castSide = true;
    out.right = h;
    out.left = knobOff(boxNow, rod)
      ? wrapHold(rod, shapes, seatS - 0.17, side(-0.8, 0.45), { hand: -1, id: 'L:butt' })
      : knob();
    return out;
  }
  if (kind === 'conv') {
    /* Jigging: the RIGHT hand is on the foregrip with the thumb resting ABOVE the reel — over
       the drum, hovering, not touching it — which is the same pistol hold as the baitcaster,
       scaled up to a 300-class reel. The LEFT hand cranks. */
    /* The thumb rests on top of the foregrip, its pad a few millimetres proud of the cork and
       reaching on toward the reel — a thumb on the blank, not one stretched 8 cm up to the
       drum (which dragged the whole hand off the rod when the fit tried to reach it). */
    const fgS = seatS + 0.13;
    const thumbAbove = new THREE.Vector3().copy(rod.base).addScaledVector(axis, fgS + 0.045)
      .addScaledVector(rup, (rod.surfaceR ? rod.surfaceR(fgS + 0.045) : 0.015) + 0.0095);
    out.right = wrapHold(rod, shapes, fgS, side(0.8, -0.35), {
      hand: 1, id: 'R:fore', theta: -0.6, top: side(0.15, 0.99),
      thumbPoint: thumbAbove, roles: ['point', 'wrap', 'wrap', 'wrap'] });
    out.left = knobOff(boxNow, rod)
      ? wrapHold(rod, shapes, seatS - 0.16, side(-0.8, 0.45), { hand: -1, id: 'L:butt' })
      : knob();
    return out;
  }
  if (kind === 'fly') {
    // right hand round the cork, thumb along its top, web to the tip; the reel hangs below the
    // butt behind the hand
    out.right = wrapHold(rod, shapes, seatS + 0.115, side(0.75, 0.62), { hand: 1, id: 'R:fly' });
    // cranking the fly reel: the LEFT hand goes to its handle (the right never leaves the cork)
    if (opts.crankFly) { out.left = knob(); return out; }
    // the line hand belongs to the body, not to the rod: by the belt, left of the reel, whatever
    // the casting arm does. The method's own point is used when it is within reach of that.
    const br = body && body.right ? body.right : rright, bf = body && body.fwd ? body.fwd : axis;
    const fallback = new THREE.Vector3().copy(rod.base).addScaledVector(br, -0.14).addScaledVector(bf, 0.07).add(new THREE.Vector3(0, -0.035, 0));
    // the method's own line-hand point is used as long as it is somewhere an arm can be: a
    // strip takes the hand the better part of half a metre back, and a 0.2 m limit made the
    // hold flick between the strip and the fallback in the middle of every pull
    const lp = lineHand && isFinite(lineHand.x) && lineHand.distanceTo(fallback) < 0.6 ? lineHand : fallback;
    // the line hand: fingers forward and a little up, palm turned toward the line (right and
    // down), the back of the hand to the upper left, so the forearm runs back along the body at
    // the hand's height and is seen joining it. The line is pinched between the thumb's pad and
    // the side of the index's middle segment (the pose's own contact point).
    const palm = GV[6].copy(br).multiplyScalar(0.55).addScaledVector(UP, 0.80).normalize();
    const z = GV[7].copy(bf).multiplyScalar(0.92).addScaledVector(UP, 0.38);
    z.addScaledVector(palm, -z.dot(palm)).normalize();
    const y = GV[8].copy(palm).negate();
    const hx = new THREE.Vector3().crossVectors(y, z).normalize();
    /* The line hand. On the pull its fingers are closed on the line; on the reach forward they
       open and the line slides through them, which is what a strip looks like. The pose change
       is eased like any other (arms_slimshi), so the fingers open and close rather than snap. */
    /* The line hand, as a fly fisher holds it: on the pull the whole hand is a FIST round the
       line (not a two-finger pinch); on the reach forward it opens and the line slides through
       the fingers to take a fresh hold. When the reel is being cranked instead, this same hand
       is on the reel's handle — the rod hand never leaves the cork. */
    out.left = { at: lp.clone(), yAx: y.clone(), xAx: hx, thumb: hx.clone(), palm: y.clone().negate(),
      pose: opts.crankFly ? 'crank' : opts.lineOpen ? 'open' : 'grip', r: opts.crankFly ? 0 : 0.006, id: 'L:line' };
    return out;
  }
  return out;
}

/* where the rod's base (the front of the rear grip) is held, relative to the eye and the
   body's yaw: reel rods in front of the belly a little to the right of centre (the left hand
   has to reach the crank), poles out to the right. [right, up, forward] in metres */
export const HOLD = {
  // no hands are drawn: every rod's butt sits just right of the centre line and low, so the
  // blank rises from the bottom of the picture a little right of centre and points where it
  // fishes, with the float, lure or fish above and left of it rather than behind it
  pole: [0.11, -0.22, 0.5], spin: [0.1, -0.25, 0.5], inline: [0.09, -0.27, 0.44], fly: [0.1, -0.24, 0.47],
  bait: [0.1, -0.26, 0.5], conv: [0.11, -0.27, 0.46]
};
const hbT = new THREE.Vector3(), hbQ = new THREE.Quaternion(), V3 = new THREE.Vector3();
/* how far the current method is into leading a fish in (set by holdBase each frame) */
let leadNow = 0;
/* how hard the lower-centre box is being kept clear this frame: full while a fish is led in,
   while the pole is lifted or a cast is swung, and not at all when the rod is held low */
let boxNow = 0, boxHeld = 0;
/* Whether the cranking hand has LET GO of the knob to take the butt for a two-handed move.
   It is a latch, not a threshold: a rod being lifted and dropped (jigging) crosses any single
   threshold several times a second, and a hand that jumps between the knob and the butt at that
   rate is the worst popping in the game. It lets go above 0.6 and takes the knob again below
   0.3, and nothing happens in between. */
let offKnob = false, offRod = null;
function knobOff(x, rod) {
  // a fresh rod (a new swim, a changed method) starts the latch where the rod already is,
  // instead of flipping it on the first frame and throwing the hand across the reel
  if (rod !== offRod) { offRod = rod; offKnob = x > 0.45; }
  if (offKnob ? x < 0.3 : x > 0.6) offKnob = !offKnob;
  return offKnob;
}
/* Where the rod's base sits. Two rules beyond the plain offset:
   - the hands follow the head, so lifting the rod does not drop them out of sight;
   - whatever the pose, the base is kept inside the frame with a margin, because a view model
     that leaves the screen reads as a bug however correct its physics. */
export function holdBase(cam, yaw, kind, out, { axis = null, grip = 0, lead = 0 } = {}) {
  const h = HOLD[kind] || HOLD.spin;
  leadNow = clamp(+lead || 0, 0, 1);
  /* The offset lives in the camera's own frame (its pitch, every yaw and its roll), so the butt
     is fixed to the view: it used to be built from the body's yaw and 85% of the pitch, with no
     roll, so every boat roll, fight re-framing and shake moved the rod across the picture. */
  hbT.set(h[0], h[1], -h[2]);
  // a rod swung up past vertical (the back cast) is held beside the head, not in front of the
  // face: the base drops and moves out to the casting side as the rod tilts back
  let back = 0;
  if (axis && !grip) {
    const fwdA = -Math.sin(yaw) * axis.x - Math.cos(yaw) * axis.z;
    back = clamp((axis.y - 0.55) / 0.4, 0, 1) * clamp(1 - fwdA * 2, 0, 1);
    if (back > 0) { hbT.x += 0.12 * back; hbT.y -= 0.14 * back; hbT.z += 0.08 * back; }
  }
  hbQ.copy(cam.quaternion).invert();
  // when the hand is a long way back down the blank (a pole), keep THAT point in frame, not
  // the base: the rod swings the butt out of sight otherwise
  if (axis && grip) hbT.addScaledVector(V3.copy(axis).applyQuaternion(hbQ), grip);
  const d = Math.max(0.12, -hbT.z);
  const halfV = THREE.MathUtils.degToRad(cam.fov) * 0.5, halfH = Math.atan(Math.tan(halfV) * cam.aspect);
  const limV = Math.tan(halfV * 0.9) * d, limH = Math.tan(halfH * 0.92) * d;
  // a spinning or ice reel hangs under the rod with its crank: lift the base just enough that
  // the cranking hand stays at the frame's bottom edge (a larger lift would raise the rod hand
  // above the shoulder and swing the forearm across the picture)
  // a baitcaster is palmed from above: its base may sit a little below the frame (the palming
  // hand and the reel are above it), so the left forearm comes in low instead of across the
  // middle of the picture; a fly rod's base sits higher, so the line hand beside it (and the
  // forearm behind that hand) is in the picture, not just a glove at the bottom edge
  // a fist on the handle is taller than the old palm-on-the-blank hand: every rod sits lower, so
  // the hands and the reel ride the bottom edge instead of standing in the middle of the picture
  const hang = { spin: 0.0, inline: 0.0, bait: -0.05, fly: 0.07 }[kind] || 0;
  /* What hangs BELOW the base has to stay in the picture too. On a spinning or ice rod the reel
     and the hand that cranks it sit about 9 cm under the blank, so clamping the base to the
     frame's edge still put that hand off the bottom of the screen on a steep cast. */
  const under = { spin: 0.085, inline: 0.075, fly: 0.06 }[kind] || 0;
  const yLo = Math.min(-limV + hang + under, limV * 0.3), xLim = limH * (1 + back);
  // a rod cocked back used to be allowed to drop its base below the frame's edge; the cranking
  // hand hangs ~90 mm under the base, so on a hard cast it went off the bottom of the picture.
  // The base now stays inside the frame whatever the rod is doing — the cast still moves the
  // hands out to the casting side, which is what keeps them off the fish.
  hbT.y = clamp(hbT.y, yLo, limV);
  hbT.x = clamp(hbT.x, -xLim, xLim);
  // leading a fish in (lead 0..1): with no hands to clear, the butt only eases a little further
  // right and up, so the blank leaves the lower centre where a fish at the angler's feet is
  if (leadNow > 0) {
    const l2 = clamp(leadNow / 0.5, 0, 1), L = l2 * l2 * (3 - 2 * l2);
    hbT.x += (Math.max(hbT.x, limH * 0.42) - hbT.x) * L;
    hbT.y += (Math.max(hbT.y, -limV * 0.62) - hbT.y) * L;
  }
  // a cocked or lifted rod (only measured while hands are drawn): out to the rod's side
  if (boxNow > 0.15 && leadNow <= 0) {
    const l2 = clamp(boxNow, 0, 1), L = l2 * l2 * (3 - 2 * l2);
    hbT.x += (limH * 0.95 - hbT.x) * L * 0.95;
    hbT.y += (Math.min(limV * 0.1, hbT.y + limV) - hbT.y) * L * 0.5;
    // a little further from the eye, so a hand at the frame's edge is not a wall of glove
    hbT.z -= 0.07 * L;
  }
  hbT.applyQuaternion(cam.quaternion);
  out.copy(cam.position).add(hbT);
  if (axis && grip) out.addScaledVector(axis, -grip);
  return out;
}

/* ---------- the lower body ----------
   Bib trousers, pac boots and the bucket seat live in lowerbody_slimshi.js; the game imports
   them from here. */
export { createLowerBody, BOOT_YAW } from './lowerbody_slimshi.js';
