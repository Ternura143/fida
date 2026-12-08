/* 冰湖: the frozen lake. A snow-swept ice sheet with patches of black clear ice, a log
   cabin with smoke on the point, ice shelters and other anglers out on the ice, a pressure
   ridge, snowy pines, falling snow, drifting ground snow, and an aurora on clear nights.
   Same builder shape as the other swims. The "water" is the hole you drill. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  SHARED, fbm, buildTerrain, foliageMaterial, cardGeometry, scatterInstances, samplePoints, pineTemplate, forest,
  rockGeometry, rockMaterial
} from './nature_slimshi.js';
import { scanRocks, scanProp } from './scan_slimshi.js';
import { farRidges, terrainFn, gradedTerrain, mixedForest } from './terrain_slimshi.js';
import { createVistaHorizon } from './sky_slimshi.js';
import { populateSpotStructures } from './structure_slimshi.js';
import { applyCustomMap, applyOptionalCustomStem, customCutoutAlphaTex } from './customtex_slimshi.js';
import { tex, clamp, smooth, seeded, lerp, makeFog, rand } from './core_slimshi.js';
import * as P from './props_slimshi.js';
import * as PL from './places_slimshi.js';

/* ---------- the lake shape ---------- */

const CX = 60, CZ = -70, RX = 95, RZ = 120;
const ICE_T = 0.32;                 // ice thickness
/* water depth under the ice: a weedy flat near the point, a drop-off, a deep basin */
const depthAt = (x, z) => {
  const r = lakeR(x, z);
  if (r >= 1) return 0;
  const basin = 2.2 + 10 * smooth(0.95, 0.25, r);
  return Math.max(1.2, Math.min(basin, 3.0 + (1 - r) * 9) + fbm(x * 0.05, z * 0.05, 2) * 0.8) * smooth(1.0, 0.94, r) + 0.3;
};
const lakeR = (x, z) => {
  const a = Math.atan2(z - CZ, x - CX);
  const wob = 1 + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 7);
  return Math.hypot((x - CX) / RX, (z - CZ) / RZ) / wob;
};

/* ---------- materials ---------- */

const GLSL_NOISE = `
  float ih(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ivn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(ih(i), ih(i+vec2(1,0)), f.x), mix(ih(i+vec2(0,1)), ih(i+vec2(1,1)), f.x), f.y); }
  float ifb(vec2 p){ return ivn(p)*0.5 + ivn(p*2.1+3.1)*0.28 + ivn(p*4.3+7.7)*0.14 + ivn(p*8.9)*0.08; }`;

/* Snow over ice. World-space sampling at two scales hides tiling; noise opens windows of
   black clear ice where the wind swept the snow off; the snow glitters toward the sun. */
let ICE_SHEET_U = null;
let ICE_VOL7_CARRIER = null;
function iceSheetMaterial({ clearShare = 0.3 } = {}) {
  const snow = tex('snow_albedo_slimshi.jpg');
  const m = new THREE.MeshStandardMaterial({ map: snow, roughness: 0.85, metalness: 0, envMapIntensity: 1.4 });
  if (!ICE_VOL7_CARRIER) {
    ICE_VOL7_CARRIER = new THREE.MeshStandardMaterial({ color: 0xa6d8f2, roughness: 0.22 });
    applyOptionalCustomStem(ICE_VOL7_CARRIER, 'ice_blue_glacier_deep_cracks', { repeat: [3.2, 3.2], srgb: true });
  }
  const u = {
    tIce: { value: tex('ice_albedo_slimshi.jpg') }, tIceN: { value: tex('ice_normal_slimshi.jpg', { srgb: false }) },
    tSnowN: { value: tex('snow_normal_slimshi.jpg', { srgb: false }) }, uClear: { value: clearShare },
    // the bore the angler drills: (x, z, radius). r = 0 means no hole yet
    uHole: { value: new THREE.Vector3(0, 0, 0) }
  };
  ICE_SHEET_U = u;
  m.userData.vol7IceCarrier = ICE_VOL7_CARRIER;
  m.userData.vol7IceUniform = u.tIce;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uSunDir: SHARED.uSunDir, uSunCol: SHARED.uSunCol, uTime: SHARED.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvIW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vIW; uniform sampler2D tIce, tIceN, tSnowN; uniform float uClear, uTime; uniform vec3 uSunDir, uSunCol; uniform vec3 uHole;
      float iceMask;
      ${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `
      vec2 w = vIW.xz;
      // the drilled hole is cut out of the sheet, so the bore, the dark water and the slush
      // modelled under it are what the player sees
      if (uHole.z > 0.0 && distance(w, uHole.xy) < uHole.z) discard;
      // wind from the west packs snow into long drifts; between them the ice shows through
      float drift = ifb(vec2(w.x * 0.012, w.y * 0.05));
      float patchN = ifb(w * 0.018 + 4.0);
      iceMask = smoothstep(1.0 - uClear, 1.0 - uClear + 0.08, patchN * 0.7 + drift * 0.45 - 0.08);
      // a thin dusting stays on the ice in streaks
      float dust = smoothstep(0.45, 0.75, ifb(vec2(w.x * 0.08, w.y * 0.5)));
      vec3 snowC = texture2D(map, w * 0.11).rgb * (0.94 + 0.1 * texture2D(map, w * 0.017).r) * vec3(0.8, 0.84, 0.9);
      snowC *= 0.96 + drift * 0.08;
      vec3 iceC = texture2D(tIce, w * 0.045).rgb;
      iceC = mix(iceC, texture2D(tIce, w * 0.011 + 0.3).rgb, 0.35);
      // black ice still reads blue-grey: frost and a skin of snow haze over it
      iceC = mix(iceC, vec3(0.42, 0.52, 0.6), 0.35);
      iceC = mix(iceC, snowC * 0.92, dust * 0.55);
      vec4 diffuseColor2 = vec4(mix(snowC, iceC, iceMask), 1.0);
      diffuseColor.rgb *= diffuseColor2.rgb;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.86, mix(0.05, 0.5, dust), iceMask);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 ns = texture2D(tSnowN, w * 0.11).xyz * 2.0 - 1.0;
        vec3 ni = texture2D(tIceN, w * 0.045).xyz * 2.0 - 1.0;
        vec3 tn = mix(ns * vec3(1.0, 1.0, 1.0), ni * vec3(0.25, 0.25, 1.0), iceMask);
        vec3 wn = normalize(vec3(tn.x, tn.z * 1.0 + 0.6, tn.y));
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        // glints: tiny facets catch the sun, a different set from every viewpoint
        vec3 V = normalize(cameraPosition - vIW);
        vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
        float toward = pow(max(dot(R, normalize(uSunDir)), 0.0), 3.0);
        vec2 cell = floor(w * 160.0);
        float pick = ih(cell + floor(V.xz * 60.0));
        float glint = step(0.9965, pick) * (1.0 - iceMask) * (0.15 + toward * 2.0);
        float fade = smoothstep(0.6, 2.0, length(cameraPosition - vIW)) * (1.0 - smoothstep(6.0, 25.0, length(cameraPosition - vIW)));
        totalEmissiveRadiance += vec3(1.0, 0.98, 0.94) * glint * fade * clamp(uSunDir.y * 3.0, 0.15, 1.0) * 2.2;
        // snow in shadow is lit by the whole blue sky: a cool fill that never lets it go muddy
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.16, 0.24) * clamp(uSunDir.y * 3.0 + 0.25, 0.08, 1.0);
      }`);
  };
  m.customProgramCacheKey = () => 'icesheet';
  return m;
}

