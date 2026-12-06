/* Tackle: rods that bend, a line that hangs and swings, floats, lures, reels, the net
   and the weighing scale. Everything here is driven by physics state from the modes. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, damp, V } from './core_slimshi.js';

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

/* ---------- materials ---------- */

const MAT = {
  carbon: () => new THREE.MeshPhysicalMaterial({ color: 0x14181b, roughness: 0.32, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 }),
  carbonRed: () => new THREE.MeshPhysicalMaterial({ color: 0x4a1012, roughness: 0.3, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 }),
  gold: () => new THREE.MeshStandardMaterial({ color: 0xc9a050, roughness: 0.28, metalness: 1 }),
  chrome: () => new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.15, metalness: 1 }),
  gunmetal: () => new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.35, metalness: 0.85 }),
  eva: () => new THREE.MeshStandardMaterial({ color: 0x1b1d1e, roughness: 0.95 }),
  cork: () => new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.9 })
};

/* ---------- rod ---------- */

/* A rod is a tapered tube along a curve that keeps its length when it bends.
   pose(): base position and axis. load(): force at the tip (world). The bend follows a
   damped spring, so the rod overshoots and settles like carbon does. */
export function createRod(spec) {
  const {
    length = 5.4, butt = 0.013, tip = 0.0012, segs = 36, radial = 8,
    material = MAT.carbon(), guides = 0, reel = null, handle = 0.45, reelOnTop = undefined, stiffness = 1, tipColor = 0xd23c2c, joints = 5
  } = spec;
  const group = new THREE.Group();
  const ringCount = segs + 1;
  const pos = new Float32Array(ringCount * (radial + 1) * 3);
  const nor = new Float32Array(ringCount * (radial + 1) * 3);
  const uv = new Float32Array(ringCount * (radial + 1) * 2);
  const idx = [];
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  // vertex colour: the last 25 cm of a pole tip is painted so the angler can see it
  const col = new Float32Array(ringCount * (radial + 1) * 3);
  const tipC = new THREE.Color(tipColor);
  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const paint = s > 1 - 0.25 / length && ((Math.floor((1 - s) * length * 20)) % 2 === 0);
    for (let j = 0; j <= radial; j++) {
      const k = (i * (radial + 1) + j) * 3;
      const c = paint ? tipC : new THREE.Color(1, 1, 1);
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      uv[(i * (radial + 1) + j) * 2] = j / radial; uv[(i * (radial + 1) + j) * 2 + 1] = s * length;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  material.vertexColors = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  // handle / grip
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(butt * 1.35, butt * 1.5, handle, 14), spec.cork ? MAT.cork() : MAT.eva());
  grip.castShadow = true;
  group.add(grip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(butt * 1.55, butt * 1.4, 0.03, 14), MAT.gunmetal());
  group.add(cap);

  // a printed band near the grip
  const decalC = document.createElement('canvas'); decalC.width = 512; decalC.height = 64;
  {
    const x = decalC.getContext('2d');
    x.fillStyle = spec.decalBg || '#141a1e'; x.fillRect(0, 0, 512, 64);
    x.fillStyle = '#c9a050'; x.fillRect(0, 4, 512, 3); x.fillRect(0, 57, 512, 3);
    x.font = '600 30px "ZCOOL XiaoWei", Georgia, serif'; x.fillStyle = '#d9b870'; x.textBaseline = 'middle';
    x.fillText(spec.decal || 'FIDA', 20, 33);
    x.font = '22px Georgia, serif'; x.fillStyle = 'rgba(217,184,112,.8)'; x.fillText(spec.decalSub || '', 220, 34);
  }
  const decalT = new THREE.CanvasTexture(decalC); decalT.colorSpace = THREE.SRGBColorSpace; decalT.anisotropy = 8;
  decalT.wrapS = THREE.RepeatWrapping;
  const decal = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 18, 1, true), new THREE.MeshPhysicalMaterial({ map: decalT, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }));
  decal.rotation.order = 'XYZ';
  group.add(decal);
  // reel seat with two locking nuts (reel rods), gold ring at the butt
  let seat = null;
  if (reel) {
    seat = new THREE.Group();
    const sb = new THREE.Mesh(new THREE.CylinderGeometry(butt * 1.25, butt * 1.25, 0.11, 16), MAT.gunmetal());
    const n1 = new THREE.Mesh(new THREE.CylinderGeometry(butt * 1.5, butt * 1.5, 0.018, 18), MAT.gold());
    n1.position.y = -0.06;
    const n2 = n1.clone(); n2.position.y = 0.06;
    seat.add(sb, n1, n2);
    seat.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(seat);
  }
  const buttRing = new THREE.Mesh(new THREE.TorusGeometry(butt * 1.5, butt * 0.18, 6, 18), MAT.gold());
  group.add(buttRing);

  // joint rings (pole) or guides (reel rods): placed along the curve each frame
  const rings = [];
  const ringGeo = new THREE.TorusGeometry(1, 0.18, 6, 16);
  const nRings = guides || joints;
  for (let i = 0; i < nRings; i++) {
    const r = new THREE.Mesh(ringGeo, guides ? MAT.chrome() : MAT.gold());
    r.castShadow = true;
    const s = guides ? 0.22 + 0.78 * Math.pow((i + 1) / nRings, 1.25) : (i + 1) / (nRings + 1);
    r.userData.s = s;
    group.add(r);
    rings.push(r);
  }

  const P = Array.from({ length: ringCount }, () => new THREE.Vector3());
  const T = Array.from({ length: ringCount }, () => new THREE.Vector3());
  const rod = {
    group, mesh, length, P, T,
    base: new THREE.Vector3(), axis: new THREE.Vector3(0, 0.3, -1).normalize(),
    bendDir: new THREE.Vector3(0, -1, 0),
    bend: 0, bendVel: 0, target: 0, sideBend: 0,
    tipPos: new THREE.Vector3(), tipVel: new THREE.Vector3(),
    reelMount: new THREE.Vector3(), reel,
    pose(base, axis) { rod.base.copy(base); rod.axis.copy(axis).normalize(); },
    /* force: world vector pulling on the tip (newtons-ish, game units) */
    load(force, extra = 0) {
      // only the part of the pull across the rod bends it
      const along = force.dot(rod.axis);
      tmpA.copy(force).addScaledVector(rod.axis, -along);
      const mag = tmpA.length();
      if (mag > 1e-4) rod.bendDir.lerp(tmpA.multiplyScalar(1 / mag), 0.35).normalize();
      rod.target = clamp((mag * 0.085 + Math.max(0, along) * 0.01) / stiffness + extra, 0, 1.55);
    },
    update(dt) {
      // damped spring toward the static bend; carbon overshoots a little
      const k = 140 * stiffness, c = 2 * Math.sqrt(k) * 0.32;
      rod.bendVel += (k * (rod.target - rod.bend) - c * rod.bendVel) * dt;
      rod.bend += rod.bendVel * dt;
      rod.bend = clamp(rod.bend, -0.6, 1.7);
      rod.t = (rod.t || 0) + dt;
      const quiver = (rod.tremble || 0) > 0.4 ? Math.sin(rod.t * 63) * 0.012 * (rod.tremble - 0.4) + Math.sin(rod.t * 41) * 0.006 * (rod.tremble - 0.4) : 0;
      rod.bendShow = rod.bend + quiver;
      // integrate the curve: curvature grows toward the tip (fast-action blank)
      const n = segs, ds = length / n;
      const dir = tmpB.copy(rod.axis);
      const bd = tmpC.copy(rod.bendDir).addScaledVector(rod.axis, -rod.bendDir.dot(rod.axis)).normalize();
      if (!Number.isFinite(bd.x)) bd.set(0, -1, 0);
      const side = V[0].crossVectors(rod.axis, bd).normalize();
      P[0].copy(rod.base);
      let ang = 0;
      for (let i = 1; i <= n; i++) {
        const s = i / n;
        const dAng = (rod.bendShow != null ? rod.bendShow : rod.bend) * 2.2 * Math.pow(s, 1.6) / n;
        ang += dAng;
        tmpQ.setFromAxisAngle(side, ang);
        const d = V[1].copy(rod.axis).applyQuaternion(tmpQ);
        P[i].copy(P[i - 1]).addScaledVector(d, ds);
        T[i].copy(d);
      }
      T[0].copy(rod.axis);
      // rebuild the tube
      let k3 = 0;
      const up = V[2], nx = V[3], ny = V[4];
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const r = lerp(butt, tip, Math.pow(s, 0.85));
        up.set(0, 1, 0);
        if (Math.abs(T[i].dot(up)) > 0.95) up.set(1, 0, 0);
        nx.crossVectors(T[i], up).normalize();
        ny.crossVectors(nx, T[i]).normalize();
        for (let j = 0; j <= radial; j++) {
          const a = (j / radial) * Math.PI * 2;
          const cx = Math.cos(a), cy = Math.sin(a);
          const ox = nx.x * cx + ny.x * cy, oy = nx.y * cx + ny.y * cy, oz = nx.z * cx + ny.z * cy;
          pos[k3] = P[i].x + ox * r; pos[k3 + 1] = P[i].y + oy * r; pos[k3 + 2] = P[i].z + oz * r;
          nor[k3] = ox; nor[k3 + 1] = oy; nor[k3 + 2] = oz;
          k3 += 3;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      // handle sits behind the base
      grip.position.copy(rod.base).addScaledVector(rod.axis, -handle / 2 + 0.02);
      grip.quaternion.setFromUnitVectors(V[5].set(0, 1, 0), rod.axis);
      cap.position.copy(rod.base).addScaledVector(rod.axis, -handle + 0.01);
      cap.quaternion.copy(grip.quaternion);
      buttRing.position.copy(rod.base).addScaledVector(rod.axis, -handle + 0.03);
      buttRing.quaternion.setFromUnitVectors(V[5].set(0, 0, 1), rod.axis);
      if (seat) { seat.position.copy(rod.base).addScaledVector(rod.axis, 0.06); seat.quaternion.copy(grip.quaternion); }
      {
        // the decal sleeve sits on the blank a little above the grip
        const sAt = (spec.decalAt || 0.08) * n;
        const i0 = Math.floor(sAt);
        const rr = lerp(butt, tip, Math.pow(sAt / n, 0.85)) * 1.04;
        decal.position.lerpVectors(P[i0], P[Math.min(n, i0 + 1)], sAt - i0);
        decal.quaternion.setFromUnitVectors(V[5].set(0, 1, 0), T[Math.min(n, i0 + 1)]);
        decal.scale.set(rr, spec.decalLen || 0.14, rr);
      }
      for (const r of rings) {
        const f = r.userData.s * n;
        const i0 = Math.floor(f), i1 = Math.min(n, i0 + 1), t = f - i0;
        r.position.lerpVectors(P[i0], P[i1], t);
        const rr = lerp(butt, tip, Math.pow(r.userData.s, 0.85));
        if (guides) {
          // guide rings stand off the blank, under it, facing along the rod
          const tt = V[6].copy(T[i1]);
          r.scale.setScalar(Math.max(0.0035, rr * 2.1));
          r.quaternion.setFromUnitVectors(V[5].set(0, 0, 1), tt);
          V[7].set(0, -1, 0).addScaledVector(tt, -tt.y).normalize();
          r.position.addScaledVector(V[7], rr * 2.6);
        } else {
          r.scale.setScalar(rr * 1.06);
          r.quaternion.setFromUnitVectors(V[5].set(0, 0, 1), T[i1]);
        }
      }
      const prevTip = V[8].copy(rod.tipPos);
      rod.tipPos.copy(P[n]);
      if (dt > 0) rod.tipVel.subVectors(rod.tipPos, prevTip).multiplyScalar(1 / dt);
      rod.reelMount.copy(rod.base).addScaledVector(rod.axis, 0.06);
      if (reel) reel.place(rod.reelMount, rod.axis, reelOnTop);
    }
  };
  if (reel) group.add(reel.group);
  return rod;
}

