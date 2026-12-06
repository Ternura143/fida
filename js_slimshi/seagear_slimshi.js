/* Sea tackle and props that the shared tackle set does not have: a 19 cm pencil (stickbait)
   for walking the dog over a boil, the live-bait rig (an egg sinker sliding on the main line,
   a barrel swivel, a fluorocarbon leader and a circle hook), gulls that work a bait ball,
   and the chunks and slick of a sea chum. Real proportions, metres. */

import * as THREE from 'three';
import { clamp, rand } from './core_slimshi.js';
import { trebleHook, splitRing, lureEye, MAT } from './tackle_slimshi.js';
import { applyCustomMap } from './customtex_slimshi.js';

/* ---------- skins ---------- */
function canvasTex(w, h, paint, shared = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (shared) t.userData.shared = true;
  return t;
}

const seaSkinCache = new Map();
function seaHoloMat(key, paintBase) {
  if (seaSkinCache.has(key)) return seaSkinCache.get(key);
  const W = 512, H = 128;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const drawAll = (holoImg) => {
    paintBase(ctx, W, H, holoImg);
  };
  drawAll(null);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    roughness: 0.16,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.92,
    iridescenceIOR: 1.68,
    iridescenceThicknessRange: [220, 580]
  });
  applyCustomMap(mat, 'bumpMap', 'lure_holo_scale_slimshi.jpg', {
    repeat: [2, 2], srgb: false,
    onApply: (m, holoTex) => {
      m.bumpScale = 0.00068;
      drawAll(holoTex.image);
      tex.needsUpdate = true;
    }
  });
  applyCustomMap(mat, 'iridescenceMap', 'lure_holo_scale_slimshi.jpg', { repeat: [2, 2], srgb: false });
  seaSkinCache.set(key, mat);
  return mat;
}

/* lathe around z: profile [[z, r]...], u runs round the body, v along it (nose = v 1) */
function latheZ(prof, segs = 40, sx = 1, sy = 1) {
  const pts = prof.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z));
  const g = new THREE.LatheGeometry(pts, segs);
  // lathe is about y; turn it to run along z, with u = 0 on the back and 0.5 on the belly
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI);
  g.scale(sx, sy, 1);
  g.computeVertexNormals();
  return g;
}

