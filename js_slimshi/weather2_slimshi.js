/* The sky's moods beyond the presets: god rays and lens flare from wherever the sun is on
   screen, rain on the lens, thunderstorms with lightning and rolling thunder, and time that
   flows on its own from dawn to night if the player wants it to. */

import * as THREE from 'three';
import { clamp, damp, rand } from './core_slimshi.js';
import { sfx } from './audio_slimshi.js';

const RAYS = { dawn: 0.9, morning: 0.55, noon: 0.22, golden: 1.0, dusk: 0.75, night: 0 };
const ORDER = ['dawn', 'morning', 'noon', 'golden', 'dusk', 'night'];

/* a jagged bolt from the cloud base to the ground, with a couple of forks */
function boltGeometry(top, bottom) {
  const pts = [];
  const segs = 22;
  const p = top.clone();
  pts.push(p.clone());
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    p.lerpVectors(top, bottom, t).add(new THREE.Vector3(rand(-1, 1) * 18 * (1 - t * 0.5), 0, rand(-1, 1) * 18 * (1 - t * 0.5)));
    pts.push(p.clone());
  }
  const geos = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), 60, 1.6, 4)];
  for (let f = 0; f < 3; f++) {
    const start = pts[4 + Math.floor(Math.random() * 10)].clone();
    const fork = [start.clone()];
    const q = start.clone();
    for (let i = 0; i < 6; i++) { q.add(new THREE.Vector3(rand(-25, 25), -rand(15, 35), rand(-25, 25))); fork.push(q.clone()); }
    geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fork), 20, 0.8, 3));
  }
  return geos;
}

export function createWeatherFx(game) {
  const { engine, sky, camera, scene } = game;
  const W = {};
  const sunScreen = new THREE.Vector3(), lookDir = new THREE.Vector3();
  let flashT = 0, nextStrike = rand(6, 14), boltGroup = null, boltT = 0;
  const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 3.6, 4.5), fog: false, transparent: true });
  let flowT = 0;

  W.strike = () => {
    // pick a spot somewhere ahead, 300-900 m off
    const yaw = game.camYaw + rand(-1.0, 1.0);
    const d = rand(300, 900);
    const base = new THREE.Vector3(camera.position.x - Math.sin(yaw) * d, 0, camera.position.z - Math.cos(yaw) * d);
    const top = base.clone().add(new THREE.Vector3(rand(-40, 40), rand(260, 380), rand(-40, 40)));
    if (boltGroup) { scene.remove(boltGroup); boltGroup.children.forEach((m) => m.geometry.dispose()); }
    boltGroup = new THREE.Group();
    for (const g of boltGeometry(top, base)) boltGroup.add(new THREE.Mesh(g, boltMat));
    scene.add(boltGroup);
    boltT = 0;
    flashT = 1;
    // thunder: light arrives now, sound at 343 m/s
    setTimeout(() => sfx.thunder && sfx.thunder(clamp(1 - d / 1200, 0.2, 1)), (d / 343) * 1000);
  };

  W.update = (dt) => {
    const a = engine.atmos;
    if (!a) return;
    const u = a.uniforms;
    u.uTime.value = game.time;
    // where the sun is on screen
    sunScreen.copy(sky.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const inFront = sunScreen.z < 1 && sky.sunDir.y > -0.02;
    const sx = sunScreen.x * 0.5 + 0.5, sy = sunScreen.y * 0.5 + 0.5;
    const onScreen = inFront ? clamp(1.4 - Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5)) * 1.6, 0, 1) : 0;
    const w = sky.weather;
    const weatherK = w.rain > 0 ? 0.1 : w.cloud > 0.4 ? 0.35 : w.fogMul > 5 ? 1.2 : 1;
    const rays = (RAYS[sky.timeName] ?? 0.5) * weatherK * onScreen * (game.state === 'reveal' || game.view === 'aquarium' ? 0 : 1);
    u.uSun.value.set(sx, sy);
    u.uSunOn.value = damp(u.uSunOn.value, rays * 0.9, 3, dt);
    u.uRayCol.value.copy(sky.sun.color).multiplyScalar(0.9);
    // flare only when the sun disc itself is inside the frame
    const discIn = inFront && sx > 0.02 && sx < 0.98 && sy > 0.02 && sy < 0.98 ? 1 : 0;
    u.uFlare.value = damp(u.uFlare.value, discIn * (RAYS[sky.timeName] ?? 0.5) * (w.cloud > 0.4 ? 0.2 : 1) * (game.state === 'reveal' ? 0 : 1), 4, dt);
    // rain on the lens: a few small drops, and only in heavy rain or a storm, and less when
    // looking down (the brim of a hood keeps most off) — a lens covered in grey discs read as
    // dirt on the screen, not rain
    const lookUp = clamp(0.75 + camera.getWorldDirection(lookDir).y * 1.6, 0, 1);
    const lens = game.view === 'aquarium' ? 0 : clamp((w.rain || 0) - 0.6, 0, 0.8) * lookUp;
    u.uRain.value = damp(u.uRain.value, lens, 0.8, dt);
    if (game.fx) game.fx.rainWind = w.wind || 0.6;
    // storms
    if (w.storm) {
      nextStrike -= dt;
      if (nextStrike <= 0) { nextStrike = rand(7, 22); W.strike(); if (Math.random() < 0.3) setTimeout(() => { flashT = Math.max(flashT, 0.6); }, 180); }
    }
    if (flashT > 0) {
      flashT = Math.max(0, flashT - dt * 3.2);
      const flick = flashT * (0.6 + 0.4 * Math.sin(game.time * 90));
      engine.grade.uniforms.uFlash.value = Math.max(engine.grade.uniforms.uFlash.value, flick * 0.28);
      if (sky.hemi) sky.hemi.intensity += flick * 2.5;
    }
    if (boltGroup) {
      boltT += dt;
      boltGroup.visible = boltT < 0.08 || (boltT > 0.13 && boltT < 0.22) || (boltT > 0.3 && boltT < 0.34);
      if (boltT > 0.5) { scene.remove(boltGroup); boltGroup.children.forEach((m) => m.geometry.dispose()); boltGroup = null; }
    }
    // flowing time: the next preset every couple of minutes, blended slowly
    // (the game's clock drives the sky now; this old preset stepper only runs if the
    // sky has been put back on presets)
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
