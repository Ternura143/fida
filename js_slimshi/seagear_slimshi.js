/* Sea tackle and props that the shared tackle set does not have: a 19 cm pencil (stickbait)
   for walking the dog over a boil, the live-bait rig (an egg sinker sliding on the main line,
   a barrel swivel, a fluorocarbon leader and a circle hook), gulls that work a bait ball,
   and the chunks and slick of a sea chum. Real proportions, metres. */

import * as THREE from 'three';
import { clamp, lerp, rand } from './core_slimshi.js';
import { trebleHook, splitRing, barrelSwivel, lureEye, MAT } from './tackle_slimshi.js';
import { applyCustomMap, applyOptionalCustomStem, customNormalTex } from './customtex_slimshi.js';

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
  mat.normalMap = customNormalTex('lure_holofoil_microfacet_normal_map', { repeat: [2, 2] });
  mat.normalScale = new THREE.Vector2(0.34, 0.34);
  applyCustomMap(mat, 'bumpMap', 'lure_holofoil_scale_flash_uv_slimshi.jpg', {
    repeat: [2, 2], srgb: false,
    onApply: (m, holoTex) => {
      m.bumpScale = 0.00068;
      drawAll(holoTex.image);
      tex.needsUpdate = true;
    }
  });
  applyCustomMap(mat, 'iridescenceMap', 'lure_holofoil_scale_flash_uv_slimshi.jpg', { repeat: [2, 2], srgb: false });
  seaSkinCache.set(key, mat);
  return mat;
}
let seaGillPlateMatCache = null;
function seaGillPlateMat() {
  if (seaGillPlateMatCache) return seaGillPlateMatCache;
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffedd6,
    roughness: 0.18,
    metalness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.05
  });
  applyCustomMap(m, 'map', 'lure_scale_gill_plate_emboss_slimshi.jpg', {
    repeat: [1, 1], srgb: true,
    onApply: (mat) => { mat.color.setHex(0xffefd8); }
  });
  applyCustomMap(m, 'bumpMap', 'lure_scale_gill_plate_emboss_slimshi.jpg', {
    repeat: [1, 1], srgb: false,
    onApply: (mat) => { mat.bumpScale = 0.00105; }
  });
  seaGillPlateMatCache = m;
  return m;
}
function seaGillPlate(rx = 0.0070, ry = 0.0096) {
  const plate = new THREE.Mesh(
    new THREE.SphereGeometry(1, 22, 14, 0, Math.PI * 0.82, 0.20, Math.PI * 0.62),
    seaGillPlateMat()
  );
  plate.scale.set(rx, ry, rx * 0.42);
  return plate;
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
    const gp = seaGillPlate(0.0072, 0.0092);
    gp.rotation.set(0, sd > 0 ? Math.PI / 2 : -Math.PI / 2, sd * 0.10);
    gp.position.set(sd * 0.0086, 0.0008, 0.060);
    g.add(gp);
  }
  // Through-wire stainless eyelets + double-turn split rings + heavy micro-barb trebles
  const steel = MAT.chrome();
  const eyeLoop = (r, w = 0.0007) => new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 18), steel);
  const nose = eyeLoop(0.0026, 0.0008); nose.position.set(0, 0, 0.0985); nose.rotation.y = Math.PI / 2; g.add(nose);
  const sr = splitRing(0.0042); sr.position.set(0, 0, 0.104); sr.rotation.y = Math.PI / 2; g.add(sr);
  const swivel = barrelSwivel(0.0080); swivel.position.set(0, 0, 0.1125); swivel.rotation.z = Math.PI / 2; g.add(swivel);
  const belly = eyeLoop(0.0022); belly.position.set(0, -0.0145, 0.018); belly.rotation.y = Math.PI / 2; g.add(belly);
  const tailE = eyeLoop(0.0022); tailE.position.set(0, 0, -0.0975); tailE.rotation.y = Math.PI / 2; g.add(tailE);
  const t1 = new THREE.Group(); t1.position.set(0, -0.019, 0.018); const tr1 = trebleHook(1.9); tr1.position.y = -0.016; t1.add(splitRing(0.0038), tr1); g.add(t1);
  const t2 = new THREE.Group(); t2.position.set(0, -0.002, -0.103); const tr2 = trebleHook(1.9); tr2.position.y = -0.016; t2.add(splitRing(0.0038), tr2); g.add(t2);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let t = 0;
  return {
    group: g, kind: 'pencil', tieLocal: new THREE.Vector3(0, 0, 0.120), length: L,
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
  {
    const p = body.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const u = clamp((z + 0.082) / 0.160, 0, 1);
      const full = Math.sin(Math.PI * u);
      p.setXYZ(
        i,
        x * (0.78 + 0.18 * full),
        y * (0.96 + 0.22 * full) - 0.0014 * (1 - Math.min(1, Math.abs(x) / 0.016)),
        z
      );
    }
    body.geometry.computeVertexNormals();
  }
  g.add(body);
  // Slanted deep chugging cup painted bright crimson
  const face = new THREE.Group(); face.position.z = 0.078; face.rotation.x = -0.32;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0158, 0.0022, 10, 40), new THREE.MeshPhysicalMaterial({ color: 0xf4f2ea, roughness: 0.22, clearcoat: 1 }));
  const cupMat = new THREE.MeshPhysicalMaterial({ color: 0xc2221c, roughness: 0.18, clearcoat: 0.95, clearcoatRoughness: 0.03, side: THREE.DoubleSide });
  applyCustomMap(cupMat, 'map', 'lure_popper_cup_crimson_gill_slimshi.jpg', {
    repeat: [1, 1], srgb: true,
    onApply: (mat) => { mat.color.setHex(0xffddd0); }
  });
  applyCustomMap(cupMat, 'bumpMap', 'lure_popper_cup_crimson_gill_slimshi.jpg', {
    repeat: [1, 1], srgb: false,
    onApply: (mat) => { mat.bumpScale = 0.0013; }
  });
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.0172, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), cupMat);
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
    const gp = seaGillPlate(0.0092, 0.0120);
    gp.rotation.set(0, sd > 0 ? Math.PI / 2 : -Math.PI / 2, sd * 0.12);
    gp.position.set(sd * 0.0146, 0.0002, 0.045);
    g.add(gp);
  }
  const steel = MAT.chrome();
  const eyeLoop = (r, w = 0.0007) => new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 18), steel);
  const tie = eyeLoop(0.0028, 0.0009); tie.position.set(0, -0.006, 0.086); tie.rotation.y = Math.PI / 2; g.add(tie);
  const sr = splitRing(0.0054); sr.position.set(0, -0.006, 0.0925); sr.rotation.y = Math.PI / 2; g.add(sr);
  const swivel = barrelSwivel(0.0084); swivel.position.set(0, -0.006, 0.101); swivel.rotation.z = Math.PI / 2; g.add(swivel);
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
    group: g, kind: 'seapopper', tieLocal: new THREE.Vector3(0, -0.006, 0.108), length: 0.16,
    update(dt, wob, hang = 0) {
      t += dt;
      t1.rotation.x = hang * 1.45 + Math.sin(t * 6.3) * 0.3 * (0.3 + wob); t2.rotation.x = hang * 1.2 + (1 - hang) * 0.5 + Math.sin(t * 5.1 + 1) * 0.3 * (0.3 + wob);
      hair.rotation.y = Math.sin(t * 9) * 0.3 * (0.2 + wob);
    }
  };
}

