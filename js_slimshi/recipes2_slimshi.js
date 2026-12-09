/* The dishes, as sequences: the fish cut up and fried, served raw, grilled, or steamed under
   chilli. 松鼠鳜鱼 (squirrel-cut, sweet and sour), 刺身 (sashimi), 万州烤鱼 (grilled in a tray of
   chilli oil), 剁椒鱼头 (the bighead's head under chopped chilli). Same station shape as the
   other recipes (recipes_slimshi.js). */

import * as THREE from 'three';
import { PACK_K_MAPS, applyCustomMap } from './customtex_slimshi.js';
import { RECIPES, V3, TAU, cl, mix, ss, bumpf, bob, fm, longWok, ladle, Stream, room, scallionRings, roundBox, addM, latheM, tubeM, Flame, laminarGasFlame, wholeFishPlatterDims } from './recipekit_slimshi.js';
import { cutParts, sectionCap, capCook, bloomFillet, scatter, gm, partBox, splitCap, pasteOn, chilliPasteMaps, vesselInnerY, vesselInnerRXZ, restVesselPos, boardRestPos, fitFishInSpan } from './cookfood_slimshi.js';

/* ------------------------------------------------------------------ shared */

/* Multi-crown laminar gas burner flame under a pan or wok */
function flames(root, x, z, r = 0.075) {
  return laminarGasFlame(root, x, z, r, { y: 0.025 });
}
/* the spine and ribs taken out of a fish: a knuckled rod with the ribs fanning off it */
function spineBone(len, depth) {
  const g = new THREE.Group(); g.name = 'spine';
  const m = new THREE.MeshPhysicalMaterial({ color: 0xeee2d2, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const flesh = new THREE.MeshPhysicalMaterial({ color: 0xd89a8a, roughness: 0.4, clearcoat: 0.6 });
  const n = Math.max(8, Math.round(len / 0.009));
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * (len / n);
    const v = addM(g, new THREE.CylinderGeometry(0.0032, 0.0032, len / n * 0.82, 10), m, x, 0, 0); v.rotation.z = Math.PI / 2;
    // neural spines up toward the back, ribs down to the belly, thinning toward the tail
    const k = 1 - (i / n) * 0.6;
    const up = tubeM([V3(x, 0, 0), V3(x + 0.004, 0, -depth * 0.25 * k), V3(x + 0.009, 0, -depth * 0.42 * k)], 0.0007, m, 4, 4); g.add(up);
    if (i < n * 0.55) { const rib = tubeM([V3(x, 0, 0), V3(x + 0.006, -0.001, depth * 0.25), V3(x + 0.014, -0.002, depth * 0.45)], 0.0007, m, 4, 4); g.add(rib); }
  }
  // a film of flesh left along it
  const f = addM(g, new THREE.BoxGeometry(len * 0.95, 0.003, 0.006), flesh, 0, -0.002, 0);
  f.userData.noClip = true;
  return g;
}

/* ------------------------------------------------------------------ 松鼠鳜鱼: squirrel-cut fish */
/* The head off; the backbone taken out from the head end so the two sides stay joined at the
   tail; the flesh cut in a deep crosshatch to the skin; dusted in starch; held by the tail in the
   oil until the cut flesh opens; set up like a squirrel and covered in hot sweet-and-sour tomato
   sauce, pine nuts and peas on top. */
RECIPES.songshu = (L, FI, K, kitchen) => {
  const sFit = Math.min(1, 0.54 / Math.max(0.18, L), 0.20 / Math.max(0.06, FI.w || L * 0.26));
  const effL = L * sFit, h = FI.h * sFit, Wd = FI.w * sFit;
  const root = room(K, kitchen);
  const BOARD = V3(-0.44, 0, 0.14);
  const board = K.cuttingBoard(Math.min(effL * 1.12, 0.56)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.44) * 0.5, bHalfD = (board.userData.d || 0.28) * 0.5;
  const FISH = V3(BOARD.x, bt + h / 2, BOARD.z);
  // where the cuts go along the body: raw pivot coords for cutParts/sectionCap, scaled world coords for layout
  const headCutRaw = -0.5 * L + 0.27 * L, tailCutRaw = 0.5 * L - 0.24 * L;
  const headCut = headCutRaw * sFit, tailCut = tailCutRaw * sFit;
  const Lf = tailCut - headCut, Wf = Wd * 0.46, T = h * 0.36;
  // the body: a second copy of the catch, cut away from the head; later only its tail is kept
  const Fb = K.makeFish(FI.c);
  Fb.pivot.scale.setScalar(sFit);
  cutParts(Fb, [{ n: V3(1, 0, 0), d: -headCutRaw }]);
  const bodyG = new THREE.Group(); root.add(bodyG);
  const tailJ = new THREE.Group(); bodyG.add(tailJ);
  tailJ.add(Fb.pivot); Fb.pivot.position.set(-tailCut, 0, 0);
  const bodyCap = sectionCap(Fb, headCutRaw + 0.0005, -1);
  const tailCap = sectionCap(Fb, tailCutRaw + 0.0005, -1);
  if (tailCap) tailCap.visible = false;
  // Chunky 14-15mm diamond lozenge petals (牡丹花刀/麦穗花刀) so bloomed squirrel fillets look plump & crisp, never thin needles!
  const cells = { rows: Math.max(8, Math.round(Lf / 0.015)), cols: Math.max(4, Math.round(Wf / 0.013)) };
  const fl2 = bloomFillet(Lf, Wf, T, cells);
  const hinge = new THREE.Group(); bodyG.add(hinge);
  const fl1 = bloomFillet(Lf, Wf, T, cells);
  bodyG.add(fl2); hinge.add(fl1);
  fl1.visible = fl2.visible = false;
  const boneLen = Lf * 0.95;
  const bone = spineBone(boneLen, Wd * 0.8); root.add(bone); bone.visible = false;
  // gear
  const knife = K.chefKnife(); knife.scale.setScalar(1.15); root.add(knife);
  knife.userData.cut = 0.08;              // this knife is meant to go through the fish
  const KN_REST = V3(BOARD.x - 0.14, 0.0108, BOARD.z + bHalfD + 0.135);
  const KN_REST_Q = K.qOf(-Math.PI / 2, 0.05, 0);
  const STARCH = V3(-0.1, 0, -0.32);
  const starchBowl = K.deepBowl(0.07); starchBowl.position.copy(STARCH); root.add(starchBowl);
  starchBowl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); });
  const powderM = new THREE.MeshPhysicalMaterial({ color: 0xf6f4ee, roughness: 0.95, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) });
  const powder = latheM([[0, 0.05], [0.03, 0.046], [0.055, 0.036], [0.062, 0.03], [0, 0.03]], powderM, 32);
  powder.userData.noClip = true; starchBowl.add(powder);
  const dust = new K.Drips(root, 200, { color: 0xf4f2ec, size: 0.0028, opacity: 0.9, grav: 2.2 });
  const BONEPLATE = V3(-0.64, 0, -0.30);
  const bonePlate = K.plate(0.095); bonePlate.position.copy(BONEPLATE); root.add(bonePlate);
  let boneRestY = (vesselInnerY(bonePlate, BONEPLATE.x, BONEPLATE.z) ?? 0.006) + 0.005;
  for (let bi = -4; bi <= 4; bi++) {
    const d = (bi / 4) * boneLen * 0.48;
    const wy = vesselInnerY(bonePlate, BONEPLATE.x + d * Math.cos(0.6), BONEPLATE.z - d * Math.sin(0.6));
    if (wy != null) boneRestY = Math.max(boneRestY, wy + 0.0045);
  }
  const wr = cl(Lf * 1.28, 0.22, 0.32);
  const W = V3(0.2, 0, -0.1);
  const ring = K.gasRing(0.26); ring.position.set(W.x, 0.004, W.z); root.add(ring);
  const fl = flames(root, W.x, W.z);
  const wok = longWok(wr); wok.position.set(W.x, 0.06, W.z); root.add(wok);
  const oilY = wok.userData.bottom(0) + 0.065 * wok.userData.k + 0.06;
  const oilR = wok.userData.radiusAt(oilY - 0.06) * 0.99;
  const oil = K.liquid(oilR, { color: 0xa87018, opacity: 0.34, rough: 0.02, ripple: 0.12, env: 0.8, depth: 0.03, meniscus: 0.003 });
  oil.position.set(W.x, oilY, W.z); oil.userData.noClip = true; root.add(oil);
  const fry = new K.Bubbles(root, 160, { r: oilR * 0.9, x: W.x, y: oilY, z: W.z, color: 0xf8e0a0, size: 0.0035, opacity: 0.6 });
  fry.mesh.userData.noClip = true;
  const spit = new K.Drips(root, 160, { color: 0xffe2a0, size: 0.003, opacity: 0.9 });
  // no wider than the opened body it carries, so it does not reach the head beside it on the plate
  const sp = K.spider(Lf * 0.6, Wf * 1.5, 0.014); root.add(sp);
  const SP_REST = V3(0.62, 0.004, 0.06);
  const ld = ladle(0.04); root.add(ld);
  const LD_REST = V3(0.66, 0.06, -0.2);
  // the sauce: a small pan of tomato sweet-and-sour on the back of the stove
  const SAUCE = V3(0.6, 0, -0.32);
  const saucePan = K.fryingPan(0.075); saucePan.position.copy(SAUCE); saucePan.rotation.y = Math.PI * 0.75; root.add(saucePan);
  const sauceTop = K.liquid(0.066, { color: 0xd43616, opacity: 0.96, rough: 0.025, ripple: 0.05, env: 0.9, depth: 0.004, meniscus: 0.002 });
  sauceTop.position.set(SAUCE.x, 0.022, SAUCE.z); sauceTop.userData.noClip = true; root.add(sauceTop);
  const sauceStream = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xc83012, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, transmission: 0.22, thickness: 0.004 }), 0.0065);
  // the oval plate, and the glossy ruby-amber pool of sauce that spreads on it
  const PLATE = V3(0.3, 0, 0.32);
  const squirrelPlatter = wholeFishPlatterDims(FI.c, effL, Wd, { style: 'squirrel', minRx: 0.24, maxRx: 0.40, minRz: 0.135, maxRz: 0.23 });
  const prx = squirrelPlatter.rx, prz = squirrelPlatter.rz;
  const platter = K.fishPlatter(prx, prz); platter.position.copy(PLATE); root.add(platter);
  const pf = platter.userData.floor;
  const poolY = PLATE.y + pf + 0.0016;
  const { rx: poolRx0, rz: poolRz0 } = vesselInnerRXZ(platter, poolY);
  const pool = K.liquid(poolRz0 * 0.97, { color: 0xbf2c10, opacity: 0.94, rough: 0.018, ripple: 0.06, env: 0.96, depth: 0.004, meniscus: 0.0016 });
  pool.scale.set(poolRx0 / Math.max(1e-4, poolRz0), 1, 1); pool.position.set(PLATE.x, poolY, PLATE.z); pool.visible = false; pool.userData.noClip = true; root.add(pool);
  const D = 23.5;
  // where things land on the plate
  const plateBody = V3(PLATE.x + effL * 0.035, 0, PLATE.z);
  const headMid = (-0.5 * effL + headCut) / 2;
  const plateHeadDefault = V3(plateBody.x - Lf / 2 - headCut - 0.026, pf + h / 2 + 0.004, PLATE.z - Wf * 0.42);
  void bHalfD;

  const st = {
    look: kitchen, group: root, duration: D, extraFx: [dust, spit], tickers: [fry], parts: [Fb],
    keys: [
      { t: 0.0, at: [-0.05, 0.12, 0.0], az: -18, el: 42, d: 1.9, fov: 40 },
      { t: 1.4, at: [FISH.x - 0.05, 0.05, FISH.z], az: -6, el: 46, d: 0.56, fov: 31 },
      { t: 3.2, at: [FISH.x, 0.05, FISH.z], az: 10, el: 40, d: 0.52, fov: 30 },
      { t: 5.6, at: [FISH.x, 0.05, FISH.z - 0.03], az: 4, el: 54, d: 0.5, fov: 30 },
      { t: 7.4, at: [FISH.x + 0.02, 0.04, FISH.z - 0.03], az: -4, el: 58, d: 0.46, fov: 30 },
      { t: 9.6, at: [FISH.x + 0.06, 0.06, FISH.z - 0.06], az: -10, el: 46, d: 0.56, fov: 31 },
      { t: 11.4, at: [W.x - 0.06, 0.16, W.z], az: 6, el: 34, d: 0.8, fov: 32 },
      { t: 13.0, at: [W.x, 0.13, W.z], az: 14, el: 22, d: 0.62, fov: 30 },
      { t: 15.0, at: [W.x, 0.1, W.z], az: 6, el: 40, d: 0.6, fov: 31 },
      { t: 16.8, at: [PLATE.x, 0.06, PLATE.z], az: 4, el: 40, d: 0.72, fov: 31 },
      { t: 19.0, at: [PLATE.x, 0.06, PLATE.z], az: 14, el: 30, d: 0.62, fov: 30 },
      { t: 21.0, at: [PLATE.x, 0.05, PLATE.z], az: -8, el: 26, d: 0.56, fov: 30 },
      { t: 30.0, at: [PLATE.x, 0.05, PLATE.z], az: 10, el: 22, d: 0.52, fov: 30 }
    ],
    focus(t) { return t < 11.0 ? V3(FISH.x, bt + 0.02, FISH.z) : t < 16.2 ? V3(W.x, oilY, W.z) : V3(PLATE.x, 0.05, PLATE.z); },
    init(F) {
      F.pivot.scale.setScalar(sFit);
      st.fishBoardP = boardRestPos(F, BOARD.x, bt, BOARD.z, 0.0006);
      F.pivot.position.copy(st.fishBoardP);
      Fb.pivot.position.set(-tailCut, st.fishBoardP.y - (bt + h / 2), 0);
      bodyG.position.copy(st.fishBoardP).add(V3(tailCut, 0, 0));
      knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q);
      sp.position.copy(SP_REST); ld.position.copy(LD_REST); ld.rotation.set(0, -0.6, 0);
      st.headCap = null;
      st.plateHeadP = null;
      st.plateBodyY = null;
    },
    anim(t, dt, X) {
      const F = X.F;
      const fishBase = st.fishBoardP || FISH;
      /* ---------------- the head comes off ---------------- */
      const chopped = t >= 2.3;
      if (chopped && !st.headCut) {
        st.headCut = true;
        cutParts(F, [{ n: V3(-1, 0, 0), d: headCutRaw }]);
        st.headCap = sectionCap(F, headCutRaw - 0.0005, 1);
        const keepRot = F.pivot.rotation.clone();
        F.pivot.rotation.set(0, 0, 0.12);
        const headCenterX = plateBody.x - Lf / 2 - (headCut - headMid) + 0.008;
        st.plateHeadP = restVesselPos(F, platter, headCenterX, PLATE.z - Wf * 0.18, 0.0014);
        F.pivot.rotation.copy(keepRot);
      }
      if (!chopped && st.headCut) { /* the clock only runs forward in play; the scan rebuilds */ }
      Fb.pivot.visible = chopped;
      if (bodyCap) bodyCap.visible = t < 5.3;
      const headSlide = K.smooth(2.3, 2.6, t) * 0.018;
      /* ---------------- the backbone out, the sides opened ---------------- */
      const opened = t >= 5.3;
      if (opened && !st.boned) {
        st.boned = true;
        cutParts(Fb, [{ n: V3(1, 0, 0), d: -tailCutRaw }]);
        if (tailCap) tailCap.visible = true;
      }
      fl1.visible = fl2.visible = opened;
      const open = K.kf(t, [[0, 0], [5.4, 0], [6.0, 1]]);
      // fillet positions in the body's frame (origin at the tail joint)
      fl2.position.set(-Lf / 2, -h / 2 + 0.0006, 0);
      hinge.position.set(-Lf / 2, -h / 2 + T + 0.0006, -Wf / 2);
      fl1.position.set(0, -T, -Wf / 2);
      hinge.rotation.set((1 - open) * Math.PI, 0, 0);
      // the bone lifted off and laid on the side plate
      const boneOff = K.kf(t, [[0, 0], [6.2, 0], [6.9, 1]]);
      bone.visible = opened;
      {
        const on = bodyG.localToWorld(V3(-Lf / 2, -h / 2 + T + 0.004, -Wf / 2 + 0.008));
        const off = V3(BONEPLATE.x, boneRestY, BONEPLATE.z);
        bone.position.lerpVectors(on, off, boneOff); bone.position.y += bumpf(boneOff) * 0.1;
        bone.rotation.set(0, boneOff * 0.6, 0);
      }
      /* ---------------- crosshatch, starch ---------------- */
      const score = K.kf(t, [[0, 0], [7.0, 0], [9.3, 1]]);
      fl1.userData.score(score); fl2.userData.score(score);
      const starch = K.kf(t, [[0, 0], [9.9, 0], [10.9, 1]]);
      /* ---------------- frying: held by the tail in the oil ---------------- */
      const lift = K.kf(t, [[0, 0], [11.7, 0], [12.4, 1]]);
      const dip = K.kf(t, [[0, 0], [12.4, 0], [12.9, 1]]);
      const layDown = K.kf(t, [[0, 0], [13.9, 0], [14.3, 1]]);
      const toPlate = K.kf(t, [[0, 0], [15.4, 0], [16.3, 1]]);
      const fryK = K.kf(t, [[0, 0], [12.5, 0], [15.3, 1]]);
      const bloomK = K.kf(t, [[0, 0], [12.5, 0], [13.4, 0.85], [15.3, 1]]);
      fl1.userData.bloom(bloomK); fl2.userData.bloom(bloomK);
      fl1.userData.colour(fryK > 0 ? fryK : -starch); fl2.userData.colour(fryK > 0 ? fryK : -starch);
      const boardTail = fishBase.clone().add(V3(tailCut, 0, 0));
      const overWok = V3(W.x + Lf * 0.1, oilY + Lf + 0.12, W.z);
      const depthOil = oilY - (wok.position.y + wok.userData.bottom(0));
      const inOil = V3(W.x + Lf * 0.2, oilY + Lf - Math.min(Lf * 0.55, depthOil * 0.7), W.z);
      const flat = V3(W.x + Lf / 2, oilY + 0.004 + (fl2.userData.sag || 0) + h / 2 - T * 0.4, W.z + Wf * 0.5);
      const bp = V3().lerpVectors(boardTail, overWok, lift).lerp(inOil, dip).lerp(flat, layDown);
      bp.y += bumpf(lift) * 0.06;
      // Measure curved platter seating across both fanned bloomed fillets & raised tail joint so ends never dip into platter
      if (st.plateBodyY == null && bloomK > 0.98) {
        const Rcurl = Lf / (Math.PI * 0.75);
        const sagEnd = fl2.userData.sag || (Rcurl - Rcurl * Math.cos(Lf / 2 / Rcurl));
        const tiltDrop = Math.sin(0.22) * Wf * 0.56;
        let wyNeed = pf + sagEnd + tiltDrop + h / 2 + 0.0012;
        for (const uS of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const a = (uS * Lf) / Rcurl;
          const wx = plateBody.x + Math.sin(a) * Rcurl;
          const dropY = -h / 2 + 0.0006 - (Rcurl - Rcurl * Math.cos(a)) - tiltDrop - 0.0008;
          for (const wz of [plateBody.z - Wf * 0.9, plateBody.z, plateBody.z + Wf * 0.95]) {
            const wy = vesselInnerY(platter, wx, wz);
            if (wy != null) wyNeed = Math.max(wyNeed, wy + 0.0014 - dropY);
          }
        }
        st.plateBodyY = wyNeed;
      }
      const fallbackBodyY = (vesselInnerY(platter, plateBody.x + Lf * 0.4, plateBody.z) ?? pf) + (fl2.userData.sag || 0) + Math.sin(0.22) * Wf * 0.56 + h / 2 + 0.0016;
      const onPlate = V3(plateBody.x + Lf / 2, st.plateBodyY ?? fallbackBodyY, plateBody.z + Wf * 0.5);
      bp.lerp(onPlate, toPlate); bp.y += bumpf(toPlate) * 0.12 + toPlate * 0.014;
      if (t > 12.9 && t < 13.9) bp.y += Math.sin(t * 9) * 0.004;
      bodyG.position.copy(bp);
      const hang = (lift - layDown * 1) * Math.PI / 2 * (1 - toPlate);
      bodyG.rotation.set(0, 0, Math.max(0, hang));
      const tailUp = K.smooth(16.0, 16.8, t);
      tailJ.rotation.set(0, 0, tailUp * 0.72);
      tailJ.position.set(-tailUp * 0.010, -tailUp * 0.012, 0);
      hinge.rotation.x += 0;
      fl2.rotation.x = toPlate * -0.30; fl1.rotation.x = toPlate * 0.30;
      bodyG.updateMatrixWorld(true);
      // the head: into the oil first, then out to the plate
      const headIn = K.kf(t, [[0, 0], [11.1, 0], [11.7, 1]]);
      const headOut = K.kf(t, [[0, 0], [14.3, 0], [14.9, 1]]);
      const hBoard = fishBase.clone().add(V3(-headSlide, 0, 0));
      const hOil = V3(W.x - wr * 0.45 - headMid, oilY + h * 0.1, W.z - wr * 0.3);
      const plateHead = st.plateHeadP || plateHeadDefault;
      const yRim = wok.position.y + wok.userData.rimY + h / 2 + 0.045;
      const hp = V3().lerpVectors(hBoard, hOil, ss(0, 0.7, headIn));
      hp.y = headIn < 0.7 ? mix(hBoard.y, yRim, ss(0, 0.35, headIn)) : mix(yRim, hOil.y, ss(0.7, 1, headIn));
      if (headOut > 0) {
        hp.copy(hOil).lerp(plateHead, ss(0.3, 1, headOut));
        hp.y = headOut < 0.3 ? mix(hOil.y, yRim, ss(0, 0.3, headOut)) : mix(yRim, plateHead.y, ss(0.65, 1, headOut));
      }
      if (t > 11.7 && t < 14.3) hp.y += Math.sin(t * 11) * 0.0015;
      F.pivot.position.copy(hp);
      F.pivot.rotation.set(0, 0, ss(0.65, 1, headOut) * 0.12);
      // colour: the head and tail fry honey-gold; the glossy ruby-amber glaze coats everything at the end
      const sauceK = K.kf(t, [[0, 0], [19.0, 0], [20.4, 1]]);
      const hFry = K.kf(t, [[0, 0], [11.7, 0], [15.0, 1]]);
      K.cookFish(F, hFry * 0.92, sauceK > 0 ? 0xd03a16 : 0xe4a23c, 0.55 + sauceK * 0.44, hFry * 0.82);
      K.cookFish(Fb, fryK * 0.92, sauceK > 0 ? 0xd03a16 : 0xe4a23c, 0.55 + sauceK * 0.44, fryK * 0.82);
      capCook(st.headCap, hFry, 0xe2a03c, hFry); capCook(bodyCap, 0, 0xffffff); capCook(tailCap, fryK, 0xe2a03c, fryK);
      if (sauceK > 0) { fl1.userData.colour(1, sauceK); fl2.userData.colour(1, sauceK); }
      /* ---------------- the knife ---------------- */
      const kw = K.kf(t, [[0, 0], [1.2, 0], [1.6, 1], [5.3, 1], [5.65, 0], [6.65, 0], [7.0, 1], [9.4, 1], [9.7, 0]]);
      let kp = null, kq = null;
      if (t < 3.0) {
        const down = K.kf(t, [[0, 0], [1.9, 0], [2.3, 1], [2.5, 1], [2.8, 0]]);
        const edgeY = mix(fishBase.y + h / 2 + 0.03, bt + 0.0006, down);
        kq = K.qOf(0, Math.PI / 2, 0);
        kp = V3(fishBase.x + headCut - 0.002, edgeY - 0.003, fishBase.z + Wd * 0.05 + 0.11 * 1.15);
      } else if (t < 5.6) {
        const pass = t < 4.3 ? 0 : 1;
        const u = pass === 0 ? K.smooth(3.2, 4.2, t) : K.smooth(4.4, 5.3, t);
        const y = fishBase.y + (pass === 0 ? 0.12 : -0.12) * h;
        const x = fishBase.x + mix(headCut, tailCut, u);
        const M = new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(-1, 0, 0), V3(0, 1, 0));
        kq = new THREE.Quaternion().setFromRotationMatrix(M);
        const off = V3(0.1, 0.0, 0).multiplyScalar(1.15).applyQuaternion(kq);
        kp = V3(x, y, fishBase.z).sub(off);
        kp.y = y;
      } else if (t < 6.2) {
        const M = new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(-1, 0, 0), V3(0, 1, 0));
        kq = new THREE.Quaternion().setFromRotationMatrix(M);
        kp = V3(fishBase.x + tailCut, fishBase.y - 0.12 * h, fishBase.z).sub(V3(0.1, 0, 0).multiplyScalar(1.15).applyQuaternion(kq));
      } else {
        const n = 12, u = cl((t - 7.0) / 2.3), i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i;
        const dirA = i < n / 2 ? 0.7 : -0.7;
        const down = Math.sin(Math.PI * cl(f * 1.25));
        const cx = fishBase.x + tailCut - Lf + ((i % (n / 2)) + 0.5) / (n / 2) * Lf;
        const cz = fishBase.z - Wf / 2;
        kq = K.qOf(0, Math.PI / 2 + dirA, 0);
        const off = V3(0.1, 0.0, 0).multiplyScalar(1.15).applyQuaternion(kq);
        kp = V3(cx, mix(bt + T + 0.02, bt + 0.0025, down), cz).sub(off);
      }
      if (kw > 0.001 && kp) {
        knife.position.lerpVectors(KN_REST, kp, cl(kw / 0.999));
        knife.position.y += bumpf(kw) * 0.05 * (kw < 0.999 ? 1 : 0);
        knife.quaternion.copy(KN_REST_Q).slerp(kq, cl(kw));
      } else { knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q); }
      /* ---------------- the oil, the spider, the ladle, the sauce ---------------- */
      oil.userData.flow(dt, t > 11.7 && t < 15.5 ? 3 : 1);
      fry.active = t < 11.6 ? 0.1 : t < 15.5 ? (t < 13 ? 1 : 0.75) : 0.2;
      fry.hole = t > 12.4 && t < 15.5 ? { x: Lf * 0.3, z: Wf * 0.4, rx: Lf * 0.55, rz: Wf * 1.1 } : null;
      fl.userData.tick(t, t < 15.8 ? 1.0 : 0.15);
      if (t > 11.6 && t < 15.5 && Math.random() < dt * 30) X.steam.emit(W.x + (Math.random() - 0.5) * oilR * 1.4, oilY + 0.02, W.z + (Math.random() - 0.5) * oilR, { size: 0.045, life: 2.2, drift: 0.05, alpha: 0.3, rise: 1.2, tint: 0xd6d0c4 });
      if (t > 11.6 && t < 15.3) for (let n2 = 0; n2 < 3; n2++) if (Math.random() < dt * 30) spit.spawn(W.x + (Math.random() - 0.5) * oilR, oilY + 0.004, W.z + (Math.random() - 0.5) * oilR, 0.01, { burst: 0.8, floor: 0.0 });
      // the spider under the body to carry it to the plate
      const sw = K.kf(t, [[0, 0], [15.0, 0], [15.4, 1], [16.3, 1], [16.6, 0]]);
      {
        const under = bodyG.localToWorld(V3(-Lf / 2, -h / 2 - (fl2.userData.sag || 0) - 0.004, -Wf / 4));
        if (t > 16.25) under.y += K.smooth(16.25, 16.6, t) * 0.055;
        K.placeTool(sp, under.add(V3(0, -sp.userData.floor, 0)), -2.2, V3(0, 0, 0));
        if (t > 15.8) K.placeToolOver(sp, (x, z) => vesselInnerY(platter, x, z), 0.0025);
        const at = sp.position.clone();
        sp.position.lerpVectors(SP_REST, at, sw); sp.position.y += bumpf(sw) * 0.06 * (sw < 1 ? 1 : 0);
      }
      // the ladle: oil over the fish in the pan, later the sauce over it on the plate
      const lw = K.kf(t, [[0, 0], [12.6, 0], [13.0, 1], [13.8, 1], [14.1, 0], [18.3, 0], [18.7, 1], [20.4, 1], [20.8, 0]]);
      ld.userData.fill.visible = false;
      sauceStream.set(V3(), V3(), 0, 0, dt);
      if (lw > 0.001) {
        let p, tip = 0;
        if (t < 15) {
          const scoop = V3(W.x - oilR * 0.5, oilY - 0.01, W.z + oilR * 0.5);
          const pour = bodyG.localToWorld(V3(-Lf * 0.3, 0.095, 0));
          const u = Math.sin(Math.PI * cl((t - 13.0) / 0.8));
          p = V3().lerpVectors(scoop, pour, u); tip = u > 0.7 ? (u - 0.7) / 0.3 : 0;
          ld.userData.fill.material.color.setHex(0xd8a040);
          ld.userData.fill.visible = u > 0.1 && tip < 0.8;
        } else {
          const scoop = V3(SAUCE.x, 0.03, SAUCE.z);
          const u = K.kf(t, [[18.7, 0], [19.0, 1]]);
          const along = K.smooth(19.0, 20.3, t);
          const pour = V3(plateBody.x - Lf * 0.5 + along * Lf * 1.0, pf + 0.13, PLATE.z);
          p = V3().lerpVectors(scoop, pour, u); tip = t > 19.0 && t < 20.3 ? 1 : 0;
          ld.userData.fill.material.color.setHex(0xc8301c);
          ld.userData.fill.visible = t < 20.2;
          if (tip > 0) {
            ld.updateMatrixWorld(true);
            const lip = ld.localToWorld(V3(-ld.userData.r * 0.95, 0, 0));
            sauceStream.set(lip, V3(-0.15, 0.05, 0), pf + 0.004, 0.9, 0);
          }
        }
        ld.position.lerpVectors(LD_REST, p, lw); ld.position.y += bumpf(lw) * 0.05 * (lw < 1 ? 1 : 0);
        ld.rotation.set(0, -0.6 * (1 - lw), tip * 1.1);
      } else { ld.position.copy(LD_REST); ld.rotation.set(0, -0.6, 0); }
      // the pool on the plate spreads from under the fish within the inner porcelain contour
      pool.visible = t > 19.1;
      { const k = Math.max(0.001, K.smooth(19.1, 20.6, t)); pool.scale.set(k * (poolRx0 / Math.max(1e-4, poolRz0)), 1, k); }
      pool.userData.flow(dt, 0.3);
      if (t > 19.0 && t < 21 && Math.random() < dt * 22) X.steam.emit(plateBody.x + (Math.random() - 0.5) * Lf, pf + 0.06, PLATE.z + (Math.random() - 0.5) * Wf * 2, { size: 0.04, life: 2.2, drift: 0.03, alpha: 0.3, rise: 1.1 });
      if (t > 16.4 && Math.random() < dt * 5) X.steam.emit(plateBody.x + (Math.random() - 0.5) * Lf, pf + 0.06, PLATE.z, { size: 0.035, life: 2.6, drift: 0.02, alpha: 0.16 });
      // pine nuts and peas, last: seated on the fried squirrel fillets or inner sauce pool
      if (!st.garnish && t > 20.2) {
        st.garnish = [];
        const topOf = (x, z) => {
          const rc = new THREE.Raycaster(V3(x, 1, z), V3(0, -1, 0));
          const hit = rc.intersectObjects([fl1, fl2, F.pivot, Fb.pivot], true)[0];
          if (hit) return hit.point.y;
          return Math.max(poolY, vesselInnerY(platter, x, z) ?? poolY);
        };
        const at = (spread) => () => {
          let x = plateBody.x - Lf * 0.48 + Math.random() * Lf * 0.98;
          let z = PLATE.z + (Math.random() - 0.5) * Wf * spread;
          const uE = Math.hypot((x - PLATE.x) / Math.max(0.04, poolRx0 * 0.88), (z - PLATE.z) / Math.max(0.03, poolRz0 * 0.88));
          if (uE > 1) { x = PLATE.x + (x - PLATE.x) / uE; z = PLATE.z + (z - PLATE.z) / uE; }
          return { p: V3(x, topOf(x, z) + 0.0012, z), t0: 20.5 + Math.random() * 0.5 };
        };
        st.garnish.push(scatter(root, 'pineNut', 'pineNut', 38, at(2.05), { fall: 0.12, lift: 0.0016, tilt: 0.32 }));
        st.garnish.push(scatter(root, 'pea', 'pea', 20, at(2.35), { fall: 0.12, lift: 0.0018, tilt: 0.25 }));
      }
      if (st.garnish) for (const g of st.garnish) g.userData.update(t);
      /* ---------------- starch dusting ---------------- */
      if (t > 9.9 && t < 10.9) for (let n2 = 0; n2 < 4; n2++) if (Math.random() < dt * 60) {
        const x = fishBase.x + tailCut - Lf + Math.random() * Lf, z = fishBase.z - Wf + Math.random() * Wf * 2;
        dust.spawn(x, bt + 0.14, z, 0.01, { vy: -0.05, floor: bt + T });
      }
      /* ---------------- the cook's hands ---------------- */
      X.hands.tool('R', knife, kw);
      if (t > 1.3 && t < 5.4) {
        const w = K.kf(t, [[1.3, 0], [1.7, 1], [5.0, 1], [5.4, 0]]);
        X.hands.onFish('L', t < 2.3 ? F : Fb, 0.12, 0.05, Math.PI - 0.2, w, bt);
      }
      const bw = K.kf(t, [[0, 0], [5.9, 0], [6.2, 1], [6.9, 1], [7.1, 0]]);
      if (bw > 0.01) X.hands.pinch('L', bone.position.clone().add(V3(0, 0.016, 0)), Math.PI - 0.4, bw, V3(-0.32, 0.15, 0.93).normalize());
      const s1 = K.kf(t, [[0, 0], [9.6, 0], [9.9, 1], [10.9, 1], [11.1, 0]]);
      if (s1 > 0.01) X.hands.pinch('R', V3(fishBase.x + tailCut - Lf * (0.3 + 0.4 * K.smooth(9.9, 10.9, t)), bt + 0.15, fishBase.z - Wf * 0.3), Math.PI - 0.3, s1);
      const hw = K.kf(t, [[0, 0], [10.9, 0], [11.15, 1], [11.65, 1], [11.9, 0]]);
      if (hw > 0.01) X.hands.pinch('R', F.pivot.localToWorld(V3(headCutRaw - 0.02 / sFit, FI.h * 0.5 + 0.008 / sFit, -FI.w * 0.2)), Math.PI - 0.2, hw, V3(-0.3, 0.15, 0.94).normalize());
      const hw2 = K.kf(t, [[0, 0], [14.1, 0], [14.32, 1], [14.88, 1], [15.0, 0]]);
      if (hw2 > 0.01) X.hands.pinch('R', F.pivot.localToWorld(V3(headCutRaw - 0.02 / sFit, FI.h * 0.5 + 0.008 / sFit, -FI.w * 0.2)), Math.PI - 0.2, hw2, V3(-0.3, 0.15, 0.94).normalize());
      const tw = K.kf(t, [[0, 0], [11.4, 0], [11.7, 1], [14.2, 1], [14.5, 0]]);
      if (tw > 0.01) X.hands.pinch('L', bodyG.localToWorld(V3(0.035, h * 0.2, 0)), Math.PI - 0.5, tw);
      X.hands.tool('R', sp, sw);
      X.hands.tool('R', ld, lw);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ knives */

