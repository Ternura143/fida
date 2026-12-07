/* The game: one session at one swim with one method. Owns the camera, the rig, the
   chum and the blast, the net, and the hand-off to the catch reveal. */

import * as THREE from 'three';
import { bus, clamp, damp, lerp, rand, smooth, V } from './core_slimshi.js';
import { createSky, hourFor, nameAt, seasonOf, sunTimes } from './sky_slimshi.js';
import { SHARED } from './nature_slimshi.js';
import { SPOT_BUILDERS } from './spots_slimshi.js';
import { MODE_BUILDERS as MB1 } from './modes_slimshi.js';
import { MODE_BUILDERS2 } from './modes2_slimshi.js';
import { createSea } from './sea_slimshi.js';
const MODE_BUILDERS = { ...MB1, ...MODE_BUILDERS2, sea: createSea };
import { createFx, createLife } from './fx_slimshi.js';
import { createLife2 } from './life2_slimshi.js';
import { createWeatherFx } from './weather2_slimshi.js';
import { createReveal } from './reveal_slimshi.js';
import { createCook } from './cook_slimshi.js';
import { setSwimFish, lineDiameter, liftKgFor, hasRod as hasRodNow } from './gear_slimshi.js';
import { createLandingNet } from './net_slimshi.js';
import { createSeaGaff, createHarpoonRig } from './gaff_slimshi.js';
import { disposeTree } from './props_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { profile, save, recordCatch, heatNow, checkAchievements, makeFish, env, lineFor } from './profile_slimshi.js';
import { SPOTS, SPECIES } from './content_slimshi.js';
import { initAudio, setAmbience, updateAudio, sfx, setContinuous, setLineState } from './audio_slimshi.js';
import { createAquarium } from './aquarium_slimshi.js';
import { createFeel } from './feel_slimshi.js';
import { createBody, holdsFor, createLowerBody } from './body_slimshi.js';
import { createWarmup } from './warmup_slimshi.js';
import { flushCustomTexGPU } from './customtex_slimshi.js';

/* the day of the year a season stands for; the frozen lake is always winter */
export function seasonDayOf(season, spotId) {
  if (spotId === 'ice') return 20;
  const d = { spring: 105, summer: 196, autumn: 288, winter: 20 }[season];
  if (d) return d;
  // 'auto': today's date
  const now = new Date(), start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now - start) / 86400000);
}

