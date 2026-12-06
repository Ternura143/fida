/* Tackle for the new methods: fly reel, fly line as a real tube, flies, the ice rod and
   reel, the hand auger, the tip-up. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, V } from './core_slimshi.js';
import { hookMesh, trebleHook, MAT } from './tackle_slimshi.js';

const T = Array.from({ length: 8 }, () => new THREE.Vector3());
const bobQ = new THREE.Quaternion();

/* the fly and ice reels live with the others in reels_slimshi.js */
export { flyReel, inlineReel } from './reels_slimshi.js';

/* A rope drawn as a tube: thick enough to read as fly line from the angler's eye. */
export function tubeLine(N, radius = 0.0018, color = 0xd6e84a) {
  const R = 5;
  const pos = new Float32Array(N * R * 3), nor = new Float32Array(N * R * 3);
  const idx = [];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < R; j++) {
    const a = i * R + j, b = (i + 1) * R + j, c = (i + 1) * R + (j + 1) % R, d = i * R + (j + 1) % R;
    idx.push(a, b, d, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: 0.22 }));
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  // far away a tube gets thinner than a pixel; a hairline drawn along it keeps the line readable
  const hairPos = new Float32Array(N * 3);
  const hairGeo = new THREE.BufferGeometry();
  hairGeo.setAttribute('position', new THREE.BufferAttribute(hairPos, 3).setUsage(THREE.DynamicDrawUsage));
  const hair = new THREE.Line(hairGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.1), transparent: true, opacity: 0.75 }));
  hair.frustumCulled = false;
  mesh.add(hair);
  // the leader: clear nylon, seen only as a faint glint
  const leadGeo = new THREE.BufferGeometry(); leadGeo.setAttribute('position', hairGeo.attributes.position);
  const leadHair = new THREE.Line(leadGeo, new THREE.LineBasicMaterial({ color: 0xe8f0ec, transparent: true, opacity: 0.32 }));
  leadHair.frustumCulled = false;
  mesh.add(leadHair);
  return {
    mesh,
    set(points, eye = null) {
      for (let i = 0; i < N; i++) { hairPos[i * 3] = points[i].x; hairPos[i * 3 + 1] = points[i].y; hairPos[i * 3 + 2] = points[i].z; }
      hairGeo.attributes.position.needsUpdate = true;
      hairGeo.setDrawRange(0, Math.ceil(N * 0.8) + 1);
      leadGeo.setDrawRange(Math.floor(N * 0.8), N - Math.floor(N * 0.8));
      const up = T[0], side = T[1], up2 = T[2], tan = T[3], dir = T[4];
      for (let i = 0; i < N; i++) {
        tan.subVectors(points[Math.min(N - 1, i + 1)], points[Math.max(0, i - 1)]);
        if (tan.lengthSq() < 1e-10) tan.set(0, 0, 1);
        tan.normalize();
        up.set(0, 1, 0); if (Math.abs(tan.y) > 0.95) up.set(1, 0, 0);
        side.crossVectors(tan, up).normalize();
        up2.crossVectors(side, tan).normalize();
        // the fly line, then a clear tapered leader for the last fifth that the tube barely shows
        const lead = i > N * 0.8 ? (i - N * 0.8) / (N * 0.2) : 0;
        let r = radius * (lead > 0 ? lerp(0.55, 0.12, lead) : 1);
        // keep about a pixel of width at any distance so the fly line reads (not the leader)
        if (eye && lead === 0) r = Math.max(r, points[i].distanceTo(eye) * 0.00042);
        for (let j = 0; j < R; j++) {
          const a = (j / R) * Math.PI * 2;
          dir.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up2, Math.sin(a));
          const k = (i * R + j) * 3;
          pos[k] = points[i].x + dir.x * r; pos[k + 1] = points[i].y + dir.y * r; pos[k + 2] = points[i].z + dir.z * r;
          nor[k] = dir.x; nor[k + 1] = dir.y; nor[k + 2] = dir.z;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
    }
  };
}

/* Flies tied on a small hook, built like the real thing (the fly cam sees them at 30 cm):
   dry fly — fibre tail, tapered dubbed body with a rib, upright split wings, a dense hackle
   collar standing square to the shank; nymph — gold bead, ribbed abdomen, dark thorax and a
   wing case; streamer — cone head, flashy body, a long marabou tail that breathes. */
