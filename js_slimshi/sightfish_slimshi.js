/* Sight-Fishing & Persistent Wild Fish AI (持久可见浅水真鱼巡游与目视猎鱼 AI 系统).
   Populates clear shallows, cover edges, stream seams, and boat-side upper waters with
   persistent 3D wild fish that react to cast splashes, inspect & stalk baits/lures/flies,
   refuse coarse tackle, and hand off seamlessly into real fights on hookup. */

import * as THREE from 'three';
import { SPECIES, SPOTS, BAITFISH } from './content_slimshi.js';
import { profile, makeFish, liveBaitFor } from './profile_slimshi.js';
import { prepareFishLook, buildFish } from './fish_slimshi.js';
import { rigFit, hookFor, hookFit } from './gear_slimshi.js';
import { hookedModel, releaseHookedFish, lineEntry } from './modes_slimshi.js';
import { clamp, lerp, damp, rand, smooth, bus, weightedPick } from './core_slimshi.js';
import {
  getSightVisDepthM,
  SIGHT_VIS_HIDE_DIST_M,
  SIGHT_VIS_FADE_NEAR_M
} from './water_slimshi.js';
import { sfx, fightSfx } from './audio_slimshi.js';
import { disposeTree } from './props_slimshi.js';

const ACTIVE_SPOTS = new Set(['stream', 'reservoir', 'ditch', 'villa', 'surge', 'coast', 'harbor']);

const AMBUSH_SPECIES = new Set([
  'mandarin', 'bass', 'snakehead', 'pike', 'browntrout', 'grouper', 'catfish', 'walleye'
]);

// Apex & mid-water predators capable of erupting into Baitfish Scatter / Surface Boils when weightKg >= 2.2
const PREDATOR_BOIL_SPECIES = new Set([
  'culter', 'snakehead', 'mandarin', 'bass', 'pike', 'seabass',
  'yellowtail', 'grouper', 'browntrout', 'rainbow', 'salmon', 'char',
  'catfish', 'walleye', 'skipjack'
]);

// Primary benthic fish-star trail species (觅食鱼星串: carp / crucian / blackcarp) + secondary benthic feeders
const BENTHIC_STAR_PRIMARY = new Set(['carp', 'crucian', 'blackcarp']);
const BENTHIC_STAR_FALLBACK = new Set(['grasscarp', 'bream', 'koi', 'goldenkoi', 'catfish', 'tilapia']);

// Primary subtle surface baitfish micro-scatter species (白条惊跳微澜: bass / culter / mandarin / pike) + hunters
const MICRO_SCATTER_PRIMARY = new Set(['bass', 'culter', 'mandarin', 'pike']);
const MICRO_SCATTER_FALLBACK = new Set(['snakehead', 'browntrout', 'rainbow', 'seabass', 'yellowtail', 'walleye']);

const STREAM_STATION_SPECIES = new Set([
  'rainbow', 'browntrout', 'char', 'salmon'
]);

const CHUM_LOVERS = new Set([
  'crucian', 'carp', 'grasscarp', 'bream', 'koi', 'goldenkoi',
  'blackcarp', 'bighead', 'tilapia', 'sharpbelly', 'topmouth'
]);

const VETERAN_PREF = {
  stream: new Set(['browntrout', 'rainbow', 'salmon', 'char']),
  reservoir: new Set(['bass', 'carp', 'culter', 'snakehead', 'mandarin', 'grasscarp', 'pike']),
  ditch: new Set(['snakehead', 'carp', 'catfish', 'tilapia', 'crucian']),
  villa: new Set(['goldenkoi', 'koi', 'carp', 'mandarin']),
  surge: new Set(['blackcarp', 'grasscarp', 'carp', 'bass', 'snakehead', 'bighead']),
  coast: new Set(['seabass', 'yellowtail', 'grouper']),
  harbor: new Set(['yellowtail', 'seabass', 'seabream', 'grouper', 'skipjack'])
};

const QUALITY_FISH_CAP = {
  low: 4,
  medium: 8,
  high: 14
};

const SPOT_FISH_COUNT = {
  ditch: 10,
  villa: 11,
  stream: 14,
  coast: 12,
  harbor: 12,
  reservoir: 14,
  surge: 13
};

const SIGHT_MIN_VISIBILITY = 0.08;
const DISTANT_ANIM_DIST_M = 9.0;
const DISTANT_ANIM_STEP_S = 1 / 30;
const HOTSPOT_BOOST_RADIUS_M = 2.4;
const HOTSPOT_AFFINITY_MULT = 1.35;

const COS_85_DEG = Math.cos((85 * Math.PI) / 180);
const TWO_PI = Math.PI * 2;
const SURFACE_BROWSER_MAX = 2;
const DIRS8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.70710678, 0.70710678], [-0.70710678, 0.70710678],
  [0.70710678, -0.70710678], [-0.70710678, -0.70710678]
];

// Reusable scratch vectors & pre-allocated structs (100% Zero-GC hot path)
const V0 = new THREE.Vector3();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const V3 = new THREE.Vector3();
const FRUSTUM = new THREE.Frustum();
const PROJ_SCREEN_MAT = new THREE.Matrix4();
const BOUND_SPHERE = new THREE.Sphere();
const DEFAULT_ANG = new THREE.Vector3(0, 1.7, 0);
const DEFAULT_LOOK = new THREE.Vector3(0, -0.15, -1);
const BOUNDS_RES = { wy: 0, dep: 0, hitBoundary: false, corrX: 0, corrZ: 0 };
const ANGLER_FRAME = { ax: 0, az: 0, fx: 0, fz: -1, rx: 1, rz: 0 };
const BAIT_INFO = { pos: V1, modeId: '', m: null, canStrike: false };
const ANIM_OPTS = { speed: 0.5, bend: 0, alarm: 0, gape: 0, dart: null, dartSide: 1 };
const TAI_MOUTH_ANIM = { speed: 0.55, bend: 0, alarm: 0.35, gape: 0.32, dart: null, dartSide: 1 };

// Pre-allocated particle descriptors for Baitfish Surface Boil & Benthic Bubble Trails (game.fx copies fields immediately)
const BOIL_SILVER_COLOR = [0.95, 0.99, 1.0];
const BOIL_SPRAY_COLOR = [0.87, 0.94, 0.97];
const BOIL_GLINT_COLOR = [1.35, 1.50, 1.62];
const BENTHIC_BUB_COLOR = [0.84, 0.96, 0.95];
const BOIL_SILVER_SPEC = {
  life: 0.56, vx: 0, vy: 1.85, vz: 0, grav: 9.8, drag: 0.34,
  size: 0.022, grow: -0.15, alpha: 0.94, color: BOIL_SILVER_COLOR, water: 'above'
};
const BOIL_SPRAY_SPEC = {
  life: 0.50, vx: 0, vy: 1.35, vz: 0, grav: 9.8, drag: 0.65,
  size: 0.015, grow: 0.25, alpha: 0.84, color: BOIL_SPRAY_COLOR, water: 'above'
};
const BOIL_MIST_SPEC = {
  life: 0.78, vx: 0, vy: 0.30, vz: 0, grav: 0.25, drag: 1.45,
  size: 0.11, grow: 1.4, alpha: 0.24, color: BOIL_SPRAY_COLOR
};
const BOIL_GLINT_SPEC = {
  life: 0.32, vx: 0, vy: 1.48, vz: 0, grav: 9.8, drag: 0.42,
  size: 0.025, grow: -0.2, alpha: 0.82, color: BOIL_GLINT_COLOR, water: 'above'
};
const BENTHIC_RISE_BUB_SPEC = {
  life: 1.45, vx: 0, vy: 0.28, vz: 0, grav: -0.16, drag: 0.82,
  size: 0.0085, grow: 0.18, alpha: 0.62, color: BENTHIC_BUB_COLOR, water: 'below', wobble: 0.14
};
const MICRO_SCATTER_DROP_SPEC = {
  life: 0.36, vx: 0, vy: 1.05, vz: 0, grav: 9.8, drag: 0.45,
  size: 0.014, grow: -0.1, alpha: 0.82, color: BOIL_SILVER_COLOR, water: 'above'
};

