/* Game feel: camera shake, field-of-view punches, colour pulses, speed blur and a
   moment of slow motion, driven by what the fish is doing. Every effect answers an
   event the player can read; none plays on its own. */

import { bus, clamp, damp, noise1 } from './core_slimshi.js';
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

export function createFeel(game, engine) {
  if (profile && profile.settings && !profile.settings.camShake) profile.settings.camShake = 'natural';
  const g = engine.grade.uniforms;
  const F = {
    trauma: 0,            // 0..1, shake grows with its square
    punch: 0, punchV: 0,  // field of view spring, degrees
    pulse: 0,             // warm colour pulse 0..1
    sat: 0,               // extra saturation
    ca: 0,                // chromatic fringe
    radial: 0,            // speed blur toward the centre
    vig: 0,               // extra vignette
    timeScale: 1, slowT: 0,
    offset: { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0 },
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

  bus.on('signal', (type) => {
    if (type === 'dian') kick(0.08, 0.4, 0.05);
    else if (type === 'dun' || type === 'song' || type === 'zou') { kick(0.25, 1.6, 0.35, 0.3); vibrate(40); }
    else if (type === 'hei') { kick(0.35, 2.4, 0.5, 0.4); vibrate([30, 40, 60]); }
    else if (type === 'bite') { kick(0.4, 2.6, 0.5, 0.5); vibrate([40, 30, 80]); }
  });
  bus.on('hooked', ({ c }) => {
    const big = Math.min(1, (c.weightKg || 1) / 8);
    kick(0.5 + big * 0.3, 3.5 + big * 2, 0.7, 0.8);
    F.sat = 0.25; vibrate([60, 40, 120]);
  });
  bus.on('fish-jump', () => {
    // a beat of slow motion while the fish hangs in the air
    F.slowT = 0.75; kick(0.45, 4, 0.6, 0.6); F.sat = 0.35; vibrate([80, 50, 80]);
  });
  bus.on('landing', () => { kick(0.2, -2, 0.3); });
  bus.on('fish-run', () => { kick(0.22, 1.2, 0.15, 0.2); vibrate(30); });
  bus.on('result', (key) => {
    if (key === 'snap' || key === 'lurker' || key === 'spooled') { kick(0.6, -3, 0, 1); F.sat = -0.6; vibrate(200); }
    else if (key === 'unhook') { kick(0.2, -1.5, 0, 0.3); F.sat = -0.3; }
  });
  bus.on('blast', () => { kick(1, 6, 0.8, 1); F.radial = 1; });

  F.update = (dt) => {
    const mode = getShakeMode();
    F.t += dt;
    F.phase += dt * mode.freq;
    const m = game.mode;
    const f = m && m.fight && m.state === 'fight' ? m.fight : null;
    // continuous: steady rod-holding stays calm; weighty pull emerges under tension, runs or drag payout
    let floorTrauma = 0, radialT = 0, vigT = 0, satT = 0;
    if (f) {
      const r = clamp(f.tension / f.lineKg, 0, 1.2);
      floorTrauma = mode.floor(r, f);
      radialT = f.behaviour === 'run' && f.stamina > 0.4 ? 0.25 + r * 0.35 : 0;
      vigT = r * 0.22;
      satT = 0.08 + r * 0.1;
      // each turn of the reel handle under load gives a gentle weighty tug
      if (game.input.down) {
        const gear = game.reelGear || 3;
        F.crank += dt * (2 + gear * 0.9);
        if (F.crank > 1) { F.crank -= 1; F.trauma = Math.min(1, F.trauma + (0.01 + r * 0.035) * mode.crankMul); }
      }
    } else if (m && m.signal && m.signal.type !== 'dian') {
      floorTrauma = mode.sigFloor; vigT = 0.12;
    }
    F.trauma = Math.max(floorTrauma, F.trauma - dt * 0.95);
    F.radial = damp(F.radial, radialT, 3, dt);
    F.vig = damp(F.vig, vigT, 4, dt);
    F.sat = damp(F.sat, satT, 1.6, dt);
    F.pulse = damp(F.pulse, 0, 3.2, dt);
    F.ca = damp(F.ca, f ? clamp(f.tension / f.lineKg - 0.7, 0, 0.3) : 0, 3, dt);
    // field of view spring
    F.punchV += (-F.punch * 140 - F.punchV * 14) * dt;
    F.punch += F.punchV * dt;
    // slow motion
    if (F.slowT > 0) { F.slowT -= dt; F.timeScale = damp(F.timeScale, 0.35, 12, dt); }
    else F.timeScale = damp(F.timeScale, 1, 6, dt);
    // low-frequency smooth sway (9 Hz noise rate in natural mode), never high-frequency buzz
    const s = F.trauma * F.trauma * mode.ampMul;
    const tt = F.phase;
    F.offset.yaw = (noise1(tt) - 0.5) * 0.05 * s;
    F.offset.pitch = (noise1(tt + 37.1) - 0.5) * 0.04 * s;
    F.offset.roll = (noise1(tt + 71.3) - 0.5) * 0.06 * s;
    F.offset.x = (noise1(tt + 13.7) - 0.5) * 0.03 * s;
    F.offset.y = (noise1(tt + 91.9) - 0.5) * 0.03 * s;
    // colour
    g.uPulse.value = F.pulse;
    g.uSatAdd.value = F.sat;
    g.uCA.value = 1 + F.ca * 6;
    g.uRadial.value = F.radial;
    g.uVigAdd.value = F.vig + F.pulse * 0.12;
  };
  return F;
}
