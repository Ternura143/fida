/* 换钓具: rod (length and power), line (strength and diameter) and hook size, per method.

   What each choice does, so the player can feel it:
     rod length   — a longer pole reaches further out (台钓) or casts further (路亚); a longer
                    blank also soaks up a lunge better.
     rod power    — a soft rod cushions shocks (a thin line survives a run) but moves a big fish
                    slowly; a stiff rod gains line fast and sets hooks hard but snaps light line.
     line         — stronger means thicker: harder to break, but the fish see it (fewer bites).
     hook         — a fish has to be big enough to take the hook: a big hook only catches big
                    fish, a small hook catches everything but a big fish can straighten it. */

import { profile, save } from './profile_slimshi.js';
import { LINES, ROD_POWERS, rodPowerNear } from './content_slimshi.js';
import { bus } from './core_slimshi.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* 串钩 (sabiki): six tiny flashers on droppers. Only small fish can take them, often two or three
   at once, and anything big straightens them; it is how bait fish are caught. Listed last in each
   method's hooks and never picked for the player automatically. */
const SABIKI = { id: 'sabiki', zh: '串钩 · 六本', en: 'Sabiki ×6', min: 0, max: 0.5, sabiki: true };

export const GEAR = {
  tai: {
    lens: [3.6, 4.5, 5.4, 6.3, 7.2],
    powers: ROD_POWERS.tai,
    hooks: [{ id: 'h1', zh: '袖钩 1 号', en: 'Sode #1', min: 0.0, max: 0.70 }, { id: 'h3', zh: '袖钩 3 号', en: 'Sode #3', min: 0.02, max: 2.2 },
      { id: 'h5', zh: '袖钩 5 号', en: 'Sode #5', min: 0.06, max: 5.8 }, { id: 'h8', zh: '伊势尼 8 号', en: 'Iseama #8', min: 0.55, max: 17 }, { id: 'h12', zh: '伊势尼 12 号', en: 'Iseama #12', min: 1.6, max: 120 }, SABIKI],
    defHook: 'h3'
  },
  lure: {
    lens: [1.8, 2.1, 2.4, 2.7, 3.0],
    powers: ROD_POWERS.lure,
    hooks: [{ id: 'h8', zh: '8 号', en: '#8', min: 0.0, max: 1.5 }, { id: 'h4', zh: '4 号', en: '#4', min: 0.08, max: 5.2 },
      { id: 'h1', zh: '1 号', en: '#1', min: 0.35, max: 16 }, { id: 'h30', zh: '3/0', en: '3/0', min: 1.4, max: 170 }, SABIKI],
    defHook: 'h4'
  },
  sea: {
    lens: [1.6, 1.9, 2.2],
    powers: ROD_POWERS.sea,
    hooks: [{ id: 'h20', zh: '2/0', en: '2/0', min: 0.15, max: 11 }, { id: 'h50', zh: '5/0', en: '5/0', min: 0.65, max: 46 }, { id: 'h80', zh: '8/0', en: '8/0', min: 6.5, max: 520 }, SABIKI],
    defHook: 'h50'
  },
  fly: {
    lens: [2.6, 2.75, 3.0],
    powers: ROD_POWERS.fly,
    hooks: [{ id: 'h18', zh: '18 号', en: '#18', min: 0.0, max: 1.2 }, { id: 'h14', zh: '14 号', en: '#14', min: 0.04, max: 3.2 },
      { id: 'h10', zh: '10 号', en: '#10', min: 0.22, max: 7.2 }, { id: 'h6', zh: '6 号', en: '#6', min: 0.70, max: 24 }],
    defHook: 'h14'
  },
  ice: {
    lens: [0.6, 0.75, 0.86],
    powers: ROD_POWERS.ice,
    hooks: [{ id: 'h12', zh: '12 号', en: '#12', min: 0.0, max: 1.4 }, { id: 'h8', zh: '8 号', en: '#8', min: 0.04, max: 5.0 }, { id: 'h4', zh: '4 号', en: '#4', min: 0.30, max: 20 }],
    defHook: 'h8'
  }
};

/* line diameter in mm from its 号 rating (PE-equivalent table used for nylon here) */
const DIAM = { l06: 0.128, l10: 0.165, l20: 0.235, l40: 0.33, l80: 0.47, l200: 0.74 };
export function lineDiameter(id) { return DIAM[id] || 0.2; }

const key = (mode) => (GEAR[mode] ? mode : 'lure');
function pick(mode) {
  profile.gear = profile.gear || {};
  return profile.gear[key(mode)] || (profile.gear[key(mode)] = {});
}

