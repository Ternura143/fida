/* The home aquarium & private courtyard fishpond: dual-scene showcase for kept fish.
   - 'tank' mode: Indoor Takashi Amano nature aquascape gallery tank (Seiryu stone, sculpted
     driftwood, swaying Vallisneria, dual airstone micro-bubbles, live caustics).
   - 'pond' mode: Backyard Jiangnan courtyard koi/trophy fishpond (chiselled bluestone rim,
     mossy rocks, bamboo fence, warm stone lantern, lotus pads, and a waterside hinoki banquet
     table displaying steamed/braised dishes set out for visiting friends).
   Supports interactive pellet feeding (aq.feed()), close-up fish tracking (aq.focusFish()),
   and turn-radius-safe capsule containment so snouts/tails never clip glass or stone. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tex, clamp, damp, lerp, rand } from './core_slimshi.js';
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

export function createAquarium(engine) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161412);
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 80);
  const root = new THREE.Group();
  scene.add(root);

  // Shared lights adjusted cleanly between indoor tank and outdoor courtyard pond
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

  /* ======================================================================
     SCENE A: INDOOR NATURE AQUASCAPE GALLERY TANK ('tank')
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

  // Back-wall Takashi Amano deep aquascape mural inside tank back glass
  const bgMuralMat = new THREE.MeshBasicMaterial({ color: 0x264844 });
  applyCustomMap(bgMuralMat, 'map', 'aquarium_rock_root_bg_slimshi.jpg', {
    repeat: [1, 1], srgb: true, clampEdge: true,
    onApply: (m) => { m.color.setHex(0xd8ece8); }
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

  // Riverbed pebble-sand substrate with moving caustics
  const sandMat = new THREE.MeshStandardMaterial({ map: tex('sand_albedo_slimshi.jpg', { repeat: 0.6 }), roughness: 0.92 });
  applyCustomMap(sandMat, 'map', 'riverbed_pebbles_sand_slimshi.jpg', { repeat: [2.4, 1.1], srgb: true });
  sandMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uCaustic = SHARED.uCaustic;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime; uniform sampler2D uCaustic;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float c1 = texture2D(uCaustic, vWp.xz * 1.35 + vec2(uTime * 0.04, uTime * 0.03)).r;
        float c2 = texture2D(uCaustic, vWp.xz * 1.12 - vec2(uTime * 0.03, -uTime * 0.022)).r;
        diffuseColor.rgb += vec3(0.58, 0.88, 0.86) * smoothstep(0.12, 0.88, min(c1, c2)) * 0.38;`);
  };
  sandMat.customProgramCacheKey = () => 'aq-caustic-sand-r1';

  const sandGeo = new THREE.PlaneGeometry(TANK.w - 0.02, TANK.d - 0.02, 44, 18);
  const sp = sandGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    sp.setZ(i, Math.sin(sp.getX(i) * 2.8) * 0.022 + (sp.getY(i) + TANK.d / 2) * 0.11);
  }
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.rotation.x = -Math.PI / 2; sand.position.y = TANK.y + 0.04; sand.receiveShadow = true;
  tankGroup.add(sand);

  // Mossy Seiryu rocks + sculpted branching driftwood + lush Vallisneria & Anubias
  const mossRockMat = rockMaterial(0x8c9288);
  applyCustomMap(mossRockMat, 'map', 'wet_moss_rock_slimshi.jpg', { repeat: [1.5, 1.5], srgb: true });
  for (let i = 0; i < 8; i++) {
    const rk = new THREE.Mesh(rockGeometry(80 + i, 2), mossRockMat);
    rk.scale.set(0.08 + (i % 3) * 0.04, 0.06 + (i % 2) * 0.04, 0.07 + (i % 3) * 0.03);
    rk.position.set(-0.95 + i * 0.27, TANK.y + 0.07, -0.34 + (i % 2) * 0.14);
    rk.rotation.y = i * 1.1;
    rk.castShadow = rk.receiveShadow = true;
    tankGroup.add(rk);
  }
  const driftwood = buildDriftwoodGroup();
  driftwood.position.y = TANK.y + 0.03;
  tankGroup.add(driftwood);

  const plantMat = foliageMaterial(null, { sway: 0.38, translucency: 0.55, vertexColors: true, roughness: 0.45 });
  const tallPlant = bladeClump({ seed: 11, blades: 22, radius: 0.09, hMin: 0.30, hMax: 0.68, wBase: 0.013, lean: 0.28, segs: 6, green: [0.16, 0.46, 0.22], tip: [0.44, 0.72, 0.32], dryShare: 0 });
  tankGroup.add(scatterInstances(tallPlant, plantMat.mat, plantMat.depth, [
    { x: -1.06, y: TANK.y + 0.05, z: -0.34, s: 1.25 }, { x: -0.84, y: TANK.y + 0.05, z: -0.30, s: 0.95 },
    { x: -0.58, y: TANK.y + 0.05, z: -0.36, s: 1.10 }, { x: 0.18, y: TANK.y + 0.05, z: -0.37, s: 0.85 },
    { x: 0.74, y: TANK.y + 0.05, z: -0.34, s: 1.15 }, { x: 0.98, y: TANK.y + 0.05, z: -0.30, s: 1.32 },
    { x: 1.08, y: TANK.y + 0.05, z: -0.14, s: 0.82 }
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
     SCENE B: BACKYARD PRIVATE COURTYARD FISHPOND & BANQUET TABLE ('pond')
     ====================================================================== */
  const pondGroup = new THREE.Group();
  pondGroup.visible = false;
  root.add(pondGroup);

  // Bluestone courtyard patio with elliptical pond opening (pond basin sits below patio)
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c8286, roughness: 0.82 });
  applyCustomMap(stoneMat, 'map', 'courtyard_bluestone_slab_slimshi.jpg', { repeat: [5, 5], srgb: true });
  const pondBedGeo = new THREE.CircleGeometry(POND.rx + 0.45, 48);
  pondBedGeo.rotateX(-Math.PI / 2);
  pondBedGeo.scale(1, 1, POND.rz / POND.rx);
  const pondBed = new THREE.Mesh(pondBedGeo, sandMat);
  pondBed.position.y = POND.yTop - POND.depth;
  pondBed.receiveShadow = true;
  pondGroup.add(pondBed);

  // Courtyard perimeter stone ring & mossy boulders around the pond rim
  const rimShape = new THREE.Shape();
  rimShape.moveTo(-6, -5); rimShape.lineTo(6, -5); rimShape.lineTo(6, 5); rimShape.lineTo(-6, 5); rimShape.closePath();
  const holePath = new THREE.Path();
  holePath.absellipse(0, 0, POND.rx, POND.rz, 0, Math.PI * 2, false, 0);
  rimShape.holes.push(holePath);
  const patioGeo = new THREE.ExtrudeGeometry(rimShape, { depth: POND.depth + 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 48 });
  patioGeo.rotateX(Math.PI / 2);
  const patio = new THREE.Mesh(patioGeo, stoneMat);
  patio.position.y = POND.yTop + 0.06;
  patio.receiveShadow = patio.castShadow = true;
  pondGroup.add(patio);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (a > 0.25 && a < 1.15) continue; // Leave opening for the wooden waterside deck!
    const rk = new THREE.Mesh(rockGeometry(120 + i, 2), mossRockMat);
    const s = 0.16 + (i % 3) * 0.07;
    rk.scale.set(s * 1.25, s * 0.85, s);
    rk.position.set(Math.cos(a) * (POND.rx + 0.08), POND.yTop + 0.05, Math.sin(a) * (POND.rz + 0.08));
    rk.rotation.y = a + i;
    rk.castShadow = rk.receiveShadow = true;
    pondGroup.add(rk);
  }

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

  // Pond water surface + lotus pads + stone lantern + bamboo backdrop
  const pondWaterGeo = new THREE.CircleGeometry(POND.rx + 0.08, 48);
  pondWaterGeo.rotateX(-Math.PI / 2);
  pondWaterGeo.scale(1, 1, (POND.rz + 0.06) / (POND.rx + 0.08));
  const pondSurface = new THREE.Mesh(
    pondWaterGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0x3b7a6e, roughness: 0.06, transmission: 0, transparent: true, opacity: 0.42,
      clearcoat: 1, normalMap: tex('water_normal_slimshi.jpg', { srgb: false, repeat: 3 }), depthWrite: false
    })
  );
  pondSurface.position.y = POND.yTop - 0.02;
  pondSurface.renderOrder = 8;
  pondGroup.add(pondSurface);

  // Floating lotus leaves
  const padMat = new THREE.MeshStandardMaterial({ color: 0x366e38, roughness: 0.65, side: THREE.DoubleSide });
  for (const [lx, lz, lr, rot] of [[-1.35, -0.68, 0.22, 0.4], [-1.12, -0.84, 0.16, 2.1], [1.18, -0.72, 0.20, -1.2], [-1.52, -0.44, 0.15, 1.5]]) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(lr, 24, 0.12, Math.PI * 1.92), padMat);
    pad.rotation.set(-Math.PI / 2, 0, rot);
    pad.position.set(lx, POND.yTop - 0.012, lz);
    pondGroup.add(pad);
  }

  // Stone lantern + bamboo fence along the back courtyard edge
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-1.75, POND.yTop + 0.06, -1.18);
  const lanPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.10, 0.52, 8), stoneMat);
  lanPost.position.y = 0.26;
  const lanBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.22), new THREE.MeshBasicMaterial({ color: 0xffcf7c }));
  lanBox.position.y = 0.60;
  const lanRoof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 6), stoneMat);
  lanRoof.position.y = 0.78;
  lanternGroup.add(lanPost, lanBox, lanRoof);
  pondGroup.add(lanternGroup);

  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x4b6e3c, roughness: 0.58 });
  for (let i = -8; i <= 8; i++) {
    const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.8 + (Math.abs(i) % 3) * 0.4, 8), bambooMat);
    culm.position.set(i * 0.34, POND.yTop + 1.35, -1.95 - (i % 2) * 0.14);
    culm.rotation.z = Math.sin(i * 1.7) * 0.05;
    pondGroup.add(culm);
  }

  /* ======================================================================
     SHARED FISH, GUARDIAN SHELL, FEEDING PELLETS & CAMERA STATE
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

  // Interactive feeding pellets + water ripple rings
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

  const aq = {
    scene, camera, active: false, sceneMode: 'tank',
    fish: [], shiba: null, focused: null,
    yaw: 0.12, pitch: 0.12, dist: 3.9, t: 0
  };

  function applyLightingForMode(mode) {
    const isPond = mode === 'pond';
    tankGroup.visible = !isPond;
    pondGroup.visible = isPond;
    scene.background.setHex(isPond ? 0x101c20 : 0x161412);
    tankLight.visible = !isPond;
    if (isPond) {
      lamp.position.set(-1.75, POND.yTop + 0.72, -1.18);
      lamp.color.setHex(0xffbe68);
      lamp.intensity = 6.2;
      sun.intensity = 1.65;
      hemi.intensity = 0.78;
      if (aq.shiba) { aq.shiba.group.position.set(-1.35, POND.yTop + 0.08, 1.25); aq.shiba.group.rotation.y = 0.5; }
    } else {
      lamp.position.set(2.4, 1.95, 1.25);
      lamp.color.setHex(0xffb46e);
      lamp.intensity = 5.2;
      sun.intensity = 2.1;
      hemi.intensity = 0.6;
      if (aq.shiba) { aq.shiba.group.position.set(1.85, 0, 0.9); aq.shiba.group.rotation.y = -0.6; }
    }
  }

  aq.setSceneMode = (mode) => {
    const next = mode === 'pond' ? 'pond' : 'tank';
    if (next === aq.sceneMode) return aq.sceneMode;
    aq.sceneMode = next;
    aq.focused = null;
    if (next === 'pond') { aq.yaw = 0.22; aq.pitch = 0.52; aq.dist = 4.55; }
    else { aq.yaw = 0.12; aq.pitch = 0.12; aq.dist = 3.9; }
    applyLightingForMode(next);
    spread();
    return aq.sceneMode;
  };
  aq.getSceneMode = () => aq.sceneMode;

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
    const surfY = isPond ? POND.yTop - 0.02 : TANK.y + TANK.h - 0.08;
    const spreadX = isPond ? 0.65 : 0.48;
    const spreadZ = isPond ? 0.45 : 0.22;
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
    aq.focused = null;
    aq.fish.forEach((f) => {
      fishGroup.remove(f.model.group);
      if (f.shell) fishGroup.remove(f.shell);
      if (f.model.dispose) f.model.dispose();
    });
    aq.fish = [];
    if (aq.shiba) { root.remove(aq.shiba.group); disposeTree(aq.shiba.group); aq.shiba = null; }
    const valid = (items || []).filter((c) => c && c.kind === 'fish' && SPECIES[c.id]);
    const nFish = Math.min(MAX_SHOWN, valid.length);
    const crowd = nFish > 5 ? Math.sqrt(5 / nFish) : 1;
    for (const c of (items || [])) {
      if (!c) continue;
      if (c.kind === 'shiba') {
        if (!aq.shiba) {
          aq.shiba = buildShiba();
          aq.shiba.group.scale.setScalar(0.9);
          root.add(aq.shiba.group);
          applyLightingForMode(aq.sceneMode);
        }
        continue;
      }
      if (c.kind !== 'fish' || !SPECIES[c.id] || aq.fish.length >= MAX_SHOWN) continue;
      const model = buildFish(SPECIES[c.id].look, { detail: 0.6 });
      const L = clamp((c.lengthCm / 100) * 1.45, 0.20, 0.58) * crowd;
      model.group.scale.setScalar(L);
      fishGroup.add(model.group);
      model.group.position.set(0, 0, 0); model.group.rotation.set(0, 0, 0); model.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model.group);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      let shell = null;
      if (c.guarded) {
        shell = new THREE.Mesh(shellGeo, shellMat);
        shell.scale.set(size.x * 0.62 + 0.02, size.y * 0.62 + 0.02, size.z * 0.6 + 0.02);
        shell.userData.mid = mid;
        shell.renderOrder = 11;
        fishGroup.add(shell);
      }
      const k = aq.fish.length;
      const benthic = BOTTOM_DWELLERS.has(c.id);
      aq.fish.push({
        c, model, L, shell, size, mid, k, benthic,
        yb: 0.5, lane: 0, dy: 0, dz: 0,
        phase: Math.random() * 6.28, speed: 0.22 + Math.random() * 0.18, wob: Math.random() * 9,
        pos: new THREE.Vector3(), head: new THREE.Vector3(0, 0, 1)
      });
    }
    spread();
  };

  function spread() {
    const n = aq.fish.length;
    const base = Math.random() * 6.28;
    aq.fish.forEach((f, i) => {
      const band = n > 1 ? ((i * 3) % n) / (n - 1) : 0.5;
      f.yb = f.benthic ? 0.08 + band * 0.36 : 0.30 + band * 0.62;
      f.lane = (i % 2 ? 0.04 : -0.04);
      f.phase = base + (i / Math.max(1, n)) * Math.PI * 2;
      f.dy = 0; f.dz = 0;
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
        const yawLim = isPond ? 2.4 : 0.92;
        aq.yaw = clamp(aq.yaw - inp.dx * 0.004, -yawLim, yawLim);
        aq.pitch = clamp(aq.pitch + inp.dy * 0.003, isPond ? 0.16 : -0.14, isPond ? 1.05 : 0.52);
      }
      aq.dist = clamp(aq.dist + inp.wheel * 0.22, isPond ? 2.4 : 2.1, isPond ? 6.6 : 5.2);
    }

    // Step food pellets
    const floorY = isPond ? POND.yTop - POND.depth + 0.05 : TANK.y + 0.14;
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

    // Water bounds per mode (with turn-safe margin from body half-length so snout/tail never poke out!)
    const yLo = isPond ? POND.yTop - POND.depth + 0.16 : TANK.y + 0.22;
    const yHi = isPond ? POND.yTop - 0.10 : TANK.y + TANK.h - 0.11;
    const xBound = isPond ? POND.rx - 0.12 : TANK.w / 2 - 0.05;
    const zBound = isPond ? POND.rz - 0.12 : TANK.d / 2 - 0.05;
    const lapRate = isPond ? LAP_POND : LAP_TANK;

    for (const f of aq.fish) {
      const half = f.size.z * 0.52, r = Math.max(f.size.x, f.size.y) * 0.52;
      const ax = Math.max(0.18, xBound - half - r * 0.5);
      const az = Math.max(0.06, zBound - half * 0.85 - r * 0.5);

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
        if (distP < Math.max(0.08, half * 0.9)) {
          bestPellet.active = false;
          bestPellet.mesh.visible = false;
          f.phase += 0.08;
        } else {
          V1.normalize();
          f.head.lerp(V1, 1 - Math.exp(-dt * 4.5)).normalize();
          f.pos.addScaledVector(f.head, dt * (0.42 + f.speed));
          f.dy = clamp(f.pos.y - (yLo + f.yb * (yHi - yLo)), -0.35, 0.35);
        }
      } else {
        f.phase += dt * lapRate * (1 + 0.10 * Math.sin(aq.t * 0.33 + f.wob));
        const th = f.phase;
        const ybase = yLo + r + f.yb * Math.max(0.04, yHi - yLo - 2 * r);
        const tx = Math.cos(th) * ax;
        const tz = f.lane * (isPond ? 2.5 : 1) + Math.sin(th) * az;
        const ty = ybase + Math.sin(f.phase * 1.3 + f.wob) * 0.03 + f.dy;
        V1.set(-Math.sin(th) * ax, 0, Math.cos(th) * az).normalize();
        f.head.lerp(V1, 1 - Math.exp(-dt * 5)).normalize();
        f.pos.lerp(V0.set(tx, ty, tz), 1 - Math.exp(-dt * 4.2));
      }
    }

    const keepIn = (f) => {
      const half = f.size.z * 0.54, r = Math.max(f.size.x, f.size.y) * 0.54;
      if (isPond) {
        const mx = Math.max(0.2, POND.rx - half - 0.08);
        const mz = Math.max(0.2, POND.rz - half - 0.08);
        const q = (f.pos.x * f.pos.x) / (mx * mx) + (f.pos.z * f.pos.z) / (mz * mz);
        if (q > 1) {
          const inv = 1 / Math.sqrt(q);
          f.pos.x *= inv; f.pos.z *= inv;
        }
      } else {
        const ex = Math.abs(f.head.x) * half + r, ez = Math.abs(f.head.z) * half + r;
        f.pos.x = clamp(f.pos.x, -(TANK.w / 2 - 0.04) + ex, (TANK.w / 2 - 0.04) - ex);
        f.pos.z = clamp(f.pos.z, -(TANK.d / 2 - 0.04) + ez, (TANK.d / 2 - 0.04) - ez);
      }
      f.pos.y = clamp(f.pos.y, yLo + r, yHi - r);
    };

    aq.fish.forEach(keepIn);
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < aq.fish.length; i++) {
        const a = aq.fish[i];
        A1.copy(a.pos).addScaledVector(a.head, a.size.z * 0.45); A2.copy(a.pos).addScaledVector(a.head, -a.size.z * 0.45);
        for (let j = i + 1; j < aq.fish.length; j++) {
          const b = aq.fish[j];
          B1.copy(b.pos).addScaledVector(b.head, b.size.z * 0.45); B2.copy(b.pos).addScaledVector(b.head, -b.size.z * 0.45);
          const need = Math.max(a.size.x, a.size.y) / 2 + Math.max(b.size.x, b.size.y) / 2 + 0.018;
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
      f.model.animate(aq.t + f.wob, { speed: 0.65 + turning * 0.75 + (livePellets ? 0.5 : 0), bend: turning * 0.24 * Math.sign(Math.sin(f.phase)) });
      if (f.shell) {
        f.shell.quaternion.copy(g.quaternion);
        f.shell.position.copy(f.pos);
      }
    }

    // Camera framing (supports smooth single-fish focus tracking or panoramic room/pond framing)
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
    camTarget.lerp(desiredTarget, 1 - Math.exp(-dt * 5.5));
    const horizDist = Math.cos(aq.pitch) * useDist;
    camera.position.set(
      camTarget.x + Math.sin(aq.yaw) * horizDist,
      camTarget.y + Math.sin(aq.pitch) * useDist,
      camTarget.z + Math.cos(aq.yaw) * horizDist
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
  return aq;
}