/* ---------- the pencil ---------- */
export function pencilLure() {
  const g = new THREE.Group();
  const L = 0.19;
  const prof = [[-0.095, 0.0012], [-0.092, 0.004], [-0.08, 0.0072], [-0.055, 0.0105], [-0.02, 0.0135], [0.012, 0.0148], [0.035, 0.0145], [0.06, 0.0122], [0.078, 0.009], [0.088, 0.0062], [0.094, 0.0032], [0.096, 0.0006]];
  const bodyMat = seaHoloMat('pencil_sardine', (c, w, h, holoImg) => {
    const grd = c.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#0b264a'); grd.addColorStop(0.12, '#1e589e'); grd.addColorStop(0.22, '#c0d2e4');
    grd.addColorStop(0.34, '#edf2f7'); grd.addColorStop(0.5, '#fcfaf2'); grd.addColorStop(0.66, '#edf2f7');
    grd.addColorStop(0.78, '#c0d2e4'); grd.addColorStop(0.88, '#1e589e'); grd.addColorStop(1, '#0b264a');
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
    if (holoImg && (holoImg.width || holoImg.naturalWidth)) {
      c.save();
      c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.78;
      c.drawImage(holoImg, w * 0.10, 0, w * 0.30, h);
      c.drawImage(holoImg, w * 0.60, 0, w * 0.30, h);
      c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.25;
      c.drawImage(holoImg, w * 0.12, 0, w * 0.26, h);
      c.drawImage(holoImg, w * 0.62, 0, w * 0.26, h);
      c.restore();
    } else {
      for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 6) {
        const u = x / w; const flank = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75));
        if (flank > 0.12) continue;
        c.strokeStyle = `hsla(${(x * 3 + y * 5) % 360},70%,80%,${0.25 - flank})`;
        c.beginPath(); c.arc(x + (y % 10 ? 3 : 0), y, 3, Math.PI * 0.1, Math.PI * 0.9); c.stroke();
      }
    }
    // Pilchard lateral black spots + crimson gill flash
    c.fillStyle = 'rgba(16,28,44,0.72)';
    for (const u of [0.21, 0.79]) for (let k = 0; k < 6; k++) {
      c.beginPath(); c.arc(u * w, h * (0.24 + k * 0.11), 2.8, 0, Math.PI * 2); c.fill();
    }
    for (const u of [0.25, 0.75]) { c.fillStyle = 'rgba(255,235,165,.42)'; c.fillRect(u * w - 1.5, 0, 3, h); }
    c.fillStyle = 'rgba(215,32,42,.68)';
    for (const u of [0.25, 0.75]) c.fillRect(u * w - 18, h * 0.13, 36, 4.5);
  });
  const body = new THREE.Mesh(latheZ(prof, 48, 0.82, 1.08), bodyMat);
  g.add(body);
  // 3D amber predator fish eyes under clearcoat
  for (const sd of [-1, 1]) {
    const e = lureEye(0.0044, 0xf4a824);
    e.rotation.z = -sd * Math.PI / 2;
    e.position.set(sd * 0.0098, 0.0028, 0.074);
    g.add(e);
  }
  // Through-wire stainless eyelets + double-turn split rings + heavy micro-barb trebles
  const steel = MAT.chrome();
  const eyeLoop = (r, w = 0.0007) => new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 18), steel);
  const nose = eyeLoop(0.0026, 0.0008); nose.position.set(0, 0, 0.0985); nose.rotation.y = Math.PI / 2; g.add(nose);
  const sr = splitRing(0.0042); sr.position.set(0, 0, 0.104); sr.rotation.y = Math.PI / 2; g.add(sr);
  const belly = eyeLoop(0.0022); belly.position.set(0, -0.0145, 0.018); belly.rotation.y = Math.PI / 2; g.add(belly);
  const tailE = eyeLoop(0.0022); tailE.position.set(0, 0, -0.0975); tailE.rotation.y = Math.PI / 2; g.add(tailE);
  const t1 = new THREE.Group(); t1.position.set(0, -0.019, 0.018); const tr1 = trebleHook(1.9); tr1.position.y = -0.016; t1.add(splitRing(0.0038), tr1); g.add(t1);
  const t2 = new THREE.Group(); t2.position.set(0, -0.002, -0.103); const tr2 = trebleHook(1.9); tr2.position.y = -0.016; t2.add(splitRing(0.0038), tr2); g.add(t2);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let t = 0;
  return {
    group: g, kind: 'pencil', tieLocal: new THREE.Vector3(0, 0, 0.106), length: L,
    update(dt, wob, hang = 0) {
      t += dt;
      t1.rotation.x = hang * 1.45 + Math.sin(t * 7.3) * 0.3 * (0.3 + wob); t2.rotation.x = hang * 1.2 + (1 - hang) * 0.4 + Math.sin(t * 6.1 + 1) * 0.35 * (0.3 + wob);
      t1.rotation.z = Math.sin(t * 5.1) * 0.2 * wob; t2.rotation.z = Math.sin(t * 4.7 + 2) * 0.25 * wob;
    }
  };
}

