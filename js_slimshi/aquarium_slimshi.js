/* The home aquarium & private courtyard fishpond: dual-scene & dual-water showcase for kept fish.
   - 'tank' mode: Indoor gallery giant tank (Takashi Amano freshwater aquascape OR marine coral reef tank).
   - 'pond' mode: Backyard courtyard pond with strict ecological separation:
       * 'fresh' (淡水曲水锦鲤塘): Jiangnan bluestone rim, mossy rocks, lotus pads & blossoms,
         emerald bamboo fence, stone lantern, warm jade freshwater — freshwater species only.
       * 'salt'  (海水礁石潮汐池): Dark sea-eroded basalt rim, crystal-clear azure ocean water,
         coral sand, staghorn/table coral reef & swaying kelp — marine fish & seafood only.
   Supports interactive pellet feeding (aq.feed()), close-up fish tracking (aq.focusFish()),
   1.0s first-person walk-in camera transition (aq.playWalkIn()), and strict snout/tail containment. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tex, clamp, lerp, rand } from './core_slimshi.js';
import { applyCustomMap } from './customtex_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { buildShiba } from './critters_slimshi.js';
import { bladeClump, foliageMaterial, scatterInstances, rockGeometry, rockMaterial, SHARED } from './nature_slimshi.js';
import { SPECIES } from './content_slimshi.js';
import { woodMat, disposeTree } from './props_slimshi.js';

const TANK = { w: 2.5, h: 0.98, d: 0.96, y: 0.85 };
const POND = { rx: 2.05, rz: 1.38, yTop: 0.76, depth: 0.92 };
const MAX_SHOWN = 16;
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3();
const LAP_TANK = 0.28, LAP_POND = 0.22;

const BOTTOM_DWELLERS = new Set(['carp', 'blackcarp', 'catfish', 'burbot', 'loach', 'mandarin', 'grouper', 'seabream', 'prawn', 'crab', 'scallop']);
const SALT_SPOTS = new Set(['coast', 'harbor']);

/* Classify species into saltwater ('salt') vs freshwater ('fresh') from SPECIES[id].where:
   any fish/seafood primarily inhabiting coast / harbor belongs in the saltwater tidal pool. */
export function isSaltwaterFish(id) {
  const key = id && typeof id === 'object' ? (id.species || id.id) : id;
  const sp = SPECIES[key];
  if (!sp || !sp.where) return false;
  let saltW = 0, freshW = 0;
  for (const [spot, w] of Object.entries(sp.where)) {
    const val = Number(w) || 0;
    if (val <= 0) continue;
    if (SALT_SPOTS.has(spot)) saltW += val;
    else freshW += val;
  }
  return saltW > 0 && saltW >= freshW;
}

function planarDiscGeo(radius, segs = 40) {
  const g = new THREE.CircleGeometry(radius, segs);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, 0.5 + 0.495 * (pos.getX(i) / radius), 0.5 + 0.495 * (pos.getZ(i) / radius));
  }
  uv.needsUpdate = true;
  g.userData.shared = true;
  return g;
}

function buildDriftwoodGroup() {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x4b3120,
    roughness: 0.86,
    map: tex('bark_albedo_slimshi.jpg', { repeat: 2 }),
    normalMap: tex('bark_normal_slimshi.jpg', { srgb: false, repeat: 2 })
  });
  const branches = [
    [[[-0.65, 0.04, -0.18], [-0.42, 0.19, -0.10], [-0.12, 0.36, -0.04], [0.16, 0.48, 0.05]], 0.042, 0.011],
    [[[-0.44, 0.17, -0.10], [-0.28, 0.30, 0.10], [-0.08, 0.41, 0.20]], 0.026, 0.008],
    [[[-0.35, 0.13, -0.12], [-0.52, 0.28, -0.26], [-0.68, 0.42, -0.30]], 0.024, 0.007],
    [[[0.52, 0.04, -0.22], [0.36, 0.16, -0.12], [0.22, 0.26, -0.02]], 0.032, 0.009]
  ];
  for (const [pts, r0, r1] of branches) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const geo = new THREE.TubeGeometry(curve, 20, 1, 8, false);
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / 9) / 20;
      const rad = lerp(r0, r1, ring) * (1 + 0.12 * Math.sin(ring * 19 + i));
      const c = curve.getPointAt(clamp(ring, 0, 1));
      pos.setXYZ(i, c.x + nor.getX(i) * rad, c.y + nor.getY(i) * rad, c.z + nor.getZ(i) * rad);
    }
    geo.computeVertexNormals();
    geo.userData.shared = true;
    const m = new THREE.Mesh(geo, barkMat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

function buildCoralCluster(seed, mainHex, tipHex, scale = 1) {
  const g = new THREE.Group();
  const coralMat = new THREE.MeshStandardMaterial({ color: mainHex, roughness: 0.62, metalness: 0.04 });
  const polypMat = new THREE.MeshStandardMaterial({ color: tipHex, roughness: 0.48, emissive: tipHex, emissiveIntensity: 0.08 });
  const tipGeo = new THREE.SphereGeometry(0.016, 8, 6);
  tipGeo.userData.shared = true;
  const arms = 5 + (seed % 3);
  for (let i = 0; i < arms; i++) {
    const ang = (i / arms) * Math.PI * 2 + seed * 0.7;
    const spread = 0.06 + (i % 3) * 0.035;
    const h = 0.11 + ((seed + i * 3) % 4) * 0.028;
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(ang) * spread * 0.45, h * 0.45, Math.sin(ang) * spread * 0.45),
      new THREE.Vector3(Math.cos(ang + 0.22) * spread, h, Math.sin(ang + 0.22) * spread)
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 10, 0.013, 7, false);
    tube.userData.shared = true;
    const branch = new THREE.Mesh(tube, coralMat);
    branch.castShadow = branch.receiveShadow = true;
    g.add(branch);
    const tip = new THREE.Mesh(tipGeo, polypMat);
    tip.position.copy(pts[2]);
    g.add(tip);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildLotusBlossom(colorHex = 0xf7b8cc) {
  const g = new THREE.Group();
  const petalMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, side: THREE.DoubleSide });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.55 });
  const petalGeo = new THREE.ConeGeometry(0.022, 0.068, 5);
  petalGeo.userData.shared = true;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(petalGeo, petalMat);
    p.position.set(Math.cos(a) * 0.024, 0.024, Math.sin(a) * 0.024);
    p.rotation.z = -Math.cos(a) * 0.52;
    p.rotation.x = Math.sin(a) * 0.52;
    g.add(p);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), coreMat);
  core.position.y = 0.02;
  g.add(core);
  return g;
}