/* a 柳刃 (yanagiba): a long narrow single-bevel blade for raw fish, a ho-wood handle with a dark
   horn ferrule. Like the chef's knife: heel at the origin, the blade along +x, edge at y = 0. */
function yanagiba(len = 0.27) {
  const g = new THREE.Group(); g.name = 'yanagiba';
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(len * 0.9, 0.0015); sh.quadraticCurveTo(len * 0.98, 0.004, len, 0.012);
  sh.lineTo(len * 0.9, 0.03); sh.lineTo(0.004, 0.034); sh.lineTo(0, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0024, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0004, bevelSegments: 2, curveSegments: 12 }), fm('bladeSteel'));
  blade.position.z = -0.0012; blade.castShadow = true; g.add(blade);
  // the hamon line, the bright polished bevel along the edge
  const bev = new THREE.Mesh(new THREE.BoxGeometry(len * 0.92, 0.006, 0.0026), fm('steelPol'));
  bev.position.set(len * 0.46, 0.004, 0); g.add(bev);
  addM(g, new THREE.CylinderGeometry(0.0115, 0.0115, 0.022, 8), new THREE.MeshPhysicalMaterial({ color: 0x14100e, roughness: 0.25, clearcoat: 0.9 }), -0.012, 0.017, 0).rotation.z = Math.PI / 2;
  const handle = addM(g, new THREE.CylinderGeometry(0.0115, 0.0105, 0.13, 8), new THREE.MeshPhysicalMaterial({ color: 0xc8b080, roughness: 0.6, clearcoat: 0.15 }), -0.088, 0.017, 0);
  handle.rotation.z = Math.PI / 2; handle.scale.set(1, 1, 0.82);
  g.userData.handle = { c: V3(-0.085, 0.017, 0), axis: V3(1, 0, 0), up: V3(0, 0.35, 1).normalize(), r: 0.011, kind: 'knife' };
  g.userData.len = len; g.userData.cut = 0.06;
  return g;
}
/* a Chinese cleaver: a tall rectangular blade, a round wooden handle */
function cleaver() {
  const g = new THREE.Group(); g.name = 'cleaver';
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(0.2, 0); sh.quadraticCurveTo(0.206, 0.045, 0.2, 0.095); sh.lineTo(0.012, 0.095); sh.lineTo(0, 0.07); sh.lineTo(0, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0028, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0005, bevelSegments: 2, curveSegments: 10 }), fm('bladeSteel'));
  blade.position.z = -0.0014; blade.castShadow = true; g.add(blade);
  // the darker forged spine band
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.016, 0.0034), new THREE.MeshPhysicalMaterial({ color: 0x2a2c30, roughness: 0.5, metalness: 0.8 }));
  sp.position.set(0.105, 0.087, 0); g.add(sp);
  const handle = addM(g, new THREE.CylinderGeometry(0.0125, 0.0135, 0.12, 14), fm('woodGrip'), -0.064, 0.075, 0);
  handle.rotation.z = Math.PI / 2 - 0.06;
  addM(g, new THREE.CylinderGeometry(0.0138, 0.0138, 0.012, 14), fm('steelPol'), -0.008, 0.076, 0).rotation.z = Math.PI / 2;
  g.userData.handle = { c: V3(-0.066, 0.075, 0), axis: V3(1, 0, 0), up: V3(0, 0.3, 1).normalize(), r: 0.013, kind: 'knife' };
  g.userData.cut = 0.12;
  return g;
}

