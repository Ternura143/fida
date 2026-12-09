import * as THREE from 'three';
import { bus, clamp, damp, lerp } from './core_slimshi.js';
import { profile, makeFish } from './profile_slimshi.js';
import { SPECIES } from './content_slimshi.js';
import { sfx } from './audio_slimshi.js';
import { hookedModel } from './modes_slimshi.js';
import { HULL } from './boat_slimshi.js';

const TAU = Math.PI * 2;
const BIRD_MAX = 8;
const RING_MAX = 10;
const FLASH_MAX = 14;
const PELAGIC_BONUS_MUL = 2.2;
const BAITBALL_RADIUS = 5.5;

const WALK_CFG = {
  default:   { side: 3.8, front: 0.18, back: 0.62, speed: 1.18, stepLen: 0.72, stepRise: 0.20, foot: 0.18, waterMargin: 0.08, surface: 'gravel' },
  ditch:     { side: 3.8, front: 0.10, back: 0.52, speed: 1.10, stepLen: 0.66, stepRise: 0.18, foot: 0.14, waterMargin: 0.08, surface: 'gravel' },
  reservoir: { side: 6.4, front: 0.14, back: 0.68, speed: 1.22, stepLen: 0.74, stepRise: 0.22, foot: 0.18, waterMargin: 0.08, surface: 'wood' },
  surge:     { side: 4.5, front: 0.14, back: 0.68, speed: 1.20, stepLen: 0.72, stepRise: 0.22, foot: 0.18, waterMargin: 0.08, surface: 'wood' },
  stream:    { side: 3.4, front: 0.18, back: 0.52, speed: 1.16, stepLen: 0.68, stepRise: 0.32, foot: 0.18, waterMargin: -0.18, surface: 'rock' },
  coast:     { side: 4.9, front: 0.18, back: 0.58, speed: 1.16, stepLen: 0.70, stepRise: 0.22, foot: 0.20, waterMargin: 0.10, surface: 'rock' },
  villa:     { side: 4.3, front: 0.14, back: 0.72, speed: 1.16, stepLen: 0.72, stepRise: 0.22, foot: 0.18, waterMargin: 0.08, surface: 'wood' },
  neighbor:  { side: 3.4, front: 0.48, back: 0.52, speed: 1.14, stepLen: 0.70, stepRise: 0.20, foot: 0.18, waterMargin: 0.08, surface: 'wood' },
  ice:       { side: 1.8, front: 0.46, back: 0.78, speed: 0.96, stepLen: 0.60, stepRise: 0.10, foot: 0.20, waterMargin: -0.02, surface: 'snow' },
  harbor:    { side: 1.2, front: 0.12, back: 0.48, speed: 1.12, stepLen: 0.68, stepRise: 0.12, foot: 0.18, waterMargin: 0.12, surface: 'deck' }
};

const HARBOR_CFG = {
  port:  { side: 1.45, front: 0.10, back: 0.42, speed: 1.08, stepLen: 0.66, stepRise: 0.12, foot: 0.18, waterMargin: 0.12, surface: 'deck' },
  stern: { side: 1.25, front: 0.14, back: 0.55, speed: 1.14, stepLen: 0.68, stepRise: 0.12, foot: 0.18, waterMargin: 0.12, surface: 'deck' },
  bow:   { side: 0.95, front: 0.12, back: 0.42, speed: 1.18, stepLen: 0.68, stepRise: 0.12, foot: 0.18, waterMargin: 0.12, surface: 'deck' }
};

const SHORE_SCHOOL = {
  harbor: [
    ['skipjack', 2.0],
    ['yellowtail', 1.7],
    ['mackerel', 1.35],
    ['seabass', 1.0],
    ['bluefin', 0.85]
  ],
  coast: [
    ['mackerel', 2.4],
    ['seabass', 2.0],
    ['yellowtail', 1.25],
    ['skipjack', 0.55],
    ['bluefin', 0.16]
  ]
};

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _walkBase = new THREE.Vector3();
const _candidate = new THREE.Vector3();
const _sample = new THREE.Vector3();
const _probe = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _walkMove = new THREE.Vector3();
const _boilPos = new THREE.Vector3();
const _boilVel = new THREE.Vector3();
const _orbit = new THREE.Vector3();
const _look = new THREE.Vector3();
const _tmpObj = new THREE.Object3D();

function smooth01(v) {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}

