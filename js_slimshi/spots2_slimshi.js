/* More swims: the mountain stream, the frozen lake, the rocky coast. Same builder shape as
   spots_slimshi.js: { root, water, heightFn, angler, look, cast, fishZone, depthAt, ... } */

import * as THREE from 'three';
import {
  SHARED, fbm, bladeClump, terrainMaterial, buildTerrain, foliageMaterial, cardGeometry, scatterInstances,
  samplePoints, broadleafTemplate, pineTemplate, forest, rockGeometry, rockMaterial, bindRiverbedMap, shoreLumps
} from './nature_slimshi.js';
import { createPond, createOcean, bakeBed } from './water_slimshi.js';
import { createVistaHorizon } from './sky_slimshi.js';
import { populateSpotStructures } from './structure_slimshi.js';
import { applyCustomMap, applyOptionalCustomStem, customCutoutAlphaTex, customNormalTex } from './customtex_slimshi.js';
import { groundMaterial, farRidges, terrainFn, gradedTerrain, mixedForest } from './terrain_slimshi.js';
import { tex, clamp, smooth, seeded, lerp, damp, makeFog, rand } from './core_slimshi.js';
import * as P from './props_slimshi.js';
import * as PL from './places_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { scanRocks, scanProp, scanScatter } from './scan_slimshi.js';

function quality(ctx) { return ctx.quality || { grass: 0.7 }; }

/* ---------- shared pieces ---------- */

function birchMaterial() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e4dc'; g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(20,18,14,${0.5 + Math.random() * 0.4})`;
    const y = Math.random() * 512, w = 10 + Math.random() * 60;
    g.fillRect(Math.random() * 128, y, w, 2 + Math.random() * 4);
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(120,110,90,${Math.random() * 0.15})`; g.fillRect(Math.random() * 128, Math.random() * 512, 2, 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}

/* A falling sheet of water: streaks run down, the lip glows, mist hides the foot. */
function waterfall(width, height) {
  const geo = new THREE.PlaneGeometry(width, height, 24, 24);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = clamp(0.5 - y / height, 0, 1);          // 0 at the lip .. 1 at the foot
    p.setZ(i, Math.pow(t, 1.6) * 1.6 + Math.sin(p.getX(i) * 1.3) * 0.08);
  }
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: SHARED.uTime, uFoam: { value: tex('foam_slimshi.jpg', { srgb: false }) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uFoam; varying vec2 vUv;
      void main(){
        float s1 = texture2D(uFoam, vec2(vUv.x * 2.0, vUv.y * 0.6 + uTime * 0.9)).r;
        float s2 = texture2D(uFoam, vec2(vUv.x * 4.0 + 0.3, vUv.y * 1.1 + uTime * 1.4)).r;
        float streak = smoothstep(0.25, 0.85, s1 * 0.6 + s2 * 0.6);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        vec3 col = mix(vec3(0.42, 0.56, 0.58), vec3(0.94, 0.97, 0.98), streak * 0.85 + (1.0 - vUv.y) * 0.25);
        float a = (0.55 + streak * 0.45) * edge;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 8;
  return m;
}

let STREAM_WHITEWATER_MAP = null;
function streamWhitewaterMap() {
  if (STREAM_WHITEWATER_MAP) return STREAM_WHITEWATER_MAP;
  STREAM_WHITEWATER_MAP = customCutoutAlphaTex('vfx_stream_whitewater_foam_cascade_cutout', {
    size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
  });
  STREAM_WHITEWATER_MAP.wrapS = STREAM_WHITEWATER_MAP.wrapT = THREE.RepeatWrapping;
  return STREAM_WHITEWATER_MAP;
}

function whitewaterRibbon(width, height, { color = 0xf7fbfc, opacity = 0.88 } = {}) {
  const map = streamWhitewaterMap().clone();
  map.repeat.set(1.0, 1.0);
  map.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaMap: map,
    transparent: true,
    alphaTest: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
    color,
    opacity,
    roughness: 0.22,
    emissive: 0xd7eaee,
    emissiveIntensity: 0.16
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 8.2;
  return mesh;
}

/* River stone: patchy moss on the upward faces (broken up by noise so it is never a flat
   cap), a dark glossy band from the waterline to a splash height, lichen flecks above,
   mounted with high-detail wet_moss_rock_slimshi.jpg. */
export function riverRockMaterial(tint = 0xb4b0a6, waterY = 0, { moss = 0.8, wet = 0.35, stem = 'bed_stream_wet_cobblestones' } = {}) {
  const m = rockMaterial(tint);
  applyOptionalCustomStem(m, stem, { repeat: [1.8, 1.8], srgb: true });
  applyCustomMap(m, 'map', 'wet_moss_rock_slimshi.jpg', { repeat: [1.8, 1.8] });
  const cobbleNormal = customNormalTex('shore_wet_stream_cobble_moss_normal_map_slimshi.jpg', { repeat: [1.8, 1.8] });
  if (cobbleNormal) {
    m.normalMap = cobbleNormal;
    if (m.normalScale) m.normalScale.set(0.92, 0.92);
    else m.normalScale = new THREE.Vector2(0.92, 0.92);
  }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWaterY = { value: waterY };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN; varying vec3 vWP;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN = normalize(mat3(modelMatrix) * objectNormal);')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix * wp4;\n#endif\nvWP = (modelMatrix * wp4).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWN; varying vec3 vWP; uniform float uWaterY;
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ return vn(p)*0.55 + vn(p*2.3)*0.3 + vn(p*5.1)*0.15; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      float up = smoothstep(0.35, 0.85, vWN.y);
      float patchy = smoothstep(0.42, 0.62, fb(vWP.xz * 1.6 + vWP.y));
      float aboveWet = smoothstep(0.12, 0.45, vWP.y - uWaterY);
      float mossAmt = up * patchy * aboveWet * ${moss.toFixed(2)};
      vec3 mossCol = mix(vec3(0.16, 0.24, 0.08), vec3(0.34, 0.42, 0.16), fb(vWP.xz * 7.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossAmt);
      float lichen = step(0.82, fb(vWP.xz * 11.0 + vWP.y * 3.0)) * (1.0 - mossAmt) * aboveWet;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.62), lichen * 0.5);
      float wetBand = 1.0 - smoothstep(0.0, ${wet.toFixed(2)}, vWP.y - uWaterY);
      diffuseColor.rgb *= mix(1.0, 0.5, wetBand);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.32, wetBand);
      roughnessFactor = mix(roughnessFactor, 1.0, mossAmt);`);
  };
  return m;
}

