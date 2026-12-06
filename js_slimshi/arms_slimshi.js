/* First-person hands and standalone arms: sculpted WebXR anatomical hands with subsurface
   human skin shader, 5-digit glossy fingernails, metacarpal palm arch, tendon-coupled phalanges
   (θ_DIP ≈ 0.68 θ_PIP), and technical outdoor ripstop sleeves with Velcro cinch cuffs. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, lerp, V } from './core_slimshi.js';
import { ribbedCuff, knitMaterial, clothMaterial, clothTube, makeVelcroCuff } from './cloth_slimshi.js';
import { sdMin, moveShapes } from './contact_slimshi.js';
import { createFitter, metaArch } from './gripfit_slimshi.js';
import { applyCustomMap } from './customtex_slimshi.js';

const handFiles = { 1: './assets_slimshi/hands/hand_right_slimshi.glb', '-1': './assets_slimshi/hands/hand_left_slimshi.glb' };
const handLoads = {};
function loadHand(side) {
  if (!handLoads[side]) handLoads[side] = new Promise((res, rej) => new GLTFLoader().load(handFiles[side], (g) => res(g.scene), undefined, rej));
  return handLoads[side];
}
const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
export const FIT_STATS = { n: 0, ms: 0, cold: 0, max: 0 };
const PHAL = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'];

/* ---------- Procedural Subsurface Skin Micro-Relief Fallback Texture ----------
   Seamless 256x256 macro skin albedo in warm healthy outdoor complexion with isotropic
   triangular Langer's micro-furrows and fine pores; streams in `hand_skin_subsurface_slimshi.jpg`
   via customtex_slimshi.js when available. */
let procSkinTex = null;
function skinMicroTexture() {
  if (procSkinTex) return procSkinTex;
  const N = 256;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#cf9c80';
  g.fillRect(0, 0, N, N);
  let seed = 9137;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // Subtle dermal melanin & capillary blotches
  for (let i = 0; i < 180; i++) {
    const x = rnd() * N, y = rnd() * N, r = 10 + rnd() * 26;
    const warm = rnd() < 0.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, warm ? 'rgba(216,138,116,0.08)' : 'rgba(192,148,122,0.07)');
    gr.addColorStop(1, 'rgba(207,156,128,0)');
    g.fillStyle = gr;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill();
    }
  }
  // Isotropic triangular skin micro-relief crinkles (3 intersecting orientations)
  g.lineWidth = 0.7;
  for (const ang of [0.22, 1.27, 2.31]) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let k = 0; k < 56; k++) {
      const p0x = rnd() * N, p0y = rnd() * N, len = 14 + rnd() * 24;
      g.strokeStyle = `rgba(148,100,78,${(0.05 + rnd() * 0.05).toFixed(3)})`;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        g.beginPath();
        g.moveTo(p0x + ox - dx * len * 0.5, p0y + oy - dy * len * 0.5);
        g.lineTo(p0x + ox + dx * len * 0.5, p0y + oy + dy * len * 0.5);
        g.stroke();
      }
    }
  }
  // Fine pores
  for (let i = 0; i < 900; i++) {
    const x = rnd() * N, y = rnd() * N;
    g.fillStyle = `rgba(135,88,68,${(0.05 + rnd() * 0.06).toFixed(3)})`;
    g.fillRect(x, y, 1.1, 1.1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3.2, 3.2);
  t.anisotropy = 8;
  t.userData.shared = true;
  procSkinTex = t;
  return t;
}

/* ---------- Realistic Subsurface Human Hand Skin + 5-Digit Clearcoat Nails ----------
   Evaluated in bind space (vBind) so palmar creases, knuckle redness, joint folds and all five
   fingernails stay anatomically locked to the skin as fingers flex and arch. */
