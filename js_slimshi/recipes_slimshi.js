/* The dishes, as sequences: the fish cooked in liquid (the milky soup; the pickled-mustard fish,
   sliced and poached). One entry per technique; dishes_slimshi.js names the dish and the kitchen,
   this is what the cook does with their hands. Each recipe returns a station in the same shape
   the four original kitchens use ({ look, group, duration, keys, focus, init, anim, extraFx,
   tickers }), built in the room of the kitchen that was chosen.

   The rooms, the light and most of the gear are the kitchen module's (cook_slimshi.js); a recipe
   gets them through the kit K it is handed. Times are seconds from the start of the dish. Every
   move a hand makes is on a tool's handle or a pinch at a real point; every contact was measured
   with cookclip_slimshi.js. */

import * as THREE from 'three';
import { PACK_K_MAPS, applyCustomMap } from './customtex_slimshi.js';
import { RECIPES, V3, TAU, cl, mix, ss, bumpf, bob, fm, longWok, kettle, shovel, ladle, Stream, tofuCubes, gingerCoins, scallionRings, curledScallionRibbons, gingerThreads, oilDropletGeo, laminarGasFlame, room, soupVessel, wholeFishPlatterDims } from './recipekit_slimshi.js';
import { scatter, vesselInnerY, vesselInnerRXZ, restVesselPos, boardRestPos, fitFishInSpan, fullFishBox, gojiBerries, shiitakeSlices, bambooSlices, braisedGarlicCloves } from './cookfood_slimshi.js';
import { lemonSlice } from './recipes2_slimshi.js';

export { RECIPES };

/* ------------------------------------------------------------------ 鱼汤: milky fish soup */
/* Ginger fried in a film of oil, the fish seared gold on both sides, a kettle of boiling water
   poured over it, a hard boil until the broth turns white, tofu and goji berries, the wok tipped
   into the bowl, golden collagen oil beads and scallion on top. */