function fibreRing(n, len, r0, axis, mat, spread = 1) {
  const geos = [];
  const base = new THREE.CylinderGeometry(0.00012, 0.00028, len, 3);
  base.translate(0, len / 2, 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
    const g = base.clone();
    g.rotateZ((Math.random() - 0.5) * 0.25 * spread);
    g.rotateX(a);
    g.translate(axis, Math.cos(a) * r0, Math.sin(a) * r0);
    geos.push(g);
  }
  return new THREE.Mesh(mergeGeometries(geos), mat);
}
function taperBody(len, r0, r1, mat, segs = 10) {
  const pts = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push(new THREE.Vector2(lerp(r0, r1, t) * (0.75 + 0.25 * Math.sin(Math.PI * t)), t * len)); }
  const g = new THREE.LatheGeometry(pts, 12);
  g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2);
  return new THREE.Mesh(g, mat);
}
function dubbingTexture(base, rib) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,210' : '0,0,0'},${Math.random() * 0.18})`; x.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 3, 1); }
  if (rib) { x.strokeStyle = rib; x.lineWidth = 2; for (let y = -64; y < 128; y += 11) { x.beginPath(); x.moveTo(0, y); x.lineTo(64, y + 18); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createFly(kind = 'dry') {
  const g = new THREE.Group();
  const h = hookMesh(0.7); h.rotation.x = Math.PI / 2; g.add(h);
  const thread = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.6 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 8, 6), thread); head.scale.set(1, 1, 1.4); head.position.z = 0.0105; g.add(head);
  if (kind === 'dry') {
    const body = taperBody(0.012, 0.0009, 0.0019, new THREE.MeshStandardMaterial({ map: dubbingTexture('#7a5a36', '#e8d8a0'), roughness: 0.95 }));
    body.position.z = -0.001; g.add(body);
    const tailM = new THREE.MeshStandardMaterial({ color: 0x9a8058, roughness: 0.8 });
    const tail = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0001, 0.00022, 0.011, 3), tailM);
      f.rotation.x = Math.PI / 2; f.rotation.y = (i - 3) * 0.08; f.position.z = -0.0125; f.position.x = (i - 3) * 0.00025;
      tail.add(f);
    }
    g.add(tail);
    // split wings: two upright teardrops of grey duck quill
    const wingTex = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(120,124,128,.95)'); gr.addColorStop(1, 'rgba(200,204,206,.75)'); x.fillStyle = gr; x.beginPath(); x.moveTo(16, 64); x.quadraticCurveTo(-2, 28, 16, 0); x.quadraticCurveTo(34, 28, 16, 64); x.fill(); x.strokeStyle = 'rgba(80,80,80,.4)'; for (let y = 6; y < 60; y += 4) { x.beginPath(); x.moveTo(16, y); x.lineTo(6, y - 4); x.moveTo(16, y); x.lineTo(26, y - 4); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const wingM = new THREE.MeshStandardMaterial({ map: wingTex, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, roughness: 0.7 });
    for (const sd of [-1, 1]) {
      // each wing stands upright along the shank and leans out a little: the classic V seen from the front
      const wg = new THREE.PlaneGeometry(0.0048, 0.0105); wg.translate(0, 0.0052, 0); wg.rotateY(Math.PI / 2);
      const w = new THREE.Mesh(wg, wingM);
      w.position.set(sd * 0.0006, 0.0012, 0.0058); w.rotation.set(-0.18, 0, -sd * 0.32);
      g.add(w);
    }
    // the hackle: forty fibres standing square to the shank, so the fly rides on its tips
    const hackle = fibreRing(44, 0.0062, 0.0006, 0.0, new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.85 }), 1);
    hackle.rotation.y = Math.PI / 2; hackle.position.z = 0.0072;
    g.add(hackle);
    const hackle2 = fibreRing(30, 0.0055, 0.0006, 0.0, new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.85 }), 1.3);
    hackle2.rotation.y = Math.PI / 2; hackle2.position.z = 0.0082;
    g.add(hackle2);
  } else if (kind === 'nymph') {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 14, 10), MAT.gold());
    bead.position.z = 0.0095; g.add(bead);
    const abdomen = taperBody(0.009, 0.0008, 0.0017, new THREE.MeshStandardMaterial({ map: dubbingTexture('#6a5a34', '#c8a050'), roughness: 0.9 }));
    abdomen.position.z = -0.0035; g.add(abdomen);
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 10, 8), new THREE.MeshStandardMaterial({ map: dubbingTexture('#3a3224'), roughness: 1 }));
    thorax.scale.set(1, 0.95, 1.3); thorax.position.z = 0.0045; g.add(thorax);
    const caseM = new THREE.MeshPhysicalMaterial({ color: 0x2a2a20, roughness: 0.3, clearcoat: 1 });
    const wc = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), caseM);
    wc.scale.set(1.1, 0.7, 1.5); wc.position.set(0, 0.0012, 0.0045); g.add(wc);
    const tailM = new THREE.MeshStandardMaterial({ color: 0x5a4a30, roughness: 0.9 });
    for (const sd of [-1, 0, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0001, 0.00025, 0.006, 3), tailM); f.rotation.x = Math.PI / 2; f.rotation.y = sd * 0.25; f.position.z = -0.011; g.add(f); }
    // legs: a few fibres splayed under the thorax
    const legs = fibreRing(10, 0.004, 0.0012, 0, tailM, 1.5); legs.rotation.y = Math.PI / 2; legs.position.set(0, -0.0006, 0.0045); legs.scale.set(1, 0.6, 1); g.add(legs);
  } else {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.0045, 14), MAT.gold());
    cone.rotation.x = Math.PI / 2; cone.position.z = 0.011; g.add(cone);
    const body = taperBody(0.016, 0.0013, 0.0021, new THREE.MeshPhysicalMaterial({ map: dubbingTexture('#3a4a2a', '#d8c070'), roughness: 0.6, metalness: 0.3, iridescence: 0.6 }));
    body.position.z = 0.001; g.add(body);
    // marabou tail: soft translucent strips that sway, plus two flash strands
    const marM = new THREE.MeshStandardMaterial({ color: 0x46582e, transparent: true, opacity: 0.85, side: THREE.DoubleSide, roughness: 1 });
    const tail = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const strip = new THREE.PlaneGeometry(0.003, 0.03, 1, 6);
      const p = strip.attributes.position;
      for (let k = 0; k < p.count; k++) { const y = p.getY(k); const t = (0.015 - y) / 0.03; p.setX(k, p.getX(k) * (1 - t * 0.7)); }
      strip.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(strip, marM);
      m.rotation.z = (i / 8) * Math.PI; m.position.z = -0.022;
      tail.add(m);
    }
    const flashM = new THREE.MeshStandardMaterial({ color: 0xe8c860, metalness: 1, roughness: 0.2 });
    for (const sd of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.00015, 0.00015, 0.028, 3), flashM); f.rotation.x = Math.PI / 2; f.position.set(sd * 0.0008, 0.0004, -0.02); tail.add(f); }
    g.add(tail);
    g.userData.tail = tail;
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.8);    // a touch larger than life so it reads on the water
  return g;
}