/* ---------- a GT / tuna popper ---------- */
export function seaPopper() {
  const g = new THREE.Group();
  const prof = [[-0.082, 0.0016], [-0.078, 0.0055], [-0.06, 0.0105], [-0.03, 0.0152], [0.0, 0.0178], [0.03, 0.0186], [0.055, 0.0182], [0.07, 0.0176], [0.078, 0.0172]];
  const bodyMat = seaHoloMat('sea_popper_mackerel', (c, w, h, holoImg) => {
    const grd = c.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#0c3424'); grd.addColorStop(0.11, '#1a6646'); grd.addColorStop(0.22, '#c8dad0');
    grd.addColorStop(0.34, '#f2f4ec'); grd.addColorStop(0.5, '#fffdf5'); grd.addColorStop(0.66, '#f2f4ec');
    grd.addColorStop(0.78, '#c8dad0'); grd.addColorStop(0.89, '#1a6646'); grd.addColorStop(1, '#0c3424');
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
    if (holoImg && (holoImg.width || holoImg.naturalWidth)) {
      c.save();
      c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.75;
      c.drawImage(holoImg, w * 0.12, 0, w * 0.28, h);
      c.drawImage(holoImg, w * 0.60, 0, w * 0.28, h);
      c.restore();
    } else {
      for (let y = 0; y < h; y += 4) for (const u of [0.25, 0.75]) {
        c.fillStyle = `hsla(${(y * 7) % 360},80%,82%,.35)`; c.fillRect(u * w - 22, y, 44, 2);
      }
    }
    // Mackerel wavy bars over green back
    c.strokeStyle = 'rgba(8,24,16,.78)'; c.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const y0 = (i / 12) * h;
      c.beginPath();
      for (let x = 0; x <= w * 0.16; x += 4) c.lineTo(x, y0 + Math.sin(x * 0.12 + i) * 4);
      c.stroke();
      c.beginPath();
      for (let x = w; x >= w * 0.84; x -= 4) c.lineTo(x, y0 + Math.sin(x * 0.12 + i) * 4);
      c.stroke();
    }
    c.fillStyle = 'rgba(210,36,36,.68)'; for (const u of [0.25, 0.75]) c.fillRect(u * w - 20, h * 0.14, 40, 5);
  });
  const body = new THREE.Mesh(latheZ(prof, 48, 0.94, 1.04), bodyMat);
  g.add(body);
  // Slanted deep chugging cup painted bright crimson
  const face = new THREE.Group(); face.position.z = 0.078; face.rotation.x = -0.32;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0158, 0.0022, 10, 40), new THREE.MeshPhysicalMaterial({ color: 0xf4f2ea, roughness: 0.22, clearcoat: 1 }));
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.0172, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshPhysicalMaterial({ color: 0xc2221c, roughness: 0.26, clearcoat: 0.9, side: THREE.DoubleSide }));
  cup.scale.set(1, 0.55, 1); cup.rotation.x = -Math.PI / 2; cup.position.z = 0.0172 * Math.cos(Math.PI * 0.42) * 0.55;
  const plate = new THREE.Mesh(new THREE.RingGeometry(0.0155, 0.0192, 40), new THREE.MeshPhysicalMaterial({ color: 0xf2f2ea, roughness: 0.22, clearcoat: 1, side: THREE.DoubleSide }));
  plate.position.z = -0.0012;
  face.add(rim, cup, plate);
  g.add(face);
  for (const sd of [-1, 1]) {
    const e = lureEye(0.0056, 0xf6ae28);
    e.rotation.z = -sd * Math.PI / 2;
    e.position.set(sd * 0.0162, 0.004, 0.058);
    g.add(e);
  }
  const steel = MAT.chrome();
  const eyeLoop = (r, w = 0.0007) => new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 18), steel);
  const tie = eyeLoop(0.0028, 0.0009); tie.position.set(0, -0.006, 0.086); tie.rotation.y = Math.PI / 2; g.add(tie);
  const sr = splitRing(0.0054); sr.position.set(0, -0.006, 0.0925); sr.rotation.y = Math.PI / 2; g.add(sr);
  const t1 = new THREE.Group(); t1.position.set(0, -0.021, 0.02); const tr1 = trebleHook(2.3); tr1.position.y = -0.019; t1.add(splitRing(0.005), tr1); g.add(t1);
  const t2 = new THREE.Group(); t2.position.set(0, -0.001, -0.086); const tr2 = trebleHook(2.3); tr2.position.y = -0.019; t2.add(splitRing(0.005), tr2);
  // Bucktail + gold Krystal-flash tinsel on the tail treble
  const hair = new THREE.Group();
  const goldFlash = MAT.gold();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const len = 0.03 + (i % 5) * 0.0028;
    const isFlash = i % 4 === 0;
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(isFlash ? 0.00016 : 0.0003, isFlash ? 0.00024 : 0.0007, len, 4),
      isFlash ? goldFlash : new THREE.MeshStandardMaterial({ color: i % 7 === 0 ? 0xc8302a : 0xf2eee4, roughness: 0.95 })
    );
    m.geometry.translate(0, -len / 2, 0);
    m.position.set(Math.cos(a) * 0.002, -0.004, Math.sin(a) * 0.002); m.rotation.set(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25);
    hair.add(m);
  }
  tr2.add(hair);
  g.add(t2);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let t = 0;
  return {
    group: g, kind: 'seapopper', tieLocal: new THREE.Vector3(0, -0.006, 0.096), length: 0.16,
    update(dt, wob, hang = 0) {
      t += dt;
      t1.rotation.x = hang * 1.45 + Math.sin(t * 6.3) * 0.3 * (0.3 + wob); t2.rotation.x = hang * 1.2 + (1 - hang) * 0.5 + Math.sin(t * 5.1 + 1) * 0.3 * (0.3 + wob);
      hair.rotation.y = Math.sin(t * 9) * 0.3 * (0.2 + wob);
    }
  };
}

/* ---------- the live-bait rig ---------- */
/* a circle hook: the point turns back in toward the shank, so it slides out of the throat and
   catches in the corner of the jaw */
