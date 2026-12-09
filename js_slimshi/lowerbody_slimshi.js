/* The angler's lower body: insulated bib trousers, pac boots, and the bucket seat used on the ice.

   Proportions (a 1.75 m angler whose eye is 1.68 m over the ground):
     standing  hip joint 0.86 m, knee 0.48 m, a relaxed stance, left foot a little ahead
     seated    on a 5-gallon bucket with a padded swivel lid (seat top 0.43 m): the hips at the
               front of the lid, thighs level, shins upright, the body hunched forward over the hole
   Trousers: one cloth tube per leg (cloth_slimshi.js) with a seat between the hips, a coated
   knee patch that faces the kneecap, compression folds behind the knee, slack stacked above the
   boot, an outside seam with topstitching; the hem is cut wide and falls over the boot.
   Boots: a rubber shell with a lugged sole on a nylon upper with laces and hooks, a felt liner
   rolled over at the top. All matte. */

import * as THREE from 'three';
import { clamp, lerp } from './core_slimshi.js';
import { clothMaterial, clothTube, foldNormalTexture, nearFade } from './cloth_slimshi.js';
import { bakeStatic } from './props_slimshi.js';

/* where the hips are this frame (the torso leans toward them); read by body_slimshi.js */
export const POSE = { has: false, sit: false, hip: new THREE.Vector3() };

const UPV = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function table(t, y) {
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (y <= t[i][0]) { const [y0, v0] = t[i - 1], [y1, v1] = t[i]; return lerp(v0, v1, smooth(0, 1, (y - y0) / (y1 - y0))); }
  return t[t.length - 1][1];
}
const DETAIL_ROOTS = ['./assets_slimshi/custom_slimshi/'];
function solidCanvas(fill) {
  const c = document.createElement('canvas');
  c.width = c.height = 2;
  const g = c.getContext('2d');
  g.fillStyle = fill;
  g.fillRect(0, 0, 2, 2);
  return c;
}
function loadDetailTexture(name, { fill = '#808080', repeat = [1, 1], color = true } = {}) {
  const tex = new THREE.Texture(solidCanvas(fill));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  const urls = DETAIL_ROOTS.map((root) => root + name);
  let i = 0;
  const tryNext = () => {
    if (i >= urls.length) return;
    const img = new Image();
    const url = urls[i++];
    img.onload = () => {
      tex.dispose();
      if (typeof THREE.Source === 'function') tex.source = new THREE.Source(img);
      else {
        tex.image = img;
        if (tex.source && typeof tex.source === 'object') {
          tex.source.data = img;
          tex.source.needsUpdate = true;
        }
      }
      tex.userData.isPlaceholder = false;
      tex.needsUpdate = true;
    };
    img.onerror = tryNext;
    img.src = url;
  };
  tryNext();
  return tex;
}
let pantWeaveTex = null;
let pantRipstopTex = null;
function getPantWeaveTex() {
  if (!pantWeaveTex) pantWeaveTex = loadDetailTexture('outdoor_sleeve_fabric_slimshi.jpg', { fill: '#7c816d', repeat: [8, 12] });
  return pantWeaveTex;
}
function getPantRipstopTex() {
  if (!pantRipstopTex) pantRipstopTex = loadDetailTexture('camp_chair_ripstop_canvas_olive_slimshi.jpg', { fill: '#5f6a4c', repeat: [5, 7] });
  return pantRipstopTex;
}
const DETAIL_GLSL = `
  float detailLuma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 detailPerturb(vec3 surf_pos, vec3 surf_norm, float h){
    vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos);
    vec3 r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
    float det = dot(sx, r1);
    vec2 dh = vec2(dFdx(h), dFdy(h));
    vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
    return normalize(abs(det) * surf_norm - grad);
  }`;
