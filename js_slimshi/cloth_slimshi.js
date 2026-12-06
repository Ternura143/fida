/* Clothing for the first-person angler: cloth materials, a fold-normal map drawn once, the
   tube that makes a sleeve or a trouser leg (folds, seams, hems, knee patches), and knit rib.

   Units: every cloth uv is in metres / 0.12 (u round the tube, v along it), so the weave, the
   wrinkles and the stitches are one real size on every garment, short forearm or long leg. */

import * as THREE from 'three';
import { clamp, lerp } from './core_slimshi.js';

/* Cloth right against the lens dissolves with an ordered dither instead of filling the screen. */
export function nearFade(m, extra = null, near = 0.1, far = 0.17, key = '') {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFadeW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFadeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFadeW;
      float bayer4(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
        int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(b[i]) + 0.5) / 16.0; }`)
      .replace('void main() {', `void main() {
      { float fd = distance(vFadeW, cameraPosition);
        float keep = smoothstep(${near.toFixed(3)}, ${far.toFixed(3)}, fd);
        if (keep < bayer4(gl_FragCoord.xy)) discard; }`);
    if (extra) extra(sh);
  };
  m.customProgramCacheKey = () => 'nearfade' + near + far + (extra ? 'x' + key : '');
  return m;
}

/* ---------- a fold-normal map ----------
   A tileable height field of soft wrinkles (mostly running round the limb, as compression folds
   do, a few diagonal), over a plain weave; 512 px covers 0.24 m of cloth. */
const foldCache = {};
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function foldNormalTexture(kind = 'jacket') {
  if (foldCache[kind]) return foldCache[kind];
  const N = 512, h = new Float32Array(N * N), R = rng(kind === 'jacket' ? 7 : 19);
  const heavy = kind === 'trouser';
  const count = heavy ? 120 : 170;
  for (let k = 0; k < count; k++) {
    const cx = R() * N, cy = R() * N;
    const th = (R() - 0.5) * (R() < 0.25 ? 1.8 : 0.7);           // mostly round the limb
    const L = 30 + R() * (heavy ? 150 : 110), W = 2.5 + R() * (heavy ? 9 : 6);
    const A = (R() < 0.5 ? -1 : 1) * (0.4 + R() * 0.6);
    const c = Math.cos(th), s = Math.sin(th);
    const ex = Math.abs(c) * L / 2 + 3 * W, ey = Math.abs(s) * L / 2 + 3 * W;
    for (let y = Math.floor(cy - ey); y <= cy + ey; y++) for (let x = Math.floor(cx - ex); x <= cx + ex; x++) {
      const dx = x - cx, dy = y - cy;
      const a = dx * c + dy * s, b = -dx * s + dy * c;
      if (Math.abs(a) > L / 2) continue;
      const taper = Math.cos((a / L) * Math.PI);
      const v = A * taper * taper * Math.exp(-(b * b) / (W * W));
      h[(((y % N) + N) % N) * N + (((x % N) + N) % N)] += v;
    }
  }
  // the weave: a plain over-under at ~1.4 mm, faint
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wv = Math.sin((x / 3) * Math.PI) * Math.sin((y / 3) * Math.PI);
    h[y * N + x] += wv * (heavy ? 0.05 : 0.035);
  }
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  const k = heavy ? 2.2 : 2.6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
    const hy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    let nx = -hx * k, ny = -hy * k, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * N + x) * 4;
    img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.5, 0.5); t.anisotropy = 8;
  foldCache[kind] = t;
  return t;
}

/* ---------- cloth materials ----------
   A dull physical cloth with sheen, the fold-normal map, a slow mottle of dye and wear, and,
   on tubes built here (marks = true), the seam with its two rows of topstitching and any
   reinforcement patch with its stitched border. The inside of a garment is dark lining. */
const GLSL_NOISE = `
  float clh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float cln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(clh(i), clh(i + vec2(1, 0)), f.x), mix(clh(i + vec2(0, 1)), clh(i + vec2(1, 1)), f.x), f.y); }`;
export function clothMaterial({ color = 0x34402f, sheenColor = 0x8e9a72, roughness = 0.82, sheen = 0.45, kind = 'jacket', marks = true,
  near = 0.1, far = 0.17, thread = 0x9c8d66, patch = 0x1d1f1e, patchRough = 0.6, side = THREE.DoubleSide, normalScale = 0.75 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness, sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color(sheenColor), side,
    normalMap: foldNormalTexture(kind === 'trouser' ? 'trouser' : 'jacket'), vertexColors: marks });
  m.normalScale.set(normalScale, normalScale);
  const uThread = new THREE.Color(thread), uPatch = new THREE.Color(patch);
  nearFade(m, (sh) => {
    sh.uniforms.uThread = { value: uThread }; sh.uniforms.uPatch = { value: uPatch };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec2 vClothUv;${marks ? '\nattribute vec2 aMark; varying vec2 vMark;' : ''}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
      vClothUv = uv;${marks ? ' vMark = aMark;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vClothUv; uniform vec3 uThread, uPatch; float cPatch = 0.0;${marks ? ' varying vec2 vMark;' : ''}
      ${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (!gl_FrontFacing) { diffuseColor.rgb *= 0.16; }
      else {
        vec2 mm = vClothUv * 0.12;
        // dye and wear are never even: a slow mottle at a hand's width and a finer one
        float mot = cln(mm * 13.0) * 0.6 + cln(mm * 43.0 + 7.0) * 0.4;
        diffuseColor.rgb *= 0.88 + 0.16 * mot;
        ${marks ? `
        float pd = vMark.x, sd = vMark.y;
        cPatch = smoothstep(-0.0005, 0.0005, pd);
        diffuseColor.rgb = mix(diffuseColor.rgb, uPatch * (0.9 + 0.15 * mot), cPatch);
        float dash = step(0.4, fract((mm.x + mm.y) / 0.0034));
        // a felled seam: a dark crease with a row of stitches each side of it
        float groove = 1.0 - smoothstep(0.0, 0.0011, sd);
        float st = (1.0 - smoothstep(0.0003, 0.00075, abs(sd - 0.0042))) * dash;
        // the patch is sewn down 4 mm in from its edge, and its edge throws a hair of shadow
        float pst = (1.0 - smoothstep(0.0003, 0.00075, abs(pd - 0.0045))) * dash;
        diffuseColor.rgb *= (1.0 - 0.45 * groove) * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.0012, abs(pd))));
        diffuseColor.rgb = mix(diffuseColor.rgb, uThread, max(st, pst) * 0.55);` : ''}
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(${roughness.toFixed(3)}, ${patchRough.toFixed(3)}, cPatch);`);
  }, near, far, kind + (marks ? 'm' : '') + roughness + patchRough);
  return m;
}