/* ---------- the live-bait rig ---------- */
const seaRigGeoCache = new Map();
function seaCachedGeo(key, build) {
  if (seaRigGeoCache.has(key)) return seaRigGeoCache.get(key);
  const g = build();
  g.userData.shared = true;
  seaRigGeoCache.set(key, g);
  return g;
}

/* Offshore forged tournament circle hook (管付锻造内弯鹰嘴圆钩):
   - High-gloss platinum black-nickel / marine stainless finish (clearly visible in deep blue water)
   - Flattened forged bend (扁平锻打钩弯防拉直) + in-turned eagle-claw needle point (内弯鹰嘴针尖) + crisp micro-barb (微倒刺)
   - Canted ringed hook eye + glossy crimson epoxy snell whipping (朱红绑钩线结)
   - Luminous chartreuse-green soft knot-protector bead (荧光绿夜光护结软珠)
   - Waxed Dacron live-bait bridle loop (穿背活饵蜡线扣环) */
export function circleHook(size = 1) {
  const g = new THREE.Group();
  const unit = new THREE.Group();

  const nickelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0deb0,
    metalness: 0.97,
    roughness: 0.12,
    clearcoat: 0.68,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5
  });
  applyOptionalCustomStem(nickelMat, 'map', 'hook_forged_gold_platinum_wire_uv', {
    repeat: [1, 1], srgb: true, clampS: true,
    onApply: (m) => { m.color.setHex(0xffffff); }
  });
  applyOptionalCustomStem(nickelMat, 'bumpMap', 'hook_forged_gold_platinum_wire_uv', {
    repeat: [1, 1], srgb: false, clampS: true,
    onApply: (m) => { m.bumpScale = 0.00038; }
  });
  const crimsonSnellMat = new THREE.MeshPhysicalMaterial({
    color: 0xd81e18,
    metalness: 0.10,
    roughness: 0.13,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    normalMap: customNormalTex('tackle_snell_knot_whip_normal_map', { repeat: [1, 1], clampT: true }),
    normalScale: new THREE.Vector2(0.55, 0.55)
  });
  applyOptionalCustomStem(crimsonSnellMat, 'map', 'tackle_snell_knot_crimson_gold_whip_uv', {
    repeat: [1, 1], srgb: true, clampT: true,
    onApply: (m) => { m.color.setHex(0xffffff); }
  });
  const lumeBeadMat = new THREE.MeshPhysicalMaterial({
    color: 0x9cff8c,
    emissive: 0x2ce850,
    emissiveIntensity: 0.48,
    roughness: 0.15,
    clearcoat: 0.98,
    clearcoatRoughness: 0.04,
    transmission: 0.26,
    thickness: 0.004
  });
  applyOptionalCustomStem(lumeBeadMat, 'map', 'tackle_spacebean_translucent_silicone_uv', {
    repeat: [1, 1], srgb: true, clampT: true,
    onApply: (m) => { m.color.setHex(0xb8ffaa); }
  });
  const bridleWaxMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8d9be,
    roughness: 0.64,
    sheen: 0.38,
    sheenColor: new THREE.Color(0xfff6e4)
  });

  // 1. Forged wide-gape circle hook body with flattened bend & in-turned eagle-claw needle tip
  const hookGeo = seaCachedGeo('circle_hook_body', () => {
    const pts = [
      new THREE.Vector3(0, 0.0226, -0.0002),
      new THREE.Vector3(0, 0.0135, 0.0),
      new THREE.Vector3(0, 0.0038, 0.0004),
      new THREE.Vector3(0.0002, -0.0032, 0.0036),
      new THREE.Vector3(0.00045, -0.0056, 0.0092),
      new THREE.Vector3(0.00065, -0.0022, 0.0154),
      new THREE.Vector3(0.00075, 0.0048, 0.0176),
      new THREE.Vector3(0.00070, 0.0106, 0.0154),
      // Eagle-claw point sweeping >95° back inward toward the upper shank
      new THREE.Vector3(0.00058, 0.0128, 0.0120),
      new THREE.Vector3(0.00048, 0.0124, 0.0096)
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = 52, rad = 8;
    const tb = new THREE.TubeGeometry(curve, segs, 0.00096, rad, false);
    const pp = tb.attributes.position;
    const rings = segs + 1;
    const c = new THREE.Vector3();
    for (let i = 0; i < rings; i++) {
      const u = i / (rings - 1);
      curve.getPointAt(Math.min(1, u), c);
      // Forged flat-sided bend (u = 0.24..0.78) resists opening; needle taper over eagle-claw tip (u > 0.80)
      const forge = Math.sin(clamp((u - 0.22) / 0.56, 0, 1) * Math.PI);
      const needle = u > 0.80 ? Math.max(0.06, 1 - Math.pow((u - 0.80) / 0.20, 0.92) * 0.94) : 1;
      const sx = (1 - 0.34 * forge) * needle;
      const syz = (1 + 0.26 * forge) * needle;
      for (let j = 0; j <= rad; j++) {
        const idx = i * (rad + 1) + j;
        if (idx >= pp.count) continue;
        pp.setXYZ(
          idx,
          c.x + (pp.getX(idx) - c.x) * sx,
          c.y + (pp.getY(idx) - c.y) * syz,
          c.z + (pp.getZ(idx) - c.z) * syz
        );
      }
    }
    tb.computeVertexNormals();
    return tb;
  });
  unit.add(new THREE.Mesh(hookGeo, nickelMat));

  // 2. Crisp backward micro-barb (微倒刺) on the inner throat behind the eagle-claw needle point
  const barbGeo = seaCachedGeo('circle_hook_barb', () => {
    const bg = new THREE.ConeGeometry(0.00048, 0.0026, 6);
    bg.translate(0, 0.0011, 0);
    return bg;
  });
  const barb = new THREE.Mesh(barbGeo, nickelMat);
  barb.position.set(0.00060, 0.0119, 0.0118);
  // Point backward/outward opposite the inward-sweeping eagle-claw tip
  barb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.04, -0.36, 0.93).normalize());
  unit.add(barb);

  // 3. Heavy canted ringed hook eye (管付钩眼)
  const eyeGeo = seaCachedGeo('circle_hook_eye', () => new THREE.TorusGeometry(0.0023, 0.00068, 8, 20));
  const eye = new THREE.Mesh(eyeGeo, nickelMat);
  eye.position.set(0, 0.0245, -0.0005);
  eye.rotation.set(0, Math.PI / 2, -0.20);
  unit.add(eye);

  // 4. Crimson Snell Whipping (管付朱红绑钩线结: 9 ribbed epoxy-coated coils along upper shank)
  const snellGeo = seaCachedGeo('circle_snell_whip', () => {
    const prof = [];
    const N = 36, y0 = 0.0132, y1 = 0.0218;
    prof.push(new THREE.Vector2(0.00095, y0));
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const rib = Math.abs(Math.sin(t * Math.PI * 9)) * 0.00022;
      const env = Math.sin(Math.min(1, t * 6) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 6) * Math.PI * 0.5);
      prof.push(new THREE.Vector2(0.00102 + (0.00046 + rib) * env, y0 + (y1 - y0) * t));
    }
    prof.push(new THREE.Vector2(0.00095, y1));
    return new THREE.LatheGeometry(prof, 18);
  });
  const snell = new THREE.Mesh(snellGeo, crimsonSnellMat);
  snell.position.z = -0.0001;
  // Fluorocarbon snell leader pass-through exiting through the ringed eye
  const fcStubGeo = seaCachedGeo('circle_fc_stub', () => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0216, 0.0007),
      new THREE.Vector3(0, 0.0245, 0.0002),
      new THREE.Vector3(0, 0.0315, 0.0)
    ]);
    return new THREE.TubeGeometry(c, 10, 0.00042, 6, false);
  });
  const fcStubMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef6fa,
    transparent: true,
    opacity: 0.78,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    ior: 1.42,
    normalMap: customNormalTex('line_fluorocarbon_waterbead_meniscus_normal_map', { repeat: [3, 1] }),
    normalScale: new THREE.Vector2(0.42, 0.42)
  });
  applyOptionalCustomStem(fcStubMat, 'roughnessMap', 'line_fluorocarbon_wet_waterbead_roughness', {
    repeat: [3, 1], srgb: false
  });
  const fcStub = new THREE.Mesh(fcStubGeo, fcStubMat);
  unit.add(snell, fcStub);

  // 5. Luminous chartreuse-green soft knot-protector bead (荧光绿夜光护结软珠)
  const lumeGeo = seaCachedGeo('circle_lume_bead', () => {
    const sg = new THREE.SphereGeometry(0.0025, 16, 12);
    sg.scale(1, 1.28, 1);
    return sg;
  });
  const lumeBead = new THREE.Mesh(lumeGeo, lumeBeadMat);
  lumeBead.position.set(0, 0.0286, -0.0001);
  const lumeBoreGeo = seaCachedGeo('circle_lume_bore', () => new THREE.CylinderGeometry(0.00058, 0.00058, 0.0066, 8));
  const lumeBore = new THREE.Mesh(lumeBoreGeo, new THREE.MeshBasicMaterial({ color: 0x102414 }));
  lumeBore.position.copy(lumeBead.position);
  unit.add(lumeBead, lumeBore);

  // 6. Waxed Dacron live-bait bridle loop & cat's-paw hitch (穿背活饵蜡线扣环)
  const bridleLoopGeo = seaCachedGeo('circle_bridle_loop', () => {
    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0230, 0.0012),
      new THREE.Vector3(-0.0011, 0.0208, 0.0034),
      new THREE.Vector3(-0.0025, 0.0168, 0.0072),
      new THREE.Vector3(0, 0.0136, 0.0098),
      new THREE.Vector3(0.0025, 0.0168, 0.0072),
      new THREE.Vector3(0.0011, 0.0208, 0.0034),
      new THREE.Vector3(0, 0.0230, 0.0012)
    ], true);
    return new THREE.TubeGeometry(loopCurve, 32, 0.00038, 6, true);
  });
  const bridleKnotGeo = seaCachedGeo('circle_bridle_knot', () => {
    const kg = new THREE.CylinderGeometry(0.00095, 0.00105, 0.0032, 10);
    kg.rotateX(0.68);
    return kg;
  });
  const bridleLoop = new THREE.Mesh(bridleLoopGeo, bridleWaxMat);
  const bridleKnot = new THREE.Mesh(bridleKnotGeo, bridleWaxMat);
  bridleKnot.position.set(0, 0.0218, 0.0022);
  unit.add(bridleLoop, bridleKnot);

  unit.scale.setScalar(size);
  g.add(unit);
  return g;
}

