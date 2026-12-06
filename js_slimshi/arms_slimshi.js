/* First-person arms: a sleeve, a cuff and a fingerless glove with jointed fingers.
   One hand wraps the rod at the grip; on reel rods the other hand holds the crank knob
   and turns with it. Placement is a simple IK: the elbow is fixed below the camera, the
   wrist goes where the rod needs it, the forearm spans the two. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, lerp, V } from './core_slimshi.js';
import { ribbedCuff, knitMaterial } from './cloth_slimshi.js';
import { sdMin, sdScene, moveShapes, segSeg } from './contact_slimshi.js';
import { createFitter } from './gripfit_slimshi.js';

/* The hands are a rigged, skinned mesh (the WebXR generic hand, MIT) with a 25-joint
   skeleton. Its joints follow the WebXR convention: -Z toward the fingertip, -Y out of the
   palm, flexion is a rotation about local X. Until the file is in, a jointed stand-in shows. */
const handFiles = { 1: './assets_slimshi/hands/hand_right_slimshi.glb', '-1': './assets_slimshi/hands/hand_left_slimshi.glb' };
const handLoads = {};
function loadHand(side) {
  if (!handLoads[side]) handLoads[side] = new Promise((res, rej) => new GLTFLoader().load(handFiles[side], (g) => res(g.scene), undefined, rej));
  return handLoads[side];
}
const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
export const FIT_STATS = { n: 0, ms: 0, cold: 0, max: 0 };
const PHAL = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'];
/* a fingerless glove: dark knit over the palm and the first finger segments, skin beyond,
   with a stitched edge; painted in the mesh's bind space so it stays put as fingers bend */
function gloveSkin(plane, thumb) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, sheen: 0.5, sheenColor: new THREE.Color(0xffc8b0), sheenRoughness: 0.5, envMapIntensity: 1.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlaneP = { value: plane.p }; sh.uniforms.uPlaneN = { value: plane.n };
    sh.uniforms.uJoints = { value: plane.joints || [0, 0.02, 0.05] };
    sh.uniforms.uThumbP = { value: thumb.p }; sh.uniforms.uThumbN = { value: thumb.n }; sh.uniforms.uThumbR = { value: thumb.r };
    sh.uniforms.uPalmP = { value: thumb.palmP || new THREE.Vector3() }; sh.uniforms.uPalmN = { value: thumb.palmN || new THREE.Vector3(0, -1, 0) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBind; uniform vec3 uPlaneP, uPlaneN, uThumbP, uThumbN; uniform float uThumbR; uniform vec3 uPalmP, uPalmN; uniform float uJoints[3];
      float gh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float vBare = 0.0, vNail = 0.0, vPalm = 0.0, vKnitH = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      // A fingerless fishing glove: olive knit on the back of the hand, a darker grippy
      // synthetic-leather palm, a stitched hem round each finger stall just past the middle
      // knuckles, and bare skin beyond it (with nails); the thumb is bare past its last joint.
      // Colours are typed as sRGB and converted: a dark colour written as linear renders grey.
      float dF = dot(vBind - uPlaneP, uPlaneN);
      float dT = dot(vBind - uThumbP, uThumbN);
      float palmSide = smoothstep(-0.003, 0.004, dot(vBind - uPalmP, uPalmN));
      float rib = 0.88 + 0.12 * gh(floor(vBind * 1600.0));
      // the knit: fine courses across the back of the hand
      float course = 0.93 + 0.07 * sin(dot(vBind, uPlaneN) * 2600.0);
      // a woollen knit in a muted olive, and a charcoal synthetic palm; both were so dark here
      // that at half a metre the glove was a black slab with no texture in it at all
      vec3 knit = pow(vec3(0.42, 0.43, 0.355), vec3(2.2)) * rib * course;
      // the knit's own stitch: a chevron lattice, 2 mm across, light on the crowns of each stitch
      vec2 kp = vec2(dot(vBind, uPlaneN), dot(vBind, vec3(uPlaneN.z, uPlaneN.x, uPlaneN.y))) * 480.0;
      float wale = 0.5 + 0.5 * sin(kp.x * 3.1416);
      float csel = fract(kp.y * 0.5 + 0.25 * step(0.5, fract(kp.x * 0.5)));
      float stitch = 0.82 + 0.36 * wale * (0.6 + 0.4 * csel);
      knit *= stitch;
      vec3 palmC = pow(vec3(0.30, 0.29, 0.275), vec3(2.2)) * (0.9 + 0.1 * gh(floor(vBind * 900.0)));
      palmC *= 0.86 + 0.20 * gn(vBind * 1500.0);          // pebbled grip
      vec3 c = mix(knit, palmC, palmSide);
      // a lighter knuckle panel and a dark seam where the stall begins
      float sd = abs(dF + 0.006);
      c = mix(c, pow(vec3(0.07, 0.075, 0.065), vec3(2.2)), (1.0 - smoothstep(0.0, 0.0012, sd)) * 0.6);
      // bare skin past the stall hem, warm with a little colour variation
      float bareF = smoothstep(-0.0005, 0.0012, dF);
      /* The joints. A finger's skin folds at every knuckle and at the two joints past it: a
         narrow darker line across the back and sides, and a paler, tighter band either side of
         it, with the flesh between them a little fuller. Without these a bare finger is a
         cylinder with a nail on the end. */
      float crease = 0.0, creaseHalo = 0.0;
      for (int j = 1; j < 3; j++) {
        float dj = dF - uJoints[j];
        crease += exp(-pow(dj / 0.0011, 2.0));
        creaseHalo += exp(-pow(dj / 0.0032, 2.0));
      }
      // and the knuckle at the base of the finger, where the skin gathers when it is closed
      crease += exp(-pow((dF - uJoints[0] + 0.0015) / 0.0016, 2.0)) * 0.8;
      crease = clamp(crease, 0.0, 1.0) * (0.5 + 0.5 * (1.0 - palmSide));
      float bareT = smoothstep(-0.0005, 0.0012, dT);
      float bare = max(bareF, bareT);
      // warm mid-tone skin with a little blotch: three scales of variation, so no two square
      // millimetres of it are the same colour
      vec3 skinC = pow(vec3(0.72, 0.50, 0.40), vec3(2.2)) * (0.93 + 0.07 * gn(vBind * 400.0));
      skinC *= 0.97 + 0.06 * gn(vBind * 90.0);
      // the palm-side pads are pinker and a touch shinier (the skin there is thin over blood),
      // the backs a little paler and drier
      skinC = mix(skinC, pow(vec3(0.86, 0.55, 0.49), vec3(2.2)), palmSide * 0.7);
      skinC = mix(skinC, pow(vec3(0.79, 0.61, 0.52), vec3(2.2)), (1.0 - palmSide) * 0.35);
      // blood shows through thin skin: the finger ends and the knuckles of the bare fingers are
      // redder, the skin just past the stall (pressed by it) a little paler
      float tipR = smoothstep(0.012, 0.04, dF) + smoothstep(0.004, 0.016, dT) * 0.7;
      skinC = mix(skinC, pow(vec3(0.80, 0.47, 0.42), vec3(2.2)), clamp(tipR, 0.0, 1.0) * 0.32);
      // the flesh between the joints is a little fuller and warmer; the creases themselves
      // darker and cooler, with a pale rim either side of them
      skinC *= 0.97 + 0.06 * smoothstep(0.0, 0.006, dF);
      skinC = mix(skinC, skinC * pow(vec3(0.78, 0.66, 0.64), vec3(2.2)), crease * 0.55);
      skinC = mix(skinC, skinC * 1.10, clamp(creaseHalo - crease, 0.0, 1.0) * 0.4);
      /* Nails: a plate on the back of each fingertip, a rounded rectangle — a hard edge at the
         cuticle, a paler free edge at the tip and a bright lip round the cuticle. Scaled off
         the tip's own distance so it sits where a nail sits. */
      float dn = (dF - uJoints[2]) / 0.012;                 // 0 at the last joint, 1 near the tip
      float nail = (1.0 - palmSide) * smoothstep(0.06, 0.16, dn) * (1.0 - smoothstep(0.72, 0.86, dn));
      float cuticle = (1.0 - palmSide) * exp(-pow((dn - 0.11) / 0.05, 2.0));
      skinC = mix(skinC, pow(vec3(0.93, 0.78, 0.74), vec3(2.2)), nail * 0.85);
      skinC = mix(skinC, pow(vec3(0.86, 0.52, 0.48), vec3(2.2)), cuticle * 0.5);
      // the hem of the stall: a rolled edge, slightly lighter
      float hem = (1.0 - smoothstep(0.0, 0.0016, abs(dF - 0.0004))) * (1.0 - bareT);
      c = mix(c, skinC, bare);
      c = mix(c, pow(vec3(0.20, 0.21, 0.18), vec3(2.2)), hem * 0.8);
      vBare = bare; vNail = nail; vPalm = palmSide;
      vKnitH = sin(dot(vBind, uPlaneN) * 2600.0) * 0.5 + 0.5;
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(0.84, 0.46 + 0.14 * vPalm, vBare), 0.16, vNail);`)
      // relief at the size it really has, in the mesh's bind space (metres): knit courses on the
      // back, a pebbled grip on the palm, fine creases and pores on the skin; applied the way a
      // bump map is (screen-space derivatives), so it needs no tangents on the skinned mesh
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float hK = vKnitH * 0.00032 + gn(vBind * 1800.0) * 0.00006;
        float hP = gn(vBind * 1300.0) * 0.00016;
        float hS = gn(vBind * 2600.0) * 0.00005 + gn(vBind * 700.0) * 0.00009 + gn(vBind * 220.0) * 0.00006;
        // the joint creases cut into the skin, and the knuckle rides up beside them
        float cr = 0.0;
        for (int j = 1; j < 3; j++) cr += exp(-pow((dF - uJoints[j]) / 0.0014, 2.0));
        hS -= cr * 0.00055;
        float hh = mix(mix(hK, hP, vPalm), hS, vBare);
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
        normal = normalize(abs(det) * normal - grad);
      }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      // knit has a soft grey sheen; skin a warm one, the cheap stand-in for light under skin
      material.sheenColor = mix(vec3(0.10), vec3(0.26, 0.15, 0.12), vBare);
      material.sheenRoughness = mix(0.6, 0.45, vBare);`);
  };
  // without its own cache key the program of any plain white physical material is reused and
  // the glove renders white
  m.customProgramCacheKey = () => 'gloveSkin';
  return m;
}

