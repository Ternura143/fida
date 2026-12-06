/* Ambient life that makes a swim feel inhabited: a dragonfly that comes to rest on the rod
   tip or the float, a grey heron stalking the shallows, ducks paddling with V-shaped wakes,
   and leaves drifting on the current. Each piece reacts to the angler: a moving rod scares
   the dragonfly, a cast or a splash puts the heron up, ducks steer away from the float. */

import * as THREE from 'three';
import { bakeStatic, bakeColored, disposeTree } from './props_slimshi.js';
import { clamp, lerp, damp, rand, pick, V } from './core_slimshi.js';

const T = Array.from({ length: 10 }, () => new THREE.Vector3());

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- the dragonfly ---------- */

/* Veined, faintly amber wings with a dark pterostigma near the tip (shared across swims). */
let sharedWingTex = null;
function wingTexture() {
  if (sharedWingTex) return sharedWingTex;
  const t = canvasTex(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(220,200,150,.55)'); grad.addColorStop(0.3, 'rgba(235,240,245,.28)'); grad.addColorStop(1, 'rgba(235,240,245,.2)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(0, h * 0.45); g.quadraticCurveTo(w * 0.2, 2, w * 0.95, h * 0.3); g.quadraticCurveTo(w, h * 0.5, w * 0.95, h * 0.7); g.quadraticCurveTo(w * 0.3, h - 2, 0, h * 0.55); g.fill();
    g.strokeStyle = 'rgba(40,40,30,.55)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, h * 0.5); g.quadraticCurveTo(w * 0.5, h * (0.25 + i * 0.12), w * 0.96, h * (0.32 + i * 0.09)); g.stroke(); }
    g.lineWidth = 0.6;
    for (let x = 10; x < w * 0.95; x += 7) { g.beginPath(); g.moveTo(x, h * 0.2); g.lineTo(x + 3, h * 0.8); g.stroke(); }
    g.fillStyle = 'rgba(30,24,18,.85)'; g.fillRect(w * 0.82, h * 0.28, w * 0.06, h * 0.12);
  });
  t.userData.shared = true;
  sharedWingTex = t;
  return t;
}

export function dragonflyModel(color = 0x2a7ab8) {
  const root = new THREE.Group();
  const g = new THREE.Group();      // the body: baked into one mesh per material
  const shell = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.25, clearcoat: 1, iridescence: 0.8, iridescenceIOR: 1.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
  // abdomen: ten tapering segments with dark rings
  for (let i = 0; i < 10; i++) {
    const r = 0.0034 * (1 - i * 0.05);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.0062, 8), i % 2 ? shell : dark);
    seg.rotation.x = Math.PI / 2; seg.position.z = -0.012 - i * 0.0062;
    g.add(seg);
  }
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 12, 10), shell); thorax.scale.set(0.9, 0.95, 1.4); thorax.position.z = 0.0;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), dark); head.position.z = 0.011;
  g.add(thorax, head);
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x3a6a4a, roughness: 0.15, metalness: 0.3, clearcoat: 1, iridescence: 1 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 12, 10), eyeM); e.position.set(s * 0.0035, 0.0015, 0.012); g.add(e); }
  // six thin legs
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0004, 0.011, 3), dark);
    leg.position.set(s * 0.004, -0.005, 0.004 - k * 0.004); leg.rotation.set(0.3 - k * 0.3, 0, s * 0.7);
    g.add(leg);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  bakeStatic(g);
  root.add(g);
  const wm = new THREE.MeshStandardMaterial({ map: wingTexture(), transparent: true, side: THREE.DoubleSide, roughness: 0.15, metalness: 0.1, depthWrite: false });
  wm.forceSinglePass = true;     // thin film: one pass, not a back pass and a front pass
  const wings = [];
  for (const s of [-1, 1]) for (const [f, len] of [[0.003, 0.046], [-0.006, 0.042]]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.003, 0.004, f);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(len, len * 0.24), wm);
    w.rotation.x = -Math.PI / 2; w.position.x = s * len / 2;
    if (s < 0) w.rotation.z = Math.PI;
    pivot.add(w); root.add(pivot); wings.push({ pivot, s, f });
  }
  root.scale.setScalar(1.35);
  return { group: root, wings };
}

/* ---------- the heron ---------- */