function wrapCompile(material, install, key) {
  const prevCompile = material.onBeforeCompile;
  material.onBeforeCompile = (sh) => {
    if (prevCompile) prevCompile(sh);
    install(sh);
  };
  const prevKey = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => `${prevKey()}|${key}`;
}
function addTextileDetail(material, { tint = 0x758164, weaveScale = new THREE.Vector2(8, 12), ripScale = new THREE.Vector2(5, 7), strength = 0.24, roughBoost = 0.13, bump = 0.00022 } = {}) {
  const weaveTex = getPantWeaveTex();
  const ripstopTex = getPantRipstopTex();
  wrapCompile(material, (sh) => {
    sh.uniforms.uWeaveTex = { value: weaveTex };
    sh.uniforms.uRipstopTex = { value: ripstopTex };
    sh.uniforms.uWeaveScale = { value: weaveScale };
    sh.uniforms.uRipScale = { value: ripScale };
    sh.uniforms.uFabricTint = { value: new THREE.Color(tint) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDetailUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetailUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vDetailUv;
      uniform sampler2D uWeaveTex;
      uniform sampler2D uRipstopTex;
      uniform vec2 uWeaveScale;
      uniform vec2 uRipScale;
      uniform vec3 uFabricTint;
      float detailH = 0.0, weaveL = 0.5, ripL = 0.5;
      ${DETAIL_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 weaveTex = pow(texture2D(uWeaveTex, vDetailUv * uWeaveScale).rgb, vec3(2.2));
      vec3 ripTex = pow(texture2D(uRipstopTex, vDetailUv * uRipScale).rgb, vec3(2.2));
      weaveL = detailLuma(weaveTex);
      ripL = detailLuma(ripTex);
      vec3 clothTint = mix(vec3(0.92), uFabricTint, 0.55) * (0.86 + 0.18 * weaveL) * (0.9 + 0.14 * ripL);
      diffuseColor.rgb *= mix(vec3(1.0), clothTint, ${strength.toFixed(3)});
      detailH = (weaveL - 0.5) * ${bump.toFixed(6)} + (ripL - 0.5) * ${(bump * 1.35).toFixed(6)};`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = detailPerturb(-vViewPosition, normal, detailH);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (1.0 - weaveL) * ${(roughBoost * 0.45).toFixed(3)} + (1.0 - ripL) * ${(roughBoost * 0.55).toFixed(3)}, 0.0, 1.0);`);
  }, 'lowerbody-textile');
}
function addWetRubberDetail(material) {
  material.clearcoat = Math.max(material.clearcoat || 0, 0.26);
  material.clearcoatRoughness = Math.min(material.clearcoatRoughness == null ? 1 : material.clearcoatRoughness, 0.3);
  material.specularIntensity = Math.max(material.specularIntensity || 0, 0.52);
  const wetWeaveTex = getPantWeaveTex();
  wrapCompile(material, (sh) => {
    sh.uniforms.uWetTex = { value: wetWeaveTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDetailUv;\nvarying vec3 vBootPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetailUv = uv;\nvBootPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vDetailUv;
      varying vec3 vBootPos;
      uniform sampler2D uWetTex;
      float detailH = 0.0;
      float weaveL = 0.5;
      float toeWet = 0.0;
      ${DETAIL_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 wetTex = pow(texture2D(uWetTex, vDetailUv * vec2(7.0, 5.5)).rgb, vec3(2.2));
      weaveL = detailLuma(wetTex);
      toeWet = smoothstep(0.055, 0.19, -vBootPos.z) * (1.0 - smoothstep(0.045, 0.11, vBootPos.y));
      diffuseColor.rgb *= (0.9 + 0.16 * weaveL) * mix(1.0, 1.06, toeWet);
      detailH = (weaveL - 0.5) * 0.00028;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = detailPerturb(-vViewPosition, normal, detailH);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(clamp(roughnessFactor + (1.0 - weaveL) * 0.08, 0.0, 1.0), 0.22 + (1.0 - weaveL) * 0.05, toeWet);`);
  }, 'lowerbody-wet-rubber');
}

/* ---------- the boot ----------
   Built in its own frame: y up from the ground, the ankle's axis at x = z = 0, toes toward -z.
   Every part is a loft of horizontal sections; a section at height y is a superellipse with its
   own reach to the toe, to the heel and to each side, so the toe box rounds down, the instep
   rises into the ankle and the shaft is a plain tube. */
const FRONT = [[0, 0.196], [0.02, 0.204], [0.036, 0.205], [0.052, 0.198], [0.066, 0.184], [0.078, 0.162], [0.09, 0.134], [0.104, 0.106], [0.122, 0.084], [0.15, 0.071], [0.2, 0.066], [0.32, 0.066]];
const BACK = [[0, 0.084], [0.02, 0.091], [0.05, 0.094], [0.09, 0.09], [0.13, 0.077], [0.17, 0.07], [0.32, 0.07]];
const WF = [[0, 0.052], [0.02, 0.057], [0.05, 0.058], [0.08, 0.055], [0.11, 0.052], [0.15, 0.058], [0.32, 0.064]];
const WB = [[0, 0.043], [0.02, 0.047], [0.06, 0.05], [0.12, 0.054], [0.15, 0.058], [0.32, 0.064]];
const SE = 2.7;
function section(y, th, grow, out) {
  const c = Math.cos(th), s = Math.sin(th);
  const pc = Math.sign(c) * Math.pow(Math.abs(c), 2 / SE), ps = Math.sign(s) * Math.pow(Math.abs(s), 2 / SE);
  const fz = c > 0 ? table(FRONT, y) : table(BACK, y);
  const w = c > 0 ? table(WF, y) : table(WB, y);
  out.set(ps * (w + grow), y, -pc * (fz + grow));
  // the toe springs up off the ground a little
  const toe = smooth(0.11, 0.21, -out.z) * 0.014 * (1 - smooth(0, 0.07, y));
  out.y += toe;
  return out;
}
/* a lofted band between heights y0 and y1 with `rows` rings of `seg` points;
   grow(y, th) adds to the radius; color(y, th) gives a vertex colour (shade) */
function loft(y0, y1, rows, seg, grow, shade = null, ys = null) {
  const pos = [], uv = [], col = [], idx = [];
  const P = new THREE.Vector3(), Q = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const y = ys ? ys(i / rows) : lerp(y0, y1, i / rows);
    let arc = 0;
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      section(y, th, grow(y, th), P);
      if (j > 0) arc += P.distanceTo(Q);
      Q.copy(P);
      pos.push(P.x, P.y, P.z); uv.push(arc / 0.12, y / 0.12);
      const sh = shade ? shade(y, th) : 1; col.push(sh, sh, sh);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
function weldNormals(g) {
  // the seam at j = 0 / seg: average the two copies' normals so it does not show
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); const v = map.get(k) || new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); map.set(k, v); }
  for (let i = 0; i < p.count; i++) { const v = map.get(key(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/* a soft round shadow, darkest under the sole and fading out: one texture for every foot */
let shadowMat = null;
function contactShadow() {
  if (shadowMat) return shadowMat;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 6, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  shadowMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.85 });
  return shadowMat;
}
let bootMats = null;
function bootMaterials() {
  if (bootMats) return bootMats;
  const grain = foldNormalTexture('trouser');
  const rubber = new THREE.MeshPhysicalMaterial({ color: 0x2b2724, roughness: 0.74, sheen: 0.15, sheenColor: new THREE.Color(0x504840), clearcoat: 0.22, clearcoatRoughness: 0.32, specularIntensity: 0.46, vertexColors: true });
  // moulded rubber has a faint pebble; a scaled-down fold map reads as that
  rubber.normalMap = grain.clone(); rubber.normalMap.repeat.set(2, 2); rubber.normalScale.set(0.25, 0.25);
  const sole = new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.92, vertexColors: true });
  const upper = new THREE.MeshPhysicalMaterial({ color: 0x5a4a37, roughness: 0.82, sheen: 0.35, sheenColor: new THREE.Color(0x9a8a70), vertexColors: true, normalMap: grain });
  upper.normalScale.set(0.6, 0.6);
  const felt = new THREE.MeshPhysicalMaterial({ color: 0x8d867a, roughness: 0.97, sheen: 0.8, sheenRoughness: 0.9, sheenColor: new THREE.Color(0xd8d2c4) });
  const lace = new THREE.MeshStandardMaterial({ color: 0x6a3f24, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a352c, roughness: 0.45, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.95, side: THREE.DoubleSide });
  addWetRubberDetail(rubber);
  addTextileDetail(upper, { tint: 0x6a7458, weaveScale: new THREE.Vector2(7, 9), ripScale: new THREE.Vector2(4, 5), strength: 0.2, roughBoost: 0.1, bump: 0.00018 });
  bootMats = { rubber, sole, upper, felt, lace, metal, dark };
  return bootMats;
}
function makeBoot(side) {
  const M = bootMaterials();
  const g = new THREE.Group();
  const SEG = 56;
  // the sole: lugs round its lower edge (a square wave by arc), a smooth upper rand
  const lug = (y, th) => {
    const lugs = y < 0.017 ? (Math.sin(th * 34 + (Math.cos(th) > 0 ? 0 : 1.3)) > -0.1 ? 0.0035 : -0.001) : 0;
    return 0.0055 + lugs + (y > 0.024 ? -0.002 : 0);
  };
  const soleGeo = loft(0, 0.03, 10, SEG * 3, lug, (y) => (y < 0.004 ? 0.6 : y > 0.024 ? 1.08 : 0.92));
  // the bottom: a flat fan, at the lugs' depth
  {
    const p = soleGeo.attributes.position, n0 = p.count;
    const pos = Array.from(p.array), uv = Array.from(soleGeo.attributes.uv.array), col = Array.from(soleGeo.attributes.color.array);
    pos.push(0, 0.002, -0.05); uv.push(0, 0); col.push(0.5, 0.5, 0.5);
    const idx = Array.from(soleGeo.index.array);
    for (let j = 0; j < SEG * 3; j++) idx.push(j + 1, j, n0);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g2.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g2.setIndex(idx);
    g.add(new THREE.Mesh(weldNormals(g2), M.sole));
  }
  // the rubber shell: from the sole up to 10 cm (a little higher at the heel), with a thick
  // rolled top edge and a moulded ridge round the toe
  const shellTop = (th) => 0.1 + 0.012 * Math.max(0, -Math.cos(th)) - 0.008 * Math.max(0, Math.cos(th)) * Math.max(0, Math.cos(th));
  const shellGrow = (y, th) => {
    const top = shellTop(th);
    const t = (y - 0.026) / (top - 0.026);
    let gr = 0.0035;
    if (t > 0.86) gr += 0.0022 * Math.sin(((t - 0.86) / 0.14) * Math.PI);           // the roll at the top
    if (Math.abs(y - 0.046) < 0.006) gr += 0.0012 * Math.cos(((y - 0.046) / 0.006) * Math.PI * 0.5);   // the toe ridge
    return gr;
  };
  {
    const rows = 34, seg = SEG * 2;
    const geo = loft(0.026, 0.11, rows, seg, shellGrow, (y) => 0.88 + 0.16 * smooth(0.03, 0.1, y));
    // pull each column's rows to that column's own top line
    const p = geo.attributes.position;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2, k = i * (seg + 1) + j;
      const y = lerp(0.026, shellTop(th), i / rows);
      const P = section(y, th, shellGrow(y, th), new THREE.Vector3());
      p.setXYZ(k, P.x, P.y, P.z);
    }
    const sh = new THREE.Mesh(weldNormals(geo), M.rubber);
    g.add(sh);
  }
  // the upper: nylon from inside the shell to the top, the tongue a darker gusset
  const UTOP = 0.3;
  {
    const tongue = (th) => smooth(0.5, 0.38, Math.abs(((th + Math.PI) % (Math.PI * 2)) - Math.PI));
    const geo = loft(0.07, UTOP, 40, SEG * 2, (y, th) => {
      // the shaft bags a little at the ankle crease, the tongue stands proud of the quarters
      return 0.0012 * Math.sin(y * 160) * smooth(0.12, 0.2, y) + 0.0018 * tongue(th) * smooth(0.11, 0.14, y);
    }, (y, th) => (0.92 + 0.1 * smooth(0.1, 0.3, y)) * (1 - 0.3 * tongue(th)), (u) => 0.07 + (UTOP - 0.07) * u);
    g.add(new THREE.Mesh(weldNormals(geo), M.upper));
    // the felt liner rolled over the top
    const ring = [];
    for (let j = 0; j <= 64; j++) ring.push(section(UTOP, (j / 64) * Math.PI * 2, 0.002, new THREE.Vector3()));
    const curve = new THREE.CatmullRomCurve3(ring, true);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.0085, 10, true), M.felt));
    // the dark inside, closed below the felt
    const inner = loft(UTOP - 0.04, UTOP, 2, 64, () => -0.006);
    inner.deleteAttribute('color');
    g.add(new THREE.Mesh(weldNormals(inner), M.dark));
  }
  // laces: eyelets up the quarters each side of the tongue, the top two speed hooks, the lace
  // crossing between them; all standing a few millimetres proud of the upper
  {
    const N = 5, P = new THREE.Vector3(), Nn = new THREE.Vector3();
    const onUpper = (y, th, off) => {
      section(y, th, off, P);
      // the outward normal of the section, horizontally
      const a = section(y, th + 0.01, off, new THREE.Vector3()), b = section(y, th - 0.01, off, new THREE.Vector3());
      Nn.subVectors(a, b).cross(UPV).normalize();
      if (Nn.dot(new THREE.Vector3(P.x, 0, P.z)) < 0) Nn.negate();
      return P.clone();
    };
    const pts = [];
    for (let i = 0; i < N; i++) {
      const y = 0.128 + i * 0.036, th = 0.5 + i * 0.03;
      pts.push([onUpper(y, -th, 0.0035), onUpper(y, th, 0.0035)]);
      for (const s of [0, 1]) {
        const at = pts[i][s];
        const nrm = Nn.clone(); onUpper(y, s ? th : -th, 0.0035); nrm.copy(Nn);
        const hook = i >= N - 2;
        const m = new THREE.Mesh(hook ? new THREE.TorusGeometry(0.0045, 0.0013, 6, 12, Math.PI * 1.3) : new THREE.TorusGeometry(0.0034, 0.0012, 6, 12), M.metal);
        m.position.copy(at);
        m.lookAt(at.clone().add(nrm));
        if (hook) m.rotateZ(s ? -0.6 : Math.PI + 0.6);
        g.add(m);
      }
    }
    // the lace: across at the bottom, then crossing up to the hooks, over the tongue
    const path = [];
    const over = (a, b, lift) => { const m = a.clone().lerp(b, 0.5); m.add(new THREE.Vector3(m.x, 0, m.z).normalize().multiplyScalar(lift)); return m; };
    for (let i = 0; i < N - 1; i++) {
      const a = pts[i][i % 2], b = pts[i + 1][1 - (i % 2)];
      path.push([a, over(a, b, 0.004), b]);
      const c = pts[i][1 - (i % 2)], d = pts[i + 1][i % 2];
      path.push([c, over(c, d, 0.0055), d]);
    }
    path.push([pts[0][0], over(pts[0][0], pts[0][1], 0.004), pts[0][1]]);
    for (const seg of path) {
      const curve = new THREE.CatmullRomCurve3(seg);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0019, 6), M.lace));
    }
    // a bow knot and the two loose ends, lying on the tongue at the top
    const top = over(pts[N - 1][0], pts[N - 1][1], 0.006);
    for (const s of [-1, 1]) {
      const loop = new THREE.CatmullRomCurve3([top, top.clone().add(new THREE.Vector3(s * 0.016, 0.004, -0.008)), top.clone().add(new THREE.Vector3(s * 0.02, -0.01, -0.012)), top.clone().add(new THREE.Vector3(s * 0.004, -0.004, -0.004))]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(loop, 12, 0.0018, 6), M.lace));
      const tail = new THREE.CatmullRomCurve3([top, top.clone().add(new THREE.Vector3(s * 0.006, -0.02, -0.01)), top.clone().add(new THREE.Vector3(s * 0.01, -0.045, -0.008))]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(tail, 10, 0.0017, 6), M.lace));
    }
  }
  // a pull tab at the back
  {
    const at = section(UTOP - 0.01, Math.PI, 0.003, new THREE.Vector3());
    const tab = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0028, 5, 12, Math.PI), M.upper);
    tab.position.copy(at); tab.rotation.set(0, 0, 0); tab.scale.set(0.9, 1.2, 0.4);
    g.add(tab);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // the boot is rigid: one mesh per material (eyelets, laces and all) instead of ~30 draws
  bakeStatic(g);
  if (side > 0) g.scale.x = -1;          // a right boot is the left one mirrored
  return g;
}

/* ---------- the bucket ----------
   A white HDPE 5-gallon pail (30 cm across the top, 37 cm tall) with stiffening rings under a
   thick rim, two moulded ears and a wire bail with a plastic grip lying to one side, grime
   toward the base; on it a padded swivel seat lid. */
function makeBucket() {
  const g = new THREE.Group();
  const hdpe = new THREE.MeshPhysicalMaterial({ color: 0xe9e5dc, roughness: 0.5, sheen: 0.2, sheenColor: new THREE.Color(0xffffff), vertexColors: true });
  const prof = [];
  const r = (y) => 0.129 + (0.147 - 0.129) * (y / 0.33);
  prof.push([0.0, 0.006], [0.112, 0.006], [0.122, 0.002], [0.128, 0.0], [r(0.01), 0.01]);
  for (let y = 0.03; y <= 0.27; y += 0.03) prof.push([r(y), y]);
  // two stiffening rings below the rim, then the rim rolled over
  for (const [y, d] of [[0.288, 0], [0.293, 0.004], [0.303, 0.004], [0.308, 0], [0.318, 0], [0.323, 0.004], [0.333, 0.004], [0.338, 0], [0.343, 0.001]]) prof.push([r(y) + d, y]);
  prof.push([r(0.35) + 0.008, 0.352], [r(0.36) + 0.011, 0.36], [r(0.36) + 0.011, 0.37], [r(0.37) + 0.004, 0.375], [r(0.37) - 0.004, 0.372], [r(0.35) - 0.004, 0.35]);
  const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 64);
  // grime: darker toward the base, and a few vertical scuffs
  const p = geo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 0.72 + 0.28 * smooth(0.0, 0.14, y) - 0.06 * Math.max(0, Math.sin(a * 7 + 1.3)) * (1 - smooth(0.05, 0.25, y));
    col.push(k, k * 0.985, k * 0.96);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, hdpe));
  // the ears and the bail
  const wire = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.9, roughness: 0.35 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.7 });
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.03), hdpe);
    ear.position.set(s * (r(0.33) + 0.012), 0.33, 0); g.add(ear);
  }
  {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      // the bail hangs down the bucket's side, resting on it
      pts.push(new THREE.Vector3(-Math.cos(a) * (r(0.33) + 0.016), 0.33 - Math.sin(a) * 0.09, Math.sin(a) * (0.165 + 0.02 * Math.sin(a))));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.0024, 6), wire));
    const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.11, 12), grip);
    gp.rotation.z = Math.PI / 2; gp.position.set(0, 0.24, 0.186); g.add(gp);
  }
  // the swivel seat: a black base ring, then a padded cushion with piping round its edge
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.162, 0.022, 48), new THREE.MeshStandardMaterial({ color: 0x1e1f20, roughness: 0.6 }));
  base.position.y = 0.384; g.add(base);
  const seatTop = 0.395;
  const cushProf = [[0, 0], [0.148, 0], [0.153, 0.008], [0.154, 0.02], [0.15, 0.034], [0.138, 0.044], [0.11, 0.05], [0.06, 0.053], [0, 0.054]];
  const cush = new THREE.Mesh(new THREE.LatheGeometry(cushProf.map(([x, y]) => new THREE.Vector2(x, y)), 48),
    new THREE.MeshPhysicalMaterial({ color: 0x2f3742, roughness: 0.88, sheen: 0.5, sheenColor: new THREE.Color(0x6a7684), normalMap: foldNormalTexture('jacket'), normalScale: new THREE.Vector2(0.4, 0.4) }));
  cush.position.y = seatTop; g.add(cush);
  const pipe = new THREE.Mesh(new THREE.TorusGeometry(0.1535, 0.004, 6, 64), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.8 }));
  pipe.rotation.x = Math.PI / 2; pipe.position.y = seatTop + 0.02; g.add(pipe);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.seatTop = seatTop + 0.054;
  return g;
}

/* ---------- the rig ---------- */
export const BOOT_YAW = 0;            // the boot is built with its toes along -z, the body's forward at yaw 0
const KNEE_H = 0.49;                  // knee joint over the ground (sole included)
const SEAT_BACK = 0.36;               // seated: the hips this far behind the eye (hunched over the hole)
export function createLowerBody(scene) {
  const g = new THREE.Group();
  const trouser = clothMaterial({ color: 0x35362f, sheenColor: 0x6e6e5e, roughness: 0.84, sheen: 0.35, kind: 'trouser', thread: 0x7d7360, patch: 0x18191a, patchRough: 0.55, near: 0.16, far: 0.26, normalScale: 0.9 });
  const plain = clothMaterial({ color: 0x35362f, sheenColor: 0x6e6e5e, roughness: 0.84, sheen: 0.35, kind: 'trouser', marks: false, side: THREE.FrontSide, near: 0.16, far: 0.26, normalScale: 0.9 });
  addTextileDetail(trouser, { tint: 0x72805e, weaveScale: new THREE.Vector2(8, 12), ripScale: new THREE.Vector2(5, 7), strength: 0.24, roughBoost: 0.14, bump: 0.00024 });
  addTextileDetail(plain, { tint: 0x72805e, weaveScale: new THREE.Vector2(8, 12), ripScale: new THREE.Vector2(5, 7), strength: 0.22, roughBoost: 0.12, bump: 0.0002 });
  const legs = [-1, 1].map((side) => {
    const front = new THREE.Vector3(0, 0, -1);
    const tr = clothTube(trouser, {
      r0: 0.1, r1: 0.08, r2: 0.085, corner: 0.13, rings: 64, seg: 30,
      joint: 0.012, jointLen: 0.05, jointSpan: 0.13, stretch: 0.006,
      stack: 0.0065, stackLen: 0.034, stackSpan: 0.14, bag: 0.006, twist: 0.003,
      hem: [1.03, 1.0], lip: 0.07, seamJ: 0, front,
      patch: { at: 0.01, len: 0.095, wide: 0.072, round: 0.03 }
    });
    const boot = makeBoot(side);
    // the contact shadow: a soft dark patch the boot presses into the ground, so a foot standing
    // on a deck or a bank reads as touching it instead of hovering over it
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.34), contactShadow());
    sh.rotation.x = -Math.PI / 2; sh.renderOrder = 2;
    g.add(tr.mesh, boot, sh);
    return { side, tr, boot, shadow: sh, front, hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3(), foot: new THREE.Vector3() };
  });
  // the seat of the bibs, between the hips: it covers the tops of the two leg tubes
  const seatM = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), plain);
  seatM.castShadow = true; g.add(seatM);
  const bucket = makeBucket();
  g.add(bucket);
  scene.add(g);
  // like the arms, the legs stay out of the water mirror; layer 2 keeps their shadows
  g.traverse((o) => { if (o.isMesh) o.layers.set(2); });
  const T2 = Array.from({ length: 14 }, () => new THREE.Vector3());
  /* What the feet stand on. The game passes the height the eye was set above (the bank, the
     ice); a deck, a platform or a rock under the feet can be higher than that, so the feet are
     dropped onto the first upward-facing surface below the hips (only small meshes are tested:
     the terrain and the ice sheet are what the hint already is). Re-probed when the angler has
     moved, eased so a step never pops. */
  const ray = new THREE.Raycaster(); ray.far = 2.2;
  const DOWN = new THREE.Vector3(0, -1, 0), probeAt = new THREE.Vector3(1e9, 0, 0), nrm = new THREE.Vector3();
  let groundHit = null, groundS = null, probeT = 0;
  let braceS = 0, braceTurn = 0, lastYaw = null;
  const mine = new Set(); g.traverse((o) => mine.add(o));
  const probe = (x, y, z, hint) => {
    ray.set(T2[8].set(x, y, z), DOWN);
    const hits = [];
    scene.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.layers.test(ray.layers) || mine.has(o)) return;
      const gm = o.geometry; if (!gm || !gm.attributes.position) return;
      if (!gm.boundingSphere) gm.computeBoundingSphere();
      if (gm.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 25) return;
      const m = o.material; if (!m || m.transparent || m.alphaTest > 0 || m.visible === false) return;
      o.raycast(ray, hits);
    });
    let best = hint;
    for (const h of hits) {
      if (!h.face) continue;
      nrm.copy(h.face.normal).transformDirection(h.object.matrixWorld);
      if (nrm.y < 0.6) continue;
      if (h.point.y > best && h.point.y < hint + 0.9) best = h.point.y;
    }
    return best;
  };
  const L0 = {
    group: g, bucket, legs,
    update(cam, pose, ground, yaw, { seat = 'bucket' } = {}) {
      const fwd = T2[0].set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = T2[1].set(Math.cos(yaw), 0, -Math.sin(yaw));
      const sit = pose === 'sit';
      const camDir = T2[10];
      if (cam && cam.getWorldDirection) cam.getWorldDirection(camDir);
      else camDir.set(fwd.x, 0, fwd.z);
      const lookLift = clamp((camDir.y - 0.04) / 0.34, 0, 1);
      const lookDrive = clamp((-camDir.y - 0.18) / 0.42, 0, 1);
      if (lastYaw == null) lastYaw = yaw;
      const dYaw = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
      lastYaw = yaw;
      braceTurn += (clamp(Math.abs(dYaw) * 3.8, 0, 1) - braceTurn) * 0.18;
      const braceWant = sit ? 0 : Math.max(lookLift, lookDrive * 0.45, braceTurn * 0.82);
      braceS += (braceWant - braceS) * 0.18;
      const braceBack = braceS * 0.085;
      const braceWide = braceS * 0.07;
      const braceDrop = braceS * 0.035;
      const braceKnee = braceS * 0.05;
      const braceTwist = clamp(camDir.x * 0.04, -0.04, 0.04);
      // the floor under the angler (see probe above)
      probeT--;
      if (probeAt.distanceToSquared(cam.position) > 0.01 || probeT <= 0 || groundHit == null) {
        probeAt.copy(cam.position); probeT = 45;
        const f0 = T2[9].set(-Math.sin(yaw), 0, -Math.cos(yaw));
        groundHit = Math.max(probe(cam.position.x + f0.x * 0.1, cam.position.y - 0.6, cam.position.z + f0.z * 0.1, ground), probe(cam.position.x - f0.x * 0.1, cam.position.y - 0.6, cam.position.z - f0.z * 0.1, ground));
      }
      groundS = groundS == null || Math.abs(groundS - groundHit) > 0.6 ? groundHit : groundS + (groundHit - groundS) * 0.25;
      ground = groundS;
      const onBucket = sit && seat === 'bucket';
      const seatTop = ground + bucket.userData.seatTop;
      const hipY = sit ? (onBucket ? seatTop + 0.075 : ground + 0.5) : cam.position.y - 0.82;
      const back = sit ? SEAT_BACK : 0.05 + braceBack;
      const mid = T2[2].copy(cam.position).addScaledVector(fwd, -back); mid.y = hipY;
      if (!sit) {
        mid.addScaledVector(fwd, -braceBack * 0.16);
        mid.addScaledVector(right, braceTwist);
        mid.y -= braceDrop;
      }
      bucket.visible = onBucket;
      if (onBucket) { bucket.position.copy(mid).addScaledVector(fwd, -0.035); bucket.position.y = ground; bucket.rotation.y = yaw + 0.5; }
      for (const L of legs) {
        L.hip.copy(mid).addScaledVector(right, L.side * 0.095);
        const foot = L.foot;
        if (sit) {
          // thighs level and a little apart, shins upright, toes turned out
          L.knee.copy(L.hip).addScaledVector(fwd, 0.4).addScaledVector(right, L.side * 0.035);
          L.knee.y = Math.max(hipY + 0.005, ground + KNEE_H);
          foot.copy(L.knee).addScaledVector(fwd, 0.03).addScaledVector(right, L.side * 0.015); foot.y = ground;
        } else {
          // a relaxed stance: feet a shoulder apart, the left a little ahead, knees soft
          foot.copy(L.hip).addScaledVector(right, L.side * (0.035 + braceWide)).addScaledVector(fwd, L.side < 0 ? 0.15 - braceBack * 0.45 : -0.05 - braceBack * 0.75); foot.y = ground;
          L.knee.copy(foot).addScaledVector(fwd, 0.03 - braceBack * 0.22); L.knee.y = ground + KNEE_H - braceKnee;
          // the thigh cannot be longer than it is: if the hip is high, the knee straightens under it
          const th = L.hip.distanceTo(L.knee);
          if (th > 0.42) L.knee.lerp(T2[3].copy(L.hip).lerp(foot, 0.47), clamp((th - 0.42) / 0.1, 0, 1));
        }
        // the hem falls OVER the boot's shaft: the trouser ends just above the felt collar at the
        // boot's top (0.30 m), never inside it — a hem that stopped lower put the leg through the
        // boot and showed the pale liner through the shin
        L.ankle.copy(foot).lerp(L.knee, 0.345 / Math.max(0.2, L.knee.y - ground));
        L.front.copy(fwd);
        L.tr.set(L.hip, L.knee, L.ankle, T2[4].copy(right).multiplyScalar(L.side));
        L.boot.position.copy(foot);
        L.boot.rotation.y = yaw + BOOT_YAW - L.side * (sit ? 0.22 : 0.14 + braceS * 0.11) + (sit ? 0 : braceTwist * 0.6);
        // the shadow lies on the surface the boot stands on, a hair above it
        L.shadow.position.set(foot.x, foot.y + 0.004, foot.z);
        L.shadow.position.addScaledVector(fwd, 0.04 + braceBack * 0.1);
        L.shadow.rotation.z = -L.boot.rotation.y;
      }
      seatM.position.copy(mid).addScaledVector(fwd, sit ? -0.035 : -0.005 - braceBack * 0.3); seatM.position.y = hipY - (sit ? 0.0 : 0.03 + braceS * 0.016);
      seatM.scale.set(sit ? 0.185 : 0.168, sit ? 0.075 : 0.12, sit ? 0.135 : 0.1);
      seatM.rotation.set(0, yaw, 0);
      POSE.has = g.visible; POSE.sit = sit; POSE.hip.copy(mid);
    },
    setVisible(v) { g.visible = v; if (!v) POSE.has = false; },
    dispose() { scene.remove(g); POSE.has = false; }
  };
  return L0;
}

/* the boot and the bucket on their own (for the lab page) */
export { makeBoot, makeBucket };
