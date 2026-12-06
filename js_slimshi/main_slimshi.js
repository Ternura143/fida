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

const params = new URLSearchParams(location.search);
if (params.get('lang')) profile.settings.lang = params.get('lang');
const canvas = document.getElementById('gl');
const startQuality = params.get('q') || (profile.settings.quality !== 'auto' ? profile.settings.quality : 'medium');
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
const devPanel = isDev ? createDevPanel(game, ui, engine) : null;
const photo = createPhoto(game, engine, ui);
ui.photo = photo;
const meta = createMeta(game, ui);
ui.meta = meta;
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
let frames = 0, bootShown = true;
let autoT = 0, autoN = 0, autoSum = 0, autoDone = profile.settings.quality !== 'auto' || params.has('q');

function frame(now, fixedDt = null, draw = true) {
  const dt = fixedDt != null ? fixedDt : Math.min(0.05, Math.max(0.0005, (now - last) / 1000));
  last = now;
  const t0 = performance.now();
  game.update(dt);
  engine.renderer.info.autoReset = false;
  if (draw) { engine.renderer.info.reset(); game.render(); }
  ui.update(dt);
  meta.update(dt);
  music.update(dt, game);
  if (devPanel) devPanel.update(dt);
  input.endFrame();
  engine.sample(performance.now() - t0);
  frames++;
  if (bootShown && (loadedOnce || frames > 240) && frames > 3) {
    bootShown = false;
    ui.hideBoot();
    if (params.has('go')) ui.go(params.get('spot') || 'reservoir', params.get('mode') || 'tai');
    else ui.title();
  }
  // pick a quality level from real frame times during the first seconds of play
  if (!autoDone && game.state === 'play' && fixedDt == null) {
    autoT += dt; autoN++; autoSum += dt;
    if (autoT > 4) {
      const avg = autoSum / autoN;
      autoDone = true;
      if (avg > 0.034 && engine.quality.name !== 'low') engine.setQuality('low');
      else if (avg < 0.013 && engine.quality.name === 'medium') engine.setQuality('high');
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
