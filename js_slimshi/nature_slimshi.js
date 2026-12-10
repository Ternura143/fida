/* Nature kit: terrain material, instanced foliage with wind, trees, rocks, lily pads,
   distant ridges. Shared uniforms (time, wind, sun) are one object so every material
   sways and catches light together. */

import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, clamp, lerp, seeded, smooth } from './core_slimshi.js';
import { customTexRecord } from './customtex_slimshi.js';

/* Bind high-res riverbed_pebbles_sand_slimshi.jpg onto a terrain/ground material's underwater bed
   sampler when available, falling back cleanly to scanned river pebbles (dry_river_pebbles_diff_slimshi.jpg). */
export function bindRiverbedMap(mat) {
  if (!mat || !mat.userData || !mat.userData.u) return mat;
  const u = mat.userData.u;
  const targetU = u.tSBed || u.tBed;
  if (!targetU) return mat;
  const fallbackPebbles = tex('./assets_slimshi/scan/dry_river_pebbles_diff_slimshi.jpg');
  fallbackPebbles.userData.shared = true;
  targetU.value = fallbackPebbles;
  const rec = customTexRecord('riverbed_pebbles_sand_slimshi.jpg', { srgb: true, clampEdge: false });
  const apply = (t) => {
    t.userData.shared = true;
    targetU.value = t;
    mat.needsUpdate = true;
  };
  if (rec.loaded) apply(rec.tex);
  else if (!rec.failed) rec.clones.push(apply);
  return mat;
}

export const SHARED = {
  uTime: { value: 0 },
  uWind: { value: 0.6 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uWaterLevel: { value: 0 },
  uCaustic: { value: tex('caustics_slimshi.jpg', { srgb: false }) },
  // season weights (spring, summer, autumn, winter; they sum to 1) and the hour of day, written
  // by the game every frame so foliage, grass and ground follow the calendar and the morning frost
  uSeason: { value: new THREE.Vector4(1, 0, 0, 0) },
  uHour: { value: 9 },
  // 0..1: how wet the world is (rises in rain, dries after), set by fx
  uRainWet: { value: 0 }
};

export const simplex = new SimplexNoise({ random: seeded(7) });
export function fbm(x, z, oct = 4, lac = 2.0, gain = 0.5) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * simplex.noise(x * f, z * f); n += a; a *= gain; f *= lac; }
  return s / n;
}

// Module-level scratch vectors for zero-GC geometry & helper queries
const _NV0 = new THREE.Vector3();
const _NV1 = new THREE.Vector3();

/* Evaluate the 0..1 traveling wind-gust wave crest at world (x, z), matching foliageMaterial's
   spatial wave front so falling bamboo/willow leaves, surface drift, and morning mist surge in phase. */
export function gustAt(x, z, time = SHARED.uTime.value, wind = SHARED.uWind.value) {
  const travel = x * 0.062 + z * 0.041 - time * (0.78 + 0.46 * wind);
  const cross = -x * 0.027 + z * 0.048 - time * 0.43;
  const wA = 0.5 + 0.5 * Math.sin(travel);
  const wB = 0.5 + 0.5 * Math.sin(travel * 2.15 + 1.3 + Math.sin(cross) * 0.85);
  return Math.pow(wA, 1.75) * (0.55 + 0.45 * wB);
}

/* ---------- wet in the rain ----------
   Any lit material can be made to soak: it darkens and turns glossy as SHARED.uRainWet rises,
   most on faces that point up (a vertical face sheds water). makeWettable(material) chains
   onto whatever shader patch the material already has; finishSpot runs it over every swim. */
const WET_GLSL = /* glsl */`
  #ifndef FLAT_SHADED
  {
    vec3 rwN = inverseTransformDirection(normalize(vNormal), viewMatrix);
    float rw = uRainWet * (0.45 + 0.55 * smoothstep(-0.2, 0.8, rwN.y));
    diffuseColor.rgb *= 1.0 - 0.36 * rw;
    roughnessFactor = mix(roughnessFactor, 0.18, rw * 0.8);
  }
  #endif`;
function wetInject(sh) {
  if (!sh.fragmentShader.includes('#include <roughnessmap_fragment>')) return;
  sh.uniforms.uRainWet = SHARED.uRainWet;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n#define RAINWET 1\nuniform float uRainWet;')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + WET_GLSL);
}
export function makeWettable(m) {
  if (!m || m.userData.wet || !(m.isMeshStandardMaterial) || m.transparent || m.isShaderMaterial) return m;
  m.userData.wet = true;
  const base = m.onBeforeCompile, own = base !== THREE.Material.prototype.onBeforeCompile;
  const key = m.customProgramCacheKey;
  const ownKey = key !== THREE.Material.prototype.customProgramCacheKey;
  m.onBeforeCompile = own ? function (sh, r) { base.call(this, sh, r); wetInject(sh); } : wetInject;
  // keep the original key (its patch's identity) and mark the wet variant
  if (ownKey) m.customProgramCacheKey = function () { return key.call(this) + '|wet'; };
  else if (own) { const src = base.toString(); m.customProgramCacheKey = () => src + '|wet'; }
  m.needsUpdate = true;
  return m;
}

/* ---------- terrain ---------- */