/* the rod spec a method builds, with the player's length and power applied over the swim's
   standard rod (base). Returns a new spec; base is not touched. */
export function rodFor(mode, base) {
  const g = GEAR[key(mode)], p = pick(mode);
  noteBase(key(mode), base);
  // the rod in hand was lost and a spare of the same method is in the bag: that one comes out
  if (!hasRod(mode)) { const spare = spareRod(key(mode)); if (spare) p.power = spare.id; }
  const len = p.len || base.length;
  const pw = g.powers.find((x) => x.id === p.power);
  const k = pw ? pw.k : base.stiffness || 1;
  // a longer blank of the same power is a little thicker at the butt
  const s = len / (base.length || len);
  return { ...base, length: len, stiffness: k, butt: (base.butt || 0.01) * Math.pow(s, 0.35), decalSub: `${len.toFixed(1)} m  ${pw ? pw.id : ''}`.trim() };
}
/* the hook in use: the player's pick, or one that suits the swim (a carp pond gets a carp
   hook, a ditch a small one) until they choose */
let swimFish = null;
export function setSwimFish(maxKgs) { swimFish = maxKgs && maxKgs.length ? maxKgs.slice().sort((a, b) => a - b) : null; }
export function hookFor(mode) {
  const g = GEAR[key(mode)], p = pick(mode);
  if (p.hook) return g.hooks.find((h) => h.id === p.hook) || g.hooks[0];
  if (swimFish) {
    // size the default hook to resident gamefish (ignoring tiny <200 g baitfish/shrimp, while not letting rare bosses oversize it)
    const gameFish = swimFish.filter((w) => w >= 0.2);
    const list = gameFish.length ? gameFish : swimFish;
    const median = list[Math.min(list.length - 1, Math.floor(list.length * 0.45))];
    const target = median * 0.38;
    const hooks = g.hooks.filter((h) => !h.sabiki);
    const fit = hooks.find((h) => h.max >= target && h.min <= Math.max(0.06, target * 0.18))
      || hooks.find((h) => h.max >= target) || hooks[hooks.length - 1];
    return fit;
  }
  return g.hooks.find((h) => h.id === g.defHook) || g.hooks[0];
}
/* the rod's power factor for the fight (1 = the swim's standard) */
export function rodPowerFor(mode) {
  const g = GEAR[key(mode)], p = pick(mode);
  const pw = g.powers.find((x) => x.id === p.power);
  return pw ? pw.k / g.powers[Math.floor(g.powers.length / 2)].k : 1;
}
/* 飞鱼 or 抄网: the heaviest fish this rig can lift clean out of the water and swing ashore.
   Swinging loads the tackle with the fish's weight plus the jerk of the lift (about three times
   the static weight), so the line gives a third of its rating; the rod gives what a blank of
   that power can hold up at an angle before it folds. The weaker of the two decides. */
const LIFT_BASE = { tai: 1.1, lure: 1.35, sea: 4.6, fly: 0.55, ice: 1.7 };
export function liftKgFor(mode, lineKg) {
  const rod = (LIFT_BASE[key(mode)] || 1) * rodPowerFor(mode);
  return Math.min(rod, lineKg / 3);
}
export function rodLengthFor(mode, fallback) { return pick(mode).len || fallback; }

export function setGear(mode, patch) {
  const p = pick(mode);
  Object.assign(p, patch);
  save();
}

/* can a fish of this weight take this hook, and will the hook hold it?
   - take (0..1): 1 when kg >= hook.min (mouth clears the gape); drops steeply when an oversized
     hook blocks a small mouth ("大钩挡小口").
   - hold (0..1): 1 when kg <= hook.max; drops on heavy fish as fine wire opens out under load. */
export function hookFit(hook, kg) {
  if (!hook) return { take: 1, hold: 1 };
  const take = kg >= hook.min ? 1 : Math.pow(clamp(kg / Math.max(1e-3, hook.min), 0, 1), 1.65) * 0.22;
  const hold = kg <= hook.max ? 1 : clamp(1 - (kg - hook.max) / (hook.max * 1.45), 0.08, 1);
  return { take, hold };
}

/* Fine-line finesse vs heavy-tackle line-shyness ("细线博大物 vs 粗线大钩挡小口").
   - Clear/shallow finesse waters (stream, ice, ditch, villa, reservoir float) reward supple
     0.6–1.0号 line + small hooks with livelier suction takes, while stiff 4.0–20号 cable and
     wide-gape hooks incur realistic bite refusal on small/wary fish.
   - Offshore deep sea (harbor) and heavy waters (surge, coast) expect heavy leader/braid,
     partially offsetting raw line-visibility loss so top-tier tackle lands giant pelagics cleanly. */
