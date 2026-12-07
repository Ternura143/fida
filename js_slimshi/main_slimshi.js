/* Boot: engine, input, game, interface, and the one frame loop. */

import * as THREE from 'three';
import { createEngine, createInput, bus, clamp, tex } from './core_slimshi.js';
import { createGame } from './game_slimshi.js';
import { createUI } from './ui_slimshi.js';
import { profile, save, isDev } from './profile_slimshi.js';
import { createDevPanel } from './dev_slimshi.js';
import { setSound, initAudio, sfx } from './audio_slimshi.js';
import { createPhoto } from './photo_slimshi.js';
import { createMeta } from './meta_slimshi.js';
import { createMusic } from './music_slimshi.js';
import { preloadScans } from './scan_slimshi.js';
import { customTexStatus, flushCustomTexGPU } from './customtex_slimshi.js';
import { createDexGuide } from './dexguide_slimshi.js';
import { initVercelAnalytics } from './analytics_slimshi.js';

const params = new URLSearchParams(location.search);
if (params.get('lang')) profile.settings.lang = params.get('lang');
const canvas = document.getElementById('gl');
// Pick optimal quality UP FRONT before compiling shaders so we NEVER trigger a mid-gameplay MSAA recompile stall!
function detectInitialQuality() {
  if (params.get('q')) return params.get('q');
  if (profile.settings.quality && profile.settings.quality !== 'auto') return profile.settings.quality;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') || Math.min(window.innerWidth, window.innerHeight) < 620;
  if (mobile) return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  return cores >= 6 ? 'high' : 'medium';
}
const startQuality = detectInitialQuality();
const engine = createEngine(canvas, startQuality);
// fetch every texture up front so a swim never shows untextured black on its first visit
for (const n of ["bark_albedo_slimshi.jpg", "bark_normal_slimshi.jpg", "caustics_slimshi.jpg", "cloudnoise_slimshi.jpg", "concrete_albedo_slimshi.jpg", "concrete_normal_slimshi.jpg", "foam_slimshi.jpg", "grass_albedo_slimshi.jpg", "grass_card_slimshi.png", "grass_normal_slimshi.jpg", "ice_albedo_slimshi.jpg", "ice_normal_slimshi.jpg", "lakebed_albedo_slimshi.jpg", "lakebed_normal_slimshi.jpg", "leaves_autumn_card_slimshi.png", "leaves_card_slimshi.png", "lotus_leaf_slimshi.png", "mud_albedo_slimshi.jpg", "mud_normal_slimshi.jpg", "mud_rough_slimshi.jpg", "pine_card_slimshi.png", "reed_card_slimshi.png", "rock_albedo_slimshi.jpg", "rock_normal_slimshi.jpg", "sand_albedo_slimshi.jpg", "sand_normal_slimshi.jpg", "snow_albedo_slimshi.jpg", "snow_normal_slimshi.jpg", "water_normal_slimshi.jpg", "willow_card_slimshi.png", "wood_albedo_slimshi.jpg", "wood_normal_slimshi.jpg", "wood_rough_slimshi.jpg"]) tex(n, { srgb: !["bark_normal_slimshi.jpg", "caustics_slimshi.jpg", "cloudnoise_slimshi.jpg", "concrete_normal_slimshi.jpg", "foam_slimshi.jpg", "grass_normal_slimshi.jpg", "ice_normal_slimshi.jpg", "lakebed_normal_slimshi.jpg", "mud_normal_slimshi.jpg", "mud_rough_slimshi.jpg", "rock_normal_slimshi.jpg", "sand_normal_slimshi.jpg", "snow_normal_slimshi.jpg", "water_normal_slimshi.jpg", "wood_normal_slimshi.jpg", "wood_rough_slimshi.jpg"].includes(n) });
// scanned models load in parallel with the textures; places are built once they are in
const scansIn = preloadScans();
const input = createInput(canvas);
const game = createGame(engine, input);
const ui = createUI(game, engine);
// modes reach the review desk through the game (a baitcaster's bird's nest is picked out there)
game.ui = ui;
let devPanel = isDev ? createDevPanel(game, ui, engine) : null;
bus.on('play-mode-changed', (on) => {
  if (on && !devPanel) devPanel = createDevPanel(game, ui, engine);
  if (devPanel && devPanel.setActive) devPanel.setActive(on);
});
const photo = createPhoto(game, engine, ui);
ui.photo = photo;
const meta = createMeta(game, ui);
ui.meta = meta;
initVercelAnalytics(game);
const dexGuide = createDexGuide(game, ui);
ui.dex = dexGuide.open;
const music = createMusic();
music.on = profile.settings.music !== false;
ui.music = music;
bus.on('landed', (c) => { if (c && c.kind === 'fish') music.win(); });
setSound(profile.settings.sound, profile.settings.volume);

// loading: textures report through three's default manager
let loadedOnce = false;
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => ui.bootProgress(total ? loaded / total : 1);
THREE.DefaultLoadingManager.onLoad = () => { loadedOnce = true; };