/* ------------------------------------------------------------------ 刺身: sashimi */

/* the flesh of each fish cut raw: tuna a deep red, salmon orange with white fat in chevrons,
   a white fish pale and nearly clear with its skin seared pink at the top edge */
const RAW = {
  bluefin: { c: '#be1f30', c2: '#9a1424', line: 'rgba(255,232,236,0.48)', skin: null, fat: 0.32 },
  skipjack: { c: '#8e1a20', c2: '#6e1015', line: 'rgba(225,160,160,0.34)', skin: '#687886', fat: 0.12 },
  yellowtail: { c: '#f2cfc0', c2: '#e4b2a2', line: 'rgba(255,250,246,0.82)', skin: '#cfa666', blood: '#8a1e20', fat: 0.56 },
  giant: { c: '#b81d30', c2: '#941222', line: 'rgba(255,228,232,0.46)', skin: null, fat: 0.36 },
  marlin: { c: '#ec8c8a', c2: '#dc6e6c', line: 'rgba(255,238,238,0.58)', skin: null, fat: 0.22 },
  salmon: { c: '#f67f48', c2: '#ea6630', line: 'rgba(255,248,240,0.96)', skin: '#98a6b4', fat: 0.92 },
  trout: { c: '#f48c64', c2: '#e4724a', line: 'rgba(255,245,236,0.88)', skin: '#94967c', fat: 0.65 },
  rainbow: { c: '#f48c64', c2: '#e4724a', line: 'rgba(255,245,236,0.88)', skin: '#9ea698', fat: 0.65 },
  browntrout: { c: '#f09870', c2: '#de7e56', line: 'rgba(255,245,236,0.84)', skin: '#948462', fat: 0.55 },
  char: { c: '#f47c58', c2: '#e06240', line: 'rgba(255,245,236,0.84)', skin: '#788070', fat: 0.55 },
  seabream: { c: '#faf0ea', c2: '#efd8ce', line: 'rgba(255,255,255,0.88)', skin: '#e88284', fat: 0.28 },
  grouper: { c: '#f8efe8', c2: '#ecdcd2', line: 'rgba(255,255,255,0.85)', skin: '#968878', fat: 0.28 },
  mackerel: { c: '#ecc0b2', c2: '#da9e90', line: 'rgba(255,246,242,0.68)', skin: '#567892', fat: 0.45 }
};
function rawMaps(id) {
  const R = RAW[id] || RAW.salmon;
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const cb = document.createElement('canvas'); cb.width = W; cb.height = H;
  const gb = cb.getContext('2d');
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, W, H);

  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, R.c); bg.addColorStop(0.55, R.c2 || R.c); bg.addColorStop(1, R.c);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // Translucent longitudinal muscle cell grain
  for (let i = 0; i < 140; i++) {
    const yy = Math.random() * H;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(120,24,24,0.05)';
    g.fillRect(0, yy, W, 0.8 + Math.random() * 3.2);
  }
  // Curved pearlescent-white myomere collagen marbling (wide natural 5-6 band spacing across slice, never pinstripes!)
  g.lineCap = 'round'; gb.lineCap = 'round';
  for (let x = -110; x < W + 110; x += 78 + Math.random() * 24) {
    const lw = 2.4 + R.fat * 7.5 + Math.random() * R.fat * 3.0;
    g.strokeStyle = R.line;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + 55, H * 0.28, x + 88, H * 0.62, x + 28, H);
    g.stroke();

    gb.strokeStyle = 'rgba(232,232,232,0.65)';
    gb.lineWidth = lw * 1.15;
    gb.beginPath();
    gb.moveTo(x, 0);
    gb.bezierCurveTo(x + 55, H * 0.28, x + 88, H * 0.62, x + 28, H);
    gb.stroke();
  }
  if (R.blood) {
    const blG = g.createLinearGradient(0, H * 0.72, 0, H * 0.94);
    blG.addColorStop(0, 'rgba(138,30,32,0)');
    blG.addColorStop(0.5, R.blood);
    blG.addColorStop(1, 'rgba(138,30,32,0)');
    g.fillStyle = blG; g.fillRect(0, H * 0.72, W, H * 0.22);
  }
  if (R.skin) {
    g.fillStyle = R.skin; g.fillRect(0, 0, W, 11);
    g.fillStyle = 'rgba(255,252,248,0.68)'; g.fillRect(0, 11, W, 5);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(cb); bumpMap.colorSpace = THREE.NoColorSpace; bumpMap.anisotropy = 4;
  return { map, bumpMap };
}

/* Crisp yanagiba chef-knife sashimi slice (厚切柳刃斜角刺身): soft bevelled edges, organic belly-to-back
   taper, and gentle moist drape over crushed ice (never sharp 90-degree brick corners!) */
function sashimiSliceGeo(th, hgt, wid) {
  const g = roundBox(th, hgt, wid, 6, 0.20);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const uy = y / Math.max(1e-5, hgt) + 0.5;
    const uz = z / Math.max(1e-5, wid);
    // Yanagiba single-bevel bias slant + naturalloin taper toward belly tip
    x += (uy - 0.5) * th * 0.24;
    const loinTaper = 1 - 0.22 * ss(0.15, 0.5, uz);
    y *= loinTaper;
    y -= (uz * uz) * hgt * 0.14;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/* Faceted sparkling crushed-ice bed (晶莹碎冰山): luminous snow-frost opaque core (so transmission
   never sees dark grey slate underneath!) + 420 sparkling crystal-blue & icy-white faceted ice shards */
function iceMound(r, h) {
  const g = new THREE.Group();
  const coreGeo = new THREE.SphereGeometry(1, 32, 14, 0, TAU, 0, Math.PI / 2);
  {
    const cp = coreGeo.attributes.position, cuv = coreGeo.attributes.uv;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
      const crag = 1 + 0.06 * Math.sin(x * 19 + z * 17) + 0.04 * Math.cos(x * 31 - z * 29);
      cp.setXYZ(i, x * crag, y * crag, z * crag);
      cuv.setXY(i, 0.5 + x * 0.5, 0.5 + z * 0.5);
    }
    cuv.needsUpdate = true;
    coreGeo.computeVertexNormals();
  }
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff0ff, emissive: new THREE.Color(0x162836), emissiveIntensity: 0.40,
    roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.38,
    normalScale: new THREE.Vector2(0.95, 0.95)
  });
  applyCustomMap(coreMat, 'map', PACK_K_MAPS.cookIceCrushedAlbedo, {
    repeat: [2.2, 1.8],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xf4faff); }
  });
  applyCustomMap(coreMat, 'normalMap', PACK_K_MAPS.cookIceCrushedNormal, {
    repeat: [2.2, 1.8],
    srgb: false
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.scale.set(r * 0.94, h * 0.84, r * 0.94); core.receiveShadow = true; g.add(core);

  const chipM = new THREE.MeshPhysicalMaterial({
    color: 0xf4faff, emissive: new THREE.Color(0x102232), emissiveIntensity: 0.25,
    roughness: 0.04, transmission: 0.32, thickness: 0.005,
    ior: 1.31, clearcoat: 1, clearcoatRoughness: 0.01, specularIntensity: 1, envMapIntensity: 1.65,
    normalScale: new THREE.Vector2(0.75, 0.75)
  });
  applyCustomMap(chipM, 'map', PACK_K_MAPS.cookIceCrushedAlbedo, {
    repeat: [1.05, 1.05],
    srgb: true
  });
  applyCustomMap(chipM, 'normalMap', PACK_K_MAPS.cookIceCrushedNormal, {
    repeat: [1.05, 1.05],
    srgb: false
  });
  const shardA = new THREE.OctahedronGeometry(1, 0);
  const shardB = new THREE.IcosahedronGeometry(1, 0);
  const nA = 240, nB = 180;
  const imA = new THREE.InstancedMesh(shardA, chipM, nA);
  const imB = new THREE.InstancedMesh(shardB, chipM, nB);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const populate = (im, cnt, seed) => {
    for (let i = 0; i < cnt; i++) {
      const a = (i * 2.39996 + seed) % TAU, rr = Math.sqrt((i + 0.35) / cnt);
      const y = h * Math.sqrt(Math.max(0, 1 - rr * rr * 0.92)) * 0.84 + Math.random() * 0.0032;
      const s = 0.0026 + Math.pow(Math.random(), 1.4) * 0.0046;
      q.setFromEuler(e.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU));
      m.compose(V3(Math.cos(a) * r * rr, y, Math.sin(a) * r * rr), q, V3(s * (0.8 + Math.random() * 0.6), s * (0.55 + Math.random() * 0.5), s * (0.75 + Math.random() * 0.65)));
      im.setMatrixAt(i, m);
    }
    im.castShadow = true; im.receiveShadow = true; im.userData.noClip = true;
    g.add(im);
  };
  populate(imA, nA, 0.1);
  populate(imB, nB, 1.7);
  return g;
}

/* Sculpted green Ooba shiso leaf (大叶紫苏): deep sawtooth serrations, 3D midrib cupping,
   and 512x512 botanical vein relief + translucency */
let _shisoMaps = null;
function shisoMaps() {
  if (_shisoMaps) return _shisoMaps;
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const cb = document.createElement('canvas'); cb.width = cb.height = S;
  const gb = cb.getContext('2d');

  const bg = g.createRadialGradient(S * 0.42, S * 0.5, S * 0.05, S * 0.5, S * 0.5, S * 0.55);
  bg.addColorStop(0, '#4ea02e'); bg.addColorStop(0.65, '#3b8422'); bg.addColorStop(1, '#2d6c19');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);

  // Subtle botanical cell mottling
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 6 + Math.random() * 18;
    g.fillStyle = i % 2 ? 'rgba(130,205,75,0.08)' : 'rgba(28,72,14,0.08)';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // Primary midrib & branching arcuate secondary + tertiary veins
  g.lineCap = 'round'; gb.lineCap = 'round';
  g.strokeStyle = 'rgba(196,238,142,0.82)'; g.lineWidth = 4.5;
  g.beginPath(); g.moveTo(0, S * 0.5); g.lineTo(S * 0.96, S * 0.5); g.stroke();
  gb.strokeStyle = '#dcdcdc'; gb.lineWidth = 5.5;
  gb.beginPath(); gb.moveTo(0, S * 0.5); gb.lineTo(S * 0.96, S * 0.5); gb.stroke();

  for (let k = 0; k < 8; k++) {
    const x0 = S * (0.10 + k * 0.105);
    const reachX = x0 + S * (0.16 - k * 0.008);
    const spanY = S * (0.40 * Math.sin(Math.PI * ((k + 1) / 9.2)));
    for (const sgn of [-1, 1]) {
      g.strokeStyle = 'rgba(186,232,132,0.68)'; g.lineWidth = 2.4 - k * 0.14;
      g.beginPath(); g.moveTo(x0, S * 0.5); g.quadraticCurveTo(x0 + S * 0.07, S * 0.5 + sgn * spanY * 0.55, reachX, S * 0.5 + sgn * spanY); g.stroke();
      gb.strokeStyle = '#cfcfcf'; gb.lineWidth = 3.0 - k * 0.15;
      gb.beginPath(); gb.moveTo(x0, S * 0.5); gb.quadraticCurveTo(x0 + S * 0.07, S * 0.5 + sgn * spanY * 0.55, reachX, S * 0.5 + sgn * spanY); gb.stroke();
      // Fine tertiary veinlets
      for (let t = 1; t <= 3; t++) {
        const u = t / 4;
        const vx = mix(x0, reachX, u), vy = S * 0.5 + sgn * spanY * Math.pow(u, 0.85);
        g.strokeStyle = 'rgba(176,224,124,0.38)'; g.lineWidth = 1.0;
        g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx + 16, vy + sgn * 18); g.stroke();
      }
    }
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.userData.shared = true;
  const bumpMap = new THREE.CanvasTexture(cb); bumpMap.colorSpace = THREE.NoColorSpace; bumpMap.anisotropy = 4; bumpMap.userData.shared = true;
  _shisoMaps = { map, bumpMap };
  return _shisoMaps;
}

export function shisoLeaf(s = 0.06) {
  const sh = new THREE.Shape();
  const N = 56, pts = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = u * Math.PI;
    // Broad cordate base tapering to an acuminate tip, with sharp botanical sawtooth serrations
    const tooth = (i > 2 && i < N - 2) ? (1 + 0.085 * ((i % 2) ? 1 : -0.65)) : 1;
    const env = Math.sin(a) * (0.64 + 0.42 * Math.sin(a * 0.85)) * (1 - 0.22 * Math.pow(u, 2.2));
    pts.push([(u - 0.48) * 1.02, env * 0.44 * tooth]);
  }
  sh.moveTo(pts[0][0], 0);
  for (const [x, y] of pts) sh.lineTo(x, y);
  for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(pts[i][0], -pts[i][1]);
  sh.closePath();
  const geo = new THREE.ShapeGeometry(sh, 8);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    // Natural midrib V-cupping, gentle arch along length, and ruffled serrated edge
    const cup = Math.abs(y) * 0.11 + (y * y) * 0.52;
    const arch = -Math.pow(x + 0.05, 2) * 0.14 + Math.sin(y * 28) * 0.008 * Math.abs(y);
    p.setZ(i, cup + arch);
    uv.setXY(i, cl(x + 0.5, 0.01, 0.99), cl(y / 0.92 + 0.5, 0.01, 0.99));
  }
  geo.scale(s, s, s); geo.rotateX(-Math.PI / 2); geo.computeVertexNormals();
  const sm = shisoMaps();
  const m = new THREE.MeshPhysicalMaterial({
    map: sm.map, bumpMap: sm.bumpMap, bumpScale: 0.0009,
    roughness: 0.34, clearcoat: 0.52, clearcoatRoughness: 0.22,
    transmission: 0.16, thickness: 0.0008,
    side: THREE.DoubleSide, sheen: 0.48, sheenColor: new THREE.Color(0xd2ff9e)
  });
  const grp = new THREE.Group();
  const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true;
  grp.add(o);
  // Delicate short green petiole stem at the cordate notch
  const stem = tubeM([V3(-0.48 * s, 0.0004, 0), V3(-0.58 * s, -0.0012, 0.001)], s * 0.014, m, 6, 5);
  stem.userData.noClip = true;
  grp.add(stem);
  return grp;
}