export function liveRig() {
  // 1. 120 g streamlined through-bored olive sinker (通心流线橄榄铅 + 黄铜护线内管)
  const sinker = new THREE.Group();
  const leadMat = new THREE.MeshPhysicalMaterial({
    color: 0x929aa4,
    metalness: 0.84,
    roughness: 0.28,
    clearcoat: 0.24,
    clearcoatRoughness: 0.30,
    normalMap: customNormalTex('tackle_terminal_rig_swivel_leadsheet_normal_map', { repeat: [1, 1], clampT: true }),
    normalScale: new THREE.Vector2(0.38, 0.38)
  });
  applyOptionalCustomStem(leadMat, 'map', 'tackle_sinker_rolled_copper_leadsheet_uv', {
    repeat: [1, 1], srgb: true, clampT: true,
    onApply: (m) => { m.color.setHex(0xd6dde4); }
  });
  applyOptionalCustomStem(leadMat, 'roughnessMap', 'sinker_lead_oxidized_dimpled', { repeat: [1.2, 1.2], srgb: false });
  const brassInsertMat = new THREE.MeshStandardMaterial({
    color: 0xd8b24c,
    metalness: 0.94,
    roughness: 0.20
  });
  const oliveGeo = seaCachedGeo('olive_sinker_body', () => {
    const prof = [];
    const N = 28, hHalf = 0.026;
    for (let i = 0; i <= N; i++) {
      const u = i / N, y = -hHalf + u * hHalf * 2;
      const t = Math.abs(y) / hHalf;
      // Hydrodynamic olive contour with flat chamfered nose/tail lands + subtle central waist band
      const r = t > 0.94
        ? 0.0024 + (1 - t) / 0.06 * 0.0016
        : 0.0036 + Math.pow(Math.cos(t * Math.PI * 0.5), 0.78) * 0.0108 + (Math.abs(t) < 0.05 ? 0.00025 : 0);
      prof.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(prof, 28);
  });
  const grommetGeo = seaCachedGeo('olive_grommet', () => new THREE.TorusGeometry(0.0023, 0.00062, 8, 18));
  const boreGeo = seaCachedGeo('olive_bore', () => new THREE.CylinderGeometry(0.00185, 0.00185, 0.0535, 12));
  const egg = new THREE.Mesh(oliveGeo, leadMat);
  {
    const p = egg.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const t = Math.abs(y) / 0.026;
      const forge = 1 - 0.08 * Math.exp(-Math.pow(z / 0.0078, 2));
      p.setXYZ(i, x * forge, y, z * (t < 0.55 ? 0.88 : 0.95));
    }
    egg.geometry.computeVertexNormals();
  }
  const bore = new THREE.Mesh(boreGeo, new THREE.MeshBasicMaterial({ color: 0x121518 }));
  const boreSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.00212, 0.00212, 0.0515, 12, 1, true), brassInsertMat);
  const gTop = new THREE.Mesh(grommetGeo, brassInsertMat); gTop.rotation.x = Math.PI / 2; gTop.position.y = 0.0261;
  const gBot = new THREE.Mesh(grommetGeo, brassInsertMat); gBot.rotation.x = Math.PI / 2; gBot.position.y = -0.0261;
  sinker.add(egg, boreSleeve, bore, gTop, gBot);

  // 2. Shock-absorbing luminous cushion bead (防撞夜光护结豆)
  const bead = new THREE.Group();
  const cushionGeo = seaCachedGeo('rig_lume_bead', () => {
    const sg = new THREE.SphereGeometry(0.0038, 18, 14);
    sg.scale(1, 1.22, 1);
    return sg;
  });
  const cushionMat = new THREE.MeshPhysicalMaterial({
    color: 0x92ffa2,
    emissive: 0x2ae052,
    emissiveIntensity: 0.42,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transmission: 0.26,
    thickness: 0.005
  });
  applyOptionalCustomStem(cushionMat, 'map', 'tackle_spacebean_translucent_silicone_uv', {
    repeat: [1, 1], srgb: true, clampT: true,
    onApply: (m) => { m.color.setHex(0xb8ffbe); }
  });
  const beadCore = new THREE.Mesh(cushionGeo, cushionMat);
  const beadBore = new THREE.Mesh(
    seaCachedGeo('rig_bead_bore', () => new THREE.CylinderGeometry(0.0009, 0.0009, 0.0094, 10)),
    new THREE.MeshBasicMaterial({ color: 0x102214 })
  );
  const beadCollarA = new THREE.Mesh(new THREE.TorusGeometry(0.0026, 0.00028, 6, 14), brassInsertMat);
  beadCollarA.rotation.x = Math.PI / 2; beadCollarA.position.y = 0.0033;
  const beadCollarB = beadCollarA.clone(); beadCollarB.position.y = -0.0033;
  bead.add(beadCore, beadBore, beadCollarA, beadCollarB);

  // 3. Heavy-duty offshore stainless & naval-brass rolling barrel swivel (高强不锈钢美式滚珠转环)
  const swivel = new THREE.Group();
  const swivelBarrelMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8c0b2,
    metalness: 0.96,
    roughness: 0.15,
    clearcoat: 0.54,
    clearcoatRoughness: 0.08,
    normalMap: customNormalTex('tackle_terminal_rig_swivel_leadsheet_normal_map', { repeat: [1, 1], clampT: true }),
    normalScale: new THREE.Vector2(0.48, 0.48)
  });
  applyOptionalCustomStem(swivelBarrelMat, 'map', 'tackle_barrel_swivel_brass_stainless_uv', {
    repeat: [1, 1], srgb: true, clampT: true,
    onApply: (m) => { m.color.setHex(0xffffff); }
  });
  const swivelRingMat = MAT.chrome();
  const barrelGeo = seaCachedGeo('barrel_swivel_body', () => {
    const prof = [
      new THREE.Vector2(0.0009, -0.0062),
      new THREE.Vector2(0.0022, -0.0055),
      new THREE.Vector2(0.00265, -0.0042),
      new THREE.Vector2(0.00265, -0.0012),
      new THREE.Vector2(0.00215, -0.0006),
      new THREE.Vector2(0.00215, 0.0006),
      new THREE.Vector2(0.00265, 0.0012),
      new THREE.Vector2(0.00265, 0.0042),
      new THREE.Vector2(0.0022, 0.0055),
      new THREE.Vector2(0.0009, 0.0062)
    ];
    return new THREE.LatheGeometry(prof, 18);
  });
  const stemGeo = seaCachedGeo('barrel_swivel_stem', () => new THREE.CylinderGeometry(0.00072, 0.00072, 0.0155, 8));
  const sEyeGeo = seaCachedGeo('barrel_swivel_eye', () => {
    const tg = new THREE.TorusGeometry(0.0023, 0.00068, 8, 18);
    tg.scale(0.88, 1.12, 1);
    return tg;
  });
  const barrel = new THREE.Mesh(barrelGeo, swivelBarrelMat);
  const stem = new THREE.Mesh(stemGeo, swivelRingMat);
  const e1 = new THREE.Mesh(sEyeGeo, swivelRingMat); e1.position.y = 0.0086;
  const e2 = new THREE.Mesh(sEyeGeo, swivelRingMat); e2.position.y = -0.0086; e2.rotation.y = Math.PI / 2;
  swivel.add(barrel, stem, e1, e2);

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

