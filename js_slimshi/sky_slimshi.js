/* Sky, clouds, stars, sun and moon, and the image-based light that follows them.
   Time of day is a preset blended over a couple of seconds, never a hard cut. */

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { clamp, lerp, damp, tex, bus } from './core_slimshi.js';
import { backdropTexForSpot, customTexRecord } from './customtex_slimshi.js';

/* Shared live atmospheric uniforms driven every frame by createSky(), consumed by
   createVistaHorizon() so distant mountain/cliff/alpine panoramas automatically inherit
   dawn golden mist, midday Rayleigh blue, sunset amber glow, night moonlight and storm haze. */
export const VISTA_LIGHT = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
  uSunCol: { value: new THREE.Color(1, 0.95, 0.88) },
  uSkyTint: { value: new THREE.Color(0x9ec0de) },
  uHorizonCol: { value: new THREE.Color(0xc4d4dd) },
  uDayLum: { value: 1.0 },
  uWarmth: { value: 0.2 },
  uNight: { value: 0.0 },
  uGrey: { value: 0.0 },
  uFogDensity: { value: 0.0016 }
};

let SHARED_VISTA_GEO = null;
let FALLBACK_VISTA_TEX = null;

function getVistaCylinderGeo() {
  if (SHARED_VISTA_GEO) return SHARED_VISTA_GEO;
  // Open-ended unit cylinder (radius 1, height 1, y in [0..1]); continuous 0..1 UVs avoid atan2 mip seams
  const g = new THREE.CylinderGeometry(1, 1, 1, 128, 12, true);
  g.translate(0, 0.5, 0);
  g.userData.shared = true;
  SHARED_VISTA_GEO = g;
  return g;
}

function getFallbackVistaTex() {
  if (FALLBACK_VISTA_TEX) return FALLBACK_VISTA_TEX;
  const data = new Uint8Array([165, 182, 196, 255]);
  const t = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  t.userData.shared = true;
  FALLBACK_VISTA_TEX = t;
  return t;
}

