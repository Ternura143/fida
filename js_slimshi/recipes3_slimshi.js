/* The shellfish: prawns (白灼虾, 椒盐虾, 油焖大虾), the swimming crab (清蒸梭子蟹), squid (铁板鱿鱼,
   爆炒鱿鱼花) and scallops (蒜蓉粉丝蒸扇贝, 香煎带子). Same station shape as the fish recipes.

   The animals are the game's own models (seafood_slimshi.js), posed still and laid head to the
   left. Their prep is their own: a prawn's feelers snipped and its vein drawn out with a
   toothpick, a crab scrubbed and tied with straw string, a squid scored in a crosshatch that
   opens as it cooks, a scallop prised open, trimmed and set back on its half shell. Shells go
   from grey and olive-blue to coral red as they cook, the tail of a prawn curls. */

import * as THREE from 'three';
import { RECIPES, V3, TAU, cl, mix, ss, bumpf, bob, fm, longWok, shovel, ladle, Stream, room, addM, latheM, tubeM, roundBox, kettle, Flame } from './recipekit_slimshi.js';
import { cutParts, scatter, gm, partBox, prawnRig, scallopRig, squidRig, syncClip, restWorld, worldBox, restPos } from './cookfood_slimshi.js';
import { shisoLeaf, lemonSlice } from './recipes2_slimshi.js';

/* ------------------------------------------------------------------ small tools */

/* kitchen scissors: two blades crossing on a rivet, a ring for the thumb and one for the fingers.
   open(k) parts the blades; tips toward -x; userData.handle in the finger ring. */
function scissors() {
  const g = new THREE.Group(); g.name = 'scissors';
  const steel = fm('steelPol'), grip = new THREE.MeshPhysicalMaterial({ color: 0x1a1a1c, roughness: 0.5, clearcoat: 0.3 });
  const half = (s) => {
    const h = new THREE.Group();
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(-0.075, s * 0.002); sh.lineTo(-0.075, s * 0.0045); sh.lineTo(0, s * 0.009); sh.lineTo(0, 0);
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0016, bevelEnabled: false }), steel); b.rotation.x = -Math.PI / 2; b.position.y = s * 0.0009; b.castShadow = true; h.add(b);
    const arm = tubeM([V3(0, 0, 0), V3(0.03, 0, s * 0.012), V3(0.05, 0, s * 0.02)], 0.0025, grip, 6, 6); h.add(arm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0028, 8, 18), grip); ring.rotation.x = Math.PI / 2; ring.position.set(0.062, 0, s * 0.024); ring.castShadow = true; h.add(ring);
    return h;
  };
  const a = half(1), b = half(-1); g.add(a, b);
  addM(g, new THREE.CylinderGeometry(0.003, 0.003, 0.006, 10), steel, 0, 0, 0);
  g.userData.open = (k) => { a.rotation.y = k * 0.28; b.rotation.y = -k * 0.28; };
  g.userData.handle = { c: V3(0.062, 0, 0.024), axis: V3(-1, 0, 0), up: V3(0, 1, 0), r: 0.008, kind: 'grip' };
  g.userData.tip = V3(-0.072, 0, 0);
  return g;
}
/* a bamboo toothpick */
function toothpick() {
  const g = new THREE.Group(); g.name = 'toothpick';
  const m = new THREE.MeshPhysicalMaterial({ color: 0xe0c890, roughness: 0.6 });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.06, 6), m); c.rotation.z = Math.PI / 2; c.position.x = 0.03; c.castShadow = true; g.add(c);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0011, 0.008, 6), m); tip.rotation.z = Math.PI / 2; tip.position.x = -0.004; g.add(tip);
  g.userData.handle = { c: V3(0.045, 0, 0), axis: V3(-1, 0, 0), up: V3(0, 1, 0), r: 0.003, kind: 'grip' };
  g.userData.tip = V3(-0.008, 0, 0);
  g.userData.cut = 0.01;
  return g;
}
/* an oyster knife: a short stiff blade, a fat wooden handle with a guard; tip toward +x */
function shellKnife() {
  const g = new THREE.Group(); g.name = 'shellKnife';
  const sh = new THREE.Shape(); sh.moveTo(0, -0.006); sh.lineTo(0.05, -0.004); sh.quadraticCurveTo(0.062, 0, 0.05, 0.004); sh.lineTo(0, 0.006);
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0018, bevelEnabled: true, bevelSize: 0.0004, bevelThickness: 0.0004, bevelSegments: 1 }), fm('steelPol'));
  b.rotation.x = -Math.PI / 2; b.position.y = 0.0009; b.castShadow = true; g.add(b);
  addM(g, new THREE.CylinderGeometry(0.012, 0.012, 0.004, 14), fm('steelPol'), -0.002, 0, 0).rotation.z = Math.PI / 2;
  const h = addM(g, new THREE.CylinderGeometry(0.011, 0.013, 0.08, 14), fm('woodGrip'), -0.044, 0, 0); h.rotation.z = Math.PI / 2;
  g.userData.handle = { c: V3(-0.046, 0, 0), axis: V3(1, 0, 0), up: V3(0, 1, 0), r: 0.012, kind: 'grip' };
  g.userData.cut = 0.03; g.userData.tip = V3(0.06, 0, 0);
  return g;
}
/* a saucepan: straight sides, a long handle to the right */
function saucepan(r = 0.11, hgt = 0.09) {
  const g = new THREE.Group(); g.name = 'saucepan';
  g.add(latheM([[0, 0.002], [r, 0.002], [r + 0.002, 0.01], [r + 0.002, hgt], [r + 0.006, hgt + 0.003], [r - 0.002, hgt + 0.002], [r - 0.002, 0.012], [r - 0.01, 0.008], [0, 0.008]], fm('steelPol'), 48));
  const h = addM(g, new THREE.CylinderGeometry(0.01, 0.012, 0.18, 12), fm('blackHandle'), r + 0.1, hgt * 0.85, 0); h.rotation.z = Math.PI / 2 - 0.15;
  g.userData.handle = { c: V3(r + 0.12, hgt * 0.85 + 0.003, 0), axis: V3(-1, 0, 0), up: V3(0, 1, 0), r: 0.011, kind: 'grip' };
  g.userData.floor = 0.008; g.userData.r = r; g.userData.h = hgt;
  return g;
}
/* a dip dish of soy (or vinegar) */
function dipDish(K, x, z, color = 0x2a1206) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const b = K.deepBowl(0.04); b.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); g.add(b);
  const l = K.liquid(0.032, { color, opacity: 0.95, rough: 0.02, env: 0.8, depth: 0.01 }); l.position.y = 0.026; l.userData.noClip = true; g.add(l);
  g.userData.liquid = l;
  return g;
}
function servingPlate(K, r) { const p = K.plate(r); p.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); return p; }
/* A shallow bowl for a stir-fry that is heaped: the well is deep enough that the food sits in
   it as a mound and the sauce gathers in the bottom instead of running flat to the rim.
   userData.r as a plate's, and userData.floor the inside bottom. */
function heapedPlate(K, r) {
  const g = new THREE.Group(); g.name = 'heapedPlate';
  /* a plate with a shallow well, not a bowl: the well holds the sauce and the heap stands in
     it, and the rim is low enough to see the food over */
  const pts = [[0, 0.003], [r * 0.34, 0.004], [r * 0.62, 0.008], [r * 0.8, 0.017], [r * 0.9, 0.028], [r * 0.96, 0.036], [r, 0.042], [r * 1.015, 0.045], [r * 0.995, 0.048], [r * 0.95, 0.034], [r * 0.86, 0.021], [r * 0.64, 0.013], [r * 0.3, 0.010], [0, 0.009]];
  const m = K.lathe(pts.map(([x, y]) => [x, y]), 'ceramicWhite', 64);
  m.castShadow = true; m.receiveShadow = true;
  m.material = K.mat('porcelain');
  g.add(m);
  m.userData.prof = pts;
  g.userData.r = r; g.userData.floor = 0.010;
  return g;
}
/* a crisp leaf of lettuce to lay a prawn on */
function lettuce(s = 0.12) {
  const geo = new THREE.CircleGeometry(s * 0.5, 28, 0, TAU);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y) / (s * 0.5); p.setZ(i, r * r * 0.012 + Math.sin(Math.atan2(y, x) * 9) * 0.004 * r); }
  geo.rotateX(-Math.PI / 2); geo.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ color: 0x8ac04a, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide, sheen: 0.5, sheenColor: new THREE.Color(0xe0ffb0) });
  const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; o.userData.noClip = true;
  return o;
}
/* blue flames under a pan */
function flamesUnder(root, x, z, r = 0.075) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a7aff).multiplyScalar(3), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  const g = new THREE.Group(); g.position.set(x, 0.03, z); root.add(g);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const f = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.028, 6, 1, true), m); f.position.set(Math.cos(a) * r, 0.012, Math.sin(a) * r); f.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); f.userData.noClip = true; g.add(f); }
  g.userData.tick = (t) => g.children.forEach((f, k) => { f.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(t * 13 + k * 1.7)); });
  return g;
}

/* ------------------------------------------------------------------ shared: the catch on the board */

/* the camera over small work on the board: high and from the left, far enough back that the
   hands at the snipping and the deveining stay at the edges of the frame */
const PREP_KEYS = (B) => [
  { t: 1.4, at: [B.x + 0.02, 0.025, B.z - 0.01], az: -26, el: 58, d: 0.46, fov: 30 },
  { t: 3.4, at: [B.x + 0.03, 0.025, B.z - 0.01], az: -34, el: 54, d: 0.44, fov: 29 },
  { t: 5.6, at: [B.x + 0.03, 0.025, B.z - 0.01], az: -22, el: 50, d: 0.44, fov: 29 }
];

/* where a part rests: its own box (local) put with its middle at (x, z) and its bottom on y */
function restAt(box, x, y, z) { const c = box.getCenter(V3()); return V3(x - c.x, y - box.min.y, z - c.z); }

/* Prawn prep from t0: feelers snipped (1.6 s), the vein drawn out with a toothpick (2.8 s). */
function prawnPrep(K, root, F, rig, BOARD, bt, t0) {
  const sc = scissors(); root.add(sc);
  const SC_REST = V3(BOARD.x - 0.16, bt + 0.004, BOARD.z + 0.17);
  const tp = toothpick(); root.add(tp);
  const TP_REST = V3(BOARD.x + 0.17, bt + 0.0012, BOARD.z + 0.16);
  const veinM = new THREE.MeshPhysicalMaterial({ color: 0x3a2c24, roughness: 0.4, clearcoat: 0.8 });
  const vein = new THREE.Mesh(new THREE.BufferGeometry(), veinM); vein.visible = false; vein.userData.noClip = true; root.add(vein);
  const DROP = V3(BOARD.x + 0.13, bt + 0.001, BOARD.z + 0.11);
  let done = false;
  return {
    dur: 4.4,
    update(t, X) {
      const u = t - t0;
      // ---- snip: the scissors at the head, two snips at the feelers
      const sw = K.kf(u, [[0, 0], [0.3, 1], [1.3, 1], [1.55, 0]]);
      rig.snip(K.kf(u, [[0, 0], [0.7, 0], [0.85, 0.6], [1.15, 0.6], [1.3, 1]]));
      const at = F.fish.group.localToWorld(V3(0, 0.04, 0.5));
      sc.userData.open(u > 0.3 && u < 1.3 ? 0.5 + 0.5 * Math.sin(u * 14) : 0);
      const yaw = -0.6;
      sc.rotation.set(0, yaw * sw, 0);
      sc.position.lerpVectors(SC_REST, at.sub(sc.userData.tip.clone().applyEuler(new THREE.Euler(0, yaw, 0))), sw);
      X.hands.tool('R', sc, sw);
      // ---- devein: the toothpick in between the second and third segments, lifted, the thread
      // drawn out of the back along it, then laid on the board
      const tw = K.kf(u, [[0, 0], [1.6, 0], [1.95, 1], [3.9, 1], [4.3, 0]]);
      const exit = F.fish.group.localToWorld(V3(0, 0.072, -0.14));
      const pull = K.kf(u, [[0, 0], [2.3, 0], [3.4, 1]]);
      const tipAt = exit.clone().add(V3(0.015 * pull, 0.003 + pull * 0.045, 0.012 * pull));
      // held steep, point down into the shell: the fingers stay up off the prawn's back
      const rot = new THREE.Euler(-0.95 - pull * 0.2, Math.PI / 2 + 0.5, 0, 'YXZ');
      tp.rotation.copy(rot);
      tp.position.lerpVectors(TP_REST, tipAt.clone().sub(tp.userData.tip.clone().applyEuler(rot)), tw);
      if (tw < 1) tp.rotation.set(rot.x * tw, rot.y * tw, 0, 'YXZ');
      X.hands.tool('R', tp, tw);
      // the off hand holds the prawn by its head while it is worked on
      const hold = K.kf(u, [[0, 0], [0.2, 1], [3.9, 1], [4.3, 0]]);
      if (hold > 0.01) X.hands.pinch('L', F.fish.group.localToWorld(V3(0, 0.07, 0.24)), Math.PI - 0.5, hold);
      if (u > 2.3) {
        vein.visible = true;
        const drop = K.smooth(3.9, 4.25, u);
        const end = V3().lerpVectors(tipAt, DROP, drop);
        const a = u < 3.4 ? exit : end;
        const b2 = u < 3.4 ? exit.clone().lerp(tipAt, 0.5).add(V3(0, 0.004, 0)) : end.clone().add(V3(0.01, -0.012 * (1 - drop), 0.004));
        const c2 = u < 3.4 ? tipAt : end.clone().add(V3(0.022, -0.026 * (1 - drop), 0.01));
        const pts = [a, b2, c2];
        if (drop >= 1) for (const p of pts) p.y = bt + 0.001;
        // once it lies on the board it stays as it fell
        if (!done) {
          vein.geometry.dispose();
          vein.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0008, 5, false);
          if (u > 4.3) done = true;
        }
      }
    }
  };
}

/* ------------------------------------------------------------------ 白灼虾: poached prawns */
RECIPES.prawnBoil = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.36, 0, 0.14);
  const board = K.cuttingBoard(0.4); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = prawnRig(FI);
  const box = partBox(FI);
  const c = box.getCenter(V3());
  const POT = V3(0.16, 0, -0.1);
  const ring = K.gasRing(0.24); ring.position.set(POT.x, 0.004, POT.z); root.add(ring);
  const fl = flamesUnder(root, POT.x, POT.z);
  const pan = saucepan(0.12, 0.1); pan.position.set(POT.x, 0.06, POT.z); root.add(pan);
  const wl = 0.06 + 0.075;
  const water = K.liquid(0.116, { color: 0xeef2f0, opacity: 0.4, rough: 0.02, ripple: 0.22, env: 0.8, depth: 0.03, meniscus: 0.003 });
  water.position.set(POT.x, wl, POT.z); water.userData.noClip = true; root.add(water);
  const boil = new K.Bubbles(root, 120, { r: 0.1, x: POT.x, y: wl, z: POT.z, color: 0xffffff, size: 0.006, opacity: 0.7, rough: 0.02 });
  boil.mesh.userData.noClip = true;
  // ginger slices and a knot of scallion in the water
  const bits = new THREE.Group(); root.add(bits);
  for (let i = 0; i < 4; i++) { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.002, 12), gm('ginger')); g.userData.o = [Math.cos(i * 1.6) * 0.06, Math.sin(i * 1.6) * 0.06, i]; bits.add(g); }
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.012, 0.0025, 40, 6, 2, 3), gm('scallion')); knot.userData.o = [0.03, -0.05, 9]; bits.add(knot);
  bits.traverse((o) => { o.userData.noClip = true; });
  const sp = K.spider(0.06, 0.06, 0.02); root.add(sp);
  const SP_REST = V3(0.55, 0.004, 0.1);
  const PLATE = V3(0.36, 0, 0.32);
  const plate = servingPlate(K, 0.12); plate.position.copy(PLATE); root.add(plate);
  // a knot of scallion and a few threads of ginger beside it on the plate, the soy dip next to it
  { const kn = new THREE.Mesh(new THREE.TorusKnotGeometry(0.01, 0.0022, 48, 6, 2, 3), gm('scallion')); kn.position.set(PLATE.x + 0.06, 0.016, PLATE.z + 0.035); kn.rotation.x = Math.PI / 2; kn.castShadow = true; kn.userData.noClip = true; root.add(kn); }
  for (let i = 0; i < 10; i++) { const g = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0012, 0.0012), gm('ginger')); g.position.set(PLATE.x + 0.06 + (Math.random() - 0.5) * 0.02, 0.0135 + i * 0.0006, PLATE.z + 0.06 + (Math.random() - 0.5) * 0.02); g.rotation.y = Math.random() * TAU; g.userData.noClip = true; root.add(g); }
  const dip = dipDish(K, PLATE.x + 0.15, PLATE.z + 0.05); root.add(dip);
  const D = 17.5;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [boil],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 7.4, at: [POT.x, 0.14, POT.z], az: 6, el: 46, d: 0.44, fov: 30 },
      { t: 10.4, at: [POT.x, 0.14, POT.z], az: 18, el: 50, d: 0.34, fov: 29 },
      { t: 12.4, at: [PLATE.x, 0.03, PLATE.z], az: 4, el: 44, d: 0.44, fov: 30 },
      { t: 14.6, at: [PLATE.x, 0.025, PLATE.z], az: -10, el: 30, d: 0.32, fov: 29 },
      { t: 24.0, at: [PLATE.x, 0.025, PLATE.z], az: 10, el: 26, d: 0.3, fov: 29 }
    ],
    focus(t) { return t < 6.6 ? V3(BOARD.x, bt + 0.015, BOARD.z) : t < 11.8 ? V3(POT.x, wl, POT.z) : V3(PLATE.x, 0.03, PLATE.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      sp.position.copy(SP_REST);
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.prep.update(t, X);
      // ---- dropped into the boil by the tail; lifted out with the spider once curled and red
      const inn = K.kf(t, [[0, 0], [6.6, 0], [7.4, 1]]);
      const out = K.kf(t, [[0, 0], [10.6, 0], [11.4, 1]]);
      const plateP = K.kf(t, [[0, 0], [11.4, 0], [12.3, 1]]);
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z);
      const hgt = box.max.y - box.min.y;
      const inPot = restAt(box, POT.x, wl - hgt * 0.62 + bob(t, 1, 0.002), POT.z);
      const lifted = restAt(box, POT.x, wl + 0.05, POT.z);
      const onPlate = restAt(box, PLATE.x - 0.02, 0.0125, PLATE.z - 0.01);
      const p = V3().lerpVectors(onBoard, inPot, inn); p.y += bumpf(inn) * 0.1;
      p.lerp(lifted, out);
      F.pivot.position.copy(p);
      // curled, it lies on its side on the plate: the C of a cooked prawn
      F.pivot.rotation.set(-plateP * Math.PI / 2, inn > 0.99 && out < 0.01 ? Math.sin(t * 1.3) * 0.25 : 0, 0);
      // ---- grey to coral in two seconds, the tail curls under
      const cook = K.kf(t, [[0, 0], [7.4, 0], [9.6, 1]]);
      K.cookFish(F, cook, 0xf26a32, 0.35 + cook * 0.4);
      rig.curl(cook);
      if (plateP > 0) {
        const from = F.pivot.position.clone();
        restWorld(F, PLATE.x - 0.02, 0.0125, PLATE.z - 0.01);
        F.pivot.position.lerpVectors(from, F.pivot.position, plateP); F.pivot.position.y += bumpf(plateP) * 0.08;
      }
      water.userData.flow(dt, 2.6);
      boil.active = t < 7.4 ? 1 : t < 8.4 ? 0.3 : 1;
      fl.userData.tick(t);
      bits.children.forEach((b) => { const [x, z, ph] = b.userData.o; b.position.set(POT.x + x + Math.sin(t * 0.8 + ph) * 0.006, wl + 0.0015 + Math.sin(t * 3 + ph) * 0.0012, POT.z + z); b.rotation.set(Math.sin(t + ph) * 0.2, ph, 0); });
      if (Math.random() < dt * 18) X.steam.emit(POT.x + (Math.random() - 0.5) * 0.18, wl + 0.03, POT.z + (Math.random() - 0.5) * 0.18, { size: 0.06, life: 2.6, drift: 0.04, alpha: 0.32, rise: 1.3 });
      // ---- the spider: under it, out, over to the plate
      const sw = K.kf(t, [[0, 0], [10.2, 0], [10.6, 1], [12.3, 1], [12.6, 0]]);
      { const under = F.pivot.localToWorld(c.clone().setY(box.min.y - 0.002)); K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0)); const at = sp.position.clone(); sp.position.lerpVectors(SP_REST, at, sw); sp.position.y += bumpf(sw) * 0.05 * (sw < 1 ? 1 : 0); }
      X.hands.tool('R', sp, sw);
      const dw = K.kf(t, [[0, 0], [6.2, 0], [6.6, 1], [7.3, 1], [7.6, 0]]);
      if (dw > 0.01) X.hands.pinch('R', F.fish.group.localToWorld(V3(0, 0.03, -0.55)), Math.PI - 0.3, dw);
      dip.userData.liquid.userData.flow(dt, 0.2);
      if (t > 12.3 && Math.random() < dt * 5) X.steam.emit(PLATE.x + (Math.random() - 0.5) * 0.1, 0.05, PLATE.z, { size: 0.03, life: 2.4, drift: 0.02, alpha: 0.18 });
    }
  };
  return st;
};