export function circleHook(size = 1) {
  const g = new THREE.Group();
  const pts = [];
  // the shank, then a near-circular bend whose point comes back round toward the shank
  const rr = 0.0085;
  for (let i = 0; i <= 30; i++) {
    const u = i / 30;
    if (u < 0.2) pts.push(new THREE.Vector3(0, 0.022 - (u / 0.2) * 0.018, 0));
    else {
      const th = Math.PI + ((u - 0.2) / 0.8) * Math.PI * 1.42;
      pts.push(new THREE.Vector3(0.0009 * (u - 0.2), 0.004 + rr * Math.sin(th), rr + rr * Math.cos(th)));
    }
  }
  pts.forEach((p) => p.multiplyScalar(size));
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 40, 0.00085 * size, 7);
  const m = new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.85, roughness: 0.35 }));
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.0021 * size, 0.0006 * size, 6, 14), m.material);
  eye.position.y = 0.0242 * size; eye.rotation.y = Math.PI / 2;
  g.add(m, eye);
  return g;
}

export function liveRig() {
  const lead = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.55, metalness: 0.35 });
  // a 120 g egg sinker: 52 mm long, bored through
  const sinker = new THREE.Group();
  const egg = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 24, 16), lead); egg.scale.set(1, 1.8, 1);
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.054, 10), new THREE.MeshBasicMaterial({ color: 0x15171a }));
  sinker.add(egg, bore);
  // a bead to protect the knot and a barrel swivel
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 12, 10), new THREE.MeshPhysicalMaterial({ color: 0xe8402a, roughness: 0.2, clearcoat: 1 }));
  const swivel = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, metalness: 0.9, roughness: 0.3 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, 0.011, 12), brass);
  const e1 = new THREE.Mesh(new THREE.TorusGeometry(0.0022, 0.0007, 6, 12), brass); e1.position.y = 0.0075;
  const e2 = e1.clone(); e2.position.y = -0.0075;
  swivel.add(barrel, e1, e2);
  const hook = circleHook(1.3);
  for (const o of [sinker, bead, swivel, hook]) o.traverse((x) => { if (x.isMesh) x.castShadow = true; });
  return { sinker, bead, swivel, hook };
}

/* ---------- gulls ---------- */
const GULL_WING = (() => {
  let tex = null;
  return () => tex || (tex = canvasTex(256, 64, (c, w, h) => {
    const grd = c.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#b9c0c6'); grd.addColorStop(0.72, '#a6aeb6'); grd.addColorStop(0.82, '#2a2c30'); grd.addColorStop(1, '#141518');
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
    // the trailing edge is white; small white mirrors on the black tips
    c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(0, h - 7, w * 0.8, 7);
    c.fillStyle = '#f4f4f2'; for (const x of [0.87, 0.94]) { c.beginPath(); c.arc(x * w, h * 0.45, 4, 0, Math.PI * 2); c.fill(); }
  }, true));
})();

export function gull() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12), white); body.scale.set(0.62, 0.6, 2.1); g.add(body);
  const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.32), new THREE.MeshStandardMaterial({ color: 0xa9b1b8, roughness: 0.85 }));
  mantle.scale.set(0.64, 0.62, 1.7); mantle.position.set(0, 0.002, -0.01); g.add(mantle);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), white); head.position.set(0, 0.03, 0.2); g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 8), new THREE.MeshStandardMaterial({ color: 0xe8c02a, roughness: 0.5 })); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.022, 0.27); g.add(beak);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 6), white); tail.rotation.x = -Math.PI / 2; tail.scale.set(1, 1, 0.25); tail.position.set(0, 0, -0.24); g.add(tail);
  const wingMat = new THREE.MeshStandardMaterial({ map: GULL_WING(), roughness: 0.85, side: THREE.DoubleSide });
  /* a wing panel as a tapered, swept quad strip: x along the span (0..span), z the chord with the
     leading edge forward (+z); u runs along the whole wing (0..1), v across the chord */
  const panel = (span, c0, c1, sweep, u0, u1, segs = 4) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const k = i / segs, x = span * k, c = c0 + (c1 - c0) * k, lead = 0.02 - sweep * k * k;
      pos.push(x, 0, lead, x, 0, lead - c);
      uv.push(u0 + (u1 - u0) * k, 1, u0 + (u1 - u0) * k, 0);
      if (i < segs) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return new THREE.Mesh(geo, wingMat);
  };
  const wings = [];
  for (const sd of [-1, 1]) {
    // two panels: the arm (broad) and the hand (narrowing to a swept, pointed tip)
    const root = new THREE.Group(); root.position.set(sd * 0.035, 0.03, 0.06); g.add(root);
    const inner = panel(0.33, 0.2, 0.17, 0.02, 0, 0.47);
    const wrist = new THREE.Group(); wrist.position.x = 0.33;
    const outer = panel(0.4, 0.17, 0.035, 0.12, 0.47, 1, 6);
    outer.position.z = -0.0;
    wrist.add(outer);
    const arm = new THREE.Group(); arm.add(inner, wrist);
    if (sd < 0) arm.scale.x = -1;
    root.add(arm);
    wings.push({ arm, wrist, sd });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return {
    group: g,
    /* flap: phase in radians; glide 0..1 holds the wings out; fold 0..1 tucks them for a dive */
    pose(phase, glide = 0, fold = 0) {
      const flap = Math.sin(phase) * 0.75 * (1 - glide) * (1 - fold);
      for (const w of wings) {
        w.arm.rotation.z = w.sd * (flap + 0.08 * glide + fold * 1.2);
        w.wrist.rotation.z = (-Math.max(0, Math.sin(phase - 0.6)) * 0.5 * (1 - glide) - fold * 1.6) * (w.sd > 0 ? 1 : 1);
        w.arm.rotation.y = -w.sd * fold * 0.6;
      }
    }
  };
}

