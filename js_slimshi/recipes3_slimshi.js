/* The shellfish: prawns (白灼虾, 椒盐虾, 油焖大虾), the swimming crab (清蒸梭子蟹), squid (铁板鱿鱼,
   爆炒鱿鱼花) and scallops (蒜蓉粉丝蒸扇贝, 香煎带子). Same station shape as the fish recipes.

   The animals are the game's own models (seafood_slimshi.js), posed still and laid head to the
   left. Their prep is their own: a prawn's feelers snipped and its vein drawn out with a
   toothpick, a crab scrubbed and tied with straw string, a squid scored in a crosshatch that
   opens as it cooks, a scallop prised open, trimmed and set back on its half shell. Shells go
   from grey and olive-blue to coral red as they cook, the tail of a prawn curls. */

import * as THREE from 'three';
import { RECIPES, V3, TAU, cl, mix, ss, bumpf, bob, fm, longWok, shovel, ladle, Stream, room, addM, latheM, tubeM, roundBox, kettle, Flame } from './recipekit_slimshi.js';
import { cutParts, scatter, gm, partBox, prawnRig, scallopRig, squidRig, syncClip, restWorld, worldBox, restPos, vesselInnerY, vesselInnerRXZ, restOnVessel, restVesselPos } from './cookfood_slimshi.js';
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
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.072, 6), m); c.rotation.z = Math.PI / 2; c.position.x = 0.036; c.castShadow = true; g.add(c);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0011, 0.008, 6), m); tip.rotation.z = Math.PI / 2; tip.position.x = -0.004; g.add(tip);
  g.userData.handle = { c: V3(0.058, 0, 0), axis: V3(-1, 0, 0), up: V3(0, 1, 0), r: 0.003, kind: 'grip' };
  g.userData.tip = V3(-0.008, 0, 0);
  g.userData.cut = 0.012;
  return g;
}

/* Long tapered rosewood & brass cooking chopsticks (长红木公筷): tips at local (0, 0, ±halfGap),
   extending back along +x. pinchPrawn() closes the tips right against the prawn's waist shell
   with 0.4 mm snug contact — zero 8–13 mm floating gap and zero shell penetration. */
function cookingChopsticks(len = 0.23) {
  const g = new THREE.Group(); g.name = 'chopsticks';
  const wood = new THREE.MeshPhysicalMaterial({ color: 0x4e2012, roughness: 0.24, clearcoat: 0.92, clearcoatRoughness: 0.08 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc6a258, roughness: 0.26, metalness: 1 });
  const pivotX = len * 0.78, baseHalfZ = 0.0046;
  const mkStick = (sgn) => {
    const p = new THREE.Group();
    p.position.set(pivotX, 0, sgn * baseHalfZ);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0031, 0.0014, len * 0.92, 10), wood);
    body.rotation.z = -Math.PI / 2;
    body.position.x = len * 0.46 - pivotX;
    body.castShadow = true;
    p.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0031, len * 0.08, 10), brass);
    cap.rotation.z = -Math.PI / 2;
    cap.position.x = len * 0.96 - pivotX;
    cap.castShadow = true;
    p.add(cap);
    return p;
  };
  const stickA = mkStick(1), stickB = mkStick(-1);
  g.add(stickA, stickB);
  const setHalfGap = (halfGap) => {
    const wantZ = Math.max(0.0018, halfGap + 0.0015);
    const ang = (wantZ - baseHalfZ) / pivotX;
    stickA.rotation.y = -ang;
    stickB.rotation.y = ang;
  };
  setHalfGap(0.006);
  g.userData.open = setHalfGap;
  g.userData.handle = { c: V3(len * 0.56, 0.003, 0), axis: V3(-1, 0, 0), up: V3(0, 1, 0), r: 0.0064, kind: 'grip' };
  g.userData.tip = V3(0, 0, 0);
  const _qRest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0, 'YXZ'));
  const _qGrip = new THREE.Quaternion(), _eGrip = new THREE.Euler();
  g.userData.pinchPrawn = (F, rig, restPosW, w, { peeled = false, yaw = -0.22, liftAng = 0.54 } = {}) => {
    if (w <= 0.001) {
      g.visible = true;
      setHalfGap(0.005);
      g.position.copy(restPosW);
      g.quaternion.copy(_qRest);
      return;
    }
    F.pivot.updateWorldMatrix(true, true);
    const wb = worldBox(F, 3);
    const seg = (rig && rig.segs && rig.segs[1]) || F.fish.group;
    const waist = seg.localToWorld(V3(0, 0, -0.042));
    const rShell = (peeled ? 0.068 : 0.075) * F.len;
    // Enter from the right side (+X, slight +Z: yaw ~ -0.22 rad) so the forearm & white sleeve stay at the right edge of the frame, NEVER crossing the camera lens!
    setHalfGap(rShell * 0.94 + 0.0016 + (1 - cl(w)) * 0.016);
    _qGrip.setFromEuler(_eGrip.set(0, yaw, liftAng, 'YXZ'));
    // Grip the upper crest of the waist segment snugly (0.5-1.0 mm contact, 0 floating gap, 0 clipping!)
    const target = V3(waist.x, wb.max.y + 0.001 + (1 - cl(w)) * 0.035, waist.z);
    g.position.lerpVectors(restPosW, target, w);
    g.position.y += bumpf(w) * 0.07 * (w < 0.999 ? 1 : 0);
    g.quaternion.copy(_qRest).slerp(_qGrip, cl(w));
  };
  return g;
}

/* Michelin cooked-prawn chitin lacquer: translucent coral-vermilion shell with a wet oil glaze */
function prawnLacquer(F, cook, glaze = 0.8) {
  if (!F || !F.mats || cook <= 0.01) return;
  const k = cl(cook), g = cl(glaze) * k;
  for (const m of F.mats) {
    if (m.transparent) continue;
    if (m.clearcoat !== undefined) {
      m.clearcoat = mix(0.85, 1.0, g);
      m.clearcoatRoughness = mix(0.12, 0.025, g);
    }
    m.roughness = mix(0.32, 0.13, g);
    m.envMapIntensity = mix(0.95, 1.32, g);
    if (m.sheen !== undefined) {
      m.sheen = mix(0.25, 0.55, k);
      m.sheenColor.setHex(0xff7c3c);
    }
  }
}