/* Snow-covered ground on the shore: snow where it is flat, rock where it is steep. */
function snowGroundMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: tex('snow_albedo_slimshi.jpg'), roughness: 0.88 });
  const u = { tRock: { value: tex('rock_albedo_slimshi.jpg') }, tSnowN: { value: tex('snow_normal_slimshi.jpg', { srgb: false }) }, tBed: { value: tex('lakebed_albedo_slimshi.jpg') } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec3 vGN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGW; varying vec3 vGN; uniform sampler2D tRock, tSnowN, tBed; float rockAmt;
      ${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `
      vec3 sC = texture2D(map, vGW.xz * 0.09).rgb * (0.95 + 0.08 * texture2D(map, vGW.xz * 0.013).r) * vec3(0.82, 0.86, 0.92);
      vec3 rC = texture2D(tRock, vGW.xz * 0.12 + vGW.y * 0.1).rgb * vec3(0.8, 0.82, 0.86);
      rockAmt = smoothstep(0.78, 0.6, vGN.y) * smoothstep(0.3, 0.6, ifb(vGW.xz * 0.15));
      vec3 gC = mix(sC, rC, rockAmt);
      // under the ice: silt, weed and stones, dim
      float under = smoothstep(-0.2, -0.5, vGW.y);
      gC = mix(gC, texture2D(tBed, vGW.xz * 0.2).rgb * vec3(0.55, 0.62, 0.55), under);
      diffuseColor.rgb *= gC;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.88, 0.95, rockAmt);');
  };
  m.customProgramCacheKey = () => 'snowground';
  return m;
}

/* ---------- props ---------- */

function logMaterial() {
  return new THREE.MeshStandardMaterial({ map: tex('bark_albedo_slimshi.jpg', { repeat: 2 }), normalMap: tex('bark_normal_slimshi.jpg', { repeat: 2, srgb: false }), color: 0x9a7a5a, roughness: 0.95 });
}
let SNOW_M = null, ICICLE_M = null;
const snowMat = () => (SNOW_M = SNOW_M || new THREE.MeshStandardMaterial({ color: 0xf2f5fa, roughness: 0.9 }));
const icicleMat = () => (ICICLE_M = ICICLE_M || new THREE.MeshStandardMaterial({ color: 0xd8eef8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }));

/* A log cabin: notched logs that cross at the corners, gable ends, a snow-loaded roof, a
   stone chimney, a lit window. Returns { group, window, chimneyTop }. */
export function logCabin({ w = 6, d = 4.6, h = 2.5 } = {}) {
  const g = new THREE.Group();
  const logM = logMaterial();
  const endM = new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.9 });
  const R = 0.14;
  const rows = Math.round(h / (R * 1.85));
  const logGeo = (len) => new THREE.CylinderGeometry(R, R * 1.05, len, 10, 1);
  for (let i = 0; i < rows; i++) {
    const y = R + i * R * 1.85;
    const along = i % 2 === 0;
    for (const s of [-1, 1]) {
      const a = P.shadowed(new THREE.Mesh(logGeo(w + 0.6), logM));
      a.rotation.z = Math.PI / 2; a.position.set(0, y + (along ? 0 : R * 0.9), s * d / 2);
      const b = P.shadowed(new THREE.Mesh(logGeo(d + 0.6), logM));
      b.rotation.x = Math.PI / 2; b.position.set(s * w / 2, y + (along ? R * 0.9 : 0), 0);
      g.add(a, b);
      // sawn log ends at the corners
      for (const t of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 10), endM);
        e.position.set(t * (w / 2 + 0.3) + t * 0.001, a.position.y, s * d / 2); e.rotation.y = t * Math.PI / 2;
        g.add(e);
      }
    }
  }
  const top = R + rows * R * 1.85;
  // gable ends: shorter and shorter logs
  const rise = 1.7;
  for (let i = 0; i < 9; i++) {
    const y = top + i * (rise / 9);
    const len = (d + 0.2) * (1 - i / 9);
    for (const s of [-1, 1]) {
      const l = P.shadowed(new THREE.Mesh(logGeo(Math.max(0.2, len)), logM));
      l.rotation.x = Math.PI / 2; l.position.set(s * w / 2, y, 0);
      g.add(l);
    }
  }
  // roof: two planked slabs, with a thick rounded load of snow on each
  const roofM = new THREE.MeshStandardMaterial({ map: tex('wood_albedo_slimshi.jpg', { repeat: 2 }), color: 0x6a5a4a, roughness: 0.9 });
  const slope = Math.atan2(rise, d / 2);
  const roofLen = Math.hypot(rise, d / 2) + 0.7;
  for (const s of [-1, 1]) {
    const slab = P.shadowed(new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.08, roofLen), roofM));
    slab.position.set(0, top + rise / 2 + 0.1, s * (d / 4 + 0.12));
    slab.rotation.x = s * slope;
    g.add(slab);
    const load = P.shadowed(new THREE.Mesh(new RoundedBoxGeometry(w + 1.3, 0.26, roofLen + 0.08, 3, 0.12), snowMat()));
    load.position.copy(slab.position).add(new THREE.Vector3(0, 0.15 * Math.cos(slope), s * 0.15 * Math.sin(slope)));
    load.rotation.x = s * slope;
    g.add(load);
    // icicles along the eave
    const eaveY = top + 0.02, eaveZ = s * (d / 2 + 0.5);
    for (let k = 0; k < 18; k++) {
      const len = 0.08 + Math.random() * 0.35;
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.018, len, 5), icicleMat());
      ic.rotation.x = Math.PI; ic.position.set(-w / 2 - 0.4 + (k + Math.random() * 0.5) * (w + 0.8) / 18, eaveY - len / 2 - 0.05, eaveZ);
      g.add(ic);
    }
  }
  // chimney
  const stone = new THREE.MeshStandardMaterial({ map: tex('rock_albedo_slimshi.jpg', { repeat: 1 }), color: 0xa09890, roughness: 0.95 });
  const ch = P.shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.7, top + rise + 1.2, 0.7), stone));
  ch.position.set(w / 2 - 1.1, (top + rise + 1.2) / 2, -0.4);
  g.add(ch);
  const chCap = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.12, 0.8, 2, 0.05), snowMat()); chCap.position.set(ch.position.x, top + rise + 1.26, -0.4);
  g.add(chCap);
  // door and window (front is +z)
  const doorM = new THREE.MeshStandardMaterial({ map: tex('wood_albedo_slimshi.jpg'), color: 0x5a4030, roughness: 0.8 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.06), doorM); door.position.set(-1.2, 0.95 + 0.05, d / 2 + R + 0.02);
  g.add(door);
  const winM = new THREE.MeshStandardMaterial({ color: 0x302418, emissive: 0xffa040, emissiveIntensity: 0.4, roughness: 0.3 });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.8), winM); win.position.set(1.0, 1.35, d / 2 + R + 0.03);
  win.userData.keep = true;
  g.add(win);
  const frameM = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.9 });
  for (const [x, y, ww, hh] of [[1.0, 1.77, 1.14, 0.07], [1.0, 0.93, 1.14, 0.07], [0.45, 1.35, 0.07, 0.86], [1.55, 1.35, 0.07, 0.86], [1.0, 1.35, 0.04, 0.8], [1.0, 1.35, 1.0, 0.04]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, 0.05), frameM); f.position.set(x, y, d / 2 + R + 0.05); g.add(f);
  }
  const sill = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.08, 0.2, 2, 0.03), snowMat()); sill.position.set(1.0, 0.92, d / 2 + R + 0.12); g.add(sill);
  // woodpile under the eave
  const pileM = new THREE.MeshStandardMaterial({ color: 0xa88a60, roughness: 0.9 });
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
    const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 7), c % 3 ? logM : pileM);
    lg.rotation.x = Math.PI / 2; lg.position.set(-w / 2 + 0.4 + c * 0.15 + (r % 2) * 0.07, 0.08 + r * 0.13, d / 2 + R + 0.45);
    g.add(lg);
  }
  const pileSnow = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.1, 0.55, 2, 0.04), snowMat()); pileSnow.position.set(-w / 2 + 1.0, 0.75, d / 2 + R + 0.45); g.add(pileSnow);
  // snow banked against the walls
  const bank = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, 0.5, 24, 1), snowMat());
  bank.scale.set(w / 2 + 0.7, 1, d / 2 + 0.7); bank.position.y = 0.1;
  g.add(bank);
  P.bakeStatic(g);
  return { group: g, window: winM, chimneyTop: new THREE.Vector3(ch.position.x, top + rise + 1.35, -0.4) };
}

function fabricTexture(color, seam = 'rgba(0,0,0,.35)') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) { x.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.03})`; x.fillRect(0, i, 256, 1); }
  x.strokeStyle = seam; x.lineWidth = 3;
  x.strokeRect(6, 6, 244, 244);
  x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
  // a window band of dark mesh
  x.fillStyle = 'rgba(10,10,14,.75)'; x.fillRect(40, 70, 176, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* A pop-up hub shelter: four bowed fabric walls, a flat-ish top, snow skirt, guy lines. */
export function hubShelter(color = '#b8322a') {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(2.0, 1.9, 2.0, 8, 8, 8);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // bow the walls outward between the hubs and pull the corners in a little
    const bx = 1 - (y / 0.95) ** 2, bz = 1 - (z / 1.0) ** 2, bxx = 1 - (x / 1.0) ** 2;
    if (Math.abs(x) > 0.99) x *= 1 + 0.08 * bx * bz;
    if (Math.abs(z) > 0.99) z *= 1 + 0.08 * bx * bxx;
    if (y > 0.94) y += 0.12 * bxx * bz;
    p.setXYZ(i, x, y + 0.95, z);
  }
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: fabricTexture(color), roughness: 0.85 });
  const tent = P.shadowed(new THREE.Mesh(geo, m));
  g.add(tent);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.2, 4, 1), snowMat()); skirt.rotation.y = Math.PI / 4; skirt.position.y = 0.05;
  g.add(skirt);
  const lineM = new THREE.LineBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.6 });
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(sx * 1.0, 1.6, sz * 1.0), new THREE.Vector3(sx * 1.9, 0, sz * 1.9)]);
    g.add(new THREE.Line(lg, lineM));
  }
  return P.bakeStatic(g);
}

