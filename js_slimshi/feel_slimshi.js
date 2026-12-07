/* Game feel: 6-DOF second-order underdamped camera spring inertia, trophy hookset
   tactile hit-stop (0.045s-0.065s), -1.8° FOV focus breath, high-tension / drag-run
   physiological micro-tremor, cast follow-through breath, and offshore horizon
   stabilization. Every effect answers a physical event the player can read. */

import { bus, clamp, damp, lerp, noise1 } from './core_slimshi.js';
import { profile } from './profile_slimshi.js';

/* Three selectable camera-shake profiles (profile.settings.camShake || 'natural'):
   - 'natural' (default): weighty 9 Hz low-frequency sway; steady rod hold has zero buzz,
                          pull builds smoothly only under real tension, runs or drag payout.
   - 'calm':              same smooth low-frequency motion scaled by 0.45 for sensitive eyes.
   - 'intense':           stronger, punchier feedback for action-heavy preference. */
export const CAM_SHAKE_MODES = {
  calm: {
    freq: 8,
    ampMul: 0.45,
    punchMul: 0.55,
    crankMul: 0.45,
    sigFloor: 0.025,
    floor: (r, f) => r * 0.12 + (f.behaviour === 'run' ? 0.12 : 0) + (f.paying ? 0.08 : 0)
  },
  natural: {
    freq: 9,
    ampMul: 1.0,
    punchMul: 1.0,
    crankMul: 0.65,
    sigFloor: 0.04,
    floor: (r, f) => r * 0.12 + (f.behaviour === 'run' ? 0.12 : 0) + (f.paying ? 0.08 : 0)
  },
  intense: {
    freq: 15,
    ampMul: 1.35,
    punchMul: 1.15,
    crankMul: 1.0,
    sigFloor: 0.06,
    floor: (r, f) => 0.06 + r * 0.22 + (f.behaviour === 'run' ? 0.14 : 0) + (f.paying ? 0.10 : 0)
  }
};

function getShakeMode() {
  const key = (profile && profile.settings && profile.settings.camShake) || 'natural';
  return CAM_SHAKE_MODES[key] || CAM_SHAKE_MODES.natural;
}

// Strict < 0.9° (0.01571 rad) horizon roll cap for offshore yacht comfort (0.85° = 0.01484 rad)
export const MAX_HARBOR_ROLL_RAD = (0.85 * Math.PI) / 180;

