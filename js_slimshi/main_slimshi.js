/* Boot: engine, input, game, interface, and the one frame loop. */

import * as THREE from 'three';
import './appbridge_slimshi.js';

if (typeof SVGElement !== 'undefined') {
  const svgClsDesc = Object.getOwnPropertyDescriptor(SVGElement.prototype, 'className');
  if (svgClsDesc && svgClsDesc.configurable && typeof svgClsDesc.get === 'function' && !svgClsDesc.set) {
    Object.defineProperty(SVGElement.prototype, 'className', {
      configurable: true,
      enumerable: svgClsDesc.enumerable,
      get: svgClsDesc.get,
      set(v) { this.setAttribute('class', v == null ? '' : String(v)); }
    });
  }
}
import { createEngine, createFrameGate, createInput, bus, clamp } from './core_slimshi.js';
import { createGame } from './game_slimshi.js';
import { createUI } from './ui_slimshi.js';
import { profile, save, isDev } from './profile_slimshi.js';
import { setSound, initAudio, sfx } from './audio_slimshi.js';
import {
  flushCustomTexGPU,
  flushCustomTexDecodeWork,
  setCustomTexMutationDefer,
  flushDeferredCustomTexMutations,
  setCustomTexPerfHints
} from './customtex_slimshi.js';
import { setFishAssetMutationDefer, flushDeferredFishAssetWork, setFishPerfHints } from './fish_slimshi.js';
import { installQualityAdvisor } from './quality_advisor_slimshi.js';
import { showCuteSceneLoader } from './fishloader_slimshi.js';