function birdGeometry() {
  const g = new THREE.BufferGeometry();
  const positions = [];
  const colors = [];

  function rgb(hex) {
    return [
      ((hex >> 16) & 255) / 255,
      ((hex >> 8) & 255) / 255,
      (hex & 255) / 255
    ];
  }

  function tri(a, b, c, ca, cb = ca, cc = ca) {
    positions.push(
      a[0], a[1], a[2],
      b[0], b[1], b[2],
      c[0], c[1], c[2]
    );
    colors.push(
      ca[0], ca[1], ca[2],
      cb[0], cb[1], cb[2],
      cc[0], cc[1], cc[2]
    );
  }

  function quad(a, b, c, d, ca, cb = ca, cc = cb, cd = ca) {
    tri(a, b, c, ca, cb, cc);
    tri(a, c, d, ca, cc, cd);
  }

  function triMirror(sign, a, b, c, ca, cb = ca, cc = ca) {
    if (sign > 0) tri(a, b, c, ca, cb, cc);
    else tri(a, c, b, ca, cc, cb);
  }

  function quadMirror(sign, a, b, c, d, ca, cb = ca, cc = cb, cd = ca) {
    triMirror(sign, a, b, c, ca, cb, cc);
    triMirror(sign, a, c, d, ca, cc, cd);
  }

  function px(x, y, z) {
    return [x, y, z];
  }

  function sx(sign, x, y, z) {
    return [sign * x, y, z];
  }

  function connectBody(a, b, topColor, sideColor, bellyColor) {
    tri(a.top, b.top, b.left, topColor);
    tri(a.top, b.left, a.left, topColor);
    tri(a.top, a.right, b.right, topColor);
    tri(a.top, b.right, b.top, topColor);
    tri(a.left, b.left, b.bottom, sideColor);
    tri(a.left, b.bottom, a.bottom, bellyColor);
    tri(a.right, a.bottom, b.bottom, bellyColor);
    tri(a.right, b.bottom, b.right, sideColor);
  }

  const BODY = rgb(0xf7f6f1);
  const BELLY = rgb(0xf0f1ee);
  const MANTLE = rgb(0x9aa7b4);
  const TIP = rgb(0x27303a);
  const BEAK = rgb(0xe6a328);

  const head0 = {
    top: px(0.0, 0.034, 0.28),
    left: px(-0.032, 0.012, 0.25),
    right: px(0.032, 0.012, 0.25),
    bottom: px(0.0, -0.016, 0.24)
  };
  const head1 = {
    top: px(0.0, 0.048, 0.18),
    left: px(-0.052, 0.026, 0.16),
    right: px(0.052, 0.026, 0.16),
    bottom: px(0.0, -0.028, 0.15)
  };
  const chest = {
    top: px(0.0, 0.062, 0.08),
    left: px(-0.096, 0.016, 0.06),
    right: px(0.096, 0.016, 0.06),
    bottom: px(0.0, -0.076, 0.04)
  };
  const mid = {
    top: px(0.0, 0.052, -0.04),
    left: px(-0.108, 0.010, -0.04),
    right: px(0.108, 0.010, -0.04),
    bottom: px(0.0, -0.082, -0.03)
  };
  const hip = {
    top: px(0.0, 0.028, -0.18),
    left: px(-0.072, 0.000, -0.18),
    right: px(0.072, 0.000, -0.18),
    bottom: px(0.0, -0.052, -0.16)
  };
  const tail0 = {
    top: px(0.0, 0.010, -0.28),
    left: px(-0.036, -0.002, -0.27),
    right: px(0.036, -0.002, -0.27),
    bottom: px(0.0, -0.024, -0.25)
  };

  tri(head0.top, head0.right, head0.left, BODY);
  tri(head0.left, head0.right, head0.bottom, BELLY);
  connectBody(head0, head1, BODY, BODY, BELLY);
  connectBody(head1, chest, BODY, BODY, BELLY);
  connectBody(chest, mid, BODY, BODY, BELLY);
  connectBody(mid, hip, BODY, BODY, BELLY);
  connectBody(hip, tail0, BODY, BODY, BELLY);

  const beakTip = px(0.0, 0.010, 0.42);
  const beakL = px(-0.024, 0.015, 0.30);
  const beakR = px(0.024, 0.015, 0.30);
  const beakB = px(0.0, -0.003, 0.29);
  tri(beakTip, beakR, beakL, BEAK);
  tri(beakTip, beakB, beakR, BEAK);
  tri(beakTip, beakL, beakB, BEAK);
  tri(beakL, beakR, beakB, BEAK);

  const tailTipL = px(-0.185, 0.000, -0.43);
  const tailTipR = px(0.185, 0.000, -0.43);
  const tailNotchU = px(0.0, -0.002, -0.36);
  const tailNotchD = px(0.0, -0.015, -0.37);
  tri(tail0.top, tail0.left, tailTipL, BODY);
  tri(tail0.top, tailTipL, tailNotchU, BODY);
  tri(tail0.top, tailNotchU, tailTipR, BODY);
  tri(tail0.top, tailTipR, tail0.right, BODY);
  tri(tail0.left, tail0.bottom, tailTipL, BELLY);
  tri(tailTipL, tail0.bottom, tailNotchD, BELLY);
  tri(tail0.bottom, tailTipR, tailNotchD, BELLY);
  tri(tail0.bottom, tail0.right, tailTipR, BELLY);

  function addWing(sign) {
    const rootLeadTop = sx(sign, 0.11, -0.010, 0.07);
    const rootLeadBot = sx(sign, 0.11, -0.030, 0.07);
    const rootTrailTop = sx(sign, 0.17, 0.000, -0.05);
    const rootTrailBot = sx(sign, 0.17, -0.020, -0.05);
    const wristLeadTop = sx(sign, 0.40, 0.080, 0.00);
    const wristLeadBot = sx(sign, 0.40, 0.050, -0.01);
    const wristTrailTop = sx(sign, 0.50, 0.044, -0.15);
    const wristTrailBot = sx(sign, 0.50, 0.020, -0.16);
    const tipLeadTop = sx(sign, 0.74, 0.030, -0.18);
    const tipLeadBot = sx(sign, 0.74, 0.010, -0.19);
    const tipTrailTop = sx(sign, 0.88, 0.002, -0.30);
    const tipTrailBot = sx(sign, 0.88, -0.016, -0.31);
    const primaryTop = sx(sign, 0.98, -0.004, -0.35);
    const primaryBot = sx(sign, 0.98, -0.020, -0.36);

    quadMirror(sign, rootLeadTop, wristLeadTop, wristTrailTop, rootTrailTop, BODY, MANTLE, MANTLE, BODY);
    quadMirror(sign, wristLeadTop, tipLeadTop, tipTrailTop, wristTrailTop, MANTLE, TIP, TIP, MANTLE);
    triMirror(sign, tipLeadTop, primaryTop, tipTrailTop, TIP, TIP, TIP);

    quadMirror(sign, rootLeadBot, rootTrailBot, wristTrailBot, wristLeadBot, BELLY, BELLY, BELLY, BELLY);
    quadMirror(sign, wristLeadBot, wristTrailBot, tipTrailBot, tipLeadBot, BELLY, BELLY, MANTLE, BELLY);
    triMirror(sign, tipLeadBot, tipTrailBot, primaryBot, TIP, TIP, TIP);

    quadMirror(sign, rootLeadTop, rootLeadBot, wristLeadBot, wristLeadTop, BODY, BELLY, BELLY, MANTLE);
    quadMirror(sign, wristLeadTop, wristLeadBot, tipLeadBot, tipLeadTop, MANTLE, BELLY, MANTLE, TIP);
    quadMirror(sign, rootTrailTop, wristTrailTop, wristTrailBot, rootTrailBot, BODY, MANTLE, BELLY, BELLY);
    quadMirror(sign, wristTrailTop, tipTrailTop, tipTrailBot, wristTrailBot, MANTLE, TIP, MANTLE, BELLY);
    quadMirror(sign, tipLeadTop, primaryTop, primaryBot, tipLeadBot, TIP, TIP, TIP, MANTLE);
    quadMirror(sign, tipTrailTop, primaryTop, primaryBot, tipTrailBot, TIP, TIP, TIP, MANTLE);
  }

  addWing(-1);
  addWing(1);

  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function ringMaterial() {
  return new THREE.MeshBasicMaterial({
    color: 0xe9f3f8,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
}

function flashMaterial() {
  return new THREE.MeshBasicMaterial({
    color: 0xdfe9ee,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

function pickWeighted(list) {
  let sum = 0;
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    if (SPECIES[row[0]]) sum += row[1];
  }
  if (sum <= 0) return 'mackerel';
  let r = Math.random() * sum;
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    if (!SPECIES[row[0]]) continue;
    r -= row[1];
    if (r <= 0) return row[0];
  }
  return list[0][0];
}

function catchForSpot(spotId) {
  const school = SHORE_SCHOOL[spotId] || SHORE_SCHOOL.harbor;
  const id = pickWeighted(school);
  const sp = SPECIES[id] || SPECIES.mackerel;
  const qBase = spotId === 'harbor' ? 66 : 58;
  const qSpan = spotId === 'harbor' ? 28 : 24;
  const rareLift = sp.rarity >= 3 ? 5 : 0;
  const q = clamp(Math.round(qBase + Math.random() * qSpan + rareLift), 30, 100);
  return makeFish(id, sp, q);
}

export function createWalkShoreSystem(game) {
  const root = new THREE.Group();
  root.visible = false;
  root.userData.keep = true;
  game.scene.add(root);

  const birds = new THREE.InstancedMesh(
    birdGeometry(),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide
    }),
    BIRD_MAX
  );
  birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  birds.frustumCulled = false;
  birds.userData.noAO = true;
  birds.count = 0;
  root.add(birds);

  const ringGeo = new THREE.RingGeometry(0.78, 1.0, 24);
  const flashGeo = new THREE.PlaneGeometry(0.26, 0.08);

  const rings = new Array(RING_MAX);
  const ringLife = new Float32Array(RING_MAX);
  const ringAge = new Float32Array(RING_MAX);
  const ringSize = new Float32Array(RING_MAX);
  const ringX = new Float32Array(RING_MAX);
  const ringZ = new Float32Array(RING_MAX);
  let ringHead = 0;
  for (let i = 0; i < RING_MAX; i++) {
    const mesh = new THREE.Mesh(ringGeo, ringMaterial());
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 3.2;
    mesh.frustumCulled = false;
    mesh.userData.noAO = true;
    root.add(mesh);
    rings[i] = mesh;
  }

  const flashes = new Array(FLASH_MAX);
  const flashLife = new Float32Array(FLASH_MAX);
  const flashAge = new Float32Array(FLASH_MAX);
  const flashScale = new Float32Array(FLASH_MAX);
  const flashSpin = new Float32Array(FLASH_MAX);
  const flashX = new Float32Array(FLASH_MAX);
  const flashZ = new Float32Array(FLASH_MAX);
  let flashHead = 0;
  for (let i = 0; i < FLASH_MAX; i++) {
    const mesh = new THREE.Mesh(flashGeo, flashMaterial());
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 3.4;
    mesh.frustumCulled = false;
    mesh.userData.noAO = true;
    root.add(mesh);
    flashes[i] = mesh;
  }

  const birdA = new Float32Array(BIRD_MAX);
  const birdR = new Float32Array(BIRD_MAX);
  const birdH = new Float32Array(BIRD_MAX);
  const birdSp = new Float32Array(BIRD_MAX);
  const birdDive = new Float32Array(BIRD_MAX);
  const birdTilt = new Float32Array(BIRD_MAX);
  const birdPX = new Float32Array(BIRD_MAX);
  const birdPY = new Float32Array(BIRD_MAX);
  const birdPZ = new Float32Array(BIRD_MAX);
  const birdHit = new Uint8Array(BIRD_MAX);

  const motion = { y: 0, pitch: 0, roll: 0, fov: 0, moving: 0 };

  let spotId = '';
  let stationId = '';
  let qualityName = '';
  let eyeH = 1.68;
  let offX = 0;
  let offZ = 0;
  let stepCarry = 0;
  let stride = 0;

  let boilActive = false;
  let boilT = 0;
  let boilLife = 0;
  let boilStrength = 0;
  let nextBoil = 8 + Math.random() * 5;
  let boilBirds = 0;
  let rippleTimer = 0;
  let flashTimer = 0;
  let localX = 0;
  let localZ = 0;
  let deckPrevPrimed = false;
  const _deckPrev = new THREE.Vector3();

  bus.on('sea-station', (payload) => {
    const sp = game.spot;
    if (!sp || sp.id !== 'harbor') return;
    if (typeof payload === 'string') {
      if (sp.setStation && sp.stationId !== payload) sp.setStation(payload);
      return;
    }
    stationId = sp.stationId || '';
    offX = 0;
    offZ = 0;
    stepCarry = 0;
    refreshBasis();
  });

  function isZh() {
    return profile.settings.lang !== 'en';
  }

  function waterAt(x, z) {
    return game.water ? game.water.heightAt(x, z, game.time) : 0;
  }

  function activeCfg() {
    const sp = game.spot;
    if (!sp) return WALK_CFG.default;
    if (sp.id === 'harbor') return HARBOR_CFG[sp.stationId] || WALK_CFG.harbor;
    return WALK_CFG[sp.id] || WALK_CFG.default;
  }

  function walkSurfaceAt(sp, x, z) {
    let gy = sp.heightFn ? sp.heightFn(x, z) : 0;
    if (typeof sp.solidTopAt === 'function') {
      const sy = sp.solidTopAt(x, z);
      if (Number.isFinite(sy) && sy > -50 && sy > gy) gy = sy;
    }
    return gy;
  }

  function syncNetSpot() {
    if (game && game.net) {
      game.net.spot = game.spot || null;
      game.net.water = game.water || null;
      game.net.gameTime = game.time || 0;
    }
  }

  function refreshBasis() {
    const sp = game.spot;
    if (!sp) return;
    _fwd.set(sp.look ? sp.look.x : 0, 0, sp.look ? sp.look.z : -1);
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1);
    _fwd.normalize();
    _right.set(-_fwd.z, 0, _fwd.x);
    _walkBase.copy(sp.angler).addScaledVector(_right, -offX).addScaledVector(_fwd, -offZ);
    if (!sp.boat && sp.heightFn) eyeH = clamp(sp.angler.y - walkSurfaceAt(sp, sp.angler.x, sp.angler.z), 0.94, 1.92);
  }

  function qualityBirdBudget() {
    const q = (game.engine && game.engine.quality && game.engine.quality.name) || 'medium';
    return q === 'low' ? 4 : q === 'high' ? 8 : 6;
  }

  function clearEffects() {
    root.visible = false;
    birds.count = 0;
    for (let i = 0; i < RING_MAX; i++) rings[i].visible = false;
    for (let i = 0; i < FLASH_MAX; i++) flashes[i].visible = false;
  }

  function resetSpot(force = false) {
    syncNetSpot();
    const sp = game.spot;
    if (!sp) {
      spotId = '';
      stationId = '';
      boilActive = false;
      clearEffects();
      return;
    }
    const nextSpot = sp.id || '';
    const nextStation = sp.stationId || '';
    const qName = (game.engine && game.engine.quality && game.engine.quality.name) || 'medium';
    if (!force && nextSpot === spotId && nextStation === stationId && qName === qualityName) return;
    const spotChanged = force || nextSpot !== spotId;
    spotId = nextSpot;
    stationId = nextStation;
    qualityName = qName;
    offX = 0;
    offZ = 0;
    stepCarry = 0;
    deckPrevPrimed = false;
    refreshBasis();
    if (spotChanged) {
      boilActive = false;
      boilT = 0;
      boilLife = 0;
      boilStrength = 0;
      nextBoil = nextSpot === 'harbor' || nextSpot === 'coast'
        ? 8 + Math.random() * 5
        : 999;
      clearEffects();
    }
  }

  function applyAngler() {
    const sp = game.spot;
    if (!sp) return;
    sp.angler.copy(_walkBase).addScaledVector(_right, offX).addScaledVector(_fwd, offZ);
    if (sp.boat) {
      const wy = waterAt(sp.angler.x, sp.angler.z);
      if (sp.angler.y < wy + 0.12) sp.angler.y = wy + 0.12;
      return;
    }
    if (sp.heightFn) {
      const gy = walkSurfaceAt(sp, sp.angler.x, sp.angler.z);
      sp.angler.y = gy + eyeH;
    }
  }

  function localClamp(nx, nz, cfg) {
    localX = nx;
    localZ = nz;
    const zr = localZ >= 0 ? cfg.front : cfg.back;
    const e = (localX * localX) / (cfg.side * cfg.side) + (localZ * localZ) / (zr * zr);
    if (e > 1) {
      const k = 1 / Math.sqrt(e);
      localX *= k;
      localZ *= k;
    }
    localX = clamp(localX, -cfg.side, cfg.side);
    localZ = clamp(localZ, -cfg.back, cfg.front);
  }

  function sampleGroundOk(pos, cfg) {
    const sp = game.spot;
    if (!sp || !game.water) return false;
    if (sp.boat) {
      const hull = sp.boat.hull;
      const lx = hull ? pos.x - hull.position.x : pos.x;
      const lz = hull ? pos.z - hull.position.z : pos.z;
      if (lz < -5.05 || lz > 2.95) return false;
      const u = HULL.uAt(lz);
      if (u < 0.04 || u > 0.95) return false;
      if (Math.abs(lx) > HULL.beamAt(u) - 0.22) return false;
      // Keep clear of center console, cooler & leaning post
      if (Math.abs(lx) < 0.64 && lz > 0.76 && lz < 2.02) return false;
      if (Math.abs(lx) < 0.44 && lz >= 2.02 && lz < 2.94) return false;
      return _walkBase.y > waterAt(pos.x, pos.z) + 0.12;
    }
    if (!sp.heightFn) return false;
    let minG = 1e9;
    let maxG = -1e9;
    const foot = cfg.foot;
    for (let i = 0; i < 5; i++) {
      let ox = 0;
      let oz = 0;
      if (i === 1) ox = foot;
      else if (i === 2) ox = -foot;
      else if (i === 3) oz = foot * 0.74;
      else if (i === 4) oz = -foot * 0.74;
      _sample.copy(pos).addScaledVector(_right, ox).addScaledVector(_fwd, oz);
      const wy = waterAt(_sample.x, _sample.z);
      const gy = walkSurfaceAt(sp, _sample.x, _sample.z);
      if (!(gy > wy + cfg.waterMargin)) return false;
      minG = Math.min(minG, gy);
      maxG = Math.max(maxG, gy);
    }
    if ((maxG - minG) > cfg.stepRise) return false;
    pos.y = walkSurfaceAt(sp, pos.x, pos.z) + eyeH;
    return true;
  }

  function acceptLocal(nx, nz, cfg) {
    localClamp(nx, nz, cfg);
    _candidate.copy(_walkBase).addScaledVector(_right, localX).addScaledVector(_fwd, localZ);
    if (!sampleGroundOk(_candidate, cfg)) return false;
    offX = localX;
    offZ = localZ;
    return true;
  }

  function emitStep(cfg, k) {
    const a = clamp(k, 0.2, 1);
    if (cfg.surface === 'snow') {
      if (sfx.crunch) sfx.crunch(0.24 + a * 0.20);
      return;
    }
    if (cfg.surface === 'deck') {
      if (sfx.deckSlap) sfx.deckSlap(0.06 + a * 0.08, 'deck');
      return;
    }
    if (cfg.surface === 'wood') {
      if (sfx.deckSlap) sfx.deckSlap(0.07 + a * 0.10, 'deck');
      return;
    }
    if (cfg.surface === 'rock') {
      if (sfx.deckSlap) sfx.deckSlap(0.05 + a * 0.10, 'bank');
      if (Math.random() < 0.38 && sfx.tick) sfx.tick();
      return;
    }
    if (sfx.deckSlap) sfx.deckSlap(0.05 + a * 0.08, 'bank');
  }

  function updateMotion(dt, movedDist, cfg) {
    const moving = movedDist > 1e-4;
    const speed = movedDist / Math.max(dt, 1e-4);
    const rel = clamp(speed / Math.max(0.9, cfg.speed), 0, 1);
    if (moving) {
      stride += movedDist * 10.4;
      stepCarry += movedDist;
      while (stepCarry >= cfg.stepLen) {
        stepCarry -= cfg.stepLen;
        emitStep(cfg, rel);
      }
    } else {
      stepCarry = Math.min(stepCarry, cfg.stepLen * 0.45);
    }
    const k = moving ? rel : 0;
    const bob = Math.sin(stride);
    const lift = Math.abs(Math.sin(stride * 0.5));
    motion.y = damp(motion.y, moving ? lift * lerp(0.010, 0.026, rel) : 0, 8.5, dt);
    motion.pitch = damp(motion.pitch, moving ? (lift * 0.010 - rel * 0.006) : 0, 8.5, dt);
    motion.roll = damp(motion.roll, moving ? bob * lerp(0.004, 0.010, rel) : 0, 8.5, dt);
    motion.fov = damp(motion.fov, moving ? lerp(0.10, 0.58, rel) : 0, 8.5, dt);
    motion.moving = damp(motion.moving, k, moving ? 10 : 7, dt);
  }

  function updateWalking(dt, input, typing) {
    const cfg = activeCfg();
    const modeReady = !!(game.mode && game.mode.state === 'ready');
    const canWalk = game.state === 'play'
      && !game.paused
      && !game.uiBlock
      && !game.photo
      && !typing
      && modeReady
      && game.view === 'swim';
    let moved = 0;

    if (input.hit && input.hit('KeyX')) {
      offX = 0;
      offZ = 0;
      stepCarry = 0;
      if (sfx.click) sfx.click();
      bus.emit('toast', isZh() ? '已回到初始钓位' : 'Returned to the default fishing station');
    }

    if (canWalk) {
      const ks = input.keys;
      const fwd = ((ks.has('KeyW') || ks.has('ArrowUp')) ? 1 : 0) - ((ks.has('KeyS') || ks.has('ArrowDown')) ? 1 : 0);
      const shift = ks.has('ShiftLeft') || ks.has('ShiftRight');
      const strafe = shift ? ((ks.has('KeyD') ? 1 : 0) - (ks.has('KeyA') ? 1 : 0)) : 0;
      if (fwd || strafe) {
        const len = Math.hypot(fwd, strafe);
        const ny = (game.camYaw || 0) + (game.lookYaw || 0);
        const moveF = fwd / Math.max(1, len);
        const moveS = strafe / Math.max(1, len);
        const speed = cfg.speed * (moveF < 0 ? 0.82 : 1);
        _walkMove.set(
          -Math.sin(ny) * moveF + Math.cos(ny) * moveS,
          0,
          -Math.cos(ny) * moveF - Math.sin(ny) * moveS
        ).multiplyScalar(speed * dt);
        const dx = _walkMove.dot(_right);
        const dz = _walkMove.dot(_fwd);
        const prevX = offX;
        const prevZ = offZ;
        const combined = acceptLocal(offX + dx, offZ + dz, cfg);
        if (!combined) {
          const firstSide = Math.abs(dx) >= Math.abs(dz);
          if (firstSide) {
            if (!acceptLocal(offX + dx, offZ, cfg)) acceptLocal(offX, offZ + dz, cfg);
          } else {
            if (!acceptLocal(offX, offZ + dz, cfg)) acceptLocal(offX + dx, offZ, cfg);
          }
        }
        _delta.set(offX - prevX, 0, offZ - prevZ);
        moved = _delta.length();
      }
    }

    if (game.spot && game.spot.boat) {
      if (deckPrevPrimed) {
        const deckStep = Math.hypot(game.spot.angler.x - _deckPrev.x, game.spot.angler.z - _deckPrev.z);
        if (deckStep > 1e-4 && deckStep < 2.5) moved = Math.max(moved, deckStep * 0.55);
      }
      _deckPrev.copy(game.spot.angler);
      deckPrevPrimed = true;
    } else {
      deckPrevPrimed = false;
    }

    updateMotion(dt, moved, cfg);
    applyAngler();
  }

  function spawnRing(x, z, baseScale) {
    const i = ringHead++ % RING_MAX;
    ringAge[i] = 0;
    ringLife[i] = 0.55 + Math.random() * 0.42;
    ringSize[i] = baseScale;
    ringX[i] = x;
    ringZ[i] = z;
    const mesh = rings[i];
    mesh.visible = true;
    mesh.position.set(x, waterAt(x, z) + 0.03, z);
    mesh.scale.setScalar(baseScale);
    mesh.material.opacity = 0.0;
  }

  function spawnFlash(x, z, scale) {
    const i = flashHead++ % FLASH_MAX;
    flashAge[i] = 0;
    flashLife[i] = 0.13 + Math.random() * 0.18;
    flashScale[i] = scale;
    flashSpin[i] = Math.random() * TAU;
    flashX[i] = x;
    flashZ[i] = z;
    const mesh = flashes[i];
    mesh.visible = true;
    mesh.position.set(x, waterAt(x, z) + 0.05, z);
    mesh.rotation.z = flashSpin[i];
    mesh.scale.setScalar(scale);
    mesh.material.opacity = 0.82;
  }

  function validBaitWater(pos, margin = 0.45) {
    const sp = game.spot;
    if (!sp || !game.water || !sp.clampInWater) return false;
    _probe.copy(pos);
    _probe.y = waterAt(pos.x, pos.z) - 0.02;
    sp.clampInWater(_probe, margin);
    const tol = Math.max(0.18, margin * 0.52);
    if (_probe.distanceToSquared(pos) > tol * tol) return false;
    if (sp.heightFn && sp.heightFn(pos.x, pos.z) > waterAt(pos.x, pos.z) - 0.35) return false;
    return true;
  }

  function spawnBaitball() {
    const sp = game.spot;
    if (!sp || !game.water || (sp.id !== 'harbor' && sp.id !== 'coast')) return false;
    const minDist = 18;
    const maxDist = sp.id === 'harbor' ? 42 : 34;
    const baseYaw = (game.camYaw || 0) + (game.lookYaw || 0);
    for (let i = 0; i < 6; i++) {
      const yaw = baseYaw + lerp(-1.0, 1.0, Math.random());
      const dist = lerp(minDist, maxDist, Math.random());
      _candidate.copy(game.spot.angler);
      _candidate.x += -Math.sin(yaw) * dist;
      _candidate.z += -Math.cos(yaw) * dist;
      _candidate.y = waterAt(_candidate.x, _candidate.z);
      if (!validBaitWater(_candidate, 0.65)) continue;
      boilActive = true;
      boilT = 0;
      boilLife = sp.id === 'harbor' ? 22 + Math.random() * 12 : 18 + Math.random() * 9;
      boilStrength = 0;
      root.visible = true;
      _boilPos.copy(_candidate);
      _boilVel.set(-Math.sin(yaw + (Math.random() - 0.5) * 0.7), 0, -Math.cos(yaw + (Math.random() - 0.5) * 0.7))
        .multiplyScalar(sp.id === 'harbor' ? 0.44 + Math.random() * 0.18 : 0.30 + Math.random() * 0.16);
      _probe.copy(_candidate);
      boilBirds = Math.max(4, Math.min(BIRD_MAX, qualityBirdBudget() - (sp.id === 'coast' ? 1 : 0)));
      birds.count = boilBirds;
      rippleTimer = 0.02;
      flashTimer = 0.03;
      for (let b = 0; b < boilBirds; b++) {
        birdA[b] = (b / Math.max(1, boilBirds)) * TAU + Math.random() * 0.35;
        birdR[b] = 2.4 + Math.random() * 3.1;
        birdH[b] = 5.0 + Math.random() * 3.0;
        birdSp[b] = 0.58 + Math.random() * 0.30;
        birdDive[b] = -1;
        birdTilt[b] = 0.45 + Math.random() * 0.22;
        birdPX[b] = _boilPos.x;
        birdPY[b] = _boilPos.y + birdH[b];
        birdPZ[b] = _boilPos.z;
        birdHit[b] = 0;
      }
      if (game.mode && game.mode.state === 'ready') {
        bus.emit('toast', isZh() ? '远处海鸟压水，沙丁鱼饵球起来了' : 'Birds are pressing sardines offshore');
      }
      return true;
    }
    return false;
  }

  function updateBaitballVisuals(dt) {
    if (!boilActive) {
      root.visible = false;
      birds.count = 0;
      return;
    }
    boilT += dt;
    const inK = smooth01(boilT / 2.5);
    const outK = 1 - smooth01((boilT - Math.max(0, boilLife - 4.5)) / 4.5);
    boilStrength = clamp(inK * outK, 0, 1);
    _boilPos.addScaledVector(_boilVel, dt);
    _boilPos.y = waterAt(_boilPos.x, _boilPos.z);
    if (!validBaitWater(_boilPos, 0.55)) {
      _boilVel.multiplyScalar(-1);
      _boilPos.addScaledVector(_boilVel, dt * 2.1);
      _boilPos.y = waterAt(_boilPos.x, _boilPos.z);
    }
    if (boilT >= boilLife) {
      boilActive = false;
      nextBoil = 15 + Math.random() * 10;
      clearEffects();
      return;
    }

    rippleTimer -= dt;
    if (rippleTimer <= 0) {
      rippleTimer = (qualityName === 'low' ? 0.34 : 0.20) / Math.max(0.42, boilStrength);
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * BAITBALL_RADIUS * 0.88;
      const x = _boilPos.x + Math.cos(a) * d;
      const z = _boilPos.z + Math.sin(a) * d;
      spawnRing(x, z, 0.50 + Math.random() * 0.36);
      if (game.water) game.water.addRipple(x, z, 0.34 + Math.random() * 0.32);
      if (game.fx && Math.random() < 0.42 + boilStrength * 0.18) game.fx.splash(x, z, 0.18 + boilStrength * 0.18);
    }

    flashTimer -= dt;
    if (flashTimer <= 0) {
      flashTimer = qualityName === 'low' ? 0.16 : 0.10;
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * BAITBALL_RADIUS * 0.82;
      const x = _boilPos.x + Math.cos(a) * d;
      const z = _boilPos.z + Math.sin(a) * d;
      spawnFlash(x, z, 0.10 + Math.random() * 0.14);
    }

    for (let i = 0; i < RING_MAX; i++) {
      const mesh = rings[i];
      if (!mesh.visible) continue;
      ringAge[i] += dt;
      const u = ringAge[i] / Math.max(0.01, ringLife[i]);
      if (u >= 1) {
        mesh.visible = false;
        continue;
      }
      const k = smooth01(u);
      mesh.position.y = waterAt(ringX[i], ringZ[i]) + 0.03;
      mesh.scale.setScalar(ringSize[i] * (0.65 + k * 1.9));
      mesh.material.opacity = (1 - u) * 0.36;
    }

    for (let i = 0; i < FLASH_MAX; i++) {
      const mesh = flashes[i];
      if (!mesh.visible) continue;
      flashAge[i] += dt;
      const u = flashAge[i] / Math.max(0.01, flashLife[i]);
      if (u >= 1) {
        mesh.visible = false;
        continue;
      }
      mesh.position.y = waterAt(flashX[i], flashZ[i]) + 0.05;
      mesh.rotation.z = flashSpin[i] + u * 0.8;
      mesh.scale.setScalar(flashScale[i] * (1 + u * 0.9));
      mesh.material.opacity = (1 - u) * 0.82;
    }

    for (let i = 0; i < boilBirds; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      let diveK = 0;
      birdA[i] += dt * birdSp[i] * (i & 1 ? 1.0 : -1.0);
      if (birdDive[i] >= 0) {
        birdDive[i] += dt;
        const u = birdDive[i] / 1.18;
        const dip = clamp(u * 1.42, 0, 1);
        diveK = smooth01(clamp(u * 1.18, 0, 1));
        x = _boilPos.x + Math.cos(birdA[i]) * birdR[i] * lerp(1, 0.36, dip);
        z = _boilPos.z + Math.sin(birdA[i]) * birdR[i] * lerp(1, 0.36, dip);
        y = lerp(_boilPos.y + birdH[i], _boilPos.y + 0.12, dip);
        if (u > 0.52 && !birdHit[i]) {
          birdHit[i] = 1;
          if (game.fx) game.fx.splash(x, z, 0.10 + Math.random() * 0.10);
          if (game.water) game.water.addRipple(x, z, 0.18);
        }
        if (u >= 1) {
          birdDive[i] = -1;
          birdHit[i] = 0;
        }
      } else {
        const flap = Math.sin(game.time * (3.4 + birdSp[i] * 1.9) + i * 0.82);
        x = _boilPos.x + Math.cos(birdA[i]) * birdR[i];
        z = _boilPos.z + Math.sin(birdA[i]) * birdR[i];
        y = _boilPos.y + birdH[i]
          + Math.sin((game.time + i * 0.7) * (1.3 + birdSp[i])) * 0.18
          + flap * (0.06 + birdTilt[i] * 0.06);
        if (Math.random() < dt * 0.08 * boilStrength) birdDive[i] = 0;
      }
      _orbit.set(x - birdPX[i], y - birdPY[i], z - birdPZ[i]);
      const flap = Math.sin(game.time * (3.4 + birdSp[i] * 1.9) + i * 0.82);
      const turnSign = i & 1 ? 1 : -1;
      const yaw = Math.atan2(_orbit.x, _orbit.z);
      const pitchBase = -Math.atan2(_orbit.y, Math.max(0.1, Math.hypot(_orbit.x, _orbit.z)));
      const pitch = pitchBase + flap * 0.035 * (1 - diveK) - diveK * 0.72;
      const bank = turnSign * (0.22 + birdTilt[i] * 0.28) * (1 - diveK * 0.42) + flap * 0.055 * (1 - diveK);
      _tmpObj.position.set(x, y, z);
      _tmpObj.rotation.set(pitch, yaw, bank, 'YXZ');
      _tmpObj.scale.setScalar(0.62 + (i / Math.max(1, boilBirds - 1)) * 0.18);
      _tmpObj.updateMatrix();
      birds.setMatrixAt(i, _tmpObj.matrix);
      birdPX[i] = x;
      birdPY[i] = y;
      birdPZ[i] = z;
    }
    birds.instanceMatrix.needsUpdate = true;
    root.visible = true;
  }

  function baitballMulAt(pos, radiusExtra = 0) {
    if (!boilActive || !pos) return 1;
    const dx = pos.x - _boilPos.x;
    const dz = pos.z - _boilPos.z;
    const d = Math.hypot(dx, dz);
    const outer = BAITBALL_RADIUS + radiusExtra;
    if (d >= outer) return 1;
    const core = 1 - d / Math.max(0.001, outer);
    return 1 + core * (PELAGIC_BONUS_MUL - 1) * boilStrength;
  }

  function injectSeaTopwater(dt, mode, mul) {
    if (mul <= 1 || mode.state !== 'retrieve' || !mode.lurePos || mode.pendingBite || mode.strikeModel) return;
    const workAge = mode.t - (mode.lastWork || -9);
    const workVel = mode.lureVel ? Math.hypot(mode.lureVel.x, mode.lureVel.z) : 0;
    const activeWork = workAge < 1.0 || workVel > 0.32;
    const rate = (activeWork ? 0.22 : 0.08) * (mul - 1) * boilStrength;
    if (Math.random() >= rate * dt) return;
    const c = catchForSpot('harbor');
    if (Math.random() < 0.14) {
      mode.lureVel.add(_look.set((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8));
      if (game.fx) game.fx.splash(mode.lurePos.x, mode.lurePos.z, 0.36);
      bus.emit('result', 'missBlow');
      return;
    }
    mode.state = 'strike';
    mode.strikeT = 0;
    mode.pendingBite = c;
    mode.strikeModel = hookedModel(game, c);
    if (mode.strikeModel && mode.strikeModel.group && !mode.strikeModel.group.parent) game.scene.add(mode.strikeModel.group);
    if (!mode.strikeDir) mode.strikeDir = new THREE.Vector3();
    mode.strikeDir.copy(_look.subVectors(mode.lurePos, mode.rod && mode.rod.tipPos ? mode.rod.tipPos : game.camera.position).setY(0).normalize());
    if (game.water) {
      game.water.addRipple(mode.lurePos.x, mode.lurePos.z, 1.2);
      game.water.addRipple(mode.lurePos.x, mode.lurePos.z, 0.84, 0.18);
    }
    if (game.fx) {
      game.fx.splash(mode.lurePos.x, mode.lurePos.z, 1.0);
      game.fx.splash(mode.lurePos.x + (Math.random() - 0.5) * 0.22, mode.lurePos.z + (Math.random() - 0.5) * 0.22, 0.64);
    }
    if (sfx.splash) sfx.splash(0.9);
    game.shake = Math.max(game.shake || 0, 0.36);
    bus.emit('signal', 'bite');
    bus.emit('hint', 'topStrike');
  }

  function injectSeaJig(dt, mode, mul) {
    const pos = mode.jigPos || mode.sinkerPos;
    if (mul <= 1 || !pos || mode.pendingBite || mode.state === 'fight' || mode.state === 'landing') return;
    if (!['drop', 'jig', 'bottom'].includes(mode.state)) return;
    const depth = Math.max(0, waterAt(pos.x, pos.z) - pos.y);
    if (depth > 8.5) return;
    const rhythm = Math.max(mode.rhythm || 0, mode.jerkT < 1.3 ? 0.7 : 0.3);
    const rate = (0.10 + rhythm * 0.18) * (mul - 1) * boilStrength;
    if (Math.random() >= rate * dt) return;
    const c = catchForSpot('harbor');
    mode.state = 'bite';
    mode.biteT = 0;
    mode.jigNod = Math.max(mode.jigNod || 0, 0.26);
    mode.pendingBite = c;
    mode.pendingModel = hookedModel(game, c);
    if (game.water) game.water.addRipple(pos.x, pos.z, 0.22);
    if (sfx.tick) sfx.tick();
    bus.emit('signal', 'bite');
    bus.emit('hint', 'lureBite');
  }

  function injectCoastLure(dt, mode, mul) {
    if (mul <= 1 || mode.state !== 'retrieve' || mode.pendingBite || !mode.lurePos || !mode.lureDef) return;
    if (mode.lureDef.id !== 'popper' && mode.lureDef.id !== 'jig') return;
    const depth = Math.max(0, waterAt(mode.lurePos.x, mode.lurePos.z) - mode.lurePos.y);
    if (mode.lureDef.id === 'popper' && depth > 0.40) return;
    if (mode.lureDef.id === 'jig' && depth > 6.4) return;
    const workVel = mode.lureVel ? Math.hypot(mode.lureVel.x, mode.lureVel.z) : 0;
    const rate = (mode.lureDef.id === 'popper' ? 0.12 : 0.10) * (0.55 + Math.min(1.0, workVel * 0.7)) * (mul - 1) * boilStrength;
    if (Math.random() >= rate * dt) return;
    const c = catchForSpot('coast');
    mode.state = 'bite';
    mode.biteT = 0;
    mode.pendingBite = c;
    mode.pendingModel = hookedModel(game, c);
    mode.lureNod = Math.max(mode.lureNod || 0, 0.18);
    if (game.water) game.water.addRipple(mode.lurePos.x, mode.lurePos.z, mode.lureDef.id === 'popper' ? 0.42 : 0.22);
    if (game.fx && mode.lureDef.id === 'popper') game.fx.splash(mode.lurePos.x, mode.lurePos.z, 0.26);
    if (sfx.tick) sfx.tick();
    bus.emit('signal', 'bite');
    bus.emit('hint', 'lureBite');
  }

  function updateBaitballInfluence(dt) {
    const sp = game.spot;
    const mode = game.mode;
    if (!boilActive || !sp || !mode || game.state !== 'play') return;
    if (sp.id === 'harbor' && game.modeId === 'sea') {
      if (mode.rig === 'topwater' && mode.lurePos) injectSeaTopwater(dt, mode, baitballMulAt(mode.lurePos, 0.25));
      else if (mode.rig === 'jig') injectSeaJig(dt, mode, baitballMulAt(mode.jigPos || mode.sinkerPos || mode.lurePos, 0.55));
    } else if (sp.id === 'coast' && game.modeId === 'lure') {
      injectCoastLure(dt, mode, baitballMulAt(mode.lurePos, 0.20));
    }
  }

  return {
    onSpotLoaded() {
      resetSpot(true);
      refreshBasis();
      applyAngler();
    },
    update(dt, input, typing) {
      resetSpot(false);
      syncNetSpot();
      if (!game.spot) return;
      refreshBasis();
      updateWalking(dt, input, typing);

      if (game.spot.id === 'harbor' || game.spot.id === 'coast') {
        nextBoil -= dt;
        if (!boilActive && nextBoil <= 0 && game.state === 'play' && game.view === 'swim') spawnBaitball();
        updateBaitballVisuals(dt);
        updateBaitballInfluence(dt);
      } else {
        boilActive = false;
        clearEffects();
      }
    },
    refreshAfterSpotUpdate() {
      if (!game.spot) return;
      refreshBasis();
      applyAngler();
    },
    motion() {
      return motion;
    },
    baitballBoostAt(pos, radiusExtra = 0) {
      return baitballMulAt(pos, radiusExtra);
    },
    isWalkingSpot() {
      return !!game.spot;
    }
  };
}