/* Build companion prawns for a full restaurant plating (registered on st.parts for clean disposal) */
function companionPrawns(K, FI, root, st, n = 2) {
  st.parts = st.parts || [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const P = K.makeFish(FI.c, { lookOverride: 'shrimp' });
    const pr = prawnRig(P);
    pr.snip(1);
    P.pivot.visible = false;
    P.pivot.userData.noClip = true;
    root.add(P.pivot);
    st.parts.push(P);
    out.push({ P, rig: pr });
  }
  return out;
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
      // held steep, point down into the shell: the fingers stay well up off the prawn's back
      const rot = new THREE.Euler(-1.14 - pull * 0.18, Math.PI / 2 + 0.45, 0, 'YXZ');
      tp.rotation.copy(rot);
      tp.position.lerpVectors(TP_REST, tipAt.clone().sub(tp.userData.tip.clone().applyEuler(rot)), tw);
      if (tw < 1) tp.rotation.set(rot.x * tw, rot.y * tw, 0, 'YXZ');
      X.hands.tool('R', tp, tw);
      // the off hand steadies the prawn from above its carapace so curled fingers stay clear of the rostrum & shell
      const hold = K.kf(u, [[0, 0], [0.2, 1], [3.9, 1], [4.3, 0]]);
      if (hold > 0.01) X.hands.pinch('L', F.fish.group.localToWorld(V3(0, 0.165, 0.22)), Math.PI - 0.45, hold, V3(-0.32, 0.22, 0.92).normalize());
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
  const sp = K.spider(0.065, 0.065, 0.016); root.add(sp);
  const SP_REST = V3(0.55, 0.004, 0.1);
  const chop = cookingChopsticks(); root.add(chop);
  const CH_REST = V3(BOARD.x - 0.14, bt + 0.006, BOARD.z + 0.14);
  const PLATE = V3(0.36, 0, 0.32);
  const plate = servingPlate(K, 0.125); plate.position.copy(PLATE); root.add(plate);
  const plateFloor0 = vesselInnerY(plate, PLATE.x, PLATE.z) ?? 0.0065;
  // Crisp jade lettuce leaf in the porcelain well, scallion knot & ginger julienne beside it, soy dip next to it
  const bed = lettuce(0.13); bed.position.set(PLATE.x - 0.015, plateFloor0 + 0.0008, PLATE.z - 0.005); root.add(bed);
  {
    const kx = PLATE.x + 0.064, kz = PLATE.z + 0.036;
    const kn = new THREE.Mesh(new THREE.TorusKnotGeometry(0.01, 0.0022, 48, 6, 2, 3), gm('scallion'));
    kn.position.set(kx, (vesselInnerY(plate, kx, kz) ?? plateFloor0) + 0.005, kz);
    kn.rotation.x = Math.PI / 2; kn.castShadow = true; kn.userData.noClip = true; root.add(kn);
  }
  for (let i = 0; i < 12; i++) {
    const gx = PLATE.x + 0.06 + (Math.random() - 0.5) * 0.022, gz = PLATE.z + 0.058 + (Math.random() - 0.5) * 0.022;
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0012, 0.0012), gm('ginger'));
    g.position.set(gx, (vesselInnerY(plate, gx, gz) ?? plateFloor0) + 0.001 + i * 0.0004, gz);
    g.rotation.y = Math.random() * TAU; g.userData.noClip = true; root.add(g);
  }
  const dip = dipDish(K, PLATE.x + 0.16, PLATE.z + 0.05); root.add(dip);
  const D = 17.5;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [boil], parts: [],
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
      chop.userData.pinchPrawn(F, rig, CH_REST, 0);
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
      st.extras = companionPrawns(K, FI, root, st, 1);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.prep.update(t, X);
      // ---- picked up snugly with chopsticks into the boil; lifted out with the spider once curled & coral-red
      const inn = K.kf(t, [[0, 0], [6.5, 0], [7.35, 1]]);
      const out = K.kf(t, [[0, 0], [10.6, 0], [11.4, 1]]);
      const plateP = K.kf(t, [[0, 0], [11.4, 0], [12.3, 1]]);
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z);
      const hgt = box.max.y - box.min.y;
      const potBottomY = 0.06 + pan.userData.floor + 0.004;
      const inPot = restAt(box, POT.x, Math.max(potBottomY, wl - hgt * 0.62) + bob(t, 1, 0.0018), POT.z);
      const lifted = restAt(box, POT.x, wl + 0.055, POT.z);
      const p = V3().lerpVectors(onBoard, inPot, inn); p.y += bumpf(inn) * 0.1;
      p.lerp(lifted, out);
      const cook = K.kf(t, [[0, 0], [7.4, 0], [9.6, 1]]);
      K.cookFish(F, cook, 0xf25824, 0.45 + cook * 0.5);
      prawnLacquer(F, cook, 0.78);
      rig.curl(cook);
      F.pivot.position.copy(p);
      F.pivot.rotation.set(-plateP * Math.PI / 2, mix(inn > 0.99 && out < 0.01 ? Math.sin(t * 1.3) * 0.25 : 0, 0.35, plateP), 0, 'YXZ');
      if (plateP > 0) {
        const dst = restVesselPos(F, plate, PLATE.x - 0.022, PLATE.z - 0.016, 0.0014);
        F.pivot.position.lerpVectors(p, dst, plateP);
        F.pivot.position.y += bumpf(plateP) * 0.085;
      }
      // Companion poached prawn paired in a clean non-overlapping S-embrace on the lettuce bed
      if (st.extras) {
        st.extras.forEach(({ P, rig: pr }) => {
          P.pivot.visible = t > 7.4;
          if (!P.pivot.visible) return;
          pr.curl(cook);
          K.cookFish(P, cook, 0xf25824, 0.45 + cook * 0.5);
          prawnLacquer(P, cook, 0.78);
          P.pivot.rotation.set(-plateP * Math.PI / 2, mix(2.1 + Math.sin(t) * 0.2, 0.35 + Math.PI, plateP), 0, 'YXZ');
          const potP = V3(POT.x + 0.028, Math.max(potBottomY + 0.012, wl - hgt * 0.45) + bob(t, 3, 0.0016), POT.z - 0.024);
          const liftP = V3(POT.x + 0.018, wl + 0.052, POT.z + 0.008);
          const cur = V3().lerpVectors(potP, liftP, out);
          if (plateP > 0) {
            const dst = restVesselPos(P, plate, PLATE.x + 0.022, PLATE.z + 0.016, 0.0015);
            cur.lerp(dst, plateP);
            cur.y += bumpf(plateP) * 0.085;
          }
          P.pivot.position.copy(cur);
        });
      }
      water.userData.flow(dt, 2.6);
      boil.active = t < 7.4 ? 1 : t < 8.4 ? 0.3 : 1;
      fl.userData.tick(t);
      bits.children.forEach((b) => { const [x, z, ph] = b.userData.o; b.position.set(POT.x + x + Math.sin(t * 0.8 + ph) * 0.006, wl + 0.0015 + Math.sin(t * 3 + ph) * 0.0012, POT.z + z); b.rotation.set(Math.sin(t + ph) * 0.2, ph, 0); });
      if (Math.random() < dt * 18) X.steam.emit(POT.x + (Math.random() - 0.5) * 0.18, wl + 0.03, POT.z + (Math.random() - 0.5) * 0.18, { size: 0.06, life: 2.6, drift: 0.04, alpha: 0.32, rise: 1.3 });
      // ---- the spider: positioned strictly beneath the posed prawn's true world bottom (never through rotated body!)
      const sw = K.kf(t, [[0, 0], [10.4, 0], [10.68, 1], [11.45, 1], [11.85, 0]]);
      if (sw > 0.001) {
        const wb = worldBox(F, 3), wc = wb.getCenter(V3());
        const under = V3(wc.x, wb.min.y - 0.014, wc.z);
        if (t > 11.4) {
          const outSp = K.smooth(11.4, 11.85, t);
          under.addScaledVector(V3(Math.sin(2.2), 0, -Math.cos(2.2)), outSp * 0.15);
          under.y += K.smooth(0.45, 1, outSp) * 0.08;
        } else if (t < 10.7) {
          const inSp = 1 - K.smooth(10.4, 10.7, t);
          under.y += inSp * 0.085;
          under.addScaledVector(V3(Math.sin(2.2), 0, -Math.cos(2.2)), inSp * 0.11);
        }
        K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0));
        if (t > 11.2) K.placeToolOver(sp, (x, z) => vesselInnerY(plate, x, z), 0.004);
        const at = sp.position.clone();
        sp.position.lerpVectors(SP_REST, at, sw);
        sp.position.y += bumpf(sw) * 0.085 * (sw < 1 ? 1 : 0);
      } else { sp.position.copy(SP_REST); }
      X.hands.tool('R', sp, sw);
      // ---- chopsticks grip the prawn waist snugly (0.4 mm contact, 0 floating gap!) into the boiling pot
      const dw = K.kf(t, [[0, 0], [6.15, 0], [6.5, 1], [7.25, 1], [7.6, 0]]);
      chop.userData.pinchPrawn(F, rig, CH_REST, dw);
      if (dw > 0.001) X.hands.tool('R', chop, dw);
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
  // two perilla leaves seated flush in the porcelain well under the crab
  for (const [dx, dz, ry] of [[-0.03, -0.01, 0.4], [0.035, 0.02, -2.5]]) {
    const lf = shisoLeaf(0.1);
    const ly = vesselInnerY(plate, PLATE.x + dx, PLATE.z + dz) ?? 0.0068;
    lf.position.set(PLATE.x + dx, ly + 0.0012, PLATE.z + dz);
    lf.rotation.y = ry; lf.userData.noClip = true; root.add(lf);
  }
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
        const p = i === 0 ? V3(Math.cos(u) * 0.46, Math.abs(Math.sin(u)) * 0.12 + 0.24, 0.02) : i === 1 ? V3(0, Math.abs(Math.sin(u)) * 0.13 + 0.24, Math.cos(u) * 0.42 + 0.06) : V3(Math.cos(u) * 0.26, 0.28, 0.36);
        X.hands.pinch('R', F.fish.group.localToWorld(p), Math.PI - 0.4, tw, V3(-0.32, 0.22, 0.92).normalize());
        X.hands.onFish('L', F, 0.05, -0.05, Math.PI - 0.3, tw, bt);
      }
      // ---- belly up into the steamer, steamed, out and onto the plate shell up
      const turn = K.kf(t, [[0, 0], [6.2, 0], [6.8, 1], [13.0, 1], [13.6, 0]]);
      const inn = K.kf(t, [[0, 0], [6.4, 0], [7.4, 1]]);
      const out = K.kf(t, [[0, 0], [12.8, 0], [13.8, 1]]);
      const flipH = box.max.y;
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z);
      const stWellY = vesselInnerY(steamPlate, ST.x, ST.z) ?? (sta.floorY + 0.008);
      const inSt = V3(ST.x, stWellY + flipH + 0.008, ST.z).sub(V3(box.getCenter(V3()).x, 0, -box.getCenter(V3()).z));
      if (!st.plateCrabP) {
        F.pivot.rotation.set(0, 0, 0);
        st.plateCrabP = restVesselPos(F, plate, PLATE.x, PLATE.z, 0.0024);
      }
      const p = V3().lerpVectors(onBoard, inSt, inn); p.y += bumpf(inn) * 0.14;
      p.lerp(st.plateCrabP, out); p.y += bumpf(out) * 0.15;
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
      // carried cleanly by the outer leg tips from outside so fingers never enter the crab shell or plate
      const cw = Math.max(bumpf(inn), bumpf(out));
      if (cw > 0.02 && cw < 0.95) {
        const lp = F.fish.group.localToWorld(V3(0.84, 0.12, 0.0)), c0 = F.fish.group.localToWorld(V3(0, 0, 0));
        lp.y = Math.max(lp.y, 0.055);
        X.hands.pinch('R', lp, Math.atan2(-(lp.x - c0.x), -(lp.z - c0.z)) - 0.3, cw * 1.2, V3(-0.3, 0.32, 0.90).normalize());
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

/* Exact inner nacre height of the lower scallop valve in scallop local space (buildScallop):
   hinge at (0, 0, -0.2), fan radius 0.34 toward +z, dished down to ~-0.071 at the center. */
function scallopValveInnerY(lx, lz) {
  const dz = Math.max(0.01, lz + 0.2);
  const rr = Math.hypot(lx, dz);
  const a = cl(Math.atan2(lx, dz), -Math.PI * 0.49, Math.PI * 0.49);
  const v = cl((rr / 0.34 - 0.06) / 0.94, 0, 1);
  const u = cl(a / Math.PI + 0.5, 0.02, 0.98);
  const dish = 0.072 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.5 + 0.18)), 1.4)
    * Math.cos(a * 0.55) * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - Math.pow(u * 2 - 1, 2))));
  return -(dish + 0.004) * (1 - 0.15 * Math.pow(v, 6)) + 0.0028;
}

/* the adductor muscle (the plump pearl-white disc) with its coral-orange roe crescent;
   soft bevelled cushion profile and delicate vertical muscle grain. */
