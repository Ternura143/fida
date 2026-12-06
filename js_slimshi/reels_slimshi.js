/* Reels, modelled part by part the way they are machined and moulded.

   spinning     — foot and stem, a sculpted gearbox with side plates and a screw-cap, a rotor
                  cup with two swept arms, a wire bail with a line-roller housing that flips
                  open, a skirted spool with wound line, a chromed lip and a ridged drag knob,
                  a crank arm with an EVA T-knob, an anti-reverse lever and a rear cap
   baitcaster   — low-profile side plates (palming side larger), a frame with rails, a spool
                  with line between them, a level-wind with its worm shaft and travelling guide,
                  a thumb bar, a brake dial, a cast-control cap, a star drag and a double
                  paddle handle
   conventional — machined round side plates with grooves, three crossbars, a drum with braid
                  in coloured 10 m bands, a lever drag, a clicker, a rod clamp and a power knob
                  on a long crank

   Interface: { group, handle, knobLocal, lineExit, place(at, axis, onTop), turn(rate, dt),
   setBail(open), bailOpen, kind, handleSide }
   Local frame: +y away from the blank (down for a spinning reel that hangs, up for one on top),
   -z toward the rod tip, +x the handle side. The foot sits on the reel seat at y = SEAT. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const SEAT = 0.0125;

/* ---------- materials ---------- */
let flake = null;
function flakeMap() {
  if (flake) return flake;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) { const v = 100 + Math.random() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1, 1); }
  flake = new THREE.CanvasTexture(c); flake.wrapS = flake.wrapT = THREE.RepeatWrapping; flake.repeat.set(4, 4);
  return flake;
}
const M = {
  // metallic paint with flake under a clear coat
  body: (c = 0x1c2024) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.55, roughness: 0.38, roughnessMap: flakeMap(), clearcoat: 1, clearcoatRoughness: 0.06 }),
  anod: (c = 0xb8862e) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.15 }),
  chrome: () => new THREE.MeshStandardMaterial({ color: 0xe4e8ec, metalness: 1, roughness: 0.08 }),
  steel: () => new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.32 }),
  alu: (c = 0x8a9096) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: 0.24 }),
  eva: () => new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.9 }),
  rubber: () => new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.7 })
};