function humanSkinMaterial(spec) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinMicroTexture(),
    roughness: 0.48,
    metalness: 0.0,
    sheen: 0.54,
    sheenColor: new THREE.Color(0xe6846c),
    sheenRoughness: 0.46,
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
    envMapIntensity: 1.35
  });
  applyCustomMap(m, 'map', 'hand_skin_subsurface_slimshi.jpg', { repeat: [3.2, 3.2], srgb: true });

  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPalmP = { value: spec.palmP };
    sh.uniforms.uPalmN = { value: spec.palmN };
    sh.uniforms.uAcross = { value: spec.across };
    sh.uniforms.uDistal = { value: spec.distal };
    sh.uniforms.uKnuckles = { value: spec.knuckles }; // 14 joints: 4x[MCP,PIP,DIP] + thumb[MCP,IP]
    sh.uniforms.uNailA = { value: spec.nailA };       // 5 DIP/IP origins
    sh.uniforms.uNailB = { value: spec.nailB };       // 5 tips
    sh.uniforms.uNailN = { value: spec.nailN };       // 5 dorsal nail normals

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vBind;
      uniform vec3 uPalmP, uPalmN, uAcross, uDistal;
      uniform vec3 uKnuckles[14];
      uniform vec3 uNailA[5], uNailB[5], uNailN[5];
      float gh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float gn(vec3 p){
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float vNail = 0.0, vPalm = 0.0, vCrease = 0.0, vNailEdge = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float palmSigned = dot(vBind - uPalmP, uPalmN);
        float palmSide = smoothstep(-0.004, 0.005, palmSigned);
        vec3 relP = vBind - uPalmP;
        float uX = dot(relP, uAcross);   // + toward index/thumb, - toward pinky
        float uZ = dot(relP, uDistal);   // + toward fingertips, - toward wrist

        // Multi-scale organic skin variation over the albedo texture
        float micro = gn(vBind * 420.0) * 0.55 + gn(vBind * 115.0) * 0.45;
        vec3 skinC = diffuseColor.rgb * (0.94 + 0.11 * micro);

        // Dorsal warmth vs pinkish-peach vascular palmar pads
        vec3 dorsalTint = pow(vec3(0.79, 0.58, 0.47), vec3(2.2));
        vec3 palmarTint = pow(vec3(0.87, 0.59, 0.53), vec3(2.2));
        skinC = mix(mix(skinC, dorsalTint, 0.28), mix(skinC, palmarTint, 0.46), palmSide);

        // Subsurface capillary warmth at fingertips & thumb pad
        float tipWarm = smoothstep(0.045, 0.105, uZ);
        skinC = mix(skinC, pow(vec3(0.84, 0.48, 0.43), vec3(2.2)), tipWarm * 0.28);

        // Knuckle blush & concentric dorsal/palmar joint flexion folds across all 14 joints
        float knuckBlush = 0.0, jCrease = 0.0, jHalo = 0.0;
        for (int j = 0; j < 14; j++) {
          vec3 dv = vBind - uKnuckles[j];
          float dist2 = dot(dv, dv);
          bool isMcp = (j == 0 || j == 3 || j == 6 || j == 9 || j == 12);
          float rBlush = isMcp ? 0.0115 : 0.0080;
          knuckBlush += exp(-dist2 / (rBlush * rBlush)) * (isMcp ? 0.75 : 0.95);
          // Elliptical transverse joint skin fold along the finger axis
          float along = dot(dv, uDistal);
          float radial = length(dv - uDistal * along);
          if (radial < 0.013) {
            float w = isMcp ? 0.0022 : 0.0014;
            jCrease += exp(-(along * along) / (w * w)) * exp(-(radial * radial) / 0.00014);
            jHalo += exp(-(along * along) / (w * w * 5.5)) * exp(-(radial * radial) / 0.00016);
          }
        }
        knuckBlush = clamp(knuckBlush, 0.0, 1.2) * (1.0 - palmSide * 0.65);
        skinC = mix(skinC, pow(vec3(0.82, 0.47, 0.42), vec3(2.2)), clamp(knuckBlush * 0.30, 0.0, 0.36));

        // Three major anatomical palmar creases (distal transverse, proximal transverse, thenar life-line)
        float pLines = 0.0;
        if (palmSide > 0.15 && uZ > -0.042 && uZ < 0.036 && abs(uX) < 0.042) {
          float cDistal = exp(-pow((uZ - 0.018 + uX * 0.18) / 0.0015, 2.0)) * smoothstep(0.036, -0.005, uX);
          float cProx = exp(-pow((uZ - 0.003 - uX * 0.24) / 0.0015, 2.0)) * smoothstep(-0.034, 0.012, uX);
          float rThenar = length(vec2(uX - 0.028, uZ + 0.022)) - 0.030;
          float cThenar = exp(-pow(rThenar / 0.0016, 2.0)) * smoothstep(0.026, -0.028, uZ);
          pLines = clamp(cDistal + cProx + cThenar, 0.0, 1.0) * palmSide;
        }

        float totalCrease = clamp(jCrease * (0.65 - 0.25 * palmSide) + pLines * 0.85, 0.0, 1.0);
        skinC = mix(skinC, skinC * pow(vec3(0.76, 0.62, 0.59), vec3(2.2)), totalCrease * 0.52);
        skinC *= 1.0 + clamp(jHalo - jCrease, 0.0, 1.0) * 0.07 * (1.0 - palmSide);

        // 5-Digit Fingernails: rosy keratin plate, pale basal lunula, cuticle & ivory free tip
        float nailMask = 0.0, nailEdge = 0.0;
        vec3 nailCol = skinC;
        for (int k = 0; k < 5; k++) {
          vec3 ab = uNailB[k] - uNailA[k];
          float segL = max(1e-4, length(ab));
          vec3 ax = ab / segL;
          vec3 rv = vBind - uNailA[k];
          float u = dot(rv, ax) / segL;
          if (u > 0.16 && u < 1.06) {
            vec3 rad = rv - ax * (u * segL);
            float upD = dot(rad, uNailN[k]);
            if (upD > 0.0008) {
              vec3 sideAx = normalize(cross(uNailN[k], ax));
              float halfW = (k == 4) ? 0.0064 : ((k == 3) ? 0.0043 : 0.0051);
              float lat = abs(dot(rad, sideAx)) / halfW;
              float uNorm = (u - 0.24) / 0.72; // 0 at cuticle, 1 at free tip
              // Squircle nail contour
              float sq = pow(clamp(abs(uNorm - 0.5) * 2.0, 0.0, 1.5), 3.2) + pow(lat, 3.0);
              float mNail = (1.0 - smoothstep(0.78, 1.02, sq)) * smoothstep(0.0008, 0.0026, upD);
              if (mNail > nailMask) {
                nailMask = mNail;
                nailEdge = mNail * (1.0 - mNail) * 4.0;
                vec3 bed = pow(vec3(0.89, 0.69, 0.66), vec3(2.2));
                float lunula = (1.0 - smoothstep(0.12, 0.28, uNorm)) * (1.0 - lat * lat * 0.75);
                float tipRim = smoothstep(0.78, 0.90, uNorm);
                vec3 nc = mix(bed, pow(vec3(0.95, 0.87, 0.84), vec3(2.2)), clamp(lunula * 0.55, 0.0, 1.0));
                nc = mix(nc, pow(vec3(0.94, 0.90, 0.85), vec3(2.2)), tipRim * 0.78);
                nailCol = nc;
              }
            }
          }
        }
        skinC = mix(skinC, pow(vec3(0.74, 0.49, 0.45), vec3(2.2)), nailEdge * 0.45);
        skinC = mix(skinC, nailCol, nailMask * 0.90);

        vNail = nailMask;
        vPalm = palmSide;
        vCrease = totalCrease;
        vNailEdge = nailEdge;
        diffuseColor.rgb = skinC;
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(0.50, 0.42, vPalm) + vCrease * 0.08, 0.13, vNail);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float hS = gn(vBind * 2500.0) * 0.000048 + gn(vBind * 720.0) * 0.000075 - vCrease * 0.00042;
        float hN = vNail * 0.00032 - vNailEdge * 0.00028;
        float hh = mix(hS, hN * 0.35, vNail * 0.85);
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
        normal = normalize(abs(det) * normal - grad);
      }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.clearcoat = mix(0.06, 0.74, vNail);
      material.clearcoatRoughness = mix(0.56, 0.08, vNail);
      material.sheenColor = mix(vec3(0.32, 0.14, 0.11), vec3(0.04), vNail);
      material.sheenRoughness = mix(0.46, 0.25, vNail);`);
  };
  m.customProgramCacheKey = () => 'humanSkinSubsurfaceV2';
  return m;
}

/* ---------- Loop subdivision for skinned mesh ---------- */
function loopSubdivide(geo) {
  const pos = geo.attributes.position, uvA = geo.attributes.uv, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const index = geo.index.array;
  const nV = pos.count;
  const key = (i) => `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`;
  const canon = new Int32Array(nV), keyId = new Map();
  for (let i = 0; i < nV; i++) { const k = key(i); if (!keyId.has(k)) keyId.set(k, i); canon[i] = keyId.get(k); }
  const ek = (a, b) => (a < b ? a * nV + b : b * nV + a);
  const edges = new Map(), nbrs = new Map();
  const addN = (a, b) => { if (!nbrs.has(a)) nbrs.set(a, new Set()); nbrs.get(a).add(b); };
  for (let f = 0; f < index.length; f += 3) {
    const v = [canon[index[f]], canon[index[f + 1]], canon[index[f + 2]]];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3], c = v[(e + 2) % 3];
      const k = ek(a, b);
      if (!edges.has(k)) edges.set(k, { a, b, opp: [] });
      edges.get(k).opp.push(c);
      addN(a, b); addN(b, a);
    }
  }
  const P = (i, o) => o.set(pos.getX(i), pos.getY(i), pos.getZ(i));
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const bnd = new Map();
  for (const e of edges.values()) if (e.opp.length === 1) { for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) { if (!bnd.has(x)) bnd.set(x, []); bnd.get(x).push(y); } }
  const smoothOld = new Map();
  for (const [v, set] of nbrs) {
    const o = new THREE.Vector3();
    if (bnd.has(v) && bnd.get(v).length >= 2) {
      const b = bnd.get(v);
      P(v, o).multiplyScalar(0.75).addScaledVector(P(b[0], va), 0.125).addScaledVector(P(b[1], vb), 0.125);
    } else {
      const n = set.size, beta = n > 3 ? 3 / (8 * n) : 3 / 16;
      P(v, o).multiplyScalar(1 - n * beta);
      for (const u of set) o.addScaledVector(P(u, va), beta);
    }
    smoothOld.set(v, o);
  }
  const edgePos = (a, b) => {
    const e = edges.get(ek(canon[a], canon[b]));
    const o = new THREE.Vector3();
    if (!e || e.opp.length !== 2) return o.addVectors(P(a, va), P(b, vb)).multiplyScalar(0.5);
    return o.addVectors(P(e.a, va), P(e.b, vb)).multiplyScalar(0.375).addScaledVector(P(e.opp[0], vc), 0.125).addScaledVector(P(e.opp[1], vc), 0.125);
  };
  const outP = [], outUV = [], outSI = [], outSW = [], outIdx = [];
  const copyOld = new Int32Array(nV).fill(-1);
  const pushV = (p, uv, idx4, w4) => { outP.push(p.x, p.y, p.z); outUV.push(uv[0], uv[1]); outSI.push(...idx4); outSW.push(...w4); return outP.length / 3 - 1; };
  const oldV = (i) => {
    if (copyOld[i] >= 0) return copyOld[i];
    const p = smoothOld.get(canon[i]) || P(i, new THREE.Vector3());
    copyOld[i] = pushV(p, [uvA.getX(i), uvA.getY(i)], [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)]);
    return copyOld[i];
  };
  const midCache = new Map();
  const midV = (a, b) => {
    const k = a < b ? a * nV + b : b * nV + a;
    if (midCache.has(k)) return midCache.get(k);
    const wmap = new Map();
    for (const i of [a, b]) for (let c = 0; c < 4; c++) {
      const j = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)][c], w = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)][c] * 0.5;
      if (w > 0) wmap.set(j, (wmap.get(j) || 0) + w);
    }
    const top = [...wmap.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
    while (top.length < 4) top.push([0, 0]);
    const tot = top.reduce((s0, x) => s0 + x[1], 0) || 1;
    const id = pushV(edgePos(a, b), [(uvA.getX(a) + uvA.getX(b)) / 2, (uvA.getY(a) + uvA.getY(b)) / 2], top.map((x) => x[0]), top.map((x) => x[1] / tot));
    midCache.set(k, id);
    return id;
  };
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f], b = index[f + 1], c = index[f + 2];
    const A = oldV(a), B = oldV(b), C = oldV(c);
    const ab = midV(a, b), bc = midV(b, c), ca = midV(c, a);
    outIdx.push(A, ab, ca, ab, B, bc, ca, bc, C, ab, bc, ca);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(outUV, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outSI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outSW, 4));
  g.setIndex(outIdx);
  g.computeVertexNormals();
  const n = g.attributes.normal, p2 = g.attributes.position;
  const acc = new Map(), k2 = (i) => `${Math.round(p2.getX(i) * 1e5)},${Math.round(p2.getY(i) * 1e5)},${Math.round(p2.getZ(i) * 1e5)}`;
  for (let i = 0; i < p2.count; i++) { const k = k2(i); const v = acc.get(k) || new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); acc.set(k, v); }
  for (let i = 0; i < p2.count; i++) { const v = acc.get(k2(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

/* ---------- Bind-Pose Anatomical Hand Sculpt ----------
   Adds plump Thenar (大鱼际) & Hypothenar (小鱼际) muscular pads, central palmar hollow,
   natural phalanx taper, dorsal metacarpal knuckles and extensor tendons before Loop subdivision. */
function sculptAnatomicalHand(geo, skinned, chains, palmarBind, dorsalBind) {
  const P0 = geo.attributes.position;
  const sIdx = geo.attributes.skinIndex, sWt = geo.attributes.skinWeight;
  const bl0 = skinned.skeleton.bones, binv0 = skinned.skeleton.boneInverses;
  const nextOf = {};
  for (const c of chains) for (let i = 0; i + 1 < c.length; i++) nextOf[c[i]] = c[i + 1];
  const bwpt = bl0.map((b, i) => new THREE.Vector3().setFromMatrixPosition(binv0[i].clone().invert()));
  const bMap = Object.fromEntries(bl0.map((b, i) => [b.name, bwpt[i]]));
  const BINV = skinned.bindMatrix.clone().invert();

  // Key anatomical landmarks in bind-matrix space
  const thenarC = bMap['thumb-metacarpal'] && bMap['thumb-phalanx-proximal']
    ? bMap['thumb-metacarpal'].clone().lerp(bMap['thumb-phalanx-proximal'], 0.58).addScaledVector(palmarBind, 0.008)
    : null;
  const hypoC = bMap['pinky-finger-metacarpal'] && bMap['pinky-finger-phalanx-proximal']
    ? bMap['pinky-finger-metacarpal'].clone().lerp(bMap['pinky-finger-phalanx-proximal'], 0.48).addScaledVector(palmarBind, 0.007)
    : null;
  const hollowC = bMap['middle-finger-metacarpal'] && bMap['middle-finger-phalanx-proximal']
    ? bMap['middle-finger-metacarpal'].clone().lerp(bMap['middle-finger-phalanx-proximal'], 0.62).addScaledVector(palmarBind, 0.011)
    : null;
  const mcps = FINGERS.map((f) => bMap[f + '-phalanx-proximal']).filter(Boolean);

  const v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < P0.count; i++) {
    let k = 0, best = -1;
    for (let c = 0; c < 4; c++) { const wt = sWt.getComponent(i, c); if (wt > best) { best = wt; k = sIdx.getComponent(i, c); } }
    v.fromBufferAttribute(P0, i).applyMatrix4(skinned.bindMatrix);

    // 1. Phalanx contour: trim puffiness slightly at joints, fuller fleshy belly in mid-phalanx
    const nm = bl0[k].name, nx = nextOf[nm];
    if (nx && nm.includes('phalanx')) {
      const j = bl0.findIndex((b) => b.name === nx);
      if (j >= 0) {
        u.subVectors(bwpt[j], bwpt[k]);
        const L2 = u.lengthSq() || 1e-9;
        w.subVectors(v, bwpt[k]);
        const t = Math.max(0, Math.min(1, w.dot(u) / L2));
        w.addScaledVector(u, -t);
        const r = w.length();
        if (r >= 0.002 && r <= 0.045) {
          const isPalmarPad = w.dot(palmarBind) > 0;
          const swell = (isPalmarPad ? 0.94 : 0.91) + (isPalmarPad ? 0.075 : 0.045) * Math.sin(Math.PI * t);
          w.multiplyScalar(swell);
          v.copy(bwpt[k]).addScaledVector(u, t).add(w);
        }
      }
    }

    // 2. Plump Thenar eminence (大鱼际), Hypothenar pad (小鱼际) & subtle palmar hollow
    if (thenarC) {
      const d2 = v.distanceToSquared(thenarC);
      if (d2 < 0.0012) v.addScaledVector(palmarBind, 0.0028 * Math.exp(-d2 / 0.00038));
    }
    if (hypoC) {
      const d2 = v.distanceToSquared(hypoC);
      if (d2 < 0.0010) v.addScaledVector(palmarBind, 0.0018 * Math.exp(-d2 / 0.00032));
    }
    if (hollowC) {
      const d2 = v.distanceToSquared(hollowC);
      if (d2 < 0.0008) v.addScaledVector(palmarBind, -0.0011 * Math.exp(-d2 / 0.00024));
    }

    // 3. Dorsal knuckle definition over metacarpal heads
    for (let m = 0; m < mcps.length; m++) {
      const d2 = v.distanceToSquared(mcps[m]);
      if (d2 < 0.00035) {
        const onBack = Math.max(0, v.clone().sub(mcps[m]).dot(dorsalBind) / 0.012);
        v.addScaledVector(dorsalBind, 0.0014 * onBack * Math.exp(-d2 / 0.00010));
      }
    }

    v.applyMatrix4(BINV);
    P0.setXYZ(i, v.x, v.y, v.z);
  }
  P0.needsUpdate = true;
  geo.computeVertexNormals();
}

const standSkin = () => new THREE.MeshPhysicalMaterial({ color: 0xc8967a, roughness: 0.48, sheen: 0.5, sheenColor: new THREE.Color(0xe6846c), sheenRoughness: 0.48, clearcoat: 0.08, clearcoatRoughness: 0.55 });

function sleeveTexture(color = '#3b4844') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) { g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(0, y, 256, 1); }
  for (let x = 0; x < 256; x += 4) { g.fillStyle = 'rgba(0,0,0,0.04)'; g.fillRect(x, 0, 1, 256); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* Stand-in jointed finger shown only during the few milliseconds before the GLB resolves */
function finger(len, r, mat) {
  const root = new THREE.Group();
  let parent = root;
  const joints = [];
  const lens = [len * 0.45, len * 0.32, len * 0.26];
  lens.forEach((l, i) => {
    const j = new THREE.Group();
    parent.add(j);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r * (1 - i * 0.08), l, 4, 8), mat);
    seg.rotation.x = Math.PI / 2;
    seg.position.z = l / 2;
    seg.castShadow = true;
    j.add(seg);
    joints.push(j);
    const next = new THREE.Group(); next.position.z = l; j.add(next);
    parent = next;
  });
  return { root, joints, curl(a, b = a, c = b * 0.68) { joints[0].rotation.x = a; joints[1].rotation.x = b; joints[2].rotation.x = c; } };
}

/* A right (side = 1) or left (side = -1) hand.
   Local frame: +Y out of the back of the hand (dorsal), -Y palmar, +Z toward the fingertips,
   +X = Y × Z (index/thumb side for right hand, pinky side for left hand; H.sigma = side). */
function hand(side, mats) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.080, 0.025, 0.088, 2, 1, 2), mats.skin);
  const p = palm.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) - (x * x * 3 + z * z * 2)); }
  palm.geometry.computeVertexNormals();
  palm.castShadow = true;
  g.add(palm);
  const fingers = [];
  const spec = [[-0.028, 0.072], [-0.009, 0.08], [0.01, 0.076], [0.028, 0.062]];
  spec.forEach(([x, l]) => {
    const f = finger(l, 0.0088, mats.skin);
    f.root.position.set(x * side, 0, 0.044);
    g.add(f.root);
    fingers.push(f);
  });
  const thumb = finger(0.06, 0.010, mats.skin);
  thumb.root.position.set(0.043 * side, -0.004, -0.008);
  thumb.root.rotation.set(0.25, 0.85 * side, 0.6 * side);
  g.add(thumb.root);

  /* Compact recessed wrist gasket right at the carpal joint (z = -0.074 .. -0.052):
     replaces the old 90 mm rigid knit pipe that caused visible wrist leverage kinks,
     bridging cleanly inside the jacket sleeve's Velcro cuff! */
  const cuffG = new THREE.Group();
  {
    const prof = [
      [-0.076, 0.0252, 0.0190, 0.011],
      [-0.066, 0.0268, 0.0202, 0.011],
      [-0.057, 0.0262, 0.0196, 0.010],
      [-0.051, 0.0242, 0.0178, 0.009]
    ];
    const m = new THREE.Mesh(ribbedCuff(prof, { wales: 24, depth: 0.00025 }), mats.band);
    m.castShadow = true; m.receiveShadow = true;
    cuffG.add(m);
    g.add(cuffG);
  }
  const stand = [...g.children].filter((o) => o !== cuffG);
  const bones = {};
  let rest = null, skinned = null;
  const boneR = {};
  let boneOfVertex = null, boneNames = null;
  let handToHolder = new THREE.Matrix4();
  const axes = {}, chains = [], relRest = {}, angle = {};

  loadHand(side).then((src) => {
    const sc = cloneSkinned(src);
    sc.updateMatrixWorld(true);
    sc.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) skinned = o; });
    if (!skinned || !bones.wrist) return;
    const wp = (n) => bones[n].getWorldPosition(new THREE.Vector3());
    const distal = wp('middle-finger-phalanx-proximal').sub(wp('wrist')).normalize();
    const across = wp('index-finger-phalanx-proximal').sub(wp('pinky-finger-phalanx-proximal')).normalize();
    const palmar = side > 0 ? across.clone().cross(distal) : distal.clone().cross(across);
    palmar.addScaledVector(distal, -palmar.dot(distal)).normalize();
    const dorsal = palmar.clone().negate();
    const xAx = dorsal.clone().cross(distal).normalize();
    const inv = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, dorsal, distal)).invert();
    const palmOrigin = wp('wrist').lerp(wp('middle-finger-phalanx-proximal'), 0.55).addScaledVector(palmar, 0.016).addScaledVector(distal, 0.01);

    // Build finger chains first so sculpt & shader have full joint access
    for (const f of FINGERS) chains.push([f + '-metacarpal', ...PHAL.map((ph) => f + '-' + ph), f + '-tip'].filter((n) => bones[n]));
    chains.push(['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'].filter((n) => bones[n]));

    // Gather bind-space anatomical landmarks for subsurface skin + 5-digit nails
    const toMesh = new THREE.Matrix4().copy(skinned.matrixWorld).invert();
    const pTo = (v) => v.clone().applyMatrix4(toMesh);
    const nTo = (v) => v.clone().transformDirection(toMesh).normalize();
    const knuckles = [];
    for (const f of FINGERS) {
      knuckles.push(pTo(wp(f + '-phalanx-proximal')), pTo(wp(f + '-phalanx-intermediate')), pTo(wp(f + '-phalanx-distal')));
    }
    knuckles.push(pTo(wp('thumb-phalanx-proximal')), pTo(wp('thumb-phalanx-distal')));

    const nailA = [], nailB = [], nailN = [];
    for (const f of FINGERS) {
      const a = wp(f + '-phalanx-distal'), b = wp(f + '-tip');
      const fDir = b.clone().sub(a).normalize();
      const fDor = dorsal.clone().addScaledVector(fDir, -dorsal.dot(fDir)).normalize();
      nailA.push(pTo(a)); nailB.push(pTo(b)); nailN.push(nTo(fDor));
    }
    {
      const ta = wp('thumb-phalanx-distal'), tb = wp('thumb-tip');
      const tDir = tb.clone().sub(ta).normalize();
      // Thumb's nail faces dorsally & slightly laterally away from the index finger
      const tOut = wp('thumb-phalanx-proximal').sub(wp('index-finger-phalanx-proximal')).normalize().addScaledVector(dorsal, 0.65);
      tOut.addScaledVector(tDir, -tOut.dot(tDir)).normalize();
      nailA.push(pTo(ta)); nailB.push(pTo(tb)); nailN.push(nTo(tOut));
    }

    skinned.material = humanSkinMaterial({
      palmP: pTo(wp('wrist').lerp(wp('middle-finger-phalanx-proximal'), 0.52)),
      palmN: nTo(palmar),
      across: nTo(across),
      distal: nTo(distal),
      knuckles,
      nailA,
      nailB,
      nailN
    });
    skinned.castShadow = true;
    skinned.frustumCulled = false;

    // Cache sculpted + Loop-subdivided geometry per side so multiple hand instances share work cleanly
    if (!src.userData.subGeo) {
      const gClone = skinned.geometry.clone();
      const BINV = skinned.bindMatrix.clone();
      const pBind = palmar.clone().transformDirection(toMesh).transformDirection(BINV).normalize();
      const dBind = pBind.clone().negate();
      sculptAnatomicalHand(gClone, skinned, chains, pBind, dBind);
      try { src.userData.subGeo = loopSubdivide(gClone); } catch (e) { src.userData.subGeo = gClone; }
    }
    skinned.geometry = src.userData.subGeo.clone();

    // Joint flexion & palmar spread axes (including 4th/5th metacarpal arch bones!)
    for (const n of Object.keys(bones)) {
      if (n === 'wrist' || n.endsWith('tip')) continue;
      let next = n.startsWith('thumb') ? { 'thumb-metacarpal': 'thumb-phalanx-proximal', 'thumb-phalanx-proximal': 'thumb-phalanx-distal', 'thumb-phalanx-distal': 'thumb-tip' }[n] : null;
      if (!next) next = { metacarpal: 'phalanx-proximal', 'phalanx-proximal': 'phalanx-intermediate', 'phalanx-intermediate': 'phalanx-distal', 'phalanx-distal': 'tip' }[n.replace(/^[a-z]+-finger-/, '')];
      if (!next) continue;
      const full = n.startsWith('thumb') ? next : n.replace(/(phalanx-[a-z]+|metacarpal)$/, next);
      if (!bones[full]) continue;
      const dir = wp(full).sub(wp(n)).normalize();
      const toward = n.startsWith('thumb') ? wp('index-finger-phalanx-intermediate').sub(wp(n)).normalize() : palmar;
      const flexW = dir.clone().cross(toward).normalize();
      const iq = bones[n].getWorldQuaternion(new THREE.Quaternion()).invert();
      axes[n] = { flex: flexW.applyQuaternion(iq), spread: palmar.clone().applyQuaternion(iq) };
    }

    const holder = new THREE.Group();
    holder.quaternion.copy(inv);
    holder.position.copy(palmOrigin).applyQuaternion(inv).negate();
    holder.add(sc);
    g.updateMatrixWorld(true);
    holder.updateMatrix();
    handToHolder = holder.matrix.clone();

    rest = {};
    for (const [n, b] of Object.entries(bones)) { b.updateMatrix(); rest[n] = b.matrix.clone(); }
    for (const c of chains) for (let i = 1; i < c.length; i++) relRest[c[i]] = rest[c[i - 1]].clone().invert().multiply(rest[c[i]]);
    stand.forEach((o) => { if (o !== null) o.visible = false; });
    g.add(holder);

    // Measure exact anatomical radiocarpal wrist joint in hand group frame
    {
      const wLoc = jointLocal('wrist', new THREE.Vector3());
      H.wristLocal.set(wLoc.x * 0.4, wLoc.y, wLoc.z - 0.004);
    }

    // Measure outer skin radii per bone for contact fitting & diagnostics
    {
      const geo = skinned.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
      const bl = skinned.skeleton.bones, binv = skinned.skeleton.boneInverses;
      const bw = bl.map((b, i) => new THREE.Vector3().setFromMatrixPosition(binv[i].clone().invert()));
      const nextOf = {};
      for (const c of chains) for (let i = 0; i + 1 < c.length; i++) nextOf[c[i]] = c[i + 1];
      const dists = {};
      const v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
      boneOfVertex = new Int16Array(pos.count).fill(-1);
      for (let i = 0; i < pos.count; i++) {
        let k = 0, best = -1;
        for (let c = 0; c < 4; c++) { const wt = sw.getComponent(i, c); if (wt > best) { best = wt; k = si.getComponent(i, c); } }
        boneOfVertex[i] = k;
        const name = bl[k].name, nx = nextOf[name];
        if (!nx) continue;
        const j = bl.findIndex((b) => b.name === nx);
        if (j < 0) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(skinned.bindMatrix);
        u.subVectors(bw[j], bw[k]); w.subVectors(v, bw[k]);
        const t = Math.max(0, Math.min(1, w.dot(u) / Math.max(1e-12, u.lengthSq())));
        (dists[name] || (dists[name] = [])).push(w.addScaledVector(u, -t).length());
      }
      for (const [n, a] of Object.entries(dists)) { a.sort((x, y) => x - y); boneR[n] = a[Math.floor(a.length * 0.97)]; }
      boneNames = bl.map((b) => b.name);
    }
    {
      const ix = jointLocal('index-finger-phalanx-proximal', new THREE.Vector3()), px = jointLocal('pinky-finger-phalanx-proximal', new THREE.Vector3());
      H.sigma = Math.sign(ix.x - px.x) || 1;
    }
    fitter = createFitter({ skinned, bones, rest, relRest, chains, axes, handToHolder, side, fingers: FINGERS });
    H.fitter = fitter;
    H.loaded = true;
    contacts.clear();
    H.pose(H.kind || 'rest');
  }).catch((e) => console.warn('hand load', e && e.stack || e));

  const qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), mR = new THREE.Matrix4(), mP = new THREE.Matrix4(), sc1 = new THREE.Vector3();
  function bend(name, flex, spread = 0, sp = 'palmar') { angle[name] = [flex, spread, sp]; }
  function local(name) {
    const A = axes[name], a = angle[name];
    if (!A || !a) return mR.identity();
    qx.setFromAxisAngle(A.flex, a[0]);
    if (!a[1]) return mR.makeRotationFromQuaternion(qx);
    qy.setFromAxisAngle(a[2] === 'palmar' ? A.spread : A.flex, a[1] * side * (a[2] === 'palmar' ? -1 : 1));
    return mR.makeRotationFromQuaternion(qy.multiply(qx));
  }
  function solve() {
    for (const c of chains) {
      mP.copy(rest[c[0]]).multiply(local(c[0]));
      mP.decompose(bones[c[0]].position, bones[c[0]].quaternion, sc1);
      for (let i = 1; i < c.length; i++) {
        mP.multiply(relRest[c[i]]).multiply(local(c[i]));
        mP.decompose(bones[c[i]].position, bones[c[i]].quaternion, sc1);
      }
    }
  }

  /* Anatomical poses with physiological tendon coupling (θ_DIP ≈ 0.68 θ_PIP) and natural cascade */
  const POSES = {
    grip: { f: [[1.00, 1.24, 0.84], [1.10, 1.34, 0.91], [1.16, 1.36, 0.92], [1.22, 1.32, 0.90]], s: [0.16, 0.03, -0.06, -0.16], t: [0.66, 0.36, 0.48, 0.38] },
    wrap: { f: [[0.94, 1.18, 0.80], [1.04, 1.28, 0.87], [1.10, 1.30, 0.88], [1.16, 1.26, 0.86]], s: [0.12, 0.02, -0.06, -0.14], t: [0.46, 0.26, 0.48, 0.34] },
    // Thumb-up sabre grip (pole / fly): thumb slightly extended forward on top, oblique spiral cascade on fingers
    sabre: { f: [[0.86, 1.12, 0.76], [0.98, 1.24, 0.84], [1.08, 1.30, 0.88], [1.18, 1.30, 0.88]], s: [0.14, 0.02, -0.06, -0.15], t: [0.34, 0.18, 0.24, 0.18] },
    // Left-hand pinch on flat crank knob: thumb pad + index/middle pads pinching, ring/pinky cascading inward
    pinch: { f: [[0.58, 0.78, 0.53], [0.76, 0.98, 0.67], [1.08, 1.26, 0.86], [1.22, 1.34, 0.91]], s: [0.18, 0.02, -0.07, -0.18], t: [0.74, 0.32, 0.52, 0.38] },
    line: { f: [[0.60, 0.78, 0.53], [1.02, 1.20, 0.82], [1.14, 1.28, 0.87], [1.22, 1.30, 0.88]], s: [0.14, 0.0, -0.06, -0.14], t: [0.68, 0.30, 0.50, 0.36] },
    rest: { f: [[0.24, 0.32, 0.22], [0.32, 0.42, 0.29], [0.40, 0.50, 0.34], [0.48, 0.58, 0.39]], s: [0.13, 0.02, -0.07, -0.18], t: [0.22, 0.16, 0.16, 0.12] },
    cup: { f: [[0.60, 0.78, 0.53], [0.64, 0.84, 0.57], [0.68, 0.86, 0.58], [0.72, 0.88, 0.60]], s: [0.22, 0.05, -0.09, -0.22], t: [0.48, 0.32, 0.34, 0.26] },
    open: { f: [[0.08, 0.10, 0.07], [0.10, 0.13, 0.09], [0.12, 0.16, 0.11], [0.15, 0.20, 0.14]], s: [0.15, 0.04, -0.08, -0.20], t: [0.10, 0.08, 0.06, 0.05] },
    flyline: { f: [[0.62, 0.92, 0.63], [1.02, 1.26, 0.86], [1.14, 1.32, 0.90], [1.24, 1.34, 0.91]], s: [0.12, 0.02, -0.07, -0.17], t: [0.46, 0.28, 0.44, 0.32] },
    crank: { f: [[1.04, 1.28, 0.87], [1.08, 1.32, 0.90], [1.16, 1.34, 0.91], [1.24, 1.32, 0.90]], s: [0.15, 0.02, -0.06, -0.15], t: [0.82, 0.46, 0.42, 0.34] }
  };

  const contacts = new Map();
  const jp = new THREE.Vector3();
  const jointLocal = (n, out) => { const b = bones[n]; b.updateMatrix(); out.setFromMatrixPosition(b.matrix).applyMatrix4(handToHolder); return out; };
  function measure(kind) {
    const c = new THREE.Vector3();
    if (kind === 'pinch' || kind === 'line') {
      const tPad = jointLocal('thumb-phalanx-distal', new THREE.Vector3()).lerp(jointLocal('thumb-tip', jp), 0.58);
      const iPad = jointLocal('index-finger-phalanx-distal', new THREE.Vector3()).lerp(jointLocal('index-finger-tip', new THREE.Vector3()), 0.58);
      c.addVectors(tPad, iPad).multiplyScalar(0.5);
    } else if (kind === 'flyline') {
      const a = jointLocal('index-finger-phalanx-intermediate', new THREE.Vector3()), b = jointLocal('index-finger-phalanx-distal', new THREE.Vector3());
      c.addVectors(a, b).multiplyScalar(0.5);
      c.x += H.sigma * (boneR['index-finger-phalanx-intermediate'] || 0.008);
    }
    return c;
  }

  const fitCache = new Map(), lastFit = new Map(), ease = new Map(), lastRefit = new Map();
  let poseE = null;
  const SHV = new THREE.Vector3();
  const IM = new THREE.Matrix4();
  let fitter = null;
  const PROBES = [[0, -0.02, 0.04], [0.03, -0.03, 0.06], [-0.03, -0.03, 0.06], [0, -0.05, 0.03], [0.02, -0.01, 0.09], [-0.03, -0.01, 0.0], [0.04, 0.0, 0.02], [0, -0.03, -0.02]].map((a) => new THREE.Vector3(...a));
  function shapeKey(list) { return list.map((s) => s.n || s.t).join(',') + ':' + PROBES.map((p0) => Math.round(sdMin(p0, list) * 5000)).join(','); }

  /* F: { f: [[a0, a1, a2, spread] x4], t: [tm, ts, t1, t2] } — synchronized with metaArch */
  function apply(F) {
    FINGERS.forEach((f, i) => {
      const a = F.f[i];
      const arch = metaArch(i, a[0], a[1]);
      bend(f + '-metacarpal', arch[0], arch[1], 'palmar');
      bend(f + '-phalanx-proximal', a[0], a[3], 'palmar');
      bend(f + '-phalanx-intermediate', a[1]);
      bend(f + '-phalanx-distal', a[2]);
    });
    bend('thumb-metacarpal', F.t[0], F.t[1], 'palmar');
    bend('thumb-phalanx-proximal', F.t[2]);
    bend('thumb-phalanx-distal', F.t[3]);
    solve();
    H.F = F;
    H.roles = F.roles || null;
  }

  function fistCentre(kind, r) {
    const m = jointLocal('middle-finger-phalanx-proximal', new THREE.Vector3());
    return new THREE.Vector3(m.x, m.y - 0.0095 - r - 0.0035, m.z - 0.005);
  }
  const ROLES = {
    wrap: ['wrap', 'wrap', 'wrap', 'wrap'],
    sabre: ['wrap', 'wrap', 'wrap', 'wrap'],
    grip: ['wrap', 'wrap', 'wrap', 'wrap'],
    crank: ['wrap', 'wrap', 'wrap', 'wrap'],
    pinch: ['pad', 'pad', 'curl', 'curl'],
    cup: ['pad', 'pad', 'pad', 'pad']
  };

  const H = {
    group: g, fingers, thumb, kind: null, loaded: false, sigma: side, boneR,
    wristLocal: new THREE.Vector3(0, 0.006, -0.064),
    shift: new THREE.Vector3(),
    contact(kind, r = 0) {
      if (!H.loaded) return kind === 'grip' || kind === 'wrap' || kind === 'sabre' ? new THREE.Vector3(0, -0.024, 0.03) : kind === 'pinch' || kind === 'line' ? new THREE.Vector3(0.02 * side, -0.02, 0.072) : new THREE.Vector3();
      if ((kind === 'grip' || kind === 'crank' || kind === 'wrap' || kind === 'sabre') && r > 0) return fistCentre(kind, r);
      if (!contacts.has(kind)) {
        const saved = H.kind;
        H.kind = null;
        H.pose(kind);
        contacts.set(kind, measure(kind));
        if (saved && saved !== kind) { H.kind = null; H.pose(saved); }
      }
      return contacts.get(kind).clone();
    },
    fit(kind, shapes, opts = {}) {
      H.kind = kind; H.posedLoaded = H.loaded;
      if (!rest || !fitter) return H.shift.set(0, 0, 0);
      g.updateMatrixWorld(true);
      IM.copy(g.matrixWorld).invert();
      const list = shapes && shapes.length ? moveShapes(shapes, IM) : [];
      const clear = opts.clear && opts.clear.length ? moveShapes(opts.clear, IM) : [];
      const B = POSES[kind] || POSES.wrap;
      const roles = (opts.roles && opts.roles.length === 4 ? opts.roles : null) || ROLES[kind] || ROLES.wrap;
      let tgt = null;
      if (opts.thumb) {
        tgt = { press: opts.thumb.press !== false };
        if (opts.thumb.line) tgt.line = opts.thumb.line.map((v) => v.clone().applyMatrix4(IM));
        if (opts.thumb.point) tgt.point = opts.thumb.point.clone().applyMatrix4(IM);
        if (opts.thumb.oppose) tgt.oppose = opts.thumb.oppose.clone().applyMatrix4(IM);
        if (tgt.point || tgt.oppose) {
          const at = tgt.point || tgt.oppose;
          tgt.on = clear.filter((q) => sdMin(at, [q]) < 0.014);
          tgt.clearT = clear.filter((q) => sdMin(at, [q]) >= 0.014);
        }
      }
      let dirs = [];
      if (opts.search === 'perp' && opts.axis) {
        const a = opts.axis.clone().transformDirection(IM).normalize();
        const u = new THREE.Vector3(0, 1, 0).addScaledVector(a, -a.y).normalize();
        dirs = [u, new THREE.Vector3().crossVectors(a, u).normalize()];
      } else if (opts.search === 'free') dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
      const tk = tgt ? ['line', 'point', 'oppose'].map((k) => (tgt[k] ? (Array.isArray(tgt[k]) ? tgt[k][0] : tgt[k]).toArray().map((x) => Math.round(x * 2000)).join(',') : '')).join('/') : '';
      const key = kind + '|' + roles.join(',') + '|' + shapeKey(list) + '|' + tk + '|' + (clear.length ? shapeKey(clear) : '') + '|' + dirs.length;
      let F = fitCache.get(key);
      const rid = opts.id || kind;
      const rk = key.split('|').slice(0, 2).join('|');
      const prevR = lastRefit.get(rid);
      const nowR = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (!F && prevR && prevR.k === rk && nowR - prevR.t < 120) {
        const F0 = fitCache.get(prevR.key);
        if (F0) F = F0;
      }
      if (!F) {
        const warm = opts.id ? lastFit.get(opts.id) : null;
        const usable = warm && warm.key.split('|').slice(0, 2).join('|') === key.split('|').slice(0, 2).join('|');
        const o = {
          hold: list, clear, roles, thumb: tgt, sp: B.s.map((x) => x || 0),
          palmWant: opts.palmWant != null ? opts.palmWant : roles.every((r) => r === 'wrap') ? 0.65 : 0,
          search: dirs, range: opts.range || 0.025, step: usable ? 0.0012 : 0.004, mayCurl: !!opts.mayCurl,
          shift0: usable ? warm.F.shift.clone() : new THREE.Vector3(), warm: usable ? warm.F : null
        };
        const t0 = performance.now();
        let r = fitter.fit(o);
        if (usable && r.cost > warm.F.total * 1.5 + 40) {
          const r2 = fitter.fit({ ...o, warm: null, shift0: new THREE.Vector3(), step: 0.004 });
          if (r2.cost < r.cost) r = r2;
        }
        F = { f: r.f, t: r.t, roles: r.roles, shift: r.shift.clone(), cost: r.parts, total: r.cost };
        const st = FIT_STATS; st.n++; st.ms += performance.now() - t0; if (!usable) st.cold++; st.max = Math.max(st.max, performance.now() - t0);
        if (fitCache.size > 400) fitCache.clear();
        fitCache.set(key, F);
        lastRefit.set(rid, { k: rk, key, t: nowR });
        if (opts.id) lastFit.set(opts.id, { key, F });
      }
      const id = opts.id || kind;
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      let E = ease.get(id);
      if (!E || now - E.t > 0.4) E = { f: F.f.map((a) => a.slice()), t: now - 1 / 60, shift: F.shift.clone() };
      const dt = Math.min(0.1, Math.max(1 / 240, now - E.t));
      E.t = now;
      const k = 1 - Math.exp(-dt / 0.06);
      const lim = 7 * dt, limS = 0.35 * dt;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const d = (F.f[i][j] - E.f[i][j]) * k;
        E.f[i][j] += Math.max(-lim, Math.min(lim, d));
      }
      if (!E.t4) E.t4 = F.t.slice();
      for (let j = 0; j < 4; j++) { const d = (F.t[j] - E.t4[j]) * k; E.t4[j] += Math.max(-lim, Math.min(lim, d)); }
      SHV.subVectors(F.shift, E.shift).multiplyScalar(k);
      if (SHV.length() > limS) SHV.setLength(limS);
      E.shift.add(SHV);
      ease.set(id, E);
      apply({ f: E.f, t: E.t4, roles: F.roles });
      H.last = { f: E.f, t: E.t4, roles: F.roles };
      return H.shift.copy(E.shift);
    },
    reapply() { if (H.last) apply(H.last); },
    pose(kind, t = 0, r = 0) {
      if (!rest) { H.kind = kind; return; }
      if ((kind === 'grip' || kind === 'crank') && r > 0) {
        const C = H.contact(kind, r);
        g.updateMatrixWorld(true);
        const W = [{ t: 'cyl', n: 'bar', a: new THREE.Vector3(C.x - 0.07, C.y, C.z).applyMatrix4(g.matrixWorld), b: new THREE.Vector3(C.x + 0.07, C.y, C.z).applyMatrix4(g.matrixWorld), r }];
        const ax = W[0].b.clone().sub(W[0].a).normalize();
        const top = new THREE.Vector3(0, 1, 0).transformDirection(g.matrixWorld);
        const tl = [0.3, 0.6].map((u) => W[0].a.clone().lerp(W[0].b, u).addScaledVector(top, r + 0.009));
        const sh = H.fit(kind, W, { search: 'perp', axis: ax, thumb: { line: tl }, id: 'bar' + kind });
        H.barShift = sh.clone();
        H.kind = kind; H.posedR = r;
        return;
      }
      const P = POSES[kind] || POSES.rest;
      const breathe = kind === 'rest' || kind === 'open' ? Math.sin(t * 0.8) * 0.025 : 0;
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const tgt = [];
      FINGERS.forEach((_, i) => {
        const mcp = P.f[i][0] + breathe * (1 + i * 0.25);
        const pip = P.f[i][1] + breathe;
        const dip = P.f[i][2] + breathe * 0.68;
        tgt.push(mcp, pip, dip, P.s[i]);
      });
      // Thumb: [proxFlex, distFlex, metaFlex, metaSpread]
      const tP = P.t.length >= 4 ? [P.t[2], P.t[3], P.t[0], P.t[1]] : [P.t[0], P.t[1], P.t[2] * 0.6, 0.25];
      tgt.push(tP[0], tP[1], tP[2], tP[3]);
      if (!poseE || now - poseE.t > 0.4) poseE = { a: tgt.slice(), t: now - 1 / 60 };
      const pdt = Math.min(0.1, Math.max(1 / 240, now - poseE.t));
      poseE.t = now;
      const pk = 1 - Math.exp(-pdt / 0.06), plim = 7 * pdt;
      for (let i = 0; i < tgt.length; i++) {
        const d = (tgt[i] - poseE.a[i]) * pk;
        poseE.a[i] += Math.max(-plim, Math.min(plim, d));
      }
      const A2 = poseE.a;
      FINGERS.forEach((f, i) => {
        const arch = metaArch(i, A2[i * 4], A2[i * 4 + 1]);
        bend(f + '-metacarpal', arch[0], arch[1], 'palmar');
        bend(f + '-phalanx-proximal', A2[i * 4], A2[i * 4 + 3], 'palmar');
        bend(f + '-phalanx-intermediate', A2[i * 4 + 1]);
        bend(f + '-phalanx-distal', A2[i * 4 + 2]);
      });
      bend('thumb-phalanx-proximal', A2[16]);
      bend('thumb-phalanx-distal', A2[17]);
      bend('thumb-metacarpal', A2[18], A2[19], 'palmar');
      solve();
      H.kind = kind;
    },
    skinCheck(shapes) {
      if (!skinned) return null;
      g.updateMatrixWorld(true);
      const out = {}, v = new THREE.Vector3();
      for (let i = 0; i < boneOfVertex.length; i++) {
        const nm = boneNames[boneOfVertex[i]];
        skinned.getVertexPosition(i, v); v.applyMatrix4(skinned.matrixWorld);
        const d = sdMin(v, shapes);
        const o = out[nm] || (out[nm] = { pen: 0, gap: 1e9 });
        if (-d > o.pen) o.pen = -d;
        if (d < o.gap) o.gap = d;
      }
      for (const o of Object.values(out)) { o.pen = +(o.pen * 1000).toFixed(1); o.gap = +(o.gap * 1000).toFixed(1); }
      return out;
    },
    gap(i, j) {
      if (!rest) return new THREE.Vector3(0, 0, 0.03);
      const a = jointLocal(FINGERS[i] + '-phalanx-proximal', new THREE.Vector3()), b = jointLocal(FINGERS[j] + '-phalanx-proximal', new THREE.Vector3());
      return a.add(b).multiplyScalar(0.5);
    },
    jointLocal: (n) => (bones[n] ? jointLocal(n, new THREE.Vector3()) : null)
  };
  return H;
}

/* ---------- Standalone Two-Bone Analytical IK & Zero-Roll Wrist Solver ---------- */
function solveStandaloneArm(side, sleeveColor) {
  const mats = { skin: standSkin(), band: knitMaterial(0x1f2425) };
  const jacketMat = clothMaterial({ color: sleeveColor || 0x3b4844, sheenColor: 0x8ea09a, roughness: 0.74, sheen: 0.38, kind: 'jacket' });
  const group = new THREE.Group();
  const h = hand(side, mats);
  const tube = clothTube(jacketMat, {
    r0: 0.056, r1: 0.049, r2: 0.0355, corner: 0.095,
    joint: 0.0082, jointLen: 0.032, jointSpan: 0.082,
    stack: 0.0034, stackLen: 0.018, stackSpan: 0.095, bag: 0.008, twist: 0.0024,
    hem: [1.04, 0.99], lip: 0.029, endBack: 0.004, endLeg: 0.038, flat: 0.17, seamJ: 7,
    patch: { at: 0.0, len: 0.068, wide: 0.048, round: 0.024 }
  });
  const velcroCuff = makeVelcroCuff(side, jacketMat);
  group.add(h.group, tube.mesh, velcroCuff);

  const T = Array.from({ length: 14 }, () => new THREE.Vector3());
  const m = new THREE.Matrix4(), mF = new THREE.Matrix4();
  const qWant = new THREE.Quaternion(), q0 = new THREE.Quaternion(), qRel = new THREE.Quaternion();
  const qFore = new THREE.Quaternion(), qZ = new THREE.Quaternion(), qSwing = new THREE.Quaternion();

  return {
    group, hand: h,
    place(gripPoint, axis, palmDir, shoulder, bodyRight, bodyUp, bodyFwd, lift = 0) {
      // Oblique power grip (~25° across palm width axis)
      const th = 0.44;
      const a = T[0].copy(axis).normalize();
      const back = T[1].copy(palmDir).negate().addScaledVector(a, -palmDir.clone().negate().dot(a));
      if (back.lengthSq() < 1e-6) back.copy(bodyUp);
      back.normalize();
      const e = T[2].crossVectors(a, back).normalize();
      const dh = T[3].set(side * Math.cos(th), 0, Math.sin(th));
      const yl = T[4].set(0, 1, 0), el = T[5].crossVectors(dh, yl);
      m.makeBasis(a, back, e).multiply(mF.makeBasis(dh, yl, el).transpose());
      qWant.setFromRotationMatrix(m);

      h.group.quaternion.copy(qWant);
      h.group.position.copy(gripPoint).addScaledVector(back, 0.022).addScaledVector(a, -0.018);
      h.group.updateMatrixWorld(true);
      const wristPos = T[6].copy(h.wristLocal).applyMatrix4(h.group.matrixWorld);

      // Analytical two-bone IK (Shoulder -> Elbow -> Wrist) with natural rib-side pole vector
      const uLen = 0.30, fLen = 0.27;
      const d = T[7].subVectors(wristPos, shoulder);
      let L = clamp(d.length(), 0.08, (uLen + fLen) * 0.992);
      const uDir = T[8].copy(d).normalize();
      const cosA = clamp((uLen * uLen + L * L - fLen * fLen) / (2 * uLen * L), -1, 1);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      // Pole vector: hangs down, out by the ribs, slightly back; lifts gently with rod without chicken-winging
      const pole = T[9].copy(bodyUp).multiplyScalar(-0.82 + 0.16 * clamp(lift, 0, 1))
        .addScaledVector(bodyRight, side * 0.46)
        .addScaledVector(bodyFwd, -0.28).normalize();
      const pPerp = T[10].copy(pole).addScaledVector(uDir, -pole.dot(uDir));
      if (pPerp.lengthSq() < 1e-6) pPerp.copy(bodyRight).multiplyScalar(side);
      pPerp.normalize();
      const elbow = T[11].copy(shoulder).addScaledVector(uDir, uLen * cosA).addScaledVector(pPerp, uLen * sinA);

      // Swing-Twist decomposition: forearm takes pronation/supination [-80°, +85°], wrist has ZERO roll
      const u1 = T[12].subVectors(elbow, shoulder).normalize();
      const u2 = T[13].subVectors(wristPos, elbow).normalize();
      const hHinge = T[3].crossVectors(u1, u2).addScaledVector(T[4].copy(bodyRight).addScaledVector(u2, -bodyRight.dot(u2)), 0.22).normalize();
      const y0 = T[4].copy(hHinge).multiplyScalar(side);
      const x0 = T[5].crossVectors(y0, u2).normalize();
      q0.setFromRotationMatrix(mF.makeBasis(x0, y0, u2));
      qRel.copy(q0).invert().multiply(qWant);
      if (qRel.w < 0) { qRel.x = -qRel.x; qRel.y = -qRel.y; qRel.z = -qRel.z; qRel.w = -qRel.w; }
      const tau = 2 * Math.atan2(qRel.z, qRel.w);
      const psi = clamp(-side * tau, -1.396, 1.484);
      const tauC = -side * psi;
      qZ.setFromAxisAngle(T[0].set(0, 0, 1), tauC);
      qFore.copy(q0).multiply(qZ);

      // Zero-roll wrist swing in physiological elliptical cone (Flex 45° / Ext 55°, Ulnar 30° / Radial 15°)
      qSwing.copy(qFore).invert().multiply(qWant);
      if (qSwing.w < 0) { qSwing.x = -qSwing.x; qSwing.y = -qSwing.y; qSwing.z = -qSwing.z; qSwing.w = -qSwing.w; }
      // Strip any residual axial twist from clamped forearm
      qSwing.z = 0; qSwing.normalize();
      const sMag = Math.hypot(qSwing.x, qSwing.y);
      const sAng = 2 * Math.atan2(sMag, qSwing.w);
      let tx = sMag > 1e-6 ? (qSwing.x / sMag) * sAng : 0;
      let ty = sMag > 1e-6 ? (qSwing.y / sMag) * sAng : 0;
      const dev = -side * ty;
      const aLim = tx >= 0 ? 0.785 : 0.960;
      const bLim = dev >= 0 ? 0.524 : 0.262;
      const rho = Math.hypot(tx / aLim, dev / bLim);
      if (rho > 1) { tx /= rho; ty /= rho; }
      const cAng = Math.hypot(tx, ty);
      if (cAng > 1e-6) qSwing.setFromAxisAngle(T[0].set(tx / cAng, ty / cAng, 0), cAng);
      else qSwing.identity();

      h.group.quaternion.copy(qFore).multiply(qSwing);
      h.group.position.copy(gripPoint).add(T[0].set(0, 0.022, -0.026).applyQuaternion(h.group.quaternion));
      h.group.updateMatrixWorld(true);
      wristPos.copy(h.wristLocal).applyMatrix4(h.group.matrixWorld);

      const foreUp = T[0].set(0, 1, 0).applyQuaternion(qFore);
      const handX = T[1].set(1, 0, 0).applyQuaternion(h.group.quaternion);
      tube.forearmUp = foreUp;
      tube.foreTwist = tauC;
      tube.handX = handX;
      tube.set(shoulder, elbow, wristPos, bodyUp, u2);
      velcroCuff.position.copy(wristPos);
      velcroCuff.quaternion.copy(qFore);
    }
  };
}

function levelFrame(right, up, fwd) {
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  up.set(0, 1, 0);
  right.crossVectors(fwd, up).normalize();
}

/* Standalone first-person arms API (with reliable runtime setVisible(on) toggle). */
export function createArms(scene, { sleeve = '#3b4844' } = {}) {
  const right = solveStandaloneArm(1, sleeve), left = solveStandaloneArm(-1, sleeve);
  scene.add(right.group, left.group);
  const A = {
    right, left, visible: true,
    setVisible(on) {
      A.visible = Boolean(on);
      right.group.visible = A.visible;
      left.group.visible = A.visible;
    },
    update(cam, rod, kind, { t = 0, lift = 0 } = {}) {
      if (!A.visible) { right.group.visible = false; left.group.visible = false; return; }
      const camRight = V[5].set(1, 0, 0).applyQuaternion(cam.quaternion);
      const camUp = V[6].set(0, 1, 0).applyQuaternion(cam.quaternion);
      const camFwd = V[7].set(0, 0, -1).applyQuaternion(cam.quaternion);
      levelFrame(camRight, camUp, camFwd);
      const shoulderR = V[8].copy(cam.position).addScaledVector(camRight, 0.19).addScaledVector(camUp, -0.25).addScaledVector(camFwd, -0.03);
      const shoulderL = V[9].copy(cam.position).addScaledVector(camRight, -0.19).addScaledVector(camUp, -0.25).addScaledVector(camFwd, -0.03);
      const axis = rod.axis;
      const gripR = V[10].copy(rod.base).addScaledVector(axis, kind === 'pole' ? -0.12 : -0.02);
      const palmR = V[11].copy(camRight).multiplyScalar(-0.78).addScaledVector(camUp, -0.62).normalize();
      right.hand.pose(kind === 'pole' ? 'sabre' : 'grip');
      right.place(gripR, axis, palmR, shoulderR, camRight, camUp, camFwd, lift);
      if (kind === 'reel' && rod.reel && rod.reel.handle) {
        const knob = V[12];
        rod.reel.handle.updateWorldMatrix(true, true);
        knob.copy(rod.reel.knobLocal || V[15].set(0.012, 0.05, 0)).applyMatrix4(rod.reel.handle.matrixWorld);
        const palmL = V[13].copy(camRight).multiplyScalar(0.80).addScaledVector(camUp, -0.55).normalize();
        left.hand.pose('pinch');
        left.place(knob, axis, palmL, shoulderL, camRight, camUp, camFwd, lift);
        left.group.visible = A.visible;
      } else {
        const rest = V[12].copy(rod.base).addScaledVector(axis, -0.42).addScaledVector(camRight, -0.06).addScaledVector(camUp, -0.04);
        left.hand.pose('rest', t);
        left.place(rest, axis, V[13].copy(camRight).addScaledVector(camUp, 0.3).normalize(), shoulderL, camRight, camUp, camFwd, lift);
        left.group.visible = A.visible && lift < 0.5;
      }
      right.group.visible = A.visible;
    },
    free(cam, { right: r = null, left: l = null } = {}) {
      if (!A.visible) { right.group.visible = false; left.group.visible = false; return; }
      const camRight = V[5].set(1, 0, 0).applyQuaternion(cam.quaternion);
      const camUp = V[6].set(0, 1, 0).applyQuaternion(cam.quaternion);
      const camFwd = V[7].set(0, 0, -1).applyQuaternion(cam.quaternion);
      levelFrame(camRight, camUp, camFwd);
      const shoulderR = V[8].copy(cam.position).addScaledVector(camRight, 0.19).addScaledVector(camUp, -0.25).addScaledVector(camFwd, -0.03);
      const shoulderL = V[9].copy(cam.position).addScaledVector(camRight, -0.19).addScaledVector(camUp, -0.25).addScaledVector(camFwd, -0.03);
      if (r) { right.hand.pose(r.pose || 'grip'); right.place(r.at, r.axis, r.palm, shoulderR, camRight, camUp, camFwd, 0); }
      if (l) { left.hand.pose(l.pose || 'grip'); left.place(l.at, l.axis, l.palm, shoulderL, camRight, camUp, camFwd, 0); }
      right.group.visible = A.visible && !!r;
      left.group.visible = A.visible && !!l;
    },
    dispose() { scene.remove(right.group, left.group); }
  };
  return A;
}

/* Lower body fallback waders */
export function createLegs(scene) {
  const g = new THREE.Group();
  const wader = new THREE.MeshStandardMaterial({ map: sleeveTexture('#3a4234'), roughness: 0.85 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.6 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.9 });
  const legs = [-1, 1].map((side) => {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.36, 4, 12), wader);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 12), wader);
    const foot = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.14, 4, 10), boot); b.rotation.x = Math.PI / 2; b.position.set(0, 0.05, 0.06); b.scale.set(1.15, 1, 1);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.28), sole); sl.position.set(0, 0.0, 0.06);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 14), boot); cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.16;
    foot.add(b, sl, cuff);
    [thigh, shin, b, sl, cuff].forEach((m0) => { m0.castShadow = true; });
    g.add(thigh, shin, foot);
    return { side, thigh, shin, foot };
  });
  scene.add(g);
  const T2 = Array.from({ length: 8 }, () => new THREE.Vector3());
  const up = new THREE.Vector3(0, 1, 0);
  function bone(mesh, a, b, len) {
    const d = T2[7].subVectors(b, a);
    mesh.position.copy(a).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(up, d.normalize());
    mesh.scale.y = Math.max(0.3, a.distanceTo(b) / len);
  }
  return {
    group: g,
    update(cam, pose, ground, yaw) {
      const fwd = T2[0].set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = T2[1].set(Math.cos(yaw), 0, -Math.sin(yaw));
      for (const L of legs) {
        const hip = T2[2].copy(cam.position).addScaledVector(right, L.side * 0.11).addScaledVector(fwd, -0.06);
        hip.y = cam.position.y - (pose === 'sit' ? 0.62 : 0.8);
        hip.addScaledVector(fwd, 0.1);
        const footP = T2[3].copy(hip).addScaledVector(right, L.side * (pose === 'sit' ? 0.08 : 0.03));
        footP.y = ground;
        let knee;
        if (pose === 'sit') {
          footP.addScaledVector(fwd, 0.42);
          knee = T2[4].copy(hip).addScaledVector(fwd, 0.44).addScaledVector(right, L.side * 0.06);
          knee.y = hip.y + 0.04;
        } else {
          footP.addScaledVector(fwd, L.side < 0 ? 0.34 : -0.02);
          knee = T2[4].lerpVectors(hip, footP, 0.5).addScaledVector(fwd, 0.05);
        }
        bone(L.thigh, hip, knee, 0.36 + 0.17);
        bone(L.shin, knee, T2[5].copy(footP).add(T2[6].set(0, 0.16, 0)), 0.34 + 0.14);
        L.foot.position.copy(footP);
        L.foot.rotation.set(0, yaw + Math.PI + L.side * (pose === 'sit' ? 0.25 : 0.12), 0);
      }
    },
    setVisible(v) { g.visible = Boolean(v); },
    dispose() { scene.remove(g); }
  };
}

/* developer hand lab: one hand on its own, posed (handlab_slimshi.html) */
export function labHand(side, kind) {
  const h = hand(side, { skin: standSkin(), band: knitMaterial(0x1f2425) });
  h.pose(kind);
  return h;
}
export { loadHand };

/* a realistic human hand for the body rig */
export function makeHand(side) {
  return hand(side, { skin: standSkin(), band: knitMaterial(0x1f2425) });
}