/* ---------- a cloth tube: a sleeve or a trouser leg ----------
   One tube from the root (shoulder, hip) round the joint (elbow, knee) to the end (wrist, ankle).
   The path turns onto the hand's own axis at the wrist when one is given, so the cuff turns with
   the glove. The end is a hem: a small roll, then the cloth turns in and closes on a hidden
   centre, so there is never an open rim to see into.

   Folds are in metres, the way a garment really makes them:
     joint  compression ridges on the inside of a bent elbow or knee, running a little diagonal
     stack  a concertina of soft rings above the hem where the slack collects
     bag    the upper part sags under its own weight on the side facing the ground
     twist  a long shallow drape down the lower part
   Troughs and the underside are darker (occlusion baked in the vertex colours), ridges a hair
   lighter where the wax or the dye has rubbed. */
const UP = new THREE.Vector3(0, 1, 0);
const tq = new THREE.Quaternion();
export function clothTube(mat, o = {}) {
  const {
    r0 = 0.062, r1 = 0.053, r2 = 0.041, rings = 60, seg = 28,
    corner = 0.095, joint = 0.010, jointLen = 0.03, jointSpan = 0.075,
    stack = 0.0045, stackLen = 0.022, stackSpan = 0.09, bag = 0.008, twist = 0.0025,
    hem = [1.07, 1.0], lip = 0.033, endBack = 0.045, endLeg = 0.05,
    seamJ = 3, patch = null, stretch = 0.004, up0 = null
  } = o;
  const RINGS = rings, SEG = seg, NR = RINGS + 1, ROLL = 3, rows = NR + ROLL;
  const capC = rows * (SEG + 1), topC = capC + 1, count = capC + 2;
  const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3).fill(1);
  const mark = new Float32Array(count * 2).fill(1); for (let i = 0; i < count; i++) mark[i * 2] = -1;
  const idx = [];
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < SEG; j++) {
    const a = i * (SEG + 1) + j, b = a + SEG + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  for (let j = 0; j < SEG; j++) idx.push((rows - 1) * (SEG + 1) + j, capC, (rows - 1) * (SEG + 1) + j + 1);
  for (let j = 0; j < SEG; j++) idx.push(j, j + 1, topC);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aMark', new THREE.BufferAttribute(mark, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.frustumCulled = false;

  const PATH = 96;
  const poly = Array.from({ length: PATH }, () => new THREE.Vector3());
  const P = Array.from({ length: NR }, () => new THREE.Vector3());
  const T = Array.from({ length: NR }, () => new THREE.Vector3());
  const RR = new Float32Array(rows), S = new Float32Array(NR);
  const N0 = new THREE.Vector3(), B0 = new THREE.Vector3();
  const A1 = new THREE.Vector3(), A2 = new THREE.Vector3(), A3 = new THREE.Vector3(), END = new THREE.Vector3(), INS = new THREE.Vector3(), MID = new THREE.Vector3();
  const seed = Math.random() * 10;
  const T2 = Math.PI * 2;
  const tube = {
    mesh, end: new THREE.Vector3(), endDir: new THREE.Vector3(), endR: r2,
    /* s root, e joint, w end (wrist), up the body's up, hdir the hand's axis when there is one */
    set(s, e, w, up, hdir) {
      let np = 0;
      const push = (p) => { if (np < PATH) poly[np++].copy(p); };
      END.copy(w);
      if (hdir) END.addScaledVector(hdir, -endBack);
      if (hdir) MID.copy(END).addScaledVector(hdir, -endLeg);
      const V4 = hdir ? [s, e, MID, END] : [s, e, END];
      const last = V4.length - 1;
      push(V4[0]);
      for (let i = 1; i <= last; i++) {
        if (i === last) { push(V4[i]); break; }
        const Ap = V4[i - 1], Q = V4[i], Bp = V4[i + 1];
        const la = Ap.distanceTo(Q), lb = Q.distanceTo(Bp);
        const d = Math.min(i === 1 ? Math.max(corner, r1 * 1.25) : 0.055, la * 0.45, lb * 0.45);
        if (d < 1e-3) { push(Q); continue; }
        A1.copy(Ap).sub(Q).normalize().multiplyScalar(d).add(Q);
        A2.copy(Bp).sub(Q).normalize().multiplyScalar(d).add(Q);
        push(A1);
        for (let k = 1; k < 6; k++) {
          const t = k / 6, mt = 1 - t;
          A3.copy(A1).multiplyScalar(mt * mt).addScaledVector(Q, 2 * t * mt).addScaledVector(A2, t * t);
          push(A3);
        }
        push(A2);
      }
      if (np < 2) return;
      let total = 0;
      const segL = new Float32Array(np);
      for (let i = 1; i < np; i++) { segL[i] = poly[i].distanceTo(poly[i - 1]); total += segL[i]; }
      if (!(total > 1e-5)) return;
      let si = 1, acc = 0;
      for (let i = 0; i < NR; i++) {
        const target = total * i / (NR - 1);
        while (si < np - 1 && acc + segL[si] < target) { acc += segL[si]; si++; }
        const f = segL[si] > 1e-9 ? (target - acc) / segL[si] : 0;
        P[i].lerpVectors(poly[si - 1], poly[si], clamp(f, 0, 1));
        S[i] = target;
      }
      for (let i = 0; i < NR; i++) T[i].subVectors(P[Math.min(NR - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      // where the joint falls along the path, in metres from the root
      let ie = 0, bd = 1e9;
      for (let i = 0; i < NR; i++) { const d = P[i].distanceToSquared(e); if (d < bd) { bd = d; ie = i; } }
      const sE = clamp(S[ie], total * 0.12, total * 0.88);
      const rAt = (s) => (s < sE ? lerp(r0, r1, s / sE) : lerp(r1, r2, Math.pow((s - sE) / (total - sE), 0.85)));
      // the inside of the bend and how sharply it is bent (0 straight .. 1 at a right angle)
      INS.subVectors(s, e).normalize().add(A3.subVectors(w, e).normalize());
      const bendK = clamp(INS.length() * 0.9, 0, 1);
      if (INS.lengthSq() > 1e-8) INS.normalize(); else INS.copy(o.front || UP).negate();
      // a patch faces the outside of the bend (elbow point, kneecap), or the front when straight
      const PD = A1.copy(INS).negate();
      if (o.front && bendK < 0.5) PD.lerp(o.front, 1 - bendK * 2).normalize();
      N0.copy(up0 || up).addScaledVector(T[0], -(up0 || up).dot(T[0]));
      if (N0.lengthSq() < 1e-8) N0.set(1, 0, 0).addScaledVector(T[0], -T[0].x);
      N0.normalize();
      const hx = tube.handX || null;
      for (let i = 0; i < NR; i++) {
        if (i > 0) { tq.setFromUnitVectors(T[i - 1], T[i]); N0.applyQuaternion(tq); }
        B0.crossVectors(T[i], N0).normalize();
        const sArc = S[i];
        RR[i] = rAt(sArc);
        const dE = sArc - sE;
        const envE = Math.abs(dE) < jointSpan ? Math.pow(Math.cos((dE / jointSpan) * Math.PI * 0.5), 2) : 0;
        const fromEnd = total - sArc;
        const envC = fromEnd < stackSpan ? Math.sin((fromEnd / stackSpan) * Math.PI) * Math.min(1, fromEnd / 0.012) : 0;
        const envB = sArc < sE ? Math.sin((sArc / sE) * Math.PI) : 0;
        // the patch's angle in this ring's frame
        const pa = Math.atan2(PD.dot(B0), PD.dot(N0));
        // near the end the tube flattens onto the hand's own cross-section (wider than deep)
        let ex = 0, exA = 0;
        if (hx && fromEnd < 0.07) { ex = (1 - fromEnd / 0.07) * (o.flat || 0.16); exA = Math.atan2(hx.dot(B0), hx.dot(N0)); }
        for (let j = 0; j <= SEG; j++) {
          const ang = (j / SEG) * T2, cx = Math.cos(ang), cy = Math.sin(ang);
          const dx = N0.x * cx + B0.x * cy, dy = N0.y * cx + B0.y * cy, dz = N0.z * cx + B0.z * cy;
          const wIn = Math.max(0, dx * INS.x + dy * INS.y + dz * INS.z);
          const wOut = Math.max(0, -(dx * INS.x + dy * INS.y + dz * INS.z));
          // compression ridges on the inside of the bend, a little diagonal, strongest at the crease
          const ridge = Math.sin(((dE + (ang - pa) * 0.012) / jointLen) * T2 + seed);
          let f = joint * envE * bendK * Math.pow(wIn, 1.2) * (0.35 + 0.65 * Math.abs(ridge)) * Math.sign(ridge);
          // the outside of the bend is pulled taut over the point of the elbow or the knee
          f -= stretch * envE * bendK * wOut;
          // a concertina above the hem: rings, each kinked a little, not quite round
          f += stack * (0.6 + 0.8 * bendK) * envC * Math.sin((fromEnd / stackLen) * T2 + Math.sin(ang * 2 + seed) * 0.9 + seed * 1.7) * (0.65 + 0.35 * Math.sin(ang * 3 + seed));
          // the upper part bags on the side that faces the ground
          f += bag * envB * Math.max(0, -dy) * (0.7 + 0.3 * Math.sin(ang * 3 + sArc * 30 + seed));
          // a long shallow drape on the lower part
          f += twist * Math.sin(ang * 2 + sArc * 22 + seed) * (sArc > sE ? 1 : 0.4);
          // the patch is a second layer: it stands proud by its own thickness
          let pdist = -1;
          if (patch) {
            let da = Math.abs(((ang - pa + Math.PI * 3) % T2) - Math.PI) * RR[i];
            const qx = Math.abs(dE - patch.at) - patch.len + patch.round, qy = da - patch.wide + patch.round;
            pdist = patch.round - (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0));
            if (pdist > 0) f += Math.min(pdist * 0.6, 0.0018);
          }
          let rr = RR[i] + f;
          if (ex) { const c2 = Math.cos(2 * (ang - exA)); rr *= 1 + ex * c2; }
          const k = (i * (SEG + 1) + j) * 3;
          pos[k] = P[i].x + dx * rr; pos[k + 1] = P[i].y + dy * rr; pos[k + 2] = P[i].z + dz * rr;
          const ao = 1 - Math.min(0.42, Math.max(0, -f) * 38) + Math.min(0.08, Math.max(0, f) * 9) - 0.13 * Math.max(0, -dy) - 0.2 * envE * bendK * wIn;
          col[k] = col[k + 1] = col[k + 2] = clamp(ao, 0.38, 1.08);
          const km = (i * (SEG + 1) + j) * 2;
          mark[km] = pdist;
          let dj = Math.abs(j - seamJ) % SEG; dj = Math.min(dj, SEG - dj);
          mark[km + 1] = dj * (T2 * RR[i] / SEG);
        }
      }
      // texture coordinates in metres / 0.12
      for (let i = 0; i < NR; i++) for (let j = 0; j <= SEG; j++) {
        const k2 = (i * (SEG + 1) + j) * 2;
        uv[k2] = (j / SEG) * (T2 * RR[i]) / 0.12; uv[k2 + 1] = S[i] / 0.12;
      }
      // the hem: a roll, then the cloth turns in to `lip` and closes on a hidden centre
      const dEnd = T[NR - 1], rEnd = RR[NR - 1];
      const rollR = [rEnd * hem[0], rEnd * hem[1], lip], rollO = [0.005, 0.011, 0.014];
      const exEnd = hx ? (o.flat || 0.16) : 0, exA = hx ? Math.atan2(hx.dot(B0), hx.dot(N0)) : 0;
      for (let k = 0; k < ROLL; k++) {
        const i = NR + k;
        A2.copy(P[NR - 1]).addScaledVector(dEnd, rollO[k]);
        for (let j = 0; j <= SEG; j++) {
          const ang = (j / SEG) * T2, cx = Math.cos(ang), cy = Math.sin(ang);
          const rr = rollR[k] * (1 + exEnd * Math.cos(2 * (ang - exA)));
          const kk = (i * (SEG + 1) + j) * 3;
          pos[kk] = A2.x + (N0.x * cx + B0.x * cy) * rr;
          pos[kk + 1] = A2.y + (N0.y * cx + B0.y * cy) * rr;
          pos[kk + 2] = A2.z + (N0.z * cx + B0.z * cy) * rr;
          col[kk] = col[kk + 1] = col[kk + 2] = k === 0 ? 1.04 : 0.7;
          const ku = (i * (SEG + 1) + j) * 2;
          uv[ku] = (j / SEG) * (T2 * rr) / 0.12; uv[ku + 1] = (total + rollO[k]) / 0.12;
          mark[ku] = -1; mark[ku + 1] = 1;
        }
      }
      A1.copy(P[NR - 1]).addScaledVector(dEnd, -0.024);
      pos[capC * 3] = A1.x; pos[capC * 3 + 1] = A1.y; pos[capC * 3 + 2] = A1.z;
      A1.copy(P[0]).addScaledVector(T[0], -0.012);
      pos[topC * 3] = A1.x; pos[topC * 3 + 1] = A1.y; pos[topC * 3 + 2] = A1.z;
      for (const n of ['position', 'color', 'uv', 'aMark']) geo.attributes[n].needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      tube.end.copy(P[NR - 1]); tube.endDir.copy(dEnd); tube.endR = rEnd; tube.length = total; tube.bend = bendK;
    }
  };
  return tube;
}

/* ---------- knit rib ----------
   One tile is a knit wale (stacked V stitches, standing proud) beside a purl wale (sunk, with
   the little horizontal bumps of the purl loops), four rows high. Used as colour detail and as
   a bump map; the ribs themselves are real geometry (ribbedCuff). */
let knitTex = null;
export function knitTexture() {
  if (knitTex) return knitTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, 64, 64);
  const lobe = (x, y, rot, rx, ry, hi) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    const gr = g.createRadialGradient(0, -ry * 0.3, 0, 0, 0, rx);
    gr.addColorStop(0, hi); gr.addColorStop(0.7, '#8a8a8a'); gr.addColorStop(1, 'rgba(40,40,40,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.restore();
  };
  for (let r = 0; r < 4; r++) {
    const y0 = r * 16;
    // knit: the two legs of a V, leaning in toward the bottom
    lobe(10.5, y0 + 9, 1.0, 8, 4.2, '#e6e6e6');
    lobe(21.5, y0 + 9, -1.0, 8, 4.2, '#e6e6e6');
    // purl: a bump across the sunk wale
    lobe(48, y0 + 12, 0, 11, 3.6, '#9c9c9c');
    lobe(48, y0 + 4, 0, 7, 2.2, '#707070');
  }
  // the gap where the wales meet
  for (const x of [0, 32]) { const gr = g.createLinearGradient(x - 3, 0, x + 3, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 3, 0, 6, 64); }
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(62, 0, 2, 64);
  knitTex = new THREE.CanvasTexture(c);
  knitTex.colorSpace = THREE.SRGBColorSpace; knitTex.wrapS = knitTex.wrapT = THREE.RepeatWrapping; knitTex.anisotropy = 8;
  return knitTex;
}
/* the same stitches for colour, at a quarter of the contrast: wool is lit by its relief, its
   colour barely changes from loop to gap */
let knitCol = null;
function knitColorTexture() {
  if (knitCol) return knitCol;
  const src = knitTexture().image;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalAlpha = 0.68; g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, c.width, c.height);
  knitCol = new THREE.CanvasTexture(c);
  knitCol.colorSpace = THREE.SRGBColorSpace; knitCol.wrapS = knitCol.wrapT = THREE.RepeatWrapping; knitCol.anisotropy = 8;
  return knitCol;
}
export function knitMaterial(color = 0x5a6052, { near = 0, far = 0 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, map: knitColorTexture(), bumpMap: knitTexture(), bumpScale: 1.2, roughness: 0.96, sheen: 0.6, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x6a7060) });
  if (far > 0) nearFade(m, null, near, far);
  return m;
}
/* A ribbed knit tube on an elliptical section: profile [[z, sx, sy, cy], ...] (z along the hand,
   sx across the knuckles, sy through the hand, cy the centre's offset toward the back of the
   hand); `wales` knit-purl pairs round it; both ends closed. */