export function terrainMaterial({ grassTint = 0xffffff, rockSlope = 0.55, sandBand = 0.0, wetBand = 0.6, repeat = 0.18, concrete = false, forest = null, rockBand = 0 } = {}) {
  const grass = tex(concrete ? 'concrete_albedo_slimshi.jpg' : 'grass_albedo_slimshi.jpg');
  const mat = new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95, metalness: 0, color: grassTint });
  const u = {
    tGrassN: { value: tex(concrete ? 'concrete_normal_slimshi.jpg' : 'grass_normal_slimshi.jpg', { srgb: false }) },
    tMud: { value: tex('mud_albedo_slimshi.jpg') }, tMudN: { value: tex('mud_normal_slimshi.jpg', { srgb: false }) },
    tRock: { value: tex('rock_albedo_slimshi.jpg') }, tRockN: { value: tex('rock_normal_slimshi.jpg', { srgb: false }) },
    tBed: { value: tex('lakebed_albedo_slimshi.jpg') }, tBedN: { value: tex('lakebed_normal_slimshi.jpg', { srgb: false }) },
    tSand: { value: tex('sand_albedo_slimshi.jpg') },
    uRepeat: { value: repeat }, uRockSlope: { value: rockSlope }, uSandBand: { value: sandBand }, uWetBand: { value: wetBand },
    uRockBand: { value: rockBand }, tForest: { value: forest ? forest.texture : null }, uForestRect: { value: forest ? forest.rect : new THREE.Vector4(0, 0, 1, 1) }, uForestOn: { value: forest ? 1 : 0 }
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uTime: SHARED.uTime, uWaterLevel: SHARED.uWaterLevel, uCaustic: SHARED.uCaustic, uSunDir: SHARED.uSunDir });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTW; varying vec3 vTN;
        uniform sampler2D tGrassN, tMud, tMudN, tRock, tRockN, tBed, tBedN, tSand, uCaustic;
        uniform float uRepeat, uRockSlope, uSandBand, uWetBand, uTime, uWaterLevel;
        uniform vec3 uSunDir;
        uniform sampler2D tForest; uniform vec4 uForestRect; uniform float uForestOn; uniform float uRockBand;
        float tvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(i + vec2(1,0), vec2(127.1, 311.7))) * 43758.5453);
          float c2 = fract(sin(dot(i + vec2(0,1), vec2(127.1, 311.7))) * 43758.5453), d = fract(sin(dot(i + vec2(1,1), vec2(127.1, 311.7))) * 43758.5453);
          return mix(mix(a, b, f.x), mix(c2, d, f.x), f.y); }
        float tW_g, tW_m, tW_r, tW_b, tW_s, tWet;
        vec2 tUv;`)
      .replace('#include <map_fragment>', `
        tUv = vTW.xz * uRepeat;
        float hAbove = vTW.y - uWaterLevel;
        float slope = 1.0 - clamp(vTN.y, 0.0, 1.0);
        float n = texture2D(tMud, tUv * 0.13).g;
        tW_r = smoothstep(uRockSlope - 0.12, uRockSlope + 0.05, slope + (n - 0.5) * 0.2);
        // a shore of bare rock up to a band above the water (a rocky coast), ragged at its top
        if (uRockBand > 0.0) tW_r = max(tW_r, 1.0 - smoothstep(uRockBand * 0.75, uRockBand, vTW.y - uWaterLevel + (n - 0.5) * uRockBand * 0.4));
        tW_b = 1.0 - smoothstep(-0.25, 0.05, hAbove);
        // the wet margin: a ragged band that follows the noise, not a clean stripe — a smooth
        // band of light mud at the waterline is what makes a far shore read as a painted line
        float bandTop = 0.55 + n * 0.9 + (tvn(vTW.xz * 0.09) - 0.5) * 0.6;
        tW_m = (1.0 - smoothstep(0.12, bandTop, hAbove)) * (1.0 - tW_b);
        tW_s = uSandBand > 0.0 ? (1.0 - smoothstep(0.0, uSandBand, abs(hAbove - 0.2))) : 0.0;
        tW_g = 1.0;
        vec3 cg = texture2D(map, tUv).rgb;
        vec3 cm = texture2D(tMud, tUv * 1.3).rgb;
        vec3 cr = texture2D(tRock, tUv * 0.7).rgb;
        vec3 cb = texture2D(tBed, tUv).rgb;
        vec3 cs = texture2D(tSand, tUv).rgb;
        vec3 c = cg;
        c = mix(c, cm, tW_m);
        c = mix(c, cs, tW_s);
        c = mix(c, cb, tW_b);
        c = mix(c, cr, tW_r * (1.0 - tW_b * 0.5));
        // large-scale variation so far slopes are never one flat colour: drier and greener
        // patches, and under woodland a dark floor of needles, leaf litter and shade
        float macro = tvn(vTW.xz * 0.011) * 0.6 + tvn(vTW.xz * 0.037) * 0.4;
        c *= mix(vec3(1.0), mix(vec3(1.06, 1.02, 0.86), vec3(0.78, 0.88, 0.72), macro), 1.0 - tW_b);
        if (uForestOn > 0.5) {
          vec2 fuv = (vTW.xz - uForestRect.xy) / uForestRect.zw;
          float fo = (fuv.x > 0.0 && fuv.x < 1.0 && fuv.y > 0.0 && fuv.y < 1.0) ? texture2D(tForest, fuv).r : 0.0;
          c = mix(c, c * vec3(0.42, 0.5, 0.34), fo * (1.0 - tW_b) * (1.0 - tW_r * 0.6));
        }
        // wet ground is dark and saturated: it should read as soaked earth at the edge, not
        // as a bright rim
        tWet = (1.0 - smoothstep(0.0, uWetBand * 1.6, hAbove + (n - 0.5) * 0.25)) * (1.0 - tW_b);
        c *= mix(1.0, 0.38, tWet);
        c = mix(c, c * vec3(0.8, 0.82, 0.72), tW_m * 0.5);
        if (hAbove < 0.0) {
          float depth = -hAbove;
          float ca = texture2D(uCaustic, vTW.xz * 0.21 + vec2(uTime * 0.03, uTime * 0.021)).r;
          float cb2 = texture2D(uCaustic, vTW.xz * 0.17 - vec2(uTime * 0.025, -uTime * 0.017)).r;
          float caus = smoothstep(0.14, 0.82, min(ca, cb2)) * smoothstep(0.02, 0.28, depth) * exp(-depth * 0.78) * clamp(uSunDir.y * 3.0, 0.0, 1.0);
          c *= 1.0 + vec3(0.52, 0.60, 0.54) * caus;
          // Keep shallow shoals (0 ~ 1.2 m) crisp so riverbed pebbles & sand read clearly under ripples,
          // darkening gradually into deep olive-teal silt beyond 1.5 m
          c = mix(c, c * vec3(0.68, 0.74, 0.62), smoothstep(0.35, 1.8, depth) * 0.55);
          c *= mix(vec3(1.0), vec3(0.55, 0.78, 0.72), clamp((depth - 0.6) * 0.38, 0.0, 1.0));
        }
        diffuseColor.rgb *= c;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.35, tWet * 0.9);`)
      .replace('#include <normal_fragment_maps>', `
        // a second, much finer normal pass: at a few metres the one tile reads as a repeat,
        // with detail in the bump the ground keeps its texture all the way out
        float dRep = uRepeat * 5.5;
        vec2 dUv = vTW.xz * dRep;
        vec3 dg = texture2D(tGrassN, dUv).xyz * 2.0 - 1.0;
        vec3 dRock = texture2D(tRockN, dUv * 0.8 + 0.37).xyz * 2.0 - 1.0;
        vec3 dDetail = mix(dg, dRock, tW_r);
        vec3 ng = texture2D(tGrassN, tUv).xyz * 2.0 - 1.0;
        vec3 nm = texture2D(tMudN, tUv * 1.3).xyz * 2.0 - 1.0;
        vec3 nr = texture2D(tRockN, tUv * 0.7).xyz * 2.0 - 1.0;
        vec3 nb = texture2D(tBedN, tUv).xyz * 2.0 - 1.0;
        vec3 tn = ng;
        tn = mix(tn, nm, tW_m); tn = mix(tn, nb, tW_b); tn = mix(tn, nr, tW_r);
        // detail fades with distance so it never shimmers
        float dFade = 1.0 - smoothstep(14.0, 55.0, length(cameraPosition - vTW));
        tn = normalize(mix(tn, normalize(tn + dDetail * vec3(0.75, 0.75, 0.35)), dFade * 0.55));
        vec3 wN = normalize(vTN);
        vec3 wT = normalize(cross(vec3(0.0, 0.0, 1.0), wN));
        vec3 wB = normalize(cross(wN, wT));
        vec3 pert = normalize(wT * tn.x * 0.9 + wB * tn.y * 0.9 + wN * tn.z);
        normal = normalize((viewMatrix * vec4(pert, 0.0)).xyz);`);
  };
  mat.userData.u = u;          // so disposeTree finds the forest mask
  mat.customProgramCacheKey = () => 'terrain' + (concrete ? 'c' : 'g') + (forest ? 'f' : '');
  return mat;
}

/* A few centimetres of lumps and hollows right at the waterline only: on a smooth bank the
   water plane cut the ground along a ruler-straight line; with these the edge wanders in and
   out like a real one. Nothing changes more than half a metre above or below the water. */
export function shoreLumps(x, y, z) {
  const d = Math.abs(y);
  if (d > 0.5) return y;
  const n = simplex.noise(x * 0.9, z * 0.9) * 0.6 + simplex.noise(x * 2.7 + 7.1, z * 2.7) * 0.3 + simplex.noise(x * 0.23, z * 0.23) * 0.5;
  return y + n * 0.075 * (1 - d / 0.5);
}
export function buildTerrain(heightFn, { x0, z0, w, h, res = 2, material, shore = true }) {
  const nx = Math.round(w / res), nz = Math.round(h / res);
  const geo = new THREE.PlaneGeometry(w, h, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate(x0 + w / 2, 0, z0 + h / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = heightFn(x, z); p.setY(i, shore ? shoreLumps(x, y, z) : y); }
  geo.computeVertexNormals();
  // small patches stay one mesh; big ones are tiled so culling can drop what is out of view
  if (nx * nz < 6000) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.userData.terrain = true;
    return mesh;
  }
  return terrainTiles(geo, nx, nz, material, nx * nz);
}

/* One terrain, drawn as 4 x 4 tiles in grid-index space (fine tiles at the centre, wide ones
   outside) that share one vertex buffer: what is behind the camera is culled, and the AO and
   mirror passes only touch the tiles near them. cellsX/Z: quads along each axis of the grid
   (the index buffer is row-major, two triangles per quad). */
export function terrainTiles(g, cellsX, cellsZ, material, cells = 0, T = 4) {
  const src = g.index.array;
  const lists = Array.from({ length: T * T }, () => []);
  for (let q = 0, k = 0; q < cellsX * cellsZ; q++, k += 6) {
    const i = q % cellsX, j = (q / cellsX) | 0;
    const t = Math.min(T - 1, (j * T / cellsZ) | 0) * T + Math.min(T - 1, (i * T / cellsX) | 0);
    const L = lists[t];
    for (let c = 0; c < 6; c++) L.push(src[k + c]);
  }
  const group = new THREE.Group();
  group.userData.terrain = true; group.userData.cells = cells;
  for (const L of lists) {
    if (!L.length) continue;
    const tg = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) tg.setAttribute(name, g.attributes[name]);
    tg.setIndex(new THREE.BufferAttribute(new Uint32Array(L), 1));
    // bounds of this tile's own vertices (not the whole shared buffer)
    const p = g.attributes.position, bb = new THREE.Box3();
    for (let k = 0; k < L.length; k++) bb.expandByPoint(_NV0.fromBufferAttribute(p, L[k]));
    tg.boundingBox = bb; tg.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(tg, material);
    mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.terrain = true;
    group.add(mesh);
  }
  return group;
}

/* ---------- the season ----------
   One vec4 of weights (spring, summer, autumn, winter) and the hour of the day drive every
   plant and the ground. The shift is a colour and a density, not a filter: in spring the new
   leaf is yellow-green and some trees carry blossom, in summer the canopy is deep and even,
   in autumn each tree turns at its own pace into ochre, rust or red, in winter most of the
   broadleaf is gone and what hangs on is brown. Conifers barely move. */
export const SEASON_GLSL = /* glsl */`
uniform vec4 uSeason; uniform float uHour;
float seaHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/* smooth value noise: winter thins a crown in soft, leaf-cluster sized gaps, not square bites */
float seaNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), f.x), mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), f.x), f.y); }
/* a leaf colour for one plant: h is that plant's own 0..1 number, so a wood turns unevenly */
vec3 seasonLeaf(vec3 c, float h) {
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  // spring: new growth, lighter and yellower; a few trees in blossom
  vec3 spring = mix(c, vec3(lum) * vec3(1.18, 1.28, 0.62), 0.5);
  float bloom = smoothstep(0.84, 0.97, h);
  spring = mix(spring, vec3(lum) * vec3(1.9, 1.5, 1.65), bloom * 0.75);
  // summer: the reference, a touch deeper
  vec3 summer = c * vec3(0.95, 1.02, 0.92);
  // autumn: ochre through rust to red, each tree at its own point in the turn
  float turn = smoothstep(0.15, 0.95, h);
  vec3 autumnC = mix(vec3(1.55, 1.05, 0.34), vec3(1.5, 0.52, 0.26), turn);
  vec3 autumn = mix(c, vec3(lum) * autumnC, 0.35 + turn * 0.6);
  // winter: what is left is dry brown
  vec3 winter = mix(c, vec3(lum) * vec3(1.25, 0.95, 0.65), 0.85) * 0.8;
  return spring * uSeason.x + summer * uSeason.y + autumn * uSeason.z + winter * uSeason.w;
}
/* conifers: a little blue-grey in winter, new tips in spring, otherwise unchanged */
vec3 seasonNeedle(vec3 c, float h) {
  vec3 winter = mix(c, vec3(dot(c, vec3(0.33))) * vec3(0.86, 0.95, 1.04), 0.4);
  vec3 spring = c * vec3(1.06, 1.1, 0.96);
  return spring * uSeason.x + c * (uSeason.y + uSeason.z) + winter * uSeason.w;
}
/* grass and reeds: green, then straw, then dead brown under frost */
vec3 seasonGrass(vec3 c, float h) {
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  vec3 spring = mix(c, vec3(lum) * vec3(1.1, 1.3, 0.7), 0.45);
  vec3 autumn = mix(c, vec3(lum) * vec3(1.45, 1.18, 0.56), 0.55 + h * 0.3);
  vec3 winter = mix(c, vec3(lum) * vec3(1.3, 1.02, 0.66), 0.8) * 0.82;
  return spring * uSeason.x + c * uSeason.y + autumn * uSeason.z + winter * uSeason.w;
}
/* how much hoar frost is on a surface: winter, early, and gone by the middle of the day */
float frostAmount() {
  return uSeason.w * smoothstep(9.5, 7.0, uHour) * smoothstep(3.5, 5.5, uHour);
}
`;

/* ---------- foliage materials ---------- */

/* Wind-swayed alpha-card material. Geometry carries aSway (0 at the root, 1 at the tip).
   Back-lit cards glow a little, as leaves do against the sun. */
export function foliageMaterial(map, { color = 0xffffff, sway = 0.25, translucency = 0.35, roughness = 0.8, alphaTest = 0.45, hang = false, vertexColors = false, snow = 0, leaf = null } = {}) {
  // what kind of plant this is, for the season: cards with a picture are broadleaf unless the
  // caller says otherwise; bare vertex-coloured geometry is grass, reeds and ferns
  // grass and reed cards are grass whatever their picture: as 'broadleaf' they lost their
  // blades in winter in square bites and read as dark blocks
  const kind = leaf || (map ? (/grass_card|reed_card/.test(map.name || '') ? 'grass' : 'broadleaf') : 'grass');
  const mat = new THREE.MeshStandardMaterial(map ? {
    map, color, roughness, metalness: 0, alphaTest, side: THREE.DoubleSide, alphaToCoverage: true
  } : { color, roughness, metalness: 0, side: THREE.DoubleSide, vertexColors });
  const inject = (sh) => {
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uWind = SHARED.uWind;
    sh.uniforms.uSunDir = SHARED.uSunDir; sh.uniforms.uSunCol = SHARED.uSunCol;
    sh.uniforms.uSwayAmt = { value: sway }; sh.uniforms.uTrans = { value: translucency };
    sh.uniforms.uSeason = SHARED.uSeason; sh.uniforms.uHour = SHARED.uHour;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aSway; uniform float uTime, uWind, uSwayAmt;
        varying float vPlantH; varying float vLeafT;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ipos = vec3(0.0);
        #ifdef USE_INSTANCING
          ipos = instanceMatrix[3].xyz;
        #endif
        vec3 wp0 = (modelMatrix * vec4(ipos + transformed, 1.0)).xyz;
        // one number per plant (from where it stands), so a wood turns tree by tree
        vPlantH = fract(sin(dot(floor(ipos.xz * 4.0 + 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        vLeafT = aSway;
        // Traveling Wind Gust Wave: sweeping spatial wave front + cross-eddy phase lag across banks & reed beds
        float ph = dot(wp0.xz, vec2(0.21, 0.29)) + vPlantH * 2.4;
        float gustTravel = dot(wp0.xz, vec2(0.062, 0.041)) - uTime * (0.78 + 0.46 * uWind);
        float gustCross = dot(wp0.xz, vec2(-0.027, 0.048)) - uTime * 0.43;
        float gWaveA = 0.5 + 0.5 * sin(gustTravel);
        float gWaveB = 0.5 + 0.5 * sin(gustTravel * 2.15 + 1.3 + sin(gustCross) * 0.85);
        float gustCrest = pow(gWaveA, 1.75) * (0.55 + 0.45 * gWaveB);
        float gust = 0.42 + 0.96 * gustCrest;
        float s = aSway * aSway * uSwayAmt * uWind * gust;
        float flutter = (0.20 + 0.32 * gustCrest) * sin(uTime * 4.35 + ph * 2.6 + vPlantH * 6.28318);
        transformed.x += (gustCrest * 0.48 + sin(uTime * 1.62 + ph) * 0.68 + flutter) * s;
        transformed.z += (gustCrest * 0.32 + cos(uTime * 1.31 + ph * 1.28) * 0.50 + flutter * 0.45) * s;
        ${hang ? 'transformed.y += abs(sin(uTime * 1.62 + ph)) * s * 0.16;' : ''}`);
    if (sh.fragmentShader.includes('#include <emissivemap_fragment>')) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 uSunDir, uSunCol; uniform float uTrans;
          varying float vPlantH; varying float vLeafT;
          ${SEASON_GLSL}`)
        .replace('#include <alphatest_fragment>', `
          ${kind === 'broadleaf' ? `{
            // winter strips the crown: most leaves are simply not there any more, and the
            // last of them hang on at the ends of the branches
            float gone = uSeason.w * (0.82 - 0.25 * vLeafT) + uSeason.z * 0.12 * step(0.75, vPlantH);
            float nz = seaNoise(vMapUv * 7.0 + vPlantH * 13.0) * 0.65 + seaNoise(vMapUv * 19.0 + vPlantH * 5.0) * 0.35;
            diffuseColor.a *= smoothstep(gone - 0.06, gone + 0.06, nz);
          }` : ''}
          #include <alphatest_fragment>`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          diffuseColor.rgb = ${kind === 'evergreen' ? 'seasonNeedle' : kind === 'grass' ? 'seasonGrass' : 'seasonLeaf'}(diffuseColor.rgb, vPlantH);
          ${kind === 'grass' ? `{
            // hoar frost on the blades on a winter morning
            float fr = frostAmount() * smoothstep(0.2, 0.9, vLeafT);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), fr * 0.55);
          }` : ''}
          ${snow > 0 ? `{
            // snow lies on the faces that point up; seen from below the branches stay dark
            vec3 wn = inverseTransformDirection(normal, viewMatrix);
            float sn = smoothstep(0.05, 0.55, wn.y) * ${snow.toFixed(2)};
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97), sn);
          }` : ''}
          {
            vec3 vdir = normalize(vViewPosition);
            vec3 sdir = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
            float back = pow(max(dot(vdir, sdir), 0.0), 4.0);
            totalEmissiveRadiance += diffuseColor.rgb * uSunCol * back * uTrans * clamp(uSunDir.y * 4.0, 0.0, 1.0);
          }`);
    }
  };
  mat.onBeforeCompile = inject;
  mat.customProgramCacheKey = () => `foliage-${hang}-${!!map}-${snow}-${kind}`;
  const depth = new THREE.MeshDepthMaterial(map ? { depthPacking: THREE.RGBADepthPacking, map, alphaTest } : { depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uWind = SHARED.uWind; sh.uniforms.uSwayAmt = { value: sway };
    sh.uniforms.uSeason = SHARED.uSeason;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aSway; uniform float uTime, uWind, uSwayAmt;
        varying float vPlantH; varying float vLeafT;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ipos = vec3(0.0);
        #ifdef USE_INSTANCING
          ipos = instanceMatrix[3].xyz;
        #endif
        vec3 wp0 = (modelMatrix * vec4(ipos + transformed, 1.0)).xyz;
        vPlantH = fract(sin(dot(floor(ipos.xz * 4.0 + 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        vLeafT = aSway;
        float ph = dot(wp0.xz, vec2(0.21, 0.29)) + vPlantH * 2.4;
        float gustTravel = dot(wp0.xz, vec2(0.062, 0.041)) - uTime * (0.78 + 0.46 * uWind);
        float gustCross = dot(wp0.xz, vec2(-0.027, 0.048)) - uTime * 0.43;
        float gWaveA = 0.5 + 0.5 * sin(gustTravel);
        float gWaveB = 0.5 + 0.5 * sin(gustTravel * 2.15 + 1.3 + sin(gustCross) * 0.85);
        float gustCrest = pow(gWaveA, 1.75) * (0.55 + 0.45 * gWaveB);
        float gust = 0.42 + 0.96 * gustCrest;
        float s = aSway * aSway * uSwayAmt * uWind * gust;
        float flutter = (0.20 + 0.32 * gustCrest) * sin(uTime * 4.35 + ph * 2.6 + vPlantH * 6.28318);
        transformed.x += (gustCrest * 0.48 + sin(uTime * 1.62 + ph) * 0.68 + flutter) * s;
        transformed.z += (gustCrest * 0.32 + cos(uTime * 1.31 + ph * 1.28) * 0.50 + flutter * 0.45) * s;
        ${hang ? 'transformed.y += abs(sin(uTime * 1.62 + ph)) * s * 0.16;' : ''}`);
    if (kind === 'broadleaf' && sh.fragmentShader.includes('#include <alphatest_fragment>')) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vPlantH; varying float vLeafT; uniform vec4 uSeason;
          float seaHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float seaNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), f.x), mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
        .replace('#include <alphatest_fragment>', `
          {
            float gone = uSeason.w * (0.82 - 0.25 * vLeafT) + uSeason.z * 0.12 * step(0.75, vPlantH);
            float nz = seaNoise(vMapUv * 7.0 + vPlantH * 13.0) * 0.65 + seaNoise(vMapUv * 19.0 + vPlantH * 5.0) * 0.35;
            diffuseColor.a *= smoothstep(gone - 0.06, gone + 0.06, nz);
          }
          #include <alphatest_fragment>`);
    }
  };
  depth.customProgramCacheKey = () => `foliage-depth-${hang}-${!!map}-${kind}`;
  return { mat, depth };
}

