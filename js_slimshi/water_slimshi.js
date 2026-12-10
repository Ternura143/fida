/* Water. Pond water: planar reflection, sky reflection from the scene's light probe,
   clarity from the real lake-bed depth, ripple rings, sun glints and a view from below.
   Ocean: Gerstner swells with crest foam. Both expose heightAt() so floats and boats
   ride the same surface the player sees. */

import * as THREE from 'three';
import { SHARED } from './nature_slimshi.js';
import { FOG_GLSL, tex, clamp } from './core_slimshi.js';

const CUBEUV_DEFINES = {
  ENVMAP_TYPE_CUBE_UV: '',
  CUBEUV_TEXEL_WIDTH: (1 / 768).toFixed(8),
  CUBEUV_TEXEL_HEIGHT: (1 / 1024).toFixed(8),
  CUBEUV_MAX_MIP: '8.0'
};

const MAX_RIPPLES = 48;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const softwareWaterProfile = () => !!(typeof window !== 'undefined'
  && window.__fida
  && window.__fida.gpuProfile
  && window.__fida.gpuProfile.isSoftware);

// Real-world sight-fishing visibility caps by water body (polarized view baseline, meters).
export const SIGHT_VIS_DEPTH_M = Object.freeze({
  ditch: 0.10,
  surge: 0.18,
  neighbor: 0.18,
  villa: 0.18,
  reservoir: 0.24,
  coast: 0.28,
  harbor: 0.28,
  stream: 0.36
});

// Without polarized glasses, surface Fresnel glare collapses effective subsurface visibility.
export const SIGHT_UNPOLARIZED_VIS_MULT = 0.48;
export const SIGHT_VIS_HIDE_DIST_M = 11.5;
export const SIGHT_VIS_FADE_NEAR_M = 3.5;

// Murky-water extinction tint used to sink fish back into the suspended algae / silt column.
export const SIGHT_WATER_TINT_RGB = Object.freeze({
  ditch: [0.17, 0.21, 0.16],
  surge: [0.22, 0.27, 0.19],
  neighbor: [0.22, 0.27, 0.19],
  villa: [0.21, 0.26, 0.18],
  reservoir: [0.18, 0.26, 0.22],
  coast: [0.16, 0.30, 0.29],
  harbor: [0.17, 0.28, 0.27],
  stream: [0.24, 0.34, 0.30]
});

export function getSightVisDepthM(spotId, polarized = true) {
  const base = SIGHT_VIS_DEPTH_M[spotId] || SIGHT_VIS_DEPTH_M.reservoir;
  return base * (polarized ? 1 : SIGHT_UNPOLARIZED_VIS_MULT);
}

export function getSightWaterTintRGB(spotId) {
  return SIGHT_WATER_TINT_RGB[spotId] || SIGHT_WATER_TINT_RGB.reservoir;
}

/* Continuous zero-GC wavelet allocator for pond & ocean surface ripples:
   1. Coalesces ultra-dense sub-frame / micro-step emissions (< minSpacing & young age) in-place
      so 60 Hz line-slicing, lure wakes & dorsal runs fuse into a silky Huygens Kelvin wave train
      instead of burning all slots in a quarter-second.
   2. When allocating a slot, selects expired slots first, or evicts the slot with the lowest
      visible residual wave energy — never popping an active splash or wake ring mid-travel. */
function pushRippleSlot(ripples, now, x, z, strength = 1, delay = 0, maxAge = 4.0, decay = 1.1) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !(strength > 0)) return;
  const s = clamp(strength, 0.015, 2.5);
  const dly = delay > 0 ? delay : 0;
  if (dly <= 0.008) {
    // Minimum spacing merge for fresh continuous wakes (line cut / lure / cruising fish)
    const minSpace = s < 0.48 ? 0.085 : 0.038;
    const minSpace2 = minSpace * minSpace;
    const maxMergeAge = s < 0.48 ? 0.052 : 0.026;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = ripples[i];
      if (r.w <= 0) continue;
      const age = now - r.z;
      if (age < -0.005 || age > maxMergeAge) continue;
      const dx = x - r.x, dz = z - r.y;
      if (dx * dx + dz * dz < minSpace2) {
        const wNew = Math.min(2.2, Math.max(r.w, s) + Math.min(r.w, s) * 0.16);
        const blend = s / Math.max(1e-4, r.w + s);
        r.x += dx * blend * 0.65;
        r.y += dz * blend * 0.65;
        r.z += (now - r.z) * blend * 0.5;
        r.w = wNew;
        return;
      }
    }
  }
  let bestIdx = 0;
  let bestResidual = 1e9;
  for (let i = 0; i < MAX_RIPPLES; i++) {
    const r = ripples[i];
    if (r.w <= 0.001) { bestIdx = i; bestResidual = -1; break; }
    const age = now - r.z;
    if (age > maxAge) { bestIdx = i; bestResidual = -1; break; }
    // Protect scheduled delayed secondary rings (age < 0) with high priority
    const residual = age < 0 ? r.w * 3.0 : r.w * Math.exp(-age * decay);
    if (residual < bestResidual) {
      bestResidual = residual;
      bestIdx = i;
    }
  }
  ripples[bestIdx].set(x, z, now + dly, s);
}

function emitWakeRings(ripples, now, x, z, vx = 0, vz = 0, strength = 1, maxAge = 4.0, decay = 1.1) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  const sp = Math.hypot(vx, vz);
  const s = clamp(strength, 0.05, 2.35);
  if (sp < 0.045) {
    pushRippleSlot(ripples, now, x, z, s * 0.55, 0, maxAge, decay);
    return;
  }
  const inv = 1 / sp;
  const dx = vx * inv;
  const dz = vz * inv;
  const sx = -dz;
  const sz = dx;
  const tail = clamp(0.08 + sp * 0.11, 0.08, 0.54);
  const spread = clamp(0.032 + sp * 0.038, 0.032, 0.22);
  const lead = clamp(0.02 + sp * 0.028, 0.02, 0.14);
  const wakeAge = maxAge * 0.92;
  const wakeDecay = decay * 1.06;
  pushRippleSlot(ripples, now, x - dx * tail * 0.16, z - dz * tail * 0.16, s * 0.88, 0.0, wakeAge, wakeDecay);
  pushRippleSlot(ripples, now, x - dx * tail * 0.38 + sx * spread, z - dz * tail * 0.38 + sz * spread, s * 0.78, 0.024, wakeAge, wakeDecay);
  pushRippleSlot(ripples, now, x - dx * tail * 0.38 - sx * spread, z - dz * tail * 0.38 - sz * spread, s * 0.78, 0.024, wakeAge, wakeDecay);
  pushRippleSlot(ripples, now, x - dx * tail * 0.68 + sx * spread * 1.42, z - dz * tail * 0.68 + sz * spread * 1.42, s * 0.60, 0.052, wakeAge, wakeDecay);
  pushRippleSlot(ripples, now, x - dx * tail * 0.68 - sx * spread * 1.42, z - dz * tail * 0.68 - sz * spread * 1.42, s * 0.60, 0.052, wakeAge, wakeDecay);
  pushRippleSlot(ripples, now, x + dx * lead, z + dz * lead, s * 0.28, 0.010, wakeAge * 0.75, wakeDecay * 1.1);
}

function emitPopRings(ripples, now, x, z, radius = 0.24, maxAge = 4.0, decay = 1.1) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  const r = clamp(radius, 0.06, 1.4);
  const s = clamp(0.26 + r * 2.1, 0.22, 2.4);
  pushRippleSlot(ripples, now, x, z, s * 0.64, 0.0, maxAge * 0.78, decay * 1.18);
  pushRippleSlot(ripples, now, x, z, s, 0.032, maxAge, decay);
  pushRippleSlot(ripples, now, x, z, s * 0.56, 0.070, maxAge * 0.86, decay * 1.12);
}

/* ---------- planar reflection (same maths as three's Reflector) ---------- */