/* ---------- reels ---------- */

export function spinningReel() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const gm = MAT.gunmetal(), ch = MAT.chrome();
  const foot = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.012, 0.07, 2, 0.004), gm);
  foot.position.set(0, -0.006, 0);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.07, 10), gm);
  stem.position.set(0, -0.045, 0.0);
  const housing = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), gm);
  housing.scale.set(0.75, 1, 1.05);
  housing.position.set(0, -0.09, 0.005);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.03, 20, 1, true), gm);
  rotor.material = gm.clone(); rotor.material.side = THREE.DoubleSide;
  rotor.rotation.x = Math.PI / 2; rotor.position.set(0, -0.09, -0.04);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 24), new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.9, roughness: 0.3 }));
  spool.rotation.x = Math.PI / 2; spool.position.set(0, -0.09, -0.065);
  const lineOnSpool = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0235, 0.018, 24), new THREE.MeshStandardMaterial({ color: 0xd8e6dc, roughness: 0.6 }));
  lineOnSpool.rotation.x = Math.PI / 2; lineOnSpool.position.copy(spool.position);
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0018, 6, 20, Math.PI), ch);
  bail.position.set(0, -0.09, -0.05);
  bail.rotation.set(0, Math.PI / 2, 0);
  const handle = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.05, 0.008), gm);
  arm.position.set(0, 0.025, 0);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.022, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 }));
  knob.rotation.z = Math.PI / 2; knob.position.set(0.012, 0.05, 0);
  handle.add(arm, knob);
  handle.position.set(0.026, -0.09, 0.005);
  body.add(foot, stem, housing, rotor, spool, lineOnSpool, bail, handle);
  body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.add(body);
  let spin = 0;
  return {
    group: g, handle, rotor, bail, spool, knobLocal: new THREE.Vector3(0.012, 0.05, 0),
    bailOpen: false,
    place(at, axis) {
      g.position.copy(at);
      g.quaternion.setFromUnitVectors(V[9].set(0, 0, -1), axis);
    },
    turn(rate, dt) {
      spin += rate * dt;
      handle.rotation.x = spin;
      rotor.rotation.y = spin * 5.2;
    },
    setBail(open) { this.bailOpen = open; bail.rotation.z = open ? -1.6 : 0; }
  };
}

