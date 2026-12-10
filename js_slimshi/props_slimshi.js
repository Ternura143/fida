/* Props: the angler's swim, harbour and boat pieces, signs, lamps and litter.
   Built from simple solids with the shared PBR textures; nothing here is decorative
   without a job in the scene. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cancelScanFill } from './scan_slimshi.js';
import { tex, pbr, seeded, clamp } from './core_slimshi.js';
import { applyCustomMap, applyOptionalCustomStem, customCutoutAlphaTex, customNormalTex } from './customtex_slimshi.js';

const cache = new Map();
function once(key, make) { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); }

export function netTexture(cell = 16, color = 'rgba(40,46,40,1)', size = 256, line = 2) {
  return once(`net-${cell}-${color}-${line}`, () => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    g.clearRect(0, 0, size, size);
    g.strokeStyle = color; g.lineWidth = line;
    for (let i = -size; i < size * 2; i += cell) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + size, size); g.stroke();
      g.beginPath(); g.moveTo(i, size); g.lineTo(i + size, 0); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

export function woodMat(repeat = 1, tint = 0xffffff) {
  return once(`wood-${repeat}-${tint}`, () => pbr('wood', { repeat, color: tint, roughness: 0.85, rough: 'wood_rough_slimshi.jpg' }));
}

const plastic = (color, rough = 0.45) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.4 });
const metal = (color = 0xb8bcc0, rough = 0.32) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.9 });

function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }

function applyLinearNormal(mat, stem, repeat = [1, 1], scale = 1.0) {
  const nm = customNormalTex(stem, { repeat });
  if (!nm || !mat) return mat;
  mat.normalMap = nm;
  if (mat.normalScale) mat.normalScale.set(scale, scale);
  else mat.normalScale = new THREE.Vector2(scale, scale);
  mat.needsUpdate = true;
  return mat;
}

export function aeratedBucket() {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f0ef,
    roughness: 0.46,
    transmission: 0.12,
    thickness: 0.006,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18
  });
  applyOptionalCustomStem(shellMat, 'prop_aerated_bucket_frosted_eva', { repeat: [1.2, 1.4], srgb: true });
  const rimMat = metal(0xb7bec4, 0.26);
  const shell = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.145, 0.30, 24, 1, true), shellMat));
  shell.position.y = 0.15;
  const base = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.145, 0.028, 22), shellMat));
  base.position.y = 0.014;
  const rim = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.171, 0.010, 8, 24), rimMat));
  rim.position.y = 0.30;
  const handle = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.0052, 6, 22, Math.PI), rimMat));
  handle.position.y = 0.285;
  handle.rotation.z = Math.PI;
  const aerator = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.048, 0.095, 2, 0.012), plastic(0x2d3b44, 0.34)));
  aerator.position.set(0, 0.332, 0);
  const ventGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.020, 8);
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      const vent = shadowed(new THREE.Mesh(ventGeo, rimMat));
      vent.rotation.x = Math.PI / 2;
      vent.position.set(ix * 0.026, 0.332, iz * 0.016);
      g.add(vent);
    }
  }
  g.add(shell, base, rim, handle, aerator);
  return g;
}

export function bambooCreel() {
  const g = new THREE.Group();
  const weaveMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2a56e,
    roughness: 0.72,
    clearcoat: 0.24,
    clearcoatRoughness: 0.26
  });
  applyOptionalCustomStem(weaveMat, 'prop_bamboo_woven_creel', { repeat: [2.4, 1.8], srgb: true });
  const strapMat = plastic(0x4c3726, 0.66);
  const body = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.38, 26, 1, true), weaveMat));
  body.position.y = 0.19;
  const capTop = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.020, 24), weaveMat));
  capTop.position.y = 0.38;
  const capBot = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.024, 24), weaveMat));
  capBot.position.y = 0.012;
  const lid = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.038, 0.18, 2, 0.018), weaveMat));
  lid.position.set(0, 0.26, 0.17);
  lid.rotation.x = -0.16;
  const strap = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 26, Math.PI), strapMat));
  strap.position.set(0, 0.34, -0.02);
  strap.rotation.z = Math.PI;
  g.add(body, capTop, capBot, lid, strap);
  return g;
}

/* ---------- the swim ---------- */