/* ---------- ice fishing ---------- */

/* A short ice rod's reel: an inline reel, small and simple. */
/* The hand auger (150 mm): a cutting head of two angled blades and a centre point, a
   continuous helical flight on a zinc tube, an extension up to the crank — an offset brace
   with a turning grip for the right hand and a knob on the axis that the left hand presses
   down on. Local y = 0 at the blades' cutting edge; the knob is at 1.33 m. */
export function auger() {
  const g = new THREE.Group();
  const zinc = new THREE.MeshStandardMaterial({ color: 0xb4bac0, metalness: 0.9, roughness: 0.32 });
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x1d4f9a, metalness: 0.3, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide });
  const blade = new THREE.MeshStandardMaterial({ color: 0xdfe4e8, metalness: 1, roughness: 0.15 });
  const foam = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.9 });
  const spinner = new THREE.Group(); g.add(spinner);
  // the tube through the flight and on up to the crank
  // an 8-inch hand auger: the brace sits about hip height, so the driller stands over it with
  // the elbows bent rather than reaching out at shoulder height
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.86, 16), zinc); tube.position.y = 0.49; spinner.add(tube);
  // helical flight: a ribbon from the tube out to the cutting radius, 4.5 turns over 0.55 m
  {
    const N = 260, M = 4, turns = 4.5, y0 = 0.07, y1 = 0.62, r0 = 0.0145, r1 = 0.074;
    const pos = new Float32Array((N + 1) * (M + 1) * 3), idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = t * turns * Math.PI * 2, y = lerp(y0, y1, t);
      for (let j = 0; j <= M; j++) {
        const r = lerp(r0, r1, j / M);
        // the flight dishes up a little toward its edge, as a pressed flight does
        const k = (i * (M + 1) + j) * 3;
        pos[k] = Math.cos(a) * r; pos[k + 1] = y + (j / M) * 0.006; pos[k + 2] = -Math.sin(a) * r;
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a0 = i * (M + 1) + j, b0 = a0 + M + 1; idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const fl = new THREE.Mesh(geo, paint); fl.castShadow = true; spinner.add(fl);
    // a rolled edge along the flight's rim
    const rim = [];
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * Math.PI * 2; rim.push(new THREE.Vector3(Math.cos(a) * r1, lerp(y0, y1, t) + 0.006, -Math.sin(a) * r1)); }
    const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), N, 0.0022, 6), paint); spinner.add(edge);
  }
  // cutting head: two blades bolted to a plate, a centre point
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.006, 32), zinc); plate.position.y = 0.062; spinner.add(plate);
  for (const sd of [-1, 1]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.003, 0.03), blade);
    bl.position.set(sd * 0.038, 0.035, 0); bl.rotation.set(sd * 0.45, 0, sd * 0.25); spinner.add(bl);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 8), zinc); bolt.position.set(sd * 0.03, 0.052, 0.006); spinner.add(bolt);
  }
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 10), blade); point.rotation.x = Math.PI; point.position.y = 0.025; spinner.add(point);
  // the brace crank: a bend out, the turning grip, a bend back to the axis, the top knob
  const crank = new THREE.Group(); crank.position.y = 0.92; spinner.add(crank);
  {
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.005, 0), new THREE.Vector3(0.16, 0.02, 0), new THREE.Vector3(0.17, 0.04, 0)]);
    crank.add(new THREE.Mesh(new THREE.TubeGeometry(path, 16, 0.0125, 10), zinc));
    const back = new THREE.CatmullRomCurve3([new THREE.Vector3(0.17, 0.15, 0), new THREE.Vector3(0.16, 0.17, 0), new THREE.Vector3(0.05, 0.185, 0), new THREE.Vector3(0, 0.19, 0)]);
    crank.add(new THREE.Mesh(new THREE.TubeGeometry(back, 16, 0.0125, 10), zinc));
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.12, 10), zinc); rod.position.set(0.17, 0.095, 0); crank.add(rod);
  }
  // the turning grip (does not spin with the crank about its own axis) and the top knob
  const grip = new THREE.Group(); grip.position.set(0.17, 0.095, 0); crank.add(grip);
  grip.add(new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.1, 18), foam));
  const top = new THREE.Group(); top.position.y = 0.205; crank.add(top);
  {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 18, 12), foam); knob.scale.set(1, 0.7, 1); knob.position.y = 0.012; top.add(knob);
    const coll = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 14), zinc); top.add(coll);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return {
    group: g, crank, grip, top, flights: spinner,
    // the whole auger turns about its axis as the brace is cranked
    spin(a) { spinner.rotation.y = a; top.rotation.y = -a; }
  };
}