/* High-detail translucent lemon slice wheel (鲜切柠檬片): radial juice vesicles, ivory pith & zesty rind */
let _lemonMaps = null;
function lemonWheelMaps() {
  if (_lemonMaps) return _lemonMaps;
  const S = 256, C = S / 2;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const cb = document.createElement('canvas'); cb.width = cb.height = S;
  const xb = cb.getContext('2d');
  xb.fillStyle = '#808080'; xb.fillRect(0, 0, S, S);

  // Outer zesty yellow rind + soft white albedo pith
  x.fillStyle = '#f2c81c'; x.beginPath(); x.arc(C, C, C, 0, TAU); x.fill();
  x.fillStyle = '#fcf6e4'; x.beginPath(); x.arc(C, C, C * 0.90, 0, TAU); x.fill();
  xb.fillStyle = '#dcdcdc'; xb.beginPath(); xb.arc(C, C, C * 0.90, 0, TAU); xb.fill();

  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU + 0.055, a1 = ((i + 1) / segs) * TAU - 0.055;
    const pg = x.createRadialGradient(C, C, C * 0.08, C, C, C * 0.83);
    pg.addColorStop(0, '#fff4a8'); pg.addColorStop(0.55, '#f8dc48'); pg.addColorStop(1, '#edc224');
    x.fillStyle = pg;
    x.beginPath(); x.moveTo(C, C); x.arc(C, C, C * 0.83, a0, a1); x.closePath(); x.fill();
    xb.fillStyle = '#686868';
    xb.beginPath(); xb.moveTo(C, C); xb.arc(C, C, C * 0.82, a0, a1); xb.closePath(); xb.fill();
    // Translucent radial juice vesicles (果肉汁胞)
    for (let v = 0; v < 22; v++) {
      const av = mix(a0 + 0.03, a1 - 0.03, Math.random());
      const rv = mix(C * 0.16, C * 0.76, Math.sqrt(Math.random()));
      x.strokeStyle = v % 2 ? 'rgba(255,252,210,0.55)' : 'rgba(222,172,18,0.35)';
      x.lineWidth = 1.4;
      x.beginPath();
      x.moveTo(C + Math.cos(av) * (rv - 5), C + Math.sin(av) * (rv - 5));
      x.lineTo(C + Math.cos(av) * (rv + 5), C + Math.sin(av) * (rv + 5));
      x.stroke();
      xb.strokeStyle = 'rgba(165,165,165,0.45)'; xb.lineWidth = 1.4;
      xb.beginPath();
      xb.moveTo(C + Math.cos(av) * (rv - 4), C + Math.sin(av) * (rv - 4));
      xb.lineTo(C + Math.cos(av) * (rv + 4), C + Math.sin(av) * (rv + 4));
      xb.stroke();
    }
  }
  // Central ivory columella core
  x.fillStyle = '#fcf8ea'; x.beginPath(); x.arc(C, C, C * 0.09, 0, TAU); x.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.userData.shared = true;
  const bumpMap = new THREE.CanvasTexture(cb); bumpMap.colorSpace = THREE.NoColorSpace; bumpMap.userData.shared = true;
  _lemonMaps = { map, bumpMap };
  return _lemonMaps;
}

export function lemonSlice(r = 0.022) {
  const g = new THREE.Group();
  const lm = lemonWheelMaps();
  const face = new THREE.MeshPhysicalMaterial({
    map: lm.map, bumpMap: lm.bumpMap, bumpScale: 0.0006,
    roughness: 0.18, clearcoat: 0.94, clearcoatRoughness: 0.06,
    transmission: 0.28, thickness: 0.0035, ior: 1.35
  });
  const rind = new THREE.MeshPhysicalMaterial({ color: 0xefc622, roughness: 0.38, clearcoat: 0.65, clearcoatRoughness: 0.2 });
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.0036, 36), [rind, face, face]);
  o.castShadow = true; g.add(o);
  return g;
}

/* Freshly sharkskin-grated pale-green hon-wasabi mound (现磨本山葵泥) */
let _wasabiMaps = null;
function wasabiMound(r = 0.0095, h = 0.0115) {
  if (!_wasabiMaps) {
    const S = 128;
    const ca = document.createElement('canvas'); ca.width = ca.height = S;
    const ga = ca.getContext('2d');
    const cb = document.createElement('canvas'); cb.width = cb.height = S;
    const gb = cb.getContext('2d');
    ga.fillStyle = '#9ec458'; ga.fillRect(0, 0, S, S);
    gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * S, y = Math.random() * S, rr = 1.0 + Math.random() * 2.4;
      ga.fillStyle = i % 3 === 0 ? 'rgba(196,228,132,0.45)' : i % 3 === 1 ? 'rgba(124,164,58,0.42)' : 'rgba(218,240,168,0.32)';
      ga.beginPath(); ga.ellipse(x, y, rr * 1.3, rr * 0.8, Math.random() * TAU, 0, TAU); ga.fill();
      const bv = i % 2 ? 215 : 55;
      gb.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
      gb.beginPath(); gb.arc(x, y, rr, 0, TAU); gb.fill();
    }
    const map = new THREE.CanvasTexture(ca); map.colorSpace = THREE.SRGBColorSpace; map.userData.shared = true;
    const bumpMap = new THREE.CanvasTexture(cb); bumpMap.colorSpace = THREE.NoColorSpace; bumpMap.userData.shared = true;
    _wasabiMaps = { map, bumpMap };
  }
  const geo = new THREE.SphereGeometry(1, 28, 16, 0, TAU, 0, Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Tapered hand-pinched conical dome with fine grated-rhizome paste texture
    const cone = 1 - 0.30 * Math.pow(y, 1.4);
    const grain = 1 + 0.065 * Math.sin(x * 19 + z * 17) + 0.045 * Math.cos(y * 23 - x * 13);
    p.setXYZ(i, x * r * cone * grain, Math.pow(y, 0.85) * h * grain, z * r * 0.92 * cone * grain);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xa4c85e, map: _wasabiMaps.map, bumpMap: _wasabiMaps.bumpMap, bumpScale: 0.0008,
    roughness: 0.68, clearcoat: 0.30, clearcoatRoughness: 0.32,
    sheen: 0.38, sheenColor: new THREE.Color(0xdcf4a4)
  });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true; m.userData.noClip = true;
  return m;
}

RECIPES.sashimi = (L, FI, K, kitchen) => {
  const sRatio = Math.min(1, 0.54 / Math.max(0.2, L), 0.22 / Math.max(0.06, FI.w || L * 0.26));
  const effL = L * sRatio, h = FI.h * sRatio, Wd = FI.w * sRatio;
  const id = FI.c && FI.c.id;
  const root = room(K, kitchen);
  const BOARD = V3(-0.36, 0, 0.11);
  const board = K.cuttingBoard(Math.max(effL, 0.48)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.48) * 0.5, bHalfD = (board.userData.d || 0.30) * 0.5;
  // the whole fish lies at the back of the board while a block is taken from its loin
  const fishAt = V3(BOARD.x - 0.015, bt + h / 2, BOARD.z - Math.min(0.075, bHalfD * 0.24));
  // the block (saku): a clean rectangle of loin; its size from the fish, as a cook would cut it
  const sakuL = cl(effL * 0.34, 0.1, 0.21), sakuH = cl(h * 0.52, 0.016, 0.032), sakuW = cl(Wd * 0.36, 0.035, 0.066);
  const nS = Math.max(6, Math.min(10, Math.floor(sakuL / 0.011)));
  const sT = sakuL / nS;
  const rawKey = RAW[id] ? id : (FI.look === 'salmon' ? 'salmon' : FI.look);
  const rm = rawMaps(rawKey);
  const isSalmonid = rawKey === 'salmon' || rawKey === 'trout' || rawKey === 'rainbow' || rawKey === 'browntrout' || rawKey === 'char';
  const sashimiMapFile = isSalmonid ? PACK_K_MAPS.cookFleshSalmon : PACK_K_MAPS.cookFleshSashimi;
  const sashimiTint = isSalmonid
    ? 0xffffff
    : (rawKey === 'bluefin' || rawKey === 'giant') ? 0xd22a3a
      : rawKey === 'skipjack' ? 0xa6262e
        : rawKey === 'marlin' ? 0xf29a98
          : 0xfffaf6;
  const fleshM = new THREE.MeshPhysicalMaterial({
    map: rm.map, bumpMap: rm.bumpMap, bumpScale: 0.00055,
    roughness: 0.20, clearcoat: 0.85, clearcoatRoughness: 0.06,
    transmission: 0.18, thickness: 0.008, ior: 1.38,
    sheen: 0.35, sheenColor: new THREE.Color(0xffece4)
  });
  applyCustomMap(fleshM, 'map', sashimiMapFile, {
    repeat: [1.15, 0.85],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(sashimiTint); }
  });
  applyCustomMap(fleshM, 'bumpMap', sashimiMapFile, {
    repeat: [1.15, 0.85],
    srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.00062; }
  });
  const sliceGeo = sashimiSliceGeo(sT * 0.98, sakuH, sakuW);
  const slices = [];
  for (let i = 0; i < nS; i++) {
    const m = new THREE.Mesh(sliceGeo, fleshM);
    m.castShadow = true; m.receiveShadow = true;
    m.userData.clipFood = 'slice';
    const g = new THREE.Group(); g.add(m); m.position.y = sakuH / 2;
    g.name = 'slice'; root.add(g); slices.push(g);
  }
  const SAKU = V3(BOARD.x + 0.06, bt, BOARD.z + 0.055);
  const knife = yanagiba(cl(effL * 0.6, 0.24, 0.29)); root.add(knife);
  // Rest yanagiba cleanly on the counter in front of the hinoki board so its 11.5mm horn ferrule & blade never touch wood or stone
  const KN_REST = V3(BOARD.x - 0.12, 0.0125, BOARD.z + bHalfD + 0.135);
  const KN_REST_Q = K.qOf(-Math.PI / 2, 0.05, 0);
  void bHalfW;
  // the plate: slate at the five-star pass, blue-and-white porcelain elsewhere
  const PLATE = V3(0.36, 0, 0.28);
  let plateTop, plateSurf;
  if (kitchen === 'taomilao') {
    const sl = K.slateTile(0.34, 0.22); sl.position.copy(PLATE); root.add(sl);
    plateTop = 0.012;
    plateSurf = () => 0.012;
  } else {
    const pl = K.plate(0.15); pl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); pl.position.copy(PLATE); root.add(pl);
    plateTop = vesselInnerY(pl, PLATE.x, PLATE.z) ?? 0.0075;
    plateSurf = (x, z) => vesselInnerY(pl, x, z) ?? plateTop;
  }
  const ice = iceMound(0.075, 0.03); ice.position.set(PLATE.x + 0.02, plateTop, PLATE.z - 0.01); ice.scale.set(1.25, 1, 0.8); root.add(ice);
  const iceTop = (x, z) => {
    const dx = (x - ice.position.x) / (0.075 * 1.25), dz = (z - ice.position.z) / (0.075 * 0.8);
    const r2 = dx * dx + dz * dz;
    const base = plateSurf(x, z);
    return r2 < 1 ? Math.max(base, plateTop + 0.03 * Math.sqrt(1 - r2)) : base;
  };
  const leaf = shisoLeaf(0.088);
  leaf.position.set(PLATE.x + 0.016, iceTop(PLATE.x + 0.016, PLATE.z - 0.024) + 0.004, PLATE.z - 0.024);
  leaf.rotation.set(0.32, 0.25, -0.08); leaf.userData.noClip = true; root.add(leaf);
  // Cohesive dome nest of crisp translucent daikon threads (萝卜丝) seated flush on the plate/ice
  const daikon = new THREE.Group(); daikon.userData.noClip = true; root.add(daikon);
  const daikonM = new THREE.MeshPhysicalMaterial({ color: 0xfcfcf8, roughness: 0.20, clearcoat: 0.72, transmission: 0.42, thickness: 0.0014, ior: 1.36 });
  for (let i = 0; i < 68; i++) {
    const a = i * 2.399, frac = (i + 0.5) / 68, r = Math.sqrt(frac) * 0.020;
    const dx = PLATE.x - 0.072 + Math.cos(a) * r, dz = PLATE.z - 0.036 + Math.sin(a) * r;
    const domeH = (1 - frac * 0.72) * 0.011 * ((i % 4) / 3);
    const t2 = tubeM([V3(0, 0, 0), V3(0.01, 0.0045, 0.003), V3(0.021, 0.0015, -0.002)].map((p) => p.applyAxisAngle(V3(0, 1, 0), a * 1.7)), 0.00056, daikonM, 8, 5);
    t2.position.set(dx, plateSurf(dx, dz) + 0.0008 + domeH, dz);
    daikon.add(t2);
  }
  const wasabiX = PLATE.x + 0.1, wasabiZ = PLATE.z + 0.05;
  const wasabi = wasabiMound(0.0098, 0.0118);
  wasabi.position.set(wasabiX, plateSurf(wasabiX, wasabiZ), wasabiZ); root.add(wasabi);
  // Lemon slice seated on the front-right border so handR sets it down without crossing over sashimi slices
  const lemX = PLATE.x + 0.112, lemZ = PLATE.z + 0.012, lemTilt = 0.8;
  const lemon = lemonSlice(0.02);
  lemon.position.set(lemX, plateSurf(lemX, lemZ) + Math.sin(lemTilt) * 0.02 + 0.0008, lemZ);
  lemon.rotation.set(lemTilt, 0.35, 0); lemon.userData.noClip = true; root.add(lemon);
  const soyDish = K.deepBowl(0.035); soyDish.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); soyDish.position.set(PLATE.x + 0.2, 0, PLATE.z + 0.06); root.add(soyDish);
  const soy = K.liquid(0.028, { color: 0x1a0804, opacity: 0.95, rough: 0.02, env: 0.8, depth: 0.01 }); soy.position.set(PLATE.x + 0.2, 0.022, PLATE.z + 0.06); soy.userData.noClip = true; root.add(soy);
  const D = 19;
  const onPlate = (i) => {
    const u = i / Math.max(1, nS - 1);
    const x = PLATE.x - 0.04 + u * 0.088, z = PLATE.z + 0.02 - u * 0.024;
    const yIce = Math.max(iceTop(x, z), iceTop(x, z - sakuW * 0.36), iceTop(x, z + sakuW * 0.36));
    return { p: V3(x, yIce + 0.0022, z), lean: 0.95 };
  };
  const st = {
    look: kitchen, group: root, duration: D,
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.9, fov: 40 },
      { t: 1.4, at: [fishAt.x, 0.05, fishAt.z], az: -6, el: 44, d: 0.58, fov: 31 },
      { t: 4.0, at: [SAKU.x, 0.04, SAKU.z], az: 4, el: 44, d: 0.46, fov: 30 },
      { t: 6.0, at: [SAKU.x + 0.03, 0.02, SAKU.z - 0.02], az: -24, el: 52, d: 0.36, fov: 29 },
      { t: 10.5, at: [SAKU.x + 0.05, 0.02, SAKU.z - 0.02], az: -32, el: 46, d: 0.34, fov: 29 },
      { t: 12.6, at: [(SAKU.x + PLATE.x) / 2, 0.06, (SAKU.z + PLATE.z) / 2], az: 6, el: 40, d: 0.7, fov: 31 },
      { t: 14.6, at: [PLATE.x, 0.03, PLATE.z], az: -4, el: 38, d: 0.44, fov: 30 },
      { t: 17.0, at: [PLATE.x, 0.025, PLATE.z], az: 10, el: 24, d: 0.36, fov: 29 },
      { t: 26.0, at: [PLATE.x, 0.025, PLATE.z], az: -8, el: 20, d: 0.34, fov: 29 }
    ],
    focus(t) { return t < 3.6 ? V3(fishAt.x, bt + 0.02, fishAt.z) : t < 12.0 ? V3(SAKU.x, bt + 0.015, SAKU.z) : V3(PLATE.x, plateTop + 0.02, PLATE.z); },
    init(F) {
      fitFishInSpan(F, (board.userData.w || 0.48) * 0.86, bHalfD * 1.12);
      st.fishAt = boardRestPos(F, fishAt.x, bt, fishAt.z, 0.0006);
      F.pivot.position.copy(st.fishAt);
      knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q);
      F.CU.carve.value = 0;
    },
    anim(t, dt, X) {
      const F = X.F, fs = F._fitScale || F.pivot.scale.x || 1;
      const fBase = st.fishAt || fishAt;
      // ---- the loin comes off the fish: the knife along the back, the block lifted out
      F.CU.carve.value = K.kf(t, [[0, 0], [1.8, 0], [3.4, 0.7]]);
      const out = K.kf(t, [[0, 0], [3.4, 0], [4.2, 1]]);
      const fromFish = V3(fBase.x - F.len * fs * 0.05, fBase.y + F.h * fs * 0.34, fBase.z + F.w * fs * 0.16);
      const cutT = (i) => 5.2 + (nS - 1 - i) * 0.62;
      for (let i = 0; i < nS; i++) {
        const s = slices[i];
        s.visible = t > 3.68;
        const home = SAKU.clone().add(V3(-sakuL / 2 + (i + 0.5) * sT, 0.0004, 0));
        const p = V3().lerpVectors(fromFish.clone().add(V3(-sakuL / 2 + (i + 0.5) * sT, 0, 0)), home, out);
        p.y += bumpf(out) * 0.065;
        let rz = 0;
        const c0 = cutT(i);
        const fall = K.smooth(c0 + 0.38, c0 + 0.56, t);
        const slide = K.smooth(c0 + 0.5, c0 + 0.62, t);
        const rowX = Math.min(BOARD.x + bHalfW - sakuH - 0.012, SAKU.x + sakuL / 2 + 0.052 + (nS - 1 - i) * sT * 0.42);
        const row = V3(rowX, bt + 0.0004, SAKU.z);
        p.lerp(row, slide);
        rz = -fall * 1.2;
        const tr = K.kf(t, [[0, 0], [12.4, 0], [13.6, 1]]);
        const pl = onPlate(nS - 1 - i);
        const off = V3().lerpVectors(p, pl.p, tr); off.y += bumpf(tr) * 0.08;
        s.position.copy(off);
        s.rotation.set(0, tr * -0.25, mix(rz, -pl.lean, tr));
        s.position.y += Math.sin(-s.rotation.z) * sT * 0.5;
      }
      // ---- the knife
      let kw = 0, kp = V3(), kq = new THREE.Quaternion();
      if (t > 1.5 && t < 3.6) {
        kw = K.kf(t, [[1.5, 0], [1.8, 1], [3.3, 1], [3.6, 0]]);
        const u = K.smooth(1.8, 3.3, t);
        kq.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(-1, 0, 0), V3(0, 1, 0)));
        kp = V3(fBase.x + mix(-0.3, 0.25, u) * F.len * fs, fBase.y + F.h * fs * 0.05, fBase.z).sub(V3(0.12, 0, 0).applyQuaternion(kq));
      } else if (t > 4.9 && t < 12.0) {
        kw = K.kf(t, [[4.9, 0], [5.2, 1], [11.6, 1], [12.0, 0]]);
        const i = cl(Math.floor((t - 5.2) / 0.62), 0, nS - 1), f = cl((t - 5.2 - i * 0.62) / 0.62);
        const k = nS - 1 - i;
        const cx = SAKU.x - sakuL / 2 + k * sT;
        const draw = ss(0.1, 0.75, f), down = ss(0.05, 0.7, f);
        kq.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, -0.22, -0.975).normalize(), V3(0, 0.975, -0.22).normalize(), V3(1, 0, 0)));
        const edgeY = mix(bt + sakuH + 0.016, bt + 0.004, down);
        const along = mix(0.022, sakuW + 0.065, draw);
        kp = V3(cx, edgeY, SAKU.z - sakuW / 2 + along);
      }
      if (kw > 0.001) {
        knife.position.lerpVectors(KN_REST, kp, kw); knife.position.y += bumpf(kw) * 0.045 * (kw < 1 ? 1 : 0);
        knife.quaternion.copy(KN_REST_Q).slerp(kq, kw);
      } else { knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q); }
      // the transfer on the knife's flat, riding cleanly beneath the shingled slices without dipping into plate/hand
      const tk = K.kf(t, [[0, 0], [12.0, 0], [12.4, 1], [13.6, 1], [14.0, 0]]);
      if (tk > 0.001) {
        const tr = K.kf(t, [[0, 0], [12.4, 0], [13.6, 1]]);
        const row0 = V3(SAKU.x + sakuL / 2 + 0.052 + nS * sT * 0.28, bt + 0.008, SAKU.z + 0.025);
        const row1 = V3(PLATE.x + 0.02, plateTop + 0.048, PLATE.z + 0.032);
        const p = V3().lerpVectors(row0, row1, tr); p.y += bumpf(tr) * 0.095;
        const q = K.qOf(-Math.PI / 2, 0, 0);
        knife.position.lerpVectors(knife.position, p.sub(V3(0.12, 0, 0).applyQuaternion(q)), tk);
        knife.quaternion.slerp(q, tk);
      }
      /* ---------------- the cook's hands ---------------- */
      X.hands.tool('R', knife, Math.max(kw, tk));
      const hw = K.kf(t, [[0, 0], [4.9, 0], [5.3, 1], [10.0, 1], [10.4, 0]]);
      if (hw > 0.01) {
        const left = slices.filter((s, i) => t < cutT(i) + 0.4);
        const s0 = left.length ? left[Math.floor(left.length / 2)] : slices[0];
        const surf = (x, z) => {
          const y = Math.abs(x - SAKU.x) < sakuL * 0.7 && Math.abs(z - SAKU.z) < sakuW * 0.75 ? bt + sakuH + 0.003 : bt;
          const f = F.pivot.visible && F.topWorld ? F.topWorld(x, z) : null;
          return f == null ? y : Math.max(y, f + 0.004);
        };
        X.hands.flat('L', surf, Math.max(SAKU.x - sakuL * 0.42, s0.position.x - 0.016), SAKU.z + 0.022, Math.PI - 0.35, hw);
      }
      if (t < 3.8) { const w = K.kf(t, [[1.4, 0], [1.8, 1], [3.3, 1], [3.7, 0]]); X.hands.onFish('L', F, 0.15, 0.1, Math.PI - 0.2, w, bt); }
      const lw = K.kf(t, [[0, 0], [3.68, 0], [3.85, 1], [4.16, 1], [4.35, 0]]);
      if (lw > 0.01) X.hands.pinch('L', slices[Math.floor(nS / 2)].position.clone().add(V3(0, sakuH + 0.022, 0)), Math.PI - 0.3, lw, V3(-0.32, 0.18, 0.92).normalize());
      const gw = K.kf(t, [[0, 0], [14.7, 0], [14.95, 1], [15.3, 1], [15.55, 0]]);
      if (gw > 0.01) X.hands.pinch('R', lemon.position.clone().add(V3(0.018, 0.024, 0.01)), Math.PI - 0.85, gw, V3(-0.35, 0.2, 0.91).normalize());
      lemon.visible = t > 14.9; wasabi.visible = t > 15.3;
      if (!st.sesame && t > 15.5) {
        slices.forEach((s) => s.updateMatrixWorld(true));
        st.sesame = scatter(root, 'sesame', 'sesame', 18, (idx) => {
          const slMesh = slices[idx % nS];
          const uFace = 0.28 + Math.random() * 0.48;
          const wFace = (Math.random() - 0.5) * 0.55;
          const facePt = slMesh.localToWorld(V3(sT * 0.495, sakuH * uFace, sakuW * wFace));
          return { p: facePt, t0: 15.6 + Math.random() * 0.35 };
        }, { fall: 0.06, lift: 0.0005 });
      }
      if (st.sesame) st.sesame.userData.update(t);
      soy.userData.flow(dt, 0.2);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 万州烤鱼: grilled fish */