/* A card: a vertical quad, rooted at y=0, with aSway rising to 1 at the top.
   crossed = number of planes rotated around the vertical axis. */
export function cardGeometry(w, h, crossed = 2, { hang = false, bend = 0 } = {}) {
  const parts = [];
  for (let i = 0; i < crossed; i++) {
    const g = new THREE.PlaneGeometry(w, h, 1, 4);
    g.translate(0, hang ? -h / 2 : h / 2, 0);
    const p = g.attributes.position;
    const sway = new Float32Array(p.count);
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      const t = hang ? -y / h : y / h;
      sway[k] = t;
      if (bend) p.setZ(k, p.getZ(k) + bend * t * t);
    }
    g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    g.rotateY((i / crossed) * Math.PI);
    // normals point up and out so cards shade like a soft volume, not flat paper
    const nrm = g.attributes.normal;
    for (let k = 0; k < nrm.count; k++) {
      const x = p.getX(k), z = p.getZ(k);
      _NV0.set(x * 0.6, 1.0, z * 0.6).normalize();
      nrm.setXYZ(k, _NV0.x, _NV0.y, _NV0.z);
    }
    parts.push(g);
  }
  return mergeGeometries(parts);
}

/* layer 1 holds ground clutter (grass and the like) that the water mirror skips */
export const DETAIL_LAYER = 1;
export function scatterInstances(geo, material, depthMat, points, { castShadow = true, receiveShadow = true, detail = !castShadow, tint = 0 } = {}) {
  const m = new THREE.InstancedMesh(geo, material, Math.max(1, points.length));
  if (detail) m.layers.set(DETAIL_LAYER);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const rnd = seeded(points.length * 7 + 3);
  points.forEach((pt, i) => {
    o.position.set(pt.x, pt.y, pt.z);
    o.rotation.set(pt.rx || 0, pt.ry || 0, pt.rz || 0);
    o.scale.setScalar(pt.s || 1);
    if (pt.sy) o.scale.y = pt.sy * (pt.s || 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    // every instance gets its own shade: a bed of one colour is the clearest tell that
    // these are copies of one model however good the model is
    if (tint || pt.tint) {
      const k = pt.tint || tint;
      const b = 1 + (rnd() - 0.5) * k;
      const warm = (rnd() - 0.5) * k * 0.5;
      c.setRGB(b + warm * 0.5, b, b - warm * 0.5);
      m.setColorAt(i, c);
    }
  });
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.count = points.length;
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = castShadow; m.receiveShadow = receiveShadow;
  if (depthMat) m.customDepthMaterial = depthMat;
  m.computeBoundingSphere();
  // finishSpot splits big scatters into sectors and swaps far instances to a light model
  m.userData.scatter = true;
  if (geo.boundingSphere && geo.boundingSphere.radius * (points.reduce((a, p) => a + (p.s || 1), 0) / Math.max(1, points.length)) < 0.6) m.userData.smallScatter = true;
  return m;
}

/* Sample points over an area, keeping those that pass the test. */
export function samplePoints(count, area, test, rng = Math.random, tries = 8) {
  const out = [];
  for (let i = 0; i < count * tries && out.length < count; i++) {
    const x = area.x + rng() * area.w, z = area.z + rng() * area.h;
    const r = test(x, z, rng);
    if (r) out.push({ x, z, ...r });
  }
  return out;
}

/* ---------- blade clumps (reeds and grass seen up close) ----------
   A clump is a few tufts, each with its own root and outward lean; every blade tapers to a
   point, carries a folded V cross-section rather than a flat ribbon, and has its own colour.
   aSway rises from root to tip. Blades are spread into tufts so the silhouette is open at the
   top and dense at the foot, the way a real stand of reeds thins into the light. */
export function bladeClump({ seed = 1, blades = 24, radius = 0.25, hMin = 1.2, hMax = 2.4, wBase = 0.022,
  green = [0.24, 0.36, 0.14], tip = [0.46, 0.52, 0.24], dry = [0.58, 0.5, 0.3], dryShare = 0.2, plumes = 0, lean = 0.35, segs = 7,
  tufts = 0 } = {}) {
  const rng = seeded(seed);
  const pos = [], col = [], sw = [], nor = [], idx = [];
  let base = 0;
  const addBlade = (x0, z0, H, W, dirA, bend, cBase, cTip, { fold = 0, foldAt = 0.75 } = {}) => {
    const twist = (rng() - 0.5) * 1.4;
    // every blade gets its own tint, so a bed never reads as one colour
    const jit = 0.78 + rng() * 0.44, warm = (rng() - 0.5) * 0.14;
    const shade0 = 1;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      // some blades break over near the top and hang: a bed of identical upright ribbons is
      // the single thing that makes grass look like a decal
      const over = fold > 0 && t > foldAt ? (t - foldAt) / (1 - foldAt) : 0;
      const off = bend * t * t * H + over * over * fold * H;
      const cx = x0 + Math.cos(dirA) * off, cz = z0 + Math.sin(dirA) * off;
      const y = H * t * (1 - bend * 0.25 * t) - over * over * fold * H * 0.8;
      // a blade tapers to a point: wide at the foot, closed at the tip
      const w = W * Math.pow(1 - t, 0.72) * (1 - 0.85 * t * t) + 0.0008;
      const a = dirA + Math.PI / 2 + twist * t;
      const ox = Math.cos(a) * w, oz = Math.sin(a) * w;
      // the fold: the two edges sit a little below the ridge, so the section is a V and the
      // blade catches light along its length instead of reading as one flat plane
      const crease = w * 0.55;
      pos.push(cx - ox, y - crease, cz - oz, cx, y, cz, cx + ox, y - crease, cz + oz);
      const c = [0, 1, 2].map((k) => Math.pow(Math.max(0.02, (cBase[k] + (cTip[k] - cBase[k]) * t) * jit + (k === 0 ? warm : k === 2 ? -warm : 0)), 2.2));
      const shade = (0.34 + 0.66 * t - over * 0.12) * shade0;
      col.push(c[0] * shade * 0.84, c[1] * shade * 0.84, c[2] * shade * 0.84,
        c[0] * shade, c[1] * shade, c[2] * shade,
        c[0] * shade * 0.8, c[1] * shade * 0.8, c[2] * shade * 0.8);
      sw.push(t, t, t);
      const nx = Math.cos(dirA) * 0.45, nz = Math.sin(dirA) * 0.45;
      nor.push(nx, 0.6, nz, nx * 0.6, 0.95, nz * 0.6, nx, 0.6, nz);
      if (i < segs) {
        const b = base + i * 3;
        idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3);      // left half
        idx.push(b + 1, b + 2, b + 4, b + 2, b + 5, b + 4);  // right half
      }
    }
    base += (segs + 1) * 3;
  };
  // tufts: a few roots inside the clump, each blade leaning out from its own root
  const nT = tufts || Math.max(2, Math.round(blades / 7));
  const roots = [];
  for (let k = 0; k < nT; k++) {
    const r = Math.sqrt(rng()) * radius * 0.85, a = rng() * Math.PI * 2;
    roots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, a, tall: 0.75 + rng() * 0.35 });
  }
  for (let i = 0; i < blades; i++) {
    const root = roots[i % nT];
    const ra = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * radius * 0.30;
    const x0 = root.x + Math.cos(ra) * rr, z0 = root.z + Math.sin(ra) * rr;
    const H = (hMin + rng() * (hMax - hMin)) * root.tall;
    // lean away from the tuft's own root, so the tuft opens like a vase
    const dirA = Math.atan2(z0 - root.z, x0 - root.x) + (rng() - 0.5) * 1.3;
    const isDry = rng() < dryShare;
    const foldIt = rng() < 0.26;
    // a dead blade keeps some green at its foot, so a dry patch reads as old stems in a
    // stand of reeds, not as a scatter of pale sticks
    const dBase = [0, 1, 2].map((k) => lerp(green[k], dry[k] * 0.78, 0.6));
    addBlade(x0, z0, H, wBase * (0.6 + rng() * 0.7), dirA, lean * (0.25 + rng() * 0.9),
      isDry ? dBase : green, isDry ? dry : tip,
      foldIt ? { fold: 0.3 + rng() * 0.55, foldAt: 0.5 + rng() * 0.3 } : {});
  }
  for (let i = 0; i < plumes; i++) {
    const r = Math.sqrt(rng()) * radius * 0.7, a = rng() * Math.PI * 2;
    const H = hMax * (1.0 + rng() * 0.15);
    const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
    const dirA = rng() * Math.PI * 2;
    addBlade(x0, z0, H, 0.006, dirA, 0.12, [0.42, 0.4, 0.24], [0.5, 0.46, 0.3]);
    // the seed head: a fan of short brown strands hanging from the top
    const tx = x0 + Math.cos(dirA) * 0.12 * H, tz = z0 + Math.sin(dirA) * 0.12 * H, ty = H * 0.97;
    for (let k = 0; k < 16; k++) {
      const b = base;
      const aa = rng() * Math.PI * 2, L = 0.10 + rng() * 0.18;
      const ex = tx + Math.cos(aa) * L * 0.4, ez = tz + Math.sin(aa) * L * 0.4, ey = ty - L;
      const px = Math.cos(aa + 1.57) * 0.012, pz = Math.sin(aa + 1.57) * 0.012;
      pos.push(tx - px, ty, tz - pz, tx + px, ty, tz + pz, ex, ey, ez);
      const v = 0.18 + rng() * 0.1;
      for (let q = 0; q < 3; q++) { col.push(v * 1.5, v, v * 0.4); sw.push(1); nor.push(0, 1, 0); }
      idx.push(b, b + 1, b + 2);
      base += 3;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.userData.lodKind = 'blades';
  return g;
}

/* ---------- trees ---------- */

const barkMat = () => {
  const m = new THREE.MeshStandardMaterial({
    map: tex('bark_albedo_slimshi.jpg'), normalMap: tex('bark_normal_slimshi.jpg', { srgb: false }), roughness: 0.95
  });
  m.normalScale.set(1.2, 1.2);
  return m;
};

function tubeAlong(points, r0, r1, radial = 7, { flare = 0 } = {}) {
  // a trunk starts a metre under the ground (so a tree on a slope never shows its cut end)
  // and flares out where it meets the soil, the way a real bole spreads into its roots
  if (flare) points = [points[0].clone().add(new THREE.Vector3(0, -1.0, 0)), ...points];
  const curve = new THREE.CatmullRomCurve3(points);
  const segs = Math.max(4, points.length * 4) + (flare ? 4 : 0);
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  // taper: scale each ring around the curve
  const p = g.attributes.position;
  const ring = radial + 1;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, _NV1);
    let r = lerp(r0, r1, t);
    if (flare) r *= 1 + flare * smooth(0.7, -0.05, _NV1.y) * (_NV1.y > -0.3 ? 1 : 0.8);
    for (let j = 0; j < ring; j++) {
      const k = i * ring + j;
      _NV0.set(p.getX(k), p.getY(k), p.getZ(k)).sub(_NV1);
      // root buttresses: five lobes round the foot of the trunk
      const lobe = flare ? 1 + 0.35 * smooth(0.5, 0.0, _NV1.y) * Math.max(0, Math.cos(Math.atan2(_NV0.z, _NV0.x) * 5 + 0.7)) : 1;
      _NV0.multiplyScalar(r * lobe).add(_NV1);
      p.setXYZ(k, _NV0.x, _NV0.y, _NV0.z);
    }
  }
  g.computeVertexNormals();
  const sway = new Float32Array(p.count);
  for (let k = 0; k < p.count; k++) sway[k] = clamp(p.getY(k) / 14, 0, 1) * 0.15;
  g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  return g;
}

