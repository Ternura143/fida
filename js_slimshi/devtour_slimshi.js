/* Developer Showcase & 16-Station Interactive Feature Tour (devtour_slimshi.js).
   Only active in developer mode; styled with slim-web-design tour card aesthetics:
   bouncy .tour-dots, soft pastel pill buttons, cubic-bezier(.34, 1.56, .64, 1) jelly motion,
   and borderless airy shadows. */

import * as THREE from 'three';
import { bus, clamp } from './core_slimshi.js';
import { SPECIES, RANKS } from './content_slimshi.js';
import { profile, save, makeFish, makeFishLen, unlockDex } from './profile_slimshi.js';
import { sfx, initAudio } from './audio_slimshi.js';

const STORE_KEY = 'fida_devtour_v1_slimshi';

const tourCss = `
#devtour-root {
  --paper: rgba(255, 255, 255, .96);
  --paper-2: #f3f8fd;
  --ink: #1d3a50;
  --ink-2: #3d6487;
  --ink-3: #6b92b8;
  --line: #d4e2ef;
  --accent: #28649e;
  --accent-soft: #e3f0fb;
  --accent-fill: #7fb8e8;
  --mint: #1b6e50;
  --mint-soft: #dff5eb;
  --mint-fill: #78cfa4;
  --amber: #94531c;
  --amber-soft: #fdf0e2;
  --ease: cubic-bezier(.22, .8, .24, 1);
  --spring: cubic-bezier(.34, 1.56, .64, 1);
  position: fixed;
  inset: 0;
  z-index: 145;
  pointer-events: none;
  font: 13px/1.55 system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}
#devtour-root.off { display: none !important; }

/* Mini Q-bouncy capsule in bottom-left upper safe zone */
.dt-pill {
  position: fixed;
  left: 14px;
  bottom: 84px;
  z-index: 145;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px 0 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(252, 254, 255, .94);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: var(--ink);
  font: 650 12.5px/1 inherit;
  letter-spacing: .01em;
  cursor: pointer;
  user-select: none;
  touch-action: none;
  box-shadow: 0 14px 34px -10px rgba(29, 58, 80, .30), 0 4px 12px -4px rgba(29, 58, 80, .12);
  transition: transform .24s var(--spring), background .2s, box-shadow .22s, opacity .22s var(--ease);
}
.dt-pill:hover {
  background: #ffffff;
  transform: translateY(-2px) scale(1.025);
  box-shadow: 0 18px 40px -10px rgba(29, 58, 80, .36), 0 6px 14px -4px rgba(29, 58, 80, .15);
}
.dt-pill:active { transform: scale(.95); }
.dt-pill.hidden { opacity: 0; pointer-events: none; transform: scale(.88) translateY(6px); }
.dt-pill .dt-pill-ico {
  display: inline-flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; border-radius: 50%;
  background: var(--accent-soft); font-size: 13px;
}
.dt-pill .dt-pill-cnt {
  padding: 2px 7px; border-radius: 999px;
  background: var(--mint-soft); color: var(--mint);
  font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums;
}
.dt-pill .dt-pill-key {
  padding: 2px 6px; border-radius: 6px;
  background: var(--paper-2); color: var(--ink-3);
  font: 600 10.5px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
}

/* Expanded slim-web-design Tour Card */
.tour-card.dt-card {
  position: fixed;
  left: 14px;
  bottom: 84px;
  z-index: 146;
  pointer-events: auto;
  width: 376px;
  max-width: calc(100vw - 24px);
  padding: 15px 17px 14px;
  border: 0;
  border-radius: 20px;
  background: var(--paper);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  color: var(--ink);
  box-shadow: 0 26px 64px -20px rgba(29, 58, 80, .36), 0 8px 22px -10px rgba(29, 58, 80, .14);
  opacity: 0;
  transform: translateY(10px) scale(.96);
  transition: opacity .26s var(--ease), transform .32s var(--spring);
  will-change: transform, opacity;
}
.tour-card.dt-card.in {
  opacity: 1;
  transform: translateY(0) scale(1);
}
.tour-card.dt-card.hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateY(10px) scale(.95);
}
.dt-card-body {
  transition: opacity .16s var(--ease), transform .26s var(--spring);
}
.tour-card.dt-card.swap .dt-card-body {
  opacity: 0;
  transform: translateY(6px);
}

/* Top bar (draggable handle) */
.dt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 9px;
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.dt-head:active { cursor: grabbing; }
.dt-head-left {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
}
.dt-step-pill {
  display: inline-flex; align-items: center; gap: 4px;
  height: 23px; padding: 0 9px; border-radius: 999px;
  background: var(--accent-soft); color: var(--accent);
  font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums;
}
.dt-done-tag {
  display: inline-flex; align-items: center; gap: 3px;
  height: 21px; padding: 0 8px; border-radius: 999px;
  background: var(--mint-soft); color: var(--mint);
  font-size: 11px; font-weight: 650;
}
.dt-head-right {
  display: flex; align-items: center; gap: 5px;
}
.dt-idx-btn {
  height: 25px; padding: 0 9px; border: 0; border-radius: 999px;
  background: var(--paper-2); color: var(--ink-2);
  font: 600 11.5px/1 inherit; cursor: pointer;
  transition: transform .18s var(--spring), background .18s;
}
.dt-idx-btn:hover { background: var(--accent-soft); color: var(--accent); transform: scale(1.03); }
.dt-idx-btn:active { transform: scale(.94); }
.dt-idx-btn.on { background: var(--accent-soft); color: var(--accent); }
.tour-x.dt-min {
  position: static;
  width: 26px; height: 26px; border: 0; border-radius: 999px;
  background: var(--paper-2); color: var(--ink-3);
  font: 700 14px/1 inherit; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  transition: transform .18s var(--spring), background .18s, color .18s;
}
.tour-x.dt-min:hover { background: #e6eff8; color: var(--ink); transform: scale(1.06); }
.tour-x.dt-min:active { transform: scale(.92); }

/* Collapsible 16-station directory drawer */
.dt-drawer {
  max-height: 0;
  overflow: hidden;
  opacity: 0;
  margin-bottom: 0;
  border-radius: 14px;
  background: var(--paper-2);
  transition: max-height .32s var(--ease), opacity .22s var(--ease), margin-bottom .24s var(--ease), padding .24s var(--ease);
  padding: 0 8px;
}
.dt-drawer.open {
  max-height: 252px;
  opacity: 1;
  margin-bottom: 11px;
  padding: 8px;
  overflow-y: auto;
}
.dt-drawer-top {
  display: flex; align-items: center; justify-content: space-between;
  padding: 2px 6px 6px; font-size: 11px; color: var(--ink-3);
}
.dt-reset-link {
  border: 0; background: transparent; color: var(--ink-3);
  font: 600 11px/1 inherit; cursor: pointer; padding: 2px 5px; border-radius: 6px;
}
.dt-reset-link:hover { background: rgba(40, 100, 158, .08); color: var(--accent); }
.dt-drawer-list {
  display: flex; flex-direction: column; gap: 3px;
}
.dt-dir-item {
  display: flex; align-items: center; gap: 7px;
  width: 100%; text-align: left;
  padding: 5px 8px; border: 0; border-radius: 10px;
  background: transparent; color: var(--ink);
  font: 550 12px/1.35 inherit; cursor: pointer;
  transition: background .16s, transform .16s var(--spring);
}
.dt-dir-item:hover { background: rgba(255, 255, 255, .86); transform: translateX(2px); }
.dt-dir-item.cur { background: #ffffff; color: var(--accent); font-weight: 700; box-shadow: 0 3px 10px -4px rgba(29, 58, 80, .14); }
.dt-dir-num {
  flex: 0 0 auto; width: 22px; height: 18px; border-radius: 6px;
  background: rgba(140, 189, 232, .20); color: var(--ink-2);
  font: 700 10.5px/18px ui-monospace, SFMono-Regular, Menlo, monospace;
  text-align: center;
}
.dt-dir-item.cur .dt-dir-num { background: var(--accent-soft); color: var(--accent); }
.dt-dir-ttl { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dt-dir-chk {
  flex: 0 0 auto; width: 18px; height: 18px; border-radius: 999px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 700;
  color: transparent; background: rgba(212, 226, 239, .45);
}
.dt-dir-chk.on { background: var(--mint-soft); color: var(--mint); }

/* Typography & highlight box */
.tour-card.dt-card h4 {
  margin: 0 0 5px;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.38;
  color: var(--ink);
}
.tour-card.dt-card p.dt-desc {
  margin: 0 0 9px;
  font-size: 12.5px;
  line-height: 1.58;
  color: var(--ink-2);
}
.dt-tip {
  margin: 0 0 11px;
  padding: 7px 10px;
  border-radius: 12px;
  background: var(--paper-2);
  color: var(--ink-2);
  font-size: 11.5px;
  line-height: 1.5;
}
.dt-tip b { color: var(--accent); font-weight: 650; }

/* Soft pastel capsule buttons */
.dt-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.tour-btn.dt-act {
  height: auto;
  min-height: 30px;
  padding: 5px 12px;
  border: 0;
  border-radius: 999px;
  font: 650 12px/1.3 inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: transform .2s var(--spring), background .18s, box-shadow .18s;
}
.tour-btn.dt-act:hover { transform: translateY(-1px) scale(1.02); }
.tour-btn.dt-act:active { transform: scale(.94); }
.tour-btn.dt-act.sky { background: var(--accent-soft); color: var(--accent); }
.tour-btn.dt-act.sky:hover { background: #d4e9fa; }
.tour-btn.dt-act.mint { background: var(--mint-soft); color: var(--mint); }
.tour-btn.dt-act.mint:hover { background: #cef0e0; }
.tour-btn.dt-act.amber { background: var(--amber-soft); color: var(--amber); }
.tour-btn.dt-act.amber:hover { background: #fbe4cc; }
.tour-btn.dt-act.soft { background: var(--paper-2); color: var(--ink-2); font-weight: 600; }
.tour-btn.dt-act.soft:hover { background: #e7f0f9; color: var(--ink); }

/* Embedded segmented switch (Station 11 hands, Station 8 sea decks/zones) */
.dt-seg-wrap {
  width: 100%;
  margin-bottom: 4px;
}
.dt-seg-lbl {
  font-size: 11px;
  font-weight: 650;
  color: var(--ink-3);
  margin-bottom: 4px;
}
.dt-seg {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  background: var(--paper-2);
}
.dt-seg button {
  flex: 1 1 0;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ink-2);
  font: 600 11.5px/1 inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: transform .2s var(--spring), background .18s, color .18s, box-shadow .18s;
}
.dt-seg button:hover { color: var(--ink); }
.dt-seg button:active { transform: scale(.95); }
.dt-seg button.on {
  background: #ffffff;
  color: var(--accent);
  font-weight: 700;
  box-shadow: 0 3px 10px -3px rgba(29, 58, 80, .18);
}

/* Footer: Q-bouncy .tour-dots + Prev/Next */
.dt-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(212, 226, 239, .55);
}
.dt-dots {
  display: flex;
  align-items: center;
  gap: 3.5px;
  flex-wrap: wrap;
}
.dt-dots i {
  display: inline-block;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--line);
  cursor: pointer;
  transition: background .28s, width .36s var(--spring), transform .2s var(--spring);
}
.dt-dots i:hover { transform: scale(1.3); background: #a8cbe9; }
.dt-dots i.done { background: var(--mint-fill); }
.dt-dots i.on {
  width: 14px;
  background: var(--accent-fill);
}
.dt-nav {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
}
.tour-btn.dt-nav-btn {
  height: 28px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  font: 650 12px/1 inherit;
  cursor: pointer;
  transition: transform .2s var(--spring), background .18s;
}
.tour-btn.dt-nav-btn:hover { transform: translateY(-1px) scale(1.03); }
.tour-btn.dt-nav-btn:active { transform: scale(.93); }
.tour-btn.dt-nav-btn.ghost { background: var(--paper-2); color: var(--ink); }
.tour-btn.dt-nav-btn.ghost:hover { background: #e5eff9; }
.tour-btn.dt-nav-btn.primary { background: var(--accent-soft); color: var(--accent); }
.tour-btn.dt-nav-btn.primary:hover { background: #d2e8fb; }

@media (prefers-reduced-motion: reduce) {
  .dt-pill, .tour-card.dt-card, .dt-card-body, .dt-dots i, .tour-btn {
    transition: none !important;
  }
}
`;