export function conventionalReel() {
  const g = new THREE.Group();
  const gm = MAT.gunmetal();
  const gold = MAT.gold();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.085, 28), gold);
  drum.rotation.z = Math.PI / 2; drum.position.y = 0.055;
  const sides = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 28), gm);
  sides.rotation.z = Math.PI / 2;
  const s1 = sides.clone(); s1.position.set(0.047, 0.055, 0);
  const s2 = sides.clone(); s2.position.set(-0.047, 0.055, 0);
  const lineDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 28), new THREE.MeshStandardMaterial({ color: 0x3e8a5a, roughness: 0.7 }));
  lineDrum.rotation.z = Math.PI / 2; lineDrum.position.y = 0.055;
  const handle = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.07, 0.012), gm); arm.position.set(0, 0.035, 0);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }));
  knob.rotation.z = Math.PI / 2; knob.position.set(0.016, 0.07, 0);
  handle.add(arm, knob); handle.position.set(0.056, 0.055, 0);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.01), new THREE.MeshStandardMaterial({ color: 0xc23a2a, roughness: 0.4, metalness: 0.4 }));
  lever.position.set(-0.054, 0.08, 0.01); lever.rotation.x = -0.4;
  g.add(drum, s1, s2, lineDrum, handle, lever);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let spin = 0;
  return {
    group: g, handle, bailOpen: false, knobLocal: new THREE.Vector3(0.016, 0.07, 0),
    place(at, axis) {
      g.position.copy(at);
      g.quaternion.setFromUnitVectors(V[9].set(0, 0, -1), axis);
    },
    turn(rate, dt) { spin += rate * dt; handle.rotation.x = spin; lineDrum.rotation.x = spin * 3; },
    setBail(open) { this.bailOpen = open; lever.rotation.x = open ? 0.5 : -0.4; }
  };
}

/* ---------- line (verlet rope) ---------- */

/* The fishing line lives in line_slimshi.js (catenary rope of a known length, water entry,
   lying on the film, contact, eased shape). Re-exported here for the modes that import it. */
export { createLine } from './line_slimshi.js';

/* A short straight line between two points (float to hook, leader). */
export function createLeader(color = 0xdfe8e2, opacity = 0.55) {
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(6);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  mesh.frustumCulled = false;
  return {
    mesh,
    set(a, b) { arr[0] = a.x; arr[1] = a.y; arr[2] = a.z; arr[3] = b.x; arr[4] = b.y; arr[5] = b.z; geo.attributes.position.needsUpdate = true; }
  };
}

/* ---------- 台钓 float ---------- */

export const FLOAT = { tail: 0.16, segs: 10, body: 0.075, foot: 0.07 };