export function createFeel(game, engine) {
  if (profile && profile.settings && !profile.settings.camShake) profile.settings.camShake = 'natural';
  const g = engine.grade.uniforms;

  // 6-DOF 2nd-order underdamped spring state (angles in rad, translation in metres)
  const sp = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 };
  const sv = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 };

  const F = {
    trauma: 0,            // 0..1, shake grows with its square
    punch: 0, punchV: 0,  // field of view spring, degrees
    pulse: 0,             // warm colour pulse 0..1
    sat: 0,               // extra saturation
    ca: 0,                // chromatic fringe
    radial: 0,            // speed blur toward the centre
    vig: 0,               // extra vignette
    timeScale: 1, slowT: 0,
    hitStopT: 0, hitStopScale: 1, hitStopRecover: false,
    strain: 0, strainPhase: 0,
    castBreathT: -1, castBreathPow: 0, _lastCastAt: -9, _prevModeState: null, _prevModeRef: null,
    spring: sp, springVel: sv,
    offset: { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, seaRoll: 0 },
    maxBoatRoll: MAX_HARBOR_ROLL_RAD,
    t: 0, phase: 0, crank: 0,
    modes: CAM_SHAKE_MODES
  };

  const vibrate = (p) => { try { if (navigator.vibrate && game.input.touch) navigator.vibrate(p); } catch (_) { /* not supported */ } };
  const kick = (trauma, punch, pulse = 0, ca = 0) => {
    const mode = getShakeMode();
    F.trauma = Math.min(1, F.trauma + trauma);
    F.punchV -= punch * 9 * mode.punchMul;
    F.pulse = Math.max(F.pulse, pulse);
    F.ca = Math.max(F.ca, ca);
  };

  /* Trigger light, airy forward follow-through breath when releasing a cast */
  const triggerCastBreath = (power = 0.75) => {
    if (F.t - F._lastCastAt < 0.14) return;
    F._lastCastAt = F.t;
    const mode = getShakeMode();
    const p = clamp(Number.isFinite(power) ? power : 0.75, 0.2, 1.2);
    F.castBreathT = 0;
    F.castBreathPow = p;
    // Smooth forward chest/gaze release impulse following the shooting line toward the horizon
    sv.z += (0.34 + 0.48 * p) * mode.ampMul;
    sv.pitch -= (0.32 + 0.46 * p) * mode.punchMul;
    sv.y -= (0.09 + 0.13 * p) * mode.ampMul;
    // Gentle airy FOV expansion breath (+0.7° .. +1.3°) as the rig launches skyward
    F.punchV += (1.5 + 2.1 * p) * mode.punchMul;
  };

  bus.on('cast-release', (ev) => {
    triggerCastBreath(ev && ev.power != null ? ev.power : 0.75);
  });

  bus.on('strike', () => {
    const mode = getShakeMode();
    // Crisp wrist-snap upward pre-impulse on active hookset lift
    sv.pitch += 0.26 * mode.punchMul;
    sv.y += 0.08 * mode.ampMul;
  });

  bus.on('signal', (type) => {
    if (type === 'dian') kick(0.08, 0.4, 0.05);
    else if (type === 'dun' || type === 'song' || type === 'zou') { kick(0.25, 1.6, 0.35, 0.3); vibrate(40); }
    else if (type === 'hei') { kick(0.35, 2.4, 0.5, 0.4); vibrate([30, 40, 60]); }
    else if (type === 'bite') {
      kick(0.4, 2.6, 0.5, 0.5);
      sv.pitch -= 0.18 * getShakeMode().punchMul;
      vibrate([40, 30, 80]);
    }
  });

  /* Hookset Impact & Tactile Hit-Stop:
     When setting the hook into a heavy fish (especially >= 2.5 kg), deliver a restrained
     0.045s ~ 0.065s tactile hit-stop arrest + 2nd-order underdamped upward recoil impulse
     + -1.8° instantaneous FOV focus breath ("竿尖突然挂住水底重物！"). */
  bus.on('hooked', ({ c, quality = 1 } = {}) => {
    const mode = getShakeMode();
    const kg = !c ? 1 : c.kind === 'lurker' ? 28 : c.kind === 'shiba' ? (c.fakeKg || 12) : (Number(c.weightKg) || 1);
    const big = clamp(kg / 8, 0, 1);
    const isTrophy = kg >= 2.5;
    const heavyK = isTrophy ? clamp((kg - 2.5) / 9.5, 0, 1) : 0;
    const qMul = clamp(0.85 + 0.15 * (Number.isFinite(quality) ? quality : 1), 0.8, 1.05);

    // 1) Restrained, razor-sharp 0.045s ~ 0.065s tactile Hit-Stop on >= 2.5 kg monsters
    //    (with a subtle 0.022s ~ 0.034s solid jaw-check on 1.2..2.5 kg medium fish)
    if (isTrophy) {
      F.hitStopT = lerp(0.045, 0.065, heavyK);
      const rawFloor = lerp(0.16, 0.08, heavyK);
      F.hitStopScale = lerp(0.32, rawFloor, clamp(mode.punchMul, 0.45, 1));
      F.timeScale = F.hitStopScale;
      F.hitStopRecover = true;
    } else if (kg >= 1.2) {
      F.hitStopT = lerp(0.020, 0.034, (kg - 1.2) / 1.3);
      F.hitStopScale = lerp(0.52, 0.38, clamp(mode.punchMul, 0.45, 1));
      F.timeScale = F.hitStopScale;
      F.hitStopRecover = true;
    }

    // 2) 2nd-order underdamped 6-DOF spring upward recoil & torso brace impulse
    const wScale = (isTrophy ? (1.0 + 0.52 * heavyK) : (0.34 + 0.52 * clamp(kg / 2.5, 0, 1))) * qMul;
    sp.pitch = Math.max(sp.pitch, 0.008 * wScale * mode.punchMul);
    sv.pitch += 1.26 * wScale * mode.punchMul;
    sv.z -= 0.90 * wScale * mode.ampMul;
    sv.y += 0.40 * wScale * mode.ampMul;
    const torqueSide = Math.random() < 0.5 ? -1 : 1;
    sv.roll += torqueSide * 0.38 * wScale * mode.ampMul;
    sv.yaw += torqueSide * 0.16 * wScale * mode.ampMul;

    // 3) -1.8° instantaneous FOV focus breath locking onto the arching rod tip & boil
    const fovFocus = isTrophy
      ? -1.8 * (1 + 0.10 * heavyK)
      : -(0.65 + 0.95 * clamp(kg / 2.5, 0, 1));
    F.punch = Math.min(F.punch, fovFocus * mode.punchMul);
    F.punchV = Math.min(F.punchV, -2.4 * wScale * mode.punchMul);

    // 4) Trauma, warm pulse & haptic thump
    F.trauma = Math.min(1, F.trauma + (0.45 + big * 0.32));
    F.pulse = Math.max(F.pulse, 0.68 + heavyK * 0.20);
    F.ca = Math.max(F.ca, 0.72 + heavyK * 0.24);
    F.sat = Math.max(F.sat, 0.25 + heavyK * 0.08);
    vibrate(isTrophy ? [75, 35, 145] : [60, 40, 120]);
  });

  bus.on('fish-jump', () => {
    // a beat of slow motion while the fish hangs in the air
    F.slowT = 0.75;
    kick(0.45, 4, 0.6, 0.6);
    sv.pitch += 0.42 * getShakeMode().punchMul;
    F.sat = 0.35;
    vibrate([80, 50, 80]);
  });
  bus.on('landing', () => { kick(0.2, -2, 0.3); });
  bus.on('fish-run', () => {
    const mode = getShakeMode();
    kick(0.22, 1.2, 0.15, 0.2);
    // Sudden forward tug when a hooked fish bolts on a run
    sv.pitch -= 0.24 * mode.punchMul;
    sv.z += 0.22 * mode.ampMul;
    vibrate(30);
  });
  bus.on('result', (key) => {
    const mode = getShakeMode();
    if (key === 'snap' || key === 'lurker' || key === 'spooled' || key === 'abrasion') {
      kick(0.6, -3, 0, 1);
      // Sudden unloaded blank recoil upward when tension parts abruptly
      sv.pitch += 0.85 * mode.punchMul;
      sv.z -= 0.45 * mode.ampMul;
      F.sat = -0.6;
      vibrate(200);
    } else if (key === 'unhook' || key === 'straighten') {
      kick(0.2, -1.5, 0, 0.3);
      sv.pitch += 0.36 * mode.punchMul;
      F.sat = -0.3;
    }
  });
  bus.on('blast', () => {
    kick(1, 6, 0.8, 1);
    sv.pitch += 0.9;
    sv.z -= 0.65;
    F.radial = 1;
  });

  F.update = (dtRaw) => {
    const dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 0.016, 0, 0.1);
    const mode = getShakeMode();
    F.t += dt;
    F.phase += dt * mode.freq;
    const m = game.mode;

    // Auto-detect cast release across all modes (tai, lure, sea topwater/throw, fly fwd stroke)
    if (m !== F._prevModeRef) {
      F._prevModeRef = m;
      F._prevModeState = m ? m.state : null;
    } else if (m && m.state !== F._prevModeState) {
      const prev = F._prevModeState, cur = m.state;
      F._prevModeState = cur;
      if ((prev === 'ready' && (cur === 'casting' || cur === 'cast' || cur === 'throw')) || (prev === 'back' && cur === 'fwd')) {
        const pow = cur === 'fwd'
          ? clamp((m.L || 10) / 22, 0.35, 1)
          : m.charge != null && m.charge > 0.05
            ? m.charge
            : m.liftT != null
              ? clamp((m.liftT - 0.12) / 0.8, 0.3, 1)
              : 0.65;
        triggerCastBreath(pow);
      }
    }

    const f = m && m.fight && m.state === 'fight' ? m.fight : null;
    // continuous: steady rod-holding stays calm; weighty pull emerges under tension, runs or drag payout
    let floorTrauma = 0, radialT = 0, vigT = 0, satT = 0;
    let r = 0;
    if (f) {
      r = clamp(f.tension / Math.max(0.15, f.lineKg), 0, 1.25);
      floorTrauma = mode.floor(r, f);
      radialT = (f.behaviour === 'run' && f.stamina > 0.4) || f.paying ? 0.22 + r * 0.36 : 0;
      vigT = r * 0.22;
      satT = 0.08 + r * 0.1;
      // each turn of the reel handle under load gives a gentle weighty tug
      if (game.input.down && !f.paying) {
        const gear = game.reelGear || 3;
        F.crank += dt * (2 + gear * 0.9);
        if (F.crank > 1) {
          F.crank -= 1;
          F.trauma = Math.min(1, F.trauma + (0.01 + r * 0.035) * mode.crankMul);
          sv.roll += (F.crank > 0.5 ? 1 : -1) * 0.035 * r * mode.crankMul;
        }
      }
      // Deep-water 5-7 Hz headshake transmits subtle low-freq thumps into the 6-DOF spring
      if (f.behaviour === 'headshake' && (f.shakePulse || 0) > 0.72) {
        const th = (f.shakePulse - 0.72) * 1.8 * clamp(0.4 + (f.c ? f.c.weightKg || 1 : 1) * 0.08, 0.4, 1.3);
        sv.pitch -= th * dt * 2.6 * mode.punchMul;
        sv.z += th * dt * 1.4 * mode.ampMul;
      }
    } else if (m && m.signal && m.signal.type !== 'dian') {
      floorTrauma = mode.sigFloor; vigT = 0.12;
    }

    F.trauma = Math.max(floorTrauma, F.trauma - dt * 0.95);
    F.radial = damp(F.radial, radialT, 3, dt);
    F.vig = damp(F.vig, vigT, 4, dt);
    F.sat = damp(F.sat, satT, 1.6, dt);
    F.pulse = damp(F.pulse, 0, 3.2, dt);
    F.ca = damp(F.ca, f ? clamp(r - 0.7, 0, 0.3) : 0, 3, dt);

    // ---- Time-scale: tactile Hit-Stop (0.045s ~ 0.065s) -> silky rebound to 1.0, or jump slow-mo ----
    if (F.hitStopT > 0) {
      F.hitStopT -= dt;
      F.timeScale = F.hitStopScale;
    } else if (F.slowT > 0) {
      F.slowT -= dt;
      F.hitStopRecover = false;
      F.timeScale = damp(F.timeScale, 0.35, 12, dt);
    } else {
      const recRate = F.hitStopRecover ? 22 : 6;
      F.timeScale = damp(F.timeScale, 1, recRate, dt);
      if (F.hitStopRecover && F.timeScale > 0.992) {
        F.timeScale = 1;
        F.hitStopRecover = false;
      }
    }

    // While inside the brief Hit-Stop arrest, hold spring evolution at 35% rate so the recoil
    // peak unleashes right as full speed resumes — maximizing perceived mass on the rod tip
    const springDt = F.hitStopT > 0 ? dt * 0.35 : dt;

    // ---- Field-of-view spring (underdamped focus/breath) ----
    const fovStep = Math.min(springDt, 0.033);
    F.punchV += (-F.punch * 136 - F.punchV * 13.8) * fovStep;
    F.punch = clamp(F.punch + F.punchV * fovStep, -3.5, 3.2);

    // ---- 6-DOF 2nd-order underdamped camera spring (2 substeps for unconditional stability) ----
    {
      const h = Math.min(springDt, 0.04) * 0.5;
      const kAng = 380, dAng = 17.8;   // ωn ≈ 19.5 rad/s, ζ ≈ 0.456 (crisp weighty recoil + 1 rebound)
      const kPos = 305, dPos = 18.0;   // ωn ≈ 17.5 rad/s, ζ ≈ 0.515 (grounded chest/shoulder inertia)
      for (let s = 0; s < 2; s++) {
        sv.pitch += (-kAng * sp.pitch - dAng * sv.pitch) * h; sp.pitch += sv.pitch * h;
        sv.yaw   += (-kAng * sp.yaw   - dAng * sv.yaw)   * h; sp.yaw   += sv.yaw   * h;
        sv.roll  += (-kAng * sp.roll  - dAng * sv.roll)  * h; sp.roll  += sv.roll  * h;
        sv.x     += (-kPos * sp.x     - dPos * sv.x)     * h; sp.x     += sv.x     * h;
        sv.y     += (-kPos * sp.y     - dPos * sv.y)     * h; sp.y     += sv.y     * h;
        sv.z     += (-kPos * sp.z     - dPos * sv.z)     * h; sp.z     += sv.z     * h;
      }
      sp.pitch = clamp(sp.pitch, -0.075, 0.085);
      sp.yaw   = clamp(sp.yaw,   -0.045, 0.045);
      sp.roll  = clamp(sp.roll,  -0.045, 0.045);
      sp.x     = clamp(sp.x,     -0.045, 0.045);
      sp.y     = clamp(sp.y,     -0.045, 0.045);
      sp.z     = clamp(sp.z,     -0.060, 0.060);
    }

    // ---- Cast whip follow-through airy breath envelope ----
    let castPitch = 0, castZ = 0, castY = 0;
    if (F.castBreathT >= 0) {
      F.castBreathT += dt;
      const u = F.castBreathT / 0.56;
      if (u >= 1) {
        F.castBreathT = -1;
      } else {
        const env = Math.sin(Math.PI * Math.pow(u, 0.72)) * (1 - u * 0.35) * F.castBreathPow;
        castZ = 0.016 * env * mode.ampMul;
        castPitch = -0.0085 * env * mode.punchMul;
        castY = -0.004 * env * mode.ampMul;
      }
    }

    // ---- Blistering drag-run & high-tension (tension > 0.72) physiological micro-tremor ----
    // Smooth Perlin + dual-sine isometric forearm/torso resistance breath (zero high-freq buzz!)
    const lineTens = !f && m && m.line && m.line.tension != null && m.state === 'snag' ? m.line.tension : r;
    const highTensK = lineTens > 0.72 ? clamp((lineTens - 0.72) / 0.28, 0, 1) : 0;
    const hardRunK = f && (f.paying || (f.behaviour === 'run' && f.stamina > 0.25 && ((f.c && f.c.weightKg >= 2.0) || r > 0.55)))
      ? clamp((f.paying ? 0.64 : 0.36) + r * 0.36, 0, 1)
      : 0;
    const wantStrain = Math.max(highTensK, hardRunK);
    F.strain = damp(F.strain, wantStrain, wantStrain > F.strain ? 4.8 : 2.6, dt);

    let stYaw = 0, stPitch = 0, stRoll = 0, stX = 0, stY = 0, stZ = 0;
    if (F.strain > 0.004) {
      F.strainPhase += dt * (1 + 0.25 * F.strain);
      const p0 = F.strainPhase;
      const envM = 0.68 + 0.32 * noise1(p0 * 1.35 + 19.7);
      // Slow diaphragm counter-brace breath (0.92 Hz + 1.47 Hz)
      const breathP = (Math.sin(p0 * 5.78) * 0.65 + Math.sin(p0 * 9.24 + 1.1) * 0.35) * envM;
      const breathLat = (noise1(p0 * 1.82 + 53.1) - 0.5) * 2;
      // Low-frequency isometric forearm resistance micro-tremor (4.3 Hz + 6.8 Hz dual-sine)
      const microP = (Math.sin(p0 * 27.0) * 0.62 + Math.sin(p0 * 42.7 + 0.8) * 0.38) * envM;
      const microR = (Math.sin(p0 * 23.9 + 2.1) * 0.58 + Math.cos(p0 * 38.3) * 0.42) * envM;
      const microY = (Math.sin(p0 * 19.5 + 4.0) * 0.60 + Math.sin(p0 * 33.3 + 1.7) * 0.40) * envM;
      const stAmp = F.strain * mode.ampMul;
      stPitch = (0.0042 * F.strain + 0.0026 * breathP + 0.0022 * microP) * stAmp;
      stYaw   = (0.0024 * breathLat + 0.0018 * microY) * stAmp;
      stRoll  = (0.0030 * microR + 0.0022 * breathLat) * stAmp;
      stX     = (0.0020 * breathLat + 0.0012 * microY) * stAmp;
      stY     = (-0.0024 * F.strain + 0.0018 * breathP + 0.0011 * microP) * stAmp;
      stZ     = (-0.0055 * F.strain - 0.0022 * Math.abs(breathP)) * stAmp;
    }

    // ---- Offshore yacht (`harbor`) long-swell horizon self-stabilizing parallax (< 0.9° roll) ----
    let seaX = 0, seaY = 0, seaZ = 0, seaPitch = 0, seaRoll = 0;
    const spot = game.spot;
    if (spot && spot.boat) {
      const rideSt = spot.boat.ride && spot.boat.ride.state;
      // Deep-ocean long-swell chest/ankle postural parallax (0.11 Hz primary ocean breathing)
      const swellBreath = Math.sin(F.t * 0.69) * 0.68 + Math.sin(F.t * 1.13 + 1.7) * 0.32;
      seaY = swellBreath * 0.0055;
      if (rideSt) {
        // Subtle lateral ankle shift keeps head balanced over center of gravity while hull rolls
        seaX = clamp(-rideSt.camR * 0.22, -0.022, 0.022);
        seaZ = clamp(-rideSt.camP * 0.16, -0.016, 0.016);
        seaPitch = clamp(-rideSt.camP * 0.08, -0.010, 0.010);
        // Gentle horizon counter-tilt micro-parallax (combined roll capped < 0.9° in game_slimshi.js)
        seaRoll = MAX_HARBOR_ROLL_RAD * 0.26 * Math.sin(F.t * 0.69 + 0.6);
      }
    }
    F.offset.seaRoll = seaRoll;

    // ---- Low-frequency trauma sway (9 Hz noise rate in natural mode), never high-frequency buzz ----
    const s = F.trauma * F.trauma * mode.ampMul;
    const tt = F.phase;
    F.offset.yaw   = (noise1(tt) - 0.5) * 0.05 * s + sp.yaw   + stYaw;
    F.offset.pitch = (noise1(tt + 37.1) - 0.5) * 0.04 * s + sp.pitch + stPitch + castPitch + seaPitch;
    F.offset.roll  = (noise1(tt + 71.3) - 0.5) * 0.06 * s + sp.roll  + stRoll;
    F.offset.x     = (noise1(tt + 13.7) - 0.5) * 0.03 * s + sp.x     + stX + seaX;
    F.offset.y     = (noise1(tt + 91.9) - 0.5) * 0.03 * s + sp.y     + stY + castY + seaY;
    F.offset.z     = sp.z + stZ + castZ + seaZ;

    // colour
    g.uPulse.value = F.pulse;
    g.uSatAdd.value = F.sat;
    g.uCA.value = 1 + F.ca * 6;
    g.uRadial.value = F.radial;
    g.uVigAdd.value = F.vig + F.pulse * 0.12;
  };
  return F;
}