function wrapAngle(a) {
  if (!Number.isFinite(a)) return 0;
  return ((a + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
}

function angleLerp(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

function smoothstepRange(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function glimpseSubMin(visDepthM) {
  return clamp(Math.min(0.10, visDepthM * 0.72), 0.06, 0.10);
}

function glimpseSubMax(visDepthM) {
  return clamp(Math.min(0.24, visDepthM * 0.92), 0.09, 0.24);
}

function hiddenCruiseFloor(visDepthM) {
  return Math.max(0.28, visDepthM + 0.04);
}

export function createSightFishing(game) {
  const group = new THREE.Group();
  group.name = 'sight-fishing';
  group.userData.keep = true;
  group.userData.keepAlive = true;
  if (game && game.scene && !group.parent) {
    game.scene.add(group);
  }

  const agents = [];
  let population = null;
  const activePods = [];
  // Unified pre-allocated live water-reading hotspot zones ('boil' | 'bubble' | 'scatter')
  const boilZones = Array.from({ length: 8 }, () => ({
    active: false, kind: 'boil', x: 0, z: 0, r: 2.85, until: 0, agent: null
  }));
  // Zero-GC scheduled rising benthic fish-star bubbles along moving carp/crucian/blackcarp paths
  const pendingBubbles = Array.from({ length: 16 }, () => ({
    active: false, at: 0, x: 0, y: 0, z: 0, size: 0.008
  }));
  let boilCursor = 0;
  let bubbleCursor = 0;
  let currentSpot = null;
  let currentSpotDef = null;
  let currentSpotId = '';
  let surfaceRippleTimer = rand(8, 16);
  let boilTimer = rand(9, 18);
  let hotspotSignTimer = rand(4.5, 9.0);
  let prevModeState = null;
  let prevModeRef = null;
  let lastCastStamp = -99;
  let wasScared = false;
  let frustumValid = false;

  function getNow() {
    return (game && Number.isFinite(game.time)) ? game.time : performance.now() * 0.001;
  }

  function getQualityFishCap() {
    const qName = (game && game.engine && game.engine.quality && game.engine.quality.name) || 'medium';
    return QUALITY_FISH_CAP[qName] || 8;
  }

  function syncCameraFrustum() {
    const cam = game && game.camera;
    if (!cam || !cam.projectionMatrix || !cam.matrixWorldInverse) {
      frustumValid = false;
      return false;
    }
    PROJ_SCREEN_MAT.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    FRUSTUM.setFromProjectionMatrix(PROJ_SCREEN_MAT);
    frustumValid = true;
    return true;
  }

  function applyRenderVisible(agent) {
    const vis = !!(agent.visible && agent.sightVisible);
    agent.fish.group.visible = vis;
    agent.fish.group.userData.keepHidden = !vis;
  }

  function setAgentVisible(agent, vis) {
    agent.visible = vis;
    if (!vis) agent.sightVisible = false;
    applyRenderVisible(agent);
  }

  function setSightVisible(agent, vis) {
    agent.sightVisible = vis;
    applyRenderVisible(agent);
  }

  function waterYAt(spot, x, z, now) {
    const w = (spot && spot.water) || (game && game.water);
    return (w && typeof w.heightAt === 'function') ? w.heightAt(x, z, now) : 0;
  }

  function depthAtPoint(spot, x, z, now) {
    if (!spot) return 1.6;
    if (typeof spot.depthAt === 'function') {
      return Math.max(0, spot.depthAt(x, z));
    }
    if (typeof spot.heightFn === 'function') {
      return Math.max(0, waterYAt(spot, x, z, now) - spot.heightFn(x, z));
    }
    return 1.6;
  }

  function finalizeBaitInfo(modeId, m, canStrike, spot, now, { underwater = true } = {}) {
    if (!Number.isFinite(V1.x) || !Number.isFinite(V1.y) || !Number.isFinite(V1.z)) return null;
    if (underwater) {
      const cam = game && game.camera && game.camera.position ? game.camera.position : null;
      if (cam && Number.isFinite(cam.x) && Number.isFinite(cam.z)) {
        let dx = V1.x - cam.x;
        let dz = V1.z - cam.z;
        let horiz = Math.hypot(dx, dz);
        if (!(horiz >= 1.6)) {
          if (horiz < 1e-4) {
            const yaw = (game && Number.isFinite(game.camYaw)) ? game.camYaw : 0;
            dx = -Math.sin(yaw);
            dz = -Math.cos(yaw);
            horiz = 1;
          }
          const k = 1.6 / Math.max(horiz, 1e-4);
          V1.x = cam.x + dx * k;
          V1.z = cam.z + dz * k;
        }
      }
      if (spot && typeof spot.clampInWater === 'function') spot.clampInWater(V1, 0.16);
      const wy = waterYAt(spot, V1.x, V1.z, now);
      if (!Number.isFinite(wy)) return null;
      const depth = Math.max(0.24, depthAtPoint(spot, V1.x, V1.z, now));
      const sink = clamp(Math.abs(wy - V1.y), 0.18, Math.max(0.18, depth - 0.04));
      V1.y = wy - sink;
    }
    if (!Number.isFinite(V1.x) || !Number.isFinite(V1.y) || !Number.isFinite(V1.z)) return null;
    BAIT_INFO.modeId = modeId; BAIT_INFO.m = m; BAIT_INFO.canStrike = canStrike;
    return BAIT_INFO;
  }

  function applySightAppearance(agent, spot, now, visDepthM, polarized, checkFrustum = true) {
    if (!agent.visible) {
      setSightVisible(agent, false);
      return 0;
    }

    const cam = (game && game.camera && game.camera.position) ? game.camera.position : DEFAULT_ANG;
    const dx = cam.x - agent.pos.x;
    const dz = cam.z - agent.pos.z;
    const camDist = Math.hypot(dx, dz);
    agent.camDist = camDist;
    const wy = waterYAt(spot, agent.pos.x, agent.pos.z, now);
    const subDepth = Math.max(0, wy - agent.pos.y);
    agent.subDepth = subDepth;

    if (subDepth > visDepthM || camDist > SIGHT_VIS_HIDE_DIST_M) {
      setSightVisible(agent, false);
      return 0;
    }

    if (checkFrustum && frustumValid && agent.state !== 'hooked_wait') {
      BOUND_SPHERE.center.copy(agent.pos);
      BOUND_SPHERE.radius = Math.max(0.42, (agent.lengthM || 0.35) * 0.78);
      if (!FRUSTUM.intersectsSphere(BOUND_SPHERE)) {
        setSightVisible(agent, false);
        return 0;
      }
    }

    const dy = cam.y - wy;
    const losDist = Math.hypot(camDist, dy);
    const viewCos = losDist > 1e-4 ? clamp(Math.abs(dy) / losDist, 0, 1) : 1;
    const fresnel = Math.pow(1 - viewCos, 5);
    const polarizedFactor = polarized ? 1.0 : clamp(0.74 - fresnel * 0.38, 0.28, 0.74);
    const distFade = smoothstepRange(SIGHT_VIS_HIDE_DIST_M, SIGHT_VIS_FADE_NEAR_M, camDist);
    // Normalized sub-surface stealth visibility (matching underwaterFishVisibility's optical rolloff)
    const depthFade = Math.exp(-1.42 * subDepth / Math.max(visDepthM, 0.05));
    const visFactor = clamp(depthFade * distFade * polarizedFactor, 0, 1);

    if (visFactor < SIGHT_MIN_VISIBILITY) {
      setSightVisible(agent, false);
      return 0;
    }

    setSightVisible(agent, true);

    const uw = agent.uWet;
    if (uw) {
      uw.x = lerp(0.14, 0.94, visFactor);
      uw.y = agent.iriBase * visFactor * visFactor;
      uw.z = lerp(0.20, agent.finBase, visFactor);
      uw.w = lerp(0.18, agent.scaleBase, visFactor);
    }
    return visFactor;
  }

  function animateAgentIfDue(agent, now, opts, force = false) {
    if (!agent.fish.group.visible) return;
    if (!force && (agent.camDist || 0) > DISTANT_ANIM_DIST_M) {
      if (now - agent.lastAnimAt < DISTANT_ANIM_STEP_S) return;
    }
    agent.lastAnimAt = now;
    agent.fish.animate(now, opts);
  }

  function keepOutsideHarborHull(spot, p, margin) {
    if (!spot || spot.id !== 'harbor') return;
    const hull = spot.boat && spot.boat.hull;
    const hx = hull ? hull.position.x : 0;
    const hz = (hull ? hull.position.z : 0) - 0.2;
    const rx = 2.25 + margin;
    const rz = 5.15 + margin;
    const dx = p.x - hx;
    const dz = p.z - hz;
    const n = Math.hypot(dx / rx, dz / rz);
    if (n < 1) {
      if (n > 1e-4) {
        p.x = hx + dx / n;
        p.z = hz + dz / n;
      } else {
        p.x = hx - rx;
      }
    }
  }

  function enforceWaterBounds(spot, p, agent, now) {
    const halfLen = Math.max(0.10, (agent.lengthM || 0.32) * 0.52);
    const margin = halfLen + 0.16;
    const prevX = p.x;
    const prevZ = p.z;

    if (spot && typeof spot.clampInWater === 'function') {
      spot.clampInWater(p, margin);
    }
    keepOutsideHarborHull(spot, p, margin);

    // Keep clear of angler's feet / platform front edge
    const ang = (spot && spot.angler) || (game && game.camera && game.camera.position);
    if (ang && spot && spot.id !== 'harbor') {
      const minAngD = spot.id === 'ditch' ? 1.55 : 1.95 + halfLen * 0.5;
      const dx = p.x - ang.x;
      const dz = p.z - ang.z;
      const d = Math.hypot(dx, dz);
      if (d < minAngD && d > 1e-4) {
        p.x = ang.x + (dx / d) * minAngD;
        p.z = ang.z + (dz / d) * minAngD;
        if (typeof spot.clampInWater === 'function') spot.clampInWater(p, margin);
      }
    }

    // Extra shallow-bank gradient push so snout/tail never poke into gently sloping gravel or mud
    let wy = waterYAt(spot, p.x, p.z, now);
    let dep = depthAtPoint(spot, p.x, p.z, now);
    if (dep < 0.32 && spot && typeof spot.heightFn === 'function') {
      let bestDx = 0;
      let bestDz = 0;
      let bestDep = dep;
      for (let i = 0; i < DIRS8.length; i++) {
        const sx = p.x + DIRS8[i][0] * 1.15;
        const sz = p.z + DIRS8[i][1] * 1.15;
        const sd = depthAtPoint(spot, sx, sz, now);
        if (sd > bestDep) {
          bestDep = sd;
          bestDx = DIRS8[i][0];
          bestDz = DIRS8[i][1];
        }
      }
      if (bestDep > dep + 0.03) {
        p.x += bestDx * 0.36;
        p.z += bestDz * 0.36;
        if (typeof spot.clampInWater === 'function') spot.clampInWater(p, margin);
        wy = waterYAt(spot, p.x, p.z, now);
        dep = depthAtPoint(spot, p.x, p.z, now);
      }
    }

    // Strict vertical submergence: 0.16m below surface .. min(depth - 0.14, 2.2m)
    const bodyHalfH = Math.max(0.025, (agent.lengthM || 0.32) * (agent.bodyH || 0.13) * 0.85);
    const minSub = 0.16 + bodyHalfH * 0.45;
    const maxAllowed = Math.min(Math.max(minSub + 0.02, dep - 0.14 - bodyHalfH * 0.45), 2.2);
    const sub = clamp(agent.subDepth, minSub, Math.max(minSub, maxAllowed));
    agent.subDepth = sub;
    p.y = wy - sub;

    const movedCorr = Math.hypot(p.x - prevX, p.z - prevZ);
    BOUNDS_RES.wy = wy;
    BOUNDS_RES.dep = dep;
    BOUNDS_RES.hitBoundary = movedCorr > 0.018;
    BOUNDS_RES.corrX = p.x - prevX;
    BOUNDS_RES.corrZ = p.z - prevZ;
    return BOUNDS_RES;
  }

  function sampleAnglerFrame(spot) {
    const ang = (spot && spot.angler) ? spot.angler : DEFAULT_ANG;
    const lk = (spot && spot.look) ? spot.look : DEFAULT_LOOK;
    let fx = lk.x;
    let fz = lk.z;
    const fl = Math.hypot(fx, fz);
    if (fl > 1e-4) {
      fx /= fl;
      fz /= fl;
    } else {
      fx = 0;
      fz = -1;
    }
    ANGLER_FRAME.ax = ang.x;
    ANGLER_FRAME.az = ang.z;
    ANGLER_FRAME.fx = fx;
    ANGLER_FRAME.fz = fz;
    ANGLER_FRAME.rx = -fz;
    ANGLER_FRAME.rz = fx;
    return ANGLER_FRAME;
  }

  function findSightWaterPoint(spot, frame, opts = {}) {
    const now = getNow();
    const minDist = opts.minDist ?? 4.2;
    const maxDist = opts.maxDist ?? 21.0;
    const spread = opts.spread ?? 1.05;
    const minDep = opts.minDepth ?? 0.38;
    const maxDep = opts.maxDepth ?? 3.6;
    const allowShallow = !!opts.allowShallow;

    if (spot.id === 'ditch') {
      const halfW = (spot.channelHalfW || 3.6) - 0.58;
      for (let attempt = 0; attempt < 24; attempt++) {
        const tx = rand(-halfW, halfW);
        const tz = rand(-24.5, -2.2);
        V0.set(tx, 0, tz);
        if (spot.clampInWater) spot.clampInWater(V0, 0.42);
        const d = depthAtPoint(spot, V0.x, V0.z, now);
        if (d >= 0.35) return V0.clone();
      }
      return new THREE.Vector3(0, 0, -10);
    }

    if (spot.id === 'harbor') {
      for (let attempt = 0; attempt < 24; attempt++) {
        const angOff = rand(-1.05, 1.05);
        const c = Math.cos(angOff);
        const s = Math.sin(angOff);
        const dirX = frame.fx * c - frame.fz * s;
        const dirZ = frame.fx * s + frame.fz * c;
        const r = rand(4.2, 18.5);
        V0.set(frame.ax + dirX * r, -0.8, frame.az + dirZ * r);
        keepOutsideHarborHull(spot, V0, 0.85);
        if (spot.clampInWater) spot.clampInWater(V0, 0.55);
        return V0.clone();
      }
    }

    let bestPt = null;
    let bestScore = -1e9;
    for (let attempt = 0; attempt < 34; attempt++) {
      const angOff = rand(-spread, spread);
      const c = Math.cos(angOff);
      const s = Math.sin(angOff);
      const dirX = frame.fx * c - frame.fz * s;
      const dirZ = frame.fx * s + frame.fz * c;
      const dist = rand(minDist, maxDist);
      V0.set(frame.ax + dirX * dist, 0, frame.az + dirZ * dist);
      const rawX = V0.x;
      const rawZ = V0.z;
      if (spot.clampInWater) spot.clampInWater(V0, 0.45);
      const clampShift = Math.hypot(V0.x - rawX, V0.z - rawZ);
      const dep = depthAtPoint(spot, V0.x, V0.z, now);
      const inZone = typeof spot.fishZone === 'function' ? spot.fishZone(V0.x, V0.z) : dep >= minDep || allowShallow;
      if (dep >= minDep && dep <= maxDep && clampShift < 1.8 && inZone) {
        return V0.clone();
      }
      // Score candidate as fallback if pond is compact or deep
      let score = -Math.abs(dep - clamp(dep, minDep, maxDep)) * 4 - clampShift * 0.6;
      if (dep < 0.34) score -= 20;
      if (inZone) score += 2.5;
      if (score > bestScore) {
        bestScore = score;
        bestPt = V0.clone();
      }
    }
    if (bestPt) return bestPt;
    V0.set(frame.ax + frame.fx * 9, 0, frame.az + frame.fz * 9);
    if (spot.clampInWater) spot.clampInWater(V0, 0.5);
    return V0.clone();
  }

  function collectCoverAnchors(spot, frame) {
    const out = [];
    const now = getNow();
    const list = Array.isArray(spot.structures) ? spot.structures : [];
    for (let i = 0; i < list.length; i++) {
      const st = list[i];
      if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.z)) continue;
      const distAng = Math.hypot(st.x - frame.ax, st.z - frame.az);
      if (distAng > 36) continue;
      const r = clamp(st.r || 1.8, 0.9, 7.2);
      out.push({ x: st.x, z: st.z, r, type: st.type || 'cover' });
    }
    // In open sea or sparse spots where structures are far offshore, synthesize near-boat/reef shadow anchors
    if (!out.length) {
      for (let k = 0; k < 2; k++) {
        const p = findSightWaterPoint(spot, frame, { minDist: 5.5, maxDist: 15.5, minDepth: 0.45, maxDepth: 999 });
        const dep = depthAtPoint(spot, p.x, p.z, now);
        if (dep >= 0.36) {
          out.push({ x: p.x, z: p.z, r: 1.5, type: 'ledge' });
        }
      }
    }
    return out;
  }

  function pickSpotSpeciesPool(spotId) {
    const entries = [];
    for (const [id, sp] of Object.entries(SPECIES)) {
      const w0 = sp && sp.where && sp.where[spotId];
      if (!w0 || w0 <= 0) continue;
      if (sp.seafood || sp.market || sp.boss) continue;
      let w = w0;
      if (spotId === 'harbor') {
        // Favor upper/coastal reef & pelagic sight-fish around the hull over abyssal-only species
        if (id === 'hairtail') w *= 0.12;
        else if (sp.len[1] > 180) w *= 0.22;
        else if (id === 'seabass' || id === 'yellowtail' || id === 'seabream' || id === 'grouper') w *= 1.45;
      }
      entries.push([id, sp, w]);
    }
    return entries;
  }

  function syncCatchWithVisualScale(c, sp, s) {
    if (!c || !sp) return c;
    const baseLenRange = Array.isArray(sp.len) ? sp.len : [sp.lengthCm || 20, sp.lengthCm || 40];
    const qClamped = clamp(Number.isFinite(c.q) ? c.q : 50, 0, 100);
    const qLenCm = Number.isFinite(sp.lengthCm)
      ? sp.lengthCm * lerp(0.75, 1.25, Math.pow(qClamped / 100, 0.9))
      : lerp(baseLenRange[0], baseLenRange[1], Math.pow(qClamped / 100, 0.9));
    const visScaleM = (s && s.fish && s.fish.group && s.fish.group.scale ? Math.abs(s.fish.group.scale.x) : 0)
      || (s && Number(s.scale))
      || (s && Number(s.lengthM))
      || 0;
    let targetCm = visScaleM > 0 ? visScaleM * 100 : (Number(s && s.lengthCm) || qLenCm);
    targetCm = Math.round(clamp(targetCm, baseLenRange[0], baseLenRange[1]) * 10) / 10;
    const span = Math.max(1e-6, baseLenRange[1] - baseLenRange[0]);
    c.q = clamp(Math.round(100 * Math.pow(clamp((targetCm - baseLenRange[0]) / span, 0, 1), 1 / 0.9)), 0, 100);
    c.lengthCm = targetCm;
    c.weightKg = Math.round(((sp.a * Math.pow(targetCm, sp.b)) / 1000) * 100) / 100;
    return c;
  }

  function buildAgentCatch(agent, modeId, m) {
    const sp = SPECIES[agent.speciesId];
    const c = makeFish(agent.speciesId, sp, agent.q);
    // Synchronously lock c.lengthCm, c.q, and c.weightKg to the visual fish scale so weight & length are 100% consistent!
    syncCatchWithVisualScale(c, sp, agent);
    agent.q = c.q;
    agent.lengthCm = c.lengthCm;
    agent.weightKg = c.weightKg;
    c.sightFish = true;
    const hk = hookFor(modeId || 'tai');
    if (hk && hk.sabiki) c.via = 'sabiki';
    else if (modeId === 'tai') c.via = liveBaitFor('tai') || profile.bait || 'dough';
    else if (modeId === 'fly') c.via = profile.fly || 'dry';
    else if (modeId === 'sea') c.via = m && m.rig === 'live' ? 'live' : m && m.rig === 'topwater' ? 'popper' : 'jig';
    else c.via = (m && m.lureDef && m.lureDef.id) || profile.lure || 'minnow';
    return c;
  }

  function queuePopulation(spot, spotDef = null) {
    clear();
    if (!spot) return;
    currentSpot = spot;
    currentSpotId = spot.id || spotDef?.id || '';
    currentSpotDef = spotDef || SPOTS.find(s => s.id === currentSpotId) || { id: currentSpotId, quality: [25, 85] };
    if (!ACTIVE_SPOTS.has(currentSpotId)) return;
    if (game.scene && !group.parent) game.scene.add(group);
    population = populateAgents(spot, currentSpotId);
  }

  function advancePopulation(deadline) {
    while (population && performance.now() < deadline) {
      if (population.next().done) population = null;
    }
    return !!population;
  }

  function populateForSpot(spot, spotDef) {
    queuePopulation(spot, spotDef);
    advancePopulation(Infinity);
    return agents;
  }

  function* populateAgents(spot, spotId) {
    const pool = pickSpotSpeciesPool(spotId);
    if (!pool.length) return agents;

    const now = getNow();
    const frame = sampleAnglerFrame(spot);
    const coverAnchors = collectCoverAnchors(spot, frame);
    const targetCount = Math.min(SPOT_FISH_COUNT[spotId] || 14, getQualityFishCap());
    const veteranCount = targetCount >= 6 && Math.random() < 0.55 ? 2 : 1;
    const vetSet = VETERAN_PREF[spotId] || new Set();
    const [qLo, qHi] = currentSpotDef.quality || [20, 85];
    const sightVisDepthPol = getSightVisDepthM(spotId, true);
    const curVisDepth = getSightVisDepthM(spotId, !!(game && game.polarized));
    const shallowBrowseMaxDep = clamp(Math.max(0.22, sightVisDepthPol + 0.14), 0.22, 0.42);

    // Create 3 smooth 3-waypoint contour loops so shoaling species cruise continuously without endpoint stalls
    const podCount = 3;
    const maxCruiseDep = spotId === 'harbor' ? 999 : 2.8;
    const maxCastR = spotId === 'villa' ? 17.5 : 21.5;
    for (let i = 0; i < podCount; i++) {
      const p0 = findSightWaterPoint(spot, frame, { minDist: 4.4, maxDist: maxCastR, minDepth: 0.35, maxDepth: maxCruiseDep });
      const p1 = findSightWaterPoint(spot, frame, { minDist: 4.8, maxDist: maxCastR, minDepth: 0.35, maxDepth: maxCruiseDep });
      const p2 = findSightWaterPoint(spot, frame, { minDist: 4.6, maxDist: maxCastR, minDepth: 0.35, maxDepth: maxCruiseDep });
      activePods.push({
        pts: [p0, p1, p2],
        cur: p0.clone(),
        phase: rand(0, 3),
        rate: rand(0.045, 0.082)
      });
    }

    for (let idx = 0; idx < targetCount; idx++) {
      const isVeteran = idx < veteranCount;
      // Ensure idx === 0 favors a >= 2.5 kg predator or benthic veteran so anglers can read live water signs
      const picked = weightedPick(pool, ([id, sp, w]) => {
        if (idx === 0 && (PREDATOR_BOIL_SPECIES.has(id) || BENTHIC_STAR_PRIMARY.has(id))) {
          const maxKg = (sp.a * Math.pow(sp.len[1], sp.b)) / 1000;
          if (maxKg >= 2.5) return w * (vetSet.has(id) ? 6.2 : 4.0);
        }
        if (isVeteran) {
          const boost = vetSet.has(id) ? 3.4 : sp.rarity >= 2 ? 1.8 : 0.25;
          return w * boost;
        }
        return w * (sp.rarity <= 2 ? 1.15 : 0.75);
      });
      if (!picked) continue;
      const [speciesId, sp] = picked;

      let q = isVeteran
        ? Math.round(rand(78, 95))
        : Math.round(clamp(lerp(Math.max(12, qLo), Math.min(72, qHi), Math.pow(Math.random(), 0.95)), 10, 74));

      let sampleC = makeFish(speciesId, sp, q);
      if (isVeteran && (PREDATOR_BOIL_SPECIES.has(speciesId) || BENTHIC_STAR_PRIMARY.has(speciesId)) && sampleC.weightKg < 2.5) {
        const maxKg = (sp.a * Math.pow(sp.len[1], sp.b)) / 1000;
        if (maxKg >= 2.6) {
          q = Math.round(rand(86, 97));
          sampleC = makeFish(speciesId, sp, q);
        }
      }
      const lengthCm = sampleC.lengthCm;
      const weightKg = sampleC.weightKg;
      const lengthM = clamp(lengthCm / 100, 0.08, 1.85);

      yield* prepareFishLook(sp.look, 0.6);

      // Reuse buildFish's standard opaque swimify materials directly (zero cloning, zero ALPHABLEND recompile!)
      const fish = buildFish(sp.look, { detail: 0.6 });
      fish.group.scale.setScalar(lengthM);
      fish.group.frustumCulled = false;
      fish.group.userData.keep = true;
      fish.group.userData.noAO = true;
      if (game && game.engine && typeof game.engine.noTransmissionAll === 'function') {
        game.engine.noTransmissionAll(fish.group);
      }
      fish.group.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false;
          o.castShadow = false;
          o.userData = o.userData || {};
          o.userData.noAO = true;
        }
      });
      const swimU = (fish.group.userData && fish.group.userData.swim) || fish.U || null;
      const uWet = swimU && swimU.uWet && swimU.uWet.value ? swimU.uWet.value : null;
      const iriBase = uWet ? uWet.y : 0.55;
      const finBase = uWet ? uWet.z : 0.95;
      const scaleBase = uWet ? uWet.w : 0.65;
      group.add(fish.group);

      // Assign ecological micro-habitat role
      let habitat = 'cruise';
      let coverAnchor = null;
      if (spotId === 'stream' && STREAM_STATION_SPECIES.has(speciesId) && !(speciesId === 'browntrout' && coverAnchors.length && Math.random() < 0.45)) {
        habitat = 'station';
      } else if (AMBUSH_SPECIES.has(speciesId) && coverAnchors.length) {
        habitat = 'ambush';
        coverAnchor = coverAnchors[idx % coverAnchors.length];
      }

      const pos = new THREE.Vector3();
      const home = new THREE.Vector3();
      let heading = rand(0, TWO_PI);
      let ambAngle = rand(0, TWO_PI);
      let ambDist = rand(1.2, 2.8);

      if (habitat === 'ambush' && coverAnchor) {
        // Hover & patrol 1.2m ~ 2.8m off structure edge facing outward/tangent
        const baseAng = Math.atan2(frame.ax - coverAnchor.x, frame.az - coverAnchor.z) + rand(-1.35, 1.35);
        ambAngle = baseAng;
        ambDist = rand(1.2, 2.8);
        const rad = coverAnchor.r + ambDist;
        pos.set(coverAnchor.x + Math.sin(ambAngle) * rad, 0, coverAnchor.z + Math.cos(ambAngle) * rad);
        if (spot.clampInWater) spot.clampInWater(pos, lengthM * 0.55 + 0.18);
        home.copy(pos);
        heading = ambAngle + (Math.random() < 0.5 ? 1.15 : -1.15);
      } else if (habitat === 'station') {
        // Stream pool & boulder-cushion lies facing upstream into spot.flowAt
        let liePt = null;
        if (coverAnchors.length && Math.random() < 0.62) {
          const b = coverAnchors[idx % coverAnchors.length];
          // Downstream/seam cushion behind mossy boulder
          V0.set(b.x + b.r + rand(0.9, 2.6), 0, b.z + rand(-1.2, 1.2));
          if (spot.clampInWater) spot.clampInWater(V0, lengthM * 0.55 + 0.2);
          if (depthAtPoint(spot, V0.x, V0.z, now) >= 0.36) liePt = V0.clone();
        }
        if (!liePt) {
          liePt = findSightWaterPoint(spot, frame, { minDist: 4.5, maxDist: 19.5, minDepth: 0.42, maxDepth: 2.8 });
        }
        pos.copy(liePt);
        home.copy(liePt);
        if (typeof spot.flowAt === 'function') {
          const fl = spot.flowAt(pos.x, pos.z);
          if (fl && (fl.x * fl.x + fl.y * fl.y) > 1e-5) {
            heading = Math.atan2(-fl.x, -fl.y);
          }
        }
      } else {
        // Contour cruiser in 0.35m ~ 2.4m visible mid-shallow band
        const pod = activePods[idx % activePods.length];
        const u = rand(0.15, 0.85);
        pos.lerpVectors(pod.pts[0], pod.pts[1], u);
        pos.x += rand(-1.6, 1.6);
        pos.z += rand(-1.6, 1.6);
        if (spot.clampInWater) spot.clampInWater(pos, lengthM * 0.55 + 0.18);
        keepOutsideHarborHull(spot, pos, lengthM * 0.55 + 0.3);
        home.copy(pos);
        heading = Math.atan2(pod.pts[1].x - pod.pts[0].x, pod.pts[1].z - pod.pts[0].z) + rand(-0.4, 0.4);
      }

      const localDep = Math.max(0.36, depthAtPoint(spot, pos.x, pos.z, now));
      const spMinD = sp.depth ? sp.depth[0] : 0.35;
      // Most fish spend their time just below realistic murky-water visibility, only
      // occasionally rising into a thin shallow browsing window.
      let prefSub;
      if (speciesId === 'sharpbelly' || speciesId === 'culter' || speciesId === 'snakehead' || speciesId === 'skipjack') {
        prefSub = rand(0.20, 0.58);
      } else if (speciesId === 'mandarin' || speciesId === 'loach' || speciesId === 'catfish' || speciesId === 'blackcarp' || speciesId === 'grouper') {
        prefSub = clamp(Math.min(localDep - 0.18, rand(0.75, 1.95)), 0.24, 2.1);
      } else if (spMinD >= 1.5) {
        prefSub = clamp(Math.min(localDep - 0.20, rand(0.65, 1.85)), 0.26, 2.05);
      } else {
        prefSub = clamp(rand(0.26, Math.min(1.45, localDep * 0.72)), 0.20, 1.85);
      }
      const deepSubMin = hiddenCruiseFloor(sightVisDepthPol);
      const deepSubMax = clamp(
        Math.min(0.75, localDep - 0.14),
        deepSubMin + 0.06,
        Math.max(deepSubMin + 0.06, Math.min(0.92, localDep - 0.12))
      );
      const deepCruiseSub = clamp(prefSub, deepSubMin, deepSubMax);
      const surfaceSubMin = glimpseSubMin(sightVisDepthPol);
      const surfaceSubMax = Math.max(surfaceSubMin + 0.02, glimpseSubMax(sightVisDepthPol));
      const shallowAnchor = findSightWaterPoint(spot, frame, {
        minDist: 3.1,
        maxDist: Math.min(maxCastR, 10.8),
        spread: 1.28,
        minDepth: 0.06,
        maxDepth: shallowBrowseMaxDep,
        allowShallow: true
      });

      const podRef = activePods[idx % activePods.length];
      const agent = {
        id: `sf_${spotId}_${idx}`,
        speciesId,
        sp,
        q,
        isVeteran,
        lengthCm,
        weightKg,
        lengthM,
        scale: lengthM,
        bodyH: (fish.look && fish.look.h) || 0.13,
        fish,
        visible: true,
        sightVisible: false,
        uWet,
        iriBase,
        finBase,
        scaleBase,
        camDist: 10,
        lastAnimAt: -99,
        habitat,
        coverAnchor,
        ambAngle,
        ambDist,
        ambDir: Math.random() < 0.5 ? 1 : -1,
        pod: podRef,
        podOffset: new THREE.Vector3(rand(-1.35, 1.35), 0, rand(-1.35, 1.35)),
        pos,
        home,
        goal: home.clone(),
        fleeGoal: home.clone(),
        heading,
        pitch: 0,
        speed: habitat === 'cruise' ? 0.45 : 0.15,
        cruiseSpeed: clamp(0.32 + (sp.run || 0.5) * 0.34 + rand(-0.06, 0.08), 0.26, 0.92),
        subDepth: deepCruiseSub,
        prefSub: deepCruiseSub,
        deepCruiseSub,
        deepCruiseBand: clamp((deepSubMax - deepSubMin) * 0.22, 0.05, 0.16),
        surfaceSub: rand(surfaceSubMin, surfaceSubMax),
        surfaceSubMin,
        surfaceSubMax,
        surfaceWindowLeft: 0,
        surfaceGapLeft: rand(5.5, 15.0),
        shallowAnchor,
        state: 'patrol',
        stateT: 0,
        spookLeft: 0,
        ignoreUntil: 0,
        interest: 0,
        inspectDist: rand(0.38, 0.84),
        inspectSide: rand(-0.26, 0.26),
        inspectT: 0,
        dartAt: null,
        dartSide: 1,
        seed: rand(0, 100),
        flowTimer: 0,
        flowX: 0.6,
        flowZ: 0,
        boilFrenzyUntil: 0,
        hotspotBoostUntil: 0,
        _lastHk: undefined,
        _hookBlocked: false,
        hookMode: null,
        hookCatch: null,
        respawnLeft: 0
      };

      enforceWaterBounds(spot, agent.pos, agent, now);
      fish.group.position.copy(agent.pos);
      fish.group.lookAt(
        agent.pos.x + Math.sin(agent.heading),
        agent.pos.y,
        agent.pos.z + Math.cos(agent.heading)
      );
      ANIM_OPTS.speed = 0.5; ANIM_OPTS.bend = 0; ANIM_OPTS.alarm = 0; ANIM_OPTS.gape = 0; ANIM_OPTS.dart = null; ANIM_OPTS.dartSide = 1;
      fish.animate(now, ANIM_OPTS);
      applySightAppearance(agent, spot, now, curVisDepth, !!(game && game.polarized), false);
      agents.push(agent);
      yield;
    }

    surfaceRippleTimer = rand(8, 16);
    boilTimer = rand(9, 18);
    hotspotSignTimer = rand(4.5, 9.0);
    return agents;
  }

  function registerHotspotZone(kind, x, z, r, duration, agent, now) {
    const slot = boilZones[boilCursor];
    boilCursor = (boilCursor + 1) % boilZones.length;
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.z = z;
    slot.r = r;
    slot.until = now + duration;
    slot.agent = agent || null;
    return slot;
  }

  function findActiveBoilAt(x, z, now, maxRadius = null) {
    let best = null;
    let bestD = 1e9;
    for (let i = 0; i < boilZones.length; i++) {
      const bz = boilZones[i];
      if (!bz.active) continue;
      if (now >= bz.until) { bz.active = false; bz.agent = null; continue; }
      const lim = maxRadius != null ? maxRadius : bz.r;
      const d = Math.hypot(x - bz.x, z - bz.z);
      if (d <= lim && d < bestD) {
        bestD = d;
        best = bz;
      }
    }
    return best;
  }

  function scheduleRisingBubble(at, x, y, z, size) {
    const slot = pendingBubbles[bubbleCursor];
    bubbleCursor = (bubbleCursor + 1) % pendingBubbles.length;
    slot.active = true;
    slot.at = at;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.size = size;
  }

  function flushPendingBubbles(now) {
    const normalPool = game && game.fx && game.fx.normal;
    for (let i = 0; i < pendingBubbles.length; i++) {
      const b = pendingBubbles[i];
      if (!b.active || now < b.at) continue;
      b.active = false;
      if (normalPool) {
        BENTHIC_RISE_BUB_SPEC.size = b.size;
        BENTHIC_RISE_BUB_SPEC.vx = rand(-0.02, 0.02);
        BENTHIC_RISE_BUB_SPEC.vz = rand(-0.02, 0.02);
        BENTHIC_RISE_BUB_SPEC.vy = rand(0.24, 0.34);
        normalPool.spawn(b.x, b.y, b.z, BENTHIC_RISE_BUB_SPEC);
      }
    }
  }

  /* Moving Benthic Feeding Bubble Trail (觅食鱼星串):
     3–5 tiny rising bubbles advancing sequentially along a rooting carp / crucian / blackcarp's
     path, creating delicate pin-prick surface dimples & a 2.4 m +35% bite-affinity hotspot! */
  function triggerBenthicBubbleTrail(fishAgent, spot, w, now) {
    const nBub = 3 + ((Math.random() * 3) | 0);
    const hx = Math.sin(fishAgent.heading);
    const hz = Math.cos(fishAgent.heading);
    const px = -hz;
    const pz = hx;
    const stepM = fishAgent.speciesId === 'crucian' ? 0.13 : 0.21;
    let midX = fishAgent.pos.x;
    let midZ = fishAgent.pos.z;

    for (let k = 0; k < nBub; k++) {
      const along = (k - 0.5) * stepM + rand(-0.03, 0.03);
      const side = rand(-0.045, 0.045);
      V2.set(fishAgent.pos.x + hx * along + px * side, 0, fishAgent.pos.z + hz * along + pz * side);
      if (spot.clampInWater) spot.clampInWater(V2, 0.36);
      keepOutsideHarborHull(spot, V2, 0.55);
      const bx = V2.x;
      const bz = V2.z;
      if (k === (nBub >> 1)) { midX = bx; midZ = bz; }
      const wy = waterYAt(spot, bx, bz, now);
      const delay = 0.05 + k * rand(0.30, 0.42);
      const str = fishAgent.speciesId === 'blackcarp'
        ? rand(0.070, 0.105)
        : fishAgent.speciesId === 'carp'
          ? rand(0.055, 0.088)
          : rand(0.040, 0.068);
      if (w && typeof w.addRipple === 'function') {
        w.addRipple(bx, bz, str, delay + 0.34);
      }
      const startY = wy - clamp(fishAgent.subDepth, 0.18, 0.58);
      const bubSz = fishAgent.speciesId === 'crucian' ? rand(0.006, 0.009) : rand(0.008, 0.012);
      scheduleRisingBubble(now + delay, bx, startY, bz, bubSz);
    }

    fishAgent.hotspotBoostUntil = Math.max(fishAgent.hotspotBoostUntil || 0, now + 14.0);
    registerHotspotZone('bubble', midX, midZ, HOTSPOT_BOOST_RADIUS_M, 14.0, fishAgent, now);
  }

  /* Subtle Baitfish Micro-Scatter Ripples (白条惊跳微澜):
     Quiet skittering surface ripples + tiny silver micro-glints over a patrolling bass / culter /
     mandarin / pike lie, opening a 2.4 m +35% bite-affinity hotspot! */
  function triggerMicroScatterTell(pred, spot, w, now) {
    const lead = Math.max(0.18, pred.lengthM * 0.44);
    V2.set(
      pred.pos.x + Math.sin(pred.heading) * lead,
      0,
      pred.pos.z + Math.cos(pred.heading) * lead
    );
    if (spot.clampInWater) spot.clampInWater(V2, 0.38);
    keepOutsideHarborHull(spot, V2, 0.60);
    const sx = V2.x;
    const sz = V2.z;
    const wy = waterYAt(spot, sx, sz, now);
    const normalPool = game && game.fx && game.fx.normal;
    const count = 3 + ((Math.random() * 3) | 0);

    for (let k = 0; k < count; k++) {
      const ang = pred.heading + rand(-0.88, 0.88);
      const r = rand(0.18, 0.78);
      const rx = sx + Math.sin(ang) * r;
      const rz = sz + Math.cos(ang) * r;
      const delay = 0.03 + k * 0.065;
      if (w && typeof w.addRipple === 'function' && (!spot.fishZone || spot.fishZone(rx, rz))) {
        w.addRipple(rx, rz, rand(0.065, 0.135), delay);
      }
      if (normalPool && k < 2) {
        const sp = rand(0.75, 1.35);
        MICRO_SCATTER_DROP_SPEC.vx = Math.sin(ang) * sp;
        MICRO_SCATTER_DROP_SPEC.vz = Math.cos(ang) * sp;
        MICRO_SCATTER_DROP_SPEC.vy = rand(0.85, 1.32);
        normalPool.spawn(sx + Math.sin(ang) * 0.08, wy + 0.015, sz + Math.cos(ang) * 0.08, MICRO_SCATTER_DROP_SPEC);
      }
    }

    pred.hotspotBoostUntil = Math.max(pred.hotspotBoostUntil || 0, now + 14.0);
    registerHotspotZone('scatter', sx, sz, HOTSPOT_BOOST_RADIUS_M, 14.0, pred, now);
  }

  /* Trigger a realistic Baitfish Scatter / Surface Boil (成群白条小鱼苗惊跳炸水) over a hunting
     large predator (kg >= 2.2), spraying silver minnow droplets + staggered fleeing ripples
     and opening a 12s hot intercept zone for anglers who read the water! */
  function triggerPredatorBoil(pred, spot, w, now) {
    const lead = Math.max(0.22, pred.lengthM * 0.52);
    V2.set(
      pred.pos.x + Math.sin(pred.heading) * lead,
      0,
      pred.pos.z + Math.cos(pred.heading) * lead
    );
    if (spot.clampInWater) spot.clampInWater(V2, 0.42);
    keepOutsideHarborHull(spot, V2, 0.65);
    const bx = V2.x;
    const bz = V2.z;
    const wy = waterYAt(spot, bx, bz, now);

    // Predator surges right up beneath the surface boil so polarized glasses catch its dorsal/tail swirl
    pred.subDepth = Math.max(0.16, Math.min(pred.subDepth, 0.22));
    pred.speed = Math.max(pred.speed, pred.cruiseSpeed * 2.15);
    pred.dartAt = now;
    pred.dartSide = Math.random() < 0.5 ? -1 : 1;
    pred.boilFrenzyUntil = Math.max(pred.boilFrenzyUntil || 0, now + 12.0);

    // 1. Heavy predator vortex boil + secondary tail-slap swirl
    const heavy = clamp(0.56 + pred.weightKg * 0.075, 0.68, 1.25);
    w.addRipple(bx, bz, heavy, 0);
    w.addRipple(bx, bz, heavy * 0.58, 0.18);

    // 2. Fleeing school of silver whitebait/minnows skittering outward in a forward fan
    const fx = game && game.fx;
    const normalPool = fx && fx.normal;
    const glowPool = fx && fx.glow;
    const nightAmt = (game && game.sky && game.sky.current) ? (game.sky.current.night || 0) : 0;
    const nMinnows = 6 + ((Math.random() * 4) | 0);
    for (let k = 0; k < nMinnows; k++) {
      const fanAng = pred.heading + rand(-1.08, 1.08);
      const sA = Math.sin(fanAng), cA = Math.cos(fanAng);
      const r1 = rand(0.32, 1.15);
      const r2 = r1 + rand(0.38, 0.78);
      const delay = 0.04 + k * 0.052;
      const mx1 = bx + sA * r1, mz1 = bz + cA * r1;
      const mx2 = bx + sA * r2, mz2 = bz + cA * r2;
      if (!spot.fishZone || spot.fishZone(mx1, mz1)) {
        w.addRipple(mx1, mz1, rand(0.14, 0.26), delay);
      }
      if (!spot.fishZone || spot.fishZone(mx2, mz2)) {
        w.addRipple(mx2, mz2, rand(0.09, 0.16), delay + 0.14);
      }
      if (normalPool) {
        const hSpd = rand(1.35, 2.75);
        BOIL_SILVER_SPEC.life = rand(0.44, 0.68);
        BOIL_SILVER_SPEC.vx = sA * hSpd;
        BOIL_SILVER_SPEC.vy = rand(1.45, 2.45);
        BOIL_SILVER_SPEC.vz = cA * hSpd;
        BOIL_SILVER_SPEC.size = rand(0.018, 0.028);
        normalPool.spawn(bx + sA * 0.12, wy + 0.02, bz + cA * 0.12, BOIL_SILVER_SPEC);
        if (glowPool && nightAmt < 0.65 && (k & 1) === 0) {
          BOIL_GLINT_SPEC.vx = sA * hSpd * 0.92;
          BOIL_GLINT_SPEC.vy = BOIL_SILVER_SPEC.vy * 0.95;
          BOIL_GLINT_SPEC.vz = cA * hSpd * 0.92;
          glowPool.spawn(bx + sA * 0.14, wy + 0.025, bz + cA * 0.14, BOIL_GLINT_SPEC);
        }
      }
    }

    // 3. Crown of fine boil spray droplets & surface mist puff (Zero-GC pre-allocated descriptors)
    if (normalPool) {
      const nSpray = 10 + Math.min(8, Math.round(pred.weightKg * 1.2));
      for (let s = 0; s < nSpray; s++) {
        const a = Math.random() * TWO_PI;
        const sp = rand(0.45, 1.55);
        BOIL_SPRAY_SPEC.life = rand(0.38, 0.66);
        BOIL_SPRAY_SPEC.vx = Math.cos(a) * sp;
        BOIL_SPRAY_SPEC.vy = rand(0.95, 2.15);
        BOIL_SPRAY_SPEC.vz = Math.sin(a) * sp;
        BOIL_SPRAY_SPEC.size = rand(0.011, 0.020);
        normalPool.spawn(bx + Math.cos(a) * 0.06, wy + 0.015, bz + Math.sin(a) * 0.06, BOIL_SPRAY_SPEC);
      }
      for (let m = 0; m < 3; m++) {
        BOIL_MIST_SPEC.vx = rand(-0.22, 0.22);
        BOIL_MIST_SPEC.vz = rand(-0.22, 0.22);
        normalPool.spawn(bx + rand(-0.08, 0.08), wy + 0.04, bz + rand(-0.08, 0.08), BOIL_MIST_SPEC);
      }
    }

    if (sfx && sfx.splash) {
      sfx.splash(clamp(0.16 + pred.weightKg * 0.022, 0.18, 0.34));
    }

    // 4. Register hot Surface Boil Zone (12s intercept aggro + 2.4m +35% bite affinity bonus!)
    pred.hotspotBoostUntil = Math.max(pred.hotspotBoostUntil || 0, now + 12.0);
    registerHotspotZone('boil', bx, bz, 2.85, 12.0, pred, now);
  }

  function resolveBaitInfo(spot, now) {
    if (!game || !game.mode || game.state === 'idle') return null;
    const m = game.mode;
    const modeId = game.modeId || (m.flyPos ? 'fly' : m.lureDef ? 'lure' : m.floatPos ? 'tai' : m.rigs ? 'sea' : '');
    if (!modeId || modeId === 'raid' || modeId === 'ice') return null;
    if (m.state === 'fight' || m.state === 'landing' || m.state === 'reveal' || game.scared) return null;

    let activeWait = false;
    let canStrike = false;

    if (modeId === 'tai') {
      activeWait = m.state === 'waiting' || (m.state === 'settling' && (m.settleT || 0) > 1.05);
      canStrike = m.state === 'waiting' && (!m.signal || m.signal.fake || m.signal.type === 'dian');
      if (!activeWait) return null;
      const raw = typeof m.baitPos === 'function' ? m.baitPos() : m.floatPos;
      if (!raw) return null;
      // Prefer exact underwater twin-hook mesh position (R.parts[4] = bait), else floatPos - tuned depth
      const hookMesh = Array.isArray(m.parts) && m.parts[4] && m.parts[4].position ? m.parts[4] : null;
      if (hookMesh && (Math.abs(hookMesh.position.x) > 1e-4 || Math.abs(hookMesh.position.z) > 1e-4)) {
        V1.copy(hookMesh.position);
      } else {
        const wy = waterYAt(spot, raw.x, raw.z, now);
        const realD = Math.max(0.22, depthAtPoint(spot, raw.x, raw.z, now));
        const setD = Math.min(realD - 0.03, m.castSetDepth || m.setDepth || realD * 0.85);
        V1.set(raw.x, wy - Math.max(0.16, setD), raw.z);
      }
      return finalizeBaitInfo(modeId, m, canStrike, spot, now, { underwater: true });
    }

    if (modeId === 'lure') {
      activeWait = m.state === 'retrieve';
      canStrike = m.state === 'retrieve';
      if (!activeWait) return null;
      const raw = typeof m.baitPos === 'function' ? m.baitPos() : m.lurePos;
      if (!raw) return null;
      V1.copy(raw);
      return finalizeBaitInfo(modeId, m, canStrike, spot, now, { underwater: true });
    }

    if (modeId === 'fly') {
      activeWait = m.state === 'drift';
      canStrike = m.state === 'drift' && !m.rise;
      if (!activeWait) return null;
      const raw = (typeof m.baitPos === 'function' ? m.baitPos() : null) || m.flyPos;
      if (!raw) return null;
      V1.copy(raw);
      const flyKind = profile.fly || 'dry';
      if (flyKind === 'nymph') V1.y -= 0.18;
      else if (flyKind === 'streamer') V1.y -= 0.24;
      return finalizeBaitInfo(modeId, m, canStrike, spot, now, { underwater: flyKind !== 'dry' });
    }

    if (modeId === 'sea') {
      if (m.rig === 'topwater') {
        activeWait = m.state === 'retrieve';
        canStrike = m.state === 'retrieve';
      } else if (m.rig === 'live') {
        activeWait = m.state === 'soak' && (m.depthM || 0) <= 5.5;
        canStrike = activeWait && !m.pred && !!(m.bait && !m.bait.eaten);
      } else {
        activeWait = m.state === 'jig' && (m.depthM || 0) <= 4.5;
        canStrike = activeWait;
      }
      if (!activeWait) return null;
      let raw = null;
      if (m.rig === 'live' && m.bait && !m.bait.eaten && m.bait.pos) raw = m.bait.pos;
      else if (typeof m.baitPos === 'function') raw = m.baitPos();
      else raw = m.lurePos || m.sinkerPos || m.jigPos;
      if (!raw) return null;
      V1.copy(raw);
      return finalizeBaitInfo(modeId, m, canStrike, spot, now, { underwater: m.rig !== 'topwater' });
    }

    return null;
  }

  function computeDietAffinity(agent, modeId, m, hotspotBoost = false) {
    const sp = agent.sp;
    const id = agent.speciesId;
    if (!sp) return 0;

    let aff = 0;
    const hk = hookFor(modeId);
    if (hk && hk.sabiki) {
      aff = (BAITFISH[id] || sp.rarity === 0) ? 1.35 : 0.02;
    } else if (modeId === 'tai') {
      const live = liveBaitFor('tai');
      if (live && BAITFISH[live]) {
        aff = (BAITFISH[live].eats && BAITFISH[live].eats[id]) || 0;
      } else {
        const baitId = profile.bait || 'dough';
        aff = (sp.bait && sp.bait[baitId]) || 0;
      }
    } else if (modeId === 'lure') {
      const lureId = (m && m.lureDef && m.lureDef.id) || profile.lure || 'minnow';
      aff = (sp.lure && sp.lure[lureId]) || 0;
    } else if (modeId === 'fly') {
      const flyId = profile.fly || 'dry';
      aff = (sp.fly && sp.fly[flyId]) || 0;
    } else if (modeId === 'sea') {
      if (m && m.rig === 'topwater') aff = (sp.lure && sp.lure.popper) || 0;
      else if (m && m.rig === 'live') {
        const bId = m.bait && m.bait.c && m.bait.c.id;
        if (bId && BAITFISH[bId] && BAITFISH[bId].eats && BAITFISH[bId].eats[id]) {
          aff = BAITFISH[bId].eats[id];
        } else {
          aff = (sp.lure && sp.lure.live) || 0;
        }
      } else {
        aff = (sp.lure && sp.lure.jig) || 0;
      }
    }

    return hotspotBoost ? aff * HOTSPOT_AFFINITY_MULT : aff;
  }

  function presentationAppeal(agent, modeId, m) {
    if (modeId === 'lure') {
      const vmag = m.lureVel ? Math.hypot(m.lureVel.x, m.lureVel.z) : 0;
      const twitched = m.lastTwitch != null && (m.t - m.lastTwitch) < 0.72;
      const style = (m.lureDef && m.lureDef.action) || 'twitch';
      let like = 0.22;
      if (style === 'twitch') like = twitched ? 1.15 : vmag > 0.16 ? 0.55 : 0.22;
      else if (style === 'hop') like = m.falling ? 1.25 : twitched ? 1.0 : (m.depth || 0) > 0.45 ? 0.52 : 0.24;
      else if (style === 'pop') like = twitched ? 1.22 : vmag < 0.12 ? 0.48 : 0.22;
      else like = vmag > 0.25 ? 0.85 : m.falling ? 0.75 : 0.20;
      if (m.falling) like = Math.max(like, 1.05);
      return like;
    }

    if (modeId === 'fly') {
      const flyKind = profile.fly || 'dry';
      const dragAmt = m.drag || 0;
      if (flyKind === 'streamer') {
        return dragAmt > 0.15 ? 1.08 : 0.82;
      }
      // Natural drag-free drift entices wary trout; heavy line drag puts them down
      if (dragAmt > 0.30) return -0.55;
      if (dragAmt > 0.20) return 0.15;
      return 1.08;
    }

    if (modeId === 'tai') {
      const ch = (game && typeof game.chumAt === 'function' && m.floatPos) ? game.chumAt(m.floatPos) : 0;
      return 0.78 + ch * 0.55;
    }

    if (modeId === 'sea') {
      if (m.rig === 'topwater') {
        const working = (m.t - (m.lastWork || -9)) < 1.0;
        const vmag = m.lureVel ? Math.hypot(m.lureVel.x, m.lureVel.z) : 0;
        return working ? 1.20 : vmag > 0.3 ? 0.75 : 0.32;
      }
      if (m.rig === 'live' && m.bait) {
        return 0.75 + (m.bait.vigor || 0.6) * 0.45;
      }
      return (m.rhythm || 0) > 0.2 || m.falling ? 0.95 : 0.45;
    }

    return 0.65;
  }

  function enterSpook(agent, threatX, threatZ, duration = 8.0, now = getNow()) {
    const spot = currentSpot;
    agent.state = 'spook';
    agent.stateT = 0;
    agent.spookLeft = Math.max(agent.spookLeft || 0, duration);
    agent.surfaceWindowLeft = 0;
    agent.interest = 0;
    agent.dartAt = now;
    agent.dartSide = Math.random() < 0.5 ? -1 : 1;

    // Pick steepest deep-water escape vector away from threat
    let awayX = agent.pos.x - threatX;
    let awayZ = agent.pos.z - threatZ;
    const al = Math.hypot(awayX, awayZ);
    if (al > 1e-4) {
      awayX /= al;
      awayZ /= al;
    } else {
      awayX = Math.sin(agent.heading + Math.PI);
      awayZ = Math.cos(agent.heading + Math.PI);
    }

    let bestX = agent.pos.x + awayX * 6.5;
    let bestZ = agent.pos.z + awayZ * 6.5;
    let bestScore = -1e9;
    if (spot) {
      for (let i = 0; i < DIRS8.length; i++) {
        const dx = DIRS8[i][0];
        const dz = DIRS8[i][1];
        const align = dx * awayX + dz * awayZ;
        if (align < -0.25) continue;
        V2.set(agent.pos.x + dx * 6.8, 0, agent.pos.z + dz * 6.8);
        if (spot.clampInWater) spot.clampInWater(V2, agent.lengthM * 0.55 + 0.25);
        keepOutsideHarborHull(spot, V2, 0.7);
        const dep = depthAtPoint(spot, V2.x, V2.z, now);
        const score = Math.min(dep, 4.5) * 1.6 + align * 2.2;
        if (score > bestScore) {
          bestScore = score;
          bestX = V2.x;
          bestZ = V2.z;
        }
      }
    }

    agent.fleeGoal.set(bestX, 0, bestZ);
    agent.heading = Math.atan2(bestX - agent.pos.x, bestZ - agent.pos.z);
    agent.speed = clamp(2.6 + (agent.sp.run || 0.5) * 1.1, 2.5, 3.9);

    const w = (spot && spot.water) || (game && game.water);
    if (w && typeof w.addRipple === 'function' && agent.subDepth < 0.95) {
      w.addRipple(agent.pos.x, agent.pos.z, agent.isVeteran ? 0.30 : 0.18);
    }
  }

  function handleCastTouchdown(lx, lz, modeId, now) {
    if (!currentSpot || !agents.length) return;
    if (now - lastCastStamp < 0.08) return;
    lastCastStamp = now;

    const isFly = modeId === 'fly';
    const m = game && game.mode;
    const hitBoil = findActiveBoilAt(lx, lz, now);
    const hitHotspot24 = findActiveBoilAt(lx, lz, now, HOTSPOT_BOOST_RADIUS_M);

    // +35% bite affinity / faster response when casting within 2.4 m of an active bubble/scatter/boil sign!
    if (hitHotspot24 && m) {
      if (m.nextBiteIn != null && m.nextBiteIn > 0.25) m.nextBiteIn /= HOTSPOT_AFFINITY_MULT;
      if (m.nextFollow != null && m.nextFollow > 0.25) m.nextFollow /= HOTSPOT_AFFINITY_MULT;
      if (m.nextRise != null && m.nextRise > 0.25) m.nextRise /= HOTSPOT_AFFINITY_MULT;
    }

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (!a.visible || a.state === 'hooked_wait' || a.state === 'spook') continue;

      const dx = lx - a.pos.x;
      const dz = lz - a.pos.z;
      const d = Math.hypot(dx, dz);

      // Reading-the-Water Hotspot Bonus: casting within 2.4m of an active bubble trail / micro-scatter / boil
      // draws the feeding fish directly onto the presentation with +35% bite affinity!
      const isHotspotTarget = !!(hitHotspot24 && (a === hitHotspot24.agent || d <= 4.8));
      const isBoilPred = !!(hitBoil && hitBoil.kind === 'boil' && (a === hitBoil.agent || (PREDATOR_BOIL_SPECIES.has(a.speciesId) && d <= 5.8)));
      if ((isBoilPred || isHotspotTarget) && d >= 0.22 && d <= 5.8) {
        const aff = computeDietAffinity(a, modeId, m, true);
        if (aff > 0.12) {
          a.ignoreUntil = 0;
          a.hotspotBoostUntil = Math.max(a.hotspotBoostUntil || 0, now + 12.0);
          if (isBoilPred) a.boilFrenzyUntil = Math.max(a.boilFrenzyUntil || 0, now + 10.5);
          a.state = 'curious';
          a.stateT = 0;
          a.goal.set(lx, 0, lz);
          a.heading = d > 1e-4 ? Math.atan2(dx, dz) : a.heading;
          a.interest = clamp(Math.max(a.interest, isBoilPred ? 0.68 : 0.52) + 0.26, 0, 0.96);
          if (isBoilPred) {
            a.dartAt = now;
            a.dartSide = Math.random() < 0.5 ? -1 : 1;
          }
          continue;
        }
      }

      // Heavy bait/lure crashing < 0.75m directly on top of a wary/big fish spooks it for 8s!
      if (!isFly && d < 0.75 && (a.isVeteran || a.q >= 52 || a.lengthCm >= 34 || d < 0.45)) {
        enterSpook(a, lx, lz, 8.0, now);
        continue;
      }

      // Feather-light fly landing OR landing in the 1.2 ~ 3.8m Golden Presentation Zone triggers attention!
      const inGoldenZone = isFly ? (d >= 0.22 && d <= 3.85) : (d >= 1.2 && d <= 3.8);
      if (inGoldenZone && now >= a.ignoreUntil) {
        const hx = Math.sin(a.heading);
        const hz = Math.cos(a.heading);
        const cosA = d > 1e-4 ? (dx * hx + dz * hz) / d : 1;
        // Lateral-frontal awareness cone (vision + lateral line pressure wave)
        if (cosA >= -0.22) {
          const aff = computeDietAffinity(a, modeId, m, !!hitHotspot24);
          if (aff > 0.15) {
            if (hitHotspot24) a.hotspotBoostUntil = Math.max(a.hotspotBoostUntil || 0, now + 12.0);
            a.state = 'curious';
            a.stateT = 0;
            a.goal.set(lx, 0, lz);
            a.interest = clamp(a.interest + (cosA > 0.25 ? 0.36 : 0.24) * (hitHotspot24 ? HOTSPOT_AFFINITY_MULT : 1.0), 0, 0.88);
          }
        }
      }
    }
  }

  function triggerHookup(agent, baitInfo, now) {
    const { modeId, m, pos: baitPos } = baitInfo;
    const spot = currentSpot;
    const w = (spot && spot.water) || (game && game.water);
    const fx = game && game.fx;
    const catchObj = buildAgentCatch(agent, modeId, m);

    if (modeId === 'lure' && m.state === 'retrieve') {
      if (m.pendingModel) {
        releaseHookedFish(game, m.pendingModel);
        m.pendingModel = null;
      }
      if (Array.isArray(m.followers) && m.followers.length) {
        for (let fi = 0; fi < m.followers.length; fi++) {
          const fo = m.followers[fi];
          if (fo && fo.model) releaseHookedFish(game, fo.model);
        }
        m.followers.length = 0;
      }
      m.state = 'bite';
      m.biteT = 0;
      m.pendingBite = catchObj;
      m.lureNod = 0.36;
      if (m.line && w) {
        const ent = lineEntry(m.line, w, now);
        if (ent && w.addRipple) w.addRipple(ent.x, ent.z, 0.26);
      }
      if ((m.depth || 0) < 0.45) {
        if (fx && fx.splash) fx.splash(baitPos.x, baitPos.z, 0.58);
        if (w && w.addRipple) w.addRipple(baitPos.x, baitPos.z, 0.46);
        if (sfx && sfx.splash) sfx.splash(0.48);
      }
      if (sfx && sfx.tick) sfx.tick();
      bus.emit('hint', 'lureBite');
      bus.emit('signal', 'bite');

      agent.state = 'hooked_wait';
      agent.stateT = 0;
      agent.hookMode = 'lure';
      agent.hookCatch = catchObj;
      setAgentVisible(agent, false);
      return true;
    }

    if (modeId === 'tai' && m.state === 'waiting') {
      const spId = agent.speciesId;
      let mainSig = 'dun';
      if (catchObj.weightKg >= 1.5) {
        mainSig = Math.random() < 0.68 ? 'hei' : 'dun';
      } else if ((spId === 'crucian' || spId === 'bream') && Math.random() < 0.45) {
        mainSig = 'song';
      } else {
        mainSig = Math.random() < 0.62 ? 'dun' : 'hei';
      }

      if (typeof m.triggerSightBite === 'function') {
        m.triggerSightBite(catchObj, mainSig);
      } else {
        // Cleanly clear any previous non-matching or leaving approacher and inject sightCatch into tai's native bite schedule
        if (m.approach && m.approach.model && (m.approach.c !== catchObj || m.approach.leaving)) {
          releaseHookedFish(game, m.approach.model);
          m.approach = null;
        }
        m.sightCatch = catchObj;
        m.pending = catchObj;
        m.nextBiteIn = Math.min(m.nextBiteIn || 1, 0.04);
        if (Array.isArray(m.schedule)) {
          m.schedule = [{ type: mainSig, at: (m.t || 0) + 0.02 }];
        }
      }

      agent.state = 'hooked_wait';
      agent.stateT = 0;
      agent.hookMode = 'tai';
      agent.hookCatch = catchObj;
      // Keep visible mouthing the bottom/suspended hook until R.hook transitions to 'fight'!
      return true;
    }

    if (modeId === 'fly' && m.state === 'drift' && !m.rise) {
      if (m.rise && m.rise.model) {
        releaseHookedFish(game, m.rise.model);
        m.rise = null;
      }
      const riseModel = hookedModel(game, catchObj);
      riseModel.group.position.copy(agent.pos);
      riseModel.group.lookAt(baitPos.x, baitPos.y, baitPos.z);
      if (game && game.scene) game.scene.add(riseModel.group);

      m.rise = {
        c: catchObj,
        model: riseModel,
        start: agent.pos.clone(),
        t: 0.125,
        phase: 'sip'
      };
      m.flyNod = 0.16;
      if (w && w.addRipple) w.addRipple(baitPos.x, baitPos.z, 0.56);
      if (fx && fx.splash) fx.splash(baitPos.x, baitPos.z, 0.22);
      if (fightSfx && fightSfx.gulp) fightSfx.gulp();
      bus.emit('signal', 'bite');

      agent.state = 'hooked_wait';
      agent.stateT = 0;
      agent.hookMode = 'fly';
      agent.hookCatch = catchObj;
      setAgentVisible(agent, false);
      return true;
    }

    if (modeId === 'sea') {
      if (m.rig === 'topwater' && m.state === 'retrieve') {
        if (m.pendingModel) { releaseHookedFish(game, m.pendingModel); m.pendingModel = null; }
        if (m.strikeModel) { releaseHookedFish(game, m.strikeModel); m.strikeModel = null; }
        m.state = 'strike';
        m.strikeT = 0.17;
        m.pendingBite = catchObj;
        const sm = hookedModel(game, catchObj);
        sm.group.position.copy(baitPos);
        if (game && game.scene) game.scene.add(sm.group);
        m.strikeModel = sm;
        const tipPos = (m.rod && m.rod.tipPos) ? m.rod.tipPos : baitPos;
        m.strikeDir = new THREE.Vector3().subVectors(baitPos, tipPos).setY(0);
        if (m.strikeDir.lengthSq() < 1e-4) m.strikeDir.set(-1, 0, -0.4);
        else m.strikeDir.normalize();

        if (fx && fx.splash) fx.splash(baitPos.x, baitPos.z, 1.25);
        if (w && w.addRipple) w.addRipple(baitPos.x, baitPos.z, 1.45);
        if (sfx && sfx.splash) sfx.splash(1.0);
        if (game) game.shake = Math.max(game.shake || 0, 0.45);
        bus.emit('signal', 'bite');
        bus.emit('hint', 'topStrike');

        agent.state = 'hooked_wait';
        agent.stateT = 0;
        agent.hookMode = 'sea';
        agent.hookCatch = catchObj;
        setAgentVisible(agent, false);
        return true;
      }

      if (m.rig === 'live' && m.state === 'soak' && !m.pred && m.bait && !m.bait.eaten) {
        if (m.pendingModel) { releaseHookedFish(game, m.pendingModel); m.pendingModel = null; }
        if (m.strikeModel) { releaseHookedFish(game, m.strikeModel); m.strikeModel = null; }
        const pm = hookedModel(game, catchObj);
        pm.group.position.copy(baitPos);
        if (game && game.scene) game.scene.add(pm.group);
        m.pred = {
          c: catchObj,
          model: pm,
          pos: baitPos.clone(),
          vel: new THREE.Vector3(),
          t: 0,
          phase: 'strike',
          L: catchObj.lengthCm
        };
        m.state = 'take';
        m.takeT = 0.56;
        m.bait.eaten = true;
        if (m.bait.model && m.bait.model.group) m.bait.model.group.visible = false;
        m.takeDir = (m.drift ? m.drift.clone() : new THREE.Vector3(-1, 0, -0.3)).setY(0).normalize();
        bus.emit('signal', 'take');
        bus.emit('hint', 'liveTake');

        agent.state = 'hooked_wait';
        agent.stateT = 0;
        agent.hookMode = 'sea';
        agent.hookCatch = catchObj;
        setAgentVisible(agent, false);
        return true;
      }

      if (m.rig === 'jig' && m.state === 'jig') {
        if (m.pendingModel) { releaseHookedFish(game, m.pendingModel); m.pendingModel = null; }
        if (m.strikeModel) { releaseHookedFish(game, m.strikeModel); m.strikeModel = null; }
        if (m.pred && m.pred.model) { releaseHookedFish(game, m.pred.model); m.pred = null; }
        m.state = 'bite';
        m.biteT = 0;
        m.jigNod = 0.34;
        m.pendingBite = catchObj;
        m.pendingModel = hookedModel(game, catchObj);
        if (w && w.addRipple) w.addRipple(baitPos.x, baitPos.z, 0.28);
        if (sfx && sfx.tick) sfx.tick();
        bus.emit('signal', 'bite');
        bus.emit('hint', 'lureBite');

        agent.state = 'hooked_wait';
        agent.stateT = 0;
        agent.hookMode = 'sea';
        agent.hookCatch = catchObj;
        setAgentVisible(agent, false);
        return true;
      }
    }

    return false;
  }

  // Event bus listeners for cast touchdown & fight resolution
  const unsubs = [];
  unsubs.push(bus.on('cast-landed', (pt) => {
    if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.z)) {
      handleCastTouchdown(pt.x, pt.z, (game && game.modeId) || 'tai', getNow());
    }
  }));

  unsubs.push(bus.on('landed', (c) => {
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.state === 'hooked_wait' && a.hookCatch && c === a.hookCatch) {
        // Caught & landed! Schedule a natural ecological replacement from deep water later
        a.state = 'caught_respawn';
        a.respawnLeft = rand(28, 48);
        a.hookCatch = null;
        setAgentVisible(a, false);
      }
    }
  }));

  unsubs.push(bus.on('result', (why) => {
    if (why === 'selfHook') return;
    const now = getNow();
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.state === 'hooked_wait') {
        // Missed strike, spat hook, or broke off: fish reappears and bolts away!
        a.hookCatch = null;
        setAgentVisible(a, true);
        enterSpook(a, a.pos.x + Math.sin(a.heading), a.pos.z + Math.cos(a.heading), 8.0, now);
      }
    }
  }));

  unsubs.push(bus.on('quality', () => {
    if (!currentSpot || !ACTIVE_SPOTS.has(currentSpotId)) return;
    const cap = getQualityFishCap();
    const hasHooked = agents.some((a) => a.state === 'hooked_wait');
    if (hasHooked) return;
    if (population) {
      queuePopulation(currentSpot, currentSpotDef);
      return;
    }
    if (agents.length > cap) {
      while (agents.length > cap) {
        const a = agents.pop();
        if (a && a.fish) {
          if (a.fish.group && a.fish.group.parent) a.fish.group.parent.remove(a.fish.group);
          if (typeof a.fish.dispose === 'function') a.fish.dispose();
          else if (a.fish.group) disposeTree(a.fish.group);
        }
      }
    } else if (agents.length < Math.min(SPOT_FISH_COUNT[currentSpotId] || 14, cap)) {
      queuePopulation(currentSpot, currentSpotDef);
    }
  }));

  function updateHookedWait(agent, dt, now, visDepthM, polarized) {
    agent.stateT += dt;
    const m = game && game.mode;
    if (!m) {
      agent.hookCatch = null;
      setAgentVisible(agent, true);
      enterSpook(agent, agent.pos.x, agent.pos.z, 8.0, now);
      return;
    }

    // If fight or landing has started for our catch, hide our patrol mesh while mode's hookedModel fights
    if (m.state === 'fight' || m.state === 'landing') {
      if (m.catch === agent.hookCatch || (m.catch && agent.hookCatch && m.catch.id === agent.speciesId)) {
        if (agent.visible) setAgentVisible(agent, false);
        if (m.fishPos) {
          agent.pos.x = m.fishPos.x;
          agent.pos.z = m.fishPos.z;
        }
        return;
      }
    }

    if (m.state === 'reveal') {
      agent.state = 'caught_respawn';
      agent.respawnLeft = rand(28, 48);
      agent.hookCatch = null;
      setAgentVisible(agent, false);
      return;
    }

    // For tai: while waiting on the float signal, mouth the underwater bait visibly!
    if (agent.hookMode === 'tai') {
      if (m.state === 'waiting' && m.pending === agent.hookCatch) {
        const hookMesh = Array.isArray(m.parts) && m.parts[4] ? m.parts[4] : null;
        const bp = hookMesh ? hookMesh.position : m.floatPos;
        if (bp) {
          const backDist = Math.max(0.06, agent.lengthM * 0.42);
          V2.set(bp.x - Math.sin(agent.heading) * backDist, bp.y, bp.z - Math.cos(agent.heading) * backDist);
          agent.pos.lerp(V2, 1 - Math.exp(-8 * dt));
          agent.subDepth = Math.max(0.16, waterYAt(currentSpot, agent.pos.x, agent.pos.z, now) - agent.pos.y);
          enforceWaterBounds(currentSpot, agent.pos, agent, now);
          const vis = applySightAppearance(agent, currentSpot, now, visDepthM, polarized, false);
          if (vis >= SIGHT_MIN_VISIBILITY) {
            agent.fish.group.position.copy(agent.pos);
            agent.fish.group.lookAt(bp.x, bp.y, bp.z);
            animateAgentIfDue(agent, now, TAI_MOUTH_ANIM);
          }
        }
        return;
      }
      if (m.state === 'striking' && m.catch === agent.hookCatch) {
        setAgentVisible(agent, false);
        return;
      }
      // Float window expired or early/empty strike missed
      agent.hookCatch = null;
      setAgentVisible(agent, true);
      enterSpook(agent, agent.pos.x, agent.pos.z, 8.0, now);
      return;
    }

    // Lure / Fly / Sea waiting for hookset
    const stillBiting = (agent.hookMode === 'lure' && m.state === 'bite' && m.pendingBite === agent.hookCatch)
      || (agent.hookMode === 'fly' && m.state === 'drift' && m.rise && m.rise.c === agent.hookCatch)
      || (agent.hookMode === 'sea' && (
        (m.state === 'strike' && m.pendingBite === agent.hookCatch)
        || (m.state === 'take' && m.pred && m.pred.c === agent.hookCatch)
        || (m.state === 'bite' && m.pendingBite === agent.hookCatch)
      ));

    if (!stillBiting && agent.stateT > 0.05) {
      agent.hookCatch = null;
      setAgentVisible(agent, true);
      enterSpook(agent, agent.pos.x, agent.pos.z, 8.0, now);
    }
  }

  function beginSurfaceBrowse(agent) {
    agent.surfaceWindowLeft = rand(3.8, 8.4);
    agent.surfaceGapLeft = rand(16.0, 30.0);
    agent.surfaceSub = rand(agent.surfaceSubMin, agent.surfaceSubMax);
  }

  function updatePatrolGoal(agent, spot, chumPos, chumActive, dt, now) {
    // Chum magnet: non-predatory species within 16m drift toward an active groundbait patch
    if (chumActive && chumPos && CHUM_LOVERS.has(agent.speciesId)) {
      const dc = Math.hypot(chumPos.x - agent.pos.x, chumPos.z - agent.pos.z);
      if (dc < 16.5) {
        const orbitA = now * 0.28 + agent.seed;
        const orbitR = 0.85 + (agent.seed % 1.9);
        agent.goal.set(
          chumPos.x + Math.cos(orbitA) * orbitR,
          0,
          chumPos.z + Math.sin(orbitA) * orbitR
        );
        return agent.cruiseSpeed * 1.05;
      }
    }

    if (agent.surfaceWindowLeft > 0 && agent.shallowAnchor) {
      const browseA = now * 0.22 + agent.seed * 0.9;
      const browseR = 0.14 + (agent.seed % 0.22);
      agent.goal.set(
        agent.shallowAnchor.x + Math.cos(browseA) * browseR,
        0,
        agent.shallowAnchor.z + Math.sin(browseA) * browseR
      );
      return agent.cruiseSpeed * 0.62;
    }

    if (agent.habitat === 'ambush' && agent.coverAnchor) {
      const cov = agent.coverAnchor;
      agent.ambAngle += dt * 0.14 * agent.ambDir;
      if (Math.sin(now * 0.27 + agent.seed) > 0.96) agent.ambDir = -agent.ambDir;
      const r = cov.r + agent.ambDist + Math.sin(now * 0.45 + agent.seed) * 0.28;
      agent.goal.set(cov.x + Math.sin(agent.ambAngle) * r, 0, cov.z + Math.cos(agent.ambAngle) * r);
      return agent.cruiseSpeed * 0.42;
    }

    if (agent.habitat === 'station') {
      // Upstream station-holding in mountain stream: hover around prime feeding lie facing into current
      agent.flowTimer -= dt;
      if (agent.flowTimer <= 0 && typeof spot.flowAt === 'function') {
        agent.flowTimer = 0.16;
        const fl = spot.flowAt(agent.pos.x, agent.pos.z);
        if (fl) {
          agent.flowX = fl.x;
          agent.flowZ = fl.y;
        }
      }
      const sway = Math.sin(now * 0.65 + agent.seed) * 0.24;
      const surge = Math.cos(now * 0.42 + agent.seed * 1.3) * 0.18;
      const flLen = Math.hypot(agent.flowX, agent.flowZ) || 1;
      const ux = -agent.flowX / flLen;
      const uz = -agent.flowZ / flLen;
      const px = -uz;
      const pz = ux;
      agent.goal.set(
        agent.home.x + ux * surge + px * sway,
        0,
        agent.home.z + uz * surge + pz * sway
      );
      return clamp(0.18 + Math.hypot(agent.pos.x - agent.goal.x, agent.pos.z - agent.goal.z) * 0.7, 0.12, 0.85);
    }

    // Cruiser pod patrol along smooth 3-waypoint contour loop
    const pod = agent.pod;
    V2.copy(pod.cur).add(agent.podOffset);
    agent.goal.set(V2.x, 0, V2.z);
    return agent.cruiseSpeed;
  }

  function update(dt) {
    if (!(dt > 0)) return;
    const stepDt = Math.min(dt, 0.05);
    const spot = currentSpot || (game && game.spot);
    if (!spot || !agents.length) return;

    const now = getNow();
    const w = spot.water || (game && game.water);
    const spotId = spot.id || currentSpotId;
    const polarized = !!(game && game.polarized);
    const visDepthM = getSightVisDepthM(spotId, polarized);
    syncCameraFrustum();
    flushPendingBubbles(now);

    // Detect dynamite blast scare
    const scaredNow = !!(game && game.scared);
    if (scaredNow && !wasScared) {
      const frame = sampleAnglerFrame(spot);
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (a.visible) enterSpook(a, frame.ax + frame.fx * 6, frame.az + frame.fz * 6, 8.0, now);
      }
    }
    wasScared = scaredNow;

    // Detect cast touchdown transitions across lure, fly, sea & tai
    const m = game && game.mode;
    const modeId = (game && game.modeId) || '';
    if (m !== prevModeRef) {
      prevModeRef = m;
      prevModeState = m ? m.state : null;
    } else if (m) {
      const st = m.state;
      if (prevModeState !== st) {
        if (modeId === 'lure' && prevModeState === 'casting' && (st === 'retrieve' || st === 'snag') && m.lurePos) {
          handleCastTouchdown(m.lurePos.x, m.lurePos.z, 'lure', now);
        } else if (modeId === 'fly' && prevModeState === 'settle' && st === 'drift' && m.flyPos) {
          handleCastTouchdown(m.flyPos.x, m.flyPos.z, 'fly', now);
        } else if (modeId === 'sea' && m.rig === 'topwater' && prevModeState === 'cast' && st === 'retrieve' && m.lurePos) {
          handleCastTouchdown(m.lurePos.x, m.lurePos.z, 'sea', now);
        } else if (modeId === 'tai' && prevModeState === 'casting' && st === 'settling' && m.floatPos) {
          handleCastTouchdown(m.floatPos.x, m.floatPos.z, 'tai', now);
        }
        prevModeState = st;
      }
    }

    // Advance shared cruiser pod contour loops (zero per-frame allocations)
    for (let i = 0; i < activePods.length; i++) {
      const pod = activePods[i];
      pod.phase = (pod.phase + stepDt * pod.rate) % 3;
      const seg = pod.phase | 0;
      const frac = pod.phase - seg;
      const sm = frac * frac * (3 - 2 * frac);
      pod.cur.lerpVectors(pod.pts[seg], pod.pts[(seg + 1) % 3], sm);
    }

    // Periodic subtle surface dimple / fish star (every 8 ~ 18s) for blind-fishing natural cues
    surfaceRippleTimer -= stepDt;
    if (surfaceRippleTimer <= 0) {
      surfaceRippleTimer = rand(8, 18);
      if (w && typeof w.addRipple === 'function' && !scaredNow) {
        let countC = 0;
        let chosen = null;
        for (let i = 0; i < agents.length; i++) {
          const a = agents[i];
          if (a.visible && a.state === 'patrol' && a.subDepth <= 1.05) {
            countC++;
            if (Math.random() * countC < 1) chosen = a;
          }
        }
        if (chosen) {
          chosen.subDepth = Math.max(0.16, Math.min(chosen.subDepth, 0.22));
          w.addRipple(chosen.pos.x, chosen.pos.z, 0.08);
        }
      }
    }

    // Periodic Reading-the-Water Live Hotspot Signs (every 5.5 ~ 10.5s) over veteran or >= 2.5 kg fish lies:
    // - Moving benthic feeding bubble trails (觅食鱼星串, 3-5 rising bubbles) for carp/crucian/blackcarp
    // - Subtle surface baitfish scatter ripples (白条惊跳微澜) for bass/culter/mandarin/pike
    hotspotSignTimer -= stepDt;
    if (hotspotSignTimer <= 0) {
      hotspotSignTimer = rand(5.5, 10.5);
      if (w && typeof w.addRipple === 'function' && !scaredNow) {
        let primaryCount = 0;
        let primaryPick = null;
        let primaryKind = '';
        let fallbackCount = 0;
        let fallbackPick = null;
        let fallbackKind = '';
        for (let i = 0; i < agents.length; i++) {
          const a = agents[i];
          if (!a.visible || !(a.isVeteran || a.weightKg >= 2.5)) continue;
          if (a.state !== 'patrol' && a.state !== 'curious') continue;
          if (a.subDepth > 2.25) continue;
          if (BENTHIC_STAR_PRIMARY.has(a.speciesId)) {
            primaryCount++;
            if (Math.random() * primaryCount < 1) { primaryPick = a; primaryKind = 'bubble'; }
          } else if (MICRO_SCATTER_PRIMARY.has(a.speciesId)) {
            primaryCount++;
            if (Math.random() * primaryCount < 1) { primaryPick = a; primaryKind = 'scatter'; }
          } else if (BENTHIC_STAR_FALLBACK.has(a.speciesId)) {
            fallbackCount++;
            if (Math.random() * fallbackCount < 1) { fallbackPick = a; fallbackKind = 'bubble'; }
          } else if (MICRO_SCATTER_FALLBACK.has(a.speciesId)) {
            fallbackCount++;
            if (Math.random() * fallbackCount < 1) { fallbackPick = a; fallbackKind = 'scatter'; }
          }
        }
        const chosen = primaryPick || fallbackPick;
        const kind = primaryPick ? primaryKind : fallbackKind;
        if (chosen) {
          if (kind === 'bubble') triggerBenthicBubbleTrail(chosen, spot, w, now);
          else triggerMicroScatterTell(chosen, spot, w, now);
        }
      }
    }

    // Periodic Baitfish Scatter / Surface Boil (every 9 ~ 18s) when a resident big predator (kg >= 2.2)
    // is actively patrolling near cover/shallows — unmistakable water-reading sign of a monster below!
    boilTimer -= stepDt;
    if (boilTimer <= 0) {
      boilTimer = rand(9, 18);
      if (w && typeof w.addRipple === 'function' && !scaredNow) {
        let predCount = 0;
        let chosenPred = null;
        for (let i = 0; i < agents.length; i++) {
          const a = agents[i];
          if (
            a.visible
            && PREDATOR_BOIL_SPECIES.has(a.speciesId)
            && a.weightKg >= 2.2
            && (a.state === 'patrol' || a.state === 'curious')
            && a.subDepth <= 2.25
          ) {
            predCount++;
            if (Math.random() * predCount < 1) chosenPred = a;
          }
        }
        if (chosenPred) {
          triggerPredatorBoil(chosenPred, spot, w, now);
        }
      }
    }

    // Active chum info
    const chumObj = game && game.chum;
    const chumActive = !!(chumObj && chumObj.until > now && chumObj.at);
    const chumPos = chumActive ? chumObj.at : null;

    // Resolve player bait in water & count active stalkers/strikers
    const baitInfo = resolveBaitInfo(spot, now);
    const baitBoilZone = baitInfo ? findActiveBoilAt(baitInfo.pos.x, baitInfo.pos.z, now) : null;
    const baitInHotspot24 = !!(baitInfo && findActiveBoilAt(baitInfo.pos.x, baitInfo.pos.z, now, HOTSPOT_BOOST_RADIUS_M));
    let activeStalkers = 0;
    let activeStriker = null;
    let surfaceBrowsers = 0;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (!a.visible) continue;
      if (a.state === 'stalk') activeStalkers++;
      else if (a.state === 'strike') activeStriker = a;
      else if (a.state === 'patrol' && a.surfaceWindowLeft > 0 && a.shallowAnchor) surfaceBrowsers++;
    }

    // Prevent legacy timer-spawned invisible duplicates while a persistent sight fish is actively closing on the bait
    if (baitInfo && (activeStalkers > 0 || activeStriker)) {
      const bm = baitInfo.m;
      if (baitInfo.modeId === 'lure' && bm.nextFollow != null) {
        bm.nextFollow = Math.max(bm.nextFollow, 1.4);
      } else if (baitInfo.modeId === 'fly' && bm.nextRise != null) {
        bm.nextRise = Math.max(bm.nextRise, 1.6);
      } else if (baitInfo.modeId === 'tai' && !bm.pending && bm.nextBiteIn != null) {
        bm.nextBiteIn = Math.max(bm.nextBiteIn, 1.2);
      }
    }

    const fitNow = baitInfo ? rigFit(spot.id, baitInfo.modeId) : 1.0;

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];

      if (a.state === 'caught_respawn') {
        a.respawnLeft -= stepDt;
        if (a.respawnLeft <= 0) {
          a.pos.copy(a.home);
          a.subDepth = a.prefSub;
          a.surfaceWindowLeft = 0;
          a.surfaceGapLeft = rand(7.0, 15.0);
          a.surfaceSub = rand(a.surfaceSubMin, a.surfaceSubMax);
          a.state = 'patrol';
          a.stateT = 0;
          a.interest = 0;
          enforceWaterBounds(spot, a.pos, a, now);
          setAgentVisible(a, true);
        }
        continue;
      }

      if (a.state === 'hooked_wait') {
        updateHookedWait(a, stepDt, now, visDepthM, polarized);
        continue;
      }

      if (a.surfaceWindowLeft > 0) {
        a.surfaceWindowLeft -= stepDt;
        if (a.surfaceWindowLeft <= 0) a.surfaceWindowLeft = 0;
      } else {
        a.surfaceGapLeft -= stepDt;
      }

      a.stateT += stepDt;
      const prevHeading = a.heading;
      let wantHeading = a.heading;
      let wantSpeed = a.cruiseSpeed;
      const cruiseSub = a.surfaceWindowLeft > 0 ? a.surfaceSub : a.deepCruiseSub;
      let wantSub = cruiseSub + Math.sin(now * 0.55 + a.seed) * (a.surfaceWindowLeft > 0 ? 0.016 : a.deepCruiseBand);
      let turnRate = 2.6;
      let animAlarm = 0;
      let animGape = 0;
      let animSpeedMul = 1.0;
      const inBoilFrenzy = (a.boilFrenzyUntil > now)
        || !!(baitBoilZone && baitBoilZone.kind === 'boil' && (a === baitBoilZone.agent || PREDATOR_BOIL_SPECIES.has(a.speciesId)));
      const hasHotspotBoost = baitInHotspot24 || (a.hotspotBoostUntil > now);

      if (
        a.state === 'patrol'
        && a.shallowAnchor
        && a.surfaceWindowLeft <= 0
        && a.surfaceGapLeft <= 0
        && !scaredNow
        && !inBoilFrenzy
        && surfaceBrowsers < SURFACE_BROWSER_MAX
      ) {
        const shallowDep = depthAtPoint(spot, a.shallowAnchor.x, a.shallowAnchor.z, now);
        if (shallowDep >= 0.06 && shallowDep <= 0.52) {
          beginSurfaceBrowse(a);
          surfaceBrowsers++;
          wantSub = a.surfaceSub;
        } else {
          a.surfaceGapLeft = rand(6.0, 12.0);
        }
      }

      // Sensory lock check -> transition from patrol / curious into 'stalk'
      if ((a.state === 'patrol' || a.state === 'curious') && baitInfo && (now >= a.ignoreUntil || inBoilFrenzy || hasHotspotBoost) && activeStalkers < 3) {
        const bp = baitInfo.pos;
        const dx = bp.x - a.pos.x;
        const dy = bp.y - a.pos.y;
        const dz = bp.z - a.pos.z;
        const dist3 = Math.hypot(dx, dy, dz);
        const distXZ = Math.hypot(dx, dz);
        const lockRange = inBoilFrenzy ? 6.0 : hasHotspotBoost ? 5.0 : 4.2;
        if (dist3 < lockRange && Math.abs(dy) < 2.45) {
          const hx = Math.sin(a.heading);
          const hz = Math.cos(a.heading);
          const cosCone = distXZ > 1e-4 ? (dx * hx + dz * hz) / distXZ : 1;
          if (cosCone >= COS_85_DEG || a.state === 'curious' || inBoilFrenzy || hasHotspotBoost) {
            const aff = computeDietAffinity(a, baitInfo.modeId, baitInfo.m, hasHotspotBoost);
            if (aff > 0.15) {
              a.state = 'stalk';
              a.stateT = 0;
              a.inspectT = 0;
              const baseInt = clamp(0.26 + (aff - 0.15) * 0.18, 0.24, 0.62);
              a.interest = Math.max(a.interest, inBoilFrenzy ? Math.max(0.72, baseInt + 0.35) : hasHotspotBoost ? baseInt * HOTSPOT_AFFINITY_MULT : baseInt);
              activeStalkers++;
            }
          }
        }
      }

      if (a.state === 'spook') {
        a.spookLeft -= stepDt;
        const dx = a.fleeGoal.x - a.pos.x;
        const dz = a.fleeGoal.z - a.pos.z;
        const dGoal = Math.hypot(dx, dz);
        if (dGoal > 0.45) {
          wantHeading = Math.atan2(dx, dz);
        }
        // Burst away for first 1.6s, then sulk deep in cover for remainder of the 8s window
        const burst = clamp(1 - a.stateT / 1.75, 0, 1);
        wantSpeed = lerp(0.18, 3.2 + (a.sp.run || 0.5) * 0.9, burst * burst);
        const curDep = depthAtPoint(spot, a.pos.x, a.pos.z, now);
        wantSub = Math.min(2.15, Math.max(a.prefSub + 0.45, curDep - 0.22));
        turnRate = 7.5;
        animAlarm = 0.85 * burst + 0.25;
        if (a.spookLeft <= 0) {
          a.state = 'patrol';
          a.stateT = 0;
        }
      } else if (a.state === 'refuse') {
        const dx = a.fleeGoal.x - a.pos.x;
        const dz = a.fleeGoal.z - a.pos.z;
        if (Math.hypot(dx, dz) > 0.3) wantHeading = Math.atan2(dx, dz);
        wantSpeed = lerp(1.35, a.cruiseSpeed, clamp(a.stateT / 1.6, 0, 1));
        wantSub = Math.min(2.0, a.prefSub + 0.28);
        turnRate = 5.5;
        animAlarm = 0.35;
        if (a.stateT > 1.8) {
          a.state = 'patrol';
          a.stateT = 0;
        }
      } else if (a.state === 'stalk') {
        if (!baitInfo) {
          a.state = 'patrol';
          a.stateT = 0;
          a.interest *= 0.4;
        } else {
          const bp = baitInfo.pos;
          const aff = computeDietAffinity(a, baitInfo.modeId, baitInfo.m, hasHotspotBoost);
          const dx = bp.x - a.pos.x;
          const dy = bp.y - a.pos.y;
          const dz = bp.z - a.pos.z;
          const dist3 = Math.hypot(dx, dy, dz);
          const distXZ = Math.hypot(dx, dz);

          if (aff <= 0.15 || dist3 > (inBoilFrenzy ? 6.8 : hasHotspotBoost ? 5.9 : 5.4) || a.stateT > 11.5) {
            a.state = 'patrol';
            a.stateT = 0;
            a.interest = 0;
          } else {
            wantHeading = distXZ > 1e-4 ? Math.atan2(dx, dz) : a.heading;
            turnRate = inBoilFrenzy ? 7.2 : 5.2;
            animAlarm = (inBoilFrenzy ? 0.55 : 0.38) + a.interest * 0.35;

            const wyB = waterYAt(spot, a.pos.x, a.pos.z, now);
            const baitSub = Math.max(0.16, wyB - bp.y);
            wantSub = lerp(a.subDepth, clamp(baitSub + 0.06, 0.16, 2.18), 0.85);

            // Approach smoothly to 0.35 ~ 0.9m inspection stand-off (tighter & faster in boil frenzy!)
            const holdR = clamp(a.inspectDist * (1.05 - a.interest * 0.32), 0.35, 0.90) * (inBoilFrenzy ? 0.62 : hasHotspotBoost ? 0.82 : 1.0);
            if (distXZ > holdR + 0.08) {
              const baseSpd = clamp(0.45 + (distXZ - holdR) * 0.55 + a.interest * 0.35, 0.38, 1.65);
              wantSpeed = inBoilFrenzy ? clamp(baseSpd * 1.48, 0.75, 2.35) : baseSpd;
            } else {
              // Hovering close, pectoral fins flared, inspecting the bait
              wantSpeed = 0.12 + Math.abs(Math.sin(now * 2.1 + a.seed)) * 0.08;
              a.inspectT += stepDt;
            }

            const appeal = presentationAppeal(a, baitInfo.modeId, baitInfo.m);
            let rateGain = appeal * (0.42 + Math.min(1.6, aff) * 0.32) * (0.78 + 0.22 * clamp(fitNow, 0.5, 1.4)) - 0.10;
            if (inBoilFrenzy) {
              rateGain = Math.max(0.55, rateGain * 1.72 + 0.46);
            } else if (hasHotspotBoost && rateGain > 0) {
              rateGain *= HOTSPOT_AFFINITY_MULT;
            }
            a.interest = clamp(a.interest + rateGain * stepDt, 0, 1.05);

            // Coarse-line / dragging-fly refusal on wary high-quality veterans! (Zero-GC cached hookFit)
            const coarseThresh = inBoilFrenzy ? 0.36 : 0.55;
            const coarseRefusal = fitNow < coarseThresh && (a.isVeteran || a.q >= 68);
            const flyDragRefusal = baitInfo.modeId === 'fly' && (baitInfo.m.drag || 0) > 0.28 && (a.isVeteran || a.q >= 55);
            const hk = hookFor(baitInfo.modeId);
            if (a._lastHk !== hk) {
              a._lastHk = hk;
              a._hookBlocked = !!(hk && !hk.sabiki && hookFit(hk, a.weightKg).take < 0.22);
            }
            const hookBlocked = a._hookBlocked;

            if ((coarseRefusal || flyDragRefusal || hookBlocked) && dist3 < 0.92 && a.inspectT > 0.72) {
              const refuseProb = hookBlocked ? 0.95 : flyDragRefusal ? 0.85 : clamp(0.62 + (coarseThresh - fitNow) * 2.5, 0.55, 0.92);
              if (Math.random() < refuseProb) {
                a.state = 'refuse';
                a.stateT = 0;
                a.interest = 0;
                a.ignoreUntil = now + rand(7.5, 12.5);
                a.dartAt = now;
                a.dartSide = Math.random() < 0.5 ? -1 : 1;
                const turnAway = a.heading + Math.PI * (0.8 + rand(-0.15, 0.15)) * a.dartSide;
                a.fleeGoal.set(a.pos.x + Math.sin(turnAway) * 4.2, 0, a.pos.z + Math.cos(turnAway) * 4.2);
                if (a.subDepth < 0.95) {
                  if (w && typeof w.addRipple === 'function') w.addRipple(a.pos.x, a.pos.z, a.isVeteran ? 0.28 : 0.22);
                  if (a.subDepth < 0.45) {
                    if (game && game.fx && game.fx.splash) game.fx.splash(a.pos.x, a.pos.z, 0.15);
                    if (sfx && sfx.splash) sfx.splash(0.15);
                  }
                }
                if (baitInfo.modeId === 'fly' || baitInfo.modeId === 'lure') {
                  bus.emit('cast-grade', 'refuse');
                }
              } else {
                // Rare bold override: veteran ignores thick leader on an irresistible twitch!
                a.inspectT = -1.5;
              }
            }

            // Commit to intercept strike!
            if (a.state === 'stalk' && a.interest >= 0.98 && !activeStriker && baitInfo.canStrike) {
              a.state = 'strike';
              a.stateT = 0;
              a.dartAt = now;
              a.dartSide = Math.random() < 0.5 ? -1 : 1;
              activeStriker = a;
            }
          }
        }
      } else if (a.state === 'strike') {
        if (!baitInfo || !baitInfo.canStrike || a.stateT > 2.8) {
          a.state = 'patrol';
          a.stateT = 0;
          a.interest = 0.25;
          if (w && typeof w.addRipple === 'function' && a.subDepth < 0.65) {
            w.addRipple(a.pos.x, a.pos.z, 0.18);
          }
        } else {
          const bp = baitInfo.pos;
          const dx = bp.x - a.pos.x;
          const dy = bp.y - a.pos.y;
          const dz = bp.z - a.pos.z;
          const dist3 = Math.hypot(dx, dy, dz);
          const distXZ = Math.hypot(dx, dz);

          if (distXZ > 1e-4) wantHeading = Math.atan2(dx, dz);
          turnRate = 11.0;
          wantSpeed = clamp(2.35 + (a.sp.run || 0.6) * 1.35, 2.4, 4.2);
          const wyS = waterYAt(spot, a.pos.x, a.pos.z, now);
          wantSub = clamp(wyS - bp.y, 0.16, 2.2);
          animAlarm = 0.95;
          animGape = smooth(0.95, 0.24, dist3);

          // Mouth-to-bait distance check (snout leads center by ~0.45 * lengthM)
          const snoutX = a.pos.x + Math.sin(a.heading) * a.lengthM * 0.42;
          const snoutZ = a.pos.z + Math.cos(a.heading) * a.lengthM * 0.42;
          const snoutDist = Math.hypot(bp.x - snoutX, bp.y - a.pos.y, bp.z - snoutZ);

          if (dist3 < 0.28 || snoutDist < 0.26) {
            if (triggerHookup(a, baitInfo, now)) {
              continue;
            } else {
              a.state = 'patrol';
              a.stateT = 0;
              a.interest = 0;
            }
          }
        }
      } else if (a.state === 'curious') {
        const dx = a.goal.x - a.pos.x;
        const dz = a.goal.z - a.pos.z;
        const dg = Math.hypot(dx, dz);
        if (dg > 0.5) wantHeading = Math.atan2(dx, dz);
        wantSpeed = dg > 1.1 ? a.cruiseSpeed * 1.15 : 0.22;
        turnRate = 4.2;
        animAlarm = 0.28;
        if (a.stateT > 3.2) {
          a.state = 'patrol';
          a.stateT = 0;
        }
      } else {
        // 'patrol'
        a.interest = Math.max(0, a.interest - stepDt * 0.15);
        wantSpeed = updatePatrolGoal(a, spot, chumPos, chumActive, stepDt, now);
        const dx = a.goal.x - a.pos.x;
        const dz = a.goal.z - a.pos.z;
        const dg = Math.hypot(dx, dz);

        if (a.habitat === 'station') {
          // Face upstream into the flow while drifting gently onto the station lie
          const flMag = Math.hypot(a.flowX, a.flowZ);
          const upHeading = flMag > 1e-4 ? Math.atan2(-a.flowX, -a.flowZ) : a.heading;
          if (dg > 0.85) {
            // Swim back to lie, then align upstream
            wantHeading = Math.atan2(dx, dz);
            wantSpeed = clamp(dg * 0.55, 0.3, 0.95);
          } else {
            wantHeading = upHeading + Math.sin(now * 0.8 + a.seed) * 0.08;
            // Slide subtly toward lie without turning downstream
            a.pos.x += dx * Math.min(1, stepDt * 1.4);
            a.pos.z += dz * Math.min(1, stepDt * 1.4);
            wantSpeed = 0.04;
            animSpeedMul = clamp(0.55 + flMag * 0.85, 0.5, 1.55);
          }
        } else if (a.habitat === 'ambush' && a.coverAnchor) {
          if (dg > 0.35) {
            wantHeading = Math.atan2(dx, dz);
          } else {
            // Face tangent/outward from cover watching open water
            const outAng = Math.atan2(a.pos.x - a.coverAnchor.x, a.pos.z - a.coverAnchor.z);
            wantHeading = outAng + a.ambDir * 0.95;
            wantSpeed = 0.08;
          }
        } else if (dg > 0.35) {
          wantHeading = Math.atan2(dx, dz) + Math.sin(now * 0.7 + a.seed) * 0.14;
        }
      }

      // Smooth kinematics & vertical depth damping
      const kTurn = 1 - Math.exp(-turnRate * stepDt);
      a.heading = angleLerp(a.heading, wantHeading, kTurn);
      a.speed = damp(a.speed, wantSpeed, a.state === 'strike' || a.state === 'spook' ? 9.0 : 4.0, stepDt);
      const prevY = a.pos.y;
      a.subDepth = damp(a.subDepth, wantSub, a.state === 'strike' ? 8.5 : 2.6, stepDt);

      a.pos.x += Math.sin(a.heading) * a.speed * stepDt;
      a.pos.z += Math.cos(a.heading) * a.speed * stepDt;

      const bInfo = enforceWaterBounds(spot, a.pos, a, now);
      if (bInfo.hitBoundary && a.state !== 'strike') {
        // Glide tangentially along bank/wall instead of pushing into it
        const corrAng = Math.atan2(bInfo.corrX, bInfo.corrZ);
        a.heading = angleLerp(a.heading, corrAng, 0.38);
        if (a.habitat === 'ambush') a.ambDir = -a.ambDir;
      }

      // Subtle pitch toward vertical motion
      const vy = (a.pos.y - prevY) / Math.max(stepDt, 1e-3);
      let wantPitch = clamp(vy * 0.32, -0.42, 0.48);
      
      if (a.state === 'stalk' && a.inspectT > 0 && baitInfo) {
        const dyB = baitInfo.pos.y - a.pos.y;
        const dxB = baitInfo.pos.x - a.pos.x;
        const dzB = baitInfo.pos.z - a.pos.z;
        const distHoriz = Math.max(0.1, Math.hypot(dxB, dzB));
        wantPitch = clamp(Math.atan2(dyB, distHoriz), -0.24, 0.24);
      }

      a.pitch = damp(a.pitch, wantPitch, 6.0, stepDt);

      const wasVis = a.fish.group.visible;
      const vis = applySightAppearance(a, spot, now, visDepthM, polarized, true);
      if (vis < SIGHT_MIN_VISIBILITY) {
        continue;
      }

      const g = a.fish.group;
      g.position.copy(a.pos);
      V3.set(
        a.pos.x + Math.sin(a.heading),
        a.pos.y + Math.sin(a.pitch),
        a.pos.z + Math.cos(a.heading)
      );
      g.lookAt(V3);

      const yawVel = wrapAngle(a.heading - prevHeading) / Math.max(stepDt, 1e-3);
      const spineBend = clamp(-yawVel * 0.24, -0.62, 0.62);
      const bodyLenSpd = (a.habitat === 'station' && a.state === 'patrol' && a.speed < 0.15)
        ? animSpeedMul
        : clamp((a.speed / Math.max(0.22, a.lengthM * 1.45)) * animSpeedMul, 0.16, 2.8);

      ANIM_OPTS.speed = bodyLenSpd;
      ANIM_OPTS.bend = spineBend;
      ANIM_OPTS.alarm = animAlarm;
      ANIM_OPTS.gape = animGape;
      ANIM_OPTS.dart = a.dartAt;
      ANIM_OPTS.dartSide = a.dartSide;
      animateAgentIfDue(a, now, ANIM_OPTS, !wasVis);
    }
  }

  function clear() {
    population?.return();
    population = null;
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i];
      if (a && a.fish) {
        if (a.fish.group && a.fish.group.parent) {
          a.fish.group.parent.remove(a.fish.group);
        }
        if (typeof a.fish.dispose === 'function') a.fish.dispose();
        else if (a.fish.group) disposeTree(a.fish.group);
      }
    }
    agents.length = 0;
    activePods.length = 0;
    for (let i = 0; i < boilZones.length; i++) {
      boilZones[i].active = false;
      boilZones[i].agent = null;
    }
    for (let i = 0; i < pendingBubbles.length; i++) {
      pendingBubbles[i].active = false;
    }
    currentSpot = null;
    currentSpotDef = null;
    currentSpotId = '';
  }

  function dispose() {
    clear();
    for (let i = 0; i < unsubs.length; i++) {
      if (typeof unsubs[i] === 'function') unsubs[i]();
    }
    unsubs.length = 0;
    if (group.parent) group.parent.remove(group);
  }

  return {
    group,
    agents,
    boilZones,
    hotspotZones: boilZones,
    populateForSpot, queuePopulation, advancePopulation,
    update,
    clear,
    dispose,
    hasHotspotAt(x, z, radius = HOTSPOT_BOOST_RADIUS_M) {
      return !!findActiveBoilAt(x, z, getNow(), radius);
    },
    spookAt(x, z, duration = 8.0) {
      const now = getNow();
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (!a.visible) continue;
        if (Math.hypot(a.pos.x - x, a.pos.z - z) < 2.2) {
          enterSpook(a, x, z, duration, now);
        }
      }
    },
    get spotId() {
      return currentSpotId;
    }
  };
}
