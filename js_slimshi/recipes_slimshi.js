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
import { RECIPES, V3, TAU, cl, mix, ss, bumpf, bob, fm, longWok, kettle, shovel, ladle, Stream, tofuCubes, gingerCoins, scallionRings, room, soupVessel } from './recipekit_slimshi.js';
import { scatter } from './cookfood_slimshi.js';

export { RECIPES };

/* ------------------------------------------------------------------ 鱼汤: milky fish soup */
/* Ginger fried in a film of oil, the fish seared gold on both sides, a kettle of boiling water
   poured over it, a hard boil until the broth turns white, tofu, the wok tipped into the bowl,
   scallion on top. */
RECIPES.soup = (L, FI, K, kitchen) => {
  const h0 = FI.h;
  const root = room(K, kitchen);
  const BOARD = V3(-0.46, 0, 0.18);
  const board = K.cuttingBoard(L); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  // the wok on a ring, big enough for the fish to lie in
  const wr = cl(L * 0.85, 0.17, 0.3);
  const W = V3(0.14, 0, -0.1);
  const ring = K.gasRing(0.26); ring.position.set(W.x, 0.004, W.z); root.add(ring);
  const RING_TOP = 0.06;
  const wok = longWok(wr); root.add(wok);
  const wokRest = V3(W.x, RING_TOP, W.z);
  // blue flames under it
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a7aff).multiplyScalar(3), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  const flames = new THREE.Group(); flames.position.set(W.x, 0.03, W.z); root.add(flames);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const f = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.028, 6, 1, true), flameMat); f.position.set(Math.cos(a) * 0.075, 0.012, Math.sin(a) * 0.075); f.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); f.userData.noClip = true; flames.add(f); }
  // the liquid in the wok: a film of oil, then the broth; it lives in the wok's frame
  const soup = K.liquid(wr * 0.6, { color: 0xd8a848, opacity: 0.25, rough: 0.03, ripple: 0.14, env: 0.5, depth: 0.01, meniscus: 0.002 });
  soup.userData.noClip = true; wok.add(soup);
  const boil = new K.Bubbles(wok, 120, { r: wr * 0.5, x: 0, y: 0.01, z: 0, color: 0xfff8ec, size: 0.006, opacity: 0.85, rough: 0.05 });
  boil.mesh.userData.noClip = true;
  const fatBeads = new THREE.Group(); fatBeads.userData.noClip = true; wok.add(fatBeads);
  for (let i = 0; i < 40; i++) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.0007 + Math.random() * 0.0016, 12), fm('oilBead')); b.rotation.x = -Math.PI / 2; const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * 0.85; b.userData.o = [Math.cos(a) * rr, Math.sin(a) * rr, Math.random() * 6]; fatBeads.add(b); }
  // the kettle, the tofu on a saucer, the ginger and scallion on the board, the bowl
  const ket = kettle(); root.add(ket);
  const KET = V3(0.62, 0, -0.32);
  const SAUCER = V3(-0.12, 0, -0.34);
  const saucer = K.plate(0.085); saucer.position.copy(SAUCER); root.add(saucer);
  saucer.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); });
  const tofu = tofuCubes(12, cl(L * 0.1, 0.018, 0.03));
  tofu.forEach((c, i) => { const a = (i / 12) * TAU, rr = 0.022 + (i % 3) * 0.012; c.userData.home = V3(SAUCER.x + Math.cos(a) * rr, 0.012 + c.userData.s * 0.46, SAUCER.z + Math.sin(a) * rr * 0.8); c.userData.ph = Math.random() * 6; root.add(c); });
  const ginger = gingerCoins(6);
  ginger.forEach((gc, i) => { gc.userData.home = V3(BOARD.x + 0.12 + (i % 3) * 0.028, bt + 0.0012, BOARD.z + 0.1 + Math.floor(i / 3) * 0.026); gc.userData.ph = Math.random() * 6; root.add(gc); });
  const rings = scallionRings(40);
  rings.forEach((sr) => { sr.userData.home = V3(BOARD.x - 0.16 + Math.random() * 0.05, bt + 0.002, BOARD.z + 0.1 + Math.random() * 0.04); root.add(sr); });
  // the serving vessel holds the whole fish: its inner radius at the rim is over half the fish
  // wide enough for the whole fish and a little broth round it, no wider
  const vr = cl(kitchen === 'niuti' ? L * 0.72 : L * 0.62, 0.11, 0.3);
  const BOWL = V3(0.46, 0, 0.3);
  const bowl = soupVessel(K, kitchen, vr); bowl.position.copy(BOWL); root.add(bowl);
  const bowlTop = bowl.userData.top, bowlFloor = bowl.userData.floor;
  const bowlSoup = K.liquid(bowl.userData.rIn * 0.98, { color: 0xece2cc, opacity: 0.9, rough: 0.05, ripple: 0.16, env: 0.7, depth: 0.03, meniscus: 0.003 });
  bowlSoup.visible = false; bowlSoup.userData.noClip = true; root.add(bowlSoup);
  const sh = shovel(); root.add(sh);
  const SH_REST = V3(-0.1, 0.004, 0.06);
  const pourW = new Stream(root, fm('water'), 0.0055);
  const pourS = new Stream(root, fm('milk'), 0.012);
  const spit = new K.Drips(root, 140, { color: 0xffe0a0, size: 0.003, opacity: 0.9 });
  const D = 21.5;

  /* Where the fish lies in the wok: a wok is a bowl, so a 30 cm fish rests on its curve, not on
     its lowest point. The height is the highest the curve reaches under any part of the fish. */
  const restInWok = (F) => {
    let need = -1e9;
    const half = F.len * 0.5, hw = F.w * 0.5;
    for (let i = -6; i <= 6; i++) for (let j = -2; j <= 2; j++) {
      const x = (i / 6) * half, z = (j / 2) * hw;
      /* the body's real underside in the pivot frame (it tapers to the head and the tail, so
         the ends reach down into the curve), on either face: it is turned over in the wok */
      const u1 = F.top ? F.top(x, z, true) : null, t2 = F.top ? F.top(x, -z) : null;
      const taper = -h0 / 2 * Math.sqrt(Math.max(0, 1 - (x / half) * (x / half)));
      const under = Math.min(u1 != null ? u1 : taper, t2 != null ? -t2 : taper);
      need = Math.max(need, wok.userData.bottom(Math.hypot(x, z)) - under);
    }
    return need + 0.001;
  };
  /* Tipped out, the fish is a stiff body on a curved iron: for where it is along the wok it
     takes the tilt that lets it sit lowest, resting on the wall at one end and the floor or the
     lip at the other, never sunk into either (all in the wok's own frame) */
  const chordInWok = (F, c) => {
    const half = F.len * 0.5, hw = F.w * 0.4, rimR = 0.2 * wok.userData.k, h2 = F.h * 0.5;
    let best = null;
    for (let th = -0.35; th <= 0.3501; th += 0.025) {
      const cs = Math.cos(th), sn = Math.sin(th);
      let need = -1e9;
      for (let i = -8; i <= 8; i++) {
        const sx = (i / 8) * half, hs = h2 * (1 - 0.45 * (i / 8) * (i / 8));
        for (let j = -1; j <= 1; j++) {
          const x = c + sx * cs + hs * sn, r = Math.hypot(x, j * hw);
          // past the lip there is nothing under it; on the lip itself it rides the rolled edge
          const floor = r <= rimR ? wok.userData.bottom(r) : r <= rimR + 0.012 ? wok.userData.rimY + 0.003 : -1e9;
          need = Math.max(need, floor - sx * sn + hs * cs);
        }
      }
      if (!best || need < best.y - 1e-5) best = { y: need + 0.002, th };
    }
    return best;
  };
  let wokRestY = 0;
  const fishInWok = () => wok.localToWorld(V3(0, wokRestY, 0));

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
      { t: 17.4, at: [BOWL.x, 0.08, BOWL.z], az: 4, el: 30, d: 0.78, fov: 32 },
      { t: 19.6, at: [BOWL.x, 0.06, BOWL.z], az: -10, el: 30, d: 0.48, fov: 30 },
      { t: 28.0, at: [BOWL.x, 0.06, BOWL.z], az: 10, el: 26, d: 0.44, fov: 30 }
    ],
    focus(t) { return t < 2.2 ? V3(BOARD.x + 0.1, bt, BOARD.z) : t < 14.6 ? V3(W.x, 0.1, W.z) : V3(BOWL.x, bowlTop * 0.7, BOWL.z); },
    init(F) {
      F.pivot.position.set(BOARD.x - 0.02, bt + F.h / 2, BOARD.z - 0.02);
      wokRestY = restInWok(F);
      wok.position.copy(wokRest); ket.position.copy(KET); sh.position.copy(SH_REST);
      tofu.forEach((c) => c.position.copy(c.userData.home));
      ginger.forEach((g) => g.position.copy(g.userData.home));
      rings.forEach((r) => r.position.copy(r.userData.home));
    },
    anim(t, dt, X) {
      const F = X.F, h = F.h;
      // ---- the wok: on the ring, then lifted and tipped into the bowl
      const lift = K.kf(t, [[0, 0], [15.0, 0], [15.8, 1], [17.0, 1], [17.6, 0]]);
      const tipK = K.kf(t, [[0, 0], [15.6, 0], [16.4, 1], [16.9, 1], [17.4, 0]]);
      // high enough that its lip stays over the fish once the fish is down in the bowl, and back
      // from the bowl's middle by the length the fish slides off the iron
      const over = V3(BOWL.x - wr * 0.9 - 0.13, Math.max(bowlTop + 0.06 + wr * 0.1, bowlFloor + h + 0.11), BOWL.z - 0.02);
      wok.position.lerpVectors(wokRest, over, lift);
      wok.position.y += bumpf(lift) * 0.04 * (lift < 1 ? 1 : 0);
      // tipped about its own z: the far lip comes down over the bowl
      wok.rotation.set(0, 0, -tipK * 0.72);
      wok.updateMatrixWorld(true);
      // ---- liquid level and colour: oil film, then the water, then white
      const water = K.kf(t, [[0, 0], [9.4, 0], [11.0, 1]]);
      const white = K.kf(t, [[0, 0], [11.0, 0], [14.0, 1]]);
      const drain = K.kf(t, [[0, 0], [16.0, 0], [16.9, 1]]);
      // a film of oil, then the water up to half the fish's depth
      const lvlY = wok.userData.bottom(0) + mix(0.002, h * 0.55, water) * (1 - drain * 0.9) + 0.0015;
      const lvlR = Math.max(0.01, wok.userData.radiusAt(lvlY) * 0.99);
      soup.position.set(0, lvlY, 0);
      soup.scale.setScalar(Math.max(0.001, lvlR / (wr * 0.6)));
      soup.visible = drain < 0.98;
      const sc = soup.material.color;
      sc.setHex(0xd8a848).lerp(new THREE.Color(0xdcd2b8), water * 0.7).lerp(new THREE.Color(0xeee4cc), white);
      soup.material.opacity = mix(0.25, 0.55, water) + white * 0.37;
      soup.userData.flow(dt, t > 9.4 ? 2.2 + white : 0.8);
      boil.group.position.y = lvlY + 0.0005;
      boil.r = lvlR * 0.9;
      const boiling = t > 10.4 && t < 15.6;
      boil.active = t < 2 ? 0.05 : t < 9.4 ? 0.25 : boiling ? 1 : 0.15;
      boil.mat.color.setHex(white > 0.3 ? 0xfdfbf6 : 0xffecc0);
      boil.size = mix(0.0025, 0.0042, water);
      boil.hole = { x: 0, z: 0, rx: L * 0.42, rz: F.w * 0.5 };
      fatBeads.visible = t > 11.5 && drain < 0.5;
      fatBeads.children.forEach((b) => { const [x, z, ph] = b.userData.o; b.position.set(x * lvlR + Math.sin(t * 0.5 + ph) * 0.004, lvlY + 0.0012, z * lvlR + Math.cos(t * 0.4 + ph) * 0.004); });
      flames.visible = lift < 0.05;
      flames.children.forEach((f, k) => { f.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(t * 13 + k * 1.7)); });
      // ---- ginger coins into the oil
      ginger.forEach((g, i) => {
        const t0 = 1.0 + (i % 3) * 0.1 + (i > 2 ? 0.55 : 0);
        const e = K.smooth(t0, t0 + 0.5, t);
        const a = (i / 6) * TAU + 0.4, rr = wr * (0.32 + 0.1 * (i % 2));
        const yb = wok.userData.bottom(rr) + 0.0014;
        const inWok = wok.localToWorld(V3(Math.cos(a) * rr, Math.max(yb, t > 9.4 ? lvlY - 0.001 + bob(t, g.userData.ph) : yb), Math.sin(a) * rr));
        g.position.lerpVectors(g.userData.home, inWok, e); g.position.y += bumpf(e) * 0.08;
        g.rotation.set(0, i, wok.rotation.z * e);
        g.visible = drain < 0.6;
      });
      // ---- the fish: carried by the tail into the wok, seared, turned, boiled, tipped out
      const toWok = K.kf(t, [[0, 0], [2.6, 0], [3.6, 1]]);
      const flip = K.kf(t, [[0, 0], [7.0, 0], [7.8, 1]]);
      const toBowl = K.kf(t, [[0, 0], [16.1, 0], [16.9, 1]]);
      const boardP = V3(BOARD.x - 0.02, bt + h / 2, BOARD.z - 0.02);
      const bowlP = V3(BOWL.x, bowlFloor + h / 2 + 0.001, BOWL.z);
      if (toBowl <= 0 && toWok >= 1) {
        // in the wok: it rides the wok when that is lifted and tipped
        F.pivot.position.copy(fishInWok());
        // flicked off the blade: up, over in the air (it stands on its edge at the top), and down
        F.pivot.position.y += bumpf(flip) * (0.03 + F.w * 0.5) + (boiling ? Math.sin(t * 19) * 0.0006 : 0);
        // it rolls away from the cook, off the blade, over its far edge
        // turned over first, then tilted with the wok in the world (so it leans the way the wok does)
        F.pivot.rotation.set(-flip * Math.PI, 0, wok.rotation.z, 'ZYX');
      } else {
        /* into the wok: up off the board, across above the rim, then straight down into the
           bowl of the wok, which is wider than the fish only at the top */
        const inW = fishInWok(), yTop = wokRest.y + wok.userData.rimY + h / 2 + 0.03;
        const p = V3().lerpVectors(boardP, inW, ss(0, 0.7, toWok));
        p.y = toWok < 0.7 ? mix(boardP.y, Math.max(yTop, boardP.y + 0.1), ss(0, 0.35, toWok)) : mix(Math.max(yTop, boardP.y + 0.1), inW.y, ss(0.7, 1, toWok));
        let rz = bumpf(toWok) * 0.12;
        if (toBowl > 0) {
          /* tipped out: it slides down the tilted wok over the low lip, lying on the iron the
             whole way, until its tail is at the lip; then it drops into the bowl, levelling */
          // its middle to the lip: half of it is then out over the bowl, and it goes
          const cEnd = 0.2 * wok.userData.k * 0.96;
          const out = (k) => { const c = cEnd * k, ch = chordInWok(F, c); return { p: wok.localToWorld(V3(c, Math.max(ch.y, wokRestY), 0)), rz: wok.rotation.z + (c > 0.001 ? ch.th : 0) }; };
          if (toBowl < 0.7) { const o = out(ss(0, 0.7, toBowl)); p.copy(o.p); rz = o.rz; }
          else {
            // it levels as it falls, faster than it falls, and its low end stays above the bowl's floor
            /* it keeps sliding the way the iron points until its tail is off the lip, and only
               then levels as it falls, so no part of it swings back through the wok */
            const o = out(1), k = ss(0.7, 1, toBowl);
            const along = V3(Math.cos(wok.rotation.z), Math.sin(wok.rotation.z), 0).multiplyScalar(F.len * 0.55 * ss(0, 0.45, k));
            p.copy(o.p).add(along).lerp(bowlP, ss(0.4, 1, k)); rz = o.rz * (1 - ss(0.4, 0.85, k));
            p.y = Math.max(p.y, bowlP.y + Math.abs(Math.sin(rz)) * F.len * 0.5);
          }
        }
        F.pivot.position.copy(p);
        F.pivot.rotation.set(toWok >= 1 ? Math.PI : 0, 0, rz, 'ZYX');
      }
      // ---- the colour: seared gold, a touch paler after the boil
      const sear = K.kf(t, [[0, 0], [3.8, 0], [7.0, 0.7], [7.8, 0.7], [9.4, 1]]);
      const pale = K.kf(t, [[0, 0], [11, 0], [15, 0.4]]);
      K.cookFish(F, Math.max(0, sear * 0.8 - pale * 0.2), 0xd09a48, 0.5 + pale * 0.3, sear * 0.22 * (1 - pale * 0.6));
      F.CU.steam.value = pale * 0.5;
      // the saucer: lifted by its rim to the wok's edge and tipped, the tofu slides in
      const sw2 = K.kf(t, [[0, 0], [12.4, 0], [12.7, 1], [14.0, 1], [14.3, 0]]);
      const sMove = K.kf(t, [[0, 0], [12.7, 0], [13.2, 1], [13.9, 1], [14.3, 0]]);
      saucer.position.lerpVectors(SAUCER, V3(W.x - wr * 0.95, wokRest.y + wok.userData.rimY + 0.03, W.z + 0.02), sMove);
      saucer.position.y += bumpf(sMove) * 0.03;
      saucer.rotation.set(0, 0, -K.kf(t, [[0, 0], [13.2, 0], [13.45, 0.45], [13.9, 0.45], [14.1, 0]]));
      saucer.updateMatrixWorld(true);
      // ---- tofu slid off the saucer into the boil
      const tofuIn = K.kf(t, [[0, 0], [13.35, 0], [13.9, 1]]);
      tofu.forEach((c, i) => {
        const a = (i / 12) * TAU + 0.3, rr = wr * (0.25 + 0.3 * ((i * 7) % 5) / 5);
        // silken tofu floats low: a third of it above the broth
        // never lower than the curve of the iron under its outer corners
        const ty = Math.max(lvlY + c.userData.s * 0.12, wok.userData.bottom(rr + c.userData.s * 0.75) + c.userData.s * 0.5 + 0.001);
        const inW = wok.localToWorld(V3(Math.cos(a) * rr, ty + bob(t, c.userData.ph, 0.0006), Math.sin(a) * rr * 0.9));
        const e = cl((tofuIn - (i % 4) * 0.08) / 0.7);
        // on the saucer they ride it until they slide off its tipped edge
        const onSaucer = saucer.localToWorld(c.userData.home.clone().sub(SAUCER));
        c.position.lerpVectors(onSaucer, inW, e); c.position.y += bumpf(e) * 0.02;
        if (toBowl > 0.2) {
          const k2 = rr / (wr * 0.55);
          const bp = V3(BOWL.x + Math.cos(a) * vr * 0.5 * k2, 0, BOWL.z + Math.sin(a) * vr * 0.45 * k2);
          bp.y = bowlFloor + h * 0.62 + c.userData.s * 0.12 + bob(t, c.userData.ph, 0.0006);
          // in the bowl it floats beside the fish, not in it: pushed out across the fish's width
          const sd = Math.sign(bp.z - BOWL.z) || 1, edge = BOWL.z + sd * (F.w * 0.5 + c.userData.s * 0.8 + 0.004);
          if (Math.abs(bp.x - BOWL.x) < L * 0.5 && sd * (bp.z - edge) < 0) bp.z = edge;
          c.position.lerp(bp, ss(0.2, 1, toBowl));
        }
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
      // ---- the shovel: nudges the fish while it sears, turns it, guides it out
      // (it is not in the tip-out: the wok's own tilt slides the fish out, the shovel would be under it)
      const sw = K.kf(t, [[0, 0], [4.4, 0], [4.8, 1], [5.4, 1], [5.8, 0], [6.6, 0], [7.0, 1], [7.9, 1], [8.3, 0]]);
      {
        // from the cook's side: the blade slides in under the near half of the fish, the handle
        // toward the lens; for the turn it is under the middle and flicks the fish over
        const turning = t > 6.6 && t < 8.0;
        const under = fishInWok().add(V3(0, -h / 2 - 0.0016, F.w * (turning ? 0.22 : 0.3)));
        // the flick is the wrist's: the blade stays down on the iron, the fish leaves it
        if (t > 4.4 && t < 6) under.add(V3(Math.sin(t * 6) * 0.01, 0, 0));
        K.placeTool(sh, under, 0, V3(0, 0, 0.045), 0.06);
        const at = sh.position.clone(), rx = sh.rotation.x;
        sh.position.lerpVectors(SH_REST, at, sw); sh.position.y += bumpf(sw) * 0.06 * (sw < 1 ? 1 : 0);
        sh.rotation.set(rx * sw, 0, 0, 'YXZ');
      }
      // ---- the wok's broth poured into the bowl while it tips; the bowl fills
      const pourAmt = tipK > 0.4 ? ss(0.4, 0.9, tipK) * (1 - K.smooth(16.8, 17.2, t)) : 0;
      const lip = wok.localToWorld(V3(wr * 0.98, wok.userData.rimY, 0));
      pourS.set(lip, V3(0.25, -0.1, 0.05), bowlFloor + 0.01, pourAmt, dt);
      const fill = K.kf(t, [[0, 0], [16.0, 0], [17.1, 1]]);
      bowlSoup.visible = fill > 0.02;
      // the broth comes two thirds up the fish: its back stays out, glistening
      const bLvl = mix(bowlFloor + 0.004, bowlFloor + h * 0.62, fill);
      bowlSoup.position.set(BOWL.x, bLvl, BOWL.z);
      // the bowl widens toward its rim: the surface grows with the level
      // the vessel widens toward its rim: the surface is as wide as the wall is at that height
      bowlSoup.scale.setScalar(cl(mix(0.72, 1, bLvl / Math.max(1e-4, bowlTop)), 0.5, 1));
      bowlSoup.userData.flow(dt, 0.6);
      // ---- scallion rings, last, from the fingers onto the soup
      const sTop = bLvl + 0.0015;
      rings.forEach((r, i) => {
        const t0 = 18.0 + (i % 10) * 0.035;
        const e = K.smooth(t0, t0 + 0.45, t);
        const a = i * 2.39, rr = Math.sqrt((i + 0.5) / rings.length) * vr * 0.6;
        const onSoup = V3(BOWL.x + Math.cos(a) * rr, sTop + bob(t, i, 0.0006), BOWL.z + Math.sin(a) * rr);
        // nothing floats inside the fish: a ring that would land on it rests on its flank
        if (F.topWorld && toBowl >= 1) { const y = F.topWorld(onSoup.x, onSoup.z); if (y != null) onSoup.y = Math.max(onSoup.y, y + 0.0015); }
        r.position.lerpVectors(r.userData.home, onSoup, e); r.position.y += (1 - e) * 0.04 * ss(0, 0.3, e);
      });
      // ---- steam: sizzle while it sears, a roar in the boil, a column off the bowl
      if (t > 3.6 && t < 9.4 && Math.random() < dt * 10) X.steam.emit(F.pivot.position.x + (Math.random() - 0.5) * L * 0.6, F.pivot.position.y + 0.01, F.pivot.position.z + (Math.random() - 0.5) * F.w, { size: 0.03, life: 1.8, drift: 0.04, alpha: 0.16, rise: 1.2, tint: 0xd8d2c8 });
      if (t > 9.6 && t < 15.6 && Math.random() < dt * (24 + 20 * white)) X.steam.emit(W.x + (Math.random() - 0.5) * wr * 1.1, wokRest.y + lvlY + 0.02, W.z + (Math.random() - 0.5) * wr, { size: 0.06, life: 2.8, drift: 0.04, alpha: 0.36, rise: 1.3 });
      if (t > 16.4 && Math.random() < dt * 9) X.steam.emit(BOWL.x + (Math.random() - 0.5) * vr, bLvl + 0.03, BOWL.z + (Math.random() - 0.5) * vr * 0.8, { size: 0.05, life: 3.2, drift: 0.03, alpha: 0.26, rise: 1.0 });
      if (t > 1.2 && t < 9.2 && Math.random() < dt * 10) spit.spawn(W.x + (Math.random() - 0.5) * L * 0.6, wokRest.y + 0.02, W.z + (Math.random() - 0.5) * 0.06, 0.01, { burst: 0.5, floor: 0.0 });
      /* ---------------- the cook's hands ---------------- */
      // the ginger, two pinches from the board
      for (let k = 0; k < 2; k++) {
        const t0 = 1.0 + k * 0.55;
        const w = K.kf(t, [[t0 - 0.35, 0], [t0 - 0.05, 1], [t0 + 0.45, 1], [t0 + 0.7, 0]]);
        if (w > 0.01) X.hands.pinch('R', ginger[k * 3].position.clone().add(V3(0, 0.003, 0)), Math.PI - 0.5, w);
      }
      // the fish by the root of its tail
      const tw = K.kf(t, [[0, 0], [2.2, 0], [2.6, 1], [3.6, 1], [3.9, 0]]);
      if (tw > 0.01) {
        const tail = F.pivot.localToWorld(V3(L * 0.36, 0, 0));
        tail.y = F.pivot.position.y + h * 0.35;
        X.hands.pinch('R', tail, Math.PI - 0.2, tw);
      }
      // the off hand steadies the wok by its handle for every move in it
      const wokHold = Math.max(K.kf(t, [[0, 0], [4.2, 0], [4.6, 1], [8.3, 1], [8.7, 0]]), K.kf(t, [[0, 0], [14.6, 0], [15.0, 1], [17.6, 1], [18.0, 0]]));
      X.hands.tool('L', wok, wokHold);
      X.hands.tool('R', sh, sw);
      X.hands.tool('R', ket, kw);
      if (sw2 > 0.01) X.hands.pinch('L', saucer.localToWorld(V3(-0.075, 0.018, 0.02)), Math.PI + 0.9, sw2);
      // the scallion: a pinch over the bowl, rubbed between the fingers
      const sw3 = K.kf(t, [[0, 0], [17.6, 0], [17.9, 1], [18.5, 1], [18.8, 0]]);
      // over the right-hand side of the bowl: the forearm comes in from the right, clear of the soup
      if (sw3 > 0.01) X.hands.pinch('R', V3(BOWL.x + vr * 0.5 + Math.sin(t * 9) * 0.006, bLvl + 0.1, BOWL.z - vr * 0.1), Math.PI - 0.6, sw3);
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
  const h = FI.h, Wd = FI.w;
  const root = room(K, kitchen);
  const BOARD = V3(-0.44, 0, 0.16);
  const board = K.cuttingBoard(L); board.position.copy(BOARD); root.add(board);
  const bt = board.userData.top;
  const FISH = V3(BOARD.x, bt + h / 2, BOARD.z - 0.02);
  const knife = K.chefKnife(); knife.scale.setScalar(1.1); knife.userData.cut = 0.06; root.add(knife);
  const KN_REST = V3(BOARD.x - 0.18, 0.0088, BOARD.z + 0.3);
  // the fillet, then the slices cut from it
  const flL = L * 0.55, flW = Wd * 0.42, flT = h * 0.32;
  const fil = K.makeFillet(flL, flW, flT);
  const filG = new THREE.Group(); fil.mesh.rotation.y = -Math.PI / 2; filG.add(fil.mesh); filG.visible = false; root.add(filG);
  const filPlane = new THREE.Plane(V3(1, 0, 0), 0);
  fil.mesh.material.clippingPlanes = [filPlane]; fil.mesh.material.clipShadows = true;
  const nSl = 16;
  const sL = cl(flW * 1.4, 0.035, 0.08), sW = cl(flT * 2.4, 0.025, 0.05), sTh = 0.004;
  const sliceGeo = fishSlice(sL, sW, sTh), fTex = fleshTex();
  const slices = [];
  for (let i = 0; i < nSl; i++) {
    const m = new THREE.MeshPhysicalMaterial({ map: fTex, color: 0xf0c0b4, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12, transmission: 0.12, thickness: 0.004 });
    const s = new THREE.Mesh(sliceGeo, m); s.castShadow = true; s.receiveShadow = true; s.visible = false; s.name = 'slice';
    root.add(s); slices.push(s);
  }
  // the wok on its ring, the kettle, the shovel, the ladle, the bowl
  const wr = cl(L * 0.5, 0.19, 0.26);
  const W = V3(0.16, 0, -0.12);
  const ring = K.gasRing(0.26); ring.position.set(W.x, 0.004, W.z); root.add(ring);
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
  const br = cl(L * 0.48, 0.13, 0.2);
  const BOWL = V3(0.42, 0, 0.3);
  const bowl = soupVessel(K, 'siji', br); bowl.position.copy(BOWL); root.add(bowl);
  const bTop = bowl.userData.top, bFloor = bowl.userData.floor;
  const bowlBroth = K.liquid(bowl.userData.rIn * 0.98, { color: 0xd2b060, opacity: 0.88, rough: 0.04, ripple: 0.14, env: 0.7, depth: 0.03, meniscus: 0.003 });
  bowlBroth.visible = false; bowlBroth.userData.noClip = true; root.add(bowlBroth);
  // the pickled mustard on a saucer, then in the wok, then in the bowl
  const SAUCER = V3(-0.14, 0, -0.32);
  const saucer = K.plate(0.09); saucer.position.copy(SAUCER); saucer.traverse((o) => { if (o.isMesh) o.material = K.mat('porcelain'); }); root.add(saucer);
  const leafM = new THREE.MeshPhysicalMaterial({ map: mustardTex(), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide, sheen: 0.3, sheenColor: new THREE.Color(0xf0e090), transmission: 0.08, thickness: 0.002 });
  const leaves = [];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(mustardLeaf(i / 26), leafM); m.castShadow = true; m.userData.noClip = true;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.055;
    m.userData.home = V3(SAUCER.x + Math.cos(a) * r, 0.014 + i * 0.0012, SAUCER.z + Math.sin(a) * r * 0.8);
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
      F.pivot.position.copy(FISH); F.CU.carve.value = 0;
      knife.position.copy(KN_REST); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0));
      wok.position.set(W.x, 0.06, W.z); ket.position.copy(KET); sh.position.copy(SH_REST); ld.position.copy(LD_REST);
      leaves.forEach((l) => { l.position.copy(l.userData.home); l.rotation.set(...l.userData.r); });
    },
    anim(t, dt, X) {
      const F = X.F;
      // ---- the fillet off along the spine; the frame goes aside
      F.CU.carve.value = K.kf(t, [[0, 0], [1.8, 0], [3.2, 1]]);
      const aside = K.kf(t, [[0, 0], [3.4, 0], [4.0, 1]]);
      F.pivot.position.copy(FISH).add(V3(0, 0, -0.09 * aside)); F.pivot.rotation.y = 0.12 * aside;
      const FIL = V3(BOARD.x + 0.02, bt + flT * 0.12, BOARD.z + 0.09);
      filG.visible = t > 3.1;
      const lift = K.kf(t, [[0, 0], [3.1, 0], [3.8, 1]]);
      const fp = V3().lerpVectors(FISH.clone().add(V3(0, h * 0.2, 0)), FIL, lift); fp.y += bumpf(lift) * 0.04;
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
      slices.forEach((s, i) => {
        const t0 = sliceT(i);
        s.visible = t > t0;
        const pileP = V3(BOARD.x + 0.16 + (i % 2) * 0.015, bt + 0.002 + i * 0.0045 * 0.5, BOARD.z + 0.12 - i * 0.004);
        const cutP = V3(cutX(i) + flL / nSl / 2, bt + flT * 0.6, FIL.z);
        const off = K.smooth(t0, t0 + 0.2, t);
        const p = V3().lerpVectors(cutP, pileP, off); p.y += bumpf(off) * 0.02;
        // into the wok one by one, spread on the broth; they float and go white
        const tIn = 12.0 + i * 0.09;
        const into = K.smooth(tIn, tIn + 0.35, t);
        const a = i * 2.4, rr = wR * (0.3 + 0.55 * ((i * 5) % 7) / 7);
        const inW = wok.localToWorld(V3(Math.cos(a) * rr, wl + 0.001 + Math.sin(t * 2 + i) * 0.0008, Math.sin(a) * rr));
        p.lerp(inW, into); p.y += bumpf(into) * 0.06;
        // and with the broth into the bowl
        const bp = V3(BOWL.x + Math.cos(a) * br * 0.6 * (rr / wR), bLvl + 0.0015 + Math.sin(t * 2 + i) * 0.0006, BOWL.z + Math.sin(a) * br * 0.55 * (rr / wR));
        p.lerp(bp, ss(0.2, 1, toBowl)); p.y += bumpf(toBowl) * 0.04;
        s.position.copy(p);
        s.rotation.set(into > 0 ? Math.sin(t + i) * 0.1 : 0, a + 0.5 * off, into > 0 ? 0.15 : 0.05);
        const cook = K.smooth(tIn + 0.2, tIn + 1.4, t);
        s.material.color.setHex(0xf0c0b4).lerp(new THREE.Color(0xfbf6ee), cook);
        s.material.transmission = 0.12 * (1 - cook); s.material.roughness = mix(0.3, 0.45, cook);
        // cooked, a slice curls a little at its edges
        // no two slices alike; cooked, they curl a little at their edges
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
        // tossed by the shovel while it fries: lifted and turned
        const stir = t > 8.2 && t < 10.0 ? Math.max(0, Math.sin((t - 8.2) * 7 + i)) : 0;
        // spread over the bottom of the wok, on its curve; afloat once there is broth
        const a = i * 2.39, rr = wr * 0.5 * Math.sqrt((i + 0.5) / leaves.length) * (water > 0 ? Math.min(1, wR / (wr * 0.5)) : 1);
        const inW = wok.localToWorld(V3(Math.cos(a) * rr, Math.max(lyY(rr) + 0.002, wl - 0.002) + stir * 0.02, Math.sin(a) * rr));
        // they ride the saucer as it tips, then slide off into the wok
        const p = V3().lerpVectors(saucer.localToWorld(l.userData.home.clone().sub(SAUCER)), inW, into); p.y += bumpf(into) * 0.03;
        const bp = V3(BOWL.x + Math.cos(a) * br * 0.65 * (rr / wR), bLvl - 0.004 + (i % 3) * 0.002, BOWL.z + Math.sin(a) * br * 0.6 * (rr / wR));
        p.lerp(bp, ss(0.1, 0.9, toBowl));
        l.position.copy(p);
        l.rotation.set(l.userData.r[0] * 0.2 + stir, l.userData.r[0], l.userData.r[2] * 0.3);
      });
      const sMove = K.kf(t, [[0, 0], [7.0, 0], [7.5, 1], [8.0, 1], [8.4, 0]]);
      saucer.position.lerpVectors(SAUCER, V3(W.x - wr * 0.95, 0.06 + wok.userData.rimY + 0.03, W.z + 0.02), sMove); saucer.position.y += bumpf(sMove) * 0.03;
      saucer.rotation.set(0, 0, -K.kf(t, [[0, 0], [7.5, 0], [7.7, 0.5], [8.0, 0.5], [8.2, 0]]));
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
      const tip = K.kf(t, [[0, 0], [14.9, 0], [15.4, 1], [15.9, 1], [16.3, 0]]);
      wok.position.lerpVectors(V3(W.x, 0.06, W.z), V3(BOWL.x - wr * 0.85, bTop + 0.06, BOWL.z - 0.02), wl2);
      wok.position.y += bumpf(wl2) * 0.04 * (wl2 < 1 ? 1 : 0);
      wok.rotation.set(0, 0, -tip * 0.9); wok.updateMatrixWorld(true);
      pourB.set(wok.localToWorld(V3(wr * 0.98, wok.userData.rimY, 0)), V3(0.25, -0.1, 0.05), bFloor + 0.01, tip > 0.4 ? ss(0.4, 0.9, tip) * (1 - drain * 0.5) : 0, dt);
      bowlBroth.visible = t > 15.1;
      bowlBroth.position.set(BOWL.x, bLvl, BOWL.z);
      bowlBroth.scale.setScalar(cl(0.55 + 0.45 * (bLvl / bTop), 0.4, 1));
      bowlBroth.userData.flow(dt, 0.8);
      // ---- the top: dried chilli, Sichuan pepper, garlic, scallion, in a heap in the middle
      if (!st.top && t > 16.2) {
        st.top = [];
        const at = (spread, t0) => () => { const a = Math.random() * TAU, r = Math.pow(Math.random(), 0.8) * br * spread; const x = BOWL.x + Math.cos(a) * r, z = BOWL.z + Math.sin(a) * r; return { p: V3(x, bLvl + 0.002 + (1 - r / (br * spread)) * 0.012, z), t0: t0 + Math.random() * 0.5 }; };
        st.top.push(scatter(root, 'seg', 'dryChilli', 40, at(0.45, 16.4), { fall: 0.12 }));
        st.top.push(scatter(root, 'pepper', 'pepper', 60, at(0.4, 16.5), { fall: 0.12 }));
        st.top.push(scatter(root, 'mince', 'garlic', 50, at(0.3, 16.7), { fall: 0.12 }));
        st.top.push(scatter(root, 'ring', 'scallion', 40, at(0.5, 16.9), { fall: 0.1 }));
      }
      if (st.top) for (const g of st.top) g.userData.update(t);
      // ---- the hot oil: a ladle of it over the top, everything spits and the chilli darkens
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
        kp = V3(FISH.x + mix(-0.3, 0.25, u) * L, FISH.y + h * 0.08, FISH.z).sub(V3(0.1, 0, 0).multiplyScalar(1.1).applyQuaternion(kq));
      } else {
        const i = cl(Math.floor((t - 4.1) / 0.18), 0, nSl - 1), f = cl((t - 4.1 - i * 0.18) / 0.18);
        // the blade across the fillet, tilted well over: a slice is cut on the bias, the edge
        // drawn down through the flesh to the board
        kq = K.qOf(0, -Math.PI / 2, -0.95);
        const down = Math.sin(Math.PI * cl(f * 1.1));
        kp = V3(cutX(i) + 0.012 * (1 - down), mix(bt + flT + 0.012, bt + 0.004, down), FIL.z + 0.1 * 1.1).sub(V3(0, 0, 0));
        kp = V3(cutX(i), mix(bt + flT + 0.014, bt + 0.0035, down), FIL.z).sub(V3(0.1, 0, 0).multiplyScalar(1.1).applyQuaternion(kq));
      }
      if (kw2 > 0.001 && kp) { knife.position.lerpVectors(KN_REST, kp, kw2); knife.position.y += bumpf(kw2) * 0.05 * (kw2 < 1 ? 1 : 0); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0)).slerp(kq, kw2); }
      else { knife.position.copy(KN_REST); knife.quaternion.copy(K.qOf(-Math.PI / 2, 0.3, 0)); }
      X.hands.tool('R', knife, kw2);
      if (t < 3.4) X.hands.onFish('L', F, 0.18, 0.1, Math.PI - 0.2, K.kf(t, [[1.4, 0], [1.8, 1], [3.0, 1], [3.4, 0]]), bt);
      // the off hand flat on the fillet behind the cut
      const fw = K.kf(t, [[0, 0], [3.9, 0], [4.2, 1], [6.8, 1], [7.1, 0]]);
      if (fw > 0.01) { const ci = cl(Math.floor((t - 4.1) / 0.18), 0, nSl - 1); const x = Math.min(FIL.x + flL * 0.2, cutX(ci) - 0.05); X.hands.flat('L', (xx, zz) => (Math.abs(zz - FIL.z) < flW && xx < cutX(ci) + 0.002 ? bt + flT * 0.9 : bt), x, FIL.z, Math.PI - 0.3, fw); }
      // the saucer tipped by its rim
      const sw0 = K.kf(t, [[0, 0], [6.8, 0], [7.0, 1], [8.1, 1], [8.4, 0]]);
      if (sw0 > 0.01) X.hands.pinch('L', saucer.localToWorld(V3(-0.08, 0.018, 0.02)), Math.PI + 0.9, sw0);
      X.hands.tool('R', sh, sw);
      X.hands.tool('R', ket, kw);
      // the slices pushed into the wok off the board with the fingers, a few at a time
      const pw = K.kf(t, [[0, 0], [11.7, 0], [12.0, 1], [13.4, 1], [13.7, 0]]);
      if (pw > 0.01) { const s = slices[cl(Math.floor((t - 12.0) / 0.09), 0, nSl - 1)]; X.hands.pinch('L', s.position.clone().add(V3(0, 0.004, 0)), Math.PI - 0.4, pw); }
      X.hands.tool('L', wok, wl2);
      X.hands.tool('R', ld, lw);
    }
  };
  return st;
};
