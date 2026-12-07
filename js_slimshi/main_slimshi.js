/* Boot: engine, input, game, interface, and the one frame loop. */

import * as THREE from 'three';
import './appbridge_slimshi.js';
import { createEngine, createInput, bus, clamp, tex } from './core_slimshi.js';
import { createGame } from './game_slimshi.js';
import { createUI } from './ui_slimshi.js';
import { profile, save, isDev } from './profile_slimshi.js';
import { setSound, initAudio, sfx } from './audio_slimshi.js';
import { preloadScansForSpot, queueIdleScanWarmup } from './scan_slimshi.js';
import {
  customTexStatus,
  flushCustomTexGPU,
  flushCustomTexDecodeWork,
  setCustomTexMutationDefer,
  flushDeferredCustomTexMutations,
  setCustomTexPerfHints
} from './customtex_slimshi.js';
import { setFishAssetMutationDefer, flushDeferredFishAssetWork, setFishPerfHints } from './fish_slimshi.js';
import { installQualityAdvisor } from './quality_advisor_slimshi.js';

const params = new URLSearchParams(location.search);
if (params.get('lang')) profile.settings.lang = params.get('lang');
const markBootPhase = (phase) => {
  if (typeof window === 'undefined') return;
  window.__fidaBootPhase = phase;
  const boot = document.querySelector('[data-boot-stub-slimshi]');
  if (boot) {
    boot.setAttribute('data-phase', phase);
    boot.innerHTML = `正在预热钓场与渔具细节...<small>${phase}</small>`;
  }
};
const idleYield = () => new Promise((resolve) => setTimeout(resolve, 0));
markBootPhase('module-start');
const canvas = document.getElementById('gl');
const initialSpot = params.get('spot') || profile.lastSpot || 'reservoir';
const initialMode = params.get('mode') || profile.lastMode || 'tai';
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
markBootPhase('quality-picked');
const engine = createEngine(canvas, startQuality);
markBootPhase('engine-ready');
function coarseMobileViewport() {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) return true;
  } catch (_) { /* ignore */ }
  return Math.min(window.innerWidth || 0, window.innerHeight || 0) < 760;
}
function syncPerfHints() {
  const q = engine.quality || {};
  const fastPath = !!(q.fastPath || q.name === 'low');
  const mobile = coarseMobileViewport();
  setCustomTexPerfHints({ mobile, fastPath });
  setFishPerfHints({ mobile, fastPath, software: !!(engine.gpuProfile && engine.gpuProfile.isSoftware) });
}
syncPerfHints();
// fetch every texture up front so a swim never shows untextured black on its first visit
for (const n of ["bark_albedo_slimshi.jpg", "bark_normal_slimshi.jpg", "caustics_slimshi.jpg", "cloudnoise_slimshi.jpg", "concrete_albedo_slimshi.jpg", "concrete_normal_slimshi.jpg", "foam_slimshi.jpg", "grass_albedo_slimshi.jpg", "grass_card_slimshi.png", "grass_normal_slimshi.jpg", "ice_albedo_slimshi.jpg", "ice_normal_slimshi.jpg", "lakebed_albedo_slimshi.jpg", "lakebed_normal_slimshi.jpg", "leaves_autumn_card_slimshi.png", "leaves_card_slimshi.png", "lotus_leaf_slimshi.png", "mud_albedo_slimshi.jpg", "mud_normal_slimshi.jpg", "mud_rough_slimshi.jpg", "pine_card_slimshi.png", "reed_card_slimshi.png", "rock_albedo_slimshi.jpg", "rock_normal_slimshi.jpg", "sand_albedo_slimshi.jpg", "sand_normal_slimshi.jpg", "snow_albedo_slimshi.jpg", "snow_normal_slimshi.jpg", "water_normal_slimshi.jpg", "willow_card_slimshi.png", "wood_albedo_slimshi.jpg", "wood_normal_slimshi.jpg", "wood_rough_slimshi.jpg"]) tex(n, { srgb: !["bark_normal_slimshi.jpg", "caustics_slimshi.jpg", "cloudnoise_slimshi.jpg", "concrete_normal_slimshi.jpg", "foam_slimshi.jpg", "grass_normal_slimshi.jpg", "ice_normal_slimshi.jpg", "lakebed_normal_slimshi.jpg", "mud_normal_slimshi.jpg", "mud_rough_slimshi.jpg", "rock_normal_slimshi.jpg", "sand_normal_slimshi.jpg", "snow_normal_slimshi.jpg", "water_normal_slimshi.jpg", "wood_normal_slimshi.jpg", "wood_rough_slimshi.jpg"].includes(n) });
// only pull the launch swim's scans up front; the rest stream in behind the curtain or on idle.
// Kick off the launch spot scan stream early, but never block module evaluation on it.
// The boot curtain already waits on `game.scanWarmStatus.ready`, so software renderers can
// reach frame 0 quality detection immediately instead of stalling DOMContentLoaded.
preloadScansForSpot(initialSpot).catch(() => null);
const input = createInput(canvas);
markBootPhase('input-ready');
const game = createGame(engine, input);
markBootPhase('game-ready');
const ui = createUI(game, engine);
markBootPhase('ui-ready');
const qualityAdvisor = installQualityAdvisor({ engine, game, ui });
// modes reach the review desk through the game (a baitcaster's bird's nest is picked out there)
game.ui = ui;
game.qualityAdvisor = qualityAdvisor;
ui.qualityAdvisor = qualityAdvisor;
markBootPhase('advisor-ready');
let createDevPanelFactory = null;
let devPanel = null;
let photo = null;
let meta = { update() {}, open() {}, tourList() {} };
let music = { on: profile.settings.music !== false, update() {}, win() {} };
ui.photo = photo;
ui.meta = meta;
ui.music = music;
ui.dex = () => null;
async function ensureDevPanel(active = false) {
  if (!isDev && !active) return null;
  if (!createDevPanelFactory) {
    const mod = await import('./dev_slimshi.js');
    createDevPanelFactory = mod.createDevPanel || null;
  }
  if (!devPanel && createDevPanelFactory) devPanel = createDevPanelFactory(game, ui, engine);
  if (devPanel && devPanel.setActive) devPanel.setActive(active);
  return devPanel;
}
bus.on('play-mode-changed', (on) => {
  if (on) void ensureDevPanel(true);
  else if (devPanel && devPanel.setActive) devPanel.setActive(false);
});
bus.on('landed', (c) => { if (c && c.kind === 'fish') music.win(); });
setSound(profile.settings.sound, profile.settings.volume);