const VISTA_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorldDir;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(wp.xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const VISTA_FRAG = /* glsl */`
uniform sampler2D uMap;
uniform float uHasTex;
uniform float uMistOnly;
uniform float uRepeatX;
uniform float uAzimShift;
uniform float uOpacity;
uniform float uHazeMix;
uniform float uBotFeather;
uniform float uTopFeather;
uniform float uContrast;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyTint;
uniform vec3 uHorizonCol;
uniform float uDayLum;
uniform float uWarmth;
uniform float uNight;
uniform float uGrey;
uniform float uFogDensity;
varying vec2 vUv;
varying vec3 vWorldDir;

float vhHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float vhNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vhHash(i), vhHash(i + vec2(1.0, 0.0)), f.x),
             mix(vhHash(i + vec2(0.0, 1.0)), vhHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float vhFbm(vec2 p) {
  return vhNoise(p) * 0.55 + vhNoise(p * 2.13 + 5.7) * 0.30 + vhNoise(p * 4.41 + 11.3) * 0.15;
}
// Horizontally periodic value noise (modulo exact integer period per), enabling completely
// seamless 360-degree lateral silk-ribbon mountain/sea mist advection across vUv.x = 0..1
float vhNoiseWrap(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
  return mix(mix(vhHash(vec2(x0, i.y)), vhHash(vec2(x1, i.y)), f.x),
             mix(vhHash(vec2(x0, i.y + 1.0)), vhHash(vec2(x1, i.y + 1.0)), f.x), f.y);
}

void main() {
  float v = clamp(vUv.y, 0.008, 0.992);
  // Seamless horizontal wrap (integer uRepeatX guarantees zero seam across CylinderGeometry u=0..1)
  vec2 suv = vec2(vUv.x * uRepeatX + uAzimShift, v);

  // Organic ridge & mist undulation so top and bottom edges never read as flat geometric rings
  float ang = (vUv.x + uAzimShift) * 6.2831853;
  vec2 ringP = vec2(cos(ang), sin(ang));
  float mistDrift = vhFbm(ringP * 3.2 + vec2(uTime * 0.004, -uTime * 0.003));
  float crestWave = (vhFbm(ringP * 5.5 + 3.1) - 0.5) * 0.09;

  // Bottom feather: melts seamlessly into horizon fog & valley mist banks
  float botStart = 0.015 + mistDrift * 0.045;
  float botEnd = uBotFeather + mistDrift * 0.08;
  float botAlpha = smoothstep(botStart, botEnd, v);

  // Top feather: dissolves smoothly into the live Three.js Sky dome & cloud deck
  float topStart = uTopFeather + crestWave;
  float topAlpha = 1.0 - smoothstep(topStart, min(0.97, topStart + 0.28), v);

  vec3 col;
  float alpha;

  if (uMistOnly > 0.5) {
    // Subtle waterline atmospheric mist veil only — zero texture sampling, zero ghost building silhouettes
    float lowWaist = smoothstep(0.012, 0.14, v) * (1.0 - smoothstep(0.22, uTopFeather, v));
    float driftM1 = (vUv.x + uAzimShift) * 7.0 + uTime * 0.0075;
    float mSilk1 = vhNoiseWrap(vec2(driftM1, v * 16.0 + (mistDrift - 0.5) * 1.1), 7.0);
    float driftM2 = (vUv.x + uAzimShift * 1.6) * 15.0 - uTime * 0.011 + mSilk1 * 0.55;
    float mSilk2 = vhNoiseWrap(vec2(driftM2, v * 30.0 - mSilk1 * 0.8), 15.0);
    float veil = 0.45 + 0.55 * smoothstep(0.32, 0.82, mSilk1 * 0.6 + mSilk2 * 0.4);
    vec3 dirM = normalize(vWorldDir);
    float sunMuM = max(dot(dirM, normalize(uSunDir)), 0.0);
    float mieM = pow(sunMuM, 5.0) * 0.38 + pow(sunMuM, 16.0) * 0.45;
    col = uHorizonCol * (1.03 - uNight * 0.14)
      + uSunCol * (0.10 + 0.38 * mieM) * (0.20 + 0.75 * uWarmth) * (1.0 - uNight * 0.85) * (1.0 - uGrey * 0.55)
      + vec3(0.028, 0.046, 0.082) * uNight;
    alpha = clamp(lowWaist * veil * uOpacity, 0.0, 1.0);
  } else {
    vec3 raw = vec3(0.45, 0.52, 0.58);
    if (uHasTex > 0.5) {
      raw = texture2D(uMap, suv).rgb;
    } else {
      // Graceful procedural shanshui silhouette while high-res panorama streams in
      float ridgeH = 0.36 + vhFbm(vec2(suv.x * 2.2, 1.7)) * 0.28;
      float inMtn = 1.0 - smoothstep(ridgeH - 0.04, ridgeH + 0.06, v);
      raw = mix(vec3(0.68, 0.76, 0.84), vec3(0.24, 0.32, 0.36), inMtn);
    }

    // Extract luminance & micro-relief contrast while neutralizing baked photo colour temperature
    // when the live sky is at midday, overcast, or night; retain warm golden chroma at dawn/sunset!
    float lum = dot(raw, vec3(0.299, 0.587, 0.114));
    float shapedLum = clamp(0.5 + (lum - 0.5) * uContrast, 0.03, 1.35);
    vec3 neutralTone = vec3(shapedLum) * mix(vec3(0.76, 0.85, 0.96), vec3(0.95, 0.97, 1.0), smoothstep(0.2, 0.75, v));
    float keepWarmChroma = clamp(0.24 + uWarmth * 0.68, 0.0, 0.90) * (1.0 - uNight * 0.88) * (1.0 - uGrey * 0.75);
    vec3 baseDetail = mix(neutralTone, raw, keepWarmChroma);

    // Directional solar scattering: peaks & mist facing the sun catch warm rim/forward glow;
    // opposite azimuth cools into deep Rayleigh blue-slate shadow
    vec3 dir = normalize(vWorldDir);
    vec2 sunXZ = length(uSunDir.xz) > 1e-3 ? normalize(uSunDir.xz) : vec2(0.0, -1.0);
    vec2 viewXZ = length(dir.xz) > 1e-3 ? normalize(dir.xz) : vec2(0.0, -1.0);
    float azimAlign = dot(viewXZ, sunXZ) * 0.5 + 0.5;
    float sunMu = max(dot(dir, normalize(uSunDir)), 0.0);
    float mieGlow = pow(sunMu, 5.0) * 0.42 + pow(sunMu, 18.0) * 0.55;

    // Relight by live time-of-day luminance, sky hemisphere tint, and low-sun golden/rose warmth
    vec3 envLight = mix(uSkyTint, uHorizonCol, 0.45) * uDayLum;
    vec3 lit = baseDetail * (envLight * 1.45 + uSunCol * (0.18 + 0.34 * pow(azimAlign, 2.0)) * (1.0 - uNight * 0.82));
    lit += uSunCol * mieGlow * (0.22 + 0.48 * uWarmth) * (0.35 + 0.65 * shapedLum) * (1.0 - uGrey * 0.65);

    // Night moonlight: cool silver-indigo mountain silhouettes with faint snow/ridge sheen
    if (uNight > 0.01) {
      vec3 moonCol = vec3(0.055, 0.082, 0.145) * (0.35 + 1.15 * shapedLum) + uHorizonCol * 0.45;
      lit = mix(lit, moonCol, uNight * 0.86);
    }

    // Height-dependent atmospheric perspective:
    // - Lower third melts into exact horizon fog colour (zero seam with water/ground haze)
    // - Middle band carries aerial-perspective haze (thickening naturally in mist/rain weather)
    // - Upper third blends toward sky dome colour before alpha reaches zero
    float weatherHaze = clamp(uHazeMix + uGrey * 0.28 + clamp((uFogDensity - 0.002) * 38.0, 0.0, 0.42), 0.12, 0.92);
    float lowMist = 1.0 - smoothstep(0.04, uBotFeather + 0.18, v);
    float highSky = smoothstep(topStart - 0.14, min(0.96, topStart + 0.24), v);
    vec3 skyMatch = mix(uHorizonCol, uSkyTint * uDayLum + uSunCol * mieGlow * 0.35, smoothstep(0.15, 0.85, v));

    col = mix(lit, uHorizonCol, clamp(weatherHaze * 0.72 + lowMist * 0.88, 0.0, 1.0));

    // Delicate slow-drifting horizontal silk-ribbon mountain/sea mist along the mid-lower waist:
    // two sheared periodic octaves pool in dark ravines while sunlit rocky crests pierce through
    float layerParallax = 0.72 + uHazeMix * 0.78;
    float waistBand = smoothstep(0.045, 0.23, v) * (1.0 - smoothstep(0.35, 0.68, v));
    float driftX1 = (vUv.x + uAzimShift) * 8.0 + uTime * 0.0085 * layerParallax;
    float silk1 = vhNoiseWrap(vec2(driftX1, v * 20.0 + (mistDrift - 0.5) * 1.35), 8.0);
    float driftX2 = (vUv.x + uAzimShift * 1.7) * 18.0 + uTime * 0.0145 * layerParallax + silk1 * 0.65;
    float silk2 = vhNoiseWrap(vec2(driftX2, v * 38.0 - silk1 * 0.9), 18.0);
    float ribbon = smoothstep(0.43, 0.79, silk1 * 0.58 + silk2 * 0.42) + smoothstep(0.58, 0.88, silk2) * 0.38;
    float valleyPool = 0.40 + 0.60 * (1.0 - smoothstep(0.26, 0.78, shapedLum));
    float mistMood = clamp(0.26 + uWarmth * 0.44 + clamp((uFogDensity - 0.0014) * 85.0, 0.0, 0.48) + uGrey * 0.18, 0.20, 0.88);
    float silkVeil = clamp(ribbon * waistBand * valleyPool * mistMood * 0.62, 0.0, 0.68);
    vec3 mistCol = uHorizonCol * (1.05 - uNight * 0.16)
      + uSunCol * (0.12 + 0.44 * mieGlow) * (0.22 + 0.78 * uWarmth) * (1.0 - uNight * 0.85) * (1.0 - uGrey * 0.55)
      + vec3(0.032, 0.052, 0.092) * uNight;
    col = mix(col, mistCol, silkVeil);

    col = mix(col, skyMatch, highSky * 0.82);

    // Bright sky pixels in the top band (v > 0.52 && lum > 0.62) feather cleanly into the live 3D Sky dome,
    // while solid building/mountain silhouettes (lum < 0.65 in mid-band botEnd < v < topStart) reach full uOpacity!
    float skyPixelSoft = 1.0 - smoothstep(0.52, 0.86, v) * smoothstep(0.62, 0.92, lum) * 0.54;
    float solidMid = step(botEnd, v) * (1.0 - smoothstep(topStart - 0.02, topStart + 0.04, v)) * (1.0 - smoothstep(0.60, 0.68, lum));
    float baseAlpha = botAlpha * topAlpha * skyPixelSoft * uOpacity + silkVeil * botAlpha * topAlpha * 0.18;
    alpha = clamp(mix(baseAlpha, max(baseAlpha, uOpacity), solidMid), 0.0, 1.0);
    // In dense storm fog, obscure distant silhouettes into opaque horizon fog rather than turning buildings translucent
    float stormSoft = clamp((uFogDensity - 0.006) * 28.0, 0.0, 0.55);
    col = mix(col, uHorizonCol, stormSoft * 0.78);
    alpha *= 1.0 - stormSoft * (1.0 - solidMid * 0.85);
  }

  if (alpha < 0.003) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* Multi-layer Atmospheric Vista Horizon Cylinder placed at ~920..1400 m behind 3D mountains.
   Never casts shadows, never participates in collisions or GTAO (`userData.ridge = true`,
   `userData.noAO = true`, `userData.noMerge = true`), and blends seamlessly between horizon
   fog below and the live Sky dome above across all times of day & weather presets. */
export function createVistaHorizon(spotId, opts = {}) {
  const {
    center = [0, 0],
    innerRadius = 1080,
    outerRadius = 1360,
    innerHeight = 420,
    outerHeight = 560,
    yOffset = -28,
    opacity = 1.0,
    botFeather = 0.28,
    topFeather = 0.66,
    backdropFile = null
  } = opts;

  const group = new THREE.Group();
  group.name = `vista-horizon-${spotId}`;
  group.userData.ridge = true;
  group.userData.noAO = true;
  group.userData.noMerge = true;

  const geo = getVistaCylinderGeo();
  const fallback = getFallbackVistaTex();
  const rec = backdropFile
    ? customTexRecord(backdropFile, { srgb: true, clampEdge: false })
    : backdropTexForSpot(spotId);

  const isArchVista = spotId === 'ditch' || spotId === 'harbor' || spotId === 'villa' || spotId === 'neighbor';
  const layers = isArchVista
    ? [
        // Solid atmospheric-hazed skyline/horizon backdrop (opacity 1.0 so clouds never bleed through buildings)
        {
          r: outerRadius, h: outerHeight, y: yOffset,
          repeatX: 6.0, azimShift: 0.0,
          opacity: 1.0 * opacity, hazeMix: 0.24,
          botF: botFeather, topF: topFeather, contrast: 1.08,
          useTex: true, mistOnly: 0,
          renderOrder: 0.2
        },
        // Pure low-waist waterline mist veil (never samples uMap — zero duplicate ghost buildings!)
        {
          r: innerRadius, h: innerHeight, y: yOffset - 8,
          repeatX: 5.0, azimShift: 0.37,
          opacity: 0.22 * opacity, hazeMix: 0.88,
          botF: Math.min(0.24, botFeather), topF: 0.38, contrast: 0.90,
          useTex: false, mistOnly: 1,
          renderOrder: 0.4
        }
      ]
    : [
        // Solid outer panoramic mountain / alpine / coastal-cliff range (0.98 silhouette opacity)
        {
          r: outerRadius, h: outerHeight, y: yOffset,
          repeatX: 6.0, azimShift: 0.0,
          opacity: 0.98 * opacity, hazeMix: 0.26,
          botF: botFeather, topF: topFeather, contrast: 1.08,
          useTex: true, mistOnly: 0,
          renderOrder: 0.2
        },
        // Subtle inner mist-veiled foothills ring (reduced 0.24 opacity + 0.76 hazeMix — no double-exposed cutout)
        {
          r: innerRadius, h: innerHeight, y: yOffset - 8,
          repeatX: 5.0, azimShift: 0.37,
          opacity: 0.24 * opacity, hazeMix: 0.76,
          botF: Math.min(0.42, botFeather + 0.06), topF: Math.max(0.48, topFeather - 0.10), contrast: 0.86,
          useTex: true, mistOnly: 0,
          renderOrder: 0.4
        }
      ];

  const texMats = [];
  for (const L of layers) {
    const useTex = L.useTex !== false;
    const uniforms = {
      uMap: { value: useTex && rec && rec.loaded ? rec.tex : fallback },
      uHasTex: { value: useTex && rec && rec.loaded ? 1 : 0 },
      uMistOnly: { value: L.mistOnly ? 1 : 0 },
      uRepeatX: { value: L.repeatX },
      uAzimShift: { value: L.azimShift },
      uOpacity: { value: L.opacity },
      uHazeMix: { value: L.hazeMix },
      uBotFeather: { value: L.botF },
      uTopFeather: { value: L.topF },
      uContrast: { value: L.contrast },
      uTime: VISTA_LIGHT.uTime,
      uSunDir: VISTA_LIGHT.uSunDir,
      uSunCol: VISTA_LIGHT.uSunCol,
      uSkyTint: VISTA_LIGHT.uSkyTint,
      uHorizonCol: VISTA_LIGHT.uHorizonCol,
      uDayLum: VISTA_LIGHT.uDayLum,
      uWarmth: VISTA_LIGHT.uWarmth,
      uNight: VISTA_LIGHT.uNight,
      uGrey: VISTA_LIGHT.uGrey,
      uFogDensity: VISTA_LIGHT.uFogDensity
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VISTA_VERT,
      fragmentShader: VISTA_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      fog: false
    });
    if (useTex) texMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(center[0], L.y, center[1]);
    mesh.scale.set(L.r, L.h, L.r);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = L.renderOrder;
    mesh.userData.ridge = true;
    mesh.userData.noAO = true;
    mesh.userData.noMerge = true;
    group.add(mesh);
  }

  if (rec && !rec.loaded && !rec.failed && texMats.length) {
    rec.clones.push((loadedTex) => {
      loadedTex.userData.shared = true;
      for (const m of texMats) {
        m.uniforms.uMap.value = loadedTex;
        m.uniforms.uHasTex.value = 1;
      }
    });
  }

  return group;
}

export const TIMES = {
  dawn: {
    elev: 3.5, azim: 118, turbidity: 6.5, rayleigh: 2.6, mie: 0.006, mieG: 0.86, exposure: 0.62,
    sun: 0xffb27a, sunI: 2.1, hemiSky: 0x9fb6cc, hemiGround: 0x3b3a30, hemiI: 0.55, envI: 0.75,
    fog: 0xb9c3c6, fogD: 0.0035, fogF: 0.10, cloud: 0.42, cloudLit: [1.35, 0.95, 0.75], cloudDark: [0.30, 0.30, 0.36],
    tint: [1.02, 0.99, 0.97], lift: [0.015, 0.012, 0.02], sat: 1.02, stars: 0.0, night: 0
  },
  morning: {
    elev: 16, azim: 128, turbidity: 2.6, rayleigh: 1.7, mie: 0.0028, mieG: 0.8, exposure: 0.5,
    sun: 0xfff0dc, sunI: 3.0, hemiSky: 0xb8d2ea, hemiGround: 0x48503a, hemiI: 0.6, envI: 0.9,
    fog: 0xd2dede, fogD: 0.0022, fogF: 0.072, cloud: 0.38, cloudLit: [1.42, 1.40, 1.34], cloudDark: [0.54, 0.60, 0.68],
    tint: [1.01, 1.0, 0.99], lift: [0.008, 0.012, 0.022], sat: 1.03, stars: 0.0, night: 0
  },
  noon: {
    elev: 58, azim: 170, turbidity: 2.2, rayleigh: 1.25, mie: 0.0022, mieG: 0.78, exposure: 0.42,
    sun: 0xfffaf0, sunI: 3.4, hemiSky: 0xbcd8f2, hemiGround: 0x505a40, hemiI: 0.62, envI: 1.0,
    fog: 0xc9d9e6, fogD: 0.0011, fogF: 0.05, cloud: 0.34, cloudLit: [1.7, 1.7, 1.68], cloudDark: [0.62, 0.66, 0.74],
    tint: [1.0, 1.0, 1.0], lift: [0, 0, 0], sat: 1.04, stars: 0.0, night: 0
  },
  golden: {
    elev: 7, azim: 248, turbidity: 7.5, rayleigh: 2.2, mie: 0.007, mieG: 0.88, exposure: 0.58,
    sun: 0xffc27a, sunI: 2.8, hemiSky: 0xa9b8c8, hemiGround: 0x4a3e2c, hemiI: 0.5, envI: 0.85,
    fog: 0xd6c0a0, fogD: 0.002, fogF: 0.07, cloud: 0.45, cloudLit: [1.6, 1.1, 0.7], cloudDark: [0.42, 0.36, 0.40],
    tint: [1.04, 1.0, 0.94], lift: [0.02, 0.01, 0.0], sat: 1.08, stars: 0.0, night: 0
  },
  dusk: {
    elev: -1.5, azim: 258, turbidity: 9, rayleigh: 3.2, mie: 0.01, mieG: 0.9, exposure: 0.85,
    sun: 0xff8a5a, sunI: 0.7, hemiSky: 0x6c7896, hemiGround: 0x2a2428, hemiI: 0.42, envI: 0.65,
    fog: 0x6e6a7a, fogD: 0.003, fogF: 0.08, cloud: 0.5, cloudLit: [1.1, 0.55, 0.45], cloudDark: [0.18, 0.16, 0.24],
    tint: [1.0, 0.97, 1.02], lift: [0.02, 0.012, 0.03], sat: 1.05, stars: 0.25, night: 0.3
  },
  night: {
    elev: -18, azim: 300, turbidity: 2, rayleigh: 0.4, mie: 0.002, mieG: 0.8, exposure: 1.35,
    sun: 0x9fb4e0, sunI: 0.55, hemiSky: 0x34476a, hemiGround: 0x101418, hemiI: 0.62, envI: 0.6,
    fog: 0x141c2a, fogD: 0.0035, fogF: 0.06, cloud: 0.3, cloudLit: [0.18, 0.2, 0.28], cloudDark: [0.03, 0.035, 0.05],
    tint: [0.96, 1.0, 1.08], lift: [0.008, 0.012, 0.03], sat: 0.9, stars: 1.0, night: 1
  }
};

export const WEATHER = {
  clear:  { cloud: 0.16,  fogMul: 1.0, fogFall: 1.0, sunMul: 1.0, rain: 0, wind: 0.6, wave: 1.0, grey: 0 },
  cloudy: { cloud: 0.32, fogMul: 1.5, fogFall: 1.0, sunMul: 0.55, rain: 0, wind: 0.9, wave: 1.2, grey: 0.35 },
  mist:   { cloud: 0.12, fogMul: 9.0, fogFall: 6.0, sunMul: 0.75, rain: 0, wind: 0.25, wave: 0.55, grey: 0.2 },
  rain:   { cloud: 0.5,  fogMul: 3.0, fogFall: 1.0, sunMul: 0.3, rain: 1, wind: 1.3, wave: 1.5, grey: 0.6 },
  snow:   { cloud: 0.55, fogMul: 4.0, fogFall: 1.3, sunMul: 0.35, rain: 0, snow: 1, wind: 1.0, wave: 1.0, grey: 0.55 },
  storm:  { cloud: 0.85, fogMul: 3.2, fogFall: 1.0, sunMul: 0.15, rain: 1.4, wind: 2.0, wave: 1.55, grey: 0.8, storm: 1 }
};

/* ---------- the sun's real path ----------
   Position from the standard solar geometry: latitude, the day of the year (declination) and
   the hour (hour angle). Azimuth is measured from north, clockwise, which is the convention the
   presets already use (east 90, south 180, west 270), so the sun rises in the east, crosses the
   south at noon and sets in the west, higher in summer and lower in winter. */
export const LAT = 30;          // a mid-latitude, southern-China-ish sky
const D2R = Math.PI / 180;
export function declination(day) { return 23.44 * Math.sin(2 * Math.PI * (284 + day) / 365); }
export function solar(hour, day, lat = LAT) {
  const phi = lat * D2R, dec = declination(day) * D2R, H = (hour - 12) * 15 * D2R;
  const sinEl = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
  const elev = Math.asin(clamp(sinEl, -1, 1)) / D2R;
  let az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) / D2R + 180;
  return { elev, azim: (az + 360) % 360 };
}
/* sunrise and sunset in local solar hours (refraction and the disc's size included) */
export function sunTimes(day, lat = LAT) {
  const phi = lat * D2R, dec = declination(day) * D2R, h0 = -0.83 * D2R;
  const c = (Math.sin(h0) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  const H0 = Math.acos(clamp(c, -1, 1)) / D2R / 15;
  return { rise: 12 - H0, set: 12 + H0 };
}
/* the hour a preset name stands for on a given day, so the old named times still work */
export function hourFor(name, day) {
  const { rise, set } = sunTimes(day);
  return { dawn: rise + 0.2, morning: rise + 2.6, noon: 12.3, golden: set - 0.85, dusk: set + 0.25, night: 22.5 }[name] ?? 9;
}
/* the look of the sky is keyed by how high the sun is, separately before and after noon:
   the morning goes night → dawn → morning → noon, the evening noon → golden → dusk → night */
const RAMP_AM = [[-14, 'night'], [-2.5, 'dawn'], [5, 'dawn'], [16, 'morning'], [42, 'noon']];
const RAMP_PM = [[-14, 'night'], [-3, 'dusk'], [1.5, 'golden'], [9, 'golden'], [24, 'morning'], [42, 'noon']];
export function rampAt(elev, am) {
  const R = am ? RAMP_AM : RAMP_PM;
  if (elev <= R[0][0]) return [R[0][1], R[0][1], 0];
  for (let i = 1; i < R.length; i++) {
    if (elev <= R[i][0]) { const t = (elev - R[i - 1][0]) / (R[i][0] - R[i - 1][0]); return [R[i - 1][1], R[i][1], t * t * (3 - 2 * t)]; }
  }
  const L = R[R.length - 1][1]; return [L, L, 0];
}
export function nameAt(hour, day) {
  const { elev } = solar(hour, day);
  const am = hour < 12.3;
  const [a, b, t] = rampAt(elev, am);
  return t < 0.5 ? a : b;
}
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
export function seasonOf(day) { return day < 60 || day >= 335 ? 'winter' : day < 152 ? 'spring' : day < 244 ? 'summer' : 'autumn'; }

const CLOUD_VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const CLOUD_FRAG = /* glsl */`
uniform sampler2D uNoise; uniform float uTime, uCover, uNight;
uniform vec3 uSunDir, uLit, uDark;
varying vec3 vDir;
// procedural value noise, so cloud shapes never show a texture's repeat (4 octaves + clear-sky early-out)
float h2(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.533333, s = 0.0; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) { s += a * vn(p); p = m * p; a *= 0.5; } return s; }
// a cloud deck: domain-warped fbm gives cumulus heaps with torn edges and clear blue between
float deck(vec2 p, float thr){
  vec2 q = vec2(fbm(p + vec2(0.0, 0.0)), fbm(p + vec2(5.2, 1.3)));
  float n = fbm(p + 1.7 * q);
  return smoothstep(thr, thr + 0.085, n) * (0.75 + 0.25 * smoothstep(thr, thr + 0.3, n));
}
void main(){
  vec3 d = normalize(vDir);
  if (d.y < 0.0) discard;
  // the deck sits on a plane 1.5 km up: project the view ray onto it, so clouds shrink and
  // crowd toward the horizon as real ones do
  float yy = max(d.y, 0.035);
  vec2 p = d.xz / yy * 0.55;
  vec2 wind = vec2(uTime * 0.006, uTime * 0.0022);
  float cover = clamp(uCover, 0.0, 1.0);
  float thr = mix(0.60, 0.24, cover);
  float c = deck(p * 0.55 + wind, thr);
  // a second, higher thin layer of cirrus streaks
  float ci = smoothstep(0.55, 0.85, fbm(vec2(p.x * 0.35, p.y * 1.3) + wind * 2.0)) * (0.25 + 0.35 * (1.0 - cover));
  if (c < 0.002 && ci < 0.002) discard;
  // self-shadowing: sample the deck toward the sun only where cumulus density is non-zero
  vec2 toSun = normalize(uSunDir.xz + 1e-4) * 0.06;
  float cs = c > 0.003 ? deck(p * 0.55 + wind + toSun, thr) : 0.0;
  float shade = clamp(0.42 + (c - cs) * 2.6 + (1.0 - c) * 0.45, 0.0, 1.0);
  vec3 col = mix(uDark, uLit, shade);
  // forward scattering round the sun: thin cloud edges glow
  float mu = max(dot(d, normalize(uSunDir)), 0.0);
  float edge = c * (1.0 - c) * 4.0;
  col += uLit * (pow(mu, 8.0) * 0.9 + pow(mu, 40.0) * 1.6) * (0.35 + edge);
  // the deck fades into haze at the horizon and thins straight overhead
  float horizon = smoothstep(0.02, 0.16, d.y);
  float a = max(c * mix(0.75, 0.98, cover), ci * 0.55) * horizon;
  col = mix(col, uLit * 1.05, ci * (1.0 - c) * 0.6);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(scene, renderer) {
  const sky = new Sky();
  sky.scale.setScalar(4000);
  sky.frustumCulled = false;
  scene.add(sky);
  const su = sky.material.uniforms;

  const noise = tex('cloudnoise_slimshi.jpg', { srgb: false });
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uNoise: { value: noise }, uTime: { value: 0 }, uCover: { value: 0.4 }, uNight: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uLit: { value: new THREE.Color(1, 1, 1) }, uDark: { value: new THREE.Color(0.5, 0.5, 0.5) }
    },
    vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG,
    transparent: true, depthWrite: false, side: THREE.BackSide
  });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), cloudMat);
  clouds.frustumCulled = false;
  clouds.renderOrder = -1;
  scene.add(clouds);

  // Stars: a fixed random field on the upper hemisphere.
  const N = 1600;
  const sp = new Float32Array(N * 3), ss = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = Math.random(), v = Math.random() * 0.95 + 0.05;
    const th = u * Math.PI * 2, ph = Math.acos(v);
    sp[i * 3] = Math.sin(ph) * Math.cos(th) * 1500;
    sp[i * 3 + 1] = Math.cos(ph) * 1500;
    sp[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 1500;
    ss[i] = Math.pow(Math.random(), 6) * 3.5 + 0.6;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `attribute float aSize; varying float vTw; uniform float uTime;
      void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww;
      vTw = 0.7 + 0.3 * sin(uTime * 2.0 + position.x * 13.0); gl_PointSize = aSize; }`,
    fragmentShader: `uniform float uAlpha; varying float vTw;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * uAlpha * vTw;
      gl_FragColor = vec4(vec3(1.6, 1.7, 2.0) * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const stars = new THREE.Points(sg, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(26, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.4, 2.2), transparent: true, opacity: 0, fog: false, depthWrite: false })
  );
  const moonGlow = new THREE.Mesh(
    new THREE.CircleGeometry(110, 32),
    new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uA; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 3.0) * uA; gl_FragColor = vec4(vec3(0.5, 0.6, 0.85) * a, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    })
  );
  scene.add(moon, moonGlow);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 260;
  // layer 2 holds small things kept out of the water mirror; they still cast shadows
  sc.layers.enable(2);
  scene.add(sun, sun.target);
  const applyShadowMapQuality = (q) => {
    const want = (q && Number.isFinite(q.shadows) && q.shadows > 0) ? q.shadows : 1536;
    if (sun.shadow.mapSize.x !== want || sun.shadow.mapSize.y !== want) {
      sun.shadow.mapSize.set(want, want);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    }
  };
  const offQuality = bus.on('quality', applyShadowMapQuality);
  const hemi = new THREE.HemisphereLight(0xbcd8f2, 0x505a40, 0.6);
  scene.add(hemi);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new Sky();
  envSky.scale.setScalar(1000);
  envScene.add(envSky);
  let envRT = null;

  const state = {
    sky, clouds, stars, sun, hemi, moon,
    current: { ...TIMES.morning }, target: { ...TIMES.morning },
    weather: WEATHER.clear, weatherName: 'clear', timeName: 'morning',
    focus: new THREE.Vector3(0, 0, -10),
    sunDir: new THREE.Vector3(0, 1, 0),
    envDirty: true, envTimer: 0, blend: 1, holdEnv: false,
    fog: null
  };

  const keysNum = ['elev', 'azim', 'turbidity', 'rayleigh', 'mie', 'mieG', 'exposure', 'sunI', 'hemiI', 'envI', 'fogD', 'fogF', 'cloud', 'sat', 'stars', 'night'];
  const keysCol = ['sun', 'hemiSky', 'hemiGround', 'fog'];
  const keysArr = ['cloudLit', 'cloudDark', 'tint', 'lift'];
  const colA = new THREE.Color(), colB = new THREE.Color();

  function blendInto(dst, a, b, t) {
    for (const k of keysNum) dst[k] = lerp(a[k], b[k], t);
    for (const k of keysCol) { colA.set(a[k]); colB.set(b[k]); dst[k] = colA.lerp(colB, t).getHex(); }
    for (const k of keysArr) dst[k] = a[k].map((v, i) => lerp(v, b[k][i], t));
  }

  let from = { ...TIMES.morning };
  state.blendDur = 2.2;
  /* clock mode: the sky follows a running clock rather than a named preset. setClock(hour, day)
     turns it on; setTime(name) still works and simply turns it off. */
  state.clock = null;
  const rampA = {}, rampB = {};
  state.setClock = (hour, day, weatherName = state.weatherName) => {
    const first = !state.clock;
    // a jump in time (not the clock ticking) needs the sky probe redone at once
    if (first || Math.abs(state.clock.hour - hour) > 0.2 || state.clock.day !== day) state.envDirty = true;
    state.clock = { hour, day };
    if (weatherName !== state.weatherName || first) { state.weatherName = weatherName; state.weather = WEATHER[weatherName] || WEATHER.clear; state.envDirty = true; }
    state.blend = 1;
  };
  state.clockOff = () => { state.clock = null; };
  function clockSky() {
    const { hour, day } = state.clock;
    const sp = solar(hour, day);
    const [a, b, t] = rampAt(sp.elev, hour < 12.3);
    blendInto(state.current, TIMES[a], TIMES[b], t);
    state.current.elev = sp.elev; state.current.azim = sp.azim;
    state.timeName = t < 0.5 ? a : b;
  }
  state.setTime = (name, weatherName = state.weatherName, instant = false, dur = 2.2) => {
    state.clock = null;
    state.blendDur = dur;
    state.timeName = name;
    state.weatherName = weatherName;
    state.weather = WEATHER[weatherName] || WEATHER.clear;
    from = { ...state.current };
    state.target = { ...TIMES[name] };
    state.blend = instant ? 1 : 0;
    if (instant) blendInto(state.current, state.target, state.target, 1);
    state.envDirty = true;
  };

  const _moonDir = new THREE.Vector3();
  const _greyCol = new THREE.Color();
  function applySky(c, w) {
    const phi = THREE.MathUtils.degToRad(90 - c.elev);
    const theta = THREE.MathUtils.degToRad(c.azim);
    state.sunDir.setFromSphericalCoords(1, phi, theta);
    for (const u of [su, envSky.material.uniforms]) {
      u.turbidity.value = w.storm ? Math.min(c.turbidity, 3) : c.turbidity + w.grey * 6;
      u.rayleigh.value = c.rayleigh * (1 - w.grey * 0.5);
      u.mieCoefficient.value = c.mie;
      u.mieDirectionalG.value = c.mieG;
      u.sunPosition.value.copy(state.sunDir);
    }
    // a storm darkens everything and takes the colour out of a low sun
    renderer.toneMappingExposure = c.exposure * (w.storm ? 0.72 : 1);
    // The light comes from the sun while it is up, then from the moon.
    const up = clamp((c.elev + 2) / 6);
    _moonDir.set(-state.sunDir.x, Math.abs(state.sunDir.y) + 0.35, -state.sunDir.z).normalize();
    const lightDir = up > 0.02 ? state.sunDir : _moonDir;
    sun.position.copy(state.focus).addScaledVector(lightDir, 120);
    sun.target.position.copy(state.focus);
    sun.color.set(c.sun);
    sun.intensity = c.sunI * w.sunMul * (up > 0.02 ? 1 : 0.6);
    hemi.color.set(c.hemiSky);
    hemi.groundColor.set(c.hemiGround);
    hemi.intensity = c.hemiI * (1 + w.grey * 0.25);
    const cu = cloudMat.uniforms;
    cu.uCover.value = clamp(c.cloud + w.cloud, 0, 0.92);
    cu.uSunDir.value.copy(state.sunDir);
    const grey = w.grey;
    _greyCol.setRGB(0.55, 0.57, 0.6).multiplyScalar(c.night ? 0.2 : 1);
    cu.uLit.value.setRGB(...c.cloudLit).lerp(_greyCol, grey * 0.7);
    cu.uDark.value.setRGB(...c.cloudDark).multiplyScalar(1 - grey * 0.35);
    starMat.uniforms.uAlpha.value = c.stars * (1 - grey);
    moon.position.copy(_moonDir).multiplyScalar(1400);
    moon.lookAt(0, 0, 0);
    moonGlow.position.copy(_moonDir).multiplyScalar(1390);
    moonGlow.lookAt(0, 0, 0);
    moon.material.opacity = c.night * (1 - grey * 0.8);
    moonGlow.material.uniforms.uA.value = c.night * 0.5 * (1 - grey * 0.6);
    if (state.fog) {
      state.fog.color.set(c.fog);
      if (grey > 0) {
        _greyCol.setHex(0x8c949a).multiplyScalar(c.night ? 0.25 : 1);
        state.fog.color.lerp(_greyCol, grey * 0.5);
      }
      if (w.storm) {
        _greyCol.setHex(0x3c434a).multiplyScalar(c.night ? 0.3 : 1);
        state.fog.color.lerp(_greyCol, 0.65);
      }
      state.fog.near = c.fogD * w.fogMul;
      state.fog.far = c.fogF * (w.fogFall || 1);
    }
    // Synchronize shared VISTA_LIGHT uniforms so all spot vista horizon rings relight seamlessly
    VISTA_LIGHT.uSunDir.value.copy(state.sunDir);
    VISTA_LIGHT.uSunCol.value.copy(sun.color).multiplyScalar(Math.min(1.5, sun.intensity * 0.42));
    VISTA_LIGHT.uSkyTint.value.copy(hemi.color);
    if (state.fog) {
      VISTA_LIGHT.uHorizonCol.value.copy(state.fog.color);
      VISTA_LIGHT.uFogDensity.value = state.fog.near;
    } else {
      VISTA_LIGHT.uHorizonCol.value.set(c.fog);
      VISTA_LIGHT.uFogDensity.value = c.fogD * w.fogMul;
    }
    const lowSun = smoothstepJS(-4, 4, c.elev) * (1 - smoothstepJS(9, 24, c.elev));
    VISTA_LIGHT.uWarmth.value = clamp(lowSun * (1 - grey * 0.75), 0, 1);
    VISTA_LIGHT.uDayLum.value = clamp(0.08 + 0.92 * smoothstepJS(-6, 16, c.elev), 0.07, 1.05) * (w.storm ? 0.62 : 1 - grey * 0.22);
    VISTA_LIGHT.uNight.value = c.night;
    VISTA_LIGHT.uGrey.value = grey;
  }

  /* Weather over the time of day. Under rain or a grey sky the light is flat and colourless:
     the time-of-day colour (a dusk's mauve, a dawn's pink) is drained from the grade, the fog,
     the sky light and the clouds, so a wet evening reads grey-blue, not purple. And near
     sunset, when the low sun is behind a hill or a cliff, the open sky still lights everything
     in shade: the sky light is raised so dusk is dark but readable. */
  const nc = new THREE.Color(), nc2 = new THREE.Color();
  function neutral(hex, k, cool = 0.03) {
    nc.set(hex);
    const l = nc.r * 0.3 + nc.g * 0.59 + nc.b * 0.11;
    nc2.setRGB(l * (1 - cool), l, l * (1 + cool));
    return nc.lerp(nc2, k).getHex();
  }
  function tintToward(hex, targetHex, k) {
    colA.set(hex);
    colB.set(targetHex);
    return colA.lerp(colB, k).getHex();
  }
  function weatherLook(c, w) {
    const g = clamp(w.grey * 1.25, 0, 1);
    if (g > 0) {
      c.tint = c.tint.map((v) => lerp(v, 1, g * 0.9));
      c.lift = c.lift.map((v, i) => lerp(v, [0.012, 0.013, 0.015][i], g));
      c.sat = c.sat * (1 - 0.16 * g);
      c.fog = neutral(c.fog, g * 0.85);
      c.hemiSky = neutral(c.hemiSky, g * 0.7, 0.05);
      c.hemiGround = neutral(c.hemiGround, g * 0.6);
      const nl = (a) => { const l = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11; return a.map((v, i) => lerp(v, l * [0.97, 1, 1.04][i], g * 0.85)); };
      c.cloudLit = nl(c.cloudLit); c.cloudDark = nl(c.cloudDark);
    }
    const morningMist = smoothstepJS(-1, 7, c.elev) * (1 - smoothstepJS(16, 28, c.elev)) * (1 - g * 0.7) * (w.storm ? 0.25 : 1);
    if (morningMist > 0.001) {
      c.fogD = c.fogD * (1 + morningMist * 0.55);
      c.fogF = c.fogF * (1 + morningMist * 0.20);
      c.exposure = c.exposure * (1 - morningMist * 0.05);
      c.fog = tintToward(c.fog, 0xdfe7e3, morningMist * 0.36);
      c.hemiSky = tintToward(c.hemiSky, 0xd5e1e4, morningMist * 0.22);
      c.cloudLit = c.cloudLit.map((v, i) => lerp(v, [1.26, 1.28, 1.23][i], morningMist * 0.34));
    }
    // twilight fill: strongest with the sun just below the horizon, none in full day or night
    const tw = smoothstepJS(10, 1, c.elev) * smoothstepJS(-10, -2, c.elev) + 0.35 * smoothstepJS(1, -2, c.elev) * smoothstepJS(-10, -4, c.elev);
    c.hemiI = c.hemiI * (1 + tw * 1.3);
    c.envI = c.envI * (1 + tw * 0.8);
    c.exposure = c.exposure * (1 + tw * 0.22);
  }
  function smoothstepJS(a, b, x) { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  state.envIntensity = 1;
  let clockEnvT = 0, lastEnvElev = -999, lastEnvAzim = -999;
  state.update = (dt, time) => {
    if (state.clock) {
      clockSky();
      // refresh the sky probe only when calm and the sun has actually moved > 1°, never mid-fight/reveal
      clockEnvT += dt;
      if (!state.holdEnv && clockEnvT > 6.0 && (Math.abs(state.current.elev - lastEnvElev) > 1.0 || Math.abs(state.current.azim - lastEnvAzim) > 2.0)) {
        clockEnvT = 0;
        state.envDirty = true;
      }
    } else if (state.blend < 1) {
      state.blend = Math.min(1, state.blend + dt / state.blendDur);
      const t = state.blend * state.blend * (3 - 2 * state.blend);
      blendInto(state.current, from, state.target, t);
      state.envTimer += dt;
      if (!state.holdEnv && (state.envTimer > 0.8 || state.blend >= 1)) { state.envDirty = true; state.envTimer = 0; }
    } else {
      // rebuilt every frame so the weather adjustment below never compounds
      blendInto(state.current, state.target, state.target, 1);
    }
    weatherLook(state.current, state.weather);
    applySky(state.current, state.weather);
    cloudMat.uniforms.uTime.value = time;
    starMat.uniforms.uTime.value = time;
    VISTA_LIGHT.uTime.value = time;
    state.envIntensity = state.current.envI * (1 - state.weather.grey * 0.3);
    if (state.envDirty) {
      state.envDirty = false;
      lastEnvElev = state.current.elev;
      lastEnvAzim = state.current.azim;
      clockEnvT = 0;
      const old = envRT;
      envRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
      scene.environment = envRT.texture;
      if (old) old.dispose();
    }
    for (const m of state.envMaterials) m.envMapIntensity = state.envIntensity;
  };
  state.envMaterials = new Set();
  state.dispose = () => {
    if (typeof offQuality === 'function') offQuality();
    if (envRT) envRT.dispose();
    pmrem.dispose();
  };
  state.setTime('morning', 'clear', true);
  return state;
}