/* ---------- rod-grade landing weapons (display / armory / bankside twins) ---------- */
const seaGearGeoCache = new Map();
function sgGeo(key, make) {
  if (!seaGearGeoCache.has(key)) {
    const g = make();
    g.userData.shared = true;
    seaGearGeoCache.set(key, g);
  }
  return seaGearGeoCache.get(key);
}

let sgLandMats = null;
function seaLandingMats() {
  if (sgLandMats) return sgLandMats;
  const carbon = new THREE.MeshPhysicalMaterial({
    color: 0x171b20, roughness: 0.26, metalness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07
  });
  carbon.userData.shared = true;
  applyOptionalCustomStem(carbon, 'map', 'carbon_3k_twill', {
    repeat: [1.4, 16], srgb: true, onApply: (mt) => { mt.color.setHex(0xd4dae0); }
  });
  applyOptionalCustomStem(carbon, 'bumpMap', 'carbon_3k_twill', {
    repeat: [1.4, 16], srgb: false, onApply: (mt) => { mt.bumpScale = 0.0005; }
  });
  const steel316 = new THREE.MeshPhysicalMaterial({
    color: 0xe8eef4, metalness: 0.97, roughness: 0.08, clearcoat: 0.62, clearcoatRoughness: 0.05
  });
  steel316.userData.shared = true;
  applyOptionalCustomStem(steel316, 'map', 'tool_gaff_brushed_316_steel', {
    repeat: [2.2, 6.2], srgb: true, onApply: (mt) => { mt.color.setHex(0xf4f7fa); }
  });
  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xc4a056, metalness: 1, roughness: 0.22, clearcoat: 0.45
  });
  brass.userData.shared = true;
  const cord = new THREE.MeshStandardMaterial({ color: 0x2a2722, roughness: 0.78 });
  cord.userData.shared = true;
  applyCustomMap(cord, 'map', 'harpoon_shaft_grip_cord_wrap_slimshi.jpg', {
    repeat: [2.4, 5], srgb: true, onApply: (mt) => { mt.color.setHex(0xc8bfb4); }
  });
  applyCustomMap(cord, 'bumpMap', 'harpoon_shaft_grip_cord_wrap_slimshi.jpg', {
    repeat: [2.4, 5], srgb: false, onApply: (mt) => { mt.bumpScale = 0.002; }
  });
  const tiGold = new THREE.MeshPhysicalMaterial({
    color: 0xe6be62, metalness: 0.96, roughness: 0.12, clearcoat: 0.52, clearcoatRoughness: 0.08
  });
  tiGold.userData.shared = true;
  applyCustomMap(tiGold, 'normalMap', 'trident_collar_sapphire_diamond_knurl_normal_map_slimshi.jpg', {
    repeat: [2, 1], srgb: false
  });
  if (tiGold.normalScale) tiGold.normalScale.set(0.62, 0.62);
  const dyneema = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.62, metalness: 0.08 });
  dyneema.userData.shared = true;
  const knurl = new THREE.MeshPhysicalMaterial({
    color: 0x2c343d, metalness: 0.88, roughness: 0.26, clearcoat: 0.4
  });
  knurl.userData.shared = true;
  applyCustomMap(knurl, 'normalMap', 'trident_collar_sapphire_diamond_knurl_normal_map_slimshi.jpg', {
    repeat: [2.4, 1.2], srgb: false
  });
  if (knurl.normalScale) knurl.normalScale.set(0.86, 0.86);
  sgLandMats = { carbon, steel316, brass, cord, tiGold, dyneema, knurl };
  return sgLandMats;
}