function addSway(g, fn) {
  const p = g.attributes.position;
  const s = g.attributes.aSway ? g.attributes.aSway.array : new Float32Array(p.count);
  for (let k = 0; k < p.count; k++) s[k] = fn(p.getX(k), p.getY(k), p.getZ(k), s[k]);
  g.setAttribute('aSway', new THREE.BufferAttribute(s, 1));
  return g;
}

export function willowTemplate(seed = 1) {
  const rng = seeded(seed * 13 + 5);
  const trunkH = 3.2 + rng() * 1.2;
  const lean = (rng() - 0.5) * 0.6;
  const trunk = tubeAlong([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.3, trunkH * 0.4, 0.1),
    new THREE.Vector3(lean * 0.8, trunkH * 0.8, -0.1), new THREE.Vector3(lean, trunkH, 0)
  ], 0.42, 0.24, 9, { flare: 0.7 });
  const woods = [trunk];
  const cards = [];
  const top = new THREE.Vector3(lean, trunkH, 0);
  const nb = 6 + Math.floor(rng() * 3);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + rng() * 0.6;
    const L = 2.5 + rng() * 1.8;
    const up = 1.2 + rng() * 1.6;
    const tip = new THREE.Vector3(top.x + Math.cos(a) * L, top.y + up, top.z + Math.sin(a) * L);
    const mid = top.clone().lerp(tip, 0.5); mid.y += 0.6;
    woods.push(tubeAlong([top.clone(), mid, tip], 0.2, 0.05, 6));
    // hanging strands along the outer half of each branch and around the crown
    const nStr = 26;
    for (let k = 0; k < nStr; k++) {
      const t = 0.35 + rng() * 0.75;
      const at = top.clone().lerp(tip, Math.min(t, 1));
      at.x += (rng() - 0.5) * 1.6; at.z += (rng() - 0.5) * 1.6; at.y += 0.3 + rng() * 0.5;
      const len = 2.6 + rng() * 2.6;
      const g = cardGeometry(0.9 + rng() * 0.4, len, 1, { hang: true });
      g.rotateY(rng() * Math.PI);
      g.translate(at.x, at.y, at.z);
      cards.push(g);
    }
  }
  const leafGeo = mergeGeometries(cards);
  // the crown moves as a whole a little, on top of each strand's swing
  addSway(leafGeo, (x, y, z, s) => Math.min(1.4, s + 0.12));
  return { wood: mergeGeometries(woods.map((g) => { g.deleteAttribute('uv'); return g; }).map((g) => g)), leaves: leafGeo, kind: 'willow' };
}