/* Loop subdivision for a skinned, indexed mesh: smooths the low-poly hand into a soft one.
   Topology is built on welded positions so UV seams do not crack; new edge vertices blend
   uv and skin weights of their two ends (keeping the four strongest influences). */
function loopSubdivide(geo) {
  const pos = geo.attributes.position, uvA = geo.attributes.uv, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const index = geo.index.array;
  const nV = pos.count;
  // weld by position
  const key = (i) => `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`;
  const canon = new Int32Array(nV), keyId = new Map();
  for (let i = 0; i < nV; i++) { const k = key(i); if (!keyId.has(k)) keyId.set(k, i); canon[i] = keyId.get(k); }
  // edges on canonical ids: count, the opposite canonical vertices
  const ek = (a, b) => (a < b ? a * nV + b : b * nV + a);
  const edges = new Map();
  const nbrs = new Map();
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
  // boundary neighbours per canonical vertex
  const bnd = new Map();
  for (const e of edges.values()) if (e.opp.length === 1) { for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) { if (!bnd.has(x)) bnd.set(x, []); bnd.get(x).push(y); } }
  // smoothed old vertex positions (per canonical id)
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
  // build the new arrays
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
  // normals on the welded surface, so seams shade smoothly
  g.computeVertexNormals();
  const n = g.attributes.normal, p2 = g.attributes.position;
  const acc = new Map(), k2 = (i) => `${Math.round(p2.getX(i) * 1e5)},${Math.round(p2.getY(i) * 1e5)},${Math.round(p2.getZ(i) * 1e5)}`;
  for (let i = 0; i < p2.count; i++) { const k = k2(i); const v = acc.get(k) || new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); acc.set(k, v); }
  for (let i = 0; i < p2.count; i++) { const v = acc.get(k2(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

const skin = () => new THREE.MeshPhysicalMaterial({ color: 0xb98a6f, roughness: 0.52, sheen: 0.35, sheenColor: new THREE.Color(0xd9a98d), sheenRoughness: 0.55, clearcoat: 0.08, clearcoatRoughness: 0.6 });
const glove = () => new THREE.MeshPhysicalMaterial({ color: 0x2b2f2c, roughness: 0.72, sheen: 0.45, sheenColor: new THREE.Color(0x5c6a60), clearcoat: 0.1 });

function sleeveTexture(color = '#3f5648') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  // fabric weave and soft folds
  for (let y = 0; y < 256; y += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.04})`; g.fillRect(0, y, 256, 1); }
  for (let x = 0; x < 256; x += 3) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`; g.fillRect(x, 0, 1, 256); }
  for (let i = 0; i < 9; i++) {
    const y = Math.random() * 256;
    const gr = g.createLinearGradient(0, y - 12, 0, y + 12);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, y - 12, 256, 24);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* A finger: three segments, each a capsule, each a joint you can bend. */
function finger(len, r, mat, tipMat) {
  const root = new THREE.Group();
  let parent = root;
  const joints = [];
  const lens = [len * 0.45, len * 0.32, len * 0.26];
  lens.forEach((l, i) => {
    const j = new THREE.Group();
    parent.add(j);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r * (1 - i * 0.08), l, 4, 8), i === 2 && tipMat ? tipMat : mat);
    seg.rotation.x = Math.PI / 2;
    seg.position.z = l / 2;
    seg.castShadow = true;
    j.add(seg);
    joints.push(j);
    const next = new THREE.Group(); next.position.z = l; j.add(next);
    parent = next;
  });
  return { root, joints, curl(a, b = a, c = a * 0.8) { joints[0].rotation.x = a; joints[1].rotation.x = b; joints[2].rotation.x = c; } };
}