function featherTex(base, dark) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.lineWidth = 1;
      const x = Math.random() * w, y = Math.random() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-3, 3), y + rand(4, 12)); g.stroke();
    }
    if (dark) { g.fillStyle = dark; g.fillRect(0, h * 0.7, w, h * 0.3); }
  });
}

export function heronModel() {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ map: featherTex('#9aa0a6', '#3a3e44'), roughness: 0.95 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.9 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.8 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xd8a83a, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), grey); body.scale.set(0.75, 0.7, 1.35); body.position.y = 0.78;
  body.rotation.x = -0.35;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 8), grey); tail.rotation.x = -Math.PI / 2 - 0.5; tail.position.set(0, 0.7, -0.25);
  g.add(body, tail);
  // neck: an S-curve; its tip (the head) is animated by moving the control points
  const neckGroup = new THREE.Group(); g.add(neckGroup);
  const neckMat = white;
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), white); skull.scale.set(0.8, 0.85, 1.3);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.16, 5), black); crest.rotation.x = -Math.PI / 2 - 0.3; crest.position.set(0, 0.02, -0.09);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8, 0, Math.PI * 2, 0, 0.6), black); stripe.scale.set(0.82, 0.6, 1.25); stripe.position.y = 0.006;
  const bill = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.16, 8), yellow); bill.rotation.x = Math.PI / 2; bill.position.z = 0.12;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), new THREE.MeshStandardMaterial({ color: 0xf0d040, emissive: 0x302000 })); eye.position.set(0.03, 0.01, 0.03);
  const eye2 = eye.clone(); eye2.position.x = -0.03;
  head.add(skull, crest, stripe, bill, eye, eye2);
  g.add(head);
  // legs
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.62, 6), yellow); leg.position.set(s * 0.05, 0.36, 0.02); g.add(leg);
    for (let t = -1; t <= 1; t++) { const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.09, 4), yellow); toe.rotation.set(Math.PI / 2, t * 0.5, 0); toe.position.set(s * 0.05 + t * 0.02, 0.05, 0.05); g.add(toe); }
  }
  // folded wings: long dark primaries along the sides
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), grey); w.scale.set(0.25, 0.5, 1.6); w.position.set(s * 0.1, 0.8, -0.04); w.rotation.x = -0.35;
    g.add(w);
  }
  let neck = null;
  const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  function setNeck(reach, down) {
    // reach 0 = coiled S, 1 = stretched forward; down lowers the head toward the water
    pts[0].set(0, 0.86, 0.15);
    pts[1].set(0, 1.02 + reach * 0.05, 0.12 - (1 - reach) * 0.08);
    pts[2].set(0, 1.12 + reach * 0.08 - down * 0.5, 0.22 + reach * 0.3);
    pts[3].set(0, 1.18 + reach * 0.02 - down * 0.95, 0.27 + reach * 0.45 + down * 0.15);
    // the tube is rebuilt into the same buffers: a new geometry every frame meant a new GPU
    // buffer every frame
    if (neck && Math.abs(reach - neck.userData.r) < 0.002 && Math.abs(down - neck.userData.d) < 0.002) return;
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.026, 7);
    if (!neck) {
      neck = new THREE.Mesh(tube, neckMat);
      neck.castShadow = true;
      neckGroup.add(neck);
    } else {
      neck.geometry.attributes.position.array.set(tube.attributes.position.array);
      neck.geometry.attributes.normal.array.set(tube.attributes.normal.array);
      neck.geometry.attributes.position.needsUpdate = true; neck.geometry.attributes.normal.needsUpdate = true;
      neck.geometry.computeBoundingSphere();
      tube.dispose();
    }
    neck.userData.r = reach; neck.userData.d = down;
    head.position.copy(pts[3]);
    head.rotation.x = down * 1.1 - 0.15;
  }
  setNeck(0, 0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // the parts that never move against each other become one mesh per material; the head and
  // the neck keep theirs (they are animated)
  head.userData.keep = true; neckGroup.userData.keep = true;
  bakeStatic(g);
  bakeColored(head);
  const wingsOpen = [];
  // flight wings, hidden until it takes off
  const fw = new THREE.BufferGeometry();
  fw.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.18, 0.85, 0, -0.1, 0.7, 0, 0.12], 3));
  fw.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
  fw.setIndex([0, 1, 2, 0, 2, 3]); fw.computeVertexNormals();
  const fwm = new THREE.MeshStandardMaterial({ map: featherTex('#8a9096', '#2a2e34'), side: THREE.DoubleSide, roughness: 0.95 });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(fw, fwm); m.scale.x = s; m.position.set(0, 0.85, 0); m.visible = false; g.add(m); wingsOpen.push(m); }
  return { group: g, setNeck, head, wingsOpen };
}