function createMirror(level) {
  const rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType });
  rt.texture.generateMipmaps = false;
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(0);                 // the mirror skips grass and other ground clutter
  const plane = new THREE.Plane();
  const normal = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(0, level, 0);
  const view = new THREE.Vector3(), target = new THREE.Vector3(), lookAt = new THREE.Vector3();
  const rotM = new THREE.Matrix4(), q = new THREE.Vector4(), clipPlane = new THREE.Vector4();
  const texMatrix = new THREE.Matrix4();
  return {
    rt, texMatrix, enabled: true, scale: 0.5,
    setSize(w, h) { rt.setSize(Math.max(64, Math.floor(w)), Math.max(64, Math.floor(h))); },
    render(renderer, scene, camera, hide) {
      view.setFromMatrixPosition(camera.matrixWorld);
      if (view.y < pos.y) return false;          // below the surface: no mirror
      rotM.extractRotation(camera.matrixWorld);
      lookAt.set(0, 0, -1).applyMatrix4(rotM).add(view);
      target.subVectors(pos, lookAt).reflect(normal).negate().add(pos);
      view.subVectors(pos, view).reflect(normal).negate().add(pos);
      cam.position.copy(view);
      cam.up.set(0, 1, 0).applyMatrix4(rotM).reflect(normal);
      cam.lookAt(target);
      cam.far = camera.far; cam.near = camera.near;
      cam.updateMatrixWorld();
      cam.projectionMatrix.copy(camera.projectionMatrix);
      texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      texMatrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // Oblique near plane so nothing under the water leaks into the reflection.
      plane.setFromNormalAndCoplanarPoint(normal, pos).applyMatrix4(cam.matrixWorldInverse);
      clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = cam.projectionMatrix;
      q.x = (Math.sign(clipPlane.x) + p.elements[8]) / p.elements[0];
      q.y = (Math.sign(clipPlane.y) + p.elements[9]) / p.elements[5];
      q.z = -1.0;
      q.w = (1.0 + p.elements[10]) / p.elements[14];
      clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
      p.elements[2] = clipPlane.x; p.elements[6] = clipPlane.y;
      p.elements[10] = clipPlane.z + 1.0 - 0.003; p.elements[14] = clipPlane.w;
      const vis = hide.map((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      const prevTarget = renderer.getRenderTarget();
      const prevShadow = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadow;
      hide.forEach((o, i) => { o.visible = vis[i]; });
      return true;
    }
  };
}

/* ---------- pond ---------- */

const POND_VERT = /* glsl */`
uniform float uTime, uWave;
uniform mat4 uTexMatrix;
varying vec3 vWorld;
varying vec4 vRefl;
float wav(vec2 p, float t) {
  return sin(dot(p, vec2(0.21, 0.13)) + t * 0.9) * 0.6
       + sin(dot(p, vec2(-0.17, 0.27)) + t * 1.13) * 0.4
       + sin(dot(p, vec2(0.41, -0.33)) + t * 1.71) * 0.22;
}
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y += wav(wp.xz, uTime) * 0.018 * uWave;
  vWorld = wp.xyz;
  vRefl = uTexMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const POND_FRAG = /* glsl */`
uniform float uTime, uWave, uLevel, uUseRefl, uClarity, uMurk, uEnvI, uNight, uRiver, uPolarized, uHasBed, uRain, uRainFx, uRainLod;
uniform vec2 uFlow;
uniform sampler2D uNormal, uRefl, uBed, uFoam, uCaustic;
uniform vec4 uBedRect;     // minX, minZ, sizeX, sizeZ
uniform float uBedMax;
uniform vec3 uDeep, uShallow, uSunDir, uSunColor, uScum;
uniform vec4 uSeasonW;
uniform vec4 uRip[${MAX_RIPPLES}];
uniform vec3 fogColor; uniform float fogNear, fogFar;
uniform sampler2D envMap;
uniform vec3 uUnderFog;
varying vec3 vWorld;
varying vec4 vRefl;
${FOG_GLSL}
#include <cube_uv_reflection_fragment>

vec3 rippleSlope(vec2 p) {
  vec2 s = vec2(0.0);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float age = uTime - r.z;
    if (age <= 0.0 || age > 4.2) continue;
    vec2 d = p - (r.xy + uFlow * (age * 0.55));
    float maxR = age * 0.58 + 0.52;
    float d2 = dot(d, d);
    if (d2 > maxR * maxR) continue;
    float dist = sqrt(d2) + 1e-4;
    float front = age * 0.55;
    float x = dist - front;
    float birth = smoothstep(0.0, 0.032, age) * smoothstep(0.0, 0.032, dist);
    float env = exp(-x * x * 16.5) * exp(-age * 1.05) * birth * r.w;
    // Primary gravity-capillary swell + crisp leading capillary shimmer for slicing wakes
    float wave = cos(x * 27.0) * 27.0 + cos((x - 0.03) * 54.0) * 14.0 * exp(-age * 2.1);
    s += (d / dist) * (wave * env * 0.0115);
  }
  float smag = length(s);
  if (smag > 0.42) s *= 0.42 / smag;
  return vec3(s.x, 0.0, s.y);
}

vec3 featherSkyReflection(vec3 R, float NdV, float viewDist, vec3 skyRefl) {
  float night = clamp(uNight, 0.0, 1.0);
  float horizon = pow(1.0 - clamp(abs(R.y), 0.0, 1.0), 1.35);
  float zenith = smoothstep(-0.18, 0.46, R.y);
  vec3 dayZen = mix(uDeep * 0.75 + vec3(0.06, 0.12, 0.20), vec3(0.32, 0.58, 0.92), 0.72);
  vec3 dayHorizon = mix(uShallow * 1.08 + vec3(0.09, 0.12, 0.10), vec3(0.86, 0.91, 0.96), 0.58);
  vec3 nightZen = vec3(0.04, 0.08, 0.16);
  vec3 nightHorizon = vec3(0.11, 0.14, 0.18);
  vec3 band = mix(mix(dayHorizon, nightHorizon, night), mix(dayZen, nightZen, night), zenith);
  float mountainBand = horizon * (1.0 - smoothstep(-0.10, 0.18, R.y));
  vec3 mountain = mix(uDeep * 1.18, uShallow * 0.85 + vec3(0.08, 0.10, 0.09), 0.45);
  band = mix(band, mountain, mountainBand * 0.65);
  float sunSpark = pow(max(dot(normalize(vec3(uSunDir.x, abs(uSunDir.y) + 0.04, uSunDir.z)), R), 0.0), mix(120.0, 42.0, 1.0 - NdV));
  band += uSunColor * sunSpark * (0.10 + 0.20 * (1.0 - night)) * (0.65 + horizon * 0.55);
  vec3 feather = mix(band, skyRefl, 0.38 + 0.34 * (1.0 - horizon));
  return mix(feather, skyRefl, smoothstep(24.0, 160.0, viewDist) * 0.18);
}

float rainHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 rainHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 rainConcentricOctave(vec2 p, float t, float cell, float speed, float density, float multiRing) {
  vec2 g = p / cell;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float rawT = t * speed + rainHash12(id * vec2(1.37, 2.91));
  float cyc = floor(rawT);
  float dropOn = step(1.0 - density, rainHash12(id * 3.13 + cyc * 11.71));
  if (dropOn < 0.5) return vec3(0.0);
  float phase = fract(rawT);
  vec2 c = (rainHash22(id + cyc * vec2(7.13, 3.71)) - 0.5) * 0.44;
  vec2 d = f - c;
  float dist = length(d) + 1e-4;
  float edge = 1.0 - smoothstep(0.215, 0.276, dist);
  if (edge <= 0.001) return vec3(0.0);
  float front = 0.012 + pow(phase, 0.78) * 0.232;
  float x = dist - front;
  float packet = exp(-x * x * 520.0);
  if (multiRing > 0.5) {
    packet += 0.56 * exp(-(x + 0.044) * (x + 0.044) * 680.0) * smoothstep(0.10, 0.24, phase);
    packet += 0.28 * exp(-(x + 0.084) * (x + 0.084) * 820.0) * smoothstep(0.22, 0.38, phase);
  }
  float life = smoothstep(0.0, 0.045, phase) * exp(-phase * 2.35) * edge;
  float osc = sin(x * 136.0);
  vec2 slope = (d / dist) * (osc * packet * life);
  float crown = (1.0 - smoothstep(0.0, 0.085, phase)) * (1.0 - smoothstep(0.005, 0.028, dist)) * edge;
  float crestGlint = max(0.0, cos(x * 136.0)) * packet * life;
  return vec3(slope, crown * 0.85 + crestGlint * 0.44);
}

vec3 rainImpactField(vec2 p, float t, float rainAmt, float rainFx, float lod) {
  float dens = clamp(0.26 + rainAmt * 0.54, 0.0, 0.96);
  float amp = clamp(rainAmt, 0.0, 1.6) * rainFx;
  mat2 rotA = mat2(0.80, -0.60, 0.60, 0.80);
  vec3 r1 = rainConcentricOctave(p, t, 0.94, 1.52, dens, lod);
  vec3 r2 = rainConcentricOctave(rotA * p + vec2(3.7, -2.1), t, 1.46, 1.12, dens * 0.88, lod);
  vec3 acc = r1 * vec3(0.072, 0.072, 0.56) + r2 * vec3(0.056, 0.056, 0.44);
  if (lod > 0.5) {
    mat2 rotB = mat2(0.60, 0.80, -0.80, 0.60);
    vec3 r3 = rainConcentricOctave(rotB * p + vec2(-5.3, 4.4), t, 0.58, 1.96, dens * 0.92, 1.0);
    acc += r3 * vec3(0.058, 0.058, 0.48);
  }
  return acc * amp;
}