const SEP_MAT = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.5 });

/* float skins: the top eye is always the first colour (red on every real tail), then the two
   alternate down the tail, one colour per eye, a black ring between eyes */
export const FLOAT_SKINS = [
  { id: 'ry', zh: '红黄', en: 'Red / yellow', a: 0xe83a24, b: 0xf2d43a },
  { id: 'rg', zh: '红绿', en: 'Red / green', a: 0xe83a24, b: 0x3fd24a },
  { id: 'rw', zh: '红白', en: 'Red / white', a: 0xe83a24, b: 0xf2f0e6 },
  { id: 'ro', zh: '红橙', en: 'Red / orange', a: 0xd8241c, b: 0xff8a1e },
  { id: 'rb', zh: '红黑', en: 'Red / black', a: 0xe83a24, b: 0x1e1e1e }
];

export function createFloat(skinId = 'ry') {
  const g = new THREE.Group();
  // y = 0 is the joint between tail and body; the tail rises above it
  const segH = FLOAT.tail / FLOAT.segs;
  // 一目一色: every segment (目) carries its own colour, alternating, so a fish reading
  // "几目露出来" can count them at a glance. Counted from the top: the top eye is red.
  const skin = FLOAT_SKINS.find((s) => s.id === skinId) || FLOAT_SKINS[0];
  const RED = skin.a, YELLOW = skin.b;
  const colours = Array.from({ length: FLOAT.segs }, (_, i) => ((FLOAT.segs - 1 - i) % 2 === 0 ? RED : YELLOW));
  const tailMats = [];
  for (let i = 0; i < FLOAT.segs; i++) {
    const c = colours[i % colours.length];
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, emissive: c, emissiveIntensity: 0.08 });
    tailMats.push(m);
    // the tail tapers a little toward the tip, as a real hollow tail does
    const r0 = 0.0024 - 0.0005 * (i / FLOAT.segs), r1 = 0.0024 - 0.0005 * ((i + 1) / FLOAT.segs);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, segH * 0.86, 10), m);
    seg.position.y = segH * (i + 0.5);
    g.add(seg);
    // a short black ring between eyes, so each segment reads as its own band
    if (i < FLOAT.segs - 1) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.00005, r1 + 0.00005, segH * 0.14, 10), SEP_MAT);
      ring.position.y = segH * (i + 1);
      g.add(ring);
    }
  }
  // the top is capped black too, so the last eye ends cleanly
  { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0019, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), SEP_MAT); cap.position.y = FLOAT.tail; g.add(cap); }
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const r = Math.sin(Math.PI * Math.pow(t, 0.75)) * 0.0062 + 0.0018;
    prof.push(new THREE.Vector2(r, -FLOAT.body + t * FLOAT.body));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), new THREE.MeshPhysicalMaterial({ color: 0x3a2418, roughness: 0.25, clearcoat: 1 }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0066, 0.0066, 0.008, 16), new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.9, roughness: 0.3 }));
  band.position.y = -FLOAT.body * 0.35;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, FLOAT.foot, 6), MAT.carbon());
  foot.position.y = -FLOAT.body - FLOAT.foot / 2;
  g.add(body, band, foot);
  // the float seat (漂座) and three stopper beads (太空豆) on the line under it
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 }));
  seat.position.y = -FLOAT.body - FLOAT.foot - 0.004;
  g.add(seat);
  const beadMat = new THREE.MeshPhysicalMaterial({ color: 0xe8f0e0, roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.0014, 8, 6), beadMat);
    b.position.y = -FLOAT.body - FLOAT.foot - 0.014 - i * 0.004;
    g.add(b);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return {
    group: g, tailMats, segH,
    /* glow: night float (夜光漂) */
    // 夜光漂: at night the whole tail lights up, red eyes glowing warmer than yellow, the tip
    // brightest; the body stays dark so the lit segments read against black water
    setGlow(v) { tailMats.forEach((m, i) => {
      const c = new THREE.Color(colours[i % colours.length]);
      // a dark eye (red/black skin) glows a dim warm white at night, as luminous paint does
      const dark = c.r + c.g + c.b < 0.4;
      const tip = i === tailMats.length - 1 ? 1.35 : 1;
      // keep the glow below the point where tone mapping bleaches it: a red eye must still read
      // red at night (luminous tails glow their own hue), so the brightest channel stays near 1
      if (dark) m.emissive.setRGB(0.5, 0.45, 0.35); else m.emissive.copy(c);
      const peak = Math.max(c.r, c.g, c.b, 0.05), lum = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
      // bright hues (yellow, white) need less push than red to look equally lit
      const k = Math.min(1.25, 0.55 / Math.max(lum, 0.12)) / peak;
      m.emissiveIntensity = 0.08 + v * 0.95 * k * tip * (dark ? 0.5 : 1);
      // darken the albedo at night so the emissive hue, not lit paint, carries the colour
      m.color.copy(c).multiplyScalar(1 - 0.55 * v);
    }); },
    colours,
    tipLocal: new THREE.Vector3(0, FLOAT.tail, 0),
    footLocal: new THREE.Vector3(0, -FLOAT.body - FLOAT.foot, 0)
  };
}

/* ---------- hooks and weights ---------- */