/* ---------- sea chum: cut bait and its slick ---------- */
export function chumChunk() {
  // a chunk of cut sardine: a skin side (silver-blue) and the meat (dark red)
  const geo = new THREE.BoxGeometry(0.028, 0.012, 0.022, 1, 1, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * rand(0.75, 1.2), p.getY(i) * rand(0.7, 1.3), p.getZ(i) * rand(0.75, 1.2));
  geo.computeVertexNormals();
  const meat = new THREE.MeshStandardMaterial({ color: 0x7a2a26, roughness: 0.55 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x9fb4c8, roughness: 0.25, metalness: 0.5 });
  const m = new THREE.Mesh(geo, [skin, skin, meat, meat, meat, meat]);
  return m;
}

let slickTex = null;
/* an oil slick off cut bait: no shape of its own, a ragged smear stretched down-current, mostly
   a flattening of the ripples (lighter, glassier water) with only a faint rainbow at its edges */
export function slickMaterial() {
  if (!slickTex) slickTex = canvasTex(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h);
    // value noise, a few octaves, wrapped
    const N = 32, g = Array.from({ length: N * N }, () => Math.random());
    const at = (x, y) => g[((y % N + N) % N) * N + ((x % N + N) % N)];
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; };
    const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.27 + vn(x * 4.3, y * 4.3) * 0.15 + vn(x * 8.7, y * 8.7) * 0.08;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      const n = fbm(x / 24, y / 24);
      // a soft blot whose edge is eaten by the noise
      const a = clamp((1 - r * (0.8 + n * 0.7)) * 2.2 - 0.25) * (0.55 + 0.45 * fbm(x / 9 + 5, y / 9));
      const edge = clamp(1 - Math.abs(a - 0.35) * 4);
      const hue = (n * 2.6 + r) % 1;
      const i = (y * w + x) * 4;
      img.data[i] = 205 + 30 * edge * Math.sin(hue * 6.28);
      img.data[i + 1] = 215 + 25 * edge * Math.sin(hue * 6.28 + 2.1);
      img.data[i + 2] = 222 + 25 * edge * Math.sin(hue * 6.28 + 4.2);
      img.data[i + 3] = a * 255;
    }
    c.putImageData(img, 0, 0);
  }, true);
  return new THREE.MeshBasicMaterial({ map: slickTex, transparent: true, opacity: 0.12, depthWrite: false, fog: true });
}

/* ---------- white water: the foam a boil leaves on the surface ---------- */
let foamTex = null;
export function foamMaterial() {
  if (!foamTex) foamTex = canvasTex(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h);
    const N = 24, g = Array.from({ length: N * N }, () => Math.random());
    const at = (x, y) => g[((y % N + N) % N) * N + ((x % N + N) % N)];
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      const n = vn(x / 14, y / 14) * 0.6 + vn(x / 5, y / 5) * 0.4;
      // lacy: bright cells with dark holes, thinning out to the rim
      const a = clamp((n - 0.3 - r * 0.4) * 4.5) * clamp((1 - r) * 3);
      const i = (y * w + x) * 4;
      img.data[i] = 244; img.data[i + 1] = 248; img.data[i + 2] = 250; img.data[i + 3] = a * 255;
    }
    c.putImageData(img, 0, 0);
  }, true);
  return new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 1, depthWrite: false, fog: true });
}