/* ------------------------------------------------------------------ the steamer on a wok */

/* a wok of boiling water on a ring with a bamboo steamer in it and its lid; the steamer is deep
   enough for what goes in. Returns { floorY, lidOn, lid, steamer, tick(t) } */
function steamStation(K, root, at, r, depth) {
  const ring = K.gasRing(0.24); ring.position.set(at.x, 0.004, at.z); root.add(ring);
  const fl = flamesUnder(root, at.x, at.z);
  const wk = longWok(r * 1.2); wk.position.set(at.x, 0.06, at.z); root.add(wk);
  const stm = K.steamer(r, depth); stm.position.set(at.x, 0.06 + wk.userData.bottom(r * 0.97) + 0.002, at.z); root.add(stm);
  const lid = K.steamerLid(r + 0.005); root.add(lid);
  return { floorY: stm.position.y + 0.016, lidOn: V3(at.x, stm.position.y + depth + 0.001, at.z), lid, steamer: stm, tick: (t) => fl.userData.tick(t) };
}

/* ------------------------------------------------------------------ 清蒸梭子蟹: steamed crab */
/* Scrubbed under the brush, tied up with straw string (claws folded in, so it keeps its legs
   and its juices), steamed belly up so the roe stays in the shell; the shell turns coral red.
   Served shell up with ginger in black vinegar. */
function straw(K) { return new THREE.MeshStandardMaterial({ color: 0xb0905a, roughness: 0.92 }); }
RECIPES.crabSteam = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.38, 0, 0.14);
  const board = K.cuttingBoard(0.42); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const box = partBox(FI);
  const S = FI.len;                         // the model's unit: everything below is in crab units × S
  const brush = new THREE.Group(); brush.name = 'brush';
  { const bm = new THREE.MeshPhysicalMaterial({ color: 0x8a5a30, roughness: 0.6, clearcoat: 0.3 }); addM(brush, roundBox(0.09, 0.022, 0.04), bm, 0, 0.011 + 0.012, 0); const br = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.012, 0.035, 8, 1, 4), new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 0.9 })); br.position.y = 0.006; brush.add(br); }
  brush.userData.handle = { c: V3(0, 0.03, 0), axis: V3(1, 0, 0), up: V3(0, 1, 0), r: 0.016, kind: 'wide' };
  root.add(brush);
  const BR_REST = V3(BOARD.x + 0.2, bt, BOARD.z + 0.12);
  // the straw string: three loops drawn on as it is tied
  const twine = new THREE.Group(); twine.userData.noClip = true;
  const loops = [];
  const loop = (pts) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.022, 6, true), straw(K)); m.castShadow = true; twine.add(m); loops.push(m); };
  { // across the shell and under (crab units: x across, y up, z forward)
    const a = []; for (let i = 0; i < 24; i++) { const u = (i / 24) * TAU; a.push(V3(Math.cos(u) * 0.46, Math.sin(u) * 0.12 + 0.0, 0.02)); } loop(a);
    // front to back over the top, round the folded claws
    const b = []; for (let i = 0; i < 24; i++) { const u = (i / 24) * TAU; b.push(V3(0, Math.sin(u) * 0.13 + 0.0, Math.cos(u) * 0.42 + 0.06)); } loop(b);
    // a turn round both claws, pulled in against the shell
    const c = []; for (let i = 0; i < 20; i++) { const u = (i / 20) * TAU; c.push(V3(Math.cos(u) * 0.26, Math.sin(u) * 0.07 + 0.03, 0.36)); } loop(c);
  }
  // the knot on top
  { const k = new THREE.Mesh(new THREE.TorusKnotGeometry(0.035, 0.012, 32, 5, 2, 3), straw(K)); k.position.set(0, 0.14, 0.04); twine.add(k); loops.push(k); }
  const ST = V3(0.42, 0, -0.16);
  const sta = steamStation(K, root, ST, 0.19, 0.08);
  const PLATE = V3(0.12, 0, 0.32);
  const plate = servingPlate(K, 0.13); plate.position.copy(PLATE); root.add(plate);
  // two perilla leaves under it, as a crab is served
  for (const [dx, dz, ry] of [[-0.03, -0.01, 0.4], [0.035, 0.02, -2.5]]) { const lf = shisoLeaf(0.1); lf.position.set(PLATE.x + dx, 0.0128, PLATE.z + dz); lf.rotation.y = ry; lf.userData.noClip = true; root.add(lf); }
  const dip = dipDish(K, PLATE.x + 0.17, PLATE.z + 0.04, 0x1a0a06); root.add(dip);
  const gingerJ = []; for (let i = 0; i < 14; i++) { const g = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0012, 0.0012), gm('ginger')); g.position.set(PLATE.x + 0.17 + (Math.random() - 0.5) * 0.03, 0.0275, PLATE.z + 0.04 + (Math.random() - 0.5) * 0.03); g.rotation.y = Math.random() * TAU; g.userData.noClip = true; root.add(g); gingerJ.push(g); }
  const steamPlate = servingPlate(K, 0.15); root.add(steamPlate);
  const drips = new K.Drips(root, 80, { color: 0xddeeff, size: 0.003, opacity: 0.8 });
  const D = 18;
  const st = {
    look: kitchen, group: root, duration: D, extraFx: [drips],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 7.4, at: [ST.x, 0.14, ST.z], az: 6, el: 48, d: 0.6, fov: 31 },
      { t: 11.6, at: [ST.x, 0.18, ST.z], az: 18, el: 26, d: 0.56, fov: 30 },
      { t: 13.6, at: [PLATE.x - 0.04, 0.05, PLATE.z - 0.04], az: -16, el: 56, d: 0.56, fov: 30 },
      { t: 15.4, at: [PLATE.x, 0.04, PLATE.z], az: -10, el: 32, d: 0.38, fov: 29 },
      { t: 26.0, at: [PLATE.x, 0.04, PLATE.z], az: 10, el: 26, d: 0.36, fov: 29 }
    ],
    focus(t) { return t < 6.4 ? V3(BOARD.x, bt + 0.02, BOARD.z) : t < 12.8 ? V3(ST.x, 0.12, ST.z) : V3(PLATE.x, 0.04, PLATE.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      F.fish.group.add(twine);
      brush.position.copy(BR_REST);
      steamPlate.position.set(ST.x, sta.floorY, ST.z);
      sta.lid.position.copy(sta.lidOn);
    },
    anim(t, dt, X) {
      const F = X.F;
      // ---- scrub
      const bw = K.kf(t, [[0, 0], [1.4, 0], [1.7, 1], [3.0, 1], [3.3, 0]]);
      const top = F.fish.group.localToWorld(V3(Math.sin(t * 9) * 0.2, 0.13, Math.cos(t * 4) * 0.1));
      brush.position.lerpVectors(BR_REST, top.add(V3(0, 0.002, 0)), bw); brush.rotation.set(0, 0.3 + Math.sin(t * 9) * 0.2, 0);
      if (bw > 0.9 && Math.random() < dt * 30) drips.spawn(top.x, top.y, top.z, 0.02, { burst: 0.3, floor: bt });
      X.hands.tool('R', brush, bw);
      // ---- tie: each loop drawn round, the hand leading the string's end
      const tieK = [K.smooth(3.4, 4.3, t), K.smooth(4.3, 5.2, t), K.smooth(5.2, 5.8, t), K.smooth(5.8, 6.0, t)];
      loops.forEach((m, i) => { m.visible = tieK[i] > 0.001; if (m.geometry.index) m.geometry.setDrawRange(0, Math.floor(m.geometry.index.count * tieK[i] / 6) * 6); });
      const tw = K.kf(t, [[0, 0], [3.2, 0], [3.4, 1], [5.9, 1], [6.1, 0]]);
      if (tw > 0.01) {
        const i = t < 4.3 ? 0 : t < 5.2 ? 1 : 2, k = tieK[i], u = k * TAU;
        // the fingers lead the string over the shell, a little above it, never down into it
        const p = i === 0 ? V3(Math.cos(u) * 0.46, Math.abs(Math.sin(u)) * 0.12 + 0.16, 0.02) : i === 1 ? V3(0, Math.abs(Math.sin(u)) * 0.13 + 0.16, Math.cos(u) * 0.42 + 0.06) : V3(Math.cos(u) * 0.26, 0.2, 0.36);
        X.hands.pinch('R', F.fish.group.localToWorld(p), Math.PI - 0.4, tw);
        X.hands.onFish('L', F, 0.05, -0.05, Math.PI - 0.3, tw, bt);
      }
      // ---- belly up into the steamer, steamed, out and onto the plate shell up
      const turn = K.kf(t, [[0, 0], [6.2, 0], [6.8, 1], [13.0, 1], [13.6, 0]]);
      const inn = K.kf(t, [[0, 0], [6.4, 0], [7.4, 1]]);
      const out = K.kf(t, [[0, 0], [12.8, 0], [13.8, 1]]);
      const flipH = box.max.y;               // belly up, the shell's top is the bottom
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z);
      const inSt = V3(ST.x, sta.floorY + 0.012 + flipH, ST.z).sub(V3(box.getCenter(V3()).x, 0, -box.getCenter(V3()).z));
      const onPlate = restAt(box, PLATE.x, 0.0125 + 0.012, PLATE.z);
      const p = V3().lerpVectors(onBoard, inSt, inn); p.y += bumpf(inn) * 0.12;
      p.lerp(onPlate, out); p.y += bumpf(out) * 0.14;
      /* turned over on the board it is lifted as it rolls, so its lowest corner never goes below
         where its underside was: the legs stay out of the board */
      if (t < 7.0) {
        const th = turn * Math.PI, c = Math.cos(th), sn = Math.sin(th);
        let low = 1e9;
        for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) low = Math.min(low, y * c - z * sn);
        p.y += Math.max(0, box.min.y - low) * (1 - inn);
      }
      F.pivot.position.copy(p);
      F.pivot.rotation.set(turn * Math.PI, 0, 0);
      const lw = K.kf(t, [[0, 1], [6.0, 1], [6.5, 0], [7.6, 0], [8.2, 1], [12.2, 1], [12.8, 0]]);
      sta.lid.position.lerpVectors(V3(0.84, 0, 0.1), sta.lidOn, lw);
      const moving = lw > 0.001 && lw < 0.999;
      sta.lid.position.y += moving ? bumpf(lw) * 0.16 : 0;
      sta.lid.rotation.set(moving ? bumpf(lw) * 0.2 : 0, 0, moving ? -bumpf(lw) * 0.4 : 0);
      X.hands.tool('L', sta.lid, moving ? 1 : 0);
      // carried by two legs each side
      const cw = Math.max(bumpf(inn), bumpf(out));
      if (cw > 0.02) {
        // from outside the legs, reaching in toward the shell: the hand never crosses the crab
        const lp = F.fish.group.localToWorld(V3(0.6, 0, 0.0)), c0 = F.fish.group.localToWorld(V3(0, 0, 0));
        X.hands.pinch('R', lp, Math.atan2(-(lp.x - c0.x), -(lp.z - c0.z)) - 0.3, cw * 1.4);
      }
      const cook = K.kf(t, [[0, 0], [8.2, 0], [11.8, 1]]);
      // the shell goes coral, its sheen soft: a steamed crab is not lacquered
      K.cookFish(F, cook, 0xe8582a, 0.12 + cook * 0.1);
      for (const m of F.mats) if (m.clearcoat !== undefined) { m.roughness = Math.max(m.roughness, mix(0.3, 0.5, cook)); m.clearcoat = Math.min(m.clearcoat, mix(0.9, 0.35, cook)); }
      sta.tick(t);
      if (t > 8.2 && t < 12.2 && Math.random() < dt * 34) X.steam.emit(ST.x + (Math.random() - 0.5) * 0.06, sta.lidOn.y + 0.07, ST.z + (Math.random() - 0.5) * 0.06, { size: 0.06, life: 3, drift: 0.03, alpha: 0.4, rise: 1.3 });
      if (t > 12.2 && t < 13.8 && Math.random() < dt * 40) X.steam.emit(ST.x + (Math.random() - 0.5) * 0.2, sta.floorY + 0.06, ST.z + (Math.random() - 0.5) * 0.2, { size: 0.08, life: 2.6, drift: 0.05, alpha: 0.5, rise: 1.4 });
      if (t > 13.8 && Math.random() < dt * 6) X.steam.emit(PLATE.x + (Math.random() - 0.5) * 0.1, 0.07, PLATE.z, { size: 0.04, life: 3, drift: 0.02, alpha: 0.22 });
      dip.userData.liquid.userData.flow(dt, 0.2);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ scallops */

/* the adductor muscle (the white disc a cook calls the scallop) with its orange roe crescent;
   in scallop units, sitting on the lower valve's nacre. sear(k) browns its top face. */