export function fishingPlatform({ shoreZ = 0, width = 1.9, depth = 2.4, height = 0.32 } = {}) {
  const g = new THREE.Group();
  const planks = 7;
  const wm = woodMat(0.5).clone();
  applyLinearNormal(wm, 'arch_weathered_planks_normal_map', [1.1, 1.1], 0.78);
  const front = shoreZ - depth * 0.62;
  for (let i = 0; i < planks; i++) {
    const w = width / planks - 0.015;
    const geo = new RoundedBoxGeometry(w, 0.04, depth, 2, 0.008);
    const m = shadowed(new THREE.Mesh(geo, wm));
    m.position.set(-width / 2 + (i + 0.5) * (width / planks), height, front + depth / 2);
    m.rotation.z = (Math.random() - 0.5) * 0.01;
    g.add(m);
  }
  // cross beams and legs going down into the water and mud
  const beamM = woodMat(0.3, 0xb8a890).clone();
  applyLinearNormal(beamM, 'arch_weathered_planks_normal_map', [1.0, 1.0], 0.76);
  for (const z of [front + 0.15, front + depth - 0.15]) {
    const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.07, 0.09), beamM));
    b.position.set(0, height - 0.055, z);
    g.add(b);
  }
  const legM = metal(0x6f7377, 0.5);
  for (const x of [-width / 2 + 0.08, width / 2 - 0.08]) {
    for (const z of [front + 0.12, front + depth - 0.12]) {
      const leg = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.6, 10), legM));
      leg.position.set(x, height - 0.8, z);
      g.add(leg);
      const foot = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), legM));
      foot.position.set(x, height - 1.6, z);
      g.add(foot);
    }
  }

  // seat box (钓箱): white shell, grey trim, padded lid
  const box = new THREE.Group();
  const shellMat = plastic(0xe9ece9, 0.4);
  applyOptionalCustomStem(shellMat, 'prop_tacklebox_molded_abs_carbon', { repeat: [1.3, 1.3], srgb: true });
  const shell = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.36, 0.34, 4, 0.03), shellMat));
  shell.position.y = 0.18;
  const trim = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.04, 0.35, 2, 0.015), plastic(0x3b4448, 0.5)));
  trim.position.y = 0.34;
  const cushion = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.06, 0.32, 4, 0.025), new THREE.MeshStandardMaterial({ color: 0x2b3236, roughness: 0.85 })));
  cushion.position.y = 0.39;
  const latch = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.01), metal(0xaeb4b8)));
  latch.position.set(0, 0.29, -0.175);
  box.add(shell, trim, cushion, latch);
  for (const x of [-0.2, 0.2]) for (const z of [-0.14, 0.14]) {
    const l = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), metal(0x777b7f)));
    l.position.set(x, -0.04, z); box.add(l);
  }
  box.position.set(0, height + 0.02, front + depth - 0.45);
  g.add(box);
  const seatY = height + 0.44;

  // rod rest (炮台 + 竿架): a clamp on the front beam holding a fork
  const rest = new THREE.Group();
  const rm = metal(0x2d3236, 0.35);
  applyCustomMap(rm, 'map', 'prop_pole_turret_anodized_blue_gold', {
    repeat: [1.4, 1.4], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xd2d9e8); }
  });
  applyCustomMap(rm, 'bumpMap', 'prop_pole_turret_anodized_blue_gold', {
    repeat: [1.4, 1.4], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.010; }
  });
  const post = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), rm));
  post.position.y = 0.25; post.rotation.x = 0.35;
  const fork = new THREE.Group();
  const forkGeo = new THREE.TorusGeometry(0.035, 0.007, 6, 16, Math.PI);
  const f = shadowed(new THREE.Mesh(forkGeo, metal(0x9aa0a4)));
  f.rotation.z = Math.PI; f.rotation.y = Math.PI / 2;
  fork.add(f);
  fork.position.set(0, 0.48, -0.1);
  rest.add(post, fork);
  rest.position.set(0.32, height, front + 0.25);
  g.add(rest);
  const restTip = new THREE.Vector3(0.32, height + 0.49, front + 0.15);

  // keepnet (鱼护): a ring at the surface, mesh tube hanging into the water
  const keep = new THREE.Group();
  const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.008, 6, 28), metal(0x6c7276)));
  ring.rotation.x = Math.PI / 2;
  const netMap = customCutoutAlphaTex('prop_keepnet_rubber_hex_ring_cutout', {
    size: 512, low: 8, high: 38, chromaWeight: 0.58, clampEdge: true
  });
  netMap.wrapS = netMap.wrapT = THREE.RepeatWrapping;
  netMap.repeat.set(2.8, 5.2);
  const netM = new THREE.MeshStandardMaterial({
    map: netMap, alphaMap: netMap, alphaTest: 0.34, side: THREE.DoubleSide,
    roughness: 0.88, color: 0x4e5c4f, transparent: false
  });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 1.4, 20, 6, true), netM);
  tube.position.y = -0.7;
  const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.4, 6), metal(0x3a3f43)));
  pole.position.set(-0.28, 0.25, 0.2); pole.rotation.x = -0.9;
  keep.add(ring, tube, pole);
  keep.position.set(width / 2 + 0.25, 0.04, front + 0.6);
  g.add(keep);

  // groundbait bowl on the platform
  const bowlMat = plastic(0x3f7d68, 0.5);
  applyCustomMap(bowlMat, 'map', 'prop_bait_bowl_frosted_graduated', {
    repeat: [1.1, 1.1], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xe2efe8); mt.roughness = 0.62; }
  });
  applyCustomMap(bowlMat, 'bumpMap', 'prop_bait_bowl_frosted_graduated', {
    repeat: [1.1, 1.1], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.008; }
  });
  const bowl = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.06, 20, 1, true), bowlMat));
  bowl.material.side = THREE.DoubleSide;
  bowl.position.set(-0.55, height + 0.05, front + depth - 0.5);
  const dough = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1 })));
  dough.scale.y = 0.25; dough.position.copy(bowl.position).add(new THREE.Vector3(0, 0.0, 0));
  g.add(bowl, dough);

  return { group: g, seatY, front, restTip, keepnet: keep, update: null };
}