export function hookMesh(size = 1) {
  const g = new THREE.Group();
  // shank, round bend and point, swept a little out of plane like a forged hook
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.012, 0), new THREE.Vector3(0, 0.0, 0), new THREE.Vector3(0, -0.008, 0.0012),
    new THREE.Vector3(0.0004, -0.0118, 0.005), new THREE.Vector3(0.0006, -0.0108, 0.0092), new THREE.Vector3(0.0005, -0.0055, 0.0108),
    new THREE.Vector3(0.0003, -0.0018, 0.0104)
  ].map((v) => v.multiplyScalar(size)));
  const tube = new THREE.TubeGeometry(curve, 28, 0.00072 * size, 6);
  // taper the wire to the point over the last fifth
  const pp = tube.attributes.position, segs = 29, rad = 7;
  for (let i = 0; i < segs; i++) {
    const u = i / (segs - 1), k = u > 0.8 ? 1 - (u - 0.8) / 0.2 * 0.85 : 1;
    const c = curve.getPointAt(Math.min(1, u));
    for (let j = 0; j < rad; j++) {
      const idx = i * rad + j; if (idx >= pp.count) continue;
      pp.setXYZ(idx, c.x + (pp.getX(idx) - c.x) * k, c.y + (pp.getY(idx) - c.y) * k, c.z + (pp.getZ(idx) - c.z) * k);
    }
  }
  tube.computeVertexNormals();
  const steel = MAT.chrome();
  const m = new THREE.Mesh(tube, steel);
  // the barb: a small sliver back from the point
  const barb = new THREE.Mesh(new THREE.ConeGeometry(0.00045 * size, 0.0024 * size, 4), steel);
  barb.position.set(0.0004 * size, -0.0042 * size, 0.0098 * size); barb.rotation.x = Math.PI + 0.55;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0016 * size, 0.00048 * size, 6, 14), steel);
  eye.position.y = 0.0136 * size; eye.rotation.y = Math.PI / 2;
  g.add(m, barb, eye);
  return g;
}

export function trebleHook(size = 1) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const h = hookMesh(size);
    h.rotation.y = (i / 3) * Math.PI * 2;
    g.add(h);
  }
  return g;
}

export function splitShot() {
  return new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0x8c9294, metalness: 0.7, roughness: 0.45 }));
}

/* ---------- lures ---------- */

function holo(color) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.05,
    iridescence: 0.9, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 600]
  });
}

/* A painted lure finish: dark back, foil flank with a scale pattern, pale belly, a stripe
   or spots, laid out with u along the body (0 tail, 1 nose) and v around it (0.5 = back). */
const lureSkins = new Map();
function lureSkin(key, { back, flank, belly, scales = true, stripe = null, spots = null, gill = true, foil = true }) {
  if (lureSkins.has(key)) return lureSkins.get(key);
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, belly); gr.addColorStop(0.2, belly); gr.addColorStop(0.36, flank); gr.addColorStop(0.47, back);
  gr.addColorStop(0.53, back); gr.addColorStop(0.64, flank); gr.addColorStop(0.8, belly); gr.addColorStop(1, belly);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  if (foil) for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  if (scales) {
    const sx = 14, sy = 10;
    g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 1.2;
    for (let y = 0; y < H; y += sy) for (let x = 0; x < W * 0.82; x += sx) {
      g.beginPath(); g.arc(x + ((y / sy) % 2) * sx * 0.5, y, sx * 0.6, -1.2, 1.2); g.stroke();
    }
  }
  if (stripe) { for (const f of [0.33, 0.67]) { g.fillStyle = stripe; g.globalAlpha = 0.85; g.fillRect(0, H * f - 5, W * 0.86, 10); } g.globalAlpha = 1; }
  if (spots) for (let i = 0; i < 40; i++) { g.fillStyle = spots; g.beginPath(); g.arc(Math.random() * W * 0.8, H * (0.36 + Math.random() * 0.28), 3 + Math.random() * 6, 0, 7); g.fill(); }
  if (gill) { g.strokeStyle = 'rgba(160,30,30,0.7)'; g.lineWidth = 4; for (const f of [0.28, 0.72]) { g.beginPath(); g.arc(W * 0.95, H * f, H * 0.12, 1.9, 4.4); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.22, metalness: foil ? 0.35 : 0, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: foil ? 0.5 : 0, iridescenceThicknessRange: [250, 520] });
  lureSkins.set(key, m);
  return m;
}
/* a turned body along z: profile [[z, r], ...] from tail to nose, squashed to w x h */
function lureBody(profile, w, h, mat) {
  // a smooth outline through the given points, so the body is not faceted along its length
  const spline = new THREE.SplineCurve(profile.map(([z, r]) => new THREE.Vector2(Math.max(0.0002, r), z)));
  const geo = new THREE.LatheGeometry(spline.getPoints(48), 32);
  // lathe is around y; lay it along z, squash, and set u along the body, v around it
  geo.rotateX(Math.PI / 2);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const z0 = profile[0][0], z1 = profile[profile.length - 1][0];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * w, y * h, z);
    uv.setXY(i, (z - z0) / (z1 - z0), (Math.atan2(x, -y) / Math.PI + 1) / 2);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  return m;
}
/* a 3D eye: a domed disc with a dark pupil, set flush on the side of the head */
function lureEye(r, color = 0xf0c838) {
  const g = new THREE.Group();
  const iris = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 1, metalness: 0.3 }));
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshPhysicalMaterial({ color: 0x080808, roughness: 0.05, clearcoat: 1 }));
  pupil.position.y = r * 0.42;
  g.add(iris, pupil);
  return g;
}
function splitRing(r = 0.0028) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.18, 5, 14), MAT.chrome());
  m.rotation.y = Math.PI / 2;
  return m;
}
/* a treble on a split ring, hanging from a belly eyelet */
function hangingTreble(size) {
  const g = new THREE.Group();
  const ring = splitRing(0.0026 * size); ring.position.y = -0.0026 * size;
  const t = trebleHook(size); t.position.y = -0.0052 * size - 0.0136 * size;
  g.add(ring, t);
  return g;
}