async function loadOptionalSystems() {
  markBootPhase('optional-start');
  await idleYield();
  import('./fishloader_slimshi.js').catch(() => null);
  import('./gyotaku_slimshi.js').catch(() => null);
  const [photoMod, metaMod, musicMod, dexMod] = await Promise.all([
    import('./photo_slimshi.js'),
    import('./meta_slimshi.js'),
    import('./music_slimshi.js'),
    import('./dexguide_slimshi.js')
  ]);
  markBootPhase('optional-ui');
  photo = photoMod.createPhoto(game, engine, ui);
  ui.photo = photo;
  meta = metaMod.createMeta(game, ui);
  ui.meta = meta;
  const liveMusic = musicMod.createMusic();
  liveMusic.on = profile.settings.music !== false;
  music = liveMusic;
  ui.music = music;
  const dexGuide = dexMod.createDexGuide(game, ui);
  ui.dex = dexGuide.open;
  if (typeof window !== 'undefined' && window.__fida) {
    window.__fida.photo = photo;
    window.__fida.meta = meta;
    window.__fida.music = music;
  }
  await idleYield();
  import('./analytics_slimshi.js').then(({ initVercelAnalytics }) => initVercelAnalytics(game)).catch(() => null);
  if (isDev) void ensureDevPanel(false);
  setTimeout(() => {
    import('./social_slimshi.js').catch(() => null);
  }, 0);
  markBootPhase('optional-done');
}