export function broadleafTemplate(seed = 1, { height = 7, crown = 3.2, cards: cardCount = 120, branches = 6 } = {}) {
  const rng = seeded(seed * 31 + 2);
  const H = height * (0.8 + rng() * 0.4);
  const lean0 = (rng() - 0.5) * 0.5;
  const trunk = tubeAlong([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean0 * 0.4, H * 0.30, 0),
    new THREE.Vector3(lean0 * 0.8, H * 0.55, (rng() - 0.5) * 0.3), new THREE.Vector3(lean0, H * 0.68, 0)
  ], 0.34, 0.13, 8, { flare: 0.65 });
  const woods = [trunk];
  const cards = [];
  const top = new THREE.Vector3(lean0, H * 0.68, 0);
  const center = top.clone().add(new THREE.Vector3(0, crown * 0.35, 0));
  // real limbs: each leaves the trunk, forks once, and ends inside its own leaf mass
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * Math.PI * 2 + (rng() - 0.5) * 0.7;
    const L = crown * (0.55 + rng() * 0.5), up = crown * (0.1 + rng() * 0.55);
    const tip = new THREE.Vector3(top.x + Math.cos(a) * L, top.y + up, top.z + Math.sin(a) * L);
    const mid = top.clone().lerp(tip, 0.55); mid.y += crown * 0.18;
    woods.push(tubeAlong([top.clone(), mid, tip], 0.11, 0.035, 5));
    // a fork
    const fk = tip.clone().lerp(mid, 0.35);
    const tip2 = fk.clone().add(new THREE.Vector3(Math.cos(a + 0.9) * L * 0.4, crown * 0.22, Math.sin(a + 0.9) * L * 0.4));
    woods.push(tubeAlong([fk, tip2], 0.05, 0.02, 4));
    // leaves fill a ball around the limb's outer half, with a hanging skirt at its edge
    const mass = tip.clone().lerp(mid, 0.25);
    const per = Math.max(6, Math.round(cardCount / branches * 0.8));
    for (let k = 0; k < per; k++) {
      const v = rng(), th = rng() * Math.PI * 2, ph = Math.acos(2 * v - 1);
      const rr = crown * 0.36 * (0.45 + rng() * 0.6);
      const p = new THREE.Vector3(Math.sin(ph) * Math.cos(th) * rr, Math.cos(ph) * rr * 0.72, Math.sin(ph) * Math.sin(th) * rr).add(mass);
      const sc = (1.1 + rng() * 0.9) * Math.sqrt(120 / cardCount);
      const g = new THREE.PlaneGeometry(sc, sc);
      if (rng() < 0.45) g.rotateY(rng() * Math.PI);
      g.rotateX((rng() - 0.5) * 1.1); g.rotateZ((rng() - 0.5) * 0.9);
      g.translate(p.x, p.y, p.z);
      addSway(g, (x, y) => 0.38 + clamp((y - H * 0.5) / (crown * 2), 0, 1) * 0.35);
      cards.push(g);
    }
    // the skirt: leaves hanging below the limb tip, so the crown has a soft underside
    for (let k = 0; k < Math.max(2, Math.round(per * 0.25)); k++) {
      const rr = crown * (0.22 + rng() * 0.16);
      const aa = rng() * Math.PI * 2;
      const p = new THREE.Vector3(mass.x + Math.cos(aa) * rr, mass.y - crown * (0.22 + rng() * 0.3), mass.z + Math.sin(aa) * rr);
      const sc = (0.8 + rng() * 0.6) * Math.sqrt(120 / cardCount);
      const g = new THREE.PlaneGeometry(sc, sc);
      g.rotateX((rng() - 0.5) * 0.9); g.rotateY(rng() * Math.PI);
      g.translate(p.x, p.y, p.z);
      addSway(g, (x, y) => 0.3 + clamp((y - H * 0.4) / (crown * 2), 0, 1) * 0.35);
      cards.push(g);
    }
  }
  // and a crown cap over the trunk so no card is ever seen edge-on from straight below
  for (let i = 0; i < Math.max(4, Math.round(cardCount * 0.12)); i++) {
    const rr = crown * rng() * 0.4, aa = rng() * Math.PI * 2;
    const p = new THREE.Vector3(center.x + Math.cos(aa) * rr, center.y + crown * (0.25 + rng() * 0.2), center.z + Math.sin(aa) * rr);
    const sc = (1.0 + rng() * 0.8) * Math.sqrt(120 / cardCount);
    const g = new THREE.PlaneGeometry(sc, sc);
    g.rotateX(-Math.PI / 2 + (rng() - 0.5) * 0.9); g.rotateZ(rng() * Math.PI);
    g.translate(p.x, p.y, p.z);
    addSway(g, (x, y) => 0.3 + clamp((y - H * 0.5) / (crown * 2), 0, 1) * 0.35);
    cards.push(g);
  }
  return { wood: mergeGeometries(woods.map((g) => { g.deleteAttribute('uv'); return g; })), leaves: mergeGeometries(cards), kind: 'broadleaf' };
}