RECIPES.soup = (L, FI, K, kitchen) => {
  const h0 = FI.h;
  const root = room(K, kitchen);
  const BOARD = V3(-0.48, 0, 0.18);
  const board = K.cuttingBoard(Math.min(L, 0.56)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.42) * 0.5, bHalfD = (board.userData.d || 0.28) * 0.5;
  // the wok on a ring, big enough for the fish to lie in, spaced clear of the serving vessel
  const wr = cl(L * 0.86, 0.18, 0.34);
  const W = V3(0.06, 0, -0.14);
  const ring = K.gasRing(0.26); ring.position.set(W.x, 0.004, W.z); root.add(ring);
  const RING_TOP = 0.06;
  const wok = longWok(wr); root.add(wok);
  const wokRest = V3(W.x, RING_TOP, W.z);
  // Multi-crown laminar gas burner flame under the wok (machined brass cap + feathered cyan/royal-blue crowns)
  const flames = laminarGasFlame(root, W.x, W.z, 0.088, { y: 0.026 });
  // the liquid in the wok: a film of oil, then the milky bone broth (`cook_liquid_milky_carp_soup_oilbeads_uv_slimshi.jpg`)
  const soup = K.liquid(wr * 0.6, { color: 0xdfa844, opacity: 0.26, rough: 0.025, ripple: 0.14, env: 0.65, depth: 0.01, meniscus: 0.002 });
  soup.userData.noClip = true; wok.add(soup);
  applyCustomMap(soup.material, 'map', PACK_K_MAPS.cookLiquidMilkySoup, {
    repeat: [1.8, 1.8],
    srgb: true
  });
  const boil = new K.Bubbles(wok, 120, { r: wr * 0.5, x: 0, y: 0.01, z: 0, color: 0xfffaf0, size: 0.006, opacity: 0.85, rough: 0.04 });
  boil.mesh.userData.noClip = true;
  const fatBeads = new THREE.Group(); fatBeads.userData.noClip = true; wok.add(fatBeads);
  {
    const oGeo = oilDropletGeo();
    for (let i = 0; i < 44; i++) {
      const rBead = 0.0008 + Math.pow(Math.random(), 1.8) * 0.0022;
      const b = new THREE.Mesh(oGeo, fm('oilBead'));
      b.scale.set(rBead, rBead, rBead * (0.85 + Math.random() * 0.3));
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.85;
      b.userData.o = [Math.cos(a) * rr, Math.sin(a) * rr, Math.random() * 6];
      fatBeads.add(b);
    }
  }
  // the kettle, the tofu on a saucer, the ginger and scallion on the board, the bowl
  const ket = kettle(); root.add(ket);
  const KET = V3(0.62, 0, -0.32);
  const SAUCER = V3(-0.18, 0, -0.36);
  const saucer = K.plate(0.085); saucer.position.copy(SAUCER); root.add(saucer);
  saucer.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); });
  const saucerInnerY = vesselInnerY(saucer, SAUCER.x, SAUCER.z) ?? 0.005;
  const tofu = tofuCubes(12, cl(L * 0.095, 0.018, 0.026));
  tofu.forEach((c, i) => {
    const a = (i / 12) * TAU, rr = 0.016 + (i % 3) * 0.0095;
    const sx = SAUCER.x + Math.cos(a) * rr, sz = SAUCER.z + Math.sin(a) * rr * 0.82;
    const s = c.userData.s;
    let syMax = saucerInnerY;
    for (const ox of [-0.5, 0.5]) for (const oz of [-0.5, 0.5]) {
      const wy = vesselInnerY(saucer, sx + ox * s, sz + oz * s);
      if (wy != null) syMax = Math.max(syMax, wy);
    }
    c.userData.home = V3(sx, syMax + s * 0.5 + 0.0006, sz);
    c.userData.ph = Math.random() * 6;
    root.add(c);
  });
  const ginger = gingerCoins(6);
  ginger.forEach((gc, i) => {
    const gx = cl(BOARD.x + bHalfW * 0.36 + (i % 3) * 0.026, BOARD.x - bHalfW + 0.022, BOARD.x + bHalfW - 0.022);
    const gz = cl(BOARD.z + bHalfD * 0.58 + Math.floor(i / 3) * 0.024, BOARD.z - bHalfD + 0.022, BOARD.z + bHalfD - 0.020);
    gc.userData.home = V3(gx, bt + 0.0014, gz);
    gc.userData.ph = Math.random() * 6;
    root.add(gc);
  });
  const goji = gojiBerries(14);
  goji.forEach((gb, i) => { gb.userData.home = V3(SAUCER.x + (Math.random() - 0.5) * 0.03, saucerInnerY + 0.003, SAUCER.z + (Math.random() - 0.5) * 0.03); gb.visible = false; root.add(gb); void i; });
  const rings = scallionRings(40);
  rings.forEach((sr) => {
    const rx = cl(BOARD.x - bHalfW * 0.58 + (Math.random() - 0.5) * 0.045, BOARD.x - bHalfW + 0.018, BOARD.x + bHalfW - 0.018);
    const rz = cl(BOARD.z + bHalfD * 0.65 + (Math.random() - 0.5) * 0.034, BOARD.z - bHalfD + 0.018, BOARD.z + bHalfD - 0.018);
    sr.userData.home = V3(rx, bt + 0.002, rz);
    root.add(sr);
  });
  // the serving vessel holds the whole fish: its inner radius at the rim is over half the fish
  const vr = cl(kitchen === 'niuti' ? L * 0.74 : L * 0.68, 0.14, 0.33);
  const BOWL = V3(0.52, 0, 0.32);
  const bowl = soupVessel(K, kitchen, vr); bowl.position.copy(BOWL); root.add(bowl);
  const bowlTop = bowl.userData.top, bowlFloor = bowl.userData.floor;
  const bowlSoupBaseR = bowl.userData.rIn * 0.98;
  const bowlSoup = K.liquid(bowlSoupBaseR, { color: 0xf7f1e2, opacity: 0.96, rough: 0.025, ripple: 0.11, env: 0.92, depth: 0.032, meniscus: 0.0032 });
  bowlSoup.visible = false; bowlSoup.userData.noClip = true; root.add(bowlSoup);
  applyCustomMap(bowlSoup.material, 'map', PACK_K_MAPS.cookLiquidMilkySoup, {
    repeat: [1.6, 1.6],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xfffdf8); }
  });
  const bowlFat = new THREE.Group(); bowlFat.visible = false; bowlFat.userData.noClip = true; root.add(bowlFat);
  {
    const oGeo = oilDropletGeo();
    for (let i = 0; i < 52; i++) {
      // Natural oil-droplet clusters: larger golden collagen drops + tiny satellite micro-droplets
      const isMain = i % 3 === 0;
      const rBead = isMain ? (0.0018 + Math.random() * 0.0018) : (0.0006 + Math.random() * 0.0010);
      const b = new THREE.Mesh(oGeo, fm('oilBead'));
      b.scale.set(rBead, rBead, rBead * (0.88 + Math.random() * 0.24));
      const clusterIdx = Math.floor(i / 3);
      const baseA = (clusterIdx * 2.399) % TAU;
      const baseR = Math.sqrt((clusterIdx + 0.5) / 18) * 0.82;
      const jitterX = isMain ? 0 : (Math.random() - 0.5) * 0.07;
      const jitterZ = isMain ? 0 : (Math.random() - 0.5) * 0.07;
      b.userData.o = [Math.cos(baseA) * baseR + jitterX, Math.sin(baseA) * baseR + jitterZ, Math.random() * 6];
      bowlFat.add(b);
    }
  }
  // Gracefully curled emerald scallion ribbons & fine translucent golden ginger threads crowning the soup
  const soupRibbons = [
    ...curledScallionRibbons(10, 0.036),
    ...gingerThreads(8, 0.030)
  ];
  soupRibbons.forEach((rb, idx) => {
    rb.visible = false;
    rb.userData.ry = (idx * 1.93) % TAU;
    rb.userData.uX = ((idx % 6) / 5 - 0.5) * 0.56;
    rb.userData.uZ = (((idx * 3) % 5) / 4 - 0.5) * 0.42;
    root.add(rb);
  });
  const sh = shovel(); root.add(sh);
  const SH_REST = V3(-0.1, 0.004, 0.06);
  const pourW = new Stream(root, fm('water'), 0.0055);
  const pourS = new Stream(root, fm('milk'), 0.012);
  const spit = new K.Drips(root, 140, { color: 0xffe0a0, size: 0.003, opacity: 0.9 });
  const D = 21.5;

  /* Where the fish lies in the wok: sample actual scaled skin & fin vertices on both flanks
     so neither snout, tail fin nor high dorsal back ever pierces the curved iron wok wall. */
  const restInWok = (F) => {
    const fs = F._fitScale || F.pivot.scale.x || 1;
    let need = -1e9;
    const half = F.len * fs * 0.5, hw = F.w * fs * 0.5, hh = h0 * fs;
    for (let i = -6; i <= 6; i++) for (let j = -2; j <= 2; j++) {
      const ux = (i / 6) * F.len * 0.5, uz = (j / 2) * F.w * 0.5;
      const x = ux * fs, z = uz * fs;
      const u1 = F.top ? F.top(ux, uz, true) : null, t2 = F.top ? F.top(ux, -uz) : null;
      const taper = -hh / 2 * Math.sqrt(Math.max(0, 1 - (x / Math.max(1e-4, half)) ** 2));
      const under = Math.min(u1 != null ? u1 * fs : taper, t2 != null ? -t2 * fs : taper);
      need = Math.max(need, wok.userData.bottom(Math.hypot(x, z)) - under);
    }
    const fb = fullFishBox(F, true);
    if (!fb.isEmpty()) {
      for (const lx of [fb.min.x, fb.max.x, (fb.min.x + fb.max.x) * 0.5]) {
        for (const lz of [fb.min.z, fb.max.z, 0]) {
          const r = Math.hypot(lx * fs, lz * fs);
          const underFin = Math.min(fb.min.y * fs, -fb.max.y * fs) * 0.35;
          need = Math.max(need, wok.userData.bottom(Math.min(wr * 0.98, r)) - underFin);
        }
      }
    }
    return need + 0.0014;
  };
  /* Tipped out, the fish is a stiff body on a curved iron: for where it is along the wok it
     takes the tilt that lets it sit lowest, resting on the wall at one end and the floor or the
     lip at the other, never sunk into either (all in the wok's own frame) */
  const chordInWok = (F, c) => {
    const fs = F._fitScale || F.pivot.scale.x || 1;
    const half = F.len * fs * 0.5, hw = F.w * fs * 0.4, rimR = 0.2 * wok.userData.k, h2 = F.h * fs * 0.5;
    let best = null;
    for (let th = -0.35; th <= 0.3501; th += 0.025) {
      const cs = Math.cos(th), sn = Math.sin(th);
      let need = -1e9;
      for (let i = -8; i <= 8; i++) {
        const sx = (i / 8) * half, hs = h2 * (1 - 0.45 * (i / 8) * (i / 8));
        for (let j = -1; j <= 1; j++) {
          const x = c + sx * cs + hs * sn, r = Math.hypot(x, j * hw);
          const floor = r <= rimR ? wok.userData.bottom(r) : r <= rimR + 0.012 ? wok.userData.rimY + 0.003 : -1e9;
          need = Math.max(need, floor - sx * sn + hs * cs);
        }
      }
      if (!best || need < best.y - 1e-5) best = { y: need + 0.0022, th };
    }
    return best;
  };
  let wokRestY = 0, wokOffsetX = 0, wokOffsetZ = 0;
  const fishInWok = () => wok.localToWorld(V3(wokOffsetX, wokRestY, wokOffsetZ));

  const st = {
    look: kitchen, group: root, duration: D, extraFx: [spit], tickers: [boil],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.9, fov: 40 },
      { t: 1.4, at: [W.x - 0.1, 0.1, W.z + 0.05], az: -10, el: 44, d: 0.62, fov: 32 },
      { t: 3.6, at: [W.x, 0.1, W.z], az: 8, el: 46, d: 0.56, fov: 31 },
      { t: 6.2, at: [W.x, 0.1, W.z], az: 16, el: 34, d: 0.5, fov: 30 },
      { t: 8.6, at: [W.x + 0.12, 0.16, W.z - 0.04], az: 22, el: 30, d: 0.72, fov: 32 },
      { t: 10.8, at: [W.x, 0.1, W.z], az: 12, el: 40, d: 0.5, fov: 30 },
      { t: 13.0, at: [W.x - 0.02, 0.1, W.z - 0.04], az: -6, el: 36, d: 0.56, fov: 31 },
      { t: 15.0, at: [(W.x + BOWL.x) / 2, 0.16, (W.z + BOWL.z) / 2], az: 10, el: 34, d: 0.8, fov: 32 },
      { t: 17.4, at: [BOWL.x, bowlTop * 0.72, BOWL.z], az: 4, el: 40, d: 0.74, fov: 31 },
      { t: 19.6, at: [BOWL.x, bowlTop * 0.72, BOWL.z], az: -10, el: 42, d: 0.52, fov: 30 },
      { t: 28.0, at: [BOWL.x, bowlTop * 0.72, BOWL.z], az: 10, el: 38, d: 0.48, fov: 30 }
    ],
    focus(t) { return t < 2.2 ? V3(BOARD.x + 0.1, bt, BOARD.z) : t < 14.6 ? V3(W.x, 0.1, W.z) : V3(BOWL.x, bowlTop * 0.7, BOWL.z); },
    init(F) {
      K.layFinsOnDish(F, bowl, 0.5);
      // Fit oversized catches (e.g. large grass carp, hairtail, seabass, high-backed seabream) strictly inside wok & soup bowl
      const maxSpanL = Math.min(wr * 1.76, bowl.userData.rIn * 1.80, bHalfW * 1.84);
      const maxSpanW = Math.min(wr * 1.48, bowl.userData.rIn * 1.56, bHalfD * 1.32);
      const fs = fitFishInSpan(F, maxSpanL, maxSpanW);
      const fb = fullFishBox(F, true);
      wokOffsetX = fb.isEmpty() ? 0 : -(fb.min.x + fb.max.x) * 0.5 * fs;
      wokOffsetZ = fb.isEmpty() ? 0 : -(fb.min.z + fb.max.z) * 0.5 * fs;
      F.pivot.rotation.set(Math.PI, 0, 0, 'ZYX');
      st.bowlRestP = restVesselPos(F, bowl, BOWL.x, BOWL.z, 0.0018);
      F.pivot.rotation.set(0, 0, 0, 'ZYX');
      const fishZOnBoard = BOARD.z - Math.min(0.032, bHalfD * 0.22);
      st.boardRestP = boardRestPos(F, BOARD.x - 0.015, bt, fishZOnBoard, 0.0006);
      F.pivot.position.copy(st.boardRestP);
      // Keep ginger & scallion clear of wide high-backed fish on the cutting board
      const fishFrontZ = st.boardRestP.z + (fb.isEmpty() ? F.w * fs * 0.5 : fb.max.z * fs) + 0.016;
      ginger.forEach((gc, i) => {
        const gz = cl(Math.max(fishFrontZ, BOARD.z + bHalfD * 0.52) + Math.floor(i / 3) * 0.022, BOARD.z - bHalfD + 0.02, BOARD.z + bHalfD - 0.018);
        gc.userData.home.z = gz;
        gc.position.copy(gc.userData.home);
      });
      rings.forEach((r, idx) => {
        const rz = cl(Math.max(fishFrontZ + 0.004, BOARD.z + bHalfD * 0.6) + ((idx % 5) - 2) * 0.006, BOARD.z - bHalfD + 0.016, BOARD.z + bHalfD - 0.016);
        r.userData.home.z = rz;
        r.position.copy(r.userData.home);
      });
      wokRestY = restInWok(F);
      wok.position.copy(wokRest); ket.position.copy(KET); sh.position.copy(SH_REST);
      tofu.forEach((c) => c.position.copy(c.userData.home));
      goji.forEach((gb) => { gb.position.copy(gb.userData.home); gb.visible = false; });
      soupRibbons.forEach((rb) => { rb.visible = false; });
    },
    anim(t, dt, X) {
      const F = X.F, fs = F._fitScale || F.pivot.scale.x || 1;
      const h = F.h * fs, fw = F.w * fs, fl = F.len * fs;
      const bowlP = st.bowlRestP || V3(BOWL.x, bowlFloor + h / 2 + 0.002, BOWL.z);
      // ---- the wok: on the ring, then lifted high and tipped cleanly into the bowl
      const lift = K.kf(t, [[0, 0], [15.0, 0], [15.8, 1], [17.0, 1], [17.6, 0]]);
      const tipK = K.kf(t, [[0, 0], [15.6, 0], [16.4, 1], [16.9, 1], [17.4, 0]]);
      const over = V3(BOWL.x - wr * 0.9 - 0.13, Math.max(bowlTop + 0.105 + wr * 0.14, bowlP.y + h + 0.12), BOWL.z - 0.02);
      wok.position.lerpVectors(wokRest, over, lift);
      wok.position.y += bumpf(lift) * 0.05 * (lift < 1 ? 1 : 0);
      wok.rotation.set(0, 0, -tipK * 0.68);
      wok.updateMatrixWorld(true);
      // ---- liquid level and colour: oil film, then the water, then creamy milky-white
      const water = K.kf(t, [[0, 0], [9.4, 0], [11.0, 1]]);
      const white = K.kf(t, [[0, 0], [11.0, 0], [14.0, 1]]);
      const drain = K.kf(t, [[0, 0], [16.0, 0], [16.9, 1]]);
      const lvlY = wok.userData.bottom(0) + mix(0.002, h * 0.55, water) * (1 - drain * 0.9) + 0.0015;
      const lvlR = Math.max(0.01, wok.userData.radiusAt(lvlY) * 0.99);
      soup.position.set(0, lvlY, 0);
      soup.scale.setScalar(Math.max(0.001, lvlR / (wr * 0.6)));
      soup.visible = drain < 0.98;
      const sc = soup.material.color;
      sc.setHex(0xdfa844).lerp(new THREE.Color(0xe6dec8), water * 0.65).lerp(new THREE.Color(0xf7f1e2), white);
      soup.material.opacity = mix(0.25, 0.56, water) + white * 0.39;
      soup.userData.flow(dt, t > 9.4 ? 2.2 + white : 0.8);
      boil.group.position.y = lvlY + 0.0005;
      boil.r = lvlR * 0.9;
      const boiling = t > 10.4 && t < 15.6;
      boil.active = t < 2 ? 0.05 : t < 9.4 ? 0.25 : boiling ? 1 : 0.15;
      boil.mat.color.setHex(white > 0.3 ? 0xfffdf8 : 0xffecc0);
      boil.size = mix(0.0025, 0.0042, water);
      boil.hole = { x: 0, z: 0, rx: fl * 0.42, rz: fw * 0.5 };
      fatBeads.visible = t > 11.5 && drain < 0.5;
      fatBeads.children.forEach((b) => { const [x, z, ph] = b.userData.o; b.position.set(x * lvlR + Math.sin(t * 0.5 + ph) * 0.004, lvlY + 0.0008, z * lvlR + Math.cos(t * 0.4 + ph) * 0.004); });
      flames.visible = lift < 0.08;
      flames.userData.tick(t, lift < 0.05 ? (boiling ? 1.15 : 0.9) : 0.1);
      // ---- the fish: carried by the tail into the wok, seared, turned, boiled, tipped out
      const toWok = K.kf(t, [[0, 0], [2.6, 0], [3.6, 1]]);
      const flip = K.kf(t, [[0, 0], [7.0, 0], [7.8, 1]]);
      const toBowl = K.kf(t, [[0, 0], [16.1, 0], [16.9, 1]]);
      const boardP = st.boardRestP || V3(BOARD.x - 0.02, bt + h / 2, BOARD.z - 0.02);
      if (toBowl <= 0 && toWok >= 1) {
        F.pivot.position.copy(fishInWok());
        F.pivot.position.y += bumpf(flip) * (0.032 + fw * 0.52) + (boiling ? Math.sin(t * 19) * 0.0006 : 0);
        F.pivot.rotation.set(-flip * Math.PI, 0, wok.rotation.z, 'ZYX');
      } else {
        const inW = fishInWok(), yTop = wokRest.y + wok.userData.rimY + h / 2 + 0.035;
        const p = V3().lerpVectors(boardP, inW, ss(0, 0.7, toWok));
        p.y = toWok < 0.7 ? mix(boardP.y, Math.max(yTop, boardP.y + 0.1), ss(0, 0.35, toWok)) : mix(Math.max(yTop, boardP.y + 0.1), inW.y, ss(0.7, 1, toWok));
        let rz = bumpf(toWok) * 0.1;
        if (toBowl > 0) {
          const cEnd = 0.2 * wok.userData.k * 0.94;
          const out = (k) => { const c = cEnd * k, ch = chordInWok(F, c); return { p: wok.localToWorld(V3(wokOffsetX + c, Math.max(ch.y, wokRestY), wokOffsetZ)), rz: wok.rotation.z + (c > 0.001 ? ch.th : 0) }; };
          if (toBowl < 0.55) {
            const o = out(ss(0, 0.55, toBowl));
            p.copy(o.p); rz = o.rz;
          } else {
            // Slide forward clear of the wok's lip first, level out in the air, then settle onto the curved bowl well
            const o = out(1), k = ss(0.55, 1, toBowl);
            const clearLip = o.p.clone().add(V3(fl * 0.56, 0.035, 0));
            clearLip.y = Math.max(clearLip.y, bowlTop + h * 0.6 + 0.035);
            if (k < 0.42) p.lerpVectors(o.p, clearLip, ss(0, 0.42, k));
            else p.lerpVectors(clearLip, bowlP, ss(0.42, 1, k));
            rz = o.rz * (1 - ss(0.0, 0.45, k));
            p.y = Math.max(p.y, bowlP.y + Math.abs(Math.sin(rz)) * fl * 0.52);
          }
        }
        F.pivot.position.copy(p);
        F.pivot.rotation.set(toWok >= 1 ? Math.PI : 0, 0, rz, 'ZYX');
      }
      // ---- the colour: appetizing Maillard honey-gold sear, then warm pearlescent collagen gloss in the milky broth
      const sear = K.kf(t, [[0, 0], [3.8, 0], [7.0, 0.7], [7.8, 0.7], [9.4, 1]]);
      const pale = K.kf(t, [[0, 0], [11, 0], [15, 0.45]]);
      K.cookFish(F, Math.max(0, sear * 0.78 - pale * 0.16), 0xe4aa4e, 0.65 + pale * 0.32, sear * 0.28 * (1 - pale * 0.55));
      F.CU.steam.value = pale * 0.62;
      // ---- the bowl fills with milky soup: exact inner wall radius so meniscus hugs the bowl wall with 0 gap
      const pourAmt = tipK > 0.4 ? ss(0.4, 0.9, tipK) * (1 - K.smooth(16.8, 17.2, t)) : 0;
      const lip = wok.localToWorld(V3(wr * 0.98, wok.userData.rimY, 0));
      pourS.set(lip, V3(0.25, -0.1, 0.05), bowlFloor + 0.01, pourAmt, dt);
      const fill = K.kf(t, [[0, 0], [16.0, 0], [17.1, 1]]);
      bowlSoup.visible = fill > 0.02;
      const targetBLvl = cl(Math.max(bowlP.y + h * 0.15, bowlFloor + 0.028), bowlFloor + 0.022, bowlTop * 0.82);
      const bLvl = mix(bowlFloor + 0.005, targetBLvl, fill);
      bowlSoup.position.set(BOWL.x, bLvl, BOWL.z);
      const { rx: bInnerR } = vesselInnerRXZ(bowl, bLvl);
      bowlSoup.scale.setScalar(cl((bInnerR * 0.993) / Math.max(1e-4, bowlSoupBaseR), 0.35, 1.35));
      bowlSoup.userData.flow(dt, 0.55);
      // golden collagen oil beads glistening on the milky broth in the bowl
      bowlFat.visible = fill > 0.65;
      bowlFat.children.forEach((b) => {
        const [ox, oz, ph] = b.userData.o;
        const bx = BOWL.x + ox * bInnerR * 0.88 + Math.sin(t * 0.45 + ph) * 0.002;
        const bz = BOWL.z + oz * bInnerR * 0.88 + Math.cos(t * 0.38 + ph) * 0.002;
        let by = bLvl + 0.0006;
        if (F.topWorld && toBowl >= 1) { const fy = F.topWorld(bx, bz); if (fy != null && fy > bLvl - 0.001) by = fy + 0.0006; }
        b.position.set(bx, by, bz);
      });
      // ---- ginger coins: fried in oil, simmered in wok, then settled in the soup bowl beside the fish
      ginger.forEach((g, i) => {
        const t0 = 1.0 + (i % 3) * 0.1 + (i > 2 ? 0.55 : 0);
        const e = K.smooth(t0, t0 + 0.5, t);
        const side = i % 2 ? 1 : -1;
        const gxW = ((i >> 1) - 1) * fl * 0.2, gzW = side * Math.min(wr * 0.72, fw * 0.56 + 0.022);
        const rr = Math.min(wr * 0.76, Math.hypot(gxW, gzW));
        const yb = wok.userData.bottom(rr) + 0.0022;
        const inWok = wok.localToWorld(V3(gxW, Math.max(yb, t > 9.4 ? lvlY - 0.0006 + bob(t, g.userData.ph, 0.0004) : yb), gzW));
        const p = V3().lerpVectors(g.userData.home, inWok, e); p.y += bumpf(e) * 0.08;
        if (toBowl > 0.25) {
          const bx = BOWL.x + ((i >> 1) - 1) * fl * 0.18;
          const bz = BOWL.z + side * Math.min(bInnerR * 0.72, fw * 0.55 + 0.024);
          let wyMax = bowlFloor;
          for (const ox of [-0.011, 0.011]) for (const oz of [-0.011, 0.011]) {
            const wy = vesselInnerY(bowl, bx + ox, bz + oz);
            if (wy != null) wyMax = Math.max(wyMax, wy);
          }
          const by = Math.max(wyMax + 0.0024, bLvl - 0.0005) + bob(t, g.userData.ph, 0.0004);
          p.lerp(V3(bx, by, bz), ss(0.25, 1, toBowl));
        }
        g.position.copy(p);
        g.rotation.set(0.08 * Math.sin(i * 2), i, wok.rotation.z * e * (1 - toBowl));
        g.visible = true;
      });
      // ---- the saucer: lifted to the back rim of the wok (same -z side as SAUCER, clear of fish & handle!) and tipped in
      const sw2 = K.kf(t, [[0, 0], [12.4, 0], [12.7, 1], [14.0, 1], [14.3, 0]]);
      const sMove = K.kf(t, [[0, 0], [12.7, 0], [13.2, 1], [13.9, 1], [14.3, 0]]);
      saucer.position.lerpVectors(SAUCER, V3(W.x + 0.04, wokRest.y + wok.userData.rimY + 0.095, W.z - wr - 0.088), sMove);
      saucer.position.y += bumpf(sMove) * 0.14;
      saucer.rotation.set(K.kf(t, [[0, 0], [13.2, 0], [13.45, 0.42], [13.9, 0.42], [14.1, 0]]), 0, 0);
      saucer.updateMatrixWorld(true);
      // ---- silken tofu cubes: simmered beside (never inside!) the fish, then half-floating in the bowl above curved wall
      const tofuIn = K.kf(t, [[0, 0], [13.35, 0], [13.9, 1]]);
      tofu.forEach((c, i) => {
        const side = i < 6 ? -1 : 1, idx = i % 6;
        const s = c.userData.s;
        const uAlong = ((idx + 0.5) / 6 - 0.5) * 2;
        const halfSpanAtU = fw * 0.54 * Math.sqrt(Math.max(0.15, 1 - uAlong * uAlong * 0.65));
        let wx = uAlong * Math.min(fl * 0.36, wr * 0.52);
        let wz = side * (halfSpanAtU + s * 0.78 + 0.008 + (idx % 2) * 0.012);
        const rWok = Math.hypot(wx, wz);
        const maxRWok = Math.max(0.06, lvlR - s * 0.72);
        if (rWok > maxRWok) {
          const kScale = maxRWok / rWok;
          wx *= kScale; wz *= kScale;
          if (Math.abs(wz) < halfSpanAtU + s * 0.72 + 0.005) wz = side * Math.min(maxRWok * 0.92, halfSpanAtU + s * 0.72 + 0.006);
        }
        const rr = Math.hypot(wx, wz);
        const ty = Math.max(lvlY - s * 0.16, wok.userData.bottom(rr + s * 0.75) + s * 0.52 + 0.002);
        const inW = wok.localToWorld(V3(wx, ty + bob(t, c.userData.ph, 0.0005), wz));
        const e = cl((tofuIn - (i % 4) * 0.08) / 0.7);
        const onSaucer = saucer.localToWorld(c.userData.home.clone().sub(SAUCER));
        c.position.lerpVectors(onSaucer, inW, e);
        c.position.y += bumpf(e) * 0.12;
        if (toBowl > 0.05) {
          const maxRBowl = Math.max(0.05, bInnerR * 0.82 - s * 0.65);
          let bx = uAlong * Math.min(fl * 0.34, maxRBowl * 0.78);
          const halfFishZ = fw * 0.54 * Math.sqrt(Math.max(0.12, 1 - Math.pow(bx / Math.max(0.05, fl * 0.52), 2)));
          let bz = side * (halfFishZ + s * 0.72 + 0.006 + (idx % 2) * 0.01);
          const rb = Math.hypot(bx, bz);
          if (rb > maxRBowl) { const ks = maxRBowl / rb; bx *= ks; bz *= ks; }
          const wxB = BOWL.x + bx, wzB = BOWL.z + bz;
          let wallFloor = bowlFloor;
          for (const cx of [-0.52, 0.52]) for (const cz of [-0.52, 0.52]) {
            const wy = vesselInnerY(bowl, wxB + cx * s, wzB + cz * s);
            if (wy != null) wallFloor = Math.max(wallFloor, wy);
          }
          const floatY = bLvl - s * 0.22 + bob(t, c.userData.ph, 0.0005);
          const safeY = wallFloor + s * 0.5 + 0.0018;
          const bp = V3(wxB, Math.max(floatY, safeY), wzB);
          const kTb = ss(0.0, 0.88, toBowl);
          c.position.lerp(bp, kTb);
          if (kTb > 0 && kTb < 0.99) c.position.y += bumpf(kTb) * 0.21;
        }
      });
      // ---- ruby-red goji berries (枸杞) scattered onto the hot milky broth
      goji.forEach((gb, i) => {
        const t0 = 17.5 + (i % 7) * 0.05;
        gb.visible = t > t0;
        if (!gb.visible) return;
        const e = K.smooth(t0, t0 + 0.4, t);
        const a = i * 2.399 + 0.7, rr = Math.sqrt((i + 0.6) / goji.length) * bInnerR * 0.76;
        const gx = BOWL.x + Math.cos(a) * rr, gz = BOWL.z + Math.sin(a) * rr;
        const wy = vesselInnerY(bowl, gx, gz) ?? bowlFloor;
        let gy = Math.max(wy + gb.userData.h + 0.001, bLvl - gb.userData.h * 0.1) + bob(t, gb.userData.ph, 0.0004);
        if (F.topWorld && toBowl >= 1) { const fy = F.topWorld(gx, gz); if (fy != null) gy = Math.max(gy, fy + gb.userData.h * 0.95); }
        for (const tc of tofu) {
          if (Math.hypot(gx - tc.position.x, gz - tc.position.z) < tc.userData.s * 0.72) {
            gy = Math.max(gy, tc.position.y + tc.userData.s * 0.5 + gb.userData.h * 0.9);
          }
        }
        gb.position.set(gx, gy + (1 - e) * 0.05, gz);
        gb.rotation.set(0.12 * Math.sin(t * 2 + i), a * 1.7, 0.1 * Math.cos(t * 1.8 + i));
      });
      // ---- the kettle: lifted, tipped, a stream of boiling water into the wok
      const kw = K.kf(t, [[0, 0], [8.6, 0], [9.2, 1], [11.0, 1], [11.6, 0]]);
      const ktip = K.kf(t, [[0, 0], [9.2, 0], [9.6, 1], [10.8, 1], [11.1, 0]]);
      const kPour = V3(W.x + 0.2, 0.32, W.z - 0.02);
      ket.position.lerpVectors(KET, kPour, kw); ket.position.y += bumpf(kw) * 0.06 * (kw < 1 ? 1 : 0);
      ket.rotation.set(0, Math.PI, 0);
      ket.rotateZ(ktip * 0.85);
      ket.updateMatrixWorld(true);
      const spout = ket.localToWorld(ket.userData.spout.clone());
      const sdir = V3(1, -0.2, 0).transformDirection(ket.matrixWorld);
      pourW.set(spout, sdir.multiplyScalar(0.6), wok.position.y + lvlY, ktip > 0.6 ? ss(0.6, 1, ktip) : 0, dt);
      if (pourW.mesh.visible && Math.random() < dt * 40) spit.spawn(pourW.end.x, pourW.end.y + 0.004, pourW.end.z, 0.01, { burst: 0.5, floor: wok.position.y + lvlY - 0.01 });
      // ---- the shovel: nudges the fish while it sears and turns it cleanly without piercing the belly
      const sw = K.kf(t, [[0, 0], [4.4, 0], [4.8, 1], [5.4, 1], [5.8, 0], [6.6, 0], [7.0, 1], [7.9, 1], [8.3, 0]]);
      {
        const turning = t > 6.6 && t < 8.0;
        const zOff = fw * (turning ? 0.52 : 0.58) + 0.028;
        const rSh = Math.min(wr * 0.72, Math.abs(zOff));
        const yIron = wok.position.y + wok.userData.bottom(rSh) + 0.0025;
        const under = V3(fishInWok().x + (t > 4.4 && t < 6 ? Math.sin(t * 6) * 0.01 : 0), Math.max(yIron, fishInWok().y - h * 0.5 - 0.011), fishInWok().z + zOff);
        K.placeTool(sh, under, 0, V3(0, 0, 0.03), 0.04);
        const at = sh.position.clone(), rx = sh.rotation.x;
        if (sw < 0.99) at.z += (1 - sw) * 0.08;
        sh.position.lerpVectors(SH_REST, at, sw);
        sh.position.y += bumpf(sw) * (0.09 + h) * (sw < 1 ? 1 : 0);
        sh.rotation.set(rx * sw, 0, 0, 'YXZ');
      }
      // ---- scallion rings, last, resting flush on the milky broth or the fish's glistening flank
      const sTop = bLvl + 0.0014;
      rings.forEach((r, i) => {
        const t0 = 18.0 + (i % 10) * 0.035;
        const e = K.smooth(t0, t0 + 0.45, t);
        const a = i * 2.39, rr = Math.sqrt((i + 0.5) / rings.length) * bInnerR * 0.76;
        const rx = BOWL.x + Math.cos(a) * rr, rz2 = BOWL.z + Math.sin(a) * rr;
        const wy = vesselInnerY(bowl, rx, rz2) ?? bowlFloor;
        const onSoup = V3(rx, Math.max(wy + 0.0022, sTop) + bob(t, i, 0.0004), rz2);
        if (F.topWorld && toBowl >= 1) { const y = F.topWorld(onSoup.x, onSoup.z); if (y != null) onSoup.y = Math.max(onSoup.y, y + 0.0018); }
        for (const tc of tofu) {
          if (Math.hypot(rx - tc.position.x, rz2 - tc.position.z) < tc.userData.s * 0.72) {
            onSoup.y = Math.max(onSoup.y, tc.position.y + tc.userData.s * 0.5 + 0.0018);
          }
        }
        r.position.lerpVectors(r.userData.home, onSoup, e); r.position.y += (1 - e) * 0.04 * ss(0, 0.3, e);
      });
      // ---- curled julienned scallion ribbons & fine golden ginger threads crowning the milky soup
      soupRibbons.forEach((rb, idx) => {
        const t0 = 18.15 + idx * 0.028;
        rb.visible = t > t0;
        if (!rb.visible) return;
        const e = K.smooth(t0, t0 + 0.36, t);
        const rx = BOWL.x + rb.userData.uX * Math.min(fl * 0.68, bInnerR * 1.25);
        const rz2 = BOWL.z + rb.userData.uZ * Math.min(fw * 1.15, bInnerR * 1.15);
        const wy = vesselInnerY(bowl, rx, rz2) ?? bowlFloor;
        let ry = Math.max(wy + 0.0018, sTop) + bob(t, idx * 1.3, 0.00035);
        if (F.topWorld && toBowl >= 1) { const fy = F.topWorld(rx, rz2); if (fy != null) ry = Math.max(ry, fy + 0.0012); }
        rb.position.set(rx, ry + (1 - e) * 0.042, rz2);
        rb.rotation.set(0, rb.userData.ry, 0);
      });
      // ---- steam: sizzle while it sears, a roar in the boil, soft rising gossamer steam plumes off the milky broth
      if (t > 3.6 && t < 9.4 && Math.random() < dt * 10) X.steam.emit(F.pivot.position.x + (Math.random() - 0.5) * fl * 0.6, F.pivot.position.y + 0.01, F.pivot.position.z + (Math.random() - 0.5) * fw, { size: 0.03, life: 1.8, drift: 0.04, alpha: 0.16, rise: 1.2, tint: 0xd8d2c8 });
      if (t > 9.6 && t < 15.6 && Math.random() < dt * (24 + 20 * white)) X.steam.emit(W.x + (Math.random() - 0.5) * wr * 1.1, wokRest.y + lvlY + 0.02, W.z + (Math.random() - 0.5) * wr, { size: 0.06, life: 2.8, drift: 0.04, alpha: 0.36, rise: 1.3 });
      if (t > 16.4 && Math.random() < dt * 14) X.steam.emit(BOWL.x + (Math.random() - 0.5) * vr * 0.9, bLvl + 0.025, BOWL.z + (Math.random() - 0.5) * vr * 0.75, { size: 0.056, life: 3.5, drift: 0.028, alpha: 0.30, rise: 0.96, tint: 0xf8f3ea });
      if (t > 1.2 && t < 9.2 && Math.random() < dt * 10) spit.spawn(W.x + (Math.random() - 0.5) * fl * 0.6, wokRest.y + 0.02, W.z + (Math.random() - 0.5) * 0.06, 0.01, { burst: 0.5, floor: 0.0 });
      /* ---------------- the cook's hands ---------------- */
      // the ginger, two pinches from above so tucked fingers stay clear of the board
      for (let k = 0; k < 2; k++) {
        const t0 = 1.0 + k * 0.55;
        const w = K.kf(t, [[t0 - 0.35, 0], [t0 - 0.05, 1], [t0 + 0.45, 1], [t0 + 0.7, 0]]);
        if (w > 0.01) X.hands.pinch('R', ginger[k * 3].position.clone().add(V3(0, 0.016, 0)), Math.PI - 0.5, w, V3(-0.32, 0.15, 0.93).normalize());
      }
      // the fish carried by the tip of its tail fin base (past the opaque body column so handR→food is 0!)
      const tw = K.kf(t, [[0, 0], [2.2, 0], [2.6, 1], [3.6, 1], [3.9, 0]]);
      if (tw > 0.01) {
        const tx = F.len * 0.49, ty = F.top ? F.top(F.len * 0.44, 0) : null;
        const tail = F.pivot.localToWorld(V3(tx, (ty != null ? ty : F.h * 0.18) + 0.014 / fs, 0));
        X.hands.pinch('R', tail, Math.PI - 0.2, tw, V3(-0.3, 0.16, 0.94).normalize());
      }
      // the off hand steadies the wok by its handle for every move in it
      const wokHold = Math.max(K.kf(t, [[0, 0], [4.2, 0], [4.6, 1], [8.3, 1], [8.7, 0]]), K.kf(t, [[0, 0], [14.6, 0], [15.0, 1], [17.6, 1], [18.0, 0]]));
      X.hands.tool('L', wok, wokHold);
      X.hands.tool('R', sh, sw);
      X.hands.tool('R', ket, kw);
      // outer-left rim pinch on the tofu saucer, fingers pointing toward rim from outside (never across tofu!)
      if (sw2 > 0.01) X.hands.pinch('L', saucer.localToWorld(V3(-0.092, 0.036, -0.02)), Math.PI * 0.55, sw2, V3(-0.2, 0.35, 0.91).normalize());
      // the scallion & goji: a pinch over the bowl, rubbed between the fingers
      const sw3 = K.kf(t, [[0, 0], [17.4, 0], [17.7, 1], [18.5, 1], [18.8, 0]]);
      if (sw3 > 0.01) X.hands.pinch('R', V3(BOWL.x + vr * 0.5 + Math.sin(t * 9) * 0.006, bLvl + 0.11, BOWL.z - vr * 0.1), Math.PI - 0.6, sw3);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 酸菜鱼: pickled-mustard fish */

/* a thin slice of raw fish, cut on the bias: an oval a few millimetres thick, a little curled */
function fishSlice(len, wid, th) {
  const sh = new THREE.Shape();
  sh.absellipse(0, 0, len / 2, wid / 2, 0, TAU, false, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelThickness: th * 0.3, bevelSize: th * 0.35, bevelSegments: 2, curveSegments: 20 });
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + (x * x) * 1.6 + Math.sin(z * 60) * 0.0006); }
  geo.computeVertexNormals();
  return geo;
}
function fleshTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 64);
  for (let x = -10; x < 140; x += 7 + Math.random() * 3) { g.strokeStyle = 'rgba(255,240,236,0.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 9, 32, x, 64); g.stroke(); g.strokeStyle = 'rgba(210,150,140,0.25)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x + 3, 0); g.quadraticCurveTo(x + 12, 32, x + 3, 64); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* pickled mustard greens: a curled piece of leaf with its pale rib, olive-yellow and glossy */