/* A wooden shanty on skids with a stovepipe. */
export function shanty() {
  const g = new THREE.Group();
  const wood = P.woodMat(1, 0xb8a286).clone();
  applyCustomMap(wood, 'map', 'weathered_dock_wood_slimshi.jpg', { repeat: [2, 2] });
  const body = P.shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 1.8), wood)); body.position.y = 1.15;
  const roof = P.shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 2.1), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.6, roughness: 0.5 })));
  roof.position.y = 2.2; roof.rotation.z = 0.12;
  const load = new THREE.Mesh(new RoundedBoxGeometry(2.7, 0.18, 2.1, 2, 0.08), snowMat()); load.position.y = 2.33; load.rotation.z = 0.12;
  const skidM = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9 });
  for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.12), skidM); sk.position.set(0, 0.08, s * 0.75); g.add(sk); }
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.4 }));
  pipe.position.set(0.7, 2.6, 0.3);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.04), new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.8 })); door.position.set(-0.5, 0.95, 0.92);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.35), new THREE.MeshStandardMaterial({ color: 0x302418, emissive: 0xffa040, emissiveIntensity: 0.6 })); win.position.set(0.5, 1.5, 0.91);
  g.add(body, roof, load, pipe, door, win);
  P.bakeStatic(g);
  g.userData.pipeTop = new THREE.Vector3(0.7, 3.05, 0.3);
  return g;
}