const SWIM_REF = {
  stream:    { dRef: 0.180, sens: 1.22, hookCap: 0.42 },
  ice:       { dRef: 0.182, sens: 1.16, hookCap: 0.38 },
  ditch:     { dRef: 0.195, sens: 0.82, hookCap: 0.28 },
  villa:     { dRef: 0.200, sens: 1.08, hookCap: 0.58 },
  reservoir: { dRef: 0.218, sens: 0.92, hookCap: 0.60 },
  coast:     { dRef: 0.335, sens: 0.40, hookCap: 2.20, seaComp: 1.18 },
  surge:     { dRef: 0.350, sens: 0.36, hookCap: 2.60, seaComp: 1.24 },
  harbor:    { dRef: 0.500, sens: 0.16, hookCap: 8.0, seaComp: 1.58 }
};
export function rigFit(spotId, mode = null) {
  if (!profile || !profile.line) return 1;
  const m = key(mode || (spotId === 'harbor' ? 'sea' : spotId === 'ice' ? 'ice' : spotId === 'villa' ? 'tai' : profile.lastMode || 'tai'));
  const d = lineDiameter(profile.line[m] || 'l10');
  const cfg = SWIM_REF[spotId] || SWIM_REF.reservoir;
  const sens = cfg.sens * (m === 'lure' && spotId !== 'stream' ? 0.65 : 1);
  let k = 1;
  if (d < cfg.dRef) {
    k *= 1 + clamp((cfg.dRef - d) / cfg.dRef, 0, 0.45) * 0.42 * sens;
  } else {
    const ratio = (d - cfg.dRef) / cfg.dRef;
    k *= clamp(1 - ratio * 0.21 * sens, 0.56, 1);
  }
  if (cfg.seaComp && d >= 0.33) {
    const heavy = clamp((d - 0.235) / (0.74 - 0.235), 0, 1);
    k *= 1 + (cfg.seaComp - 1) * heavy;
  }
  const hk = hookFor(m);
  if (hk && !hk.sabiki && hk.min > cfg.hookCap) {
    const over = (hk.min - cfg.hookCap) / Math.max(0.25, cfg.hookCap);
    k *= clamp(1 / (1 + over * 0.34 * sens), 0.58, 1);
  } else if (hk && !hk.sabiki && hk.min <= 0.05 && cfg.hookCap <= 0.65) {
    k *= 1.06;
  }
  return clamp(k, 0.52, 1.90);
}

/* ---------- rods you own ----------
   A rod is a method's blank in one action (28调, ML, XH…); the lengths come with it. profile.rods
   holds 'mode:power' keys. With no action picked in the tackle box the angler fishes the swim's
   standard rod, which is the action nearest to that rod's stiffness. A rod pulled into the water
   or snapped is gone: a spare of the same method comes out if there is one, otherwise the shop. */

/* the swim's standard rod per method, noted as each method builds its rod. A method can build
   two rods at once (the boat's jigging rod and its popping rod): the first call of a build is
   the one in hand, so later calls in the same task are ignored. */
const rodBase = {}, noting = {};
function noteBase(m, base) {
  if (noting[m]) return;
  rodBase[m] = base && base.stiffness != null ? base.stiffness : null;
  noting[m] = true;
  Promise.resolve().then(() => { noting[m] = false; });
}
function rods() { profile.rods = profile.rods || {}; return profile.rods; }
/* the action in hand for this method */
export function rodPowerOf(mode) {
  const m = key(mode), p = pick(m);
  return GEAR[m].powers.find((x) => x.id === p.power) || rodPowerNear(m, rodBase[m]);
}
export function rodKey(mode) { const m = key(mode); return `${m}:${rodPowerOf(m).id}`; }
export function ownsRod(mode, powerId) { return !!rods()[`${key(mode)}:${powerId}`]; }
/* is there a rod to fish this method with (methods without a rod, like 偷鱼, always pass) */
export function hasRod(mode) { return !GEAR[mode] || !!rods()[rodKey(mode)]; }
function spareRod(m) {
  const want = rodPowerOf(m).k;
  const owned = GEAR[m].powers.filter((x) => rods()[`${m}:${x.id}`]);
  return owned.sort((a, b) => Math.abs(a.k - want) - Math.abs(b.k - want))[0] || null;
}
/* the rod is gone (why: 'drag' pulled off the rest into the water, 'break' snapped). Returns the
   spare that comes out, or null when the method has no rod left. */