export function createDevTour(game, ui, engine) {
  const styleEl = document.createElement('style');
  styleEl.textContent = tourCss;
  document.head.append(styleEl);

  const loadState = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return {
        idx: clamp(Number(raw.idx) || 0, 0, 15),
        done: raw.done && typeof raw.done === 'object' ? raw.done : {},
        open: !!raw.open,
        pos: raw.pos && Number.isFinite(raw.pos.x) && Number.isFinite(raw.pos.y) ? raw.pos : null
      };
    } catch (_) {
      return { idx: 0, done: {}, open: false, pos: null };
    }
  };
  const st = loadState();
  const persist = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (_) {}
  };

  let active = true;
  let drawerOpen = false;
  let runSeq = 0;

  const zh = () => profile.settings.lang !== 'en';
  const tr = (a, b) => (zh() ? a : b);

  /* ---------- Safe state cleanup & swim navigation helpers ---------- */

  function ensureDevUnlocks() {
    let dirty = false;
    if (!profile.pass) { profile.pass = true; dirty = true; }
    if (!profile.spots) profile.spots = {};
    if (!profile.spots.surge) { profile.spots.surge = true; dirty = true; }
    if ((profile.rank || 0) < 3 && RANKS[3]) {
      profile.rank = 3;
      profile.xp = Math.max(profile.xp || 0, RANKS[3].xp);
      if (profile.stats) profile.stats.rank = Math.max(profile.stats.rank || 0, 3);
      dirty = true;
    }
    if ((profile.coins || 0) < 50000) { profile.coins = (profile.coins || 0) + 100000; dirty = true; }
    if (dirty) { save(); ui.renderAll && ui.renderAll(); }
  }

  function cleanOverlays({ keepModals = false } = {}) {
    initAudio();
    if (ui.photo && ui.photo.on && ui.photo.toggle) ui.photo.toggle(false);
    if (!keepModals && ui.closeModals) ui.closeModals();
    if (game.state === 'cook' && game.closeCook) {
      const cookEl = document.getElementById('cook');
      if (cookEl) cookEl.className = 'hidden';
      const hudEl = document.getElementById('hud');
      if (hudEl) hudEl.classList.remove('cooking');
      game.closeCook();
    }
    if (game.state === 'reveal' && game.closeReveal) {
      const cardEl = document.getElementById('catch');
      if (cardEl) cardEl.classList.remove('on');
      game.closeReveal();
    }
    if (game.view === 'aquarium') {
      if (game.social && game.social.tankData && game.social.tankData() && game.social.closeTank) {
        game.social.closeTank();
      } else {
        const aqEl = document.getElementById('aquarium');
        if (aqEl) aqEl.remove();
        if (ui.screen && ui.screen.id === 'aquarium') ui.screen = null;
        if (game.closeAquarium) game.closeAquarium();
        game.paused = false;
        const hudEl = document.getElementById('hud');
        if (hudEl) hudEl.classList.remove('dim');
        ui.renderAll && ui.renderAll();
      }
    }
    game.uiBlock = false;
    game.paused = false;
  }

  function lenForWeightKg(spId, wantKg) {
    const sp = SPECIES[spId];
    if (!sp) return 50;
    const rawL = Math.pow((wantKg * 1000) / Math.max(1e-6, sp.a), 1 / sp.b);
    return clamp(rawL, sp.len[0], sp.len[1]);
  }

  function buildCatchByKg(spId, wantKg) {
    const sp = SPECIES[spId] || SPECIES.mandarin;
    return makeFishLen(spId, sp, lenForWeightKg(spId, wantKg));
  }

  /* Navigate to (spotId, modeId) if needed, wait safely for spot-loaded & curtain clear, then run fn */
  function goSwimAndRun(spotId, modeId, afterFn, { forceReload = false } = {}) {
    const mySeq = ++runSeq;
    ensureDevUnlocks();
    cleanOverlays();

    const runSafe = () => {
      if (mySeq !== runSeq || !active) return;
      let tries = 0;
      const poll = () => {
        if (mySeq !== runSeq || !active) return;
        tries++;
        const curtainBusy = !!game.warmingCurtain && tries < 55;
        if (curtainBusy || game.state !== 'play' || !game.mode) {
          if (tries < 90) requestAnimationFrame(poll);
          return;
        }
        try {
          afterFn && afterFn(game.mode);
        } catch (err) {
          console.warn('[DevTour] action warning:', err);
        }
      };
      requestAnimationFrame(poll);
    };

    const alreadyHere = !forceReload
      && game.view === 'swim'
      && !ui.screen
      && game.state === 'play'
      && game.spotDef && game.spotDef.id === spotId
      && game.modeId === modeId
      && !!game.mode;

    if (alreadyHere) {
      runSafe();
      return;
    }

    let fired = false;
    const onLoaded = () => {
      if (fired) return;
      fired = true;
      offLoaded();
      runSafe();
    };
    const offLoaded = bus.on('spot-loaded', onLoaded);
    ui.go(spotId, modeId);
    setTimeout(() => {
      if (!fired) {
        fired = true;
        offLoaded();
        runSafe();
      }
    }, 950);
  }

  /* Place bait/lure at a clean forward point in the water and hook a fish safely */
  function hookLiveFish(m, spId, wantKg, opts = {}) {
    if (!m || typeof m.hook !== 'function') return null;
    if (m.state === 'fight' || m.state === 'landing') m.reset && m.reset();

    const c = buildCatchByKg(spId, wantKg);
    const cam = engine.camera;
    const yaw = game.camYaw || 0;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const castDist = opts.dist || (game.modeId === 'tai' ? 8.5 : 13.5);
    const pt = cam.position.clone().addScaledVector(fwd, castDist);
    if (game.spot && game.spot.clampInWater) game.spot.clampInWater(pt, 0.45);
    const wy = game.water ? game.water.heightAt(pt.x, pt.z, game.time) : 0;
    pt.y = wy - (opts.depthOffset || 0.35);

    if (game.modeId === 'tai') {
      if (m.floatPos) m.floatPos.copy(pt).setY(wy);
      m.hook(c, 1, 'hei', 0);
    } else if (game.modeId === 'sea') {
      m.depthM = opts.seaDepthM != null ? opts.seaDepthM : 18;
      m.hook(c);
    } else if (game.modeId === 'fly') {
      if (m.flyPos) m.flyPos.copy(pt).setY(wy);
      m.hook(c);
    } else if (game.modeId === 'ice') {
      m.jigDepth = opts.jigDepth || 3.2;
      m.hook(c);
    } else {
      if (m.lurePos) m.lurePos.copy(pt);
      m.depth = opts.depthOffset || 0.45;
      m.hook(c);
    }

    const f = m.fight;
    if (f) {
      if (opts.dist != null) f.dist = opts.dist;
      if (opts.stamina != null) f.stamina = opts.stamina;
      if (opts.runNow) {
        f.behaviour = 'run';
        f.btime = 3.2;
        f.tension = Math.min(f.lineKg * 0.84, (f.dragKg || f.lineKg * 0.72) * 1.05);
        f.lateral = 0.42;
      }
      if (opts.readyToLand) {
        f.stamina = 0.03;
        f.dist = opts.landDist || 1.55;
        f.close = 1;
        f.canLand = true;
        f.behaviour = 'rest';
        if (game.modeId === 'sea') {
          m.depthM = 0.55;
          m.depthCap = 0.55;
          m.endK = 1;
          m.beaten = true;
          m.surfaced = false;
          m.hookAt = null;
        }
      }
    }
    return c;
  }

  function seedAquariumShowcase() {
    if (!Array.isArray(profile.aquarium)) profile.aquarium = [];
    const hasGuarded = profile.aquarium.some((x) => x && x.guarded && x.kind === 'fish');
    const hasPondFresh = profile.aquarium.some((x) => x && !x.guarded && x.kind === 'fish' && !SPECIES[x.id]?.where?.harbor);
    const hasSalt = profile.aquarium.some((x) => x && x.kind === 'fish' && (SPECIES[x.id]?.where?.harbor || SPECIES[x.id]?.where?.coast));
    const hasShiba = profile.aquarium.some((x) => x && x.kind === 'shiba');

    if (!hasGuarded) {
      const g1 = makeFish('goldenkoi', SPECIES.goldenkoi, 94); g1.guarded = true;
      const g2 = makeFish('mandarin', SPECIES.mandarin, 92); g2.guarded = true;
      const g3 = buildCatchByKg('grouper', 12.5); g3.guarded = true;
      profile.aquarium.push(g1, g2, g3);
    }
    if (!hasPondFresh) {
      const p1 = makeFish('koi', SPECIES.koi, 90); p1.guarded = false;
      const p2 = makeFish('crucian', SPECIES.crucian, 86); p2.guarded = false;
      profile.aquarium.push(p1, p2);
    }
    if (!hasSalt) {
      const s1 = buildCatchByKg('seabream', 4.6); s1.guarded = false;
      const s2 = buildCatchByKg('seabass', 5.8); s2.guarded = true;
      profile.aquarium.push(s1, s2);
    }
    if (!hasShiba) {
      profile.aquarium.push({
        kind: 'shiba', id: 'shiba', q: null,
        weightKg: 10.6, lengthCm: 70, rarity: 4,
        power: 1.6, run: 1.0, jump: 0, fakeKg: 118,
        guarded: false, at: Date.now()
      });
    }
    save();
  }

  /* ---------- All 16 Showcase Stations ---------- */

  const STATIONS = [
    {
      id: 1,
      zh: '水墨青绿×古海图 3D 沙盘与迈步入场',
      en: '3D Ink-Green & Nautical Relief Map + Walk-In',
      descZh: '融合宋代青绿山水与古航海图的 3D 立体地形沙盘，点击任一钓点印章进入钓场时触发第一人称拟真迈步声效与镜头起伏入场。',
      descEn: '3D relief table blending blue-green landscape art with antique nautical charts, paired with a first-person footstep walk-in.',
      tipZh: '点击下方按钮先饱览 <b>3D 立体沙盘全貌</b>，或直接触发 <b>第一人称迈步入场</b> 动效。',
      tipEn: 'Open the <b>3D Relief Map</b> or trigger the <b>first-person walk-in</b> entrance directly.',
      actions: [
        {
          zh: '🚀 打开 3D 沙盘地图', en: '🚀 Open 3D Map', tone: 'sky',
          run: () => { ensureDevUnlocks(); cleanOverlays(); ui.map(); }
        },
        {
          zh: '⚡ 实机复现：迈步入场动效', en: '⚡ Trigger Walk-In', tone: 'mint',
          run: () => goSwimAndRun('reservoir', 'tai', () => {
            if (game.startWalkIn) game.startWalkIn(1.38);
            ui.toast && ui.toast(tr('👣 已触发第一人称迈步入场镜头与脚步声！', '👣 First-person walk-in triggered!'));
          })
        }
      ]
    },
    {
      id: 2,
      zh: '偏振镜 (G) 浅水真鱼尾随 + 小鱼苗惊跳炸水',
      en: 'Polarized Lens (G), Predator Follow & Fry Scatter',
      descZh: '按下 G 键戴上路亚偏振墨镜消去水面眩光，清澈透视浅水常驻真鱼巡游尾随假饵，假饵落入浅滩鱼苗群瞬间触发惊跳炸水！',
      descEn: 'Press G for polarized sight-fishing: cut surface glare, watch resident fish shadow your lure, and scatter shallow fry shoals.',
      tipZh: '已自动切至晴朗晨光并开启 <b>偏振镜 (G)</b>；向芦苇浅滩抛投即可观察鱼苗惊跳炸水与真鱼尾随。',
      tipEn: 'Press <b>G</b> anytime to compare glare vs polarized underwater sight-fishing.',
      actions: [
        {
          zh: '🚀 野水库路亚 + 开启偏振镜', en: '🚀 Reservoir Lure + Polarized', tone: 'sky',
          run: () => goSwimAndRun('reservoir', 'lure', () => {
            game.setTime('morning', 'clear');
            if (game.setPolarized) game.setPolarized(true);
            ui.renderAll && ui.renderAll();
            ui.toast && ui.toast(tr('🕶️ 偏振墨镜已开启（按 G 可随时摘戴对比反光）', '🕶️ Polarized lens ON (press G to compare)'));
          })
        },
        {
          zh: '⚡ 实时切换偏振镜 (G) 对比', en: '⚡ Toggle Polarized (G)', tone: 'mint',
          run: () => {
            if (game.setPolarized) game.setPolarized(!game.polarized);
            ui.renderAll && ui.renderAll();
            ui.toast && ui.toast(game.polarized ? tr('🕶️ 偏振镜：开启（透水视鱼）', '🕶️ Polarized ON') : tr('☀️ 偏振镜：关闭（自然水面眩光）', '☀️ Polarized OFF'));
          }
        }
      ]
    },
    {
      id: 3,
      zh: '紧绷大线高速切水啸叫 + 鱼竿弹性梁 + V 字切水浪',
      en: 'Screaming Line Water-Cut, Elastic Rod & V-Wake',
      descZh: '天元邓刚级紧绷主线高速横切水面发出尖啸风鸣，配合欧拉-伯努利大挠度鱼竿弹性梁满弓受力与水面实时 V 字破水浪花。',
      descEn: 'High-tension main line screaming across water with V-wake spray and full Euler-Bernoulli elastic rod curvature.',
      tipZh: '中大鱼后尝试 <b>左键收线 + 右键/W 扬竿顶鱼</b> 双键连携，聆听紧绷大线切水啸叫！',
      tipEn: 'Combine <b>Left-Click reel + Right-Click/W pump</b> to feel the rod arc and line water-cut scream!',
      actions: [
        {
          zh: '⚡ 一键挂 26kg 大青鱼（台钓切水啸叫）', en: '⚡ Hook 26kg Black Carp', tone: 'mint',
          run: () => goSwimAndRun('surge', 'tai', (m) => {
            game.setTime('morning', 'clear');
            hookLiveFish(m, 'blackcarp', 26, { dist: 8.5, stamina: 0.94, runNow: true });
            ui.toast && ui.toast(tr('🎣 26kg 巨青发力横冲！注意听大线切水啸叫与满弓竿弧！', '🎣 26kg Black Carp running hard!'));
          })
        },
        {
          zh: '⚡ 一键挂 8kg 狂暴海鲈（路亚双键连携）', en: '⚡ Hook 8kg Sea Bass', tone: 'amber',
          run: () => goSwimAndRun('coast', 'lure', (m) => {
            game.setTime('golden', 'clear');
            hookLiveFish(m, 'seabass', 8.0, { dist: 14, stamina: 0.92, runNow: true });
            ui.toast && ui.toast(tr('🌊 8kg 礁石海鲈狂冲洗鳃！按住右键/W 扬竿再松手收线！', '🌊 8kg Sea Bass on! Pump with Right-Click/W!'));
          })
        }
      ]
    },
    {
      id: 4,
      zh: '水下结构区慢速磨线与 3D 警示圈反向拔鱼',
      en: 'Underwater Snag Slow Abrasion & 3D Warning Ring',
      descZh: '恋障掠食鱼中钩后会向淹没树桩/乱石冲刺，水下亮起双层 3D 脉冲警示圈并进入约 8 秒可读慢速磨线窗口，高扬竿反向牵引即可拔鱼出障！',
      descEn: 'Cover predators bolt into submerged stumps with a 3D warning ring and ~8s readable abrasion window—pump & lean away to wrench clear!',
      tipZh: '看到水下 <b>橙红 3D 警示圈</b> 时，立刻按住 <b>右键/W 高扬鱼竿并向反方向横拉鼠标</b> 拔出障碍！',
      tipEn: 'Hold <b>Right-Click/W + steer away from the 3D snag ring</b> to wrench the fish clear!',
      actions: [
        {
          zh: '⚡ 实机复现：大鲈鱼钻树桩磨线 + 3D 警示圈', en: '⚡ Trigger Snag Rush & 3D Ring', tone: 'mint',
          run: () => goSwimAndRun('reservoir', 'lure', (m) => {
            game.setTime('morning', 'clear');
            if (game.setPolarized) game.setPolarized(true);
            const covList = (game.spot && game.spot.cover) || [];
            const snag = covList.find((c) => c.type === 'snag') || covList[0] || { x: -10, z: -18, r: 3.0, type: 'snag' };
            if (m.state === 'fight' || m.state === 'landing') m.reset && m.reset();
            const c = buildCatchByKg('bass', 4.2);
            const wy = game.water ? game.water.heightAt(snag.x, snag.z, game.time) : 0;
            if (m.lurePos) m.lurePos.set(snag.x, wy - 0.55, snag.z);
            m.hook(c);
            const f = m.fight;
            if (f) {
              const d = Math.hypot(snag.x - engine.camera.position.x, snag.z - engine.camera.position.z);
              f.dist = Math.max(4, d - 1.5);
              f.stamina = 0.85;
              f.t = 3.0;
              f.coverTarget = { x: snag.x, z: snag.z, r: snag.r || 3.0, type: snag.type || 'snag', abrasion: 0.65, turnNeed: 1.0, turnT: 0, dur: 0, maxDur: 9.0 };
              f.coverWorld = { x: snag.x, z: snag.z, r: snag.r || 3.0 };
              f.inCover = true;
              f.abrasion = 0.18;
            }
            ui.toast && ui.toast(tr('⚠️ 大鲈鱼已钻入水下老树桩！快按住右键/W 反向高扬拔出！', '⚠️ Bass in drowned stumps! Hold Right-Click/W & pull clear!'));
          })
        }
      ]
    },
    {
      id: 5,
      zh: '臭水沟青苔水位线防穿墙 + 3D 鱼钩摆锤触地与跑铅躺底',
      en: 'Mossy Canal Anti-Clip, 3D Hook Pendulum & Bottom Lead',
      descZh: '路边臭水沟青苔水泥驳岸严格防穿墙约束；未抛竿时 3D 鱼钩与铅坠具备真实重力摆锤碰撞搁置地面，入水重铅触发跑铅躺底物理。',
      descEn: 'Mossy concrete canal walls prevent clipping; uncast 3D hook & sinker act as gravity pendulums resting on solid ground.',
      tipZh: '抛竿前轻晃鼠标观察 <b>钩饵摆锤在木板/岸沿自然触地</b>，再紧贴青苔侧墙抛竿验证零穿模！',
      tipEn: 'Sway the uncast rod over the boards to see 3D hook ground contact, then cast right against the mossy wall.',
      actions: [
        {
          zh: '🚀 前往臭水沟台钓（清晨透亮光）', en: '🚀 Go to Ditch Float', tone: 'sky',
          run: () => goSwimAndRun('ditch', 'tai', () => {
            game.setTime('morning', 'clear');
            if (game.setPolarized) game.setPolarized(true);
            ui.renderAll && ui.renderAll();
            ui.toast && ui.toast(tr('🪝 已抵臭水沟！晃动竿梢可看 3D 鱼钩摆锤触地，贴青苔墙抛竿测试防穿墙', '🪝 Move mouse before casting to see 3D hook pendulum & wall clamp'));
          })
        },
        {
          zh: '⚡ 打开水柱调漂切重铅跑铅躺底', en: '⚡ Open Float Tuner (Bottom Lead)', tone: 'mint',
          run: () => goSwimAndRun('ditch', 'tai', () => {
            ui.tune && ui.tune();
          })
        }
      ]
    },
    {
      id: 6,
      zh: '青铜脱镖重型鱼叉（远海船舷 / 礁石岸边双场景刺鱼！）',
      en: 'Phosphor-Bronze Toggle Harpoon (Offshore Hull & Reef Shore)',
      descZh: '专为 ≥16kg 巨物打造的三段式青铜脱镖鱼叉与尾绳缚鱼演出：脱镖穿刺、主绳绷紧缓冲、收杆换尾索套尾稳稳控于船舷/礁前深水！',
      descEn: '3-stage phosphor-bronze toggle harpoon + tail-noose securing for >=16kg giants on both offshore boat rails and rocky shores.',
      tipZh: '点击任一按钮将巨物刷在脚下翻白，随后 <b>直接按键盘 [空格 Space]</b> 刺出青铜脱镖重型鱼叉！',
      tipEn: 'Click either button below, then <b>press [Space] immediately</b> to lunge the bronze toggle harpoon!',
      actions: [
        {
          zh: '⚡ 远海船舷刷翻白 65kg 蓝鳍金枪', en: '⚡ Boat Rail: 65kg Bluefin Tuna', tone: 'amber',
          run: () => goSwimAndRun('harbor', 'sea', (m) => {
            profile.settings.landingGear = 'auto'; save();
            game.setTime('morning', 'clear');
            hookLiveFish(m, 'bluefin', 65, { readyToLand: true, landDist: 1.5 });
            ui.toast && ui.toast(tr('🔱 65kg 蓝鳍金枪已在船舷翻白！请直接按【空格】刺出青铜鱼叉！', '🔱 65kg Bluefin belly-up at rail! Press [SPACE] to harpoon!'));
          })
        },
        {
          zh: '⚡ 礁石岸边刷翻白 22kg 黄条鰤巨物', en: '⚡ Reef Shore: 22kg Amberjack', tone: 'mint',
          run: () => goSwimAndRun('coast', 'lure', (m) => {
            profile.settings.landingGear = 'auto'; save();
            game.setTime('golden', 'clear');
            hookLiveFish(m, 'yellowtail', 22, { readyToLand: true, landDist: 1.65 });
            ui.toast && ui.toast(tr('🔱 22kg 黄条鰤已在礁石浪边翻白！请直接按【空格】刺鱼叉！', '🔱 22kg Amberjack belly-up at rocks! Press [SPACE] to harpoon!'));
          })
        }
      ]
    },
    {
      id: 7,
      zh: '316 不锈钢海钓搭钩 & 零摩尔纹硅胶抄网 + 360° 端详台',
      en: '316 Sea Gaff, Anti-Moiré Silicone Net & 360° Wet Inspection',
      descZh: '按鱼种体型智能分级起鱼：中型凶猛海鱼出动 316 锻造不锈钢弯钩搭钩，常规大鱼展开抗摩尔纹半透硅胶蜂窝抄网，入护前进入水珠湿润光泽 360° 自由旋转端详台！',
      descEn: 'Forged 316 stainless sea gaff for toothy salt predators, knotless AA silicone mesh net for trophy fish, plus 360° wet fish inspection.',
      tipZh: '刷出翻白目标鱼后按 <b>[空格]</b> 观看起鱼特写，上岸后 <b>按住鼠标拖拽</b> 360° 旋转端详活鱼鳞片光泽！',
      tipEn: 'Press <b>[Space]</b> to gaff/net the tired fish, then <b>drag mouse</b> on the reveal stage to inspect 360°!',
      actions: [
        {
          zh: '⚡ 刷 9kg 深海石斑（按空格 316 搭钩）', en: '⚡ 9kg Grouper (Space -> 316 Gaff)', tone: 'amber',
          run: () => goSwimAndRun('coast', 'lure', (m) => {
            profile.settings.landingGear = 'auto'; save();
            game.setTime('morning', 'clear');
            hookLiveFish(m, 'grouper', 9.0, { readyToLand: true, landDist: 1.55 });
            ui.toast && ui.toast(tr('🪝 9kg 大石斑已翻白！按【空格】体验 316 不锈钢海钓搭钩 + 360° 端详！', '🪝 9kg Grouper tired! Press [SPACE] for 316 sea gaff!'));
          })
        },
        {
          zh: '⚡ 刷 3.2kg 极品鳜鱼（按空格硅胶抄网）', en: '⚡ 3.2kg Mandarin (Space -> Silicone Net)', tone: 'mint',
          run: () => goSwimAndRun('reservoir', 'lure', (m) => {
            profile.settings.landingGear = 'net'; save();
            game.setTime('morning', 'clear');
            hookLiveFish(m, 'mandarin', 3.2, { readyToLand: true, landDist: 1.5 });
            ui.toast && ui.toast(tr('🕸️ 3.2kg 极品鳜鱼已翻白！按【空格】体验零摩尔纹硅胶蜂窝抄网！', '🕸️ 3.2kg Mandarin tired! Press [SPACE] for silicone net!'));
          })
        }
      ]
    },
    {
      id: 8,
      zh: '远海三甲板×三海域黑潮洋流物理与声呐金框/活饵圆钩',
      en: 'Offshore 3-Deck × 3-Zone Kuroshio Drift, Gold Sonar & Live Rig',
      descZh: '船首波扒、左舷慢摇铁板、船尾放流三甲板自由走位；浅海珊瑚礁盘、黑潮暖流锋面、深海海沟三海域切换，配金框声呐鱼层与 18 节碳素前导活饵圆钩！',
      descEn: 'Switch seamlessly across Port/Stern/Bow decks and Reef/Kuroshio/Trench sea zones with gold-framed sonar & 18-seg live-bait circle hook.',
      tipZh: '点击下方按钮登船后，可直接切换 <b>三甲板钓位 / 三海域水色</b>，或一键装挂鲜活鲭鱼体验圆钩放流！',
      tipEn: 'Switch decks, sea zones, or rig a live mackerel on a circle hook with one click.',
      actions: [
        {
          zh: '🚀 登船出海（远海黑潮）', en: '🚀 Board Offshore Boat', tone: 'sky',
          run: () => goSwimAndRun('harbor', 'sea', () => {
            game.setTime('morning', 'clear');
            ui.renderAll && ui.renderAll();
          })
        },
        {
          zh: '⚡ 挂活鲭鱼切圆钩放流 (Live Rig)', en: '⚡ Rig Live Mackerel Circle Hook', tone: 'mint',
          run: () => goSwimAndRun('harbor', 'sea', (m) => {
            const baitFish = buildCatchByKg('mackerel', 0.45);
            if (m.addLiveBait) m.addLiveBait(baitFish);
            if (m.setRig) m.setRig('live');
            ui.toast && ui.toast(tr('🐟 已挂鲜活鲭鱼切换圆钩活饵钓组！左键抛投入水观察 18 节前导线与声呐！', '🐟 Live mackerel rigged on circle hook! Click to drop!'));
          })
        },
        {
          zh: '🧭 轮换三甲板 (左舷/船尾/船首)', en: '🧭 Cycle 3 Decks', tone: 'soft',
          run: () => goSwimAndRun('harbor', 'sea', () => {
            const sp = game.spot;
            if (sp && sp.setStation) {
              const order = ['port', 'stern', 'bow'];
              const next = order[(order.indexOf(sp.stationId || 'port') + 1) % order.length];
              sp.setStation(next);
              const names = { port: '左舷铁板位', stern: '船尾放流位', bow: '船首波扒甲板' };
              ui.toast && ui.toast(tr(`⚓ 已走位至：${names[next]}`, `⚓ Deck station: ${next}`));
            }
          })
        },
        {
          zh: '🌊 轮换三海域 (礁盘/黑潮/海沟)', en: '🌊 Cycle 3 Sea Zones', tone: 'soft',
          run: () => goSwimAndRun('harbor', 'sea', () => {
            const sp = game.spot;
            if (sp && sp.setSeaZone) {
              const order = ['reef', 'kuroshio', 'trench'];
              const next = order[(order.indexOf(sp.seaZoneId || 'kuroshio') + 1) % order.length];
              sp.setSeaZone(next);
              const names = { reef: '浅海珊瑚礁盘', kuroshio: '黑潮暖流锋面', trench: '百米深海海沟' };
              ui.toast && ui.toast(tr(`🌊 已驶入海域：${names[next]}`, `🌊 Sea zone: ${next}`));
            }
          })
        }
      ]
    },
    {
      id: 9,
      zh: '山溪飞蝇 7 层丝绸空中流光节拍与毛钩水膜光圈',
      en: 'Mountain Stream 7-Layer Silk Fly Ribbon & Meniscus Halo',
      descZh: '冷水急流飞蝇钓：空中回甩与前送呈现 7 层丝绸流光节拍环（Sweet-Spot 甜区发金光），干毛钩轻落水面激起微距表面张力水膜光圈！',
      descEn: '7-layer silk ribbon loop glow in mid-air casting rhythm, settling onto fast cold riffles with a surface-tension meniscus halo.',
      tipZh: '按住/松开左键感受 <b>空中前后甩线丝绸流光节拍</b>，或点击实机按钮直接召唤溪流大虹鳟跃水咬钩！',
      tipEn: 'Rhythm-cast in the air to see the 7-layer silk ribbon, or summon an acrobatic Rainbow Trout strike!',
      actions: [
        {
          zh: '🚀 前往山溪飞蝇钓', en: '🚀 Go to Stream Fly', tone: 'sky',
          run: () => goSwimAndRun('stream', 'fly', () => {
            game.setTime('morning', 'clear');
            ui.renderAll && ui.renderAll();
          })
        },
        {
          zh: '⚡ 实机复现：大虹鳟咬毛钩连环跃水', en: '⚡ Hook Acrobatic Rainbow Trout', tone: 'mint',
          run: () => goSwimAndRun('stream', 'fly', (m) => {
            game.setTime('morning', 'clear');
            hookLiveFish(m, 'rainbow', 2.8, { dist: 11, stamina: 0.92, runNow: true });
            ui.toast && ui.toast(tr('🦋 溪流大虹鳟咬中毛钩腾空洗鳃！', '🦋 Trophy Rainbow Trout on the fly!'));
          })
        }
      ]
    },
    {
      id: 10,
      zh: '冰湖圆盘探鱼器重合锁定与弹簧梢瞬时顿口',
      en: 'Ice Flasher Sonar Lock-On & Flat Spring-Bobber Snap Bite',
      descZh: '零下十五度手摇螺旋冰镩破冰开洞，三色圆盘声呐（Flasher）实时映射冰下铁板与趋近鱼影，回波重合锁定红金高亮瞬间触发扁平弹簧梢干脆顿口！',
      descEn: 'Hand-auger through thick lake ice, align jig & fish marks on the circular 3-color flasher, and catch the crisp spring-bobber nod!',
      tipZh: '点击 <b>⚡ 一键钻通冰洞+声呐重合顿口</b>，看准竿尖橙红扁平弹簧梢猛点瞬间提竿刺鱼！',
      tipEn: 'Click the live demo button to finish drilling, merge sonar marks, and trigger an instant spring-bobber bite!',
      actions: [
        {
          zh: '🚀 前往冰湖体验手摇钻冰洞', en: '🚀 Frozen Lake (Drill Ice Hole)', tone: 'sky',
          run: () => goSwimAndRun('ice', 'ice', () => {
            ui.toast && ui.toast(tr('❄️ 按住鼠标左键摇动螺旋冰镩钻透冰层！', '❄️ Hold Left-Click to drill through the lake ice!'));
          }, { forceReload: true })
        },
        {
          zh: '⚡ 一键钻通冰洞 + 声呐重合触发弹簧梢顿口', en: '⚡ Auto-Drill + Flasher Lock Bite', tone: 'mint',
          run: () => goSwimAndRun('ice', 'ice', (m) => {
            const triggerIceBite = () => {
              if (!game.mode || game.modeId !== 'ice') return;
              const md = game.mode;
              const btm = md.bottom || 5.5;
              md.state = 'jig';
              md.jigDepth = clamp(btm * 0.65, 1.2, btm - 0.5);
              md.nextFish = -1;
              if (typeof md.update === 'function') md.update(0.016, { nx: 0, ny: 0 });
              const fo = md.fishers && md.fishers[0];
              if (fo) {
                fo.interest = 0.95;
                if (md.jigPos) fo.pos.copy(md.jigPos);
                fo.model.group.position.copy(fo.pos);
                md.state = 'bite';
                md.biteT = 0;
                md.biter = fo;
                md.dipT = 0.98;
                md.iceNod = 0.42;
                sfx.tick && sfx.tick();
                bus.emit('signal', 'bite');
              }
              ui.toast && ui.toast(tr('🎯 探鱼器红金重合锁定！弹簧梢猛顿——快按左键/空格刺鱼！', '🎯 Flasher locked & spring-bobber nodding—strike now!'));
            };
            if (m.state === 'drill') {
              m.drill = 1.05;
              setTimeout(triggerIceBite, 1150);
            } else {
              triggerIceBite();
            }
          })
        }
      ]
    },
    {
      id: 11,
      zh: '3A 第一人称手部检视（手套 / 写实次表面素手实时切换）',
      en: '3A First-Person Hands (Half-Finger Glove / Subsurface Bare)',
      descZh: '骨骼蒙皮精确贴合每一款竿柄虎口与摇臂捏持姿态，支持清爽隐藏、户外超纤掌垫半指路亚手套、以及写实次表面散射素手实时无感切换！',
      descEn: ' Anatomically fitted skeletal hands gripping cork seats and reel knobs—toggle live between Off, Angling Glove, and Subsurface Bare Skin.',
      tipZh: '直接在下方胶囊分段开关点击切换，观察持竿右手虎口包覆与左手捏持摇臂细节！',
      tipEn: 'Click the 3-way switch below while holding a rod to inspect glove suede vs bare skin!',
      customControls(box, refreshControls) {
        const wrap = document.createElement('div');
        wrap.className = 'dt-seg-wrap';
        const lbl = document.createElement('div');
        lbl.className = 'dt-seg-lbl';
        lbl.textContent = tr('🖐️ 第一人称手部实时切换：', '🖐️ Live 1st-Person Hand Style:');
        const seg = document.createElement('div');
        seg.className = 'dt-seg';
        const curVal = !profile.settings.showHands ? 'off' : (profile.settings.handStyle || 'glove');
        const opts = [
          ['off', tr('关闭', 'Off')],
          ['glove', tr('🧤 半指路亚手套', '🧤 Glove')],
          ['bare', tr('✋ 写实素手', '✋ Bare Hands')]
        ];
        for (const [val, text] of opts) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = text;
          if (curVal === val) b.className = 'on';
          b.onclick = (e) => {
            e.stopPropagation();
            sfx.click && sfx.click();
            markDone(11);
            if (val === 'off') {
              if (game.setHandsVisible) game.setHandsVisible(false);
              else { profile.settings.showHands = false; save(); }
            } else {
              profile.settings.handStyle = val;
              if (game.setHandsVisible) game.setHandsVisible(true);
              else { profile.settings.showHands = true; save(); }
            }
            ui.renderAll && ui.renderAll();
            refreshControls();
          };
          seg.append(b);
        }
        wrap.append(lbl, seg);
        box.append(wrap);
      },
      actions: [
        {
          zh: '🚀 切至野水库暖金光持竿近景检视', en: '🚀 Golden-Light Rod Grip View', tone: 'sky',
          run: () => goSwimAndRun('reservoir', 'lure', () => {
            if (!profile.settings.showHands) {
              profile.settings.handStyle = profile.settings.handStyle || 'glove';
              if (game.setHandsVisible) game.setHandsVisible(true);
            }
            game.setTime('golden', 'clear');
            ui.renderAll && ui.renderAll();
            renderCardBody(false);
          })
        }
      ]
    },
    {
      id: 12,
      zh: 'slim-web-design 可视化钓组链路渔具台与清透水柱调漂器',
      en: 'Visual Rig-Chain Armory & Crystal Water-Column Float Tuner',
      descZh: '采用 slim-web-design 清透卡片体系重构的渔具整备台，直观呈现「竿→轮→主线→浮漂/铅皮→子线→钩饵」完整受力链路与实时物理水柱调漂玻璃缸！',
      descEn: 'Clean visual tackle chain diagram paired with an interactive crystal water-column float tuner.',
      tipZh: '在渔具台可切换各钓法整备链路；进入 <b>清透水柱调漂器</b> 可亲手修剪铅皮调目与拉动浮漂找底钓目！',
      tipEn: 'Inspect the full rig chain or trim lead & slide float stops inside the interactive water column.',
      actions: [
        {
          zh: '🚀 打开可视化钓组渔具台', en: '🚀 Open Tackle Armory', tone: 'sky',
          run: () => { cleanOverlays(); ui.armory('mine', 'all'); }
        },
        {
          zh: '⚡ 直达清透水柱调漂器（调四钓二）', en: '⚡ Open Crystal Float Tuner', tone: 'mint',
          run: () => goSwimAndRun('reservoir', 'tai', () => {
            ui.armory('mine', 'hooks');
          })
        }
      ]
    },
    {
      id: 13,
      zh: '3D 大马士革厨刀零穿模八大名菜与 20 分钟实战食补 Buff',
      en: '3D Damascus Chef Knife, 8 Signature Dishes & 20-Min Meal Buff',
      descZh: '五大星级后厨 × 八大中华名菜实景料理台：大马士革钢花纹主厨刀精准贴合鱼身曲面零穿模改刀，出锅装盘后赋予 20 分钟实战垂钓食补增益！',
      descEn: '3D Damascus chef knife slicing cleanly with zero clipping across 8 signature dishes, granting a live 20-minute angling Meal Buff.',
      tipZh: '点击下方按钮直接把一条 <b>Fida 95 极品鲜活大鳜鱼</b> 送上主厨案台，任选松鼠鳜鱼 / 清蒸 / 刺身体验！',
      tipEn: 'Send a trophy live Mandarin Fish straight to the kitchen counter and pick any signature dish!',
      actions: [
        {
          zh: '⚡ 一键送极品鲜活鳜鱼进主厨料理台', en: '⚡ Cook Trophy Mandarin Fish Now', tone: 'amber',
          run: () => goSwimAndRun('reservoir', 'lure', () => {
            const prizeMandarin = makeFish('mandarin', SPECIES.mandarin, 95);
            game.startCook(prizeMandarin);
            ui.toast && ui.toast(tr('👨‍🍳 极品鲜活鳜鱼已送达案台！请任选主厨名菜观看 3D 刀工与领取 20 分钟食补 Buff！', '👨‍🍳 Trophy Mandarin ready! Pick a dish to watch 3D knife work & earn a 20m buff!'));
          })
        }
      ]
    },
    {
      id: 14,
      zh: '室内生态巨缸（焦散光斑+珍鱼）↔ 露天淡/海鱼塘（柴犬互动）',
      en: 'Indoor Caustic Eco-Tank ↔ Outdoor Fresh/Salt Pond & Shiba',
      descZh: '双场景私家水族馆：室内恒温生态巨缸拥有动态水波焦散光斑与防盗受保护珍鱼位；步出庭院即可切换露天淡水锦鲤塘/海水潮池并与旺柴投喂摇尾互动！',
      descEn: 'Dual-scene sanctuary: indoor glass eco-tank with live caustics & theft-guarded rare fish, plus outdoor courtyard fresh/salt ponds with Shiba feeding.',
      tipZh: '若开发档暂无藏鱼，按钮会自动注入镇馆金鳞、石斑与旺柴，方便立即检视室内外双景与撒食互动！',
      tipEn: 'Automatically seeds showcase rare fish & Shiba if needed so both indoor tank and courtyard pond shine!',
      actions: [
        {
          zh: '🛡️ 直达室内生态巨缸（动态焦散+珍鱼）', en: '🛡️ Open Indoor Eco-Tank', tone: 'sky',
          run: () => {
            seedAquariumShowcase();
            cleanOverlays();
            profile.settings.aqMode = 'tank';
            profile.settings.aqWater = 'fresh';
            save();
            ui.aquarium();
          }
        },
        {
          zh: '🏡 直达露天鱼塘 + 撒食逗旺柴摇尾', en: '🏡 Outdoor Pond + Feed Shiba', tone: 'mint',
          run: () => {
            seedAquariumShowcase();
            cleanOverlays();
            profile.settings.aqMode = 'pond';
            profile.settings.aqWater = 'fresh';
            save();
            ui.aquarium();
            setTimeout(() => {
              if (game.aq && game.aq.feed) {
                game.aq.feed();
                ui.toast && ui.toast(tr('🐕 已撒出金黄鱼食，快看鱼群抢食与岸边旺柴开心摇尾！', '🐕 Sprinkled pellets—watch the fish school & Shiba wag its tail!'));
              }
            }, 180);
          }
        },
        {
          zh: '🌊 切换海水珊瑚造景缸 / 潮池', en: '🌊 Switch to Saltwater Coral', tone: 'soft',
          run: () => {
            seedAquariumShowcase();
            cleanOverlays();
            profile.settings.aqWater = 'salt';
            save();
            ui.aquarium();
          }
        }
      ]
    },
    {
      id: 15,
      zh: '别人家的鱼塘淡/海双池与手持竹抄网四态瞄准圈',
      en: "Neighbor's Fresh/Salt Dual Ponds & 4-State Bamboo Net Reticle",
      descZh: '潜入邻家院落自由迈步切换淡水锦鲤池与海水珊瑚池，手持青竹抄网具备四态动态瞄准圈（巡游待机 / 距离过远 / 绿圈锁定可抄 / 护盾受保护珍鱼）！',
      descEn: "Sneak between fresh koi & saltwater coral pools with a 4-state aiming reticle on the handheld bamboo net.",
      tipZh: '移动准星扫过水面游鱼观察 <b>四态瞄准圈变化</b>，点击下方按钮可一键迈步跨越淡/海双池！',
      tipEn: 'Sweep your cursor across swimming fish to test the 4 reticle states, or step between Fresh & Salt pools!',
      actions: [
        {
          zh: '🚀 潜入别人家的鱼塘（手持竹抄网）', en: '🚀 Sneak into Neighbor Pond', tone: 'sky',
          run: () => goSwimAndRun('neighbor', 'raid', () => {
            game.setTime('noon', 'clear');
            ui.renderAll && ui.renderAll();
          })
        },
        {
          zh: '🌿 迈步至淡水锦鲤池', en: '🌿 Walk to Fresh Pool', tone: 'mint',
          run: () => goSwimAndRun('neighbor', 'raid', () => {
            if (game.spot && game.spot.setPondZone) game.spot.setPondZone('fresh', { game });
          })
        },
        {
          zh: '🌊 迈步至海水珊瑚池', en: '🌊 Walk to Salt Pool', tone: 'amber',
          run: () => goSwimAndRun('neighbor', 'raid', () => {
            if (game.spot && game.spot.setPondZone) game.spot.setPondZone('salt', { game });
          })
        }
      ]
    },
    {
      id: 16,
      zh: '博物志多维攻略图鉴、动态竞赛排行榜、无人机拍照 (P) 与巨物钓赛',
      en: 'Encyclopedia Dex, Live Tourney Bars, Drone Photo (P) & Pelagic Slam',
      descZh: '集齐水层/食性/钓法多维攻略的《博物志》全图鉴、全服鱼王榜、支持哈苏白边与金石题跋的 3A 无人机自由摄影 (P)，以及实时条形图追逐的远海黑潮巨物杯！',
      descEn: 'Multi-dimensional strategy Fish Log, Global Leaderboards, 3A Drone Photo Mode (P), and live bar-chart Offshore Pelagic Slam.',
      tipZh: '四个核心系统一键直达：可先 <b>点亮全图鉴</b> 查阅博物志，或直接开赛体验 <b>实时动态条形图超车</b>！',
      tipEn: 'Jump straight into the full Encyclopedia Dex, Global Boards, 3A Drone Camera, or Flagship Pelagic Tournament!',
      actions: [
        {
          zh: '📖 解锁并打开博物志图鉴', en: '📖 Full Encyclopedia Dex', tone: 'sky',
          run: () => { cleanOverlays(); unlockDex(); save(); ui.renderAll && ui.renderAll(); ui.dex(); }
        },
        {
          zh: '📊 全服鱼王排行榜', en: '📊 Global Leaderboards', tone: 'soft',
          run: () => {
            cleanOverlays();
            if (game.social && game.social.open) game.social.open('boards');
            else if (ui.meta && ui.meta.tourList) ui.meta.tourList();
          }
        },
        {
          zh: '📷 开启 3A 无人机拍照 (P)', en: '📷 3A Drone Photo (P)', tone: 'mint',
          run: () => goSwimAndRun(game.spotDef ? game.spotDef.id : 'reservoir', game.modeId || 'lure', () => {
            if (ui.photo && ui.photo.toggle) ui.photo.toggle(true);
          })
        },
        {
          zh: '🏆 报名远海黑潮巨物钓赛（动态排行条）', en: '🏆 Offshore Pelagic Slam', tone: 'amber',
          run: () => {
            ensureDevUnlocks();
            cleanOverlays();
            if (ui.meta && ui.meta.tourList) ui.meta.tourList();
          }
        }
      ]
    }
  ];

  /* ---------- DOM Construction ---------- */

  const root = document.createElement('div');
  root.id = 'devtour-root';

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.id = 'devtour-pill';
  pill.className = 'dt-pill';
  pill.title = '展开 16 站全功能交互导览台 (F4 / 可拖拽)';

  const card = document.createElement('div');
  card.id = 'devtour-card';
  card.className = 'tour-card dt-card hidden';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', '16 站全功能全景交互导览台');

  // Card header
  const head = document.createElement('div');
  head.className = 'dt-head';
  const headLeft = document.createElement('div');
  headLeft.className = 'dt-head-left';
  const stepPill = document.createElement('span');
  stepPill.className = 'dt-step-pill';
  const doneTag = document.createElement('span');
  doneTag.className = 'dt-done-tag';
  headLeft.append(stepPill, doneTag);

  const headRight = document.createElement('div');
  headRight.className = 'dt-head-right';
  const dirBtn = document.createElement('button');
  dirBtn.type = 'button';
  dirBtn.className = 'dt-idx-btn';
  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.className = 'tour-x dt-min';
  minBtn.textContent = '—';
  minBtn.title = '收起为迷你胶囊 (F4)';
  headRight.append(dirBtn, minBtn);
  head.append(headLeft, headRight);

  // Collapsible 16-station drawer
  const drawer = document.createElement('div');
  drawer.className = 'dt-drawer';

  // Animated body container
  const body = document.createElement('div');
  body.className = 'dt-card-body';

  // Footer with .tour-dots + Prev/Next
  const foot = document.createElement('div');
  foot.className = 'dt-foot';
  const dotsWrap = document.createElement('div');
  dotsWrap.className = 'tour-dots dt-dots';
  const dotEls = STATIONS.map((s, i) => {
    const d = document.createElement('i');
    d.title = `${i + 1}/16 · ${s.zh}`;
    d.onclick = (e) => { e.stopPropagation(); goToStation(i); };
    dotsWrap.append(d);
    return d;
  });

  const navWrap = document.createElement('div');
  navWrap.className = 'dt-nav';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'tour-btn dt-nav-btn ghost';
  prevBtn.onclick = (e) => { e.stopPropagation(); sfx.click && sfx.click(); goToStation((st.idx + STATIONS.length - 1) % STATIONS.length); };
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'tour-btn dt-nav-btn primary';
  nextBtn.onclick = (e) => { e.stopPropagation(); sfx.click && sfx.click(); goToStation((st.idx + 1) % STATIONS.length); };
  navWrap.append(prevBtn, nextBtn);
  foot.append(dotsWrap, navWrap);

  card.append(head, drawer, body, foot);
  root.append(pill, card);
  document.body.append(root);

  /* ---------- State Updates & Rendering ---------- */

  function doneCount() {
    return STATIONS.reduce((n, s) => n + (st.done[s.id] ? 1 : 0), 0);
  }

  function markDone(stationId) {
    if (!st.done[stationId]) {
      st.done[stationId] = 1;
      persist();
      syncChrome();
      if (drawerOpen) renderDrawer();
    }
  }

  function syncChrome() {
    const cur = STATIONS[st.idx] || STATIONS[0];
    const nDone = doneCount();

    pill.innerHTML = '';
    const ico = document.createElement('span');
    ico.className = 'dt-pill-ico';
    ico.textContent = '🧭';
    const txt = document.createElement('span');
    txt.textContent = tr(`功能导览 (${st.idx + 1}/16)`, `Tour (${st.idx + 1}/16)`);
    pill.append(ico, txt);
    if (nDone > 0) {
      const cnt = document.createElement('span');
      cnt.className = 'dt-pill-cnt';
      cnt.textContent = `✓${nDone}`;
      pill.append(cnt);
    }
    const kb = document.createElement('span');
    kb.className = 'dt-pill-key';
    kb.textContent = 'F4';
    pill.append(kb);

    stepPill.textContent = tr(`🧭 第 ${st.idx + 1} / 16 站`, `🧭 Stop ${st.idx + 1} / 16`);
    if (st.done[cur.id]) {
      doneTag.style.display = '';
      doneTag.textContent = tr('✓ 已体验', '✓ Visited');
    } else {
      doneTag.style.display = 'none';
    }

    dirBtn.textContent = tr(`📑 目录 ${drawerOpen ? '▴' : '▾'} (${nDone}/16)`, `📑 Index ${drawerOpen ? '▴' : '▾'} (${nDone}/16)`);
    dirBtn.classList.toggle('on', drawerOpen);

    prevBtn.textContent = tr('← 上一站', '← Prev');
    nextBtn.textContent = tr('下一站 →', 'Next →');

    dotEls.forEach((d, i) => {
      const s = STATIONS[i];
      d.className = `${i === st.idx ? 'on' : ''} ${st.done[s.id] ? 'done' : ''}`.trim();
      d.title = `${i + 1}/16 · ${zh() ? s.zh : s.en}${st.done[s.id] ? ' ✓' : ''}`;
    });
  }

  function renderDrawer() {
    drawer.innerHTML = '';
    const top = document.createElement('div');
    top.className = 'dt-drawer-top';
    const sum = document.createElement('span');
    sum.textContent = tr(`已打卡体验 ${doneCount()} / 16 站`, `Experienced ${doneCount()} / 16 stops`);
    const rst = document.createElement('button');
    rst.type = 'button';
    rst.className = 'dt-reset-link';
    rst.textContent = tr('重置 ✓ 记录', 'Reset ✓');
    rst.onclick = (e) => {
      e.stopPropagation();
      sfx.click && sfx.click();
      st.done = {};
      persist();
      syncChrome();
      renderDrawer();
    };
    top.append(sum, rst);

    const list = document.createElement('div');
    list.className = 'dt-drawer-list';
    STATIONS.forEach((s, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `dt-dir-item ${i === st.idx ? 'cur' : ''}`.trim();
      const num = document.createElement('span');
      num.className = 'dt-dir-num';
      num.textContent = String(i + 1).padStart(2, '0');
      const ttl = document.createElement('span');
      ttl.className = 'dt-dir-ttl';
      ttl.textContent = zh() ? s.zh : s.en;
      const chk = document.createElement('span');
      chk.className = `dt-dir-chk ${st.done[s.id] ? 'on' : ''}`.trim();
      chk.textContent = '✓';
      row.append(num, ttl, chk);
      row.onclick = (e) => {
        e.stopPropagation();
        sfx.click && sfx.click();
        drawerOpen = false;
        drawer.classList.remove('open');
        goToStation(i);
      };
      list.append(row);
    });

    drawer.append(top, list);
  }

  function renderCardBody(animateSwap = false) {
    const paintNow = () => {
      const cur = STATIONS[st.idx] || STATIONS[0];
      body.innerHTML = '';

      const h4 = document.createElement('h4');
      h4.textContent = zh() ? cur.zh : cur.en;

      const desc = document.createElement('p');
      desc.className = 'dt-desc';
      desc.textContent = zh() ? cur.descZh : cur.descEn;

      const tip = document.createElement('div');
      tip.className = 'dt-tip';
      tip.innerHTML = zh() ? cur.tipZh : cur.tipEn;

      body.append(h4, desc, tip);

      if (typeof cur.customControls === 'function') {
        const customBox = document.createElement('div');
        const refreshCustom = () => {
          customBox.innerHTML = '';
          cur.customControls(customBox, refreshCustom);
        };
        refreshCustom();
        body.append(customBox);
      }

      const acts = document.createElement('div');
      acts.className = 'dt-actions';
      for (const act of cur.actions || []) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `tour-btn dt-act ${act.tone || 'sky'}`;
        b.textContent = zh() ? act.zh : act.en;
        b.onclick = (e) => {
          e.stopPropagation();
          sfx.click && sfx.click();
          markDone(cur.id);
          act.run && act.run();
        };
        acts.append(b);
      }
      body.append(acts);
      syncChrome();
      clampPosition();
    };

    if (!animateSwap) {
      paintNow();
      return;
    }
    card.classList.add('swap');
    setTimeout(() => {
      paintNow();
      requestAnimationFrame(() => card.classList.remove('swap'));
    }, 135);
  }

  function goToStation(nextIdx) {
    const target = clamp(nextIdx, 0, STATIONS.length - 1);
    const changed = target !== st.idx;
    st.idx = target;
    persist();
    renderCardBody(changed && st.open);
    if (drawerOpen) renderDrawer();
  }

  function applyOpenState() {
    if (st.open) {
      pill.classList.add('hidden');
      card.classList.remove('hidden');
      requestAnimationFrame(() => {
        card.classList.add('in');
        clampPosition();
      });
    } else {
      card.classList.remove('in');
      card.classList.add('hidden');
      pill.classList.remove('hidden');
      clampPosition();
    }
    syncChrome();
  }

  function setOpen(wantOpen) {
    st.open = !!wantOpen;
    persist();
    if (st.open) renderCardBody(false);
    applyOpenState();
  }

  /* ---------- Dragging & Viewport Clamping ---------- */

  function applyPosToEl(el) {
    if (!st.pos) {
      el.style.left = '14px';
      el.style.bottom = '84px';
      el.style.top = 'auto';
      return;
    }
    el.style.left = `${Math.round(st.pos.x)}px`;
    el.style.top = `${Math.round(st.pos.y)}px`;
    el.style.bottom = 'auto';
  }

  function clampPosition() {
    if (!st.pos) {
      applyPosToEl(pill);
      applyPosToEl(card);
      return;
    }
    const activeEl = st.open ? card : pill;
    const rect = activeEl.getBoundingClientRect();
    const w = rect.width || (st.open ? 376 : 190);
    const h = rect.height || (st.open ? 320 : 36);
    st.pos.x = clamp(st.pos.x, 8, Math.max(8, window.innerWidth - w - 8));
    st.pos.y = clamp(st.pos.y, 8, Math.max(8, window.innerHeight - h - 8));
    applyPosToEl(pill);
    applyPosToEl(card);
  }

  function makeDraggable(handleEl, targetEl, onTap) {
    let dragging = false;
    let moved = false;
    let startX = 0, startY = 0, origX = 0, origY = 0;

    handleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.dt-idx-btn, .dt-min')) return;
      const r = targetEl.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = r.left;
      origY = r.top;
      handleEl.setPointerCapture && handleEl.setPointerCapture(e.pointerId);
    });

    handleEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 5) moved = true;
      if (!moved) return;
      const r = targetEl.getBoundingClientRect();
      st.pos = {
        x: clamp(origX + dx, 8, Math.max(8, window.innerWidth - (r.width || 200) - 8)),
        y: clamp(origY + dy, 8, Math.max(8, window.innerHeight - (r.height || 40) - 8))
      };
      applyPosToEl(pill);
      applyPosToEl(card);
    });

    const finish = (e) => {
      if (!dragging) return;
      dragging = false;
      if (handleEl.releasePointerCapture) {
        try { handleEl.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      if (moved) {
        persist();
      } else if (onTap) {
        onTap(e);
      }
    };
    handleEl.addEventListener('pointerup', finish);
    handleEl.addEventListener('pointercancel', () => { dragging = false; });
  }

  makeDraggable(pill, pill, () => {
    sfx.click && sfx.click();
    if (st.pos) {
      // Expand smoothly anchored near bottom of where the pill was if near lower screen
      const pillBottom = st.pos.y + 36;
      st.pos.y = Math.max(12, pillBottom - 330);
    }
    setOpen(true);
  });
  makeDraggable(head, card, null);

  dirBtn.onclick = (e) => {
    e.stopPropagation();
    sfx.click && sfx.click();
    drawerOpen = !drawerOpen;
    if (drawerOpen) renderDrawer();
    drawer.classList.toggle('open', drawerOpen);
    syncChrome();
    setTimeout(clampPosition, 260);
  };

  minBtn.onclick = (e) => {
    e.stopPropagation();
    sfx.click && sfx.click();
    if (st.pos) {
      const r = card.getBoundingClientRect();
      st.pos.y = clamp(r.bottom - 36, 8, Math.max(8, window.innerHeight - 44));
    }
    setOpen(false);
  };

  window.addEventListener('resize', clampPosition);
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'F4') {
      e.preventDefault();
      sfx.click && sfx.click();
      setOpen(!st.open);
    }
  });

  bus.on('spot-loaded', () => {
    if (active && st.open && st.idx === 10) renderCardBody(false);
  });

  // Initial paint
  renderCardBody(false);
  applyOpenState();

  return {
    open(stepIndex = null) {
      if (!active) return;
      if (stepIndex != null) st.idx = clamp(stepIndex, 0, STATIONS.length - 1);
      setOpen(true);
    },
    toggle() {
      if (!active) return;
      setOpen(!st.open);
    },
    setActive(on) {
      active = !!on;
      root.classList.toggle('off', !active);
      if (!active) ++runSeq;
    }
  };
}