/* A snowmobile: hull, hood, windshield, seat, bars, skis and the track. */
export function snowmobile(color = 0xc0282a) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.15 });
  const black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 });
  const hull = P.shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.45, 0.95, 4, 0.18), paint)); hull.position.set(0, 0.55, 0);
  const hood = P.shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint));
  hood.scale.set(1.5, 0.7, 0.95); hood.position.set(0.55, 0.76, 0);
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.42), new THREE.MeshPhysicalMaterial({ color: 0x223040, roughness: 0.05, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  shield.position.set(0.12, 1.12, 0); shield.rotation.set(0, Math.PI / 2, 0.55);
  const seat = P.shadowed(new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.18, 0.5, 3, 0.07), black)); seat.position.set(-0.55, 0.86, 0);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 8), black); bar.rotation.x = Math.PI / 2; bar.position.set(-0.02, 1.05, 0);
  const track = P.shadowed(new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.32, 0.55, 3, 0.12), black)); track.position.set(-0.45, 0.22, 0);
  g.add(hull, hood, shield, seat, bar, track);
  for (const s of [-1, 1]) {
    const ski = P.shadowed(new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.04, 0.14, 2, 0.02), black)); ski.position.set(0.9, 0.04, s * 0.45);
    const tipG = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 10, Math.PI / 2), black); tipG.position.set(1.55, 0.16, s * 0.45); tipG.rotation.z = -Math.PI / 2;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), black); strut.position.set(0.9, 0.25, s * 0.42);
    g.add(ski, tipG, strut);
  }
  const snowTop = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.05, 0.45, 2, 0.02), snowMat()); snowTop.position.set(-0.55, 0.97, 0);
  g.add(snowTop);
  return P.bakeStatic(g);
}

/* Someone else fishing: a bundled-up figure on an upturned bucket by a hole, short rod out. */
export function iceAngler(color = 0x2a4a6a, seed = 1) {
  const rng = seeded(seed);
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e1e22, roughness: 0.9 });
  const bucket = P.shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.4, 16), new THREE.MeshStandardMaterial({ color: [0xe8e0d0, 0xd84a2a, 0x2a6ad8][(rng() * 3) | 0], roughness: 0.6 })));
  bucket.position.y = 0.2;
  const body = P.shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.42, 4, 10), coat)); body.position.set(0, 0.82, 0); body.rotation.x = 0.25;
  const hood = P.shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), coat)); hood.position.set(0, 1.25, 0.1);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.08, 10), new THREE.MeshStandardMaterial({ color: 0xc89878 })); face.position.set(0, 1.23, 0.26);
  const fur = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 14), new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 1 })); fur.position.set(0, 1.23, 0.24);
  const legs = [-1, 1].map((s) => { const l = P.shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.35, 4, 8), dark)); l.position.set(s * 0.13, 0.38, 0.28); l.rotation.x = 1.2; return l; });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.75, 5), dark); rod.position.set(0, 0.3, 0); rod.rotation.x = 1.2;
  const rodPivot = new THREE.Group(); rodPivot.position.set(0.18, 0.62, 0.42); rodPivot.add(rod);
  rodPivot.userData.keep = true; rodPivot.userData.anglerPole = { base: 0, kind: 'jig' };
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: 0.1 })); hole.rotation.x = -Math.PI / 2; hole.position.set(0.2, 0.012, 0.95);
  const slush = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 18), snowMat()); slush.rotation.x = -Math.PI / 2; slush.scale.z = 0.4; slush.position.set(0.2, 0.01, 0.95);
  g.add(bucket, body, hood, face, fur, ...legs, rodPivot, hole, slush);
  return P.bakeStatic(g);
}

/* An old, refrozen hole: a dark disc with a ring of frozen slush. */
function oldHoles(points) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3a44, roughness: 0.2 });
  const disc = new THREE.CircleGeometry(0.1, 14); disc.rotateX(-Math.PI / 2);
  const ring = new THREE.TorusGeometry(0.17, 0.055, 5, 14); ring.rotateX(-Math.PI / 2); ring.scale(1, 0.35, 1);
  for (const q of points) {
    const a = new THREE.Mesh(disc, dark); a.position.set(q.x, 0.006, q.z); g.add(a);
    const b = new THREE.Mesh(ring, snowMat()); b.position.set(q.x, 0.0, q.z); g.add(b);
  }
  return P.bakeStatic(g);
}

/* A line of heaved-up ice slabs where the sheet buckled. */
function pressureRidge(from, to, rng) {
  const pts = [];
  const n = Math.round(from.distanceTo(to) / 0.9);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const x = lerp(from.x, to.x, t) + Math.sin(t * 9) * 2, z = lerp(from.z, to.z, t) + Math.cos(t * 7) * 1.5;
    pts.push({ x: x + rand(-0.4, 0.4), y: rand(-0.1, 0.25), z: z + rand(-0.4, 0.4), ry: rng() * 6, s: 0.4 + rng() * 0.8 });
  }
  const geo = new RoundedBoxGeometry(1.6, 0.35, 1.1, 2, 0.06);
  geo.rotateZ(0.5); geo.rotateX(0.3);
  const m = new THREE.MeshStandardMaterial({ color: 0xc8e2ec, roughness: 0.15, metalness: 0.05, emissive: 0x1a3a48, emissiveIntensity: 0.25 });
  return scatterInstances(geo, m, null, pts);
}