// a live world behind the title screen
await scansIn;
game.load(params.get('spot') || profile.lastSpot || 'reservoir', params.get('mode') || profile.lastMode || 'tai');
game.state = 'idle';

const firstGesture = () => { initAudio(); window.removeEventListener('pointerdown', firstGesture); window.removeEventListener('keydown', firstGesture); };
window.addEventListener('pointerdown', firstGesture);
window.addEventListener('keydown', firstGesture);

const manual = params.has('manual');
let last = performance.now();
const bootStartAt = performance.now();
let frames = 0, bootShown = true, bootSmoothStreak = 0, bootSweepIdx = 0;
const BOOT_YAW_SWEEP = [-0.68, 0.68, -0.28, 0.28, 0];
const BOOT_CUSTOM_TARGET = 40;
const BOOT_MIN_MS = 1500;
const BOOT_SOFT_MS = 2600;
const BOOT_HARD_MS = 3000;
const BOOT_FAILSAFE_MS = 14000;
let autoT = 0, autoN = 0, autoSum = 0, autoWorkSum = 0, autoCooldown = 0;
const isAutoQuality = () => profile.settings.quality === 'auto' && !params.has('q');
bus.on('quality', () => { autoT = 0; autoN = 0; autoSum = 0; autoWorkSum = 0; });

function customReadyForBoot(ct, bootElapsed) {
  if (!ct || ct.ready) return true;
  const total = Math.max(0, ct.total || 0);
  if (total <= 0) return bootElapsed >= 600;
  const target = Math.min(BOOT_CUSTOM_TARGET, total);
  const softTarget = Math.min(total, Math.max(8, Math.ceil(target * 0.5)));
  return ct.done >= target || (bootElapsed >= BOOT_SOFT_MS && ct.done >= softTarget);
}

function warmupReadyForBoot(wst, bootElapsed) {
  if (!wst || wst.ready) return true;
  const total = Math.max(0, wst.looksTotal || 0);
  if (total <= 0) return bootElapsed >= BOOT_SOFT_MS;
  return (wst.looksDone || 0) >= Math.min(4, total) || bootElapsed >= BOOT_SOFT_MS;
}