export function createGaff({ shaftLen = 1.66 } = {}) {
  const g = new THREE.Group();
  g.name = 'marineGaff316_slimshi';
  const M = seaLandingMats();
  const shaft = new THREE.Mesh(sgGeo('gaff-shaft', () => {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      pts.push(new THREE.Vector2(lerp(0.0088, 0.0136, Math.pow(t, 0.7)), t * shaftLen));
    }
    const geo = new THREE.LatheGeometry(pts, 22);
    geo.rotateX(Math.PI / 2);
    return geo;
  }), M.carbon);
  g.add(shaft);
  const addCord = (z0, len, r) => {
    const m = new THREE.Mesh(sgGeo(`gaff-cord-${len.toFixed(3)}-${r.toFixed(4)}`, () => {
      const geo = new THREE.CylinderGeometry(r, r * 0.98, len, 20);
      geo.rotateX(Math.PI / 2);
      return geo;
    }), M.cord);
    m.position.z = z0 + len * 0.5;
    g.add(m);
    const ferGeo = sgGeo('gaff-ferrule', () => {
      const geo = new THREE.CylinderGeometry(r + 0.0016, r + 0.0014, 0.014, 18);
      geo.rotateX(Math.PI / 2);
      return geo;
    });
    const a = new THREE.Mesh(ferGeo, M.brass); a.position.z = z0; g.add(a);
    const b = new THREE.Mesh(ferGeo, M.brass); b.position.z = z0 + len; g.add(b);
  };
  addCord(0.42, 0.28, 0.0144);
  addCord(shaftLen - 0.38, 0.30, 0.0152);
  const hook = new THREE.Mesh(sgGeo('gaff-hook', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.02),
      new THREE.Vector3(0, -0.012, -0.04),
      new THREE.Vector3(0, -0.055, -0.09),
      new THREE.Vector3(0, -0.092, -0.055),
      new THREE.Vector3(0, -0.078, 0.012),
      new THREE.Vector3(0, -0.042, 0.034)
    ], false, 'catmullrom');
    return new THREE.TubeGeometry(curve, 36, 0.0056, 10, false);
  }), M.steel316);
  g.add(hook);
  const point = new THREE.Mesh(sgGeo('gaff-point', () => new THREE.ConeGeometry(0.0042, 0.028, 3)), M.steel316);
  point.position.set(0, -0.038, 0.046);
  point.rotation.x = 1.15;
  g.add(point);
  const chamfer = new THREE.Mesh(sgGeo('gaff-chamfer', () => new THREE.ConeGeometry(0.0024, 0.01, 6)), M.steel316);
  chamfer.position.set(0, -0.028, 0.058);
  chamfer.rotation.x = 1.18;
  g.add(chamfer);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, maxReach: shaftLen + 0.45 };
}