export function rodLost(mode, why) {
  const m = key(mode);
  if (!GEAR[mode]) return null;
  const lost = rodPowerOf(m), k = `${m}:${lost.id}`;
  delete rods()[k];
  const spare = spareRod(m);
  if (spare) pick(m).power = spare.id;
  profile.stats.rodsLost = (profile.stats.rodsLost || 0) + 1;
  save();
  bus.emit('rod-lost', { mode: m, why, rod: lost, spare });
  return spare;
}
/* buy a rod and put it in hand. false: not enough coins */
export function buyRod(mode, powerId) {
  const m = key(mode), pw = GEAR[m].powers.find((x) => x.id === powerId);
  if (!pw) return false;
  if (!ownsRod(m, powerId)) {
    if (profile.coins < pw.price) return false;
    profile.coins -= pw.price;
    rods()[`${m}:${powerId}`] = true;
  }
  pick(m).power = powerId;
  save();
  bus.emit('rod-bought', { mode: m, rod: pw });
  return true;
}

/* ---------- overload: the rod, not the line, gives ----------
   What a blank takes before it folds, in kgf, for the middle action of each method; softer and
   stiffer actions scale with their power. Held low with the line coming off the tip at a gentle
   angle a rod takes nearly twice that; high-sticking (the tip bent back over a fish right under
   it) leaves it little more than its rating. A matched line always parts first. A heavy line on
   a light rod is how rods break. */
// what the strongest rod of each method can hold at a fair angle, in kgf. It has to clear the
// heaviest fish that swims where that method is fished, or the best tackle in the shop could not
// land the record fish at all: the giant carp (surge, ~62 kgf) sets the tai and lure scale, the
// salmon the fly rod's, the pike the ice rod's. Weaker rods scale down from here, so they still
// fold and break on a fish that is too big for them.
const ROD_KGF = { tai: 72, lure: 66, sea: 32, fly: 16, ice: 13 };
export function rodRatingFor(mode, powerId) {
  const m = key(mode), g = GEAR[m], mid = g.powers[Math.floor(g.powers.length / 2)].k;
  const pw = g.powers.find((x) => x.id === powerId);
  return ROD_KGF[m] * (pw ? pw.k : mid) / mid;
}
export function rodRatingKg(mode) {
  const m = key(mode), g = GEAR[m];
  const mid = g.powers[Math.floor(g.powers.length / 2)].k;
  const p = pick(m), pw = g.powers.find((x) => x.id === p.power);
  const k = pw ? pw.k : rodBase[m] != null ? rodBase[m] : mid;
  return ROD_KGF[m] * k / mid;
}
/* Call every fight step. fight.rodMode is the method whose rod is bent (null: a hand line).
   rodAngle: radians between the butt and the line at the tip, if the method knows it (about
   0.3 held low and pointing at the fish, past 1.6 when high-sticking); otherwise the fight's own
   closeness stands in for it — a beaten fish under the tip is the steep case. Returns true on
   the frame the rod snaps (and records the loss). */
export function rodOverload(f, rodAngle, dt) {
  const m = f.rodMode;
  if (!m || !GEAR[m]) return false;
  const steep = rodAngle != null ? clamp((rodAngle - 0.6) / 1.0) : clamp(f.close || 0);
  const limit = rodRatingKg(m) * (1.8 - 0.65 * steep);
  const over = f.tension / limit;
  f.rodLoad = over;
  // a moment past the limit is survivable; a sustained overload, or a big one, is not
  // the hook-set jolt in the first half second is taken by the bend and the angler's arm
  f.rodT = (f.rodT || 0) + dt;
  if (f.rodT < 0.5) { f.rodStress = 0; return false; }
  f.rodStress = over > 1 ? (f.rodStress || 0) + dt * (over - 1) * 3 : Math.max(0, (f.rodStress || 0) - dt);
  if (f.rodStress > 1 || over > 2.2) { rodLost(m, 'break'); return true; }
  return false;
}
/* A rod left on its rest when a fish hooks itself: the rest holds about a kilo of pull (the
   pole's own weight on the fork); a fish that pulls harder than that takes the pole with it,
   more surely the harder it pulls. */
export function restDrag(mode, c) {
  if (mode !== 'tai' || !c || c.kind === 'junk') return false;
  const W = c.weightKg || 0, power = c.power || 0.3;
  const peak = c.kind === 'lurker' ? 99 : Math.pow(0.6 + W, 0.74) * power * 1.4 + 0.08;
  return Math.random() < clamp((peak - 1.1) / 2.4, 0, 0.9);
}

export { LINES };