/* A tip-up: a cross of sticks over the hole with an orange flag that springs up on a bite. */
export function tipUp() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.9 });
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.03), wood);
  const b = a.clone(); b.rotation.y = Math.PI / 2;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), wood);
  post.position.y = 0.18;
  const flagArm = new THREE.Group();
  const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.4, 4), MAT.chrome());
  spring.position.y = 0.2;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.11), new THREE.MeshStandardMaterial({ color: 0xff5a1a, side: THREE.DoubleSide, emissive: 0xff3a00, emissiveIntensity: 0.25 }));
  flag.position.set(0.08, 0.36, 0);
  flagArm.add(spring, flag);
  flagArm.position.y = 0.05;
  flagArm.rotation.z = Math.PI / 2 - 0.1;     // folded down until a fish pulls
  g.add(a, b, post, flagArm);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, flagArm };
}

/* An ice jig: a small gold spoon with a glow dot, a treble, and two waxworms on the hooks. */
export function iceJig() {
  const g = new THREE.Group();
  const spoonGeo = new THREE.SphereGeometry(0.01, 16, 10);
  spoonGeo.scale(0.55, 0.16, 1.4);
  const spoon = new THREE.Mesh(spoonGeo, new THREE.MeshStandardMaterial({ color: 0xd8a840, metalness: 1, roughness: 0.18 }));
  spoon.rotation.x = 0.2;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 12), new THREE.MeshStandardMaterial({ color: 0x9aff7a, emissive: 0x6aff4a, emissiveIntensity: 0.9 }));
  dot.position.set(0, 0.0018, 0.004); dot.rotation.x = -Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0022, 0.0005, 6, 10), MAT.chrome()); ring.position.z = 0.0145;
  const tr = trebleHook(0.55); tr.position.z = -0.016; tr.rotation.x = Math.PI;
  const wax = new THREE.MeshStandardMaterial({ color: 0xf0e8d0, roughness: 0.5 });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.0016, 0.007, 4, 8), wax);
    w.position.set(s * 0.003, -0.002, -0.027); w.rotation.set(0.3, 0, s * 0.5);
    g.add(w);
  }
  g.add(spoon, dot, ring, tr);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.8);
  return g;
}