function scallopMeat() {
  const g = new THREE.Group(); g.name = 'meat';
  const R = 0.105, H = 0.075;
  const pts = [[0, 0], [R * 0.86, 0], [R * 0.98, H * 0.14], [R * 1.02, H * 0.52], [R * 0.96, H * 0.88], [R * 0.82, H * 0.98], [R * 0.5, H], [0, H]];
  const fc = document.createElement('canvas'); fc.width = 256; fc.height = 128; const fg = fc.getContext('2d');
  fg.fillStyle = '#f8f2ea'; fg.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 180; i++) {
    const x0 = Math.random() * 256;
    fg.strokeStyle = i % 2 ? 'rgba(255,253,248,0.55)' : 'rgba(222,210,196,0.32)';
    fg.lineWidth = 0.8 + Math.random() * 1.4;
    fg.beginPath(); fg.moveTo(x0, 0); fg.lineTo(x0 + (Math.random() - 0.5) * 3, 128); fg.stroke();
  }
  const fiberT = new THREE.CanvasTexture(fc); fiberT.colorSpace = THREE.SRGBColorSpace; fiberT.wrapS = fiberT.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshPhysicalMaterial({
    map: fiberT, color: 0xf5eee4, roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.09,
    transmission: 0.14, thickness: 0.02, sheen: 0.45, sheenColor: new THREE.Color(0xfff8ef)
  });
  const body = latheM(pts, m, 40); g.add(body);
  // the seared top: caramelized golden-amber Maillard crust
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
  const gd = x.createRadialGradient(64, 64, 6, 64, 64, 64); gd.addColorStop(0, '#8e4e18'); gd.addColorStop(0.58, '#bc7428'); gd.addColorStop(0.84, '#d89c4a'); gd.addColorStop(1, '#f0d8a8');
  x.fillStyle = gd; x.beginPath(); x.arc(64, 64, 64, 0, TAU); x.fill();
  for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(74,36,10,${Math.random() * 0.32})`; x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 0, TAU); x.fill(); }
  const crustT = new THREE.CanvasTexture(c); crustT.colorSpace = THREE.SRGBColorSpace;
  const crustM = new THREE.MeshPhysicalMaterial({ map: crustT, roughness: 0.32, clearcoat: 0.88, clearcoatRoughness: 0.12, transparent: true, opacity: 0 });
  const crust = new THREE.Mesh(new THREE.CircleGeometry(R * 0.83, 32), crustM); crust.rotation.x = -Math.PI / 2; crust.position.y = H + 0.0005; crust.userData.noClip = true; g.add(crust);
  // the roe: a plump coral-orange crescent curled against one side
  const roe = new THREE.Mesh(new THREE.TorusGeometry(R * 1.06, 0.030, 12, 22, Math.PI * 0.78), new THREE.MeshPhysicalMaterial({ color: 0xf08232, roughness: 0.24, clearcoat: 0.88, clearcoatRoughness: 0.1, transmission: 0.06 }));
  roe.rotation.set(Math.PI / 2, 0, Math.PI * 0.6); roe.position.y = 0.026; roe.scale.set(1, 1, 0.76); roe.castShadow = true; g.add(roe);
  g.userData.roe = roe;
  g.userData.cook = (k) => {
    m.color.setHex(0xf5eee4).lerp(new THREE.Color(0xfcfaf5), k);
    m.transmission = 0.14 * (1 - k * 0.75);
    m.roughness = mix(0.24, 0.18, k);
    m.clearcoat = mix(0.9, 1.0, k);
    roe.material.color.setHex(0xf08232).lerp(new THREE.Color(0xf89638), k);
  };
  g.userData.sear = (k) => { crustM.opacity = k; };
  g.userData.H = H; g.userData.R = R;
  return g;
}

/* Soaked glass noodles (龙口粉丝) conformed directly to the concave nacre curve of the lower scallop valve:
   every strand follows scallopValveInnerY so 0.0 mm pokes through the bottom of the shell and 0.0 mm floats! */
function noodleNest(r = 0.118, centerZ = -0.012) {
  const g = new THREE.Group(); g.name = 'noodles';
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xf4ece0, roughness: 0.09, transmission: 0.52, thickness: 0.004,
    ior: 1.46, clearcoat: 1, clearcoatRoughness: 0.03, sheen: 0.3, sheenColor: new THREE.Color(0xfff4d8)
  });
  for (let i = 0; i < 42; i++) {
    const pts = [];
    const a0 = (i / 42) * TAU + Math.random() * 0.3, rr = r * (0.42 + 0.56 * ((i * 7) % 11) / 10);
    const layer = 0.0048 + ((i % 4) / 3) * 0.013;
    for (let k = 0; k <= 12; k++) {
      const a = a0 + k * 0.44;
      const px = Math.cos(a) * rr * (0.86 + 0.14 * Math.sin(k * 1.3));
      const pz = Math.sin(a) * rr * 0.88;
      const shellY = scallopValveInnerY(px, centerZ + pz);
      pts.push(V3(px, shellY + layer + 0.002 * Math.sin(k * 2.1 + i), pz));
    }
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.0042, 5, false), m);
    t.castShadow = true; t.receiveShadow = true; g.add(t);
  }
  g.userData.noClip = true;
  return g;
}

/* 金银蒜蓉 (gold-and-ivory minced garlic): glossy garlic-oil dome studded with both golden-fried
   and ivory steamed garlic granules so it reads rich, juicy and three-dimensional. */
function garlicHeap(r = 0.09, hgt = 0.036) {
  const g = new THREE.Group(); g.name = 'garlic';
  const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d');
  gx.fillStyle = '#d4942e'; gx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 340; i++) {
    gx.fillStyle = i % 2 ? 'rgba(248,228,168,0.82)' : 'rgba(184,110,24,0.85)';
    gx.beginPath(); gx.ellipse(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 4.5, 1.5 + Math.random() * 3, Math.random() * TAU, 0, TAU); gx.fill();
  }
  const gTex = new THREE.CanvasTexture(gc); gTex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshPhysicalMaterial({ map: gTex, color: 0xe6a63c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 });
  const geo = new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.07 * Math.sin(x * 27) * Math.sin(z * 25) + 0.04 * Math.sin(x * 63 + z * 51);
    p.setXYZ(i, x * r * n, y * hgt * n, z * r * n);
  }
  geo.computeVertexNormals();
  const heap = new THREE.Mesh(geo, m); heap.castShadow = true; heap.receiveShadow = true; g.add(heap);
  const gGeo = new THREE.DodecahedronGeometry(0.0068, 0);
  const goldBits = new THREE.InstancedMesh(gGeo, gm('garlicGold'), 42);
  const ivoryBits = new THREE.InstancedMesh(gGeo, gm('garlic'), 34);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion();
  const fillBits = (im, cnt, seed) => {
    for (let i = 0; i < cnt; i++) {
      const a = (i * 2.399 + seed) % TAU, rr = Math.sqrt((i + 0.4) / cnt) * r * 0.92;
      const y = hgt * Math.sqrt(Math.max(0, 1 - (rr / r) ** 2)) + 0.0015;
      q.setFromEuler(new THREE.Euler(i * 1.3, a, i * 0.7));
      const sc = 0.75 + ((i * 5) % 7) * 0.07;
      M.compose(V3(Math.cos(a) * rr, y, Math.sin(a) * rr), q, V3(sc, sc * 0.72, sc));
      im.setMatrixAt(i, M);
    }
    im.castShadow = true; g.add(im);
  };
  fillBits(goldBits, 42, 0.2);
  fillBits(ivoryBits, 34, 1.5);
  g.userData.noClip = true;
  g.userData.r = r; g.userData.hgt = hgt;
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

/* Tuck the two detached BoxGeometry ear planks from buildScallop into compact auricles fused to the umbo */
function fixScallopEars(rig) {
  if (!rig || !rig.lower || rig.lower.userData._earsFixed) return;
  rig.lower.userData._earsFixed = true;
  rig.lower.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const cHex = o.material && o.material.color ? o.material.color.getHex() : 0xffffff;
    if (cHex === 0xe8a07c || cHex === 0xc8603a || cHex === 0x0a0a0a) return;
    const p = o.geometry.attributes.position;
    let changed = false;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (y > -0.012 && z < -0.11 && Math.abs(x) > 0.04) {
        p.setXYZ(i, x * 0.36, -0.030 + (y + 0.002) * 0.4, -0.185 + (z + 0.17) * 0.35);
        changed = true;
      }
    }
    if (changed) {
      p.needsUpdate = true;
      o.geometry.computeVertexNormals();
      o.geometry.computeBoundingBox();
      o.geometry.computeBoundingSphere();
    }
  });
}

/* Prise it open (2 s), lift the top shell away (and hide the detached hinge ligament!), trim the skirt (1.4 s). */
function scallopOpen(K, root, F, rig, BOARD, bt, t0, meat) {
  fixScallopEars(rig);
  const kn = shellKnife(); root.add(kn);
  const KN_REST = V3(BOARD.x - 0.15, bt + 0.012, BOARD.z + 0.16);
  const BIN = V3(BOARD.x - 0.05, 0, BOARD.z - 0.22);
  const bin = K.deepBowl(0.06); bin.position.copy(BIN); bin.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(bin);
  const trims = scallopTrim(rig);
  const lig = F.fish.group.children.find((c) => c.isMesh);
  const st = {};
  return {
    dur: 4.6,
    update(t, X) {
      const u = t - t0;
      const kw = K.kf(u, [[0, 0], [0.3, 1], [4.2, 1], [4.6, 0]]);
      const open = K.kf(u, [[0, 0], [0.9, 0], [1.3, 0.12], [1.9, 0.5], [2.2, 1.15]]);
      hingeOpen(rig, open);
      let tip;
      if (u < 2.2) tip = F.fish.group.localToWorld(V3(Math.sin(u * 3) * 0.08 * cl(u - 1.2), 0.0, 0.12 - cl(u - 1.0) * 0.12));
      else { const a = (u - 2.6) * 4; tip = F.fish.group.localToWorld(V3(Math.cos(a) * 0.18, -0.024, -0.04 + Math.sin(a) * 0.14)); }
      const yaw = Math.PI;
      kn.rotation.set(0, yaw, -0.15);
      kn.position.lerpVectors(KN_REST, tip.sub(kn.userData.tip.clone().applyEuler(kn.rotation)), kw);
      X.hands.tool('R', kn, kw);
      // the top valve lifted off and dropped in the bowl (hinge ligament goes with it, never left floating!)
      const lift = K.kf(u, [[0, 0], [2.2, 0], [2.9, 1]]);
      if (lift > 0) {
        const H = V3(0, 0, -0.2);
        const home = F.fish.group.localToWorld(H.clone().sub(H.clone().applyAxisAngle(V3(1, 0, 0), -1.15)));
        const bin2 = V3(BIN.x, 0.055, BIN.z);
        const p = V3().lerpVectors(home, bin2, lift); p.y += bumpf(lift) * 0.09;
        rig.upper.visible = lift < 0.52;
        if (lig) lig.visible = lift < 0.45;
        rig.upper.position.copy(F.fish.group.worldToLocal(p.clone()));
        rig.upper.rotation.set(-1.15 - lift * 1.4, lift * 0.6, 0);
      }
      // Pinch the outer front rim of the raised upper valve from above so fingers never enter the lower shell
      const lw = K.kf(u, [[0, 0], [1.95, 0], [2.18, 1], [2.85, 1], [3.08, 0]]);
      if (lw > 0.01) {
        const upLip = rig.upper.visible ? rig.upper.localToWorld(V3(0, 0.08, 0.14)) : V3(BIN.x, 0.09, BIN.z);
        upLip.y = Math.max(upLip.y, bt + 0.072);
        X.hands.pinch('L', upLip, Math.PI - 0.55, lw, V3(-0.32, 0.25, 0.91).normalize());
      }
      const trim = K.smooth(3.0, 4.2, u);
      trims.forEach((o) => { o.visible = trim < 0.98; o.scale.setScalar(1 - trim * 0.95); });
      if (u > 2.95 && !st.reTop) { st.reTop = true; K.rebuildTop(F); }
      // Before opening: flat palm on closed shell; after top valve is off: pinch the outer ear clear of the bowl!
      const holdClosed = K.kf(u, [[0, 0], [0.2, 1], [1.65, 1], [1.9, 0]]);
      if (holdClosed > 0.01) {
        const hp = F.fish.group.localToWorld(V3(0, 0.08, -0.08));
        X.hands.flat('L', (x, z) => { const y = F.topWorld ? F.topWorld(x, z) : null; return y != null ? y + 0.002 : bt; }, hp.x, hp.z, Math.PI - 0.2, holdClosed);
      }
      const holdEar = K.kf(u, [[0, 0], [3.1, 0], [3.3, 1], [4.15, 1], [4.42, 0]]);
      if (holdEar > 0.01) {
        const earP = F.fish.group.localToWorld(V3(-0.22, 0.025, -0.18));
        earP.y = Math.max(earP.y, bt + 0.024);
        X.hands.pinch('L', earP, Math.PI - 0.35, holdEar, V3(-0.35, 0.22, 0.91).normalize());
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
  /* All fillings sit in the concave nacre bowl of rig.lower (centerZ = -0.012, deepest floor y = -0.071):
     1) Seasoned amber soy pool nestled strictly inside the concave bowl (r = 0.076 -> 0 leak outside shell!)
     2) Glass noodle nest conformed to scallopValveInnerY (0 shell bottom poke-through, 0 floating!)
     3) Plump adductor scallop & roe seated in the center of the noodle nest
     4) Gold-and-ivory minced garlic (金银蒜蓉) crowning the scallop
     5) Emerald scallion rings & crimson bird's-eye chilli rings resting directly on the garlic/meat contour */
  const CZ = -0.012;
  const soyIn = K.liquid(0.076, { color: 0x6e340e, opacity: 0.88, rough: 0.02, env: 0.9, depth: 0.004, meniscus: 0.0016 });
  soyIn.scale.set(1.08, 1, 0.92); soyIn.position.set(0, -0.055, CZ); soyIn.visible = false; soyIn.userData.noClip = true; rig.lower.add(soyIn);
  const nest = noodleNest(0.118, CZ);
  nest.position.set(0, 0, CZ); nest.visible = false; rig.lower.add(nest);
  const M_SCALE = 0.84;
  const meatBaseY = scallopValveInnerY(0, CZ) + 0.014; // -0.057: nestled snugly into the glass noodles
  const meat = scallopMeat(); meat.scale.setScalar(M_SCALE); meat.position.set(0, meatBaseY, CZ); meat.visible = false; rig.lower.add(meat);
  const gR = 0.072, gH = 0.028;
  const garlic = garlicHeap(gR, gH);
  garlic.position.set(0, meatBaseY + meat.userData.H * M_SCALE - 0.002, CZ); garlic.visible = false; rig.lower.add(garlic);

  const spn = K.spoon(0.18); root.add(spn);
  const SP_REST = V3(-0.08, 0.012, -0.3);
  const gBowl = K.deepBowl(0.05); gBowl.position.set(-0.16, 0, -0.32); gBowl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(gBowl);
  gBowl.add(garlicHeap(0.035, 0.02)).position.set(0, 0.028, 0);
  const ST = V3(0.42, 0, -0.16);
  const sta = steamStation(K, root, ST, 0.17, 0.075);
  const PLATE = V3(0.14, 0, 0.32);
  const plate = servingPlate(K, 0.115); plate.position.copy(PLATE); root.add(plate);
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
      { t: 16.4, at: [PLATE.x, 0.025, PLATE.z], az: -10, el: 34, d: 0.3, fov: 29 },
      { t: 26.0, at: [PLATE.x, 0.025, PLATE.z], az: 10, el: 28, d: 0.28, fov: 29 }
    ],
    focus(t) { return t < 9.2 ? V3(BOARD.x, bt + 0.02, BOARD.z) : t < 13.6 ? V3(ST.x, 0.12, ST.z) : V3(PLATE.x, 0.028, PLATE.z); },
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
      // ---- glass noodles nestled into the nacre bowl, scallop muscle set onto them
      nest.visible = t > 6.0; soyIn.visible = t > 8.6; soyIn.userData.flow(dt, 0.2);
      const nGrow = K.smooth(6.0, 6.6, t) * 0.999 + 0.001;
      nest.scale.set(nGrow, nGrow, nGrow);
      const mUp = K.kf(t, [[0, 0], [6.0, 0], [6.3, 1], [6.8, 1], [7.1, 0]]);
      meat.position.set(0, meatBaseY + mUp * 0.08 + K.smooth(6.6, 7.1, t) * 0.004, CZ);
      const nw = K.kf(t, [[0, 0], [5.8, 0], [6.05, 1], [6.95, 1], [7.22, 0]]);
      if (nw > 0.01) {
        const mp = meat.localToWorld(V3(0, meat.userData.H, 0)).add(V3(0, 0.018, 0));
        mp.y = Math.max(mp.y, bt + 0.045);
        X.hands.pinch('L', mp, Math.PI - 0.4, nw, V3(-0.35, 0.22, 0.91).normalize());
      }
      // ---- 金银蒜蓉 heaped cleanly on top of the scallop muscle, spoon held clear above
      garlic.visible = t > 8.0;
      const gBaseY = meat.position.y + meat.userData.H * M_SCALE - 0.002;
      garlic.position.set(0, gBaseY, CZ);
      garlic.scale.set(1, K.smooth(8.0, 8.5, t) * 0.999 + 0.001, 1);
      const sw = K.kf(t, [[0, 0], [7.4, 0], [7.8, 1], [8.6, 1], [8.9, 0]]);
      const over = F.fish.group.localToWorld(V3(0, 0.22, CZ));
      const tipK = K.kf(t, [[7.9, 0], [8.1, 1], [8.4, 1], [8.5, 0]]);
      spn.position.lerpVectors(SP_REST, V3().lerpVectors(V3(-0.16, 0.06, -0.32), over, K.smooth(7.8, 8.0, t)), sw);
      spn.position.y += bumpf(sw) * 0.04 * (sw < 1 ? 1 : 0);
      spn.rotation.set(-0.3 * sw, 0.5 + 0.3 * sw, -1.3 * tipK);
      spn.userData.fill.visible = sw > 0.99 && t < 8.1; spn.userData.fill.material.color.setHex(0xd8b060);
      X.hands.tool('R', spn, sw);
      // ---- into the steamer, steamed, out and rotated so the wide scalloped fan faces the camera symmetrically!
      const inn = K.kf(t, [[0, 0], [9.0, 0], [9.8, 1]]);
      const out = K.kf(t, [[0, 0], [13.2, 0], [14.0, 1]]);
      F.pivot.rotation.set(out * -0.02, out * (-Math.PI / 2), 0, 'YXZ');
      if (t > 6.0 && !st.seatedPos) {
        F.pivot.rotation.set(0, 0, 0);
        st.inStPos = restPos(F, ST.x, sta.floorY + 0.0012, ST.z);
        F.pivot.rotation.set(-0.02, -Math.PI / 2, 0, 'YXZ');
        st.onPlatePos = restVesselPos(F, plate, PLATE.x, PLATE.z, 0.0002);
        F.pivot.rotation.set(out * -0.02, out * (-Math.PI / 2), 0, 'YXZ');
        st.seatedPos = true;
      }
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z);
      const inSt = st.inStPos || restAt(box, ST.x, sta.floorY + 0.002, ST.z);
      const onPlate = st.onPlatePos || restAt(box, PLATE.x, 0.005, PLATE.z);
      const p = V3().lerpVectors(onBoard, inSt, inn); p.y += bumpf(inn) * 0.13;
      p.lerp(onPlate, out); p.y += bumpf(out) * 0.13;
      F.pivot.position.copy(p);
      const cw = Math.max(bumpf(inn), bumpf(out));
      if (cw > 0.02) {
        const rimP = F.fish.group.localToWorld(V3(0.32, 0.015, 0.02));
        X.hands.pinch('R', rimP, Math.PI - 0.9, cw * 1.3, V3(-0.32, 0.25, 0.91).normalize());
      }
      const lw = K.kf(t, [[0, 1], [8.6, 1], [9.0, 0], [10.0, 0], [10.5, 1], [12.6, 1], [13.1, 0]]);
      sta.lid.position.lerpVectors(V3(0.84, 0, 0.1), sta.lidOn, lw);
      const moving = lw > 0.001 && lw < 0.999;
      sta.lid.position.y += moving ? bumpf(lw) * 0.14 : 0;
      sta.lid.rotation.set(moving ? bumpf(lw) * 0.2 : 0, 0, moving ? -bumpf(lw) * 0.4 : 0);
      X.hands.tool('L', sta.lid, moving ? 1 : 0);
      sta.tick(t);
      const cook = K.kf(t, [[0, 0], [10.5, 0], [12.6, 1]]);
      meat.userData.cook(cook);
      // ---- scallion & crimson chilli rings seated directly ON TOP of the golden garlic/meat/noodle contour!
      if (!st.top && t > 14.15) {
        F.pivot.updateWorldMatrix(true, true);
        const topPointInValve = (maxRad) => {
          const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * maxRad;
          const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
          let ly;
          if (rr < gR * 0.96) ly = gBaseY + gH * Math.sqrt(Math.max(0, 1 - (rr / gR) ** 2)) + 0.003;
          else if (rr < meat.userData.R * M_SCALE * 0.94) ly = gBaseY + 0.002;
          else ly = scallopValveInnerY(lx, CZ + lz) + 0.016;
          return rig.lower.localToWorld(V3(lx, ly, CZ + lz));
        };
        st.top = [
          scatter(root, 'ring', 'scallion', 20, () => ({ p: topPointInValve(0.092), t0: 14.25 + Math.random() * 0.3 }), { fall: 0.055, lift: 0.0018, tilt: 0.25 }),
          scatter(root, 'chilliRing', new THREE.MeshPhysicalMaterial({ color: 0xcc180a, roughness: 0.22, clearcoat: 0.92, clearcoatRoughness: 0.08 }), 9, () => ({ p: topPointInValve(0.066), t0: 14.35 + Math.random() * 0.3 }), { fall: 0.055, lift: 0.0016, tilt: 0.22 })
        ];
      }
      if (st.top) for (const g of st.top) g.userData.update(t);
      const lw2 = K.kf(t, [[0, 0], [14.8, 0], [15.2, 1], [16.0, 1], [16.3, 0]]);
      if (lw2 > 0.001) {
        const u = K.kf(t, [[15.2, 0], [15.45, 1]]);
        const ov = F.fish.group.localToWorld(V3(0, 0.25, CZ));
        ld.position.lerpVectors(LD_REST, V3().lerpVectors(V3(OILP.x, 0.03, OILP.z), ov, u), lw2);
        const tp = t > 15.45 && t < 15.95 ? 1 : 0;
        ld.rotation.set(0, 0, tp * 1.15);
        ld.userData.fill.visible = !tp && u < 0.99; ld.userData.fill.material.color.setHex(0xe0a840);
        if (tp) { ld.updateMatrixWorld(true); pourO.set(ld.localToWorld(V3(-0.03, 0, 0)), V3(-0.08, 0.04, 0), 0.02, 0.8, dt); } else pourO.set(V3(), V3(), 0, 0, dt);
      } else { ld.position.copy(LD_REST); ld.rotation.set(0, 0, 0); pourO.set(V3(), V3(), 0, 0, dt); }
      X.hands.tool('R', ld, lw2);
      if (t > 15.5 && t < 16.4) { const q = F.fish.group.localToWorld(V3(0, 0.06, CZ)); if (Math.random() < dt * 40) X.steam.emit(q.x, q.y, q.z, { size: 0.03, life: 1.8, drift: 0.04, alpha: 0.42, rise: 1.5 }); if (Math.random() < dt * 40) spit.spawn(q.x, q.y, q.z, 0.01, { burst: 0.5, floor: 0.006 }); }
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
  const shellSeatLocalY = scallopValveInnerY(0, -0.02) + 0.006; // exact nacre clearance for R = 0.105 meat disc
  const meat = scallopMeat(); meat.position.set(0, shellSeatLocalY, -0.02); meat.visible = false; rig.lower.add(meat);
  const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09, 4, 4), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.95, side: THREE.DoubleSide }));
  towel.rotation.x = -Math.PI / 2; towel.position.set(BOARD.x + 0.13, bt + 0.0006, BOARD.z + 0.08); towel.receiveShadow = true; towel.userData.noClip = true; root.add(towel);
  const PAN = V3(0.16, 0.008, -0.1);
  { const hb = K.hob(0.5); hb.position.set(PAN.x, 0, PAN.z); root.add(hb); }
  const pan = K.fryingPan(0.12); pan.position.copy(PAN); pan.rotation.y = Math.PI; root.add(pan);
  const butter = K.liquid(0.1, { color: 0xd8a848, opacity: 0.6, rough: 0.02, soft: true, ripple: 0.12, env: 0.7 }); butter.position.set(PAN.x, PAN.y + 0.0105, PAN.z); butter.userData.noClip = true; root.add(butter);
  const foam = new K.Bubbles(root, 70, { r: 0.09, x: PAN.x, y: PAN.y + 0.011, z: PAN.z, color: 0xf6dc94, size: 0.0035, opacity: 0.85 });
  foam.mesh.userData.noClip = true;
  const tw = K.tweezers(0.16);
  tw.userData.handle = { c: V3(0.115, 0, 0), axis: V3(-1, 0, 0), up: V3(0, 1, 0), r: 0.0045, kind: 'grip' };
  root.add(tw);
  const TW_REST = V3(BOARD.x + 0.08, bt + 0.006, BOARD.z - 0.1);
  const TW_REST_Q = K.qOf(0, 0.6, 0);
  const baster = K.spoon(0.18); root.add(baster);
  const BS_REST = V3(0.48, 0.022, 0.08);
  const SL = V3(0.26, 0, 0.32);
  const slate = K.slateTile(0.26, 0.2); slate.position.set(SL.x, 0, SL.z); root.add(slate);
  const greens = K.microGreens(6); greens.visible = false; greens.userData.noClip = true; root.add(greens);
  const drops = new THREE.Group(); drops.userData.noClip = true; root.add(drops); drops.visible = false;
  for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.0035 + Math.random() * 0.002, 12, 6, 0, TAU, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xb87624, roughness: 0.04, clearcoat: 1 })); d.scale.y = 0.4; const a = i * 0.7; d.position.set(SL.x - 0.06 + Math.cos(a) * 0.05, 0.0122, SL.z + 0.03 + Math.sin(a) * 0.02); drops.add(d); }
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
      tw.position.copy(TW_REST); tw.quaternion.copy(TW_REST_Q); baster.position.copy(BS_REST);
      st.open = scallopOpen(K, root, F, rig, BOARD, bt, 1.4, meat);
      st.meatW = new THREE.Group(); root.add(st.meatW);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.open.update(t, X);
      const freed = t > 6.0;
      if (freed && meat.parent !== st.meatW) { st.meatW.add(meat); meat.position.set(0, 0, 0); meat.scale.setScalar(S); }
      const shellOnSlate = K.kf(t, [[0, 0], [6.6, 0], [7.4, 1]]);
      if (t > 4.6 && !st.onSlateP) st.onSlateP = restPos(F, SL.x + 0.02, 0.0124, SL.z - 0.01);
      const onBoard = restAt(box, BOARD.x, bt, BOARD.z), onSlate = st.onSlateP || restAt(box, SL.x + 0.02, 0.0124, SL.z - 0.01);
      F.pivot.position.lerpVectors(onBoard, onSlate, shellOnSlate); F.pivot.position.y += bumpf(shellOnSlate) * 0.085;
      if (freed) {
        const inShell = () => F.fish.group.localToWorld(V3(0, shellSeatLocalY + 0.014, -0.02));
        const toTowel = K.kf(t, [[0, 0], [6.0, 0], [6.5, 1]]);
        const toPan = K.kf(t, [[0, 0], [7.6, 0], [8.2, 1]]);
        const flip = K.kf(t, [[0, 0], [10.4, 0], [10.8, 1]]);
        const back = K.kf(t, [[0, 0], [12.6, 0], [13.4, 1]]);
        const H = meat.userData.H * S;
        const towelP = V3(towel.position.x, towel.position.y + 0.0008, towel.position.z);
        const panP = V3(PAN.x, PAN.y + 0.0112, PAN.z);
        const p = V3().lerpVectors(V3(BOARD.x, bt + 0.02, BOARD.z), towelP, toTowel).lerp(panP, toPan);
        p.y += bumpf(toTowel) * 0.04 + bumpf(toPan) * 0.085 + bumpf(flip) * 0.035;
        if (back > 0) { p.lerp(inShell(), back); p.y += bumpf(back) * 0.085; }
        st.meatW.position.copy(p);
        st.meatW.rotation.set(flip > 0 ? Math.PI * (1 - flip) : Math.PI * (toPan > 0.5 ? 1 : 0), 0, 0);
        if (st.meatW.rotation.x > 1.5) st.meatW.position.y += H;
        meat.userData.cook(K.kf(t, [[0, 0], [8.2, 0], [12.4, 1]]));
        meat.userData.sear(K.kf(t, [[0, 0], [8.2, 0], [10.4, 1]]));
        // Tweezers held steep from above so hand & blades clear hob, slate and scallop meat, and rest flat on board!
        const tw2 = Math.max(
          K.kf(t, [[0, 0], [5.6, 0], [5.9, 1], [6.5, 1], [6.8, 0]]),
          K.kf(t, [[0, 0], [7.3, 0], [7.6, 1], [8.2, 1], [8.5, 0]]),
          K.kf(t, [[0, 0], [10.1, 0], [10.4, 1], [10.8, 1], [11.0, 0]]),
          K.kf(t, [[0, 0], [12.3, 0], [12.6, 1], [13.35, 1], [13.65, 0]])
        );
        if (tw2 > 0.001) {
          st.meatW.updateWorldMatrix(true, false);
          const grip = V3(st.meatW.position.x, Math.max(st.meatW.position.y, 0.026) + H * 0.98 + 0.008, st.meatW.position.z);
          const workQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 2.35, 0.76, 'YXZ'));
          tw.quaternion.copy(TW_REST_Q).slerp(workQ, cl(tw2));
          tw.position.lerpVectors(TW_REST, grip, tw2);
          tw.position.y += bumpf(tw2) * 0.065 * (tw2 < 1 ? 1 : 0);
          X.hands.tool('L', tw, tw2);
        } else {
          tw.position.copy(TW_REST);
          tw.quaternion.copy(TW_REST_Q);
        }
      }
      butter.userData.flow(dt, t > 8.2 && t < 12.4 ? 2.4 : 0.6);
      foam.active = t < 8.2 ? 0.1 : t < 12.4 ? 1 : 0.1;
      foam.hole = t > 8.2 && t < 12.4 ? { x: 0, z: 0, rx: 0.02, rz: 0.02 } : null;
      const bw = K.kf(t, [[0, 0], [11.0, 0], [11.3, 1], [12.15, 1], [12.45, 0]]);
      if (bw > 0.001) {
        const c2 = ((t - 11.3) % 0.45) / 0.45;
        const pnt = V3(PAN.x + 0.032 * Math.cos(c2 * TAU), PAN.y + 0.044 + 0.022 * Math.sin(c2 * Math.PI), PAN.z + 0.052);
        baster.position.lerpVectors(BS_REST, pnt, bw);
        baster.position.y += bumpf(bw) * 0.045 * (bw < 1 ? 1 : 0);
        baster.rotation.set(-0.32 * bw, 0.75, -0.55 * Math.max(0, Math.sin(c2 * TAU)) * bw);
        baster.userData.fill.visible = bw > 0.99 && c2 < 0.5;
        baster.userData.fill.material.color.setHex(0xd8a040);
      } else {
        baster.position.copy(BS_REST); baster.rotation.set(0, 0.75, 0); baster.userData.fill.visible = false;
      }
      X.hands.tool('R', baster, bw);
      const panHold = K.kf(t, [[0, 0], [11.05, 0], [11.3, 1], [12.1, 1], [12.3, 0]]);
      X.hands.tool('L', pan, panHold);
      if (t > 8.2 && t < 12.4 && Math.random() < dt * 18) X.steam.emit(PAN.x + (Math.random() - 0.5) * 0.12, PAN.y + 0.03, PAN.z + (Math.random() - 0.5) * 0.12, { size: 0.04, life: 2.0, drift: 0.04, alpha: 0.26 });
      greens.visible = t > 14.0;
      const sh = F.fish.group.localToWorld(V3(0, shellSeatLocalY + 0.014 + meat.userData.H + 0.001, -0.02));
      greens.position.set(sh.x, sh.y + (1 - K.smooth(14.0, 14.5, t)) * 0.09, sh.z);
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
        const hp = F.fish.group.localToWorld(V3(0, 0.075, -0.25));
        const ty = F.topWorld ? F.topWorld(hp.x, hp.z) : null;
        if (ty != null) hp.y = Math.max(hp.y, ty + 0.022);
        X.hands.pinch('L', hp, Math.PI - 0.4, kw, V3(-0.35, 0.22, 0.91).normalize());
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
        at.y = Math.max(at.y, gTop + lift + 0.006);
        br.position.lerpVectors(BR_REST, at, bw2);
        br.position.y += bumpf(bw2) * 0.035 * (bw2 < 1 ? 1 : 0);
        br.rotation.set(-0.55 * bw2, mix(-0.7, 0.4, bw2), 0);
        if (bw2 > 0.001) {
          br.updateMatrixWorld(true);
          const surf = (x, z) => {
            const fx = F.topWorld ? F.topWorld(x, z) : null;
            const inGrid = Math.abs(x - GR.x) < 0.25 && Math.abs(z - GR.z) < 0.17;
            return Math.max(fx != null ? fx + 0.006 : -1e9, inGrid ? gTop + 0.004 : -1e9);
          };
          K.placeToolOver(br, surf, 0.002);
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
    look: kitchen, group: root, duration: D, extraFx: [spit], tickers: [fry], parts: [],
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
      st.extras = companionPrawns(K, FI, root, st, 2);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.prep.update(t, X);
      // ---- into the oil on the spider; fried until the shell is crisp and coral; tossed in wok; into paper boat
      const inn = K.kf(t, [[0, 0], [6.0, 0], [6.6, 1]]);
      const out = K.kf(t, [[0, 0], [9.4, 0], [10.0, 1]]);
      const toWok = K.kf(t, [[0, 0], [10.3, 0], [10.9, 1]]);
      const toBoat = K.kf(t, [[0, 0], [13.6, 0], [14.3, 1]]);
      const jerk = wokJerk(t, 11.2, 13.2);
      wok.position.set(W.x + jerk.dx, 0.06, W.z); wok.rotation.set(0, 0, -jerk.tilt * 0.4);
      wok.updateMatrixWorld(true);
      const T = tossOf(t, 0, 11.2, 13.2);
      const cook = K.kf(t, [[0, 0], [6.6, 0], [8.6, 1]]);
      K.cookFish(F, cook, 0xe45424, 0.35 + cook * 0.4, cook * 0.35);
      prawnLacquer(F, cook, 0.58);
      rig.curl(cook);
      F.pivot.rotation.set(-Math.PI / 2 * cook, T.spin * 0.6, T.lift * 0.4 * Math.sin(T.spin * 3), 'YXZ');
      const panSafeFloor = 0.056 + 0.015;
      const inOil = inn > 0 ? restPos(F, OIL.x, Math.max(panSafeFloor, oilY - hgt * 0.38), OIL.z) : V3();
      const liftedOil = out > 0 ? restPos(F, OIL.x, oilY + 0.048, OIL.z) : inOil;
      const wokSurfW = wok.localToWorld(V3(0.015, wok.userData.bottom(0.05) + 0.014 + T.lift * 0.095, 0));
      const inWok = toWok > 0 ? restPos(F, wokSurfW.x, wokSurfW.y, wokSurfW.z) : liftedOil;
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), inOil, inn);
      p.y += bumpf(inn) * 0.095;
      p.lerp(liftedOil, out);
      if (toWok > 0) {
        const yArc = Math.max(p.y, 0.06 + wok.userData.rimY + 0.075);
        p.x = mix(p.x, inWok.x, toWok); p.z = mix(p.z, inWok.z, toWok);
        p.y = toWok < 0.5 ? mix(p.y, yArc, ss(0, 0.5, toWok)) : mix(yArc, inWok.y, ss(0.5, 1, toWok));
      }
      if (toBoat > 0) {
        const yArcB = Math.max(p.y, 0.06 + wok.userData.rimY + 0.065);
        const r = restPos(F, BOAT.x, 0.0035, BOAT.z);
        p.x = mix(p.x, r.x, toBoat); p.z = mix(p.z, r.z, toBoat);
        p.y = toBoat < 0.45 ? mix(p.y, yArcB, ss(0, 0.45, toBoat)) : mix(yArcB, r.y, ss(0.45, 1, toBoat));
      }
      F.pivot.position.copy(p);
      if (st.extras) {
        const boatOff = [[-0.036, 0.016, 0.65], [0.038, -0.015, -2.45]];
        st.extras.forEach(({ P, rig: pr }, idx) => {
          P.pivot.visible = t > 10.9;
          if (!P.pivot.visible) return;
          pr.curl(1);
          K.cookFish(P, 1, 0xe45424, 0.75, 0.35);
          prawnLacquer(P, 1, 0.58);
          const T2 = tossOf(t, idx + 2, 11.2, 13.2);
          const [dx, dz, ry] = boatOff[idx];
          P.pivot.rotation.set(-Math.PI / 2, mix(T2.spin * 0.6 + idx * 2, ry, toBoat), T2.lift * 0.35 * (1 - toBoat), 'YXZ');
          const wP = wok.localToWorld(V3(dx * 0.8, wok.userData.bottom(0.05) + 0.016 + T2.lift * 0.09, dz * 0.8));
          const cur = restPos(P, wP.x, wP.y, wP.z);
          if (toBoat > 0) { cur.lerp(restPos(P, BOAT.x + dx, 0.0038 + idx * 0.002, BOAT.z + dz), toBoat); cur.y += bumpf(toBoat) * 0.08; }
          P.pivot.position.copy(cur);
        });
      }
      oil.userData.flow(dt, t > 6.6 && t < 9.6 ? 3 : 1);
      fry.active = t < 6.6 ? 0.1 : t < 9.6 ? 1 : 0.15;
      fry.hole = t > 6.6 && t < 9.6 ? { x: 0, z: 0, rx: 0.05, rz: 0.02 } : null;
      fl.userData.tick(t); fl2.userData.tick(t);
      if (t > 6.6 && t < 9.6 && Math.random() < dt * 26) X.steam.emit(OIL.x + (Math.random() - 0.5) * 0.2, oilY + 0.02, OIL.z + (Math.random() - 0.5) * 0.2, { size: 0.045, life: 2.2, drift: 0.05, alpha: 0.32, rise: 1.2, tint: 0xd8d0c4 });
      if (t > 6.6 && t < 9.6 && Math.random() < dt * 14) spit.spawn(OIL.x + (Math.random() - 0.5) * 0.1, oilY + 0.003, OIL.z + (Math.random() - 0.5) * 0.06, 0.01, { burst: 0.7, floor: 0.0 });
      const sw = K.kf(t, [[0, 0], [5.8, 0], [6.08, 1], [6.55, 1], [6.85, 0], [9.25, 0], [9.5, 1], [10.45, 1], [10.8, 0]]);
      if (sw > 0.001) {
        const wb = worldBox(F, 3), wc = wb.getCenter(V3());
        const under = V3(wc.x, Math.max(panSafeFloor + 0.01, wb.min.y - 0.008), wc.z);
        if (t < 6.12 || (t > 6.52 && t < 6.9) || (t > 9.2 && t < 9.52) || t > 10.42) {
          const away = t < 6.12 ? 1 - K.smooth(5.8, 6.1, t) : t < 7 ? K.smooth(6.52, 6.85, t) : t < 9.6 ? 1 - K.smooth(9.25, 9.5, t) : K.smooth(10.42, 10.8, t);
          under.y += away * 0.085;
          under.addScaledVector(V3(Math.sin(2.2), 0, -Math.cos(2.2)), away * 0.11);
        }
        K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0));
        const at = sp.position.clone();
        sp.position.lerpVectors(SP_REST, at, sw);
        sp.position.y += bumpf(sw) * 0.095 * (sw < 1 ? 1 : 0);
      } else { sp.position.copy(SP_REST); }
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
  const chop = cookingChopsticks(); root.add(chop);
  const CH_REST = V3(BOARD.x - 0.14, bt + 0.006, BOARD.z + 0.14);
  const lid = K.potLid(0.17); lid.traverse((o) => { if (o.isMesh) o.material = fm('steelPol'); }); root.add(lid);
  const LID_REST = V3(0.6, 0, -0.32);
  const soyJug = K.deepBowl(0.04); soyJug.position.set(-0.1, 0, -0.32); soyJug.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(soyJug);
  const pourS = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0x4a1a08, roughness: 0.05, clearcoat: 1, transmission: 0.2, thickness: 0.003 }), 0.004);
  const PLATE = V3(0.36, 0, 0.32);
  const plate = servingPlate(K, 0.125); plate.position.copy(PLATE); root.add(plate);
  // Rich ruby-amber prawn-oil reduction fitted strictly to the porcelain plate's true well floor (7.4 mm, not 11.8 mm!)
  const wellFloor0 = vesselInnerY(plate, PLATE.x, PLATE.z) ?? 0.0062;
  const poolY = wellFloor0 + 0.0014;
  const { rx: poolRx0 } = vesselInnerRXZ(plate, poolY);
  const poolBaseR = poolRx0 * 0.94;
  const pool = K.liquid(poolBaseR, { color: 0x882408, opacity: 0.96, rough: 0.018, ripple: 0.04, env: 0.95, depth: 0.004, meniscus: 0.0015 });
  pool.position.set(PLATE.x, poolY, PLATE.z); pool.visible = false; pool.userData.noClip = true; root.add(pool);
  const D = 18;
  const st = {
    look: kitchen, group: root, duration: D, tickers: [bub], parts: [],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.6, fov: 40 },
      ...PREP_KEYS(BOARD),
      { t: 6.4, at: [W.x, 0.1, W.z], az: 8, el: 46, d: 0.44, fov: 30 },
      { t: 9.4, at: [W.x, 0.1, W.z], az: 18, el: 32, d: 0.4, fov: 30 },
      { t: 12.6, at: [W.x, 0.12, W.z], az: 6, el: 40, d: 0.46, fov: 30 },
      { t: 14.6, at: [PLATE.x, 0.03, PLATE.z], az: 2, el: 44, d: 0.42, fov: 30 },
      { t: 16.6, at: [PLATE.x, 0.025, PLATE.z], az: -10, el: 30, d: 0.32, fov: 29 },
      { t: 26.0, at: [PLATE.x, 0.025, PLATE.z], az: 10, el: 26, d: 0.3, fov: 29 }
    ],
    focus(t) { return t < 6.0 ? V3(BOARD.x, bt + 0.015, BOARD.z) : t < 14.0 ? V3(W.x, 0.08, W.z) : V3(PLATE.x, 0.026, PLATE.z); },
    init(F) {
      F.pivot.position.copy(restAt(box, BOARD.x, bt, BOARD.z));
      sh.position.copy(SH_REST); lid.position.copy(LID_REST);
      chop.userData.pinchPrawn(F, rig, CH_REST, 0);
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
      st.extras = companionPrawns(K, FI, root, st, 1);
    },
    anim(t, dt, X) {
      const F = X.F;
      st.prep.update(t, X);
      const inn = K.kf(t, [[0, 0], [6.0, 0], [6.6, 1]]);
      const flip = K.kf(t, [[0, 0], [8.2, 0], [8.7, 1]]);
      const toPlate = K.kf(t, [[0, 0], [13.6, 0], [14.4, 1]]);
      const cook = K.kf(t, [[0, 0], [6.6, 0], [8.4, 1]]);
      const glaze = K.kf(t, [[0, 0], [9.2, 0], [13.4, 1]]);
      // Deep mahogany-crimson oil-braised prawn glaze
      K.cookFish(F, Math.max(cook, glaze), glaze > 0.15 ? 0x9e2408 : 0xe44c1c, 0.55 + glaze * 0.45);
      prawnLacquer(F, Math.max(cook, glaze), 0.72 + glaze * 0.28);
      rig.curl(cook);
      F.pivot.rotation.set((-1 + 2 * flip) * Math.PI / 2 * cook, mix(0.15, 0.28, toPlate), 0, 'YXZ');
      const wokSafeY = 0.06 + wok.userData.bottom(0.065) + 0.008;
      const inWok = inn > 0 ? restPos(F, W.x, wokSafeY, W.z) : V3();
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), inWok, inn);
      p.y += bumpf(inn) * 0.14 + bumpf(flip) * 0.07;
      if (toPlate > 0) {
        const yArc = Math.max(p.y, 0.06 + wok.userData.rimY + 0.065);
        const dst = restVesselPos(F, plate, PLATE.x - 0.022, PLATE.z - 0.016, 0.0005);
        p.x = mix(p.x, dst.x, toPlate); p.z = mix(p.z, dst.z, toPlate);
        p.y = toPlate < 0.45 ? mix(p.y, yArc, ss(0, 0.45, toPlate)) : mix(yArc, dst.y, ss(0.45, 1, toPlate));
      }
      F.pivot.position.copy(p);
      // Companion jumbo prawn paired in a classic non-overlapping S-embrace in the glossy red-oil sauce
      if (st.extras) {
        st.extras.forEach(({ P, rig: pr }) => {
          P.pivot.visible = t > 6.6;
          if (!P.pivot.visible) return;
          pr.curl(cook);
          K.cookFish(P, Math.max(cook, glaze), glaze > 0.15 ? 0x9e2408 : 0xe44c1c, 0.55 + glaze * 0.45);
          prawnLacquer(P, Math.max(cook, glaze), 0.72 + glaze * 0.28);
          P.pivot.rotation.set((-1 + 2 * flip) * Math.PI / 2 * cook, mix(2.2, 0.28 + Math.PI, toPlate), 0, 'YXZ');
          const wP = restPos(P, W.x + 0.032, wokSafeY + 0.002, W.z - 0.028);
          if (toPlate > 0) {
            const dst = restVesselPos(P, plate, PLATE.x + 0.022, PLATE.z + 0.016, 0.0006);
            wP.lerp(dst, toPlate);
            wP.y += bumpf(toPlate) * 0.09;
          }
          P.pivot.position.copy(wP);
        });
      }
      const redOil = K.smooth(7.2, 8.0, t), soy = K.smooth(9.2, 9.8, t), reduce = K.smooth(12.4, 13.4, t);
      sauce.material.color.setHex(0xc89040).lerp(new THREE.Color(0xd84818), redOil).lerp(new THREE.Color(0x7c240a), soy * 0.72);
      sauce.material.opacity = mix(0.4, 0.92, Math.max(redOil, soy));
      const lvl = wok.userData.bottom(0) + mix(0.003, 0.012, soy) * (1 - reduce * 0.6);
      sauce.position.set(0, lvl, 0); sauce.scale.setScalar(Math.max(0.2, wok.userData.radiusAt(lvl) / 0.08));
      sauce.userData.flow(dt, 1.8);
      bub.group.position.y = lvl + 0.0005; bub.active = t > 6.6 && t < 13.6 ? (t > 9.8 ? 1 : 0.5) : 0; bub.r = wok.userData.radiusAt(lvl) * 0.85;
      fl.userData.tick(t);
      // the shovel presses the prawn head cleanly from above its carapace without piercing the shell
      const sw = K.kf(t, [[0, 0], [7.0, 0], [7.3, 1], [7.95, 1], [8.15, 0]]);
      if (sw > 0.001) {
        const wb = worldBox(F, 3);
        const head = F.fish.group.localToWorld(V3(0, 0.06, 0.24));
        head.y = wb.max.y + 0.005 + (1 - sw) * 0.03 - Math.max(0, Math.sin((t - 7.3) * 9)) * 0.0018 * sw;
        K.placeTool(sh, head, 0, V3(0, 0, 0.04), 0.08);
        const at = sh.position.clone(), rx = sh.rotation.x;
        sh.position.lerpVectors(SH_REST, at, sw);
        sh.position.y += bumpf(sw) * 0.06 * (sw < 1 ? 1 : 0);
        sh.rotation.set(rx * sw, 0, 0, 'YXZ');
      } else { sh.position.copy(SH_REST); sh.rotation.set(0, 0, 0); }
      X.hands.tool('R', sh, sw);
      // Chopsticks pick up the prawn into the wok (5.9-6.65s), flip it (8.2-8.75s), and plate it (13.55-14.45s) with 0.4 mm snug contact!
      const cw = Math.max(
        K.kf(t, [[0, 0], [5.85, 0], [6.05, 1], [6.55, 1], [6.78, 0]]),
        K.kf(t, [[0, 0], [8.16, 0], [8.3, 1], [8.68, 1], [8.85, 0]]),
        K.kf(t, [[0, 0], [13.45, 0], [13.68, 1], [14.35, 1], [14.65, 0]])
      );
      chop.userData.pinchPrawn(F, rig, CH_REST, cw);
      if (cw > 0.001) X.hands.tool('R', chop, cw);
      // soy poured from the bowl, clear of wok rim
      const sw2 = K.kf(t, [[0, 0], [8.9, 0], [9.2, 1], [9.8, 1], [10.1, 0]]);
      soyJug.position.lerpVectors(V3(-0.1, 0, -0.32), V3(W.x - 0.04, 0.23, W.z + 0.16), sw2); soyJug.rotation.x = -K.kf(t, [[9.2, 0], [9.35, 1.1], [9.7, 1.1], [9.85, 0]]);
      soyJug.updateMatrixWorld(true);
      pourS.set(soyJug.localToWorld(V3(0, 0.04, -0.042)), V3(0, 0, -0.1), 0.06 + lvl, t > 9.3 && t < 9.75 ? 0.8 : 0, dt);
      if (sw2 > 0.01) X.hands.pinch('L', soyJug.localToWorld(V3(-0.046, 0.052, 0.02)), Math.PI + 0.4, sw2, V3(0.25, 0.35, 0.90).normalize());
      // the lid on to braise, steam from under it
      const lw = K.kf(t, [[0, 0], [10.2, 0], [10.8, 1], [12.2, 1], [12.8, 0]]);
      const onP = V3(W.x, 0.06 + wok.userData.rimY * 0.85, W.z);
      lid.position.lerpVectors(LID_REST, onP, lw); const moving = lw > 0.001 && lw < 0.999; lid.position.y += moving ? bumpf(lw) * 0.12 : 0;
      X.hands.tool('L', lid, moving ? 1 : 0);
      if (lw > 0.9 && Math.random() < dt * 20) X.steam.emit(W.x + 0.15, 0.06 + wok.userData.rimY, W.z + (Math.random() - 0.5) * 0.1, { size: 0.05, life: 2.6, drift: 0.04, alpha: 0.32, rise: 1.2 });
      if (t > 6.6 && t < 10 && Math.random() < dt * 12) X.steam.emit(W.x + (Math.random() - 0.5) * 0.15, 0.1, W.z, { size: 0.04, life: 2, drift: 0.04, alpha: 0.24, tint: 0xd8d0c8 });
      // onto the plate: glossy red-oil sauce pool, golden-fried garlic mince, scallion & crimson chilli rings resting flush!
      pool.visible = t > 14.4;
      { const k = Math.max(0.001, K.smooth(14.4, 15.2, t)); pool.scale.setScalar(k); }
      pool.userData.flow(dt, 0.28);
      if (!st.top && t > 14.95) {
        // Raycast ONLY against the main carapace/abdomen shells (map != null), ignoring thin raised walking legs so garnishes never float in mid-air over legs!
        const rc = new THREE.Raycaster(), shellMeshes = [];
        for (const pv of [F.pivot, ...(st.extras ? st.extras.map((e) => e.P.pivot) : [])]) {
          pv.traverse((o) => { if (o.isMesh && o.material && o.material.map && !o.material.transparent) shellMeshes.push(o); });
        }
        const surfAt = (spread) => () => {
          const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * spread;
          const x = PLATE.x + Math.cos(a) * rr, z = PLATE.z + Math.sin(a) * rr;
          let y = Math.max(poolY, vesselInnerY(plate, x, z) ?? poolY);
          rc.set(V3(x, 0.3, z), V3(0, -1, 0));
          const hit = rc.intersectObjects(shellMeshes, false)[0];
          if (hit) y = Math.max(y, hit.point.y);
          return { p: V3(x, y, z), t0: 15.05 + Math.random() * 0.4 };
        };
        st.top = [
          scatter(root, 'mince', 'garlicGold', 22, surfAt(0.048), { fall: 0.065, lift: 0.0014, tilt: 0.1 }),
          scatter(root, 'ring', 'scallion', 20, surfAt(0.056), { fall: 0.07, lift: 0.0020, tilt: 0.08 }),
          scatter(root, 'chilliRing', 'chopChilli', 6, surfAt(0.045), { fall: 0.065, lift: 0.0016, tilt: 0.08 })
        ];
      }
      if (st.top) for (const g of st.top) g.userData.update(t);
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
      // the arms go in the wok too; they blanch with the rest, staying clear of pot floor & wok rim
      const armIn = K.kf(t, [[0, 0], [7.8, 0], [8.4, 1]]), armOut = K.kf(t, [[0, 0], [10.0, 0], [11.2, 1]]), armPlate = toPlate;
      const T0 = tossOf(t, 3, 12.6, 15.0);
      F.pivot.rotation.set(0, T0.spin * 0.8 + armPlate * 2.2, 0);
      const potSafeY = Math.max(0.06 + pot.userData.floor + 0.032, pwl - 0.004);
      let ap = V3().lerpVectors(F.pivot.position, restPos(F, POT.x, potSafeY, POT.z), armIn);
      ap.y += bumpf(armIn) * 0.1;
      if (armOut > 0) {
        const wSurf = wok.localToWorld(V3(-0.035, wok.userData.bottom(0.05) + 0.02 + T0.lift * 0.08, 0.02));
        const inWPos = restPos(F, wSurf.x, wSurf.y, wSurf.z);
        const yArc = Math.max(ap.y, 0.06 + wok.userData.rimY + 0.065);
        ap.x = mix(ap.x, inWPos.x, armOut); ap.z = mix(ap.z, inWPos.z, armOut);
        ap.y = armOut < 0.5 ? mix(ap.y, yArc, ss(0, 0.5, armOut)) : mix(yArc, inWPos.y, ss(0.5, 1, armOut));
      }
      if (armPlate > 0) {
        const yArcP = Math.max(ap.y, 0.06 + wok.userData.rimY + 0.055);
        const onBrd = restPos(F, BOARD.x + 0.1, bt + 0.001, BOARD.z - 0.06);
        ap.x = mix(ap.x, onBrd.x, armPlate); ap.z = mix(ap.z, onBrd.z, armPlate);
        ap.y = armPlate < 0.45 ? mix(ap.y, yArcP, ss(0, 0.45, armPlate)) : mix(yArcP, onBrd.y, ss(0.45, 1, armPlate));
      }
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
      const sw = K.kf(t, [[0, 0], [9.85, 0], [10.1, 1], [10.8, 1], [11.05, 0]]);
      if (sw > 0.001) {
        const under = V3(POT.x, pwl + 0.042, POT.z).lerp(wok.localToWorld(V3(0, 0.15, 0)), K.smooth(10.45, 10.85, t));
        under.y += bumpf(K.smooth(10.35, 10.9, t)) * 0.065;
        K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0));
        const at = sp.position.clone();
        sp.position.lerpVectors(SP_REST, at, sw);
        sp.position.y += bumpf(sw) * 0.12 * (sw < 1 ? 1 : 0);
      } else { sp.position.copy(SP_REST); }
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
  const thyme = K.herbSprig(0.06); thyme.userData.noClip = true; root.add(thyme);
  const chop = cookingChopsticks(); root.add(chop);
  const CH_REST = V3(BOARD.x - 0.14, bt + 0.006, BOARD.z + 0.14);
  const baster = K.spoon(0.18); root.add(baster);
  const BS_REST = V3(0.48, 0.022, 0.08);
  const SL = V3(0.26, 0, 0.32);
  const slate = K.slateTile(0.26, 0.18); slate.position.set(SL.x, 0, SL.z); root.add(slate);
  const greens = K.microGreens(5); greens.visible = false; greens.userData.noClip = true; root.add(greens);
  const garlicDrops = new THREE.Group(); garlicDrops.visible = false; garlicDrops.userData.noClip = true; root.add(garlicDrops);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.399, rr = 0.026 + (i % 4) * 0.014;
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.0024, 0.0014, 0.0024), gm(i % 2 ? 'garlicGold' : 'scallion'));
    d.position.set(SL.x + Math.cos(a) * rr * 1.4, 0.0128, SL.z + Math.sin(a) * rr);
    d.rotation.y = a;
    garlicDrops.add(d);
  }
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
      chop.userData.pinchPrawn(F, rig, CH_REST, 0, { peeled: true });
      st.prep = prawnPrep(K, root, F, rig, BOARD, bt, 1.4);
    },
    anim(t, dt, X) {
      const F = X.F;
      if (t < 3.0) st.prep.update(t, X); else if (t > 5.7) st.prep.update(t - 2.7, X);
      // ---- the peel: ring by ring from the head end, fingers pinching from above clear of the body
      for (let i = 0; i < 5; i++) {
        const t0 = 3.1 + i * 0.5;
        const off = t > t0 + 0.25;
        for (const m of segMeshes[i]) { if (off && m.material !== meatM) { m.userData.shell = m.material; m.material = meatM; m.scale.setScalar(0.93); } }
        for (const m of pleo[i]) m.visible = !off;
        const bit = shellBits[i];
        bit.children[0].visible = t > t0 + 0.2;
        const from = (rig.segs[i] || F.pivot).localToWorld(V3(0, 0.075, -0.04));
        const to = V3(BOARD.x + 0.12 + i * 0.012, bt + 0.006, BOARD.z - 0.08 + i * 0.01);
        const e = K.smooth(t0 + 0.2, t0 + 0.5, t);
        bit.position.lerpVectors(from, to, e); bit.position.y += bumpf(e) * 0.05;
        bit.rotation.set(e * 2, i, 0);
      }
      const pw = K.kf(t, [[0, 0], [2.9, 0], [3.1, 1], [5.55, 1], [5.75, 0]]);
      if (pw > 0.01) {
        const i = cl(Math.floor((t - 3.1) / 0.5), 0, 4);
        if (rig.segs[i]) {
          const pp = rig.segs[i].localToWorld(V3(0.0, 0.18, -0.04));
          X.hands.pinch('R', pp, Math.PI - 0.45, pw, V3(-0.32, 0.22, 0.92).normalize());
        }
      }
      // ---- seared: lifted with chopsticks into foaming butter, turned once, basted, plated on slate
      const inn = K.kf(t, [[0, 0], [8.8, 0], [9.4, 1]]);
      const flip = K.kf(t, [[0, 0], [11.0, 0], [11.4, 1]]);
      const out = K.kf(t, [[0, 0], [13.4, 0], [14.2, 1]]);
      const cook = K.kf(t, [[0, 0], [9.4, 0], [12.0, 1]]);
      rig.curl(cook * 0.82);
      F.pivot.rotation.set((-1 + 2 * flip) * Math.PI / 2 * Math.min(1, cook * 1.4), 0.18 * out, 0, 'YXZ');
      const p = V3().lerpVectors(restAt(box, BOARD.x, bt, BOARD.z), inn > 0 ? restPos(F, PAN.x, PAN.y + 0.0125, PAN.z) : V3(), inn);
      p.y += bumpf(inn) * 0.09 + bumpf(flip) * 0.045;
      if (out > 0) { p.lerp(restPos(F, SL.x, 0.0124, SL.z), out); p.y += bumpf(out) * 0.115; }
      F.pivot.position.copy(p);
      K.cookFish(F, cook, 0xf05c28, 0.5 + cook * 0.45);
      prawnLacquer(F, cook, 0.85);
      meatM.color.setHex(0xdad2cc).lerp(new THREE.Color(0xfcece0), cook);
      meatM.transmission = 0.15 * (1 - cook * 0.8);
      meatM.roughness = mix(0.28, 0.15, cook);
      meatM.clearcoat = 0.95; meatM.clearcoatRoughness = 0.05;
      meatM.sheenColor.setHex(0xffe8e0).lerp(new THREE.Color(0xff7e44), cook);
      butter.userData.flow(dt, t > 9.4 && t < 13.4 ? 2.4 : 0.6);
      foam.active = t < 9.0 ? 0.1 : t < 13.4 ? 1 : 0.1;
      thyme.position.lerpVectors(V3(0.44, 0.004, -0.32), V3(PAN.x + 0.05, PAN.y + 0.012, PAN.z - 0.05), K.smooth(9.6, 10.0, t));
      const bw = K.kf(t, [[0, 0], [11.65, 0], [11.95, 1], [12.95, 1], [13.25, 0]]);
      if (bw > 0.001) {
        const c2 = ((t - 11.95) % 0.45) / 0.45;
        const pnt = V3(PAN.x + 0.032 * Math.cos(c2 * TAU), PAN.y + 0.054 + 0.022 * Math.sin(c2 * Math.PI), PAN.z + 0.072);
        baster.position.lerpVectors(BS_REST, pnt, bw);
        baster.position.y += bumpf(bw) * 0.045 * (bw < 1 ? 1 : 0);
        baster.rotation.set(-0.32 * bw, 0.75, -0.55 * Math.max(0, Math.sin(c2 * TAU)) * bw);
        baster.userData.fill.visible = bw > 0.99 && c2 < 0.5;
        baster.userData.fill.material.color.setHex(0xd8a040);
      } else {
        baster.position.copy(BS_REST); baster.rotation.set(0, 0.75, 0); baster.userData.fill.visible = false;
      }
      X.hands.tool('R', baster, bw);
      X.hands.tool('L', pan, K.kf(t, [[0, 0], [11.55, 0], [11.85, 1], [12.95, 1], [13.25, 0]]));
      // Chopsticks grip the peeled prawn waist cleanly (0.4 mm contact, 0 floating gap!) into the pan, for the flip, and onto the slate
      const dw = Math.max(
        K.kf(t, [[0, 0], [8.55, 0], [8.8, 1], [9.38, 1], [9.62, 0]]),
        K.kf(t, [[0, 0], [10.85, 0], [11.02, 1], [11.38, 1], [11.55, 0]]),
        K.kf(t, [[0, 0], [13.3, 0], [13.5, 1], [14.15, 1], [14.4, 0]])
      );
      chop.userData.pinchPrawn(F, rig, CH_REST, dw, { peeled: true });
      if (dw > 0.001) X.hands.tool('R', chop, dw);
      if (t > 9.4 && t < 13.4 && Math.random() < dt * 16) X.steam.emit(PAN.x + (Math.random() - 0.5) * 0.12, PAN.y + 0.03, PAN.z + (Math.random() - 0.5) * 0.12, { size: 0.04, life: 2.0, drift: 0.04, alpha: 0.24 });
      greens.visible = t > 14.6;
      garlicDrops.visible = t > 14.5;
      const wbEnd = worldBox(F, 3);
      greens.position.set(SL.x, wbEnd.max.y - 0.001 + (1 - K.smooth(14.6, 15.1, t)) * 0.07, SL.z);
    }
  };
  return st;
};