function scallopMeat() {
  const g = new THREE.Group(); g.name = 'meat';
  const R = 0.105, H = 0.075;
  const pts = [[0, 0], [R * 0.92, 0], [R, H * 0.12], [R * 1.01, H * 0.6], [R * 0.95, H * 0.95], [R * 0.8, H], [0, H]];
  const m = new THREE.MeshPhysicalMaterial({ color: 0xf2ebe0, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, transmission: 0.12, thickness: 0.02, sheen: 0.4, sheenColor: new THREE.Color(0xfff6ea) });
  const body = latheM(pts, m, 36); g.add(body);
  // the grain of the muscle: fine lines down its side
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
  // the seared top: a gold disc going brown at its middle, a paler ring at its edge
  const gd = x.createRadialGradient(64, 64, 6, 64, 64, 64); gd.addColorStop(0, '#9a5a20'); gd.addColorStop(0.6, '#c07a30'); gd.addColorStop(0.85, '#d8a050'); gd.addColorStop(1, '#f0d8a8');
  x.fillStyle = gd; x.beginPath(); x.arc(64, 64, 64, 0, TAU); x.fill();
  for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(80,40,10,${Math.random() * 0.3})`; x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 0, TAU); x.fill(); }
  const crustT = new THREE.CanvasTexture(c); crustT.colorSpace = THREE.SRGBColorSpace;
  const crustM = new THREE.MeshPhysicalMaterial({ map: crustT, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.2, transparent: true, opacity: 0 });
  const crust = new THREE.Mesh(new THREE.CircleGeometry(R * 0.82, 32), crustM); crust.rotation.x = -Math.PI / 2; crust.position.y = H + 0.0006; crust.userData.noClip = true; g.add(crust);
  // the roe: a soft orange crescent curled against one side
  const roe = new THREE.Mesh(new THREE.TorusGeometry(R * 1.1, 0.032, 10, 20, Math.PI * 0.8), new THREE.MeshPhysicalMaterial({ color: 0xf08a3a, roughness: 0.3, clearcoat: 0.7, transmission: 0.05 }));
  roe.rotation.set(Math.PI / 2, 0, Math.PI * 0.6); roe.position.y = 0.028; roe.scale.set(1, 1, 0.75); roe.castShadow = true; g.add(roe);
  g.userData.roe = roe;
  g.userData.cook = (k) => { m.color.setHex(0xf2ebe0).lerp(new THREE.Color(0xfbf8f2), k); m.transmission = 0.12 * (1 - k); roe.material.color.setHex(0xf08a3a).lerp(new THREE.Color(0xf7a040), k); };
  g.userData.sear = (k) => { crustM.opacity = k; };
  g.userData.H = H; g.userData.R = R;
  return g;
}
/* soaked glass noodles: a loose nest of fine, clear threads */
function noodleNest(r = 0.13) {
  const g = new THREE.Group(); g.name = 'noodles';
  const m = new THREE.MeshPhysicalMaterial({ color: 0xf4f2ec, roughness: 0.12, transmission: 0.55, thickness: 0.004, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.05 });
  for (let i = 0; i < 36; i++) {
    const pts = [];
    const a0 = Math.random() * TAU, rr = r * (0.55 + Math.random() * 0.45);
    for (let k = 0; k <= 12; k++) { const a = a0 + k * 0.42; pts.push(V3(Math.cos(a) * rr * (0.8 + 0.2 * Math.sin(k)), 0.006 + Math.random() * 0.03, Math.sin(a) * rr)); }
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.0055, 5, false), m);
    t.castShadow = true; g.add(t);
  }
  g.userData.noClip = true;
  return g;
}
/* the minced garlic: a golden heap with its bits in it */
function garlicHeap(r = 0.09, hgt = 0.05) {
  const g = new THREE.Group(); g.name = 'garlic';
  const m = new THREE.MeshPhysicalMaterial({ color: 0xd8b060, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const geo = new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.08 * Math.sin(x * 31) * Math.sin(z * 29) + 0.05 * Math.sin(x * 77 + z * 61); p.setXYZ(i, x * r * n, y * hgt * n, z * r * n); }
  geo.computeVertexNormals();
  const heap = new THREE.Mesh(geo, m); heap.castShadow = true; g.add(heap);
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.008, 0.012), gm('garlicGold'), 60);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * r * 0.95; const y = hgt * Math.sqrt(Math.max(0, 1 - (rr / r) ** 2)); q.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3)); M.compose(V3(Math.cos(a) * rr, y, Math.sin(a) * rr), q, V3(1, 1, 1)); bits.setMatrixAt(i, M); }
  bits.castShadow = true; g.add(bits);
  g.userData.noClip = true;
  return g;
}
/* open the top valve on its hinge: the valves are built about local z = -0.2 */
function hingeOpen(rig, ang) {
  const H = V3(0, 0, -0.2);
  rig.upper.rotation.set(-ang, 0, 0);
  rig.upper.position.copy(H).sub(H.clone().applyAxisAngle(V3(1, 0, 0), -ang));
}
/* the trimmable parts of the lower valve: mantle, fringe, eyes (by their colours) */
function scallopTrim(rig) {
  const out = [];
  rig.lower.traverse((o) => { if (!o.isMesh) return; const c = o.material.color ? o.material.color.getHex() : 0; if (c === 0xe8a07c || c === 0xc8603a || c === 0x0a0a0a) out.push(o); });
  return out;
}

/* Prise it open (2 s), lift the top shell away, trim the skirt (1.4 s). Shared by both dishes. */
function scallopOpen(K, root, F, rig, BOARD, bt, t0, meat) {
  const kn = shellKnife(); root.add(kn);
  const KN_REST = V3(BOARD.x - 0.15, bt + 0.012, BOARD.z + 0.16);
  const BIN = V3(BOARD.x - 0.05, 0, BOARD.z - 0.22);
  const bin = K.deepBowl(0.06); bin.position.copy(BIN); bin.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(bin);
  const trims = scallopTrim(rig);
  const st = {};
  return {
    dur: 4.6,
    update(t, X) {
      const u = t - t0;
      // the knife in at the front of the gap, a twist, run round inside the top shell
      const kw = K.kf(u, [[0, 0], [0.3, 1], [4.2, 1], [4.6, 0]]);
      const open = K.kf(u, [[0, 0], [0.9, 0], [1.3, 0.12], [1.9, 0.5], [2.2, 1.15]]);
      hingeOpen(rig, open);
      let tip;
      if (u < 2.2) tip = F.fish.group.localToWorld(V3(Math.sin(u * 3) * 0.08 * cl(u - 1.2), 0.0, 0.12 - cl(u - 1.0) * 0.12));
      else { const a = (u - 2.6) * 4; tip = F.fish.group.localToWorld(V3(Math.cos(a) * 0.18, -0.03, -0.04 + Math.sin(a) * 0.14)); }
      const yaw = Math.PI;               // the tip points toward -x into the shell, the handle to the right
      kn.rotation.set(0, yaw, -0.15);
      kn.position.lerpVectors(KN_REST, tip.sub(kn.userData.tip.clone().applyEuler(kn.rotation)), kw);
      X.hands.tool('R', kn, kw);
      // the top valve lifted off and dropped in the bowl
      const lift = K.kf(u, [[0, 0], [2.2, 0], [2.9, 1]]);
      if (lift > 0) {
        // from where the hinge left it, so it does not jump as the hand takes it
        const H = V3(0, 0, -0.2);
        const home = F.fish.group.localToWorld(H.clone().sub(H.clone().applyAxisAngle(V3(1, 0, 0), -1.15)));
        const bin2 = V3(BIN.x, 0.05, BIN.z);
        const p = V3().lerpVectors(home, bin2, lift); p.y += bumpf(lift) * 0.08;
        /* the top valve is taken off and goes in the bowl: once it is out it is no longer part
           of the catch, so it stops being drawn rather than flipping over the shell */
        rig.upper.visible = lift < 0.55;
        rig.upper.position.copy(F.fish.group.worldToLocal(p.clone()));
        rig.upper.rotation.set(-1.15 - lift * 1.4, lift * 0.6, 0);
      }
      // it lets go of the hinge before the top valve swings up there, then takes that valve off
      const lw = K.kf(u, [[0, 0], [1.95, 0], [2.2, 1], [2.9, 1], [3.15, 0]]);
      if (lw > 0.01) X.hands.pinch('L', rig.upper.localToWorld(V3(0, 0.04, 0.0)), Math.PI - 0.6, lw);
      // the skirt and the dark gut trimmed away as the knife goes round
      const trim = K.smooth(3.0, 4.2, u);
      trims.forEach((o) => { o.visible = trim < 0.98; o.scale.setScalar(1 - trim * 0.95); });
      // the off hand holds the scallop flat on the board while it is opened
      const hold = K.kf(u, [[0, 0], [0.2, 1], [1.7, 1], [1.95, 0], [3.0, 0], [3.2, 1], [4.2, 1], [4.5, 0]]);
      /* the off hand holds the scallop down by its hinge while the knife works at the opening:
         flat on the shell's own top while it is closed, then pinching the lower valve's ear
         once the top valve is off, so it never rests in the air where that valve was */
      // once the top valve is in the bowl, the shell's top is the lower valve's rim: measure again
      if (u > 2.95 && !st.reTop) { st.reTop = true; K.rebuildTop(F); }
      if (hold > 0.01) {
        const hp = F.fish.group.localToWorld(V3(0, 0, -0.22));
        X.hands.flat('L', (x, z) => { const y = F.topWorld ? F.topWorld(x, z) : null; return y != null ? y : bt; }, hp.x, hp.z, Math.PI - 0.2, hold);
      }
      if (meat) meat.visible = open > 0.3 || u > 2.2;
    }
  };
}

/* ------------------------------------------------------------------ 蒜蓉粉丝蒸扇贝 */
RECIPES.scallopSteam = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.36, 0, 0.14);
  const board = K.cuttingBoard(0.38); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = scallopRig(FI);
  const box = partBox(FI);
  /* The shell is the dish: what is served is the lower valve, its nacre showing round a nest of
     glass noodles with the scallop set in it and the garlic on top. So the meat sits on the
     shell's floor, the noodles stand round it only as high as its shoulder, and the garlic is
     a small golden cap on the meat — not a heap that buries the shell and the scallop with it. */

  /* the filling is sized against the shell, in the valve's own units: the meat about a third
     of the shell across, the noodles a ring round it, the garlic a cap on top */
  const SERVED = 1.45;
  /* the meat lies in the bowl of the lower valve, its top just proud of the rim: a scallop's
     adductor fills its shell, it does not float above it */
  const meat = scallopMeat(); meat.scale.setScalar(0.62 * SERVED); meat.position.set(0, -0.048 * SERVED, -0.016 * SERVED); meat.visible = false; rig.lower.add(meat);
  // the noodles fill the shell and spill a little over its rim; a spoon of seasoned soy under them
  /* the noodles sit inside the shell and only just clear its rim: the nacre round them is what
     says "scallop", so they do not spill over it */
  const nest = noodleNest(0.145); nest.scale.set(1, 0.5, 0.9); nest.position.set(0, -0.05 * SERVED, -0.016 * SERVED); nest.visible = false; rig.lower.add(nest);
  const soyIn = K.liquid(0.16 * SERVED, { color: 0x6a3410, opacity: 0.85, rough: 0.02, env: 0.8, depth: 0.004, meniscus: 0.002 }); soyIn.scale.set(1.2, 1, 0.72); soyIn.position.set(0, -0.042 * SERVED, -0.016 * SERVED); soyIn.visible = false; soyIn.userData.noClip = true; rig.lower.add(soyIn);
  const garlic = garlicHeap(0.062 * SERVED, 0.022 * SERVED); garlic.position.set(0, -0.048 * SERVED + meat.userData.H * 0.62 * SERVED, -0.016 * SERVED); garlic.visible = false; rig.lower.add(garlic);
  const spn = K.spoon(0.18); root.add(spn);
  const SP_REST = V3(-0.08, 0.012, -0.3);
  const gBowl = K.deepBowl(0.05); gBowl.position.set(-0.16, 0, -0.32); gBowl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(gBowl);
  gBowl.add(garlicHeap(0.035, 0.02)).position.set(0, 0.028, 0);
  const ST = V3(0.42, 0, -0.16);
  const sta = steamStation(K, root, ST, 0.17, 0.075);
  const PLATE = V3(0.14, 0, 0.32);
  // an 11 cm half shell on a small plate, not lost on a dinner plate
  const plate = servingPlate(K, 0.078); plate.position.copy(PLATE); root.add(plate);
  const OILP = V3(0.78, 0, 0.0);
  const op = K.fryingPan(0.06); op.position.copy(OILP); root.add(op);
  const oilTop = K.liquid(0.052, { color: 0xd8a040, opacity: 0.55, rough: 0.02, env: 0.8, depth: 0.004 }); oilTop.position.set(OILP.x, 0.016, OILP.z); oilTop.userData.noClip = true; root.add(oilTop);
  const ld = ladle(0.03); root.add(ld);
  const LD_REST = V3(0.7, 0.05, 0.22);
  const pourO = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xe0a840, roughness: 0.03, clearcoat: 1, transmission: 0.4, thickness: 0.003, transparent: true, opacity: 0.85 }), 0.0035);
  const spit = new K.Drips(root, 100, { color: 0xffd080, size: 0.0025, opacity: 0.9 });
  const D = 19;
  const st = {
    look: kitchen, group: root, duration: D, extraFx: [spit],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.5, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 8.6, at: [BOARD.x + 0.02, 0.03, BOARD.z - 0.01], az: -20, el: 50, d: 0.42, fov: 29 },
      { t: 10.2, at: [ST.x, 0.14, ST.z], az: 8, el: 40, d: 0.5, fov: 31 },
      { t: 13.0, at: [ST.x, 0.16, ST.z], az: 18, el: 24, d: 0.5, fov: 30 },
      { t: 14.4, at: [PLATE.x - 0.02, 0.04, PLATE.z - 0.02], az: -14, el: 52, d: 0.42, fov: 30 },
      { t: 16.4, at: [PLATE.x, 0.03, PLATE.z], az: -10, el: 34, d: 0.3, fov: 29 },
      { t: 26.0, at: [PLATE.x, 0.03, PLATE.z], az: 10, el: 28, d: 0.28, fov: 29 }
    ],
    focus(t) { return t < 9.2 ? V3(BOARD.x, bt + 0.02, BOARD.z) : t < 13.6 ? V3(ST.x, 0.12, ST.z) : V3(PLATE.x, 0.04, PLATE.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      spn.position.copy(SP_REST); spn.rotation.set(0, 0.5, 0);
      ld.position.copy(LD_REST);
      sta.lid.position.copy(sta.lidOn);
      st.open = scallopOpen(K, root, F, rig, BOARD, bt, 1.4, meat);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.open.update(t, X);
      // ---- the noodles laid in the shell, the scallop set back on them
      nest.visible = t > 6.0; soyIn.visible = t > 8.6; soyIn.userData.flow(dt, 0.2);
      nest.scale.setScalar(K.smooth(6.0, 6.6, t) * 0.999 + 0.001);
      const mUp = K.kf(t, [[0, 0], [6.0, 0], [6.3, 1], [6.8, 1], [7.1, 0]]);
      meat.position.set(0, -0.048 * SERVED + mUp * 0.08 + K.smooth(6.6, 7.1, t) * 0.008, -0.016 * SERVED);
      const nw = K.kf(t, [[0, 0], [5.8, 0], [6.05, 1], [7.0, 1], [7.3, 0]]);
      if (nw > 0.01) X.hands.pinch('L', meat.localToWorld(V3(0, meat.userData.H + 0.01, 0)), Math.PI - 0.4, nw);
      // ---- garlic: a spoonful heaped on top
      garlic.visible = t > 8.0;
      garlic.position.set(0, meat.position.y + meat.userData.H * 0.62 * SERVED - 0.003, -0.016 * SERVED);
      garlic.scale.set(1, K.smooth(8.0, 8.5, t) * 0.999 + 0.001, 1);
      const sw = K.kf(t, [[0, 0], [7.4, 0], [7.8, 1], [8.6, 1], [8.9, 0]]);
      const over = F.fish.group.localToWorld(V3(0, 0.12, -0.03));
      const tipK = K.kf(t, [[7.9, 0], [8.1, 1], [8.4, 1], [8.5, 0]]);
      spn.position.lerpVectors(SP_REST, V3().lerpVectors(V3(-0.16, 0.05, -0.32), over, K.smooth(7.8, 8.0, t)), sw);
      spn.rotation.set(-0.3 * sw, 0.5 + 0.3 * sw, -1.3 * tipK);
      spn.userData.fill.visible = sw > 0.99 && t < 8.1; spn.userData.fill.material.color.setHex(0xd8b060);
      X.hands.tool('R', spn, sw);
      // ---- into the steamer on a saucer, steamed, out to the plate
      const inn = K.kf(t, [[0, 0], [9.0, 0], [9.8, 1]]);
      const out = K.kf(t, [[0, 0], [13.2, 0], [14.0, 1]]);
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z);
      const inSt = restAt(box, ST.x, sta.floorY + 0.002, ST.z);
      const onPlate = restAt(box, PLATE.x, 0.0125, PLATE.z);
      const p = V3().lerpVectors(onBoard, inSt, inn); p.y += bumpf(inn) * 0.12;
      p.lerp(onPlate, out); p.y += bumpf(out) * 0.12;
      F.pivot.position.copy(p);
      const cw = Math.max(bumpf(inn), bumpf(out));
      if (cw > 0.02) X.hands.pinch('R', F.fish.group.localToWorld(V3(0.33, -0.04, -0.05)), Math.PI - 1.1, cw * 1.4);
      const lw = K.kf(t, [[0, 1], [8.6, 1], [9.0, 0], [10.0, 0], [10.5, 1], [12.6, 1], [13.1, 0]]);
      sta.lid.position.lerpVectors(V3(0.84, 0, 0.1), sta.lidOn, lw);
      const moving = lw > 0.001 && lw < 0.999;
      sta.lid.position.y += moving ? bumpf(lw) * 0.14 : 0;
      sta.lid.rotation.set(moving ? bumpf(lw) * 0.2 : 0, 0, moving ? -bumpf(lw) * 0.4 : 0);
      X.hands.tool('L', sta.lid, moving ? 1 : 0);
      sta.tick(t);
      const cook = K.kf(t, [[0, 0], [10.5, 0], [12.6, 1]]);
      meat.userData.cook(cook);
      // ---- scallion and red chilli rings, then the hot oil: the garlic hisses
      if (!st.top && t > 14.2) {
        st.top = [
          scatter(root, 'ring', 'scallion', 18, () => { const q = meat.localToWorld(V3((Math.random() - 0.5) * 0.2, meat.userData.H + 0.03, (Math.random() - 0.5) * 0.2)); return { p: q, t0: 14.3 + Math.random() * 0.3 }; }, { fall: 0.06 }),
          // the chilli is cut in fine rings on the bias: red crescents a millimetre wide
          scatter(root, 'chilliRing', new THREE.MeshPhysicalMaterial({ color: 0xc41a0c, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }), 8, () => { const q = meat.localToWorld(V3((Math.random() - 0.5) * 0.16, meat.userData.H + 0.026, (Math.random() - 0.5) * 0.16)); return { p: q, t0: 14.4 + Math.random() * 0.3 }; }, { fall: 0.06 })
        ];
      }
      if (st.top) for (const g of st.top) g.userData.update(t);
      const lw2 = K.kf(t, [[0, 0], [14.8, 0], [15.2, 1], [16.0, 1], [16.3, 0]]);
      if (lw2 > 0.001) {
        const u = K.kf(t, [[15.2, 0], [15.45, 1]]);
        const ov = F.fish.group.localToWorld(V3(0, 0.25, -0.03));
        ld.position.lerpVectors(LD_REST, V3().lerpVectors(V3(OILP.x, 0.03, OILP.z), ov, u), lw2);
        const tp = t > 15.45 && t < 15.95 ? 1 : 0;
        ld.rotation.set(0, 0, tp * 1.15);
        ld.userData.fill.visible = !tp && u < 0.99; ld.userData.fill.material.color.setHex(0xe0a840);
        if (tp) { ld.updateMatrixWorld(true); pourO.set(ld.localToWorld(V3(-0.03, 0, 0)), V3(-0.08, 0.04, 0), 0.03, 0.8, dt); } else pourO.set(V3(), V3(), 0, 0, dt);
      } else { ld.position.copy(LD_REST); ld.rotation.set(0, 0, 0); pourO.set(V3(), V3(), 0, 0, dt); }
      X.hands.tool('R', ld, lw2);
      if (t > 15.5 && t < 16.4) { const q = F.fish.group.localToWorld(V3(0, 0.08, -0.03)); if (Math.random() < dt * 40) X.steam.emit(q.x, q.y, q.z, { size: 0.03, life: 1.8, drift: 0.04, alpha: 0.42, rise: 1.5 }); if (Math.random() < dt * 40) spit.spawn(q.x, q.y, q.z, 0.01, { burst: 0.5, floor: 0.0125 }); }
      if (t > 10.5 && t < 12.6 && Math.random() < dt * 30) X.steam.emit(ST.x + (Math.random() - 0.5) * 0.05, sta.lidOn.y + 0.07, ST.z + (Math.random() - 0.5) * 0.05, { size: 0.055, life: 3, drift: 0.03, alpha: 0.4, rise: 1.3 });
      if (t > 12.6 && t < 14.0 && Math.random() < dt * 40) X.steam.emit(ST.x + (Math.random() - 0.5) * 0.16, sta.floorY + 0.05, ST.z + (Math.random() - 0.5) * 0.16, { size: 0.07, life: 2.4, drift: 0.05, alpha: 0.48, rise: 1.4 });
      oilTop.userData.flow(dt, 1.2);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 香煎带子: seared scallop */
RECIPES.scallopSear = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.36, 0, 0.14);
  const board = K.cuttingBoard(0.38); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = scallopRig(FI);
  const box = partBox(FI);
  const S = FI.len;
  const meat = scallopMeat(); meat.position.set(0, -0.072, -0.03); meat.visible = false; rig.lower.add(meat);
  // a paper towel to dry it on
  const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09, 4, 4), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.95, side: THREE.DoubleSide }));
  towel.rotation.x = -Math.PI / 2; towel.position.set(BOARD.x + 0.13, bt + 0.0006, BOARD.z + 0.08); towel.receiveShadow = true; root.add(towel);
  const PAN = V3(0.16, 0.008, -0.1);
  { const hb = K.hob(0.5); hb.position.set(PAN.x, 0, PAN.z); root.add(hb); }
  const pan = K.fryingPan(0.12); pan.position.copy(PAN); pan.rotation.y = Math.PI; root.add(pan);
  const butter = K.liquid(0.1, { color: 0xd8a848, opacity: 0.6, rough: 0.02, soft: true, ripple: 0.12, env: 0.7 }); butter.position.set(PAN.x, PAN.y + 0.0105, PAN.z); butter.userData.noClip = true; root.add(butter);
  const foam = new K.Bubbles(root, 70, { r: 0.09, x: PAN.x, y: PAN.y + 0.011, z: PAN.z, color: 0xf6dc94, size: 0.0035, opacity: 0.85 });
  foam.mesh.userData.noClip = true;
  const tw = K.tweezers(0.16); root.add(tw);
  const TW_REST = V3(BOARD.x + 0.2, bt + 0.004, BOARD.z - 0.1);
  const baster = K.spoon(0.18); root.add(baster);
  const BS_REST = V3(0.46, 0.012, 0.06);
  const SL = V3(0.26, 0, 0.32);
  const slate = K.slateTile(0.26, 0.2); slate.position.set(SL.x, 0, SL.z); root.add(slate);
  const greens = K.microGreens(6); greens.visible = false; root.add(greens);
  const drops = new THREE.Group(); root.add(drops); drops.visible = false;
  for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.0035 + Math.random() * 0.002, 12, 6, 0, TAU, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xa86a20, roughness: 0.05, clearcoat: 1 })); d.scale.y = 0.4; const a = i * 0.7; d.position.set(SL.x - 0.06 + Math.cos(a) * 0.05, 0.0125, SL.z + 0.03 + Math.sin(a) * 0.02); drops.add(d); }
  const D = 18;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [foam],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.5, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 6.6, at: [BOARD.x + 0.08, 0.03, BOARD.z + 0.02], az: -16, el: 52, d: 0.42, fov: 29 },
      { t: 8.0, at: [PAN.x, 0.04, PAN.z], az: 8, el: 40, d: 0.36, fov: 30 },
      { t: 11.6, at: [PAN.x, 0.04, PAN.z], az: 22, el: 24, d: 0.3, fov: 29 },
      { t: 13.8, at: [SL.x, 0.03, SL.z], az: 2, el: 44, d: 0.34, fov: 30 },
      { t: 16.0, at: [SL.x, 0.025, SL.z], az: -10, el: 26, d: 0.26, fov: 29 },
      { t: 26.0, at: [SL.x, 0.025, SL.z], az: 10, el: 22, d: 0.25, fov: 29 }
    ],
    focus(t) { return t < 7.6 ? V3(BOARD.x, bt + 0.02, BOARD.z) : t < 13.2 ? V3(PAN.x, PAN.y + 0.02, PAN.z) : V3(SL.x, 0.03, SL.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      tw.position.copy(TW_REST); tw.rotation.set(0, 0.6, 0); baster.position.copy(BS_REST);
      st.open = scallopOpen(K, root, F, rig, BOARD, bt, 1.4, meat);
      st.meatW = new THREE.Group(); root.add(st.meatW);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.open.update(t, X);
      // ---- the muscle cut free and lifted out with the tweezers; dried on the towel; seared;
      // turned; basted; back on the cleaned shell, which waits on the slate
      const freed = t > 6.0;
      if (freed && meat.parent !== st.meatW) { st.meatW.add(meat); meat.position.set(0, 0, 0); meat.scale.setScalar(S); }
      const shellOnSlate = K.kf(t, [[0, 0], [6.6, 0], [7.4, 1]]);
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z), onSlate = restAt(box, SL.x + 0.02, 0.0125, SL.z - 0.01);
      F.pivot.position.lerpVectors(onBoard, onSlate, shellOnSlate); F.pivot.position.y += bumpf(shellOnSlate) * 0.08;
      if (freed) {
        const inShell = () => F.fish.group.localToWorld(V3(0, -0.072, -0.03));
        const toTowel = K.kf(t, [[0, 0], [6.0, 0], [6.5, 1]]);
        const toPan = K.kf(t, [[0, 0], [7.6, 0], [8.2, 1]]);
        const flip = K.kf(t, [[0, 0], [10.4, 0], [10.8, 1]]);
        const back = K.kf(t, [[0, 0], [12.6, 0], [13.4, 1]]);
        const H = meat.userData.H * S;
        const towelP = V3(towel.position.x, towel.position.y + 0.0004, towel.position.z);
        const panP = V3(PAN.x, PAN.y + 0.0105, PAN.z);
        const p = V3().lerpVectors(V3(BOARD.x, bt + 0.02, BOARD.z), towelP, toTowel).lerp(panP, toPan);
        p.y += bumpf(toTowel) * 0.04 + bumpf(toPan) * 0.08 + bumpf(flip) * 0.03;
        if (back > 0) { p.lerp(inShell(), back); p.y += bumpf(back) * 0.08; }
        st.meatW.position.copy(p);
        // seared face down first: the turn shows the crust; it goes back crust up
        st.meatW.rotation.set(flip > 0 ? Math.PI * (1 - flip) : Math.PI * (toPan > 0.5 ? 1 : 0), 0, 0);
        if (st.meatW.rotation.x > 1.5) st.meatW.position.y += H;
        meat.userData.cook(K.kf(t, [[0, 0], [8.2, 0], [12.4, 1]]));
        meat.userData.sear(K.kf(t, [[0, 0], [8.2, 0], [10.4, 1]]));
        // the tweezers carry it each time it moves
        const tw2 = Math.max(K.kf(t, [[0, 0], [5.6, 0], [5.9, 1], [6.5, 1], [6.8, 0]]), K.kf(t, [[0, 0], [7.3, 0], [7.6, 1], [8.2, 1], [8.5, 0]]), K.kf(t, [[0, 0], [10.1, 0], [10.4, 1], [10.8, 1], [11.0, 0]]), K.kf(t, [[0, 0], [12.3, 0], [12.6, 1], [13.4, 1], [13.7, 0]]));
        const grip = st.meatW.localToWorld(V3(0, H * 0.5, 0));
        tw.rotation.set(-0.9, 0.9, 0); tw.position.set(0, 0, 0); tw.updateMatrixWorld(true);
        const tipW = tw.userData.tip.clone().applyMatrix4(tw.matrixWorld);
        tw.position.lerpVectors(TW_REST, grip.clone().sub(tipW).add(V3(0.0, 0, 0)), tw2);
        X.hands.tool('L', tw, tw2);
      }
      // ---- the butter: foams, the spoon bastes
      butter.userData.flow(dt, t > 8.2 && t < 12.4 ? 2.4 : 0.6);
      foam.active = t < 8.2 ? 0.1 : t < 12.4 ? 1 : 0.1;
      foam.hole = t > 8.2 && t < 12.4 ? { x: 0, z: 0, rx: 0.02, rz: 0.02 } : null;
      const bw = K.kf(t, [[0, 0], [11.0, 0], [11.3, 1], [12.2, 1], [12.5, 0]]);
      { const c2 = ((t - 11.3) % 0.45) / 0.45; const pnt = V3(PAN.x + 0.03 * Math.cos(c2 * TAU), PAN.y + 0.03 + 0.02 * Math.sin(c2 * Math.PI), PAN.z + 0.05); baster.position.lerpVectors(BS_REST, pnt, bw); baster.rotation.set(-0.35 * bw, 0.75, -0.6 * Math.max(0, Math.sin(c2 * TAU)) * bw); baster.userData.fill.visible = bw > 0.99 && c2 < 0.5; baster.userData.fill.material.color.setHex(0xd8a040); }
      X.hands.tool('R', baster, bw);
      X.hands.tool('L', pan, K.kf(t, [[0, 0], [10.9, 0], [11.2, 1], [12.2, 1], [12.5, 0]]));
      if (t > 8.2 && t < 12.4 && Math.random() < dt * 18) X.steam.emit(PAN.x + (Math.random() - 0.5) * 0.12, PAN.y + 0.03, PAN.z + (Math.random() - 0.5) * 0.12, { size: 0.04, life: 2.0, drift: 0.04, alpha: 0.26 });
      // ---- the garnish
      greens.visible = t > 14.0;
      const sh = F.fish.group.localToWorld(V3(0, -0.072 + meat.userData.H + 0.002, -0.03));
      greens.position.set(sh.x, sh.y + (1 - K.smooth(14.0, 14.5, t)) * 0.1, sh.z);
      drops.visible = t > 14.6;
    }
  };
  return st;
};

/* ------------------------------------------------------------------ squid */

/* The crosshatch a cook cuts into squid so it opens into a flower in the heat: diagonal lines
   about 6 mm apart, drawn on as the knife passes (uScore: how far along), opening paler and wider
   as it cooks (uOpen). Added to a squid surface's own material over its uv (u along, v round). */
/* lenMm/roundMm: how many millimetres the surface's u and v run over, so the cuts come out
   about 6 mm apart whatever the piece's own uv range is */
/* real relief for the scored mantle: ridges on both diagonals of the sheet's own uv, raised by
   a vertex displacement so they stand in the light as the pieces curl. The displacement is
   in the material's own vertex stage, driven by uScore (where the knife went) and uOpen. */
function squidHatch(m, U, len, rad, lenMm, roundMm) {
  const prev = m.onBeforeCompile;
  const per = 5.0;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uScore = U.score; sh.uniforms.uOpen = U.open;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uScore, uOpen;
        varying float vHatch;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          #ifdef USE_MAP
          // uv in millimetres along the mantle and round it
          vec2 q = vec2(uv.x * ${lenMm.toFixed(1)}, uv.y * ${roundMm.toFixed(1)});
          float a = abs(fract((q.x + q.y) / ${per.toFixed(1)}) - 0.5) * 2.0;
          float b = abs(fract((q.x - q.y) / ${per.toFixed(1)}) - 0.5) * 2.0;
          // the ridge: round-topped, about 1.4 mm across, its crest along the cut
          float ridge = max(smoothstep(0.86, 1.0, a), smoothstep(0.86, 1.0, b));
          // where the knife has gone, and how far the heat has opened the cuts
          float cut = smoothstep(1.0 - uScore, 1.0 - uScore + 0.02, uv.x);
          float h = ridge * cut * mix(0.0, 0.0016, uOpen);
          // pushed along the sheet's normal: the mantle faces +y in its own (opened) frame
          transformed.y += h;
          vHatch = ridge * cut * uOpen;
          #else
          vHatch = 0.0;
          #endif
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vHatch;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          // the grooves between the ridges sit in their own shadow once the cuts open
          diffuseColor.rgb *= 1.0 - (1.0 - vHatch) * 0.0;
          vec3 rl = normalize(vec3(0.4, 0.9, 0.25));
          diffuseColor.rgb *= mix(1.0, 0.88, (1.0 - vHatch) * vHatch);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // the ridge crests catch the key along their length
          vec3 sp = -vViewPosition; vec3 sx = dFdx(sp), sy = dFdy(sp);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          float hh = vHatch * 0.0016;
          vec2 dh = vec2(dFdx(hh), dFdy(hh));
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }`);
  };
  m.customProgramCacheKey = () => 'cook-squid-hatch';
  m.needsUpdate = true;
}

