/* 3D Hook & Terminal Tackle Physics (Zero-GC per-frame solver):
   1. Ready-State Aerial Spherical Compound Pendulum & Rigid Ground/Deck Contact:
      - Suspends 3D float/sinker/hooks or lures on a short main line (0.55m ~ 0.95m) from the
        rod tip-top ring under real gravity (g = 9.81 m/s²), air drag, breeze, and camera/rod inertia.
      - Torsional shank spin reflects sky light organically as the angler turns or moves the rod.
      - Sphere contact (r = 0.025m / 0.018m) against groundAt, solidTop, boat deck & hull colliders
        lays sinkers, hooks and lures naturally on wooden boards, fiberglass decks, or grass with
        realistic line slack — zero clipping into decks, rocks, or concrete.
   2. Underwater Layered Settling & Seabed Contact (Float / 台钓):
      - Sinker drops fast under gravity -> once seated, twin hook-links flutter down along curved
        pendulum arcs (~1.2s enticing sweep); independent r = 0.018m hook spheres rest flat at
        bedY + 0.016m without piercing silt or stones.
   3. Underwater Lure / Jig Hydrodynamic Attitude & Bottom Rock Tap:
      - 3D pitch/roll solved from relative flow velocity (vx, vy, vz) and gravity restoring torque
        (nose-up on upward jerk, nose-down dive or leaf-flutter oscillation on free fall).
      - Seabed rock contact (y <= bedY + 0.025m) triggers physical rebound impulse, fine benthic
        silt particles, and crisp tactile "Bottom Tap" feedback. */

import * as THREE from 'three';
import { clamp, lerp, damp, smooth } from './core_slimshi.js';

const G = 9.81;
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);

// Module-level scratch registers (strictly synchronous, zero heap allocation in hot loops)
const S0 = new THREE.Vector3();
const S1 = new THREE.Vector3();
const S2 = new THREE.Vector3();
const S3 = new THREE.Vector3();
const S4 = new THREE.Vector3();
const S5 = new THREE.Vector3();
const S6 = new THREE.Vector3();
const Q0 = new THREE.Quaternion();
const Q1 = new THREE.Quaternion();
const M0 = new THREE.Matrix4();

function sampleSurfaceFloor(x, z, refY, opts) {
  let floorY = -1e9;
  if (opts) {
    if (typeof opts.groundAt === 'function') {
      const gy = opts.groundAt(x, z);
      if (Number.isFinite(gy) && gy > floorY) floorY = gy;
    }
    if (typeof opts.solidTop === 'function') {
      const sy = opts.solidTop(x, z, refY + 0.45);
      if (sy != null && Number.isFinite(sy) && sy > floorY) floorY = sy;
    }
    if (typeof opts.deckAt === 'function') {
      const dy = opts.deckAt(x, z, refY);
      if (dy != null && Number.isFinite(dy) && dy > floorY) floorY = dy;
    }
  }
  return floorY;
}

function pushSphereColliders(p, radius, colliders) {
  if (!colliders || !colliders.length) return false;
  let hit = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c) continue;
    if (c.fn) {
      S5.copy(p);
      if (c.fn(p, 0)) {
        // Expand slightly by hook/lure radius along push direction
        S6.subVectors(p, S5);
        const dl = S6.length();
        if (dl > 1e-5) p.addScaledVector(S6, radius / dl);
        hit = true;
      }
      continue;
    }
    let cx, cy, cz;
    if (c.b && c.a) {
      S5.subVectors(c.b, c.a);
      const t = clamp(S6.subVectors(p, c.a).dot(S5) / Math.max(1e-9, S5.lengthSq()), 0, 1);
      cx = c.a.x + S5.x * t;
      cy = c.a.y + S5.y * t;
      cz = c.a.z + S5.z * t;
    } else if (c.c) {
      cx = c.c.x; cy = c.c.y; cz = c.c.z;
    } else continue;
    const needR = (c.r || 0) + radius;
    const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d < needR) {
      if (d < 1e-6) p.y = cy + needR;
      else {
        const k = needR / d;
        p.set(cx + dx * k, cy + dy * k, cz + dz * k);
      }
      hit = true;
    }
  }
  return hit;
}

