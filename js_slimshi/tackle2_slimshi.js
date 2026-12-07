/* Tackle for the new methods: fly reel, fly line as a real tube, flies, the ice rod and
   reel, the hand auger, the tip-up. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, V } from './core_slimshi.js';
import { hookMesh, trebleHook, splitRing, lureEye, MAT } from './tackle_slimshi.js';
import { applyCustomMap, customNormalTex } from './customtex_slimshi.js';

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
   dry fly — splayed microfibbet tail, tapered dubbed body with gold wire rib, upright barred
   quill split wings, multi-tier radial grizzly/coachman rooster neck hackle collar;
   nymph — high-polish slotted tungsten gold bead head + hot-spot collar, copper-ribbed abdomen,
   glossy epoxy wing case & splayed partridge hackle legs;
   streamer — machined brass/gold cone head + 3D amber eyes, holographic chenille body with
   palmered hackle, breathing marabou plume & gold flash strands. */
function fibreRing(n, len, r0, axis, mat, spread = 1, curveAmt = 0.08, axialSpan = 0) {
  const geos = [];
  // Gracefully curved & needle-tapered rooster hackle barbule with micro-barb silhouette
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(len * curveAmt * 0.35, len * 0.48, 0),
    new THREE.Vector3(len * curveAmt, len, 0)
  ];
  const base = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 5, 0.00018, 3, false);
  const bp = base.attributes.position;
  for (let k = 0; k < bp.count; k++) {
    const u = clamp(bp.getY(k) / Math.max(1e-5, len), 0, 1);
    const taper = 1 - u * 0.78;
    const cx = len * curveAmt * u * u;
    bp.setX(k, cx + (bp.getX(k) - cx) * taper);
    bp.setZ(k, bp.getZ(k) * taper);
  }
  base.computeVertexNormals();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const a = u * Math.PI * 2 * (axialSpan ? 2.5 : 1) + (i * 1.618 % 0.22);
    const g = base.clone();
    const sc = 0.86 + ((i * 7) % 5) * 0.065;
    g.scale(sc, sc, sc);
    g.rotateZ(((i * 13 % 11) / 10 - 0.5) * 0.28 * spread);
    g.rotateX(a);
    g.translate(axis + (u - 0.5) * axialSpan, Math.cos(a) * r0, Math.sin(a) * r0);
    geos.push(g);
  }
  base.dispose();
  return new THREE.Mesh(mergeGeometries(geos), mat);
}
function taperBody(len, r0, r1, mat, segs = 14) {
  const pts = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push(new THREE.Vector2(lerp(r0, r1, t) * (0.75 + 0.25 * Math.sin(Math.PI * t)), t * len)); }
  const g = new THREE.LatheGeometry(pts, 14);
  g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2);
  return new THREE.Mesh(g, mat);
}
const dubTexCache = new Map();
function dubbingTexture(base, rib) {
  const key = `${base}|${rib || ''}`;
  if (dubTexCache.has(key)) return dubTexCache.get(key);
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 320; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,210' : '0,0,0'},${Math.random() * 0.2})`; x.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 3, 1); }
  if (rib) { x.strokeStyle = rib; x.lineWidth = 2.2; for (let y = -64; y < 128; y += 10) { x.beginPath(); x.moveTo(0, y); x.lineTo(64, y + 18); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.shared = true;
  dubTexCache.set(key, t);
  return t;
}
let dryWingTexCache = null;
function dryWingTex() {
  if (dryWingTexCache) return dryWingTexCache;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(112,118,124,.96)');
  gr.addColorStop(0.55, 'rgba(176,182,188,.88)');
  gr.addColorStop(1, 'rgba(225,228,230,.78)');
  x.fillStyle = gr;
  x.beginPath(); x.moveTo(32, 128); x.quadraticCurveTo(-4, 54, 32, 2); x.quadraticCurveTo(68, 54, 32, 128); x.fill();
  // Barred mallard flank speckles & quill venation
  x.strokeStyle = 'rgba(58,52,46,.42)'; x.lineWidth = 1.4;
  for (let y = 10; y < 120; y += 6) {
    x.beginPath(); x.moveTo(32, y); x.lineTo(10, y - 7); x.moveTo(32, y); x.lineTo(54, y - 7); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  dryWingTexCache = t;
  return t;
}
function tungstenGoldMat() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xf6c84e,
    metalness: 1.0,
    roughness: 0.09,
    clearcoat: 0.72,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0
  });
}