/* a long steel trough of charcoal: the lumps glow through their cracks and breathe */
function charcoalTrough(w, d) {
  const g = new THREE.Group(); g.name = 'trough';
  const H = 0.11, steel = new THREE.MeshPhysicalMaterial({ color: 0x2a2a2c, roughness: 0.55, metalness: 0.8 });
  // a box open at the top, with a lip, on four short legs
  const walls = [[w, H, 0.004, 0, H / 2 + 0.02, -d / 2], [w, H, 0.004, 0, H / 2 + 0.02, d / 2], [0.004, H, d, -w / 2, H / 2 + 0.02, 0], [0.004, H, d, w / 2, H / 2 + 0.02, 0], [w, 0.004, d, 0, 0.022, 0]];
  for (const [a, b, c, x, y, z] of walls) addM(g, new THREE.BoxGeometry(a, b, c), steel, x, y, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addM(g, new THREE.BoxGeometry(0.012, 0.02, 0.012), steel, sx * (w / 2 - 0.02), 0.01, sz * (d / 2 - 0.02));
  // the coals: a cracked, glowing emission under a matte grey skin
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(255,${100 + Math.random() * 80},20,${0.5 + Math.random() * 0.5})`; x.lineWidth = 1 + Math.random() * 2.5; x.beginPath(); let px = Math.random() * 128, py = Math.random() * 128; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 30; py += (Math.random() - 0.5) * 30; x.lineTo(px, py); } x.stroke(); }
  const em = new THREE.CanvasTexture(c); em.colorSpace = THREE.SRGBColorSpace;
  const coalM = new THREE.MeshStandardMaterial({ color: 0x34231b, roughness: 0.9, emissive: 0xff5a18, emissiveMap: em, emissiveIntensity: 2.35 });
  applyCustomMap(coalM, 'map', 'cook_charcoal_ember_glow_bed_slimshi.jpg', { repeat: [1.6, 1.0], srgb: true });
  applyCustomMap(coalM, 'emissiveMap', 'cook_charcoal_ember_glow_bed_slimshi.jpg', { repeat: [1.6, 1.0], srgb: true });
  // Glowing ember floor bed inside the steel trough
  const bedFloor = addM(g, new THREE.PlaneGeometry(w - 0.012, d - 0.012), coalM, 0, 0.032, 0);
  bedFloor.rotation.x = -Math.PI / 2; bedFloor.userData.noClip = true;
  const n = Math.round(w * d * 9000), im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), coalM, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const s = 0.01 + Math.random() * 0.012;
    q.setFromEuler(e.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU));
    m.compose(V3((Math.random() - 0.5) * (w - 0.03), 0.04 + Math.random() * 0.035, (Math.random() - 0.5) * (d - 0.03)), q, V3(s, s * 0.8, s * 1.2));
    im.setMatrixAt(i, m);
  }
  im.userData.noClip = true; im.castShadow = true; g.add(im);
  const glow = new THREE.PointLight(0xff6a20, 1.2, 0.8, 2); glow.position.set(0, 0.11, 0); g.add(glow);
  g.userData.top = H + 0.022; g.userData.glow = glow; g.userData.coal = coalM;
  return g;
}
/* a hinged wire basket for grilling a whole fish: two rectangular frames of rod with a grid
   between, hinged along the far edge, a long handle toward the cook. Open = top frame raised. */
function fishBasket(len, wid, gap = 0.04) {
  const g = new THREE.Group(); g.name = 'basket';
  const rod = fm('steelPol');
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128); x.strokeStyle = '#fff'; x.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const grid = new THREE.CanvasTexture(c); grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(len / 0.02, wid / 0.02);
  void grid;
  /* the grid is real wire (an alpha-tested texture vanishes into its own mipmaps at a metre):
     a 1 mm rod every 2 cm each way, instanced */
  const wireM = new THREE.MeshStandardMaterial({ color: 0xa4a8ae, metalness: 0.9, roughness: 0.35 });
  const wireGeo = new THREE.CylinderGeometry(0.0009, 0.0009, 1, 5);
  const frame = (y) => {
    const f = new THREE.Group();
    const pts = [V3(-len / 2, y, -wid / 2), V3(len / 2, y, -wid / 2), V3(len / 2, y, wid / 2), V3(-len / 2, y, wid / 2)];
    for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; const r = tubeM([a, b], 0.0028, rod, 2, 6); f.add(r); }
    const nx = Math.max(2, Math.round(len / 0.02)), nz = Math.max(2, Math.round(wid / 0.02));
    const im = new THREE.InstancedMesh(wireGeo, wireM, nx + nz);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < nx; i++) { q.setFromAxisAngle(V3(1, 0, 0), Math.PI / 2); m4.compose(V3(-len / 2 + (i + 0.5) * len / nx, y, 0), q, V3(1, wid, 1)); im.setMatrixAt(i, m4); }
    for (let j = 0; j < nz; j++) { q.setFromAxisAngle(V3(0, 0, 1), Math.PI / 2); m4.compose(V3(0, y + 0.0012, -wid / 2 + (j + 0.5) * wid / nz), q, V3(1, len, 1)); im.setMatrixAt(nx + j, m4); }
    im.castShadow = true; im.userData.noClip = true; f.add(im);
    return f;
  };
  const bottom = frame(0); g.add(bottom);
  // the top frame hinges on the far edge (z = -wid/2)
  // closed, the top frame lies over the fish: the hinge is raised by its thickness
  const hinge = new THREE.Group(); hinge.position.set(0, gap, -wid / 2); g.add(hinge);
  const top = frame(0); top.position.z = wid / 2; hinge.add(top);
  // the handle: two rods from the near edge joining into a wooden grip
  const hz = wid / 2;
  g.add(tubeM([V3(-0.03, 0, hz), V3(-0.01, 0.01, hz + 0.08), V3(0, 0.02, hz + 0.14)], 0.003, rod, 8, 6));
  g.add(tubeM([V3(0.03, 0, hz), V3(0.01, 0.01, hz + 0.08), V3(0, 0.02, hz + 0.14)], 0.003, rod, 8, 6));
  const dir = V3(0, 0.12, 1).normalize();
  const grip = addM(g, new THREE.CylinderGeometry(0.012, 0.011, 0.12, 14), fm('woodGrip')); grip.position.set(0, 0.02, hz + 0.14).addScaledVector(dir, 0.06); grip.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
  g.userData.handle = { c: V3(0, 0.02, hz + 0.14).addScaledVector(dir, 0.065), axis: dir.clone().negate(), up: V3(0, 1, 0), r: 0.012, kind: 'grip' };
  g.userData.hinge = hinge;
  return g;
}
/* a basting brush: a bamboo stick and a bundle of bristles */
function brush() {
  const g = new THREE.Group(); g.name = 'brush';
  const st = addM(g, new THREE.CylinderGeometry(0.004, 0.005, 0.18, 8), K_bamboo(), 0, 0, 0.09); st.rotation.x = Math.PI / 2;
  const br = addM(g, new THREE.CylinderGeometry(0.009, 0.006, 0.035, 10), new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.8 }), 0, 0, -0.012); br.rotation.x = Math.PI / 2;
  g.userData.handle = { c: V3(0, 0, 0.13), axis: V3(0, 0, -1), up: V3(0, 1, 0), r: 0.0045, kind: 'grip' };
  return g;
}
function K_bamboo() { return new THREE.MeshPhysicalMaterial({ color: 0xd8c090, roughness: 0.6, clearcoat: 0.3 }); }
/* the iron tray a grilled fish is served in, on its little stand over a flame */
function ironTray(len, wid, dep = 0.05) {
  const g = new THREE.Group(); g.name = 'tray';
  const iron = new THREE.MeshPhysicalMaterial({ color: 0x1c1c1e, roughness: 0.5, metalness: 0.7, clearcoat: 0.2, clearcoatRoughness: 0.4 });
  const t = 0.004;
  addM(g, new THREE.BoxGeometry(len, t, wid), iron, 0, t / 2, 0);
  for (const [a, b, c, x, z, ry] of [[len, dep, t, 0, -wid / 2, 0], [len, dep, t, 0, wid / 2, 0], [wid, dep, t, -len / 2, 0, Math.PI / 2], [wid, dep, t, len / 2, 0, Math.PI / 2]]) {
    const w = addM(g, new THREE.BoxGeometry(a, b, c), iron, x, dep / 2, z); w.rotation.y = ry;
  }
  // two ears to carry it by
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12, Math.PI), iron); e.position.set(s * (len / 2 + 0.004), dep * 0.7, 0); e.rotation.set(0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0); g.add(e); }
  g.userData.floor = t; g.userData.dep = dep; g.userData.len = len; g.userData.wid = wid;
  return g;
}
function trayStand(len, wid, h = 0.07) {
  const g = new THREE.Group(); g.name = 'stand';
  const iron = new THREE.MeshStandardMaterial({ color: 0x222224, roughness: 0.6, metalness: 0.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addM(g, new THREE.CylinderGeometry(0.004, 0.004, h, 6), iron, sx * len * 0.4, h / 2, sz * wid * 0.38);
  for (const sz of [-1, 1]) { const r = addM(g, new THREE.CylinderGeometry(0.004, 0.004, len * 0.8, 6), iron, 0, h, sz * wid * 0.38); r.rotation.z = Math.PI / 2; }
  // the little burner under it
  const burner = addM(g, new THREE.CylinderGeometry(0.03, 0.034, 0.03, 16), new THREE.MeshPhysicalMaterial({ color: 0xb8bcc0, roughness: 0.3, metalness: 1 }), 0, 0.015, 0);
  void burner;
  return g;
}

RECIPES.kaoyu = (L, FI, K, kitchen) => {
  const sRatio = Math.min(1, 0.50 / Math.max(0.18, L), 0.19 / Math.max(0.06, FI.w || L * 0.26));
  const effL = L * sRatio, h = FI.h * sRatio, Wd = FI.w * sRatio;
  const root = room(K, kitchen);
  const BOARD = V3(-0.48, 0, 0.16);
  const board = K.cuttingBoard(Math.min(effL * 1.1, 0.52)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.44) * 0.5, bHalfD = (board.userData.d || 0.28) * 0.5;
  const TR = V3(0.15, 0, -0.15);
  const trough = charcoalTrough(cl(effL * 1.20, 0.46, 0.58), 0.22); trough.position.copy(TR); root.add(trough);
  const grillY = TR.y + trough.userData.top + 0.014;
  // the tray and what lies in it: potato, lotus root, bean sprouts under the fish
  const tl = cl(effL * 1.24, 0.36, 0.60), tw = cl(Wd * 2.1, 0.21, 0.32);
  const bkGap = h + 0.016;
  const bkLen = Math.min(tl * 0.90, Math.max(0.28, effL * 1.14));
  const bkWid = Math.min(tw * 0.86, Math.max(0.14, Wd * 1.38));
  const bk = fishBasket(bkLen, bkWid, bkGap); root.add(bk);
  // Steel perimeter rod has radius 0.0028: bt + 0.0034 keeps bottom wire cleanly on top of the cutting board
  const BK_REST = V3(BOARD.x + 0.015, bt + 0.0034, BOARD.z);
  const br = brush(); root.add(br);
  const BR_REST = V3(-0.2, 0.012, -0.32);
  const oilBowl = K.deepBowl(0.045); oilBowl.position.set(-0.2, 0, -0.24); oilBowl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(oilBowl);
  const knife = K.chefKnife(); knife.userData.cut = 0.03; root.add(knife);
  const KN_REST = V3(BOARD.x - bHalfW - 0.075, 0.0102, BOARD.z + 0.04);
  const KN_REST_Q = K.qOf(-Math.PI / 2, -Math.PI / 2, 0);
  void bHalfD;
  const TRAY = V3(0.34, 0, 0.32);
  const stand = trayStand(tl, tw); stand.position.copy(TRAY); root.add(stand);
  const flameT = flames(root, TRAY.x, TRAY.z, 0.02); flameT.position.y = 0.036; flameT.scale.setScalar(0.6);
  // deep enough that the broth comes well up the fish and the walls contain every fin
  const tray = ironTray(tl, tw, cl(h * 0.95 + 0.018, 0.052, 0.105)); tray.position.set(TRAY.x, 0.074, TRAY.z); root.add(tray);
  const floorY = tray.position.y + tray.userData.floor;
  const veg = new THREE.Group(); root.add(veg);
  const potM = new THREE.MeshPhysicalMaterial({ color: 0xe8c878, roughness: 0.45, clearcoat: 0.6 });
  const lotusM = new THREE.MeshPhysicalMaterial({ color: 0xeee2c8, roughness: 0.4, clearcoat: 0.6 });
  for (let i = 0; i < 26; i++) {
    const lotus = i % 3 === 0;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(lotus ? 0.026 : 0.022, lotus ? 0.026 : 0.022, 0.004, lotus ? 18 : 14), lotus ? lotusM : potM);
    m.position.set(TRAY.x + (Math.random() - 0.5) * (tl - 0.065), floorY + 0.0038 + Math.random() * 0.005, TRAY.z + (Math.random() - 0.5) * (tw - 0.065));
    m.rotation.set((Math.random() - 0.5) * 0.22, Math.random() * TAU, (Math.random() - 0.5) * 0.22);
    m.castShadow = true; m.receiveShadow = true; veg.add(m);
    if (lotus) for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; const hole = new THREE.Mesh(new THREE.CircleGeometry(0.004, 10), new THREE.MeshBasicMaterial({ color: 0x3a2a1a })); hole.rotation.x = -Math.PI / 2; hole.position.set(Math.cos(a) * 0.014, 0.0021, Math.sin(a) * 0.014); m.add(hole); }
  }
  const sproutM = new THREE.MeshPhysicalMaterial({ color: 0xf2eed8, roughness: 0.4, clearcoat: 0.5, transmission: 0.1, thickness: 0.002 });
  for (let i = 0; i < 50; i++) {
    const a = Math.random() * TAU, p0 = V3(TRAY.x + (Math.random() - 0.5) * (tl - 0.08), floorY + 0.011, TRAY.z + (Math.random() - 0.5) * (tw - 0.08));
    const sp = tubeM([p0, p0.clone().add(V3(Math.cos(a) * 0.02, 0.004, Math.sin(a) * 0.02)), p0.clone().add(V3(Math.cos(a) * 0.04, 0.0, Math.sin(a) * 0.04 + 0.006))], 0.0013, sproutM, 6, 5);
    veg.add(sp);
  }
  veg.userData.noClip = true;
  const restY = floorY + 0.016 + h / 2;
  // the simmering Chongqing/Wanzhou mala chili-oil broth (`cook_sauce_kaoyu_mala_chili_oil_uv_slimshi.jpg`) that fills the tray
  const broth = K.liquid(1, { color: 0xb02810, opacity: 0.9, rough: 0.02, ripple: 0.14, env: 0.8, depth: 0.02, meniscus: 0.002 });
  broth.userData.noClip = true; root.add(broth); broth.visible = false;
  applyCustomMap(broth.material, 'map', PACK_K_MAPS.cookSauceKaoyu, {
    repeat: [2.2, 2.2],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xf8e8de); mt.opacity = 0.95; }
  });
  const bClip = [new THREE.Plane(V3(1, 0, 0), -(TRAY.x - tl / 2 + 0.003)), new THREE.Plane(V3(-1, 0, 0), TRAY.x + tl / 2 - 0.003), new THREE.Plane(V3(0, 0, 1), -(TRAY.z - tw / 2 + 0.003)), new THREE.Plane(V3(0, 0, -1), TRAY.z + tw / 2 - 0.003)];
  broth.material.clippingPlanes = bClip;
  const boil = new K.Bubbles(root, 90, { r: Math.min(tl, tw) * 0.45, x: TRAY.x, y: floorY, z: TRAY.z, color: 0xe85a20, size: 0.003, opacity: 0.85 });
  boil.mesh.userData.noClip = true;
  const POTW_REST = V3(0.70, 0.0, -0.08);
  const potW = longWok(0.16); potW.position.copy(POTW_REST); root.add(potW);
  const potBroth = K.liquid(0.1, { color: 0xb02810, opacity: 0.95, rough: 0.03, env: 0.7, depth: 0.02 }); potBroth.userData.noClip = true; potW.add(potBroth); potBroth.position.y = 0.03;
  applyCustomMap(potBroth.material, 'map', PACK_K_MAPS.cookSauceKaoyu, {
    repeat: [1.4, 1.4],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xf8e8de); }
  });
  const pourB = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xb02810, roughness: 0.05, clearcoat: 1, transmission: 0.15, thickness: 0.004 }), 0.009);
  const pourHotOil = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xe0a840, roughness: 0.03, clearcoat: 1, transmission: 0.4, thickness: 0.003, transparent: true, opacity: 0.85 }), 0.004);
  const ld = ladle(0.042); root.add(ld);
  const LD_REST = V3(0.78, 0.05, 0.18);
  const flare = new Flame(root, 140);
  const spice = new K.Drips(root, 160, { color: 0xa0301a, size: 0.003, opacity: 1, grav: 4 });
  const drip = new K.Drips(root, 100, { color: 0xffc060, size: 0.003, opacity: 0.9 });
  const D = 23;
  const st = {
    look: kitchen, group: root, duration: D, extraFx: [spice, drip], tickers: [boil],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.9, fov: 40 },
      { t: 1.4, at: [BOARD.x, 0.05, BOARD.z], az: -6, el: 48, d: 0.56, fov: 31 },
      { t: 4.2, at: [BOARD.x + 0.04, 0.05, BOARD.z], az: 6, el: 42, d: 0.6, fov: 31 },
      { t: 6.2, at: [TR.x, grillY, TR.z], az: 10, el: 30, d: 0.7, fov: 31 },
      { t: 9.0, at: [TR.x, grillY, TR.z], az: 22, el: 22, d: 0.58, fov: 30 },
      { t: 12.0, at: [TR.x, grillY, TR.z], az: 4, el: 38, d: 0.62, fov: 31 },
      { t: 13.6, at: [TRAY.x, 0.1, TRAY.z], az: 6, el: 44, d: 0.72, fov: 31 },
      { t: 16.4, at: [TRAY.x, 0.09, TRAY.z], az: -6, el: 38, d: 0.62, fov: 31 },
      { t: 19.6, at: [TRAY.x, 0.09, TRAY.z], az: 12, el: 28, d: 0.56, fov: 30 },
      { t: 30.0, at: [TRAY.x, 0.09, TRAY.z], az: -8, el: 24, d: 0.52, fov: 30 }
    ],
    focus(t) { return t < 5.6 ? V3(BOARD.x, bt + 0.02, BOARD.z) : t < 13.0 ? V3(TR.x, grillY, TR.z) : V3(TRAY.x, restY, TRAY.z); },
    init(F) {
      fitFishInSpan(F, bkLen * 0.90, bkWid * 0.86, bkGap * 0.82);
      st.boardP = boardRestPos(F, BK_REST.x, BK_REST.y + 0.0022, BK_REST.z, 0.0006);
      st.trayOff = st.boardP.clone().sub(V3(BK_REST.x, st.boardP.y, BK_REST.z));
      F.pivot.position.copy(st.boardP);
      bk.position.copy(BK_REST); br.position.copy(BR_REST); ld.position.copy(LD_REST);
      knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q);
      // Five plump diagonal scores down the flank (parting into golden-amber clove lips over the charcoal)
      st.cuts = [];
      for (let k = 0; k < 5; k++) {
        const x0 = (-0.26 + k * 0.12) * F.len;
        const g2 = K.garlicScoreCut(F, x0, 0.45, 0.56);
        F.pivot.add(g2); st.cuts.push({ g: g2, x0 });
      }
    },
    anim(t, dt, X) {
      const F = X.F, fs = F._fitScale || F.pivot.scale.x || 1;
      const fh = F.h * fs, fw = F.w * fs, fl = F.len * fs;
      // ---- scoring
      const kw = K.kf(t, [[0, 0], [1.4, 0], [1.8, 1], [3.6, 1], [3.95, 0]]);
      const ci = cl(Math.floor((t - 1.8) / 0.36), 0, 4), cu = cl((t - 1.8 - ci * 0.36) / 0.36);
      const grillOpen = K.kf(t, [[0, 0], [6.8, 0], [11.8, 1]]);
      st.cuts.forEach((c, k) => {
        const a = K.smooth(1.8 + k * 0.36 + 0.08, 1.8 + k * 0.36 + 0.3, t);
        if (c.g.userData.updateScore) c.g.userData.updateScore(a, grillOpen * 0.85, K.smooth(14.3, 16.0, t), grillOpen);
      });
      {
        const down = Math.sin(Math.PI * cl(cu * 1.15));
        const c = st.cuts[ci];
        const yaw = Math.PI / 2 + 0.42, Dd = V3(Math.cos(yaw), 0, -Math.sin(yaw));
        const contact = F.pivot.localToWorld(V3(c.x0, F.h / 2 + (0.03 * (1 - down) - 0.008 * down) / fs, 0));
        const kp = contact.clone().sub(Dd.clone().multiplyScalar(0.06 + 0.08 * cu));
        knife.position.lerpVectors(KN_REST, kp, kw); knife.position.y += bumpf(kw) * 0.05 * (kw < 1 ? 1 : 0);
        knife.quaternion.copy(KN_REST_Q).slerp(K.qOf(0, yaw, -0.08 - 0.12 * down), kw);
      }
      // ---- the rub: chilli and salt over the flank
      if (t > 4.0 && t < 5.0) for (let n = 0; n < 3; n++) if (Math.random() < dt * 50) { const x = F.pivot.position.x + (Math.random() - 0.5) * fl * 0.8; spice.spawn(x, bt + fh + 0.1, F.pivot.position.z + (Math.random() - 0.5) * fw * 0.4, 0.01, { floor: bt + fh * 0.9 }); }
      // ---- into the basket, closed, carried to the coals, turned, carried to the tray
      const close = K.kf(t, [[0, 0], [5.1, 0], [5.6, 1], [12.9, 1], [13.4, 0]]);
      const toGrill = K.kf(t, [[0, 0], [5.7, 0], [6.6, 1]]);
      const flip = K.kf(t, [[0, 0], [9.0, 0], [9.6, 1], [11.2, 1], [11.8, 2]]);
      const toTray = K.kf(t, [[0, 0], [12.0, 0], [12.9, 1]]);
      const overTray = V3(TRAY.x, restY + 0.07, TRAY.z);
      const away = K.kf(t, [[0, 0], [13.7, 0], [14.5, 1]]);
      const BK_AWAY = V3(0.86, 0.004, 0.08);
      const onGrill = V3(TR.x, grillY, TR.z);
      const bp = V3().lerpVectors(BK_REST, onGrill, toGrill); bp.y += bumpf(toGrill) * 0.12;
      bp.lerp(overTray, toTray); bp.y += bumpf(toTray) * 0.1;
      bp.y += bumpf(flip % 1) * 0.1;
      bp.lerp(BK_AWAY, away); bp.y += bumpf(away) * 0.1;
      bk.position.copy(bp);
      bk.rotation.set(0, 0, flip * Math.PI);
      bk.userData.hinge.rotation.x = -(1 - close) * 1.9;
      const open = K.kf(t, [[0, 0], [13.2, 0], [13.6, 1]]);
      bk.updateMatrixWorld(true);
      const offX = st.trayOff ? st.trayOff.x : 0, offZ = st.trayOff ? st.trayOff.z : 0;
      const inBk = bk.localToWorld(V3(offX, bkGap * 0.5, offZ));
      const laid = K.kf(t, [[0, 0], [4.6, 0], [5.1, 1]]);
      const boardP = st.boardP || V3(BOARD.x, bt + fh / 2 + 0.004, BOARD.z);
      const fp = laid < 1 ? V3().lerpVectors(boardP, inBk, laid).add(V3(0, bumpf(laid) * 0.05, 0)) : inBk;
      const intoTray = V3(TRAY.x + offX, floorY + 0.016 + fh / 2, TRAY.z + offZ);
      if (open > 0) fp.lerp(intoTray, open);
      F.pivot.position.copy(fp);
      F.pivot.rotation.set(0, 0, laid >= 1 ? flip * Math.PI : 0);
      // ---- the grill: char and colour, smoke, the brush, flare-ups
      const grilling = t > 6.6 && t < 12.0;
      const g1 = K.kf(t, [[0, 0], [6.6, 0], [12.0, 1]]);
      K.cookFish(F, Math.min(1, g1 * 1.05), 0xd88c2e, 0.45 + K.smooth(13.6, 16.8, t) * 0.50, g1 * 0.88);
      trough.userData.coal.emissiveIntensity = 2.0 + 0.6 * Math.sin(t * 3.1) * Math.sin(t * 1.7);
      trough.userData.glow.intensity = 1.0 + 0.3 * Math.sin(t * 5.3);
      if (grilling && Math.random() < dt * 18) X.steam.emit(TR.x + (Math.random() - 0.5) * fl * 0.8, grillY + 0.03, TR.z + (Math.random() - 0.5) * 0.08, { size: 0.05, life: 2.6, drift: 0.04, alpha: 0.32, rise: 1.4, tint: 0x9a948c });
      const bw = K.kf(t, [[0, 0], [7.4, 0], [7.8, 1], [8.65, 1], [8.95, 0], [9.8, 0], [10.1, 1], [10.9, 1], [11.15, 0]]);
      const flareK = (t > 7.8 && t < 8.8) || (t > 10.1 && t < 11.0) ? 1 : 0;
      flare.update(dt, V3(TR.x + Math.sin(t * 2.3) * fl * 0.3, grillY - 0.02, TR.z), flareK, fl * 0.35);
      if (flareK && Math.random() < dt * 30) drip.spawn(TR.x + (Math.random() - 0.5) * fl * 0.7, grillY, TR.z + (Math.random() - 0.5) * 0.05, 0.004, { floor: grillY - 0.06 });
      {
        const strokeU = ((t - 7.8) % 0.9) / 0.9;
        const top = V3(bk.position.x + mix(-0.38, 0.38, Math.sin(strokeU * Math.PI)) * fl, F.pivot.position.y + fh / 2 + 0.022, bk.position.z);
        const dipP = oilBowl.position.clone().add(V3(0, 0.05, 0));
        const p = bw > 0.99 ? top : V3().lerpVectors(BR_REST, top, bw);
        if (bw > 0.001 && bw < 0.99) {
          p.lerp(dipP, bumpf(bw) * 0.35);
          p.y = Math.max(p.y, F.pivot.position.y + fh / 2 + 0.055) + 0.06 * bumpf(bw);
        }
        br.position.copy(bw > 0.001 ? p : BR_REST);
        br.rotation.set(bw > 0.001 ? -0.62 : 0, 0.32, 0);
      }
      // ---- into the tray: the broth poured over from the pot, the tray comes to the boil
      const pourK = K.kf(t, [[0, 0], [14.0, 0], [14.4, 1], [15.8, 1], [16.2, 0]]);
      const liftP = K.kf(t, [[0, 0], [13.7, 0], [14.2, 1], [15.9, 1], [16.4, 0]]);
      potW.position.lerpVectors(POTW_REST, V3(TRAY.x + tl / 2 + 0.17, 0.2, TRAY.z - 0.02), liftP);
      potW.rotation.set(0, Math.PI, 0);
      potW.rotation.z = pourK * 0.7;
      potW.updateMatrixWorld(true);
      const lip = potW.localToWorld(V3(0.16 * 0.98, potW.userData.rimY, 0));
      pourB.set(lip, V3(-0.3, 0.0, 0), floorY + 0.01, pourK > 0.5 ? ss(0.5, 1, pourK) : 0, dt);
      potBroth.visible = t < 16.0;
      const fill = K.kf(t, [[0, 0], [14.3, 0], [16.0, 1]]);
      broth.visible = fill > 0.01;
      const lvl = floorY + 0.004 + fill * Math.min(tray.userData.dep * 0.78, 0.016 + fh * 0.42);
      broth.position.set(TRAY.x, lvl, TRAY.z);
      broth.scale.set(Math.hypot(tl, tw) * 0.6, 1, Math.hypot(tl, tw) * 0.6);
      broth.userData.flow(dt, 1.5);
      boil.group.position.y = lvl + 0.0004;
      boil.active = t > 15.6 ? 0.9 : 0;
      flameT.userData.tick(t); flameT.visible = t > 13.0;
      // ---- garnish: dried chillies, peppercorns, cilantro, toasted sesame & garlic; smoking hot oil over it
      if (!st.garnish && t > 16.3) {
        st.garnish = [];
        const surf = (i, sp2) => {
          const x = TRAY.x + (Math.random() - 0.5) * (tl - 0.03) * sp2, z = TRAY.z + (Math.random() - 0.5) * (tw - 0.03) * sp2 * 0.85;
          let y = lvl + 0.001;
          const ty = F.topWorld(x, z);
          if (ty != null) y = Math.max(y, ty + 0.001);
          return { p: V3(x, y, z), t0: 16.4 + Math.random() * 0.8 };
        };
        st.garnish.push(scatter(root, 'seg', 'dryChilli', 46, (i) => surf(i, 0.75), { fall: 0.14, lift: 0.0012 }));
        st.garnish.push(scatter(root, 'pepper', 'pepper', 70, (i) => surf(i, 0.85), { fall: 0.14, lift: 0.0012 }));
        st.garnish.push(scatter(root, 'leaf', 'cilantro', 36, (i) => surf(i, 0.6), { fall: 0.1, lift: 0.0012, tilt: 0.35 }));
        st.garnish.push(scatter(root, 'sesame', 'sesame', 96, (i) => surf(i, 0.7), { fall: 0.1, lift: 0.0008 }));
        st.garnish.push(scatter(root, 'mince', 'garlic', 50, (i) => surf(i, 0.5), { fall: 0.1, lift: 0.001 }));
      }
      if (st.garnish) for (const gg of st.garnish) gg.userData.update(t);
      const lw = K.kf(t, [[0, 0], [17.4, 0], [17.85, 1], [18.8, 1], [19.1, 0]]);
      if (lw > 0.001) {
        const over = V3(TRAY.x - fl * 0.2 + K.smooth(18.0, 18.8, t) * fl * 0.4, restY + fh * 0.5 + 0.135, TRAY.z);
        ld.position.lerpVectors(LD_REST, over, lw);
        ld.position.y += bumpf(lw) * 0.06 * (lw < 1 ? 1 : 0);
        const tp = t > 18.0 && t < 18.75 ? 1 : 0;
        ld.rotation.set(0, 0, tp * 1.05);
        ld.userData.fill.visible = !tp && lw > 0.5;
        ld.userData.fill.material.color.setHex(0xe0a438);
        if (tp) { ld.updateMatrixWorld(true); pourHotOil.set(ld.localToWorld(V3(-0.036, 0, 0)), V3(-0.1, 0.04, 0), restY + 0.01, 0.8, dt); }
        else pourHotOil.set(V3(), V3(), 0, 0, dt);
      } else {
        ld.position.copy(LD_REST); ld.rotation.set(0, 0, 0); ld.userData.fill.visible = false;
        pourHotOil.set(V3(), V3(), 0, 0, dt);
      }
      if (t > 18.0 && t < 19.0) { for (let n = 0; n < 2; n++) if (Math.random() < dt * 40) X.steam.emit(TRAY.x + (Math.random() - 0.5) * fl * 0.6, restY + 0.02, TRAY.z + (Math.random() - 0.5) * 0.05, { size: 0.05, life: 2.0, drift: 0.05, alpha: 0.4, rise: 1.4 }); if (Math.random() < dt * 30) drip.spawn(TRAY.x + (Math.random() - 0.5) * fl * 0.5, restY + 0.01, TRAY.z, 0.01, { burst: 0.6, floor: lvl }); }
      if (t > 16 && Math.random() < dt * 6) X.steam.emit(TRAY.x + (Math.random() - 0.5) * tl * 0.8, lvl + 0.02, TRAY.z + (Math.random() - 0.5) * tw * 0.6, { size: 0.045, life: 3, drift: 0.03, alpha: 0.2 });
      /* ---------------- the cook's hands ---------------- */
      X.hands.tool('R', knife, kw);
      if (kw > 0.05) X.hands.onFish('L', F, -0.3, 0.1, Math.PI - 0.15, kw, bt);
      const rw = K.kf(t, [[0, 0], [3.8, 0], [4.05, 1], [4.95, 1], [5.2, 0]]);
      if (rw > 0.01) X.hands.pinch('R', V3(F.pivot.position.x + Math.sin(t * 4) * fl * 0.3, bt + fh + 0.11, F.pivot.position.z), Math.PI - 0.3, rw);
      const lay = K.kf(t, [[0, 0], [4.4, 0], [4.6, 1], [5.1, 1], [5.3, 0]]);
      if (lay > 0.01) X.hands.pinch('L', F.pivot.localToWorld(V3(F.len * 0.38, F.h * 0.3, 0)), Math.PI - 0.3, lay);
      const hold = K.kf(t, [[0, 0], [5.3, 0], [5.6, 1], [14.5, 1], [14.8, 0]]);
      X.hands.tool('R', bk, hold);
      X.hands.tool('L', br, bw);
      X.hands.tool('L', potW, liftP);
      X.hands.tool('R', ld, lw);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 剁椒鱼头: chopped-chilli fish head */
/* The head taken off behind the gill cover with the cleaver and split down the middle, the two
   halves opened like a book along the top of the skull, cut faces up; carried to the plate on the
   cleaver's flat; ginger on, three spoonfuls of chopped red chilli heaped over; ten minutes in
   the steamer; scallion and a ladle of smoking oil over the top. */
RECIPES.duojiao = (L, FI, K, kitchen) => {
  const sFit = cl(Math.min(0.58 / Math.max(0.2, L), 0.18 / Math.max(0.06, FI.w || L * 0.26)), 0.42, 1.0);
  const h = FI.h * sFit, Wd = FI.w * sFit;
  const root = room(K, kitchen);
  const BOARD = V3(-0.46, 0, 0.14);
  const board = K.cuttingBoard(Math.min(L * sFit * 1.1, 0.54)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.44) * 0.5, bHalfD = (board.userData.d || 0.28) * 0.5;
  // where the body really is, snout to the root of the tail: a bighead's head is a third of it
  const whole = partBox(FI);
  const xs = whole.min.x, xe = whole.max.x;
  const headCutRaw = xs + 0.34 * (xe - xs);
  const headCut = headCutRaw * sFit;
  const headMid = ((xs + headCutRaw) / 2) * sFit, headLen = (headCutRaw - xs) * sFit;
  const FISH = V3(BOARD.x + 0.03, bt - whole.min.y * sFit + 0.0006, BOARD.z);
  // the lower half of the head and the body: two more copies of the catch
  const F2 = K.makeFish(FI.c), Fb = K.makeFish(FI.c);
  F2.pivot.scale.setScalar(sFit); Fb.pivot.scale.setScalar(sFit);
  cutParts(Fb, [{ n: V3(1, 0, 0), d: -headCutRaw }]);
  root.add(Fb.pivot); Fb.pivot.visible = false;
  const bodyCap = sectionCap(Fb, headCutRaw + 0.0005, -1);
  // the head assembly: the lower half, and the upper half on a hinge along the top of the skull
  const headG = new THREE.Group(); root.add(headG);
  headG.add(F2.pivot); F2.pivot.visible = false;
  const zBack = (whole.min.z + 0.002) * sFit;
  const hinge = new THREE.Group(); headG.add(hinge);
  const cl0 = cleaver(); root.add(cl0);
  // Cleaver ferrule radius is 0.0138m & blade width is 0.095m: rest at y = 0.0146m well in front of the board
  const CL_REST = V3(BOARD.x - 0.14, 0.0146, BOARD.z + bHalfD + 0.148);
  const CL_REST_Q = K.qOf(-Math.PI / 2, 0.04, 0);
  // the plate: an oval of white porcelain wide enough across Z to cradle both opened halves (~2 * Wd)
  const PLATE = V3(0.16, 0, 0.34);
  const prx = cl(headLen * 1.18, 0.15, 0.26), prz = cl(Wd * 1.38, 0.145, 0.235);
  const platter = K.fishPlatter(prx, prz); platter.position.copy(PLATE); root.add(platter);
  const pf = platter.userData.floor;
  const { rx: plInRx, rz: plInRz } = vesselInnerRXZ(platter, PLATE.y + pf + 0.01);
  // Glistening ruby-amber steamed chili-soy broth pooling in the oval platter well
  const duoPoolY = PLATE.y + pf + 0.0014;
  const { rx: duoRx0, rz: duoRz0 } = vesselInnerRXZ(platter, duoPoolY);
  const duoPool = K.liquid(duoRz0 * 0.96, { color: 0x9c240a, opacity: 0.9, rough: 0.018, ripple: 0.05, env: 0.9, depth: 0.0035, meniscus: 0.0015 });
  duoPool.scale.set(duoRx0 / Math.max(1e-4, duoRz0), 1, 1);
  duoPool.position.set(PLATE.x, duoPoolY, PLATE.z); duoPool.visible = false; duoPool.userData.noClip = true; root.add(duoPool);
  const BOWL = V3(-0.08, 0, -0.32);
  const cb = K.deepBowl(0.065); cb.position.copy(BOWL); cb.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(cb);
  const pmBowl = chilliPasteMaps();
  const bowlPasteM = new THREE.MeshPhysicalMaterial({
    color: 0xfff0ea, map: pmBowl.map, normalMap: pmBowl.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.05
  });
  applyCustomMap(bowlPasteM, 'map', PACK_K_MAPS.cookPasteDuojiao, {
    repeat: [1.8, 1.8],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xfff6f2); }
  });
  applyCustomMap(bowlPasteM, 'normalMap', PACK_K_MAPS.cookPasteDuojiaoNormal, {
    repeat: [1.8, 1.8],
    srgb: false
  });
  const heapInBowl = latheM([[0, 0.054], [0.035, 0.049], [0.055, 0.041], [0.058, 0.034], [0, 0.034]], bowlPasteM, 32); heapInBowl.userData.noClip = true; cb.add(heapInBowl);
  const spn = K.spoon(0.2); root.add(spn);
  const SP_REST = V3(0.05, 0.012, -0.26);
  const ST = V3(0.52, 0, -0.18);
  const ring = K.gasRing(0.24); ring.position.set(ST.x, 0.004, ST.z); root.add(ring);
  const fl = flames(root, ST.x, ST.z);
  // Circular bamboo steamer sized to clear both oval semi-axes (prx, prz) with ample inner wall margin
  const sr = Math.max(0.205, Math.max(prx, prz, Math.hypot(prx * 0.85, prz * 0.65)) * 1.10 + 0.016);
  const wk = longWok(sr * 1.18); wk.position.set(ST.x, 0.06, ST.z); root.add(wk);
  const sdep = Math.max(0.075, h * 0.55 + 0.06);
  const stm = K.steamer(sr, sdep); stm.position.set(ST.x, 0.06 + wk.userData.bottom(sr * 0.97) + 0.002, ST.z); root.add(stm);
  const stFloor = stm.position.y + 0.016;
  const lid = K.steamerLid(sr + 0.005); root.add(lid);
  const LID_ON = V3(ST.x, stm.position.y + sdep + 0.001, ST.z), LID_OFF = V3(0.90, 0.0, 0.14);
  const OILP = V3(0.80, 0, -0.36);
  const op = K.fryingPan(0.07); op.position.copy(OILP); op.rotation.y = Math.PI * 0.8; root.add(op);
  const oilTop = K.liquid(0.06, { color: 0xd8a040, opacity: 0.55, rough: 0.02, env: 0.8, depth: 0.004 }); oilTop.position.set(OILP.x, 0.016, OILP.z); oilTop.userData.noClip = true; root.add(oilTop);
  const ld = ladle(0.035); root.add(ld);
  const LD_REST = V3(0.74, 0.05, 0.2);
  const pourO = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xe0a840, roughness: 0.03, clearcoat: 1, transmission: 0.4, thickness: 0.003, transparent: true, opacity: 0.85 }), 0.004);
  const ginger = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.002, 12), gm('ginger'));
    g.castShadow = true;
    const gx = cl(BOARD.x + bHalfW * 0.48 + (i % 3) * 0.025, BOARD.x - bHalfW + 0.02, BOARD.x + bHalfW - 0.02);
    const gz = cl(BOARD.z + bHalfD * 0.55 + Math.floor(i / 3) * 0.024, BOARD.z - bHalfD + 0.02, BOARD.z + bHalfD - 0.018);
    g.userData.home = V3(gx, bt + 0.0014, gz);
    root.add(g); ginger.push(g);
  }
  const spit = new K.Drips(root, 120, { color: 0xffd080, size: 0.003, opacity: 0.9 });
  const D = 22;
  let restY = 0, spanZ = Wd;
  const st = {
    look: kitchen, group: root, duration: D, extraFx: [spit], parts: [Fb, F2],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.9, fov: 40 },
      { t: 1.4, at: [FISH.x + headCut, 0.05, FISH.z], az: -16, el: 58, d: 0.56, fov: 31 },
      { t: 3.0, at: [FISH.x + headMid, 0.05, FISH.z], az: 6, el: 52, d: 0.5, fov: 30 },
      { t: 5.2, at: [FISH.x + headMid, 0.04, FISH.z], az: 2, el: 56, d: 0.48, fov: 30 },
      { t: 6.8, at: [(BOARD.x + PLATE.x) / 2, 0.08, (BOARD.z + PLATE.z) / 2], az: 4, el: 42, d: 0.8, fov: 32 },
      { t: 8.4, at: [PLATE.x - 0.07, 0.04, PLATE.z - 0.04], az: -16, el: 56, d: 0.52, fov: 31 },
      { t: 10.8, at: [PLATE.x - 0.07, 0.05, PLATE.z - 0.04], az: -8, el: 48, d: 0.5, fov: 30 },
      { t: 12.2, at: [ST.x, 0.16, ST.z], az: 10, el: 30, d: 0.8, fov: 32 },
      { t: 15.6, at: [ST.x, 0.16, ST.z], az: 20, el: 22, d: 0.66, fov: 31 },
      { t: 17.4, at: [PLATE.x, 0.05, PLATE.z], az: 4, el: 40, d: 0.66, fov: 31 },
      { t: 19.6, at: [PLATE.x, 0.04, PLATE.z], az: -10, el: 32, d: 0.5, fov: 30 },
      { t: 30.0, at: [PLATE.x, 0.04, PLATE.z], az: 10, el: 26, d: 0.46, fov: 30 }
    ],
    focus(t) { return t < 6.2 ? V3(FISH.x + headMid, bt + 0.03, FISH.z) : t < 11.6 ? V3(PLATE.x, 0.05, PLATE.z) : t < 16.8 ? V3(ST.x, 0.12, ST.z) : V3(PLATE.x, 0.05, PLATE.z); },
    init(F) {
      F.pivot.scale.setScalar(sFit);
      hinge.position.set(0, 0, zBack); hinge.add(F.pivot); F.pivot.position.set(0, 0, -zBack);
      headG.position.copy(FISH);
      Fb.pivot.position.copy(FISH);
      cl0.position.copy(CL_REST); cl0.quaternion.copy(CL_REST_Q);
      spn.position.copy(SP_REST); spn.rotation.set(0, 0.5, 0);
      lid.position.copy(LID_ON); ld.position.copy(LD_REST);
      ginger.forEach((g) => { g.position.copy(g.userData.home); });
      st.phase = 0;
    },
    anim(t, dt, X) {
      const F = X.F;
      // ---- the cuts, in order: behind the gills, then down the middle of the head
      if (t >= 2.4 && st.phase < 1) {
        st.phase = 1;
        cutParts(F, [{ n: V3(-1, 0, 0), d: headCutRaw }]);
        st.capX = sectionCap(F, headCutRaw - 0.0005, 1, { clip: true });
      }
      if (t >= 4.6 && st.phase < 2) {
        st.phase = 2;
        cutParts(F, [{ n: V3(-1, 0, 0), d: headCutRaw }, { n: V3(0, 1, 0), d: 0 }]);
        cutParts(F2, [{ n: V3(-1, 0, 0), d: headCutRaw }, { n: V3(0, -1, 0), d: 0 }]);
        F2.pivot.visible = true;
        st.capX.material.clippingPlanes = F.clipWorld; st.capX.material.needsUpdate = true;
        st.capX2 = sectionCap(F2, headCutRaw - 0.0005, 1, { clip: true });
        st.capF = splitCap(F, 0, xs - 0.01, headCutRaw, -1);
        st.capF2 = splitCap(F2, 0, xs - 0.01, headCutRaw, 1);
        const pasteH = Math.min(0.016, FI.h * 0.18);
        st.paste = [pasteOn(F, st.capF, pasteH, 0xb81608), pasteOn(F2, st.capF2, pasteH, 0xb01406)];
        for (const [P, cap, pa] of [[F, st.capF, st.paste[0]], [F2, st.capF2, st.paste[1]]]) if (cap) P.top = (x, z) => (x <= headCutRaw && cap.userData.inside(x, z) ? (pa && pa.visible ? pa.userData.height(x, z) * (pa.userData.k || 0) : 0) : null);
        const b1 = partBox(F2);
        restY = -b1.min.y * sFit + 0.0006;
        spanZ = (b1.max.z * sFit - zBack) * 2;
        // Measure exact seating height on the curved oval platter across both opened halves
        const keepH = headG.position.clone(), keepRot = hinge.rotation.x, keepHY = hinge.position.y;
        hinge.rotation.x = Math.PI; hinge.position.y = 0;
        headG.position.set(PLATE.x - headMid, 0, PLATE.z - zBack);
        headG.updateMatrixWorld(true);
        let needPl = pf + restY + 0.001;
        const _v = V3();
        for (const P of [F, F2]) {
          P.fish.group.traverse((o) => {
            if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
            const isFin = !!(o.material && o.material.transparent);
            const pa2 = o.geometry.attributes.position;
            const stp = isFin ? 6 : 3;
            for (let q = 0; q < pa2.count; q += stp) {
              _v.fromBufferAttribute(pa2, q);
              let kept = true;
              if (P.clipLocal) for (const pl2 of P.clipLocal) if (pl2.distanceToPoint(_v) < -0.0005) { kept = false; break; }
              if (!kept) continue;
              _v.applyMatrix4(o.matrixWorld);
              const sy = vesselInnerY(platter, _v.x, _v.z);
              if (sy != null) needPl = Math.max(needPl, sy + (isFin ? 0.002 : 0.012) - _v.y);
            }
          });
        }
        st.plateHeadY = needPl;
        headG.position.copy(keepH); hinge.rotation.x = keepRot; hinge.position.y = keepHY;
        headG.updateMatrixWorld(true);
      }
      Fb.pivot.visible = t >= 2.4;
      if (bodyCap) bodyCap.visible = t >= 2.4;
      const aside = K.kf(t, [[0, 0], [2.7, 0], [3.3, 1]]);
      const maxBackZ = Math.min(0.09, Math.max(0.03, bHalfD - Wd * 0.55 - 0.01));
      Fb.pivot.position.copy(FISH).add(V3(0.035 * aside, 0, -maxBackZ * aside));
      Fb.pivot.rotation.y = 0.14 * aside;
      // ---- the halves open along the back
      const open = K.smooth(4.9, 5.3, t) * 0.5 + 0.5 * K.seg(t, 5.3, 5.52, 'in');
      hinge.rotation.x = open * Math.PI;
      hinge.position.y = Math.sin(open * Math.PI) * (Math.max(0, Wd - h * 0.3) + 0.03 * (1 - K.smooth(5.3, 5.52, t)));
      // ---- carried on the cleaver to the plate, then 3-stage vertical lift into/out of steamer
      const carry = K.kf(t, [[0, 0], [6.0, 0], [7.0, 1]]);
      const onBoard = FISH.clone(); if (st.phase >= 2) onBoard.y = bt + restY;
      const onPlate = V3(PLATE.x - headMid, st.plateHeadY || (pf + restY + 0.004), PLATE.z - zBack);
      const yClear = stm.position.y + sdep + 0.055;
      const upIn = K.smooth(11.2, 11.55, t), acIn = K.smooth(11.45, 11.95, t), dnIn = K.smooth(11.85, 12.2, t);
      const upOut = K.smooth(16.4, 16.75, t), acOut = K.smooth(16.65, 17.15, t), dnOut = K.smooth(17.05, 17.4, t);
      const pp = V3(
        mix(mix(PLATE.x, ST.x, acIn), PLATE.x, acOut),
        mix(mix(mix(mix(PLATE.y, yClear, upIn), stFloor, dnIn), yClear, upOut), PLATE.y, dnOut),
        mix(mix(PLATE.z, ST.z, acIn), PLATE.z, acOut)
      );
      platter.position.copy(pp);
      platter.updateMatrixWorld(true);
      const dp = pp.clone().sub(PLATE);
      const hp = V3().lerpVectors(onBoard, onPlate, carry); hp.y += bumpf(carry) * 0.095;
      if (carry > 0.6 && t < 7.4) hp.y += K.smooth(6.6, 7.0, t) * (1 - K.smooth(7.05, 7.38, t)) * 0.008;
      headG.position.copy(hp).add(carry >= 1 ? dp : V3());
      headG.updateMatrixWorld(true);
      // ---- the cleaver: the chop; the split, flat through the middle; then under the halves
      const cw = K.kf(t, [[0, 0], [1.2, 0], [1.6, 1], [7.0, 1], [7.4, 0]]);
      let cp, cq;
      if (t < 3.2) {
        const down = K.kf(t, [[0, 0], [1.6, 0], [2.0, -0.25], [2.4, 1], [2.7, 1], [3.1, 0]]);
        cq = K.qOf(0, Math.PI / 2, 0);
        const edgeY = down >= 0 ? mix(FISH.y + h / 2 + 0.04, bt + 0.0007, down) : FISH.y + h / 2 + 0.04 - down * 0.2;
        cp = V3(FISH.x + headCut + 0.0016, edgeY, FISH.z + Wd * 0.6 + 0.02);
      } else if (t < 5.0) {
        cq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(-1, 0, 0), V3(0, 0, 1), V3(0, 1, 0)));
        const u = K.smooth(3.6, 4.6, t);
        const zEdge = mix(FISH.z + Wd * 0.6, FISH.z + zBack - 0.012, u);
        cp = V3(FISH.x + headCut + 0.012, FISH.y, zEdge).add(V3(0, -0.0014, 0));
      } else {
        cq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(-1, 0, 0), V3(0, 0, 1), V3(0, 1, 0)));
        const under = headG.localToWorld(V3(headCut + 0.01, -restY - 0.002, zBack + 0.05));
        if (t > 7.0) {
          const outC = K.smooth(7.0, 7.4, t);
          under.x += outC * 0.14;
          under.y += outC * 0.06;
        }
        cp = under;
      }
      if (cw > 0.001) {
        cl0.position.lerpVectors(CL_REST, cp, cw);
        cl0.position.y += bumpf(cw) * 0.06 * (cw < 1 ? 1 : 0);
        cl0.quaternion.copy(CL_REST_Q).slerp(cq, cw);
        if (t > 6.4) K.placeToolOver(cl0, (x, z) => vesselInnerY(platter, x, z), 0.014);
      } else { cl0.position.copy(CL_REST); cl0.quaternion.copy(CL_REST_Q); }
      // ---- ginger slices on the cut faces
      const faceAt = (x, z) => { let y = null; for (const P of [F, F2]) { const v = P.topWorld ? P.topWorld(x, z) : null; if (v != null) y = Math.max(y ?? -1, v); } return y; };
      ginger.forEach((g, i) => {
        const e = K.smooth(7.4 + i * 0.1, 7.8 + i * 0.1, t);
        const x = PLATE.x + mix(-0.32, 0.32, (i + 0.5) / 6) * headLen, z = PLATE.z + (i % 2 ? -1 : 1) * Math.min(spanZ * 0.22, plInRz * 0.65);
        const y = faceAt(x + dp.x, z + dp.z);
        const wy = vesselInnerY(platter, x + dp.x, z + dp.z);
        const baseLocal = y != null ? y - dp.y : (wy != null ? wy - dp.y : pf);
        const to = V3(x, baseLocal + 0.0014, z).add(carry >= 1 ? dp : V3());
        g.position.lerpVectors(g.userData.home, to, e); g.position.y += bumpf(e) * 0.08;
        g.rotation.set(0, i, 0);
      });
      // ---- three generous spoonfuls of Hunan 双色剁椒 · 金银蒜蓉 · 豆豉 heaped over the two split head halves
      const sw = K.kf(t, [[0, 0], [8.2, 0], [8.6, 1], [11.0, 1], [11.3, 0]]);
      const cyc = cl((t - 8.6) / 0.8, 0, 2.999), cu = cyc - Math.floor(cyc);
      if (!st.chilli && st.phase >= 2 && carry >= 1) {
        const grid = new Map();
        const sampleOnHead = (i, total, spread = 1) => {
          const k = Math.min(2, Math.floor(i / (total / 3)));
          const a = Math.random() * TAU, r = Math.pow(Math.random(), 0.78) * spread;
          let x = PLATE.x + mix(-0.33, 0.33, (k + 0.5) / 3) * headLen + Math.cos(a) * r * headLen * 0.24;
          let z = PLATE.z + Math.sin(a) * r * Math.min(spanZ * 0.45, plInRz * 0.82);
          const uE = Math.hypot((x - PLATE.x) / Math.max(0.04, plInRx * 0.88), (z - PLATE.z) / Math.max(0.04, plInRz * 0.86));
          if (uE > 1) { x = PLATE.x + (x - PLATE.x) / uE; z = PLATE.z + (z - PLATE.z) / uE; }
          const y0 = faceAt(x, z);
          const key = `${Math.round(x / 0.007)},${Math.round(z / 0.007)}`;
          const n = grid.get(key) || 0; grid.set(key, n + 1);
          let top = y0;
          if (top != null) {
            for (const [P, pa] of [[F, st.paste && st.paste[0]], [F2, st.paste && st.paste[1]]]) {
              if (!pa) continue;
              const q = P.pivot.worldToLocal(V3(x, top, z));
              const hh = pa.userData.height(q.x, q.z) * sFit;
              if (hh > 0) top = Math.max(top, y0 + hh);
            }
          }
          const wy = vesselInnerY(platter, x, z) ?? (PLATE.y + pf);
          return { p: V3(x, (top != null ? top : wy) + 0.0018 + Math.min(n, 4) * 0.0009, z), t0: 9.05 + k * 0.8 + Math.random() * 0.26 };
        };
        st.chilli = [
          // Vivid ruby-red & jade-green hand-chopped chilies (双色剁椒)
          scatter(root, 'chop', 'chopChilli', 230, (i) => ({ ...sampleOnHead(i, 230, 1.0), s: 0.85 + Math.random() * 0.5 }), { fall: 0.07, dur: 0.25, lift: 0.0012, tilt: 0.45 }),
          scatter(root, 'chop', 'greenChilli', 84, (i) => ({ ...sampleOnHead(i, 84, 0.96), s: 0.82 + Math.random() * 0.45 }), { fall: 0.07, dur: 0.25, lift: 0.0013, tilt: 0.45 }),
          scatter(root, 'chop', 'yellowChilli', 34, (i) => ({ ...sampleOnHead(i, 34, 0.9), s: 0.78 + Math.random() * 0.4 }), { fall: 0.07, dur: 0.25, lift: 0.0013, tilt: 0.45 }),
          // Golden sautéed & ivory steamed minced garlic (金银蒜蓉)
          scatter(root, 'mince', 'garlicGold', 68, (i) => ({ ...sampleOnHead(i, 68, 0.86), s: 0.9 + Math.random() * 0.45 }), { fall: 0.065, dur: 0.24, lift: 0.0014, tilt: 0.5 }),
          scatter(root, 'mince', 'garlic', 44, (i) => ({ ...sampleOnHead(i, 44, 0.82), s: 0.85 + Math.random() * 0.4 }), { fall: 0.065, dur: 0.24, lift: 0.0014, tilt: 0.5 }),
          // Glossy dark fermented black beans (浏阳豆豉)
          scatter(root, 'bean', 'douchi', 28, (i) => ({ ...sampleOnHead(i, 28, 0.92), s: 0.88 + Math.random() * 0.32 }), { fall: 0.07, dur: 0.26, lift: 0.0015, tilt: 0.3 })
        ];
      }
      if (st.chilli) { for (const im of st.chilli) { im.position.copy(dp); im.userData.update(t); } }
      if (st.paste) { const k = K.smooth(9.0, 11.0, t); for (const pa of st.paste) if (pa) { pa.userData.k = k; pa.userData.grow(k); } }
      {
        const scoop = V3(BOWL.x, 0.064, BOWL.z);
        const k = Math.min(2, Math.floor(cyc));
        const over = V3(PLATE.x + mix(-0.33, 0.33, (k + 0.5) / 3) * headLen, pf + restY * 2 + 0.08, PLATE.z);
        const p = V3().lerpVectors(scoop, over, ss(0.12, 0.45, cu) * (1 - ss(0.7, 1.0, cu)));
        p.y += bumpf(ss(0.12, 0.45, cu)) * 0.03;
        const tip = ss(0.45, 0.55, cu) * (1 - ss(0.6, 0.7, cu));
        spn.position.lerpVectors(SP_REST, p, sw); spn.position.y += bumpf(sw) * 0.055 * (sw < 1 ? 1 : 0);
        spn.rotation.set(-0.3 * sw, 0.5 + 0.3 * sw, -1.4 * tip * sw);
        spn.userData.fill.visible = sw > 0.99 && cu > 0.12 && cu < 0.52;
        spn.userData.fill.material.color.setHex(0xd42210);
      }
      // ---- the lid
      const lw = K.kf(t, [[0, 1], [10.4, 1], [11.1, 0], [12.4, 0], [13.1, 1], [15.8, 1], [16.4, 0]]);
      lid.position.lerpVectors(LID_OFF, LID_ON, lw);
      const moving = lw > 0.001 && lw < 0.999;
      lid.position.y += moving ? bumpf(lw) * 0.16 : 0;
      lid.rotation.set(moving ? bumpf(lw) * 0.2 : 0, 0, moving ? -bumpf(lw) * 0.4 : 0);
      if (t > 13.1 && t < 15.8 && Math.random() < dt * 34) X.steam.emit(ST.x + (Math.random() - 0.5) * 0.06, LID_ON.y + 0.07, ST.z + (Math.random() - 0.5) * 0.06, { size: 0.06, life: 3, drift: 0.03, alpha: 0.4, rise: 1.3 });
      if (t > 15.8 && t < 17.6 && Math.random() < dt * 40) X.steam.emit(ST.x + (Math.random() - 0.5) * sr, stFloor + 0.04, ST.z + (Math.random() - 0.5) * sr, { size: 0.08, life: 2.6, drift: 0.05, alpha: 0.5, rise: 1.4 });
      // ---- steamed: flaky snow-ivory cut faces, moist collagen sheen, glistening chili-soy pool!
      const steamed = K.kf(t, [[0, 0], [13.1, 0], [15.8, 1]]);
      const hotOilGloss = K.smooth(18.4, 19.3, t);
      for (const P of [F, F2, Fb]) { P.CU.steam.value = steamed * 0.72; K.cookFish(P, steamed * 0.15, 0xf8efe2, 0.35 + hotOilGloss * 0.62); }
      for (const c of [st.capX, st.capX2, st.capF, st.capF2]) capCook(c, steamed, 0xfffcf6, 0);
      gm('chopChilli').roughness = mix(0.20, 0.09, steamed);
      gm('greenChilli').roughness = mix(0.22, 0.10, steamed);
      duoPool.visible = t > 16.0;
      duoPool.position.set(pp.x, pp.y + pf + 0.0014, pp.z);
      { const pk = Math.max(0.001, K.smooth(16.0, 18.0, t)); duoPool.scale.set(pk * (duoRx0 / Math.max(1e-4, duoRz0)), 1, pk); }
      duoPool.userData.flow(dt, 0.35);
      // ---- curled emerald scallion threads (打卷葱丝) & bias-cut scallion rings seated flush on the chopped chili mound
      if (!st.scallion && t > 17.4) {
        const atScallion = () => {
          let x = PLATE.x + (Math.random() - 0.5) * headLen * 0.84;
          let z = PLATE.z + (Math.random() - 0.5) * Math.min(spanZ * 0.66, plInRz * 1.56);
          const uE = Math.hypot((x - PLATE.x) / Math.max(0.04, plInRx * 0.85), (z - PLATE.z) / Math.max(0.04, plInRz * 0.83));
          if (uE > 1) { x = PLATE.x + (x - PLATE.x) / uE; z = PLATE.z + (z - PLATE.z) / uE; }
          const yf = faceAt(x, z);
          const wy = vesselInnerY(platter, x, z) ?? (PLATE.y + pf);
          const y = yf != null ? yf + 0.0028 : wy + 0.001;
          return { p: V3(x, y, z), t0: 17.6 + Math.random() * 0.42 };
        };
        st.scallion = [
          scatter(root, 'curledScallion', 'scallion', 42, atScallion, { fall: 0.08, lift: 0.0014, tilt: 0.22 }),
          scatter(root, 'ring', 'scallion', 44, atScallion, { fall: 0.08, lift: 0.0012, tilt: 0.25 })
        ];
      }
      if (st.scallion) for (const scM of st.scallion) scM.userData.update(t);
      const lw2 = K.kf(t, [[0, 0], [18.0, 0], [18.4, 1], [19.4, 1], [19.7, 0]]);
      if (lw2 > 0.001) {
        const scoop = V3(OILP.x, 0.035, OILP.z);
        const over = V3(PLATE.x - headLen * 0.3 + K.smooth(18.6, 19.3, t) * headLen * 0.6, Math.max(pf + restY * 2 + 0.14, stm.position.y + sdep + 0.09), PLATE.z);
        const u = K.kf(t, [[18.4, 0], [18.68, 1]]);
        const lp = V3().lerpVectors(scoop, over, u);
        lp.y += bumpf(u) * 0.12;
        ld.position.lerpVectors(LD_REST, lp, lw2);
        ld.position.y += bumpf(lw2) * 0.07 * (lw2 < 1 ? 1 : 0);
        const tip = t > 18.68 && t < 19.3 ? 1 : 0;
        ld.rotation.set(0, 0, tip * 1.15);
        ld.userData.fill.visible = !tip && u < 0.99; ld.userData.fill.material.color.setHex(0xe0a840);
        if (tip) { ld.updateMatrixWorld(true); pourO.set(ld.localToWorld(V3(-0.035, 0, 0)), V3(-0.1, 0.05, 0), pf + 0.02, 0.8, dt); } else pourO.set(V3(), V3(), 0, 0, dt);
      } else { ld.position.copy(LD_REST); ld.rotation.set(0, 0, 0); pourO.set(V3(), V3(), 0, 0, dt); }
      if (t > 18.7 && t < 19.8) {
        if (Math.random() < dt * 40) X.steam.emit(PLATE.x + (Math.random() - 0.5) * headLen, pf + restY * 2 + 0.02, PLATE.z + (Math.random() - 0.5) * 0.04, { size: 0.04, life: 2.0, drift: 0.05, alpha: 0.42, rise: 1.5 });
        if (Math.random() < dt * 40) spit.spawn(PLATE.x + (Math.random() - 0.5) * headLen, pf + restY * 2 + 0.01, PLATE.z, 0.01, { burst: 0.7, floor: pf });
      }
      if (t > 19.6 && Math.random() < dt * 6) X.steam.emit(PLATE.x + (Math.random() - 0.5) * headLen, pf + restY * 2, PLATE.z, { size: 0.04, life: 3, drift: 0.02, alpha: 0.2 });
      oilTop.userData.flow(dt, 1.5);
      if (Math.random() < dt * 4) X.steam.emit(OILP.x, 0.03, OILP.z, { size: 0.03, life: 2.5, drift: 0.02, alpha: 0.18, tint: 0xb8b2a8 });
      fl.userData.tick(t, t < 16.2 ? 1.0 : 0.16);
      /* ---------------- the cook's hands ---------------- */
      X.hands.tool('R', cl0, cw);
      const hold = K.kf(t, [[0, 0], [1.45, 0], [1.75, 1], [2.6, 1], [3.0, 0]]);
      if (hold > 0.01) X.hands.onFish('L', t < 2.4 ? F : Fb, 0.28, 0.05, Math.PI - 0.2, hold, bt);
      const hw = K.kf(t, [[0, 0], [3.3, 0], [3.6, 1], [4.3, 1], [4.55, 0]]);
      if (hw > 0.01) X.hands.onFish('L', F, ((xs + headCutRaw) / 2) / L, -0.05, Math.PI - 0.25, hw, bt);
      const ow = K.kf(t, [[0, 0], [4.7, 0], [4.92, 1], [5.08, 1], [5.26, 0]]);
      if (ow > 0.01) {
        let e = F.pivot.localToWorld(V3((xs + headCutRaw) / 2, FI.h * 0.36, FI.w * 0.5 + 0.018 / sFit));
        if (t > 5.06) { e = (hinge.userData.eLet ||= e.clone()).clone(); e.y += K.smooth(5.06, 5.26, t) * 0.065; } else hinge.userData.eLet = null;
        X.hands.pinch('L', e, Math.PI - 0.3, ow, V3(0.15, 0.28, 1).normalize());
      }
      const gw = K.kf(t, [[0, 0], [7.2, 0], [7.4, 1], [8.3, 1], [8.5, 0]]);
      if (gw > 0.01) {
        const g = ginger[cl(Math.floor((t - 7.4) / 0.1), 0, 5)];
        const gp = g.position.clone().add(V3(0, 0.018, 0));
        gp.y = Math.max(gp.y, bt + 0.022);
        X.hands.pinch('L', gp, Math.PI - 0.4, gw, V3(-0.35, 0.14, 0.93).normalize());
      }
      X.hands.tool('R', spn, sw);
      X.hands.tool('L', lid, moving ? 1 : 0);
      const plMove = Math.max(K.kf(t, [[11.2, 0], [11.35, 1], [12.05, 1], [12.2, 0]]), K.kf(t, [[16.4, 0], [16.55, 1], [17.25, 1], [17.4, 0]]));
      if (plMove > 0.02) {
        const rimR = platter.localToWorld(V3(prx * 0.68, 0.062, prz + 0.022));
        const rimL = platter.localToWorld(V3(-prx * 0.68, 0.062, prz + 0.022));
        X.hands.pinch('R', rimR, Math.PI - 0.3, plMove * 1.3, V3(-0.2, 0.38, 0.90).normalize());
        if (!moving) X.hands.pinch('L', rimL, Math.PI + 0.3, plMove * 1.3, V3(0.2, 0.38, 0.90).normalize());
      }
      X.hands.tool('R', ld, lw2);
    }
  };
  return st;
};