export function createHarpoon({ poleLen = 2.05 } = {}) {
  const g = new THREE.Group();
  g.name = 'tiGoldCarbonHarpoon_slimshi';
  const M = seaLandingMats();
  const shaft = new THREE.Mesh(sgGeo('harp-shaft', () => {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      pts.push(new THREE.Vector2(0.0148 + Math.sin(t * Math.PI) * 0.0028 - t * 0.001, t * poleLen));
    }
    const geo = new THREE.LatheGeometry(pts, 22);
    geo.rotateX(Math.PI / 2);
    return geo;
  }), M.carbon);
  g.add(shaft);
  const collar = new THREE.Mesh(sgGeo('harp-collar', () => {
    const geo = new THREE.CylinderGeometry(0.0186, 0.0178, 0.048, 24);
    geo.rotateX(Math.PI / 2);
    return geo;
  }), M.knurl);
  collar.position.z = 0.06;
  g.add(collar);
  const head = new THREE.Group();
  const hub = new THREE.Mesh(sgGeo('harp-hub', () => new THREE.CylinderGeometry(0.011, 0.008, 0.046, 8)), M.tiGold);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = -0.02;
  head.add(hub);
  const prongGeo = sgGeo('harp-prong', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(0.0042, 0.004);
    sh.lineTo(0.0036, 0.072);
    sh.lineTo(0.0078, 0.086);
    sh.lineTo(0.0022, 0.094);
    sh.lineTo(0, 0.128);
    sh.lineTo(-0.0016, 0.092);
    sh.lineTo(0.0028, 0.084);
    sh.lineTo(-0.0012, 0.07);
    sh.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(sh, { depth: 0.0036, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0004, bevelSegments: 2 });
  });
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(prongGeo, M.tiGold);
    p.rotation.z = (i / 3) * Math.PI * 2;
    p.rotation.x = -Math.PI / 2;
    p.position.z = -0.04;
    head.add(p);
  }
  g.add(head);
  const ring = new THREE.Mesh(sgGeo('harp-ring', () => new THREE.TorusGeometry(0.011, 0.0022, 8, 18)), M.tiGold);
  ring.position.set(0, -0.018, poleLen + 0.01);
  ring.rotation.y = Math.PI / 2;
  g.add(ring);
  const lan = new THREE.Mesh(sgGeo('harp-lanyard', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.018, poleLen + 0.012),
      new THREE.Vector3(0.016, -0.05, poleLen + 0.03),
      new THREE.Vector3(0.004, -0.09, poleLen + 0.04),
      new THREE.Vector3(-0.014, -0.078, poleLen + 0.028)
    ], true, 'centripetal');
    return new THREE.TubeGeometry(curve, 24, 0.0024, 6, true);
  }), M.dyneema);
  g.add(lan);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, maxReach: poleLen + 0.54 };
}