void main(){
  vec3 toCam = cameraPosition - vWorld;
  float viewDist = length(toCam);
  vec3 V = toCam / max(viewDist, 1e-4);
  float t = uTime;
  vec2 uv = vWorld.xz;
  // a river carries its ripples downstream; still water just breathes
  vec2 fl = uFlow * t;
  vec3 n1 = texture2D(uNormal, uv * 0.11 + vec2(t * 0.011, t * 0.007) - fl * 0.11).xzy * 2.0 - 1.0;
  vec3 n2 = texture2D(uNormal, uv * 0.031 - vec2(t * 0.006, -t * 0.009) - fl * 0.031).xzy * 2.0 - 1.0;
  vec3 n3 = texture2D(uNormal, uv * 0.37 + vec2(-t * 0.02, t * 0.015) - fl * 0.37 * 1.2).xzy * 2.0 - 1.0;
  #ifdef SOFT_GLINT
    // Use the same capillary facets for shading and glints. Independent subpixel noise flickers at a low sun angle.
    const float glintContrast = 0.55;
    float grain = (0.5 + 0.5 * n3.x) * (0.5 + 0.5 * n3.z);
    n3 *= mix(1.0, glintContrast, smoothstep(6.0, 32.0, viewDist));
  #else
    const float glintContrast = 1.0;
    float grain = texture2D(uNormal, uv * 2.3 + vec2(t * 0.05, -t * 0.04)).r
                * texture2D(uNormal, uv * 5.1 - vec2(t * 0.07, t * 0.06)).g;
  #endif
  vec3 N = normalize(vec3(0.0, 1.0, 0.0) + (n1 * vec3(1,0,1)) * 0.22 * uWave + (n2 * vec3(1,0,1)) * 0.16 * uWave + (n3 * vec3(1,0,1)) * (0.08 + uRiver * 0.25) * uWave);
  N = normalize(N + rippleSlope(uv));
  float rainGlint = 0.0;
  float rainDistFade = 1.0 - smoothstep(14.0, 34.0, viewDist);
  if (uRain > 0.02 && uRainFx > 0.002 && rainDistFade > 0.004) {
    vec3 rf = rainImpactField(uv - fl * 0.55, t, uRain, uRainFx * rainDistFade, uRainLod);
    N = normalize(N + vec3(rf.x, 0.0, rf.y));
    rainGlint = clamp(rf.z, 0.0, 1.25);
  }

  bool below = cameraPosition.y < uLevel;
  if (below) {
    // Looking up from under the surface: Snell's window, then total internal reflection.
    vec3 Nd = -N;
    float win = smoothstep(0.62, 0.72, -dot(-V, vec3(0.0, 1.0, 0.0)) );
    vec3 skyc = textureCubeUV(envMap, refract(-V, Nd, 1.33), 0.05).rgb * uEnvI;
    vec3 col = mix(uUnderFog * 0.6, skyc * 0.9 + uUnderFog * 0.3, win);
    float dist = length(cameraPosition - vWorld);
    col = mix(col, uUnderFog, 1.0 - exp(-dist * 0.09));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  float NdV = max(dot(N, V), 0.0);
  // a real surface is never a perfect mirror at the horizon: the chop tilts facets toward the
  // eye, so cap the Fresnel and keep some of the water's own colour in the far band.
  // Polarized sunglasses cut S-polarized sky glare right off the water surface.
  float fres = min(0.02 + 0.98 * pow(1.0 - NdV, 5.0), 0.88);
  fres *= mix(1.0, 0.28, uPolarized);

  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  // a rough reflection: the further and the flatter the angle, the more the facets scatter it
  float rough = clamp(0.02 + viewDist * 0.0035 + (1.0 - NdV) * 0.06, 0.02, 0.22);
  vec3 skyRefl = textureCubeUV(envMap, R, rough).rgb * uEnvI;
  vec3 featherRefl = featherSkyReflection(R, NdV, viewDist, skyRefl);
  vec3 refl = featherRefl;
  if (uUseRefl > 0.5) {
    vec4 ru = vRefl;
    ru.xy += N.xz * 0.9 * ru.w * 0.06;
    // five taps smeared along the wave slope: water breaks a reflection into streaks rather
    // than mirroring it, and the smear grows with distance
    float sm = (0.0012 + min(viewDist, 50.0) * 0.00010) * ru.w;
    vec3 planar = texture2DProj(uRefl, ru).rgb * 0.36;
    planar += texture2DProj(uRefl, ru + vec4( sm * 1.4, sm * 0.5, 0.0, 0.0)).rgb * 0.16;
    planar += texture2DProj(uRefl, ru + vec4(-sm * 1.4, -sm * 0.5, 0.0, 0.0)).rgb * 0.16;
    planar += texture2DProj(uRefl, ru + vec4( sm * 0.6, sm * 2.2, 0.0, 0.0)).rgb * 0.16;
    planar += texture2DProj(uRefl, ru + vec4(-sm * 0.6, -sm * 2.2, 0.0, 0.0)).rgb * 0.16;
    refl = mix(planar, featherRefl, smoothstep(90.0, 260.0, viewDist));
  }
  // past the edge of the reflection buffer the projected lookup would clamp to its border
  if (uUseRefl > 0.5) {
    vec2 rq = vRefl.xy / max(vRefl.w, 1e-4);
    float inside = smoothstep(0.0, 0.06, rq.x) * smoothstep(1.0, 0.94, rq.x)
                 * smoothstep(0.0, 0.06, rq.y) * smoothstep(1.0, 0.94, rq.y);
    refl = mix(mix(featherRefl, uDeep * 1.6, 0.55), refl, inside);
  }

  // Depth of water under this point from the baked bed map, feathered smoothly across uBedRect
  // boundaries into uBedMax so no rectangular seam ever appears.
  float depth = uBedMax;
  if (uHasBed > 0.5) {
    vec2 buv = (vWorld.xz - uBedRect.xy) / uBedRect.zw;
    float edgeFade = smoothstep(0.0, 0.14, buv.x) * smoothstep(1.0, 0.86, buv.x)
                   * smoothstep(0.0, 0.14, buv.y) * smoothstep(1.0, 0.86, buv.y);
    if (edgeFade > 0.0001) {
      vec2 buvC = clamp(buv, 0.001, 0.999);
      float sampledDepth = texture2D(uBed, buvC).r * uBedMax;
      vec2 buvR = clamp((vWorld.xz + N.xz * clamp(sampledDepth * 0.16, 0.0, 0.28) - uBedRect.xy) / uBedRect.zw, 0.001, 0.999);
      sampledDepth = mix(sampledDepth, texture2D(uBed, buvR).r * uBedMax, 0.65);
      depth = mix(uBedMax, sampledDepth, edgeFade);
    }
  }

  // Snell's law underwater optical path: refracted ray into water (n = 1.333) has cosSub >= 0.661
  float sin2Air = clamp(1.0 - V.y * V.y, 0.0, 1.0);
  float cosSub = sqrt(max(0.4375, 1.0 - sin2Air * 0.5625));
  float optPath = depth / cosSub;

  // Polarized lenses enhance subsurface clarity across shallow-to-mid water (< 5 m) while keeping deep pools rich
  float polShallow = uPolarized * exp(-depth * 0.34);
  float absorbK = ((0.38 + uMurk * 2.10) / max(uClarity, 0.08)) * mix(1.0, 0.72, polShallow);
  // Continuous multi-spectral Beer-Lambert extinction (red fastest, green second, blue-cyan furthest)
  vec3 sigmaRGB = absorbK * vec3(1.52, 0.80, 0.62);
  vec3 beer = exp(-optPath * sigmaRGB);
  float trans = dot(beer, vec3(0.22, 0.50, 0.28));

  // Pure exponential spectral progression: clear pebbles (0~0.8 m) -> jade/emerald (0.8~4 m) -> deep pool (6 m+)
  float midEmeraldW = clamp((beer.g * 0.54 + beer.b * 0.46) - beer.r * 0.92, 0.0, 1.0);
  vec3 midEmerald = mix(uShallow, uDeep * 1.48 + vec3(0.0, 0.038, 0.032), 0.54);
  vec3 body = mix(uDeep, uShallow, beer);
  body = mix(body, midEmerald, midEmeraldW * 0.82);

  // the season in the water: summer greener, autumn tea-tinted, winter cold blue-grey
  body = mix(body, body * vec3(0.86, 1.12, 0.84) + vec3(0.0, 0.012, 0.0), uSeasonW.y * 0.8);
  body = mix(body, body * vec3(1.08, 1.0, 0.82), uSeasonW.z * 0.6);
  body = mix(body, body * vec3(0.9, 0.98, 1.12), uSeasonW.w * 0.7);
  float sunUp = clamp(uSunDir.y * 3.0, 0.0, 1.0);
  body *= 0.35 + 0.65 * sunUp + uNight * 0.2;
  body += uScum * uMurk * 0.35 * (0.6 + 0.4 * sin(uv.x * 0.7 + uv.y * 0.5));

  // Dual-wave refractive Sunlight Caustics on shallow submerged beds (depth < 1.8 m, peaking near 0.2 m shore)
  vec3 shallowCaustic = vec3(0.0);
  float sunCausticK = smoothstep(0.015, 0.34, uSunDir.y) * (1.0 - uNight * 0.92) * clamp(1.0 - uRain * 0.65, 0.16, 1.0);
  if (uHasBed > 0.5 && depth > 0.012 && depth < 1.80 && viewDist < 28.0 && sunCausticK > 0.004) {
    vec2 sunSlant = uSunDir.xz / max(uSunDir.y + 0.32, 0.35);
    vec2 bedHit = uv - sunSlant * (depth * 0.42) + N.xz * (depth * 0.52 + 0.035);
    float ca1 = texture2D(uCaustic, bedHit * 0.62 + vec2(t * 0.038, t * 0.027) - fl * 0.18).r;
    float ca2 = texture2D(uCaustic, bedHit * 0.47 - vec2(t * 0.031, -t * 0.023) - fl * 0.14).r;
    float cWeb = smoothstep(0.16, 0.85, min(ca1, ca2)) * 0.72 + pow(max(ca1 * ca2, 0.0), 1.6) * 1.15;
    float cDepthEnv = smoothstep(0.012, 0.08, depth) * (1.0 - smoothstep(0.38, 1.80, depth));
    float cDistEnv = 1.0 - smoothstep(14.0, 28.0, viewDist);
    float cClarity = clamp(uClarity * (1.0 - uMurk * 0.68), 0.14, 1.25) * exp(-depth * absorbK * 0.48);
    vec3 causticTint = mix(vec3(0.74, 0.96, 0.86), uSunColor + vec3(0.18, 0.14, 0.05), 0.62);
    shallowCaustic = causticTint * (cWeb * cDepthEnv * cDistEnv * sunCausticK * cClarity * 0.44);
    body += shallowCaustic;
  }

  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  // sun glitter broken up by fine chop; polarized lenses tame harsh sun sparkles
  float spec = pow(nh, 900.0) * 9.0 + pow(nh, 120.0) * 1.6 * smoothstep(0.25, 0.75, grain) + pow(nh, 30.0) * 0.1;
  spec *= mix(1.0, 0.45, uPolarized) * glintContrast;

  float shallowF = clamp(fres * mix(1.0, 0.76, trans * 0.45), 0.005, 0.88);
  vec3 col = mix(body, refl, shallowF) + uSunColor * spec * sunUp;
  if (rainGlint > 0.001) {
    vec3 rainRimCol = mix(featherRefl * 0.85 + vec3(0.14, 0.18, 0.22), vec3(0.72, 0.79, 0.86) * (0.26 + 0.74 * sunUp + uNight * 0.24), 0.46);
    col += rainRimCol * rainGlint * (0.18 + 0.32 * fres) * mix(1.0, 0.68, uPolarized);
  }
  // Project dancing light webs onto ultra-shallow (< 0.52 m) water-edge pebbles where baseAlpha is thin
  col += shallowCaustic * (1.0 - shallowF) * (1.0 - smoothstep(0.08, 0.52, depth)) * 0.58;

  // Warm golden-hour low-sun specular sparkle corridor ("浮光跃金")
  float goldenK = smoothstep(-0.015, 0.05, uSunDir.y) * (1.0 - smoothstep(0.16, 0.42, uSunDir.y)) * (1.0 - uNight) * clamp(1.0 - uRain * 0.7, 0.15, 1.0);
  if (goldenK > 0.001) {
    vec2 viewXZ = normalize(-V.xz + vec2(1e-5));
    vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-5));
    float chopTilt = clamp(length(N.xz) * 4.0, 0.0, 1.0);
    float sunCorridor = pow(max(dot(viewXZ, sunXZ), 0.0), mix(14.0, 5.5, chopTilt));
    float facetSpark = smoothstep(0.30, 0.76, grain + length(N.xz) * 0.55);
    float goldSpark = pow(nh, 48.0) * 1.35 + sunCorridor * (pow(facetSpark, 3.0) * 1.45 * glintContrast + pow(nh, 18.0) * 0.28);
    goldSpark *= mix(1.0, 0.50, uPolarized) * (1.0 - smoothstep(45.0, 160.0, viewDist) * 0.55);
    vec3 warmGold = mix(uSunColor, vec3(1.42, 0.86, 0.36), 0.56);
    col += warmGold * goldSpark * goldenK * 0.60;
    spec += goldSpark * goldenK * 0.35;
  }

  // Shoreline (< 0.35 m): wet capillary darkening margin where thin water meets bank & stones
  float wetBand = (1.0 - smoothstep(0.0, 0.35, depth)) * uHasBed;
  float meniscus = (1.0 - smoothstep(0.0, 0.09, depth)) * uHasBed;
  if (wetBand > 0.001) {
    vec3 wetCol = mix(uDeep * 0.48, uShallow * 0.36, 0.32) * (0.45 + 0.55 * sunUp + uNight * 0.35);
    col = mix(col, wetCol, wetBand * 0.20 + meniscus * 0.26);
  }

  // White water & delicate < 0.35 m shoreline micro-foam lace
  float foamA = 0.0;
  if (uRiver > 0.0) {
    vec2 dir = normalize(uFlow + 1e-4);
    vec2 su = vec2(dot(uv, dir), dot(uv, vec2(-dir.y, dir.x)));
    float f1 = texture2D(uFoam, su * vec2(0.16, 0.55) - vec2(t * 0.30, 0.0)).r;
    float f2 = texture2D(uFoam, su * vec2(0.42, 1.20) + vec2(0.37 - t * 0.45, 0.0)).r;
    float shallowRiff = exp(-depth * 2.4);
    float steep = smoothstep(0.02, 0.30, length(N.xz));
    float lace = f1 * 0.62 + f2 * 0.55;
    foamA = clamp(smoothstep(0.62, 0.9, lace) * (0.38 + 0.62 * shallowRiff) * uRiver
                + shallowRiff * steep * smoothstep(0.45, 0.8, f2) * 1.1, 0.0, 1.0);
  }
  if (wetBand > 0.001) {
    float sf1 = texture2D(uFoam, uv * 0.52 + vec2(t * 0.022, -t * 0.016) - fl * 0.16).r;
    float sf2 = texture2D(uFoam, uv * 1.25 - vec2(t * 0.031, t * 0.021) - fl * 0.26).r;
    float fineFoam = smoothstep(0.60, 0.88, sf1 * 0.56 + sf2 * 0.52);
    float lap = 0.55 + 0.45 * sin(depth * 24.0 - t * (1.35 + uRiver * 1.6) + sf1 * 2.4);
    float shoreLace = wetBand * smoothstep(0.006, 0.055, depth) * fineFoam * lap
                    * (0.13 * clamp(uWave, 0.0, 1.5) + 0.38 * uRiver);
    foamA = clamp(max(foamA, shoreLace), 0.0, 1.0);
  }
  if (foamA > 0.001) {
    col = mix(col, vec3(0.92, 0.95, 0.95) * (0.12 + 0.88 * sunUp) * (1.0 - uNight * 0.6), foamA * 0.88);
  }

  // Keep only a thin wet shoreline reveal; once depth exceeds ~0.22 m the water body should
  // very quickly become optically dense so float bodies and sinkers do not ghost through the
  // surface around the bite line.
  float clearTrans = clamp(trans * mix(0.90, 0.95, polShallow), 0.0, 0.94);
  float baseAlpha = clamp(1.0 - clearTrans, 0.08, 0.992);
  float shoreAlpha = mix(0.12, 0.92, smoothstep(0.22, 0.45, depth));
  float fishingAlpha = mix(shoreAlpha, 0.965, smoothstep(0.45, 0.55, depth));
  float abyssAlpha = mix(fishingAlpha, 0.992, smoothstep(0.55, 1.8, depth));
  float polarizedFloor = mix(0.18, 0.94, smoothstep(0.55, 1.10, depth));
  float depthAlphaFloor = max(abyssAlpha, polarizedFloor * uPolarized);
  baseAlpha = max(baseAlpha, depthAlphaFloor);
  float alpha = mix(baseAlpha, 1.0, shallowF);
  alpha = max(alpha, depthAlphaFloor * (0.96 + 0.04 * shallowF));
  alpha = max(alpha, clamp(spec * max(sunUp, goldenK * 0.85) * 0.28, 0.0, 0.95));
  alpha = max(alpha, clamp(dot(shallowCaustic, vec3(0.333)) * 0.42, 0.0, 0.45));
  alpha = max(alpha, foamA * 0.88);
  alpha = max(alpha, clamp(rainGlint * 0.34, 0.0, 0.42));
  if (uHasBed > 0.5) {
    alpha *= smoothstep(0.0, 0.075, depth);
  }

  float fogAmt = heightFogAmount(cameraPosition, vWorld, fogNear, fogFar);
  vec3 waterHaze = mix(uDeep * (0.9 + 0.5 * uNight), fogColor, 0.42);
  float fogF = (1.0 - exp(-fogAmt * 1.6)) * 0.62;
  col = mix(col, waterHaze, fogF);
  alpha = mix(alpha, 1.0, min(1.0, fogAmt * 1.4));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createPond(opts = {}) {
  const {
    size = 600, level = 0, seg = 160,
    deep = 0x0b2a2a, shallow = 0x4f7a5a, scum = 0x000000,
    clarity = 1.0, murk = 0.15, wave = 1.0, bed = null
  } = opts;
  const segs = softwareWaterProfile() ? Math.min(seg, 72) : seg;
  const geo = new THREE.PlaneGeometry(opts.w || size, opts.h || size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
  const mirror = createMirror(level);
  const uniforms = {
    uTime: { value: 0 }, uWave: { value: wave }, uLevel: { value: level },
    uUseRefl: { value: 1 }, uClarity: { value: clarity }, uMurk: { value: murk }, uEnvI: { value: 1 }, uNight: { value: 0 },
    uPolarized: { value: 0 }, uHasBed: { value: bed ? 1 : 0 }, uRain: { value: 0 }, uRainFx: { value: 0 }, uRainLod: { value: 1 },
    uRiver: { value: opts.river || 0 }, uFlow: { value: new THREE.Vector2(...(opts.flow || [0, 0])) },
    uFoam: { value: tex('foam_slimshi.jpg', { srgb: false }) },
    uNormal: { value: tex('water_normal_slimshi.jpg', { srgb: false }) },
    uCaustic: SHARED.uCaustic,
    uRefl: { value: mirror.rt.texture }, uTexMatrix: { value: mirror.texMatrix },
    uBed: { value: bed ? bed.texture : null }, uBedRect: { value: bed ? bed.rect : new THREE.Vector4(-1, -1, 2, 2) },
    uBedMax: { value: bed ? bed.max : 6 },
    uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uScum: { value: new THREE.Color(scum) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
    uRip: { value: ripples },
    uUnderFog: { value: new THREE.Color(0x3c7c6c) },
    uSeasonW: SHARED.uSeason,
    envMap: { value: null },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 0.01 }, fogFar: { value: 0.05 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: POND_VERT, fragmentShader: POND_FRAG,
    defines: { ...CUBEUV_DEFINES }, transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide
  });
  if (opts.softGlint) mat.defines.SOFT_GLINT = 1;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = level;
  // renderOrder 6.5 draws strictly after opaque tackle/hull/float/net-bag (0), leader (0) and
  // main line (6), so above-water float tails, gunwales & net hoops occlude the surface cleanly
  // via depthTest while submerged lines, net pockets & fish receive Beer-Lambert tint & wave glints!
  mesh.renderOrder = 6.5;
  mesh.userData.noReflect = true;
  mesh.userData.water = true;
  mesh.frustumCulled = false;

  let reflTick = 0;
  let hasCachedRefl = false;
  let lastReflOk = false;
  let lastReflW = 0;
  let lastReflH = 0;
  const lastCamQuat = new THREE.Quaternion();
  const lastCamPos = new THREE.Vector3();

  const pond = {
    mesh, mirror, uniforms, level, kind: 'pond', hide: [mesh],
    heightAt(x, z, t) {
      const w = Math.sin(x * 0.21 + z * 0.13 + t * 0.9) * 0.6 + Math.sin(-x * 0.17 + z * 0.27 + t * 1.13) * 0.4
              + Math.sin(x * 0.41 - z * 0.33 + t * 1.71) * 0.22;
      return level + w * 0.018 * uniforms.uWave.value;
    },
    addRipple(x, z, strength = 1, delay = 0) {
      pushRippleSlot(ripples, uniforms.uTime.value, x, z, strength, delay, 4.2, 1.05);
    },
    emitWake(x, z, vx = 0, vz = 0, strength = 1) {
      emitWakeRings(ripples, uniforms.uTime.value, x, z, vx, vz, strength, 4.2, 1.05);
    },
    emitPop(x, z, radius = 0.24) {
      emitPopRings(ripples, uniforms.uTime.value, x, z, radius, 4.2, 1.05);
    },
    update(dt, time, ctx) {
      uniforms.uTime.value = time;
      uniforms.uHasBed.value = uniforms.uBed.value ? 1 : 0;
      const polTarget = ctx && ctx.polarized != null
        ? (ctx.polarized ? 1 : 0)
        : (typeof window !== 'undefined' && window.__fida && window.__fida.game && window.__fida.game.polarized ? 1 : 0);
      uniforms.uPolarized.value += (polTarget - uniforms.uPolarized.value) * Math.min(1, Math.max(0, dt) * 6);
      if (ctx && (ctx.sky || ctx.conditions || ctx.rain != null)) {
        const weather = (ctx.sky && ctx.sky.weather) || ctx.conditions || {};
        const q = ctx.quality
          || (typeof window !== 'undefined' && window.__fida && window.__fida.engine && window.__fida.engine.quality)
          || null;
        const lowTier = !!(softwareWaterProfile() || (q && (q.fastPath || q.low || q.name === 'low' || q.water <= 0.45)));
        const rainRaw = ctx.rain != null ? ctx.rain : (ctx.conditions && ctx.conditions.rain != null ? ctx.conditions.rain : (weather.rain || 0));
        const rainTarget = clamp(rainRaw, 0, 1.6);
        uniforms.uRainLod.value = lowTier ? 0.0 : 1.0;
        uniforms.uRain.value += (rainTarget - uniforms.uRain.value) * Math.min(1, Math.max(0, dt) * 4);
        uniforms.uRainFx.value += ((rainTarget > 0.02 ? 1 : 0) - uniforms.uRainFx.value) * Math.min(1, Math.max(0, dt) * 5);
      } else {
        uniforms.uRain.value += (0 - uniforms.uRain.value) * Math.min(1, Math.max(0, dt) * 4);
        uniforms.uRainFx.value += (0 - uniforms.uRainFx.value) * Math.min(1, Math.max(0, dt) * 5);
      }
      if (ctx && ctx.sky) {
        uniforms.uSunDir.value.copy(ctx.sky.sunDir);
        uniforms.uSunColor.value.copy(ctx.sky.sun.color).multiplyScalar(ctx.sky.sun.intensity * 0.6);
        uniforms.uEnvI.value = ctx.sky.envIntensity;
        uniforms.uNight.value = ctx.sky.current.night;
      }
      if (ctx && ctx.scene) {
        uniforms.envMap.value = ctx.scene.environment;
        const f = ctx.scene.fog;
        if (f) { uniforms.fogColor.value.copy(f.color); uniforms.fogNear.value = f.near; uniforms.fogFar.value = f.far; }
      }
    },
    renderReflection(renderer, scene, camera, quality, w, h) {
      const on = quality.reflect > 0 && mirror.enabled;
      uniforms.uUseRefl.value = on ? 1 : 0;
      if (!on) {
        hasCachedRefl = false;
        return;
      }
      const tw = Math.max(64, Math.floor(w * quality.reflect));
      const th = Math.max(64, Math.floor(h * quality.reflect));
      const sizeChanged = tw !== lastReflW || th !== lastReflH;
      if (sizeChanged) {
        mirror.setSize(tw, th);
        lastReflW = tw;
        lastReflH = th;
        hasCachedRefl = false;
      }
      const camY = camera.matrixWorld ? camera.matrixWorld.elements[13] : camera.position.y;
      if (camY < level) {
        uniforms.uUseRefl.value = 0;
        hasCachedRefl = false;
        return;
      }
      const isMedium = quality.name === 'medium';
      const liveBake = !!(typeof window !== 'undefined' && window.__fida && window.__fida.game && window.__fida.game.liveBakeActive);
      if (isMedium && !liveBake && hasCachedRefl && !sizeChanged) {
        const qDot = Math.abs(camera.quaternion.dot(lastCamQuat));
        const rapidRot = (1 - qDot) > 0.00014;
        const rapidMove = camera.position.distanceToSquared(lastCamPos) > 0.022;
        reflTick = (reflTick + 1) & 1023;
        if ((reflTick & 1) === 1 && !rapidRot && !rapidMove) {
          uniforms.uUseRefl.value = lastReflOk ? 1 : 0;
          return;
        }
      } else {
        reflTick = 0;
      }
      const ok = mirror.render(renderer, scene, camera, pond.hide);
      lastReflOk = ok;
      hasCachedRefl = ok;
      if (ok) {
        lastCamQuat.copy(camera.quaternion);
        lastCamPos.copy(camera.position);
      }
      if (!ok) uniforms.uUseRefl.value = 0;
    }
  };
  return pond;
}

/* ---------- ocean ---------- */

const WAVES = [
  // direction (x,z), wavelength m, steepness
  [1.0, 0.25, 38, 0.16], [0.7, 0.7, 22, 0.14], [0.2, 1.0, 14, 0.12],
  [-0.5, 0.85, 9, 0.10], [0.9, -0.4, 6, 0.08], [-0.8, 0.3, 3.4, 0.06]
];

const OCEAN_VERT = /* glsl */`
uniform float uTime, uAmp;
uniform vec4 uW[6];
uniform sampler2D uBed; uniform vec4 uBedRect; uniform float uBedMax, uShore;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 p = wp.xyz;
  vec3 disp = vec3(0.0);
  vec3 tang = vec3(1.0, 0.0, 0.0), bin = vec3(0.0, 0.0, 1.0);
  float crest = 0.0;
  for (int i = 0; i < 6; i++) {
    vec2 d = normalize(uW[i].xy);
    float L = uW[i].z, S = uW[i].w * uAmp;
    float k = 6.28318 / L;
    float c = sqrt(9.8 / k);
    float f = k * (dot(d, p.xz) - c * uTime);
    float a = S / k;
    disp.x += d.x * a * cos(f);
    disp.y += a * sin(f);
    disp.z += d.y * a * cos(f);
    tang += vec3(-d.x * d.x * S * sin(f), d.x * S * cos(f), -d.x * d.y * S * sin(f));
    bin  += vec3(-d.x * d.y * S * sin(f), d.y * S * cos(f), -d.y * d.y * S * sin(f));
    crest += S * sin(f);
  }
  // fade the swell out far away so the horizon stays calm
  float fade = 1.0 - smoothstep(250.0, 900.0, length(p.xz - cameraPosition.xz));
  if (uShore > 0.5) {
    // waves shoal: they shrink as the water shallows and die at the waterline, feathered smoothly
    // to uBedMax across uBedRect borders so wave amplitude & normals never tear at the boundary
    vec2 buv = (p.xz - uBedRect.xy) / uBedRect.zw;
    float edgeFade = smoothstep(0.0, 0.14, buv.x) * smoothstep(1.0, 0.86, buv.x)
                   * smoothstep(0.0, 0.14, buv.y) * smoothstep(1.0, 0.86, buv.y);
    float dep = uBedMax;
    if (edgeFade > 0.0001) {
      float sampledDep = texture2D(uBed, clamp(buv, 0.001, 0.999)).r * uBedMax;
      dep = mix(uBedMax, sampledDep, edgeFade);
    }
    fade *= smoothstep(0.0, 4.0, dep) * smoothstep(0.0, 0.35, dep);
  }
  p += disp * fade;
  vWorld = p;
  vNormal = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(cross(bin, tang)), fade));
  vCrest = crest * fade;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const OCEAN_FRAG = /* glsl */`
uniform float uTime, uEnvI, uNight, uPolarized, uRain, uRainFx, uRainLod;
uniform sampler2D uBed; uniform vec4 uBedRect; uniform float uBedMax, uShore; uniform vec2 uShoreDir;
uniform sampler2D uNormal, uFoam, uCaustic;
uniform vec3 uDeep, uShallow, uSunDir, uSunColor, uUnderFog;
uniform vec4 uRip[${MAX_RIPPLES}];
uniform vec3 fogColor; uniform float fogNear, fogFar;
uniform sampler2D envMap;
uniform mat4 uHullInv; uniform float uHullOn; uniform sampler2D uHullTab; uniform vec4 uHullRect;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest;
${FOG_GLSL}
#include <cube_uv_reflection_fragment>

float rainHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 rainHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 rainConcentricOctave(vec2 p, float t, float cell, float speed, float density, float multiRing) {
  vec2 g = p / cell;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float rawT = t * speed + rainHash12(id * vec2(1.43, 2.83));
  float cyc = floor(rawT);
  float dropOn = step(1.0 - density, rainHash12(id * 3.17 + cyc * 11.53));
  if (dropOn < 0.5) return vec3(0.0);
  float phase = fract(rawT);
  vec2 c = (rainHash22(id + cyc * vec2(7.31, 3.89)) - 0.5) * 0.44;
  vec2 d = f - c;
  float dist = length(d) + 1e-4;
  float edge = 1.0 - smoothstep(0.215, 0.276, dist);
  if (edge <= 0.001) return vec3(0.0);
  float front = 0.014 + pow(phase, 0.78) * 0.230;
  float x = dist - front;
  float packet = exp(-x * x * 480.0);
  if (multiRing > 0.5) {
    packet += 0.52 * exp(-(x + 0.046) * (x + 0.046) * 640.0) * smoothstep(0.10, 0.25, phase);
  }
  float life = smoothstep(0.0, 0.045, phase) * exp(-phase * 2.20) * edge;
  float osc = sin(x * 128.0);
  vec2 slope = (d / dist) * (osc * packet * life);
  float crown = (1.0 - smoothstep(0.0, 0.085, phase)) * (1.0 - smoothstep(0.006, 0.030, dist)) * edge;
  float crestGlint = max(0.0, cos(x * 128.0)) * packet * life;
  return vec3(slope, crown * 0.80 + crestGlint * 0.40);
}

vec3 rainImpactField(vec2 p, float t, float rainAmt, float rainFx, float lod) {
  float dens = clamp(0.26 + rainAmt * 0.54, 0.0, 0.96);
  float amp = clamp(rainAmt, 0.0, 1.6) * rainFx;
  mat2 rotA = mat2(0.80, -0.60, 0.60, 0.80);
  vec3 r1 = rainConcentricOctave(p, t, 1.04, 1.48, dens, lod);
  vec3 r2 = rainConcentricOctave(rotA * p + vec2(4.1, -2.7), t, 1.62, 1.08, dens * 0.86, lod);
  vec3 acc = r1 * vec3(0.068, 0.068, 0.50) + r2 * vec3(0.052, 0.052, 0.40);
  if (lod > 0.5) {
    mat2 rotB = mat2(0.60, 0.80, -0.80, 0.60);
    vec3 r3 = rainConcentricOctave(rotB * p + vec2(-5.8, 3.9), t, 0.66, 1.88, dens * 0.90, 1.0);
    acc += r3 * vec3(0.054, 0.054, 0.44);
  }
  return acc * amp;
}

void main(){
  // a hull displaces the sea: no surface inside its skin (no water in the cockpit, none
  // showing through the deck), whatever the swell does round it
  if (uHullOn > 0.5) {
    vec3 hl = (uHullInv * vec4(vWorld, 1.0)).xyz;
    vec2 huv = vec2((hl.z - uHullRect.x) / uHullRect.y, (hl.y - uHullRect.z) / uHullRect.w);
    if (huv.x > 0.0 && huv.x < 1.0 && huv.y > 0.0) {
      float hw = texture2D(uHullTab, vec2(huv.x, min(huv.y, 0.999))).r * 2.0;
      if (abs(hl.x) < hw - 0.004) discard;
    }
  }
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 uv = vWorld.xz;
  float t = uTime;
  // wind chop in three octaves blowing the same way as the swell, capillaries close by
  vec3 n1 = texture2D(uNormal, uv * 0.045 + vec2(t * 0.018, t * 0.006)).xzy * 2.0 - 1.0;
  vec3 n2 = texture2D(uNormal, uv * 0.13 + vec2(t * 0.035, -t * 0.012)).xzy * 2.0 - 1.0;
  vec3 n3 = texture2D(uNormal, uv * 0.42 + vec2(t * 0.06, t * 0.03)).xzy * 2.0 - 1.0;
  vec3 n4 = texture2D(uNormal, uv * 1.3 - vec2(t * 0.09, t * 0.05)).xzy * 2.0 - 1.0;
  float dist = length(cameraPosition - vWorld);
  float detail = 1.0 - smoothstep(60.0, 500.0, dist);
  float near = 1.0 - smoothstep(4.0, 40.0, dist);
  vec3 N = normalize(vNormal + (n1 * vec3(1,0,1) * 0.42 + n2 * vec3(1,0,1) * 0.3) * detail + (n3 * vec3(1,0,1) * 0.22 + n4 * vec3(1,0,1) * 0.16) * near);
  float rainGlintO = 0.0;
  float rainDistFadeO = 1.0 - smoothstep(16.0, 38.0, dist);
  if (uRain > 0.02 && uRainFx > 0.002 && rainDistFadeO > 0.004) {
    vec3 rfO = rainImpactField(uv, t, uRain, uRainFx * rainDistFadeO, uRainLod);
    N = normalize(N + vec3(rfO.x, 0.0, rfO.y));
    rainGlintO = clamp(rfO.z, 0.0, 1.2);
  }
  vec2 ripS = vec2(0.0);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float age = uTime - r.z;
    if (age <= 0.0 || age > 3.2) continue;
    vec2 d = uv - r.xy;
    float maxR = age * 1.25 + 0.95;
    float d2 = dot(d, d);
    if (d2 > maxR * maxR) continue;
    float dd = sqrt(d2) + 1e-4;
    float x = dd - age * 1.2;
    float birth = smoothstep(0.0, 0.035, age) * smoothstep(0.0, 0.04, dd);
    float wave = cos(x * 14.0) + 0.42 * cos((x - 0.04) * 30.0) * exp(-age * 2.0);
    ripS += (d / dd) * (wave * exp(-x * x * 5.8) * exp(-age * 1.35) * birth * r.w * 0.25);
  }
  float ripMag = length(ripS);
  if (ripMag > 0.48) ripS *= 0.48 / ripMag;
  N.xz += ripS;
  N = normalize(N);
  if (cameraPosition.y < vWorld.y) {
    // seen from below: Snell's window (the sky through a 97° cone, rippling), and outside it
    // the surface mirrors the dark water; far off it fades into the blue
    vec3 Nd = -N;
    float win = smoothstep(0.62, 0.74, dot(-V, vec3(0.0, 1.0, 0.0)));
    vec3 skyc = textureCubeUV(envMap, refract(-V, Nd, 1.33), 0.06).rgb * uEnvI;
    vec3 col = mix(uUnderFog * 0.55, skyc * 0.85 + uUnderFog * 0.25, win);
    col += uSunColor * pow(max(dot(refract(-V, Nd, 1.33), uSunDir), 0.0), 60.0) * 2.0 * win;
    col = mix(col, uUnderFog, 1.0 - exp(-dist * 0.06));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  float NdV = max(dot(N, V), 0.0);
  // water's Fresnel (F0 = 0.02), capped for open-sea facet tilt; polarized lenses suppress sky glare
  float fres = min(0.02 + 0.98 * pow(1.0 - NdV, 5.0), 0.62);
  fres *= mix(1.0, 0.28, uPolarized);

  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 refl = textureCubeUV(envMap, R, 0.09).rgb * uEnvI * 0.78;
  float sunUp = clamp(uSunDir.y * 3.0, 0.0, 1.0);
  // light scattered through the thin backs of the waves: green-blue, toward the sun
  float back = pow(max(dot(V, -uSunDir), 0.0), 4.0);
  float thin = clamp(vCrest * 1.6, 0.0, 1.0);
  vec3 sss = vec3(0.05, 0.32, 0.3) * (back * 1.4 + 0.25) * thin * sunUp;
  vec3 deepBody = uDeep * (0.35 + 0.65 * sunUp + uNight * 0.15) * (0.7 + 0.3 * NdV)
                + sss + uShallow * max(vCrest, 0.0) * 0.12 * sunUp;

  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  // sun glitter: tight core + broad facet sparkles, damped when wearing polarized sunglasses
  float spec = pow(nh, 2200.0) * 14.0 * near + pow(nh, 400.0) * 3.5 + pow(nh, 40.0) * 0.12;
  spec *= mix(1.0, 0.45, uPolarized);

  // Snell's law underwater refracted optical path cosine (n = 1.333)
  float sin2Air = clamp(1.0 - V.y * V.y, 0.0, 1.0);
  float cosSub = sqrt(max(0.4375, 1.0 - sin2Air * 0.5625));

  // Continuous seabed sampling with uBedRect edge feathering into uBedMax & abyssal sea
  float edgeFade = 0.0;
  float depth = 48.0;
  float optDepth = 48.0;
  if (uShore > 0.5) {
    vec2 buv = (vWorld.xz - uBedRect.xy) / uBedRect.zw;
    edgeFade = smoothstep(0.0, 0.14, buv.x) * smoothstep(1.0, 0.86, buv.x)
             * smoothstep(0.0, 0.14, buv.y) * smoothstep(1.0, 0.86, buv.y);
    float sampledDepth = uBedMax;
    if (edgeFade > 0.0001) {
      vec2 buvC = clamp(buv, 0.001, 0.999);
      sampledDepth = texture2D(uBed, buvC).r * uBedMax;
      vec2 buvR = clamp((vWorld.xz + N.xz * clamp(sampledDepth * 0.14, 0.0, 0.26) - uBedRect.xy) / uBedRect.zw, 0.001, 0.999);
      sampledDepth = mix(sampledDepth, texture2D(uBed, buvR).r * uBedMax, 0.55);
    }
    depth = mix(uBedMax, sampledDepth, edgeFade);
    optDepth = depth + (1.0 - edgeFade) * 32.0;
  }

  // Continuous multi-spectral Beer-Lambert extinction (red fastest, green second, blue-cyan deepest)
  float polShallowO = uPolarized * exp(-optDepth * 0.30);
  float optPath = optDepth / cosSub;
  vec3 sigmaRGB = vec3(1.28, 0.46, 0.30) * mix(1.0, 0.72, polShallowO);
  vec3 beer = exp(-optPath * sigmaRGB);
  float transSea = dot(beer, vec3(0.20, 0.48, 0.32));

  // Seamless optical progression: clear reef (0~0.8 m) -> turquoise/emerald shelf (0.8~4 m) -> abyssal cobalt (6~40 m+)
  vec3 shallowLit = uShallow * (0.28 + 0.82 * sunUp + uNight * 0.12);
  vec3 turquoiseShelf = mix(shallowLit, deepBody * 1.45 + vec3(0.0, 0.055, 0.065) * (0.3 + 0.7 * sunUp), 0.42);
  float midTurq = clamp((beer.g * 0.52 + beer.b * 0.48) - beer.r * 0.88, 0.0, 1.0);
  vec3 body = mix(deepBody, shallowLit, beer);
  body = mix(body, turquoiseShelf, midTurq * 0.85);

  vec3 seaCaustic = vec3(0.0);
  float sunSeaCausticK = smoothstep(0.015, 0.34, uSunDir.y) * (1.0 - uNight * 0.92) * clamp(1.0 - uRain * 0.65, 0.16, 1.0);
  if (uShore > 0.5 && edgeFade > 0.01 && depth > 0.012 && depth < 1.80 && dist < 28.0 && sunSeaCausticK > 0.004) {
    vec2 sunSlantO = uSunDir.xz / max(uSunDir.y + 0.32, 0.35);
    vec2 bedHitO = uv - sunSlantO * (depth * 0.40) + N.xz * (depth * 0.48 + 0.03);
    float co1 = texture2D(uCaustic, bedHitO * 0.58 + vec2(t * 0.036, t * 0.025)).r;
    float co2 = texture2D(uCaustic, bedHitO * 0.44 - vec2(t * 0.029, -t * 0.021)).r;
    float cWebO = smoothstep(0.16, 0.85, min(co1, co2)) * 0.70 + pow(max(co1 * co2, 0.0), 1.6) * 1.12;
    float cDepO = smoothstep(0.012, 0.08, depth) * (1.0 - smoothstep(0.38, 1.80, depth)) * edgeFade;
    float cDistO = 1.0 - smoothstep(14.0, 28.0, dist);
    vec3 cTintO = mix(vec3(0.68, 0.96, 0.94), uSunColor + vec3(0.16, 0.14, 0.05), 0.58);
    seaCaustic = cTintO * (cWebO * cDepO * cDistO * sunSeaCausticK * 0.42);
    body += seaCaustic;
  }

  float shallowFres = clamp(fres * mix(1.0, 0.75, transSea * 0.5), 0.005, 0.62);
  vec3 col = mix(body, refl, shallowFres) + uSunColor * spec * sunUp;
  if (rainGlintO > 0.001) {
    vec3 seaRainRim = mix(refl * 0.85 + vec3(0.14, 0.19, 0.24), vec3(0.70, 0.78, 0.86) * (0.26 + 0.74 * sunUp + uNight * 0.22), 0.45);
    col += seaRainRim * rainGlintO * (0.16 + 0.30 * fres) * mix(1.0, 0.68, uPolarized);
  }
  col += seaCaustic * (1.0 - shallowFres) * (1.0 - smoothstep(0.08, 0.52, depth)) * 0.55;

  float goldenSeaK = smoothstep(-0.015, 0.05, uSunDir.y) * (1.0 - smoothstep(0.16, 0.42, uSunDir.y)) * (1.0 - uNight) * clamp(1.0 - uRain * 0.7, 0.15, 1.0);
  if (goldenSeaK > 0.001) {
    vec2 viewSeaXZ = normalize(-V.xz + vec2(1e-5));
    vec2 sunSeaXZ = normalize(uSunDir.xz + vec2(1e-5));
    float seaCorridor = pow(max(dot(viewSeaXZ, sunSeaXZ), 0.0), mix(12.0, 5.0, clamp(length(N.xz) * 3.0, 0.0, 1.0)));
    float seaGrain = clamp((n3.x * 0.5 + 0.5) * (n4.z * 0.5 + 0.5) + length(N.xz) * 0.35, 0.0, 1.0);
    float seaGoldSpark = pow(nh, 56.0) * 1.5 + seaCorridor * (pow(smoothstep(0.28, 0.78, seaGrain), 3.0) * 1.4 + pow(nh, 20.0) * 0.3);
    seaGoldSpark *= mix(1.0, 0.50, uPolarized) * (1.0 - smoothstep(80.0, 320.0, dist) * 0.55);
    col += mix(uSunColor, vec3(1.45, 0.86, 0.36), 0.56) * seaGoldSpark * goldenSeaK * 0.62;
    spec += seaGoldSpark * goldenSeaK * 0.35;
  }

  // foam on steep open crests, torn into streaks downwind
  float streak = texture2D(uFoam, vec2(uv.x * 0.05 + uv.y * 0.02, uv.y * 0.18) + vec2(t * 0.012, t * 0.004)).r;
  float foam = smoothstep(0.62, 0.92, vCrest + (streak - 0.5) * 0.25) * smoothstep(0.35, 0.8, texture2D(uFoam, uv * 0.08 + vec2(t * 0.01)).r);
  float seaAlpha = 1.0;

  if (uShore > 0.5) {
    if (edgeFade > 0.0001) {
      // Wet swash darkening band (< 0.35 m) along tidal rock & sand
      float wetShore = (1.0 - smoothstep(0.0, 0.35, depth)) * edgeFade;
      float wetLip = (1.0 - smoothstep(0.0, 0.09, depth)) * edgeFade;
      vec3 wetSeaCol = mix(uDeep * 0.45, uShallow * 0.32, 0.34) * (0.42 + 0.58 * sunUp + uNight * 0.22);
      col = mix(col, wetSeaCol, wetShore * 0.18 + wetLip * 0.22);

      // Surf rollers & fine fizzing < 0.35 m shoreline foam lace
      float along = dot(vWorld.xz, uShoreDir);
      float wave = sin(along * 0.42 - t * 1.25) * 0.5 + 0.5;
      float breakZone = exp(-depth * 0.85) * edgeFade;
      float lace = texture2D(uFoam, uv * 0.22 + vec2(t * 0.02, -t * 0.015)).r;
      float lace2 = texture2D(uFoam, uv * 0.07 - vec2(t * 0.01, t * 0.02)).r;
      float laceFine = texture2D(uFoam, uv * 0.92 + vec2(-t * 0.032, t * 0.024)).r;
      float blot = smoothstep(0.45, 0.76, lace * 0.55 + lace2 * 0.55);
      float fineFizz = smoothstep(0.48, 0.84, lace * 0.42 + laceFine * 0.68);
      float surf = breakZone * smoothstep(0.54, 0.94, wave) * (0.32 + 0.68 * blot);
      float swashWave = 0.55 + 0.45 * sin(along * 1.15 - t * 2.1 + lace * 2.2);
      surf += wetShore * smoothstep(0.006, 0.065, depth) * fineFizz * swashWave * 0.72;
      foam = max(foam, clamp(surf, 0.0, 1.0));
    }
    float clearSea = clamp(transSea * edgeFade * mix(0.91, 0.96, polShallowO), 0.0, 0.95);
    seaAlpha = mix(clamp(1.0 - clearSea, 0.06, 1.0), 1.0, shallowFres);
    seaAlpha *= mix(1.0, smoothstep(0.0, 0.07, depth), edgeFade);
  } else {
    // Open pelagic sea (40~160 m+): only the top 1.5~4 m surface layer right beside the hull has
    // exponential subsurface transmittance (for hooked fish, gaff/net, chum & PE braid), decaying
    // smoothly with optical slant & distance inside the bathypelagic floor cone with zero ring seam!
    float pelPath = (1.35 + dist * 0.36) / cosSub;
    float pelSigma = 0.28 * mix(1.0, 0.74, uPolarized);
    float pelTrans = exp(-pelPath * pelSigma);
    vec2 abyssHit = vWorld.xz + (vWorld.xz - cameraPosition.xz) * (18.0 / max(cameraPosition.y - vWorld.y, 0.35));
    float abyssSafe = 1.0 - smoothstep(48.0, 78.0, length(abyssHit));
    float surfWin = pelTrans * abyssSafe * mix(0.74, 0.88, uPolarized);
    seaAlpha = mix(clamp(1.0 - surfWin, 0.38, 1.0), 1.0, shallowFres);
  }

  col = mix(col, vec3(0.9, 0.93, 0.95) * (0.3 + 0.7 * sunUp + uNight * 0.1), foam * 0.85);
  seaAlpha = max(seaAlpha, clamp(foam * 0.92 + spec * max(sunUp, goldenSeaK * 0.85) * 0.25 + dot(seaCaustic, vec3(0.333)) * 0.4, 0.0, 1.0));
  // the sea keeps its colour into the distance and only washes toward the sky at the horizon
  float fogAmt = heightFogAmount(cameraPosition, vWorld, fogNear, fogFar);
  vec3 seaHaze = mix(uDeep * 1.5 + uShallow * 0.18, fogColor, 0.5);
  float fogF = (1.0 - exp(-fogAmt * 1.25)) * 0.62;
  col = mix(col, seaHaze, fogF);
  seaAlpha = mix(seaAlpha, 1.0, min(1.0, fogAmt * 1.5));
  gl_FragColor = vec4(col, seaAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let SHARED_RADIAL_GEO = null;
function radialGrid(rings = 190, sectors = 160, inner = 0.35, outer = 2500) {
  if (SHARED_RADIAL_GEO && rings === 190 && sectors === 160 && inner === 0.35 && outer === 2500) return SHARED_RADIAL_GEO;
  const pos = [], idx = [];
  pos.push(0, 0, 0);
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    const rad = inner + (outer - inner) * Math.pow(t, 2.6);
    for (let s = 0; s < sectors; s++) {
      const a = (s / sectors) * Math.PI * 2;
      pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    }
  }
  for (let s = 0; s < sectors; s++) idx.push(0, 1 + ((s + 1) % sectors), 1 + s);
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < sectors; s++) {
      const a = 1 + r * sectors + s, b = 1 + r * sectors + ((s + 1) % sectors);
      const c = a + sectors, d = b + sectors;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (rings === 190 && sectors === 160 && inner === 0.35 && outer === 2500) {
    g.userData.shared = true;
    SHARED_RADIAL_GEO = g;
  }
  return g;
}

/* The sea. heightAt() is the same function the vertex shader draws: the same Gerstner sum,
   the same shoaling over the baked bed (when shoalJS is set: the bed is sampled bilinearly from
   the very texels the GPU reads), inverted for the sideways drift of each point. Anything that
   floats, enters or rides the water samples this, so it meets the surface the player sees.
   setHull(group, footprint): a boat's skin cuts its own hole in the sea, so the swell never
   shows inside the cockpit or through the deck, at any phase or roll. */
export function createOcean(opts = {}) {
  const { deep = 0x07243a, shallow = 0x2a8a8a, amp = 1.0, bed = null, shoreDir = [0, 1], shoalJS = false } = opts;
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
  const uniforms = {
    uTime: { value: 0 }, uAmp: { value: amp }, uEnvI: { value: 1 }, uNight: { value: 0 }, uPolarized: { value: 0 }, uRain: { value: 0 }, uRainFx: { value: 0 }, uRainLod: { value: 1 },
    uW: { value: WAVES.map((w) => new THREE.Vector4(...w)) },
    uNormal: { value: tex('water_normal_slimshi.jpg', { srgb: false }) },
    uFoam: { value: tex('foam_slimshi.jpg', { srgb: false }) },
    uCaustic: SHARED.uCaustic,
    uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
    uUnderFog: { value: new THREE.Color(0x0b3a52) },
    uRip: { value: ripples },
    uBed: { value: bed ? bed.texture : null }, uBedRect: { value: bed ? bed.rect : new THREE.Vector4(-1, -1, 2, 2) },
    uBedMax: { value: bed ? bed.max : 6 }, uShore: { value: bed ? 1 : 0 }, uShoreDir: { value: new THREE.Vector2(...shoreDir).normalize() },
    envMap: { value: null },
    uHullInv: { value: new THREE.Matrix4() }, uHullOn: { value: 0 }, uHullTab: { value: null }, uHullRect: { value: new THREE.Vector4(0, 1, 0, 1) },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 0.01 }, fogFar: { value: 0.05 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG,
    defines: { ...CUBEUV_DEFINES }, transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide
  });
  const geo = softwareWaterProfile() ? radialGrid(120, 96) : radialGrid();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 6.5;
  mesh.frustumCulled = false;
  mesh.userData.noReflect = true;
  mesh.userData.water = true;

  const tmp = { x: 0, y: 0, z: 0 };
  // the bed's depth as the shader's linear filter reads it (texel centres at (i + 0.5) / res),
  // feathered across uBedRect boundaries with the same edgeFade curve as OCEAN_VERT
  const bedData = bed && bed.texture.image ? bed.texture.image : null;
  function bedDepth(x, z) {
    const r = bed.rect, W = bedData.width, H = bedData.height, d = bedData.data;
    const u = (x - r.x) / r.z, v = (z - r.y) / r.w;
    const edgeFade = smoothstep(0, 0.14, u) * smoothstep(1, 0.86, u)
                   * smoothstep(0, 0.14, v) * smoothstep(1, 0.86, v);
    if (edgeFade <= 0.0001) return bed.max;
    const uc = clamp(u, 0.001, 0.999), vc = clamp(v, 0.001, 0.999);
    const fx = clamp(uc * W - 0.5, 0, W - 1), fy = clamp(vc * H - 0.5, 0, H - 1);
    const i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(W - 1, i0 + 1), j1 = Math.min(H - 1, j0 + 1);
    const tx = fx - i0, ty = fy - j0;
    const at = (i, j) => d[(j * W + i) * 4] / 255;
    const top = at(i0, j0) * (1 - tx) + at(i1, j0) * tx, bot = at(i0, j1) * (1 - tx) + at(i1, j1) * tx;
    const sampled = (top * (1 - ty) + bot * ty) * bed.max;
    return bed.max + (sampled - bed.max) * edgeFade;
  }
  function gerstner(x, z, t) {
    let dx = 0, dy = 0, dz = 0;
    for (const w of WAVES) {
      const len = Math.hypot(w[0], w[1]);
      const d0 = w[0] / len, d1 = w[1] / len;
      const S = w[3] * uniforms.uAmp.value, L = w[2];
      const k = (Math.PI * 2) / L, c = Math.sqrt(9.8 / k);
      const f = k * (d0 * x + d1 * z - c * t);
      const a = S / k;
      dx += d0 * a * Math.cos(f); dy += a * Math.sin(f); dz += d1 * a * Math.cos(f);
    }
    // waves shrink over the shoals exactly as the vertex shader shrinks them (at the source point)
    if (shoalJS && bedData) {
      const dep = bedDepth(x, z);
      if (dep != null) { const k = smoothstep(0, 4, dep) * smoothstep(0, 0.35, dep); dx *= k; dy *= k; dz *= k; }
    }
    tmp.x = dx; tmp.y = dy; tmp.z = dz;
    return tmp;
  }
  // the hull cut-out follows the hull's matrix as it is drawn (after this frame's ride), so the
  // hole and the skin never part by a frame's heave
  let hullObj = null;
  mesh.onBeforeRender = () => {
    if (!hullObj) return;
    uniforms.uHullInv.value.copy(hullObj.matrixWorld).invert();
  };
  const baseAmp = amp;
  const ocean = {
    mesh, uniforms, level: 0, kind: 'ocean', hide: [mesh],
    /* Height of the displaced surface at (x, z). Gerstner moves points sideways, so
       iterate twice to find the source point that lands at x, z. */
    heightAt(x, z, t) {
      // four fixed-point steps: the sideways drift is under a metre, the error after four is
      // well under a millimetre even in a storm
      let sx = x, sz = z;
      for (let i = 0; i < 4; i++) { const d = gerstner(sx, sz, t); sx = x - d.x; sz = z - d.z; }
      return gerstner(sx, sz, t).y;
    },
    /* the surface's slope at (x, z): finite differences of heightAt (for things that lie on it) */
    slopeAt(x, z, t, out = { x: 0, z: 0 }) {
      const e = 0.12, h0 = ocean.heightAt(x, z, t);
      out.x = (ocean.heightAt(x + e, z, t) - h0) / e; out.z = (ocean.heightAt(x, z + e, t) - h0) / e;
      return out;
    },
    /* a boat's skin cuts the sea: group — the hull's object (its matrixWorld is the hull frame);
       footprint — { texture, rect: Vector4(z0, length, y0, height) } of half-widths / 2 m */
    setHull(group, footprint) {
      hullObj = group || null;
      uniforms.uHullOn.value = group && footprint ? 1 : 0;
      if (footprint) { uniforms.uHullTab.value = footprint.texture; uniforms.uHullRect.value.copy(footprint.rect); }
      if (group) uniforms.uHullInv.value.copy(group.matrixWorld).invert();
    },
    addRipple(x, z, strength = 1, delay = 0) {
      pushRippleSlot(ripples, uniforms.uTime.value, x, z, strength, delay, 3.2, 1.35);
    },
    emitWake(x, z, vx = 0, vz = 0, strength = 1) {
      emitWakeRings(ripples, uniforms.uTime.value, x, z, vx, vz, strength, 3.2, 1.35);
    },
    emitPop(x, z, radius = 0.24) {
      emitPopRings(ripples, uniforms.uTime.value, x, z, radius, 3.2, 1.35);
    },
    update(dt, time, ctx) {
      uniforms.uTime.value = time;
      const polTarget = ctx && ctx.polarized != null
        ? (ctx.polarized ? 1 : 0)
        : (typeof window !== 'undefined' && window.__fida && window.__fida.game && window.__fida.game.polarized ? 1 : 0);
      uniforms.uPolarized.value += (polTarget - uniforms.uPolarized.value) * Math.min(1, Math.max(0, dt) * 6);
      if (ctx && (ctx.sky || ctx.conditions || ctx.rain != null)) {
        const weather = (ctx.sky && ctx.sky.weather) || ctx.conditions || {};
        const q = ctx.quality
          || (typeof window !== 'undefined' && window.__fida && window.__fida.engine && window.__fida.engine.quality)
          || null;
        const lowTier = !!(softwareWaterProfile() || (q && (q.fastPath || q.low || q.name === 'low' || q.water <= 0.45)));
        const rainRaw = ctx.rain != null ? ctx.rain : (ctx.conditions && ctx.conditions.rain != null ? ctx.conditions.rain : (weather.rain || 0));
        const rainTarget = clamp(rainRaw, 0, 1.6);
        uniforms.uRainLod.value = lowTier ? 0.0 : 1.0;
        uniforms.uRain.value += (rainTarget - uniforms.uRain.value) * Math.min(1, Math.max(0, dt) * 4);
        uniforms.uRainFx.value += ((rainTarget > 0.02 ? 1 : 0) - uniforms.uRainFx.value) * Math.min(1, Math.max(0, dt) * 5);
      } else {
        uniforms.uRain.value += (0 - uniforms.uRain.value) * Math.min(1, Math.max(0, dt) * 4);
        uniforms.uRainFx.value += (0 - uniforms.uRainFx.value) * Math.min(1, Math.max(0, dt) * 5);
      }
      if (ctx && ctx.camera) mesh.position.set(Math.round(ctx.camera.position.x / 4) * 4, 0, Math.round(ctx.camera.position.z / 4) * 4);
      if (ctx && ctx.sky) {
        uniforms.uSunDir.value.copy(ctx.sky.sunDir);
        uniforms.uSunColor.value.copy(ctx.sky.sun.color).multiplyScalar(ctx.sky.sun.intensity * 0.6);
        uniforms.uEnvI.value = ctx.sky.envIntensity;
        uniforms.uNight.value = ctx.sky.current.night;
        // the swell builds with the weather, slowly, and the sea breeze breathes through the
        // day: night and early morning are glassy, the afternoon chops up — so the boat does
        // not rock the same amount all session
        const hour = ctx.sky.clock ? ctx.sky.clock.hour : 12;
        const breeze = 0.45 + 0.55 * clamp(Math.sin(((hour - 6) / 14) * Math.PI), 0, 1);
        const want = baseAmp * breeze * clamp(ctx.sky.weather.wave || 1, 0.6, 1.8);
        uniforms.uAmp.value += (want - uniforms.uAmp.value) * Math.min(1, dt * 0.15);
      }
      if (ctx && ctx.scene) {
        uniforms.envMap.value = ctx.scene.environment;
        const f = ctx.scene.fog;
        if (f) { uniforms.fogColor.value.copy(f.color); uniforms.fogNear.value = f.near; uniforms.fogFar.value = f.far; }
      }
    },
    renderReflection() { /* the ocean reflects the sky probe only */ }
  };
  return ocean;
}

/* Bake a bed depth map for the pond shader from a height function. */
export function bakeBed(heightFn, rect, res = 256, level = 0, maxDepth = 6) {
  const data = new Uint8Array(res * res * 4);
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const x = rect.x + (i + 0.5) / res * rect.w;
      const z = rect.z + (j + 0.5) / res * rect.h;
      const d = clamp((level - heightFn(x, z)) / maxDepth, 0, 1);
      const k = (j * res + i) * 4;
      data[k] = Math.round(d * 255); data[k + 1] = 0; data[k + 2] = 0; data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return { texture: t, rect: new THREE.Vector4(rect.x, rect.z, rect.w, rect.h), max: maxDepth };
}