export function createLure(kind) {
  const g = new THREE.Group();
  let actionPart = null, update = null;
  if (kind === 'minnow') {
    // a jerkbait: slim, deepest behind the head, a clear lip, two trebles on rings
    const skin = lureSkin('minnow', { back: '#1e3a4a', flank: '#a8c4d0', belly: '#f2f0ea', stripe: null });
    const body = lureBody([[-0.04, 0.001], [-0.036, 0.0045], [-0.024, 0.0075], [-0.004, 0.0098], [0.014, 0.0102], [0.03, 0.0088], [0.038, 0.0065], [0.043, 0.0032], [0.045, 0.0005]], 0.78, 1.18, skin);
    const lipShape = new THREE.Shape();
    lipShape.moveTo(-0.0065, 0); lipShape.lineTo(0.0065, 0); lipShape.quadraticCurveTo(0.0085, 0.012, 0.0045, 0.017); lipShape.quadraticCurveTo(0, 0.019, -0.0045, 0.017); lipShape.quadraticCurveTo(-0.0085, 0.012, -0.0065, 0);
    const lip = new THREE.Mesh(new THREE.ExtrudeGeometry(lipShape, { depth: 0.0008, bevelEnabled: false }), new THREE.MeshPhysicalMaterial({ color: 0xf4f8fa, transparent: true, opacity: 0.5, roughness: 0.04, clearcoat: 1, transmission: 0.3 }));
    lip.rotation.x = Math.PI / 2 + 0.5; lip.position.set(0, -0.006, 0.039);
    const tie = splitRing(0.0018); tie.position.set(0, -0.0045, 0.05);
    for (const sd of [-1, 1]) { const e = lureEye(0.0032); e.position.set(sd * 0.0072, 0.002, 0.031); e.rotation.z = -sd * Math.PI / 2; g.add(e); }
    const t1 = hangingTreble(0.75); t1.position.set(0, -0.011, 0.01);
    const t2 = hangingTreble(0.75); t2.position.set(0, -0.0035, -0.038);
    g.add(body, lip, tie, t1, t2);
  } else if (kind === 'popper') {
    // a topwater popper: a cupped mouth that spits water, a feathered tail treble
    const skin = lureSkin('popper', { back: '#2a4a2a', flank: '#d8c878', belly: '#f4ecd0', foil: false, spots: 'rgba(40,40,20,0.7)' });
    const body = lureBody([[-0.03, 0.0015], [-0.026, 0.0055], [-0.012, 0.0085], [0.008, 0.0105], [0.022, 0.0112], [0.026, 0.0112]], 1, 1, skin);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.0104, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.8), new THREE.MeshPhysicalMaterial({ color: 0xc02a20, side: THREE.DoubleSide, roughness: 0.3, clearcoat: 1 }));
    cup.rotation.x = -Math.PI / 2; cup.position.z = 0.0315; cup.scale.set(1, 1, 0.6);
    for (const sd of [-1, 1]) { const e = lureEye(0.0034, 0xf8f0e0); e.position.set(sd * 0.0094, 0.003, 0.018); e.rotation.z = -sd * Math.PI / 2; g.add(e); }
    const t1 = hangingTreble(0.75); t1.position.set(0, -0.0105, 0.005);
    const tail = new THREE.Group(); tail.position.z = -0.032;
    const tr = trebleHook(0.75); tr.rotation.x = Math.PI / 2; tail.add(tr);
    // feathers: thin barbed cards fanned round the rear hook
    const fm = new THREE.MeshStandardMaterial({ color: 0xf2efe6, side: THREE.DoubleSide, roughness: 1, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 7; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.026, 1, 4), fm);
      const a = (i / 7) * Math.PI * 2;
      f.position.set(Math.cos(a) * 0.002, Math.sin(a) * 0.002, -0.012); f.rotation.set(Math.PI / 2 + Math.sin(a) * 0.15, Math.cos(a) * 0.15, a);
      tail.add(f);
    }
    g.add(body, cup, t1, tail);
    update = (dt, t, wob) => { tail.rotation.y = Math.sin(t * 9) * 0.25 * (0.3 + wob); };
  } else if (kind === 'spinner') {
    // an inline spinner: wire shaft, clevis and a willow blade that spins, brass body, dressed treble
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8b040, metalness: 0.9, roughness: 0.25 });
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.00055, 0.00055, 0.06, 5), MAT.chrome());
    wire.rotation.x = Math.PI / 2; wire.position.z = 0.004;
    const eyeLoop = splitRing(0.0018); eyeLoop.position.z = 0.035;
    const beads = [0.015, 0.011, 0.007].map((z, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0022 - i * 0.0002, 10, 8), i ? brass : new THREE.MeshStandardMaterial({ color: 0xc02a20, roughness: 0.3 })); b.position.z = z; return b; });
    const bodyB = lureBody([[-0.012, 0.0008], [-0.009, 0.0038], [0.0, 0.0048], [0.004, 0.0038], [0.006, 0.0012]], 1, 1, brass);
    // the blade: a curved willow leaf on a clevis
    const bladeGeo = new THREE.SphereGeometry(0.014, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.32);
    bladeGeo.scale(0.55, 0.25, 1);
    const blade = new THREE.Mesh(bladeGeo, MAT.chrome());
    blade.rotation.x = Math.PI / 2; blade.position.set(0, 0.006, 0.0);
    const bladeArm = new THREE.Group(); bladeArm.position.z = 0.02; const piv = new THREE.Group(); piv.position.z = -0.008; piv.add(blade); bladeArm.add(piv);
    const tr = trebleHook(0.8); tr.rotation.x = Math.PI / 2; tr.position.z = -0.03;
    const dress = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.02, 10, 3, true), new THREE.MeshStandardMaterial({ color: 0xc8402a, side: THREE.DoubleSide, roughness: 1 }));
    dress.rotation.x = -Math.PI / 2; dress.position.z = -0.03;
    g.add(wire, eyeLoop, ...beads, bodyB, bladeArm, tr, dress);
    actionPart = bladeArm;
  } else if (kind === 'softbait') {
    // a paddle-tail swimbait on a jig head: ribbed soft body, a thin stalk, a paddle that kicks
    const plastic = new THREE.MeshPhysicalMaterial({ color: 0x6aa85a, roughness: 0.45, sheen: 0.6, sheenColor: new THREE.Color(0xb0f090), transmission: 0.15, thickness: 0.01, clearcoat: 0.4 });
    const prof = [];
    for (let i = 0; i <= 24; i++) {
      const z = -0.03 + i * 0.0026;
      const env = Math.sin(Math.min(1, (i + 2) / 22) * Math.PI * 0.95) * 0.0068;
      prof.push([z, Math.max(0.0012, env * (i < 6 ? 0.45 + i * 0.09 : 1) * (1 + (i % 2 ? 0.06 : 0)))]);
    }
    const body = lureBody(prof, 0.8, 1, plastic);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 16, 12), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.7, roughness: 0.35 }));
    head.position.z = 0.036;
    for (const sd of [-1, 1]) { const e = lureEye(0.0024); e.position.set(sd * 0.0055, 0.001, 0.037); e.rotation.z = -sd * Math.PI / 2; g.add(e); }
    const tailPivot = new THREE.Group(); tailPivot.position.z = -0.031;
    const paddle = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.0026, 18), plastic);
    paddle.scale.set(1, 1, 0.75); paddle.rotation.z = Math.PI / 2; paddle.position.z = -0.006;
    tailPivot.add(paddle);
    // the jig hook rides point up: shank through the body, bend and point out of its back
    const h = new THREE.Group(); const hk = hookMesh(1.5); hk.rotation.x = -Math.PI / 2; h.add(hk);
    h.rotation.y = Math.PI; h.position.set(0, -0.0005, 0.018);
    g.add(body, head, tailPivot, h);
    update = (dt, t, wob) => { tailPivot.rotation.y = Math.sin(t * 22) * 0.55 * Math.min(1, wob * 1.5); };
  } else if (kind === 'jig') {
    // a slow-pitch metal jig: a long flattened leaf, holographic, glow belly, assist hooks on cord
    const skin = lureSkin('jig', { back: '#2a4aa8', flank: '#b8c8e8', belly: '#f0f4f0', scales: false, stripe: 'rgba(240,250,220,0.0)', gill: false });
    const body = lureBody([[-0.05, 0.002], [-0.04, 0.0065], [-0.015, 0.0092], [0.015, 0.0092], [0.04, 0.006], [0.05, 0.002]], 0.42, 1, skin);
    const glow = lureBody([[-0.03, 0.0012], [-0.02, 0.004], [0.0, 0.0048], [0.01, 0.003], [0.015, 0.001]], 0.3, 0.6, new THREE.MeshStandardMaterial({ color: 0xe8f0c0, emissive: 0xc8f0a0, emissiveIntensity: 0.6 }));
    glow.position.y = -0.0045;
    const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.051), new THREE.Vector3(0.002, -0.006, 0.05), new THREE.Vector3(0.003, -0.012, 0.045)]), 8, 0.0006, 4), new THREE.MeshStandardMaterial({ color: 0xe8d8a0, roughness: 0.9 }));
    const assist = hookMesh(1.15); assist.position.set(0.003, -0.026, 0.045); assist.rotation.x = Math.PI;
    const ring = splitRing(0.0028); ring.position.z = 0.054;
    g.add(body, glow, cord, assist, ring);
  } else {
    // vib: a lipless rattle bait, deep and flat
    const skin = lureSkin('vib', { back: '#5a2a18', flank: '#e08048', belly: '#f6e8d8' });
    const body = lureBody([[-0.026, 0.001], [-0.02, 0.008], [-0.006, 0.0165], [0.008, 0.019], [0.018, 0.016], [0.024, 0.009], [0.026, 0.001]], 0.32, 1.05, skin);
    for (const sd of [-1, 1]) { const e = lureEye(0.003); e.position.set(sd * 0.0058, 0.006, 0.017); e.rotation.z = -sd * Math.PI / 2; g.add(e); }
    const tie = splitRing(0.002); tie.position.set(0, 0.019, 0.006);
    const t1 = hangingTreble(0.7); t1.position.set(0, -0.019, 0.004);
    const t2 = hangingTreble(0.7); t2.position.set(0, -0.012, -0.016);
    g.add(body, tie, t1, t2);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let t = 0;
  // where the line is tied (local): the nose eye, the lip's eye, the jig head's eye
  const tie = { minnow: [0, -0.0045, 0.05], popper: [0, -0.002, 0.032], spinner: [0, 0, 0.036], softbait: [0, 0.004, 0.043], jig: [0, 0, 0.055], vib: [0, 0.019, 0.006] }[kind] || [0, 0, 0.03];
  return { group: g, kind, actionPart, tieLocal: new THREE.Vector3(...tie), update: update ? (dt, wob) => { t += dt; update(dt, t, wob); } : null };
}