export function ribbedCuff(profile, { wales = 22, depth = 0.0007, row = 0.0026, sub = 3 } = {}) {
  const pr = [];
  for (let i = 0; i < profile.length - 1; i++) for (let k = 0; k < sub; k++) {
    const a = profile[i], b = profile[i + 1], t = k / sub;
    pr.push(a.map((v, q) => lerp(v, b[q], t)));
  }
  pr.push(profile[profile.length - 1]);
  const M = wales * 4, NRg = pr.length;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < NRg; i++) {
    const [z, sx, sy, cy] = pr[i];
    const env = Math.min(1, Math.min(i, NRg - 1 - i) / 2);
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2;
      const d = depth * Math.cos(a * wales) * env;
      pos.push(Math.cos(a) * (sx + d), cy + Math.sin(a) * (sy + d), z);
      uv.push((j / M) * wales, z / (row * 4));
    }
  }
  for (let i = 0; i < NRg - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + M + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const c0 = pos.length / 3; pos.push(0, pr[0][3], pr[0][0] - 0.004); uv.push(0, 0);
  const c1 = pos.length / 3; pos.push(0, pr[NRg - 1][3], pr[NRg - 1][0] + 0.003); uv.push(0, 0);
  for (let j = 0; j < M; j++) { idx.push(j, c0, j + 1); const r = (NRg - 1) * (M + 1); idx.push(r + j, r + j + 1, c1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