/* Falling snow around the angler: soft flakes that drift with the wind and wrap. */
function snowfall(n, center, { size = 0.045, speed = 0.9 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const map = new THREE.CanvasTexture(c);
  const pos = new Float32Array(n * 3);
  const B = { w: 40, h: 12, d: 40 };
  const seeds = [];
  for (let i = 0; i < n; i++) {
    seeds.push({ x: center.x + rand(-B.w / 2, B.w / 2), y: rand(0, B.h), z: center.z + rand(-B.d * 0.8, B.d * 0.2), p: Math.random() * 10, v: speed * (0.6 + Math.random() * 0.8) });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map, size, transparent: true, depthWrite: false, opacity: 0.9, color: new THREE.Color(1.8, 1.85, 1.95) }));
  pts.frustumCulled = false;
  return {
    pts,
    update(dt, t, wind = 0.6, amount = 1) {
      pts.visible = amount > 0.02;
      pts.material.opacity = 0.9 * clamp(amount, 0, 1);
      for (let i = 0; i < n; i++) {
        const s = seeds[i];
        s.y -= s.v * dt;
        s.x += (wind * 1.2 + Math.sin(t * 0.9 + s.p) * 0.4) * dt;
        s.z += Math.cos(t * 0.7 + s.p * 1.3) * 0.3 * dt;
        if (s.y < 0) { s.y = B.h; s.x = center.x + rand(-B.w / 2, B.w / 2); s.z = center.z + rand(-B.d * 0.8, B.d * 0.2); }
        if (s.x > center.x + B.w / 2) s.x -= B.w;
        pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z;
      }
      geo.attributes.position.needsUpdate = true;
    }
  };
}

/* Ground blizzard: snow snaking across the ice in thin moving streaks. */
function groundDrift(size = 260) {
  const geo = new THREE.PlaneGeometry(size, size, 1, 1); geo.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: SHARED.uTime, uWind: SHARED.uWind },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uWind; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        vec2 p = vec2(vW.x * 0.08 - uTime * (0.9 + uWind), vW.z * 0.7);
        float s = smoothstep(0.62, 0.9, ifb(p)) * smoothstep(0.35, 0.7, ifb(vec2(vW.x * 0.01 - uTime * 0.05, vW.z * 0.03)));
        float fade = 1.0 - smoothstep(20.0, 90.0, length(vW.xz - cameraPosition.xz));
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), s * 0.32 * fade * clamp(uWind, 0.2, 1.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.y = 0.05;
  mesh.renderOrder = 4;
  return mesh;
}

/* Aurora: curtains of light far to the north, folded, with fine vertical rays, slowly
   rippling; green below, fading to violet at the top. Additive, only at night. */
function aurora() {
  const seg = 220;
  const geo = new THREE.PlaneGeometry(1, 1, seg, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;
    const a = lerp(-1.25, 1.25, u);
    const r = 1500 + Math.sin(u * 9.0) * 120 + Math.sin(u * 23.0) * 40;
    p.setXYZ(i, Math.sin(a) * r, 300 + v * 520 + Math.sin(u * 13.0) * 50, -Math.cos(a) * r);
  }
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: SHARED.uTime, uAmt: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime, uAmt; varying vec2 vUv;
      ${GLSL_NOISE}
      void main(){
        float x = vUv.x, y = vUv.y;
        float fold = ifb(vec2(x * 6.0 + uTime * 0.03, uTime * 0.05));
        float rays = ivn(vec2(x * 260.0 + fold * 30.0, uTime * 0.4)) * 0.6 + ivn(vec2(x * 90.0 - uTime * 0.1, 1.0)) * 0.4;
        float edge = fold * 0.25 + ivn(vec2(x * 40.0, uTime * 0.2)) * 0.06;
        float base = smoothstep(0.0, 0.05, y - edge) * (1.0 - smoothstep(0.1, 0.7, y - edge)) * (1.0 + 1.5 * exp(-(y - edge) * 14.0));
        float band = smoothstep(0.25, 0.6, ifb(vec2(x * 3.0 - uTime * 0.02, 4.0)));
        float a = base * band * (0.15 + pow(rays, 2.0) * 1.3) * smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.92, x);
        vec3 col = mix(vec3(0.25, 1.0, 0.5), vec3(0.75, 0.25, 0.85), smoothstep(0.45, 0.95, y));
        gl_FragColor = vec4(col * a * 0.9 * uAmt, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/* Smoke from a chimney: soft grey puffs that rise, widen and lean with the wind. */
function smoke(fx, at, { rate = 3, size = 0.6 } = {}) {
  let acc = 0;
  return (dt, wind) => {
    acc += dt * rate;
    while (acc > 1) {
      acc -= 1;
      fx.normal.spawn(at.x + rand(-0.1, 0.1), at.y, at.z + rand(-0.1, 0.1), {
        life: 5 + Math.random() * 3, vx: 0.3 + wind * 0.8, vy: 0.7 + Math.random() * 0.3, vz: rand(-0.1, 0.1),
        grav: -0.02, drag: 0.15, size, grow: 4, alpha: 0.22, color: [0.78, 0.8, 0.84], wobble: 0.3
      });
    }
  };
}

function frostCracks(points) {
  const map = customCutoutAlphaTex('vfx_ice_crack_frost_crystals_cutout', {
    size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
  });
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaMap: map,
    transparent: true,
    alphaTest: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
    color: 0xeaf6ff,
    roughness: 0.3,
    emissive: 0x8aaec0,
    emissiveIntensity: 0.14
  });
  const g = new THREE.Group();
  for (const p of points) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = p.rz || 0;
    m.position.set(p.x, p.y, p.z);
    m.renderOrder = 2.2;
    g.add(m);
  }
  return g;
}