function mustardLeaf(seed = Math.random()) {
  // a torn piece of a big leaf: a ragged outline round a thick pale rib, ruffled, curling
  const sh = new THREE.Shape();
  const n = 18, rx = 0.022 + seed * 0.01, ry = 0.016 + (1 - seed) * 0.008;
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; const r = 1 + 0.18 * Math.sin(a * 5 + seed * 9) + 0.1 * Math.sin(a * 11 + seed * 3); const x = Math.cos(a) * rx * r, y = Math.sin(a) * ry * r; if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y); }
  const geo = new THREE.ShapeGeometry(sh, 6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 160 + seed * 5) * 0.0018 + Math.sin(y * 210) * 0.0012 + y * y * 14 + x * x * 3); }
  geo.rotateX(-Math.PI / 2); geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 18 + 0.5, uv.getY(i) * 18 + 0.5);
  return geo;
}
let leafTex = null;
function mustardTex() {
  if (leafTex) return leafTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#b8ac4c'; g.fillRect(0, 0, 128, 128);
  // the rib down the middle, the veins off it, the pickle's darker blotches
  g.fillStyle = '#e4dca0'; g.fillRect(0, 56, 128, 16);
  for (let x = 0; x < 128; x += 14) { g.strokeStyle = 'rgba(230,224,170,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 20, 10); g.moveTo(x, 64); g.lineTo(x + 20, 118); g.stroke(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(110,100,30,${Math.random() * 0.25})`; g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 8, 0, TAU); g.fill(); }
  leafTex = new THREE.CanvasTexture(c); leafTex.colorSpace = THREE.SRGBColorSpace;
  return leafTex;
}

RECIPES.suancai = (L, FI, K, kitchen) => {
  const effBaseL = Math.min(L, 0.56);
  const sRatio = effBaseL / Math.max(1e-4, L);
  const h = FI.h * sRatio, Wd = FI.w * sRatio;
  const root = room(K, kitchen);
  const BOARD = V3(-0.45, 0, 0.16);
  const board = K.cuttingBoard(effBaseL); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.42) * 0.5, bHalfD = (board.userData.d || 0.28) * 0.5;
  const FISH = V3(BOARD.x, bt + h / 2, BOARD.z - 0.025);
  const knife = K.chefKnife(); knife.scale.setScalar(1.1); knife.userData.cut = 0.06; root.add(knife);
  const KN_REST = V3(BOARD.x - 0.16, 0.0102, BOARD.z + bHalfD + 0.13);
  const KN_REST_Q = K.qOf(-Math.PI / 2, 0.05, 0);
  // the fillet, then the slices cut from it
  const flL = effBaseL * 0.55, flW = Wd * 0.42, flT = h * 0.32;
  const fil = K.makeFillet(flL, flW, flT);
  fil.mesh.userData.clipFood = 'fillet';
  const filG = new THREE.Group(); fil.mesh.rotation.y = -Math.PI / 2; filG.add(fil.mesh);
  filG.rotation.set(Math.PI, 0, 0); filG.updateMatrixWorld(true);
  const filFlippedMinY = new THREE.Box3().setFromObject(filG).min.y;
  filG.rotation.set(0, 0, 0); filG.visible = false; root.add(filG);
  const filPlane = new THREE.Plane(V3(1, 0, 0), 0);
  fil.mesh.material.clippingPlanes = [filPlane]; fil.mesh.material.clipShadows = true;
  const nSl = 16;
  const sL = cl(flW * 1.4, 0.035, 0.076), sW = cl(flT * 2.4, 0.025, 0.048), sTh = 0.004;
  const sliceGeo = fishSlice(sL, sW, sTh), fTex = fleshTex();
  const slices = [];
  for (let i = 0; i < nSl; i++) {
    const m = new THREE.MeshPhysicalMaterial({ map: fTex, color: 0xf0c0b4, roughness: 0.28, clearcoat: 0.86, clearcoatRoughness: 0.1, transmission: 0.12, thickness: 0.004 });
    applyCustomMap(m, 'map', PACK_K_MAPS.cookFleshSashimi, { repeat: [1.2, 0.85], srgb: true });
    const s = new THREE.Mesh(sliceGeo, m); s.castShadow = true; s.receiveShadow = true; s.visible = false; s.name = 'slice';
    s.userData.clipFood = 'slice';
    root.add(s); slices.push(s);
  }
  // the wok on its ring, the kettle, the shovel, the ladle, the bowl
  const wr = cl(effBaseL * 0.52, 0.19, 0.26);
  const W = V3(0.16, 0, -0.12);
  const ring = K.gasRing(0.26); ring.position.set(W.x, 0.004, W.z); root.add(ring);
  const wokFlames = laminarGasFlame(root, W.x, W.z, 0.082, { y: 0.026 });
  const wok = longWok(wr); wok.position.set(W.x, 0.06, W.z); root.add(wok);
  const broth = K.liquid(wr * 0.6, { color: 0xc8a850, opacity: 0.25, rough: 0.03, ripple: 0.14, env: 0.6, depth: 0.012, meniscus: 0.002 });
  broth.userData.noClip = true; wok.add(broth);
  const boil = new K.Bubbles(wok, 110, { r: wr * 0.5, x: 0, y: 0.01, z: 0, color: 0xf6e6b0, size: 0.004, opacity: 0.8, rough: 0.05 });
  boil.mesh.userData.noClip = true;
  const ket = kettle(); root.add(ket);
  const KET = V3(0.62, 0, -0.34);
  const sh = shovel(); root.add(sh);
  const SH_REST = V3(-0.08, 0.004, 0.04);
  const ld = ladle(0.038); root.add(ld);
  const LD_REST = V3(0.76, 0.05, 0.16);
  const OILP = V3(0.8, 0, -0.1);
  const op = K.fryingPan(0.07); op.position.copy(OILP); op.rotation.y = Math.PI * 0.8; root.add(op);
  const oilTop = K.liquid(0.06, { color: 0xd8a040, opacity: 0.55, rough: 0.02, env: 0.8, depth: 0.004 }); oilTop.position.set(OILP.x, 0.016, OILP.z); oilTop.userData.noClip = true; root.add(oilTop);
  const br = cl(effBaseL * 0.52, 0.14, 0.22);
  const BOWL = V3(0.42, 0, 0.3);
  const bowl = soupVessel(K, 'siji', br); bowl.position.copy(BOWL); root.add(bowl);
  const bTop = bowl.userData.top, bFloor = bowl.userData.floor;
  const bowlBroth = K.liquid(bowl.userData.rIn * 0.98, { color: 0xd2b060, opacity: 0.88, rough: 0.04, ripple: 0.14, env: 0.7, depth: 0.03, meniscus: 0.003 });
  bowlBroth.visible = false; bowlBroth.userData.noClip = true; root.add(bowlBroth);
  // the pickled mustard on a saucer, then in the wok, then in the bowl
  const SAUCER = V3(-0.14, 0, -0.34);
  const saucer = K.plate(0.09); saucer.position.copy(SAUCER); saucer.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(saucer);
  const saucerFloorY = vesselInnerY(saucer, SAUCER.x, SAUCER.z) ?? 0.006;
  const leafM = new THREE.MeshPhysicalMaterial({ map: mustardTex(), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide, sheen: 0.3, sheenColor: new THREE.Color(0xf0e090), transmission: 0.08, thickness: 0.002 });
  const leaves = [];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(mustardLeaf(i / 26), leafM); m.castShadow = true; m.userData.noClip = true;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.052;
    const hx = SAUCER.x + Math.cos(a) * r, hz = SAUCER.z + Math.sin(a) * r * 0.8;
    const hy = (vesselInnerY(saucer, hx, hz) ?? saucerFloorY) + 0.0024 + i * 0.0011;
    m.userData.home = V3(hx, hy, hz);
    m.userData.r = [Math.random() * TAU, Math.random() * 0.5, Math.random() * 0.5];
    m.userData.ph = Math.random() * 6;
    root.add(m); leaves.push(m);
  }
  const pourW = new Stream(root, fm('water'), 0.0055);
  const pourB = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xd2b060, roughness: 0.05, clearcoat: 1, transmission: 0.3, thickness: 0.004, transparent: true, opacity: 0.9 }), 0.012);
  const pourO = new Stream(root, new THREE.MeshPhysicalMaterial({ color: 0xe0a840, roughness: 0.03, clearcoat: 1, transmission: 0.4, thickness: 0.003, transparent: true, opacity: 0.85 }), 0.004);
  const spit = new K.Drips(root, 140, { color: 0xffe0a0, size: 0.003, opacity: 0.9 });
  const D = 24.5;
  const lyY = (rr) => wok.userData.bottom(rr);
  const st = {
    look: kitchen, group: root, duration: D, extraFx: [spit], tickers: [boil],
    keys: [
      { t: 0.0, at: [0.0, 0.12, 0.0], az: -18, el: 42, d: 1.9, fov: 40 },
      { t: 1.4, at: [FISH.x, 0.05, FISH.z], az: -8, el: 46, d: 0.56, fov: 31 },
      { t: 3.6, at: [BOARD.x + 0.08, 0.04, BOARD.z + 0.08], az: -20, el: 52, d: 0.46, fov: 30 },
      { t: 6.8, at: [BOARD.x + 0.1, 0.04, BOARD.z + 0.08], az: -28, el: 46, d: 0.42, fov: 30 },
      { t: 8.0, at: [W.x, 0.1, W.z], az: 8, el: 46, d: 0.56, fov: 31 },
      { t: 10.0, at: [W.x + 0.06, 0.13, W.z], az: 18, el: 34, d: 0.66, fov: 31 },
      { t: 12.4, at: [W.x, 0.1, W.z], az: 6, el: 44, d: 0.52, fov: 30 },
      { t: 14.6, at: [(W.x + BOWL.x) / 2, 0.14, (W.z + BOWL.z) / 2], az: 8, el: 34, d: 0.8, fov: 32 },
      { t: 16.6, at: [BOWL.x, 0.08, BOWL.z], az: 2, el: 44, d: 0.6, fov: 31 },
      { t: 19.4, at: [BOWL.x, 0.07, BOWL.z], az: -10, el: 32, d: 0.5, fov: 30 },
      { t: 30.0, at: [BOWL.x, 0.07, BOWL.z], az: 10, el: 28, d: 0.46, fov: 30 }
    ],
    focus(t) { return t < 7.4 ? V3(BOARD.x + 0.05, bt + 0.02, BOARD.z) : t < 14.0 ? V3(W.x, 0.1, W.z) : V3(BOWL.x, bTop * 0.8, BOWL.z); },
    init(F) {
      fitFishInSpan(F, bHalfW * 1.82, bHalfD * 1.25);
      st.fishBoardP = boardRestPos(F, BOARD.x, bt, BOARD.z - 0.025, 0.0006);
      F.pivot.position.copy(st.fishBoardP); F.CU.carve.value = 0;
      knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q);
      wok.position.set(W.x, 0.06, W.z); ket.position.copy(KET); sh.position.copy(SH_REST); ld.position.copy(LD_REST);
      leaves.forEach((l) => { l.position.copy(l.userData.home); l.rotation.set(...l.userData.r); });
    },
    anim(t, dt, X) {
      const F = X.F, fs = F._fitScale || F.pivot.scale.x || 1;
      const fishBase = st.fishBoardP || FISH;
      // ---- the fillet off along the spine; the frame goes aside
      F.CU.carve.value = K.kf(t, [[0, 0], [1.8, 0], [3.2, 1]]);
      const aside = K.kf(t, [[0, 0], [3.2, 0], [3.85, 1]]);
      const maxBackZ = Math.min(0.085, Math.max(0.03, bHalfD - F.w * fs * 0.55 - 0.01));
      F.pivot.position.copy(fishBase).add(V3(0, 0, -maxBackZ * aside)); F.pivot.rotation.y = 0.12 * aside;
      const FIL = V3(BOARD.x + 0.01, bt - filFlippedMinY + 0.0008, cl(BOARD.z + 0.085, BOARD.z - bHalfD + flW * 0.7, BOARD.z + bHalfD - flW * 0.7));
      filG.visible = t > 3.1;
      const lift = K.kf(t, [[0, 0], [3.1, 0], [3.8, 1]]);
      const fp = V3().lerpVectors(fishBase.clone().add(V3(0, h * 0.38, 0)), FIL, lift); fp.y += bumpf(lift) * (0.058 + h * 0.65);
      filG.position.copy(fp); filG.rotation.set(Math.PI * lift, 0, 0);
      // ---- the slices, cut from the tail end on a low bias, laid in a fan beside the fillet
      const sliceT = (i) => 4.1 + i * 0.18;
      const cutX = (i) => FIL.x + flL / 2 - (i + 1) * (flL / nSl);
      filPlane.normal.set(-1, 0, 0); filPlane.constant = t > 4.1 ? cutX(cl(Math.floor((t - 4.1) / 0.18), -1, nSl - 1)) + flL / nSl : FIL.x + flL;
      if (t > 4.1 + nSl * 0.18) filG.visible = false;
      // the wok ladle-pour into the bowl at the end carries everything
      const toBowl = K.kf(t, [[0, 0], [15.0, 0], [15.9, 1]]);
      const lvlW = K.kf(t, [[0, 0], [10.0, 0], [11.2, 1]]);
      const drain = K.kf(t, [[0, 0], [15.0, 0], [15.9, 1]]);
      const wl = lyY(0) + mix(0.004, cl(h * 0.6, 0.03, 0.06), lvlW) * (1 - drain * 0.95);
      const wR = Math.max(0.02, wok.userData.radiusAt(wl) * 0.99);
      const bLvl = mix(bFloor + 0.004, bFloor + (bTop - bFloor) * 0.62, K.kf(t, [[0, 0], [15.0, 0], [16.0, 1]]));
      const { rx: bBrothR } = vesselInnerRXZ(bowl, bLvl);
      slices.forEach((s, i) => {
        const t0 = sliceT(i);
        s.visible = t > t0;
        const pxB = cl(BOARD.x + 0.145 + (i % 2) * 0.014, BOARD.x - bHalfW + sL * 0.6, BOARD.x + bHalfW - sL * 0.6);
        const pzB = cl(BOARD.z + 0.105 - i * 0.0035, BOARD.z - bHalfD + sW * 0.6, BOARD.z + bHalfD - sW * 0.6);
        const pileP = V3(pxB, bt + 0.0038 + i * 0.0022, pzB);
        const cutP = V3(cutX(i) + flL / nSl / 2, bt + flT * 0.6, FIL.z);
        const off = K.smooth(t0, t0 + 0.2, t);
        const p = V3().lerpVectors(cutP, pileP, off); p.y += bumpf(off) * 0.02;
        // into the wok one by one, spread on the broth; they float and go white
        const tIn = 12.0 + i * 0.09;
        const into = K.smooth(tIn, tIn + 0.35, t);
        const rFrac = 0.26 + 0.52 * (((i * 5) % 7) / 7);
        const a = i * 2.4, rr = Math.max(0.01, wR - sL * 0.45) * rFrac;
        const inW = wok.localToWorld(V3(Math.cos(a) * rr, Math.max(lyY(rr + sL * 0.4) + 0.004, wl + 0.0014 + Math.sin(t * 2 + i) * 0.0007), Math.sin(a) * rr));
        p.lerp(inW, into); p.y += bumpf(into) * 0.06;
        // and with the broth into the bowl, strictly inside the curved porcelain wall
        const safeSliceR = Math.max(0.02, bBrothR - sL * 0.56) * rFrac;
        const bx = BOWL.x + Math.cos(a) * safeSliceR, bz = BOWL.z + Math.sin(a) * safeSliceR * 0.94;
        let wyMax = bFloor;
        for (const ox of [-sL * 0.45, sL * 0.45]) for (const oz of [-sW * 0.45, sW * 0.45]) {
          const wy = vesselInnerY(bowl, bx + ox, bz + oz);
          if (wy != null) wyMax = Math.max(wyMax, wy);
        }
        const bp = V3(bx, Math.max(wyMax + 0.0042, bLvl + 0.0016 + Math.sin(t * 2 + i) * 0.0005), bz);
        p.lerp(bp, ss(0.2, 1, toBowl)); p.y += bumpf(toBowl) * 0.04;
        s.position.copy(p);
        s.rotation.set(into > 0 ? Math.sin(t + i) * 0.08 : 0, a + 0.5 * off, into > 0 ? 0.12 : 0.04);
        const cook = K.smooth(tIn + 0.2, tIn + 1.4, t);
        s.material.color.setHex(0xf0c0b4).lerp(new THREE.Color(0xfbf6ee), cook);
        s.material.transmission = 0.12 * (1 - cook); s.material.roughness = mix(0.3, 0.45, cook);
        const k = s.userData.k || (s.userData.k = [0.8 + Math.random() * 0.4, 0.85 + Math.random() * 0.3]);
        s.scale.set(k[0], 1 + cook * 0.8, k[1]);
      });
      // ---- the wok: oil, the pickle stir-fried, water, the boil, everything out into the bowl
      const water = lvlW;
      broth.position.set(0, wl, 0);
      broth.scale.setScalar(Math.max(0.001, wR / (wr * 0.6)));
      broth.visible = drain < 0.97;
      broth.material.color.setHex(0xd8a848).lerp(new THREE.Color(0xd2b060), water);
      broth.material.opacity = mix(0.25, 0.82, water);
      broth.userData.flow(dt, t > 10 ? 2.4 : 1);
      boil.group.position.y = wl + 0.0005; boil.r = wR * 0.9;
      boil.active = t < 7.6 ? 0.05 : t < 10 ? 0.3 : t < 15 ? 1 : 0.1;
      leaves.forEach((l, i) => {
        const tIn = 7.6 + (i % 5) * 0.06;
        const into = K.smooth(tIn, tIn + 0.5, t);
        const stir = t > 8.2 && t < 10.0 ? Math.max(0, Math.sin((t - 8.2) * 7 + i)) : 0;
        const lFrac = Math.sqrt((i + 0.5) / leaves.length);
        const a = i * 2.39, rr = wr * 0.46 * lFrac * (water > 0 ? Math.min(1, Math.max(0.02, wR - 0.028) / (wr * 0.46)) : 1);
        const inW = wok.localToWorld(V3(Math.cos(a) * rr, Math.max(lyY(rr + 0.022) + 0.003, wl - 0.002) + stir * 0.02, Math.sin(a) * rr));
        const p = V3().lerpVectors(saucer.localToWorld(l.userData.home.clone().sub(SAUCER)), inW, into); p.y += bumpf(into) * 0.03;
        const safeLeafR = Math.max(0.02, bBrothR - 0.032) * lFrac * 0.88;
        const bx = BOWL.x + Math.cos(a) * safeLeafR, bz = BOWL.z + Math.sin(a) * safeLeafR * 0.94;
        let wyMax = bFloor;
        for (const ox of [-0.022, 0.022]) for (const oz of [-0.022, 0.022]) {
          const wy = vesselInnerY(bowl, bx + ox, bz + oz);
          if (wy != null) wyMax = Math.max(wyMax, wy);
        }
        const bp = V3(bx, Math.max(wyMax + 0.004, bLvl - 0.0035 + (i % 3) * 0.0014), bz);
        p.lerp(bp, ss(0.1, 0.9, toBowl));
        l.position.copy(p);
        l.rotation.set(l.userData.r[0] * 0.2 + stir, l.userData.r[0], l.userData.r[2] * 0.3);
      });
      const sMove = K.kf(t, [[0, 0], [7.0, 0], [7.5, 1], [8.0, 1], [8.4, 0]]);
      saucer.position.lerpVectors(SAUCER, V3(W.x + 0.02, 0.06 + wok.userData.rimY + 0.072, W.z - wr - 0.058), sMove); saucer.position.y += bumpf(sMove) * 0.045;
      saucer.rotation.set(K.kf(t, [[0, 0], [7.5, 0], [7.7, 0.42], [8.0, 0.42], [8.2, 0]]), 0, 0);
      saucer.updateMatrixWorld(true);
      // the kettle
      const kw = K.kf(t, [[0, 0], [9.4, 0], [9.9, 1], [11.3, 1], [11.8, 0]]);
      const ktip = K.kf(t, [[0, 0], [9.9, 0], [10.2, 1], [11.0, 1], [11.3, 0]]);
      ket.position.lerpVectors(KET, V3(W.x + 0.2, 0.3, W.z - 0.02), kw); ket.position.y += bumpf(kw) * 0.05 * (kw < 1 ? 1 : 0);
      ket.rotation.set(0, Math.PI, 0); ket.rotateZ(ktip * 0.85); ket.updateMatrixWorld(true);
      pourW.set(ket.localToWorld(ket.userData.spout.clone()), V3(1, -0.2, 0).transformDirection(ket.matrixWorld).multiplyScalar(0.6), wok.position.y + wl, ktip > 0.6 ? ss(0.6, 1, ktip) : 0, dt);
      // the shovel: stirs the pickle, and pushes everything out at the end
      const sw = K.kf(t, [[0, 0], [8.0, 0], [8.3, 1], [9.9, 1], [10.2, 0], [15.0, 0], [15.3, 1], [15.9, 1], [16.2, 0]]);
      {
        const u = t < 12 ? (t - 8.3) * 1.6 : 0;
        const under = wok.localToWorld(V3(Math.cos(u) * wR * 0.45, lyY(wR * 0.45) + 0.004, Math.sin(u) * wR * 0.45 + 0.02));
        K.placeTool(sh, under, 0, V3(0, 0, 0.04), 0.35);
        const at = sh.position.clone(), rx = sh.rotation.x;
        sh.position.lerpVectors(SH_REST, at, sw); sh.position.y += bumpf(sw) * 0.06 * (sw < 1 ? 1 : 0);
        sh.rotation.set(rx * sw, 0, 0, 'YXZ');
      }
      // the wok tipped into the bowl
      const wl2 = K.kf(t, [[0, 0], [14.4, 0], [15.0, 1], [16.0, 1], [16.5, 0]]);
      wokFlames.visible = wl2 < 0.08;
      wokFlames.userData.tick(t, wl2 < 0.05 ? 1.0 : 0.1);
      const tip = K.kf(t, [[0, 0], [14.9, 0], [15.4, 1], [15.9, 1], [16.3, 0]]);
      wok.position.lerpVectors(V3(W.x, 0.06, W.z), V3(BOWL.x - wr * 0.85, bTop + 0.065, BOWL.z - 0.02), wl2);
      wok.position.y += bumpf(wl2) * 0.04 * (wl2 < 1 ? 1 : 0);
      wok.rotation.set(0, 0, -tip * 0.9); wok.updateMatrixWorld(true);
      pourB.set(wok.localToWorld(V3(wr * 0.98, wok.userData.rimY, 0)), V3(0.25, -0.1, 0.05), bFloor + 0.01, tip > 0.4 ? ss(0.4, 0.9, tip) * (1 - drain * 0.5) : 0, dt);
      bowlBroth.visible = t > 15.1;
      bowlBroth.position.set(BOWL.x, bLvl, BOWL.z);
      bowlBroth.scale.setScalar(cl((bBrothR * 0.992) / (bowl.userData.rIn * 0.98), 0.4, 1.25));
      bowlBroth.userData.flow(dt, 0.8);
      // ---- the top: dried chilli, Sichuan pepper, garlic, toasted sesame, scallion & cilantro seated cleanly over poached slices
      if (!st.top && t > 16.2) {
        st.top = [];
        const at = (spread, t0, liftH = 0.006) => () => {
          const a = Math.random() * TAU, r = Math.pow(Math.random(), 0.8) * Math.max(0.02, bBrothR - 0.014) * spread;
          const x = BOWL.x + Math.cos(a) * r, z = BOWL.z + Math.sin(a) * r;
          let surfY = Math.max(bLvl + 0.0014, (vesselInnerY(bowl, x, z) ?? bFloor) + 0.0025);
          for (const sl of slices) {
            if (Math.hypot(x - sl.position.x, z - sl.position.z) < sL * 0.48) {
              surfY = Math.max(surfY, sl.position.y + 0.0052);
            }
          }
          return { p: V3(x, surfY + (1 - r / Math.max(1e-4, bBrothR * spread)) * liftH, z), t0: t0 + Math.random() * 0.5 };
        };
        st.top.push(scatter(root, 'seg', 'dryChilli', 42, at(0.55, 16.4, 0.006), { fall: 0.12, lift: 0.0012 }));
        st.top.push(scatter(root, 'pepper', 'pepper', 64, at(0.48, 16.5, 0.005), { fall: 0.12, lift: 0.0014 }));
        st.top.push(scatter(root, 'mince', 'garlic', 52, at(0.36, 16.7, 0.005), { fall: 0.12, lift: 0.001 }));
        st.top.push(scatter(root, 'sesame', 'sesame', 85, at(0.52, 16.8, 0.004), { fall: 0.1, lift: 0.0007 }));
        st.top.push(scatter(root, 'ring', 'scallion', 42, at(0.6, 16.9, 0.004), { fall: 0.1, lift: 0.0014 }));
        st.top.push(scatter(root, 'leaf', 'cilantro', 18, at(0.42, 17.0, 0.006), { fall: 0.1, lift: 0.0012, tilt: 0.35 }));
      }
      if (st.top) for (const g of st.top) g.userData.update(t);
      // ---- the hot oil: a ladle of it over the top, everything spits and glistens
      const lw = K.kf(t, [[0, 0], [17.6, 0], [18.0, 1], [19.1, 1], [19.4, 0]]);
      if (lw > 0.001) {
        const u = K.kf(t, [[18.0, 0], [18.3, 1]]);
        const over = V3(BOWL.x - 0.03 + K.smooth(18.3, 19.0, t) * 0.06, bLvl + 0.12, BOWL.z);
        ld.position.lerpVectors(LD_REST, V3().lerpVectors(V3(OILP.x, 0.03, OILP.z), over, u), lw);
        const tp = t > 18.3 && t < 19.0 ? 1 : 0;
        ld.rotation.set(0, 0, tp * 1.15);
        ld.userData.fill.visible = !tp && u < 0.99; ld.userData.fill.material.color.setHex(0xe0a840);
        if (tp) { ld.updateMatrixWorld(true); pourO.set(ld.localToWorld(V3(-0.035, 0, 0)), V3(-0.1, 0.05, 0), bLvl, 0.8, dt); } else pourO.set(V3(), V3(), 0, 0, dt);
      } else { ld.position.copy(LD_REST); ld.rotation.set(0, 0, 0); pourO.set(V3(), V3(), 0, 0, dt); }
      if (t > 18.3 && t < 19.6) {
        for (let n = 0; n < 2; n++) if (Math.random() < dt * 40) X.steam.emit(BOWL.x + (Math.random() - 0.5) * br, bLvl + 0.02, BOWL.z + (Math.random() - 0.5) * br * 0.6, { size: 0.05, life: 2.0, drift: 0.05, alpha: 0.45, rise: 1.5 });
        if (Math.random() < dt * 50) spit.spawn(BOWL.x + (Math.random() - 0.5) * br * 0.6, bLvl + 0.01, BOWL.z, 0.01, { burst: 0.8, floor: bLvl });
      }
      if (t > 10.6 && t < 15 && Math.random() < dt * 26) X.steam.emit(W.x + (Math.random() - 0.5) * wr, 0.06 + wl + 0.02, W.z + (Math.random() - 0.5) * wr, { size: 0.06, life: 2.8, drift: 0.04, alpha: 0.34, rise: 1.3 });
      if (t > 19.4 && Math.random() < dt * 8) X.steam.emit(BOWL.x + (Math.random() - 0.5) * br, bLvl + 0.03, BOWL.z + (Math.random() - 0.5) * br * 0.6, { size: 0.05, life: 3.2, drift: 0.03, alpha: 0.24 });
      oilTop.userData.flow(dt, 1.2);
      /* ---------------- the cook's hands ---------------- */
      // the knife: along the spine, then the slices, the blade laid low to cut on the bias
      const kw2 = K.kf(t, [[0, 0], [1.4, 0], [1.8, 1], [3.2, 1], [3.5, 0.0], [3.8, 0], [4.0, 1], [4.1 + nSl * 0.18, 1], [4.4 + nSl * 0.18, 0]]);
      let kp = null, kq = null;
      if (t < 3.5) {
        const u = K.smooth(1.8, 3.2, t);
        kq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(-1, 0, 0), V3(0, 1, 0)));
        kp = V3(fishBase.x + mix(-0.3, 0.25, u) * F.len * fs, fishBase.y + h * 0.08, fishBase.z).sub(V3(0.1, 0, 0).multiplyScalar(1.1).applyQuaternion(kq));
      } else {
        const i = cl(Math.floor((t - 4.1) / 0.18), 0, nSl - 1), f = cl((t - 4.1 - i * 0.18) / 0.18);
        kq = K.qOf(0, -Math.PI / 2, -0.95);
        const down = Math.sin(Math.PI * cl(f * 1.1));
        kp = V3(cutX(i), mix(bt + flT + 0.014, bt + 0.0035, down), FIL.z).sub(V3(0.1, 0, 0).multiplyScalar(1.1).applyQuaternion(kq));
      }
      if (kw2 > 0.001 && kp) { knife.position.lerpVectors(KN_REST, kp, kw2); knife.position.y += bumpf(kw2) * 0.05 * (kw2 < 1 ? 1 : 0); knife.quaternion.copy(KN_REST_Q).slerp(kq, kw2); }
      else { knife.position.copy(KN_REST); knife.quaternion.copy(KN_REST_Q); }
      X.hands.tool('R', knife, kw2);
      if (t < 3.4) X.hands.onFish('L', F, 0.18, 0.1, Math.PI - 0.2, K.kf(t, [[1.4, 0], [1.8, 1], [3.0, 1], [3.4, 0]]), bt);
      // the off hand flat on the fillet behind the cut
      const fw = K.kf(t, [[0, 0], [3.9, 0], [4.2, 1], [6.8, 1], [7.1, 0]]);
      if (fw > 0.01) { const ci = cl(Math.floor((t - 4.1) / 0.18), 0, nSl - 1); const x = Math.min(FIL.x + flL * 0.2, cutX(ci) - 0.05); X.hands.flat('L', (xx, zz) => (Math.abs(zz - FIL.z) < flW && xx < cutX(ci) + 0.002 ? bt + flT * 0.9 : bt), x, FIL.z, Math.PI - 0.3, fw); }
      // the saucer tipped by its front rim, well above the counter
      const sw0 = K.kf(t, [[0, 0], [6.95, 0], [7.15, 1], [8.05, 1], [8.3, 0]]);
      if (sw0 > 0.01) {
        const sp0 = saucer.localToWorld(V3(-0.06, 0.036, 0.072));
        sp0.y = Math.max(sp0.y, 0.042);
        X.hands.pinch('L', sp0, Math.PI + 0.35, sw0, V3(0.2, 0.35, 0.91).normalize());
      }
      X.hands.tool('R', sh, sw);
      X.hands.tool('R', ket, kw);
      // the slices pushed into the wok off the board from above so tucked fingers stay clear of the board
      const pw = K.kf(t, [[0, 0], [11.7, 0], [12.0, 1], [13.4, 1], [13.7, 0]]);
      if (pw > 0.01) {
        const s = slices[cl(Math.floor((t - 12.0) / 0.09), 0, nSl - 1)];
        const sp = s.position.clone().add(V3(0, 0.018, 0));
        sp.y = Math.max(sp.y, bt + 0.022);
        X.hands.pinch('L', sp, Math.PI - 0.4, pw, V3(-0.32, 0.15, 0.93).normalize());
      }
      X.hands.tool('L', wok, wl2);
      X.hands.tool('R', ld, lw);
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 红烧鱼: red-braised whole fish */
/* Braised low and slow in a clay sand pot over glowing embers, lifted out dripping with thick
   mahogany-red glaze onto an oval celadon platter, garnished with braised shiitake mushroom
   slices, winter bamboo shoot slices, caramelized garlic cloves, and fine scallion & chilli threads. */