export function createAquarium(engine) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161412);
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 80);
  const root = new THREE.Group();
  scene.add(root);

  // Shared lights adjusted cleanly between indoor tank and outdoor courtyard pond (fresh vs salt)
  const sun = new THREE.DirectionalLight(0xffe8cc, 2.1);
  sun.position.set(-4, 4.5, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -2.5, near: 0.5, far: 16 });
  scene.add(sun);
  const hemi = new THREE.HemisphereLight(0xcfdce6, 0x382c22, 0.6);
  scene.add(hemi);
  const tankLight = new THREE.PointLight(0xbceaff, 6.5, 4.8, 1.45);
  tankLight.position.set(0, TANK.y + TANK.h + 0.18, 0);
  scene.add(tankLight);
  const lamp = new THREE.PointLight(0xffb46e, 5.2, 7.5, 1.55);
  lamp.position.set(2.4, 1.95, 1.25);
  scene.add(lamp);

  // Substrates with live caustics: freshwater riverbed pebble-sand vs saltwater aragonite coral-sand
  const attachCaustics = (mat, rgbVec, key) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uCaustic = SHARED.uCaustic;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime; uniform sampler2D uCaustic;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float c1 = texture2D(uCaustic, vWp.xz * 1.35 + vec2(uTime * 0.04, uTime * 0.03)).r;
          float c2 = texture2D(uCaustic, vWp.xz * 1.12 - vec2(uTime * 0.03, -uTime * 0.022)).r;
          diffuseColor.rgb += vec3(${rgbVec}) * smoothstep(0.12, 0.88, min(c1, c2)) * 0.40;`);
    };
    mat.customProgramCacheKey = () => key;
  };

  const sandMat = new THREE.MeshStandardMaterial({ map: tex('sand_albedo_slimshi.jpg', { repeat: 0.6 }), roughness: 0.92 });
  applyCustomMap(sandMat, 'map', 'riverbed_pebbles_sand_slimshi.jpg', { repeat: [2.4, 1.1], srgb: true });
  attachCaustics(sandMat, '0.54, 0.88, 0.82', 'aq-caustic-fresh-r2');

  const coralSandMat = new THREE.MeshStandardMaterial({
    color: 0xe8e0cf,
    map: tex('sand_albedo_slimshi.jpg', { repeat: 2.2 }),
    roughness: 0.86
  });
  attachCaustics(coralSandMat, '0.36, 0.80, 1.00', 'aq-caustic-salt-r2');

  const mossRockMat = rockMaterial(0x8c9288);
  applyCustomMap(mossRockMat, 'map', 'wet_moss_rock_slimshi.jpg', { repeat: [1.5, 1.5], srgb: true });

  const basaltRockMat = new THREE.MeshStandardMaterial({
    color: 0x262f3a,
    roughness: 0.56,
    metalness: 0.08,
    map: tex('concrete_albedo_slimshi.jpg', { repeat: 2 }),
    normalMap: tex('bark_normal_slimshi.jpg', { srgb: false, repeat: 2 })
  });
  const corallineRockMat = rockMaterial(0x564868);

  /* ======================================================================
     SCENE A: INDOOR GALLERY GIANT TANK ('tank' — fresh Amano vs salt Reef)
     ====================================================================== */
  const tankGroup = new THREE.Group();
  root.add(tankGroup);

  const floorMat = woodMat(1.4, 0xbfa482);
  applyCustomMap(floorMat, 'map', 'kitchen_wood_counter_slimshi.jpg', { repeat: [4, 4], srgb: true });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(13, 11), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  tankGroup.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd4ccc0, roughness: 0.94, map: tex('concrete_albedo_slimshi.jpg', { repeat: 2 }) });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(13, 4.4), wallMat); backWall.position.set(0, 2.2, -1.65); backWall.receiveShadow = true;
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.4), wallMat); leftWall.position.set(-4.6, 2.2, 2); leftWall.rotation.y = Math.PI / 2;
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 2.0, 1.82) }));
  win.position.set(-4.57, 2.05, 0.8); win.rotation.y = Math.PI / 2;
  tankGroup.add(backWall, leftWall, win);

  // Cabinet stand with burl wood finish
  const standMat = woodMat(0.6, 0x5c3c26);
  applyCustomMap(standMat, 'map', 'wood_burl_reelseat_slimshi.jpg', { repeat: [2, 1], srgb: true });
  const stand = new THREE.Mesh(new RoundedBoxGeometry(TANK.w + 0.12, TANK.y - 0.02, TANK.d + 0.12, 3, 0.02), standMat);
  stand.position.y = (TANK.y - 0.02) / 2; stand.castShadow = stand.receiveShadow = true;
  tankGroup.add(stand);

  // Back-wall mural inside tank back glass
  let muralLoaded = false;
  const bgMuralMat = new THREE.MeshBasicMaterial({ color: 0x264844 });
  applyCustomMap(bgMuralMat, 'map', 'aquarium_rock_root_bg_slimshi.jpg', {
    repeat: [1, 1], srgb: true, clampEdge: true,
    onApply: (m) => { muralLoaded = true; m.color.setHex(aq.waterType === 'salt' ? 0x7cb8ee : 0xd8ece8); }
  });
  const bgMural = new THREE.Mesh(new THREE.PlaneGeometry(TANK.w - 0.02, TANK.h - 0.04), bgMuralMat);
  bgMural.position.set(0, TANK.y + TANK.h * 0.5, -TANK.d / 2 + 0.008);
  tankGroup.add(bgMural);

  // Beveled low-iron ultra-clear glass + silicone corner seams
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8f8f5, roughness: 0.025, metalness: 0, transparent: true, opacity: 0.11,
    clearcoat: 1, side: THREE.DoubleSide, depthWrite: false
  });
  const panes = new THREE.Group();
  const cy = TANK.y + TANK.h / 2;
  const addPane = (w, h, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 10; panes.add(m);
  };
  addPane(TANK.w, TANK.h, 0, cy, TANK.d / 2);
  addPane(TANK.d, TANK.h, -TANK.w / 2, cy, 0, Math.PI / 2);
  addPane(TANK.d, TANK.h, TANK.w / 2, cy, 0, Math.PI / 2);
  tankGroup.add(panes);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.36, metalness: 0.4 });
  for (const y of [TANK.y, TANK.y + TANK.h]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(TANK.w + 0.035, 0.028, TANK.d + 0.035), trimMat);
    t.position.y = y; tankGroup.add(t);
  }
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x10181a, transparent: true, opacity: 0.45 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(0.008, TANK.h, 0.008), seamMat);
    sm.position.set(sx * (TANK.w / 2 - 0.003), cy, sz * (TANK.d / 2 - 0.003));
    tankGroup.add(sm);
  }

  const waterBox = new THREE.Mesh(
    new THREE.BoxGeometry(TANK.w - 0.012, TANK.h - 0.07, TANK.d - 0.012),
    new THREE.MeshPhysicalMaterial({ color: 0x6ec4bc, roughness: 0.08, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.BackSide })
  );
  waterBox.position.y = TANK.y + (TANK.h - 0.07) / 2;
  waterBox.renderOrder = 9;
  tankGroup.add(waterBox);

  const tankSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(TANK.w - 0.012, TANK.d - 0.012, 32, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xc2ece8, roughness: 0.04, transparent: true, opacity: 0.32, normalMap: tex('water_normal_slimshi.jpg', { srgb: false }), side: THREE.DoubleSide, depthWrite: false })
  );
  tankSurface.rotation.x = -Math.PI / 2;
  tankSurface.position.y = TANK.y + TANK.h - 0.07;
  tankGroup.add(tankSurface);

  const sandGeo = new THREE.PlaneGeometry(TANK.w - 0.02, TANK.d - 0.02, 44, 18);
  const sp = sandGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    sp.setZ(i, Math.sin(sp.getX(i) * 2.8) * 0.022 + (sp.getY(i) + TANK.d / 2) * 0.10);
  }
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.rotation.x = -Math.PI / 2; sand.position.y = TANK.y + 0.04; sand.receiveShadow = true;
  tankGroup.add(sand);

  // Freshwater indoor aquascape decor (Seiryu rocks + driftwood + Vallisneria)
  const freshTankDecor = new THREE.Group();
  tankGroup.add(freshTankDecor);
  for (let i = 0; i < 8; i++) {
    const rk = new THREE.Mesh(rockGeometry(80 + i, 2), mossRockMat);
    rk.scale.set(0.08 + (i % 3) * 0.04, 0.06 + (i % 2) * 0.04, 0.07 + (i % 3) * 0.03);
    rk.position.set(-0.95 + i * 0.27, TANK.y + 0.07, -0.34 + (i % 2) * 0.14);
    rk.rotation.y = i * 1.1;
    rk.castShadow = rk.receiveShadow = true;
    freshTankDecor.add(rk);
  }
  const driftwood = buildDriftwoodGroup();
  driftwood.position.y = TANK.y + 0.03;
  freshTankDecor.add(driftwood);

  const plantMat = foliageMaterial(null, { sway: 0.38, translucency: 0.55, vertexColors: true, roughness: 0.45 });
  const tallPlant = bladeClump({ seed: 11, blades: 22, radius: 0.09, hMin: 0.30, hMax: 0.68, wBase: 0.013, lean: 0.28, segs: 6, green: [0.16, 0.46, 0.22], tip: [0.44, 0.72, 0.32], dryShare: 0 });
  freshTankDecor.add(scatterInstances(tallPlant, plantMat.mat, plantMat.depth, [
    { x: -1.06, y: TANK.y + 0.05, z: -0.34, s: 1.25 }, { x: -0.84, y: TANK.y + 0.05, z: -0.30, s: 0.95 },
    { x: -0.58, y: TANK.y + 0.05, z: -0.36, s: 1.10 }, { x: 0.18, y: TANK.y + 0.05, z: -0.37, s: 0.85 },
    { x: 0.74, y: TANK.y + 0.05, z: -0.34, s: 1.15 }, { x: 0.98, y: TANK.y + 0.05, z: -0.30, s: 1.32 },
    { x: 1.08, y: TANK.y + 0.05, z: -0.14, s: 0.82 }
  ]));

  // Saltwater indoor marine reef decor (live reef rock + staghorn corals + swaying sea kelp)
  const saltTankDecor = new THREE.Group();
  saltTankDecor.visible = false;
  tankGroup.add(saltTankDecor);
  for (let i = 0; i < 7; i++) {
    const rk = new THREE.Mesh(rockGeometry(160 + i, 2), i % 2 === 0 ? corallineRockMat : basaltRockMat);
    rk.scale.set(0.11 + (i % 3) * 0.04, 0.08 + (i % 2) * 0.05, 0.09 + (i % 3) * 0.03);
    rk.position.set(-0.92 + i * 0.30, TANK.y + 0.08, -0.30 + (i % 2) * 0.12);
    rk.rotation.y = i * 1.4;
    rk.castShadow = rk.receiveShadow = true;
    saltTankDecor.add(rk);
  }
  const tankCorals = [
    [-0.78, -0.26, 0xe86b7e, 0xffb3c1, 1.05],
    [-0.22, -0.30, 0xee8c46, 0xffd28a, 0.95],
    [0.36, -0.28, 0x8e6ee2, 0xd4beff, 1.10],
    [0.82, -0.24, 0xe26488, 0xffc0d0, 0.90]
  ];
  tankCorals.forEach(([cx, cz, c1, c2, sc], idx) => {
    const cr = buildCoralCluster(20 + idx, c1, c2, sc);
    cr.position.set(cx, TANK.y + 0.08, cz);
    saltTankDecor.add(cr);
  });
  const kelpMat = foliageMaterial(null, { sway: 0.44, translucency: 0.50, vertexColors: true, roughness: 0.42 });
  const kelpClump = bladeClump({ seed: 29, blades: 16, radius: 0.10, hMin: 0.28, hMax: 0.62, wBase: 0.022, lean: 0.32, segs: 6, green: [0.13, 0.38, 0.26], tip: [0.46, 0.58, 0.18], dryShare: 0 });
  saltTankDecor.add(scatterInstances(kelpClump, kelpMat.mat, kelpMat.depth, [
    { x: -1.04, y: TANK.y + 0.05, z: -0.34, s: 1.15 },
    { x: -0.48, y: TANK.y + 0.05, z: -0.36, s: 0.92 },
    { x: 0.62, y: TANK.y + 0.05, z: -0.35, s: 1.05 },
    { x: 1.04, y: TANK.y + 0.05, z: -0.30, s: 1.20 }
  ]));

  // Dual airstone micro-bubble curtain
  const BN = 96;
  const bpos = new Float32Array(BN * 3);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3).setUsage(THREE.DynamicDrawUsage));
  const bubbles = new THREE.Points(bGeo, new THREE.PointsMaterial({ color: 0xeafcff, size: 0.011, transparent: true, opacity: 0.82, depthWrite: false }));
  bubbles.frustumCulled = false;
  tankGroup.add(bubbles);
  const B = Array.from({ length: BN }, (_, i) => {
    const streamX = i % 2 === 0 ? 1.02 : -1.02;
    return { y: TANK.y + Math.random() * (TANK.h - 0.1), x0: streamX, z0: -0.32, x: streamX, z: -0.32, v: 0.22 + Math.random() * 0.24 };
  });

  // Brass owner nameplate on cabinet stand
  const plaqueC = document.createElement('canvas'); plaqueC.width = 512; plaqueC.height = 96;
  const plaqueT = new THREE.CanvasTexture(plaqueC); plaqueT.colorSpace = THREE.SRGBColorSpace; plaqueT.anisotropy = 4;
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9c7a3c, roughness: 0.30, metalness: 0.92 });
  applyCustomMap(brassMat, 'map', 'brass_vintage_engraved_slimshi.jpg', { repeat: [1, 1], srgb: true });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.118, 0.014), [
    brassMat, brassMat, brassMat, brassMat, new THREE.MeshStandardMaterial({ map: plaqueT, roughness: 0.30, metalness: 0.86 }), brassMat
  ]);
  plaque.position.set(0, TANK.y * 0.62, (TANK.d + 0.12) / 2 + 0.008);
  plaque.visible = false;
  tankGroup.add(plaque);

  /* ======================================================================
     SCENE B: BACKYARD COURTYARD FISHPOND ('pond' — Freshwater vs Saltwater)
     ====================================================================== */
  const pondGroup = new THREE.Group();
  pondGroup.visible = false;
  root.add(pondGroup);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c8286, roughness: 0.82 });
  applyCustomMap(stoneMat, 'map', 'courtyard_bluestone_slab_slimshi.jpg', { repeat: [5, 5], srgb: true });

  const saltPatioMat = new THREE.MeshStandardMaterial({
    color: 0x2d3540,
    roughness: 0.86,
    metalness: 0.06,
    map: tex('concrete_albedo_slimshi.jpg', { repeat: 4 }),
    normalMap: tex('bark_normal_slimshi.jpg', { srgb: false, repeat: 4 })
  });

  const pondBedGeo = new THREE.CircleGeometry(POND.rx + 0.45, 48);
  pondBedGeo.rotateX(-Math.PI / 2);
  pondBedGeo.scale(1, 1, POND.rz / POND.rx);
  const pondBed = new THREE.Mesh(pondBedGeo, sandMat);
  pondBed.position.y = POND.yTop - POND.depth;
  pondBed.receiveShadow = true;
  pondGroup.add(pondBed);

  // Courtyard perimeter stone / basalt ring with elliptical pond basin opening
  const rimShape = new THREE.Shape();
  rimShape.moveTo(-6, -5); rimShape.lineTo(6, -5); rimShape.lineTo(6, 5); rimShape.lineTo(-6, 5); rimShape.closePath();
  const holePath = new THREE.Path();
  holePath.absellipse(0, 0, POND.rx, POND.rz, 0, Math.PI * 2, false, 0);
  rimShape.holes.push(holePath);
  const patioGeo = new THREE.ExtrudeGeometry(rimShape, { depth: POND.depth + 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 48 });
  patioGeo.rotateX(Math.PI / 2);
  const patio = new THREE.Mesh(patioGeo, stoneMat);
  patio.position.y = POND.yTop + 0.06;
  patio.receiveShadow = patio.castShadow = true;
  pondGroup.add(patio);

  // Waterside weathered timber deck + Hinoki Banquet Table for cooked dishes!
  const deckMat = woodMat(1.2, 0x8c7358);
  applyCustomMap(deckMat, 'map', 'weathered_dock_wood_slimshi.jpg', { repeat: [2, 2], srgb: true });
  const deck = new THREE.Mesh(new RoundedBoxGeometry(1.65, 0.09, 1.25, 2, 0.015), deckMat);
  deck.position.set(1.55, POND.yTop + 0.09, 1.02);
  deck.rotation.y = -0.32;
  deck.castShadow = deck.receiveShadow = true;
  pondGroup.add(deck);

  const banquetGroup = new THREE.Group();
  banquetGroup.position.set(1.58, POND.yTop + 0.135, 1.05);
  banquetGroup.rotation.y = -0.32;
  pondGroup.add(banquetGroup);

  const tableMat = woodMat(0.8, 0xc89e68);
  applyCustomMap(tableMat, 'map', 'kitchen_wood_counter_slimshi.jpg', { repeat: [1, 1], srgb: true });
  const tableTop = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.04, 0.62, 2, 0.008), tableMat);
  tableTop.position.y = 0.34;
  tableTop.castShadow = tableTop.receiveShadow = true;
  banquetGroup.add(tableTop);
  for (const [lx, lz] of [[-0.38, -0.24], [0.38, -0.24], [-0.38, 0.24], [0.38, 0.24]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.045), tableMat);
    leg.position.set(lx, 0.17, lz);
    leg.castShadow = true;
    banquetGroup.add(leg);
  }
  const dishSlotsGroup = new THREE.Group();
  dishSlotsGroup.position.y = 0.362;
  banquetGroup.add(dishSlotsGroup);

  const qinghuaPlateMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  applyCustomMap(qinghuaPlateMat, 'map', 'plate_qinghua_slimshi.jpg', { repeat: [1, 1], srgb: true, clampEdge: true });
  const plateDiscGeo = planarDiscGeo(0.135, 36);

  // Pond water surface
  const pondWaterGeo = new THREE.CircleGeometry(POND.rx + 0.08, 48);
  pondWaterGeo.rotateX(-Math.PI / 2);
  pondWaterGeo.scale(1, 1, (POND.rz + 0.06) / (POND.rx + 0.08));
  const pondSurface = new THREE.Mesh(
    pondWaterGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0x367a6c, roughness: 0.06, transmission: 0, transparent: true, opacity: 0.42,
      clearcoat: 1, normalMap: tex('water_normal_slimshi.jpg', { srgb: false, repeat: 3 }), depthWrite: false
    })
  );
  pondSurface.position.y = POND.yTop - 0.02;
  pondSurface.renderOrder = 8;
  pondGroup.add(pondSurface);

  // ---- B1: Freshwater Jiangnan Koi Pond Decor ('fresh') ----
  const freshPondDecor = new THREE.Group();
  pondGroup.add(freshPondDecor);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (a > 0.25 && a < 1.15) continue;
    const rk = new THREE.Mesh(rockGeometry(120 + i, 2), mossRockMat);
    const s = 0.15 + (i % 3) * 0.06;
    rk.scale.set(s * 1.2, s * 0.82, s);
    // Placed outside POND.rx + 0.15 so boulders never intrude into the swimming basin
    rk.position.set(Math.cos(a) * (POND.rx + 0.15), POND.yTop + 0.05, Math.sin(a) * (POND.rz + 0.15));
    rk.rotation.y = a + i;
    rk.castShadow = rk.receiveShadow = true;
    freshPondDecor.add(rk);
  }

  const padMat = new THREE.MeshStandardMaterial({ color: 0x366e38, roughness: 0.65, side: THREE.DoubleSide });
  const lotusSpots = [[-1.32, -0.64, 0.22, 0.4, true], [-1.08, -0.80, 0.16, 2.1, false], [1.14, -0.68, 0.20, -1.2, true], [-1.46, -0.40, 0.15, 1.5, false]];
  for (const [lx, lz, lr, rot, hasFlower] of lotusSpots) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(lr, 24, 0.12, Math.PI * 1.92), padMat);
    pad.rotation.set(-Math.PI / 2, 0, rot);
    pad.position.set(lx, POND.yTop - 0.012, lz);
    freshPondDecor.add(pad);
    if (hasFlower) {
      const fl = buildLotusBlossom(lx < 0 ? 0xf7b8cc : 0xfff0f5);
      fl.position.set(lx + 0.02, POND.yTop - 0.01, lz + 0.02);
      freshPondDecor.add(fl);
    }
  }

  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-1.75, POND.yTop + 0.06, -1.18);
  const lanPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.10, 0.52, 8), stoneMat);
  lanPost.position.y = 0.26;
  const lanBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.22), new THREE.MeshBasicMaterial({ color: 0xffcf7c }));
  lanBox.position.y = 0.60;
  const lanRoof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 6), stoneMat);
  lanRoof.position.y = 0.78;
  lanternGroup.add(lanPost, lanBox, lanRoof);
  freshPondDecor.add(lanternGroup);

  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x4b6e3c, roughness: 0.58 });
  for (let i = -8; i <= 8; i++) {
    const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.8 + (Math.abs(i) % 3) * 0.4, 8), bambooMat);
    culm.position.set(i * 0.34, POND.yTop + 1.35, -1.95 - (i % 2) * 0.14);
    culm.rotation.z = Math.sin(i * 1.7) * 0.05;
    freshPondDecor.add(culm);
  }

  // ---- B2: Saltwater Basalt Reef Tidal Pool Decor ('salt') ----
  const saltPondDecor = new THREE.Group();
  saltPondDecor.visible = false;
  pondGroup.add(saltPondDecor);

  // Craggy dark sea-eroded basalt rim boulders
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    if (a > 0.24 && a < 1.16) continue;
    const rk = new THREE.Mesh(rockGeometry(210 + i, 2), basaltRockMat);
    const s = 0.17 + (i % 4) * 0.065;
    rk.scale.set(s * 1.18, s * (0.95 + (i % 3) * 0.28), s * 1.12);
    rk.position.set(Math.cos(a) * (POND.rx + 0.17), POND.yTop + 0.07, Math.sin(a) * (POND.rz + 0.17));
    rk.rotation.set((i % 3) * 0.08, a + i * 0.9, 0);
    rk.castShadow = rk.receiveShadow = true;
    saltPondDecor.add(rk);
  }

  // Seabed coral reef outcrops, staghorn corals, sea star & swaying kelp ribbons
  const bedY = POND.yTop - POND.depth;
  const reefPockets = [
    [-1.05, -0.46, 0xe86b7e, 0xffb8c6, 1.18],
    [-0.42, -0.62, 0xf08c42, 0xffd28e, 1.05],
    [0.54, -0.54, 0x8d6de4, 0xd8c2ff, 1.12],
    [1.06, -0.28, 0xe4608a, 0xffbdd2, 0.98],
    [-0.78, 0.44, 0xdc9a3c, 0xffe49c, 0.92],
    [0.32, 0.52, 0x52a8b8, 0xa8f0ff, 0.95]
  ];
  reefPockets.forEach(([rx, rz, c1, c2, sc], idx) => {
    const baseRock = new THREE.Mesh(rockGeometry(260 + idx, 2), idx % 2 === 0 ? corallineRockMat : basaltRockMat);
    baseRock.scale.set(0.16 * sc, 0.07 * sc, 0.14 * sc);
    baseRock.position.set(rx, bedY + 0.035, rz);
    baseRock.rotation.y = idx * 1.3;
    baseRock.receiveShadow = true;
    saltPondDecor.add(baseRock);

    const coral = buildCoralCluster(40 + idx, c1, c2, 0.85 * sc);
    coral.position.set(rx, bedY + 0.04, rz);
    saltPondDecor.add(coral);
  });

  // Underwater swaying ocean kelp fronds on the tidal floor
  const pondKelpClump = bladeClump({ seed: 47, blades: 18, radius: 0.12, hMin: 0.24, hMax: 0.50, wBase: 0.024, lean: 0.34, segs: 6, green: [0.12, 0.36, 0.28], tip: [0.44, 0.56, 0.18], dryShare: 0 });
  saltPondDecor.add(scatterInstances(pondKelpClump, kelpMat.mat, kelpMat.depth, [
    { x: -1.28, y: bedY + 0.02, z: -0.34, s: 1.05 },
    { x: -0.68, y: bedY + 0.02, z: -0.68, s: 0.95 },
    { x: 0.08, y: bedY + 0.02, z: -0.72, s: 1.08 },
    { x: 0.88, y: bedY + 0.02, z: -0.52, s: 0.92 },
    { x: -1.12, y: bedY + 0.02, z: 0.38, s: 0.88 }
  ]));

  // Coastal basalt beacon lantern & weathered harbor timber bollards along back edge
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(-1.78, POND.yTop + 0.06, -1.18);
  const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.48, 7), basaltRockMat);
  bBase.position.y = 0.24;
  const bLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.22, 8), new THREE.MeshBasicMaterial({ color: 0xaee6ff }));
  bLamp.position.y = 0.58;
  const bCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 7), basaltRockMat);
  bCap.position.y = 0.75;
  beaconGroup.add(bBase, bLamp, bCap);
  saltPondDecor.add(beaconGroup);

  for (let i = -4; i <= 4; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.72 + (Math.abs(i) % 2) * 0.14, 8), deckMat);
    post.position.set(i * 0.72, POND.yTop + 0.38, -1.96 - (Math.abs(i) % 2) * 0.10);
    post.castShadow = post.receiveShadow = true;
    saltPondDecor.add(post);
  }

  /* ======================================================================
     SHARED FISH, GUARDIAN SHELL, FEEDING PELLETS & CAMERA WALK-IN STATE
     ====================================================================== */
  const fishGroup = new THREE.Group();
  root.add(fishGroup);

  const shellMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uTime: SHARED.uTime, uCol: { value: new THREE.Color(0xffe2a0) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vP = position;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
        float band = 0.5 + 0.5 * sin(vP.y * 18.0 - uTime * 1.6);
        gl_FragColor = vec4(uCol, f * (0.32 + 0.12 * band)); }`
  });
  const shellGeo = new THREE.SphereGeometry(1, 32, 18);
  shellGeo.userData.shared = true;

  // Interactive feeding pellets
  const PELLET_MAX = 20;
  const pelletGeo = new THREE.SphereGeometry(0.011, 8, 6);
  pelletGeo.userData.shared = true;
  const pelletMat = new THREE.MeshStandardMaterial({ color: 0xd99838, roughness: 0.55 });
  const pellets = [];
  for (let i = 0; i < PELLET_MAX; i++) {
    const pm = new THREE.Mesh(pelletGeo, pelletMat);
    pm.visible = false;
    root.add(pm);
    pellets.push({ mesh: pm, active: false, pos: new THREE.Vector3(), vy: 0, life: 0 });
  }

  const camTarget = new THREE.Vector3(0.75, TANK.y + TANK.h * 0.42, 0);
  const desiredTarget = new THREE.Vector3().copy(camTarget);
  const walkIn = { active: false, elapsed: 0, duration: 1.0, snap: false };
  let _active = false;

  const aq = {
    scene, camera, sceneMode: 'tank', waterType: 'fresh',
    fish: [], allItems: [], shiba: null, focused: null,
    yaw: 0.12, pitch: 0.12, dist: 3.9, t: 0, _waterLocked: false
  };

  Object.defineProperty(aq, 'active', {
    enumerable: true,
    get: () => _active,
    set: (v) => {
      const next = !!v;
      const opening = next && !_active;
      _active = next;
      if (!next) aq._waterLocked = false;
      if (opening) aq.playWalkIn(1.0);
    }
  });

  function applyEnvironment() {
    const isPond = aq.sceneMode === 'pond';
    const isSalt = aq.waterType === 'salt';
    tankGroup.visible = !isPond;
    pondGroup.visible = isPond;
    tankLight.visible = !isPond;

    // Toggle fresh vs salt sub-scenes
    freshPondDecor.visible = !isSalt;
    saltPondDecor.visible = isSalt;
    freshTankDecor.visible = !isSalt;
    saltTankDecor.visible = isSalt;

    // Switch substrate & rim materials
    patio.material = isSalt ? saltPatioMat : stoneMat;
    pondBed.material = isSalt ? coralSandMat : sandMat;
    sand.material = isSalt ? coralSandMat : sandMat;

    // Water colors
    pondSurface.material.color.setHex(isSalt ? 0x166fa8 : 0x367a6c);
    pondSurface.material.opacity = isSalt ? 0.38 : 0.42;
    waterBox.material.color.setHex(isSalt ? 0x2886d2 : 0x6ec4bc);
    tankSurface.material.color.setHex(isSalt ? 0x9ed8ff : 0xc2ece8);
    bgMuralMat.color.setHex(muralLoaded ? (isSalt ? 0x7cb8ee : 0xd8ece8) : (isSalt ? 0x16385c : 0x264844));
    tankLight.color.setHex(isSalt ? 0x86d0ff : 0xbceaff);

    if (isPond) {
      scene.background.setHex(isSalt ? 0x0b1928 : 0x101c20);
      lamp.position.set(-1.75, POND.yTop + 0.72, -1.18);
      lamp.color.setHex(isSalt ? 0x9ad8ff : 0xffbe68);
      lamp.intensity = isSalt ? 5.6 : 6.2;
      sun.color.setHex(isSalt ? 0xeaf4ff : 0xffe8cc);
      sun.intensity = isSalt ? 1.85 : 1.65;
      hemi.color.setHex(isSalt ? 0xb8dcff : 0xcfdce6);
      hemi.intensity = isSalt ? 0.88 : 0.78;
      if (aq.shiba) { aq.shiba.group.position.set(-1.35, POND.yTop + 0.08, 1.25); aq.shiba.group.rotation.y = 0.5; }
    } else {
      scene.background.setHex(isSalt ? 0x101620 : 0x161412);
      lamp.position.set(2.4, 1.95, 1.25);
      lamp.color.setHex(0xffb46e);
      lamp.intensity = 5.2;
      sun.color.setHex(0xffe8cc);
      sun.intensity = 2.1;
      hemi.color.setHex(0xcfdce6);
      hemi.intensity = 0.6;
      if (aq.shiba) { aq.shiba.group.position.set(1.85, 0, 0.9); aq.shiba.group.rotation.y = -0.6; }
    }
  }

  aq.playWalkIn = (duration = 1.0) => {
    walkIn.active = true;
    walkIn.elapsed = 0;
    walkIn.duration = clamp(Number(duration) || 1.0, 0.3, 2.5);
    walkIn.snap = true;
  };

  aq.open = (mode = aq.sceneMode, waterType = null) => {
    if (mode) aq.setSceneMode(mode);
    if (waterType === 'fresh' || waterType === 'salt') aq.setWaterType(waterType, { walkIn: false });
    aq.active = true;
    aq.playWalkIn(1.0);
    return aq;
  };

  aq.countsByZone = (items = aq.allItems) => {
    let pondFresh = 0, pondSalt = 0, tankFresh = 0, tankSalt = 0;
    for (const c of (items || [])) {
      if (!c) continue;
      const spId = c.kind === 'fish' ? c.id : (!c.kind && c.species ? c.species : null);
      if (!spId || !SPECIES[spId]) continue;
      const salt = isSaltwaterFish(spId);
      if (c.guarded) {
        if (salt) tankSalt++; else tankFresh++;
      } else {
        if (salt) pondSalt++; else pondFresh++;
      }
    }
    return {
      pondFresh, pondSalt, pondTotal: pondFresh + pondSalt,
      tankFresh, tankSalt, tankTotal: tankFresh + tankSalt
    };
  };

  aq.setSceneMode = (mode) => {
    const next = mode === 'pond' ? 'pond' : 'tank';
    const changed = next !== aq.sceneMode;
    aq.sceneMode = next;
    aq.focused = null;
    if (next === 'pond') { aq.yaw = 0.22; aq.pitch = 0.52; aq.dist = 4.55; }
    else { aq.yaw = 0.12; aq.pitch = 0.12; aq.dist = 3.9; }
    // Smart salinity auto-match: if the newly entered room (pond vs indoor tank) only has fish in the other salinity, show them!
    const zc = aq.countsByZone();
    const curHas = next === 'tank'
      ? (aq.waterType === 'salt' ? zc.tankSalt : zc.tankFresh)
      : (aq.waterType === 'salt' ? zc.pondSalt : zc.pondFresh);
    const otherHas = next === 'tank'
      ? (aq.waterType === 'salt' ? zc.tankFresh : zc.tankSalt)
      : (aq.waterType === 'salt' ? zc.pondFresh : zc.pondSalt);
    if (curHas === 0 && otherHas > 0) {
      aq.waterType = aq.waterType === 'salt' ? 'fresh' : 'salt';
    }
    applyEnvironment();
    rebuildFishModels();
    if (changed && _active) aq.playWalkIn(1.0);
    return aq.sceneMode;
  };
  aq.getSceneMode = () => aq.sceneMode;

  aq.countsByWater = (items = aq.allItems) => {
    const wantTank = aq.sceneMode === 'tank';
    let fresh = 0, salt = 0;
    for (const c of (items || [])) {
      if (!c) continue;
      if (Boolean(c.guarded) !== wantTank) continue;
      const spId = c.kind === 'fish' ? c.id : (!c.kind && c.species ? c.species : null);
      if (!spId || !SPECIES[spId]) continue;
      if (isSaltwaterFish(spId)) salt++;
      else fresh++;
    }
    return { fresh, salt };
  };

  function rebuildFishModels() {
    aq.focused = null;
    for (const p of pellets) { p.active = false; p.mesh.visible = false; }
    aq.fish.forEach((f) => {
      fishGroup.remove(f.model.group);
      if (f.shell) fishGroup.remove(f.shell);
      if (f.model.dispose) f.model.dispose();
    });
    aq.fish = [];
    if (aq.shiba) { root.remove(aq.shiba.group); disposeTree(aq.shiba.group); aq.shiba = null; }

    const wantSalt = aq.waterType === 'salt';
    const wantGuarded = aq.sceneMode === 'tank';
    const filteredFish = (aq.allItems || []).filter(
      (c) => c && c.kind === 'fish' && SPECIES[c.id] && Boolean(c.guarded) === wantGuarded && isSaltwaterFish(c.id) === wantSalt
    );
    const nFish = Math.min(MAX_SHOWN, filteredFish.length);
    const crowd = nFish > 5 ? Math.sqrt(5 / nFish) : 1;

    for (const c of (aq.allItems || [])) {
      if (!c) continue;
      if (c.kind === 'shiba') {
        if (!wantGuarded && !aq.shiba) {
          aq.shiba = buildShiba();
          aq.shiba.group.scale.setScalar(0.9);
          root.add(aq.shiba.group);
          applyEnvironment();
        }
        continue;
      }
      if (c.kind !== 'fish' || !SPECIES[c.id]) continue;
      if (Boolean(c.guarded) !== wantGuarded || isSaltwaterFish(c.id) !== wantSalt || aq.fish.length >= MAX_SHOWN) continue;
      const model = buildFish(SPECIES[c.id].look, { detail: 0.6 });
      const L = clamp((c.lengthCm / 100) * 1.36, 0.18, 0.52) * crowd;
      model.group.scale.setScalar(L);
      fishGroup.add(model.group);
      model.group.position.set(0, 0, 0); model.group.rotation.set(0, 0, 0); model.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model.group);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const len = Math.max(size.z, L);
      // Protected fish live safely inside the indoor glass tank, so no artificial bubble shell is needed around their body
      const shell = null;
      const k = aq.fish.length;
      const benthic = BOTTOM_DWELLERS.has(c.id);
      aq.fish.push({
        c, model, L, len, shell, size, mid, k, benthic,
        yb: 0.5, lane: 0, dy: 0, dz: 0,
        phase: Math.random() * 6.28, speed: 0.22 + Math.random() * 0.18, wob: Math.random() * 9,
        pos: new THREE.Vector3(), head: new THREE.Vector3(0, 0, 1)
      });
    }
    spread();
  }

  aq.setWaterType = (type, opts = {}) => {
    const next = type === 'salt' ? 'salt' : 'fresh';
    aq._waterLocked = true;
    const changed = next !== aq.waterType;
    aq.waterType = next;
    applyEnvironment();
    if (changed || opts.rebuild) rebuildFishModels();
    if (opts.walkIn !== false) aq.playWalkIn(1.0);
    return aq.waterType;
  };
  aq.getWaterType = () => aq.waterType;

  aq.setDishes = (dishes = []) => {
    while (dishSlotsGroup.children.length) {
      const ch = dishSlotsGroup.children.pop();
      disposeTree(ch);
    }
    const shown = (dishes || []).slice(0, 4);
    const offsets = shown.length <= 1 ? [[0, 0]] : [[-0.22, -0.11], [0.22, -0.11], [-0.22, 0.13], [0.22, 0.13]];
    shown.forEach((d, idx) => {
      const slot = new THREE.Group();
      const [ox, oz] = offsets[idx] || [0, 0];
      slot.position.set(ox, 0, oz);
      const pl = new THREE.Mesh(plateDiscGeo, qinghuaPlateMat);
      pl.castShadow = pl.receiveShadow = true;
      slot.add(pl);
      const sauce = new THREE.Mesh(
        new THREE.CircleGeometry(0.095, 24),
        new THREE.MeshPhysicalMaterial({ color: d.kitchen === 'niuti' ? 0x5c1e0c : 0xc89648, roughness: 0.14, clearcoat: 1, transparent: true, opacity: 0.85 })
      );
      sauce.rotation.x = -Math.PI / 2;
      sauce.position.y = 0.003;
      slot.add(sauce);
      const spLook = d.species && SPECIES[d.species] ? SPECIES[d.species].look : 'crucian';
      const mf = buildFish(spLook, { detail: 0.35 });
      mf.group.scale.setScalar(0.19);
      mf.group.rotation.set(0, 0.3, Math.PI / 2);
      mf.group.position.y = 0.018;
      slot.add(mf.group);
      dishSlotsGroup.add(slot);
    });
  };

  aq.feed = () => {
    const isPond = aq.sceneMode === 'pond';
    const surfY = isPond ? POND.yTop - 0.03 : TANK.y + TANK.h - 0.09;
    const spreadX = isPond ? 0.58 : 0.44;
    const spreadZ = isPond ? 0.38 : 0.18;
    let spawned = 0;
    for (const p of pellets) {
      if (p.active && p.life > 1.5) continue;
      p.active = true;
      p.life = 9.0 + Math.random() * 4.0;
      p.vy = -0.045 - Math.random() * 0.04;
      p.pos.set(rand(-spreadX, spreadX), surfY, rand(-spreadZ, spreadZ));
      p.mesh.position.copy(p.pos);
      p.mesh.visible = true;
      if (++spawned >= 12) break;
    }
    return spawned;
  };

  aq.focusFish = (target) => {
    if (target == null) { aq.focused = null; return null; }
    if (typeof target === 'number') aq.focused = aq.fish[target] || null;
    else aq.focused = aq.fish.find((f) => f === target || f.c === target) || null;
    return aq.focused;
  };

  aq.setOwner = (name) => {
    plaque.visible = !!name;
    if (!name) return;
    const g = plaqueC.getContext('2d');
    g.clearRect(0, 0, 512, 96);
    const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#c9a45c'); gr.addColorStop(1, '#8c6a30');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 96);
    g.strokeStyle = 'rgba(60,40,10,.6)'; g.lineWidth = 4; g.strokeRect(8, 8, 496, 80);
    g.fillStyle = '#2a1c08'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 46;
    const text = String(name);
    do { g.font = `600 ${fs}px "Noto Serif SC", "Songti SC", serif`; fs -= 2; } while (g.measureText(text).width > 460 && fs > 18);
    g.fillText(text, 256, 50);
    plaqueT.needsUpdate = true;
  };

  aq.fill = (items = []) => {
    aq.allItems = Array.isArray(items) ? [...items] : [];
    if (!aq._waterLocked) {
      const counts = aq.countsByWater(aq.allItems);
      if (aq.waterType === 'fresh' && counts.fresh === 0 && counts.salt > 0) aq.waterType = 'salt';
      else if (aq.waterType === 'salt' && counts.salt === 0 && counts.fresh > 0) aq.waterType = 'fresh';
    }
    applyEnvironment();
    rebuildFishModels();
  };

  function spread() {
    const n = aq.fish.length;
    const isPond = aq.sceneMode === 'pond';
    const yLo = isPond ? POND.yTop - POND.depth + 0.22 : TANK.y + 0.24;
    const yHi = isPond ? POND.yTop - 0.13 : TANK.y + TANK.h - 0.13;
    const wallRx = isPond ? POND.rx - 0.14 : TANK.w / 2 - 0.06;
    const wallRz = isPond ? POND.rz - 0.14 : TANK.d / 2 - 0.06;
    const base = Math.random() * 6.28;
    aq.fish.forEach((f, i) => {
      const band = n > 1 ? ((i * 3) % n) / (n - 1) : 0.5;
      f.yb = f.benthic ? 0.10 + band * 0.34 : 0.32 + band * 0.58;
      f.lane = (i % 2 ? 0.035 : -0.035);
      f.phase = base + (i / Math.max(1, n)) * Math.PI * 2;
      f.dy = 0; f.dz = 0;
      const halfSafe = f.len * 0.54 + 0.08;
      const latSafe = Math.max(f.size.x, f.size.y) * 0.55;
      const ax = Math.max(0.16, wallRx - halfSafe - latSafe);
      const az = Math.max(0.05, wallRz - halfSafe - latSafe - Math.abs(f.lane) * (isPond ? 2.0 : 1.0));
      f.pos.set(Math.cos(f.phase) * ax, lerp(yLo + latSafe, yHi - latSafe, f.yb), Math.sin(f.phase) * az);
      f.head.set(-Math.sin(f.phase) * ax, 0, Math.cos(f.phase) * az).normalize();
    });
  }

  const C1 = new THREE.Vector3(), C2 = new THREE.Vector3(), D1 = new THREE.Vector3(), D2 = new THREE.Vector3(), R0 = new THREE.Vector3();
  function closest(p1, q1, p2, q2) {
    D1.subVectors(q1, p1); D2.subVectors(q2, p2); R0.subVectors(p1, p2);
    const a = D1.dot(D1), e = D2.dot(D2), f = D2.dot(R0);
    let s1 = 0, t = 0;
    const c = D1.dot(R0), b = D1.dot(D2), den = a * e - b * b;
    s1 = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
    t = (b * s1 + f) / e;
    if (t < 0) { t = 0; s1 = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s1 = clamp((b - c) / a, 0, 1); }
    C1.copy(p1).addScaledVector(D1, s1); C2.copy(p2).addScaledVector(D2, t);
    return C1.distanceTo(C2);
  }
  const A1 = new THREE.Vector3(), A2 = new THREE.Vector3(), B1 = new THREE.Vector3(), B2 = new THREE.Vector3(), PUSH = new THREE.Vector3();

  aq.update = (dt, inp) => {
    aq.t += dt;
    const isPond = aq.sceneMode === 'pond';

    if (inp) {
      if (inp.down) {
        walkIn.active = false;
        const yawLim = isPond ? 2.4 : 0.92;
        aq.yaw = clamp(aq.yaw - inp.dx * 0.004, -yawLim, yawLim);
        aq.pitch = clamp(aq.pitch + inp.dy * 0.003, isPond ? 0.16 : -0.14, isPond ? 1.05 : 0.52);
      }
      if (Math.abs(inp.wheel) > 0.001) walkIn.active = false;
      aq.dist = clamp(aq.dist + inp.wheel * 0.22, isPond ? 2.4 : 2.1, isPond ? 6.6 : 5.2);
    }

    // Step food pellets
    const floorY = isPond ? POND.yTop - POND.depth + 0.14 : TANK.y + 0.18;
    let livePellets = 0;
    for (const p of pellets) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.mesh.visible = false; continue; }
      if (p.pos.y > floorY) {
        p.pos.y = Math.max(floorY, p.pos.y + p.vy * dt);
        p.pos.x += Math.sin(aq.t * 3 + p.life) * 0.012 * dt;
      }
      p.mesh.position.copy(p.pos);
      livePellets++;
    }

    // Tightened inner stone/glass & vertical depth bounds so fish snouts/tails never clip walls or coral/stone!
    const yLo = isPond ? POND.yTop - POND.depth + 0.21 : TANK.y + 0.23;
    const yHi = isPond ? POND.yTop - 0.12 : TANK.y + TANK.h - 0.13;
    const wallRx = isPond ? POND.rx - 0.14 : TANK.w / 2 - 0.06;
    const wallRz = isPond ? POND.rz - 0.14 : TANK.d / 2 - 0.06;
    const lapRate = isPond ? LAP_POND : LAP_TANK;

    for (const f of aq.fish) {
      const halfSafe = f.len * 0.54 + 0.08 + (f.shell ? 0.025 : 0);
      const latSafe = Math.max(f.size.x, f.size.y) * 0.55 + f.len * 0.07;
      const laneOff = f.lane * (isPond ? 1.8 : 0.8);
      const ax = Math.max(0.18, wallRx - halfSafe - latSafe);
      const az = Math.max(0.05, wallRz - halfSafe - latSafe - Math.abs(laneOff));

      // Check if an active food pellet is nearby
      let bestPellet = null, bestD = 1.35;
      if (livePellets > 0) {
        for (const p of pellets) {
          if (!p.active) continue;
          const d = f.pos.distanceTo(p.pos);
          if (d < bestD) { bestD = d; bestPellet = p; }
        }
      }

      if (bestPellet) {
        V1.subVectors(bestPellet.pos, f.pos);
        const distP = V1.length();
        if (distP < Math.max(0.08, halfSafe * 0.82)) {
          bestPellet.active = false;
          bestPellet.mesh.visible = false;
          f.phase += 0.08;
        } else {
          V1.normalize();
          f.head.lerp(V1, 1 - Math.exp(-dt * 4.5)).normalize();
          f.pos.addScaledVector(f.head, dt * (0.42 + f.speed));
          f.dy = clamp(f.pos.y - (yLo + f.yb * (yHi - yLo)), -0.26, 0.26);
        }
      } else {
        f.phase += dt * lapRate * (1 + 0.10 * Math.sin(aq.t * 0.33 + f.wob));
        const th = f.phase;
        const ySpan = Math.max(0.04, yHi - yLo - 2 * latSafe);
        const ybase = yLo + latSafe + f.yb * ySpan;
        const tx = Math.cos(th) * ax;
        const tz = laneOff + Math.sin(th) * az;
        const ty = ybase + Math.sin(f.phase * 1.3 + f.wob) * 0.025 + f.dy;
        V1.set(-Math.sin(th) * ax, 0, Math.cos(th) * az).normalize();
        f.head.lerp(V1, 1 - Math.exp(-dt * 5)).normalize();
        f.pos.lerp(V0.set(tx, ty, tz), 1 - Math.exp(-dt * 4.2));
      }
    }

    const keepIn = (f) => {
      const halfSafe = f.len * 0.54 + 0.08 + (f.shell ? 0.025 : 0);
      const latSafe = Math.max(f.size.x, f.size.y) * 0.56 + f.len * 0.07;
      if (isPond) {
        // 1) Center safe ellipse accounting for full fish half-length (len * 0.54 + 0.08)
        const mx = Math.max(0.18, POND.rx - 0.12 - halfSafe);
        const mz = Math.max(0.14, POND.rz - 0.12 - halfSafe);
        const q = (f.pos.x * f.pos.x) / (mx * mx) + (f.pos.z * f.pos.z) / (mz * mz);
        if (q > 1) {
          const inv = 1 / Math.sqrt(q);
          f.pos.x *= inv;
          f.pos.z *= inv;
        }
        // 2) Exact snout & tail-tip check against inner stone bevel so oriented body never grazes rim
        const erx = Math.max(0.35, wallRx - latSafe);
        const erz = Math.max(0.30, wallRz - latSafe);
        for (const sgn of [1, -1]) {
          const ex = f.pos.x + f.head.x * halfSafe * sgn;
          const ez = f.pos.z + f.head.z * halfSafe * sgn;
          const qe = (ex * ex) / (erx * erx) + (ez * ez) / (erz * erz);
          if (qe > 1) {
            const k = 1 / Math.sqrt(qe);
            f.pos.x -= ex * (1 - k);
            f.pos.z -= ez * (1 - k);
            if (sgn > 0) {
              // Gently steer snout tangent along the stone curve
              V1.set(-ez / erz, 0, ex / erx);
              if (V1.dot(f.head) < 0) V1.negate();
              if (V1.lengthSq() > 1e-6) f.head.lerp(V1.normalize(), 0.25).normalize();
            }
          }
        }
      } else {
        const ex = Math.abs(f.head.x) * halfSafe + latSafe;
        const ez = Math.abs(f.head.z) * halfSafe + latSafe;
        const limX = Math.max(0, wallXSafe(wallRx, ex));
        const limZ = Math.max(0, wallXSafe(wallRz, ez));
        f.pos.x = clamp(f.pos.x, -limX, limX);
        f.pos.z = clamp(f.pos.z, -limZ, limZ);
      }
      const vertSafe = f.size.y * 0.56 + Math.abs(f.head.y * 0.4) * halfSafe + 0.025;
      const minY = yLo + vertSafe, maxY = yHi - vertSafe;
      f.pos.y = minY < maxY ? clamp(f.pos.y, minY, maxY) : (yLo + yHi) * 0.5;
    };

    aq.fish.forEach(keepIn);
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < aq.fish.length; i++) {
        const a = aq.fish[i];
        A1.copy(a.pos).addScaledVector(a.head, a.len * 0.46); A2.copy(a.pos).addScaledVector(a.head, -a.len * 0.46);
        for (let j = i + 1; j < aq.fish.length; j++) {
          const b = aq.fish[j];
          B1.copy(b.pos).addScaledVector(b.head, b.len * 0.46); B2.copy(b.pos).addScaledVector(b.head, -b.len * 0.46);
          const need = Math.max(a.size.x, a.size.y) / 2 + Math.max(b.size.x, b.size.y) / 2 + 0.02;
          const d = closest(A1, A2, B1, B2);
          if (d >= need) continue;
          PUSH.subVectors(C1, C2); PUSH.x *= 0.5;
          if (PUSH.lengthSq() < 1e-8) PUSH.set(0, a.yb >= b.yb ? 1 : -1, 0);
          PUSH.y *= 1.8; PUSH.normalize().multiplyScalar((need - d) / 2 + 0.002);
          a.pos.add(PUSH); a.dy += PUSH.y * 0.4; a.dz += PUSH.z * 0.4;
          b.pos.sub(PUSH); b.dy -= PUSH.y * 0.4; b.dz -= PUSH.z * 0.4;
          keepIn(a); keepIn(b);
        }
      }
    }

    for (const f of aq.fish) {
      f.dy *= 1 - Math.min(1, dt * 0.35); f.dz *= 1 - Math.min(1, dt * 0.35);
      const g = f.model.group;
      g.position.copy(f.pos).sub(V0.copy(f.mid));
      g.lookAt(g.position.x + f.head.x, g.position.y + f.head.y * 0.4, g.position.z + f.head.z);
      g.position.copy(f.pos).sub(V0.copy(f.mid).applyQuaternion(g.quaternion));
      const turning = 1 - Math.abs(f.head.x);
      f.model.animate(aq.t + f.wob, { speed: 0.65 + turning * 0.72 + (livePellets ? 0.5 : 0), bend: turning * 0.20 * Math.sign(Math.sin(f.phase)) });
      if (f.shell) {
        f.shell.quaternion.copy(g.quaternion);
        f.shell.position.copy(f.pos);
      }
    }

    // Camera framing + gentle 1.0s first-person stroll toward the pond/tank edge
    const tall = engine.height > engine.width * 1.05;
    const vis = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let useDist = aq.dist;
    if (aq.focused && aq.fish.includes(aq.focused)) {
      desiredTarget.copy(aq.focused.pos);
      if (!tall) desiredTarget.x += 0.22;
      useDist = clamp(aq.focused.L * 3.2 + 0.85, 1.15, 2.4);
    } else if (isPond) {
      useDist = tall ? Math.max(aq.dist, 4.8) : aq.dist;
      desiredTarget.set(tall ? 0 : 0.65, POND.yTop - 0.15, 0);
    } else {
      useDist = tall ? Math.max(aq.dist, (TANK.w + 0.3) / (vis * engine.width / engine.height)) : aq.dist;
      if (tall) desiredTarget.set(0, TANK.y + TANK.h + 0.05 - 0.4 * vis * useDist, 0);
      else desiredTarget.set(0.75, TANK.y + TANK.h * 0.42, 0);
    }

    if (walkIn.snap) {
      camTarget.copy(desiredTarget);
      walkIn.snap = false;
    } else {
      camTarget.lerp(desiredTarget, 1 - Math.exp(-dt * 5.5));
    }

    let walkDistOff = 0, walkPitchOff = 0, walkYawOff = 0, bobY = 0, bobX = 0;
    if (walkIn.active && !aq.focused) {
      walkIn.elapsed += Math.min(dt, 0.06);
      const u = clamp(walkIn.elapsed / walkIn.duration, 0, 1);
      if (u >= 1) walkIn.active = false;
      const env = Math.pow(1 - u, 3);
      walkDistOff = (isPond ? 1.55 : 1.20) * env;
      walkPitchOff = (isPond ? -0.18 : 0.06) * env;
      walkYawOff = -0.12 * env;
      const stride = Math.sin(u * Math.PI * 4) * (1 - u);
      bobY = Math.abs(stride) * 0.032;
      bobX = stride * 0.016;
    }

    const effYaw = aq.yaw + walkYawOff;
    const effPitch = clamp(aq.pitch + walkPitchOff, -0.25, 1.15);
    const effDist = useDist + walkDistOff;
    const horizDist = Math.cos(effPitch) * effDist;
    camera.position.set(
      camTarget.x + Math.sin(effYaw) * horizDist + bobX,
      camTarget.y + Math.sin(effPitch) * effDist + bobY,
      camTarget.z + Math.cos(effYaw) * horizDist
    );
    camera.lookAt(camTarget);
    camera.aspect = engine.width / engine.height;
    camera.updateProjectionMatrix();

    if (aq.shiba) aq.shiba.animate(aq.t);
    if (!isPond) {
      for (let i = 0; i < BN; i++) {
        const b = B[i];
        b.y += b.v * dt;
        if (b.y > TANK.y + TANK.h - 0.08) {
          b.y = TANK.y + 0.06;
          b.x = b.x0 + rand(-0.025, 0.025);
          b.z = b.z0 + rand(-0.025, 0.025);
        }
        bpos[i * 3] = b.x + Math.sin(aq.t * 6 + i) * 0.006;
        bpos[i * 3 + 1] = b.y;
        bpos[i * 3 + 2] = b.z;
      }
      bGeo.attributes.position.needsUpdate = true;
      tankSurface.material.normalMap.offset.set(aq.t * 0.02, aq.t * 0.015);
    } else {
      pondSurface.material.normalMap.offset.set(aq.t * 0.016, -aq.t * 0.012);
    }
  };

  const ray = new THREE.Raycaster();
  aq.pick = (nx, ny) => {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    let best = null, bd = 1e9;
    for (const f of aq.fish) {
      const d = ray.ray.distanceToPoint(f.pos);
      if (d < f.size.z * 0.55 && d < bd) { bd = d; best = f; }
    }
    return best;
  };

  applyEnvironment();
  return aq;
}

function wallXSafe(wallHalf, fishExtent) {
  return wallHalf > fishExtent ? wallHalf - fishExtent : 0;
}