export function createHookPhysics(cfg = {}) {
  const hangLenBase = clamp(cfg.hangLen || 0.66, 0.55, 0.95);
  const subLenBase = clamp(cfg.subLen || 0.22, 0.08, 0.36);
  const massG = Math.max(1.5, cfg.massG || 8);
  const lureId = cfg.lureId || 'minnow';

  // Persistent state vectors & quaternions (pre-allocated once per mode rig)
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const subPos = new THREE.Vector3();
  const subVel = new THREE.Vector3();
  const prevTip = new THREE.Vector3();

  // Underwater tai rig state
  const swivPos = new THREE.Vector3();
  const swivVel = new THREE.Vector3();
  const shotPos = new THREE.Vector3();
  const hook1Pos = new THREE.Vector3();
  const hook2Pos = new THREE.Vector3();
  const hook1Vel = new THREE.Vector3();
  const hook2Vel = new THREE.Vector3();
  const hook1Quat = new THREE.Quaternion();
  const hook2Quat = new THREE.Quaternion();

  // Lure / jig orientation state
  const quat = new THREE.Quaternion();
  const restDir = new THREE.Vector3(0, 0, 1);
  const prevLurePos = new THREE.Vector3();
  const computedVel = new THREE.Vector3();

  let primed = false;
  let taiPrimed = false;
  let lurePrimed = false;
  let spinAngle = 0;
  let spinVel = 0;
  let groundLie = 0;
  let subGroundLie = 0;
  let settleTimer = 0;
  let smoothPitch = 0;
  let smoothRoll = 0;
  let smoothYaw = 0;
  let lastTapAt = -99;
  let wasOnBottom = false;
  let reboundVy = 0;

  const state = {
    pos,
    vel,
    subPos,
    subVel,
    shotPos,
    swivPos,
    hook1Pos,
    hook2Pos,
    hook1Quat,
    hook2Quat,
    quat,
    hangLen: hangLenBase,
    subLen: subLenBase,
    effSlack: 0,
    groundLie: 0,
    subGroundLie: 0,
    onGround: false,
    spinAngle: 0,
    pitch: 0,
    roll: 0,
    bottomTap: 0,
    reboundVy: 0,

    reset(tipPos = null) {
      primed = false;
      taiPrimed = false;
      lurePrimed = false;
      vel.set(0, 0, 0);
      subVel.set(0, 0, 0);
      swivVel.set(0, 0, 0);
      hook1Vel.set(0, 0, 0);
      hook2Vel.set(0, 0, 0);
      spinVel = 0;
      groundLie = 0;
      subGroundLie = 0;
      settleTimer = 0;
      wasOnBottom = false;
      reboundVy = 0;
      state.bottomTap = 0;
      state.onGround = false;
      if (tipPos) {
        pos.set(tipPos.x, tipPos.y - hangLenBase, tipPos.z);
        subPos.set(tipPos.x, tipPos.y - hangLenBase - subLenBase, tipPos.z);
        prevTip.copy(tipPos);
        primed = true;
      }
    },

    /* 1. Ready-State Aerial 3D Spherical Compound Pendulum + Zero-Clipping Ground Rest */
    stepAerial(dt, tipPos, opts = null) {
      if (!tipPos || !Number.isFinite(tipPos.x + tipPos.y + tipPos.z)) return state;
      const dts = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.001, 0.05);
      const L1 = clamp((opts && opts.hangLen) || hangLenBase, 0.55, 0.95);
      const L2 = clamp((opts && opts.subLen) || subLenBase, 0.08, 0.36);
      state.hangLen = L1;
      state.subLen = L2;
      const radius = (opts && opts.radius) || 0.025;
      const hookR = 0.018;

      if (!primed || pos.distanceToSquared(tipPos) > 9.0) {
        pos.set(tipPos.x, tipPos.y - L1, tipPos.z);
        const f0 = sampleSurfaceFloor(pos.x, pos.z, tipPos.y, opts);
        if (pos.y < f0 + radius) pos.y = f0 + radius;
        subPos.set(pos.x, pos.y - L2, pos.z);
        const f1 = sampleSurfaceFloor(subPos.x, subPos.z, pos.y, opts);
        if (subPos.y < f1 + hookR) subPos.y = f1 + hookR;
        vel.set(0, 0, 0);
        subVel.set(0, 0, 0);
        prevTip.copy(tipPos);
        restDir.set(0.15, 0, 0.98).normalize();
        primed = true;
      }

      // Tip velocity impulse gives responsive inertial swing when panning view or flicking rod
      S0.subVectors(tipPos, prevTip).multiplyScalar(1 / dts);
      prevTip.copy(tipPos);
      const tipSpd = S0.length();
      if (tipSpd > 14) S0.multiplyScalar(14 / tipSpd);

      // Mass-dependent air damping: 200g sea jig has high inertia; 4g float rig feels every breeze
      const massNorm = clamp(Math.log10(massG + 1) / 2.35, 0.15, 1.0);
      const airDamp = lerp(2.35, 1.05, massNorm);
      const windScale = lerp(0.26, 0.05, massNorm);
      const wind = opts && opts.wind;
      const wx = wind ? wind.x * windScale : 0;
      const wz = wind ? wind.z * windScale : 0;

      const SUBSTEPS = dts > 0.022 ? 2 : 1;
      const h = dts / SUBSTEPS;
      let hitGround1 = false;
      let hitGround2 = false;

      for (let st = 0; st < SUBSTEPS; st++) {
        // Interpolate tip across substep
        const uSub = (st + 1) / SUBSTEPS;
        S1.copy(tipPos).addScaledVector(S0, -(1 - uSub) * dts);

        // Primary pendulum mass integration under real g = 9.81 m/s² + aerodynamic drag
        vel.x += (wx - vel.x * airDamp) * h;
        vel.y += (-G - vel.y * (airDamp * 0.65)) * h;
        vel.z += (wz - vel.z * airDamp) * h;
        pos.addScaledVector(vel, h);

        // Ground / wooden platform / boat fiberglass deck / hull collision BEFORE & AFTER tether
        const floor1 = sampleSurfaceFloor(pos.x, pos.z, S1.y, opts);
        if (pos.y < floor1 + radius) {
          pos.y = floor1 + radius;
          if (vel.y < 0) vel.y *= -0.10;
          vel.x *= Math.exp(-9.5 * h);
          vel.z *= Math.exp(-9.5 * h);
          hitGround1 = true;
        }
        if (opts && opts.colliders && pushSphereColliders(pos, radius, opts.colliders)) {
          vel.multiplyScalar(Math.exp(-6.0 * h));
          hitGround1 = true;
        }
        // Water surface buoyancy for floating lures / floats if tip is dipped right to the water
        if (opts && opts.floatOnWater && typeof opts.waterAt === 'function') {
          const wy = opts.waterAt(pos.x, pos.z);
          if (pos.y < wy + 0.008) {
            pos.y = wy + 0.008;
            if (vel.y < 0) vel.y *= 0.2;
            vel.x *= Math.exp(-5.0 * h);
            vel.z *= Math.exp(-5.0 * h);
          }
        }

        // Inextensible flexible tether constraint: |pos - S1| <= L1 (allows slack when resting on deck!)
        S2.subVectors(pos, S1);
        const dist1 = S2.length();
        if (dist1 > L1 && dist1 > 1e-6) {
          S2.multiplyScalar(1 / dist1); // outward unit radial
          pos.copy(S1).addScaledVector(S2, L1);
          // Remove outward radial velocity relative to moving rod tip
          const vRelRad = (vel.x - S0.x) * S2.x + (vel.y - S0.y) * S2.y + (vel.z - S0.z) * S2.z;
          if (vRelRad > 0) {
            vel.addScaledVector(S2, -vRelRad * 0.98);
          }
          // Re-verify ground floor if tether pulled horizontally into a rising step/rail
          const floor1b = sampleSurfaceFloor(pos.x, pos.z, S1.y, opts);
          if (pos.y < floor1b + radius) {
            pos.y = floor1b + radius;
            if (vel.y < 0) vel.y = 0;
            hitGround1 = true;
          }
        }

        // Coupled Secondary Sub-Pendulum (sinker / baited twin hooks below primary float/swivel)
        subVel.x += (wx * 1.15 - subVel.x * (airDamp * 1.15)) * h;
        subVel.y += (-G - subVel.y * (airDamp * 0.75)) * h;
        subVel.z += (wz * 1.15 - subVel.z * (airDamp * 1.15)) * h;
        subPos.addScaledVector(subVel, h);

        const floor2 = sampleSurfaceFloor(subPos.x, subPos.z, pos.y + 0.25, opts);
        if (subPos.y < floor2 + hookR) {
          subPos.y = floor2 + hookR;
          if (subVel.y < 0) subVel.y *= -0.08;
          subVel.x *= Math.exp(-11.0 * h);
          subVel.z *= Math.exp(-11.0 * h);
          hitGround2 = true;
        }
        if (opts && opts.colliders && pushSphereColliders(subPos, hookR, opts.colliders)) {
          subVel.multiplyScalar(Math.exp(-6.5 * h));
          hitGround2 = true;
        }

        S3.subVectors(subPos, pos);
        const dist2 = S3.length();
        if (dist2 > L2 && dist2 > 1e-6) {
          S3.multiplyScalar(1 / dist2);
          subPos.copy(pos).addScaledVector(S3, L2);
          const svRel = (subVel.x - vel.x) * S3.x + (subVel.y - vel.y) * S3.y + (subVel.z - vel.z) * S3.z;
          if (svRel > 0) {
            subVel.addScaledVector(S3, -svRel * 0.96);
            // Slight back-reaction onto primary node (compound pendulum coupling!)
            vel.addScaledVector(S3, svRel * 0.18);
          }
          const floor2b = sampleSurfaceFloor(subPos.x, subPos.z, pos.y + 0.25, opts);
          if (subPos.y < floor2b + hookR) {
            subPos.y = floor2b + hookR;
            if (subVel.y < 0) subVel.y = 0;
            hitGround2 = true;
          }
        }
      }

      // Torsional shank / lure axial rotation catching sky reflections
      const latTorque = (S0.x * Math.cos(spinAngle) - S0.z * Math.sin(spinAngle)) * 0.85
        + (vel.x * 0.35 - vel.z * 0.35);
      spinVel += (latTorque - spinAngle * 4.2 - spinVel * 1.85) * dts;
      if (hitGround1) spinVel *= Math.exp(-8 * dts);
      spinAngle = clamp(spinAngle + spinVel * dts, -1.35, 1.35);
      state.spinAngle = spinAngle;

      // Ground-rest posture: smoothly lay lure/float/hooks on their side as slack develops
      const span1 = tipPos.distanceTo(pos);
      const slack1 = Math.max(0, L1 - span1);
      state.effSlack = slack1;
      state.onGround = hitGround1 || hitGround2;

      const wantLie1 = hitGround1 ? clamp(0.38 + slack1 / Math.max(0.08, L1 * 0.42), 0.35, 1.0) : 0;
      groundLie = damp(groundLie, wantLie1, hitGround1 ? 12 : 8, dts);
      state.groundLie = groundLie;

      const span2 = pos.distanceTo(subPos);
      const wantLie2 = hitGround2 ? clamp(0.45 + Math.max(0, L2 - span2) / Math.max(0.05, L2 * 0.45), 0.4, 1.0) : 0;
      subGroundLie = damp(subGroundLie, wantLie2, hitGround2 ? 12 : 8, dts);
      state.subGroundLie = subGroundLie;

      // Stable horizontal rest direction so a grounded lure lies along its approach vector
      const hv = Math.hypot(vel.x, vel.z);
      if (hv > 0.04) {
        S4.set(vel.x / hv, 0, vel.z / hv);
        restDir.lerp(S4, 1 - Math.exp(-6 * dts)).normalize();
      } else if (Math.hypot(tipPos.x - pos.x, tipPos.z - pos.z) > 0.03) {
        S4.set(tipPos.x - pos.x, 0, tipPos.z - pos.z).normalize();
        restDir.lerp(S4, 1 - Math.exp(-3 * dts)).normalize();
      }

      // Compute 3D orientation quaternion for hanging -> ground-resting lure/hook
      // Hanging vertically from nose tie: +Z (nose) points toward tipPos along tether;
      // Resting on deck/ground: +Z levels horizontally toward restDir and rolls onto its flank!
      S4.subVectors(tipPos, pos);
      if (S4.lengthSq() < 1e-6) S4.set(0, 1, 0);
      else S4.normalize();
      S5.set(restDir.x, 0.08, restDir.z).normalize();
      S6.copy(S4).lerp(S5, groundLie).normalize();

      // Build orthonormal basis with +Z along S6 and spin/flank-roll around +Z
      S1.set(Math.sin(spinAngle), 0, Math.cos(spinAngle));
      S1.addScaledVector(S6, -S1.dot(S6));
      if (S1.lengthSq() < 1e-6) S1.set(1, 0, 0).addScaledVector(S6, -S6.x);
      S1.normalize();
      S2.crossVectors(S6, S1).normalize();
      M0.makeBasis(S2, S1, S6);
      quat.setFromRotationMatrix(M0);
      if (groundLie > 0.02) {
        Q1.setFromAxisAngle(FWD, groundLie * 1.22);
        quat.multiply(Q1);
      }

      // Twin baited hook positions below subPos for tai ready-state
      const sideX = Math.cos(spinAngle), sideZ = -Math.sin(spinAngle);
      hook1Pos.set(
        subPos.x - sideX * 0.014,
        subPos.y + (hitGround2 ? 0.002 : 0.024),
        subPos.z - sideZ * 0.014
      );
      hook2Pos.set(
        subPos.x + sideX * 0.018,
        subPos.y - (hitGround2 ? 0 : 0.016),
        subPos.z + sideZ * 0.018
      );
      const fh1 = sampleSurfaceFloor(hook1Pos.x, hook1Pos.z, pos.y + 0.2, opts);
      if (hook1Pos.y < fh1 + hookR) hook1Pos.y = fh1 + hookR;
      const fh2 = sampleSurfaceFloor(hook2Pos.x, hook2Pos.z, pos.y + 0.2, opts);
      if (hook2Pos.y < fh2 + hookR) hook2Pos.y = fh2 + hookR;

      Q0.setFromAxisAngle(UP, spinAngle);
      if (subGroundLie > 0.02) {
        Q1.setFromAxisAngle(FWD, subGroundLie * 1.38);
        Q0.multiply(Q1);
      }
      hook1Quat.copy(Q0);
      Q1.setFromAxisAngle(UP, 0.85);
      hook2Quat.copy(Q0).multiply(Q1);

      return state;
    },

    /* 2. 台钓 Underwater Layered Sinker Fast-Drop + 1.2s Curved-Link Hook Flutter & r=0.018m Bed Contact */
    stepTaiUnderwater(dt, footPos, targetHookPos, opts = null) {
      const dts = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.001, 0.05);
      const bedAt = opts && opts.bedAt;
      const clampWater = opts && opts.clampInWater;
      const curX = (opts && opts.currentX) || 0;
      const curZ = (opts && opts.currentZ) || 0;
      const overDepth = (opts && opts.overDepth) || 0;
      const dragMul = (opts && opts.dragMul) || 1.0;
      const baitKind = (opts && opts.baitKind) || 'dough';
      const settling = !!(opts && opts.settling);
      const hookR = 0.018;
      const shotR = 0.020;

      const linkLen1 = 0.155;
      const linkLen2 = 0.215;
      const layLeadK = clamp((overDepth - 0.02) / 0.22, 0, 1);

      // Desired swivel equilibrium above targetHookPos
      S0.copy(targetHookPos);
      S0.y += linkLen1 * (1 - 0.86 * layLeadK);
      S0.x = lerp(S0.x, footPos.x, 0.62 - 0.22 * layLeadK) + curX * 0.06 * (1 - layLeadK);
      S0.z = lerp(S0.z, footPos.z, 0.62 - 0.22 * layLeadK) + curZ * 0.06 * (1 - layLeadK);
      if (clampWater) clampWater(S0, 0.14);
      const swivBed = bedAt ? bedAt(S0.x, S0.z) + shotR : -1e9;
      if (layLeadK > 0) S0.y = lerp(S0.y, swivBed, layLeadK);
      if (S0.y < swivBed) S0.y = swivBed;

      if (!taiPrimed || swivPos.distanceToSquared(S0) > 16) {
        settleTimer = 0;
        swivPos.copy(footPos).add(S1.set(0, -0.08, 0));
        swivVel.set(0, -1.6, 0);
        // Hooks start slightly above swivel on splashdown so they trail and flutter down over ~1.2s!
        hook1Pos.copy(footPos).add(S1.set(-0.04, 0.02, -0.03));
        hook2Pos.copy(footPos).add(S1.set(0.05, 0.04, 0.04));
        hook1Vel.set(0, 0, 0);
        hook2Vel.set(0, 0, 0);
        taiPrimed = true;
      }

      if (settling) settleTimer += dts;
      else settleTimer = Math.max(settleTimer, 2.0);

      // Stage A: Lead sinker + swivel fast gravity drop (~0.45s to depth)
      const kSwiv = settling ? 9.5 / Math.max(0.7, dragMul) : 18.0;
      swivPos.lerp(S0, 1 - Math.exp(-kSwiv * dts));
      if (clampWater) clampWater(swivPos, 0.14);
      const sbNow = bedAt ? bedAt(swivPos.x, swivPos.z) + shotR : -1e9;
      if (swivPos.y < sbNow) swivPos.y = sbNow;

      // Lead shot sits along leader between float foot and swivel
      shotPos.lerpVectors(footPos, swivPos, 0.56 + 0.24 * layLeadK);
      if (clampWater) clampWater(shotPos, 0.14);
      const shotBed = bedAt ? bedAt(shotPos.x, shotPos.z) + shotR : -1e9;
      if (layLeadK > 0) shotPos.y = lerp(shotPos.y, shotBed, layLeadK * 0.9);
      if (shotPos.y < shotBed) shotPos.y = shotBed;

      // Stage B: Dual baited hooks slow pendulum flutter (~1.2s curved descent under bait weight & water drag)
      const baitSinkMul = baitKind === 'corn' ? 1.18 : baitKind === 'dough' ? 1.0 : baitKind === 'worm' ? 0.86 : 0.74;
      const flutterU = clamp((settleTimer - 0.22) / 1.22, 0, 1);
      const flutterEnv = settling ? Math.sin(Math.PI * flutterU) * (1 - flutterU * 0.45) : 0;
      const swayPhase = settleTimer * 5.2;

      // Hook 1 (shorter sub-line)
      S1.copy(targetHookPos);
      S1.x += curX * 0.11 * (1 - layLeadK) + Math.sin(swayPhase) * 0.048 * flutterEnv;
      S1.z += curZ * 0.11 * (1 - layLeadK) + Math.cos(swayPhase * 0.85) * 0.036 * flutterEnv;
      S1.y += (1 - smooth(0, 1, flutterU)) * 0.18;
      if (clampWater) clampWater(S1, 0.14);
      const kHook1 = (settling ? 3.2 * baitSinkMul : 12.0) / Math.max(0.75, dragMul);
      hook1Pos.lerp(S1, 1 - Math.exp(-kHook1 * dts));
      // Enforce sub-line tether from swivel
      S3.subVectors(hook1Pos, swivPos);
      const d1 = S3.length();
      if (d1 > linkLen1 && d1 > 1e-5) hook1Pos.copy(swivPos).addScaledVector(S3, linkLen1 / d1);
      if (clampWater) clampWater(hook1Pos, 0.14);
      const bed1 = bedAt ? bedAt(hook1Pos.x, hook1Pos.z) : -1e9;
      const onBed1 = hook1Pos.y <= bed1 + hookR + 0.004;
      // Independent r = 0.018m sphere contact: rests cleanly at bedY + 0.016m..0.018m, zero mud penetration
      if (hook1Pos.y < bed1 + 0.016) hook1Pos.y = bed1 + 0.016;

      // Hook 2 (longer sub-line, lags ~0.22s behind Hook 1 for double-sweep attraction!)
      const flutterU2 = clamp((settleTimer - 0.34) / 1.28, 0, 1);
      const flutterEnv2 = settling ? Math.sin(Math.PI * flutterU2) * (1 - flutterU2 * 0.4) : 0;
      S2.copy(targetHookPos).add(S4.set(0.055, onBed1 || layLeadK > 0.2 ? 0 : -0.042, 0.048));
      S2.x += curX * 0.15 * (1 - layLeadK) - Math.sin(swayPhase - 0.9) * 0.058 * flutterEnv2;
      S2.z += curZ * 0.15 * (1 - layLeadK) + Math.sin(swayPhase * 0.9 + 1.1) * 0.045 * flutterEnv2;
      S2.y += (1 - smooth(0, 1, flutterU2)) * 0.22;
      if (clampWater) clampWater(S2, 0.14);
      const kHook2 = (settling ? 2.65 * baitSinkMul : 10.5) / Math.max(0.75, dragMul);
      hook2Pos.lerp(S2, 1 - Math.exp(-kHook2 * dts));
      S3.subVectors(hook2Pos, swivPos);
      const d2 = S3.length();
      if (d2 > linkLen2 && d2 > 1e-5) hook2Pos.copy(swivPos).addScaledVector(S3, linkLen2 / d2);
      if (clampWater) clampWater(hook2Pos, 0.14);
      const bed2 = bedAt ? bedAt(hook2Pos.x, hook2Pos.z) : -1e9;
      const onBed2 = hook2Pos.y <= bed2 + hookR + 0.004;
      if (hook2Pos.y < bed2 + 0.016) hook2Pos.y = bed2 + 0.016;

      // Hook 3D orientations: upright with gentle flutter while sinking; flat-lying on riverbed!
      const yawCur = (Math.abs(curX) + Math.abs(curZ) > 0.01) ? Math.atan2(curX, curZ) : 0.35;
      const lie1 = (onBed1 || layLeadK > 0.15) ? 1.38 : flutterEnv * 0.35;
      const lie2 = (onBed2 || layLeadK > 0.15) ? 1.42 : flutterEnv2 * 0.42;
      Q0.setFromAxisAngle(UP, yawCur + Math.sin(swayPhase) * 0.25 * flutterEnv);
      Q1.setFromAxisAngle(FWD, lie1);
      hook1Quat.copy(Q0).multiply(Q1);

      Q0.setFromAxisAngle(UP, yawCur + 1.15 - Math.sin(swayPhase - 0.8) * 0.28 * flutterEnv2);
      Q1.setFromAxisAngle(FWD, -lie2);
      hook2Quat.copy(Q0).multiply(Q1);

      return state;
    },

    /* 3. Underwater Lure / Jig 3D Hydrodynamic Pitch/Roll Attitude + Bottom Rock Contact & Tap */
    stepLureUnderwater(dt, lurePos, lureVel, opts = null) {
      const dts = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.001, 0.05);
      const tNow = (opts && opts.time) || 0;
      const kind = (opts && opts.lureId) || lureId;
      const curX = (opts && opts.currentX) || 0;
      const curZ = (opts && opts.currentZ) || 0;
      const falling = !!(opts && opts.falling);
      const bedY = opts && opts.bedY != null ? opts.bedY : -1e9;
      const clearance = (opts && opts.clearance) || 0.025;

      if (!lurePrimed) {
        prevLurePos.copy(lurePos);
        computedVel.set(0, 0, 0);
        smoothYaw = 0;
        smoothPitch = 0;
        smoothRoll = 0;
        reboundVy = 0;
        wasOnBottom = lurePos.y <= bedY + clearance + 0.006;
        lurePrimed = true;
      }

      // Compute true 3D velocity (including vertical vy from depth changes!)
      S0.subVectors(lurePos, prevLurePos).multiplyScalar(1 / dts);
      if (S0.lengthSq() < 400) {
        computedVel.lerp(S0, 1 - Math.exp(-16 * dts));
      }

      // Apply decaying physical bounce from rock tap
      if (reboundVy > 0.004) {
        lurePos.y += reboundVy * dts;
        reboundVy = Math.max(0, reboundVy - G * 1.8 * dts);
      }
      state.bottomTap = Math.max(0, state.bottomTap - dts * 4.2);

      // Seabed rock collision volume (y >= bedY + 0.025m) & "Bottom Tap" impulse
      const floorY = bedY + clearance;
      const hitBed = kind !== 'popper' && lurePos.y <= floorY + 0.004;
      if (lurePos.y < floorY) {
        lurePos.y = floorY;
      }

      if (hitBed && !wasOnBottom && (tNow - lastTapAt) > 0.28) {
        const impactSpd = Math.max(-computedVel.y, Math.hypot(computedVel.x, computedVel.z) * 0.45);
        if (impactSpd > 0.08) {
          lastTapAt = tNow;
          const tapStrength = clamp(impactSpd / 1.4, 0.22, 1.0);
          state.bottomTap = tapStrength;
          reboundVy = (kind === 'jig' || kind === 'vib' ? 0.26 : 0.18) * tapStrength;

          // Emit delicate benthic silt micro-cloud & 1-2 stone bubbles via fx
          const fx = opts && opts.fx;
          if (fx && fx.normal && fx.normal.spawn) {
            const count = 4 + ((tapStrength * 5) | 0);
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2 + tNow * 3.1;
              const sp = 0.08 + (i % 3) * 0.05 * tapStrength;
              fx.normal.spawn(
                lurePos.x + Math.cos(a) * 0.025,
                floorY + 0.008,
                lurePos.z + Math.sin(a) * 0.025,
                {
                  life: 0.42 + (i % 3) * 0.16,
                  vx: Math.cos(a) * sp + curX * 0.2,
                  vy: 0.06 + 0.12 * tapStrength,
                  vz: Math.sin(a) * sp + curZ * 0.2,
                  grav: 0.25,
                  drag: 2.4,
                  size: 0.018 + 0.016 * tapStrength,
                  grow: 2.6,
                  alpha: 0.34 * tapStrength,
                  color: [0.58, 0.53, 0.42]
                }
              );
            }
            if (fx.bubbles && tapStrength > 0.38) {
              fx.bubbles(lurePos.x, floorY + 0.02, lurePos.z, 2);
            }
          }
          const sfx = opts && opts.sfx;
          if (sfx && sfx.tick) sfx.tick();
        }
      }
      wasOnBottom = hitBed;
      state.reboundVy = reboundVy;
      prevLurePos.copy(lurePos);

      // Relative flow vector past lure body: (v_lure - v_current)
      const vx = (lureVel ? lureVel.x : computedVel.x) - curX;
      const vz = (lureVel ? lureVel.z : computedVel.z) - curZ;
      const vy = computedVel.y + reboundVy;
      const hSpd = Math.hypot(vx, vz);

      if (hSpd > 0.03) {
        const wantYaw = Math.atan2(vx, vz);
        const dy = Math.atan2(Math.sin(wantYaw - smoothYaw), Math.cos(wantYaw - smoothYaw));
        smoothYaw += dy * (1 - Math.exp(-10 * dts));
      } else if (opts && opts.toTip) {
        const wantYaw = Math.atan2(opts.toTip.x, opts.toTip.z);
        const dy = Math.atan2(Math.sin(wantYaw - smoothYaw), Math.cos(wantYaw - smoothYaw));
        smoothYaw += dy * (1 - Math.exp(-4 * dts));
      }

      // Hydrodynamic Pitch & Flutter Roll from vertical/horizontal flow + center-of-gravity torque
      const flowAng = Math.atan2(vy, Math.max(0.14, hSpd));
      const isFlutterMetal = kind === 'jig' || kind === 'spinner';
      const isNoseHeavy = kind === 'softbait' || kind === 'vib';
      let targetPitch = 0;
      let targetRoll = 0;

      if (kind === 'popper') {
        // Popper sits tail-down (+0.48 rad) at rest, leveling out as it chugs forward
        targetPitch = lerp(0.48, 0.08, clamp(hSpd / 0.85, 0, 1));
      } else if (hitBed && hSpd < 0.08 && !falling) {
        // Resting on bottom stones: jighead stands hook-up at ~22° (Ned/jighead standup), metal jig lies flat!
        targetPitch = kind === 'softbait' ? 0.28 : 0.04;
        targetRoll = isFlutterMetal ? 1.28 : 0.18;
      } else if (vy > 0.12) {
        // Upward lift / hop: hook point & nose pitch proudly upward to slice the water!
        targetPitch = clamp(flowAng * 0.92 + 0.16, 0.08, 0.95);
        targetRoll = Math.sin(tNow * 16) * 0.16 * clamp(hSpd + vy, 0, 1);
      } else if (falling || vy < -0.06) {
        if (isFlutterMetal) {
          // Center-balanced metal jig / spoon: horizontal leaf-flutter oscillation on the fall!
          const ph = tNow * 8.6;
          targetPitch = -0.22 + Math.sin(ph) * 0.46;
          targetRoll = Math.cos(ph) * 0.88;
        } else if (isNoseHeavy) {
          // Lead jighead / VIB: nose dives steeply (-38° to -58°) with subtle tail shimmy!
          targetPitch = clamp(-0.72 + flowAng * 0.45, -1.05, -0.38);
          targetRoll = Math.sin(tNow * 21) * 0.18;
        } else {
          // Suspending/sinking minnow: level shimmy fall
          targetPitch = -0.14 + Math.sin(tNow * 14) * 0.08;
          targetRoll = Math.sin(tNow * 17) * 0.28;
        }
      } else {
        // Steady horizontal retrieve: diving lip / dorsal tie angle
        const divePitch = kind === 'minnow' ? -0.18 : kind === 'vib' ? -0.28 : -0.06;
        const restP = { softbait: -0.52, jig: -0.68, spinner: -0.32, vib: -0.42, minnow: 0.03 }[kind] ?? 0;
        targetPitch = lerp(restP, divePitch, clamp(hSpd / 0.45, 0, 1));
        targetRoll = Math.sin(tNow * (kind === 'vib' ? 28 : 18)) * (kind === 'vib' ? 0.34 : 0.26) * clamp(hSpd / 0.65, 0, 1.3);
      }

      smoothPitch = damp(smoothPitch, targetPitch, 12, dts);
      smoothRoll = damp(smoothRoll, targetRoll, 14, dts);
      state.pitch = smoothPitch;
      state.roll = smoothRoll;

      // Compose clean YXZ orientation (+Z = lure nose forward)
      S1.set(Math.sin(smoothYaw) * Math.cos(smoothPitch), Math.sin(smoothPitch), Math.cos(smoothYaw) * Math.cos(smoothPitch)).normalize();
      S2.crossVectors(UP, S1);
      if (S2.lengthSq() < 1e-6) S2.set(Math.cos(smoothYaw), 0, -Math.sin(smoothYaw));
      else S2.normalize();
      S3.crossVectors(S1, S2).normalize();
      M0.makeBasis(S2, S3, S1);
      quat.setFromRotationMatrix(M0);
      if (Math.abs(smoothRoll) > 1e-4) {
        Q1.setFromAxisAngle(FWD, smoothRoll);
        quat.multiply(Q1);
      }

      return state;
    }
  };

  return state;
}