/* Small things that drift and flutter above water: mayflies, snow, spray. */
function fluttering(n, area, { color = 0xf4f2e6, size = 0.02, rise = 0.2, sway = 0.6 } = {}) {
  const pos = new Float32Array(n * 3);
  const seed = Array.from({ length: n }, () => ({ x: area.x + Math.random() * area.w, y: area.y + Math.random() * area.hgt, z: area.z + Math.random() * area.d, p: Math.random() * 10 }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true }));
  pts.frustumCulled = false;
  return {
    pts,
    update(dt, t, wind = 0) {
      for (let i = 0; i < n; i++) {
        const s = seed[i];
        s.y += rise * dt;
        s.x += (Math.sin(t * 1.3 + s.p) * sway + wind) * dt;
        s.z += Math.cos(t * 1.1 + s.p * 1.7) * sway * dt;
        if (s.y > area.y + area.hgt || s.y < area.y - 0.5) { s.y = rise > 0 ? area.y : area.y + area.hgt; s.x = area.x + Math.random() * area.w; s.z = area.z + Math.random() * area.d; }
        pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z;
      }
      geo.attributes.position.needsUpdate = true;
    }
  };
}

/* ---------- 山溪: the mountain stream ---------- */

const zc = (x) => -9 + 4.5 * Math.sin(x * 0.03) + 1.2 * Math.sin(x * 0.11);
const wd = (x) => 6.5 + 1.5 * Math.sin(x * 0.05 + 1);
const FALLS_X = -62, FALLS_H = 4.5;