function scoreShader(m, U, lenMm, roundMm, key) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uScore = U.score; sh.uniforms.uOpen = U.open;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uScore, uOpen;`)
      
      .replace('#include <common>', `#include <common>
        float scoreH = 0.0;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // the cuts are grooves: they catch the light along their edges
          vec3 sp = -vViewPosition; vec3 sx = dFdx(sp), sy = dFdy(sp);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          float hh = -scoreH * (0.0012 + 0.0006 * uOpen);
          vec2 dh = vec2(dFdx(hh), dFdy(hh));
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }`);
  };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
}

/* a griddle: a thick steel plate on a burner box */
function griddle(w = 0.46, d = 0.3) {
  const g = new THREE.Group(); g.name = 'griddle';
  const box = new THREE.MeshPhysicalMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.8 });
  addM(g, new THREE.BoxGeometry(w, 0.07, d), box, 0, 0.035, 0);
  const plate = new THREE.MeshPhysicalMaterial({ color: 0x2a2a2c, roughness: 0.32, metalness: 0.85, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  addM(g, new THREE.BoxGeometry(w + 0.02, 0.012, d + 0.02), plate, 0, 0.076, 0);
  g.userData.top = 0.082; g.userData.w = w + 0.02; g.userData.d = d + 0.02;
  return g;
}

/* ------------------------------------------------------------------ 铁板鱿鱼 */
RECIPES.squidGriddle = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.42, 0, 0.14);
  const board = K.cuttingBoard(0.5); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = squidRig(FI);
  const box = partBox(FI);
  const SU = { score: { value: 0 }, open: { value: 0 } };
  scoreShader(rig.mantle.material, SU, 0.62 * FI.len * 1000, 0.075 * TAU * FI.len * 1000, `cook-squid-score-${Math.round(FI.len * 1000)}`);
  const knife = K.chefKnife(); knife.userData.cut = 0.01; root.add(knife);
  const KN_REST = V3(BOARD.x - 0.12, 0.0088, BOARD.z + 0.3);
  const GR = V3(0.18, 0, -0.08);
  const gr = griddle(); gr.position.copy(GR); root.add(gr);
  const gTop = GR.y + gr.userData.top;
  // the iron's top as a surface: tools held over it, never through it
  const griddleTop = (x, z) => (Math.abs(x - GR.x) < 0.245 && Math.abs(z - GR.z) < 0.165 ? gTop : null);
  const sp = K.spatula(); root.add(sp);
  const SP_REST = V3(0.56, 0.012, 0.18);
  const br = new THREE.Group(); br.name = 'brush';
  { const st2 = addM(br, new THREE.CylinderGeometry(0.004, 0.005, 0.16, 8), new THREE.MeshPhysicalMaterial({ color: 0xd8c090, roughness: 0.6 }), 0, 0, 0.08); st2.rotation.x = Math.PI / 2; const bb = addM(br, new THREE.CylinderGeometry(0.009, 0.006, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0x8a4a20, roughness: 0.7 }), 0, 0, -0.012); bb.rotation.x = Math.PI / 2; }
  br.userData.handle = { c: V3(0, 0, 0.12), axis: V3(0, 0, -1), up: V3(0, 1, 0), r: 0.0045, kind: 'grip' };
  root.add(br);
  const BR_REST = V3(-0.13, 0.04, -0.33);
  const sauceBowl = K.deepBowl(0.045); sauceBowl.position.set(-0.13, 0, -0.35); sauceBowl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(sauceBowl);
  { const l = K.liquid(0.036, { color: 0x6a2a10, opacity: 0.96, rough: 0.03, env: 0.8 }); l.position.y = 0.03; l.userData.noClip = true; sauceBowl.add(l); }
  // the skewers and the kraft-paper boat it is served in
  // the skewers go through the rings: they are meant to be inside the squid, not a solid it meets
  const skewers = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.3, 6), new THREE.MeshPhysicalMaterial({ color: 0xe0c890, roughness: 0.6 })); s.rotation.z = Math.PI / 2; s.castShadow = true; s.visible = false; s.userData.noClip = true; root.add(s); return s; });
  const BOAT = V3(0.3, 0, 0.32);
  const boat = new THREE.Group(); boat.position.copy(BOAT); root.add(boat);
  { const pm = new THREE.MeshPhysicalMaterial({ color: 0xc8a070, roughness: 0.85, side: THREE.DoubleSide }); const bw = 0.26, bd = 0.11, bh = 0.025; addM(boat, new THREE.BoxGeometry(bw, 0.002, bd), pm, 0, 0.001, 0); for (const [x, z, w2, d2, ry] of [[0, -bd / 2, bw, 0.002, 0], [0, bd / 2, bw, 0.002, 0], [-bw / 2, 0, bd, 0.002, Math.PI / 2], [bw / 2, 0, bd, 0.002, Math.PI / 2]]) { const wall = addM(boat, new THREE.BoxGeometry(w2, bh, d2), pm, x, bh / 2, z); wall.rotation.y = ry; } }
  const D = 19;
  // the pieces it is cut into on the griddle: copies of the squid, each a slab of mantle, and
  // the head with its arms
  const cuts = [0.48, 0.36, 0.24, 0.12];     // along the squid's own z (mantle tip at +0.62)
  const pieces = [];
  const bounds = [[cuts[0], 1], [cuts[1], cuts[0]], [cuts[2], cuts[1]], [cuts[3], cuts[2]], [-1, cuts[3]]];
  const st = {
    look: kitchen, group: root, duration: D, parts: [],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      { t: 1.4, at: [BOARD.x, 0.03, BOARD.z], az: -6, el: 52, d: 0.36, fov: 30 },
      { t: 3.6, at: [BOARD.x, 0.03, BOARD.z], az: 8, el: 50, d: 0.34, fov: 30 },
      { t: 5.6, at: [GR.x, gTop, GR.z], az: 6, el: 44, d: 0.46, fov: 31 },
      { t: 9.0, at: [GR.x, gTop, GR.z], az: 18, el: 28, d: 0.4, fov: 30 },
      { t: 11.4, at: [GR.x, gTop, GR.z], az: 2, el: 50, d: 0.42, fov: 30 },
      { t: 14.2, at: [BOAT.x, 0.03, BOAT.z], az: 4, el: 42, d: 0.42, fov: 30 },
      { t: 16.4, at: [BOAT.x, 0.03, BOAT.z], az: -10, el: 30, d: 0.34, fov: 29 },
      { t: 26.0, at: [BOAT.x, 0.03, BOAT.z], az: 10, el: 26, d: 0.32, fov: 29 }
    ],
    focus(t) { return t < 4.4 ? V3(BOARD.x, bt + 0.02, BOARD.z) : t < 13.6 ? V3(GR.x, gTop, GR.z) : V3(BOAT.x, 0.03, BOAT.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      knife.position.copy(KN_REST); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0));
      sp.position.copy(SP_REST); br.position.copy(BR_REST); br.rotation.set(0, -0.7, 0);
      // four more of it, for the rings it is cut into; hidden until the cut
      for (let k = 0; k < 4; k++) {
        const P = K.makeFish(FI.c, { lookOverride: 'squid' });
        scoreShader(squidRig(P).mantle.material, SU, 0.62 * FI.len * 1000, 0.075 * TAU * FI.len * 1000, `cook-squid-score-${Math.round(FI.len * 1000)}`);
        P.pivot.visible = false; root.add(P.pivot); pieces.push(P); st.parts.push(P);
      }
    },
    anim(t, dt, X) {
      const F = X.F;
      // ---- scored: diagonal strokes down the body, the lines appear behind the blade
      SU.score.value = K.kf(t, [[0, 0], [1.8, 0], [3.8, 1]]);
      const kw = K.kf(t, [[0, 0], [1.4, 0], [1.8, 1], [3.8, 1], [4.1, 0]]);
      {
        const i = Math.floor((t - 1.8) / 0.25), f = cl((t - 1.8 - i * 0.25) / 0.25);
        const u = 1 - cl(SU.score.value);
        const at = F.fish.group.localToWorld(V3(0, 0.075, mix(-0.02, 0.62, u)));
        const yaw = Math.PI / 2 + (i % 2 ? 0.7 : -0.7);
        const q = K.qOf(0, yaw, -0.1);
        const down = Math.sin(Math.PI * f);
        const p = at.clone().add(V3(0, 0.012 * (1 - down) - 0.0015 * down, 0)).sub(V3(0.1, 0, 0).applyQuaternion(q));
        knife.position.lerpVectors(KN_REST, p, kw); knife.position.y += bumpf(kw) * 0.04 * (kw < 1 ? 1 : 0);
        knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0)).slerp(q, kw);
      }
      X.hands.tool('R', knife, kw);
      /* the off hand holds the squid by its head while the body is scored: the pinch is on the
         top of the head, taken from the measured surface, not inside it */
      if (kw > 0.05) {
        const hp = F.fish.group.localToWorld(V3(0, 0.03, -0.25));
        const ty = F.topWorld ? F.topWorld(hp.x, hp.z) : null;
        if (ty != null) hp.y = ty + 0.006;
        X.hands.pinch('L', hp, Math.PI - 0.4, kw, V3(-0.35, 0.1, 0.93).normalize());
      }
      // ---- onto the griddle, pressed, sauced, turned, spiced
      const onG = K.kf(t, [[0, 0], [4.2, 0], [5.0, 1]]);
      const flip = K.kf(t, [[0, 0], [8.8, 0], [9.3, 1]]);
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), restAt(box, GR.x, gTop, GR.z), onG);
      p.y += bumpf(onG) * 0.1 + bumpf(flip) * 0.05;
      const press = K.kf(t, [[0, 0], [5.6, 0], [6.0, 1], [6.8, 1], [7.2, 0.75]]);
      F.pivot.position.copy(p);
      F.pivot.scale.set(1, 1 - 0.3 * press, 1);
      F.pivot.position.y -= box.min.y * 0.3 * press;
      F.pivot.rotation.set(flip * Math.PI, 0, 0);
      if (flip > 0.5) F.pivot.position.y += (box.max.y + box.min.y) * (1 - 0.3 * press);
      const cook = K.kf(t, [[0, 0], [5.0, 0], [8.0, 1]]);
      const sauce = K.kf(t, [[0, 0], [7.4, 0], [8.6, 1]]);
      K.cookFish(F, Math.max(cook * 0.85, sauce), sauce > 0 ? 0xa04a18 : 0xf6efe4, 0.2 + sauce * 0.7, sauce * 0.15);
      SU.open.value = cook;
      if (t > 5.0 && t < 13.0 && Math.random() < dt * 22) X.steam.emit(GR.x + (Math.random() - 0.5) * 0.2, gTop + 0.02, GR.z + (Math.random() - 0.5) * 0.1, { size: 0.045, life: 2.2, drift: 0.04, alpha: 0.32, rise: 1.3, tint: 0xd0cac0 });
      // the spatula presses it flat, then turns it
      const sw = K.kf(t, [[0, 0], [5.4, 0], [5.7, 1], [6.9, 1], [7.2, 0], [8.5, 0], [8.8, 1], [9.4, 1], [9.7, 0]]);
      { const top = F.pivot.position.clone().add(V3(0, (box.max.y - box.min.y) * (1 - 0.3 * press) + 0.003, 0)); K.placeTool(sp, top, -Math.PI / 2 - 0.2, V3(0, 0, 0.05)); const at = sp.position.clone(); sp.position.lerpVectors(SP_REST, at, sw); sp.position.y += bumpf(sw) * 0.05 * (sw < 1 ? 1 : 0); sp.rotation.set(0, -Math.PI / 2 - 0.2, 0); }
      X.hands.tool('R', sp, sw);
      // the brush: oil, then the sauce, stroked along it
      const bw2 = K.kf(t, [[0, 0], [7.2, 0], [7.5, 1], [8.5, 1], [8.8, 0]]);
      {
        /* the brush is stroked along the squid: it comes down onto the face, drags the length
           of it and lifts off the end, its bristles never below the iron's top. placeToolOver
           then holds the whole tool above whatever is under it — the griddle, the squid's own
           back — so a turn cannot swing the handle through either. */
        const u = ((t - 7.5) % 0.55) / 0.55;
        const along = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
        const at = F.fish.group.localToWorld(V3(0, 0.09, mix(0.52, -0.08, along)));
        const lift = 0.014 + 0.012 * Math.abs(Math.sin(u * Math.PI * 2));
        at.y = Math.max(at.y, gTop + lift);
        // at rest the brush lies in the sauce bowl, its handle pointing away from the griddle
        br.position.lerpVectors(BR_REST, at, bw2); br.rotation.set(-0.5 * bw2, mix(-0.7, 0.4, bw2), 0);
        if (bw2 > 0.001) {
          br.updateMatrixWorld(true);
          const surf = (x, z) => {
            const fx = F.topWorld ? F.topWorld(x, z) : null;
            const inGrid = Math.abs(x - GR.x) < 0.24 && Math.abs(z - GR.z) < 0.16;
            return Math.max(fx != null ? fx + 0.004 : -1e9, inGrid ? gTop : -1e9);
          };
          K.placeToolOver(br, surf, 0.0012);
        }
      }
      X.hands.tool('L', br, bw2);
      // cumin and chilli, from the fingers
      if (!st.spice && t > 9.6) {
        // on the squid's upper face as it lies pressed on the iron
        const wb = worldBox(F, 3), yTop = wb.max.y - (wb.max.y - wb.min.y) * 0.12;
        const top = () => yTop;
        st.spice = [
          scatter(root, 'flake', 'cumin', 160, () => { const q = F.fish.group.localToWorld(V3((Math.random() - 0.5) * 0.1, 0, Math.random() * 0.6 - 0.1)); return { p: V3(q.x, top(q.x, q.z), q.z), t0: 9.8 + Math.random() * 0.8 }; }, { fall: 0.12, tilt: 0.3 }),
          scatter(root, 'flake', 'chilliFlake', 160, () => { const q = F.fish.group.localToWorld(V3((Math.random() - 0.5) * 0.1, 0, Math.random() * 0.6 - 0.1)); return { p: V3(q.x, top(q.x, q.z), q.z), t0: 10.0 + Math.random() * 0.8 }; }, { fall: 0.12, tilt: 0.3 })
        ];
      }
      const sw2 = K.kf(t, [[0, 0], [9.6, 0], [9.8, 1], [10.8, 1], [11.0, 0]]);
      /* the spice is sprinkled from the fingers: the pinch is held a few centimetres over the
         squid's face as it moves along it, never down into it */
      if (sw2 > 0.01) {
        const sp2 = F.fish.group.localToWorld(V3(0, 0.0, 0.25 - (t - 9.8) * 0.3));
        const ty = F.topWorld ? F.topWorld(sp2.x, sp2.z) : null;
        sp2.y = Math.max(sp2.y, (ty != null ? ty : gTop + 0.02)) + 0.05;
        X.hands.pinch('L', sp2, Math.PI - 0.4, sw2);
      }
      // ---- cut across into rings with the spatula's edge, skewered, into the paper boat
      // (the copies are made when the station is built; here they take over at the first cut)
      if (t >= 11.2 && !st.cutDone) {
        st.cutDone = true;
        const all = [...pieces, F];
        all.forEach((P, k) => {
          const [a, b] = bounds[k], gx = P.fish.group.position.x, Ls = P.len;
          // the squid's own z maps to the pivot's -x: keep z in [a, b]
          cutParts(P, [{ n: V3(1, 0, 0), d: b * Ls - gx }, { n: V3(-1, 0, 0), d: -a * Ls + gx }]);
          P.pivot.visible = true;
        });
      }
      const spread = K.kf(t, [[0, 0], [12.4, 0], [12.8, 1]]);
      const toBoat = K.kf(t, [[0, 0], [13.2, 0], [14.0, 1]]);
      const delta = V3(BOAT.x - GR.x, 0.004 - gTop, BOAT.z - GR.z);
      const gp = F.pivot.position.clone();
      if (st.cutDone) {
        [...pieces, F].forEach((P, k) => {
          const off = V3((2 - k) * 0.016 * spread, 0, 0);
          const q = gp.clone().add(off).addScaledVector(delta, toBoat);
          q.y += bumpf(toBoat) * 0.08;
          P.pivot.position.copy(q); P.pivot.rotation.copy(F.pivot.rotation); P.pivot.scale.copy(F.pivot.scale);
          if (P !== F) { K.cookFish(P, Math.max(cook * 0.85, sauce), sauce > 0 ? 0xa04a18 : 0xf6efe4, 0.2 + sauce * 0.7, sauce * 0.15); }
        });
      }
      if (st.spice) for (const g of st.spice) { g.userData.update(t); g.position.copy(delta).multiplyScalar(toBoat); }
      const sw3 = K.kf(t, [[0, 0], [11.0, 0], [11.2, 1], [12.4, 1], [12.7, 0]]);
      sp.userData.cut = 0;
      if (sw3 > 0.001) {
        // the spatula on its edge, chopped down across the body at each cut
        const k = cl(Math.floor((t - 11.2) / 0.3), 0, 3), f = cl((t - 11.2 - k * 0.3) / 0.3);
        const at = F.fish.group.localToWorld(V3(0, 0.0, cuts[k]));
        at.y = gTop + 0.0015 + (1 - Math.sin(Math.PI * f)) * 0.03;
        // brought from where it lay, turning onto its edge on the way (no jump to the first cut)
        const p0 = sp.position.clone(), q0 = sp.quaternion.clone();
        sp.rotation.set(0, Math.PI, -Math.PI / 2, 'YXZ');
        sp.position.copy(at);
        if (sw3 < 0.999) { sp.position.lerpVectors(p0, at, sw3); sp.position.y += bumpf(sw3) * 0.06; sp.quaternion.copy(q0.slerp(sp.quaternion.clone(), sw3)); }
        /* on its edge the blade's width stands up from its root: its lower edge, not its
           middle, comes down to the iron */
        K.placeToolOver(sp, griddleTop, 0.0006);
        // its edge goes down through the squid to the iron: a cut, and the meter is told so
        sp.userData.cut = 0.03;
        X.hands.tool('R', sp, sw3);
      }
      // the skewers go in lengthwise once it is in the boat
      // through the middle of the rings, lengthwise: pushed in from the right
      if (t > 14.0 && !st.skY) { const wb = worldBox(F, 3); st.skY = (wb.max.y + wb.min.y) / 2; st.skC = wb.getCenter(V3()); }
      skewers.forEach((s, k) => { s.visible = t > 14.0; if (!st.skY) return; const e = K.smooth(14.0, 14.6, t); s.position.set(st.skC.x - 0.02 + (1 - e) * 0.25, st.skY, st.skC.z + (k - 0.5) * 0.016); });
    }
  };
  return st;
};

/* ------------------------------------------------------------------ a wok toss */

/* What a flick of the wok does to what is in it: each piece is thrown up off the far lip and
   falls back in, turning. toss(t) → { lift, spin } for piece k: one throw every period while
   tossing, a little out of step piece to piece. */
function tossOf(t, k, t0, t1, period = 0.55) {
  if (t < t0 || t > t1) return { lift: 0, spin: 0, slide: 0 };
  const u = (t - t0 - (k % 5) * 0.03) / period, f = u - Math.floor(u);
  const air = f < 0.65 ? Math.sin(Math.PI * f / 0.65) : 0;
  return { lift: air, spin: Math.floor(u) + (f < 0.65 ? f / 0.65 : 1), slide: Math.sin(TAU * f) };
}
/* the wok's own jerk for a toss: pushed away and snapped back, the far lip up */
function wokJerk(t, t0, t1, period = 0.55) {
  if (t < t0 || t > t1) return { dx: 0, tilt: 0 };
  const f = ((t - t0) / period) % 1;
  return { dx: Math.sin(TAU * f) * 0.03, tilt: Math.max(0, Math.sin(TAU * f + 0.6)) * 0.25 };
}
/* fire in the wok: the oil catching off the far lip as it is tossed (wok hei) */
function wokFire(root) {
  const f = new Flame(root, 120);
  let last = null;
  f.points.userData.set = (p, k, t) => { const dt = last == null ? 0 : Math.max(0, Math.min(0.05, t - last)); last = t; f.update(dt, p, k, 0.08); };
  return f.points;
}

/* ------------------------------------------------------------------ 椒盐虾: salt-and-pepper prawns */
RECIPES.prawnFry = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.38, 0, 0.14);
  const board = K.cuttingBoard(0.4); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = prawnRig(FI), box = partBox(FI);
  const hgt = box.max.y - box.min.y;
  // the fryer: a shallow pan of oil on the ring
  const OIL = V3(0.12, 0, -0.12);
  const ring = K.gasRing(0.26); ring.position.set(OIL.x, 0.004, OIL.z); root.add(ring);
  const fl = flamesUnder(root, OIL.x, OIL.z);
  const pan = K.oilPan(0.16, 0.05); pan.position.set(OIL.x, 0.056, OIL.z); root.add(pan);
  const oilY = 0.056 + 0.034;
  const oil = K.liquid(0.15, { color: 0x9a6a14, opacity: 0.45, rough: 0.02, ripple: 0.16, env: 0.7 }); oil.position.set(OIL.x, oilY, OIL.z); oil.userData.noClip = true; root.add(oil);
  const fry = new K.Bubbles(root, 120, { r: 0.13, x: OIL.x, y: oilY, z: OIL.z, color: 0xf6d690, size: 0.0035, opacity: 0.6 });
  fry.mesh.userData.noClip = true;
  const sp = K.spider(0.07, 0.06, 0.022); root.add(sp);
  const SP_REST = V3(0.5, 0.004, 0.12);
  // the wok for the toss, to the right
  const W = V3(0.5, 0, -0.18);
  const ring2 = K.gasRing(0.24); ring2.position.set(W.x, 0.004, W.z); root.add(ring2);
  const fl2 = flamesUnder(root, W.x, W.z);
  const wok = longWok(0.17); wok.position.set(W.x, 0.06, W.z); root.add(wok);
  const fire = wokFire(root);
  // what goes in with it: garlic, chilli, scallion, the pepper salt
  const bits = [];
  const bitDefs = [['mince', 'garlicGold', 26], ['chilliRing', 'chilliFresh', 10], ['ring', 'scallion', 14], ['flake', 'salt', 40]];
  for (const [kind, matN, n] of bitDefs) for (let i = 0; i < n; i++) bits.push({ kind, matN, a: Math.random() * TAU, r: Math.sqrt(Math.random()) * 0.08, ph: Math.random() * 6 });
  const BOAT = V3(0.2, 0, 0.32);
  const boat = new THREE.Group(); boat.position.copy(BOAT); root.add(boat);
  { const pm = new THREE.MeshPhysicalMaterial({ color: 0xc8a070, roughness: 0.85, side: THREE.DoubleSide }); const bw = 0.2, bd = 0.12, bh = 0.028; addM(boat, new THREE.BoxGeometry(bw, 0.002, bd), pm, 0, 0.001, 0); for (const [x, z, w2, d2, ry] of [[0, -bd / 2, bw, 0.002, 0], [0, bd / 2, bw, 0.002, 0], [-bw / 2, 0, bd, 0.002, Math.PI / 2], [bw / 2, 0, bd, 0.002, Math.PI / 2]]) { const wall = addM(boat, new THREE.BoxGeometry(w2, bh, d2), pm, x, bh / 2, z); wall.rotation.y = ry; } }
  const spit = new K.Drips(root, 140, { color: 0xffe0a0, size: 0.003, opacity: 0.9 });
  const D = 17.5;
  const st = {
    look: kitchen, group: root, duration: D, extraFx: [spit], tickers: [fry],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 6.6, at: [OIL.x, oilY, OIL.z], az: 6, el: 44, d: 0.44, fov: 30 },
      { t: 9.2, at: [OIL.x, oilY, OIL.z], az: 18, el: 30, d: 0.36, fov: 29 },
      { t: 10.6, at: [W.x, 0.12, W.z], az: 8, el: 30, d: 0.5, fov: 31 },
      { t: 13.0, at: [W.x, 0.12, W.z], az: 20, el: 24, d: 0.46, fov: 30 },
      { t: 14.4, at: [BOAT.x, 0.03, BOAT.z], az: 2, el: 44, d: 0.4, fov: 30 },
      { t: 16.4, at: [BOAT.x, 0.03, BOAT.z], az: -10, el: 30, d: 0.32, fov: 29 },
      { t: 26.0, at: [BOAT.x, 0.03, BOAT.z], az: 10, el: 26, d: 0.3, fov: 29 }
    ],
    focus(t) { return t < 6.0 ? V3(BOARD.x, bt + 0.015, BOARD.z) : t < 10.0 ? V3(OIL.x, oilY, OIL.z) : t < 13.8 ? V3(W.x, 0.1, W.z) : V3(BOAT.x, 0.03, BOAT.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      sp.position.copy(SP_REST);
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
      st.bitMesh = bitDefs.map(([kind, matN, n]) => scatter(root, kind, matN, n, () => ({ p: V3(), t0: 1e9 }), { fall: 0, dur: 0.01 }));
    },
    anim(t, dt, X) {
      const F = X.F;
      st.prep.update(t, X);
      // ---- into the oil on the spider; fried until the shell is crisp and coral; out to drain
      const inn = K.kf(t, [[0, 0], [6.0, 0], [6.6, 1]]);
      const out = K.kf(t, [[0, 0], [9.4, 0], [10.0, 1]]);
      const toWok = K.kf(t, [[0, 0], [10.3, 0], [10.9, 1]]);
      const toBoat = K.kf(t, [[0, 0], [13.6, 0], [14.3, 1]]);
      const jerk = wokJerk(t, 11.2, 13.2);
      wok.position.set(W.x + jerk.dx, 0.06, W.z); wok.rotation.set(0, 0, -jerk.tilt * 0.4);
      wok.updateMatrixWorld(true);
      const T = tossOf(t, 0, 11.2, 13.2);
      const inWok = wok.localToWorld(V3(0.02, wok.userData.bottom(0) + T.lift * 0.1, 0)).sub(box.getCenter(V3()).setY(box.min.y));
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), restAt(box, OIL.x, oilY - hgt * 0.5, OIL.z), inn); p.y += bumpf(inn) * 0.08;
      p.lerp(restAt(box, OIL.x, oilY + 0.04, OIL.z), out).lerp(inWok, toWok); p.y += bumpf(toWok) * 0.06;
      const cook = K.kf(t, [[0, 0], [6.6, 0], [8.6, 1]]);
      K.cookFish(F, cook, 0xe2582a, 0.3 + cook * 0.35, cook * 0.35);
      rig.curl(cook);
      // curled, it lies on its side; in the boat it rests by its real lowest point
      F.pivot.rotation.set(-Math.PI / 2 * cook, T.spin * 0.6, T.lift * 0.4 * Math.sin(T.spin * 3));
      if (toBoat > 0) { const r = restPos(F, BOAT.x, 0.004, BOAT.z); p.lerp(r, toBoat); p.y += bumpf(toBoat) * 0.08; }
      F.pivot.position.copy(p);
      oil.userData.flow(dt, t > 6.6 && t < 9.6 ? 3 : 1);
      fry.active = t < 6.6 ? 0.1 : t < 9.6 ? 1 : 0.15;
      fry.hole = t > 6.6 && t < 9.6 ? { x: 0, z: 0, rx: 0.05, rz: 0.02 } : null;
      fl.userData.tick(t); fl2.userData.tick(t);
      if (t > 6.6 && t < 9.6 && Math.random() < dt * 26) X.steam.emit(OIL.x + (Math.random() - 0.5) * 0.2, oilY + 0.02, OIL.z + (Math.random() - 0.5) * 0.2, { size: 0.045, life: 2.2, drift: 0.05, alpha: 0.32, rise: 1.2, tint: 0xd8d0c4 });
      if (t > 6.6 && t < 9.6 && Math.random() < dt * 14) spit.spawn(OIL.x + (Math.random() - 0.5) * 0.1, oilY + 0.003, OIL.z + (Math.random() - 0.5) * 0.06, 0.01, { burst: 0.7, floor: 0.0 });
      const sw = K.kf(t, [[0, 0], [5.7, 0], [6.0, 1], [6.8, 1], [7.1, 0], [9.1, 0], [9.4, 1], [10.9, 1], [11.2, 0]]);
      { const under = F.pivot.localToWorld(box.getCenter(V3()).setY(box.min.y - 0.002)); K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0)); const at = sp.position.clone(); sp.position.lerpVectors(SP_REST, at, sw); sp.position.y += bumpf(sw) * 0.05 * (sw < 1 ? 1 : 0); }
      X.hands.tool('R', sp, sw);
      // ---- the toss: garlic, chilli, scallion and the pepper salt thrown in, everything flies
      fire.userData.set(wok.localToWorld(V3(0.15, 0.1, 0)), t > 11.3 && t < 12.6 ? 1 : 0, t);
      st.bitMesh.forEach((im, gi) => {
        const items = im.userData.items;
        let n0 = 0; for (let q = 0; q < gi; q++) n0 += bitDefs[q][2];
        items.forEach((it, k) => {
          const b = bits[n0 + k];
          const inn2 = K.smooth(10.8 + gi * 0.12, 11.1 + gi * 0.12, t);
          const TT = tossOf(t, k + gi * 7, 11.2, 13.2);
          const inW = wok.localToWorld(V3(Math.cos(b.a) * b.r, wok.userData.bottom(b.r) + 0.002 + TT.lift * (0.06 + 0.04 * Math.sin(b.ph)), Math.sin(b.a) * b.r));
          // in the boat they lie round the prawn
          const inBoat = V3(BOAT.x + Math.cos(b.a) * b.r * 1.0, 0.006, BOAT.z + Math.sin(b.a) * b.r * 0.6);
          if (F.topWorld) { const y = F.topWorld(inBoat.x, inBoat.z); if (y != null) inBoat.y = y + 0.002; }
          it.p.lerpVectors(inW, inBoat, toBoat); it.p.y += bumpf(toBoat) * 0.06;
          it.t0 = inn2 > 0.01 ? 0 : 1e9;
          if (inn2 < 1 && inn2 > 0.01) it.p.y += (1 - inn2) * 0.12;
        });
        im.userData.update(t);
      });
      X.hands.tool('L', wok, K.kf(t, [[0, 0], [10.8, 0], [11.1, 1], [13.3, 1], [13.6, 0]]));
      const bw = K.kf(t, [[0, 0], [10.5, 0], [10.8, 1], [11.3, 1], [11.5, 0]]);
      if (bw > 0.01) X.hands.pinch('R', wok.localToWorld(V3(0.05, 0.2, 0.0)), Math.PI - 0.3, bw);
      // into the boat off the shovel-less wok: tipped out
      const tip = K.kf(t, [[0, 0], [13.6, 0], [14.0, 1], [14.3, 0]]);
      if (tip > 0) { wok.position.lerp(V3(BOAT.x - 0.15, 0.12, BOAT.z), tip); wok.rotation.z = -tip * 0.9; }
      if (t > 14.3 && Math.random() < dt * 5) X.steam.emit(BOAT.x + (Math.random() - 0.5) * 0.1, 0.05, BOAT.z, { size: 0.03, life: 2.4, drift: 0.02, alpha: 0.18 });
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 油焖大虾: oil-braised prawns */
RECIPES.prawnBraise = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.38, 0, 0.14);
  const board = K.cuttingBoard(0.4); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = prawnRig(FI), box = partBox(FI);
  const W = V3(0.14, 0, -0.1);
  const ring = K.gasRing(0.24); ring.position.set(W.x, 0.004, W.z); root.add(ring);
  const fl = flamesUnder(root, W.x, W.z);
  const wok = longWok(0.18); wok.position.set(W.x, 0.06, W.z); root.add(wok);
  const sauce = K.liquid(0.08, { color: 0xc89040, opacity: 0.4, rough: 0.02, ripple: 0.14, env: 0.7, depth: 0.01, meniscus: 0.002 });
  sauce.userData.noClip = true; wok.add(sauce);
  const bub = new K.Bubbles(wok, 70, { r: 0.07, x: 0, y: 0.01, z: 0, color: 0xd86a30, size: 0.004, opacity: 0.85, rough: 0.05 });
  bub.mesh.userData.noClip = true;
  const sh = shovel(); root.add(sh);
  const SH_REST = V3(-0.08, 0.004, 0.06);
  const lid = K.potLid(0.17); lid.traverse((o) => { if (o.isMesh) o.material = fm('steelPol'); }); root.add(lid);
  const LID_REST = V3(0.6, 0, -0.32);
  const soyJug = K.deepBowl(0.04); soyJug.position.set(-0.1, 0, -0.32); soyJug.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(soyJug);
  const pourS = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0x4a1a08, roughness: 0.05, clearcoat: 1, transmission: 0.2, thickness: 0.003 }), 0.004);
  const PLATE = V3(0.36, 0, 0.32);
  const plate = servingPlate(K, 0.12); plate.position.copy(PLATE); root.add(plate);
  const pool = K.liquid(0.07, { color: 0x8a2a0c, opacity: 0.95, rough: 0.03, env: 0.8, depth: 0.004, meniscus: 0.0015 }); pool.position.set(PLATE.x, 0.0118, PLATE.z); pool.visible = false; pool.userData.noClip = true; root.add(pool);
  const D = 18;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [bub],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 6.4, at: [W.x, 0.1, W.z], az: 8, el: 46, d: 0.44, fov: 30 },
      { t: 9.4, at: [W.x, 0.1, W.z], az: 18, el: 32, d: 0.4, fov: 30 },
      { t: 12.6, at: [W.x, 0.12, W.z], az: 6, el: 40, d: 0.46, fov: 30 },
      { t: 14.6, at: [PLATE.x, 0.03, PLATE.z], az: 2, el: 44, d: 0.42, fov: 30 },
      { t: 16.6, at: [PLATE.x, 0.03, PLATE.z], az: -10, el: 30, d: 0.32, fov: 29 },
      { t: 26.0, at: [PLATE.x, 0.03, PLATE.z], az: 10, el: 26, d: 0.3, fov: 29 }
    ],
    focus(t) { return t < 6.0 ? V3(BOARD.x, bt + 0.015, BOARD.z) : t < 14.0 ? V3(W.x, 0.08, W.z) : V3(PLATE.x, 0.03, PLATE.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      sh.position.copy(SH_REST); lid.position.copy(LID_REST);
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.prep.update(t, X);
      const inn = K.kf(t, [[0, 0], [6.0, 0], [6.6, 1]]);
      const flip = K.kf(t, [[0, 0], [8.2, 0], [8.7, 1]]);
      const toPlate = K.kf(t, [[0, 0], [13.6, 0], [14.4, 1]]);
      // seared red in the oil; the heads pressed so their red fat runs into it; soy, sugar, lid;
      // reduced until it coats them
      const cook = K.kf(t, [[0, 0], [6.6, 0], [8.4, 1]]);
      const glaze = K.kf(t, [[0, 0], [9.2, 0], [13.4, 1]]);
      K.cookFish(F, Math.max(cook, glaze), glaze > 0.2 ? 0xb8401c : 0xe2582a, 0.4 + glaze * 0.5);
      rig.curl(cook);
      // it curls and lies over on its side as it cooks; turned once
      F.pivot.rotation.set(-Math.PI / 2 * cook, flip * Math.PI, 0);
      const inWok = inn > 0 ? restPos(F, W.x, 0.06 + wok.userData.bottom(0) + 0.001, W.z) : V3();
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), inWok, inn); p.y += bumpf(inn) * 0.1 + bumpf(flip) * 0.06;
      if (toPlate > 0) { p.lerp(restPos(F, PLATE.x, 0.0125, PLATE.z), toPlate); p.y += bumpf(toPlate) * 0.08; }
      F.pivot.position.copy(p);
      const redOil = K.smooth(7.2, 8.0, t), soy = K.smooth(9.2, 9.8, t), reduce = K.smooth(12.4, 13.4, t);
      sauce.material.color.setHex(0xc89040).lerp(new THREE.Color(0xd8501c), redOil).lerp(new THREE.Color(0x7a2a0e), soy * 0.7);
      sauce.material.opacity = mix(0.4, 0.9, Math.max(redOil, soy));
      const lvl = wok.userData.bottom(0) + mix(0.003, 0.012, soy) * (1 - reduce * 0.6);
      sauce.position.set(0, lvl, 0); sauce.scale.setScalar(Math.max(0.2, wok.userData.radiusAt(lvl) / 0.08));
      sauce.userData.flow(dt, 1.8);
      bub.group.position.y = lvl + 0.0005; bub.active = t > 6.6 && t < 13.6 ? (t > 9.8 ? 1 : 0.5) : 0; bub.r = wok.userData.radiusAt(lvl) * 0.85;
      fl.userData.tick(t);
      // the shovel presses the head
      const sw = K.kf(t, [[0, 0], [7.0, 0], [7.3, 1], [8.0, 1], [8.3, 0]]);
      { const head = F.fish.group.localToWorld(V3(0, 0.1, 0.25)); K.placeTool(sh, head, 0, V3(0, 0, 0.04), 0.1); const at = sh.position.clone(), rx = sh.rotation.x; sh.position.lerpVectors(SH_REST, at, sw); sh.position.y += bumpf(sw) * 0.05 * (sw < 1 ? 1 : 0) - Math.max(0, Math.sin((t - 7.3) * 9)) * 0.003 * sw; sh.rotation.set(rx * sw, 0, 0, 'YXZ'); }
      X.hands.tool('R', sh, sw);
      // soy poured from the bowl
      const sw2 = K.kf(t, [[0, 0], [8.9, 0], [9.2, 1], [9.8, 1], [10.1, 0]]);
      soyJug.position.lerpVectors(V3(-0.1, 0, -0.32), V3(W.x - 0.1, 0.18, W.z), sw2); soyJug.rotation.z = -K.kf(t, [[9.2, 0], [9.35, 1.2], [9.7, 1.2], [9.85, 0]]);
      soyJug.updateMatrixWorld(true);
      pourS.set(soyJug.localToWorld(V3(0.042, 0.04, 0)), V3(0.1, 0, 0), 0.06 + lvl, t > 9.3 && t < 9.75 ? 0.8 : 0, dt);
      if (sw2 > 0.01) X.hands.pinch('L', soyJug.localToWorld(V3(-0.04, 0.04, 0)), Math.PI + 0.8, sw2);
      // the lid on to braise, steam from under it
      const lw = K.kf(t, [[0, 0], [10.2, 0], [10.8, 1], [12.2, 1], [12.8, 0]]);
      const onP = V3(W.x, 0.06 + wok.userData.rimY * 0.85, W.z);
      lid.position.lerpVectors(LID_REST, onP, lw); const moving = lw > 0.001 && lw < 0.999; lid.position.y += moving ? bumpf(lw) * 0.12 : 0;
      X.hands.tool('L', lid, moving ? 1 : 0);
      if (lw > 0.9 && Math.random() < dt * 20) X.steam.emit(W.x + 0.15, 0.06 + wok.userData.rimY, W.z + (Math.random() - 0.5) * 0.1, { size: 0.05, life: 2.6, drift: 0.04, alpha: 0.32, rise: 1.2 });
      if (t > 6.6 && t < 10 && Math.random() < dt * 12) X.steam.emit(W.x + (Math.random() - 0.5) * 0.15, 0.1, W.z, { size: 0.04, life: 2, drift: 0.04, alpha: 0.24, tint: 0xd8d0c8 });
      // onto the plate, the sauce spooned round it, scallion over
      pool.visible = t > 14.4; { const k = Math.max(0.001, K.smooth(14.4, 15.2, t)); pool.scale.setScalar(k); } pool.userData.flow(dt, 0.3);
      if (!st.top && t > 15.0) st.top = scatter(root, 'ring', 'scallion', 22, () => { const x = PLATE.x + (Math.random() - 0.5) * 0.12, z = PLATE.z + (Math.random() - 0.5) * 0.05; let y = F.topWorld(x, z); return { p: V3(x, (y != null ? y : 0.013) + 0.002, z), t0: 15.1 + Math.random() * 0.4 }; }, { fall: 0.08 });
      if (st.top) st.top.userData.update(t);
      if (t > 14.4 && Math.random() < dt * 5) X.steam.emit(PLATE.x + (Math.random() - 0.5) * 0.1, 0.05, PLATE.z, { size: 0.03, life: 2.4, drift: 0.02, alpha: 0.18 });
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 爆炒鱿鱼花 */

/* The squid's body opened out: a sheet whose every vertex knows where it was on the tube and
   where it lies flat, so it unrolls (k 0 → 1) instead of swapping. Inside face (pale flesh) up
   once flat; the spotted skin underneath. In world size; x along the body. */
function squidSheet(len, rad, NU = 24, NV = 24) {
  const rOf = (u) => rad * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + u * 0.98)), 0.5) * (1 - 0.25 * ss(0.7, 1, u)) + 0.002;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((NU + 1) * (NV + 1) * 3), uv = [], idx = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) uv.push(i / NU, j / NV);
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.userData.set = (k) => {
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = j / NV, r = rOf(u), x = (u - 0.5) * len;
      const th = (v - 0.5) * TAU;              // the seam (v = 0, 1) at the top: the knife's line
      const tube = [x, r - r * Math.cos(th), r * Math.sin(th)];
      const flat = [x, 0.0012, (v - 0.5) * TAU * r];
      const q = (i * (NV + 1) + j) * 3;
      for (let c = 0; c < 3; c++) pos[q + c] = mix(tube[c], flat[c], k);
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  geo.userData.set(0);
  geo.userData.rOf = rOf;
  return geo;
}
/* one piece of the opened body: a rectangle of it (u0..u1 along, v0..v1 across) that rolls up
   about its long axis, the scored face outward, as it hits the heat */
function squidPiece(len, rad, rOf, u0, u1, v0, v1, mats) {
  const NU = 8, NV = 10;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((NU + 1) * (NV + 1) * 3), uv = [], idx = [], base = [];
  let cx = 0, cz = 0;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const u = mix(u0, u1, i / NU), v = mix(v0, v1, j / NV), r = rOf(u);
    base.push([(u - 0.5) * len, (v - 0.5) * TAU * r]); uv.push(u, v);
  }
  for (const [x, z] of base) { cx += x; cz += z; } cx /= base.length; cz /= base.length;
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  let wid = 0; for (const [, z] of base) wid = Math.max(wid, Math.abs(z - cz));
  geo.userData.curl = (k) => {
    // a flat piece is a roll of huge radius; cooked it closes to a full turn (the curvature,
    // not the radius, grows evenly, or it stays flat until the very end)
    const R = 1 / Math.max(1e-3, ss(0, 1, k) * (Math.PI * 0.95) / wid);
    /* rolled the other way, so the scored inside of the mantle is what faces out: that is the
       flower a cook sees, the crosshatch opened into ridges round the curl */
    base.forEach(([x, z], q) => {
      const a = (z - cz) / R;
      pos[q * 3] = x - cx; pos[q * 3 + 1] = -(R - R * Math.cos(a)) - 0.0012; pos[q * 3 + 2] = R * Math.sin(a);
    });
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  geo.userData.curl(0);
  const g = new THREE.Group(); g.name = 'piece';
  for (const m of mats) { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; g.add(o); }
  g.userData.curl = geo.userData.curl; g.userData.c = [cx, cz];
  return g;
}

RECIPES.squidWok = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.42, 0, 0.14);
  const board = K.cuttingBoard(0.5); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const box = partBox(FI);
  const S = FI.len;
  // the mantle as a second copy of the catch, cut from the head and arms (which stay the catch)
  const Mm = K.makeFish(FI.c, { lookOverride: 'squid' }); root.add(Mm.pivot);
  // the mantle's real size: the model's tube is 0.62 long and 0.075 across in its own units
  const len = 0.62 * S, rad = 0.075 * S;
  /* the inside of the mantle: pearly flesh, fine muscle striation, a few darker vessels —
     not a speckle, which at this scale reads as a rash */
  const fleshT = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#f7f0ea'; x.fillRect(0, 0, 256, 128);
    // the muscle runs in long, fine bundles across the mantle
    for (let i = 0; i < 220; i++) {
      const y = Math.random() * 128, w = 20 + Math.random() * 90;
      x.strokeStyle = `rgba(${226 + Math.random() * 20},${205 + Math.random() * 24},${196 + Math.random() * 22},${0.12 + Math.random() * 0.18})`;
      x.lineWidth = 0.6 + Math.random() * 1.6;
      x.beginPath(); x.moveTo(Math.random() * 256, y); x.quadraticCurveTo(Math.random() * 256, y + (Math.random() - 0.5) * 3, Math.random() * 256 + w, y + (Math.random() - 0.5) * 4); x.stroke();
    }
    // a few vessels, thin and rare
    for (let i = 0; i < 12; i++) {
      x.strokeStyle = `rgba(214,150,150,${0.1 + Math.random() * 0.12})`; x.lineWidth = 0.8;
      const y0 = Math.random() * 128;
      x.beginPath(); x.moveTo(0, y0); x.bezierCurveTo(80, y0 + (Math.random() - 0.5) * 20, 170, y0 + (Math.random() - 0.5) * 24, 256, y0 + (Math.random() - 0.5) * 16); x.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const SU = { score: { value: 0 }, open: { value: 0 } };
  void 0;
  const inner = new THREE.MeshPhysicalMaterial({ map: fleshT, color: 0xffffff, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12, transmission: 0.1, thickness: 0.004, side: THREE.FrontSide });
  // the sheet's uv is the whole body: its real size in millimetres
  scoreShader(inner, SU, len * 1000, rad * TAU * 1000, `cook-squid-inner-${Math.round(len * 1000)}`);
  /* The crosshatch is real relief: the sheet and every piece carry raised ridges along both
     diagonals at a 5 mm pitch, cut as the knife goes and opening to their full height in the
     heat. A painted grid at this scale aliased into cloth; a ridge catches the light. */
  squidHatch(inner, SU, len, rad, len * 1000, rad * TAU * 1000);
  /* the spotted skin of the mantle's outside, seen through the inside face's thin flesh. On
     the open sheet it is what makes the flesh read as flesh; on a curled flower with the
     scored face out it is only a speckle showing through, so it fades as the pieces curl */
  const outer = squidRig(Mm).mantle.material.clone(); outer.side = THREE.BackSide; outer.transparent = true;
  const sheetGeo = squidSheet(len, rad);
  const sheet = new THREE.Group(); sheet.add(new THREE.Mesh(sheetGeo, inner), new THREE.Mesh(sheetGeo, outer)); sheet.children.forEach((o) => { o.castShadow = true; o.receiveShadow = true; }); sheet.visible = false; root.add(sheet);
  const SHEET = V3(BOARD.x + 0.02, bt, BOARD.z + 0.04);
  const pieces = [];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) { const pc = squidPiece(len, rad, sheetGeo.userData.rOf, 0.04 + a * 0.23, 0.04 + (a + 1) * 0.23, b * 0.5, (b + 1) * 0.5, [inner, outer]); pc.visible = false; root.add(pc); pieces.push(pc); }
  const knife = K.chefKnife(); knife.userData.cut = 0.012; root.add(knife);
  const KN_REST = V3(BOARD.x - 0.14, 0.0088, BOARD.z + 0.3);
  // the blanching pot, the wok, the peppers, the plate
  const POT = V3(0.06, 0, -0.26);
  const ring1 = K.gasRing(0.22); ring1.position.set(POT.x, 0.004, POT.z); root.add(ring1);
  const pot = saucepan(0.1, 0.09); pot.position.set(POT.x, 0.06, POT.z); root.add(pot);
  const pwl = 0.06 + 0.068;
  const water = K.liquid(0.096, { color: 0xeef2f0, opacity: 0.4, rough: 0.02, ripple: 0.22, env: 0.8, depth: 0.03 }); water.position.set(POT.x, pwl, POT.z); water.userData.noClip = true; root.add(water);
  const boil = new K.Bubbles(root, 90, { r: 0.085, x: POT.x, y: pwl, z: POT.z, color: 0xffffff, size: 0.005, opacity: 0.7, rough: 0.02 }); boil.mesh.userData.noClip = true;
  const W = V3(0.4, 0, -0.06);
  const ring2 = K.gasRing(0.24); ring2.position.set(W.x, 0.004, W.z); root.add(ring2);
  const fl = flamesUnder(root, W.x, W.z);
  const wok = longWok(0.19); wok.position.set(W.x, 0.06, W.z); root.add(wok);
  const fire = wokFire(root);
  const sp = K.spider(0.07, 0.06, 0.022); root.add(sp);
  const SP_REST = V3(-0.12, 0.004, -0.14);
  // green and red pepper cut into diamonds: a curved slice of the pod's wall, glossy skin out
  /* Green and red pepper cut into diamonds — a real slice of the pod's wall, three
     millimetres thick with the skin on the outer face and the pale pith inside, bent the way
     a hollow pod's wall is bent. Two materials on one shape: the skin glossy and vivid, the
     cut faces matte and pale. */
  const pepSkin = [new THREE.MeshPhysicalMaterial({ color: 0x2f6a18, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.35, sheenColor: new THREE.Color(0x9ad060) }),
    new THREE.MeshPhysicalMaterial({ color: 0x9c180c, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.35, sheenColor: new THREE.Color(0xff6040) })];
  const pepPith = [new THREE.MeshPhysicalMaterial({ color: 0xa8c070, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3, sheen: 0.2 }),
    new THREE.MeshPhysicalMaterial({ color: 0xe08060, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3, sheen: 0.2 })];
  const peppers = [];
  const pepGeo = (() => {
    // a diamond with the pod's curvature: the wall bends across the slice, and the slice is
    // thick enough to see its cut edge
    const d = 0.0095, th = 0.0032;
    const s2 = new THREE.Shape(); s2.moveTo(0, -d * 1.15); s2.lineTo(d * 1.5, 0); s2.lineTo(0, d * 1.15); s2.lineTo(-d * 1.5, 0); s2.lineTo(0, -d * 1.15);
    const g = new THREE.ExtrudeGeometry(s2, { depth: th, bevelEnabled: true, bevelThickness: 0.0007, bevelSize: 0.0009, bevelSegments: 2, curveSegments: 4 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) + x * x * 22); }
    g.computeVertexNormals();
    // the two end caps are the cut faces; the side wall is the skin
    const groups = g.groups;
    if (groups.length >= 2) { g.clearGroups(); g.addGroup(0, groups[0].count, 0); for (let k = 1; k < groups.length; k++) g.addGroup(groups[k].start, groups[k].count, 1); }
    return g;
  })();
  for (let i = 0; i < 18; i++) {
    const red = i % 2;
    const m = new THREE.Mesh(pepGeo, [pepSkin[red], pepPith[red]]);
    const g2 = new THREE.Group(); g2.add(m);
    m.rotation.x = -Math.PI / 2; m.castShadow = true; m.receiveShadow = true;
    g2.userData.a = Math.random() * TAU; g2.userData.r = Math.sqrt(Math.random()) * 0.09;
    g2.userData.home = V3(-0.2 + Math.random() * 0.06, 0.004, -0.36 + Math.random() * 0.06);
    root.add(g2); peppers.push(g2);
  }
  const pepPlate = K.plate(0.06); pepPlate.position.set(-0.17, 0, -0.33); pepPlate.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(pepPlate);
  /* The plate a stir-fry goes on is smaller than the fish platters: the squid is heaped in
     the middle, not scattered across a wide dish, so the food fills the plate and the glaze
     shows only at the rim. */
  const PLATE = V3(0.14, 0, 0.33);
  const plate = heapedPlate(K, 0.105); plate.position.copy(PLATE); root.add(plate);
  const plateTop = plate.userData.floor;
  /* the glossy sauce the flowers come out of the wok in: a pool under them and a sheen on top */
  const saucePool = K.liquid(0.066, { color: 0x8a4a18, opacity: 0.92, rough: 0.012, ripple: 0.04, env: 1.0, depth: 0.004, meniscus: 0.0016 });
  saucePool.position.set(PLATE.x, plateTop + 0.0006, PLATE.z); saucePool.visible = false; root.add(saucePool);
  const sauceBeads = new THREE.Group(); sauceBeads.visible = false; root.add(sauceBeads);
  {
    const bm = new THREE.MeshPhysicalMaterial({ color: 0xd8902c, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.8, alphaMap: K.softEdgeTex(), depthWrite: false });
    for (let i = 0; i < 46; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.085; const b = new THREE.Mesh(new THREE.CircleGeometry(0.0012 + Math.random() * 0.003, 14), bm); b.rotation.x = -Math.PI / 2; b.userData.o = [Math.cos(a) * r, Math.sin(a) * r]; sauceBeads.add(b); }
  }
  const D = 21;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [boil], parts: [Mm],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      { t: 1.4, at: [BOARD.x, 0.03, BOARD.z], az: -6, el: 50, d: 0.38, fov: 30 },
      { t: 3.6, at: [BOARD.x, 0.02, BOARD.z + 0.04], az: 4, el: 58, d: 0.34, fov: 30 },
      { t: 6.4, at: [BOARD.x + 0.02, 0.02, BOARD.z + 0.04], az: -10, el: 54, d: 0.32, fov: 29 },
      { t: 7.6, at: [POT.x, 0.12, POT.z], az: 6, el: 50, d: 0.4, fov: 30 },
      { t: 9.6, at: [POT.x, 0.12, POT.z], az: 14, el: 56, d: 0.32, fov: 29 },
      { t: 11.4, at: [W.x, 0.1, W.z], az: 6, el: 36, d: 0.52, fov: 31 },
      { t: 14.6, at: [W.x, 0.12, W.z], az: 20, el: 24, d: 0.5, fov: 30 },
      { t: 16.4, at: [PLATE.x, 0.04, PLATE.z], az: 2, el: 44, d: 0.42, fov: 30 },
      { t: 18.6, at: [PLATE.x, 0.03, PLATE.z], az: -10, el: 30, d: 0.34, fov: 29 },
      { t: 28.0, at: [PLATE.x, 0.03, PLATE.z], az: 10, el: 26, d: 0.32, fov: 29 }
    ],
    focus(t) { return t < 7.0 ? V3(BOARD.x, bt + 0.015, BOARD.z) : t < 10.6 ? V3(POT.x, pwl, POT.z) : t < 15.8 ? V3(W.x, 0.1, W.z) : V3(PLATE.x, 0.03, PLATE.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      Mm.pivot.position.copy(F.pivot.position);
      // the head and arms (the catch) and the body (the copy) are one squid until the cut
      const gx = F.fish.group.position.x, cut = 0.1;
      cutParts(Mm, [{ n: V3(-1, 0, 0), d: -cut * F.len + gx }]);
      Mm.pivot.visible = false;
      st.cutX = -cut * F.len + gx;
      knife.position.copy(KN_REST); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0));
      sp.position.copy(SP_REST);
      peppers.forEach((p2) => p2.position.copy(p2.userData.home));
    },
    anim(t, dt, X) {
      const F = X.F;
      // ---- head and arms off where they meet the body
      if (t >= 2.2 && !st.cut) { st.cut = true; cutParts(F, [{ n: V3(1, 0, 0), d: -st.cutX }]); Mm.pivot.visible = true; }
      /* The head and the tentacles are off the body at the neck; a cook sets them aside at the
         top of the board, out of the way of the knife and of the plate, and the arms are served
         curled beside the flowers — never left lying across the lens for the rest of the dish. */
      const aside = K.kf(t, [[0, 0], [2.4, 0], [2.9, 1]]);
      // ---- the body slit along its length and opened flat; scored; cut into eight
      const open = K.kf(t, [[0, 0], [3.0, 0], [3.8, 1]]);
      const scoreK = K.kf(t, [[0, 0], [4.0, 0], [6.0, 1]]);
      const cutP = t > 6.2;
      Mm.pivot.visible = st.cut && t < 3.0;
      sheet.visible = t >= 3.0 && !cutP;
      if (sheet.visible) { sheetGeo.userData.set(open); sheet.position.copy(SHEET); }
      SU.score.value = scoreK;
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z)).add(V3(0.1 * aside, 0, -0.19 * aside));
      // ---- blanched: the pieces drop into the boil and roll up into flowers
      const into = K.kf(t, [[0, 0], [7.6, 0], [8.2, 1]]);
      const curlK = K.kf(t, [[0, 0], [8.2, 0], [9.2, 1]]);
      const outK = K.kf(t, [[0, 0], [10.0, 0], [10.6, 1]]);
      const toWok = K.kf(t, [[0, 0], [10.6, 0], [11.2, 1]]);
      const toPlate = K.kf(t, [[0, 0], [15.6, 0], [16.4, 1]]);
      SU.open.value = curlK;
      const jerk = wokJerk(t, 12.6, 15.0);
      wok.position.set(W.x + jerk.dx, 0.06, W.z); wok.rotation.set(0, 0, -jerk.tilt * 0.4); wok.updateMatrixWorld(true);
      pieces.forEach((pc, k) => {
        pc.visible = cutP;
        if (!cutP) return;
        pc.userData.curl(curlK);
        const [cx, cz] = pc.userData.c;
        const sep = K.smooth(6.2, 6.6, t);
        const onBoard = SHEET.clone().add(V3(cx * (1 + sep * 0.12), 0, cz * (1 + sep * 0.25)));
        const a = k * 2.4, r = 0.04 + (k % 3) * 0.018;
        const inPot = V3(POT.x + Math.cos(a) * r, pwl - 0.006 + Math.sin(t * 3 + k) * 0.002, POT.z + Math.sin(a) * r);
        const T = tossOf(t, k, 12.6, 15.0);
        const rr = 0.03 + (k % 4) * 0.02;
        const inWok = wok.localToWorld(V3(Math.cos(a) * rr, wok.userData.bottom(rr) + 0.004 + T.lift * (0.08 + 0.03 * (k % 3)), Math.sin(a) * rr));
        /* the flowers go down in a heap, not a ring: inner ones stand up on the sauce, the
           outer ones lie curled on their sides against the rim of the pile */
        const heap = Math.sqrt((k + 0.5) / 6);
        const onPlate = V3(PLATE.x + Math.cos(a) * 0.05 * heap, plateTop + 0.006 + (1 - heap) * 0.024, PLATE.z + Math.sin(a) * 0.046 * heap);
        const p = V3().lerpVectors(onBoard, inPot, into); p.y += bumpf(into) * 0.08;
        p.lerp(V3(POT.x, pwl + 0.06, POT.z), outK).lerp(inWok, toWok); p.y += bumpf(toWok) * 0.06;
        p.lerp(onPlate, toPlate); p.y += bumpf(toPlate) * 0.06;
        pc.position.copy(p);
        /* in the wok they tumble; on the plate a flower stands on its cut edge, its curl up */
        pc.rotation.set(T.spin * 2.2 + (into > 0 ? k : 0), a * into, (into > 0 ? 0.5 : 0) * Math.sin(k));
      });
      /* cooked: opaque white with the scored face held out to the light, then a soy glaze
         from the wok — glossy, deep amber, the crosshatch shading in its grooves */
      inner.color.setHex(0xffffff).lerp(new THREE.Color(0xfbf3e8), K.smooth(13, 15, t)).lerp(new THREE.Color(0xdca870), K.smooth(14.6, 16.2, t) * 0.6);
      inner.transmission = 0.1 * (1 - curlK); inner.roughness = mix(0.32, 0.12, K.smooth(13, 16, t));
      inner.clearcoat = mix(0.8, 1.0, K.smooth(14.4, 16, t)); inner.clearcoatRoughness = mix(0.12, 0.04, K.smooth(14.4, 16, t));
      inner.envMapIntensity = mix(0.8, 1.2, K.smooth(14.4, 16, t));
      outer.opacity = 0.35 * (1 - K.smooth(8.2, 9.4, t));
      water.userData.flow(dt, 2.6); boil.active = 1;
      // the arms go in the wok too; they blanch with the rest
      const armIn = K.kf(t, [[0, 0], [7.8, 0], [8.4, 1]]), armOut = K.kf(t, [[0, 0], [10.0, 0], [11.2, 1]]), armPlate = toPlate;
      const T0 = tossOf(t, 3, 12.6, 15.0);
      let ap = V3().lerpVectors(F.pivot.position, restAt(box, POT.x, pwl - (box.max.y - box.min.y) * 0.5, POT.z), armIn);
      ap.y += bumpf(armIn) * 0.08;
      ap.lerp(V3().copy(wok.localToWorld(V3(-0.04, wok.userData.bottom(0.04) + T0.lift * 0.08, 0.02))).sub(box.getCenter(V3()).setY(box.min.y)), armOut);
      if (!st.armBox && st.cut) st.armBox = partBox(F);
      /* finally the head and arms go back to the board where the cook set them aside, out of
         the hero frame of the plate */
      ap.lerp(restAt(st.armBox || box, BOARD.x + 0.1, bt, BOARD.z - 0.06), armPlate); ap.y += bumpf(armPlate) * 0.06;
      F.pivot.rotation.set(0, T0.spin * 0.8 + armPlate * 2.2, 0);
      if (armIn > 0) F.pivot.position.copy(ap);
      // the arms go opaque and warm, not chalk white, and curl in as they cook
      K.cookFish(F, K.kf(t, [[0, 0], [8.4, 0], [9.4, 1]]), 0xe6d2bc, 0.35 + K.smooth(13, 15, t) * 0.45);
      // peppers into the wok, tossed, plated
      peppers.forEach((p2, k) => {
        const e = K.smooth(11.6 + (k % 4) * 0.05, 12.0 + (k % 4) * 0.05, t);
        const T = tossOf(t, k + 9, 12.6, 15.0);
        const inW = wok.localToWorld(V3(Math.cos(p2.userData.a) * p2.userData.r, wok.userData.bottom(p2.userData.r) + 0.003 + T.lift * 0.09, Math.sin(p2.userData.a) * p2.userData.r));
        /* the peppers are tossed through at the end and land on top of the heap of flowers,
           not under them: they sit on the pile, leaning where they fell */
        // on the heap's slope: highest in the middle, lower toward its foot
        const rr = p2.userData.r / 0.09;
        const onP = V3(PLATE.x + Math.cos(p2.userData.a) * p2.userData.r * 0.62, plateTop + 0.016 + 0.028 * (1 - rr * rr) + (k % 3) * 0.002, PLATE.z + Math.sin(p2.userData.a) * p2.userData.r * 0.55);
        const p = V3().lerpVectors(p2.userData.home, inW, e); p.y += bumpf(e) * 0.08;
        p.lerp(onP, toPlate); p.y += bumpf(toPlate) * 0.06;
        p2.position.copy(p);
        // lying on the pile, tipped only as far as the slope under them
        p2.rotation.set(mix(T.spin * 2, 0.08 + (k % 3) * 0.12, toPlate), p2.userData.a, mix(0, (k % 2 ? 1 : -1) * 0.18, toPlate));
      });
      fire.userData.set(wok.localToWorld(V3(0.16, 0.12, 0)), t > 12.8 && t < 14.4 ? 1 : 0, t);
      fl.userData.tick(t);
      if (t > 11.2 && t < 15.6 && Math.random() < dt * 20) X.steam.emit(W.x + (Math.random() - 0.5) * 0.2, 0.12, W.z + (Math.random() - 0.5) * 0.12, { size: 0.05, life: 2.2, drift: 0.05, alpha: 0.3, rise: 1.4, tint: 0xccc6bc });
      if (Math.random() < dt * 12) X.steam.emit(POT.x + (Math.random() - 0.5) * 0.15, pwl + 0.03, POT.z + (Math.random() - 0.5) * 0.15, { size: 0.05, life: 2.4, drift: 0.04, alpha: 0.28, rise: 1.3 });
      // the sauce that comes with them: it pools on the plate under the heap and beads on the glaze
      saucePool.visible = t > 15.5;
      saucePool.scale.setScalar(Math.max(0.001, K.smooth(15.5, 16.3, t)));
      saucePool.userData.flow(dt, 0.5);
      sauceBeads.visible = t > 16.0;
      sauceBeads.children.forEach((b) => b.position.set(PLATE.x + b.userData.o[0], plateTop + 0.0015, PLATE.z + b.userData.o[1]));
      // tipped out onto the plate
      const tip = K.kf(t, [[0, 0], [15.4, 0], [15.9, 1], [16.4, 0]]);
      if (tip > 0) { wok.position.lerp(V3(PLATE.x - 0.18, 0.14, PLATE.z), tip); wok.rotation.z = -tip * 0.9; }
      /* ---------------- the hands ---------------- */
      // the knife: across at the neck; along the body to open it; the crosshatch, two ways
      const kw = K.kf(t, [[0, 0], [1.6, 0], [1.9, 1], [6.3, 1], [6.6, 0]]);
      let kp, kq;
      /* the head comes off in one cut straight through the neck: the blade is meant to pass
         through the whole thickness of the squid there (the meter is told so), then only
         scores the opened body, a few millimetres deep */
      knife.userData.cut = t < 2.6 ? 0.06 : 0.012;
      if (t < 2.6) { const d2 = K.kf(t, [[1.9, 0], [2.2, 1], [2.5, 0]]); kq = K.qOf(0, Math.PI / 2, 0); kp = F.pivot.localToWorld(V3(st.cutX, 0, 0)); kp.y = bt + 0.03 * (1 - d2) + 0.0008 * d2; kp.z += 0.1; }
      else if (t < 3.8) { const u = K.smooth(2.7, 3.6, t); kq = K.qOf(0, 0, 0); kp = V3(SHEET.x + mix(-len / 2, len / 2, u), bt + 0.004 + rad * 2 * (1 - open), SHEET.z + 0.0); kp.sub(V3(0.1, 0, 0)); }
      else if (t < 6.1) {
        /* the crosshatch is cut with the front of the blade, the handle raised, the knife
           rocked down through each stroke: so the hand rides high over the board and the cut
           stops at the skin, not in the wood */
        const n = 16, u = cl((t - 4.0) / 2.0), i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i;
        const dir = i < n / 2 ? 0.7 : -0.7;
        kq = K.qOf(0, Math.PI / 2 + dir, -0.26);
        const cx = SHEET.x + mix(-len / 2, len / 2, ((i % (n / 2)) + 0.5) / (n / 2));
        kp = V3(cx, bt + 0.0016 + (1 - Math.sin(Math.PI * f)) * 0.012, SHEET.z).sub(V3(0.16, 0.012, 0).applyQuaternion(kq));
      }
      else { kq = K.qOf(0, Math.PI / 2, 0); kp = V3(SHEET.x, bt + 0.02, SHEET.z + 0.1); }
      knife.position.lerpVectors(KN_REST, kp, kw); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0)).slerp(kq, kw);
      X.hands.tool('R', knife, kw);
      if (t > 3.8 && t < 6.2) X.hands.flat('L', (x, z) => (Math.abs(x - SHEET.x) < len / 2 && Math.abs(z - SHEET.z) < rad * 3.2 ? bt + 0.003 : bt), SHEET.x - len * 0.35, SHEET.z, Math.PI - 0.3, K.kf(t, [[3.8, 0], [4.1, 1], [5.9, 1], [6.2, 0]]));
      const sw = K.kf(t, [[0, 0], [9.8, 0], [10.1, 1], [11.0, 1], [11.3, 0]]);
      { const under = V3(POT.x, pwl - 0.004, POT.z).lerp(wok.localToWorld(V3(0, 0.05, 0)), K.smooth(10.6, 11.0, t)); K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0)); const at = sp.position.clone(); sp.position.lerpVectors(SP_REST, at, sw); sp.position.y += bumpf(sw) * 0.05 * (sw < 1 ? 1 : 0); }
      X.hands.tool('R', sp, sw);
      X.hands.tool('L', wok, K.kf(t, [[0, 0], [12.2, 0], [12.5, 1], [16.4, 1], [16.7, 0]]));
      /* the pieces are dropped into the boil from the fingers: the hand lets go above the
         water and comes away, it never follows them in */
      const pw = K.kf(t, [[0, 0], [7.3, 0], [7.55, 1], [7.8, 1], [8.0, 0]]);
      if (pw > 0.01) {
        const pp2 = pieces[0].position.clone().add(V3(0, 0.012, 0));
        pp2.y = Math.max(pp2.y, pwl + 0.05);
        X.hands.pinch('R', pp2, Math.PI - 0.4, pw, V3(-0.35, 0.1, 0.93).normalize());
      }
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 黄油香煎虾仁: peeled, seared prawn */
/* The feelers snipped; the shell of the body broken off ring by ring (the head and the tail fan
   left on), the vein drawn out; seared in foaming butter with garlic and thyme, basted, laid on
   slate. */
RECIPES.prawnSear = (L, FI, K, kitchen) => {
  const root = room(K, kitchen);
  const BOARD = V3(-0.38, 0, 0.14);
  const board = K.cuttingBoard(0.4); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const rig = prawnRig(FI), box = partBox(FI);
  // the meat under the shell: grey and glassy raw, white with coral stripes cooked
  // the meat under the shell: the prawn's own map, paler and glassier, so the muscle's banding
  // still shows instead of a plastic tube
  const shellMat0 = FI.mats.find((m) => m.map) || FI.mats[0];
  const meatM = shellMat0.clone();
  meatM.userData = { ...shellMat0.userData, shared: false, base: { ...(shellMat0.userData.base || {}) } };
  meatM.color = new THREE.Color(0xf0e6de); meatM.roughness = 0.3; meatM.clearcoat = 0.85; meatM.clearcoatRoughness = 0.1;
  meatM.transmission = 0.12; meatM.thickness = 0.006; meatM.sheen = 0.5; meatM.sheenColor = new THREE.Color(0xffe0d4);
  const shellBits = [];
  const seg5 = Array.from({ length: 5 }, (_, i) => rig.segs[i]);
  const segMeshes = seg5.map((s) => (s ? s.children.filter((o) => o.isMesh && !o.userData.keep) : []));
  const pleo = seg5.map((s) => (s ? s.children.filter((o) => o.isMesh && o.userData.keep) : []));
  // the shell rings that come off: a half-ring each, curved like the tergite they were
  for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.016, 12, 1, true, 0, Math.PI), FI.mats.find((m) => m.map) || FI.mats[0]); r.rotation.z = Math.PI / 2; r.visible = false; r.castShadow = true; r.userData.noClip = true; const g = new THREE.Group(); g.add(r); root.add(g); shellBits.push(g); }
  const PAN = V3(0.16, 0.008, -0.1);
  { const hb = K.hob(0.5); hb.position.set(PAN.x, 0, PAN.z); root.add(hb); }
  const pan = K.fryingPan(0.12); pan.position.copy(PAN); pan.rotation.y = Math.PI; root.add(pan);
  const butter = K.liquid(0.1, { color: 0xd8a848, opacity: 0.6, rough: 0.02, soft: true, ripple: 0.12, env: 0.7 }); butter.position.set(PAN.x, PAN.y + 0.0105, PAN.z); butter.userData.noClip = true; root.add(butter);
  const foam = new K.Bubbles(root, 80, { r: 0.09, x: PAN.x, y: PAN.y + 0.011, z: PAN.z, color: 0xf6dc94, size: 0.0035, opacity: 0.85 }); foam.mesh.userData.noClip = true;
  const thyme = K.herbSprig(0.06); root.add(thyme);
  const baster = K.spoon(0.18); root.add(baster);
  const BS_REST = V3(0.46, 0.012, 0.06);
  const SL = V3(0.26, 0, 0.32);
  const slate = K.slateTile(0.26, 0.18); slate.position.set(SL.x, 0, SL.z); root.add(slate);
  const greens = K.microGreens(5); greens.visible = false; root.add(greens);
  const D = 18;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [foam],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 7.2, at: [BOARD.x + 0.02, 0.03, BOARD.z], az: -24, el: 52, d: 0.42, fov: 29 },
      { t: 9.4, at: [PAN.x, 0.04, PAN.z], az: 8, el: 40, d: 0.36, fov: 30 },
      { t: 12.6, at: [PAN.x, 0.04, PAN.z], az: 22, el: 24, d: 0.3, fov: 29 },
      { t: 14.4, at: [SL.x, 0.03, SL.z], az: 2, el: 44, d: 0.34, fov: 30 },
      { t: 16.4, at: [SL.x, 0.025, SL.z], az: -10, el: 26, d: 0.26, fov: 29 },
      { t: 26.0, at: [SL.x, 0.025, SL.z], az: 10, el: 22, d: 0.25, fov: 29 }
    ],
    focus(t) { return t < 8.6 ? V3(BOARD.x, bt + 0.015, BOARD.z) : t < 13.6 ? V3(PAN.x, PAN.y + 0.02, PAN.z) : V3(SL.x, 0.03, SL.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      baster.position.copy(BS_REST); thyme.position.set(0.44, 0.004, -0.32);
      // feelers and vein from the shared prep, but the vein after the peel
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
    },
    anim(t, dt, X) {
      const F = X.F;
      // snip only until 3.0; the peel 3.0-5.6; the vein after (the prep's devein, shifted)
      if (t < 3.0) st.prep.update(t, X); else if (t > 5.7) st.prep.update(t - 2.7, X);
      // ---- the peel: ring by ring from the head end, each shell piece flicked to the board
      for (let i = 0; i < 5; i++) {
        const t0 = 3.1 + i * 0.5;
        const off = t > t0 + 0.25;
        for (const m of segMeshes[i]) { if (off && m.material !== meatM) { m.userData.shell = m.material; m.material = meatM; m.scale.setScalar(0.93); } }
        for (const m of pleo[i]) m.visible = !off;
        const bit = shellBits[i];
        bit.children[0].visible = t > t0 + 0.2;
        const from = (rig.segs[i] || F.pivot).localToWorld(V3(0, 0.07, -0.04));
        const to = V3(BOARD.x + 0.12 + i * 0.012, bt + 0.006, BOARD.z - 0.08 + i * 0.01);
        const e = K.smooth(t0 + 0.2, t0 + 0.5, t);
        bit.position.lerpVectors(from, to, e); bit.position.y += bumpf(e) * 0.05;
        bit.rotation.set(e * 2, i, 0);
      }
      const pw = K.kf(t, [[0, 0], [2.9, 0], [3.1, 1], [5.6, 1], [5.8, 0]]);
      if (pw > 0.01) { const i = cl(Math.floor((t - 3.1) / 0.5), 0, 4); if (rig.segs[i]) X.hands.pinch('R', rig.segs[i].localToWorld(V3(0.0, 0.08, -0.04)), Math.PI - 0.5, pw); }
      // ---- seared: in the pan by the tail, turned once, basted, out to the slate
      const inn = K.kf(t, [[0, 0], [8.8, 0], [9.4, 1]]);
      const flip = K.kf(t, [[0, 0], [11.0, 0], [11.4, 1]]);
      const out = K.kf(t, [[0, 0], [13.4, 0], [14.2, 1]]);
      const cook = K.kf(t, [[0, 0], [9.4, 0], [12.0, 1]]);
      rig.curl(cook * 0.8);
      F.pivot.rotation.set(-Math.PI / 2 * Math.min(1, cook * 1.4), flip * Math.PI, 0);
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), inn > 0 ? restPos(F, PAN.x, PAN.y + 0.011, PAN.z) : V3(), inn); p.y += bumpf(inn) * 0.08 + bumpf(flip) * 0.04;
      if (out > 0) { p.lerp(restPos(F, SL.x, 0.0125, SL.z), out); p.y += bumpf(out) * 0.08; }
      F.pivot.position.copy(p);
      K.cookFish(F, cook, 0xf06a32, 0.4 + cook * 0.4);
      meatM.color.setHex(0xd8d2cc).lerp(new THREE.Color(0xfbeee4), cook); meatM.transmission = 0.15 * (1 - cook); meatM.sheenColor.setHex(0xffe8e0).lerp(new THREE.Color(0xff8a50), cook);
      butter.userData.flow(dt, t > 9.4 && t < 13.4 ? 2.4 : 0.6);
      foam.active = t < 9.0 ? 0.1 : t < 13.4 ? 1 : 0.1;
      thyme.position.lerpVectors(V3(0.44, 0.004, -0.32), V3(PAN.x + 0.05, PAN.y + 0.012, PAN.z - 0.05), K.smooth(9.6, 10.0, t));
      const bw = K.kf(t, [[0, 0], [11.6, 0], [11.9, 1], [13.0, 1], [13.3, 0]]);
      { const c2 = ((t - 11.9) % 0.45) / 0.45; const pnt = V3(PAN.x + 0.03 * Math.cos(c2 * TAU), PAN.y + 0.035 + 0.02 * Math.sin(c2 * Math.PI), PAN.z + 0.05); baster.position.lerpVectors(BS_REST, pnt, bw); baster.rotation.set(-0.35 * bw, 0.75, -0.6 * Math.max(0, Math.sin(c2 * TAU)) * bw); baster.userData.fill.visible = bw > 0.99 && c2 < 0.5; baster.userData.fill.material.color.setHex(0xd8a040); }
      X.hands.tool('R', baster, bw);
      X.hands.tool('L', pan, K.kf(t, [[0, 0], [11.5, 0], [11.8, 1], [13.0, 1], [13.3, 0]]));
      const dw = K.kf(t, [[0, 0], [8.5, 0], [8.8, 1], [9.4, 1], [9.7, 0]]);
      if (dw > 0.01) X.hands.pinch('R', F.fish.group.localToWorld(V3(0, 0.03, -0.55)), Math.PI - 0.3, dw);
      if (t > 9.4 && t < 13.4 && Math.random() < dt * 16) X.steam.emit(PAN.x + (Math.random() - 0.5) * 0.12, PAN.y + 0.03, PAN.z + (Math.random() - 0.5) * 0.12, { size: 0.04, life: 2.0, drift: 0.04, alpha: 0.24 });
      greens.visible = t > 14.6;
      const top = F.fish.group.localToWorld(V3(0, 0.1, 0.1));
      greens.position.set(top.x, top.y + (1 - K.smooth(14.6, 15.1, t)) * 0.08, top.z);
    }
  };
  return st;
};