/* ---------- 台钓 baits on the hook ---------- */

export function hookBait(kind) {
  const g = new THREE.Group();
  const h = hookMesh(0.9);
  g.add(h);
  let m;
  if (kind === 'worm') {
    // a worm threaded round the bend: tapered at both ends, ringed segments, a pale saddle,
    // the tail left free to wriggle
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.007, 0.0008), new THREE.Vector3(0.0008, -0.002, 0.0012), new THREE.Vector3(0.0006, -0.0095, 0.0035),
      new THREE.Vector3(0.0004, -0.011, 0.008), new THREE.Vector3(-0.001, -0.007, 0.0115), new THREE.Vector3(-0.004, -0.013, 0.014), new THREE.Vector3(-0.003, -0.022, 0.011), new THREE.Vector3(0.001, -0.027, 0.006)]);
    const geo = new THREE.TubeGeometry(curve, 64, 0.0019, 8);
    const pp = geo.attributes.position, rings = 65, rad = 9;
    const col = new Float32Array(pp.count * 3);
    for (let i = 0; i < rings; i++) {
      const u = i / (rings - 1), c = curve.getPointAt(u);
      const taper = Math.min(1, u / 0.08, (1 - u) / 0.25) * 0.75 + 0.25;
      const seg = 1 + 0.08 * Math.cos(u * 220);                           // the annuli
      const saddle = u > 0.22 && u < 0.3;
      for (let j = 0; j < rad; j++) {
        const k = i * rad + j; if (k >= pp.count) continue;
        const sc = taper * seg * (saddle ? 1.12 : 1);
        pp.setXYZ(k, c.x + (pp.getX(k) - c.x) * sc, c.y + (pp.getY(k) - c.y) * sc, c.z + (pp.getZ(k) - c.z) * sc);
        const base = saddle ? [0.78, 0.42, 0.36] : [0.62, 0.24, 0.2];
        const shade = 0.85 + 0.15 * Math.cos(u * 220);
        col.set([base[0] * shade, base[1] * shade, base[2] * shade], k * 3);
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: new THREE.Color(0xffb0a0) }));
  } else if (kind === 'corn') {
    // a sweet-corn kernel: a rounded wedge, glossy, a paler tip where it broke off the cob
    const geo = new THREE.SphereGeometry(0.0045, 16, 12);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 - Math.max(0, -y / 0.0045) * 0.45; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.75); }
    geo.computeVertexNormals();
    m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xf0c030, roughness: 0.3, clearcoat: 0.8, transmission: 0.1, thickness: 0.004 }));
    m.scale.set(1, 1.2, 1); m.position.set(0, -0.0105, 0.0055); m.rotation.z = 0.3;
  } else {
    // a dough bait (商品饵) moulded round the hook: lumpy, matt, with grains in it
    const geo = new THREE.SphereGeometry(0.0055, 24, 18);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
      const n = Math.sin(v.x * 1900) * Math.sin(v.y * 1700 + 1) * Math.sin(v.z * 2100 + 2);
      v.multiplyScalar(1 + n * 0.07); v.y *= 1.15;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: kind === 'red' ? 0xa03020 : 0xb09060, roughness: 0.97 }));
    m.position.set(0, -0.009, 0.005);
  }
  m.castShadow = true;
  g.add(m);
  return g;
}