/* ---------- ducks ---------- */

export function duckModel(kind = 'mallard', male = true) {
  const g = new THREE.Group();
  const cols = kind === 'mandarin'
    ? (male ? { body: 0xb86a3a, head: 0x3a5a3a, cheek: 0xe8d8b0, bill: 0xd83a2a, back: 0x5a3a2a } : { body: 0x8a7a6a, head: 0x7a6a5a, cheek: 0xd8d0c0, bill: 0x6a5a4a, back: 0x6a5a4a })
    : (male ? { body: 0xb8b0a8, head: 0x1a5a3a, cheek: 0x1a5a3a, bill: 0xe0c040, back: 0x6a5040 } : { body: 0x9a7a5a, head: 0x8a6a4a, cheek: 0x8a6a4a, bill: 0xc08a3a, back: 0x7a5a3a });
  const cache = new Map();
  const m = (c, r = 0.8) => { const k = `${c}|${r}`; if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: r })); return cache.get(k); };
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), m(cols.body)); body.scale.set(0.85, 0.62, 1.35); body.position.y = 0.035;
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), m(cols.back)); back.scale.set(0.8, 0.5, 1.3); back.position.set(0, 0.05, -0.02);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 6), m(cols.back)); tail.rotation.x = -Math.PI / 2 - 0.5; tail.position.set(0, 0.07, -0.17);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.1, 8), m(cols.head, 0.4)); neck.position.set(0, 0.11, 0.11); neck.rotation.x = 0.3;
  const head = new THREE.Group(); head.position.set(0, 0.17, 0.13);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), m(cols.head, male ? 0.35 : 0.8)); skull.scale.set(0.85, 0.95, 1.15);
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), m(cols.cheek)); cheek.position.set(0, -0.01, 0.015); cheek.scale.set(1.5, 0.8, 1);
  const bill = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.055), m(cols.bill, 0.5)); bill.position.set(0, -0.008, 0.06);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), m(0x0a0a0a, 0.2)); eye.position.set(0.032, 0.01, 0.018);
  const eye2 = eye.clone(); eye2.position.x = -0.032;
  head.add(skull, cheek, bill, eye, eye2);
  if (kind === 'mallard' && male) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 6, 14), m(0xf0f0f0)); ring.position.set(0, 0.07, 0.115); ring.rotation.x = Math.PI / 2 + 0.3; g.add(ring); }
  if (kind === 'mandarin' && male) {
    for (const s of [-1, 1]) { const sail = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10, 0, Math.PI), m(0xd8782a)); sail.position.set(s * 0.06, 0.1, -0.04); sail.rotation.set(0, s * Math.PI / 2, 0); g.add(sail); }
  }
  g.add(body, back, tail, neck);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  bakeColored(g);
  bakeColored(head);
  head.userData.keep = true;
  g.add(head);
  return { group: g, head };
}

/* a floating leaf */
function leafTexture() {
  return canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(32, 4); g.quadraticCurveTo(58, 26, 32, 60); g.quadraticCurveTo(6, 26, 32, 4); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(32, 6); g.lineTo(32, 60); g.stroke();
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(32, 16 + i * 8); g.lineTo(20, 10 + i * 8); g.moveTo(32, 16 + i * 8); g.lineTo(44, 10 + i * 8); g.stroke(); }
  });
}

/* ---------- the life manager ---------- */