export function createGame(engine, input) {
  const renderer = engine.renderer;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, engine.width / engine.height, 0.03, 6000);
  camera.layers.enable(1);
  const sky = createSky(scene, renderer);
  const fx = createFx(scene);
  const reveal = createReveal(engine, scene);
  engine.extraPasses.push(reveal.pass);
  // the kitchen: a landed fish can be cooked in one of four kitchens (cook_slimshi.js)
  const cook = createCook(engine);
  engine.extraPasses.push(cook.pass);
  engine.resize();
  bus.on('resize', (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); reveal.resize(); cook.resize(); });

  /* The first-person hands can be enabled via ?hands=1 or toggled live in settings
     (game.setHandsVisible(on)), backed by biomechanical IK in body_slimshi.js / arms_slimshi.js. */
  const urlHands = new URLSearchParams(location.search).get('hands') === '1';
  let handsEnabled = urlHands || profile.settings.showHands === true;
  let arms = handsEnabled ? createBody(scene) : null;
  const net = createLandingNet();
  net.group.visible = false;
  const gaff = createSeaGaff();
  gaff.group.visible = false;
  const harpoon = createHarpoonRig();
  harpoon.group.visible = false;
  scene.add(net.group, gaff.group, harpoon.group);

  const game = {
    engine, scene, camera, sky, fx, reveal, input,
    spot: null, spotDef: null, mode: null, modeId: 'tai', water: null, life: null,
    time: 0, timeName: 'morning', weatherName: 'clear',
    camYaw: 0, camPitch: -0.1, lookYaw: 0, lookPitch: 0, fov: 50, shake: 0,
    chum: { until: 0, strength: 0, at: new THREE.Vector3() }, scared: false, scaredUntil: 0,
    state: 'idle',        // idle (menus over a live scene) | play | reveal
    catch: null, pipOn: profile.settings.pipOn !== false, polarized: !!profile.settings.polarized, paused: false,
    warmingCurtain: false, preBakeYaw: null, walkIn: null,
    floaters: [],         // blasted fish floating belly up
    view: 'swim', aq: null
  };

  game.setPolarized = (on) => {
    game.polarized = !!on;
    profile.settings.polarized = game.polarized;
    save();
    bus.emit('polarized-toggled', game.polarized);
  };

  game.startWalkIn = (dur = 1.28) => {
    game.walkIn = { t: 0, dur, steps: 0 };
  };

  /* ---------- the home aquarium & dynamic first-person hands ---------- */
  game.feel = null;
  game.arms = arms;
  game.setHandsVisible = (on) => {
    handsEnabled = !!on;
    if (handsEnabled && !arms) {
      arms = createBody(scene);
      if (game.persistent) {
        game.persistent.add(arms.right.group);
        game.persistent.add(arms.left.group);
        game.persistent.add(arms.chest);
      }
      game.arms = arms;
    }
    if (arms && arms.setVisible) arms.setVisible(handsEnabled);
    profile.settings.showHands = handsEnabled;
    save();
  };
  bus.on('profile-restored', () => {
    handsEnabled = urlHands || profile.settings.showHands === true;
    if (handsEnabled && !arms) {
      arms = createBody(scene);
      if (game.persistent) {
        game.persistent.add(arms.right.group);
        game.persistent.add(arms.left.group);
        game.persistent.add(arms.chest);
      }
      game.arms = arms;
    }
    if (arms && arms.setVisible) arms.setVisible(handsEnabled && game.state === 'play' && game.view === 'swim');
    if (profile.settings.pipOn !== undefined) game.pipOn = profile.settings.pipOn !== false;
  });
  const legs = createLowerBody(scene);
  game.legs = legs;
  game.reelGear = 3;
  game.openAquarium = (sceneMode) => {
    if (!game.aq) game.aq = createAquarium(engine);
    const wantMode = sceneMode || (profile.settings && profile.settings.aqMode) || 'pond';
    if (game.aq.setSceneMode) game.aq.setSceneMode(wantMode);
    game.aq.fill(profile.aquarium);
    if (game.aq.setDishes) {
      const dishes = game.social && game.social.myDishes ? game.social.myDishes() : [];
      game.aq.setDishes(dishes);
    }
    if (game.aq.setOwner) game.aq.setOwner(null);
    game.view = 'aquarium';
    game.aq.scene.environment = scene.environment;
  };
  game.closeAquarium = () => { game.view = 'swim'; };

  /* ---------- loading ---------- */

  game.load = (spotId, modeId) => {
    // leaving mid-fight must not leave the reel whine or drag scream running
    setContinuous({});
    // everything the last swim and method put in the scene (rod, line, float, hooked fish,
    // holes, bolts...) is freed with it: mode.dispose() only takes them out of the scene
    const transient = game.persistent ? scene.children.filter((c) => !game.persistent.has(c) && (!game.spot || c !== game.spot.root)) : [];
    if (game.mode) { game.mode.dispose(); game.mode = null; }
    if (game.spot) { scene.remove(game.spot.root); game.spot.dispose(); disposeTree(game.spot.root); }
    if (game.life) game.life.dispose();
    if (game.life2) { game.life2.dispose(); game.life2 = null; }
    for (const c of transient) { if (c.parent) c.parent.remove(c); disposeTree(c); }
    game.floaters.forEach((f) => { if (!f.keep) { scene.remove(f.model.group); disposeTree(f.model.group); } }); game.floaters = [];
    if (game.blastAnim) { scene.remove(game.blastAnim.stick || game.blastAnim); game.blastAnim = null; }
    game.murkUntil = 0; game.murkSave = null; game.ownerComing = 0;
    const def = SPOTS.find((s) => s.id === spotId) || SPOTS[1];
    const build = SPOT_BUILDERS[def.id] || SPOT_BUILDERS.reservoir;
    // a raid on a real player's pond (social_slimshi.js) passes their name and fish in
    const spot = build({ quality: engine.quality, fx, sky, social: def.id === 'neighbor' && game.social ? game.social.raidInfo() : null });
    spot.id = def.id;
    game.spot = spot; game.spotDef = def; game.water = spot.water;
    scene.add(spot.root);
    scene.fog = spot.fog;
    sky.fog = spot.fog;
    sky.focus.copy(spot.angler).add(new THREE.Vector3(0, 0, -10));
    game.timeName = profile.settings.timeOverride || def.time || spot.defaults.time;
    game.weatherName = profile.settings.weatherOverride || def.weather || spot.defaults.weather;
    // the swim runs on a clock: the named start time becomes an hour on today's sun path
    game.day = seasonDayOf(profile.settings.season, def.id);
    // what lives here sets the default hook until the player picks one
    setSwimFish(Object.values(SPECIES).filter((s) => (s.where[def.id] || 0) > 0 && !s.boss).map((s) => s.a * Math.pow(s.len[1], s.b) / 1000));
    game.hour = hourFor(game.timeName, game.day);
    sky.setTime(game.timeName, game.weatherName, true);
    sky.setClock(game.hour, game.day, game.weatherName);
    fx.water = spot.water;
    fx.setRain(sky.weather.rain);
    game.life = createLife(scene, spot, fx, { sea: def.id === 'harbor' });
    game.life2 = createLife2(game, spot);
    // things that can stand between the float camera and the float
    game.occluders = [];
    spot.root.traverse((o) => {
      if ((o.isMesh || o.isInstancedMesh) && !o.userData.terrain && !o.userData.ridge && o !== spot.water.mesh && o.castShadow) game.occluders.push(o);
    });
    game.frameYaw = 0; game.framePitch = 0;
    game.modeId = def.modes.includes(modeId) ? modeId : def.modes[0];
    game.camYaw = Math.atan2(-spot.look.x, -spot.look.z);
    game.camPitch = Math.asin(spot.look.y);
    game.lookYaw = 0; game.lookPitch = 0;
    game.mode = MODE_BUILDERS[game.modeId](game);
    game.chum.until = 0; game.chum.balls = [];
    for (const f of game.chum.flights || []) scene.remove(f.ball); game.chum.flights = [];
    game.scared = false;
    profile.lastSpot = def.id; profile.lastMode = game.modeId; save();
    if (game.mode.setGlow) game.mode.setGlow(sky.current.night);
    setAmbience(ambienceOf(), { night: TIMES_NIGHT[game.timeName] || 0, rain: sky.weather.rain });
    bus.emit('spot-loaded', { spot: def, mode: game.modeId });
  };
  const TIMES_NIGHT = { dusk: 0.3, night: 1 };
  const ambienceOf = () => (game.spot && game.spot.ambience) || (game.spotDef.id === 'harbor' ? 'sea' : game.spotDef.id === 'ditch' ? 'ditch' : 'pond');

  game.setMode = (modeId) => {
    if (!game.spotDef.modes.includes(modeId)) return;
    setContinuous({});
    bus.emit('spot-loaded', { spot: game.spotDef, mode: modeId });
    const transient = game.persistent ? scene.children.filter((c) => !game.persistent.has(c) && c !== game.spot.root && !(game.life && game.life.owns && game.life.owns(c)) && !(game.life2 && game.life2.owns && game.life2.owns(c))) : [];
    if (game.mode) game.mode.dispose();
    for (const c of transient) { if (c.parent) c.parent.remove(c); disposeTree(c); }
    game.modeId = modeId;
    game.mode = MODE_BUILDERS[modeId](game);
    profile.lastMode = modeId; save();
    if (game.mode.setGlow) game.mode.setGlow(sky.current.night);
  };

  /* time of day. One game day lasts profile.settings.dayMinutes real minutes (15 by default);
     the sun follows its real path for the season, so light and shadow move as they should. */
  game.timeFlow = profile.settings.timeFlow !== false;
  game.dayMinutes = profile.settings.dayMinutes || 15;
  /* the reel's drag this method: a share of the line's rating, set any time (Q/E or Shift+wheel)
     and applied to the fight that is running, so it never disagrees with the HUD number */
  game.dragFrac = () => {
    const d = profile.drag && profile.drag[game.modeId];
    return d != null ? clamp(d, 0.15, 0.9) : 0.45;
  };
  function applyDrag() {
    const m = game.mode;
    if (!m || !m.fight) return;
    const f = m.fight;
    if (f.dragKg == null) return;                 // a pole has no reel to slip
    const lk = f.lineKg || game.modeLineKg || 9;
    f.dragKg = clamp(lk * game.dragFrac(), lk * 0.12, lk * 0.95);
    if (typeof m.drag === 'number') m.drag = f.dragKg;   // the sea keeps its own copy; keep them one number
  }
  game.day = 105; game.hour = 9;
  game.setHour = (h) => { game.hour = ((h % 24) + 24) % 24; sky.setClock(game.hour, game.day, game.weatherName); flowName(); };
  game.setSeason = (season) => { profile.settings.season = season; save(); game.day = seasonDayOf(season, game.spotDef && game.spotDef.id); sky.setClock(game.hour, game.day, game.weatherName); flowName(); bus.emit('season', seasonOf(game.day)); };
  game.season = () => seasonOf(game.day);
  game.sun = () => sunTimes(game.day);
  function flowName() {
    const n = nameAt(game.hour, game.day);
    if (n !== game.timeName) { game.timeName = n; if (game.onTimeFlow) game.onTimeFlow(n); }
  }
  game.tickClock = (dt) => {
    if (!game.timeFlow || game.state === 'reveal' || game.state === 'cook' || game.paused) return;
    game.hour = (game.hour + dt * 24 / (Math.max(1, game.dayMinutes) * 60)) % 24;
    if (sky.clock) sky.clock.hour = game.hour;
    flowName();
  };
  game.onTimeFlow = (name) => { fx.setRain(sky.weather.rain); if (game.mode && game.mode.setGlow) game.mode.setGlow(name === 'night' ? 1 : name === 'dusk' ? 0.4 : 0); setAmbience(ambienceOf(), { night: TIMES_NIGHT[name] || 0, rain: sky.weather.rain }); bus.emit('spot-loaded', { spot: game.spotDef, mode: game.modeId }); };
  game.setTime = (timeName, weatherName = game.weatherName) => {
    game.timeName = timeName; game.weatherName = weatherName;
    game.hour = hourFor(timeName, game.day || 105);
    sky.setTime(timeName, weatherName);
    sky.setClock(game.hour, game.day || 105, weatherName);
    fx.setRain(sky.weather.rain);
    if (game.mode && game.mode.setGlow) game.mode.setGlow(timeName === 'night' ? 1 : timeName === 'dusk' ? 0.4 : 0);
    setAmbience(ambienceOf(), { night: TIMES_NIGHT[timeName] || 0, rain: sky.weather.rain });
  };

  /* ---------- helpers used by the methods ---------- */

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  game.waterHit = (nx, ny) => {
    ray.setFromCamera(V[0].set(nx, ny), camera);
    const hit = new THREE.Vector3();
    return ray.ray.intersectPlane(plane, hit) ? hit : null;
  };
  /* 打窝. A ball of groundbait lands at a spot and sinks into a cloud on the bed. Fish find
     it over the next half minute, feed there for a few minutes, then drift off. The effect is
     local: only bait within a few metres of the spot gets the extra bites and bigger fish.
     Throws stack up to three balls. chumAt(p) is 0..1 for a point in the swim. */
  const CHUM_RADIUS = { tai: 3.2, lure: 7, sea: 10, ice: 2.5, fly: 0 };
  game.chumAt = (p) => {
    const c = game.chum;
    if (!c.balls || !c.balls.length || !p) return 0;
    let f = 0;
    for (const b of c.balls) {
      const age = game.time - b.t;
      if (age < 0) continue;
      const arrive = smooth(4, 30, age);                    // fish gather
      const fade = 1 - smooth(150, 300, age);               // food runs out
      const r = (CHUM_RADIUS[game.modeId] ?? 3) * (1 + Math.min(age, 120) / 240);   // the cloud spreads a little
      const d = Math.hypot(p.x - b.at.x, p.z - b.at.z);
      f += arrive * fade * Math.exp(-(d * d) / (r * r));
    }
    return clamp(f / 1.6, 0, 1);
  };
  // the old whole-swim number: how strong the strongest ball is right now (used by the HUD)
  game.chumActive = () => (game.mode && game.mode.baitPos ? game.chumAt(game.mode.baitPos()) : game.chumAt(game.target()));

  game.doChum = () => {
    if (profile.chum <= 0) { bus.emit('toast', 'noChum'); return false; }
    if (game.modeId === 'fly') { bus.emit('toast', 'chumFly'); return false; }
    // a method with its own way of chumming (at sea: cut bait thrown round the line)
    if (game.mode && game.mode.doChum) return game.mode.doChum();
    const target = game.target();
    profile.chum -= 1; save();
    const c = game.chum;
    c.balls = (c.balls || []).filter((b) => game.time - b.t < 300).slice(-2);
    // the ball is thrown by hand: it flies an arc, then hits the water
    const from = camera.position.clone().add(new THREE.Vector3(0.25, -0.2, 0).applyQuaternion(camera.quaternion));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 1 }));
    ball.castShadow = true;
    scene.add(ball);
    // every ball in the air is tracked: a second throw must not orphan the first mid-flight
    (c.flights || (c.flights = [])).push({ ball, from, to: target.clone(), t: 0, dur: 0.35 + from.distanceTo(target) * 0.05 });
    sfx.whoosh(0.35);
    bus.emit('chum');
    return true;
  };
  function chumLanded(at) {
    const c = game.chum;
    c.balls.push({ at: at.clone(), t: game.time });
    c.at.copy(at); c.until = game.time + 300; c.strength = 1;
    fx.chum(at.x, at.z);
    sfx.plop(0.55);
    bus.emit('toast', 'chumOn');
    // a fish already on its way gets there sooner
    const m = game.mode;
    if (m && m.nextBiteIn != null && m.nextBiteIn > 8) m.nextBiteIn = 8 + (m.nextBiteIn - 8) * 0.4;
    if (m && m.nextFollow != null && m.nextFollow > 6) m.nextFollow = 6;
    if (m && m.nextFish != null && m.nextFish > 6) m.nextFish = 6;
  }
  /* the swim answers the chum: a flying ball, then bubbles from fish rooting in the cloud,
     the odd swirl at the surface, a faint stain in the water */
  let chumFxT = 0;
  function updateChum(dt) {
    const c = game.chum;
    if (c.flights && c.flights.length) for (let i = c.flights.length - 1; i >= 0; i--) {
      const f = c.flights[i]; f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      f.ball.position.lerpVectors(f.from, f.to, u);
      f.ball.position.y += Math.sin(Math.PI * u) * (0.6 + f.from.distanceTo(f.to) * 0.08);
      f.ball.rotation.x += dt * 9;
      if (u >= 1) { scene.remove(f.ball); f.ball.geometry.dispose(); f.ball.material.dispose(); c.flights.splice(i, 1); f.to.y = 0; chumLanded(f.to); }
    }
    if (!c.balls || !c.balls.length || !game.water) return;
    chumFxT -= dt;
    if (chumFxT > 0) return;
    chumFxT = 0.12;
    for (const b of c.balls) {
      const age = game.time - b.t;
      const k = smooth(4, 30, age) * (1 - smooth(150, 300, age));
      if (k <= 0.02) continue;
      const r = 1.2 + Math.min(age, 120) / 60;
      if (Math.random() < k * 0.55) {
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
        const x = b.at.x + Math.cos(a) * d, z = b.at.z + Math.sin(a) * d;
        const wy = game.water.heightAt(x, z, game.time);
        // a short chain of feeding bubbles from the bed
        fx.bubbles(x, wy - 0.8, z, 2 + ((Math.random() * 3) | 0));
        if (Math.random() < 0.5) game.water.addRipple(x, z, 0.08 + Math.random() * 0.06);
      }
      if (Math.random() < k * 0.03) { const a = Math.random() * 6.28; game.water.addRipple(b.at.x + Math.cos(a) * r * 0.6, b.at.z + Math.sin(a) * r * 0.6, 0.35); }
    }
  }

  /* The line hissing through the surface film. Only when the line's water entry is actually
     moving: a tight line dragging across the film on a retrieve, a fish taking line, a fly
     line getting pulled under. Rate-limited and speed-driven, so a still line is silent. */
  let sliceT = 0;
  const lnTmp = new THREE.Vector3();
  function updateLineSfx(dt) {
    const m = game.mode;
    const ln = m && m.line;
    // the continuous channel follows the line's entry: left/right in the stereo field, its
    // speed through the film, and the diameter of the line on the reel
    if (ln && ln.entry && ln.entryOnFilm) {
      lnTmp.copy(ln.entry).project(camera);
      setLineState(clamp(lnTmp.x, -1, 1), ln.entrySpeed || 0, lineDiameter(profile.line[game.modeId] || 'l10'));
    } else setLineState(0, 0);
    if (!ln || !ln.entry || !ln.entryOnFilm || game.state !== 'play') return;
    const sp = ln.entrySpeed || 0;
    const tight = ln.tension != null ? ln.tension : 0.4;
    // a line under tension sings; a slack one just slips
    const level = clamp(sp * 1.6 * (0.35 + tight * 0.9), 0, 1);
    // the continuous channel carries the line now; this only nudges it when the film is
    // really being torn, so it needs no rate limit of its own
    sliceT -= dt;
    if (level < 0.35 || sliceT > 0) return;
    sliceT = 0.25;
    sfx.lineSlice(level);
  }

  /* The last metres of a fight: a beaten fish at the surface wallows, its back and tail cut
     the film with a wake, it gulps air and slaps, and every lunge sends a ring out. This is
     what tells the angler it is nearly over. */
  let wakeT = 0, gulpT = 0;
  function updateEndgame(dt) {
    const m = game.mode, f = m && m.fight;
    if (!f || !m.fishPos || game.state !== 'play' || !game.water || (m.state !== 'fight' && m.state !== 'landing')) return;
    const p = m.fishPos, wy = game.water.heightAt(p.x, p.z, game.time);
    const nearTop = wy - p.y < 0.35;
    if (!nearTop) return;
    const size = m.catch && m.catch.lengthCm ? m.catch.lengthCm / 100 : 0.3;
    wakeT -= dt; gulpT -= dt;
    if (wakeT <= 0) {
      wakeT = f.behaviour === 'run' ? 0.08 : 0.16;
      game.water.addRipple(p.x, p.z, 0.08 + size * 0.35 * (0.5 + (f.close || 0)));
      if (Math.random() < 0.35) fx.normal.spawn(p.x + rand(-0.1, 0.1), wy + 0.01, p.z + rand(-0.1, 0.1), { life: 0.5, vx: rand(-0.4, 0.4), vy: rand(0.4, 1.2), vz: rand(-0.4, 0.4), grav: 9.8, size: 0.02 + size * 0.03, alpha: 0.8, color: [0.86, 0.92, 0.94], water: 'above' });
    }
    // a spent fish gulps air and slaps its tail as it is led in
    if (gulpT <= 0 && f.stamina < 0.45) {
      gulpT = rand(0.7, 1.8) * (0.6 + f.stamina);
      fx.splash(p.x, p.z, 0.2 + size * 0.6);
      sfx.splash(0.12 + size * 0.3);
      if (Math.random() < 0.5) fx.bubbles(p.x, wy - 0.05, p.z, 4);
    }
  }

  game.target = () => {
    const m = game.mode;
    if (m && m.floatPos && m.state !== 'ready') return m.floatPos.clone();
    if (m && m.lurePos && m.state === 'retrieve') return m.lurePos.clone();
    // wherever the method's bait is (the jig under the boat, a live bait, a fly)
    if (m && m.baitPos) { const bp = m.baitPos(); if (bp) { const p = bp.clone(); p.y = 0; return p; } }
    const p = camera.position.clone().add(new THREE.Vector3(-Math.sin(game.camYaw), 0, -Math.cos(game.camYaw)).multiplyScalar(game.modeId === 'tai' ? 8.5 : 14));
    p.y = 0;
    return p;
  };

  /* ---------- dynamite ----------
     A stick is thrown, the fuse burns down out on the water, then the swim is blown. What
     happens after the bang is the part that matters: the pond is soured, everything else in
     it clears out for a minute, the dead fish float up belly first and can be scooped out
     with the net, and on someone else's pond the owner comes down to the bank. */
  const STICK_MAT = new THREE.MeshStandardMaterial({ color: 0xb0342a, roughness: 0.85 });
  const STICK_BAND = new THREE.MeshStandardMaterial({ color: 0xe6d9ba, roughness: 0.92 });
  const FUSE_MAT = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 });
  const EMBER_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 2.6, 0.7) });
  function makeStick() {
    const g = new THREE.Group();
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.155, 16), STICK_MAT);
    g.add(wrap);
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0274, 0.0274, 0.011, 16), STICK_BAND);
      band.position.y = -0.046 + i * 0.046; g.add(band);
    }
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, 0.07, 6), FUSE_MAT);
    fuse.position.set(0.006, 0.108, 0); fuse.rotation.z = 0.32; g.add(fuse);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), EMBER_MAT);
    tip.position.set(0.018, 0.14, 0); g.add(tip);
    g.userData.tip = tip;
    return g;
  }

  game.blast = () => {
    if (profile.dynamite <= 0) return false;
    if (game.blastAnim) return false;                 // one at a time
    const at = game.target();
    profile.dynamite -= 1;
    const stick = makeStick();
    const from = camera.position.clone().add(new THREE.Vector3(0, -0.22, 0));
    from.add(V[0].set(-Math.sin(game.camYaw), 0, -Math.cos(game.camYaw)).multiplyScalar(0.55));
    stick.position.copy(from);
    scene.add(stick);
    game.blastAnim = { phase: 'fly', t: 0, from, at: at.clone(), stick, dur: 1.05, fuse: 1.5, tipT: 0 };
    sfx.whoosh(0.5);
    bus.emit('toast', 'blastOut');
    return true;
  };

  /* the bang itself, shared by the thrown stick and anything else that sets one off */
  function detonate(at) {
    fx.blast(at.x, at.z);
    sfx.boom();
    game.shake = 1.2;
    engine.grade.uniforms.uFlash.value = 0.35;
    // the water is soured for a few minutes: the bed goes brown and the clarity drops
    const w = game.water;
    if (w && w.uniforms) {
      if (!game.murkSave) game.murkSave = { deep: w.uniforms.uDeep.value.clone(), shallow: w.uniforms.uShallow.value.clone(), murk: w.uniforms.uMurk.value, clarity: w.uniforms.uClarity ? w.uniforms.uClarity.value : null };
      w.uniforms.uDeep.value.set(0x3a2c1c);
      w.uniforms.uShallow.value.set(0x6a5434);
      w.uniforms.uMurk.value = 0.9;
      if (w.uniforms.uClarity) w.uniforms.uClarity.value = 0.55;
    }
    game.murkUntil = game.time + 240;
    const dead = [];
    if (game.spot.blastFish) {
      // someone else's pond: the fish you could see are the ones that die
      for (const s of game.spot.blastFish()) {
        const sp = SPECIES[s.id];
        const c = makeFish(s.id, sp, s.q); c.kind = 'dead'; c.deadBy = 'blast'; dead.push(c);
        const p = s.f.group.position.clone();
        const side = Math.random() < 0.5 ? -1 : 1;
        s.f.group.rotation.order = 'YXZ';
        s.f.group.rotation.set(0, rand(0, Math.PI * 2), side * (Math.PI * 0.86));
        if (s.f.animate) s.f.animate(game.time, { speed: 0, struggle: 0, bend: 0.08 });
        game.floaters.push({ model: s.f, p, side, rippleT: rand(1.0, 2.8), surfaced: false, t: -rand(0.3, 1.2), until: game.time + 600, keep: true, c });
      }
    } else {
      const n = 3 + ((Math.random() * 6) | 0);
      const pool = Object.entries(SPECIES).filter(([, s]) => (s.where[game.spotDef.id] || 0) > 0 && !s.boss);
      for (let i = 0; i < n; i++) {
        const [id, sp] = pool[(Math.random() * pool.length) | 0];
        const c = makeFish(id, sp, Math.round(rand(10, 60)));
        c.kind = 'dead'; c.deadBy = 'blast';
        dead.push(c);
        const model = buildFish(sp.look);
        model.group.scale.setScalar(c.lengthCm / 100);
        const p = at.clone().add(new THREE.Vector3(rand(-3.2, 3.2), 0, rand(-3.2, 3.2)));
        const side = Math.random() < 0.5 ? -1 : 1;
        model.group.position.set(p.x, -1.5, p.z);
        model.group.rotation.order = 'YXZ';
        model.group.rotation.set(0, rand(0, Math.PI * 2), side * (Math.PI * 0.86));   // belly up, slight list
        if (model.animate) model.animate(game.time, { speed: 0, struggle: 0, bend: 0.08 });
        scene.add(model.group);
        game.floaters.push({ model, p, side, rippleT: rand(1.2, 3.2), surfaced: false, t: -rand(0.6, 2.4), until: game.time + 600, c });
      }
      if (dead.length) bus.emit('toast', 'blastDead:' + dead.length);
    }
    profile.dead.push(...dead);
    profile.stats.blasts += 1;
    game.scared = true; game.scaredUntil = game.time + 90;
    checkAchievements(); save();
    bus.emit('blast', dead);
    // the owners of a pond hear a bang like that
    if (game.spot.id === 'neighbor') {
      game.ownerComing = game.time + 7;
      setTimeout(() => bus.emit('toast', 'crater'), 400);
    }
  }

  function updateBlast(dt) {
    const b = game.blastAnim;
    // murk fades back out on its own
    if (game.murkUntil && game.time > game.murkUntil) {
      game.murkUntil = 0;
      const w = game.water, sv = game.murkSave;
      if (w && w.uniforms && sv) {
        w.uniforms.uDeep.value.copy(sv.deep);
        w.uniforms.uShallow.value.copy(sv.shallow);
        w.uniforms.uMurk.value = sv.murk;
        if (sv.clarity != null && w.uniforms.uClarity) w.uniforms.uClarity.value = sv.clarity;
      }
      game.murkSave = null;
    }
    if (game.ownerComing && game.time > game.ownerComing) {
      game.ownerComing = 0;
      // he takes back what is left: the floaters are gone and so are you
      for (const f of game.floaters) if (f.c) { if (!f.keep) { scene.remove(f.model.group); disposeTree(f.model.group); } else f.model.group.visible = false; }
      game.floaters = [];
      game.modeId === 'raid' && bus.emit('raid-caught');
    }
    if (!b) return;
    b.t += dt;
    const g = b.stick;
    if (b.phase === 'fly') {
      const u = Math.min(1, b.t / b.dur);
      const wy = game.water.heightAt(b.at.x, b.at.z, game.time);
      g.position.lerpVectors(b.from, V[1].copy(b.at).setY(wy + 0.03), u);
      g.position.y += Math.sin(Math.PI * u) * (0.8 + b.from.distanceTo(b.at) * 0.14);
      g.rotation.z += dt * 9; g.rotation.x += dt * 5.5;
      if (u >= 1) {
        sfx.plop(0.25); fx.splash(b.at.x, b.at.z, 0.25);
        b.phase = 'fuse'; b.t = 0;
        g.rotation.set(Math.PI / 2, 0, 0);
        // it lies on the surface, half under
        g.position.y = wy - 0.006;
      }
    } else if (b.phase === 'fuse') {
      const wy = game.water.heightAt(b.at.x, b.at.z, game.time);
      g.position.y = wy - 0.006 + Math.sin(b.t * 7) * 0.004;
      g.rotation.z = Math.sin(b.t * 2.3) * 0.08;
      // the ember spits and smokes
      b.tipT -= dt;
      if (b.tipT <= 0) {
        b.tipT = 0.045;
        const tip = g.userData.tip, wp = new THREE.Vector3();
        tip.getWorldPosition(wp);
        fx.glow.spawn(wp.x, wp.y, wp.z, { life: 0.18 + Math.random() * 0.12, vx: rand(-0.25, 0.25), vy: rand(0.3, 0.8), vz: rand(-0.25, 0.25), grav: 1.2, size: 0.012 + Math.random() * 0.01, alpha: 1, color: [6, 2.2, 0.5] });
        if (Math.random() < 0.3) fx.normal.spawn(wp.x, wp.y, wp.z, { life: 0.9, vx: rand(-0.05, 0.05), vy: rand(0.2, 0.5), vz: rand(-0.05, 0.05), grav: -0.05, drag: 0.8, size: 0.03, grow: 6, alpha: 0.25, color: [0.6, 0.6, 0.6] });
      }
      if (b.t > b.fuse) {
        scene.remove(g);
        game.blastAnim = { phase: 'out', t: 0 };
        detonate(b.at.clone());
      }
    } else if (b.phase === 'out') {
      if (b.t > 0.4) game.blastAnim = null;
    }
  }

  /* picking a dead fish off the surface: it is no use alive, but it is still a body.
     The net goes out over it exactly as it does for a catch, then the slip shows a lock. */
  const nettingBusy = () => !!game.netAnim;

  function scoopFloater(inp) {
    if (!inp.pressed || game.uiBlock || nettingBusy() || !game.floaters.length) return false;
    if (game.mode && game.mode.state !== 'ready') return false;
    const hit = game.waterHit(inp.nx, inp.ny);
    if (!hit) return false;
    let best = null, bd = 1.1;
    for (const f of game.floaters) {
      if (!f.c) continue;
      const p = f.model.group.position;
      const d = Math.hypot(p.x - hit.x, p.z - hit.z);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) return false;
    const f = best;
    game.netScoop(f.model.group.position.clone(), () => {
      const i = game.floaters.indexOf(f);
      if (i >= 0) game.floaters.splice(i, 1);
      if (f.keep) f.model.group.visible = false; else { scene.remove(f.model.group); disposeTree(f.model.group); }
      const c = f.c;
      c.recovered = true;
      bus.emit('landed', c);
    }, f.c);
    return true;
  }

  /* Smart multi-tier landing gear selection + player-configurable landingGear preference:
     - 'auto' (default):
         * Giants >= 16 kg (or bluefin, marlin, black carp >=18kg, giant catfish >=18kg,
           giant grouper >=16kg, abyssal boss) -> phosphor-bronze toggle harpoon ('harpoon')
         * Medium-large saltwater/reef gamefish (5.5..16 kg) or fierce lure predators
           (pike / yellowcheek / topmouth culter >= 8 kg) -> forged 316 stainless gaff ('gaff')
         * Mild carp/crucian/koi and smaller catches -> adaptive landing net ('net')
     - 'harpoon' (harpoon-priority): >= 5.0 kg -> 'harpoon'
     - 'gaff'    (gaff-priority)   : 4.5..25 kg -> 'gaff', >= 25 kg -> 'harpoon'
     - 'net'     (fish-care net)   : < 40 kg -> adaptive oversized 'net', >= 40 kg -> 'harpoon' */
  const ALWAYS_HARPOON_IDS = new Set(['bluefin', 'marlin', 'sailfish', 'swordfish', 'lurker', 'abyssal']);
  const ALWAYS_HARPOON_RE = /蓝鳍|枪鱼|旗鱼|剑鱼|深海潜伏|潜伏者|bluefin|marlin|billfish|swordfish|sailfish|lurker/i;
  const FIERCE_GAFF_IDS = new Set([
    'pike', 'northernpike', 'elopichthys', 'yellowcheek', 'gan', 'culter', 'topmouth', 'qiaozui',
    'snakehead', 'channa', 'catfish', 'wels', 'giantcat', 'silurus', 'taimen', 'hucho', 'mandarin', 'siniperca',
    'seabass', 'lates', 'yellowtail', 'amberjack', 'grouper', 'giantgrouper', 'mahi', 'gt', 'barracuda'
  ]);
  const FIERCE_GAFF_RE = /狗鱼|鳡|翘嘴|黑鱼|乌鳢|鲶|哲罗|鳜|海鲈|鰤|章红|琥珀|石斑|龙趸|鲯鳅|鬼头刀|鲣|鲷|梭|鲹|pike|yellowcheek|culter|topmouth|snakehead|catfish|taimen|mandarin|seabass|yellowtail|amberjack|grouper|mahi|bonito|skipjack|trevally|barracuda|snapper/i;

  game.landingToolFor = (c) => {
    const item = c || (game.mode && (game.mode.catch || (game.mode.fight && game.mode.fight.c)));
    if (!item) return 'net';
    if (game.canSwing(item)) return 'swing';
    if (item.kind !== 'fish') return 'net';

    const kg = Number(item.weightKg) || 0;
    const sp = SPECIES[item.id] || null;
    const spText = `${item.id || ''} ${(sp && sp.zh) || ''} ${(sp && sp.en) || ''}`;
    const isBossOrPelagic = !!(sp && sp.boss) || ALWAYS_HARPOON_IDS.has(item.id) || ALWAYS_HARPOON_RE.test(spText);
    const pref = (profile && profile.settings && profile.settings.landingGear) || 'auto';

    if (pref === 'harpoon') {
      return (kg >= 5.0 || isBossOrPelagic) ? 'harpoon' : 'net';
    }
    if (pref === 'gaff') {
      if (kg >= 25 || isBossOrPelagic) return 'harpoon';
      if (kg >= 4.5) return 'gaff';
      return 'net';
    }
    if (pref === 'net') {
      return (kg >= 40 || (sp && sp.boss)) ? 'harpoon' : 'net';
    }

    // 'auto' smart tiering
    if (kg >= 16 || isBossOrPelagic) return 'harpoon';

    const spotId = (game.spotDef && game.spotDef.id) || (game.spot && game.spot.id) || '';
    const spotText = game.spotDef ? `${spotId} ${game.spotDef.zh || ''} ${game.spotDef.en || ''}` : spotId;
    const isSaltSpot = !!(
      (game.spot && (game.spot.boat || game.spot.ambience === 'sea')) ||
      game.modeId === 'sea' ||
      /harbor|sea|offshore|reef|coast|ocean|海|礁|港|洋/i.test(spotText)
    );
    if (isSaltSpot && kg >= 5.5) return 'gaff';

    const isMildCyprinid = !/青鱼|black\s*carp/i.test(spText) && /鲤|鲫|草鱼|鲢|鳙|鳊|鲂|鲴|罗非|carp|crucian|koi|bream|tilapia|roach|tench/i.test(spText);
    const isFiercePredator = FIERCE_GAFF_IDS.has(item.id) || FIERCE_GAFF_RE.test(spText) || (game.modeId === 'lure' && !isMildCyprinid);
    if (isFiercePredator && kg >= 8) return 'gaff';

    return 'net';
  };

  /* The landing net / forged 316 sea gaff / phosphor-bronze toggle harpoon. */
  const NET_T = 4.0, GAFF_T = 3.25, HARPOON_T = 4.3;
  game.netScoop = (pos, done, catchArg = null) => {
    const m = game.mode;
    const c = catchArg || (m && (m.catch || (m.fight && m.fight.c)));
    const fishLen = c && c.lengthCm ? c.lengthCm / 100 : 0.35;
    const onBoat = !!(game.spot && game.spot.boat);

    const chosen = c ? game.landingToolFor(c) : 'net';
    const tool = (chosen === 'harpoon' || chosen === 'gaff') ? chosen : 'net';
    const dur = tool === 'harpoon' ? HARPOON_T : tool === 'gaff' ? GAFF_T : NET_T;

    net.group.visible = tool === 'net';
    gaff.group.visible = tool === 'gaff';
    harpoon.group.visible = tool === 'harpoon';
    const sp = c && c.kind === 'fish' ? SPECIES[c.id] : null;
    if (tool === 'net' && net.fitTo) {
      const bodyDepth = sp && sp.bodyDepth ? fishLen * sp.bodyDepth : 0;
      net.fitTo(fishLen, bodyDepth > 0 ? { bodyDepth } : null);
    }

    const eye = camera.position;
    const dirF = new THREE.Vector3(pos.x - eye.x, 0, pos.z - eye.z);
    const dist = Math.max(0.5, dirF.length());
    if (dirF.lengthSq() < 1e-6) dirF.set(-Math.sin(game.camYaw), 0, -Math.cos(game.camYaw));
    else dirF.normalize();
    const sNet = tool === 'net' ? (net.scale || 1) : 1;
    const sNetExtra = Math.max(0, sNet - 1) * 0.52;
    const reachCap = tool === 'harpoon' ? harpoon.maxReach : tool === 'gaff' ? gaff.maxReach : net.maxReach;
    const wy0 = game.water.heightAt(pos.x, pos.z, game.time);
    const drop = Math.max(0.3, eye.y - 0.4 - wy0);
    const geomMaxH = Math.sqrt(Math.max(0, (reachCap - 0.35) ** 2 - drop * drop));
    const maxH = tool === 'harpoon' ? Math.max(2.6, geomMaxH, Math.min(dist, 3.35))
      : tool === 'gaff' ? Math.max(1.9, geomMaxH, Math.min(dist, 2.45))
      : Math.max(1.42 + sNetExtra, geomMaxH);
    const minIn = onBoat
      ? (tool === 'net' ? 1.88 + sNetExtra * 0.55 : 1.85)
      : tool === 'harpoon' ? 1.75
        : tool === 'gaff' ? 1.35
          : (1.38 + sNetExtra);
    const targetCap = tool === 'harpoon' ? 2.95 : tool === 'gaff' ? 2.35 : (2.65 + sNetExtra * 0.6);
    let dIn = clamp(dist * (tool === 'harpoon' ? 0.68 : 0.58), minIn, Math.max(minIn, Math.min(targetCap, maxH)));
    const at = new THREE.Vector3();
    let sinkD = 0.22;
    const needDepth = tool === 'harpoon' ? 0.32 : tool === 'gaff' ? 0.24 : 0.20;
    for (let k = 0; k < 18; k++) {
      at.copy(eye).addScaledVector(dirF, dIn);
      const wy = game.water.heightAt(at.x, at.z, game.time);
      const ground = game.spot.heightFn ? game.spot.heightFn(at.x, at.z) : -99;
      const topSolid = game.spot ? surfacesBelow(at.x, at.z, eye.y + 0.4, 6)[0] : undefined;
      const bedTop = topSolid !== undefined ? Math.max(ground, topSolid) : ground;
      sinkD = clamp(wy - bedTop - 0.06, 0.06, 0.26);
      if (bedTop < wy - needDepth || dIn >= maxH) break;
      dIn = Math.min(dIn + 0.22, maxH);
    }
    at.y = game.water.heightAt(at.x, at.z, game.time);
    const kind = m && m.rod ? m.rod.kind : null;
    const side = kind === 'bait' || kind === 'conv' ? 1 : -1;
    game.netAnim = { tool, dur, at, wy: at.y, sinkD, fishFrom: pos.clone(), dirF, side, onBoat, t: 0, done, len: fishLen };
    game.netPose = null;
    sfx.whoosh(tool === 'harpoon' ? 0.55 : 0.38);
  };

  // the hand's grip and the hoop's centre along the sequence
  const netGrip = new THREE.Vector3(), netHoop = new THREE.Vector3();
  game.net = net; game.gaff = gaff; game.harpoon = harpoon;
  game.netHoop = netHoop; game.netGrip = netGrip;
  function netPoints(a) {
    const u = clamp(a.t / NET_T);
    const eye = camera.position, f = a.dirF;
    const s = net.scale || 1;
    const sExtra = Math.max(0, s - 1) * 0.52;
    const r = V[0].set(-f.z, 0, f.x);                                      // right of the reach
    const body = (lat, up, fw, out) => out.copy(eye).addScaledVector(r, a.side * lat).add(V[1].set(0, up, 0)).addScaledVector(f, fw);
    const rest = body(0.32, -0.62, 0.14, V[2]), reach = body(0.20, -0.40, 0.44, V[3]), home = body(0.24, -0.48, 0.34, V[4]);
    const hoopStart = V[5].copy(eye).addScaledVector(r, a.side * (0.50 + sExtra * 0.22)).addScaledVector(f, 0.85 + sExtra * 0.40);
    hoopStart.y = eye.y - 1.10;
    const above = V[6].copy(a.at); above.y = a.wy + 0.35;
    const sunk = V[7].copy(a.at); sunk.y = a.wy - a.sinkD;
    const lifted = V[8].copy(a.at).addScaledVector(f, -0.10);
    const liftFwd = (lifted.x - eye.x) * f.x + (lifted.z - eye.z) * f.z;
    const minLiftFwd = 1.35 + sExtra;
    if (liftFwd < minLiftFwd) lifted.addScaledVector(f, minLiftFwd - liftFwd);
    lifted.y = a.wy + 0.52;
    const inFront = V[9].copy(eye).addScaledVector(f, 1.32 + sExtra).addScaledVector(r, a.side * 0.14);
    inFront.y = Math.min(eye.y - 0.52, Math.max(eye.y - 0.92, a.wy + 0.42));
    let phase;
    if (u < 0.16) { const k = smooth(0, 1, u / 0.16); netGrip.lerpVectors(rest, reach, k); netHoop.lerpVectors(hoopStart, above, k); netHoop.y += Math.sin(k * Math.PI) * 0.22; phase = 'reach'; }
    else if (u < 0.28) { const k = smooth(0, 1, (u - 0.16) / 0.12); netGrip.copy(reach); netHoop.lerpVectors(above, sunk, k); phase = 'sink'; }
    else if (u < 0.52) { netGrip.copy(reach); netHoop.copy(sunk); phase = 'lead'; }
    else if (u < 0.7) { const k = smooth(0, 1, (u - 0.52) / 0.18); netGrip.copy(reach).y -= 0.06 * k; netHoop.lerpVectors(sunk, lifted, k); phase = 'lift'; }
    else { const k = smooth(0, 1, (u - 0.7) / 0.3); netGrip.lerpVectors(reach, home, k); netHoop.lerpVectors(lifted, inFront, k); netHoop.y += Math.sin(k * Math.PI) * 0.10; phase = 'home'; }
    // a little life in the hand
    netHoop.y += Math.sin(a.t * 2.1) * 0.01;
    // the hoop must clear banks, rock ledges and the platform: over dry ground it rides above it
    if (game.spot) {
      const top = surfacesBelow(netHoop.x, netHoop.z, netHoop.y + 1.5, 3.5)[0];
      const wy0 = game.water.heightAt(netHoop.x, netHoop.z, game.time);
      if (top !== undefined && top > wy0 - 0.12) netHoop.y = Math.max(netHoop.y, top + 0.22);
    }
    // the hand never lets go: the hoop stays within the handle's reach
    const span = netHoop.distanceTo(netGrip), maxSpan = net.maxReach - 0.45;
    if (span > maxSpan) netHoop.sub(netGrip).multiplyScalar(maxSpan / span).add(netGrip);
    // Spherical camera clearance: guarantee the hoop & mesh bag never crowd or clip the lens
    const minCamDist = 0.95 + 0.36 * s;
    const camToHoop = V[1].subVectors(netHoop, eye);
    if (camToHoop.y > -0.32) {
      netHoop.y = eye.y - 0.32;
      camToHoop.y = -0.32;
    }
    const camDist = camToHoop.length();
    if (camDist < minCamDist) {
      if (camDist > 1e-4) {
        netHoop.copy(eye).addScaledVector(camToHoop, minCamDist / camDist);
      } else {
        netHoop.copy(eye).addScaledVector(f, minCamDist);
        netHoop.y = eye.y - 0.72;
      }
    }
    return { u, phase };
  }

  /* Solid surfaces near the angler (decks, platforms, rocks, hulls) for contact tests: built once
     per swim. Terrain is left to the swim's height function; water, glass, foliage cards and
     effects are not solid. Rays test every render layer (decks sit on the detail layer). */
  const solidRay = new THREE.Raycaster();
  solidRay.layers.enableAll();
  const DOWN = new THREE.Vector3(0, -1, 0);
  let solidCache = null;
  function solids() {
    if (solidCache && solidCache.spot === game.spot) return solidCache.list;
    const list = [], bb = new THREE.Box3(), eye = camera.position;
    if (game.spot && game.spot.root) {
      game.spot.root.updateMatrixWorld(true);
      game.spot.root.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.material || Array.isArray(o.material)) return;
        const mt = o.material;
        if (mt.transparent || mt.alphaTest > 0 || (mt.uniforms && (mt.uniforms.uFlow || mt.uniforms.uTime))) return;
        if (o.isInstancedMesh && o.count > 400) return;
        bb.setFromObject(o);
        if (!o.isInstancedMesh && Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) > 60) return;
        if (bb.distanceToPoint(eye) > 18) return;
        list.push(o);
      });
    }
    solidCache = { spot: game.spot, list };
    return list;
  }
  const rayFrom = new THREE.Vector3();
  /* every upward-facing surface top straight below (x, fromY, z), highest first; terrain included */
  function surfacesBelow(x, z, fromY, far = 4) {
    const out = [];
    const g = game.spot && game.spot.heightFn ? game.spot.heightFn(x, z) : -1e9;
    if (g < fromY) out.push(g);
    const list = solids();
    if (list.length) {
      solidRay.set(rayFrom.set(x, fromY, z), DOWN); solidRay.far = far;
      for (const h of solidRay.intersectObjects(list, false)) {
        if (h.face) { const ny = h.face.normal.clone().transformDirection(h.object.matrixWorld).y; if (ny < 0.3) continue; }
        out.push(h.point.y);
      }
    }
    return out.sort((a, b) => b - a);
  }
  game.surfacesBelow = surfacesBelow;

  /* 飞鱼: when the line and rod comfortably out-hold a small fish (< 4.5 kg) there is no net —
     it is lifted clean out of the water on the rod and swung round to the angler's feet.
     Any catch >= 4.5 kg is strictly forbidden from rod-swinging and must use landing gear. */
  game.canSwing = (c) => {
    if (!c || !c.weightKg || c.kind === 'shiba' || c.kind === 'dead') return false;
    if (c.weightKg >= 4.5) return false;
    const sp = c.kind === 'fish' ? SPECIES[c.id] : null;
    if (sp && sp.boss) return false;
    if (ALWAYS_HARPOON_IDS.has(c.id)) return false;
    return c.weightKg <= game.liftKg();
  };
  game.liftKg = () => liftKgFor(game.modeId || 'tai', game.modeLineKg || lineFor(game.modeId || 'tai').breakKg);
  const SWING_T = 1.15;
  /* where a swung fish comes down: the first dry surface (bank, platform, rock, deck) in front of
     the angler, then beside, then behind; with nothing dry in reach (the end of a pontoon) it
     finishes in the angler's hand. Ground comes from the terrain and from a downward ray against
     the swim's solid meshes, so platforms and decks count and water never does. */
  function dryLandingSpot(fishPos, size) {
    const eye = camera.position;
    const f = new THREE.Vector3(fishPos.x - eye.x, 0, fishPos.z - eye.z);
    if (f.lengthSq() < 1e-6) f.set(0, 0, -1);
    f.normalize();
    // dry surfaces straight below a point, within reach of the angler's height
    // (only the TOP surface counts: a ledge under a rising bank is inside the ground, so a point
    // whose top is out of reach is rejected rather than landing on something lower)
    const surfaces = (x, z) => {
      const wy = game.water ? game.water.heightAt(x, z, game.time) : -1e9;
      const g = game.spot && game.spot.heightFn ? game.spot.heightFn(x, z) : -1e9;
      const all = surfacesBelow(x, z, Math.max(eye.y + 0.2, g + 0.5), 6);
      const top = all.length ? all[0] : -1e9;
      return top > wy + 0.03 && top < eye.y - 0.45 && top > eye.y - 2.6 ? [top] : [];
    };
    // the angler's own floor: the highest dry surface a body-height below the eye (the deck or
    // platform they sit or stand on, not the ground under it)
    const under = surfaces(eye.x, eye.z).filter((y) => y < eye.y - 0.9);
    const floorY = under.length ? under[0] : eye.y - 1.4;
    let best = null;
    for (const r of [0.5, 0.7, 0.9, 1.1, 1.3]) {
      for (let k = -5; k <= 5; k++) {
        const ang = k * 0.5;                       // ±150° around the line to the fish
        const cs = Math.cos(ang), sn = Math.sin(ang);
        const x = eye.x + (f.x * cs - f.z * sn) * r, z = eye.z + (f.x * sn + f.z * cs) * r;
        const y = surfaces(x, z)[0];               // the top surface: never under a deck
        if (y === undefined) continue;
        // level with the angler's floor, in front (in view), about a rod-butt's length out: near
        // enough to reach, far enough that a downward glance still sees it kick
        const score = -Math.abs(y - floorY) * 3 + cs * 1.2 - Math.abs(r - 0.9) * 0.8;
        if (!best || score > best.score) best = { score, at: new THREE.Vector3(x, y + 0.03 + size * 0.09, z) };
      }
    }
    if (best) return { at: best.at, inHand: false };
    return { at: new THREE.Vector3(eye.x + f.x * 0.5, eye.y - 0.72, eye.z + f.z * 0.5), inHand: true };
  }
  game.swingLand = (pos, c, done) => {
    game.netAnim = null; net.group.visible = false; gaff.group.visible = false; harpoon.group.visible = false;
    const size = c && c.lengthCm ? c.lengthCm / 100 : 0.3;
    const spot = dryLandingSpot(pos, size);
    game.swingAnim = { from: pos.clone(), to: spot.at, inHand: spot.inHand, t: 0, size, done, c, spin: rand(-2, 2) };
    game.netPose = null;
    sfx.whoosh(0.5);
    bus.emit('hint', 'swung');
  };
  function swingPre(dt) {
    const a = game.swingAnim;
    if (!a) return;
    a.t += dt;
    const u = clamp(a.t / SWING_T);
    const k = u < 0.55 ? smooth(0, 1, u / 0.55) : 1;
    const p = (a.pos || (a.pos = new THREE.Vector3()));
    p.lerpVectors(a.from, a.to, k);
    // a high arc out of the water, then it falls to the ground and settles. The arc stays out of
    // the lens: never above chest height, and never within 0.7 m of the eye sideways (it comes
    // round in front of the angler, over the rail or bank edge, not through the face).
    p.y += Math.sin(Math.PI * clamp(u / 0.75)) * (1.1 + a.size * 0.9);
    const eye = camera.position;
    p.y = Math.min(p.y, eye.y - 0.45 - a.size * 0.5);
    const ex = p.x - eye.x, ez = p.z - eye.z, eh = Math.hypot(ex, ez);
    if (eh < 0.7 && u < 0.75) {
      const fx = a.from.x - eye.x, fz = a.from.z - eye.z, fl = Math.hypot(fx, fz) || 1;
      const nx = eh > 1e-3 ? ex / eh : fx / fl, nz = eh > 1e-3 ? ez / eh : fz / fl;
      p.x = eye.x + nx * 0.7; p.z = eye.z + nz * 0.7;
    }
    if (u < 0.75) {
      // swinging: nose up, body hanging from the hook, turning like a pendulum
      const sw = Math.sin(u * Math.PI) * a.spin * 0.35;
      const q = a.q || (a.q = new THREE.Quaternion());
      const o = new THREE.Object3D();
      o.position.copy(p);
      o.lookAt(p.x + (a.to.x - a.from.x), p.y + 0.25, p.z + (a.to.z - a.from.z));
      o.rotateX(-0.5 + Math.sin(u * 9) * 0.15);
      o.rotateY(sw);
      q.copy(o.quaternion);
      game.netPose = { pos: p, quat: q };
    } else if (a.inHand) {
      // caught by the line in the hand: hangs nose-up from the hook, kicking
      const q = a.q || (a.q = new THREE.Quaternion());
      const o = new THREE.Object3D();
      o.position.copy(p);
      o.lookAt(p.x, p.y + 1, p.z + 0.001);
      o.rotateZ(Math.sin(a.t * 11) * 0.25 * Math.max(0, 1.6 - a.t));
      q.copy(o.quaternion);
      game.netPose = { pos: p, quat: q };
    } else {
      // on the ground: lies on its side and flops twice
      const flop = Math.sin((u - 0.75) / 0.25 * Math.PI * 3) * 0.25 * (1 - u);
      const q = a.q || (a.q = new THREE.Quaternion());
      const o = new THREE.Object3D();
      o.position.copy(p);
      o.lookAt(p.x + Math.cos(a.spin), p.y, p.z + Math.sin(a.spin));
      o.rotateZ(Math.PI / 2 + flop);
      q.copy(o.quaternion);
      game.netPose = { pos: p, quat: q };
    }
    if (!a.splashed && u > 0.18) { a.splashed = true; fx.splash(a.from.x, a.from.z, 0.7 + a.size); sfx.splash(0.6); }
    if (!a.thud && u >= 1 && !a.inHand) {
      // a fish on the bank or the deck: a wet slap, not a dropped box
      a.thud = true; sfx.deckSlap(0.4 + a.size, game.spot && game.spot.boat ? 'deck' : game.modeId === 'ice' ? 'ice' : 'bank');
      fx.normal.spawn(a.to.x, a.to.y + 0.02, a.to.z, { life: 0.6, vx: 0, vy: 0.2, vz: 0, grav: -0.05, size: 0.05, grow: 5, alpha: 0.25, color: [0.7, 0.68, 0.6] });
    }
    if (a.t >= SWING_T * 1.25) {           // u is clamped to 1: the hold on the ground is timed from a.t
      game.swingAnim = null; game.netPose = null;
      a.done && a.done();
    }
  }

  /* before the mode moves its fish: where the net / gaff / harpoon wants the fish this frame */
  function netPre(dt) {
    const a = game.netAnim;
    if (!a) { if (!game.swingAnim) game.netPose = null; return; }
    a.t += dt;
    const dur = a.dur || NET_T;
    const u = clamp(a.t / dur);
    const fm = game.mode && game.mode.fish;
    const eye = camera.position;

    if (a.tool === 'gaff') {
      const rVec = V[0].set(-a.dirF.z, 0, a.dirF.x);
      netGrip.copy(eye).addScaledVector(rVec, a.side * 0.24).add(V[1].set(0, -0.44, 0)).addScaledVector(a.dirF, 0.42);
      const wy = game.water ? game.water.heightAt(a.at.x, a.at.z, game.time) : a.wy;
      const target = V[2].copy(a.at).setY(wy - 0.08);
      const st = gaff.poseStrike(netGrip, target, u, fm && fm.group, { side: a.side, onBoat: !!a.onBoat, waterY: wy, eyePos: eye, fishLenM: a.len });
      a.gaffState = st;
      a.phase = st.phase;
      // Update netHoop to the live gaff focus so camera framing centers the hook-set & hoisted fish!
      if (!st.struck) {
        netHoop.lerpVectors(st.splashPos, st.hookWorldPos, 0.35);
      } else {
        netHoop.copy(st.fishPos);
        netHoop.y -= Math.min(0.18, a.len * 0.12);
      }
      if (st.strikeHit) {
        fx.splash(st.splashPos.x, st.splashPos.z, 1.2 + Math.min(0.45, a.len * 0.3));
        for (let i = 0; i < 12; i++) {
          fx.normal.spawn(
            st.splashPos.x + rand(-0.12, 0.12), wy + 0.03, st.splashPos.z + rand(-0.12, 0.12),
            { life: rand(0.42, 0.72), vx: rand(-0.65, 0.65), vy: rand(1.3, 2.8), vz: rand(-0.65, 0.65), grav: 9.8, size: rand(0.014, 0.030), alpha: 0.85, color: [0.86, 0.93, 0.98], water: 'above' }
          );
        }
        if (game.water && game.water.addRipple) game.water.addRipple(st.splashPos.x, st.splashPos.z, 0.42);
        sfx.splash(0.88);
        sfx.thud && sfx.thud(0.55);
        game.shake = Math.max(game.shake, 0.24);
      }
      game.netPose = st.struck ? { pos: st.fishPos, quat: st.fishQuat } : { pos: target.clone(), quat: null };
      if (fm && fm.group) a.fishGroup = fm.group;
      return;
    }

    if (a.tool === 'harpoon') {
      const wy = game.water ? game.water.heightAt(a.at.x, a.at.z, game.time) : a.wy;
      const railPos = V[0].copy(eye).addScaledVector(a.dirF, a.onBoat ? 1.05 : 0.62);
      railPos.y = a.onBoat ? Math.max(wy + 0.65, eye.y - 0.78) : (eye.y - 0.56);
      const target = V[1].copy(a.at).setY(wy - 0.10);
      const hs = harpoon.poseSecure(railPos, wy, target, u, a.len, {
        side: a.side,
        onBoat: !!a.onBoat,
        time: game.time,
        eyePos: eye,
        fishGroup: fm && fm.group
      });
      a.harpoonState = hs;
      a.phase = hs.phase;
      // Update netHoop so camera frames incoming bronze dart -> dorsal strike -> tail-noose secure!
      if (u < 0.24) {
        netHoop.lerpVectors(hs.hitWorldPos, hs.dartTipWorldPos, 0.30);
      } else if (u < 0.54) {
        netHoop.lerpVectors(hs.hitWorldPos, hs.fishPos, 0.35);
      } else {
        netHoop.copy(hs.fishPos).multiplyScalar(0.55)
          .addScaledVector(hs.hitWorldPos, 0.25)
          .addScaledVector(hs.tailWorldPos, 0.20);
      }
      if (hs.dartHit) {
        const spScale = 1.55 + clamp(a.len * 0.28, 0, 0.65);
        fx.splash(hs.hitWorldPos.x, hs.hitWorldPos.z, spScale);
        // 3D vertical water plume column on thunderous bronze dart penetration
        for (let i = 0; i < 22; i++) {
          fx.normal.spawn(
            hs.hitWorldPos.x + rand(-0.16, 0.16), wy + 0.04, hs.hitWorldPos.z + rand(-0.16, 0.16),
            { life: rand(0.55, 0.95), vx: rand(-0.95, 0.95), vy: rand(1.9, 4.5), vz: rand(-0.95, 0.95), grav: 9.8, size: rand(0.018, 0.042), alpha: 0.90, color: [0.88, 0.94, 0.99], water: 'above' }
          );
        }
        if (game.water && game.water.addRipple) game.water.addRipple(hs.hitWorldPos.x, hs.hitWorldPos.z, 0.65);
        sfx.splash(0.96);
        sfx.thud && sfx.thud(0.82);
        game.shake = Math.max(game.shake, 0.42);
      }
      if (hs.nooseCinch) {
        fx.splash(hs.tailWorldPos.x, hs.tailWorldPos.z, 0.90);
        if (game.water && game.water.addRipple) game.water.addRipple(hs.tailWorldPos.x, hs.tailWorldPos.z, 0.38);
        sfx.splash(0.60);
      }
      game.netPose = { pos: hs.fishPos, quat: hs.fishQuat };
      if (fm && fm.group) a.fishGroup = fm.group;
      return;
    }

    const { phase } = netPoints(a);
    a.phase = phase;
    net.pose(netGrip, netHoop);
    if (phase === 'lead') {
      const k = smooth(0, 1, (u - 0.28) / 0.24);
      const p = (a.leadPos || (a.leadPos = new THREE.Vector3())).lerpVectors(a.fishFrom, V[10].copy(netHoop).setY(a.wy - 0.05), k);
      game.netPose = { pos: p, quat: null };
    } else if (phase === 'lift' || phase === 'home') {
      if (net.cradlePose) {
        const cp = net.cradlePose(a.len, a.cradle || (a.cradle = { side: a.side }));
        cp.side = a.side;
        if (!a.splashed) { a.splashed = true; fx.splash(a.at.x, a.at.z, 0.9 + a.len * 0.35); sfx.splash(0.7); }
        game.netPose = { pos: cp.pos, quat: cp.quat };
      } else {
        const p = net.inside(0.5, a.bagPos || (a.bagPos = new THREE.Vector3()));
        const ax = net.axis(V[11]); ax.y = 0; ax.normalize().applyAxisAngle(V[12].set(0, 1, 0), 0.5 * a.side);
        const q = a.bagQuat || (a.bagQuat = new THREE.Quaternion());
        const o = new THREE.Object3D();
        o.position.copy(p); o.lookAt(p.x + ax.x, p.y + 0.05, p.z + ax.z); o.rotateZ(Math.PI / 2 * -a.side);
        q.copy(o.quaternion);
        if (!a.splashed) { a.splashed = true; fx.splash(a.at.x, a.at.z, 0.9); sfx.splash(0.7); }
        game.netPose = { pos: p, quat: q };
      }
    } else {
      game.netPose = a.fishFrom ? { pos: a.fishFrom, quat: null } : null;
    }
    if (fm && fm.group) a.fishGroup = fm.group;
  }

  /* after the mode: the bag drapes round the fish, drips, and the sequence ends */
  function netPost(dt) {
    const a = game.netAnim;
    if (!a) return;
    const dur = a.dur || NET_T;
    const fm = game.mode && game.mode.fish;

    if (a.tool === 'gaff') {
      const st = a.gaffState;
      if (fm && fm.animate && st) fm.animate(game.time, { speed: 0.35, bend: st.bend, struggle: st.struggle });
      if (st && st.struck && Math.random() < dt * 22 && st.fishPos) {
        fx.normal.spawn(st.fishPos.x + (Math.random() - 0.5) * 0.18, st.fishPos.y - a.len * 0.35, st.fishPos.z + (Math.random() - 0.5) * 0.18, { life: 0.65, vy: -0.3, grav: 9.8, size: 0.011, alpha: 0.8, color: [0.84, 0.92, 0.98] });
      }
      if (a.t >= dur) {
        game.netAnim = null; game.netPose = null;
        gaff.group.visible = false;
        a.done && a.done();
      }
      return;
    }

    if (a.tool === 'harpoon') {
      const hs = a.harpoonState;
      if (fm && fm.animate && hs) fm.animate(game.time, { speed: 0.25, bend: hs.bend, struggle: hs.struggle });
      if (hs && hs.darted && hs.u < 0.62 && Math.random() < dt * 26) {
        const mx = lerp(hs.hitWorldPos.x, hs.cleatWorldPos.x, Math.random() * 0.75);
        const my = lerp(hs.hitWorldPos.y, hs.cleatWorldPos.y, Math.random() * 0.75);
        const mz = lerp(hs.hitWorldPos.z, hs.cleatWorldPos.z, Math.random() * 0.75);
        fx.normal.spawn(mx, my, mz, { life: 0.48, vx: rand(-0.2, 0.2), vy: rand(0.1, 0.55), vz: rand(-0.2, 0.2), grav: 9.8, size: 0.009, alpha: 0.78, color: [0.88, 0.94, 0.99] });
      }
      if (a.t >= dur) {
        game.netAnim = null; game.netPose = null;
        harpoon.group.visible = false;
        a.done && a.done();
      }
      return;
    }

    const wy = a.wy;
    const bottom = net.bottom(V[13]);
    const wet = clamp((wy - bottom.y) / 0.25 + (netHoop.y < wy ? 1 : 0), 0, 1);
    let load = null;
    if (fm && fm.group && (a.phase === 'lift' || a.phase === 'home')) {
      const cp = a.cradle;
      if (cp && cp.load) {
        load = cp.load;
        if (fm.animate) fm.animate(game.time, { speed: 0.3, bend: cp.bend, struggle: Math.sin(a.t * 2.7) > 0.75 ? 0.65 : 0.05 });
      } else {
        const g = fm.group, len = g.scale.x || a.len;
        const fwd = V[14].set(0, 0, 1).applyQuaternion(g.quaternion);
        load = { head: V[15].copy(g.position).addScaledVector(fwd, len * 0.45), tail: new THREE.Vector3().copy(g.position).addScaledVector(fwd, -len * 0.5), r: len * 0.13 };
        if (fm.animate) fm.animate(game.time, { speed: 0.3, bend: 0.55 * a.side, struggle: Math.sin(a.t * 2.7) > 0.75 ? 0.7 : 0.05 });
      }
      if (bottom.y > wy && Math.random() < dt * (a.phase === 'lift' ? 40 : 14)) fx.normal.spawn(bottom.x + (Math.random() - 0.5) * 0.25, bottom.y, bottom.z + (Math.random() - 0.5) * 0.25, { life: 0.7, vy: -0.3, grav: 9.8, size: 0.01, alpha: 0.8, color: [0.82, 0.9, 0.96] });
    }
    net.update(dt, game.time, { wet, load });
    if (a.t >= dur) {
      game.netAnim = null; game.netPose = null;
      net.group.visible = false;
      a.done && a.done();
    }
  }

  /* ---------- catch flow ---------- */

  bus.on('landed', (c) => {
    net.group.visible = false;
    gaff.group.visible = false;
    harpoon.group.visible = false;
    game.state = 'reveal';
    game.catch = c;
    recordCatch(c);
    engine.grade.uniforms.uFlash.value = 0.5;
    sfx.whoosh(0.8);
    reveal.show(c, () => bus.emit('reveal-ready', c));
  });

  game.cook = cook;
  game.startCook = (c) => { game.catch = c; reveal.hide(); game.state = 'cook'; cook.show(c, () => bus.emit('cook-ready', c)); };
  game.chooseCook = (key, dish = null) => cook.choose(key, (k) => bus.emit('cook-done', k, game.catch, cook.dish && cook.dish.id), dish);
  game.closeCook = () => { cook.hide(); game.catch = null; game.state = 'play'; if (game.mode) game.mode.afterReveal(); };

  game.closeReveal = () => {
    reveal.hide();
    game.catch = null;
    game.state = 'play';
    if (game.mode) game.mode.afterReveal();
  };

  /* ---------- the frame ---------- */

  let lookDrag = 0, rightDownAt = 0, rightMoved = 0;
  game.update = (dt) => {
    if (game.view === 'aquarium') {
      game.time += dt;
      engine.time = game.time;
      SHARED.uTime.value = game.time;
      game.aq.update(dt, game.uiBlockAq ? null : input);
      updateAudio(dt);
      return;
    }
    if (!game.feel) game.feel = createFeel(game, engine);
    game.feel.update(dt);
    dt *= game.feel.timeScale;
    game.time += dt;
    engine.time = game.time;
    SHARED.uTime.value = game.time;
    SHARED.uSunDir.value.copy(sky.sunDir);
    SHARED.uSunCol.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity * 0.35);
    SHARED.uWind.value = sky.weather.wind;
    if (game.scared && game.time > game.scaredUntil) game.scared = false;

    // right button: outside a fight, a quick click twitches the lure/fly and a drag looks around.
    // DURING a fight, Right-Hold is 100% dedicated to Pumping/Lifting the rod (zero camera-spin conflict!; hold Alt + drag if peeking around).
    const inp = input;
    const fightingNow = !!(game.mode && game.mode.state === 'fight');
    const altHeld = inp.keys.has('AltLeft') || inp.keys.has('AltRight');
    if (inp.rightPressed) { rightDownAt = game.time; rightMoved = 0; }
    if (inp.right) rightMoved += Math.abs(inp.dx) + Math.abs(inp.dy);
    const looking = inp.right && rightMoved > 6 && (!fightingNow || altHeld);
    if (looking) {
      game.lookYaw = clamp(game.lookYaw - inp.dx * 0.0035, -1.6, 1.6);
      game.lookPitch = clamp(game.lookPitch - inp.dy * 0.0035, -1.05, 0.6);
    } else if (game.state === 'idle') {
      // behind the title and the map, the view drifts slowly along the shore
      game.lookYaw = damp(game.lookYaw, Math.sin(game.time * 0.045) * 0.35, 0.6, dt);
      game.lookPitch = damp(game.lookPitch, 0.05, 0.6, dt);
    } else if (!inp.right || fightingNow) {
      game.lookYaw = damp(game.lookYaw, 0, fightingNow ? 2.2 : 0.9, dt);
      game.lookPitch = damp(game.lookPitch, 0, fightingNow ? 2.2 : 0.9, dt);
    }
    const quickRight = (!fightingNow && inp.rightReleased && rightMoved <= 6 && game.time - rightDownAt < 0.4) || game.injectTwitch;
    game.injectTwitch = false;
    // reel speed: wheel or 1-5; drag: Q/E or Shift + wheel
    const shift = inp.keys.has('ShiftLeft') || inp.keys.has('ShiftRight');
    let dragDelta = (inp.hit('KeyE') ? 1 : 0) - (inp.hit('KeyQ') ? 1 : 0);
    if (inp.wheel && shift) dragDelta -= inp.wheel;
    else if (inp.wheel && game.state === 'play' && !game.photo) { const g0 = game.reelGear; game.reelGear = clamp(game.reelGear - inp.wheel, 1, 5); if (g0 !== game.reelGear) bus.emit('gear', game.reelGear); }
    for (let k = 1; k <= 5; k++) if (inp.hit('Digit' + k)) { game.reelGear = k; bus.emit('gear', k); }
    // KeyP toggles the float/lure PiP inset when not typing in an input field
    {
      const ae = typeof document !== 'undefined' ? document.activeElement : null;
      const typing = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable));
      if (!typing && !game.paused && inp.hit('KeyP')) {
        game.pipOn = !game.pipOn;
        profile.settings.pipOn = game.pipOn;
        save();
        bus.emit('pip-toggled', game.pipOn);
      }
      if (!typing && !game.paused && inp.hit('KeyG')) {
        game.setPolarized(!game.polarized);
      }
    }
    // the drag can be set at any time, not only with a fish on: it is the reel's setting, and a
    // fraction of the line's rating so it means the same thing on any line
    if (dragDelta && game.modeId) {
      const d0 = game.dragFrac();
      const d1 = clamp(d0 + dragDelta * 0.05, 0.15, 0.9);
      if (d1 !== d0) {
        profile.drag = { ...(profile.drag || {}), [game.modeId]: d1 };
        save(); bus.emit('drag-change');
        bus.emit('hint', 'drag-set');
      }
    }
    const modeInp = {
      nx: inp.nx, ny: inp.ny, down: inp.down && !game.uiBlock, pressed: inp.pressed && !game.uiBlock, released: inp.released && !game.uiBlock,
      rightPressed: quickRight, dx: inp.dx, dy: inp.dy, wheel: 0, dragDelta, gear: game.reelGear,
      gearMul: [0.45, 0.7, 1, 1.35, 1.75][game.reelGear - 1], space: inp.hit('Space') || game.injectSpace, keyT: inp.hit('KeyT') || game.injectT, keyR: inp.hit('KeyR') || game.injectR,
      // hold F (or the touch button) to open the bail and let line out
      letOut: (inp.keys.has('KeyF') || game.holdLetOut) && !game.uiBlock && !game.photo
    };

    // the rig is only in hand while playing; the title and the map show an empty swim
    if (game.mode && game.mode.parts) { const show = game.state !== 'idle'; for (const p of game.mode.parts) if (p.visible !== show && p.userData.keepHidden !== true) p.visible = show; }
    // no rod for this method (a fish took it or it snapped, and no spare): nothing in hand and
    // nothing to cast until one is bought
    const rodless = !!(game.mode && game.mode.rod && !hasRodNow(game.modeId));
    if (rodless) {
      for (const p of game.mode.parts) p.visible = false;
      if (game.mode.state === 'ready') modeInp.pressed = modeInp.down = modeInp.released = false;
      if (!game.rodlessShown && game.state === 'play') {
        game.rodlessShown = true;
        bus.emit('rod-needed', game.modeId);
        // the shop, open at the rods: there is nothing else to do here until there is one
        if (game.ui && game.ui.openRods) setTimeout(() => game.ui.openRods(), 300);
      }
    } else game.rodlessShown = false;
    game.injectSpace = game.injectT = game.injectR = false;
    swingPre(dt);
    netPre(dt);
    // camera: seated or standing angler, with a little breathing and, at sea, the boat
    // (placed BEFORE the method updates, so the rod is posed from this frame's eye; what it frames
    //  (fish, tip, lean) is last frame's and eased anyway: the rod no longer lags the boat's heave)
    const spot = game.spot;
    let pos = V[2].copy(spot.angler);
    let roll = 0;
    if (spot.boat) {
      const b = spot.boat.update(dt, game.time);
      pos.add(b.offset); roll = b.roll;
      game.camPitchBoat = b.pitch;
    }
    pos.y += Math.sin(game.time * 0.9) * 0.004;
    const m = game.mode;
    if (m && m.camOffset) pos.add(m.camOffset);
    let fightYaw = 0, fightPitch = 0, fovT = 50;
    const swinging = !!(game.swingAnim && game.swingAnim.pos);
    const netTool = game.netAnim ? game.netAnim.tool : null;
    const netting = !!game.netAnim || swinging;    // a swung fish is followed like the net
    if (m && ((m.state === 'fight' || m.state === 'landing') && m.fishPos || netting)) {
      // frame the water where the fish is, not the fish itself when it is deep below; while
      // netting / gaffing / harpooning, track the active landing focal point in golden close-up.
      const fw = V[7].copy(swinging ? game.swingAnim.pos : netting ? netHoop : m.fishPos);
      if (netting && !swinging) {
        if (netTool === 'harpoon') fw.y += 0.08;
        else if (netTool === 'gaff') fw.y += (game.netAnim.gaffState && game.netAnim.gaffState.struck) ? -0.04 : 0.10;
        else fw.y += 0.25;
      }
      // (through the ice the fish is framed by the hole itself, not by looking down after it)
      const closeK = m.fight && game.modeId !== 'ice' ? m.fight.close || 0 : 0;
      const gaffHoisted = netTool === 'gaff' && game.netAnim.gaffState && game.netAnim.gaffState.struck;
      if (game.water && !gaffHoisted) fw.y = Math.max(fw.y, game.water.heightAt(fw.x, fw.z, game.time) - lerp(0.3, 2.5, closeK));
      const d = V[3].subVectors(fw, pos);
      const yawToFish = Math.atan2(-d.x, -d.z);
      let dy = yawToFish - game.camYaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const yawGain = (netTool === 'harpoon' || netTool === 'gaff') ? 0.92 : netting ? 0.85 : 0.6;
      const yawLim = (netTool === 'harpoon' || netTool === 'gaff') ? 0.95 : 0.7;
      fightYaw = clamp(dy * yawGain, -yawLim, yawLim);
      fovT = 44;
      // keep the bent tip and the fish's water both in frame: aim between them, widen if needed
      if (netting) {
        const pNet = Math.atan2(d.y, Math.hypot(d.x, d.z));
        if (netTool === 'harpoon') {
          fightPitch = clamp(pNet * 0.94 - (game.camPitch + game.lookPitch), -0.88, 0.45);
          fovT = 58;
        } else if (netTool === 'gaff') {
          fightPitch = clamp(pNet * 0.92 - (game.camPitch + game.lookPitch), -0.85, 0.50);
          fovT = 57;
        } else {
          fightPitch = clamp(pNet * 0.8 - (game.camPitch + game.lookPitch), -0.62, 0.4);
          fovT = 54;
        }
      } else if (m.rod) {
        const tp = m.rod.tipPos;
        const dT = V[6].subVectors(tp, pos);
        const pTip = Math.atan2(dT.y, Math.hypot(dT.x, dT.z));
        const pFish = Math.atan2(d.y, Math.hypot(d.x, d.z));
        const base = game.camPitch + game.lookPitch;
        // Frame both the entire curved rod tip-top AND the fish's water inside the viewport (never crop the bent tip off-screen!)
        const close = m.fight && game.modeId !== 'ice' ? m.fight.close || 0 : 0;
        const mid = lerp(pTip * 0.56 + pFish * 0.44, pFish + 0.08, close * 0.80);
        fightPitch = clamp(mid - base, lerp(-0.35, -0.9, close), 0.72);
        const spread = Math.abs(pTip - pFish) * (1 - close * 0.45) + 0.34;
        fovT = clamp(THREE.MathUtils.radToDeg(spread) * 1.38, lerp(50, 54, close), 66);
      } else fightPitch = -0.05;
      if (!netting) game.shake = Math.max(game.shake, m.fight ? m.fight.danger() * 0.25 : 0);
    } else if (m && m.state === 'ready' && game.modeId === 'lure') {
      fovT = 52;
    }
    if (m && m.fovT && !(m.state === 'fight' || m.state === 'landing')) fovT = m.fovT;
    // while the float rests, ease the view so it sits a little left of and below centre
    const focus = m && m.focus && game.state === 'play' ? m.focus() : null;
    let fwY = 0, fwP = 0;
    if (focus) {
      const d = V[5].subVectors(focus, pos);
      const yawTo = Math.atan2(-d.x, -d.z), pitchTo = Math.atan2(d.y, Math.hypot(d.x, d.z));
      const fovV = THREE.MathUtils.degToRad(camera.fov), fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);
      let dy = yawTo - game.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      fwY = clamp(dy - fovH * 0.06, -0.6, 0.6);
      fwP = clamp(pitchTo - game.camPitch + fovV * 0.12, -0.3, 0.25);
    }
    if (m && m.camBias && game.state === 'play') { const k = clamp(1 - Math.abs(game.lookPitch) * 2.5, 0, 1); fwY += (m.camBias.yaw || 0) * k; fwP += (m.camBias.pitch || 0) * k; }
    const heavyTrack = netTool === 'harpoon' || netTool === 'gaff';
    game.frameYaw = damp(game.frameYaw || 0, fwY, 1.3, dt);
    game.framePitch = damp(game.framePitch || 0, fwP, 1.3, dt);
    game.fy = damp(game.fy || 0, fightYaw, heavyTrack ? 7.5 : 2.5, dt);
    game.fp = damp(game.fp || 0, fightPitch, heavyTrack ? 7.5 : 2.5, dt);
    game.fov = damp(game.fov, fovT, heavyTrack ? 6.0 : 2, dt);
    game.shake = damp(game.shake, 0, 3, dt);
    const sh = game.shake * 0.01;
    const fo = game.feel.offset;
    let walkPitch = 0, walkRoll = 0, walkFov = 0;
    if (game.walkIn && !game.warmingCurtain && game.state === 'play') {
      const w = game.walkIn;
      w.t += dt;
      const u = clamp(w.t / w.dur, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2.75);
      const rem = 1 - ease;
      const distBack = spot.boat ? 0.72 : 1.95;
      const fwdX = -Math.sin(game.camYaw), fwdZ = -Math.cos(game.camYaw);
      const rightX = Math.cos(game.camYaw), rightZ = -Math.sin(game.camYaw);
      const stride = Math.sin(u * Math.PI * 3.0);
      const bobY = Math.abs(stride) * 0.036 * rem;
      const swayLat = stride * 0.022 * rem;
      pos.x += fwdX * (-distBack * rem) + rightX * swayLat;
      pos.z += fwdZ * (-distBack * rem) + rightZ * swayLat;
      pos.y += bobY;
      walkPitch = 0.085 * rem - Math.abs(stride) * 0.012 * rem;
      walkRoll = stride * 0.011 * rem;
      walkFov = 4.5 * rem;
      const stepPhase = Math.floor(u * 3);
      if (stepPhase > w.steps && stepPhase <= 3) {
        w.steps = stepPhase;
        if (sfx.thud) sfx.thud(0.08);
      }
      if (u >= 1) game.walkIn = null;
    }

    if (game.photo) game.photo.update(dt, input);
    else {
      const preBakeOff = game.preBakeYaw != null ? game.preBakeYaw : 0;
      camera.position.copy(pos).add(V[4].set(rand(-sh, sh) + fo.x, rand(-sh, sh) + fo.y, 0));
      camera.rotation.set(
        game.camPitch + game.lookPitch + game.fp + game.framePitch + (game.camPitchBoat || 0) + fo.pitch + walkPitch,
        game.camYaw + game.lookYaw + game.fy + game.frameYaw + fo.yaw + preBakeOff,
        roll + fo.roll + walkRoll,
        'YXZ'
      );
      camera.fov = game.fov + game.feel.punch + walkFov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    // a dead fish on the surface takes priority over whatever the method would do with a click
    const scooped = game.state === 'play' && !game.paused && scoopFloater(modeInp);
    if (game.state === 'play' && game.mode && !game.paused && !scooped) game.mode.update(dt, modeInp);
    else if (game.mode && game.state !== 'play') game.mode.update(dt, { nx: 0, ny: 0, down: false, pressed: false, released: false, rightPressed: false, dx: 0, dy: 0, wheel: 0, space: false });
    // the drag setting is the reel's, not the fight's: it holds even between fish
    applyDrag();
    // A mode builds holds from its rod's world matrices, and a mode that is mid-rebuild (a new
    // swim, a drilled hole, a fish at the origin for one frame) can hand the arms a rod whose
    // base is not yet finite. That NaN reaches the sleeve geometry, where it is permanent.
    // Catch it at the source: if the rod is not finite this frame, do not rebuild the arms.
    if (game.mode && game.mode.rod) {
      const r = game.mode.rod;
      game.mode.rodBroken = !Number.isFinite(r.base.x + r.base.y + r.base.z + r.axis.x + r.axis.y + r.axis.z);
    }

    // hands on the rod
    const hasRod = m && m.rod && game.state === 'play' && game.view === 'swim' && !rodless;
    const showHandsNow = handsEnabled && !!hasRod && game.showArms !== false && !game.photo;
    if (arms) arms.setVisible(showHandsNow);
    // the lower body: only where the angler stands on ground (not on a boat deck)
    const showLegs = !!hasRod && !game.photo && !spot.boat;
    legs.setVisible(showLegs);
    if (showLegs) {
      // the eye point is set 1.68 m above whatever the angler stands on (bank, platform, ice)
      const ground = spot.angler.y - 1.68;
      legs.update(camera, m.camOffset && m.camOffset.y < -0.3 ? 'sit' : 'stand', ground, game.camYaw, { seat: game.modeId === 'ice' ? 'bucket' : 'none' });
    }
    if (arms && showHandsNow && !(m && m.rodBroken)) {
      arms.lastYaw = game.camYaw;
      if (!(m.armsCustom && m.armsCustom(arms, camera))) {
        const kind = m.rod.kind || (game.modeId === 'tai' ? 'pole' : 'spin');
        const holds = holdsFor(m.rod, kind, arms.body, { lift: m.liftT || 0, lineHand: m.lineHand || null, thumbPress: m.thumbK || 0, lineOpen: !!m.lineHandOpen, cast: m.state === 'casting' || m.state === 'cast' });
        if (game.netAnim) {
          const a = game.netAnim;
          if (net.group.visible) {
            // the free hand round the net's grip, thumb along the handle toward the hoop
            const along = V[8].subVectors(netHoop, netGrip).normalize();
            const palm = V[9].set(0, -1, 0).addScaledVector(along, 0.3).addScaledVector(V[10].set(-a.dirF.z, 0, a.dirF.x), -a.side * 0.6).normalize();
            holds[a.side > 0 ? 'right' : 'left'] = { at: netGrip.clone(), thumb: along.clone(), palm: palm.clone(), pose: 'grip' };
          } else if (gaff.group.visible && a.gaffState) {
            const along = V[8].subVectors(a.gaffState.hookWorldPos, a.gaffState.handWorldPos).normalize();
            const palm = V[9].set(0, -1, 0).addScaledVector(along, 0.28).addScaledVector(V[10].set(-a.dirF.z, 0, a.dirF.x), -a.side * 0.55).normalize();
            holds[a.side > 0 ? 'right' : 'left'] = { at: a.gaffState.handWorldPos.clone(), thumb: along.clone(), palm: palm.clone(), pose: 'grip' };
          } else if (harpoon.group.visible && a.harpoonState && a.side > 0) {
            const along = V[8].subVectors(a.harpoonState.hitWorldPos, a.harpoonState.handWorldPos).normalize();
            const palm = V[9].set(0, -1, 0).addScaledVector(along, 0.25).normalize();
            holds.right = { at: a.harpoonState.handWorldPos.clone(), thumb: along.clone(), palm: palm.clone(), pose: 'grip' };
          }
        }
        arms.solve(camera, game.camYaw, holds, game.time);
      }
    }

    updateLineSfx(dt);
    updateEndgame(dt);
    game.tickClock(dt);
    // the season as smooth weights: day of year → spring/summer/autumn/winter, blended over a
    // fortnight at each change so nothing pops
    {
      const d = game.day || 105, sw = SHARED.uSeason.value;
      const bump = (c, w) => { let x = Math.abs(((d - c + 547.5) % 365) - 182.5); return clamp(1 - Math.max(0, x - w) / 14, 0, 1); };
      sw.set(bump(105, 32), bump(197, 32), bump(289, 32), bump(15, 32));
      const sum = sw.x + sw.y + sw.z + sw.w || 1; sw.multiplyScalar(1 / sum);
      SHARED.uHour.value = game.hour || 9;
    }
    // 钓况 inputs for the bite roll: season, weather, hour, the sun, the water under the bait
    {
      env.season = seasonOf(game.day); env.weather = game.weatherName; env.hour = game.hour; env.sunElev = sky.current.elev;
      const bp = m && m.baitPos ? m.baitPos() : null;
      env.bottom = m && m.bottomM ? m.bottomM : bp && spot.depthAt ? Math.max(0.3, spot.depthAt(bp.x, bp.z)) : 3;
    }
    sky.holdEnv = game.state !== 'play'
      || !!(game.netAnim || game.swingAnim)
      || !!(m && ['fight', 'landing', 'hand', 'tipland', 'strike', 'striking', 'bite', 'take'].includes(m.state))
      || !!(game.warmup && !game.warmup.status.ready);
    sky.update(dt, game.time);
    sky.sky.position.copy(camera.position);
    if (game.water) game.water.update(dt, game.time, { sky, scene, camera });
    for (const w of spot.extraWater || []) { w.update(dt, game.time, { sky, scene, camera }); if (w.noMirror) w.uniforms.uUseRefl.value = 0; }
    spot.update(dt, game.time);
    if (spot.setNight) spot.setNight(sky.current.night);
    if (game.life) game.life.update(dt, game.time, { night: sky.current.night });
    if (game.life2) game.life2.update(dt, game.time, { night: sky.current.night });
    updateChum(dt);
    updateBlast(dt);
    if (!game.wfx) game.wfx = createWeatherFx(game);
    game.wfx.update(dt);
    // spray and mist are lit by the sky: sun plus sky on top, sky alone underneath
    if (fx.blastFx && fx.blastFx.active) {
      fx.blastLit.copy(sky.sun.color).multiplyScalar(sky.sun.intensity * 0.22);
      fx.blastLit.r += sky.hemi.color.r * sky.hemi.intensity * 0.75; fx.blastLit.g += sky.hemi.color.g * sky.hemi.intensity * 0.75; fx.blastLit.b += sky.hemi.color.b * sky.hemi.intensity * 0.75;
      fx.blastShade.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.55).lerp(scene.fog ? scene.fog.color : sky.hemi.color, 0.35);
    }
    fx.update(dt, game.time, camera);
    netPost(dt);
    // floating casualties of the blast: belly-up with slight side list, limp body/fins, gentle wave bob & faint ripples
    for (let i = game.floaters.length - 1; i >= 0; i--) {
      const f = game.floaters[i];
      f.t += dt;
      if (!f.side) f.side = i % 2 === 0 ? 1 : -1;
      const wy = game.water.heightAt(f.p.x, f.p.z, game.time);
      const y0 = f.keep ? f.p.y : -1.5;
      const bob = Math.sin(game.time * 1.65 + i * 1.3) * 0.008;
      f.model.group.position.x = f.p.x + Math.sin(game.time * 0.35 + i * 1.7) * 0.03;
      f.model.group.position.z = f.p.z + Math.cos(game.time * 0.31 + i * 2.1) * 0.03;
      f.model.group.position.y = f.t < 0 ? y0 : lerp(y0, wy + 0.018 + bob, clamp(f.t / 1.5));
      f.model.group.rotation.order = 'YXZ';
      f.model.group.rotation.z = (f.side || 1) * (Math.PI * 0.86) + Math.sin(game.time * 1.4 + i) * 0.07;
      f.model.group.rotation.x = Math.sin(game.time * 0.9 + i) * 0.05;
      if (f.model.animate) f.model.animate(game.time, { speed: 0, struggle: 0, bend: 0.08 });
      if (f.t >= 0.85 && game.water && game.water.addRipple) {
        if (!f.surfaced) {
          f.surfaced = true;
          game.water.addRipple(f.model.group.position.x, f.model.group.position.z, 0.075);
        } else {
          f.rippleT = (f.rippleT ?? 2.4) - dt;
          if (f.rippleT <= 0) {
            f.rippleT = rand(2.8, 5.6);
            game.water.addRipple(f.model.group.position.x, f.model.group.position.z, 0.03 + Math.random() * 0.025);
          }
        }
      }
      if (game.time > f.until) { if (!f.keep) { scene.remove(f.model.group); disposeTree(f.model.group); } game.floaters.splice(i, 1); }
    }
    reveal.update(dt, game.state === 'reveal' ? inp : null);
    cook.update(dt, game.state === 'cook' ? inp : null);
    if (game.warmup && game.state !== 'cook') {
      if (game.warmingCurtain === true) {
        flushCustomTexGPU(renderer);
        for (let i = 0; i < 6 && !game.warmup.status.ready; i++) game.warmup.update(0.005);
      } else {
        game.warmup.update(dt);
      }
    }
    updateAudio(dt);

    // grade: danger tint during a fight, flash decays, underwater wobble in the lure cam is separate
    const g = engine.grade.uniforms;
    g.uFlash.value = damp(g.uFlash.value, 0, 5, dt);
    g.uDanger.value = damp(g.uDanger.value, m && m.fight ? m.fight.danger() : 0, 6, dt);
    const c = sky.current;
    g.uTint.value.setRGB(...c.tint); g.uLift.value.setRGB(...c.lift); g.uSat.value = c.sat;
    if (m && m.setGlow) m.setGlow(c.night);
  };

  // drifting motes around the underwater camera, drawn only in the inset
  const MOTES = 260;
  const mPos = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES * 3; i++) mPos[i] = (Math.random() - 0.5) * 3;
  const mGeo = new THREE.BufferGeometry(); mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, new THREE.PointsMaterial({ color: 0xc8e0c8, size: 0.012, transparent: true, opacity: 0.55, depthWrite: false }));
  motes.visible = false; motes.frustumCulled = false;
  scene.add(motes);

  /* PiP: the float cam or the lure cam, if the method has one right now. */
  const underFog = new THREE.Color(0x2f6a5c), underTintC = new THREE.Color();
  game.pip = () => {
    if (!game.pipOn || game.photo || game.state !== 'play' || !game.mode || !game.mode.pipInfo) return null;
    const info = game.mode.pipInfo();
    if (!info) return null;
    info.camera.layers.enable(1);
    info.camera.aspect = 1; info.camera.updateProjectionMatrix();
    const aspect = engine.width / engine.height;
    const r = aspect > 1 ? 0.15 : 0.12;
    const rPx = r * engine.height;
    // on a tall window the inset sits above mid-screen: the swim name and the fight card live there
    const center = info.center || [1 - (86 + rPx + 16) / engine.width, aspect > 1 ? 0.52 : 0.42];
    let saved = null, bagVis = null;
    return {
      camera: info.camera, center, radius: r, label: info.label,
      prepare() {
        if (info.hide) info.hide.forEach((o) => { o.visible = false; });
        if (net.bag) { bagVis = net.bag.visible; net.bag.visible = false; }
        // the planar reflection belongs to the main camera; the inset uses the sky probe
        if (game.water && game.water.uniforms.uUseRefl) { game.water._refl = game.water.uniforms.uUseRefl.value; game.water.uniforms.uUseRefl.value = 0; }
        if (info.under) {
          motes.visible = true;
          motes.position.copy(info.camera.position);
          motes.rotation.y = game.time * 0.02; motes.position.y += Math.sin(game.time * 0.3) * 0.1;
        }
        if (info.under && scene.fog) {
          saved = { c: scene.fog.color.clone(), n: scene.fog.near, f: scene.fog.far };
          // one water colour for the fog and for the surface seen from below: blue-green at sea,
          // green and murkier in fresh water; darker as the light goes
          const spot = game.spot;
          const tint = spot.underTint != null ? underTintC.set(spot.underTint) : underFog;
          scene.fog.color.copy(tint).multiplyScalar(0.45 + 0.75 * clamp(sky.sunDir.y * 3, 0.15, 1));
          scene.fog.near = spot.underFogDensity || 0.12; scene.fog.far = 0.0001;
          for (const w of [game.water, ...(spot.extraWater || [])]) {
            if (!w || !w.uniforms.uUnderFog) continue;
            w._uf = w.uniforms.uUnderFog.value.clone();
            w.uniforms.uUnderFog.value.copy(scene.fog.color);
          }
        }
      },
      restore() {
        motes.visible = false;
        if (bagVis !== null && net.bag) { net.bag.visible = bagVis; bagVis = null; }
        if (info.hide) info.hide.forEach((o) => { o.visible = true; });
        if (game.water && game.water.uniforms.uUseRefl) game.water.uniforms.uUseRefl.value = game.water._refl;
        if (saved) {
          scene.fog.color.copy(saved.c); scene.fog.near = saved.n; scene.fog.far = saved.f;
          for (const w of [game.water, ...((game.spot && game.spot.extraWater) || [])]) if (w && w._uf) { w.uniforms.uUnderFog.value.copy(w._uf); w._uf = null; }
        }
      }
    };
  };

  let renderParity = 0, lastShadowSpot = null;
  game.render = () => {
    renderParity = (renderParity + 1) & 1023;
    const spotChanged = game.spot !== lastShadowSpot;
    if (spotChanged) lastShadowSpot = game.spot;
    // Stagger shadow map (even frames) and planar water reflection (odd frames) so both heavy secondary passes never stack
    const idleStride = game.state === 'idle' ? 4 : 2;
    renderer.shadowMap.needsUpdate = spotChanged || (renderParity % idleStride === 0);
    if (game.view === 'aquarium') { game.lastPip = null; reveal.pass.enabled = false; cook.pass.enabled = false; engine.render(game.aq.scene, game.aq.camera, null); return; }
    const p = game.pip();
    game.lastPip = p;
    engine.render(scene, camera, p);
  };

  engine.beforeRender.push((r, s, c) => {
    const reflStride = game.state === 'idle' ? 3 : 2;
    if (game.water && (renderParity % reflStride === 1 || renderParity <= 2)) {
      const bagWasVis = net.bag && net.bag.visible;
      if (bagWasVis) net.bag.visible = false;
      game.water.renderReflection(r, s, c, engine.quality, engine.width * r.getPixelRatio(), engine.height * r.getPixelRatio());
      if (bagWasVis) net.bag.visible = true;
    }
  });

  game.heat = heatNow;
  game.firstInteraction = () => initAudio();
  game.warmup = createWarmup(game, engine);
  game.isWarming = () => !!(game.warmup && !game.warmup.status.ready);
  // what lives for the whole session (sky, fx pools, hands, legs, net); everything else in the
  // scene belongs to a swim or a method and is freed when it goes
  game.persistent = new Set(scene.children);
  return game;
}