/* ---------- landing net ---------- */

export function landingNet() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 2.6, 10), MAT.carbon());
  handle.position.z = 1.3; handle.rotation.x = Math.PI / 2;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.006, 8, 40), MAT.gunmetal());
  hoop.rotation.x = Math.PI / 2;
  const netGeo = new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  netGeo.scale(1, 1.4, 1);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(30,40,36,1)'; x.lineWidth = 3;
  for (let i = 0; i <= 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3);
  const net = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, transparent: false }));
  // alpha comes from the drawn lines only
  t.format = THREE.RGBAFormat;
  g.add(handle, hoop, net);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, hoop, net };
}

/* ---------- the scale (Opus 标准秤) ---------- */

export function hangingScale() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.13, 0.03, 4, 0.012), new THREE.MeshPhysicalMaterial({ color: 0x24282c, roughness: 0.35, clearcoat: 0.6 }));
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.034), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  screen.position.set(0, 0.025, 0.0152);
  const label = document.createElement('canvas'); label.width = 256; label.height = 64;
  const lx = label.getContext('2d');
  lx.fillStyle = '#24282c'; lx.fillRect(0, 0, 256, 64);
  lx.fillStyle = '#d9c08a'; lx.font = '600 30px "PingFang SC","Microsoft YaHei",sans-serif'; lx.textAlign = 'center';
  lx.fillText('Opus 标准秤', 128, 42);
  const lt = new THREE.CanvasTexture(label); lt.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.015), new THREE.MeshBasicMaterial({ map: lt }));
  plate.position.set(0, -0.025, 0.0152);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.003, 8, 20), MAT.chrome());
  ring.position.y = 0.08;
  const hookCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.065, 0), new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.012, -0.118, 0), new THREE.Vector3(0.016, -0.1, 0)]);
  const hook = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 12, 0.0022, 6), MAT.chrome());
  g.add(body, screen, plate, ring, hook);
  const ctx = c.getContext('2d');
  const scale = {
    group: g, hookTip: new THREE.Vector3(0.016, -0.1, 0),
    show(text, sub = '') {
      ctx.fillStyle = '#9fb6a0'; ctx.fillRect(0, 0, 256, 160);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 0; y < 160; y += 4) ctx.fillRect(0, y, 256, 1);
      ctx.fillStyle = '#13201a';
      ctx.font = '700 72px "DS-Digital","Menlo","Consolas",monospace'; ctx.textAlign = 'right';
      ctx.fillText(text, 236, 92);
      ctx.font = '600 26px "PingFang SC","Microsoft YaHei",sans-serif'; ctx.fillText(sub, 236, 138);
      tx.needsUpdate = true;
    }
  };
  scale.show('0.00', 'kg');
  return scale;
}

export { MAT };