export function buildStream(ctx) {
  const root = new THREE.Group();
  const rng = seeded(301);
  const q = quality(ctx);
  const fx = ctx.fx;
  // boulders that break the current
  const boulders = [];
  for (let i = 0; i < 26; i++) {
    const x = -55 + rng() * 120;
    const dz = (rng() * 2 - 1) * wd(x) * 0.9;
    boulders.push({ x, z: zc(x) + dz, r: 0.5 + rng() * 1.1 });
  }
  for (const b of boulders) {
    if (Math.hypot(b.x - 5.6, b.z - (zc(6) + wd(6))) < 2.6) b.x -= 3.6;
  }
  const step = (x) => FALLS_H * smooth(FALLS_X + 2, FALLS_X - 2, x);
  const h = (x, z) => {
    const dz = z - zc(x), w = wd(x);
    const a = Math.abs(dz);
    let y;
    if (a < w) {
      const maxD = 1.85 + 0.95 * Math.sin(x * 0.07)
        + 1.60 * Math.exp(-Math.pow((x - 8) / 10, 2))
        - 0.25 * Math.exp(-Math.pow((x + 22) / 7, 2))
        + 0.38 * Math.exp(-Math.pow((x + 34) / 14, 2));
      y = -Math.max(0.24, maxD) * Math.pow(1 - Math.pow(a / w, 2), 0.68);
    } else {
      const bank = a - w;
      const near = dz > 0;
      // a gravel bar, a cut bank, then a forested slope that steepens into the valley side
      const gravel = near ? 0.18 + bank * 0.08 : 0.25 + bank * 0.12;
      const cut = near ? 0 : 0.9 * smooth(2.5, 4.5, bank);
      const slope = Math.pow(Math.max(0, bank - (near ? 7 : 4)), 1.22) * (near ? 0.42 : 0.5);
      y = gravel + cut + slope + (fbm(x * 0.03, z * 0.03, 3) * 1.6 + Math.max(0, fbm(x * 0.012, z * 0.012, 4) + 0.3) * 14) * smooth(5, 40, bank);
    }
    for (const b of boulders) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < b.r * 1.3) y = Math.max(y, -0.2 + (1 - d / (b.r * 1.3)) * b.r * 0.6);
    }
    return y + step(x);
  };
  const streamBedMat = bindRiverbedMap(groundMaterial({
    rockSlope: 0.46, sandBand: 0.5, wetBand: 0.5, repeat: 0.24, macro: 0.9, strata: 0.6, rockTop: 90,
    warm: [1.02, 1.0, 0.82], cool: [0.76, 0.86, 0.72]
  }));
  const streamCobbleNormal = customNormalTex('shore_wet_stream_cobble_moss_normal_map_slimshi.jpg', { repeat: [1, 1] });
  if (streamBedMat.userData && streamBedMat.userData.u) {
    if (streamBedMat.userData.u.tGRock) {
      applyCustomMap(streamBedMat.userData.u.tGRock, 'value', 'wet_moss_rock_slimshi.jpg', { repeat: [1, 1] });
    }
    if (streamCobbleNormal) {
      if (streamBedMat.userData.u.tSBedN) streamBedMat.userData.u.tSBedN.value = streamCobbleNormal;
      if (streamBedMat.userData.u.tGDirtN) streamBedMat.userData.u.tGDirtN.value = streamCobbleNormal;
      if (streamBedMat.userData.u.tDetailN) streamBedMat.userData.u.tDetailN.value = streamCobbleNormal;
    }
  }
  root.add(buildTerrain(h, { x0: -160, z0: -110, w: 320, h: 190, res: 1.2, material: streamBedMat }));
  // Foreground wet gravel/cobble waterline bank strip along the angler's wading bar (x: -18..28)
  {
    const nx = 64, nz = 12;
    const x0 = -18, x1 = 28, offMin = -0.55, offMax = 2.45;
    const bankGeo = new THREE.PlaneGeometry(1, 1, nx, nz);
    const pos = bankGeo.attributes.position;
    const uv = bankGeo.attributes.uv;
    for (let j = 0; j <= nz; j++) {
      const tv = j / nz;
      const bankOff = lerp(offMin, offMax, tv);
      for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i;
        const tu = i / nx;
        const wx = lerp(x0, x1, tu);
        const wz = zc(wx) + wd(wx) + bankOff;
        const wy = shoreLumps(wx, h(wx, wz), wz) + 0.016 - Math.pow(Math.abs(tv - 0.5) * 2, 3) * 0.022;
        pos.setXYZ(k, wx, wy, wz);
        uv.setXY(k, (wx - x0) / 1.35, (bankOff - offMin) / 1.35);
      }
    }
    bankGeo.computeVertexNormals();
    const cobbleBankMat = new THREE.MeshStandardMaterial({
      map: tex('./assets_slimshi/scan/dry_river_pebbles_diff_slimshi.jpg'),
      normalMap: customNormalTex('shore_wet_stream_cobble_moss_normal_map_slimshi.jpg', { repeat: [1, 1] }),
      normalScale: new THREE.Vector2(1.05, 1.05),
      color: 0xa4a296,
      roughness: 0.42,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    applyCustomMap(cobbleBankMat, 'map', 'bed_stream_wet_cobblestones_slimshi.jpg', {
      repeat: [1, 1],
      srgb: true,
      onApply: (mt) => { mt.color.setHex(0xb8b8ac); }
    });
    const cobbleBank = new THREE.Mesh(bankGeo, cobbleBankMat);
    cobbleBank.receiveShadow = true;
    root.add(cobbleBank);
  }
  /* The valley beyond the detailed strip: steep forested walls climbing out of the gorge,
     with a ridge line behind them. The near strip keeps its own mesh, so the stream bed,
     the gravel bars and the angler's footing are untouched. */
  {
    const vale = terrainFn((x, z) => {
      const a = Math.abs(z - zc(x)) - wd(x);
      const t = smooth(50, 110, a);
      const inner = h(x, z);
      const out = 10 + Math.pow(Math.max(0, a - 50), 1.12) * 0.75;
      return { y: inner * (1 - t) + out * t, relief: (14 + Math.max(0, a - 50) * 0.8) * t, rough: 0.5 * t };
    }, { seed: 33.7, relief: 1, gully: 1.0 });
    const hole = (x, z) => ((x > -158 && x < 158 && z > -108 && z < 78) ? -60 : vale(x, z));
    root.add(gradedTerrain(hole, { cx: 0, cz: -10, half: 1200, growth: 0.055, centreRes: 7,
      material: groundMaterial({ rockSlope: 0.6, wetBand: 0.5, repeat: 0.2, rockTop: 200, macro: 0.9, strata: 0.6,
        warm: [1.0, 0.98, 0.8], cool: [0.74, 0.85, 0.72] }) }));
    const pineMapV = tex('pine_card_slimshi.png'); pineMapV.wrapS = pineMapV.wrapT = THREE.ClampToEdgeWrapping;
    root.add(mixedForest({
      heightFn: vale, rng, eye: { x: 6, z: zc(6) }, nearR: 50, shadowR: 0,
      area: { x: -1000, z: -1000, w: 2000, h: 1600 }, count: Math.round(60000 * Math.max(0.4, q.grass)),
      density: (x, z) => {
        const a = Math.abs(z - zc(x)) - wd(x);
        if (a < 120) return 0;                        // the near strip has its own trees
        const y = vale(x, z);
        if (y < 6 || y > 230) return 0;
        return smooth(0.05, 0.5, fbm(x * 0.006 + 1, z * 0.006, 4) + 0.4) * (1 - smooth(180, 230, y));
      },
      species: [
        { key: 'st-p1', tpl: pineTemplate(7, { height: 15 }), mat: foliageMaterial(pineMapV, { sway: 0.1, translucency: 0.2, color: 0xa8bcae , leaf: 'evergreen' }), leafMap: pineMapV, leafColor: 0xa8bcae, s: [0.9, 1.6], weight: () => 1 },
        { key: 'st-p2', tpl: pineTemplate(9, { height: 18 }), mat: foliageMaterial(pineMapV, { sway: 0.09, translucency: 0.18, color: 0x93a898 , leaf: 'evergreen' }), leafMap: pineMapV, leafColor: 0x93a898, s: [0.9, 1.7], weight: (x, z, y) => 0.6 + smooth(40, 140, y) }
      ]
    }));
  }
  root.add(farRidges({ radius: 1500, height: 340, color: 0x3c4e46, fogColor: 0xc8d4d8, seed: 31, center: [0, -10], layers: 3, jag: 0.95 }));
  root.add(createVistaHorizon('stream', { center: [0, -10], innerRadius: 1100, outerRadius: 1380, innerHeight: 450, outerHeight: 600, yOffset: -24 }));

  const bed = bakeBed((x, z) => h(x, z) - (x < FALLS_X ? FALLS_H : 0), { x: -160, z: -40, w: 320, h: 64 }, 384, 0, 4.4);
  const water = createPond({ w: 260, h: 120, seg: 140, deep: 0x082b2e, shallow: 0x4f7a68, clarity: 0.82, murk: 0.18, wave: 1.5, bed, river: 1, flow: [0.9, 0.05] });
  water.mesh.position.set(FALLS_X + 130, 0, -10);
  root.add(water.mesh);
  const upper = createPond({ w: 100, h: 120, seg: 50, deep: 0x082b2e, shallow: 0x4f7a68, clarity: 0.82, murk: 0.18, wave: 1.3, river: 1, flow: [0.8, 0] });
  upper.mesh.position.set(FALLS_X - 50 + 1.5, FALLS_H - 0.05, -10);
  upper.mesh.renderOrder = 6.5;
  upper.uniforms.uUseRefl.value = 0;
  upper.noMirror = true;
  root.add(upper.mesh);
  // the falls
  const fall = waterfall(wd(FALLS_X) * 2 + 1, FALLS_H + 0.4);
  fall.position.set(FALLS_X - 0.2, FALLS_H / 2 - 0.1, zc(FALLS_X));
  fall.rotation.y = Math.PI / 2;
  root.add(fall);
  const foamSheets = [];
  for (const cfg of [
    { x: FALLS_X + 0.85, y: 0.36, z: zc(FALLS_X), w: wd(FALLS_X) * 1.75, hgt: 2.4, ry: Math.PI / 2, rx: -1.10, s: 0.11 },
    { x: FALLS_X + 3.4, y: 0.16, z: zc(FALLS_X) - 0.85, w: 4.6, hgt: 1.7, ry: 1.44, rx: -1.28, s: 0.17 },
    { x: FALLS_X + 5.8, y: 0.12, z: zc(FALLS_X) + 0.92, w: 4.2, hgt: 1.45, ry: 1.72, rx: -1.33, s: 0.21 }
  ]) {
    const foam = whitewaterRibbon(cfg.w, cfg.hgt);
    foam.position.set(cfg.x, cfg.y, cfg.z);
    foam.rotation.set(cfg.rx, cfg.ry, 0);
    foam.userData.scroll = cfg.s;
    foam.userData.keep = true;
    root.add(foam);
    foamSheets.push(foam);
  }
  const fallRocks = [];
  for (let i = 0; i < 14; i++) fallRocks.push({ x: FALLS_X + rng() * 3 - 1, y: rng() * 1.1, z: zc(FALLS_X) + (rng() * 2 - 1) * wd(FALLS_X) * 1.1, ry: rng() * 6, s: 0.8 + rng() * 1.4 });
  root.add(scanRocks(fallRocks.map((p) => ({ ...p, s: p.s * 2.2 })), { kit: 'boulders', waterY: 0, wet: FALLS_H + 0.6, moss: 0.1, tint: 0xb8b4ac, sink: 0.25 }));
  const mist = fluttering(160, { x: FALLS_X, y: 0, z: zc(FALLS_X) - 6, w: 8, hgt: 4, d: 12 }, { color: 0xe8f0f0, size: 0.6, rise: 0.4, sway: 0.5 });
  mist.pts.material.opacity = 0.12;
  root.add(mist.pts);
  let fallsSteamAcc = 0;

  // boulders in the river: water-worn, moss in patches on top, dark and glossy where wet
  // the bed rises in a mound round each boulder; the rock's base sits at the mound's foot
  // set a quarter of their height into the bed, so no underside shows on the gravel
  // Hero mossy river boulders right in the riffles & pool seam using wet_moss_rock_slimshi.jpg
  {
    const heroRockMat = riverRockMaterial(0xb2ae9e, 0, { moss: 0.72, wet: 0.42, stem: 'rock_granite_lichen_moss_boulder' });
    const heroRocks = boulders.slice(0, 8).map((b, idx) => ({
      x: b.x + 0.35, y: h(b.x, b.z) - b.r * 0.32, z: b.z - 0.25,
      ry: idx * 1.37, s: b.r * 0.85, sy: 0.68
    }));
    root.add(scatterInstances(rockGeometry(307, 3), heroRockMat, null, heroRocks));
  }
  root.add(scanRocks(boulders.map((b) => ({ x: b.x, y: h(b.x, b.z) - b.r * 0.6 - 0.15, z: b.z, ry: rng() * 6, s: b.r * 2.4, sy: 0.85 + rng() * 0.35 })), { kit: 'boulders', waterY: 0, wet: 0.3, moss: 0.25, sink: 0.22 }));
  const bankRocks = samplePoints(220, { x: -150, z: -60, w: 300, h: 90 }, (x, z, r) => {
    const a = Math.abs(z - zc(x)) - wd(x);
    if (a < -0.5 || a > 9) return null;
    return { y: h(x, z) - 0.08, ry: r() * 6, s: 0.15 + r() * 0.5 };
  }, rng);
  root.add(scanRocks(bankRocks.map((p) => ({ ...p, s: p.s * 2.2 })), { kit: 'slabs', waterY: 0, wet: 0.2, moss: 0.2, sink: 0.22, shadow: false }));
  // rock outcrops breaking through the forest on the valley sides
  const outcrops = samplePoints(60, { x: -120, z: -80, w: 240, h: 130 }, (x, z, r) => {
    const a = Math.abs(z - zc(x)) - wd(x);
    if (a < 6 || a > 45) return null;
    return { y: h(x, z) - 0.8, ry: r() * 6, s: 1.4 + r() * 2.8 };
  }, rng);
  // outcrops on the valley sides: set deep into the slope so no edge hangs in the air
  root.add(scanRocks(outcrops.map((p) => ({ ...p, y: p.y - 0.4, s: p.s * 2.2, sy: 1.1 })), { kit: 'boulders', waterY: -10, moss: 0.6, tint: 0xa8a49c, sink: 0.5 }));

  // forest: pines up the walls, birches and ferns near the water
  const pineMap = tex('pine_card_slimshi.png'); pineMap.wrapS = pineMap.wrapT = THREE.ClampToEdgeWrapping;
  const pineMat = foliageMaterial(pineMap, { sway: 0.1, translucency: 0.2, color: 0xc0d0c0 , leaf: 'evergreen' });
  // near the water: full trees with shadows; up the slopes and far away: cheaper ones
  root.add(forest(pineTemplate(7, { height: 15 }), pineMat, samplePoints(70, { x: -50, z: -60, w: 110, h: 90 }, (x, z, r) => {
    const a = Math.abs(z - zc(x)) - wd(x);
    if (a < 4.5 || a > 26) return null;
    if (Math.abs(x - 6) < 7 && z > zc(x)) return null;
    return { y: h(x, z) - 0.12, ry: r() * 6, s: 0.75 + r() * 0.55 };
  }, rng)));
  // the valley sides: real trees for the first fifty metres, impostors of the same tree
  // beyond — a card each instead of a thousand, so the whole gorge can be wooded
  root.add(mixedForest({
    heightFn: h, rng, eye: { x: 6, z: zc(6) + wd(6) }, nearR: 48, shadowR: 0,
    area: { x: -160, z: -110, w: 320, h: 190 }, count: Math.round(2600 * Math.max(0.5, q.grass)),
    density: (x, z) => {
      const a = Math.abs(z - zc(x)) - wd(x);
      if (a < 8) return 0;
      if (a < 26 && x > -50 && x < 60) return 0;
      return 0.85;
    },
    species: [
      { key: 'st-n9', tpl: pineTemplate(9, { height: 17 }), mat: pineMat, leafMap: pineMap, leafColor: 0xc0d0c0, s: [0.8, 1.4], weight: () => 1 },
      { key: 'st-n7', tpl: pineTemplate(7, { height: 15 }), mat: pineMat, leafMap: pineMap, leafColor: 0xc0d0c0, s: [0.75, 1.3], weight: () => 0.8 }
    ]
  }));
  const birchLeaf = tex('leaves_autumn_card_slimshi.png'); birchLeaf.wrapS = birchLeaf.wrapT = THREE.ClampToEdgeWrapping;
  // birches in clumps along the banks, not a row: a noise mask picks the clumps
  const birchNear = samplePoints(30, { x: -50, z: -50, w: 100, h: 80 }, (x, z, r) => {
    const a = Math.abs(z - zc(x)) - wd(x);
    if (a < 2.5 || a > 22) return null;
    if (fbm(x * 0.06 + 3, z * 0.06, 2) < 0.08 || r() > 1 - a / 30) return null;
    if (Math.abs(x - 6) < 5 && z > zc(x)) return null;
    return { y: h(x, z) - 0.1, ry: r() * 6, s: 0.8 + r() * 0.3 };
  }, rng);
  root.add(forest(broadleafTemplate(17, { height: 9, crown: 2.4, cards: 90 }), foliageMaterial(birchLeaf, { sway: 0.2, translucency: 0.6, color: 0xc8d890 }), birchNear, birchMaterial()));
  {
    const mapleMap = customCutoutAlphaTex('foliage_maple_autumn_branch_cutout', {
      size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
    });
    const mapleMat = foliageMaterial(mapleMap, { sway: 0.18, translucency: 0.56, color: 0xf0d6b2 });
    mapleMat.mat.side = THREE.DoubleSide; mapleMat.mat.alphaTest = 0.30;
    if (mapleMat.depth) { mapleMat.depth.side = THREE.DoubleSide; mapleMat.depth.alphaTest = 0.30; }
    const maplePts = samplePoints(24, { x: -80, z: -58, w: 150, h: 110 }, (x, z, r) => {
      const a = Math.abs(z - zc(x)) - wd(x);
      if (a < 4 || a > 18) return null;
      const y = h(x, z);
      if (y < 0.5 || y > 8) return null;
      return { x, y: y + 2.4 + r() * 1.1, z, ry: r() * 6, s: 0.9 + r() * 0.5, sy: 0.9 + r() * 0.25 };
    }, rng);
    if (maplePts.length) root.add(scatterInstances(cardGeometry(3.0, 2.6, 3), mapleMat.mat, mapleMat.depth, maplePts, { castShadow: false, tint: 0.14 }));

    const flowerMap = customCutoutAlphaTex('foliage_shore_wildflower_sedge_cutout', {
      size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
    });
    const flowerMat = foliageMaterial(flowerMap, { sway: 0.18, translucency: 0.44, color: 0xe8dfc8 });
    flowerMat.mat.side = THREE.DoubleSide; flowerMat.mat.alphaTest = 0.30;
    if (flowerMat.depth) { flowerMat.depth.side = THREE.DoubleSide; flowerMat.depth.alphaTest = 0.30; }
    const flowerPts = samplePoints(38, { x: -70, z: -46, w: 136, h: 88 }, (x, z, r) => {
      const a = Math.abs(z - zc(x)) - wd(x);
      if (a < 1.8 || a > 9.5) return null;
      const y = h(x, z);
      if (y < 0.12 || y > 2.8) return null;
      return { x, y: y - 0.02, z, ry: r() * 6, s: 0.62 + r() * 0.34, sy: 0.84 + r() * 0.24 };
    }, rng);
    if (flowerPts.length) root.add(scatterInstances(cardGeometry(1.25, 1.45, 3), flowerMat.mat, flowerMat.depth, flowerPts, { castShadow: false, tint: 0.20 }));
  }
  const fernMat = foliageMaterial(null, { sway: 0.2, translucency: 0.12, vertexColors: true, roughness: 0.7 });
  const fern = bladeClump({ seed: 341, blades: 16, radius: 0.15, hMin: 0.35, hMax: 0.7, wBase: 0.035, lean: 1.2, segs: 5, green: [0.22, 0.38, 0.14], tip: [0.36, 0.52, 0.2], dryShare: 0.1 });
  root.add(scatterInstances(fern, fernMat.mat, fernMat.depth, samplePoints(Math.round(700 * q.grass), { x: -60, z: -40, w: 120, h: 70 }, (x, z, r) => {
    const a = Math.abs(z - zc(x)) - wd(x);
    if (a < 1.5 || a > 14) return null;
    return { y: h(x, z) - 0.02, ry: r() * 6, s: 0.7 + r() * 0.7 };
  }, rng), { castShadow: false }));
  // Gravel-bar wetland reeds (`foliage_reed_plume_cutout`) & sheltered stream-bank Moso bamboo (`foliage_bamboo_leaves_cutout`)
  {
    const streamReedMap = customCutoutAlphaTex('foliage_reed_plume_cutout', { size: 512, low: 8, high: 36, chromaWeight: 0.55, clampEdge: true });
    const streamReedMat = foliageMaterial(streamReedMap, { sway: 0.34, translucency: 0.44, color: 0xe2dec8 });
    streamReedMat.mat.side = THREE.DoubleSide; streamReedMat.mat.alphaTest = 0.32;
    if (streamReedMat.depth) { streamReedMat.depth.side = THREE.DoubleSide; streamReedMat.depth.alphaTest = 0.32; }
    const streamReeds = samplePoints(Math.round(95 * q.grass), { x: -45, z: -32, w: 95, h: 52 }, (x, z, r) => {
      const a = Math.abs(z - zc(x)) - wd(x);
      if (a < -0.2 || a > 2.4) return null;
      if (Math.hypot(x - 6, z - (zc(6) + wd(6) + 1.2)) < 4.5) return null;
      return { y: h(x, z) - 0.05, ry: r() * 6, s: 0.65 + r() * 0.45, sy: 0.8 + r() * 0.35 };
    }, rng);
    if (streamReeds.length) root.add(scatterInstances(cardGeometry(1.2, 1.9, 3), streamReedMat.mat, streamReedMat.depth, streamReeds, { castShadow: false, tint: 0.25 }));

    const bambooMap = customCutoutAlphaTex('foliage_bamboo_leaves_cutout', { size: 512, low: 8, high: 36, chromaWeight: 0.55, clampEdge: true });
    const bambooMat = foliageMaterial(bambooMap, { sway: 0.24, translucency: 0.46, color: 0xd4e4c8 });
    bambooMat.mat.side = THREE.DoubleSide; bambooMat.mat.alphaTest = 0.32;
    if (bambooMat.depth) { bambooMat.depth.side = THREE.DoubleSide; bambooMat.depth.alphaTest = 0.32; }
    const bCardGeo = cardGeometry(1.15, 1.25, 3);
    for (const [bx, dz, sd] of [[20, 4.2, 11], [-14, -4.6, 12]]) {
      const bz = zc(bx) + Math.sign(dz) * (wd(bx) + Math.abs(dz));
      const bg = PL.bamboo(sd, 9);
      const leafPts = Array.from({ length: 12 }, (_, k) => ({
        x: Math.cos(k * 1.1) * (0.4 + (k % 3) * 0.32),
        y: 2.1 + (k % 4) * 0.58,
        z: Math.sin(k * 1.1) * (0.4 + (k % 3) * 0.32),
        ry: k * 0.9, s: 0.8 + (k % 3) * 0.16
      }));
      bg.add(scatterInstances(bCardGeo, bambooMat.mat, bambooMat.depth, leafPts, { castShadow: false, tint: 0.2 }));
      bg.position.set(bx, h(bx, bz) - 0.08, bz);
      root.add(bg);
    }
  }
  // a dead trunk washed up on the far bank, stumps of trees that fell, real ferns near the water
  const lx = 24, lz = zc(24) - wd(24) - 2.2;
  const log = scanProp('dead_tree_trunk', { scale: 2.6, ry: 0.7 }); log.position.set(lx, h(lx, lz) - 0.12, lz); log.rotation.z = 0.04; root.add(log);
  for (const [x, dz, r] of [[-6, -5.5, 0.4], [14, -7, 2.1], [30, 6.5, 4.0]]) {
    const z = zc(x) + Math.sign(dz) * (wd(x) + Math.abs(dz));
    const st = scanProp('tree_stump_01', { scale: 0.9 + (x % 3) * 0.1, ry: r }); st.position.set(x, h(x, z) - 0.08, z); root.add(st);
  }
  root.add(scanScatter('fern_02', samplePoints(Math.round(60 * q.grass), { x: -25, z: -30, w: 60, h: 50 }, (x, z, r) => {
    const a = Math.abs(z - zc(x)) - wd(x);
    if (a < 1.8 || a > 10) return null;
    if (Math.hypot(x - 6, z - (zc(6) + wd(6) + 1.2)) < 2.5) return null;
    return { y: h(x, z) - 0.03, ry: r() * 6, s: 0.55 + r() * 0.4 };
  }, rng)));
  // the angler's kit on the gravel bar: a wooden bucket and a crate
  // each stands on the lowest of the ground under its corners, pressed a little into the
  // gravel, so no edge hangs in the air on the sloping bar
  const footY = (x, z, r) => Math.min(h(x, z), h(x + r, z + r), h(x - r, z + r), h(x + r, z - r), h(x - r, z - r)) - 0.02;
  { const bx = 7.4, bz = zc(6) + wd(6) + 2.0; const b = scanProp('wooden_bucket_01', { ry: 0.4 }); b.position.set(bx, footY(bx, bz, 0.15), bz); root.add(b); }
  { const cx = 4.6, cz = zc(6) + wd(6) + 2.4; const c = scanProp('wooden_crate_01', { ry: 2.6 }); c.position.set(cx, footY(cx, cz, 0.3), cz); root.add(c); }

  // mayflies coming off the water
  const flies = fluttering(140, { x: -20, y: 0.05, z: zc(0) - 6, w: 40, hgt: 2.5, d: 12 }, { size: 0.018, rise: 0.35, sway: 0.5 });
  root.add(flies.pts);

  // where the angler stands: right at the wet waterline of the gravel bar, looking across and upstream
  const ax = 6, az = zc(6) + wd(6) + 0.16;
  const angler = new THREE.Vector3(ax, h(ax, az) + 1.68, az);
  const look = new THREE.Vector3(-0.45, -0.2, -1).normalize();
  const DIRS8_STREAM = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [0.70710678, 0.70710678], [-0.70710678, 0.70710678],
    [0.70710678, -0.70710678], [-0.70710678, -0.70710678]
  ];
  const spot = {
    id: 'stream', root, water, extraWater: [upper], heightFn: h, angler, look, shoreZ: az,
    cast: { minDist: 4, maxDist: 22 },
    fishZone: (x, z) => Math.abs(z - zc(x)) < wd(x) * 0.85 && x > FALLS_X + 1.0 && h(x, z) < -0.16,
    depthAt: (x, z) => Math.max(0, -h(x, z)),
    solidTopAt(x, z) {
      const gy = h(x, z);
      return gy >= -0.04 ? gy : -Infinity;
    },
    clampInWater(p, margin = 0.25) {
      const m = clamp(margin, 0.08, 1.6);
      // 1) Keep downstream of the waterfall cliff face & inside the meandering gravel banks
      p.x = clamp(p.x, FALLS_X + 1.4 + m, 95 - m);
      const cz = zc(p.x);
      const maxHalfW = Math.max(1.1, wd(p.x) * 0.88 - m);
      if (Math.abs(p.z - cz) > maxHalfW) {
        p.z = cz + (p.z >= cz ? 1 : -1) * maxHalfW;
      }
      // 2) Push clear of emergent stream boulders so neither floats nor fish clip through rocks
      for (let i = 0; i < boulders.length; i++) {
        const b = boulders[i];
        if (-0.2 + b.r * 0.6 <= -0.14) continue;
        const exclR = b.r * 1.02 + m * 0.85;
        const dx = p.x - b.x, dz = p.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d < exclR) {
          if (d > 1e-4) {
            p.x = b.x + (dx / d) * exclR;
            p.z = b.z + (dz / d) * exclR;
          } else {
            p.z = b.z + (b.z > zc(b.x) ? -exclR : exclR);
          }
        }
      }
      // 3) 8-direction deepest-water gradient push whenever heightFn > waterLevel - 0.08 or depth < 0.18m
      const wyAt = (x, z) => (water && water.heightAt ? water.heightAt(x, z, 0) : 0);
      const isShallow = (x, z) => {
        const wy0 = wyAt(x, z);
        if (h(x, z) > wy0 - 0.18) return true;
        for (let k = 0; k < DIRS8_STREAM.length; k++) {
          if (h(x + DIRS8_STREAM[k][0] * m * 0.8, z + DIRS8_STREAM[k][1] * m * 0.8) > wy0 - 0.08) return true;
        }
        return false;
      };
      for (let iter = 0; iter < 12 && isShallow(p.x, p.z); iter++) {
        let bestDx = 0, bestDz = 0, bestY = Infinity;
        for (const rad of [Math.max(0.4, m), 1.3, 2.8]) {
          for (let k = 0; k < DIRS8_STREAM.length; k++) {
            const dx = DIRS8_STREAM[k][0], dz = DIRS8_STREAM[k][1];
            const sx = p.x + dx * rad, sz = p.z + dz * rad;
            if (sx <= FALLS_X + 1.2) continue;
            const sy = h(sx, sz) - wyAt(sx, sz);
            if (sy < bestY) { bestY = sy; bestDx = dx; bestDz = dz; }
          }
          if (bestY <= -0.24) break;
        }
        if (bestDx === 0 && bestDz === 0) break;
        p.x = clamp(p.x + bestDx * (0.24 + m * 0.3), FALLS_X + 1.4 + m, 95 - m);
        p.z += bestDz * (0.24 + m * 0.3);
      }
      if (isShallow(p.x, p.z)) {
        const anchorZ = zc(p.x);
        for (let k = 1; k <= 12; k++) {
          const tz = lerp(p.z, anchorZ, k / 12);
          if (!isShallow(p.x, tz)) { p.z = tz; break; }
        }
      }
      return p;
    },
    /* the current at a point: fast in the middle, slow at the edges and behind boulders */
    flowAt(x, z) {
      const a = Math.abs(z - zc(x)) / wd(x);
      let v = 1.1 * (1 - a * a);
      for (const b of boulders) { const d = Math.hypot(x - b.x - 1.5, z - b.z); if (d < b.r * 2.5) v *= 0.3 + 0.7 * (d / (b.r * 2.5)); }
      const dzdx = (zc(x + 0.5) - zc(x - 0.5));
      return new THREE.Vector2(Math.max(0, v), Math.max(0, v) * dzdx);
    },
    channel: { zc, wd },
    defaults: { time: 'morning', weather: 'clear' }, fog: makeFog(0xc8d4d8, 0.003, 0.05),
    ambience: 'stream',
    life: { jumpLooks: ['rainbow', 'browntrout'] },
    life2: { heron: true, leaves: 50 },
    update(dt, t) {
      flies.update(dt, t, 0.3); mist.update(dt, t, 0.6);
      for (const foam of foamSheets) {
        if (foam.material && foam.material.map) foam.material.map.offset.y = -((t * foam.userData.scroll) % 1);
      }
      if (fx && fx.steam) {
        fallsSteamAcc += dt * 8.0;
        while (fallsSteamAcc > 1) {
          fallsSteamAcc -= 1;
          fx.steam(FALLS_X + 1.4 + rand(-0.4, 0.8), 0.22 + rand(0, 0.36), zc(FALLS_X) + rand(-2.1, 2.1), 1, {
            life: 1.25 + Math.random() * 0.8,
            size: 0.20 + Math.random() * 0.08,
            alpha: 0.12,
            color: [0.92, 0.96, 0.98],
            wobble: 0.12
          });
        }
      }
      if (Math.random() < dt * 6) water.addRipple(FALLS_X + 1 + Math.random() * 2, zc(FALLS_X) + (Math.random() * 2 - 1) * wd(FALLS_X) * 0.8, 0.7);
    },
    dispose() {}
  };
  const streamLandmarks = [
    ...boulders
      .filter((b) => Math.hypot(b.x - ax, b.z - az) < 28)
      .slice(0, 6)
      .map((b) => ({ type: 'reef', kind: 'rocks', x: b.x, z: b.z, r: Math.max(1.3, b.r * 1.25), zh: '溪心青苔巨石', en: 'Mossy stream boulder' })),
    { type: 'snag', kind: 'timber', x: lx, z: lz + 1.4, r: 2.8, long: 5.5, yaw: 0.7, zh: '冲积倒木', en: 'Washed-up dead trunk' }
  ];
  populateSpotStructures(spot, { water, seed: 301, spawnCount: 2, landmarks: streamLandmarks });
  return spot;
}