export function pineTemplate(seed = 1, { height = 11 } = {}) {
  const rng = seeded(seed * 17 + 9);
  const H = height * (0.8 + rng() * 0.45);
  // a spruce: one straight stem, a few bare lower branches, then tiers of drooping fronds
  const trunk = tubeAlong([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3((rng() - 0.5) * 0.2, H * 0.45, 0), new THREE.Vector3(0, H, 0)
  ], 0.30, 0.03, 7, { flare: 0.6 });
  const woods = [trunk];
  const cards = [];
  const tiers = 11;
  for (let l = 0; l < tiers; l++) {
    const t = l / (tiers - 1);
    const y = H * (0.20 + t * 0.76);
    const R = (1 - t) * H * 0.26 + 0.25;
    const droop = 0.22 + t * 0.15;
    // the whorl's main branches, visible between the fronds
    const nBr = 7;
    for (let b = 0; b < nBr; b++) {
      const a = (b / nBr) * Math.PI * 2 + l * 0.7 + rng() * 0.3;
      const tip = new THREE.Vector3(Math.cos(a) * R * 0.85, y - R * droop * 0.5, Math.sin(a) * R * 0.85);
      if (l > 1) woods.push(tubeAlong([new THREE.Vector3(0, y, 0), tip], 0.035, 0.012, 4));
      // fronds per branch: a flat spray plus two steep ones, so the whorl has mass from
      // every angle — a horizontal card alone disappears when you look along it
      for (let k = 0; k < 3; k++) {
        const Rr = Math.max(R, H * 0.07);
        const w = Rr * (1.15 + rng() * 0.4), d = Rr * (0.8 + rng() * 0.35);
        const tilt = k === 0 ? -Math.PI / 2 + 0.12 + rng() * 0.2 : (k === 1 ? -1.05 : 0.95) + (rng() - 0.5) * 0.25;
        const g = new THREE.PlaneGeometry(w, d, 3, 2);
        g.translate(w * 0.45, 0, 0);
        const pp = g.attributes.position;
        for (let q = 0; q < pp.count; q++) {
          const x = pp.getX(q) / w;
          pp.setY(q, pp.getY(q) - x * x * Rr * (droop + 0.1));
        }
        g.rotateX(tilt);
        g.rotateY(a + k * 0.42 + (rng() - 0.5) * 0.3);
        g.translate(0, y + (rng() - 0.5) * 0.18, 0);
        const nn = g.attributes.normal;
        for (let q = 0; q < nn.count; q++) {
          const px = pp.getX(q), pz = pp.getZ(q);
          _NV0.set(px * 0.3, 0.7, pz * 0.3).normalize();
          nn.setXYZ(q, _NV0.x, _NV0.y, _NV0.z);
        }
        addSway(g, (x, yy, z) => 0.12 + clamp(yy / H, 0, 1) * 0.35);
        cards.push(g);
      }
    }
  }
  // a leader: two upright fronds at the tip so the silhouette ends in a point, not a hole
  for (let k = 0; k < 4; k++) {
    const g = new THREE.PlaneGeometry(0.5, H * 0.12, 1, 2);
    g.translate(0, H * 0.06, 0);
    g.rotateY(k * Math.PI / 2 + 0.4);
    g.translate(0, H * 0.92, 0);
    addSway(g, (x, y) => 0.3 + clamp(y / H, 0, 1) * 0.4);
    cards.push(g);
  }
  return { wood: mergeGeometries(woods.map((g) => { g.deleteAttribute('uv'); return g; })), leaves: mergeGeometries(cards), kind: 'pine' };
}

