/* Effects and ambient life: particles (splash, spray, bubbles, chum, blast, rain,
   fireflies), and the things that make a swim feel alive while you wait: rises, jumps,
   birds, dragonflies. */

import * as THREE from 'three';
import { clamp, lerp, rand, pick } from './core_slimshi.js';
import { SHARED } from './nature_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { createBlastFx } from './blast_slimshi.js';
import { createWakeFx } from './wakefx_slimshi.js';
import { disposeTree } from './props_slimshi.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { customCutoutAlphaTex } from './customtex_slimshi.js';

const PVERT = /* glsl */`
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vAlpha; varying vec3 vColor;
uniform float uScale;
void main(){
  vAlpha = aAlpha; vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.2, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const PFRAG = /* glsl */`
varying float vAlpha; varying vec3 vColor;
uniform float uSoft, uUseMask;
uniform sampler2D uMask;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  vec4 mask = texture2D(uMask, gl_PointCoord);
  float maskA = max(mask.a, max(mask.r, max(mask.g, mask.b)));
  float a = smoothstep(0.5, uSoft, r) * vAlpha * mix(1.0, maskA, uUseMask);
  if (a < 0.003) discard;
  // a little highlight so drops read as round water, not dust
  float hl = smoothstep(0.22, 0.0, length(d - vec2(-0.12, -0.14))) * mix(1.0, maskA, uUseMask);
  gl_FragColor = vec4(vColor + hl * 0.6, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let WHITE_MASK = null;
function whiteMask() {
  if (WHITE_MASK) return WHITE_MASK;
  const data = new Uint8Array([255, 255, 255, 255]);
  WHITE_MASK = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  WHITE_MASK.needsUpdate = true;
  WHITE_MASK.userData.shared = true;
  return WHITE_MASK;
}

function pointPool(n, additive, { mask = null } = {}) {
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), col = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uScale: { value: 300 },
      uSoft: { value: additive ? 0.0 : 0.3 },
      uMask: { value: mask || whiteMask() },
      uUseMask: { value: mask ? 1.0 : 0.0 }
    },
    vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 8;
  const P = Array.from({ length: n }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, kind: 0, s0: 1, a0: 1, grav: 0, drag: 0, t: 0 }));
  let cursor = 0;
  return {
    pts, P, pos, size, alpha, col, n, g,
    spawn(x, y, z, o) {
      const i = cursor; cursor = (cursor + 1) % n;
      const p = P[i];
      p.life = p.max = o.life; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
      p.grav = o.grav || 0; p.drag = o.drag || 0; p.s0 = o.size; p.a0 = o.alpha ?? 1; p.kind = o.kind || 0; p.t = 0;
      p.grow = o.grow || 0; p.water = o.water; p.wobble = o.wobble || 0;
      p.onHit = o.onHit || null; p.onSurface = o.onSurface || null;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const c = o.color || [1, 1, 1];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      size[i] = o.size; alpha[i] = p.a0;
    },
    update(dt, waterAt, time) {
      for (let i = 0; i < n; i++) {
        const p = P[i];
        if (p.life <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
        p.life -= dt; p.t += dt;
        const k = 1 - p.drag * dt;
        p.vx *= k; p.vy *= k; p.vz *= k;
        p.vy -= p.grav * dt;
        let x = pos[i * 3] + p.vx * dt, y = pos[i * 3 + 1] + p.vy * dt, z = pos[i * 3 + 2] + p.vz * dt;
        if (p.wobble) { x += Math.sin(time * 3 + i) * p.wobble * dt; z += Math.cos(time * 2.6 + i * 1.3) * p.wobble * dt; }
        if (p.water === 'above' && waterAt) {
          const wy = waterAt(x, z);
          if (y < wy) { p.life = 0; alpha[i] = 0; if (p.onHit) p.onHit(x, z); continue; }
        }
        if (p.water === 'below' && waterAt) {
          const wy = waterAt(x, z);
          if (y > wy - 0.016) {
            if (p.kind === 2) {
              // Rising bottom-silt bubble (`鱼星`) reaches surface film: bead briefly as a tiny pearl micro-bubble
              p.kind = 3;
              p.water = 'film';
              p.life = p.max = 0.85 + Math.random() * 0.75;
              p.t = 0.09;
              p.vx *= 0.22; p.vz *= 0.22; p.vy = 0;
              p.grav = 0; p.drag = 2.4; p.wobble = 0.018;
              p.s0 = 0.006 + Math.random() * 0.005;
              p.a0 = 0.50;
              p.grow = 0.22;
              y = wy + 0.0035;
              if (p.onSurface) p.onSurface(x, z);
            } else {
              p.life = 0; alpha[i] = 0; continue;
            }
          }
        }
        if (p.water === 'film' && waterAt) {
          y = waterAt(x, z) + 0.0038;
        }
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        const f = clamp(p.life / p.max);
        alpha[i] = p.a0 * Math.min(1, f * 3) * Math.min(1, p.t * 12);
        size[i] = p.s0 * (1 + p.grow * (1 - f));
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.aSize.needsUpdate = true;
      g.attributes.aAlpha.needsUpdate = true;
      g.attributes.aColor.needsUpdate = true;
    }
  };
}


/* ---------- rain ---------- */

const RAIN_VERT = /* glsl */`
attribute vec4 aSeed;
uniform vec3 uCam; uniform float uTime, uAmt; uniform vec3 uVel; uniform vec3 uBox;
varying float vAlong, vFade;
void main(){
  // a drop's place in the box: its seed plus the distance fallen, wrapped, centred on the eye
  float speed = 0.85 + aSeed.w * 0.3;
  vec3 travel = uVel * speed * uTime;
  vec3 p = mod(aSeed.xyz * uBox + travel - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  // only as many drops as the rain is heavy
  float alive = step(aSeed.w, uAmt);
  vec3 v = uVel * speed;
  vec3 axis = normalize(v);
  vec3 toCam = normalize(uCam - p);
  vec3 side = normalize(cross(axis, toCam));
  // a 1/30 s shutter: the streak is as long as the drop falls in it
  float len = length(v) * 0.034 * (0.7 + 0.5 * fract(aSeed.x * 31.7));
  float wid = 0.0028 + 0.0022 * fract(aSeed.y * 17.3);
  float d = distance(p, uCam);
  // a streak never gets thinner than about a pixel and a half: far ones get wider and fainter
  wid = max(wid, d * 0.0018);
  vec3 wp = p + side * position.x * wid - axis * (position.y + 0.5) * len;
  vAlong = position.y + 0.5;            // 0 at the head, 1 at the tail
  vFade = alive * smoothstep(0.35, 1.4, d) * (1.0 - smoothstep(9.0, 17.0, d)) * min(1.0, 0.0045 / wid + 0.2);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const RAIN_FRAG = /* glsl */`
uniform vec3 uCol; uniform float uAlpha;
varying float vAlong, vFade;
void main(){
  // brightest just behind the head, fading out along the tail
  float a = smoothstep(0.0, 0.08, vAlong) * pow(1.0 - vAlong, 0.8) * vFade * uAlpha;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uCol, min(a, 0.7));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function rainStreaks(n) {
  const base = new THREE.PlaneGeometry(1, 1, 1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position);
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const u = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmt: { value: 0 }, uVel: { value: new THREE.Vector3(0.6, -9, 0.2) }, uBox: { value: new THREE.Vector3(26, 16, 26) }, uCol: { value: new THREE.Color(0.75, 0.8, 0.86) }, uAlpha: { value: 0.32 } };
  // built facing whichever way the shader turns it: no culling
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false;
  mesh.layers.set(1);                   // not in the water mirror
  mesh.userData.noAO = true;
  const sky = new THREE.Color();
  return {
    mesh,
    update(camera, time, amt, wind) {
      u.uCam.value.copy(camera.position); u.uTime.value = time;
      u.uAmt.value = Math.min(1, 0.25 + amt * 0.6);
      // wind leans the fall a little; a storm leans it more
      u.uVel.value.set(0.9 * wind, -9.2, 0.35 * wind);
      // the streaks take the colour of the light around them: the fog colour, a little lifted
      const fog = mesh.parent && mesh.parent.fog;
      if (fog) sky.copy(fog.color).multiplyScalar(1.7).addScalar(0.08); else sky.setRGB(1.1, 1.15, 1.2);
      u.uCol.value.copy(sky);
      u.uAlpha.value = 0.36 + 0.22 * Math.min(1, amt);
    }
  };
}