const params = new URLSearchParams(location.search);
if (params.get('lang')) profile.settings.lang = params.get('lang');
const qOverride = params.get('q');
if (qOverride === 'low' || qOverride === 'medium' || qOverride === 'high' || qOverride === 'auto') {
  profile.settings.quality = qOverride;
}
const markBootPhase = (phase) => {
  if (window.__fidaBootPhase === 'boot-done') return;
  window.__fidaBootPhase = phase;
  if (typeof window.__fidaNotifyBootPhase === 'function') {
    window.__fidaNotifyBootPhase(phase);
  }
  if (document.getElementById('boot')) {
    document.querySelectorAll('[data-boot-stub-slimshi]').forEach((el) => el.remove());
    return;
  }
  const boot = document.querySelector('[data-boot-stub-slimshi]');
  if (boot) boot.setAttribute('data-phase', phase);
};
markBootPhase('module-start');
const canvas = document.getElementById('gl');
const initialSpot = params.get('spot') || profile.lastSpot || 'reservoir';
const initialMode = params.get('mode') || profile.lastMode || 'tai';
// Pick optimal quality UP FRONT before compiling shaders so we NEVER trigger a mid-gameplay MSAA recompile stall!
// When quality === 'auto' (and no ?q=), default to 'medium' (均衡丝滑) so first-time entry is silky 60fps out of the box.
function detectInitialQuality() {
  if (params.get('q')) return params.get('q');
  if (profile.settings.quality && profile.settings.quality !== 'auto') return profile.settings.quality;
  return 'medium';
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

let dexGuideRef = null;
const fallbackDex = ui.dex;
let meta = {
  update() {},
  open(...args) {
    const zh = profile.settings.lang !== 'en';
    void showCuteSceneLoader({
      id: 'meta-open',
      blockWhilePending: true,
      title: zh ? '正在展开悬赏卷轴 · 点验今日目标…' : 'Unfolding Quest Scroll & Daily Goals…',
      subtitle: zh ? '正在载入垂钓悬赏与任务进度' : 'Loading angling quests',
      kicker: 'ANGLING QUESTS',
      minMs: 260
    }, async () => {
      if (await loadFeature('meta', true)) meta.open(...args);
    });
  },
  tourList() { return false; }
};
let music = {
  on: profile.settings.music !== false,
  update() {},
  win() {},
  setOn(on) {
    this.on = on;
    void loadFeature('music', true);
  },
};
ui.photo = {
  async toggle(on) {
    if (await loadFeature('photo', true)) photo.toggle(on);
  },
};
ui.meta = meta;
ui.music = music;
ui.dex = (initialOpts = null) => {
  const zh = profile.settings.lang !== 'en';
  void showCuteSceneLoader({
    id: 'dex-lazy',
    blockWhilePending: true,
    title: zh ? '正在翻阅水墨鱼谱 · 唤醒 3D 鱼模…' : 'Opening Song-Ink Fish Guide · Waking 3D Specimen…',
    subtitle: zh ? '正在载入垂钓博物志与鱼拓卷轴' : 'Loading Naturalist Field Guide modules',
    kicker: 'NATURALIST COMPENDIUM',
    minMs: 280
  }, async () => {
    if (await loadFeature('dex', true)) dexGuideRef.open(initialOpts);
    else fallbackDex();
  });
  return null;
};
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

const featureLoads = new Map();
const featureAttempts = new Map();
const features = {
  photo(mod) {
    photo = mod.createPhoto(game, engine, ui);
    ui.photo = photo;
    window.__fida.photo = photo;
  },
  dex(mod) {
    dexGuideRef = mod.createDexGuide(game, ui);
    ui.dex = dexGuideRef.open;
  },
  music(mod) {
    music = ui.music = mod.createMusic();
    music.on = profile.settings.music !== false;
    window.__fida.music = music;
  },
  meta(mod) {
    const rawMeta = mod.createMeta(game, ui);
    rawMeta.__live = true;
    meta = rawMeta;
    ui.meta = meta;
    window.__fida.meta = meta;
  }
};

function loadFeature(name, interactive = false) {
  if (!featureLoads.has(name)) {
    const attempt = featureAttempts.get(name) || 0;
    const file = name === 'dex' ? 'dexguide' : name;
    const url = './' + file + '_slimshi.js' + (attempt ? '?retry=' + attempt : '');
    const loading = import(url).then((mod) => {
      features[name](mod);
      return true;
    }).catch((err) => {
      featureLoads.delete(name);
      featureAttempts.set(name, attempt + 1);
      console.warn(err);
      return false;
    });
    featureLoads.set(name, loading);
  }
  const loading = featureLoads.get(name);
  if (interactive) {
    loading.then((ok) => {
      if (!ok) {
        ui.toast(profile.settings.lang === 'en' ?
            'Could not load. Tap again to retry.' : '载入失败，可以再次点开重试。');
      }
    });
  }
  return loading;
}

// loading: textures report through three's default manager
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => ui.bootProgress(total ? loaded / total : 1);

const directGo = params.has('go');
if (directGo) {
  markBootPhase('spot-load-start');
  game.load(initialSpot, initialMode);
  game.state = 'idle';
  ui.primeSpotThumbs(initialSpot);
  markBootPhase('spot-load-done');
}

const firstGesture = () => { initAudio(); window.removeEventListener('pointerdown', firstGesture); window.removeEventListener('keydown', firstGesture); };
window.addEventListener('pointerdown', firstGesture);
window.addEventListener('keydown', firstGesture);

const manual = params.has('manual');
let last = performance.now();
const canProcessFrame = createFrameGate();
let worldNeedsDraw = true;
bus.on('resize', () => { worldNeedsDraw = true; });
const bootStartAt = performance.now();
let frames = 0, bootShown = true;
const BOOT_TITLE_MIN_MS = 180;
const BOOT_TITLE_HARD_MS = 800;
let autoT = 0, autoN = 0, autoSum = 0, autoWorkSum = 0, autoCooldown = 0;
let curtainProbeT = 0, curtainProbeN = 0, curtainProbeWork = 0, curtainProbeLocked = false, curtainGatePrev = true;
const isAutoQuality = () => profile.settings.quality === 'auto' && !params.has('q');
bus.on('quality', () => {
  syncPerfHints();
  autoT = 0; autoN = 0; autoSum = 0; autoWorkSum = 0;
  curtainProbeT = 0; curtainProbeN = 0; curtainProbeWork = 0; curtainProbeLocked = false;
});
window.addEventListener('resize', syncPerfHints, { passive: true });

function frame(now, fixedDt = null, draw = true) {
  try {
    if (!manual && fixedDt == null && (document.hidden || !canProcessFrame(now, engine.quality.fpsCap))) return;
    // A full-screen menu hides the world: keep the last frame instead of redrawing it (game.render
    // checks this flag). Kitchen and catch reveal draw their own 3D and are never skipped.
    const curtainOpen = ui.isCurtainOpen();
    const worldCovered = fixedDt == null && !bootShown && !curtainOpen
      && ui.coversWorld() && game.state !== 'cook' && game.state !== 'reveal';
    game.skipWorldDraw = worldCovered && !worldNeedsDraw;
    if (!game.skipWorldDraw) worldNeedsDraw = false;
    const rawDt = (now - last) / 1000;
    const dt = fixedDt != null ? fixedDt : Math.min(0.05, Math.max(0.0005, rawDt));
    last = now;
    const t0 = performance.now();
    const bootElapsed = now - bootStartAt;
    const screenCovered = bootShown || curtainOpen;
    game.warmingCurtain = curtainOpen;
    if (screenCovered !== curtainGatePrev) {
      curtainGatePrev = screenCovered;
      curtainProbeT = 0; curtainProbeN = 0; curtainProbeWork = 0; curtainProbeLocked = false;
    }
    const activeAction = !screenCovered && game.isActiveAction();
    const queueAssetWork = screenCovered || game.state === 'play' || activeAction;
    setCustomTexMutationDefer(queueAssetWork);
    setFishAssetMutationDefer(queueAssetWork);
    const warmupStage = game.warmup?.status.stage;
    let assetWork = 0;
    if (!activeAction) {
      const deadline = t0 + (screenCovered ? 10 : 3);
      assetWork += flushCustomTexDecodeWork({ budgetMs: screenCovered ? 3 : 1, maxTasks: screenCovered ? 6 : 1 });
      const remainingMs = deadline - performance.now();
      if (remainingMs > 0) {
        assetWork += flushDeferredFishAssetWork({
          budgetMs: Math.min(screenCovered ? 3 : 1, remainingMs),
          maxTasks: screenCovered ? 12 : 1,
        });
      }
      if (performance.now() < deadline) {
        assetWork += flushCustomTexGPU(engine.renderer, screenCovered ? 8 : 2);
      }
      if (performance.now() < deadline) {
        assetWork += flushDeferredCustomTexMutations(screenCovered ? 8 : 4);
      }
      const passes = screenCovered ? 8 : 1;
      for (let n = 0; game.spot && n < passes && performance.now() < deadline; n++) {
        game.warmup.update(dt, deadline);
        if (game.warmup.status.ready || game.warmup.status.stage.startsWith('wait') || game.warmup.status.stage === 'live-bake') break;
      }
    }

    if (bootShown && ui.bootDetail) {
      const frameFrac = clamp(frames / 2, 0, 1);
      const timeFrac = clamp(bootElapsed / BOOT_TITLE_MIN_MS, 0, 1);
      const quickProg = clamp(0.82 + (frameFrac * 0.55 + timeFrac * 0.45) * 0.16, 0.82, 0.985);
      ui.bootDetail(quickProg, '正在展开水墨卷轴…', 'Opening Song-ink title scroll…');
    }

    game.update(dt);
    engine.renderer.info.autoReset = false;
    let armedLiveBake = false;
    if (draw) {
      engine.renderer.info.reset();
      try {
        if (screenCovered && game.preBakeYaw == null && game.warmup && game.warmup.beginLiveBakeFrame) {
          armedLiveBake = !!game.warmup.beginLiveBakeFrame();
        }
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

    // Measure real scene frames after shader warmup or while warmup is waiting on I/O.
    // A short clean window fits under the curtain without extending the load.
    const warmupStatus = game.warmup?.status;
    const waitingOnAssets = ['wait-assets', 'wait-scans', 'wait-customtex'].includes(warmupStage);
    const steadyScene = warmupStage === warmupStatus?.stage && (warmupStatus?.ready || waitingOnAssets);
    if (isAutoQuality() && !curtainProbeLocked && curtainOpen && game.state === 'play'
        && fixedDt == null && !document.hidden && draw && !assetWork && !armedLiveBake
        && steadyScene && game.preBakeYaw == null) {
      curtainProbeT += dt;
      curtainProbeN++;
      curtainProbeWork += workMs;
      if (curtainProbeT >= 0.25 && curtainProbeN >= 8) {
        const avgWork = curtainProbeWork / curtainProbeN;
        const cur = engine.quality.name;
        curtainProbeT = 0; curtainProbeN = 0; curtainProbeWork = 0;
        if (cur === 'high' && avgWork > 23) {
          engine.setQuality('medium');
        } else if (cur === 'medium' && avgWork > 29) {
          engine.setQuality('low');
        } else {
          curtainProbeLocked = true;
        }
      }
    }

    if (curtainOpen && draw && !game.skipWorldDraw) {
      ui.onCurtainDraw?.(game.preBakeYaw, rawDt * 1000, !isAutoQuality() || curtainProbeLocked);
    }

    if (bootShown) {
      const readyForTitle = frames >= 2 && bootElapsed >= BOOT_TITLE_MIN_MS;
      const forceBootExit = bootElapsed >= BOOT_TITLE_HARD_MS;
      if (readyForTitle || forceBootExit || manual) {
        bootShown = false;
        game.warmingCurtain = false;
        game.preBakeYaw = null;
        ui.hideBoot();
        markBootPhase('boot-done');
        if (directGo) {
          ui.go(initialSpot, initialMode, { reuseLoaded: !!game.spot });
        } else {
          ui.title();
        }
      }
    }

    // During play we only touch zero-recompile knobs (reflection / shadow refresh cadence), never MSAA/composer quality.
    if (isAutoQuality() && !bootShown && !game.warmingCurtain && fixedDt == null && !document.hidden) {
      if (autoCooldown > 0) autoCooldown -= dt;
      else if (draw && !game.skipWorldDraw && !assetWork && rawDt < 1 && game.state === 'play' && game.applyRuntimePerfGuard) {
        autoT += rawDt; autoN++; autoSum += rawDt; autoWorkSum += workMs;
        if (autoT >= 3.0 && autoN >= 12) {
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
  } finally {
    if (!manual && fixedDt == null) requestAnimationFrame(frame);
  }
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
  // These install gameplay listeners, photo hotkeys, and ambient music. The guide opens on demand.
  for (const name of ['meta', 'photo', 'music']) void loadFeature(name);
  import('./analytics_slimshi.js').then(({ initVercelAnalytics }) => initVercelAnalytics(game)).catch(() => null);
  if (isDev) void ensureDevPanel(false);
  import('./social_slimshi.js').catch(err => console.warn(err));
}, 0);