/* Build a forest of one template: two instanced meshes (wood and leaves). */
export function forest(template, leafMat, points, woodMaterial = null, { shadow = true } = {}) {
  const group = new THREE.Group();
  const wm = woodMaterial || barkMat();
  // wood has no uv after merge cleanup; give it a cheap planar uv so the bark map shows
  const g = template.wood;
  if (!g.attributes.uv) {
    const p = g.attributes.position;
    const uv = new Float32Array(p.count * 2);
    for (let k = 0; k < p.count; k++) { uv[k * 2] = Math.atan2(p.getZ(k), p.getX(k)) * 0.6; uv[k * 2 + 1] = p.getY(k) * 0.5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  g.userData.lodKind = 'wood'; template.leaves.userData.lodKind = 'leaves';
  const wood = scatterInstances(g, wm, null, points, { castShadow: shadow, detail: false });
  // per-tree hue and a little scale spread: a plantation of one green is the clearest tell
  const leaves = scatterInstances(template.leaves, leafMat.mat, leafMat.depth, points, { castShadow: shadow, detail: false, tint: 0.22 });
  group.add(wood, leaves);
  return group;
}

/* ---------- rocks ---------- */

export function rockGeometry(seed = 1, detail = 3) {
  const rng = seeded(seed);
  // the icosahedron comes unindexed (every face its own vertices), which shades flat and
  // reads as low-poly; weld it first so normals smooth across faces
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const p = g.attributes.position;
  const sx = 0.8 + rng() * 0.6, sy = 0.45 + rng() * 0.35, sz = 0.8 + rng() * 0.6;
  const off = rng() * 100;
  for (let i = 0; i < p.count; i++) {
    _NV0.set(p.getX(i), p.getY(i), p.getZ(i));
    const n = fbm(_NV0.x * 1.3 + off, _NV0.z * 1.3 + _NV0.y * 0.7, 4) * 0.28 + fbm(_NV0.x * 4 + off, _NV0.y * 4, 2) * 0.06;
    _NV0.multiplyScalar(1 + n);
    _NV0.x *= sx; _NV0.y *= sy; _NV0.z *= sz;
    if (_NV0.y < -0.1) _NV0.y *= 0.4;     // flat-ish underside that sits in the ground
    p.setXYZ(i, _NV0.x, _NV0.y, _NV0.z);
  }
  g.computeVertexNormals();
  // planar uv for the rock texture
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.5 + p.getY(i) * 0.25, p.getZ(i) * 0.5 + p.getY(i) * 0.3);
  return g;
}

export function rockMaterial(tint = 0xffffff) {
  const m = new THREE.MeshStandardMaterial({
    color: tint, map: tex('rock_albedo_slimshi.jpg'), normalMap: tex('rock_normal_slimshi.jpg', { srgb: false }), roughness: 0.92
  });
  m.normalScale.set(1.4, 1.4);
  return m;
}

/* ---------- lily pads and lotus ---------- */

export function lilyPads(points) {
  const map = tex('lotus_leaf_slimshi.png');
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  // a pad is a disc with a V cut from the rim to the stem, and it curls up at the edges
  const g = new THREE.CircleGeometry(0.5, 34, 0.16, Math.PI * 2 - 0.32);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) / 0.5;
    // the rim lifts: a shallow cup with a raised lip, and the notch edges curl over
    const a = Math.atan2(z, x);
    const nearNotch = Math.exp(-Math.pow((Math.abs(a) - Math.PI) / 0.35, 2));
    p.setY(i, r * r * 0.07 + Math.pow(r, 5) * 0.06 * (1 + nearNotch * 1.4));
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getZ(i) + 0.5);
  const mat = new THREE.MeshPhysicalMaterial({ map, alphaTest: 0.5, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
  // lily pads follow the year: they come up late in spring, are green all summer, yellow and
  // tatter in autumn, and have died back to nothing by winter
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSeason = SHARED.uSeason; sh.uniforms.uHour = SHARED.uHour;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vPadH; uniform vec4 uSeason;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ipos = vec3(0.0);
        #ifdef USE_INSTANCING
          ipos = instanceMatrix[3].xyz;
        #endif
        vPadH = fract(sin(dot(floor(ipos.xz * 8.0 + 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        transformed *= mix(1.0, 0.55, uSeason.z * 0.4 + uSeason.x * 0.5 * step(vPadH, 0.5));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vPadH;
        ${SEASON_GLSL}`)
      .replace('#include <alphatest_fragment>', `
        if (vPadH < uSeason.w * 0.95 + uSeason.z * 0.3) discard;
        #include <alphatest_fragment>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        diffuseColor.rgb = seasonGrass(diffuseColor.rgb, vPadH);`);
  };
  mat.customProgramCacheKey = () => 'lilypad-season';
  const m = scatterInstances(g, mat, null, points, { castShadow: false });
  return m;
}

export function lotusFlower(color = 0xf2a6b8) {
  const group = new THREE.Group();
  const petalMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.05 });
  const petal = new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  petal.scale(0.9, 1.9, 0.35);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(petal, petalMat);
      const a = (i / n) * Math.PI * 2 + ring * 0.3;
      m.position.set(Math.cos(a) * 0.04, 0.02, Math.sin(a) * 0.04);
      m.rotation.set(0, -a + Math.PI / 2, 0);
      m.rotateX(ring ? 0.9 : 0.4);
      group.add(m);
    }
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xe2c24a, roughness: 0.6 }));
  core.position.y = 0.05;
  group.add(core);
  return group;
}

export { smooth, clamp, seeded, lerp };

/* A forest-density mask over a rect: woods gather in hollows and on the shady (north)
   slopes, thin out on ridges and steep rock, and stop at the water. The same samples place the
   trees and darken the ground under them. Scene textures can share these immutable CPU arrays. */
export function sampleForestMask(heightFn, rect, { res = 256, water = 0, seed = 0 } = {}) {
  const [x0, z0, w, h] = rect;
  const data = new Uint8Array(res * res * 4);
  const vals = new Float32Array(res * res);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = x0 + (i + 0.5) / res * w, z = z0 + (j + 0.5) / res * h;
    const y = heightFn(x, z);
    const e = 2;
    const dx = (heightFn(x + e, z) - heightFn(x - e, z)) / (2 * e), dz = (heightFn(x, z + e) - heightFn(x, z - e)) / (2 * e);
    const slope = Math.hypot(dx, dz);
    // patchy woods from noise, more on north-facing (+z down-slope is south here: dz > 0 faces north)
    // woods at two scales: broad stands, broken by smaller clearings and rides
    let v = fbm(x * 0.0045 + seed, z * 0.0045 - seed, 4) * 1.5 + 0.78;
    v -= Math.max(0, fbm(x * 0.021 - seed, z * 0.021 + seed, 3)) * 0.55;
    v += clamp(dz * 0.8, -0.2, 0.25);
    v -= Math.max(0, slope - 1.1) * 1.1;                        // too steep: bare rock
    v *= smooth(water + 0.6, water + 3, y);                     // not in the water or on the beach
    v = smooth(0.2, 0.62, v);
    vals[j * res + i] = v;
    const k = (j * res + i) * 4;
    data[k] = data[k + 1] = data[k + 2] = Math.round(v * 255); data[k + 3] = 255;
  }
  return {
    data, res, rect,
    at(x, z) {
      const i = Math.floor((x - x0) / w * res), j = Math.floor((z - z0) / h * res);
      if (i < 0 || j < 0 || i >= res || j >= res) return 0;
      return vals[j * res + i];
    }
  };
}

export function forestMaskTexture({ data, res, rect, at }) {
  const texture = new THREE.DataTexture(data, res, res);
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return { texture, rect: new THREE.Vector4(...rect), at };
}

export function forestMask(heightFn, rect, options) {
  return forestMaskTexture(sampleForestMask(heightFn, rect, options));
}

const ambientLifeGeoCache = new Map();
const ambientLifeMatCache = new Map();
function ambientGeo(key, make) {
  if (!ambientLifeGeoCache.has(key)) {
    const g = make();
    g.userData = g.userData || {};
    g.userData.shared = true;
    ambientLifeGeoCache.set(key, g);
  }
  return ambientLifeGeoCache.get(key);
}
function ambientMat(key, make) {
  if (!ambientLifeMatCache.has(key)) {
    const m = make();
    const mats = Array.isArray(m) ? m : [m];
    for (const it of mats) {
      if (!it) continue;
      it.userData = it.userData || {};
      it.userData.shared = true;
      if (it.map) {
        it.map.userData = it.map.userData || {};
        it.map.userData.shared = true;
      }
    }
    ambientLifeMatCache.set(key, m);
  }
  return ambientLifeMatCache.get(key);
}

function ambientCanvasTex(key, w, h, draw) {
  if (ambientLifeMatCache.has(`tex:${key}`)) return ambientLifeMatCache.get(`tex:${key}`);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  ambientLifeMatCache.set(`tex:${key}`, t);
  return t;
}