/* rings on still water: each spreads and fades in half a second, then reappears elsewhere;
   all placed and timed in the shader round the eye */
const RING_VERT = /* glsl */`
attribute vec4 aSeed;
uniform vec3 uCam; uniform float uTime, uLevel, uAmt;
varying vec2 vUv; varying float vT, vOn;
float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
void main(){
  float rate = 1.6 + aSeed.z * 0.8;
  float cyc = uTime * rate + aSeed.w * 7.0;
  float k = floor(cyc);
  vT = fract(cyc);
  // a new place every cycle, within 14 m of the eye, denser close in
  float r = 14.0 * pow(h1(k + aSeed.x * 91.0), 0.7);
  float a = 6.2832 * h1(k * 1.7 + aSeed.y * 53.0);
  vec2 c = uCam.xz + vec2(cos(a), sin(a)) * r;
  vOn = step(aSeed.z, uAmt) * (1.0 - smoothstep(9.0, 14.0, r));
  float size = 0.22 + 0.16 * aSeed.y;
  vUv = position.xy;
  vec3 wp = vec3(c.x + position.x * size, uLevel + 0.006, c.y + position.y * size);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const RING_FRAG = /* glsl */`
uniform vec3 uCol;
varying vec2 vUv; varying float vT, vOn;
void main(){
  float d = length(vUv) * 2.0;
  float rr = vT;                        // the ring's radius grows with its age
  float ring = smoothstep(0.12, 0.0, abs(d - rr)) + 0.5 * smoothstep(0.09, 0.0, abs(d - rr * 0.55)) * step(0.3, vT);
  float a = ring * (1.0 - vT) * (1.0 - vT) * vOn * 0.85;
  if (a < 0.004 || d > 1.0) discard;
  gl_FragColor = vec4(uCol, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function rainRings(n) {
  const base = new THREE.PlaneGeometry(1, 1, 1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position);
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const u = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uLevel: { value: 0 }, uAmt: { value: 0 }, uCol: { value: new THREE.Color(0.8, 0.85, 0.9) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false;
  mesh.layers.set(1); mesh.userData.noAO = true;
  return {
    mesh,
    update(camera, time, amt, level) {
      u.uCam.value.copy(camera.position); u.uTime.value = time; u.uLevel.value = level;
      u.uAmt.value = Math.min(1, amt);
      const fog = mesh.parent && mesh.parent.fog;
      if (fog) u.uCol.value.copy(fog.color).multiplyScalar(1.7).addScalar(0.12);
    }
  };
}

/* Physical dynamic-range scaling (`0.18x -> 2.65x`) for line cutting water & bait/lure impact */
export function computeLineCutScale(vCut, tens01 = 0.5) {
  const v = Math.max(0, Number.isFinite(vCut) ? vCut : 0);
  const t = clamp(Number.isFinite(tens01) ? tens01 : 0.5, 0, 1.2);
  if (v < 0.035 || t < 0.025) return 0;
  if (v < 0.25) {
    const u = clamp((v - 0.035) / 0.215, 0, 1);
    return lerp(0.18, 0.28, u * (0.68 + 0.32 * Math.min(1, t)));
  }
  if (v <= 1.4) {
    const u = clamp((v - 0.25) / 1.15, 0, 1);
    return lerp(0.45, 1.05, Math.pow(u, 0.86) * (0.58 + 0.42 * Math.min(1, t)));
  }
  const u = clamp((v - 1.4) / 2.6, 0, 1);
  const tBoost = clamp((t - 0.25) / 0.75, 0, 1);
  return lerp(1.25, 2.65, clamp(u * 0.72 + tBoost * 0.36, 0, 1));
}

export function computeBaitEntryScale(massG = 5, impactSpeed = 5) {
  const m = clamp(Number.isFinite(massG) ? massG : 5, 0.08, 360);
  const v = clamp(Number.isFinite(impactSpeed) ? impactSpeed : 5, 0.6, 26);
  const energyIdx = Math.pow(m, 0.46) * Math.pow(v / 5.0, 0.48);
  if (energyIdx <= 0.85) return lerp(0.18, 0.32, clamp((energyIdx - 0.20) / 0.65, 0, 1));
  if (energyIdx <= 5.8) return lerp(0.32, 1.35, Math.pow(clamp((energyIdx - 0.85) / 4.95, 0, 1), 0.84));
  return lerp(1.35, 2.50, Math.pow(clamp((energyIdx - 5.8) / 11.5, 0, 1), 0.80));
}

export function createFx(scene) {
  const normal = pointPool(2600, false);
  const glow = pointPool(500, true);
  const chumCloud = pointPool(640, false, {
    mask: customCutoutAlphaTex('vfx_chum_cloud_underwater_particles_cutout', {
      size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
    })
  });
  const steam = pointPool(420, false, {
    mask: customCutoutAlphaTex('vfx_kitchen_rising_steam_wisp_cutout', {
      size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
    })
  });
  scene.add(normal.pts, glow.pts, chumCloud.pts, steam.pts);

  /* Rain: a few thousand thin streaks in a box that travels with the camera, all moved on the
     GPU (no per-drop work on the CPU). Each streak is a camera-facing ribbon stretched along
     its fall velocity by a film-like shutter, so it reads as motion blur: bright at the head,
     fading to nothing at the tail, fainter with distance and invisible right at the lens.
     Rings on the water and splashes on the ground are their own effects (below). */
  const rain = rainStreaks(7000);
  scene.add(rain.mesh);
  const rings = rainRings(420);
  scene.add(rings.mesh);
  const fx = {
    normal, glow, chumCloud, steamPool: steam, water: null, rainOn: 0, rainAmt: 0, time: 0, center: new THREE.Vector3(),
    lastRippleScale: 0, lastLineSliceScale: 0, lastSplashScale: 0,
    computeLineCutScale, computeBaitEntryScale,
    waterAt: (x, z) => (fx.water ? fx.water.heightAt(x, z, fx.time) : 0),

    splash(x, z, strength = 1, color = [0.86, 0.92, 0.94]) {
      const k = clamp(Number.isFinite(strength) ? strength : 1, 0.14, 2.65);
      const y = fx.waterAt(x, z);
      fx.lastSplashScale = k;
      fx.lastRippleScale = k;
      const n = k <= 0.28 ? Math.round(3 + k * 16) : Math.round(8 + k * 34);
      const rOff = 0.015 + Math.min(0.055, k * 0.022);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.28 + Math.random() * 1.45) * Math.pow(k, 0.88);
        normal.spawn(x + Math.cos(a) * rOff, y + 0.01, z + Math.sin(a) * rOff, {
          life: 0.34 + Math.random() * 0.56 * Math.min(1.4, 0.65 + k * 0.45),
          vx: Math.cos(a) * sp,
          vy: (0.95 + Math.random() * 2.45) * Math.pow(k, 0.62),
          vz: Math.sin(a) * sp,
          grav: 9.8, drag: 0.6,
          size: 0.007 + Math.random() * 0.018 * Math.min(2.1, k),
          alpha: clamp(0.68 + k * 0.14, 0.65, 0.92),
          color, water: 'above'
        });
      }
      const mistCount = k <= 0.32 ? 0 : Math.round((k - 0.22) * 7.5);
      for (let i = 0; i < mistCount; i++) {
        const spread = 0.06 + k * 0.055;
        normal.spawn(x + rand(-spread, spread), y + 0.04, z + rand(-spread, spread), {
          life: 0.65 + Math.random() * 0.6,
          vx: rand(-0.28, 0.28) * Math.min(1.6, k),
          vy: rand(0.18, 0.58) * Math.sqrt(k),
          vz: rand(-0.28, 0.28) * Math.min(1.6, k),
          grav: 0.3, drag: 1.5, size: 0.095 * k, grow: 1.5, alpha: clamp(0.16 + k * 0.07, 0.15, 0.34), color: [0.9, 0.95, 0.97]
        });
      }
      if (fx.water) {
        fx.water.addRipple(x, z, clamp(k, 0.16, 2.50));
        if (k > 0.52) fx.water.addRipple(x, z, clamp(k * 0.65, 0.22, 1.85), 0.20);
        if (k > 1.35) fx.water.addRipple(x, z, clamp(k * 0.42, 0.28, 1.25), 0.38);
      }
      return k;
    },
    baitEntry(x, z, { massG = 5, speed = 5, color = [0.86, 0.92, 0.94] } = {}) {
      const scale = computeBaitEntryScale(massG, speed);
      fx.splash(x, z, scale, color);
      return scale;
    },
    /* fine spray peeling off the line where it slices the surface */
    lineSpray(x, z, k = 0.5) {
      const y = fx.waterAt(x, z);
      const ks = clamp(k, 0.1, 2.4);
      for (let i = 0; i < 1 + Math.round(ks * 4.5); i++) {
        const a = Math.random() * Math.PI * 2;
        normal.spawn(x, y + 0.01, z, {
          life: 0.32 + Math.random() * 0.36, vx: Math.cos(a) * 0.58 * ks, vy: 0.55 + Math.random() * 1.45 * ks, vz: Math.sin(a) * 0.58 * ks,
          grav: 9.8, drag: 0.8, size: 0.005 + Math.random() * 0.0075 * Math.min(1.7, 0.65 + ks * 0.45), alpha: 0.82, color: [0.88, 0.94, 0.96], water: 'above'
        });
      }
    },
    /* Taut line water-entry slice: wide 0.18x -> 2.65x physical dynamic range from hairline
       drift dimples (< 0.25 m/s) to moderate V-rings (0.25..1.4 m/s) to violent surge spray (> 1.4 m/s) */
    lineSlice(x, z, vx, vz, tensionNorm = 0.5, vy = 0) {
      const horizSpd = Math.hypot(vx, vz);
      const vCut = Math.hypot(vx, vz, (Number.isFinite(vy) ? vy : 0) * 0.65);
      const tNorm = clamp(tensionNorm, 0, 1.2);
      const ripScale = computeLineCutScale(vCut, tNorm);
      if (ripScale <= 0) return 0;
      const wy = fx.waterAt(x, z);
      fx.lastLineSliceScale = ripScale;
      fx.lastRippleScale = ripScale;

      if (fx.lineWake && horizSpd >= 0.28) {
        const wakeBoost = vCut > 1.4 ? 1.85 : 1.45;
        fx.lineWake(x, wy, z, vx * wakeBoost, vz * wakeBoost, clamp(0.16 + ripScale * 0.38, 0.18, 1.15));
      }
      const ripInterval = vCut > 1.4 ? 0.048 : vCut >= 0.25 ? 0.082 : 0.145;
      if (fx.water && fx.time - (fx._lastSliceRip || -9) > ripInterval) {
        fx._lastSliceRip = fx.time;
        fx.water.addRipple(x, z, clamp(ripScale, 0.18, 2.50), vCut < 0.25 ? 0.02 : 0.08);
        if (ripScale >= 1.25 && horizSpd > 0.08) {
          const invH = 1 / horizSpd;
          const ux = -vx * invH, uz = -vz * invH;
          const sx = -uz, sz = ux;
          const wingSpan = clamp(0.06 + ripScale * 0.045, 0.08, 0.20);
          const trailBack = clamp(0.08 + ripScale * 0.055, 0.10, 0.24);
          const wingRip = clamp(ripScale * 0.66, 0.48, 1.88);
          fx.water.addRipple(x + ux * trailBack + sx * wingSpan, z + uz * trailBack + sz * wingSpan, wingRip, 0.09);
          fx.water.addRipple(x + ux * trailBack - sx * wingSpan, z + uz * trailBack - sz * wingSpan, wingRip, 0.12);
        }
      }
      if (vCut < 0.25) return ripScale;

      const inv = 1 / Math.max(0.01, horizSpd || vCut);
      const dx = horizSpd > 0.02 ? -vx * inv : 0;
      const dz = horizSpd > 0.02 ? -vz * inv : -1;
      const sx = -dz, sz = dx;
      const mistN = vCut <= 1.4
        ? clamp(Math.round((vCut - 0.28) * (0.45 + 0.65 * tNorm) * 2.6), 0, 3)
        : clamp(3 + Math.round((vCut - 1.25) * (0.50 + 0.70 * tNorm) * 3.4), 3, 11);
      const sprayIntensity = clamp(ripScale / 1.35, 0.35, 1.85);
      for (let i = 0; i < mistN; i++) {
        const sd = (i & 1) ? 1 : -1;
        const kick = sd * (0.16 + Math.random() * 0.28) * sprayIntensity;
        normal.spawn(x + sx * 0.012 * sd, wy + 0.008, z + sz * 0.012 * sd, {
          life: (0.16 + Math.random() * 0.20) * Math.min(1.4, 0.75 + sprayIntensity * 0.32),
          vx: dx * (0.14 + Math.random() * 0.28) * sprayIntensity + sx * kick,
          vy: (0.22 + Math.random() * 0.54) * sprayIntensity,
          vz: dz * (0.14 + Math.random() * 0.28) * sprayIntensity + sz * kick,
          grav: 9.2, drag: 1.05,
          size: (0.0036 + Math.random() * 0.0038) * Math.min(1.55, 0.78 + sprayIntensity * 0.32),
          alpha: clamp(0.48 + 0.32 * Math.min(1, tNorm), 0.48, 0.88),
          color: [0.89, 0.95, 0.98],
          water: 'above'
        });
      }
      return ripScale;
    },
    /* Subsurface boil / upwelling swirl (`暗涌翻花`) when an unseen fish surges or turns at 0.12..0.95m depth */
    subsurfaceBoil(x, z, dirX = 0, dirZ = -1, sizeM = 0.4, intensity = 0.6) {
      const k = clamp(intensity, 0.15, 1.2);
      const dl = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / dl, uz = dirZ / dl;
      const trail = 0.10 + sizeM * 0.22;
      const bx = x - ux * trail, bz = z - uz * trail;
      const wy = fx.waterAt(bx, bz);
      if (fx.water) {
        fx.water.addRipple(x, z, clamp(0.22 + sizeM * 0.25, 0.20, 0.88));
        fx.water.addRipple(bx, bz, clamp(0.14 + sizeM * 0.16, 0.12, 0.54), 0.22);
      }
      const n = 5 + Math.round(k * 5);
      const rad = 0.06 + sizeM * 0.14;
      const spin = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const r = rad * (0.35 + 0.65 * Math.random());
        const px = bx + Math.cos(a) * r, pz = bz + Math.sin(a) * r;
        const tx = -Math.sin(a) * spin, tz = Math.cos(a) * spin;
        const sp = (0.14 + 0.18 * k) * (0.7 + 0.6 * Math.random());
        normal.spawn(px, wy + 0.004, pz, {
          life: 0.55 + Math.random() * 0.42,
          vx: tx * sp - ux * 0.08,
          vy: 0,
          vz: tz * sp - uz * 0.08,
          grav: 0, drag: 2.3,
          size: (0.018 + sizeM * 0.025) * (0.75 + 0.45 * Math.random()),
          grow: 1.45,
          alpha: (0.13 + 0.11 * Math.min(1, k)),
          color: [0.86, 0.93, 0.96],
          water: 'film',
          wobble: 0.03
        });
      }
    },
    drip(x, y, z, n = 1) {
      for (let i = 0; i < n; i++) {
        normal.spawn(x + rand(-0.02, 0.02), y, z + rand(-0.02, 0.02), {
          life: 1.4, vx: 0, vy: -0.2, vz: 0, grav: 9.8, drag: 0.2, size: 0.006 + Math.random() * 0.005, alpha: 0.8, color: [0.85, 0.92, 0.95], water: 'above'
        });
      }
    },
    /* Crisp upward water-film tear when a swung fish, gaff hook, or net rim slices/emerges through wy */
    waterTear(x, y, z, vx = 0, vy = 1.2, vz = 0, strength = 1) {
      const wy = fx.waterAt(x, z);
      const k = clamp(strength, 0.2, 1.8);
      const n = Math.round(8 + k * 10);
      const hitRipple = (hx, hz) => {
        if (fx.water && fx.time - (fx._lastDropRip || -9) > 0.045) {
          fx._lastDropRip = fx.time;
          fx.water.addRipple(hx, hz, clamp(0.05 + 0.035 * k, 0.04, 0.14));
        }
      };
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.22, 0.22);
        const radSpd = (0.18 + Math.random() * 0.52) * k;
        const carry = 0.35 + Math.random() * 0.38;
        normal.spawn(x + Math.cos(a) * 0.025, Math.max(wy + 0.008, y), z + Math.sin(a) * 0.025, {
          life: 0.42 + Math.random() * 0.46,
          vx: vx * carry + Math.cos(a) * radSpd,
          vy: Math.max(0.55, vy * (0.42 + Math.random() * 0.45)) + (0.45 + Math.random() * 0.95) * k,
          vz: vz * carry + Math.sin(a) * radSpd,
          grav: 9.8,
          drag: 0.48,
          size: (0.008 + Math.random() * 0.011) * (0.75 + 0.35 * k),
          alpha: 0.84,
          color: [0.88, 0.95, 0.98],
          water: 'above',
          onHit: (i & 1) === 0 ? hitRipple : null
        });
      }
      if (fx.water) {
        fx.water.addRipple(x, z, clamp(0.24 + 0.34 * k, 0.18, 0.92));
        if (k > 0.55) fx.water.addRipple(x, z, clamp(0.16 + 0.22 * k, 0.14, 0.58), 0.18);
      }
    },
    /* Parabolic gravity-affected water droplets shed off fish tail, silicone net belly, gaff, or taut line */
    shedDroplets(x, y, z, vx = 0, vy = 0, vz = 0, count = 1, opts = {}) {
      const spread = opts.spread ?? 0.04;
      const vJitter = opts.vJitter ?? 0.28;
      const sizeBase = opts.size ?? 0.0095;
      const ripple = opts.ripple !== false;
      const hitRipple = ripple ? (hx, hz) => {
        if (fx.water && fx.time - (fx._lastDropRip || -9) > 0.042) {
          fx._lastDropRip = fx.time;
          fx.water.addRipple(hx, hz, (opts.rippleStrength || 0.065) * (0.75 + Math.random() * 0.5));
        }
      } : null;
      for (let i = 0; i < count; i++) {
        normal.spawn(
          x + rand(-spread, spread),
          y + rand(-spread * 0.5, spread * 0.5),
          z + rand(-spread, spread),
          {
            life: (opts.life || 0.85) + Math.random() * 0.38,
            vx: vx + rand(-vJitter, vJitter),
            vy: vy + rand(-vJitter * 0.5, vJitter * 0.75),
            vz: vz + rand(-vJitter, vJitter),
            grav: opts.grav ?? 9.8,
            drag: opts.drag ?? 0.32,
            size: sizeBase * (0.75 + Math.random() * 0.55),
            alpha: opts.alpha ?? 0.82,
            color: opts.color || [0.86, 0.94, 0.98],
            water: 'above',
            onHit: hitRipple
          }
        );
      }
    },
    bubbles(x, y, z, n = 3) {
      const popSurface = (sx, sz) => {
        if (fx.water && fx.time - (fx._lastBubRip || -9) > 0.16 && Math.random() < 0.45) {
          fx._lastBubRip = fx.time;
          fx.water.addRipple(sx, sz, 0.055 + Math.random() * 0.035);
        }
      };
      for (let i = 0; i < n; i++) {
        const bx = x + rand(-0.06, 0.06), bz = z + rand(-0.06, 0.06);
        normal.spawn(bx, y, bz, {
          life: 2.8, vx: rand(-0.02, 0.02), vy: 0.26 + Math.random() * 0.30, vz: rand(-0.02, 0.02),
          grav: -0.2, drag: 0.8, size: 0.009 + Math.random() * 0.011,
          alpha: 0.62, color: [0.82, 0.95, 0.96], water: 'below', wobble: 0.14, kind: 2,
          onSurface: popSurface
        });
      }
    },
    chum(x, z, n = 70) {
      const y = fx.waterAt(x, z);
      for (let i = 0; i < n; i++) {
        const px = x + rand(-0.4, 0.4), pz = z + rand(-0.4, 0.4);
        normal.spawn(px, y - 0.02, pz, {
          life: 6 + Math.random() * 6, vx: rand(-0.06, 0.06), vy: -0.1 - Math.random() * 0.2, vz: rand(-0.06, 0.06),
          grav: 0.02, drag: 0.4, size: 0.035 + Math.random() * 0.05, grow: 2.5, alpha: 0.5, color: [0.42, 0.33, 0.2], wobble: 0.08
        });
        if (i < Math.round(n * 0.6)) {
          chumCloud.spawn(px, y - 0.04 - Math.random() * 0.12, pz, {
            life: 4.5 + Math.random() * 3.5,
            vx: rand(-0.04, 0.04), vy: -0.05 - Math.random() * 0.08, vz: rand(-0.04, 0.04),
            grav: 0.01, drag: 0.28, size: 0.09 + Math.random() * 0.08, grow: 3.6,
            alpha: 0.36, color: [0.76, 0.70, 0.58], wobble: 0.05, water: 'below'
          });
        }
      }
      const chumScale = clamp(0.65 + (n / 70) * 1.25, 0.45, 2.45);
      fx.splash(x, z, chumScale, [0.7, 0.62, 0.45]);
    },
    steam(x, y, z, n = 1, opts = {}) {
      for (let i = 0; i < n; i++) {
        steam.spawn(x + rand(-0.02, 0.02), y + rand(-0.01, 0.02), z + rand(-0.02, 0.02), {
          life: opts.life || (1.8 + Math.random() * 1.2),
          vx: rand(-0.04, 0.04) + (opts.vx || 0),
          vy: (opts.vy || 0.16) + Math.random() * 0.12,
          vz: rand(-0.04, 0.04) + (opts.vz || 0),
          grav: -0.02,
          drag: opts.drag || 0.18,
          size: opts.size || (0.11 + Math.random() * 0.07),
          grow: opts.grow || 2.0,
          alpha: opts.alpha || 0.22,
          color: opts.color || [0.94, 0.96, 0.98],
          wobble: opts.wobble || 0.08
        });
      }
    },
    blast(x, z, power = 1) {
      // the column, mist, ring and slick are their own soft-sprite effect; here only the fine
      // drops that rain out of it
      fx.blastFx.trigger(x, z, power);
      const y = fx.waterAt(x, z);
      for (let i = 0; i < 420; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.random();
        const up = 5 + Math.random() * 11 * (1 - r * 0.6);
        normal.spawn(x + Math.cos(a) * r * 0.9, y + 0.2, z + Math.sin(a) * r * 0.9, {
          life: 1.4 + Math.random() * 1.6, vx: Math.cos(a) * r * 4.5, vy: up, vz: Math.sin(a) * r * 4.5,
          grav: 9.8, drag: 0.25, size: 0.018 + Math.random() * 0.04, alpha: 0.85, color: [0.86, 0.9, 0.9], water: 'above'
        });
      }
    },
    fireflies(area, n = 1) {
      for (let i = 0; i < n; i++) {
        glow.spawn(area.x + Math.random() * area.w, area.y + Math.random() * 1.6, area.z + Math.random() * area.d, {
          life: 4 + Math.random() * 4, vx: rand(-0.2, 0.2), vy: rand(-0.05, 0.1), vz: rand(-0.2, 0.2), drag: 0.1,
          size: 0.05 + Math.random() * 0.03, alpha: 1, color: [1.6, 2.2, 0.6], wobble: 0.4
        });
      }
    },
    setRain(v) { fx.rainOn = v; },
    update(dt, time, camera) {
      fx.time = time;
      if (fx.blastFx.active) fx.blastFx.update(dt, fx.blastLit, fx.blastShade);
      normal.update(dt, fx.waterAt, time);
      glow.update(dt, fx.waterAt, time);
      chumCloud.update(dt, fx.waterAt, time);
      steam.update(dt, fx.waterAt, time);
      wakeFx.update(dt, time, fx.water);
      // rain fades in and out over a few seconds rather than switching
      fx.rainAmt += ((fx.rainOn || 0) - fx.rainAmt) * (1 - Math.exp(-dt * 0.8));
      // surfaces soak in a minute of rain and dry over several (SHARED.uRainWet)
      const wetGoal = fx.rainOn > 0 ? Math.min(1, fx.rainOn) : 0;
      SHARED.uRainWet.value += (wetGoal - SHARED.uRainWet.value) * (1 - Math.exp(-dt * (wetGoal > SHARED.uRainWet.value ? 0.06 : 0.012)));
      const on = fx.rainAmt > 0.01 && camera;
      rain.mesh.visible = !!on; rings.mesh.visible = !!on && !!fx.water && fx.water.kind === 'pond';
      if (on) {
        rain.update(camera, time, fx.rainAmt, fx.rainWind || 0.6);
        if (rings.mesh.visible) rings.update(camera, time, fx.rainAmt, fx.water.level || 0);
        // splashes where drops hit the ground close by: a crown of fine droplets that dies at once
        fx.splashAcc = (fx.splashAcc || 0) + dt * 70 * fx.rainAmt;
        const h = fx.spot && fx.spot.heightFn, wl = fx.water ? fx.water.level || 0 : -1e9;
        while (fx.splashAcc > 1) {
          fx.splashAcc -= 1;
          if (!h) break;
          const a = Math.random() * Math.PI * 2, rr = 0.8 + Math.random() * 7;
          const x = camera.position.x + Math.cos(a) * rr, z = camera.position.z + Math.sin(a) * rr;
          const gy = h(x, z);
          if (gy < wl + 0.02 || gy > camera.position.y) continue;
          for (let k = 0; k < 3; k++) {
            const b = Math.random() * Math.PI * 2, sp = 0.25 + Math.random() * 0.45;
            normal.spawn(x, gy + 0.01, z, { life: 0.12 + Math.random() * 0.1, vx: Math.cos(b) * sp, vy: 0.5 + Math.random() * 0.7, vz: Math.sin(b) * sp, grav: 9.8, size: 0.004 + Math.random() * 0.004, alpha: 0.5, color: [0.82, 0.86, 0.9] });
          }
        }
      }
    }
  };
  const wakeFx = createWakeFx(scene, fx);
  fx.lineWake = wakeFx.lineWake;
  fx.fishWake = wakeFx.fishWake;
  fx.lureTrail = wakeFx.lureTrail;
  fx.breachArc = wakeFx.breachArc;
  // the charge: spray sheets, mist, ring and slick (see blast_slimshi.js); sky light is
  // pushed in by the game so the column is lit like everything else
  fx.blastLit = new THREE.Color(1, 1, 1); fx.blastShade = new THREE.Color(0.5, 0.56, 0.6);
  fx.blastFx = createBlastFx(scene, {
    waterAt: fx.waterAt,
    addRipple: (x, z, s, d) => { if (fx.water) fx.water.addRipple(x, z, s, d); },
    sparks: (x, z, y, dark) => {
      if (dark) normal.spawn(x, y, z, { life: 0.25, size: 0.03, alpha: 0.8, color: [0.16, 0.13, 0.1] });
      else { const wy = fx.waterAt(x, z); for (let k = 0; k < 3; k++) normal.spawn(x + rand(-0.2, 0.2), wy + 0.02, z + rand(-0.2, 0.2), { life: 0.5, vx: rand(-0.6, 0.6), vy: rand(0.8, 2.2), vz: rand(-0.6, 0.6), grav: 9.8, size: 0.03, alpha: 0.8, color: [0.88, 0.92, 0.94], water: 'above' }); }
    }
  });
  return fx;
}