RECIPES.niuti = (L, FI, K, kitchen) => {
  const FW = (FI && FI.w) || L * 0.26;
  const root = room(K, kitchen || 'niuti');
  const BOARD = V3(-0.48, 0, 0.16);
  const board = K.cuttingBoard(Math.min(L, 0.54)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.42) * 0.5, bHalfD = (board.userData.d || 0.28) * 0.5;
  const ps = cl(Math.max(L * 4.35, FW * 6.8), 1.08, 1.92);
  const POT = V3(0.12, 0.246, -0.16);
  const stove = K.clayStove(0.175 * ps * 0.86); stove.position.set(POT.x, 0, POT.z); root.add(stove);
  const brickM = K.mat('clay').clone(); brickM.userData.shared = false; brickM.color.setHex(0x7c6456); brickM.roughness = 0.92; brickM.clearcoat = 0.04;
  stove.traverse((o) => { if (o.isMesh && o.material === K.mat('clay')) o.material = brickM; });
  const pot = K.sandPot(0.175 * ps, 0.145 * ps); pot.position.copy(POT); root.add(pot);
  const sandM = K.mat('clay').clone(); sandM.userData.shared = false; sandM.color.setHex(0x9a8478); sandM.roughness = 0.9; sandM.clearcoat = 0.05;
  pot.traverse((o) => { if (o.isMesh) o.material = sandM; });
  const pR = 0.175 * ps;
  const glaze = K.lathe([[pR * 0.38, 0.0075 * ps], [pR * 0.77, 0.021 * ps], [pR * 0.79, 0.09 * ps], [pR * 0.825, 0.146 * ps]].map(([r, y]) => [r * 0.985, y]), 'soy', 48);
  glaze.position.copy(POT); glaze.userData.noClip = true; root.add(glaze);
  const pr = pR * 0.9;
  const braise = K.liquid(pr, { color: 0x2e0f04, opacity: 1, rough: 0.06, ripple: 0.08, env: 0.28 });
  braise.position.set(POT.x, POT.y + 0.1 * ps, POT.z); braise.userData.noClip = true; root.add(braise);
  const floaters = new THREE.Group(); floaters.userData.noClip = true; root.add(floaters);
  for (let i = 0; i < 4; i++) { const a = K.starAnise(); a.userData.o = [K.rand(-0.65, 0.65) * pr, K.rand(-0.65, 0.65) * pr, K.rand(0, 6)]; floaters.add(a); }
  for (let i = 0; i < 4; i++) { const c = K.chilli(); c.userData.o = [K.rand(-0.65, 0.65) * pr, K.rand(-0.65, 0.65) * pr, K.rand(0, 6)]; c.rotation.y = K.rand(0, TAU); floaters.add(c); }
  const bubbles = new K.Bubbles(root, 70, { r: pr * 0.95, x: POT.x, y: POT.y + 0.1 * ps, z: POT.z, color: 0x441c0a, size: 0.006, opacity: 0.9, rough: 0.04 });
  bubbles.mesh.userData.noClip = true;
  const lid = K.potLid(0.168 * ps * 1.02); lid.traverse((o) => { if (o.isMesh) o.material = sandM; }); root.add(lid);
  const lidRest = V3(0.74, 0, -0.35);
  // Sized strictly within the sand pot's inner mouth & floor so it lifts cleanly without scraping the clay walls
  const strRx = Math.min(L * 0.42, pR * 0.54), strRz = Math.min(FW * 0.60, pR * 0.45);
  const strainer = K.flatStrainer(strRx, strRz, 0.005); root.add(strainer);
  const stRest = V3(-0.1, 0.006, -0.36);

  const BOWL = V3(0.48, 0, 0.32);
  const braisePlatter = wholeFishPlatterDims(FI.c, L, FW, { style: 'braise', minRx: 0.22, maxRx: 0.38, minRz: 0.14, maxRz: 0.24 });
  const platRx = braisePlatter.rx, platRz = braisePlatter.rz;
  const platter = K.fishPlatter(platRx, platRz); platter.position.copy(BOWL); root.add(platter);
  const plFloor = platter.userData.floor;
  // Thick, glossy浓油赤酱 reduction fitted to the platter's exact inner contour at sauceY (0 wall poke-through, 0 float)
  const sauceY = BOWL.y + plFloor + 0.002;
  const { rx: sRx0, rz: sRz0 } = vesselInnerRXZ(platter, sauceY);
  const { rx: rimInRx, rz: rimInRz } = vesselInnerRXZ(platter, BOWL.y + plFloor + 0.014);
  const bowlSauce = K.liquid(sRz0 * 0.985, { color: 0x6e1e08, opacity: 0.985, rough: 0.018, ripple: 0.04, env: 0.88, depth: 0.005, meniscus: 0.0018 });
  bowlSauce.scale.set(sRx0 / Math.max(1e-4, sRz0), 1, 1);
  bowlSauce.position.set(BOWL.x, sauceY, BOWL.z); bowlSauce.visible = false; bowlSauce.userData.noClip = true; root.add(bowlSauce);

  // Subtle glossy amber-ruby chili-oil sheen accents on the dark mahogany reduction (never polka-dots!)
  const sideGarnish = new THREE.Group(); sideGarnish.visible = false; sideGarnish.userData.noClip = true; root.add(sideGarnish);
  {
    const om = new THREE.MeshPhysicalMaterial({ color: 0x822208, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.015, transparent: true, opacity: 0.30, alphaMap: K.softEdgeTex(), depthWrite: false });
    for (let i = 0; i < 20; i++) {
      const a = K.rand(0, TAU), r = Math.sqrt(K.rand(0.45, 0.94));
      const bx = BOWL.x + Math.cos(a) * r * sRx0 * 0.92, bz = BOWL.z + Math.sin(a) * r * sRz0 * 0.92;
      const wy = vesselInnerY(platter, bx, bz) ?? (BOWL.y + plFloor);
      const b = new THREE.Mesh(new THREE.CircleGeometry(K.rand(0.0018, 0.0048), 16), om);
      b.rotation.x = -Math.PI / 2; b.scale.y = K.rand(0.75, 1.25);
      b.position.set(bx, Math.max(sauceY, wy) + 0.0004, bz);
      sideGarnish.add(b);
    }
  }
  const shiitake = shiitakeSlices(6);
  const bamboo = bambooSlices(6);
  const cloves = braisedGarlicCloves(6);
  const aniseGarnish = [];
  for (const m of [...shiitake, ...bamboo, ...cloves]) sideGarnish.add(m);
  for (let i = 0; i < 2; i++) {
    const sa = K.starAnise(); sa.scale.setScalar(0.88); sa.userData.noClip = true;
    sideGarnish.add(sa); aniseGarnish.push(sa);
  }
  const layoutPlatterGarnish = (F, fs) => {
    const effL = F.len * fs, effW = F.w * fs;
    const placeSideItem = (item, ang, rFrac, ry, tiltX = 0.04, radFoot = 0.015) => {
      const sideSign = Math.sin(ang) >= 0 ? 1 : -1;
      let gx = BOWL.x + Math.cos(ang) * rimInRx * rFrac;
      let gz = BOWL.z + Math.sin(ang) * rimInRz * rFrac;
      const uX = cl((gx - BOWL.x) / Math.max(0.04, effL * 0.52), -1, 1);
      const fishHalfZ = effW * 0.52 * Math.sqrt(Math.max(0.08, 1 - uX * uX * 0.8));
      const minAbsZ = fishHalfZ + radFoot + 0.006;
      const maxAbsZ = Math.max(0.03, rimInRz * 0.86 * Math.sqrt(Math.max(0.15, 1 - Math.pow((gx - BOWL.x) / Math.max(0.05, rimInRx * 0.9), 2))) - radFoot * 0.6);
      if (Math.abs(gz - BOWL.z) < minAbsZ) gz = BOWL.z + sideSign * Math.min(minAbsZ, maxAbsZ);
      let wyMax = BOWL.y + plFloor;
      for (const ox of [-radFoot * 0.7, radFoot * 0.7, 0]) for (const oz of [-radFoot * 0.7, radFoot * 0.7, 0]) {
        const wy = vesselInnerY(platter, gx + ox, gz + oz);
        if (wy != null) wyMax = Math.max(wyMax, wy);
      }
      const hh = item.userData.h || 0.003;
      const tiltLift = Math.abs(Math.sin(tiltX)) * radFoot;
      let targetY = Math.max(wyMax + hh + tiltLift + 0.0006, sauceY + hh * 0.38);
      if (F.topWorld) {
        const fy = F.topWorld(gx, gz);
        if (fy != null) targetY = Math.max(targetY, fy + hh + 0.001);
      }
      item.userData.target = V3(gx, targetY, gz);
      item.rotation.set(tiltX, ry, 0.03 * Math.sin(ang * 3));
    };
    shiitake.forEach((m, i) => {
      const side = i < 3 ? 1 : -1, idx = i % 3;
      const ang = (side > 0 ? 1.15 : -1.15) + (idx - 1) * 0.40;
      placeSideItem(m, ang, 0.74, ang + 0.8, 0.04, 0.015);
    });
    bamboo.forEach((m, i) => {
      const side = i < 3 ? 1 : -1, idx = i % 3;
      const ang = (side > 0 ? 1.34 : -1.34) + (idx - 1) * 0.42;
      placeSideItem(m, ang, 0.78, ang + Math.PI * 0.5, 0.03, 0.013);
    });
    cloves.forEach((m, i) => {
      const side = i < 3 ? 1 : -1, idx = i % 3;
      const ang = (side > 0 ? 0.94 : -0.94) + (idx - 1) * 0.44;
      placeSideItem(m, ang, 0.70, i * 1.1, 0.03, 0.010);
    });
    aniseGarnish.forEach((sa, i) => {
      const ang = i === 0 ? 0.36 : Math.PI - 0.36;
      const gx = BOWL.x + Math.cos(ang) * rimInRx * 0.80, gz = BOWL.z + Math.sin(ang) * rimInRz * 0.78;
      const wy = vesselInnerY(platter, gx, gz) ?? (BOWL.y + plFloor);
      sa.position.set(gx, Math.max(wy + 0.0032, sauceY + 0.002), gz);
    });
  };

  const topping = new THREE.Group(); topping.visible = false; topping.userData.noClip = true;
  const freshChilli = new THREE.MeshPhysicalMaterial({ color: 0xc81e14, roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.1 });
  const sauce = new K.Drips(root, 220, { color: 0x4a1c08, size: 0.006, opacity: 0.95, grav: 9.8 });

  const st = {
    look: 'niuti', group: root, duration: 19.2, extraFx: [sauce], tickers: [bubbles],
    keys: [
      { t: 0.0, at: [0.0, 0.16, 0.0], az: -20, el: 40, d: 2.0, fov: 40 },
      { t: 1.4, at: [POT.x, POT.y + 0.12 * ps, POT.z], az: 0, el: 50, d: 0.7, fov: 32 },
      { t: 3.0, at: [-0.14, 0.2, 0.0], az: -6, el: 36, d: 0.9, fov: 33 },
      { t: 5.0, at: [POT.x, POT.y + 0.12 * ps, POT.z], az: 12, el: 40, d: 0.7, fov: 32 },
      { t: 7.0, at: [POT.x, POT.y + 0.13 * ps, POT.z], az: 22, el: 26, d: 0.62, fov: 30 },
      { t: 13.0, at: [POT.x, POT.y + 0.12 * ps, POT.z], az: 32, el: 30, d: 0.52, fov: 29 },
      { t: 14.6, at: [POT.x, POT.y + 0.12 * ps, POT.z], az: 14, el: 46, d: 0.62, fov: 31 },
      { t: 16.4, at: [POT.x + 0.1, POT.y + 0.34 * ps, POT.z + 0.08], az: 14, el: 14, d: 0.8, fov: 32 },
      { t: 18.0, at: [BOWL.x, 0.05, BOWL.z], az: 4, el: 42, d: 0.62, fov: 31 },
      { t: 20.4, at: [BOWL.x, 0.035, BOWL.z], az: -10, el: 30, d: 0.48, fov: 30 },
      { t: 28.0, at: [BOWL.x, 0.035, BOWL.z], az: 10, el: 25, d: 0.44, fov: 30 }
    ],
    focus(t) { return t < 3.0 ? V3(BOARD.x, bt + 0.03, BOARD.z) : t < 15.8 ? V3(POT.x, POT.y + 0.1 * ps, POT.z) : t < 17.4 ? V3(POT.x + 0.08, POT.y + 0.145 * ps + 0.12, POT.z + 0.06) : V3(BOWL.x, 0.035, BOWL.z); },
    init(F) {
      K.layFinsOnDish(F, platter, 0.5);
      const { rx: potMidRx, rz: potMidRz } = vesselInnerRXZ(pot, POT.y + 0.058 * ps);
      const maxSpanL = Math.min(potMidRx * 1.84, rimInRx * 1.82, bHalfW * 1.84);
      const maxSpanW = Math.min(potMidRz * 1.72, rimInRz * 1.62, bHalfD * 1.55);
      const fs = fitFishInSpan(F, maxSpanL, maxSpanW);
      st.potP = restVesselPos(F, pot, POT.x, POT.z, 0.008);
      st.bowlP = restVesselPos(F, platter, BOWL.x, BOWL.z, 0.0012);
      st.boardP = boardRestPos(F, BOARD.x, bt, BOARD.z, 0.0008);
      F.pivot.position.copy(st.bowlP); F.pivot.updateWorldMatrix(true, true);
      layoutPlatterGarnish(F, fs);
      F.pivot.position.copy(st.boardP);
      K.poseCookFish(F, 0, 'braise');
      lid.position.copy(lidRest); strainer.position.copy(stRest);
      shiitake.forEach((m) => m.position.copy(m.userData.target));
      bamboo.forEach((m) => m.position.copy(m.userData.target));
      cloves.forEach((m) => m.position.copy(m.userData.target));
    },
    anim(t, dt, X) {
      const F = X.F, fs = F._fitScale || F.pivot.scale.x || 1;
      const h = F.h * fs, effL = F.len * fs, effW = F.w * fs;
      const potRelY = st.potP.y - POT.y;
      const lvl = potRelY + h * K.kf(t, [[0, -0.42], [1.2, -0.42], [3.0, -0.28], [3.9, -0.28], [4.5, 0.12]]);
      const surf = POT.y + lvl;
      braise.position.y = surf; bubbles.group.position.y = surf;
      {
        const { rx: wRx } = vesselInnerRXZ(pot, surf);
        braise.scale.setScalar(Math.max(0.05, (wRx * 0.985) / pr));
        bubbles.r = wRx * 0.88;
      }
      braise.userData.flow(dt, t > 1.2 ? 1.4 : 0.6);
      floaters.children.forEach((o) => {
        const [x, z, ph] = o.userData.o;
        const ks = braise.scale.x * 0.82;
        o.position.set(POT.x + x * ks + Math.sin(t * 0.4 + ph) * 0.005, surf + 0.002 + Math.sin(t * 2.1 + ph) * 0.0014, POT.z + z * ks + Math.cos(t * 0.33 + ph) * 0.005);
        o.rotation.y += dt * 0.08;
      });
      const boardP = st.boardP || V3(BOARD.x, bt + h / 2 + 0.0008, BOARD.z);
      const potP = st.potP;
      const bowlP = st.bowlP;
      const m1 = K.kf(t, [[0, 0], [3.5, 0], [4.5, 1]]);
      const lift = K.kf(t, [[0, 0], [15.2, 0], [16.2, 1]]);
      const m2 = K.kf(t, [[0, 0], [16.6, 0], [17.8, 1]]);
      const rimTop = POT.y + 0.145 * ps + 0.016, clearY = rimTop + h / 2 + 0.045;
      const high = V3(potP.x + 0.08, clearY + 0.08, potP.z + 0.06);
      const onSlice = K.smooth(3.15, 3.45, t) * (1 - m1);
      const settle = K.smooth(16.9, 17.5, t) * (1 - K.smooth(18.18, 18.38, t));
      const b0 = boardP.clone().add(V3(0, 0.0075 * onSlice, 0));
      const p = V3(K.lerp(b0.x, potP.x, K.smooth(0.18, 0.68, m1)), 0, K.lerp(b0.z, potP.z, K.smooth(0.18, 0.68, m1)));
      p.y = m1 < 0.68 ? K.lerp(b0.y, clearY, K.smooth(0, 0.32, m1)) : K.lerp(clearY, potP.y, K.smooth(0.68, 1, m1));
      if (lift > 0) {
        const q = p.clone();
        p.set(K.lerp(q.x, high.x, K.smooth(0.55, 1, lift)), K.lerp(q.y, high.y, K.smooth(0, 0.58, lift)), K.lerp(q.z, high.z, K.smooth(0.55, 1, lift)));
      }
      if (m2 > 0) {
        const q = p.clone();
        const dst = bowlP.clone().add(V3(0, 0.022 * settle, 0));
        p.set(K.lerp(q.x, dst.x, K.smooth(0, 0.65, m2)), K.lerp(q.y, dst.y, K.smooth(0.45, 1, m2)), K.lerp(q.z, dst.z, K.smooth(0, 0.65, m2)));
      }
      F.pivot.position.copy(p);
      F.pivot.rotation.set(0, 0, 0);
      K.poseCookFish(F, Math.max(K.smooth(4.0, 15.0, t) * (1 - lift * 0.18), m2), 'braise');

      // ---- the strainer: carries fish over the sandPot rim, scoops from underneath once lifted, and withdraws along handle before fish settles
      const sw = K.kf(t, [[0, 0], [3.05, 0], [3.45, 1], [4.35, 1], [4.75, 0], [15.85, 0], [16.15, 1], [17.7, 1], [18.2, 0]]);
      if (sw > 0.001) {
        const minStrainerY = rimTop - 0.042;
        const under = p.clone();
        under.y -= h / 2 - (strainer.userData.floor || 0) + 0.008;
        if (Math.hypot(under.x - POT.x, under.z - POT.z) < pR + strRx + 0.06) {
          under.y = Math.max(under.y, minStrainerY);
        }
        const hdlDir = V3(Math.cos(-2.4), 0, -Math.sin(-2.4));
        if (t > 4.32 && t < 4.8) {
          const outPot = K.smooth(4.32, 4.75, t);
          under.y = Math.max(under.y, clearY + 0.02) + outPot * 0.05;
          under.addScaledVector(hdlDir, outPot * (strRx * 2.2 + 0.08));
        } else if (t > 15.8 && t < 16.18) {
          const inPot2 = 1 - K.smooth(15.85, 16.15, t);
          under.addScaledVector(hdlDir, inPot2 * (strRx * 2.2 + 0.08));
          under.y -= inPot2 * 0.015;
        } else if (t >= 17.55) {
          const slideOut = K.smooth(17.55, 17.92, t), liftAway = K.smooth(17.9, 18.2, t);
          under.addScaledVector(hdlDir, slideOut * (strRx * 2.8 + effL * 0.65 + 0.1));
          under.y += liftAway * 0.09;
        } else if (t < 3.5) {
          const inB = K.smooth(3.05, 3.45, t);
          under.y = Math.max(under.y, bt + 0.007);
          under.addScaledVector(hdlDir, (1 - inB) * (strRx * 2.0 + 0.06));
          under.y += K.bump(inB) * (h + 0.05) * (1 - K.smooth(0.68, 1, inB));
        }
        K.placeTool(strainer, under, -2.4, V3(0, 0, 0), 0, 0);
        if (t > 16.8 && t < 17.95) K.placeToolOver(strainer, (x, z) => vesselInnerY(platter, x, z), 0.0045);
      } else {
        strainer.position.copy(stRest);
        strainer.rotation.set(0, -2.4, 0, 'YXZ');
      }

      // ---- half a lid, a long simmer, lid off
      const lw = K.kf(t, [[0, 0], [5.0, 0], [6.0, 1], [14.0, 1], [14.9, 0]]);
      const onP = V3(POT.x - 0.09 * ps, POT.y + 0.145 * ps + 0.010, POT.z - 0.02);
      {
        const s2 = 1 - lw, cLidY = rimTop + 0.04;
        const up = K.smooth(0, 0.22, s2), across = K.smooth(0.22, 0.72, s2), down = K.smooth(0.72, 1, s2);
        lid.position.set(K.lerp(onP.x, lidRest.x, across), K.lerp(onP.y, cLidY, up) * (1 - down) + lidRest.y * down, K.lerp(onP.z, lidRest.z, across));
        const tilt = Math.sin(Math.PI * across) * 0.12;
        lid.rotation.set(tilt * 0.4, lw * 0.3, -tilt);
      }
      const inPot = m1 > 0.98 && lift < 0.02;
      bubbles.hole = inPot ? { x: 0, z: 0, rx: Math.min(pr * 0.8, effL * 0.4), rz: effW * 0.5 } : null;
      bubbles.active = t < 1.2 ? 0.2 : t < 4.5 ? 0.6 : t < 15 ? 0.85 : 0.35;
      if (Math.random() < dt * (t > 4.5 && t < 15.5 ? 20 : 8)) {
        const rimY = POT.y + 0.15 * ps;
        const gapX = lw > 0.5 ? POT.x + pr * K.rand(0.35, 0.8) : POT.x + K.rand(-0.6, 0.6) * pr;
        X.steam.emit(gapX, rimY + 0.01, POT.z + K.rand(-0.45, 0.45) * pr, { size: 0.05, life: 3.2, drift: 0.03, alpha: 0.32, rise: 1.2 });
      }
      if (stove.userData.breathe) stove.userData.breathe(t);
      if (t > 15.6 && t < 18.4) {
        const k = 1 - K.smooth(16.6, 18.4, t);
        for (let n = 0; n < 6; n++) if (Math.random() < dt * 70 * k) {
          const end = Math.random() < 0.5 ? -1 : 1;
          const x = p.x + end * K.rand(0.25, 0.48) * effL, z = p.z + K.rand(-0.4, 0.4) * effW;
          X.extra(0).spawn(x, p.y - h * 0.3, z, 0.002, { floor: m2 > 0.6 ? sauceY : surf });
        }
      }
      // ---- sauce & braised shiitake / bamboo shoots / garlic cloves around the fish
      bowlSauce.visible = t > 17.2;
      {
        const k = Math.max(0.001, K.smooth(17.2, 18.5, t));
        bowlSauce.scale.set(k * (sRx0 / Math.max(1e-4, sRz0)), 1, k);
      }
      bowlSauce.userData.flow(dt, 0.3);
      sideGarnish.visible = t > 18.1;
      if (sideGarnish.visible) {
        const gIn = K.smooth(18.1, 18.6, t);
        for (const list of [shiitake, bamboo, cloves]) {
          list.forEach((it, idx) => {
            const e = K.smooth(18.1 + idx * 0.04, 18.5 + idx * 0.04, t);
            it.position.copy(it.userData.target);
            it.position.y += (1 - e) * 0.045;
            it.visible = gIn > 0.02;
          });
        }
      }
      // ---- fine scallion & red-chilli julienne conformed directly onto the curved braised flank
      if (!topping.parent) F.pivot.add(topping);
      if (!topping.userData.built && F.top) {
        topping.userData.built = true;
        for (let i = 0; i < 48; i++) {
          const kind = i < 28 ? (Math.random() < 0.35 ? 'herbPale' : 'herb') : 'chilli';
          const u = K.rand(-0.36, 0.34), v = K.rand(-0.26, 0.28);
          const len = kind === 'chilli' ? K.rand(0.026, 0.04) : K.rand(0.028, 0.044);
          const th = K.threadOnFish(F, u * L, v * F.w, K.rand(-0.35, 0.35), len, 0.00072, kind, 0.0007 + (i % 3) * 0.00025);
          if (!th) continue;
          th.userData.t0 = 18.45 + K.rand(0, 0.45);
          topping.add(th);
        }
        for (let i = 0; i < 10; i++) {
          const x = K.rand(-0.28, 0.26) * L, z = K.rand(-0.22, 0.22) * F.w;
          const y = F.top(x, z);
          if (y == null) continue;
          const r = new THREE.Mesh(new THREE.TorusGeometry(0.0038, 0.0012, 6, 16), freshChilli);
          r.rotation.x = Math.PI / 2 + K.rand(-0.2, 0.2);
          const g2 = new THREE.Group(); g2.add(r);
          g2.userData.to = V3(x, y + 0.0014, z);
          g2.userData.t0 = 18.55 + K.rand(0, 0.35);
          topping.add(g2);
        }
      }
      topping.visible = t > 18.4;
      for (const sl of topping.children) {
        const e = K.smooth(sl.userData.t0, sl.userData.t0 + 0.32, t);
        sl.visible = e > 0.02;
        if (sl.userData.to) {
          sl.position.copy(sl.userData.to);
          sl.position.y += (1 - e) * 0.05;
        } else {
          sl.position.y = (1 - e) * 0.045;
        }
      }
      if (t > 18.0 && Math.random() < dt * 7) X.steam.emit(BOWL.x + K.rand(-0.5, 0.5) * platRx, BOWL.y + plFloor + 0.05, BOWL.z + K.rand(-0.4, 0.4) * platRz, { size: 0.05, life: 3, drift: 0.03, alpha: 0.24 });
      if (t < 3.0 && Math.random() < dt * 6) X.drips.spawn(p.x + K.rand(-0.3, 0.3) * L, p.y - h * 0.3, p.z + F.w * 0.45, 0.004, { floor: bt });

      /* ---------------- the cook's hands ---------------- */
      X.hands.tool('R', strainer, sw);
      const lidMoving = lw > 0.001 && lw < 0.999 ? 1 : 0;
      X.hands.tool('L', lid, lidMoving);
      if (t < 3.0 && sw < 0.1) X.hands.onFish('L', F, -0.1, 0.12, Math.PI - 0.3, K.smooth(0.6, 1.3, t) * (1 - K.smooth(2.5, 2.95, t)), bt);
      // Deep glossy Jiangnan caramelized rock-sugar soy glaze (浓油赤酱 · 红亮琥珀挂汁)
      const brK = K.kf(t, [[0, 0], [5.0, 0], [14.0, 0.96]]);
      const glK = K.kf(t, [[0, 0], [5, 0], [8, 0.68], [15.4, 0.98]]);
      K.cookFish(F, brK, 0x8e2e10, glK);
      F.CU.braise.value = K.kf(t, [[0, 0], [6, 0], [14, 1]]);
      for (const m of F.mats) {
        if (!m.userData.fin && m.clearcoat !== undefined && glK > 0.2) {
          m.clearcoat = mix(m.clearcoat, 0.98, glK);
          m.clearcoatRoughness = mix(m.clearcoatRoughness, 0.04, glK);
          m.roughness = mix(m.roughness, 0.15, glK * 0.8);
          m.envMapIntensity = mix(m.envMapIntensity, 1.22, glK * 0.8);
        }
      }
    }
  };
  return st;
};