/* A right (side = 1) or left (side = -1) hand. Local frame: the hand wraps a cylinder whose
   axis is local X; the palm faces -Y; fingers point along +Z before curling. */
function hand(side, mats) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.026, 0.09, 2, 1, 2), mats.glove);
  // round the palm a little
  const p = palm.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) - (x * x * 3 + z * z * 2)); }
  palm.geometry.computeVertexNormals();
  palm.castShadow = true;
  g.add(palm);
  const fingers = [];
  const spec = [[-0.028, 0.072], [-0.009, 0.08], [0.01, 0.076], [0.028, 0.062]];
  spec.forEach(([x, l]) => {
    const f = finger(l, 0.0092, mats.glove, mats.skin);
    f.root.position.set(x * side, 0, 0.044);
    g.add(f.root);
    fingers.push(f);
  });
  const thumb = finger(0.06, 0.0105, mats.glove, mats.skin);
  thumb.root.position.set(0.043 * side, -0.004, -0.008);
  thumb.root.rotation.set(0.25, 0.85 * side, 0.6 * side);
  g.add(thumb.root);
  // The glove's cuff: a closed knit gauntlet round the wrist that runs back inside the jacket
  // sleeve. It belongs to the hand, so it turns with the wrist and the sleeve's end can never
  // part from it; the sleeve's own end is rolled and closed over its outside.
  const cuffG = new THREE.Group();
  {
    // A ribbed knit wrist on the hand's own section: wider across the knuckles than it is
    // deep, centred on the wrist (which sits 16 mm toward the back of the hand from the palm
    // centre), 2-3 mm proud of the skin. It runs from inside the jacket sleeve (z -0.135) to
    // just short of the wrist crease, where its tapered end tucks under the glove's surface.
    const prof = [[-0.135, 0.0262, 0.0204, 0.016], [-0.122, 0.0284, 0.0221, 0.016], [-0.098, 0.0292, 0.0226, 0.016],
      [-0.078, 0.029, 0.0224, 0.0158], [-0.064, 0.0285, 0.0219, 0.0155], [-0.053, 0.0274, 0.0207, 0.0142], [-0.045, 0.0256, 0.0190, 0.013]];
    const m = new THREE.Mesh(ribbedCuff(prof, { wales: 22 }), mats.band);
    m.castShadow = true; m.receiveShadow = true;
    cuffG.add(m);
    g.add(cuffG);
  }
  // the stand-in is replaced by the skinned hand when it arrives; the glove cuff stays: it is
  // what welds the hand into the sleeve, and it is modelled, not a stand-in
  const stand = [...g.children].filter((o) => o !== cuffG);
  const bones = {};
  let rest = null, skinned = null;
  // per-phalanx skin radius and each skin vertex's main bone (measured once the file is in)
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
    // the hand's frame measured from its joints: distal along the middle finger, across from
    // the little finger to the index, palmar out of the palm (mirrored for the left hand)
    const distal = wp('middle-finger-phalanx-proximal').sub(wp('wrist')).normalize();
    const across = wp('index-finger-phalanx-proximal').sub(wp('pinky-finger-phalanx-proximal')).normalize();
    const palmar = side > 0 ? across.clone().cross(distal) : distal.clone().cross(across);
    palmar.addScaledVector(distal, -palmar.dot(distal)).normalize();
    const dorsal = palmar.clone().negate();
    const xAx = dorsal.clone().cross(distal).normalize();
    // ours: distal +Z, dorsal +Y
    const inv = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, dorsal, distal)).invert();
    const palm = wp('wrist').lerp(wp('middle-finger-phalanx-proximal'), 0.55).addScaledVector(palmar, 0.016).addScaledVector(distal, 0.01);
    // glove line: just past the middle knuckles; the thumb bare past its last joint
    const toMesh = new THREE.Matrix4().copy(skinned.matrixWorld).invert();
    /* The glove's stall ends at the MIDDLE knuckle (the proximal-intermediate joint), a couple
       of millimetres past it — where a fingerless fishing glove is cut. It used to end past the
       middle joint, which left two thirds of every finger bare and made the hand read as five
       sausages with a slab behind them. */
    const pl = FINGERS.map((f) => wp(f + '-phalanx-intermediate')).reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(0.25);
    const dist = wp('middle-finger-phalanx-intermediate').sub(wp('middle-finger-phalanx-proximal')).normalize();
    const knuckle = wp('middle-finger-phalanx-proximal');
    const midLen = wp('middle-finger-phalanx-intermediate').distanceTo(knuckle);
    const tp = wp('thumb-phalanx-distal'), tt = wp('thumb-tip');
    const nTo = (v) => v.clone().transformDirection(toMesh);
    skinned.material = gloveSkin(
      { p: knuckle.clone().addScaledVector(dist, midLen * 0.28).applyMatrix4(toMesh), n: nTo(dist),
        // where the finger's own joints are, measured along the same axis: the creases are drawn here
        joints: [0, midLen * 0.28, midLen * 1.18].map((d) => +d.toFixed(4)) },
      { p: tp.clone().addScaledVector(tt.clone().sub(tp).normalize(), -0.004).applyMatrix4(toMesh), n: nTo(tt.clone().sub(tp).normalize()), r: tt.distanceTo(tp) * 1.6,
        palmP: wp('wrist').lerp(wp('middle-finger-phalanx-proximal'), 0.5).applyMatrix4(toMesh), palmN: nTo(palmar).normalize() }
    );
    skinned.castShadow = true; skinned.frustumCulled = false;
    /* ---- the fingers' shape ---------------------------------------------------------------
       A scanned hand's phalanges come as plain round tubes, and a round tube is what a sausage
       is. Real fingers pinch in at every joint and swell a little between them; that rhythm is
       what makes knuckles read. Done once, on the bind-pose vertices, in bind space, before the
       mesh is smoothed: each vertex bound to a phalanx is pushed toward or away from its bone by
       a few per cent depending on where along that bone it sits. (Vertices lying on the bone's
       own axis are left alone — scaling a radial offset of zero is how the first attempt
       exploded the mesh.) The geometry may be shared between the two hands, so it is deformed
       only once, and only after every copy has been made. */
    {
      const g0 = skinned.geometry;
      if (!g0.userData.shaped) {
        g0.userData.shaped = true;
        const P0 = g0.attributes.position;
        const sIdx = g0.attributes.skinIndex, sWt = g0.attributes.skinWeight;
        const bl0 = skinned.skeleton.bones, binv0 = skinned.skeleton.boneInverses;
        const nextOf = {};
        for (const c of chains) for (let i = 0; i + 1 < c.length; i++) nextOf[c[i]] = c[i + 1];
        const bwpt = bl0.map((b, i) => new THREE.Vector3().setFromMatrixPosition(binv0[i].clone().invert()));
        const BINV = skinned.bindMatrix.clone().invert();
        const v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
        for (let i = 0; i < P0.count; i++) {
          let k = 0, best = -1;
          for (let c = 0; c < 4; c++) { const wt = sWt.getComponent(i, c); if (wt > best) { best = wt; k = sIdx.getComponent(i, c); } }
          const nm = bl0[k].name, nx = nextOf[nm];
          if (!nx) continue;
          const j = bl0.findIndex((b) => b.name === nx);
          if (j < 0) continue;
          v.fromBufferAttribute(P0, i).applyMatrix4(skinned.bindMatrix);
          u.subVectors(bwpt[j], bwpt[k]);
          const L2 = u.lengthSq() || 1e-9;
          w.subVectors(v, bwpt[k]);
          const t = Math.max(0, Math.min(1, w.dot(u) / L2));
          w.addScaledVector(u, -t);                       // the radial offset from the bone
          const r = w.length();
          if (r < 0.002 || r > 0.05) continue;            // on the axis, or not skin at all
          // pinch at both joints, swell in the middle of the segment
          const swell = 0.95 + 0.055 * Math.sin(Math.PI * t);
          w.multiplyScalar(swell);
          v.copy(bwpt[k]).addScaledVector(u, t).add(w).applyMatrix4(BINV);
          P0.setXYZ(i, v.x, v.y, v.z);
        }
        P0.needsUpdate = true;
        g0.computeVertexNormals();
      }
    }
    try { const sg = loopSubdivide(skinned.geometry); skinned.geometry = sg; } catch (e) { /* keep the original */ }
    // each joint's flexion axis (bends the segment toward the palm) and spread axis, in its own frame
    for (const n of Object.keys(bones)) {
      if (n === 'wrist' || n.endsWith('tip')) continue;
      let next = n.startsWith('thumb') ? { 'thumb-metacarpal': 'thumb-phalanx-proximal', 'thumb-phalanx-proximal': 'thumb-phalanx-distal', 'thumb-phalanx-distal': 'thumb-tip' }[n] : null;
      if (!next) next = { metacarpal: 'phalanx-proximal', 'phalanx-proximal': 'phalanx-intermediate', 'phalanx-intermediate': 'phalanx-distal', 'phalanx-distal': 'tip' }[n.replace(/^[a-z]+-finger-/, '')];
      if (!next) continue;
      const full = n.startsWith('thumb') ? next : n.replace(/(phalanx-[a-z]+|metacarpal)$/, next);
      if (!bones[full]) continue;
      const dir = wp(full).sub(wp(n)).normalize();
      // fingers fold toward the palm; the thumb swings across toward the index finger
      const toward = n.startsWith('thumb') ? wp('index-finger-phalanx-intermediate').sub(wp(n)).normalize() : palmar;
      const flexW = dir.clone().cross(toward).normalize();
      const iq = bones[n].getWorldQuaternion(new THREE.Quaternion()).invert();
      axes[n] = { flex: flexW.applyQuaternion(iq), spread: palmar.clone().applyQuaternion(iq) };
    }
    const holder = new THREE.Group();
    holder.quaternion.copy(inv);
    holder.position.copy(palm).applyQuaternion(inv).negate();
    holder.add(sc);
    g.updateMatrixWorld(true);
    // the holder's matrix relative to the hand group: joints are measured in the hand's frame
    // from their own matrices, never from a matrixWorld that lags a pose by one update
    holder.updateMatrix();
    handToHolder = holder.matrix.clone();
    // the file's joints are all siblings, so the finger chains are walked here: each joint
    // keeps its rest offset from the one before and adds its own bend
    rest = {};
    for (const [n, b] of Object.entries(bones)) { b.updateMatrix(); rest[n] = b.matrix.clone(); }
    for (const f of FINGERS) chains.push([f + '-metacarpal', ...PHAL.map((p) => f + '-' + p), f + '-tip'].filter((n) => bones[n]));
    chains.push(['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'].filter((n) => bones[n]));
    for (const c of chains) for (let i = 1; i < c.length; i++) relRest[c[i]] = rest[c[i - 1]].clone().invert().multiply(rest[c[i]]);
    stand.forEach((o) => { if (o !== null) o.visible = false; });
    g.add(holder);
    // each phalanx's thickness, measured from the skin bound to it (the median distance of its
    // vertices from the bone), so the finger fit closes skin, not bones, onto a handle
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
      // the radius the fit uses is the skin's outer edge (not its median): the checks measure the
      // deepest vertex, so a thinner radius would let a finger sink a few millimetres in
      for (const [n, a] of Object.entries(dists)) { a.sort((x, y) => x - y); boneR[n] = a[Math.floor(a.length * 0.97)]; }
      boneNames = bl.map((b) => b.name);
    }
    // which way the index lies along the hand's x (+1: the index side is +x)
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
  /* bend one joint: flexion (toward the palm) and a spread; applied by solve(). A finger's spread
     turns it about the palm's normal (positive splays it toward the index side) and is applied
     after the flexion, so a fully bent finger no longer fans out (the knuckle's ligaments do
     that). Matches the fit's own kinematics (gripfit_slimshi.js). */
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
  /* angles per finger [knuckle, middle joint, last joint], spread per finger, thumb [base, middle, tip].
     The four fingers never share a curl or a spread: index and little finger splay off the two
     middle ones, so a closed fist still reads as four fingers with gaps between them, and the
     thumb sits across them as its own two-segment hook rather than a slab. */
  const POSES = {
    // round a rod handle about 25 mm across: the knuckles at 70°, middle joints near 100°
    grip: { f: [[1.02, 1.30, 0.55], [1.16, 1.44, 0.62], [1.22, 1.44, 0.58], [1.26, 1.36, 0.50]], s: [0.20, 0.03, -0.07, -0.20], t: [0.72, 0.40, 0.55] },
    // thumb and index pinch a crank knob, the other fingers tucked
    pinch: { f: [[0.62, 0.72, 0.30], [0.92, 1.18, 0.55], [1.26, 1.46, 0.66], [1.38, 1.50, 0.66]], s: [0.22, 0.02, -0.08, -0.20], t: [0.78, 0.34, 0.62] },
    // holding the fly line between thumb and index, the other fingers loosely round it
    line: { f: [[0.62, 0.74, 0.32], [1.12, 1.30, 0.58], [1.24, 1.38, 0.6], [1.32, 1.36, 0.54]], s: [0.14, 0.0, -0.06, -0.14], t: [0.70, 0.30, 0.58] },
    // relaxed: a natural half-open hand
    rest: { f: [[0.26, 0.30, 0.14], [0.32, 0.40, 0.20], [0.40, 0.46, 0.22], [0.50, 0.54, 0.26]], s: [0.14, 0.02, -0.08, -0.20], t: [0.20, 0.18, 0.12] },
    // a palm cupped over a round knob (the auger's top), fingers over its sides, thumb opposite
    cup: { f: [[0.62, 0.78, 0.42], [0.66, 0.84, 0.46], [0.68, 0.86, 0.46], [0.72, 0.88, 0.46]], s: [0.24, 0.05, -0.1, -0.26], t: [0.5, 0.34, 0.36] },
    // flat open hand, line running over the fingers (pulling line, landing a fish)
    open: { f: [[0.08, 0.09, 0.04], [0.09, 0.11, 0.05], [0.11, 0.14, 0.05], [0.14, 0.18, 0.05]], s: [0.16, 0.04, -0.08, -0.22], t: [0.10, 0.08, 0.05] },

    /* ---- rod grips: the handle across the palm, the web facing the tip ---------------------
       A rod is held the way a racket or a pistol grip is: the handle runs diagonally across the
       palm from the web between thumb and index (虎口, facing the tip) to the heel of the hand,
       the four fingers wrap round under it and the thumb lies along its top. These angles are
       only the starting point and the prior: every finger is then fitted to the surface it is on
       (fitHand below), so a finger never floats off a grip or sinks into it. */
    wrap: { f: [[0.95, 1.20, 0.55], [1.05, 1.30, 0.60], [1.10, 1.32, 0.58], [1.15, 1.28, 0.52]], s: [0.10, 0.02, -0.06, -0.14], t: [0.45, 0.25, 0.55] },
    // fly line hand: the line is hooked round the index, the other fingers loosely closed
    flyline: { f: [[0.62, 0.95, 0.42], [1.05, 1.35, 0.62], [1.18, 1.42, 0.62], [1.28, 1.40, 0.56]],
      s: [0.12, 0.02, -0.07, -0.18], t: [0.42, 0.28, 0.46] },
    // the crank: a fist round the knob, the thumb laid across the crank arm
    crank: { f: [[1.24, 1.46, 0.64], [1.18, 1.44, 0.62], [1.22, 1.44, 0.58], [1.28, 1.36, 0.50]],
      s: [0.18, 0.02, -0.06, -0.16], t: [0.95, 0.55, 0.40] }
  };
  /* contact points in the hand's own frame, measured from the posed joints:
     pinch and line — between the pads of the thumb and index finger; flyline — the crook of the
     index where the line is pinched; rest and open — the palm */
  const contacts = new Map();
  const jp = new THREE.Vector3();
  /* a joint's origin in the hand group's own frame, from the transforms the solver just wrote.
     The local matrices are refreshed first: solve() writes position/quaternion, and a matrix
     left over from an earlier pose would put the contact point in the wrong place. */
  const jointLocal = (n, out) => { const b = bones[n]; b.updateMatrix(); out.setFromMatrixPosition(b.matrix).applyMatrix4(handToHolder); return out; };
  function measure(kind) {
    const c = new THREE.Vector3();
    if (kind === 'pinch' || kind === 'line') {
      c.addVectors(jointLocal('thumb-tip', jp), jointLocal('index-finger-tip', new THREE.Vector3())).multiplyScalar(0.5);
    } else if (kind === 'flyline') {
      // the line is pinched between the thumb's pad and the side of the index's middle segment
      const a = jointLocal('index-finger-phalanx-intermediate', new THREE.Vector3()), b = jointLocal('index-finger-phalanx-distal', new THREE.Vector3());
      c.addVectors(a, b).multiplyScalar(0.5);
      c.x += H.sigma * (boneR['index-finger-phalanx-intermediate'] || 0.008);
    }
    return c;
  }

  /* ---- the fit: a hand closed on real surfaces -------------------------------------------
     A holding pose is fitted to the thing it holds (gripfit_slimshi.js): the caller places the
     hand (the palm toward the object, the web toward the rod tip) and passes the object's
     shapes (contact_slimshi.js) and what each finger does with them (its role). The fit finds
     where the object sits in the palm and every joint's bend, measured on the glove's own skin.
     Results are cached per the object's place in the hand; a hold that keeps its id is refitted
     from its last answer, so a hand sliding along a grip costs a short refinement per frame. */
  const fitCache = new Map(), lastFit = new Map(), ease = new Map(), lastRefit = new Map();
  let poseE = null;                        // the named pose the hand is easing toward
  const SHV = new THREE.Vector3();
  const IM = new THREE.Matrix4();
  let fitter = null;
  /* a key for "the object sits in the same place in the hand": its distance at a few probe
     points round the fingers, to a fifth of a millimetre */
  const PROBES = [[0, -0.02, 0.04], [0.03, -0.03, 0.06], [-0.03, -0.03, 0.06], [0, -0.05, 0.03], [0.02, -0.01, 0.09], [-0.03, -0.01, 0.0], [0.04, 0.0, 0.02], [0, -0.03, -0.02]].map((a) => new THREE.Vector3(...a));
  function shapeKey(list) { return list.map((s) => s.n || s.t).join(',') + ':' + PROBES.map((p) => Math.round(sdMin(p, list) * 5000)).join(','); }
  /* F: { f: [[a0, a1, a2, spread] x4], t: [tm, ts, t1, t2] } */
  function apply(F) {
    FINGERS.forEach((f, i) => { const a = F.f[i]; bend(f + '-phalanx-proximal', a[0], a[3], 'palmar'); bend(f + '-phalanx-intermediate', a[1]); bend(f + '-phalanx-distal', a[2]); });
    bend('thumb-metacarpal', F.t[0], F.t[1], 'palmar'); bend('thumb-phalanx-proximal', F.t[2]); bend('thumb-phalanx-distal', F.t[3]);
    solve();
    H.F = F;
    H.roles = F.roles || null;
  }
  /* where a handle of radius r sits in a closed hand, to start the search from: under the
     middle finger's knuckle (the distal crease of the palm) */
  function fistCentre(kind, r) {
    const m = jointLocal('middle-finger-phalanx-proximal', new THREE.Vector3());
    return new THREE.Vector3(m.x, m.y - 0.0095 - r - 0.004, m.z - 0.006);
  }
  const ROLES = {
    wrap: ['wrap', 'wrap', 'wrap', 'wrap'], grip: ['wrap', 'wrap', 'wrap', 'wrap'], crank: ['wrap', 'wrap', 'wrap', 'wrap'],
    pinch: ['pad', 'pad', 'curl', 'curl'], cup: ['pad', 'pad', 'pad', 'pad']
  };
  const H = {
    group: g, fingers, thumb, kind: null, loaded: false, sigma: side, boneR,
    wristLocal: new THREE.Vector3(0, 0.0, -0.075),
    shift: new THREE.Vector3(),
    /* where the held thing sits, in the hand's frame, for a pose: the start of a fit */
    contact(kind, r = 0) {
      if (!H.loaded) return kind === 'grip' ? new THREE.Vector3(0, -0.024, 0.03) : kind === 'pinch' || kind === 'line' ? new THREE.Vector3(0.02, -0.02, 0.07) : new THREE.Vector3();
      if ((kind === 'grip' || kind === 'crank' || kind === 'wrap') && r > 0) return fistCentre(kind, r);
      if (!contacts.has(kind)) {
        const saved = H.kind;
        H.kind = null;
        H.pose(kind);
        contacts.set(kind, measure(kind));
        if (saved && saved !== kind) { H.kind = null; H.pose(saved); }
      }
      return contacts.get(kind).clone();
    },
    /* Close the hand on an object. shapes: world-space shapes it holds (the hand's matrixWorld
       must be current); opts:
         clear   shapes it must keep out of without holding them (a reel's body beside a grip)
         roles   per finger: 'wrap' | 'hook' | 'pad' | 'curl' | 'point'
         thumb   { line: [p, q] } | { point } | { oppose: p }, world space; press: the pad touches
         search  'perp' (with axis: the rod's direction, world) | 'free' | null: where the object
                 may move in the palm
         id      a name for this hold, so a moving hold is refitted from its last answer
         palmWant how much the palm's skin should rest on the object (0 = may stand off)
       Returns the shift (hand frame) the hand must move by; the caller applies it. */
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
        // the part the pad presses (a baitcaster's spool): the thumb rests ON it and is not
        // pushed off it, while the fingers still keep clear of it
        if (tgt.point || tgt.oppose) {
          const at = tgt.point || tgt.oppose;
          tgt.on = clear.filter((q) => sdMin(at, [q]) < 0.012);
          tgt.clearT = clear.filter((q) => sdMin(at, [q]) >= 0.012);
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
      // A moving hold — a rod swinging through a fight, a fish being led in — changes its shape
      // key every frame, and a cold solve costs tens of milliseconds: the game stuttered exactly
      // when a big fish took. So one hand re-solves at most ~8 times a second; in between it keeps
      // its last answer and the ease below carries it. A hold's first fit is still immediate.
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
          palmWant: opts.palmWant != null ? opts.palmWant : roles.every((r) => r === 'wrap') ? 0.6 : 0,
          search: dirs, range: opts.range || 0.025, step: usable ? 0.0012 : 0.004, mayCurl: !!opts.mayCurl,
          shift0: usable ? warm.F.shift.clone() : new THREE.Vector3(), warm: usable ? warm.F : null
        };
        const t0 = performance.now();
        let r = fitter.fit(o);
        // a warm start that ended much worse than where it started from has slid into the wrong
        // valley (the hand turned a lot since): search afresh
        if (usable && r.cost > warm.F.total * 1.5 + 40) {
          const r2 = fitter.fit({ ...o, warm: null, shift0: new THREE.Vector3(), step: 0.004 });
          if (r2.cost < r.cost) r = r2;
        }
        F = { f: r.f, t: r.t, roles: r.roles, shift: r.shift.clone(), cost: r.parts, total: r.cost };
        // fit statistics for the tools: how many fits, how long, how many from cold
        const st = FIT_STATS; st.n++; st.ms += performance.now() - t0; if (!usable) st.cold++; st.max = Math.max(st.max, performance.now() - t0);
        if (fitCache.size > 400) fitCache.clear();
        fitCache.set(key, F);
        lastRefit.set(rid, { k: rk, key, t: nowR });
        if (opts.id) lastFit.set(opts.id, { key, F });
      }
      // The pose the hand moves TO. A fit is a fresh answer every time the thing it holds moves
      // a fraction of a millimetre, and two answers a millimetre apart can differ by a whole
      // finger; applied raw, the hand flickers. So the drawn pose chases the fitted one with a
      // 60 ms time constant and a speed limit (about 7 rad/s a joint, 0.35 m/s the hand): the
      // fingers settle and re-grip the way a real hand does, and nothing pops at a state change.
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
    /* put the last fitted pose back on the bones without fitting anything. A hand that has
       closed on a crank knob keeps that grip while it winds: the knob goes round, the hand goes
       with it, and the fingers do not re-solve themselves twenty times a second. */
    reapply() { if (H.last) apply(H.last); },
    /* a named pose (rest, open, pinch, line, cup, flyline) or a fitted fist round a bar of
       radius r lying along the hand's x under the fingers (grip, crank) */
    pose(kind, t = 0, r = 0) {
      if (!rest) { H.kind = kind; return; }
      if ((kind === 'grip' || kind === 'crank') && r > 0) {
        // a fist round a bar along the hand's x (a net's handle, the auger's grips): fitted once
        // per radius, the bar free to settle where the fingers close on it
        const C = H.contact(kind, r);
        g.updateMatrixWorld(true);
        const W = [{ t: 'cyl', n: 'bar', a: new THREE.Vector3(C.x - 0.07, C.y, C.z).applyMatrix4(g.matrixWorld), b: new THREE.Vector3(C.x + 0.07, C.y, C.z).applyMatrix4(g.matrixWorld), r }];
        const ax = W[0].b.clone().sub(W[0].a).normalize();
        const top = new THREE.Vector3(0, 1, 0).transformDirection(g.matrixWorld);
        const tl = [0.3, 0.6].map((u) => W[0].a.clone().lerp(W[0].b, u).addScaledVector(top, r + 0.009));
        const sh = H.fit(kind, W, { search: 'perp', axis: ax, thumb: { line: tl }, id: 'bar' + kind });
        // the bar is moved into the fitted fist (the hand is where the caller put it)
        H.barShift = sh.clone();
        H.kind = kind; H.posedR = r;
        return;
      }
      const P = POSES[kind] || POSES.rest;
      const breathe = kind === 'rest' || kind === 'open' ? Math.sin(t * 0.8) * 0.03 : 0;
      /* A named pose is reached, not jumped to. A fly line hand opens its fingers on every
         reach forward and closes them on every pull; written straight onto the bones that is a
         190 mm flick of the index finger in one frame. Same 60 ms chase and 7 rad/s limit as a
         fitted pose. */
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const tgt = [];
      FINGERS.forEach((f, i) => tgt.push(P.f[i][0] + breathe * (1 + i * 0.3), P.f[i][1] + breathe, P.f[i][2], P.s[i]));
      tgt.push(P.t[0], P.t[1], P.t[2] * 0.6, P.t[3] || 0);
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
        bend(f + '-phalanx-proximal', A2[i * 4], A2[i * 4 + 3]);
        bend(f + '-phalanx-intermediate', A2[i * 4 + 1]);
        bend(f + '-phalanx-distal', A2[i * 4 + 2]);
      });
      bend('thumb-phalanx-proximal', A2[16]); bend('thumb-phalanx-distal', A2[17]);
      bend('thumb-metacarpal', A2[18], A2[19]);
      solve();
      H.kind = kind;
    },
    /* skin against shapes, per bone: { name: { pen (mm into), gap (mm off) } } — what the tools
       report as penetration and gaps (every vertex of the skinned glove is tested) */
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
    /* the along-axis offset (hand frame) of the gap between two fingers' knuckles from the
       palm origin, so a reel's stem can be put between them */
    gap(i, j) {
      if (!rest) return new THREE.Vector3(0, 0, 0.03);
      const a = jointLocal(FINGERS[i] + '-phalanx-proximal', new THREE.Vector3()), b = jointLocal(FINGERS[j] + '-phalanx-proximal', new THREE.Vector3());
      return a.add(b).multiplyScalar(0.5);
    },
    jointLocal: (n) => (bones[n] ? jointLocal(n, new THREE.Vector3()) : null)
  };
  return H;
}

