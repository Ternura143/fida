/* Engine core: renderer, post chain, quality presets, height fog, input, helpers.
   Everything else in the game talks to the GPU through this file. */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

/* ---------- math helpers ---------- */

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const TAU = Math.PI * 2;

export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

export function weightedPick(items, weightOf, r = Math.random()) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightOf(it));
  let x = r * total;
  for (const it of items) { x -= Math.max(0, weightOf(it)); if (x <= 0) return it; }
  return items[items.length - 1];
}

/* Value noise, cheap and smooth, used for wind gusts and fish wander. */
const NP = new Float32Array(512);
for (let i = 0; i < 512; i++) NP[i] = Math.random();
export function noise1(x) {
  const i = Math.floor(x), f = x - i;
  const a = NP[i & 511], b = NP[(i + 1) & 511];
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

/* ---------- events ---------- */

export function emitter() {
  const map = new Map();
  return {
    on(name, fn) { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(fn); return () => map.get(name).delete(fn); },
    emit(name, ...args) { const s = map.get(name); if (s) for (const fn of [...s]) fn(...args); }
  };
}
export const bus = emitter();

/* ---------- height fog ----------
   Three's linear Fog carries near/far uniforms that we repurpose:
   fog.near = density, fog.far = height falloff. The fragment chunk integrates an
   exponential height fog along the view ray, so low mist hugs the water and far hills
   fade into haze. Custom shaders call heightFog() with the same numbers. */

export const FOG_GLSL = /* glsl */`
// Mist is not a flat sheet: it lies in banks and thins between them. The ray is split into
// four legs; each leg's share of the height-fog integral is scaled by a two-octave value noise
// sampled where that leg crosses the ground plane, so morning mist breaks into banks over the
// water while far haze (which averages many banks) stays smooth.
float hfHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hfNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hfHash(i), hfHash(i + vec2(1.0, 0.0)), f.x), mix(hfHash(i + vec2(0.0, 1.0)), hfHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float hfBanks(vec2 xz) {
  float n = hfNoise(xz * 0.028) * 0.62 + hfNoise(xz * 0.083 + 17.0) * 0.38;
  return mix(0.3, 1.65, smoothstep(0.22, 0.78, n));
}
float heightFogAmount(vec3 camPos, vec3 worldPos, float density, float falloff) {
  vec3 ray = worldPos - camPos;
  float dist = length(ray);
  float rdy = ray.y / max(dist, 1e-4);
  float h0 = max(camPos.y + 2.0, 0.0);
  float b = max(falloff, 1e-4);
  float base = density * exp(-h0 * b);
  float amount = 0.0;
  // four legs, longer toward the far end where banks average out
  float t0 = 0.0;
  for (int i = 1; i <= 4; i++) {
    float u = float(i) / 4.0;
    float t1 = dist * u * u;
    float k0 = rdy * b * t0, k1 = rdy * b * t1;
    float seg = abs(rdy * b) < 1e-4 ? (t1 - t0) : (exp(-k0) - exp(-k1)) / (rdy * b);
    vec3 mid = camPos + ray * ((t0 + t1) * 0.5 / max(dist, 1e-4));
    amount += seg * hfBanks(mid.xz);
    t0 = t1;
  }
  return 1.0 - exp(-max(base * amount, 0.0));
}`;

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = cameraPosition + transpose(mat3(viewMatrix)) * (mvPosition.xyz);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  ${FOG_GLSL}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = heightFogAmount(cameraPosition, vFogWorld, fogNear, fogFar);
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

export function makeFog(color, density, falloff) {
  return new THREE.Fog(color, density, falloff);
}

/* ---------- quality ---------- */

export const QUALITY = {
  low:    { name: 'low',    pixelRatio: 1.0,  swiftPixelRatio: 0.85, msaa: 0, shadows: 1024, reflect: 0,    bloom: false, grass: 0.35, pip: 224, shadowSoft: false, ao: 0,    transmission: false, fastPath: true },
  medium: { name: 'medium', pixelRatio: 1.0,  swiftPixelRatio: 0.9,  msaa: 2, shadows: 1536, reflect: 0.3,  bloom: true,  grass: 0.65, pip: 288, shadowSoft: true,  ao: 0.4,  transmission: false, fastPath: false },
  high:   { name: 'high',   pixelRatio: 1.25, swiftPixelRatio: 1.0,  msaa: 4, shadows: 2048, reflect: 0.45, bloom: true,  grass: 1.0,  pip: 352, shadowSoft: true,  ao: 0.5,  transmission: false, fastPath: false }
};

const LOW_END_RENDERER_RE = /SwiftShader|llvmpipe|Software|Basic Render|GDI Generic|Intel\(R\) HD Graphics|Intel\(R\) UHD Graphics 6|Mali-G5|Adreno \(TM\) [345]/i;
const SOFTWARE_RENDERER_RE = /SwiftShader|llvmpipe|Software|Basic Render|GDI Generic/i;
const STRONG_RENDERER_RE = /Apple M\d|Apple M[1-9] (?:Pro|Max|Ultra)|GeForce|RTX|GTX|Radeon|RX \d|Arc|Iris Xe|Iris\(R\) Xe|Iris Plus|Discrete/i;

let textureBudget = { anisoCap: 8, disableMipmaps: false };

function safeGlString(gl, pname) {
  try {
    const v = gl.getParameter(pname);
    return typeof v === 'string' ? v : '';
  } catch (_) {
    return '';
  }
}

function detectGpuProfile(renderer) {
  const gl = renderer.getContext();
  let debugExt = null;
  try {
    debugExt = gl.getExtension('WEBGL_debug_renderer_info');
  } catch (_) {}
  const unmaskedRenderer = debugExt ? safeGlString(gl, debugExt.UNMASKED_RENDERER_WEBGL) : '';
  const unmaskedVendor = debugExt ? safeGlString(gl, debugExt.UNMASKED_VENDOR_WEBGL) : '';
  const maskedRenderer = safeGlString(gl, gl.RENDERER);
  const rendererName = unmaskedRenderer || maskedRenderer || '';
  const fingerprint = `${rendererName} ${unmaskedVendor}`.trim();
  const cores = typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency)
    ? navigator.hardwareConcurrency
    : 8;
  const isSoftware = SOFTWARE_RENDERER_RE.test(fingerprint) || SOFTWARE_RENDERER_RE.test(maskedRenderer);
  const isWeakIntegrated = LOW_END_RENDERER_RE.test(fingerprint);
  const weakCpu = cores > 0 && cores <= 4;
  const forceFastPath = isSoftware || isWeakIntegrated || weakCpu;
  const strongGpu = !forceFastPath && STRONG_RENDERER_RE.test(fingerprint) && cores >= 8;
  return {
    renderer: rendererName,
    vendor: unmaskedVendor,
    maskedRenderer,
    hardwareConcurrency: cores,
    isSoftware,
    isWeakIntegrated,
    weakCpu,
    forceFastPath,
    strongGpu
  };
}