/* ------------------------------------------------------------------ 清蒸鱼: Cantonese steamed fish */
RECIPES.siji = (L, FI, K) => {
  const FW = (FI && FI.w) || L * 0.26;
  const root = new THREE.Group();
  root.add(K.buildRoom('siji', () => K.sizedMat('stone', 2.4, 1.1)).group);
  const BOARD = V3(-0.18, 0, 0.09);
  const board = K.cuttingBoard(Math.min(L, 0.52)); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const bHalfW = (board.userData.w || 0.4) * 0.5, bHalfD = (board.userData.d || 0.26) * 0.5;
  const s = cl(Math.max(L * 1.42, FW * 2.2) / 0.38, 1.05, 1.72);
  const stG = K.G(0.44, 0, -0.18); stG.scale.setScalar(s);
  K.add(stG, new THREE.CylinderGeometry(0.215, 0.215, 0.006, 40), K.mat('blackSteel'), 0, 0.003, 0);
  const stR = 0.215;
  const t1 = K.steamer(stR, 0.075); t1.position.y = 0.006; stG.add(t1);
  const t2 = K.steamer(stR, 0.07); t2.position.y = 0.084; stG.add(t2);
  root.add(stG);
  const lid = K.steamerLid(stR + 0.005); lid.scale.setScalar(s); root.add(lid);
  const lidOn = V3(0.44, (0.084 + 0.07 + 0.001) * s, -0.18), lidOff = V3(1.02, 0.0, 0.32);
  const floorY = (0.084 + 0.016) * s;
  const rimH = (0.084 + 0.07) * s;
  const stInnerR = 0.198 * s;
  const plR = 0.16;
  const steamPlate = wholeFishPlatterDims(FI.c, L, FW, { style: 'steamer', minRx: 0.17, maxRx: 0.31, minRz: 0.136, maxRz: 0.21 });
  const plRx = Math.min(steamPlate.rx, stInnerR * 0.92);
  const plRz = Math.min(steamPlate.rz, Math.sqrt(Math.max(0.012, (stInnerR * 0.92) ** 2 - (plRx * 0.45) ** 2)), stInnerR * 0.85);
  const ox = plRx / plR, pFit = plRz / plR;
  const pl = K.plate(plR); pl.scale.set(ox, 1, pFit); root.add(pl);
  pl.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); });
  const plateRest = V3(0.30, 0, 0.40), plateIn = V3(0.44, floorY, -0.18);
  pl.position.copy(plateRest);
  const wellFloorRel = (vesselInnerY(pl, plateRest.x, plateRest.z) ?? 0.008) - plateRest.y;
  const soyRelY = wellFloorRel + 0.0012;
  const { rx: soyRx0, rz: soyRz0 } = vesselInnerRXZ(pl, plateRest.y + soyRelY);
  const { rx: plRimInRx, rz: plRimInRz } = vesselInnerRXZ(pl, plateRest.y + wellFloorRel + 0.012);

  const ring = K.gasRing(0.24); ring.position.set(-0.62, 0.02, -0.34); root.add(ring);
  const bgFlame = laminarGasFlame(root, -0.62, -0.34, 0.068, { y: 0.042, withCap: false });
  const wk = K.wok(0.2); wk.position.set(-0.62, 0.07, -0.34); root.add(wk);
  const wokOil = K.liquid(0.07, { color: 0xa86e18, opacity: 0.78, env: 0.65 }); wokOil.position.set(-0.62, 0.078, -0.34); wokOil.userData.noClip = true; root.add(wokOil);
  const knife = K.chefKnife(); root.add(knife);
  const knifeRest = V3(-0.54, 0.0092, BOARD.z + bHalfD + 0.08);
  const tw = K.towel(0.2, 0.26); tw.position.set(0.12, 0, -0.32); tw.rotation.y = 0.2; root.add(tw);
  const DISH = V3(-0.32, 0, Math.max(0.42, BOARD.z + bHalfD + 0.11));
  const dish = K.plate(0.07); dish.position.copy(DISH); root.add(dish);
  const sp = K.spatula(); sp.scale.setScalar(K.clamp(Math.min(L, 0.52) / 0.34, 0.85, 1.55)); root.add(sp);
  const spRest = V3(0.56, 0.014, 0.64);

  // Warm Cantonese seasoned steamed-fish soy (`cook_liquid_amber_steamed_soy_scallion_oil_uv_slimshi.jpg`) fitted strictly to the scaled porcelain well floor
  const soy = K.liquid(soyRz0 * 0.96, { color: 0x78380e, opacity: 0.92, rough: 0.016, ripple: 0.05, env: 0.88, depth: 0.003, meniscus: 0.0014 });
  soy.visible = false; soy.userData.noClip = true; root.add(soy);
  applyCustomMap(soy.material, 'map', PACK_K_MAPS.cookLiquidAmberSoy, {
    repeat: [1.5, 1.5],
    srgb: true,
    onApply: (mt) => { mt.color.setHex(0xf8ead8); mt.opacity = 0.93; }
  });
  const soyBeads = new THREE.Group(); soyBeads.visible = false; soyBeads.userData.noClip = true; root.add(soyBeads);
  {
    const om = new THREE.MeshPhysicalMaterial({ color: 0xe0a642, roughness: 0.025, clearcoat: 1, transparent: true, opacity: 0.8, alphaMap: K.softEdgeTex(), depthWrite: false });
    for (let i = 0; i < 70; i++) {
      const a = K.rand(0, TAU), r = Math.sqrt(K.rand(0.28, 0.95));
      const b = new THREE.Mesh(new THREE.CircleGeometry(K.rand(0.0014, 0.0042), 16), om);
      b.rotation.x = -Math.PI / 2;
      b.userData.o = [Math.cos(a) * r * soyRx0 * 0.92, Math.sin(a) * r * soyRz0 * 0.92];
      b.userData.t0 = 17.5 + Math.random() * 0.6;
      soyBeads.add(b);
    }
  }
  // Thin aromatic lemon slices resting neatly on the porcelain plate border without sinking or touching flank
  const lemons = new THREE.Group(); lemons.visible = false; lemons.userData.noClip = true; root.add(lemons);
  for (let i = 0; i < 2; i++) {
    const lm = lemonSlice(0.016);
    const lx = (i === 0 ? -0.58 : 0.58) * plRimInRx, lz = (i === 0 ? 0.78 : -0.78) * plRimInRz;
    let wyMax = plateRest.y + soyRelY;
    for (const ox2 of [-0.014, 0, 0.014]) for (const oz2 of [-0.014, 0, 0.014]) {
      const wy = vesselInnerY(pl, plateRest.x + lx + ox2, plateRest.z + lz + oz2);
      if (wy != null) wyMax = Math.max(wyMax, wy);
    }
    const tiltX = i === 0 ? -0.10 : 0.10;
    lm.userData.rel = V3(lx, (wyMax - plateRest.y) + Math.abs(Math.sin(tiltX)) * 0.016 + 0.0024, lz);
    lm.rotation.set(tiltX, i * 1.8, 0.05);
    lemons.add(lm);
  }

  const st = {
    look: 'siji', group: root, duration: 18.4,
    keys: [
      { t: 0.0, at: [0.1, 0.1, 0.0], az: -16, el: 46, d: 1.9, fov: 40 },
      { t: 1.6, at: [BOARD.x, 0.05, BOARD.z], az: -4, el: 48, d: 0.6, fov: 32 },
      { t: 4.4, at: [BOARD.x + 0.01, 0.05, BOARD.z], az: 8, el: 40, d: 0.56, fov: 32 },
      { t: 6.6, at: [0.04, 0.05, 0.22], az: 10, el: 36, d: 0.74, fov: 33 },
      { t: 8.6, at: [0.38, 0.1, -0.04], az: 16, el: 32, d: 0.8, fov: 33 },
      { t: 10.8, at: [0.44, 0.2, -0.18], az: 22, el: 18, d: 0.74, fov: 32 },
      { t: 14.0, at: [0.44, 0.22, -0.18], az: 30, el: 14, d: 0.6, fov: 31 },
      { t: 15.4, at: [0.42, 0.14, -0.12], az: 18, el: 36, d: 0.66, fov: 32 },
      { t: 17.0, at: [plateRest.x, 0.04, plateRest.z - 0.02], az: 6, el: 32, d: 0.6, fov: 31 },
      { t: 19.4, at: [plateRest.x, 0.035, plateRest.z - 0.01], az: -8, el: 20, d: 0.46, fov: 30 },
      { t: 27.0, at: [plateRest.x, 0.035, plateRest.z - 0.01], az: 10, el: 15, d: 0.42, fov: 30 }
    ],
    focus(t) { return t < 6.0 ? V3(BOARD.x, bt + 0.03, BOARD.z) : t < 7.8 ? V3(0.1, 0.04, 0.26) : t < 15.6 ? V3(0.44, 0.16 * s, -0.18) : V3(plateRest.x, 0.04, plateRest.z); },
    init(F) {
      K.layFinsOnDish(F, pl, 0.5);
      const maxSpanL = Math.min(plRimInRx * 1.86, plRx * 1.76, bHalfW * 1.84);
      const maxSpanW = Math.min(plRimInRz * 1.74, plRz * 1.66, bHalfD * 1.56);
      const fs = fitFishInSpan(F, maxSpanL, maxSpanW, (rimH - floorY) * 0.76);
      const h = F.h;
      st.plateOff = restVesselPos(F, pl, plateRest.x, plateRest.z, 0.001).sub(plateRest);
      st.restY = st.plateOff.y;
      st.boardP = boardRestPos(F, BOARD.x, bt, BOARD.z, 0.0006);
      F.pivot.position.copy(st.boardP);
      // Verify lemon border positions clear the posed fish flank
      F.pivot.position.copy(plateRest).add(st.plateOff); F.pivot.updateWorldMatrix(true, true);
      lemons.children.forEach((lm, idx) => {
        const wx = plateRest.x + lm.userData.rel.x, wz = plateRest.z + lm.userData.rel.z;
        if (F.topWorld) {
          const fy = F.topWorld(wx, wz);
          if (fy != null) lm.userData.rel.y = Math.max(lm.userData.rel.y, (fy - plateRest.y) + 0.003);
        }
        void idx;
      });
      F.pivot.position.copy(st.boardP); F.pivot.updateWorldMatrix(true, true);
      st.cuts = [];
      const cutX = [-0.17, -0.02, 0.13].map((k) => k * F.len);
      const SL = Math.tan(0.5);
      cutX.forEach((x0) => {
        const g = K.garlicScoreCut(F, x0, SL);
        F.pivot.add(g); st.cuts.push(g);
      });
      st.cutX = cutX;
      st.slivers = [];
      const dishFloor = vesselInnerY(dish, DISH.x, DISH.z) ?? 0.004;
      for (let i = 0; i < 14; i++) {
        const sl = i < 9 ? K.scallionSliver(0.045) : K.gingerSliver(0.035);
        F.pivot.add(sl);
        const homeW = V3(DISH.x + K.rand(-0.025, 0.025), dishFloor + 0.0045 + K.rand(0, 0.0025), DISH.z + K.rand(-0.022, 0.022));
        const ci = i % 3;
        const v = K.rand(-0.12, 0.12) * F.w;
        const tx = cutX[ci] + v * SL + K.rand(-0.02, 0.02);
        const ty = K.flankY(F, tx, v);
        const target = V3(tx, (ty == null ? h / 2 : ty) + 0.0014, v);
        sl.userData = { homeW, target, ry: K.rand(0, TAU), ty: K.rand(-0.35, 0.35), t0: 4.8 + i * 0.07 };
        st.slivers.push(sl);
        void fs;
      }
      knife.position.copy(knifeRest); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0, 0));
      knife.userData.cut = 0.014;
      sp.position.copy(spRest); sp.rotation.set(0, -Math.PI / 2 - 0.2, 0);
      lid.position.copy(lidOn); pl.position.copy(plateRest);
      K.poseCookFish(F, 0, 'steamer');
    },
    anim(t, dt, X) {
      const F = X.F, fs = F._fitScale || F.pivot.scale.x || 1;
      const h = F.h * fs, effL = F.len * fs, effW = F.w * fs;
      const yTop = rimH + 0.024;
      const upIn = K.smooth(8.0, 8.4, t), acIn = K.smooth(8.25, 8.85, t), dnIn = K.smooth(8.75, 9.4, t);
      const upOut = K.smooth(15.6, 16.0, t), acOut = K.smooth(15.85, 16.45, t), dnOut = K.smooth(16.35, 17.0, t);
      const pp = V3(
        K.lerp(K.lerp(plateRest.x, plateIn.x, acIn), plateRest.x, acOut),
        K.lerp(K.lerp(K.lerp(K.lerp(plateRest.y, yTop, upIn), plateIn.y, dnIn), yTop, upOut), plateRest.y, dnOut),
        K.lerp(K.lerp(plateRest.z, plateIn.z, acIn), plateRest.z, acOut)
      );
      const carryIn = K.bump(acIn), carryOut = K.bump(acOut);
      pl.position.copy(pp);
      pl.rotation.z = (carryIn - carryOut) * 0.015;
      pl.updateMatrixWorld(true);

      const toPlate = K.kf(t, [[0, 0], [6.4, 0], [7.6, 1]]);
      const boardP = st.boardP || V3(BOARD.x, bt + h / 2, BOARD.z);
      const onPlate = pp.clone().add(st.plateOff || V3(0, st.restY, 0));
      F.pivot.position.lerpVectors(boardP, onPlate, toPlate);
      F.pivot.position.y += 0.018 * K.smooth(6.9, 7.6, t) * (1 - K.smooth(7.86, 8.0, t));
      F.pivot.position.y += K.bump(toPlate) * 0.07 + K.smooth(6.05, 6.45, t) * (1 - toPlate) * 0.004;
      F.pivot.rotation.set(0, 0, pl.rotation.z);
      K.poseCookFish(F, K.smooth(6.5, 17.6, t), 'steamer');

      const w = K.kf(t, [[0, 0], [1.2, 0], [1.75, 1], [4.3, 1], [4.85, 0]]);
      const tc = t - 1.75;
      const i = K.clamp(Math.floor(tc / 0.85), 0, 2);
      const u = K.clamp((tc - i * 0.85) / 0.85);
      const down = K.smooth(0.12, 0.38, u) * (1 - K.smooth(0.72, 0.92, u));
      const pull = K.smooth(0.25, 0.8, u) * (1 - K.smooth(0.86, 1.0, u));
      const xNext = i < 2 ? st.cutX[i + 1] : st.cutX[i];
      const cx = boardP.x + K.lerp(st.cutX[i], xNext, K.smooth(0.86, 1.0, u)) * fs;
      const yaw = Math.PI / 2 + 0.5;
      const D = V3(Math.cos(yaw), 0, -Math.sin(yaw));
      const fy = F.top ? F.top(st.cutX[i], 0) : null;
      const contact = V3(cx, boardP.y + (fy != null ? fy * fs : 0) + 0.02 * (1 - down) - 0.0035 * down, boardP.z);
      const kCut = contact.clone().sub(D.clone().multiplyScalar(0.04 + 0.075 * pull));
      kCut.y += 0.010 * pull + 0.004;
      knife.position.lerpVectors(knifeRest, kCut, w);
      knife.position.y += K.bump(w) * 0.05 * (w < 1 ? 1 : 0);
      knife.quaternion.copy(K.qOf(-Math.PI / 2, 0, 0)).slerp(K.qOf(0, yaw, 0.05), w);

      st.cuts.forEach((g, k) => {
        const a = K.smooth(1.75 + k * 0.85 + 0.25, 1.75 + k * 0.85 + 0.72, t);
        const open = K.kf(t, [[0, 0], [10.6, 0], [14.0, 1]]);
        const soyPool = K.smooth(16.8, 17.8, t);
        if (g.userData.updateScore) g.userData.updateScore(a, open, soyPool, 0);
      });
      bgFlame.userData.tick(t, 0.75);

      for (const sl of st.slivers) {
        const d = sl.userData;
        const e = K.smooth(d.t0, d.t0 + 0.75, t);
        const homeL = d.homeW.clone().sub(boardP).divideScalar(fs);
        sl.position.lerpVectors(homeL, d.target, e);
        sl.position.y += (K.bump(e) * 0.09) / fs;
        sl.rotation.set(K.bump(e) * 0.8 * (1 - e), K.lerp(d.ry, 0.46 + d.ty * 0.25, e), 0);
        sl.visible = t < 16.85;
      }

      const spw = K.kf(t, [[0, 0], [5.65, 0], [6.05, 1], [7.86, 1], [8.25, 0]]);
      const slideIn = K.smooth(6.05, 6.45, t) * (1 - K.smooth(7.45, 7.86, t));
      const reach = (sp.userData.bladeLen || 0.13) * sp.scale.x + 0.018;
      const bladeRoot = F.pivot.localToWorld(V3(-0.18 * F.len, ((bt + 0.0015) - boardP.y) / fs, F.w * 0.5 + (0.016 + (1 - slideIn) * reach) / fs));
      sp.rotation.set(0, spw > 0.001 ? Math.PI : -Math.PI / 2 - 0.2, 0);
      sp.position.lerpVectors(spRest, bladeRoot, spw);
      sp.position.y += K.bump(spw) * (0.06 + h) * (spw < 1 ? 1 : 0);
      if (spw > 0.001) {
        const bHW = bHalfW + 0.004, bHD = bHalfD + 0.004;
        K.placeToolOver(sp, (x, z) => {
          const a = (Math.abs(x - board.position.x) <= bHW && Math.abs(z - board.position.z) <= bHD) ? bt : null;
          const b = vesselInnerY(pl, x, z);
          if (a == null) return b;
          if (b == null) return a;
          return Math.max(a, b);
        }, 0.0016);
      }

      const lw = K.kf(t, [[0, 1], [7.0, 1], [7.9, 0], [9.6, 0], [10.4, 1], [14.6, 1], [15.5, 0]]);
      const upL = K.smooth(0, 0.25, 1 - lw), acL = K.smooth(0.25, 1, 1 - lw);
      const lp = lidOn.clone().lerp(lidOff, acL);
      lp.y = K.lerp(lidOn.y, lidOff.y, acL) + 0.1 * s * upL * (1 - K.smooth(0.8, 1, acL)) + 0.1 * s * Math.sin(Math.PI * acL);
      lid.position.copy(lp);
      const tiltL = Math.sin(Math.PI * acL) * 0.35;
      lid.rotation.set(tiltL * 0.4, 0, -tiltL);
      const moving = lw > 0.001 && lw < 0.999;
      if (moving) {
        const dxz = Math.hypot(lid.position.x - lidOn.x, lid.position.z - lidOn.z);
        if (dxz < (0.22 * s + 0.33)) {
          const fishTop = F.pivot.position.y + h * 0.62;
          const clearY = Math.max(lidOn.y, fishTop - 0.03 * s) + 0.02;
          lid.position.y = Math.max(lid.position.y, K.lerp(lidOn.y, clearY, K.smooth(0.0, 0.06, dxz)));
        }
      }

      if (t > 10.2 && t < 14.7) {
        const k = K.smooth(10.2, 11.6, t);
        if (Math.random() < dt * 46 * k) X.steam.emit(lidOn.x + K.rand(-0.03, 0.03), lidOn.y + 0.07 * s, lidOn.z + K.rand(-0.03, 0.03), { size: 0.06, life: 3.2, drift: 0.025, alpha: 0.42, rise: 1.2 });
        if (Math.random() < dt * 30 * k) {
          const a = Math.random() * TAU, rr = 0.205 * s;
          X.steam.emit(lidOn.x + Math.cos(a) * rr, lidOn.y + 0.004, lidOn.z + Math.sin(a) * rr, { size: 0.045, life: 2.4, drift: 0.04, alpha: 0.3, rise: 0.9 });
        }
      }
      if (t > 14.6 && t < 16.4) {
        const k = 1 - K.smooth(14.8, 16.2, t);
        for (let n = 0; n < 2; n++) if (Math.random() < dt * 26 * k) X.steam.emit(plateIn.x + K.rand(-0.16, 0.16) * s, floorY + 0.03, plateIn.z + K.rand(-0.14, 0.14) * s, { size: 0.07, life: 2.2, drift: 0.06, alpha: 0.3, rise: 1.5 });
      }

      const sIn = K.smooth(16.8, 17.9, t);
      soy.visible = t > 16.8;
      soy.position.set(pp.x, pp.y + soyRelY, pp.z);
      soy.scale.set(Math.max(0.001, sIn) * (soyRx0 / Math.max(1e-4, soyRz0)), 1, Math.max(0.001, sIn));
      soy.userData.flow(dt, 0.4);
      soyBeads.visible = t > 17.5;
      soyBeads.children.forEach((b) => {
        b.visible = t > b.userData.t0;
        const bx = pp.x + b.userData.o[0] * sIn, bz = pp.z + b.userData.o[1] * sIn;
        const wy = vesselInnerY(pl, bx, bz) ?? (pp.y + soyRelY);
        b.position.set(bx, Math.max(pp.y + soyRelY, wy) + 0.0005, bz);
      });
      lemons.visible = t > 17.1;
      lemons.children.forEach((lm, idx) => {
        const e = K.smooth(17.1 + idx * 0.12, 17.45 + idx * 0.12, t);
        lm.position.copy(pp).add(lm.userData.rel);
        lm.position.y += (1 - e) * 0.04;
      });
      if (t > 17.2 && t < 18.2) {
        if (Math.random() < dt * 30) X.drips.spawn(pp.x + K.rand(-0.1, 0.1) * ox, pp.y + 0.16, pp.z + K.rand(-0.04, 0.04), 0.004, { floor: pp.y + soyRelY });
        if (Math.random() < dt * 16) X.steam.emit(pp.x + K.rand(-0.12, 0.12) * ox, pp.y + 0.035, pp.z + K.rand(-0.04, 0.04), { size: 0.06, life: 2.6, drift: 0.035, alpha: 0.18, rise: 0.95 });
      }
      wokOil.userData.flow(dt, 1.4);
      if (Math.random() < dt * 4) X.steam.emit(-0.62 + K.rand(-0.05, 0.05), 0.1, -0.34, { size: 0.05, life: 3, drift: 0.02, alpha: 0.16 });
      if (t < 6.4 && Math.random() < dt * 8) X.drips.spawn(F.pivot.position.x + K.rand(-0.3, 0.3) * effL, F.pivot.position.y - h * 0.3, F.pivot.position.z + effW * 0.45, 0.004, { floor: bt });

      F.CU.steam.value = K.kf(t, [[0, 0], [10.6, 0], [14.4, 0.85]]);
      K.cookFish(F, K.kf(t, [[0, 0], [10.6, 0], [14.4, 0.1]]), 0xf2ebdc, K.smooth(17.2, 18.0, t));
      if (!st.juice && F.top) {
        st.juice = new THREE.Group(); st.juice.userData.noClip = true;
        const jm = new THREE.MeshPhysicalMaterial({ color: 0xfff6e0, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, transmission: 0.85, thickness: 0.002, ior: 1.34, transparent: true });
        for (let k2 = 0; k2 < 40; k2++) {
          const x = K.rand(-0.36, 0.3) * F.len, z = K.rand(-0.3, 0.3) * F.w;
          const y = F.top(x, z);
          if (y == null) continue;
          const r = K.rand(0.0012, 0.0034);
          const b = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2), jm);
          b.scale.set(r, r * 0.5, r * K.rand(0.8, 1.4)); b.position.set(x, y - r * 0.05, z);
          st.juice.add(b);
        }
        st.heap = new THREE.Group(); st.heap.userData.noClip = true;
        for (const th of K.shredBand(F, { n: 46, t0: 16.9 })) st.heap.add(th);
        const plateShred = (kind, rxF, rzF) => {
          const len = K.rand(0.024, 0.038);
          const g2 = K.thread(len, kind === 'chilli' ? 0.00065 : 0.0007, kind);
          const sx = rxF * soyRx0, sz = rzF * soyRz0;
          const wy = (vesselInnerY(pl, plateRest.x + sx, plateRest.z + sz) ?? (plateRest.y + soyRelY)) - plateRest.y;
          g2.userData.relTo = V3(sx, Math.max(soyRelY, wy) + 0.0009, sz);
          g2.userData.t0 = 17.0 + Math.random() * 0.4;
          g2.userData.ry = K.rand(0, TAU);
          root.add(g2);
          (st.plateThreads ||= []).push(g2);
        };
        plateShred('herb', K.rand(0.25, 0.55), K.rand(0.62, 0.80));
        plateShred('chilli', K.rand(-0.55, -0.2), K.rand(0.62, 0.82));
        plateShred('herb', K.rand(0.35, 0.65), K.rand(-0.80, -0.58));
        F.pivot.add(st.juice, st.heap);
      }
      if (st.juice) st.juice.visible = t > 15.6;
      if (st.heap) {
        st.heap.visible = t > 16.9;
        for (const th of st.heap.children) {
          const e = K.smooth(th.userData.t0, th.userData.t0 + 0.32, t);
          th.visible = e > 0.02;
          th.position.y = (1 - e) * 0.04;
        }
      }
      if (st.plateThreads) {
        for (const g2 of st.plateThreads) {
          const e = K.smooth(g2.userData.t0, g2.userData.t0 + 0.32, t);
          g2.visible = t > g2.userData.t0 - 0.1;
          g2.position.copy(pp).add(g2.userData.relTo);
          g2.position.y += (1 - e) * 0.045;
          g2.rotation.set(0, g2.userData.ry, 0);
        }
      }

      X.hands.tool('R', knife, w);
      if (w > 0.05 && toPlate < 0.1) X.hands.onFish('L', F, K.clamp(st.cutX[i] / F.len - 0.24, -0.42, 0.3), 0.1, Math.PI - 0.15, w, bt);
      let slW = 0, slP = null;
      for (const sl of st.slivers) {
        const d = sl.userData;
        if (t > d.t0 - 0.25 && t < d.t0 + 0.95) {
          slW = K.kf(t, [[d.t0 - 0.25, 0], [d.t0 - 0.05, 1], [d.t0 + 0.72, 1], [d.t0 + 0.95, 0]]);
          slP = sl.getWorldPosition(V3()).add(V3(0, 0.012, 0));
        }
      }
      if (slP && w < 0.05) X.hands.pinch('L', slP, Math.PI - 0.35, slW, V3(-0.32, 0.15, 0.93).normalize());
      X.hands.tool('R', sp, spw);
      const lidMove = moving ? 1 : 0;
      X.hands.tool('L', lid, lidMove * (slW > 0.05 ? 0 : 1));
      const plMove = Math.max(K.kf(t, [[7.85, 0], [8.05, 1], [9.25, 1], [9.5, 0]]), K.kf(t, [[15.4, 0], [15.6, 1], [16.85, 1], [17.1, 0]]));
      if (plMove > 0.02) {
        const rz = plR * pFit + 0.008;
        X.hands.pinch('R', V3(pp.x + 0.09, pp.y + 0.04 * pFit + 0.006, pp.z + rz), Math.PI - 0.15, plMove * 1.4);
        if (lidMove < 0.05) X.hands.pinch('L', V3(pp.x - 0.09, pp.y + 0.04 * pFit + 0.006, pp.z + rz), Math.PI + 0.15, plMove * 1.4);
      }
      const tailHold = K.kf(t, [[0, 0], [5.9, 0], [6.3, 1], [7.6, 1], [7.9, 0]]);
      if (tailHold > 0.01) {
        const tx = 0.47 * F.len, ty = F.top ? F.top(tx, 0) : null;
        X.hands.pinch('L', F.pivot.localToWorld(V3(tx, (ty != null ? ty : F.h * 0.2) + 0.008 / fs, 0)), Math.PI - 0.25, tailHold, V3(-0.3, 0.1, 0.95).normalize());
      }
    }
  };
  return st;
};