/* A spring bobber: a fine wire off the rod tip with a bright bead; it dips when a fish
   touches the jig, long before the rod would show it. */
export function springBobber() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 1, roughness: 0.18 });
  // the coil at the tip-top: a tight helix of wire
  const coilPts = [];
  for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2 * 6; coilPts.push(new THREE.Vector3(Math.cos(a) * 0.0028, i / 60 * 0.012, Math.sin(a) * 0.0028)); }
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 120, 0.00045, 5), steel);
  g.add(coil);
  // the wire: a chain of short links, each bending a little, so it curves like spring steel
  const LINKS = 10, LEN = 0.13;
  const links = [];
  let parent = new THREE.Group(); parent.position.y = 0.012; g.add(parent);
  for (let i = 0; i < LINKS; i++) {
    const r0 = lerp(0.0011, 0.0006, i / LINKS), r1 = lerp(0.0011, 0.0006, (i + 1) / LINKS);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, LEN / LINKS, 5), steel); seg.position.y = LEN / LINKS / 2;
    parent.add(seg);
    const next = new THREE.Group(); next.position.y = LEN / LINKS; parent.add(next);
    links.push(next);
    parent = next;
  }
  // a fluorescent bead (orange over chartreuse) and the line eye at the very end
  const bead = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 14, 10), new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff3a00, emissiveIntensity: 0.6, roughness: 0.3 })); b1.position.y = -0.006;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.005, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc8ff3a, emissive: 0x90d020, emissiveIntensity: 0.5, roughness: 0.3 })); b2.position.y = -0.0135;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0018, 0.0004, 6, 12), steel); eye.position.y = 0.002;
  bead.add(b1, b2, eye);
  parent.add(bead);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const tipEnd = new THREE.Object3D(); tipEnd.position.y = 0.003; parent.add(tipEnd);
  return {
    group: g, bead,
    /* tip: rod tip position; axis: rod direction; dip: 0 rest .. 1 pulled hard */
    set(tip, axis, dip) {
      g.position.copy(tip);
      // the wire leaves the tip along the rod, then sags under the jig's weight and the bite
      g.quaternion.setFromUnitVectors(T[1].set(0, 1, 0), T[0].copy(axis).normalize());
      const bendTotal = 0.35 + dip * 1.5;
      // bend toward the ground: about the axis across the rod and level
      const across = T[2].crossVectors(T[3].copy(axis).normalize(), T[4].set(0, 1, 0));
      if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
      across.normalize().applyQuaternion(bobQ.copy(g.quaternion).invert());
      links.forEach((l, i) => { l.quaternion.setFromAxisAngle(across, -bendTotal * (0.5 + i / LINKS) / LINKS * 1.4); });
    },
    endPos(out) { g.updateMatrixWorld(true); return tipEnd.getWorldPosition(out); }
  };
}