/* ---------- small things used by several spots ---------- */

export function sign(text, { w = 1.2, h = 0.6, bg = '#e9e4d6', fg = '#9b2a22', post = 1.4, font = '700 76px "PingFang SC","Microsoft YaHei",sans-serif', border = '#9b2a22' } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = border; g.lineWidth = 14; g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = String(text).split('\n');
  lines.forEach((ln, i) => g.fillText(ln, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * 84));
  // weathering
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(80,70,50,${Math.random() * 0.06})`; g.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const grp = new THREE.Group();
  const board = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), [
    metal(0x888c8e), metal(0x888c8e), metal(0x888c8e), metal(0x888c8e),
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), metal(0x7a7e80)
  ]));
  board.position.y = post + h / 2;
  const p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, post + h, 8), metal(0x5d6164, 0.5)));
  p.position.set(0, (post + h) / 2, -0.03);
  grp.add(board, p);
  return grp;
}

export function streetLamp({ height = 6, color = 0xffb46a, intensity = 30 } = {}) {
  const g = new THREE.Group();
  const pm = metal(0x4a4f52, 0.55);
  const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, height, 10), pm));
  pole.position.y = height / 2;
  const arm = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8), pm));
  arm.rotation.z = Math.PI / 2; arm.position.set(0.65, height - 0.05, 0);
  const head = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.12, 0.26, 2, 0.04), pm));
  head.position.set(1.3, height - 0.1, 0);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.18), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(6) }));
  bulb.position.set(1.3, height - 0.17, 0);
  const light = new THREE.PointLight(color, intensity, 22, 1.6);
  light.position.set(1.3, height - 0.4, 0);
  g.add(pole, arm, head, bulb, light);
  g.userData.light = light; g.userData.bulb = bulb;
  bulb.userData.keep = true;
  return g;
}

export function lantern(color = 0xff4a2a) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), new THREE.MeshStandardMaterial({
    color, roughness: 0.6, emissive: color, emissiveIntensity: 1.6, transparent: true, opacity: 0.95
  }));
  body.scale.y = 1.15;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x2a1e14, roughness: 0.6 }));
  cap.position.y = 0.26;
  const cap2 = cap.clone(); cap2.position.y = -0.26;
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0xc23a22, roughness: 0.9 }));
  tassel.position.y = -0.4;
  const light = new THREE.PointLight(0xff7a40, 2.2, 7, 1.8);
  // the caps and the tassel are one mesh (one draw); the glowing body stays children[0]
  const trim = new THREE.Group(); trim.add(cap, cap2, tassel);
  bakeColored(trim);
  const trimMesh = trim.children[0];
  g.add(body, trimMesh, light);
  g.userData.light = light;
  g.userData.keep = true;
  return g;
}

/* Floating and sunken litter for the ditch. */
export function litter(kind, rng = Math.random) {
  switch (kind) {
    case 'bottle': {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const r = t < 0.7 ? 0.04 : t < 0.85 ? 0.04 - (t - 0.7) * 0.18 : 0.013;
        pts.push(new THREE.Vector2(r, t * 0.26));
      }
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), new THREE.MeshPhysicalMaterial({
        color: 0xbcd8d0, roughness: 0.12, transmission: 0, transparent: true, opacity: 0.55, clearcoat: 1
      }));
      m.rotation.z = Math.PI / 2;
      return m;
    }
    case 'can': {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 16), new THREE.MeshStandardMaterial({ color: rng() > 0.5 ? 0xb42a24 : 0x2a5ea8, metalness: 0.8, roughness: 0.35 }));
      m.rotation.z = Math.PI / 2;
      return m;
    }
    case 'bag': {
      const geo = new THREE.PlaneGeometry(0.4, 0.5, 8, 8);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 + p.getY(i) * 7) * 0.03);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xe8ece8, roughness: 0.35, transparent: true, opacity: 0.6, side: THREE.DoubleSide, clearcoat: 0.6 }));
      m.rotation.x = -Math.PI / 2;
      return m;
    }
    default: {
      const m = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.04, 0.16, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.9 }));
      return m;
    }
  }
}

/* Merge every static mesh in a group that shares a material into one mesh.
   Lights, instanced meshes and anything marked userData.keep stay as they are. */
export function bakeStatic(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const remove = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.keep || Array.isArray(o.material)) return;
    let p = o.parent; let kept = false;
    while (p && p !== group) { if (p.userData.keep) kept = true; p = p.parent; }
    if (kept) return;
    const g = o.geometry;
    if (Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute) || Object.keys(g.morphAttributes).length) return;
    const sig = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n');
    const key = o.material.uuid + sig + (o.castShadow ? 's' : '');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    let gg = g.clone().applyMatrix4(m);
    // a mirrored part (scale -1) turns inside out when its transform is baked: flip it back
    if (m.determinant() < 0) {
      if (gg.index) { const a = gg.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
      else { for (const k of Object.keys(gg.attributes)) { const at = gg.attributes[k], n = at.itemSize, arr = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < n; c++) { const t = arr[(i + 1) * n + c]; arr[(i + 1) * n + c] = arr[(i + 2) * n + c]; arr[(i + 2) * n + c] = t; } } }
    }
    buckets.get(key).geos.push(gg);
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const b of buckets.values()) {
    const geos = b.geos.map((g) => (g.index ? g : g));
    const allIndexed = geos.every((g) => g.index), noneIndexed = geos.every((g) => !g.index);
    const list = allIndexed || noneIndexed ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
    group.add(mesh);
  }
  return group;
}

/* Merge every plain-coloured standard mesh of a small model into ONE mesh: each part's colour
   goes into a vertex colour, roughness is averaged. A duck or a heron's head is a handful of
   flat-colour parts; drawn as one they cost one draw call instead of eight. Textured, physical
   or transparent parts and anything marked userData.keep are left alone. */
export function bakeColored(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const parts = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    for (let p = o; p && p !== group; p = p.parent) if (p.userData.keep) return;
    const m = o.material;
    if (m.type !== 'MeshStandardMaterial' || m.map || m.transparent || m.vertexColors || m.side !== THREE.FrontSide) return;
    parts.push(o);
  });
  if (parts.length < 2) return group;
  const geos = [];
  let rough = 0, cast = false, emis = new THREE.Color(0, 0, 0);
  const c = new THREE.Color();
  for (const o of parts) {
    let g = o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    c.copy(o.material.color).convertSRGBToLinear();
    // a part that glows (an eye) keeps some of it as brightness
    c.r += o.material.emissive.r; c.g += o.material.emissive.g; c.b += o.material.emissive.b;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
    rough += o.material.roughness; cast = cast || o.castShadow;
  }
  const merged = mergeGeometries(geos, false);
  if (!merged) return group;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough / parts.length, metalness: 0 });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = cast; mesh.receiveShadow = true;
  for (const o of parts) o.removeFromParent();
  group.add(mesh);
  return group;
}

/* Free GPU memory for a tree that is leaving the scene: geometry, materials (and their
   depth twins), and every texture they hold that is not a shared, cached one (core tex(),
   the scans, impostor atlases carry userData.shared). Render targets are left to their owner.
   Disposing a cached geometry or material is safe: three uploads it again on next use. */
export function disposeTree(root) {
  if (!root) return;
  const geometries = new Set();
  const mats = new Set(), texs = new Set();
  const takeTex = (v) => { if (v && v.isTexture && !v.isRenderTargetTexture && !(v.userData && v.userData.shared)) texs.add(v); };
  root.traverse((o) => {
    if (o.isGroup) cancelScanFill(o);
    if (o.geometry && !o.geometry.userData.shared) geometries.add(o.geometry);
    if (o.isInstancedMesh && o.dispose) o.dispose();
    for (const m of [].concat(o.material || [], o.customDepthMaterial || [], o.customDistanceMaterial || [])) mats.add(m);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const m of mats) {
    if (m.userData?.shared) continue;
    for (const k in m) takeTex(m[k]);
    // uniforms a shader patch adds (onBeforeCompile) are kept on userData.u by their makers
    for (const U of [m.uniforms, m.userData && m.userData.u]) if (U) for (const k in U) { const v = U[k] && U[k].value; if (Array.isArray(v)) v.forEach(takeTex); else takeTex(v); }
    if (m.dispose) m.dispose();
  }
  for (const t of texs) t.dispose();
}

export { RoundedBoxGeometry, metal, plastic, shadowed };