/* ---------- 冰湖 ---------- */

export function buildIce(ctx) {
  const q = ctx.quality || { grass: 0.7 };
  SNOW_M = null; ICICLE_M = null;     // the previous swim's materials were disposed with it
  const root = new THREE.Group();
  const rng = seeded(501);
  const fx = ctx.fx, sky = ctx.sky;
  // ground: flat under the ice, rising in snowy hills beyond the shore
  const h = (x, z) => {
    const r = lakeR(x, z);
    if (r < 1) return -ICE_T - depthAt(x, z);      // the lake bed, seen from under the ice
    const s = r - 1;
    return -0.2 + s * 9 + Math.pow(s, 1.6) * 60 + (fbm(x * 0.02, z * 0.02, 4) + 0.2) * 14 * smooth(0, 0.4, s);
  };
  root.add(buildTerrain(h, { x0: -260, z0: -320, w: 560, h: 480, res: 2.0, material: snowGroundMaterial() }));
  // the country beyond the lake: snowy ridges rolling away, with the far range in the haze
  {
    const land = terrainFn((x, z) => {
      const s2 = Math.max(0, lakeR(x, z) - 1);
      const t = smooth(0.55, 1.1, s2);
      return { y: h(x, z) * (1 - t) + (60 + s2 * 120) * t, relief: (30 + s2 * 90) * t, rough: 0.6 * t };
    }, { seed: 44.2, relief: 1, gully: 0.9 });
    const hole = (x, z) => ((x > -258 && x < 298 && z > -318 && z < 158) ? -120 : land(x, z));
    root.add(gradedTerrain(hole, { cx: CX, cz: CZ, half: 1400, growth: 0.055, centreRes: 8, material: snowGroundMaterial() }));
    const pineMapI = tex('pine_card_slimshi.png'); pineMapI.wrapS = pineMapI.wrapT = THREE.ClampToEdgeWrapping;
    root.add(mixedForest({
      heightFn: land, rng, eye: { x: 0, z: 0 }, nearR: 60, shadowR: 0,
      area: { x: -1200, z: -1400, w: 2600, h: 2400 }, count: Math.round(48000 * Math.max(0.4, q.grass)),
      density: (x, z) => {
        const s2 = lakeR(x, z) - 1;
        if (s2 < 1.3) return 0;                       // the near shore has its own pines
        const y = land(x, z);
        if (y > 260) return 0;
        return smooth(0.05, 0.5, fbm(x * 0.005 + 9, z * 0.005, 4) + 0.35) * (1 - smooth(200, 260, y));
      },
      species: [
        { key: 'ic-p1', tpl: pineTemplate(11, { height: 13 }), mat: foliageMaterial(pineMapI, { sway: 0.06, translucency: 0.15, color: 0x8fa496, snow: 0.75 , leaf: 'evergreen' }), leafMap: pineMapI, leafColor: 0x9fb4a6, s: [0.8, 1.5], weight: () => 1 },
        { key: 'ic-p2', tpl: pineTemplate(12, { height: 16 }), mat: foliageMaterial(pineMapI, { sway: 0.06, translucency: 0.15, color: 0x8496a0, snow: 0.8 , leaf: 'evergreen' }), leafMap: pineMapI, leafColor: 0x94a6b0, s: [0.85, 1.6], weight: (x, z, y) => 0.7 + smooth(60, 180, y) }
      ]
    }));
  }
  root.add(farRidges({ radius: 1800, height: 370, color: 0x93a4b4, fogColor: 0xd6dee6, seed: 51, center: [CX, CZ], layers: 3, jag: 0.95 }));
  root.add(createVistaHorizon('ice', { center: [CX, CZ], innerRadius: 1180, outerRadius: 1400, innerHeight: 460, outerHeight: 620, yOffset: -26 }));
  // the ice sheet
  const sheetGeo = new THREE.PlaneGeometry(700, 700, 1, 1); sheetGeo.rotateX(-Math.PI / 2);
  const sheet = new THREE.Mesh(sheetGeo, iceSheetMaterial());
  sheet.position.set(CX, 0, CZ);
  sheet.receiveShadow = true;
  sheet.userData.terrain = true;
  root.add(sheet);
  root.add(groundDrift());
  // the ice seen from below: milky blue, brighter where it is thin, with cracks
  const underGeo = new THREE.PlaneGeometry(700, 700, 1, 1); underGeo.rotateX(Math.PI / 2);
  const underMat = new THREE.MeshStandardMaterial({ color: 0x6a98aa, map: tex('ice_albedo_slimshi.jpg', { repeat: 60 }), emissive: 0x3a6a7e, emissiveIntensity: 0.5, roughness: 0.25, side: THREE.FrontSide });
  const under = new THREE.Mesh(underGeo, underMat);
  under.position.set(CX, -ICE_T, CZ);
  under.userData.terrain = true;
  root.add(under);
  // shoreline: snow piled along the edge where the ice meets land
  const shorePts = [];
  for (let i = 0; i < 260; i++) {
    const a = (i / 260) * Math.PI * 2;
    // walk out from the centre until the ground rises
    let r = 0.9; let x = 0, z = 0;
    for (let k = 0; k < 40; k++) { x = CX + Math.cos(a) * RX * r; z = CZ + Math.sin(a) * RZ * r; if (lakeR(x, z) >= 1) break; r += 0.01; }
    shorePts.push({ x, y: -0.1, z, ry: rng() * 6, s: 0.8 + rng() * 1.4 });
  }
  const moundGeo = new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); moundGeo.scale(1.4, 0.35, 1);
  root.add(scatterInstances(moundGeo, snowMat(), null, shorePts, { castShadow: false }));
  // rocks along the shore, snow capped
  root.add(scanRocks(shorePts.filter((_, i) => i % 3 === 0).map((q) => ({ ...q, y: 0.0, s: (0.6 + rng() * 1.6) * 2.2 })), { kit: 'boulders', waterY: -5, moss: 0, tint: 0x9a9aa0, grey: 0.7, snow: 1 }));
  // forest: snowy pines all round, bare birches near the point
  const pineMap = tex('pine_card_slimshi.png'); pineMap.wrapS = pineMap.wrapT = THREE.ClampToEdgeWrapping;
  const pineMat = foliageMaterial(pineMap, { sway: 0.06, translucency: 0.15, color: 0x8fa496, snow: 0.75 , leaf: 'evergreen' });
  root.add(forest(pineTemplate(11, { height: 13 }), pineMat, samplePoints(120, { x: -110, z: -120, w: 140, h: 200 }, (x, z, r) => {
    const s = lakeR(x, z) - 1;
    if (s < 0.04 || s > 0.5) return null;
    return { y: h(x, z) - 0.12, ry: r() * 6, s: 0.7 + r() * 0.6 };
  }, rng)));
  {
    const snowPineMap = customCutoutAlphaTex('foliage_pine_bough_snow_dusted_cutout', {
      size: 512, low: 8, high: 38, chromaWeight: 0.56, clampEdge: true
    });
    const snowPineMat = foliageMaterial(snowPineMap, { sway: 0.06, translucency: 0.30, color: 0xe6efe8, leaf: 'evergreen' });
    snowPineMat.mat.side = THREE.DoubleSide; snowPineMat.mat.alphaTest = 0.30;
    if (snowPineMat.depth) { snowPineMat.depth.side = THREE.DoubleSide; snowPineMat.depth.alphaTest = 0.30; }
    const snowPinePts = samplePoints(34, { x: -120, z: -132, w: 170, h: 226 }, (x, z, r) => {
      const s = lakeR(x, z) - 1;
      if (s < 0.03 || s > 0.34) return null;
      const y = h(x, z);
      return { x, y: y + 2.4 + r() * 1.0, z, ry: r() * 6, s: 0.85 + r() * 0.6, sy: 0.9 + r() * 0.3 };
    }, rng);
    if (snowPinePts.length) root.add(scatterInstances(cardGeometry(3.8, 3.4, 3), snowPineMat.mat, snowPineMat.depth, snowPinePts, { castShadow: false, tint: 0.14 }));
  }
  // the pines all round the lake: real near the angler's bank, impostors across the water
  root.add(mixedForest({
    heightFn: h, rng, eye: { x: 0, z: 0 }, nearR: 90, shadowR: 0,
    area: { x: -260, z: -320, w: 560, h: 480 }, count: Math.round(4200 * Math.max(0.5, q.grass)),
    density: (x, z) => {
      const s2 = lakeR(x, z) - 1;
      if (s2 < 0.05 || s2 > 1.4) return 0;
      if (x < 30 && x > -110 && z > -120 && z < 80 && s2 < 0.5) return 0;
      return 0.9;
    },
    species: [
      { key: 'ic-n12', tpl: pineTemplate(12, { height: 15 }), mat: pineMat, leafMap: pineMap, leafColor: 0x9fb4a6, s: [0.8, 1.5], weight: () => 1 },
      { key: 'ic-n11', tpl: pineTemplate(11, { height: 13 }), mat: pineMat, leafMap: pineMap, leafColor: 0x9fb4a6, s: [0.75, 1.4], weight: () => 0.8 }
    ]
  }));
  for (let i = 0; i < 7; i++) {
    const t = PL.deadTree(531 + i);
    const a = rng();
    const x = -26 - a * 12, z = -6 - i * 6 + rng() * 3;
    if (lakeR(x, z) < 1.02) continue;
    t.position.set(x, h(x, z) - 0.1, z); t.scale.setScalar(1.2 + rng() * 0.6); t.rotation.y = rng() * 6;
    root.add(t);
  }
  // the cabin on the point, with smoke
  const cabin = logCabin();
  const cabX = -36, cabZ = -24;
  cabin.group.position.set(cabX, h(cabX, cabZ) - 0.1, cabZ);
  cabin.group.rotation.y = 1.25;
  root.add(cabin.group);
  cabin.group.updateMatrixWorld(true);
  const chimney = cabin.chimneyTop.clone().applyMatrix4(cabin.group.matrixWorld);
  const cabinSmoke = smoke(fx, chimney, { rate: 2.5, size: 0.8 });
  // the camp on the ice: shelters, a shanty, snowmobile, other anglers, old holes
  const camp = [
    [hubShelter('#b8322a'), -5.5, -10, 0.4], [hubShelter('#2a5aa8'), 38, -52, -0.3], [hubShelter('#d89a2a'), -8, -66, 0.9], [hubShelter('#3a7a4a'), 26, -44, 0.2]
  ];
  for (const [o, x, z, ry] of camp) { o.position.set(x, 0, z); o.rotation.y = ry; root.add(o); }
  const sh = shanty(); sh.position.set(58, 0, -36); sh.rotation.y = -0.6; root.add(sh);
  sh.updateMatrixWorld(true);
  const shantySmoke = smoke(fx, sh.userData.pipeTop.clone().applyMatrix4(sh.matrixWorld), { rate: 1.6, size: 0.4 });
  const sled = snowmobile(); sled.position.set(-8.5, 0, -5); sled.rotation.y = 2.2; root.add(sled);
  const sled2 = snowmobile(0x1a4a8a); sled2.position.set(29, 0, -38); sled2.rotation.y = -0.6; root.add(sled2);
  // gear left by the sled: a wooden crate and a folding stool
  { const c = scanProp('wooden_crate_01', { ry: 1.9 }); c.position.set(-7.2, 0, -3.6); root.add(c); }
  { const st = scanProp('folding_wooden_stool', { ry: 0.6 }); st.position.set(-6.4, 0, -6.6); root.add(st); }
  const others = [[iceAngler(0x6a2a2a, 1), 6, -9, 0.3], [iceAngler(0x2a4a3a, 2), 30, -34, -0.5], [iceAngler(0x3a3a5a, 3), -4, -40, 0.2], [iceAngler(0x7a5a2a, 4), 70, -60, -0.9]];
  for (const [o, x, z, ry] of others) { o.position.set(x, 0, z); o.rotation.y = ry + Math.PI; root.add(o); }
  root.add(oldHoles(samplePoints(26, { x: -12, z: -22, w: 30, h: 20 }, (x, z) => (Math.hypot(x, z) < 2.5 ? null : {}), rng)));
  root.add(pressureRidge(new THREE.Vector3(-30, 0, -110), new THREE.Vector3(150, 0, -95), rng));
  root.add(frostCracks([
    { x: 0.8, y: 0.012, z: -1.6, w: 6.2, h: 5.4, rz: 0.18 },
    { x: -6.0, y: 0.012, z: -9.8, w: 4.8, h: 4.2, rz: -0.42 },
    { x: 6.2, y: 0.012, z: -9.2, w: 4.5, h: 3.8, rz: 0.74 },
    { x: -3.8, y: 0.012, z: -39.8, w: 3.8, h: 3.2, rz: 1.12 },
    { x: 29.6, y: 0.012, z: -34.5, w: 4.6, h: 3.8, rz: -0.36 },
    { x: 55.4, y: 0.012, z: -75.2, w: 6.4, h: 5.6, rz: 0.52 }
  ]));
  // footpath and sled tracks: darker compacted snow lines toward the camp
  const trackM = new THREE.MeshStandardMaterial({ color: 0xc8d0dc, roughness: 0.95, transparent: true, opacity: 0.55, depthWrite: false });
  for (const [x0, z0, x1, z1] of [[0, 3, -5.5, -10], [0, 3, -8.5, -5], [-8.5, -5, 58, -36], [-30, -20, 0, 3]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    for (const off of [-0.45, 0.45]) {
      const tr = new THREE.Mesh(new THREE.PlaneGeometry(0.28, len), trackM);
      tr.rotation.x = -Math.PI / 2; tr.rotation.z = Math.atan2(x1 - x0, z1 - z0);
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      tr.position.set((x0 + x1) / 2 + nx * off, 0.008, (z0 + z1) / 2 + nz * off);
      tr.renderOrder = 2;
      root.add(tr);
    }
  }
  // weather and sky things
  const angler = new THREE.Vector3(0.42, 1.68, -1.62);
  const flakes = snowfall(1600, angler, { size: 0.055 });
  root.add(flakes.pts);
  const aur = aurora();
  aur.position.set(CX, 0, CZ);
  root.add(aur);

  /* the hole you fish through: a disc of black water in a ring of slush, built by the method */
  const holeWater = {
    mesh: new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshPhysicalMaterial({ color: 0x050c10, roughness: 0.05, metalness: 0, clearcoat: 1 })),
    uniforms: { uUseRefl: { value: 0 } },
    level: -0.06,
    heightAt(x, z) { return holeWater.level; },
    addRipple() {}, update() {}, renderReflection() {}
  };
  holeWater.mesh.rotation.x = -Math.PI / 2;
  holeWater.mesh.visible = false;
  root.add(holeWater.mesh);

  const spot = {
    // the ice method calls this when a hole is drilled (and with r = 0 when it moves on)
    cutHole(x, z, r) { if (ICE_SHEET_U) ICE_SHEET_U.uHole.value.set(x, z, r); },
    id: 'ice', root, water: holeWater, heightFn: (x, z) => (lakeR(x, z) < 1 ? 0 : h(x, z)), angler, look: new THREE.Vector3(0.12, -0.32, -1).normalize(), shoreZ: 6,
    frozen: true, iceT: ICE_T,
    cast: { minDist: 0, maxDist: 0 },
    fishZone: (x, z) => lakeR(x, z) < 0.98,
    /* water depth under the ice: a weedy flat near the point, a drop-off, a deep basin */
    depthAt,
    /* three places to drill, each with its own depth and fish */
    holes: [
      { id: 'flat', zh: '杂草浅滩', en: 'Weedy flat', x: 0.6, z: -2.2 },
      { id: 'drop', zh: '陡坡', en: 'Drop-off', x: 22, z: -40 },
      { id: 'basin', zh: '深坑', en: 'Deep basin', x: 55, z: -75 }
    ],
    defaults: { time: 'morning', weather: 'cloudy' }, fog: makeFog(0xd6dee6, 0.0035, 0.03),
    ambience: 'ice',
    life: { water: false, insects: false, birdColor: 0x1c1c20 },
    update(dt, t) {
      const night = sky ? sky.current.night : 0;
      const iceCarrier = sheet.material && sheet.material.userData && sheet.material.userData.vol7IceCarrier;
      const iceUniform = sheet.material && sheet.material.userData && sheet.material.userData.vol7IceUniform;
      if (iceCarrier && iceCarrier.map && iceUniform && iceUniform.value !== iceCarrier.map) iceUniform.value = iceCarrier.map;
      aur.material.uniforms.uAmt.value = clamp((night - 0.4) / 0.5, 0, 1) * (sky && sky.weather.cloud > 0.4 ? 0.25 : 1);
      const wind = sky ? sky.weather.wind : 0.6;
      flakes.update(dt, t, wind, sky ? (sky.weather.snow != null ? sky.weather.snow : sky.weather.cloud > 0.2 ? 0.6 : 0.15) : 0.5);
      cabinSmoke(dt, wind); shantySmoke(dt, wind);
      cabin.window.emissiveIntensity = 0.3 + night * 2.2 + Math.sin(t * 7) * 0.05 * night;
      underMat.emissiveIntensity = 0.5 * (1 - night * 0.85);
    },
    dispose() {}
  };
  populateSpotStructures(spot, {
    water: holeWater,
    seed: 501,
    spawnCount: 0,
    landmarks: [
      { type: 'weeds', kind: 'weeds', x: 1.8, z: -3.5, r: 3.6, depth: depthAt(1.8, -3.5), zh: '冰下水草带', en: 'Under-ice weed flat' },
      { type: 'reef', kind: 'rocks', x: 24, z: -42, r: 4.2, depth: depthAt(24, -42), zh: '冰下陡坡乱石', en: 'Drop-off boulder ledge' },
      { type: 'snag', kind: 'timber', x: 12, z: -16, r: 3.0, depth: depthAt(12, -16), zh: '冰底沉木', en: 'Submerged log' }
    ]
  });
  return spot;
}