function arm(side, color) {
  const mats = { glove: glove(), skin: skin(), band: knitMaterial(0x8a8d7c) };
  const sleeveMat = new THREE.MeshStandardMaterial({ map: sleeveTexture(color), roughness: 0.92 });
  const group = new THREE.Group();
  const h = hand(side, mats);
  group.add(h.group);
  // forearm: a tapered tube from the elbow to the wrist, rebuilt each frame by scaling
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 1, 18, 4, true), sleeveMat);
  fore.material.side = THREE.DoubleSide;
  // fold the sleeve a little so it is not a perfect cone
  const fp = fore.geometry.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i), a = Math.atan2(fp.getZ(i), fp.getX(i));
    const k = 1 + Math.sin(a * 3 + y * 9) * 0.05 + Math.sin(y * 14) * 0.03;
    fp.setX(i, fp.getX(i) * k); fp.setZ(i, fp.getZ(i) * k);
  }
  fore.geometry.computeVertexNormals();
  fore.castShadow = true;
  group.add(fore);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.012, 8, 20), new THREE.MeshStandardMaterial({ color: 0x1e2a24, roughness: 0.9 }));
  cuff.castShadow = true;
  group.add(cuff);
  const wrist = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion(), m = new THREE.Matrix4();
  const T = Array.from({ length: 7 }, () => new THREE.Vector3());
  return {
    group, hand: h,
    /* gripPoint: where the palm centre goes; axis: the rod direction there;
       palmDir: which way the palm faces (toward the rod from the hand's side). */
    place(gripPoint, axis, palmDir, elbow) {
      // fingers continue the forearm, square to the rod, and curl round it (toward -Y)
      const f = T[0].subVectors(gripPoint, elbow).normalize();
      const x = T[1].copy(axis).normalize();
      const z = T[2].copy(f).addScaledVector(x, -f.dot(x));
      if (z.lengthSq() < 1e-6) z.copy(palmDir);
      z.normalize();
      const yv = T[3].crossVectors(z, x).normalize();
      // keep the palm on the side the caller asked for
      if (yv.dot(palmDir) > 0) { x.negate(); yv.negate(); }
      m.makeBasis(x, yv, z);
      h.group.quaternion.setFromRotationMatrix(m);
      h.group.position.copy(gripPoint).addScaledVector(yv, 0.024).addScaledVector(z, -0.03);
      const wristPos = T[4].copy(h.group.position).addScaledVector(z, -0.065);
      const d = T[5].subVectors(wristPos, elbow);
      const len = Math.max(0.05, d.length());
      fore.position.copy(elbow).addScaledVector(d, 0.5);
      fore.quaternion.setFromUnitVectors(up, T[6].copy(d).normalize());
      fore.scale.set(1, len, 1);
      cuff.position.copy(wristPos).addScaledVector(d, 0.005 / len);
      cuff.quaternion.copy(fore.quaternion); cuff.rotateX(Math.PI / 2);
      wrist.position.copy(wristPos).addScaledVector(d, 0.012 / len);
      wrist.quaternion.copy(fore.quaternion);
      wrist.scale.set(1, 0.7, 1);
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

/* Both arms for a first-person angler. */
export function createArms(scene, { sleeve = '#3f5648' } = {}) {
  const right = arm(1, sleeve), left = arm(-1, sleeve);
  scene.add(right.group, left.group);
  const A = {
    right, left, visible: true,
    setVisible(v) { right.group.visible = v; left.group.visible = v; },
    /* cam: camera, rod: the rod object, kind: 'pole' | 'reel', reel: reel object or null */
    update(cam, rod, kind, { crank = 0, t = 0, lift = 0 } = {}) {
      const camRight = V[5].set(1, 0, 0).applyQuaternion(cam.quaternion);
      const camUp = V[6].set(0, 1, 0).applyQuaternion(cam.quaternion);
      const camFwd = V[7].set(0, 0, -1).applyQuaternion(cam.quaternion);
      // elbows belong to the body, not the head: a level frame, so looking down, a rolling
      // boat or a shaking camera never swings a forearm across the lens
      levelFrame(camRight, camUp, camFwd);
      const elbowR = V[8].copy(cam.position).addScaledVector(camRight, 0.3).addScaledVector(camUp, -0.55).addScaledVector(camFwd, 0.12);
      const elbowL = V[9].copy(cam.position).addScaledVector(camRight, -0.2).addScaledVector(camUp, -0.55).addScaledVector(camFwd, 0.14);
      const axis = rod.axis;
      // right hand on the grip
      const gripR = V[10].copy(rod.base).addScaledVector(axis, kind === 'pole' ? -0.12 : -0.03);
      const palmR = V[11].copy(camRight).multiplyScalar(-0.6).addScaledVector(camUp, -0.8).normalize();
      right.hand.pose('grip');
      right.place(gripR, axis, palmR, elbowR);
      if (kind === 'reel' && rod.reel && rod.reel.handle) {
        // left hand on the crank knob, turning with it
        const knob = V[12];
        rod.reel.handle.updateWorldMatrix(true, true);
        knob.copy(rod.reel.knobLocal || V[15].set(0.012, 0.05, 0)).applyMatrix4(rod.reel.handle.matrixWorld);
        const palmL = V[13].copy(camRight).addScaledVector(camUp, -0.2).normalize();
        left.hand.pose('pinch');
        left.place(knob, V[14].copy(camRight).negate(), palmL, elbowL);
        left.group.visible = A.visible;
      } else {
        // pole: the free hand rests near the butt, a little lower
        const rest = V[12].copy(rod.base).addScaledVector(axis, -0.42).addScaledVector(camRight, -0.06).addScaledVector(camUp, -0.04);
        left.hand.pose('rest', t);
        left.place(rest, axis, V[13].copy(camRight).addScaledVector(camUp, 0.3).normalize(), elbowL);
        left.group.visible = A.visible && lift < 0.5;
      }
      right.group.visible = A.visible;
    },
    /* hands placed by the method (on an auger, pulling line): each { at, axis, palm, pose } */
    free(cam, { right: r = null, left: l = null } = {}) {
      const camRight = V[5].set(1, 0, 0).applyQuaternion(cam.quaternion);
      const camUp = V[6].set(0, 1, 0).applyQuaternion(cam.quaternion);
      const camFwd = V[7].set(0, 0, -1).applyQuaternion(cam.quaternion);
      // looking down at work in front of the feet: elbows follow the head here
      const elbowR = V[8].copy(cam.position).addScaledVector(camRight, 0.3).addScaledVector(camUp, -0.55).addScaledVector(camFwd, 0.12);
      const elbowL = V[9].copy(cam.position).addScaledVector(camRight, -0.24).addScaledVector(camUp, -0.55).addScaledVector(camFwd, 0.14);
      if (r) { right.hand.pose(r.pose || 'grip'); right.place(r.at, r.axis, r.palm, elbowR); }
      if (l) { left.hand.pose(l.pose || 'grip'); left.place(l.at, l.axis, l.palm, elbowL); }
      right.group.visible = A.visible && !!r; left.group.visible = A.visible && !!l;
    },
    dispose() { scene.remove(right.group, left.group); }
  };
  return A;
}

/* The lower body: wader legs and boots, so looking down shows your own feet (seated on a
   bucket on the ice, knees up by the hole; standing on a bank, boots on the ground).
   pose: 'stand' | 'sit'; ground: height of the ground under the angler. */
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
    [thigh, shin, b, sl, cuff].forEach((m) => { m.castShadow = true; });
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
          // a casting stance: left foot forward, right foot back and turned out
          footP.addScaledVector(fwd, L.side < 0 ? 0.34 : -0.02);
          knee = T2[4].lerpVectors(hip, footP, 0.5).addScaledVector(fwd, 0.05);
        }
        bone(L.thigh, hip, knee, 0.36 + 0.17);
        bone(L.shin, knee, T2[5].copy(footP).add(T2[6].set(0, 0.16, 0)), 0.34 + 0.14);
        L.foot.position.copy(footP);
        L.foot.rotation.set(0, yaw + Math.PI + L.side * (pose === 'sit' ? 0.25 : 0.12), 0);
      }
    },
    setVisible(v) { g.visible = v; },
    dispose() { scene.remove(g); }
  };
}

/* developer hand lab: one hand on its own, posed (handlab_slimshi.html) */
export function labHand(side, kind) {
  const h = hand(side, { glove: glove(), skin: skin(), band: knitMaterial(0x8a8d7c) });
  h.pose(kind);
  return h;
}
export { loadHand };

/* a gloved hand for the body rig */
export function makeHand(side) {
  return hand(side, { glove: glove(), skin: skin(), band: knitMaterial(0x8a8d7c) });
}