export function createButterflyCluster({ count = 8, radius = 2.8, seed = 11, height = 0.9 } = {}) {
  const rng = seeded(seed * 19 + 7);
  const root = new THREE.Group();
  const butterflies = [];
  const bodyGeo = ambientGeo('butterfly-body', () => {
    const g = new THREE.CapsuleGeometry(0.008, 0.045, 3, 6);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const wingTex = ambientCanvasTex('butterfly-wing', 256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#f8cb4f');
    grad.addColorStop(0.45, '#ec7a48');
    grad.addColorStop(1, '#30231d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.7);
    ctx.quadraticCurveTo(w * 0.12, h * 0.08, w * 0.66, h * 0.14);
    ctx.quadraticCurveTo(w * 0.98, h * 0.2, w * 0.9, h * 0.58);
    ctx.quadraticCurveTo(w * 0.76, h * 0.98, w * 0.26, h * 0.88);
    ctx.quadraticCurveTo(w * 0.04, h * 0.84, w * 0.06, h * 0.7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,18,14,0.68)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,220,0.78)';
    ctx.beginPath(); ctx.arc(w * 0.55, h * 0.42, h * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.42, h * 0.68, h * 0.06, 0, Math.PI * 2); ctx.fill();
  });
  const foreWingGeo = ambientGeo('butterfly-forewing', () => new THREE.PlaneGeometry(0.16, 0.1, 1, 3));
  const hindWingGeo = ambientGeo('butterfly-hindwing', () => new THREE.PlaneGeometry(0.12, 0.085, 1, 3));
  const bodyMat = ambientMat('butterfly-body-mat', () => new THREE.MeshPhysicalMaterial({
    color: 0x3d2c20, roughness: 0.55, clearcoat: 0.36
  }));
  const wingMat = ambientMat('butterfly-wing-mat', () => {
    const m = new THREE.MeshPhysicalMaterial({
      map: wingTex, transparent: true, alphaTest: 0.08, roughness: 0.48,
      clearcoat: 0.64, side: THREE.DoubleSide
    });
    m.forceSinglePass = true;
    return m;
  });
  for (let i = 0; i < count; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    b.add(body);
    const wingRoots = [];
    for (const s of [-1, 1]) {
      for (const desc of [
        { geo: foreWingGeo, x: 0.055, y: 0.018, z: 0.004, hind: false },
        { geo: hindWingGeo, x: 0.044, y: -0.006, z: -0.01, hind: true }
      ]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.008, desc.y, desc.z);
        const wing = new THREE.Mesh(desc.geo, wingMat);
        wing.position.x = s * desc.x;
        if (s < 0) wing.rotation.y = Math.PI;
        pivot.add(wing);
        b.add(pivot);
        wingRoots.push({ pivot, side: s, hind: desc.hind });
      }
    }
    b.scale.setScalar(0.52 + rng() * 0.26);
    root.add(b);
    butterflies.push({
      mesh: b,
      wingRoots,
      ang: rng() * Math.PI * 2,
      r: radius * (0.25 + rng() * 0.9),
      y: height + (rng() - 0.5) * 0.55,
      sp: 0.22 + rng() * 0.24,
      bob: rng() * Math.PI * 2,
      flap: rng() * Math.PI * 2
    });
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return {
    group: root,
    items: butterflies,
    update(dt, time) {
      for (let i = 0; i < butterflies.length; i++) {
        const bf = butterflies[i];
        bf.ang += dt * bf.sp;
        const drift = Math.sin(time * 0.42 + bf.bob) * 0.25;
        const x = Math.cos(bf.ang) * (bf.r + drift);
        const z = Math.sin(bf.ang * 0.82 + bf.bob) * (bf.r * 0.7);
        const y = bf.y + Math.sin(time * 2.1 + bf.bob) * 0.08 + Math.cos(time * 1.15 + bf.bob) * 0.04;
        bf.mesh.position.set(x, y, z);
        bf.mesh.rotation.y = Math.atan2(Math.cos(bf.ang), -Math.sin(bf.ang * 0.82 + bf.bob));
        bf.mesh.rotation.z = Math.sin(time * 1.3 + bf.bob) * 0.12;
        const flap = Math.sin(time * (12.5 + bf.sp * 9) + bf.flap);
        for (let k = 0; k < bf.wingRoots.length; k++) {
          const wr = bf.wingRoots[k];
          wr.pivot.rotation.z = wr.side * flap * (wr.hind ? 0.72 : 0.96);
          wr.pivot.rotation.y = wr.side * (wr.hind ? 0.22 : 0.14);
        }
      }
    }
  };
}

const FIREFLY_CLUSTER_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uAlpha;
varying float vGlow;
varying float vWarm;
void main() {
  float t = uTime;
  float ph = aSeed.x * 6.2831853;
  vec3 wp = position;
  wp.x += sin(t * (0.62 + aSeed.y * 0.38) + ph) * (0.28 + aSeed.z * 0.44);
  wp.z += cos(t * (0.54 + aSeed.z * 0.32) + ph * 1.3) * (0.22 + aSeed.y * 0.38);
  wp.y += sin(t * (1.3 + aSeed.w * 0.8) + ph * 2.0) * 0.14 + cos(t * 0.55 + ph) * 0.08;
  float cyc = fract(t * (0.14 + aSeed.z * 0.12) + aSeed.x);
  float pulse = smoothstep(0.03, 0.22, cyc) * (1.0 - smoothstep(0.44, 0.88, cyc));
  vGlow = (0.08 + 0.92 * pow(pulse, 1.2)) * uAlpha;
  vWarm = aSeed.w;
  vec4 mv = modelViewMatrix * vec4(wp, 1.0);
  gl_PointSize = clamp((0.05 + 0.03 * aSeed.y) * 880.0 / max(1.0, -mv.z), 2.0, 24.0);
  gl_Position = projectionMatrix * mv;
}`;

const FIREFLY_CLUSTER_FRAG = /* glsl */`
varying float vGlow;
varying float vWarm;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float halo = pow(max(0.0, 1.0 - r), 2.8);
  float core = exp(-r * r * 14.0);
  float a = (halo * 0.62 + core * 0.96) * vGlow;
  vec3 warm = mix(vec3(1.35, 1.9, 0.42), vec3(1.96, 1.62, 0.34), vWarm);
  vec3 col = mix(warm, vec3(2.28, 2.48, 1.1), core * 0.72);
  gl_FragColor = vec4(col * a, a);
}`;

export function createFireflyCloud({ count = 28, radius = 2.6, seed = 23, height = 0.9 } = {}) {
  const rng = seeded(seed * 29 + 3);
  const pos = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * radius;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = height + (rng() - 0.5) * 0.65;
    pos[i * 3 + 2] = Math.sin(a) * r;
    meta[i * 4] = rng();
    meta[i * 4 + 1] = rng();
    meta[i * 4 + 2] = rng();
    meta[i * 4 + 3] = rng();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(meta, 4));
  const uniforms = { uTime: { value: 0 }, uAlpha: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FIREFLY_CLUSTER_VERT,
    fragmentShader: FIREFLY_CLUSTER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  mat.userData.shared = true;
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 7.1;
  points.userData.noAO = true;
  return {
    group: points,
    uniforms,
    update(dt, time, alpha = 1) {
      void dt;
      uniforms.uTime.value = time;
      uniforms.uAlpha.value = alpha;
    }
  };
}

export function createShoreBirdFlock({ count = 5, radius = 12, height = 7.5, seed = 41, color = 0xf3f1ea } = {}) {
  const rng = seeded(seed * 37 + 5);
  const root = new THREE.Group();
  const birds = [];
  const bodyGeo = ambientGeo('shorebird-body', () => {
    const g = new THREE.CapsuleGeometry(0.055, 0.22, 4, 8);
    g.scale(0.68, 0.82, 1.55);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const wingGeo = ambientGeo('shorebird-wing', () => {
    const g = new THREE.CapsuleGeometry(0.032, 0.26, 4, 8);
    g.scale(0.35, 0.9, 1.9);
    return g;
  });
  const bodyMat = ambientMat(`shorebird-body-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.86 }));
  const wingMat = ambientMat('shorebird-wing-mat', () => new THREE.MeshStandardMaterial({ color: 0xe7e1d8, roughness: 0.88 }));
  const beakMat = ambientMat('shorebird-beak-mat', () => new THREE.MeshStandardMaterial({ color: 0xcda247, roughness: 0.54 }));
  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    bird.add(body);
    const head = new THREE.Mesh(ambientGeo('shorebird-head', () => new THREE.SphereGeometry(0.05, 14, 12)), bodyMat);
    head.position.set(0, 0.015, 0.17);
    bird.add(head);
    const beak = new THREE.Mesh(ambientGeo('shorebird-beak', () => {
      const g = new THREE.ConeGeometry(0.012, 0.09, 6);
      g.rotateX(Math.PI / 2);
      return g;
    }), beakMat);
    beak.position.z = 0.24;
    bird.add(beak);
    const wingRoots = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.04, 0.012, 0.0);
      const wing = new THREE.Mesh(wingGeo, wingMat);
      wing.position.x = s * 0.15;
      wing.rotation.z = s * 0.2;
      pivot.add(wing);
      bird.add(pivot);
      wingRoots.push({ pivot, side: s });
    }
    bird.scale.setScalar(0.8 + rng() * 0.42);
    root.add(bird);
    birds.push({
      mesh: bird,
      wingRoots,
      ang: rng() * Math.PI * 2,
      r: radius * (0.65 + rng() * 0.75),
      h: height + rng() * 4.5,
      sp: 0.11 + rng() * 0.08,
      flap: rng() * Math.PI * 2
    });
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return {
    group: root,
    items: birds,
    update(dt, time) {
      for (let i = 0; i < birds.length; i++) {
        const bd = birds[i];
        bd.ang += dt * bd.sp;
        const x = Math.cos(bd.ang) * bd.r;
        const z = Math.sin(bd.ang * 0.82 + i) * bd.r * 0.7;
        const y = bd.h + Math.sin(time * 1.8 + i) * 0.7;
        bd.mesh.position.set(x, y, z);
        bd.mesh.rotation.y = Math.atan2(Math.cos(bd.ang), -Math.sin(bd.ang * 0.82 + i));
        bd.mesh.rotation.z = Math.sin(time * 0.6 + i) * 0.08;
        const flap = Math.sin(time * (5.0 + bd.sp * 10) + bd.flap);
        const glide = Math.sin(time * 0.35 + i) > 0.2 ? 0.18 : 1;
        for (let k = 0; k < bd.wingRoots.length; k++) {
          const wr = bd.wingRoots[k];
          wr.pivot.rotation.z = wr.side * flap * 0.82 * glide;
        }
      }
    }
  };
}