/* ---------- ambient life ---------- */

/* Wing flap in the vertex shader: vertices with aWing = ±1 turn about the body's long axis
   (z) by the instance's flap angle (aFlap) or, for insects, a fast buzz from uTime. */
function flapMaterial(params, { buzz = false, time = null } = {}) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = (sh) => {
    if (time) sh.uniforms.uFlapTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aWing; ${buzz ? 'uniform float uFlapTime; attribute float aPhase;' : 'attribute float aFlap;'}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float fA = aWing * ${buzz ? 'sin(uFlapTime * 85.0 + aPhase) * 0.55' : 'aFlap'};
        if (aWing != 0.0) { float c = cos(fA), s = sin(fA); objectNormal = vec3(objectNormal.x * c - objectNormal.y * s, objectNormal.x * s + objectNormal.y * c, objectNormal.z); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aWing != 0.0) { float c = cos(fA), s = sin(fA); transformed = vec3(transformed.x * c - transformed.y * s, transformed.x * s + transformed.y * c, transformed.z); }`);
  };
  m.customProgramCacheKey = () => 'flap-' + (buzz ? 'buzz' : 'inst');
  return m;
}
function withWing(g, w, extra = null) {
  const n = g.attributes.position.count;
  g.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array(n).fill(w), 1));
  if (extra) for (const [k, v] of Object.entries(extra)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n).fill(v), 1));
  return g;
}
const tinted = (g, hex) => {
  const c = new THREE.Color(hex).convertSRGBToLinear(), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const prep = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g; };

/* a gull: body, neck, beak and two wings in one geometry; all the birds in one draw */
function birdFlock(n, { wing = 0.5, color = 0xf2f2ee, body = 0.22 } = {}) {
  const parts = [];
  const b = prep(new THREE.CapsuleGeometry(body * 0.18, body, 4, 8)); b.rotateX(Math.PI / 2); parts.push(withWing(tinted(b, color), 0));
  const neck = prep(new THREE.CylinderGeometry(body * 0.05, body * 0.07, body * 0.6, 6)); neck.rotateX(0.9); neck.translate(0, 0.03, body * 0.7); parts.push(withWing(tinted(neck, color), 0));
  const beak = prep(new THREE.ConeGeometry(body * 0.04, body * 0.35, 6)); beak.rotateX(Math.PI / 2); beak.translate(0, 0.12 * body * 4, body * 1.05); parts.push(withWing(tinted(beak, 0xd8b040), 0));
  for (const s of [1, -1]) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, body * 0.3, 0, 0, -body * 0.25, s * wing, 0, -body * 0.05, s * wing * 0.55, 0, body * 0.12], 3));
    wg.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    wg.computeVertexNormals();
    // both faces: the wing is a thin sheet seen from above and below
    const back = prep(wg.clone()); { const p = back.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } back.computeVertexNormals(); }
    parts.push(withWing(tinted(prep(wg), color), s), withWing(tinted(back, color), s));
  }
  const geo = mergeGeometries(parts, false);
  const mat = flapMaterial({ vertexColors: true, roughness: 0.8 });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const flap = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aFlap', flap);
  mesh.frustumCulled = false; mesh.castShadow = false;
  return { mesh, flap };
}

/* dragonflies: bodies in one instanced draw, wings in another (thin film, single pass) */
function dragonflySwarm(n) {
  const time = { value: 0 };
  const body = prep(new THREE.CylinderGeometry(0.004, 0.002, 0.07, 6)); body.rotateX(Math.PI / 2);
  const bodyMesh = new THREE.InstancedMesh(withWing(body, 0), new THREE.MeshStandardMaterial({ color: 0x2a6aa8, metalness: 0.5, roughness: 0.3 }), n);
  const wings = [];
  let k = 0;
  for (const s of [-1, 1]) for (const f of [0.012, -0.004]) {
    const w = prep(new THREE.PlaneGeometry(0.05, 0.012)); w.rotateX(-Math.PI / 2); w.translate(s * 0.026, 0.002, f);
    wings.push(withWing(w, s, { aPhase: k++ }));
  }
  const wingMat = flapMaterial({ color: 0xe8f0f4, transparent: true, opacity: 0.35, side: THREE.DoubleSide, roughness: 0.1, depthWrite: false }, { buzz: true, time });
  wingMat.forceSinglePass = true;
  const wingMesh = new THREE.InstancedMesh(mergeGeometries(wings, false), wingMat, n);
  bodyMesh.frustumCulled = wingMesh.frustumCulled = false;
  bodyMesh.castShadow = false; wingMesh.castShadow = false;
  return { body: bodyMesh, wings: wingMesh, time };
}

export function createLife(scene, spot, fx, { sea = false } = {}) {
  const life = { items: [], spot };
  fx.spot = spot;                       // rain splashes need the ground
  const water = spot.water;
  const jumpers = [];
  // a swim can override what lives there: spot.life = { jumpLooks, water: false, insects: false, birdColor }
  const cfg = spot.life || {};
  const open = cfg.water !== false;
  const jumpLooks = cfg.jumpLooks || (sea ? ['skipjack', 'seabass'] : ['crucian', 'sharpbelly', 'carp', 'culter']);
  for (let i = 0; i < (open ? 2 : 0); i++) {
    const f = buildFish(pick(jumpLooks), { detail: 0 });
    f.group.visible = false;
    scene.add(f.group);
    jumpers.push({ f, t: -1, from: new THREE.Vector3(), dir: new THREE.Vector3(), size: 0.3 });
  }
  // birds and dragonflies are one instanced mesh each kind (the flap is in the vertex shader):
  // as separate parts they were ~50 draw calls a frame, each in every pass
  const nb = sea ? 4 : 3;
  const flock = birdFlock(nb, sea ? { wing: 0.65, color: 0xf4f4f0, body: 0.26 } : { wing: 0.55, color: cfg.birdColor || 0xf6f6f2, body: 0.24 });
  scene.add(flock.mesh);
  const birds = [];
  for (let i = 0; i < nb; i++) birds.push({ phase: Math.random() * 10, r: 30 + Math.random() * 60, h: 8 + Math.random() * 18, speed: 0.08 + Math.random() * 0.06, cx: rand(-60, 60), cz: spot.shoreZ - 70 + rand(-30, 30), scale: sea ? 1.6 : 1.3 });
  const flies = [];
  const swarm = !sea && cfg.insects !== false ? dragonflySwarm(4) : null;
  if (swarm) {
    scene.add(swarm.body, swarm.wings);
    for (let i = 0; i < 4; i++) flies.push({ pos: new THREE.Vector3(rand(-6, 6), 0.6, spot.shoreZ - rand(2, 8)), target: new THREE.Vector3(), t: 0, hover: 0 });
  }
  const o3 = new THREE.Object3D();
  let riseTimer = 2, jumpTimer = 6, ffTimer = 0;
  life.update = (dt, time, ctx) => {
    const { night = 0, calm = false } = ctx;
    // rises: a ring here and there across the swim
    riseTimer -= dt;
    if (riseTimer <= 0 && open) {
      riseTimer = rand(1.2, 4.5);
      const x = rand(-25, 25), z = spot.shoreZ - rand(6, 50);
      if (!spot.fishZone || spot.fishZone(x, z)) { water.addRipple(x, z, rand(0.25, 0.6)); if (Math.random() < 0.3) fx.bubbles(x, -0.3, z, 2); }
    }
    // a fish jumps clear now and then
    jumpTimer -= dt;
    if (jumpTimer <= 0 && !calm) {
      jumpTimer = rand(7, 18);
      const j = jumpers.find((q) => q.t < 0);
      if (j) {
        j.t = 0;
        j.size = sea ? rand(0.5, 0.9) : rand(0.18, 0.45);
        j.from.set(rand(-30, 30), 0, spot.shoreZ - rand(10, 60));
        if (spot.fishZone && !spot.fishZone(j.from.x, j.from.z)) j.from.z = spot.shoreZ - 30;
        const a = Math.random() * Math.PI * 2;
        j.dir.set(Math.cos(a), 0, Math.sin(a));
        j.f.group.scale.setScalar(j.size);
        j.f.group.visible = true;
        fx.splash(j.from.x, j.from.z, 0.5 + j.size);
      }
    }
    for (const j of jumpers) {
      if (j.t < 0) continue;
      j.t += dt;
      const T = 0.7 + j.size * 0.4;
      const u = j.t / T;
      const x = j.from.x + j.dir.x * u * j.size * 4, z = j.from.z + j.dir.z * u * j.size * 4;
      const y = Math.sin(Math.PI * u) * (0.35 + j.size * 1.2);
      j.f.group.position.set(x, y - j.size * 0.3, z);
      j.f.group.lookAt(x + j.dir.x, y + Math.cos(Math.PI * u) * 1.4, z + j.dir.z);
      j.f.animate(time, { speed: 2.5, struggle: 0.4 });
      if (u >= 1) { j.t = -1; j.f.group.visible = false; fx.splash(x, z, 0.7 + j.size); }
    }
    // birds glide in wide loops
    flock.mesh.visible = night < 0.6;
    birds.forEach((bd, i) => {
      bd.phase += dt * bd.speed;
      const x = bd.cx + Math.cos(bd.phase) * bd.r, z = bd.cz + Math.sin(bd.phase * 0.8) * bd.r * 0.6;
      const y = bd.h + Math.sin(bd.phase * 2.3) * 2;
      const nx = bd.cx + Math.cos(bd.phase + 0.05) * bd.r, nz = bd.cz + Math.sin((bd.phase + 0.05) * 0.8) * bd.r * 0.6;
      o3.position.set(x, y, z); o3.lookAt(nx, y, nz); o3.scale.setScalar(bd.scale); o3.updateMatrix();
      flock.mesh.setMatrixAt(i, o3.matrix);
      const flap = Math.sin(time * 5 + bd.phase * 20);
      const glide = Math.sin(time * 0.4 + bd.phase) > 0.2 ? 0.15 : 1;
      flock.flap.array[i] = flap * 0.7 * glide;
    });
    flock.mesh.instanceMatrix.needsUpdate = true; flock.flap.needsUpdate = true;
    // dragonflies dart, hover, dart
    if (swarm) {
      swarm.body.visible = swarm.wings.visible = night < 0.4;
      swarm.time.value = time;
      flies.forEach((fl, i) => {
        fl.t -= dt;
        if (fl.t <= 0) {
          fl.t = rand(0.6, 2.2);
          fl.target.set(rand(-6, 6), rand(0.35, 1.4), spot.shoreZ - rand(1.5, 9));
        }
        fl.pos.lerp(fl.target, 1 - Math.exp(-3.5 * dt));
        o3.position.copy(fl.pos);
        o3.position.y += Math.sin(time * 9 + fl.t) * 0.01;
        o3.lookAt(fl.target.x, o3.position.y, fl.target.z);
        o3.scale.setScalar(1.4); o3.updateMatrix();
        swarm.body.setMatrixAt(i, o3.matrix); swarm.wings.setMatrixAt(i, o3.matrix);
      });
      swarm.body.instanceMatrix.needsUpdate = true; swarm.wings.instanceMatrix.needsUpdate = true;
    }
    // fireflies along the bank at night
    if (night > 0.5 && !sea && cfg.insects !== false) {
      ffTimer -= dt;
      if (ffTimer <= 0) { ffTimer = 0.25; fx.fireflies({ x: -14, y: 0.3, z: spot.shoreZ - 1, w: 28, d: 8 }, 1); }
    }
  };
  // what this swim's life put in the scene (so a method change does not sweep it away)
  life.owns = (o) => o === flock.mesh || (swarm && (o === swarm.body || o === swarm.wings)) || jumpers.some((j) => j.f.group === o);
  // free them too: a swim change used to leave every jumper, bird and dragonfly on the GPU
  life.dispose = () => {
    jumpers.forEach((j) => { scene.remove(j.f.group); disposeTree(j.f.group); });
    scene.remove(flock.mesh); disposeTree(flock.mesh);
    if (swarm) { scene.remove(swarm.body, swarm.wings); disposeTree(swarm.body); disposeTree(swarm.wings); }
  };
  return life;
}