// loading: textures report through three's default manager
let loadedOnce = false;
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => ui.bootProgress(total ? loaded / total : 1);
THREE.DefaultLoadingManager.onLoad = () => { loadedOnce = true; };

// a live world behind the title screen
function bootInitialSpot() {
  if (bootInitialSpot.done) return;
  bootInitialSpot.done = true;
  markBootPhase('spot-load-start');
  game.load(initialSpot, initialMode);
  game.state = 'idle';
  if (ui.primeSpotThumbs) ui.primeSpotThumbs(initialSpot);
  queueIdleScanWarmup(initialSpot);
  markBootPhase('spot-load-done');
}
setTimeout(bootInitialSpot, 0);
bus.on('spot-loaded', ({ spot }) => {
  if (spot && spot.id) queueIdleScanWarmup(spot.id);
});

const firstGesture = () => { initAudio(); window.removeEventListener('pointerdown', firstGesture); window.removeEventListener('keydown', firstGesture); };
window.addEventListener('pointerdown', firstGesture);
window.addEventListener('keydown', firstGesture);

const manual = params.has('manual');
let last = performance.now();
const bootStartAt = performance.now();
let frames = 0, bootShown = true, bootSmoothStreak = 0, bootSweepIdx = 0;
const BOOT_YAW_SWEEP = [-0.68, 0.68, -0.28, 0.28, 0];
const BOOT_MIN_MS = 1500;
const BOOT_SOFT_MS = 2600;
const BOOT_HARD_MS = 28000;
let autoT = 0, autoN = 0, autoSum = 0, autoWorkSum = 0, autoCooldown = 0;
let curtainProbeT = 0, curtainProbeN = 0, curtainProbeWork = 0, curtainProbeLocked = false, curtainGatePrev = true;
const isAutoQuality = () => profile.settings.quality === 'auto' && !params.has('q');
bus.on('quality', () => {
  syncPerfHints();
  autoT = 0; autoN = 0; autoSum = 0; autoWorkSum = 0;
  curtainProbeT = 0; curtainProbeN = 0; curtainProbeWork = 0; curtainProbeLocked = false;
});
window.addEventListener('resize', syncPerfHints, { passive: true });

function customReadyForBoot(ct, bootElapsed) {
  void bootElapsed;
  return !ct || !!ct.ready;
}

function warmupReadyForBoot(wst, bootElapsed) {
  void bootElapsed;
  return !wst || !!wst.ready;
}

function thumbsReadyForBoot() {
  return !ui.thumbsReady || ui.thumbsReady();
}

function scansReadyForBoot(scanStatus) {
  return !scanStatus || scanStatus.ready !== false;
}

