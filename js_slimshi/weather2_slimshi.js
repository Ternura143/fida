/* The sky's moods beyond the presets: god rays and lens flare from wherever the sun is on
   screen, rain on the lens, thunderstorms with multi-pulse forked & sheet lightning and
   rolling thunder, and time that flows on its own from dawn to night if the player wants it to. */

import * as THREE from 'three';
import { clamp, damp, rand } from './core_slimshi.js';
import { VISTA_LIGHT } from './sky_slimshi.js';
import { sfx } from './audio_slimshi.js';

const RAYS = { dawn: 0.92, morning: 0.55, noon: 0.22, golden: 1.0, dusk: 0.82, night: 0 };
const ORDER = ['dawn', 'morning', 'noon', 'golden', 'dusk', 'night'];

/* Pre-allocated control-point pools & scratch math objects so lightning generation allocates
   zero temporary Vector3/Color instances during gameplay. TubeGeometry bakes its vertex buffers
   synchronously inside its constructor, so control arrays are safely reused across strikes. */
const MAIN_SEGS = 22;
const FORK_SEGS = 6;
const _mainPts = Array.from({ length: MAIN_SEGS + 1 }, () => new THREE.Vector3());
const _forkPts = Array.from({ length: FORK_SEGS + 1 }, () => new THREE.Vector3());
const _boltBase = new THREE.Vector3();
const _boltTop = new THREE.Vector3();
const _strikeDir = new THREE.Vector3();
const _elecHemiSky = new THREE.Color(0x9ebaff);
const _elecHemiGnd = new THREE.Color(0x26344e);
const _elecCloudLit = new THREE.Color(0.76, 0.88, 1.42);
const _elecCloudDark = new THREE.Color(0.24, 0.31, 0.54);
const _elecWaterSpec = new THREE.Color(0.82, 0.94, 1.45);
const _tmpCol = new THREE.Color();

/* Build main plasma trunk + 3 jagged leader forks with zero scratch Vector3 allocations */
function buildBoltGeometries(top, bottom, outMain, outForks) {
  _mainPts[0].copy(top);
  for (let i = 1; i <= MAIN_SEGS; i++) {
    const t = i / MAIN_SEGS;
    const spread = 18 * (1 - t * 0.52);
    const p = _mainPts[i];
    p.lerpVectors(top, bottom, t);
    p.x += rand(-1, 1) * spread;
    p.z += rand(-1, 1) * spread;
  }
  outMain.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(_mainPts, false, 'catmullrom', 0.12), 56, 1.55, 4));
  for (let f = 0; f < 3; f++) {
    const startIdx = 3 + ((Math.random() * 11) | 0);
    _forkPts[0].copy(_mainPts[startIdx]);
    for (let i = 1; i <= FORK_SEGS; i++) {
      const q = _forkPts[i];
      q.copy(_forkPts[i - 1]);
      q.x += rand(-24, 24);
      q.y -= rand(14, 34);
      q.z += rand(-24, 24);
    }
    outForks.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(_forkPts, false, 'catmullrom', 0.15), 18, f === 0 ? 0.92 : 0.68, 3));
  }
}

/* Asymmetric fast-rise / exponential-decay lightning stroke impulse */
function strokeImpulse(t, t0, rise, decay, amp) {
  if (t <= t0) return 0;
  const dt = t - t0;
  if (dt < rise) return amp * (dt / rise);
  return amp * Math.exp(-(dt - rise) * decay);
}

/* Multi-pulse lightning optical envelope:
   Stepped leader pre-glow -> 1st Main Return Stroke -> inter-stroke dark gap ->
   2nd Dart-Leader Return Stroke -> optional 3rd Return Stroke + rolling sheet-lightning tail */
function evalLightning(t, pulses, seed, sheetOnly) {
  const tremor = 0.84 + 0.16 * Math.sin(t * 192.0 + seed) * Math.cos(t * 79.0 + seed * 0.5);
  const leader = t < 0.048 ? Math.sin((t / 0.048) * Math.PI * 0.5) * 0.22 : 0.22 * Math.exp(-(t - 0.048) * 40.0);
  const s1 = strokeImpulse(t, 0.044, 0.009, 30.0, 1.0);
  const s2 = strokeImpulse(t, 0.172, 0.008, 33.0, 0.84);
  const s3 = pulses >= 3 ? strokeImpulse(t, 0.298, 0.010, 27.0, 0.58) : 0;
  const sheetTail = strokeImpulse(t, 0.045, 0.055, 5.4, sheetOnly ? 0.62 : 0.28)
    + strokeImpulse(t, 0.175, 0.040, 6.2, sheetOnly ? 0.45 : 0.18);

  const trunk = sheetOnly ? 0 : clamp((leader * 0.65 + s1 + s2 * 0.94 + s3 * 0.88) * tremor, 0, 1.25);
  // Side forks blaze on stepped leader + 1st return stroke, then mostly extinguish on subsequent strokes
  const forks = sheetOnly ? 0 : clamp((leader * 1.45 + s1 * 1.0 + s2 * 0.24 + s3 * 0.12) * tremor, 0, 1.15);
  const sheet = clamp((leader * 0.55 + s1 * 0.88 + s2 * 0.74 + s3 * 0.52 + sheetTail) * (0.90 + 0.10 * tremor), 0, 1.15);
  return { trunk, forks, sheet };
}