/* ---------- builders ---------- */
/* turned part: profile [[r, h], ...] round local +y */
function lathe(profile, mat, seg = 40) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
/* the same, turned round local z (+h toward +z) */
function latheZ(profile, mat, seg = 40) { const m = lathe(profile, mat, seg); m.rotation.x = Math.PI / 2; return m; }
/* the same, turned round local x (+h toward +x) */
function latheX(profile, mat, seg = 40) { const m = lathe(profile, mat, seg); m.rotation.z = -Math.PI / 2; return m; }
/* a flat outline with rounded edges: outline in the xy plane, centred on z */
function slab(points, depth, mat, bevel = 0.0012, curve = 12) {
  const sh = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  return shapeSlab(sh, depth, mat, bevel, curve);
}
function shapeSlab(shape, depth, mat, bevel = 0.0012, curve = 24) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, depth - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curve });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true;
  return m;
}
/* a slotted screw head; its axis is local y */
function screw(r, mat) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, r * 0.6, 14), mat));
  const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, r * 0.3, r * 0.35), M.rubber()); slot.position.y = r * 0.3; g.add(slot);
  return g;
}
/* line wound on a spool: fine crossing turns; braid can come in 10 m colour bands */
function lineTexture(colors, braid) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  const bandH = 256 / colors.length;
  colors.forEach((col, i) => { x.fillStyle = '#' + new THREE.Color(col).getHexString(); x.fillRect(0, i * bandH, 256, bandH + 1); });
  x.lineWidth = 1;
  for (let i = -256; i < 512; i += braid ? 3 : 4) {
    x.strokeStyle = `rgba(255,255,255,${braid ? 0.1 : 0.16})`; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 60, 256); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,0.12)'; x.beginPath(); x.moveTo(i + 2, 0); x.lineTo(i - 58, 256); x.stroke();
  }
  for (let y = 0; y < 256; y += 2) { x.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.04})`; x.fillRect(0, y, 256, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function lineMat(colors, braid = false) {
  return new THREE.MeshPhysicalMaterial({ map: lineTexture(colors, braid), roughness: braid ? 0.75 : 0.35, clearcoat: braid ? 0 : 0.6 });
}

/* merge the meshes that are direct children of each group (recursively), one per material;
   moving parts are their own groups, so they keep moving */
function bake(group) {
  for (const c of [...group.children]) if (!c.isMesh && c.children.length) bake(c);
  const by = new Map(), drop = [];
  for (const c of group.children) {
    if (!c.isMesh) continue;
    c.updateMatrix();
    const g = (c.geometry.index ? c.geometry : c.geometry).clone().applyMatrix4(c.matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const k = c.material.uuid;
    if (!by.has(k)) by.set(k, { mat: c.material, list: [] });
    by.get(k).list.push(g.index ? g : g);
    drop.push(c);
  }
  for (const c of drop) group.remove(c);
  for (const { mat, list } of by.values()) {
    const allIdx = list.every((x) => x.index);
    const merged = mergeGeometries(allIdx ? list : list.map((x) => (x.index ? x.toNonIndexed() : x)));
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

/* the reel's frame on the rod */
function makePlace(g, onTopDefault) {
  const up = new THREE.Vector3(), right = new THREE.Vector3(), m = new THREE.Matrix4(), back = new THREE.Vector3();
  return function place(at, axis, onTop = onTopDefault) {
    g.position.copy(at);
    back.copy(axis).negate();
    up.set(0, 1, 0).addScaledVector(axis, -axis.y);
    if (up.lengthSq() < 1e-6) up.set(0, 0, 1);
    up.normalize();
    if (!onTop) up.negate();
    right.crossVectors(up, back).normalize();
    m.makeBasis(right, up, back);
    g.quaternion.setFromRotationMatrix(m);
  };
}

/* contact shapes given in a part's own frame (see contact_slimshi.js), moved into the world with
   that part's matrix; sc is the part's uniform scale, applied to radii and half sizes */
const SV = new THREE.Vector3();
function pushShapes(out, obj, list, sc = 1) {
  const m = obj.matrixWorld;
  for (const s of list) {
    const o = { t: s.t, n: s.n };
    if (s.t === 'cap' || s.t === 'cyl') { o.a = s.a.clone().applyMatrix4(m); o.b = s.b.clone().applyMatrix4(m); o.r = s.r * sc; }
    else if (s.t === 'box') {
      o.c = s.c.clone().applyMatrix4(m);
      o.x = SV.set(1, 0, 0).transformDirection(m).clone(); o.y = SV.set(0, 1, 0).transformDirection(m).clone(); o.z = SV.set(0, 0, 1).transformDirection(m).clone();
      o.h = s.h.map((v) => v * sc); o.rr = (s.rr || 0) * sc;
    } else if (s.t === 'sph') { o.c = s.c.clone().applyMatrix4(m); o.r = s.r * sc; }
    out.push(o);
  }
  return out;
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const box = (n, c, h, rr = 0) => ({ t: 'box', n, c, h, rr });
const cyl = (n, a, b, r) => ({ t: 'cyl', n, a, b, r });
const cap = (n, a, b, r) => ({ t: 'cap', n, a, b, r });
/* How much line is on a spool: the wound radius shrinks as line goes out, by area (each turn is
   one line thick): r = sqrt(rA^2 + (rF^2 - rA^2) * left). `cap` is the spool's capacity in metres. */
function fillRadius(rA, rF, out, cap) {
  const left = Math.min(1, Math.max(0, 1 - out / cap));
  return Math.sqrt(rA * rA + (rF * rF - rA * rA) * left);
}
/* What turned, and what turned it. Every reel keeps these, and nothing else writes them:
     crank   the angle the CRANK has been wound through by a hand (radians, signed) — only
             turn() advances it, so a spool spinning because line is going out never does;
     spool   the spool's own total angle, however it was turned;
     out     the line that is out (metres), and paid: the line that went out against the drag
             or in free spool.
   The coupling checks in tools_slimshi read them to say whether a hand moved what moved, and
   whether the spool turned by as much as the line that left it. */
/* The handle's turn as it is SEEN. The modes say how fast the hand winds, and that switches on
   and off from one frame to the next (a held button against a drag that slips and grips), so a
   crank set straight from it started and stopped in jerks. The handle has mass and so does the
   hand: its speed eases toward the wound rate in about a tenth of a second, and its angle is the
   integral of that speed. What the reel counts as wound (LOG) still uses the true rate. */
function crankEase() {
  let w = 0;
  return (rate, dt) => { w += (rate - w) * (1 - Math.exp(-dt * 9)); if (Math.abs(w) < 1e-3 && !rate) w = 0; return w * dt; };
}
function turnLog() { return { crank: 0, spool: 0, out: 0, paid: 0, wound: 0 }; }

/* Line out, told by the game every frame (setLineOut). Whatever left the reel without a payOut()
   call (a cast, a free-spool drop the method did not report) is returned as `free`, so the spool
   turns for it exactly once. */
function lineLedger() {
  const L = { out: 0, paid: 0, set: false };
  L.step = (m) => {
    if (!(m >= 0)) return 0;
    const d = m - L.out;
    L.out = m;
    if (!L.set || Math.abs(d) > 25) { L.set = true; L.paid = 0; return 0; }   // a new cast or a reset: no spin
    const free = Math.max(0, d - L.paid);
    L.paid = Math.max(0, L.paid - Math.max(0, d));
    return free;
  };
  return L;
}

/* ======================= spinning ======================= */
/* A spinning reel, part by part. Real proportions at size 1 (a 2500): foot 54 x 13 mm, stem
   26 mm, body 31 wide x 46 long x 44 tall, rotor 47 across, skirted spool dia 44 with 22 mm of
   line stroke, crank radius 30 mm, T-knob 26 mm; about 90 mm from the rear cap to the drag knob.
   Locals: +y away from the blank (down on a rod), -z toward the tip, +x the handle side;
   the foot's underside is at y = 0, and the whole part sits at y = SEAT in the reel's frame. */
export function spinningReel({ size = 1, lineColor = 0x8fc2a8, accent = 0xb8862e, body: bodyColor = 0x1c2024 } = {}) {
  const s = size;
  const g = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(s); body.position.y = SEAT; g.add(body);
  const bm = M.body(bodyColor), am = M.anod(accent), ch = M.chrome(), st = M.steel(), rb = M.rubber();
  const AX = 0.058;                                      // spool axis, below the foot
  const FT = 0.027;                                      // half the foot's length (a 54 mm foot)
  // foot: a flat tongue 54 x 13 mm with a low crown, its underside seated in the reel seat
  const foot = slab([[-FT, 0.0012], [FT, 0.0012], [FT - 0.004, 0.0055], [-FT + 0.004, 0.0055]], 0.013, bm, 0.001);
  foot.rotation.y = Math.PI / 2; body.add(foot);
  // stem: a moulded leg from the foot down to the gearbox
  {
    const leg = new THREE.Shape();
    leg.moveTo(-0.002, 0.004);
    leg.lineTo(0.012, 0.004);
    leg.bezierCurveTo(0.0128, 0.016, 0.015, 0.026, 0.0172, AX - 0.022);
    leg.lineTo(-0.0042, AX - 0.022);
    leg.bezierCurveTo(-0.003, 0.026, -0.006, 0.014, -0.002, 0.004);
    const m = shapeSlab(leg, 0.011, bm, 0.002); m.rotation.y = Math.PI / 2; body.add(m);
    // a rib down the back of the stem
    const rib = new THREE.Mesh(new RoundedBoxGeometry(0.0045, AX - 0.034, 0.006, 2, 0.0018), bm);
    rib.position.set(0, (AX - 0.034) / 2 + 0.008, 0.0122); rib.rotation.x = 0.12; body.add(rib);
  }
  // gearbox: a squat housing, 31 wide x 44 tall x 46 long, a side cover, the drive plate
  {
    const gb = latheZ([[0, -0.017], [0.019, -0.016], [0.0222, -0.011], [0.0232, -0.002], [0.022, 0.009], [0.0175, 0.021], [0.0095, 0.028], [0, 0.029]], bm, 44);
    gb.scale.set(0.66, 1, 1.0); gb.position.set(0, AX, 0.006); body.add(gb);
    // the side cover, left, a smaller egg with three screws
    const cov = latheZ([[0, 0], [0.0112, 0], [0.0126, 0.0018], [0.0122, 0.0038], [0, 0.0044]], bm, 32);
    cov.scale.set(1, 1.42, 1); cov.rotation.y = -Math.PI / 2; cov.position.set(-0.0146, AX, 0.008); body.add(cov);
    // a machined plate on the handle side where the drive gear runs
    const pl = lathe([[0, 0], [0.0136, 0], [0.0146, 0.0012], [0.014, 0.0026], [0, 0.003]], am, 40);
    pl.rotation.z = -Math.PI / 2; pl.position.set(0.0142, AX, 0.006); body.add(pl);
    for (const [x, z, sd] of [[0.0144, -0.004, -1], [0.0144, 0.02, -1], [-0.0148, 0.022, 1]]) { const sc = screw(0.0011, st); sc.rotation.z = sd * Math.PI / 2; sc.position.set(x, AX + 0.011, z); body.add(sc); }
    // rear cap, the anti-reverse lever and its stop pin
    const rc = latheZ([[0, 0], [0.0085, 0], [0.0098, 0.003], [0.0074, 0.006], [0, 0.0065]], bm, 28); rc.position.set(0, AX + 0.001, 0.027); body.add(rc);
    const ar = new THREE.Mesh(new RoundedBoxGeometry(0.0036, 0.0055, 0.012, 2, 0.0016), am); ar.position.set(0, AX - 0.0155, 0.019); ar.rotation.x = 0.5; body.add(ar);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.0045, 8), st); pin.rotation.x = Math.PI / 2; pin.position.set(0, AX - 0.0185, 0.0105); body.add(pin);
  }
  /* rotor: a cup round the spool's rear, two arms swept forward, the bail hinged at their tips */
  const rotor = new THREE.Group(); rotor.position.set(0, AX, -0.012); body.add(rotor);
  const bailPivot = new THREE.Group(); bailPivot.position.set(0, 0, -0.036); rotor.add(bailPivot);
  let ARC = 0, BR = 0;                                   // the bail wire's arc and radius
  {
    const cup = latheZ([[0.0125, 0.012], [0.0125, -0.004], [0.0202, -0.010], [0.0218, -0.008], [0.0222, -0.001], [0.0204, 0.007], [0.0172, 0.012]], bm, 48);
    rotor.add(cup);
    const ARM = 0.030;                                   // arm length past the cup's rim
    for (const sd of [-1, 1]) {
      const arm = slab([[-0.0058, 0], [0.0058, 0], [0.0044, ARM - 0.004], [-0.003, ARM], [-0.0058, ARM - 0.006]], 0.0052, bm, 0.0018);
      arm.rotation.set(Math.PI / 2, sd * 0.05, 0);       // the outline's +y turns to -z: forward
      arm.position.set(sd * 0.0228, 0, -0.008);
      rotor.add(arm);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 4;
      const w = new THREE.Mesh(new RoundedBoxGeometry(0.0028, 0.0105, 0.0068, 1, 0.0009), rb);
      w.position.set(Math.cos(a) * 0.0192, Math.sin(a) * 0.0192, -0.0045); w.rotation.z = a; rotor.add(w);
    }
    /* the bail: a wire from the hinge arm round the FRONT of the spool to the line roller — a
       151° arc, open at the back, never a closed collar round the spool */
    ARC = Math.PI * 0.84;
    BR = 0.0236;                                         // just outside the spool lip (22 mm)
    const wire = new THREE.Mesh(new THREE.TorusGeometry(BR, 0.00075, 7, 40, ARC), ch);
    wire.rotation.z = Math.PI / 2 + ARC / 2 - 0.05;      // the gap sits at the back, a touch left
    bailPivot.add(wire);
    // the line roller: a housing on the +x arm, a chrome roller on a nut
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.0054, 0.0075, 0.0105, 2, 0.0018), am);
    housing.position.set(BR - 0.0016, -0.0012, 0.0022); housing.rotation.z = -0.28; bailPivot.add(housing);
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.0027, 0.0027, 0.0062, 18), ch);
    roller.position.set(BR + 0.0012, -0.0016, 0.0022); bailPivot.add(roller);
    const rollerNut = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.0074, 10), am);
    rollerNut.position.copy(roller.position); bailPivot.add(rollerNut);
    // the hinge: a boss on the -x arm and its pivot screw
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.010, 16), bm);
    boss.position.set(-BR + 0.0016, -0.0012, 0.0022); bailPivot.add(boss);
    const pv = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.012, 10), ch);
    pv.position.copy(boss.position); bailPivot.add(pv);
  }
  /* spool: a skirted drum over the shaft, 22 mm of line in depth colour bands, a chromed front
     lip, the drag stack and a fluted knob; it strokes fore and aft on the shaft */
  const spoolG = new THREE.Group(); spoolG.position.set(0, AX, -0.020); body.add(spoolG);
  let spoolLineMat = null;
  {
    const c0 = new THREE.Color(lineColor), band = c0.clone().multiplyScalar(0.72).getHex();
    // the skirt (front collar) and the arbor behind it
    spoolG.add(latheZ([[0.0186, 0.0065], [0.0206, 0.0058], [0.0222, 0.0015], [0.0222, -0.0025], [0.0204, -0.0034]], ch, 48));
    spoolLineMat = lineMat([band, lineColor, band, lineColor]);
    spoolG.add(latheZ([[0.0114, 0.0062], [0.0142, 0.0056], [0.0156, 0.002], [0.0156, -0.0205], [0.0146, -0.0225]], spoolLineMat, 48));
    // the front flange and lip, the click plate, the drag knob
    spoolG.add(latheZ([[0.0160, -0.0228], [0.0206, -0.0236], [0.0220, -0.0256], [0.0212, -0.0274], [0.0162, -0.0277]], bm, 48));
    spoolG.add(latheZ([[0.0214, -0.0249], [0.0221, -0.0256], [0.0215, -0.0264], [0.0208, -0.0263]], ch, 48));
    spoolG.add(latheZ([[0.0102, -0.0276], [0.0146, -0.0278], [0.0164, -0.0288]], am, 36));
    spoolG.add(latheZ([[0, -0.0405], [0.0042, -0.0403], [0.0098, -0.0392], [0.0112, -0.0368], [0.0112, -0.0308], [0.0104, -0.0288]], rb, 36));
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.0012, 0.0066), rb); r.position.set(Math.cos(a) * 0.0112, Math.sin(a) * 0.0112, -0.0345); spoolG.add(r); }
  }
  /* handle: a shaft nut, a crank 30 mm from the shaft to the knob, the EVA T-knob */
  /* The crank is on the LEFT of the reel — the angler's right hand holds the rod and the reel,
     the left hand winds. The handle group is built on +x as before and then turned half a turn
     about the reel's own up axis and moved to −x, so the crank, the stem and the knob all come
     with it; every point measured from it (knobLocal) is in its own frame and needs no change. */
  const handle = new THREE.Group(); handle.position.set(-0.017, AX, 0.006); handle.rotation.y = Math.PI; body.add(handle);
  const KX = 0.036, knobG = new THREE.Group();
  {
    const nut = lathe([[0, 0], [0.0058, 0], [0.0064, 0.004], [0.0048, 0.008], [0, 0.0085]], am, 24); nut.rotation.z = -Math.PI / 2; handle.add(nut);
    const arm = slab([[-0.0042, -0.006], [0.0042, -0.006], [0.003, 0.028], [0.0024, 0.031], [-0.0024, 0.031], [-0.003, 0.028]], 0.0036, am, 0.0012);
    arm.rotation.y = Math.PI / 2; arm.position.x = 0.0086; handle.add(arm);
    // the T-knob turns freely on its stem (the hand does not roll a full turn with the crank: the
    // knob turns in the fingers), on a stem long enough that the fingers clear the reel
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0019, 0.0019, KX - 0.0058 - 0.0098, 10), st); stem.rotation.z = Math.PI / 2; stem.position.set(0.0098 + (KX - 0.0058 - 0.0098) / 2, 0.031, 0); handle.add(stem);
    knobG.position.set(KX, 0.031, 0); handle.add(knobG);
    const tk = new THREE.Mesh(new RoundedBoxGeometry(0.0115, 0.026, 0.0095, 4, 0.0044), M.eva()); knobG.add(tk);
    const tc = lathe([[0, 0], [0.0032, 0], [0.0032, 0.0015], [0, 0.002]], am, 16); tc.rotation.z = -Math.PI / 2; tc.position.set(0.0058, 0, 0); knobG.add(tc);
  }
  bake(body);
  const lineMesh = spoolG.children.find((c) => c.material === spoolLineMat);
  // the line from the spool over the bail roller: a few millimetres, but it is the line routing
  const wind = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.85 }));
  wind.frustumCulled = false; g.add(wind);
  const ROLL = new THREE.Vector3(0.0236 + 0.0012, -0.0016, 0.0022);    // the roller, in the bail's frame
  const ledger = lineLedger();
  const capM = 150 * s * s;
  let spin = 0, bailA = 0, bailT = 0, spiral = 0, rLine = 0.0156;
  const crank = crankEase();
  // the bail's two stops, and how far a hand has pushed it between them this frame
  const bailT0 = 0, bailT1 = -2.4;
  let bailK = 0, bailDriven = false;
  const LOG = turnLog();
  const P1 = new THREE.Vector3(), P2 = new THREE.Vector3();
  const R = {
    group: g, handle, rotor, spool: spoolG, bailOpen: false, kind: 'spin', handleSide: -1,
    knobLocal: new THREE.Vector3(KX, 0.031, 0), knobG, knobKind: 'T',
    lineExit: new THREE.Vector3(0, AX * s, -0.046 * s),
    footHalf: 0.027 * s, footTop: 0.0043 * s + 0.0003,
    place: makePlace(g, false),
    /* the foot's underside on the seat's barrel (radius r from the rod's axis) */
    setSeat(r) { body.position.y = r - 0.0012 * s + 0.0003; R.route(); },
    turn(rate, dt) {
      spin += crank(rate, dt);
      LOG.crank += rate * dt; LOG.wound += Math.abs(rate * dt) * 5.2 * rLine;
      handle.rotation.x = spin;
      // the paddle keeps its line fore and aft while the crank goes round it
      knobG.rotation.x = -spin + Math.PI / 2;
      rotor.rotation.z = -spin * 5.2;                       // 5.2:1
      spoolG.position.z = -0.020 + 0.0055 * Math.sin(spin * 0.8);
      /* The bail does not swing on its own. A hand flips it: the mode drives `bailK` from where
         its finger is (bailDrive), and the wire goes exactly that far. Only when nothing is
         driving it does it ease to its logical state — a reel put down, or a method that has
         not been taught the gesture yet. */
      if (bailDriven) { bailA = bailT0 + (bailT1 - bailT0) * bailK; bailDriven = false; }
      else bailA += (bailT - bailA) * Math.min(1, dt * 16);
      bailPivot.rotation.x = bailA;
      R.route();
    },
    /* where the line leaves the reel. Bail closed: over the line roller, which rides round with
       the rotor, and from there a short run back onto the spool. Bail open: straight off the
       spool's front lip, spiralling round it as it uncoils (the spool itself does not turn). */
    route() {
      body.updateMatrix(); rotor.updateMatrix(); bailPivot.updateMatrix(); spoolG.updateMatrix();
      const zc = spoolG.position.z - 0.009;
      if (!R.bailOpen && bailA > -0.4) {
        P1.copy(ROLL).applyMatrix4(bailPivot.matrix).applyMatrix4(rotor.matrix);   // body frame
        const a = Math.atan2(P1.y - AX, P1.x);
        P2.set(Math.cos(a) * rLine, AX + Math.sin(a) * rLine, zc + 0.006);
        P1.applyMatrix4(body.matrix); P2.applyMatrix4(body.matrix);
        R.lineExit.copy(P1);
        const w = wind.geometry.attributes.position;
        w.setXYZ(0, P2.x, P2.y, P2.z); w.setXYZ(1, P1.x, P1.y, P1.z); w.needsUpdate = true;
        wind.visible = true;
      } else {
        P1.set(Math.cos(spiral) * (rLine + 0.0035), AX + Math.sin(spiral) * (rLine + 0.0035), spoolG.position.z - 0.026).applyMatrix4(body.matrix);
        R.lineExit.copy(P1);
        wind.visible = false;
      }
    },
    // open, the bail swings back over the rotor so line comes off the spool lip
    setBail(open) { this.bailOpen = open; bailT = open ? bailT1 : bailT0; },
    /* The bail under a finger: k runs 0 (closed) to 1 (hard over). The mode advances k as the
       finger sweeps across the wire, so the bail moves exactly as far as the hand moves it, and
       stops the moment the hand does. `bailOpen` (what the line does) is the mode's own call. */
    bailDrive(k) { bailK = clamp(k, 0, 1); bailDriven = true; },
    bailK: () => bailK,
    /* where a fingertip pushes the bail over: the middle of the wire, on the open side of its
       arc, in world space — the part of a spinning reel a hand actually touches */
    bailPoint(out) {
      rotor.updateWorldMatrix(true, true);
      const a = Math.PI / 2 + ARC / 2 - 0.05 - ARC * 0.5;
      return out.set(Math.cos(a) * BR, Math.sin(a) * BR, 0).applyMatrix4(bailPivot.matrixWorld);
    },
    /* line leaving the reel without the handle turning. Bail open: it spirals off the spool
       lip and nothing turns at all. Bail closed: the drag is slipping, so the spool turns
       backwards under the stationary rotor, and the handle stays where the hand left it. */
    payOut(m) { LOG.paid += m; if (!this.bailOpen) { spoolG.rotation.z += m / rLine; ledger.paid += m; } },
    /* the line out (metres), every frame: the wound line thins as it goes out and fattens as it
       comes back; whatever went out unreported is shown the way it physically leaves */
    setLineOut(m) {
      const free = ledger.step(m);
      LOG.out = m;
      rLine = fillRadius(0.0118, 0.0156, ledger.out, capM);
      if (lineMesh) { const k = rLine / 0.0156; lineMesh.scale.set(k, k, 1); }
      if (free > 0) { if (R.bailOpen) spiral += free / rLine; else spoolG.rotation.z += free / rLine; }
      R.route();
    },
    lineOnSpool() { return rLine; },
    log: LOG,
    shapes(out = []) {
      body.updateWorldMatrix(true, true);
      pushShapes(out, body, SPIN_SHAPES, s);
      pushShapes(out, knobG, SPIN_KNOB, s);
      // the bail wire where a finger pushes it: a short length of the arc, so the fit can put
      // the pads ON it rather than near it
      bailPivot.updateWorldMatrix(true, true);
      pushShapes(out, bailPivot, SPIN_BAIL, s);
      return pushShapes(out, handle, SPIN_HANDLE, s);
    }
  };
  const SPIN_SHAPES = [
    box('foot', v3(0, 0.0034, 0), [0.0065, 0.0022, 0.027], 0.001),
    box('stem', v3(0, 0.02, -0.006), [0.0055, 0.016, 0.0095], 0.002),
    box('body', v3(0, AX, 0.012), [0.0153, 0.0225, 0.023], 0.011),
    cyl('spool', v3(0, AX, 0.0), v3(0, AX, -0.050), 0.0235),
    cyl('drag', v3(0, AX, -0.048), v3(0, AX, -0.061), 0.0112)
  ];
  const SPIN_KNOB = [box('knob', v3(0, 0, 0), [0.0058, 0.013, 0.0048], 0.0044)];
  // a 30 mm length of the bail's wire centred where a finger flips it (the middle of the arc)
  const SPIN_BAIL = (() => {
    const a0 = Math.PI / 2 + ARC / 2 - 0.05 - ARC * 0.5;
    const p = (t) => v3(Math.cos(a0 + t) * BR, Math.sin(a0 + t) * BR, 0);
    return [cap('bail', p(-0.32), p(0.32), 0.0016)];
  })();
  const SPIN_HANDLE = [
    cap('crank', v3(0.0086, -0.004, 0), v3(0.0086, 0.031, 0), 0.0026),
    cap('crank', v3(0.0098, 0.031, 0), v3(KX - 0.0058, 0.031, 0), 0.0019),
    cyl('crank', v3(0, 0, 0), v3(0.0085, 0, 0), 0.0064)
  ];
  knobG.rotation.x = Math.PI / 2;
  R.route();
  return R;
}

/* ======================= baitcaster ======================= */
/* A low-profile baitcaster. Real proportions: a foot 54 x 13 mm on a 30 mm stem, side plates 40
   tall x 62 long, 50 across the cheeks, a spool 34 across, a crank 40 mm from shaft to paddle.
   It sits on TOP of the blank, so +y is up; -z is toward the tip (the level-wind end), +x the
   handle side; the foot's underside is at y = 0. */
export function baitcaster({ lineColor = 0x2a5a3a, accent = 0xa8282a, body: bodyColor = 0x1a1d21 } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.position.y = SEAT; g.add(body);
  const bm = M.body(bodyColor), am = M.anod(accent), ch = M.chrome(), al = M.alu(0x4e545a), st = M.steel();
  const SY = 0.030;                                        // spool axis, above the foot
  const HALF = 0.0245;                                     // half the width across the cheeks
  // foot: a 54 x 13 mm tongue with a crown, a stem up to the frame
  const foot = slab([[-0.027, 0.001], [0.027, 0.001], [0.0235, 0.0055], [-0.0235, 0.0055]], 0.013, bm, 0.001);
  foot.rotation.y = Math.PI / 2; body.add(foot);
  const stem = slab([[-0.012, 0.005], [0.012, 0.005], [0.0155, SY - 0.019], [-0.0155, SY - 0.019]], 0.014, bm, 0.0018);
  stem.rotation.y = Math.PI / 2; body.add(stem);
  // side plates: a low teardrop, blunt at the back and drawn out toward the level-wind; the
  // palming plate (left) is a touch larger
  const tear = (rz, ry) => {
    const sh = new THREE.Shape();
    sh.moveTo(-rz, 0);
    sh.bezierCurveTo(-rz, ry * 0.92, -rz * 0.15, ry * 1.12, rz * 0.55, ry * 0.98);
    sh.bezierCurveTo(rz * 1.12, ry * 0.8, rz * 1.16, -ry * 0.72, rz * 0.6, -ry * 0.96);
    sh.bezierCurveTo(-rz * 0.15, -ry * 1.1, -rz, -ry * 0.82, -rz, 0);
    return sh;
  };
  const PLATE_T = 0.0105;
  for (const sd of [-1, 1]) {
    const big = sd < 0 ? 1 : 0.92;
    const pl = shapeSlab(tear(0.031 * big, 0.020 * big), PLATE_T, sd > 0 ? bm : bm, 0.0022);
    pl.rotation.y = Math.PI / 2;                           // the outline's +x now runs toward +z
    pl.position.set(sd * (HALF - PLATE_T / 2), SY, 0.002 * sd);
    body.add(pl);
    // a decor ring machined into each plate
    const ringG = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.00055, 6, 40), sd > 0 ? am : al);
    ringG.rotation.y = Math.PI / 2; ringG.position.set(sd * (HALF + 0.0002), SY, 0.004); body.add(ringG);
  }
  // frame rails across the top and bottom of the plates, three posts between them
  for (const [y, z, r] of [[SY + 0.0165, -0.014, 0.0026], [SY - 0.0195, -0.014, 0.0034], [SY + 0.014, 0.021, 0.0024]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, HALF * 2 - 0.004, 16), bm);
    b.rotation.z = Math.PI / 2; b.position.set(0, y, z); body.add(b);
  }
  // the gear housing bulging from the right plate, and the cast-control cap on it
  {
    const gh = latheX([[0, 0], [0.0145, 0], [0.0162, 0.004], [0.0142, 0.009], [0, 0.0105]], bm, 36);
    gh.position.set(HALF + 0.001, SY - 0.001, 0.006); body.add(gh);
    const cc = latheX([[0, 0], [0.0055, 0], [0.006, 0.0028], [0.005, 0.005], [0, 0.0056]], am, 24);
    cc.position.set(HALF + 0.0105, SY - 0.003, -0.005); body.add(cc);
  }
  // brake dial on the left plate, with tick marks round it
  {
    const dial = latheX([[0, 0], [0.0105, 0], [0.0112, 0.0018], [0.0098, 0.0028], [0, 0.0032]], al, 32);
    dial.rotation.z = Math.PI / 2; dial.position.set(-HALF - 0.001, SY, 0.002); body.add(dial);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.0005, 0.0018), ch);
      t.position.set(-HALF - 0.0032, SY + Math.cos(a) * 0.0082, 0.002 + Math.sin(a) * 0.0082); t.rotation.x = -a; body.add(t);
    }
  }
  /* spool: aluminium flanges 34 across, line between them on a 12 mm arbor */
  const spoolG = new THREE.Group(); spoolG.position.set(0, SY, 0); body.add(spoolG);
  let spoolLineMat = null;
  {
    spoolG.add(latheX([[0.007, -0.0155], [0.0172, -0.0155], [0.0177, -0.0142], [0.007, -0.0138]], al, 40));
    spoolG.add(latheX([[0.007, 0.0138], [0.0177, 0.0142], [0.0172, 0.0155], [0.007, 0.0155]], al, 40));
    spoolLineMat = lineMat([lineColor, lineColor]);
    spoolG.add(latheX([[0.007, -0.0142], [0.0122, -0.0142], [0.0128, -0.011], [0.0128, 0.011], [0.0122, 0.0142], [0.007, 0.0142]], spoolLineMat, 40));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const h = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0021, 0.0011, 10), M.rubber()); h.rotation.z = Math.PI / 2; h.position.set(-0.0158, Math.cos(a) * 0.0105, Math.sin(a) * 0.0105); spoolG.add(h); }
  }
  // thumb bar (clutch): a paddle under the spool, ahead of the plates, the fingers reach it
  const thumb = new THREE.Group(); thumb.position.set(0, SY - 0.0175, 0.0155); body.add(thumb);
  { const bar = slab([[-0.0155, -0.0018], [0.0155, -0.0018], [0.0145, 0.0032], [-0.0145, 0.0032]], 0.0092, am, 0.0016); bar.rotation.x = Math.PI / 2 + 0.3; thumb.add(bar); }
  // level-wind: a slotted tube across the front at spool height, the guide riding the worm
  const lw = new THREE.Group(); lw.position.set(0, SY - 0.0035, -0.0245); body.add(lw);
  {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, HALF * 2 - 0.003, 16), bm); tube.rotation.z = Math.PI / 2; lw.add(tube);
    const worm = new THREE.Mesh(new THREE.CylinderGeometry(0.0017, 0.0017, HALF * 2 - 0.003, 10), st); worm.rotation.z = Math.PI / 2; worm.position.y = 0.0038; lw.add(worm);
    // the line guide's crossbar travels along the tube
    const lwGuide = new THREE.Group(); lw.add(lwGuide);
    const post = new THREE.Mesh(new RoundedBoxGeometry(0.0042, 0.0115, 0.005, 2, 0.0014), bm); post.position.y = 0.0062; lwGuide.add(post);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0021, 0.00065, 8, 18), ch); eye.position.y = 0.0115; lwGuide.add(eye);
    lw.userData.guide = lwGuide;
  }
  // star drag on the right, then the double-paddle crank
  const star = new THREE.Group(); star.position.set(HALF + 0.0075, SY - 0.001, 0.004); body.add(star);
  {
    const hub = latheX([[0, 0], [0.0038, 0], [0.0038, 0.003], [0, 0.003]], am, 20); star.add(hub);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const p = new THREE.Mesh(new RoundedBoxGeometry(0.0026, 0.0105, 0.0042, 2, 0.0012), am); p.position.set(0.0016, Math.cos(a) * 0.0072, Math.sin(a) * 0.0072); p.rotation.x = -a; star.add(p); }
  }
  const handle = new THREE.Group(); handle.position.set(-(HALF + 0.0095), SY - 0.001, 0.004); handle.rotation.y = Math.PI; body.add(handle);
  const PX = 0.0215, paddles = [];
  {
    handle.add(latheX([[0, 0], [0.004, 0], [0.004, 0.004], [0, 0.0045]], ch, 16));
    const arm = slab([[-0.004, -0.022], [0.004, -0.022], [0.0055, -0.002], [0.0048, 0.018], [-0.0048, 0.018], [-0.0055, -0.002]], 0.0034, al, 0.0011);
    arm.rotation.y = Math.PI / 2; arm.position.x = 0.0042; handle.add(arm);
    // two paddles, each turning on its own stem; the stems hold them clear of the side plate so
    // the fingers round a paddle never touch the reel
    for (const sd of [-1, 1]) {
      const stemH = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, PX - 0.0036 - 0.006, 10), st); stemH.rotation.z = Math.PI / 2; stemH.position.set(0.006 + (PX - 0.0036 - 0.006) / 2, sd * 0.020, 0); handle.add(stemH);
      const pg = new THREE.Group(); pg.position.set(PX, sd * 0.020, 0); handle.add(pg); paddles.push(pg);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 20, 14), M.eva()); pad.scale.set(0.5, 1.35, 0.58); pg.add(pad);
    }
  }
  bake(body);
  /* the bird's nest: when the spool overruns, loose turns lift off the arbor and lap back over
     themselves. Loops of line bulge out between the plates and over the front bar, a few hang
     down past the level-wind. Built once, hidden; setNest(k) shows a share of it. */
  const nest = new THREE.Group(); nest.position.set(0, SY, 0); nest.visible = false; body.add(nest);
  {
    const nm = new THREE.MeshStandardMaterial({ color: lineColor, roughness: 0.45 });
    let sd = 7;
    const r1 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 26; i++) {
      const pts = [];
      const a0 = r1() * Math.PI * 2, span = 1.6 + r1() * 3.4, x0 = (r1() - 0.5) * 0.026;
      const n = 7 + ((r1() * 5) | 0);
      for (let k = 0; k <= n; k++) {
        const u = k / n, a = a0 + span * u;
        // most of each loop rides the spool, its middle lifts well clear of it
        const lift = Math.sin(Math.PI * u) * (0.004 + r1() * (i < 18 ? 0.011 : 0.022));
        const r = 0.0128 + lift + (r1() - 0.5) * 0.0012;
        const x = clamp(x0 + (r1() - 0.5) * 0.012 * Math.sin(Math.PI * u), -0.0175, 0.0175) * (lift > 0.012 ? 1.25 : 1);
        pts.push(new THREE.Vector3(x, Math.cos(a) * r, Math.sin(a) * r));
      }
      // the last few drop over the front and hang
      if (i >= 22) { const e = pts[pts.length - 1]; pts.push(new THREE.Vector3(e.x, e.y - 0.012 - r1() * 0.02, e.z - 0.006)); }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.00032, 4, false);
      const m = new THREE.Mesh(geo, nm); m.userData.order = i; nest.add(m);
    }
  }
  let spin = 0, out = 0, rLine = 0.0128;
  const crank = crankEase();
  // how far the thumb has pushed the clutch bar down (0 up, 1 free spool)
  let clutchK = 0, clutchDriven = false;
  const applyClutch = () => { thumb.rotation.x = 0.35 * clutchK; thumb.position.y = SY - 0.0175 - 0.003 * clutchK; };
  const LOG = turnLog();
  const lineMesh = spoolG.children.find((c) => c.material === spoolLineMat);
  const ledger = lineLedger();
  const BAIT_SHAPES = [
    box('foot', v3(0, 0.0033, 0), [0.0065, 0.0023, 0.027], 0.001),
    box('stem', v3(0, 0.008, 0), [0.0075, 0.0035, 0.0155], 0.0015),
    box('body', v3(0, SY, 0.001), [HALF, 0.0205, 0.032], 0.012),
    cyl('body', v3(HALF, SY - 0.001, 0.006), v3(HALF + 0.0105, SY - 0.001, 0.006), 0.0162),
    cyl('levelwind', v3(-HALF, SY - 0.0035, -0.0245), v3(HALF, SY - 0.0035, -0.0245), 0.0045),
    box('thumbbar', v3(0, SY - 0.0175, 0.0155), [0.0155, 0.0026, 0.0047], 0.0015),
    cyl('star', v3(HALF + 0.007, SY - 0.001, 0.004), v3(HALF + 0.0105, SY - 0.001, 0.004), 0.0112)
  ];
  const BAIT_HANDLE = [
    cap('crank', v3(0.0042, -0.022, 0), v3(0.0042, 0.018, 0), 0.0046),
    cap('crank', v3(0.006, 0.020, 0), v3(PX - 0.0036, 0.020, 0), 0.0015),
    cap('crank', v3(0.006, -0.020, 0), v3(PX - 0.0036, -0.020, 0), 0.0015),
    cyl('crank', v3(0, 0, 0), v3(0.0045, 0, 0), 0.0042)
  ];
  const PAD = [box('knob', v3(0, 0, 0), [0.0037, 0.0097, 0.0042], 0.0035)];
  for (const pg of paddles) pg.rotation.x = Math.PI / 2;
  const R = {
    // 0..1: how much of the nest shows (strands left / strands at the start)
    setNest(k) {
      nest.visible = k > 0;
      const n = Math.round(clamp(k, 0, 1) * nest.children.length);
      nest.children.forEach((m) => { m.visible = m.userData.order < n; });
    },
    group: g, handle, spool: spoolG, bailOpen: false, kind: 'bait', handleSide: -1,
    knobLocal: new THREE.Vector3(PX, 0.020, 0), knobG: paddles[1], knobKind: 'T',
    lineExit: new THREE.Vector3(0, SEAT + SY + 0.0015, -0.0245),
    footHalf: 0.027, footTop: 0.0048,
    place: makePlace(g, true),
    setSeat(r) { body.position.y = r - 0.001 + 0.0003; R.lineExit.y = body.position.y + SY + 0.0015; },
    turn(rate, dt) {
      clutchDriven = false;
      spin += crank(rate, dt);
      LOG.crank += rate * dt; LOG.wound += Math.abs(rate * dt) * 6.4 * rLine;
      // The crank axle points +x here and -x on the spinning reel (this one sits on top of the
      // blank, the other hangs under it). Winding in must look the same on both: the top of the
      // crank circle swings toward the rod tip. About -x that is a positive turn; about +x it is
      // a negative one, so the sign flips with the mount.
      handle.rotation.x = -spin;
      for (const pg of paddles) pg.rotation.x = spin + Math.PI / 2;
      spoolG.rotation.x = spin * 6.4 + out;
      // the level-wind guide rides its worm, and the line leaves through its eye
      const lg = lw.userData.guide; if (lg) { lg.position.x = Math.sin(spin * 0.32) * 0.013; R.lineExit.x = lg.position.x; }
    },
    // free spool: the thumb bar is pressed down. Like the bail, the bar does not move on its
    // own — the thumb pushes it (clutchDrive), and it goes exactly as far as the thumb does.
    setBail(open) { this.bailOpen = open; if (!clutchDriven) { clutchK = open ? 1 : 0; applyClutch(); } },
    clutchDrive(k) { clutchK = clamp(k, 0, 1); clutchDriven = true; applyClutch(); },
    clutchK: () => clutchK,
    /* where the thumb presses: the top face of the clutch bar, in world space */
    clutchPoint(out) { body.updateWorldMatrix(true, true); return out.copy(thumb.position).add(v3(0, 0.004, 0)).applyMatrix4(body.matrixWorld); },
    // line leaving: in free spool or against the drag the spool spins back, the crank stays put
    payOut(m) { LOG.paid += m; out -= m / rLine; spoolG.rotation.x = spin * 6.4 + out; ledger.paid += m; },
    /* the line out: the wound line thins as it goes; on a cast the spool spins with it (that is
       what overruns into a bird's nest when the thumb comes off too early) */
    setLineOut(m) {
      const free = ledger.step(m);
      LOG.out = m;
      rLine = fillRadius(0.0085, 0.0128, ledger.out, 120);
      if (lineMesh) { const k = rLine / 0.0128; lineMesh.scale.set(1, k, k); }
      if (free > 0) { out -= free / rLine; spoolG.rotation.x = spin * 6.4 + out; }
    },
    lineOnSpool() { return rLine; },
    log: LOG,
    shapes(o = []) {
      body.updateWorldMatrix(true, true);
      pushShapes(o, body, BAIT_SHAPES, 1);
      pushShapes(o, paddles[1], PAD, 1);
      pushShapes(o, paddles[0], PAD.map((q) => ({ ...q, n: 'paddle' })), 1);
      return pushShapes(o, handle, BAIT_HANDLE, 1);
    }
  };
  return R;
}

/* ======================= conventional (jigging) ======================= */
export function conventionalReel({ lineColors = [0xd23a2a, 0xe8c02a, 0x3a9a4a, 0x2a6ad8, 0x8a3ab8], body: bodyColor = 0x2a2e34 } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.position.y = SEAT; g.add(body);
  // a 300-class jigging reel: plates 68 mm across, drum 60, 50 wide, a 57 mm crank
  const K = 0.76; body.scale.setScalar(K);
  const gold = M.anod(0xc8962e), bm = M.body(bodyColor), al = M.alu(0x3a4046), ch = M.chrome(), st = M.steel();
  const SY = 0.05;
  // the rod clamp: a saddle on the seat, two bolts
  const clamp = slab([[-0.035, 0], [0.035, 0], [0.03, 0.006], [-0.03, 0.006]], 0.02, bm, 0.0015); clamp.rotation.y = Math.PI / 2; body.add(clamp);
  for (const z of [-0.02, 0.02]) { const b = screw(0.002, st); b.position.set(0, 0.007, z); body.add(b); }
  // side plates: machined, a groove ring, a raised hub; gold on the handle side
  for (const sd of [-1, 1]) {
    const plate = lathe([[0, 0], [0.04, 0], [0.044, 0.002], [0.045, 0.006], [0.044, 0.011], [0.041, 0.013], [0.03, 0.013], [0.029, 0.014], [0.018, 0.014], [0.016, 0.017], [0, 0.018]], sd > 0 ? gold : al, 56);
    plate.rotation.z = -sd * Math.PI / 2; plate.position.set(sd * 0.033, SY, 0); body.add(plate);
    const groove = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0008, 6, 48), M.rubber()); groove.rotation.y = Math.PI / 2; groove.position.set(sd * 0.0462, SY, 0); body.add(groove);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; const sc = screw(0.0014, st); sc.rotation.z = -sd * Math.PI / 2; sc.position.set(sd * 0.0465, SY + Math.cos(a) * 0.038, Math.sin(a) * 0.038); body.add(sc); }
  }
  for (const [y, z] of [[SY + 0.04, 0.012], [SY - 0.035, 0.026], [SY - 0.035, -0.026]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.066, 18), bm); b.rotation.z = Math.PI / 2; b.position.set(0, y, z); body.add(b); }
  for (const z of [-0.022, 0.022]) { const p = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.012, 0.01, 2, 0.003), bm); p.position.set(0, 0.012, z); body.add(p); }
  // the drum: PE braid in 10 m colour bands
  const drumG = new THREE.Group(); drumG.position.y = SY; body.add(drumG);
  drumG.add(latheX([[0.012, -0.028], [0.039, -0.028], [0.04, -0.026], [0.03, -0.024], [0.03, 0.024], [0.04, 0.026], [0.039, 0.028], [0.012, 0.028]], al, 56));
  const drumLineMat = lineMat(lineColors, true);
  drumG.add(latheX([[0.03, -0.0238], [0.0355, -0.0236], [0.0362, -0.02], [0.0362, 0.02], [0.0355, 0.0236], [0.03, 0.0238]], drumLineMat, 56));
  // lever drag, a clicker button, the handle with a power knob
  const lever = new THREE.Group(); lever.position.set(0.047, SY + 0.012, -0.006); body.add(lever);
  {
    const l = slab([[-0.004, 0], [0.004, 0], [0.003, 0.04], [-0.003, 0.04]], 0.006, M.anod(0xc23a2a), 0.0018); l.rotation.y = Math.PI / 2; l.position.x = 0.003; lever.add(l);
    const tipK = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 16, 12), M.anod(0xc23a2a)); tipK.position.set(0.003, 0.041, 0); lever.add(tipK);
  }
  const click = new THREE.Mesh(new RoundedBoxGeometry(0.004, 0.006, 0.008, 2, 0.0015), ch); click.position.set(-0.047, SY - 0.02, 0.022); body.add(click);
  const handle = new THREE.Group(); handle.position.set(-0.051, SY, 0); handle.rotation.y = Math.PI; body.add(handle);
  {
    handle.add(latheX([[0, 0], [0.006, 0], [0.006, 0.005], [0, 0.0055]], ch, 20));
    const arm = slab([[-0.0065, -0.012], [0.0065, -0.012], [0.0045, 0.075], [-0.0045, 0.075]], 0.005, al, 0.0016);
    arm.rotation.y = Math.PI / 2; arm.position.x = 0.0065; handle.add(arm);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.012, 10), st); stem.rotation.z = Math.PI / 2; stem.position.set(0.013, 0.07, 0); handle.add(stem);
    const kn = latheX([[0, 0], [0.011, 0.001], [0.0135, 0.008], [0.0135, 0.02], [0.011, 0.026], [0, 0.027]], M.eva(), 28); kn.position.set(0.017, 0.07, 0); handle.add(kn);
  }
  bake(body);
  let spin = 0, out = 0, rLine = 0.0362 * K;
  const crank = crankEase();
  const LOG = turnLog();
  const lineMesh = drumG.children.find((c) => c.material === drumLineMat);
  const ledger = lineLedger();
  const CONV_SHAPES = [
    box('foot', v3(0, 0.003, 0), [0.012, 0.003, 0.035], 0.0015),
    cyl('body', v3(-0.051, SY, 0), v3(0.051, SY, 0), 0.0455),
    box('body', v3(0, 0.012, 0), [0.03, 0.007, 0.027], 0.003)
  ];
  const CONV_HANDLE = [
    cap('crank', v3(0.0065, -0.012, 0), v3(0.0065, 0.075, 0), 0.0055),
    cyl('knob', v3(0.017, 0.07, 0), v3(0.044, 0.07, 0), 0.0135),
    cyl('crank', v3(0, 0, 0), v3(0.0065, 0, 0), 0.0062)
  ];
  const R = {
    group: g, handle, bailOpen: false, kind: 'conv', handleSide: -1, lever, drum: drumG, knobKind: 'barrel',
    knobLocal: new THREE.Vector3(0.03 * K, 0.07 * K, 0),
    lineExit: new THREE.Vector3(0, SEAT + (SY + 0.034) * K, -0.028 * K),
    footHalf: 0.035 * K, footTop: 0.006 * K + 0.0003,
    place: makePlace(g, true),
    setSeat(r) { body.position.y = r + 0.0003; R.lineExit.y = body.position.y + (SY + 0.034) * K; },
    turn(rate, dt) { spin += crank(rate, dt); LOG.crank += rate * dt; LOG.wound += Math.abs(rate * dt) * 4.2 * rLine; handle.rotation.x = -spin; drumG.rotation.x = spin * 4.2 + out; },
    // free spool: the lever goes forward to its stop and the drum runs free
    setBail(open) { this.bailOpen = open; lever.rotation.x = open ? 0.6 : -0.35; },
    // a falling jig pulls line off a free drum (or a fish takes it against the drag): the drum
    // spins backwards on its own, the handle does not move
    payOut(m) { LOG.paid += m; out -= m / rLine; drumG.rotation.x = spin * 4.2 + out; ledger.paid += m; },
    setLineOut(m) {
      const free = ledger.step(m);
      LOG.out = m;
      rLine = fillRadius(0.0305 * K, 0.0362 * K, ledger.out, 300);
      if (lineMesh) { const k = rLine / (0.0362 * K); lineMesh.scale.set(1, k, k); }
      if (free > 0) { out -= free / rLine; drumG.rotation.x = spin * 4.2 + out; }
    },
    lineOnSpool() { return rLine; },
    log: LOG,
    shapes(o = []) {
      body.updateWorldMatrix(true, true);
      pushShapes(o, body, CONV_SHAPES, K);
      return pushShapes(o, handle, CONV_HANDLE, K);
    }
  };
  return R;
}

export function reelFor(spec = { kind: 'spin', size: 1 }) {
  if (spec.kind === 'bait') return baitcaster(spec);
  if (spec.kind === 'conv') return conventionalReel(spec);
  return spinningReel(spec);
}

/* ======================= fly (large arbor) ======================= */
/* hangs under the rod at the butt; the spool turns about x and its handle is on the +x face
   (the angler's left: wound with the left hand, the rod in the right) */
export function flyReel({ lineColor = 0xd6e84a, backing = 0xf2efe6, frameColor = 0x2a3034, accent = 0x8a6a3a } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.position.y = SEAT; g.add(body);
  const fm = M.anod(frameColor), am = M.anod(accent), st = M.steel();
  const CY = 0.060, R = 0.0425, Wd = 0.030;
  const foot = slab([[-0.026, 0.001], [0.026, 0.001], [0.0225, 0.005], [-0.0225, 0.005]], 0.012, fm, 0.001); foot.rotation.y = Math.PI / 2; body.add(foot);
  const pillar = slab([[-0.008, 0.002], [0.008, 0.002], [0.012, CY - R + 0.004], [-0.012, CY - R + 0.004]], 0.008, fm, 0.0015); pillar.rotation.y = Math.PI / 2; body.add(pillar);
  // frame: the back plate (-x) as a ported disc, a cage of three posts to the front rim
  const back = latheX([[0, -Wd / 2 - 0.004], [R + 0.002, -Wd / 2 - 0.004], [R + 0.003, -Wd / 2 - 0.002], [R + 0.002, -Wd / 2], [0, -Wd / 2]], fm, 64);
  back.position.y = CY; body.add(back);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.0012, 20), M.rubber()); p.rotation.z = Math.PI / 2; p.position.set(-Wd / 2 - 0.0046, CY + Math.cos(a) * 0.027, Math.sin(a) * 0.027); body.add(p); }
  for (const a of [Math.PI * 0.75, Math.PI * 1.25, Math.PI]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, Wd + 0.006, 10), fm); p.rotation.z = Math.PI / 2; p.position.set(0, CY + Math.cos(a) * (R + 0.001), Math.sin(a) * (R + 0.001)); body.add(p); }
  // drag knob on the back plate
  const dk = latheX([[0, 0], [0.011, 0], [0.012, 0.004], [0.01, 0.008], [0, 0.0085]], am, 28); dk.rotation.z = Math.PI / 2; dk.position.set(-Wd / 2 - 0.004, CY, 0); body.add(dk);
  // spool: front face with ports, a wide arbor with backing and fly line, the handle
  const spool = new THREE.Group(); spool.position.y = CY; body.add(spool);
  spool.add(latheX([[0.006, Wd / 2 - 0.001], [R, Wd / 2 - 0.001], [R + 0.0015, Wd / 2 + 0.0015], [R, Wd / 2 + 0.003], [0.006, Wd / 2 + 0.003]], fm, 64));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.0008, 22), M.rubber()); p.rotation.z = Math.PI / 2; p.position.set(Wd / 2 + 0.0032, Math.cos(a) * 0.028, Math.sin(a) * 0.028); spool.add(p); }
  spool.add(latheX([[0.022, -Wd / 2 + 0.002], [0.03, -Wd / 2 + 0.002], [0.03, Wd / 2 - 0.002], [0.022, Wd / 2 - 0.002]], lineMat([backing]), 56));
  const flyLineMat = lineMat([lineColor]);
  spool.add(latheX([[0.0298, -Wd / 2 + 0.002], [0.0385, -Wd / 2 + 0.003], [0.039, 0], [0.0385, Wd / 2 - 0.003], [0.0298, Wd / 2 - 0.002]], flyLineMat, 56));
  const handle = new THREE.Group(); handle.position.x = -(Wd / 2 + 0.0032); handle.rotation.y = Math.PI; spool.add(handle);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.006, 10), st); stem.rotation.z = Math.PI / 2; stem.position.set(0.003, 0.033, 0); handle.add(stem);
  const kn = latheX([[0, 0], [0.0055, 0.0005], [0.0062, 0.006], [0.0058, 0.02], [0.0048, 0.023], [0, 0.0235]], M.anod(0x3a2a1a), 24); kn.position.set(0.005, 0.033, 0); handle.add(kn);
  bake(body);
  let spin = 0, rLine = 0.0385;
  const crank = crankEase();
  const LOG = turnLog();
  const lineMesh = spool.children.find((c) => c.material === flyLineMat);
  const ledger = lineLedger();
  const FLY_SHAPES = [
    box('foot', v3(0, 0.003, 0), [0.006, 0.002, 0.026], 0.001),
    box('stem', v3(0, (0.002 + CY - R + 0.004) / 2, 0), [0.004, (CY - R + 0.002) / 2, 0.011], 0.0015),
    cyl('body', v3(-Wd / 2 - 0.0085, CY, 0), v3(Wd / 2 + 0.004, CY, 0), R + 0.003)
  ];
  const FLY_HANDLE = [cyl('knob', v3(0.005, 0.033, 0), v3(0.0285, 0.033, 0), 0.0062), cap('crank', v3(0, 0.033, 0), v3(0.006, 0.033, 0), 0.002)];
  const F = {
    group: g, handle, spool, bailOpen: false, kind: 'fly', handleSide: -1, knobKind: 'barrel',
    knobLocal: new THREE.Vector3(0.017, 0.033, 0),
    lineExit: new THREE.Vector3(0, SEAT + CY - 0.039, 0),
    footHalf: 0.026, footTop: 0.0043,
    place: makePlace(g, false),
    setSeat(r) { body.position.y = r - 0.001 + 0.0003; F.lineExit.y = body.position.y + CY - rLine; },
    // the line leaves the bottom of the spool and the reel hangs under the blank, so a retrieve
    // has to draw that bottom surface back toward the butt. The handle is bolted to the spool
    // face, so it simply follows.
    turn(rate, dt) { spin += crank(rate, dt); LOG.crank += rate * dt; LOG.wound += Math.abs(rate * dt) * rLine; spool.rotation.x = -spin; },
    setBail(open) { this.bailOpen = open; },
    // a fly reel is direct drive: line pulled off spins the spool and its handle with it
    payOut(m) { LOG.paid += m; spin -= m / rLine; spool.rotation.x = -spin; ledger.paid += m; },
    // a weight-forward line is ~27 m: as it goes out the wound line drops toward the backing
    setLineOut(m) {
      const free = ledger.step(m);
      LOG.out = m;
      rLine = fillRadius(0.0300, 0.0385, ledger.out, 27);
      if (lineMesh) { const k = rLine / 0.0385; lineMesh.scale.set(1, k, k); }
      F.lineExit.y = body.position.y + CY - rLine;
      if (free > 0) { spin -= free / rLine; spool.rotation.x = -spin; }
    },
    lineOnSpool() { return rLine; },
    log: LOG,
    shapes(o = []) {
      body.updateWorldMatrix(true, true);
      pushShapes(o, body, FLY_SHAPES, 1);
      return pushShapes(o, handle, FLY_HANDLE, 1);
    }
  };
  return F;
}

/* ======================= inline ice reel ======================= */
export function inlineReel({ lineColor = 0x9ad0e8, color = 0x1f5aa8 } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.position.y = SEAT; g.add(body);
  const bm = M.body(color), am = M.anod(0xd0d4d8), st = M.steel();
  const CY = 0.03, R = 0.024, Wd = 0.026;
  const foot = slab([[-0.024, 0.001], [0.024, 0.001], [0.0205, 0.0045], [-0.0205, 0.0045]], 0.011, bm, 0.001); foot.rotation.y = Math.PI / 2; body.add(foot);
  const pillar = slab([[-0.006, 0.002], [0.006, 0.002], [0.008, CY - R + 0.003], [-0.008, CY - R + 0.003]], 0.007, bm, 0.0012); pillar.rotation.y = Math.PI / 2; body.add(pillar);
  // a closed round housing, open at the front for the line, a drag star on the back
  { const hs = latheX([[0, -Wd / 2], [R + 0.002, -Wd / 2], [R + 0.003, -Wd / 2 + 0.003], [R + 0.003, Wd / 2 - 0.004], [R + 0.002, Wd / 2 - 0.002], [R - 0.004, Wd / 2 - 0.002]], bm, 56); hs.position.y = CY; body.add(hs); }
  const spool = new THREE.Group(); spool.position.y = CY; body.add(spool);
  spool.add(latheX([[0.005, Wd / 2 - 0.004], [R - 0.001, Wd / 2 - 0.004], [R - 0.001, Wd / 2 - 0.001], [0.005, Wd / 2 - 0.001]], am, 48));
  const inLineMat = lineMat([lineColor]);
  spool.add(latheX([[0.012, -Wd / 2 + 0.003], [0.0185, -Wd / 2 + 0.003], [0.0185, Wd / 2 - 0.005], [0.012, Wd / 2 - 0.005]], inLineMat, 40));
  const handle = new THREE.Group(); handle.position.x = -(Wd / 2 - 0.001); handle.rotation.y = Math.PI; spool.add(handle);
  const arm = slab([[-0.003, -0.004], [0.003, -0.004], [0.0022, 0.019], [-0.0022, 0.019]], 0.0025, am, 0.0008); arm.rotation.y = Math.PI / 2; arm.position.x = 0.0015; handle.add(arm);
  const kn = latheX([[0, 0], [0.0035, 0.0005], [0.004, 0.004], [0.0036, 0.012], [0, 0.0125]], M.eva(), 18); kn.position.set(0.003, 0.018, 0); handle.add(kn);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const p = new THREE.Mesh(new RoundedBoxGeometry(0.0025, 0.01, 0.0035, 1, 0.001), am); p.position.set(-Wd / 2 - 0.0015, CY + Math.cos(a) * 0.006, Math.sin(a) * 0.006); p.rotation.x = -a; body.add(p); }
  const guide = new THREE.Mesh(new THREE.TorusGeometry(0.0022, 0.0006, 6, 14), st); guide.position.set(0, CY - R - 0.002, -0.012); guide.rotation.y = Math.PI / 2; body.add(guide);
  bake(body);
  let spin = 0, rLine = 0.0185;
  const crank = crankEase();
  const LOG = turnLog();
  const lineMesh = spool.children.find((c) => c.material === inLineMat);
  const ledger = lineLedger();
  const IN_SHAPES = [
    box('foot', v3(0, 0.0028, 0), [0.0055, 0.0018, 0.024], 0.001),
    box('stem', v3(0, (0.002 + CY - R + 0.003) / 2, 0), [0.0035, (CY - R + 0.001) / 2, 0.008], 0.001),
    cyl('body', v3(-Wd / 2 - 0.003, CY, 0), v3(Wd / 2, CY, 0), R + 0.003)
  ];
  const IN_HANDLE = [cyl('knob', v3(0.003, 0.018, 0), v3(0.0155, 0.018, 0), 0.0042), cap('crank', v3(0.0015, -0.004, 0), v3(0.0015, 0.019, 0), 0.003)];
  const I = {
    group: g, handle, spool, bailOpen: false, kind: 'inline', handleSide: -1, knobKind: 'barrel',
    knobLocal: new THREE.Vector3(0.009, 0.018, 0),
    lineExit: new THREE.Vector3(0, SEAT + CY - R - 0.002, -0.012),
    footHalf: 0.024, footTop: 0.0038,
    place: makePlace(g, false),
    setSeat(r) { body.position.y = r - 0.001 + 0.0003; I.lineExit.y = body.position.y + CY - R - 0.002; },
    turn(rate, dt) { spin += crank(rate, dt); LOG.crank += rate * dt; LOG.wound += Math.abs(rate * dt) * rLine; spool.rotation.x = spin; },
    setBail(open) { this.bailOpen = open; },
    payOut(m) { LOG.paid += m; spin -= m / rLine; spool.rotation.x = spin; ledger.paid += m; },
    setLineOut(m) {
      const free = ledger.step(m);
      LOG.out = m;
      rLine = fillRadius(0.0125, 0.0185, ledger.out, 60);
      if (lineMesh) { const k = rLine / 0.0185; lineMesh.scale.set(1, k, k); }
      if (free > 0) { spin -= free / rLine; spool.rotation.x = spin; }
    },
    lineOnSpool() { return rLine; },
    log: LOG,
    shapes(o = []) {
      body.updateWorldMatrix(true, true);
      pushShapes(o, body, IN_SHAPES, 1);
      return pushShapes(o, handle, IN_HANDLE, 1);
    }
  };
  return I;
}