function frame(now, fixedDt = null, draw = true) {
  const rawDt = (now - last) / 1000;
  const dt = fixedDt != null ? fixedDt : Math.min(0.05, Math.max(0.0005, rawDt));
  last = now;
  const t0 = performance.now();
  const bootElapsed = now - bootStartAt;
  const scanWarmReady = scansReadyForBoot(game.scanWarmStatus);

  if (!bootShown && game.warmup) game.warmingCurtain = !(game.warmup.status.ready && scanWarmReady);
  const warmGate = bootShown || game.warmingCurtain;
  if (warmGate !== curtainGatePrev) {
    curtainGatePrev = warmGate;
    curtainProbeT = 0; curtainProbeN = 0; curtainProbeWork = 0; curtainProbeLocked = false;
  }
  const deferRuntimeMutations = !warmGate && (game.state === 'play' || game.state === 'reveal');
  setCustomTexMutationDefer(deferRuntimeMutations);
  setFishAssetMutationDefer(deferRuntimeMutations);
  flushCustomTexDecodeWork({ budgetMs: warmGate ? 7 : 2.2, maxTasks: warmGate ? 6 : 1 });
  if (warmGate) {
    flushDeferredFishAssetWork({ budgetMs: 8, maxTasks: 12 });
    flushDeferredCustomTexMutations(24);
  } else {
    flushDeferredFishAssetWork({ budgetMs: 2.5, maxTasks: 2 });
    flushDeferredCustomTexMutations(4);
  }
  flushCustomTexGPU(engine.renderer, warmGate ? 24 : 4);
  if (game.warmup && !game.warmup.status.ready) {
    const passes = warmGate ? 12 : 1;
    const stepDt = warmGate ? 0.0065 : 0.003;
    for (let i = 0; i < passes && !game.warmup.status.ready; i++) game.warmup.update(stepDt);
  }

  if (bootShown) {
    game.warmingCurtain = true;
    const ct = customTexStatus();
    const wst = game.warmup && game.warmup.status;
    const scanBootReady = scansReadyForBoot(game.scanWarmStatus);
    const tw = ui.thumbWarmState || { total: 0, done: 0, ready: true };
    const customBootReady = customReadyForBoot(ct, bootElapsed);
    const warmBootReady = warmupReadyForBoot(wst, bootElapsed);
    const thumbBootReady = thumbsReadyForBoot();
    const scanBootFrac = scanBootReady ? 1 : 0.22;
    const customBootFrac = ct.ready ? 1 : (ct.total > 0 ? clamp(ct.done / ct.total, 0, 0.98) : clamp(bootElapsed / BOOT_SOFT_MS, 0.25, 0.9));
    const warmBootFrac = !wst ? 1 : wst.ready ? 1 : (wst.looksTotal > 0 ? clamp(wst.looksDone / wst.looksTotal, 0, 0.96) : clamp(bootElapsed / BOOT_SOFT_MS, 0.2, 0.9));
    const thumbBootFrac = tw.ready ? 1 : (tw.total > 0 ? clamp(tw.done / tw.total, 0, 0.98) : 1);
    const baseDone = loadedOnce ? 1 : 0.45;
    if (loadedOnce && scanBootReady && customBootReady && warmBootReady && thumbBootReady && bootSweepIdx < BOOT_YAW_SWEEP.length) {
      game.preBakeYaw = BOOT_YAW_SWEEP[bootSweepIdx++];
      engine.renderer.shadowMap.needsUpdate = true;
    } else {
      game.preBakeYaw = null;
    }
    const sweepFrac = bootSweepIdx / BOOT_YAW_SWEEP.length;
    const overall = clamp(baseDone * 0.18 + scanBootFrac * 0.14 + customBootFrac * 0.22 + warmBootFrac * 0.23 + thumbBootFrac * 0.10 + sweepFrac * 0.13, 0.05, 0.99);
    if (ui.bootDetail) {
      if (!loadedOnce) ui.bootDetail(overall, '正在载入核心场景资源…', 'Loading core scene assets…');
      else if (!scanBootReady) ui.bootDetail(overall, '正在按当前钓场预载实景扫描件…', 'Streaming current spot scan set…');
      else if (!customBootReady) ui.bootDetail(overall, `正在预热首屏高清材质 (${ct.done}/${Math.max(1, ct.total)})…`, `Warming launch textures (${ct.done}/${Math.max(1, ct.total)})…`);
      else if (wst && !warmBootReady && wst.stage === 'live-bake') ui.bootDetail(overall, '正在执行真管线实景预烘焙…', 'Running true live-pipeline bake…');
      else if (wst && !warmBootReady) ui.bootDetail(overall, `正在预编译首屏鱼池与展台管线 (${wst.looksDone}/${Math.max(1, wst.looksTotal)})…`, `Compiling launch fish pools & reveal shaders (${wst.looksDone}/${Math.max(1, wst.looksTotal)})…`);
      else if (!thumbBootReady) ui.bootDetail(overall, `正在预载鱼类缩略图 (${tw.done}/${Math.max(1, tw.total)})…`, `Preloading fish thumbnails (${tw.done}/${Math.max(1, tw.total)})…`);
      else ui.bootDetail(overall, '正在执行全视角帧缓冲稳帧校验…', 'Stabilizing full-viewport framebuffers…');
    }
  }

  game.update(dt);
  engine.renderer.info.autoReset = false;
  if (draw) {
    const armedLiveBake = !!(game.warmup && game.warmup.beginLiveBakeFrame && game.warmup.beginLiveBakeFrame());
    engine.renderer.info.reset();
    try {
      game.render();
    } finally {
      if (armedLiveBake && game.warmup && game.warmup.endLiveBakeFrame) game.warmup.endLiveBakeFrame();
    }
  }
  ui.update(dt);
  meta.update(dt);
  music.update(dt, game);
  if (devPanel) devPanel.update(dt);
  input.endFrame();
  const workMs = performance.now() - t0;
  engine.sample(workMs);
  frames++;

  if (isAutoQuality() && warmGate && fixedDt == null && !document.hidden) {
    curtainProbeT += dt;
    curtainProbeN++;
    curtainProbeWork += workMs;
    if (!curtainProbeLocked && curtainProbeT >= 1.4 && curtainProbeN >= 18) {
      const avgWork = curtainProbeWork / curtainProbeN;
      const cur = engine.quality.name;
      curtainProbeT = 0; curtainProbeN = 0; curtainProbeWork = 0;
      if (cur === 'high' && avgWork > 23) {
        bootSweepIdx = 0;
        bootSmoothStreak = 0;
        engine.setQuality('medium');
      } else if (cur === 'medium' && avgWork > 29) {
        bootSweepIdx = 0;
        bootSmoothStreak = 0;
        engine.setQuality('low');
      } else {
        curtainProbeLocked = true;
      }
    }
  }

  if (bootShown) {
    const ct = customTexStatus();
    const wst = game.warmup && game.warmup.status;
    const scanBootReady = scansReadyForBoot(game.scanWarmStatus);
    const customBootReady = customReadyForBoot(ct, bootElapsed);
    const warmBootReady = warmupReadyForBoot(wst, bootElapsed);
    const thumbBootReady = thumbsReadyForBoot();
    const bootCanExit = loadedOnce && scanBootReady && customBootReady && warmBootReady && thumbBootReady && bootSweepIdx >= BOOT_YAW_SWEEP.length;
    if (bootCanExit && workMs < 25) bootSmoothStreak++;
    else if (bootCanExit) bootSmoothStreak = Math.max(0, bootSmoothStreak - 1);
    if ((bootCanExit && bootElapsed >= BOOT_MIN_MS && bootSmoothStreak >= 3) || (bootCanExit && bootElapsed >= BOOT_HARD_MS) || manual) {
      bootShown = false;
      game.warmingCurtain = false;
      game.preBakeYaw = null;
      ui.hideBoot();
      if (params.has('go')) ui.go(params.get('spot') || 'reservoir', params.get('mode') || 'tai');
      else ui.title();
    }
  }

  // During play we only touch zero-recompile knobs (reflection / shadow refresh cadence), never MSAA/composer quality.
  if (isAutoQuality() && !bootShown && !game.warmingCurtain && fixedDt == null && !document.hidden && rawDt < 0.25) {
    if (autoCooldown > 0) autoCooldown -= dt;
    else if (game.state === 'play' && game.applyRuntimePerfGuard) {
      autoT += dt; autoN++; autoSum += dt; autoWorkSum += workMs;
      if (autoT >= 3.0 && autoN >= 45) {
        const avgDt = autoSum / autoN;
        const avgWork = autoWorkSum / autoN;
        autoT = 0; autoN = 0; autoSum = 0; autoWorkSum = 0;
        game.applyRuntimePerfGuard(avgDt, avgWork);
        autoCooldown = 10;
      }
    }
  } else if (game.applyRuntimePerfGuard && game.perfGuardLevel) {
    game.applyRuntimePerfGuard(0.016, 12);
  }
  if (!manual) requestAnimationFrame(frame);
}
if (!manual) requestAnimationFrame(frame);

/* A handle for scripted play-testing. */
markBootPhase('exports-ready');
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
setTimeout(() => {
  void loadOptionalSystems();
}, 0);