export function createLife2(game, spot) {
  const scene = game.scene;
  const water = spot.water;
  const cfg = spot.life2 || {};
  const L = { items: [] };
  const anglerXZ = new THREE.Vector2(spot.angler.x, spot.angler.z);
  const look = new THREE.Vector2(spot.look.x, spot.look.z).normalize();
  const isWater = (x, z) => (spot.fishZone ? spot.fishZone(x, z) : true) && (spot.depthAt ? spot.depthAt(x, z) > 0.3 : true);
  // find spots by sampling in front of the angler
  function findPoint(dMin, dMax, test, tries = 200) {
    for (let i = 0; i < tries; i++) {
      const a = rand(-1.1, 1.1), d = rand(dMin, dMax);
      const dir = T[0].set(look.x * Math.cos(a) - look.y * Math.sin(a), 0, look.x * Math.sin(a) + look.y * Math.cos(a));
      const x = anglerXZ.x + dir.x * d, z = anglerXZ.y + dir.z * d;
      if (test(x, z)) return new THREE.Vector3(x, 0, z);
    }
    return null;
  }

  /* the dragonfly that visits the tai float tip (or a still rod tip) */
  game.dragonflyOnFloat = null;
  let fly = null;
  if (cfg.dragonfly !== false && !spot.frozen && spot.id !== 'harbor' && spot.id !== 'coast') {
    // Kingfisher emerald-blue or cardinal crimson-red iridescent dragonfly
    const m = dragonflyModel(pick([0x188cc8, 0xd42e24, 0x1aa084]));
    scene.add(m.group);
    fly = {
      m,
      pos: new THREE.Vector3(spot.angler.x + 3, 1.5, spot.angler.z - 6),
      target: new THREE.Vector3(),
      state: 'away',
      t: rand(6, 14),
      perchKind: null,
      perchElapsed: 0,
      hover: 0,
      lt: 0
    };
    fly.m.group.visible = false;
  }
  function perchTarget() {
    const md = game.mode;
    if (!md || game.state !== 'play') return null;
    // In 台钓 (tai) while waiting for a bite, perch delicately right atop the float's tip cap
    if (game.modeId === 'tai' && md.float && md.state === 'waiting') {
      const tipL = md.float.tipLocal || T[2].set(0, 0.16, 0);
      md.float.group.updateMatrixWorld(true);
      const p = md.float.group.localToWorld(T[1].copy(tipL));
      p.y += 0.006;
      return { pos: p, kind: 'float' };
    }
    if (game.modeId !== 'tai' && md.rod && ['ready', 'waiting', 'drift'].includes(md.state)) {
      return { pos: T[1].copy(md.rod.tipPos), kind: 'rod' };
    }
    return null;
  }
  function clearFloatPerch(startled = false) {
    if (game.dragonflyOnFloat) {
      if (startled && fly && water && water.addRipple) {
        water.addRipple(fly.pos.x, fly.pos.z, 0.045);
      }
      game.dragonflyOnFloat = null;
    }
  }
  function updateFly(dt, time, night) {
    if (!fly) { clearFloatPerch(false); return; }
    const f = fly;
    const md = game.mode;
    const tgt = perchTarget();
    const perch = tgt ? tgt.pos : null;
    const perchKind = tgt ? tgt.kind : null;
    const tipMoving = md && md.rod && md.rod.tipVel && md.rod.tipVel.length() > 0.32;
    const playerStruck = game.input && (game.input.pressed || (game.input.keys && game.input.keys.has('Space')));
    const disturbed = tipMoving
      || (f.state === 'perched' && f.perchKind === 'float' && (playerStruck || game.modeId !== 'tai' || !md || md.state !== 'waiting'))
      || (md && md.signal && ['dun', 'hei', 'song', 'zou'].includes(md.signal.type))
      || (md && ['fight', 'casting', 'bite', 'back', 'fwd', 'strike', 'striking', 'landing'].includes(md.state))
      || game.scared;

    if (night > 0.4) {
      clearFloatPerch(false);
      f.m.group.visible = false;
      f.state = 'away';
      f.t = rand(10, 22);
      return;
    }

    if (f.state === 'away') {
      clearFloatPerch(false);
      f.m.group.visible = false;
      f.t -= dt;
      if (f.t <= 0 && perch && !disturbed) {
        f.state = 'approach';
        f.perchKind = perchKind;
        f.hover = 0;
        f.lt = 0;
        f.pos.copy(perch).add(T[3].set(rand(-3.2, 3.2), rand(0.65, 1.45), rand(-3.5, -1.2)));
        f.target.copy(perch).add(T[3].set(rand(-0.5, 0.5), 0.28, rand(-0.5, 0.5)));
        f.m.group.position.copy(f.pos);
        f.m.group.visible = true;
      }
      return;
    }

    if (f.state === 'approach') {
      clearFloatPerch(false);
      if (!perch || disturbed) {
        f.state = 'leave'; f.hover = 0; f.lt = 0;
      } else {
        f.hover -= dt;
        const d = f.pos.distanceTo(perch);
        if (d < 0.32) {
          // Final poised hover directly over the float tip before touching down
          f.state = 'settle';
          f.t = rand(0.38, 0.68);
        } else if (f.hover <= 0) {
          f.hover = rand(0.28, 0.65);
          f.target.copy(perch).add(T[3].set(rand(-0.8, 0.8), rand(0.12, 0.38), rand(-0.8, 0.8)).multiplyScalar(Math.min(1, d * 0.36)));
        }
        f.pos.lerp(f.target, 1 - Math.exp(-dt * 5.5));
        f.m.group.position.copy(f.pos);
        f.m.group.position.y += Math.sin(time * 13) * 0.006;
        T[4].subVectors(perch, f.pos); T[4].y = 0;
        if (T[4].lengthSq() > 1e-5) f.m.group.lookAt(f.pos.x + T[4].x, f.pos.y, f.pos.z + T[4].z);
        f.m.wings.forEach((w) => { w.pivot.rotation.z = w.s * Math.sin(time * 88 + (w.f > 0 ? 0 : 1.6)) * 0.55; w.pivot.rotation.y = 0; });
      }
      return;
    }

    if (f.state === 'settle') {
      clearFloatPerch(false);
      if (!perch || disturbed) {
        f.state = 'leave'; f.hover = 0; f.lt = 0;
        return;
      }
      f.t -= dt;
      // Hover 6 cm above float tip, descending gently onto the tip cap
      const u = clamp(1 - f.t / 0.55, 0, 1);
      f.target.copy(perch);
      f.target.y += (1 - u) * 0.065;
      f.pos.lerp(f.target, 1 - Math.exp(-dt * 9));
      f.m.group.position.copy(f.pos);
      f.m.wings.forEach((w) => { w.pivot.rotation.z = w.s * Math.sin(time * 95 + (w.f > 0 ? 0 : 1.5)) * (0.48 - 0.25 * u); });
      if (f.t <= 0 || f.pos.distanceTo(perch) < 0.015) {
        f.state = 'perched';
        f.perchKind = perchKind;
        f.perchElapsed = 0;
        // Perch on tai float tip for 2.5 ~ 5.0 seconds (longer on rod tip)
        f.t = perchKind === 'float' ? rand(2.5, 5.0) : rand(4.5, 9.5);
        if (perchKind === 'float' && water && water.addRipple) water.addRipple(perch.x, perch.z, 0.035);
      }
      return;
    }

    if (f.state === 'perched') {
      f.t -= dt;
      f.perchElapsed += dt;
      if (!perch || disturbed || f.t <= 0) {
        clearFloatPerch(true);
        f.state = 'leave';
        f.t = 0;
        f.hover = 0;
        f.lt = 0;
        // Startled upward-away burst vector
        f.target.copy(f.pos).add(T[3].set(rand(-3.2, 3.2), rand(0.65, 1.4), rand(-3.6, 1.2)));
        return;
      }
      f.pos.copy(perch);
      f.m.group.position.copy(perch);
      if (f.perchKind === 'float' && game.modeId === 'tai') {
        game.dragonflyOnFloat = { weight: 1.0, t: +f.perchElapsed.toFixed(3) };
      } else {
        clearFloatPerch(false);
      }
      // Wings settle flat and droop slightly forward, with an occasional crisp twitch
      const flick = Math.sin(time * 42) * Math.max(0, Math.sin(time * 1.15) - 0.92) * 6;
      f.m.wings.forEach((w) => {
        w.pivot.rotation.z = w.s * (-0.07 + flick * 0.32);
        w.pivot.rotation.y = w.s * (w.f > 0 ? -0.24 : 0.19);
      });
      f.m.group.rotation.y += Math.sin(time * 0.8) * 0.0025;
      return;
    }

    if (f.state === 'leave') {
      clearFloatPerch(false);
      f.lt = (f.lt || 0) + dt;
      f.hover -= dt;
      if (f.hover <= 0) {
        f.hover = rand(0.32, 0.72);
        f.target.copy(f.pos).add(T[3].set(rand(-4.5, 4.5), rand(0.35, 1.25), rand(-4.8, -0.8)));
      }
      f.pos.lerp(f.target, 1 - Math.exp(-dt * 6.8));
      f.m.group.position.copy(f.pos);
      T[4].subVectors(f.target, f.pos); T[4].y = 0;
      if (T[4].lengthSq() > 1e-4) f.m.group.lookAt(f.pos.x + T[4].x, f.pos.y, f.pos.z + T[4].z);
      f.m.wings.forEach((w) => { w.pivot.rotation.z = w.s * Math.sin(time * 105 + (w.f > 0 ? 0 : 1.5)) * 0.62; w.pivot.rotation.y = 0; });
      if (f.lt > 2.2) {
        f.state = 'away';
        f.m.group.visible = false;
        f.t = game.modeId === 'tai' ? rand(11, 24) : rand(16, 36);
      }
    }
  }

  /* the heron stalking a shallow margin */
  let heron = null;
  if (cfg.heron) {
    const p = findPoint(14, 40, (x, z) => { const d = spot.depthAt(x, z); return d > 0.05 && d < 0.35; }) || findPoint(14, 40, (x, z) => spot.heightFn(x, z) > -0.3 && spot.heightFn(x, z) < 0.1);
    if (p) {
      const m = heronModel();
      m.group.scale.setScalar(1.15);
      scene.add(m.group);
      heron = { m, pos: p.clone(), home: p.clone(), dir: rand(0, 6.28), state: 'stalk', t: rand(3, 8), reach: 0, down: 0, fly: null };
      heron.pos.y = water.heightAt(p.x, p.z, 0) - 0.2;
    }
  }
  function updateHeron(dt, time) {
    if (!heron) return;
    const h = heron, g = h.m.group;
    h.t -= dt;
    if (h.state === 'stalk') {
      // one slow step at a time, neck coiled, peering
      const stepping = Math.sin(time * 0.8) > 0.6;
      if (stepping) {
        const nx = h.pos.x + Math.sin(h.dir) * dt * 0.18, nz = h.pos.z + Math.cos(h.dir) * dt * 0.18;
        const d = spot.depthAt(nx, nz);
        if (d > 0.45 || d < 0.02 || Math.hypot(nx - h.home.x, nz - h.home.z) > 8) h.dir += Math.PI * 0.7; else { h.pos.x = nx; h.pos.z = nz; }
        if (Math.random() < dt * 2) water.addRipple(h.pos.x, h.pos.z, 0.15);
      }
      h.reach = damp(h.reach, 0.15, 2, dt); h.down = damp(h.down, 0.15 + Math.sin(time * 0.5) * 0.05, 2, dt);
      if (h.t <= 0) { h.state = Math.random() < 0.45 ? 'strike' : 'stalk'; h.t = h.state === 'strike' ? 1.2 : rand(4, 9); if (h.state === 'stalk') h.dir += rand(-1, 1); }
    } else if (h.state === 'strike') {
      const k = 1.2 - h.t;
      if (k < 0.5) { h.reach = damp(h.reach, 0, 6, dt); h.down = damp(h.down, 0.35, 6, dt); }
      else if (k < 0.65) { h.reach = 1; h.down = 1; if (!h.splashed) { h.splashed = true; game.fx.splash(h.pos.x + Math.sin(h.dir) * 0.55, h.pos.z + Math.cos(h.dir) * 0.55, 0.35); } }
      else { h.reach = damp(h.reach, 0.2, 4, dt); h.down = damp(h.down, 0.1, 4, dt); }
      if (h.t <= 0) { h.state = 'stalk'; h.t = rand(5, 12); h.splashed = false; }
    } else if (h.state === 'flee') {
      // takes off: big slow wingbeats, legs trailing, away from the angler
      h.fly.t += dt;
      const u = h.fly.t;
      h.pos.addScaledVector(h.fly.dir, dt * Math.min(7, 1 + u * 3));
      h.pos.y += dt * Math.min(3, 0.6 + u);
      h.m.wingsOpen.forEach((w, i) => { w.visible = true; w.rotation.z = (i ? -1 : 1) * Math.sin(time * 4.2) * 0.8; });
      h.reach = damp(h.reach, 0, 3, dt); h.down = damp(h.down, -0.2, 3, dt);
      if (u > 14) { g.visible = false; }
    }
    h.m.setNeck(h.reach, h.down);
    g.position.copy(h.pos);
    g.rotation.set(0, h.state === 'flee' ? Math.atan2(h.fly.dir.x, h.fly.dir.z) : h.dir, 0);
    if (h.state !== 'flee') {
      g.position.y = water.heightAt(h.pos.x, h.pos.z, time) - 0.22;
      // a splash or a cast nearby puts it up
      const md = game.mode;
      const near = md && md.floatPos ? md.floatPos : md && md.lurePos ? md.lurePos : null;
      if ((near && near.distanceTo(h.pos) < 6 && md.state === 'casting') || game.scared) {
        h.state = 'flee'; h.fly = { t: 0, dir: T[5].set(h.pos.x - spot.angler.x, 0, h.pos.z - spot.angler.z).normalize().clone() };
        game.fx.splash(h.pos.x, h.pos.z, 0.4);
      }
    }
  }

  /* a few ducks paddling about */
  const ducks = [];
  if (cfg.ducks) {
    const n = cfg.ducks === true ? 3 : cfg.ducks;
    const start = findPoint(18, 45, (x, z) => isWater(x, z) && spot.depthAt(x, z) > 0.6);
    if (start) {
      for (let i = 0; i < n; i++) {
        const d = duckModel(cfg.duckKind || 'mallard', i % 2 === 0);
        d.group.scale.setScalar(1.4);
        scene.add(d.group);
        ducks.push({ d, pos: start.clone().add(T[0].set(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), dir: rand(0, 6.28), turn: 0, dabble: -1, t: rand(0, 5), wake: 0 });
      }
    }
  }
  function updateDucks(dt, time) {
    if (!ducks.length) return;
    const lead = ducks[0];
    for (let i = 0; i < ducks.length; i++) {
      const k = ducks[i];
      k.t -= dt;
      if (k.t <= 0) { k.t = rand(2, 6); k.turn = rand(-0.4, 0.4); if (Math.random() < 0.25) k.dabble = 0; }
      // followers keep near the lead
      if (i > 0) {
        const to = T[0].subVectors(lead.pos, k.pos); to.y = 0;
        const want = Math.atan2(to.x, to.z);
        if (to.length() > 1.6) k.dir = lerp(k.dir, want, dt * 1.2);
      }
      k.dir += k.turn * dt;
      const speed = k.dabble >= 0 ? 0 : 0.22;
      const nx = k.pos.x + Math.sin(k.dir) * speed * dt, nz = k.pos.z + Math.cos(k.dir) * speed * dt;
      // keep to open water, away from the angler's float
      const md = game.mode;
      const avoid = md && (md.floatPos || md.lurePos);
      if (!isWater(nx, nz) || Math.hypot(nx - spot.angler.x, nz - spot.angler.z) < 9 || (avoid && Math.hypot(nx - avoid.x, nz - avoid.z) < 3)) k.dir += Math.PI * dt * 2.5;
      else { k.pos.x = nx; k.pos.z = nz; }
      const g = k.d.group;
      g.position.set(k.pos.x, water.heightAt(k.pos.x, k.pos.z, time) - 0.01, k.pos.z);
      g.rotation.set(0, k.dir, 0);
      // dabbling: tail up, head under, for a couple of seconds
      if (k.dabble >= 0) {
        k.dabble += dt;
        const u = k.dabble;
        g.rotation.x = Math.sin(Math.min(1, u / 0.3) * Math.PI / 2) * 1.2 * (u < 1.8 ? 1 : Math.max(0, 1 - (u - 1.8) * 3));
        if (u < 0.05) water.addRipple(k.pos.x, k.pos.z, 0.35);
        if (u > 2.2) { k.dabble = -1; g.rotation.x = 0; }
      } else {
        g.rotation.z = Math.sin(time * 1.3 + i) * 0.04;
        k.d.head.rotation.y = Math.sin(time * 0.6 + i * 2) * 0.4;
      }
      // V-shaped wake: small rings left behind as it paddles
      k.wake -= dt;
      if (speed > 0 && k.wake <= 0) { k.wake = 0.45; water.addRipple(k.pos.x - Math.sin(k.dir) * 0.2, k.pos.z - Math.cos(k.dir) * 0.2, 0.12); }
    }
  }

  /* leaves floating on the surface, carried by the current or the wind */
  let leaves = null;
  if (cfg.leaves) {
    const N = cfg.leaves === true ? 40 : cfg.leaves;
    const geo = new THREE.PlaneGeometry(0.07, 0.07); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: leafTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, vertexColors: false });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    const cols = [0xd8a030, 0xc86a2a, 0xa8b040, 0x8a5a2a, 0xe0c050];
    const items = [];
    for (let i = 0; i < N; i++) {
      mesh.setColorAt(i, new THREE.Color(pick(cols)));
      const p = findPoint(2, 22, (x, z) => isWater(x, z)) || new THREE.Vector3();
      items.push({ p, rot: rand(0, 6.28), spin: rand(-0.3, 0.3), s: rand(0.7, 1.4) });
    }
    mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    leaves = { mesh, items };
  }
  const o3 = new THREE.Object3D();
  function updateLeaves(dt, time) {
    if (!leaves) return;
    const wind = game.sky ? game.sky.weather.wind : 0.5;
    leaves.items.forEach((it, i) => {
      let vx = 0, vz = 0;
      if (spot.flowAt) { const f = spot.flowAt(it.p.x, it.p.z); vx = f.x; vz = f.y; }
      vx += Math.sin(time * 0.1 + i) * 0.03 * wind + 0.02 * wind; vz += Math.cos(time * 0.13 + i * 1.7) * 0.03 * wind;
      it.p.x += vx * dt; it.p.z += vz * dt;
      it.rot += it.spin * dt;
      if (!isWater(it.p.x, it.p.z) || Math.hypot(it.p.x - spot.angler.x, it.p.z - spot.angler.z) > 40) {
        const np = findPoint(4, 25, (x, z) => isWater(x, z), 20);
        if (np) it.p.copy(np);
      }
      o3.position.set(it.p.x, water.heightAt(it.p.x, it.p.z, time) + 0.004, it.p.z);
      o3.rotation.set(Math.sin(time + i) * 0.05, it.rot, 0);
      o3.scale.setScalar(it.s);
      o3.updateMatrix();
      leaves.mesh.setMatrixAt(i, o3.matrix);
    });
    leaves.mesh.instanceMatrix.needsUpdate = true;
  }

  /* other anglers: a pole lifted to check the bait now and then; ice anglers jig */
  const poles = [];
  spot.root.traverse((o) => { if (o.userData.anglerPole) poles.push({ o, ...o.userData.anglerPole, next: rand(4, 20), t: -1, ph: Math.random() * 10 }); });
  function updatePoles(dt, time) {
    for (const p of poles) {
      if (p.kind === 'jig') {
        // lift, flutter down, pause
        const c = (time + p.ph) % 4;
        p.o.rotation.x = c < 0.25 ? -0.35 * (c / 0.25) : c < 1.2 ? -0.35 * (1 - (c - 0.25) / 0.95) : 0;
        continue;
      }
      p.next -= dt;
      if (p.t < 0 && p.next <= 0) { p.t = 0; p.next = rand(12, 40); }
      if (p.t >= 0) {
        p.t += dt;
        const u = p.t;
        // raise the pole, hold to look, lower it back
        p.o.rotation.x = u < 0.6 ? -0.5 * (u / 0.6) : u < 2.2 ? -0.5 : u < 3.2 ? -0.5 * (1 - (u - 2.2)) : 0;
        if (u > 3.2) p.t = -1;
      } else p.o.rotation.x = Math.sin(time * 0.4 + p.ph) * 0.015;
    }
  }

  L.debug = () => ({ fly: fly && { state: fly.state, t: +fly.t.toFixed(1), pos: fly.pos.toArray().map((v) => +v.toFixed(2)) }, heron: heron && { state: heron.state, pos: heron.pos.toArray().map((v) => +v.toFixed(1)) }, ducks: ducks.length, leaves: leaves ? leaves.items.length : 0 });
  L.update = (dt, time, { night = 0 } = {}) => {
    updateFly(dt, time, night);
    updateHeron(dt, time);
    updateDucks(dt, time);
    updateLeaves(dt, time);
    updatePoles(dt, time);
  };
  L.owns = (o) => (fly && o === fly.m.group) || (heron && o === heron.m.group) || ducks.some((k) => k.d.group === o) || (leaves && o === leaves.mesh);
  L.dispose = () => {
    game.dragonflyOnFloat = null;
    const drop = (o) => { scene.remove(o); disposeTree(o); };
    if (fly) drop(fly.m.group);
    if (heron) drop(heron.m.group);
    ducks.forEach((k) => drop(k.d.group));
    if (leaves) drop(leaves.mesh);
  };
  return L;
}