function resolveQualityName(name, gpuProfile) {
  if (name === 'auto') {
    if (gpuProfile && gpuProfile.forceFastPath) return 'low';
    if (gpuProfile && gpuProfile.strongGpu) return 'high';
    return 'medium';
  }
  return QUALITY[name] ? name : 'medium';
}

function updateTextureBudget(gpuProfile, quality) {
  const fast = !!(quality && quality.fastPath);
  const software = !!(gpuProfile && gpuProfile.isSoftware);
  textureBudget = {
    anisoCap: software ? 1 : fast ? 2 : quality && quality.name === 'medium' ? 4 : 8,
    disableMipmaps: software
  };
  for (const t of texCache.values()) {
    if (!t || !t.isTexture || t.isRenderTargetTexture) continue;
    const requestedAniso = (t.userData && t.userData.requestedAniso) || t.anisotropy || 1;
    t.anisotropy = Math.min(requestedAniso, textureBudget.anisoCap);
    t.generateMipmaps = !textureBudget.disableMipmaps;
    t.minFilter = textureBudget.disableMipmaps ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
  }
}

/* ---------- post shaders ---------- */

const CompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tPip: { value: null },
    uPip: { value: new THREE.Vector4(0.84, 0.30, 0.12, 0) },  // center x, y (0..1), radius (in height units), on
    uAspect: { value: 1.6 },
    uRing: { value: new THREE.Color(1.6, 1.4, 1.0) }
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D tPip;
    uniform vec4 uPip; uniform float uAspect; uniform vec3 uRing;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (uPip.w > 0.5) {
        vec2 d = vUv - uPip.xy; d.x *= uAspect;
        float r = length(d) / uPip.z;
        if (r < 1.06) {
          vec2 puv = d / uPip.z * 0.5 + 0.5;
          vec3 p = texture2D(tPip, puv).rgb;
          // a touch of lens: darker rim inside the circle
          p *= mix(1.0, 0.72, smoothstep(0.7, 1.0, r));
          float inside = 1.0 - smoothstep(0.985, 1.0, r);
          c.rgb = mix(c.rgb * (1.0 - 0.35 * smoothstep(1.06, 0.98, r)), p, inside);
          float ring = smoothstep(0.985, 1.0, r) * (1.0 - smoothstep(1.0, 1.03, r));
          c.rgb += uRing * ring * 0.55;
        }
      }
      gl_FragColor = c;
    }`
};

/* Atmosphere in the lens, applied to the HDR image before bloom:
   god rays (bright sky smeared toward the sun, so shafts break through foliage and mist),
   a few lens-flare ghosts when the sun itself is in view, and rain drops on the lens that
   refract the scene and run down in streaks. */
const AtmosShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSun: { value: new THREE.Vector2(0.5, 0.8) }, uSunOn: { value: 0 }, uRayCol: { value: new THREE.Color(1, 0.9, 0.7) },
    uFlare: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.7 }, uSamples: { value: 40 }
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uSunOn, uFlare, uRain, uTime, uAspect, uSamples; uniform vec3 uRayCol;
    varying vec2 vUv;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    void main(){
      vec2 uv = vUv;
      float wet = 0.0;
      if (uRain > 0.0) {
        // beads: a grid of cells, some hold a drop that grows, sits, then dries
        vec2 p = uv * vec2(uAspect, 1.0) * 9.0;
        vec2 cell = floor(p); vec2 f = fract(p) - 0.5;
        float h = h1(cell);
        float life = fract(uTime * (0.04 + h * 0.05) + h * 9.0);
        vec2 off = vec2(h1(cell + 3.1) - 0.5, h1(cell + 7.7) - 0.5) * 0.5;
        float r = (0.04 + 0.08 * h1(cell + 1.3)) * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.75, 1.0, life));
        vec2 d = f - off;
        float has = step(h1(cell + 9.0), uRain * 0.3);
        float drop = has * smoothstep(r, r * 0.6, length(d));
        // runners: drops that slide down leaving a wet trail
        vec2 q = uv * vec2(uAspect * 11.0, 1.0);
        float col = floor(q.x); float hc = h1(vec2(col, 5.0));
        float y = fract(-uTime * (0.08 + hc * 0.12) + hc * 13.0);
        vec2 dq = vec2(fract(q.x) - 0.5 + sin(uv.y * 40.0 + hc * 6.0) * 0.08, (uv.y - y) * 11.0);
        float runner = step(hc, uRain * 0.15) * smoothstep(0.22, 0.12, length(dq));
        float trail = step(hc, uRain * 0.15) * smoothstep(0.08, 0.03, abs(dq.x)) * smoothstep(0.0, 0.25, uv.y - y) * (1.0 - smoothstep(0.25, 0.6, uv.y - y)) * 0.35;
        // a drop works as a tiny upside-down lens: it bends the picture, it does not paint
        // a disc on it
        uv -= d * drop * 0.12 + vec2(dq.x, 0.0) * runner * 0.02 / uAspect;
        wet = max(drop, max(runner, trail));
      }
      vec3 c = texture2D(tDiffuse, uv).rgb;
      bvec3 badA = bvec3(!(c.r >= 0.0 && c.r < 60000.0), !(c.g >= 0.0 && c.g < 60000.0), !(c.b >= 0.0 && c.b < 60000.0));
      c = vec3(badA.r ? 0.0 : c.r, badA.g ? 0.0 : c.g, badA.b ? 0.0 : c.b);
      // Soft-knee HDR highlight cap so extreme sun-glint spikes never overflow HalfFloat or blotch Bloom
      c = mix(c, 8.0 + 6.0 * (1.0 - exp(-(max(c - 8.0, vec3(0.0))) / 6.0)), step(vec3(8.0), c));
      // only the drop's rim catches a little light
      if (wet > 0.0) c *= 1.0 - wet * 0.06;
      if (uSunOn > 0.001) {
        // god rays: march toward the sun, gathering only the very bright (open sky)
        vec2 delta = (uv - uSun) / uSamples;
        vec2 s = uv; float decay = 1.0; vec3 acc = vec3(0.0);
        for (int i = 0; i < 48; i++) {
          if (float(i) >= uSamples) break;
          s -= delta;
          // clamp: the sun disc is thousands of units bright in HDR, and an inf/NaN here would
          // spread through bloom and black out the frame
          vec3 ts = texture2D(tDiffuse, clamp(s, 0.0, 1.0)).rgb;
          bvec3 badS = bvec3(!(ts.r >= 0.0 && ts.r < 60000.0), !(ts.g >= 0.0 && ts.g < 60000.0), !(ts.b >= 0.0 && ts.b < 60000.0));
          vec3 t = min(vec3(badS.r ? 0.0 : ts.r, badS.g ? 0.0 : ts.g, badS.b ? 0.0 : ts.b), vec3(12.0));
          // only the sun and the sky right round it feed the shafts; the open blue sky is bright
          // in HDR too, and letting it in laid a grey veil over the whole frame
          acc += t * clamp(lum(t) - 4.5, 0.0, 3.0) * decay;
          decay *= 0.962;
        }
        float fall = 1.0 - smoothstep(0.0, 1.0, length((vUv - uSun) * vec2(uAspect, 1.0)) * 0.9);
        c += min(acc / max(uSamples, 1.0) * uRayCol * uSunOn * (0.6 + fall), vec3(0.45));
      }
      if (uFlare > 0.001) {
        // ghosts mirrored through the centre, tinted like coated glass
        vec2 toC = vec2(0.5) - uSun;
        for (int k = 0; k < 5; k++) {
          float fk = float(k);
          float t = 0.35 + fk * 0.42;
          vec2 gp = uSun + toC * t * 2.0;
          float rad = 0.018 + 0.035 * h1(vec2(fk, 2.0));
          float dd = length((vUv - gp) * vec2(uAspect, 1.0));
          float ring = smoothstep(rad, rad * 0.7, dd) * 0.6 + smoothstep(rad * 1.05, rad, dd) * smoothstep(rad * 0.8, rad, dd) * 0.8;
          vec3 tint = mix(vec3(0.6, 0.9, 1.0), vec3(1.0, 0.7, 0.4), h1(vec2(fk, 7.0)));
          c += tint * ring * uFlare * 0.09;
        }
        // a soft halo round the sun
        float dh = length((vUv - uSun) * vec2(uAspect, 1.0));
        c += uRayCol * smoothstep(0.35, 0.0, dh) * uFlare * 0.12;
      }
      gl_FragColor = vec4(clamp(c, vec3(0.0), vec3(32.0)), 1.0);
    }`
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.32 },
    uGrain: { value: 0.035 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uLift: { value: new THREE.Color(0, 0, 0) },
    uSat: { value: 1.04 },
    uUnder: { value: 0 },
    uDanger: { value: 0 },
    uFlash: { value: 0 },
    uBars: { value: 0 },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uBlur: { value: 0 },
    uPulse: { value: 0 }, uSatAdd: { value: 0 }, uCA: { value: 1 }, uRadial: { value: 0 }, uVigAdd: { value: 0 },
    uFocus: { value: new THREE.Vector3(0.5, 0.5, 0) }, uContrast: { value: 1 }, uFilm: { value: 0 }
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain, uSat, uUnder, uDanger, uFlash, uBars, uBlur;
    uniform float uPulse, uSatAdd, uCA, uRadial, uVigAdd, uContrast, uFilm; uniform vec3 uFocus;
    uniform vec3 uTint, uLift; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 safeLDR(vec3 v){
      bvec3 bad = bvec3(!(v.r >= 0.0 && v.r <= 4.0), !(v.g >= 0.0 && v.g <= 4.0), !(v.b >= 0.0 && v.b <= 4.0));
      return clamp(vec3(bad.r ? 0.0 : v.r, bad.g ? 0.0 : v.g, bad.b ? 0.0 : v.b), 0.0, 1.0);
    }
    void main(){
      vec2 uv = vUv;
      if (uUnder > 0.0) {
        uv += vec2(sin(uv.y * 24.0 + uTime * 2.0), cos(uv.x * 19.0 + uTime * 1.6)) * 0.0022 * uUnder;
      }
      vec3 c;
      float blurAmt = uBlur;
      if (uFocus.z > 0.0) {
        // photo lens: sharp round the focus point, softening away from it
        vec2 fd = (vUv - uFocus.xy) * vec2(uRes.x / uRes.y, 1.0);
        blurAmt = max(blurAmt, uFocus.z * smoothstep(0.12, 0.6, length(fd)));
      }
      if (blurAmt > 0.0) {
        vec2 px = blurAmt / uRes;
        c = vec3(0.0); float w = 0.0;
        for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) {
          float k = exp(-float(i*i + j*j) / 8.0);
          c += safeLDR(texture2D(tDiffuse, uv + vec2(float(i), float(j)) * px).rgb) * k; w += k;
        }
        c /= max(w, 1e-4);
      } else if (uRadial > 0.01) {
        // speed blur toward the centre on a hard run, sharp in the middle
        vec2 dir = (uv - 0.5);
        float amt = uRadial * 0.035 * smoothstep(0.08, 0.6, length(dir));
        c = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float k = float(i) / 7.0;
          vec2 o = dir * amt * k;
          c.r += safeLDR(texture2D(tDiffuse, uv - o * (1.0 + 0.04 * uCA)).rgb).r;
          c.g += safeLDR(texture2D(tDiffuse, uv - o).rgb).g;
          c.b += safeLDR(texture2D(tDiffuse, uv - o * (1.0 - 0.04 * uCA)).rgb).b;
        }
        c /= 8.0;
      } else {
        // slight chromatic fringe toward the corners, stronger under strain
        vec2 dir = (uv - 0.5);
        float ca = 0.0012 * uCA * dot(dir, dir) * 4.0;
        c.r = safeLDR(texture2D(tDiffuse, uv + dir * ca).rgb).r;
        c.g = safeLDR(texture2D(tDiffuse, uv).rgb).g;
        c.b = safeLDR(texture2D(tDiffuse, uv - dir * ca).rgb).b;
      }
      c = c * uTint + uLift * (1.0 - c);
      c = (c - 0.5) * uContrast + 0.5;
      if (uFilm > 0.001) {
        vec3 x = clamp(c, 0.0, 1.0);
        // Restrained filmic soft S-curve: grounded shadow toe + silky highlight roll-off
        // that preserves white fish belly detail and warm xuan-paper whites without clipping
        vec3 sCurve = x * x * (3.0 - 2.0 * x);
        vec3 film = mix(x, sCurve, 0.13 * uFilm);
        film = mix(film, (1.0 - exp(-2.25 * film)) / (1.0 - exp(-2.25)), 0.07 * uFilm);
        float lumF = dot(film, vec3(0.2126, 0.7152, 0.0722));
        film += vec3(-0.0025, 0.001, 0.0045) * (1.0 - smoothstep(0.0, 0.40, lumF)) * uFilm;
        film += vec3(0.0045, 0.002, -0.0025) * smoothstep(0.56, 0.96, lumF) * uFilm;
        c = film;
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat + uSatAdd);
      c += vec3(0.10, 0.05, -0.02) * uPulse;
      if (uUnder > 0.0) {
        c = mix(c, c * vec3(0.55, 0.92, 0.95) + vec3(0.0, 0.03, 0.05), uUnder * 0.6);
      }
      vec2 q = vUv - 0.5;
      float vig = smoothstep(0.85, 0.2, length(q * vec2(1.0, 1.15)));
      c *= mix(1.0 - uVignette - uVigAdd, 1.0, vig);
      float edge = smoothstep(0.35, 0.75, length(q * vec2(1.0, 1.25)));
      c = mix(c, vec3(0.62, 0.08, 0.06), edge * uDanger * 0.45);
      c += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * uGrain;
      c = mix(c, vec3(1.0), uFlash);
      float bars = step(vUv.y, uBars) + step(1.0 - uBars, vUv.y);
      c = mix(c, vec3(0.0), bars);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`
};

/* GTAO with a pre-pass that only sees opaque, depth-writing geometry */
class SoftGTAOPass extends GTAOPass {
  constructor(scene, camera, w, h) {
    super(scene || new THREE.Scene(), camera || new THREE.PerspectiveCamera(), w, h);
    this.enabled = !!(scene && camera);
  }
  bind(scene, camera) {
    this.scene = scene; this.camera = camera; this.enabled = true;
    this.gtaoMaterial.defines.PERSPECTIVE_CAMERA = camera.isPerspectiveCamera ? 1 : 0;
    this.gtaoMaterial.needsUpdate = true;
  }
  overrideVisibility() {
    const cache = this._visibilityCache;
    const cam = this.camera.position;
    this.scene.traverse((o) => {
      cache.set(o, o.visible);
      if (o.isPoints || o.isLine || o.isSprite) { o.visible = false; return; }
      const m = o.material;
      if (!m) return;
      // AO is a contact effect: past AO_FAR it is under a pixel at half resolution, so far
      // meshes (the far bank, impostor woods, ridges) stay out of the pre-pass entirely
      if (o.userData.impostor || o.userData.ridge || (o.layers && o.layers.mask === 2)) { o.visible = false; return; }
      // parts smaller than an AO texel (rod guides, beads, knots) add nothing to it
      if (o.visible && o.geometry && worldRadius(o) < AO_MIN) { o.visible = false; return; }
      if (o.visible && beyond(o, cam, AO_FAR)) { o.visible = false; return; }
      const mm = Array.isArray(m) ? m[0] : m;
      // water is drawn by its own shader (waves, normals) and must neither cast nor take AO
      if (!mm || mm.transparent || mm.alphaTest > 0 || mm.depthWrite === false || mm.side === THREE.BackSide || o.userData.noAO || o.userData.water || (mm.isShaderMaterial && mm.uniforms && (mm.uniforms.uWave || mm.uniforms.uDeep))) o.visible = false;
    });
  }
}

/* ---------- distance culling ----------
   Small static things (a cell of merged pebbles, a crate, a far bucket) are dropped beyond
   a set distance from the camera. cullBeyond(obj, metres) registers one; engine.render sets
   .visible before every frame, so the shadow, mirror and AO passes skip them as well. */
const AO_FAR = 32;
const CULL = new Set();
const _cs = new THREE.Sphere();
const _cb = new THREE.Box3();
function beyond(o, camPos, far) {
  const g = o.geometry;
  // a tile or a merged cell: its box is a far better bound than its sphere
  if (!o.isInstancedMesh && g && g.boundingBox && o.userData.terrain) return _cb.copy(g.boundingBox).applyMatrix4(o.matrixWorld).distanceToPoint(camPos) > far;
  let s = o.isInstancedMesh ? o.boundingSphere : null;
  if (!s) { if (!g) return false; if (!g.boundingSphere) g.computeBoundingSphere(); s = g.boundingSphere; }
  if (!s || s.radius === Infinity || isNaN(s.radius)) return false;
  _cs.copy(s).applyMatrix4(o.matrixWorld);
  return _cs.center.distanceTo(camPos) - _cs.radius > far;
}
const AO_MIN = 0.03;
function worldRadius(o) {
  const g = o.geometry;
  if (o.isInstancedMesh) return Infinity;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return g.boundingSphere ? g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() : Infinity;
}
/* Shadow casters smaller than about two shadow-map texels cast nothing you can see (a 2 k map
   over the ~56 m shadow box is 2.7 cm a texel); they sit out the shadow pass. */
const _noCast = [];
function trimCasters(scene, light) {
  const cam = light && light.shadow && light.shadow.camera;
  const texel = cam ? (cam.right - cam.left) / light.shadow.mapSize.x : 0.03;
  const min = texel * 1.0;
  scene.traverseVisible((o) => {
    if (o.castShadow && (o.isMesh || o.isLine) && o.geometry && !o.isInstancedMesh && worldRadius(o) < min) { o.castShadow = false; _noCast.push(o); }
  });
}
function restoreCasters() { for (const o of _noCast) o.castShadow = true; _noCast.length = 0; }
export function cullBeyond(obj, far) { obj.userData.cullFar = far; CULL.add(obj); return obj; }
function runCull(camPos) {
  for (const o of CULL) {
    let top = o; while (top.parent) top = top.parent;
    if (!top.isScene) { CULL.delete(o); continue; }       // left the scene: forget it
    o.visible = !beyond(o, camPos, o.userData.cullFar);
  }
}

/* ---------- renderer ---------- */

export function createEngine(canvas, qualityName = 'medium') {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const gpuProfile = detectGpuProfile(renderer);
  const initialQualityName = resolveQualityName(qualityName, gpuProfile);

  const engine = {
    renderer,
    quality: { ...(QUALITY[initialQualityName] || QUALITY.medium), gpuProfile },
    requestedQuality: qualityName,
    gpuProfile,
    width: 1, height: 1,
    composer: null, bloom: null, composite: null, grade: null, renderPass: null,
    pipTarget: null,
    time: 0,
    beforeRender: [],   // hooks: (renderer, scene, camera) => void
    extraPasses: [],    // passes that sit right after the scene render (the catch reveal)
    stats: { frames: 0, ms: 0, slow: 0, last: [] },
    staticShadowUpdatesLeft: 0
  };
  if (typeof window !== 'undefined') {
    window.__fida = window.__fida || {};
    window.__fida.gpuProfile = gpuProfile;
  }

  function buildComposer() {
    const q = engine.quality;
    updateTextureBudget(engine.gpuProfile, q);
    const softwareRenderer = !!(engine.gpuProfile && engine.gpuProfile.isSoftware);
    const coarseMobile = typeof window !== 'undefined'
      && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
      && Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 900;
    const rawDpr = window.devicePixelRatio || 1;
    const dprCap = q.name === 'low'
      ? (engine.gpuProfile && engine.gpuProfile.isSoftware ? (q.swiftPixelRatio || 0.85) : 1.0)
      : q.pixelRatio;
    const dpr = Math.min(coarseMobile ? Math.min(rawDpr, 1.75) : rawDpr, dprCap);
    renderer.setPixelRatio(dpr);
    const w = Math.max(2, Math.floor(engine.width * dpr));
    const h = Math.max(2, Math.floor(engine.height * dpr));
    if (engine.composer) engine.composer.dispose();
    engine.composer = null;
    engine.renderPass = null;
    engine.bloom = null;
    engine.composite = null;
    engine.grade = null;
    engine.atmos = null;
    renderer.shadowMap.enabled = q.shadows > 0 && !softwareRenderer;
    renderer.shadowMap.type = q.shadowSoft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
    engine.staticShadowUpdatesLeft = q.fastPath && renderer.shadowMap.enabled ? 1 : Number.POSITIVE_INFINITY;
    if (engine.pipTarget) {
      engine.pipTarget.dispose();
      engine.pipTarget = null;
    }
    if (engine.ao) { engine.ao.dispose && engine.ao.dispose(); engine.ao = null; }
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.fastPath ? 0 : q.msaa });
    const composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(1);
    composer.setSize(w, h);
    const rp = new RenderPass(null, null);
    composer.addPass(rp);
    /* ambient occlusion: the creases where things meet — a rock in the shallows, roots in the
       bank, the hull on the water line, a hand on a grip. Computed from opaque geometry only:
       foliage cards, water and the sky are left out of its pre-pass (as solid quads they would
       print black rectangles), so they neither cast nor receive it. Half resolution on medium. */
    const isHigh = q.name === 'high';
    if (!q.fastPath && q.ao > 0 && engine.aoEnabled !== false) {
      const aoScale = isHigh ? 0.56 : q.ao;
      const ao = new SoftGTAOPass(null, null, Math.max(2, Math.floor(w * aoScale)), Math.max(2, Math.floor(h * aoScale)));
      // Tight contact crevice radius & thin-rail thickness so rock seams, yacht stanchions and
      // tackle boxes sit grounded on the deck/bank without noisy dark halos or silhouette bleed
      ao.updateGtaoMaterial({
        radius: isHigh ? 0.34 : 0.38,
        distanceExponent: 1.85,
        thickness: isHigh ? 0.46 : 0.55,
        scale: 0.92,
        samples: isHigh ? 16 : 8,
        distanceFallOff: 0.92,
        screenSpaceRadius: false
      });
      ao.updatePdMaterial({
        lumaPhi: 7.5,
        depthPhi: 0.85,
        normalPhi: 3.6,
        radius: 4,
        rings: isHigh ? 3 : 2,
        samples: isHigh ? 12 : 8
      });
      ao.blendIntensity = isHigh ? 0.54 : 0.48;
      composer.addPass(ao);
      engine.ao = ao;
    }
    for (const p of engine.extraPasses) composer.addPass(p);
    if (!q.fastPath && !softwareRenderer) {
      const atmos = new ShaderPass(AtmosShader);
      atmos.uniforms.uAspect.value = w / h;
      atmos.uniforms.uSamples.value = q.name === 'low' ? 10 : q.name === 'medium' ? 14 : 24;
      composer.addPass(atmos);
      engine.atmos = atmos;
    }
    // High-tier twilight soft bloom (threshold ~ 1.08): wraps sunset golden ripples, specular water
    // glints, stone lanterns, and night-glow float tips in a velvety halo while keeping diffuse
    // white fish scales and xuan-paper surfaces (< 1.0) completely crisp and unblurred.
    let bloom = null;
    if (!q.fastPath && q.bloom) {
      const bloomStrength = isHigh ? 0.24 : 0.20;
      const bloomRadius = isHigh ? 0.62 : 0.50;
      const bloomThreshold = isHigh ? 1.08 : 1.48;
      bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(2, w >> 1), Math.max(2, h >> 1)), bloomStrength, bloomRadius, bloomThreshold);
      if (bloom.materialHighPass && bloom.materialHighPass.fragmentShader && !bloom.materialHighPass.userData._hdrSafe) {
        bloom.materialHighPass.fragmentShader = bloom.materialHighPass.fragmentShader.replace(
          'vec4 texel = texture2D( tDiffuse, vUv );',
          `vec4 texel = texture2D( tDiffuse, vUv );
          bvec3 _badB = bvec3(!(texel.r >= 0.0 && texel.r < 60000.0), !(texel.g >= 0.0 && texel.g < 60000.0), !(texel.b >= 0.0 && texel.b < 60000.0));
          texel.rgb = vec3(_badB.r ? 0.0 : texel.r, _badB.g ? 0.0 : texel.g, _badB.b ? 0.0 : texel.b);
          texel.rgb = mix(texel.rgb, 5.5 + 4.5 * (1.0 - exp(-max(texel.rgb - 5.5, vec3(0.0)) / 4.5)), step(vec3(5.5), texel.rgb));`
        );
        bloom.materialHighPass.userData._hdrSafe = true;
        bloom.materialHighPass.needsUpdate = true;
      }
      bloom.enabled = true;
      composer.addPass(bloom);
    }
    const composite = new ShaderPass(CompositeShader);
    composer.addPass(composite);
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    engine.composer = composer; engine.renderPass = rp; engine.bloom = bloom;
    engine.composite = composite; engine.grade = grade;
    grade.uniforms.uRes.value.set(w, h);
    grade.uniforms.uFilm.value = isHigh ? 1.0 : q.name === 'medium' ? 0.35 : 0.0;
    composite.uniforms.uAspect.value = w / h;
    engine.pipTarget = new THREE.WebGLRenderTarget(q.pip, q.pip, { type: THREE.HalfFloatType, samples: 0 });
    composite.uniforms.tPip.value = engine.pipTarget.texture;
  }

  engine.resize = () => {
    engine.width = canvas.clientWidth || window.innerWidth;
    engine.height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(engine.width, engine.height, false);
    buildComposer();
    bus.emit('resize', engine.width, engine.height);
  };

  engine.setQuality = (name) => {
    engine.requestedQuality = name;
    engine.quality = { ...(QUALITY[resolveQualityName(name, engine.gpuProfile)] || QUALITY.medium), gpuProfile: engine.gpuProfile };
    engine.resize();
    bus.emit('quality', engine.quality);
  };

  /* pip: { camera, center:[x,y], radius, prepare(), restore() } or null */
  /* Transmission (a lure's clear lip, soft plastic, the ice wall) makes three draw every opaque
     object a second time into a refraction buffer: one small clear part doubled the frame.
     Below 'high', low-transmission translucent plastics/organics stay solid & depth-sorted, while
     only true clear glass/lips (> 0.42) become high-opacity depth-writing transparent. */
  const swapped = new WeakSet();
  function swapOneTransmission(o) {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (!m || !(m.transmission > 0) || swapped.has(m)) continue;
      swapped.add(m);
      if (m._origTransparent === undefined) m._origTransparent = !!m.transparent;
      const t = m.transmission;
      m.transmission = 0;
      if (t <= 0.42) {
        if (!m._origTransparent) {
          m.transparent = false;
          m.opacity = 1;
          m.depthWrite = true;
        }
        m.roughness = Math.max(0.08, (m.roughness || 0.25) * 0.9);
      } else {
        m.transparent = true;
        m.opacity = Math.max(0.72, Math.min(m.opacity, 1 - t * 0.28));
        m.depthWrite = true;
      }
      m.needsUpdate = true;
    }
  }
  function noTransmission(scene) {
    if (engine.quality.transmission) return;
    scene.traverseVisible(swapOneTransmission);
  }
  engine.noTransmissionAll = (root) => {
    if (engine.quality.transmission || !root) return;
    root.traverse(swapOneTransmission);
  };
  let transTick = 0, lastTransScene = null;
  engine.render = (scene, camera, pip = null) => {
    // layer 2 (small things the water mirror skips) is seen by every other view
    camera.layers.enable(2);
    if (pip && pip.camera) pip.camera.layers.enable(2);
    runCull(camera.position);
    if (scene !== lastTransScene || (transTick++ % 12) === 0) {
      lastTransScene = scene;
      noTransmission(scene);
    }
    const fastPath = !!(engine.quality && engine.quality.fastPath);
    const wantShadow = !!(renderer.shadowMap.enabled
      && renderer.shadowMap.needsUpdate
      && (!fastPath || engine.staticShadowUpdatesLeft > 0));
    // before the hooks: run hooks & PIP with shadowMap.needsUpdate held off so only the main pass draws shadows once
    renderer.shadowMap.needsUpdate = false;
    for (const hook of engine.beforeRender) hook(renderer, scene, camera);
    const comp = engine.composite ? engine.composite.uniforms : null;
    if (pip && comp && engine.pipTarget) {
      if (pip.prepare) pip.prepare();
      renderer.setRenderTarget(engine.pipTarget);
      renderer.clear();
      renderer.render(scene, pip.camera);
      renderer.setRenderTarget(null);
      if (pip.restore) pip.restore();
      comp.uPip.value.set(pip.center[0], pip.center[1], pip.radius, 1);
    } else if (comp) {
      comp.uPip.value.w = 0;
    }
    if (wantShadow) {
      if (!scene.userData.sun || scene.userData.sun.parent !== scene) scene.userData.sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow) || null;
      trimCasters(scene, scene.userData.sun);
      renderer.shadowMap.needsUpdate = true;
      if (fastPath && Number.isFinite(engine.staticShadowUpdatesLeft)) engine.staticShadowUpdatesLeft = Math.max(0, engine.staticShadowUpdatesLeft - 1);
    }
    if (engine.renderPass) {
      engine.renderPass.scene = scene;
      engine.renderPass.camera = camera;
    }
    if (engine.ao) {
      if (engine.ao.camera !== camera || engine.ao.scene !== scene) engine.ao.bind(scene, camera);
    }
    if (engine.atmos) {
      const au = engine.atmos.uniforms;
      engine.atmos.enabled = (au.uSunOn.value > 0.002 || au.uFlare.value > 0.002 || au.uRain.value > 0.002);
    }
    if (engine.grade) engine.grade.uniforms.uTime.value = engine.time;
    if (engine.composer) engine.composer.render();
    else renderer.render(scene, camera);
    if (wantShadow) restoreCasters();
  };

  engine.sample = (ms) => {
    const s = engine.stats;
    s.frames++; s.ms += ms; if (ms > 32) s.slow++;
    s.last.push(ms); if (s.last.length > 240) s.last.shift();
  };

  window.addEventListener('resize', engine.resize);
  if (typeof window !== 'undefined' && window.visualViewport) {
    window.visualViewport.addEventListener('resize', engine.resize);
  }
  engine.resize();
  return engine;
}

/* ---------- input ---------- */

export function createInput(target) {
  const coarseMedia = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
  const input = {
    x: 0, y: 0,            // pixels
    nx: 0, ny: 0,          // -1..1, y up
    down: false, right: false,
    pressed: false, released: false, rightPressed: false, rightReleased: false,
    dx: 0, dy: 0, wheel: 0,
    keys: new Set(), keyPressed: new Set(),
    downTime: 0,
    touch: !!(coarseMedia && coarseMedia.matches),
    gestureLock: false,    // true during 2-finger pinch / pan so single-touch cast never misfires
    canvasTouchAt: -99,    // timestamp of last direct single-finger press on canvas
    lock: false            // true while a dialog owns the pointer
  };
  const setTouchMode = (v) => {
    const next = !!v;
    if (input.touch !== next) {
      input.touch = next;
      bus.emit('touch-mode', next);
    }
  };
  if (coarseMedia && coarseMedia.addEventListener) {
    coarseMedia.addEventListener('change', (ev) => setTouchMode(ev.matches));
  }
  const touchPts = new Map();
  let primaryTouchId = null;

  const setPos = (e) => {
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) return;
    input.x = e.clientX - r.left; input.y = e.clientY - r.top;
    input.nx = (input.x / r.width) * 2 - 1;
    input.ny = -((input.y / r.height) * 2 - 1);
  };
  const syncMouseButtons = (buttons) => {
    if (input.lock) {
      if ((buttons & 1) === 0) input.down = false;
      if ((buttons & 2) === 0) input.right = false;
      return;
    }
    const wantLeft = (buttons & 1) !== 0;
    const wantRight = (buttons & 2) !== 0;
    if (wantLeft && !input.down) {
      input.down = true;
      input.pressed = true;
      input.downTime = performance.now();
    } else if (!wantLeft && input.down) {
      input.down = false;
      input.released = true;
    }
    if (wantRight && !input.right) {
      input.right = true;
      input.rightPressed = true;
    } else if (!wantRight && input.right) {
      input.right = false;
      input.rightReleased = true;
    }
  };
  target.addEventListener('pointerdown', (e) => {
    if (e.target !== target) return;
    if (e.pointerType === 'mouse') setTouchMode(false);
    else if (e.pointerType === 'touch' || e.pointerType === 'pen') setTouchMode(true);
    if (input.lock) return;
    if (e.pointerType === 'touch') {
      touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPts.size >= 2 || input.gestureLock) {
        // Multi-touch gesture on #gl canvas in progress: cancel any pending single-finger down without firing released
        input.down = false; input.pressed = false; input.released = false;
        primaryTouchId = null;
        return;
      }
      primaryTouchId = e.pointerId;
      input.canvasTouchAt = performance.now() * 0.001;
      setPos(e);
      input.down = true; input.pressed = true; input.downTime = performance.now();
    } else {
      setPos(e);
      const fallback = (input.down ? 1 : 0) | (input.right ? 2 : 0) | (e.button === 2 ? 2 : 1);
      syncMouseButtons((typeof e.buttons === 'number' && e.buttons !== 0) ? e.buttons : fallback);
    }
    try { target.setPointerCapture(e.pointerId); } catch (_) { /* old browsers */ }
  });
  target.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') setTouchMode(false);
    else if (e.pointerType === 'touch') {
      // Only track touch pointers that actually started on #gl canvas (never UI/joystick touches sliding over #gl)
      if (!touchPts.has(e.pointerId)) return;
      touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPts.size >= 2 || input.gestureLock) {
        input.down = false;
        return;
      }
      if (primaryTouchId !== null && e.pointerId !== primaryTouchId) return;
    }
    const px = input.x, py = input.y;
    setPos(e);
    if (e.pointerType === 'mouse' && typeof e.buttons === 'number') syncMouseButtons(e.buttons);
    if (input.down || input.right) { input.dx += input.x - px; input.dy += input.y - py; }
  });
  const releaseCanvasTouch = (e, emitRelease) => {
    const hadTouch = touchPts.delete(e.pointerId);
    if (input.gestureLock || (primaryTouchId !== null && e.pointerId !== primaryTouchId)) {
      if (touchPts.size === 0) primaryTouchId = null;
      return;
    }
    if (!hadTouch && primaryTouchId !== e.pointerId) return;
    primaryTouchId = null;
    if (input.down && emitRelease && !input.lock) input.released = true;
    input.down = false;
  };
  target.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') {
      releaseCanvasTouch(e, true);
      return;
    }
    if (e.pointerType === 'mouse' && typeof e.buttons === 'number') {
      const mask = (!e.isTrusted && e.buttons === 0)
        ? (((input.down ? 1 : 0) | (input.right ? 2 : 0)) & ~(e.button === 2 ? 2 : 1))
        : e.buttons;
      syncMouseButtons(mask);
    } else if (typeof e.buttons === 'number' && e.buttons !== 0) {
      syncMouseButtons(e.buttons);
    } else if (e.button === 2) {
      if (input.right && !input.lock) input.rightReleased = true;
      input.right = false;
    } else {
      if (input.down && !input.lock) input.released = true;
      input.down = false;
    }
  });
  const cancelCanvasPointer = (e) => {
    if (e.pointerType === 'touch') {
      releaseCanvasTouch(e, true);
      return;
    }
    if (input.down) { if (!input.lock) input.released = true; input.down = false; }
    if (input.right) { if (!input.lock) input.rightReleased = true; input.right = false; }
  };
  target.addEventListener('pointercancel', cancelCanvasPointer);
  target.addEventListener('lostpointercapture', (e) => {
    if (e.pointerType === 'touch' && touchPts.has(e.pointerId)) {
      releaseCanvasTouch(e, false);
    }
  });
  target.addEventListener('mousedown', (e) => {
    if (input.touch) return;
    setPos(e);
    const fallback = (input.down ? 1 : 0) | (input.right ? 2 : 0) | (e.button === 2 ? 2 : e.button === 0 ? 1 : 0);
    syncMouseButtons((typeof e.buttons === 'number' && e.buttons !== 0) ? e.buttons : fallback);
  });
  window.addEventListener('mouseup', (e) => {
    if (input.touch || typeof e.buttons !== 'number') return;
    const mask = (!e.isTrusted && e.buttons === 0)
      ? (((input.down ? 1 : 0) | (input.right ? 2 : 0)) & ~(e.button === 2 ? 2 : e.button === 0 ? 1 : 0))
      : e.buttons;
    syncMouseButtons(mask);
  });
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') setTouchMode(true);
    else if (e.pointerType === 'mouse' && input.touch) setTouchMode(false);
  }, { capture: true, passive: true });
  window.addEventListener('touchstart', () => {
    setTouchMode(true);
  }, { capture: true, passive: true });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && input.touch) setTouchMode(false);
  }, { passive: true });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener('wheel', (e) => { e.preventDefault(); input.wheel += Math.sign(e.deltaY); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (!input.keys.has(e.code)) input.keyPressed.add(e.code);
    input.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  const resetAllInput = () => {
    touchPts.clear();
    primaryTouchId = null;
    input.gestureLock = false;
    input.keys.clear();
    input.down = false;
    input.right = false;
  };
  window.addEventListener('blur', resetAllInput);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetAllInput();
    });
  }
  input.endFrame = () => {
    input.pressed = input.released = input.rightPressed = input.rightReleased = false;
    input.dx = input.dy = 0; input.wheel = 0; input.keyPressed.clear();
  };
  input.hit = (code) => input.keyPressed.has(code);
  return input;
}

/* ---------- texture loading ---------- */

const loader = new THREE.TextureLoader();
const baseCache = new Map();
const texCache = new Map();
export const TEX_ROOT = './assets_slimshi/tex/';
/* Photo-scanned CC0 surfaces (Poly Haven) stand in for the generated ones of the same role.
   ARM maps (AO, roughness, metalness in R, G, B) work as roughness maps because three reads G. */
const SCAN_ROOT = './assets_slimshi/scan/';
const SCAN = {
  'grass_albedo_slimshi.jpg': 'leafy_grass_diff', 'grass_normal_slimshi.jpg': 'leafy_grass_nor',
  'mud_albedo_slimshi.jpg': 'brown_mud_leaves_01_diff', 'mud_normal_slimshi.jpg': 'brown_mud_leaves_01_nor', 'mud_rough_slimshi.jpg': 'brown_mud_leaves_01_arm',
  'rock_albedo_slimshi.jpg': 'rock_face_03_diff', 'rock_normal_slimshi.jpg': 'rock_face_03_nor',
  'lakebed_albedo_slimshi.jpg': 'river_small_rocks_diff', 'lakebed_normal_slimshi.jpg': 'river_small_rocks_nor',
  'sand_albedo_slimshi.jpg': 'coast_sand_01_diff', 'sand_normal_slimshi.jpg': 'coast_sand_01_nor',
  'bark_albedo_slimshi.jpg': 'bark_willow_diff', 'bark_normal_slimshi.jpg': 'bark_willow_nor',
  'wood_albedo_slimshi.jpg': 'rough_wood_diff', 'wood_normal_slimshi.jpg': 'rough_wood_nor', 'wood_rough_slimshi.jpg': 'rough_wood_arm',
  'snow_albedo_slimshi.jpg': 'snow_02_diff', 'snow_normal_slimshi.jpg': 'snow_02_nor'
};
export const texUrl = (name) => (SCAN[name] ? SCAN_ROOT + SCAN[name] + '_slimshi.jpg' : (name.includes('/') ? name : TEX_ROOT + name));

/* One download per image; repeat variants share it, so nothing flashes black. */
export function tex(name, { repeat = 1, srgb = true, aniso = 8 } = {}) {
  const key = `${name}|${repeat}|${srgb}`;
  if (texCache.has(key)) return texCache.get(key);
  if (!baseCache.has(name)) {
    const b = loader.load(texUrl(name), () => { bus.emit('texture-loaded', name); for (const [k, t] of texCache) if (k.startsWith(name + '|')) t.needsUpdate = true; });
    baseCache.set(name, b);
  }
  const t = baseCache.get(name).clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.userData.requestedAniso = aniso;
  t.anisotropy = Math.min(aniso, textureBudget.anisoCap);
  t.generateMipmaps = !textureBudget.disableMipmaps;
  t.minFilter = textureBudget.disableMipmaps ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  // Texture.copy() marks a clone for upload; until the shared image arrives, don't
  if (!(t.image && t.image.width)) t.version = 0;
  // cached for the whole session: a swim being torn down must not free it (disposeTree checks)
  t.userData.shared = true;
  t.name = name;
  texCache.set(key, t);
  return t;
}

export function pbr(base, { repeat = 1, color = 0xffffff, roughness = 0.9, metalness = 0, normalScale = 1, rough = null, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color, roughness, metalness,
    map: tex(`${base}_albedo_slimshi.jpg`, { repeat }),
    normalMap: tex(`${base}_normal_slimshi.jpg`, { repeat, srgb: false }),
    ...rest
  });
  m.normalScale.set(normalScale, normalScale);
  if (rough) m.roughnessMap = tex(rough, { repeat, srgb: false });
  return m;
}

/* A tiny pool of reusable vectors so hot loops never allocate. */
export const V = Array.from({ length: 20 }, () => new THREE.Vector3());