function frame(now, fixedDt = null, draw = true) {
  const rawDt = (now - last) / 1000;
  const dt = fixedDt != null ? fixedDt : Math.min(0.05, Math.max(0.0005, rawDt));
  last = now;
  const t0 = performance.now();
  const bootElapsed = now - bootStartAt;

  flushCustomTexGPU(engine.renderer, bootShown ? 14 : 4);
  if (game.warmup && !game.warmup.status.ready) {
    const passes = bootShown ? 5 : 1;
    const stepDt = bootShown ? 0.005 : 0.003;
    for (let i = 0; i < passes && !game.warmup.status.ready; i++) game.warmup.update(stepDt);
  }

  if (bootShown) {
    game.warmingCurtain = true;
    const ct = customTexStatus();
    const wst = game.warmup && game.warmup.status;
    const customBootReady = customReadyForBoot(ct, bootElapsed);
    const warmBootReady = warmupReadyForBoot(wst, bootElapsed);
    const customTarget = ct.total > 0 ? Math.min(BOOT_CUSTOM_TARGET, ct.total) : 0;
    const customBootFrac = ct.ready ? 1 : customTarget > 0 ? clamp(ct.done / customTarget, 0, 0.96) : clamp(bootElapsed / BOOT_SOFT_MS, 0.45, 1);
    const warmBootTarget = wst && wst.looksTotal > 0 ? Math.min(4, wst.looksTotal) : 0;
    const warmBootFrac = !wst ? 1 : wst.ready ? 1 : warmBootTarget > 0 ? clamp(wst.looksDone / warmBootTarget, 0, 0.92) : clamp(bootElapsed / BOOT_SOFT_MS, 0.5, 1);
    const warmLabelTotal = Math.max(1, warmBootTarget || (wst && wst.looksTotal) || 1);
    const baseDone = loadedOnce ? 1 : 0.45;
    if (loadedOnce && customBootReady && warmBootReady && bootSweepIdx < BOOT_YAW_SWEEP.length) {
      game.preBakeYaw = BOOT_YAW_SWEEP[bootSweepIdx++];
      engine.renderer.shadowMap.needsUpdate = true;
    } else {
      game.preBakeYaw = null;
    }
    const sweepFrac = bootSweepIdx / BOOT_YAW_SWEEP.length;
    const overall = clamp(baseDone * 0.25 + customBootFrac * 0.30 + warmBootFrac * 0.30 + sweepFrac * 0.15, 0.05, 0.99);
    if (ui.bootDetail) {
      if (!loadedOnce) ui.bootDetail(overall, '正在载入核心场景资源…', 'Loading core scene assets…');
      else if (!customBootReady) ui.bootDetail(overall, `正在预热首屏高清材质 (${ct.done}/${Math.max(1, customTarget || ct.total)})…`, `Warming launch textures (${ct.done}/${Math.max(1, customTarget || ct.total)})…`);
      else if (wst && !warmBootReady) ui.bootDetail(overall, `正在预编译首屏鱼群与水体管线 (${wst.looksDone}/${warmLabelTotal})…`, `Compiling launch shaders & fish (${wst.looksDone}/${warmLabelTotal})…`);
      else if (!ct.ready) ui.bootDetail(overall, `核心已就绪，剩余高清贴图后台流式上传 (${ct.done}/${Math.max(1, ct.total)})…`, `Core ready; streaming optional HD textures in background (${ct.done}/${Math.max(1, ct.total)})…`);
      else ui.bootDetail(overall, '正在执行全视角帧缓冲稳帧校验…', 'Stabilizing full-viewport framebuffers…');
    }
  }

  game.update(dt);
  engine.renderer.info.autoReset = false;
  if (draw) { engine.renderer.info.reset(); game.render(); }
  ui.update(dt);
  meta.update(dt);
  music.update(dt, game);
  if (devPanel) devPanel.update(dt);
  input.endFrame();
  const workMs = performance.now() - t0;
  engine.sample(workMs);
  frames++;

  if (bootShown) {
    const ct = customTexStatus();
    const wst = game.warmup && game.warmup.status;
    const customBootReady = customReadyForBoot(ct, bootElapsed);
    const warmBootReady = warmupReadyForBoot(wst, bootElapsed);
    const bootCanExit = loadedOnce && customBootReady && warmBootReady && (bootSweepIdx >= BOOT_YAW_SWEEP.length || bootElapsed >= BOOT_SOFT_MS);
    if (bootCanExit && workMs < 25) bootSmoothStreak++;
    else if (bootCanExit) bootSmoothStreak = Math.max(0, bootSmoothStreak - 1);
    if ((bootCanExit && bootElapsed >= BOOT_MIN_MS && bootSmoothStreak >= 3) || (loadedOnce && bootElapsed >= BOOT_HARD_MS) || bootElapsed > BOOT_FAILSAFE_MS || manual) {
      bootShown = false;
      game.warmingCurtain = false;
      game.preBakeYaw = null;
      ui.hideBoot();
      if (params.has('go')) ui.go(params.get('spot') || 'reservoir', params.get('mode') || 'tai');
      else ui.title();
    }
  }

  // Downward-only safety governor during active play: NEVER upgrade MSAA mid-play (which would recompile all shaders & hitch!)
  if (isAutoQuality() && !bootShown && !game.warmingCurtain && fixedDt == null && !document.hidden && rawDt < 0.25) {
    if (autoCooldown > 0) autoCooldown -= dt;
    else if (game.state === 'play') {
      autoT += dt; autoN++; autoSum += dt; autoWorkSum += workMs;
      if (autoT >= 3.0 && autoN >= 45) {
        const avgDt = autoSum / autoN;
        const avgWork = autoWorkSum / autoN;
        const cur = engine.quality.name;
        autoT = 0; autoN = 0; autoSum = 0; autoWorkSum = 0;
        if (avgDt > 0.028 || avgWork > 21) {
          if (cur === 'high') { engine.setQuality('medium'); autoCooldown = 14; }
          else if (cur === 'medium' && (avgDt > 0.034 || avgWork > 25)) { engine.setQuality('low'); autoCooldown = 16; }
        }
      }
    }
  }
  if (!manual) requestAnimationFrame(frame);
}
if (!manual) requestAnimationFrame(frame);

/* A handle for scripted play-testing. */
window.__fida = {
  engine, game, ui, profile, input, THREE, bus, photo, meta, music, sfx,
  step(n = 1, dt = 1 / 30) {
    const out = [];
    for (let i = 0; i < n; i++) { const a = performance.now(); frame(a, dt); out.push(Math.round(performance.now() - a)); }
    return out;
  },
  /* simulate n frames without drawing, then draw one */
  sim(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) frame(performance.now(), dt, i === n - 1); return this.state(); },
  tick(dt = 1 / 30) { frame(performance.now(), dt, false); },
  forceBite() { const m = game.mode; if (m) { m.nextBiteIn = 0; m.nextFollow = 0; } return true; },
  /* drive the same input object the game reads */
  hold(on) { if (on) { input.down = true; input.pressed = true; } else { input.down = false; input.released = true; } },
  aim(nx, ny) { input.nx = nx; input.ny = ny; },
  key(code) { input.keyPressed.add(code); },
  state() {
    const m = game.mode;
    return {
      screen: ui.screen && ui.screen.id, state: game.state, mode: game.modeId, spot: game.spotDef && game.spotDef.id,
      rig: m && m.state, signal: m && m.signal && m.signal.type, pending: m && m.pending && (m.pending.id || m.pending.kind),
      fight: m && m.fight ? { t: +m.fight.tension.toFixed(2), s: +m.fight.stamina.toFixed(2), d: +m.fight.dist.toFixed(2), canLand: m.fight.canLand, b: m.fight.behaviour, line: m.fight.lineKg } : null,
      segs: m && m.visibleSegs, coins: profile.coins, chum: profile.chum, reviews: profile.reviews, quality: engine.quality.name
    };
  }
};