export function createFly(kind = 'dry') {
  const g = new THREE.Group();
  const h = hookMesh(0.7); h.rotation.x = Math.PI / 2; g.add(h);
  const thread = new THREE.MeshPhysicalMaterial({ color: 0x1a1510, roughness: 0.25, clearcoat: 0.85 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.0015, 10, 8), thread); head.scale.set(1, 1, 1.45); head.position.z = 0.0106; g.add(head);
  const goldMat = tungstenGoldMat();

  if (kind === 'dry') {
    const body = taperBody(0.0122, 0.00088, 0.00192, new THREE.MeshStandardMaterial({ map: dubbingTexture('#7a5834', '#f2cf70'), roughness: 0.92 }));
    body.position.z = -0.001; g.add(body);
    // Fine gold rib collar at tail base
    const ribTip = new THREE.Mesh(new THREE.TorusGeometry(0.0009, 0.00018, 5, 12), goldMat);
    ribTip.position.z = -0.0068; g.add(ribTip);
    const tailM = new THREE.MeshStandardMaterial({ color: 0xa4885c, roughness: 0.75 });
    const tail = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.00008, 0.00022, 0.0118, 4), tailM);
      f.rotation.x = Math.PI / 2 + ((i % 3) - 1) * 0.06;
      f.rotation.y = (i - 4) * 0.075;
      f.position.set((i - 4) * 0.00022, ((i % 2) * 0.00018), -0.0126);
      tail.add(f);
    }
    g.add(tail);
    // Split upright barred mallard wings
    const wingM = new THREE.MeshStandardMaterial({ map: dryWingTex(), transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, roughness: 0.65 });
    for (const sd of [-1, 1]) {
      const wg = new THREE.PlaneGeometry(0.0050, 0.0108); wg.translate(0, 0.0054, 0); wg.rotateY(Math.PI / 2);
      const w = new THREE.Mesh(wg, wingM);
      w.position.set(sd * 0.0006, 0.0012, 0.0058); w.rotation.set(-0.18, 0, -sd * 0.32);
      g.add(w);
    }
    // Dense 4-whorl radial rooster neck hackle (放射状多层公鸡颈毛纤毛): grizzly cream + furnace brown + ginger
    const hBrown = fibreRing(76, 0.0069, 0.00068, 0.0, new THREE.MeshStandardMaterial({ color: 0x8e6638, roughness: 0.78 }), 0.92, 0.09, 0.0016);
    hBrown.rotation.y = Math.PI / 2; hBrown.position.z = 0.0068;
    const hGrizzly = fibreRing(64, 0.0064, 0.00064, 0.0, new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.75 }), 1.08, -0.07, 0.0013);
    hGrizzly.rotation.y = Math.PI / 2; hGrizzly.position.z = 0.0079;
    const hGinger = fibreRing(44, 0.0059, 0.00060, 0.0, new THREE.MeshStandardMaterial({ color: 0xc2a06a, roughness: 0.78 }), 1.10, 0.05, 0.0011);
    hGinger.rotation.y = Math.PI / 2; hGinger.position.z = 0.0084;
    const hFront = fibreRing(46, 0.0057, 0.00058, 0.0, new THREE.MeshStandardMaterial({ color: 0x5c4228, roughness: 0.8 }), 1.18, 0.11, 0.0010);
    hFront.rotation.y = Math.PI / 2; hFront.position.z = 0.0090;
    g.add(hBrown, hGrizzly, hGinger, hFront);
  } else if (kind === 'nymph') {
    // High-polish slotted tungsten gold bead head + fluorescent fire-orange hot-spot thread collar!
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.00285, 20, 16), goldMat);
    bead.position.z = 0.0096; g.add(bead);
    const beadRim = new THREE.Mesh(new THREE.TorusGeometry(0.00255, 0.00028, 8, 20), new THREE.MeshPhysicalMaterial({ color: 0xffe2a2, metalness: 1, roughness: 0.05, clearcoat: 1 }));
    beadRim.position.z = 0.0092; g.add(beadRim);
    const beadHot = new THREE.Mesh(new THREE.SphereGeometry(0.00155, 12, 8), new THREE.MeshPhysicalMaterial({ color: 0xfff3c8, emissive: 0xffd060, emissiveIntensity: 0.18, metalness: 0.65, roughness: 0.08, transparent: true, opacity: 0.42 }));
    beadHot.position.set(0, 0.0010, 0.0111); g.add(beadHot);
    const slot = new THREE.Mesh(new THREE.CylinderGeometry(0.00085, 0.0011, 0.0014, 10), new THREE.MeshStandardMaterial({ color: 0x3a2a10, metalness: 0.8, roughness: 0.35 }));
    slot.rotation.x = Math.PI / 2; slot.position.set(0, 0.0006, 0.0074); g.add(slot);
    const hotSpot = new THREE.Mesh(new THREE.TorusGeometry(0.00165, 0.00052, 8, 16), new THREE.MeshStandardMaterial({ color: 0xff4814, emissive: 0xff3800, emissiveIntensity: 0.25, roughness: 0.4 }));
    hotSpot.position.z = 0.0070; g.add(hotSpot);

    const abdomen = taperBody(0.0094, 0.0008, 0.00175, new THREE.MeshStandardMaterial({ map: dubbingTexture('#5e4828', '#e6b44c'), roughness: 0.85 }));
    abdomen.position.z = -0.0036; g.add(abdomen);
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.00245, 12, 10), new THREE.MeshStandardMaterial({ map: dubbingTexture('#2e261b'), roughness: 0.95 }));
    thorax.scale.set(1, 0.95, 1.32); thorax.position.z = 0.0042; g.add(thorax);
    // Glossy UV-epoxy flashback wingcase
    const caseM = new THREE.MeshPhysicalMaterial({ color: 0x222018, roughness: 0.12, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.7 });
    const wc = new THREE.Mesh(new THREE.SphereGeometry(0.0023, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), caseM);
    wc.scale.set(1.12, 0.72, 1.52); wc.position.set(0, 0.00125, 0.0042); g.add(wc);
    const tailM = new THREE.MeshStandardMaterial({ color: 0x523e24, roughness: 0.85 });
    for (const sd of [-1, 0, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.00009, 0.00026, 0.0068, 4), tailM); f.rotation.x = Math.PI / 2; f.rotation.y = sd * 0.26; f.position.z = -0.0112; g.add(f); }
    // Splayed soft-hackle partridge throat & legs
    const legs = fibreRing(34, 0.0054, 0.0011, 0, new THREE.MeshStandardMaterial({ color: 0x7c6444, roughness: 0.82 }), 1.75, 0.18, 0.0015);
    legs.rotation.y = Math.PI / 2; legs.position.set(0, -0.0005, 0.0052); legs.scale.set(1.1, 0.72, 1); g.add(legs);
  } else {
    // Machined tungsten/brass gold cone-head + 3D amber micro-eyes + holographic body + palmered hackle
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.0030, 0.0048, 20), goldMat);
    cone.rotation.x = Math.PI / 2; cone.position.z = 0.0110; g.add(cone);
    const coneRim = new THREE.Mesh(new THREE.TorusGeometry(0.0028, 0.00035, 6, 18), goldMat);
    coneRim.position.z = 0.0086; g.add(coneRim);
    for (const sd of [-1, 1]) {
      const e = lureEye(0.0011, 0xf4a824);
      e.position.set(sd * 0.0022, 0.0004, 0.0094); e.rotation.z = -sd * Math.PI / 2;
      g.add(e);
    }
    const streamBodyMat = new THREE.MeshPhysicalMaterial({ map: dubbingTexture('#324624', '#ecd06a'), roughness: 0.45, metalness: 0.38, iridescence: 0.85, clearcoat: 0.4 });
    applyCustomMap(streamBodyMat, 'bumpMap', 'lure_holo_scale_slimshi.jpg', { repeat: [2, 1], srgb: false, onApply: (m) => { m.bumpScale = 0.0004; } });
    const body = taperBody(0.016, 0.0013, 0.0022, streamBodyMat);
    body.position.z = 0.0008; g.add(body);
    // Spiral palmered rooster hackle radiating along the streamer's body
    const palmer = fibreRing(62, 0.0055, 0.0015, 0, new THREE.MeshStandardMaterial({ color: 0x3e4e28, roughness: 0.82 }), 1.42, 0.22, 0.0135);
    palmer.rotation.y = Math.PI / 2; palmer.position.z = 0.0008; g.add(palmer);
    const shoulder = fibreRing(30, 0.0050, 0.0011, 0, new THREE.MeshStandardMaterial({ color: 0xb8905a, roughness: 0.80 }), 1.14, 0.08, 0.0015);
    shoulder.rotation.y = Math.PI / 2; shoulder.position.z = 0.0065; g.add(shoulder);
    // Marabou tail plume + gold Krystal-flash lateral strands
    const marM = new THREE.MeshStandardMaterial({ color: 0x46582e, transparent: true, opacity: 0.86, side: THREE.DoubleSide, roughness: 0.95 });
    const tail = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const strip = new THREE.PlaneGeometry(0.0032, 0.031, 1, 6);
      const p = strip.attributes.position;
      for (let k = 0; k < p.count; k++) { const y = p.getY(k); const t = (0.0155 - y) / 0.031; p.setX(k, p.getX(k) * (1 - t * 0.72)); }
      strip.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(strip, marM);
      m.rotation.z = (i / 10) * Math.PI; m.position.z = -0.022;
      tail.add(m);
    }
    for (const sd of [-1, -0.5, 0.5, 1]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.00013, 0.00013, 0.030, 4), goldMat);
      f.rotation.x = Math.PI / 2; f.position.set(sd * 0.0009, 0.0004 * Math.abs(sd), -0.0205);
      tail.add(f);
    }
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
  const spoonGeo = new THREE.SphereGeometry(0.01, 18, 12);
  spoonGeo.scale(0.55, 0.16, 1.4);
  const p = spoonGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = clamp((z + 0.014) / 0.028, 0, 1);
    const belly = Math.sin(Math.PI * u);
    p.setXYZ(
      i,
      x * (0.84 + 0.16 * belly),
      y * (1.0 + 0.32 * belly) - 0.0008 * (1 - Math.min(1, Math.abs(x) / 0.0045)),
      z
    );
  }
  spoonGeo.computeVertexNormals();
  const spoonMat = new THREE.MeshPhysicalMaterial({
    color: 0xeeb94c, metalness: 0.94, roughness: 0.14, clearcoat: 0.85, clearcoatRoughness: 0.04, iridescence: 0.55,
    normalMap: customNormalTex('lure_hammered_spoon_dimple_normal_map', { repeat: [1, 1] }),
    normalScale: new THREE.Vector2(0.28, 0.28)
  });
  applyCustomMap(spoonMat, 'map', 'lure_spinnerbait_hammered_blade_slimshi.jpg', {
    repeat: [1, 1], srgb: true,
    onApply: (m) => { m.color.setHex(0xfff6e2); }
  });
  applyCustomMap(spoonMat, 'bumpMap', 'lure_spinnerbait_hammered_blade_slimshi.jpg', {
    repeat: [1, 1], srgb: false,
    onApply: (m) => { m.bumpScale = 0.00075; }
  });
  const spoon = new THREE.Mesh(spoonGeo, spoonMat);
  spoon.rotation.x = 0.2;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 14), new THREE.MeshStandardMaterial({ color: 0x9aff7a, emissive: 0x6aff4a, emissiveIntensity: 0.9 }));
  dot.position.set(0, 0.0018, 0.004); dot.rotation.x = -Math.PI / 2;
  const redShoulder = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 14), new THREE.MeshStandardMaterial({ color: 0xd41c1c, emissive: 0xa80808, emissiveIntensity: 0.4 }));
  redShoulder.position.set(0, 0.0017, 0.0092); redShoulder.rotation.x = -Math.PI / 2;
  const headEye = lureEye(0.0018, 0xf0b22c);
  headEye.position.set(0.0032, 0.0012, 0.0106);
  headEye.rotation.z = -Math.PI / 2;
  const headEyeL = headEye.clone();
  headEyeL.position.x *= -1;
  headEyeL.rotation.z = Math.PI / 2;
  const ring = splitRing(0.0022); ring.position.z = 0.0145;
  const tailRing = splitRing(0.0018); tailRing.position.z = -0.0145;
  const tr = trebleHook(0.55); tr.position.z = -0.0165; tr.rotation.x = Math.PI;
  const wax = new THREE.MeshStandardMaterial({ color: 0xf0e8d0, roughness: 0.5 });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.0016, 0.007, 4, 8), wax);
    w.position.set(s * 0.003, -0.002, -0.027); w.rotation.set(0.3, 0, s * 0.5);
    g.add(w);
  }
  g.add(spoon, dot, redShoulder, headEye, headEyeL, ring, tailRing, tr);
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