export function createWeatherFx(game) {
  const { engine, sky, camera, scene } = game;
  const W = {};
  const sunScreen = new THREE.Vector3(), lookDir = new THREE.Vector3();
  const mainGeos = [], forkGeos = [];
  const pendingThunder = [];

  let nextStrike = rand(6, 14);
  let boltGroup = null;
  let strikeAge = -1, strikeDur = 0.78, strikePulses = 3, strikeSeed = 0, strikeSheetOnly = false;
  let flowT = 0;

  const boltCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(4.0, 4.2, 5.6),
    fog: false,
    transparent: true,
    opacity: 1,
    depthWrite: false
  });
  const boltForkMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.5, 2.9, 4.7),
    fog: false,
    transparent: true,
    opacity: 1,
    depthWrite: false
  });

  function clearBoltGroup() {
    if (!boltGroup) return;
    scene.remove(boltGroup);
    for (let i = 0; i < boltGroup.children.length; i++) {
      boltGroup.children[i].geometry.dispose();
    }
    boltGroup = null;
  }

  W.strike = (sheetOnly = false) => {
    // Pick a strike azimuth ahead of the camera, 300-900 m across the water/hills
    const yaw = game.camYaw + rand(-1.05, 1.05);
    const d = sheetOnly ? rand(550, 1250) : rand(300, 900);
    _boltBase.set(camera.position.x - Math.sin(yaw) * d, 0, camera.position.z - Math.cos(yaw) * d);
    _boltTop.set(_boltBase.x + rand(-40, 40), rand(265, 385), _boltBase.z + rand(-40, 40));
    _strikeDir.set(-Math.sin(yaw), 0.34, -Math.cos(yaw)).normalize();

    clearBoltGroup();
    strikeSheetOnly = !!sheetOnly;
    strikePulses = Math.random() < 0.68 ? 3 : 2;
    strikeSeed = rand(0, 62.8);
    strikeDur = strikePulses === 3 ? 0.82 : 0.68;
    strikeAge = 0;

    if (!strikeSheetOnly) {
      mainGeos.length = 0;
      forkGeos.length = 0;
      buildBoltGeometries(_boltTop, _boltBase, mainGeos, forkGeos);
      boltGroup = new THREE.Group();
      boltGroup.userData.noAO = true;
      boltGroup.userData.noMerge = true;
      for (let i = 0; i < mainGeos.length; i++) boltGroup.add(new THREE.Mesh(mainGeos[i], boltCoreMat));
      for (let i = 0; i < forkGeos.length; i++) boltGroup.add(new THREE.Mesh(forkGeos[i], boltForkMat));
      scene.add(boltGroup);
    }

    // Acoustic propagation: light arrives instantaneously, thunder rolls in at 343 m/s
    pendingThunder.push({
      delay: d / 343,
      vol: clamp((1 - d / 1350) * (strikeSheetOnly ? 0.65 : 1.0), 0.18, 1)
    });
  };

  W.update = (dt) => {
    const a = engine.atmos;
    if (!a) return;
    const u = a.uniforms;
    u.uTime.value = game.time;

    // Tick acoustic thunder queue cleanly via dt (no orphaned timers across spot switches)
    for (let i = pendingThunder.length - 1; i >= 0; i--) {
      const th = pendingThunder[i];
      th.delay -= dt;
      if (th.delay <= 0) {
        pendingThunder.splice(i, 1);
        if (sfx.thunder && game.state !== 'idle') sfx.thunder(th.vol);
      }
    }

    // Sun screen-space projection for crepuscular Tyndall god-rays & coated-glass lens flare
    sunScreen.copy(sky.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const inFront = sunScreen.z < 1 && sky.sunDir.y > -0.045;
    const sx = sunScreen.x * 0.5 + 0.5, sy = sunScreen.y * 0.5 + 0.5;
    const horizonFade = clamp((sky.sunDir.y + 0.045) / 0.065, 0, 1);
    const onScreen = inFront ? clamp(1.42 - Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5)) * 1.58, 0, 1) * horizonFade : 0;
    const w = sky.weather;
    const weatherK = w.rain > 0 ? 0.1 : w.cloud > 0.4 ? 0.35 : w.fogMul > 5 ? 1.22 : 1;
    const rays = (RAYS[sky.timeName] ?? 0.5) * weatherK * onScreen * (game.state === 'reveal' || game.view === 'aquarium' ? 0 : 1);
    u.uSun.value.set(sx, sy);
    u.uSunOn.value = damp(u.uSunOn.value, rays * 0.92, 3.2, dt);
    u.uRayCol.value.copy(sky.sun.color).multiplyScalar(0.92);

    // Flare only when the sun disc itself sits inside the frame above the ridge line
    const discIn = inFront && sky.sunDir.y > -0.015 && sx > 0.02 && sx < 0.98 && sy > 0.02 && sy < 0.98 ? 1 : 0;
    u.uFlare.value = damp(u.uFlare.value, discIn * (RAYS[sky.timeName] ?? 0.5) * (w.cloud > 0.4 ? 0.2 : 1) * (game.state === 'reveal' ? 0 : 1), 4, dt);

    // Rain on the lens: subtle refractive droplets & runners in heavy rain/storm
    const lookUp = clamp(0.75 + camera.getWorldDirection(lookDir).y * 1.6, 0, 1);
    const lens = game.view === 'aquarium' ? 0 : clamp((w.rain || 0) - 0.6, 0, 0.8) * lookUp;
    u.uRain.value = damp(u.uRain.value, lens, 0.8, dt);
    if (game.fx) game.fx.rainWind = w.wind || 0.6;

    // Storm scheduler: mix forked cloud-to-ground strikes with intracloud sheet discharges
    if (w.storm) {
      nextStrike -= dt;
      if (nextStrike <= 0) {
        const sheetOnly = Math.random() < 0.28;
        nextStrike = sheetOnly ? rand(4.5, 11) : rand(7.5, 20);
        W.strike(sheetOnly);
      }
    }

    // Active multi-pulse lightning illumination across bolt, sky hemi, cloud base, vista & water
    if (strikeAge >= 0) {
      strikeAge += dt;
      if (strikeAge >= strikeDur) {
        strikeAge = -1;
        clearBoltGroup();
      } else {
        const { trunk, forks, sheet } = evalLightning(strikeAge, strikePulses, strikeSeed, strikeSheetOnly);
        if (boltGroup) {
          boltGroup.visible = trunk > 0.03 || forks > 0.03;
          boltCoreMat.opacity = clamp(trunk, 0, 1);
          boltForkMat.opacity = clamp(forks, 0, 1);
        }
        if (sheet > 0.004) {
          // Restrained exposure flash so 3D cloud underlighting & water reflections stay crisp
          engine.grade.uniforms.uFlash.value = Math.max(engine.grade.uniforms.uFlash.value, sheet * 0.17);

          // Cold electric blue-violet diffuse sky & wet ground bounce
          if (sky.hemi) {
            sky.hemi.color.lerp(_elecHemiSky, clamp(sheet * 0.82, 0, 0.88));
            sky.hemi.groundColor.lerp(_elecHemiGnd, clamp(sheet * 0.48, 0, 0.55));
            sky.hemi.intensity += sheet * 2.9;
          }

          // Sheet-lightning cloud-base illumination (also captured by planar water mirror!)
          if (sky.clouds && sky.clouds.material && sky.clouds.material.uniforms) {
            const cu = sky.clouds.material.uniforms;
            _tmpCol.copy(_elecCloudLit).multiplyScalar(sheet * 1.35);
            cu.uLit.value.add(_tmpCol);
            _tmpCol.copy(_elecCloudDark).multiplyScalar(sheet * 0.95);
            cu.uDark.value.add(_tmpCol);
          }

          // Distant mountain vista silhouettes catch cold electric-blue rim haze
          VISTA_LIGHT.uSkyTint.value.lerp(_elecHemiSky, clamp(sheet * 0.7, 0, 0.8));
          VISTA_LIGHT.uDayLum.value = Math.min(1.25, VISTA_LIGHT.uDayLum.value + sheet * 0.42);

          // Water surface Fresnel sheet sheen & cold plasma wave-crest glints
          const boostWater = (wt) => {
            if (!wt || !wt.uniforms) return;
            if (wt.uniforms.uEnvI) wt.uniforms.uEnvI.value += sheet * 1.55;
            if (wt.uniforms.uSunColor && trunk > 0.05) {
              _tmpCol.copy(_elecWaterSpec).multiplyScalar(trunk * 0.85);
              wt.uniforms.uSunColor.value.add(_tmpCol);
            }
            if (wt.uniforms.uSunDir && trunk > 0.18 && sky.sunDir.y < 0.05) {
              wt.uniforms.uSunDir.value.lerp(_strikeDir, clamp(trunk * 0.75, 0, 0.85));
            }
          };
          boostWater(game.water);
          if (game.spot && game.spot.extraWater) {
            for (let i = 0; i < game.spot.extraWater.length; i++) boostWater(game.spot.extraWater[i]);
          }
        }
      }
    }

    // Flowing time: legacy preset stepper (runs only when sky clock is off)
    if (game.timeFlow && game.state !== 'idle' && !sky.clock) {
      flowT += dt;
      if (flowT > 150) {
        flowT = 0;
        const i = ORDER.indexOf(game.timeName);
        const next = ORDER[(i + 1) % ORDER.length];
        game.timeName = next;
        sky.setTime(next, game.weatherName, false, 30);
        if (game.onTimeFlow) game.onTimeFlow(next);
      }
    }
  };
  return W;
}
