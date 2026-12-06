/* 钓况: what the season, the weather and the hour mean for a swim today.

   One small model shared by the bite roll and the HUD, so the advice the player reads is the
   rule the fish follow:
     - water temperature from the season (and the hour, a little), and each species' comfort
       band, give how active each fish is;
     - the light and the temperature decide which layer they hold in (hot bright noon: deep;
       dawn, dusk, overcast: shallow; cold water: deep and slow, warmest hour of the day);
     - the old saying 春腥 夏素 秋香 冬荤 picks the bait (spring: worm, summer: corn, autumn:
       fragrant dough, winter: bloodworm);
     - weather shifts it: overcast and drizzle are good, a storm or a cold snap is bad, mist at
       dawn is very good on still water.
   Everything returns plain numbers plus bilingual one-line advice. */

import { SPECIES } from './content_slimshi.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* comfortable water, °C, per species group; anything not listed is a warm-water cyprinid */
const TEMP = {
  cold: { lo: 4, hi: 16, ids: ['rainbow', 'browntrout', 'char', 'salmon', 'pike', 'perch', 'walleye', 'burbot'] },
  cool: { lo: 12, hi: 24, ids: ['bass', 'mandarin', 'mackerel', 'seabass', 'seabream', 'hairtail', 'sardine', 'horsemackerel', 'squid', 'crab'] },
  warm: { lo: 18, hi: 31, ids: ['tilapia', 'snakehead', 'catfish', 'culter', 'skipjack', 'bluefin', 'marlin', 'yellowtail', 'grouper'] }
};
function bandOf(id) {
  for (const [k, v] of Object.entries(TEMP)) if (v.ids.includes(id)) return v;
  return { lo: 14, hi: 28 };
}

export const SEASON_NAMES = { spring: ['春', 'Spring'], summer: ['夏', 'Summer'], autumn: ['秋', 'Autumn'], winter: ['冬', 'Winter'] };
const WATER_T = { spring: 15, summer: 27, autumn: 19, winter: 6 };
const SEA_T = { spring: 17, summer: 26, autumn: 22, winter: 13 };

/* water temperature now: the season, warmer in the afternoon, the sea steadier */
export function waterTemp(spotId, season, hour) {
  const sea = spotId === 'harbor' || spotId === 'coast';
  const base = (sea ? SEA_T : WATER_T)[season] ?? 18;
  const swing = sea ? 0.8 : spotId === 'ice' ? 0.2 : 2.2;
  const d = Math.cos((hour - 15) / 24 * Math.PI * 2);     // warmest mid-afternoon
  return spotId === 'ice' ? 2.5 : base + swing * d;
}

/* 0..1: how hard a species feeds at this temperature (a soft plateau inside its band) */
export function activityOf(id, temp) {
  const b = bandOf(id);
  if (temp >= b.lo && temp <= b.hi) return 1;
  const d = temp < b.lo ? b.lo - temp : temp - b.hi;
  return clamp(1 - d / 9, 0.12, 1);
}

const WEATHER_K = { clear: 1, cloudy: 1.18, mist: 1.12, rain: 1.12, snow: 0.8, storm: 0.55 };

/* light at the surface 0..1: high sun on a clear day is bright, dawn/dusk and overcast are dim */
function lightNow(sunElev, weather) {
  const sun = clamp(Math.sin(Math.max(0, sunElev) * Math.PI / 180) * 1.1);
  const cover = { clear: 1, cloudy: 0.6, mist: 0.5, rain: 0.45, snow: 0.55, storm: 0.3 }[weather] ?? 1;
  return sun * cover;
}

/* the layer fish hold in: 'top' | 'mid' | 'bottom', with a depth range for this swim */
export function layerNow({ spotId, season, weather, hour, sunElev, bottom = 3 }) {
  const temp = waterTemp(spotId, season, hour);
  const light = lightNow(sunElev, weather);
  let k;    // 0 top .. 1 bottom
  if (temp < 10) k = 0.85 - (hour > 11 && hour < 16 ? 0.2 : 0);              // cold: deep, a little up at the warm hour
  else if (temp > 25) k = light > 0.55 ? 0.8 : light < 0.2 ? 0.15 : 0.45;     // hot: deep in bright sun, top at dawn/dusk
  else k = 0.25 + light * 0.45;                                               // mild: follows the light
  if (weather === 'storm') k = Math.max(k, 0.7);
  const name = k < 0.34 ? 'top' : k < 0.67 ? 'mid' : 'bottom';
  const from = bottom * Math.max(0, k - 0.22), to = bottom * Math.min(1, k + 0.22);
  return { k, name, from, to };
}

const BAIT_BY_SEASON = { spring: 'worm', summer: 'corn', autumn: 'dough', winter: 'red' };
const BAIT_SAYING = { spring: ['春腥', 'spring wants fishy'], summer: ['夏素', 'summer wants plain grain'], autumn: ['秋香', 'autumn wants fragrant'], winter: ['冬荤', 'winter wants meat'] };

/* the full card for a swim: activity, layer, method, bait, top species, a line of advice */
export function conditions({ spotId, modes = [], season, weather, hour, sunElev, bottom = 3 }) {
  const temp = waterTemp(spotId, season, hour);
  const layer = layerNow({ spotId, season, weather, hour, sunElev, bottom });
  const light = lightNow(sunElev, weather);
  // the feeding windows: an hour round sunrise and sunset, a lull in hot noon light
  const dawnDusk = sunElev > -6 && sunElev < 14 ? 1.3 : 1;
  const noonLull = light > 0.75 && temp > 22 ? 0.75 : 1;
  const night = sunElev < -6 ? 0.85 : 1;
  const pool = Object.entries(SPECIES).filter(([, s]) => (s.where[spotId] || 0) > 0 && !s.boss);
  const ranked = pool.map(([id, s]) => {
    const act = activityOf(id, temp);
    // a species whose habitat overlaps today's layer is likelier to meet the bait there
    const dMid = (layer.from + layer.to) / 2, overlap = dMid >= s.depth[0] - 0.5 && dMid <= s.depth[1] + 0.5 ? 1 : 0.6;
    return { id, zh: s.zh, en: s.en, score: (s.where[spotId] || 0) * act * overlap, act };
  }).sort((a, b) => b.score - a.score);
  const meanAct = ranked.length ? ranked.slice(0, 4).reduce((a, r) => a + r.act, 0) / Math.min(4, ranked.length) : 1;
  const activity = clamp(meanAct * (WEATHER_K[weather] ?? 1) * dawnDusk * noonLull * night / 1.3);
  // method: topwater lure when fish are up and the light is low; the float when they hold deep
  // in cold water; whatever the swim allows otherwise
  let method = modes[0];
  if (modes.includes('lure') && layer.name === 'top' && temp > 14) method = 'lure';
  else if (modes.includes('tai') && (layer.name !== 'top' || temp < 14)) method = 'tai';
  const bait = BAIT_BY_SEASON[season] || 'dough';
  const lure = layer.name === 'top' ? 'popper' : layer.name === 'mid' ? (temp > 20 ? 'vib' : 'minnow') : 'softbait';
  const LAYER_ZH = { top: '上层', mid: '中层', bottom: '底层' }, LAYER_EN = { top: 'top', mid: 'mid-water', bottom: 'bottom' };
  const sz = BAIT_SAYING[season] || ['', ''];
  const why = (() => {
    if (spotId === 'ice') return ['冰下水温只有 2–4 度，鱼贴底慢游，用小饵、轻抖、多停顿。', 'Under the ice the water is 2–4 °C; fish hug the bottom. Small jig, small lifts, long pauses.'];
    if (temp > 25 && light > 0.55) return ['水温高、日头毒，鱼沉到深水阴凉处，钓深一点，或者等傍晚。', 'Warm water and hard sun: the fish sink into the cool deep. Fish deeper, or wait for evening.'];
    if (temp > 25) return ['早晚光线弱，鱼浮到上层觅食，正是水面系的好时候。', 'Low light at the ends of the day brings fish up to feed — topwater time.'];
    if (temp < 10) return ['水冷鱼懒，最暖的午后一两个小时最好，饵要小、要荤。', 'Cold water, lazy fish: the warmest early-afternoon hours are best; small, meaty baits.'];
    if (weather === 'cloudy' || weather === 'rain') return ['阴天小雨鱼不怕光，会到浅水口觅食，钓近钓浅。', 'Overcast and drizzle: fish lose their fear of light and feed in the shallows. Fish close and shallow.'];
    if (weather === 'storm') return ['雷雨前后气压乱，鱼口很差，先避雨。', 'Around a storm the pressure swings and the fish shut down. Take cover first.'];
    return ['水温正合适，鱼随光线上下，跟着推荐水层走。', 'The water is comfortable; the fish follow the light up and down — follow the suggested layer.'];
  })();
  return {
    temp, light, activity, layer, method, bait, lure,
    species: ranked.slice(0, 3),
    sayingZh: sz[0], sayingEn: sz[1],
    layerZh: LAYER_ZH[layer.name], layerEn: LAYER_EN[layer.name],
    whyZh: why[0], whyEn: why[1]
  };
}

/* multipliers for the bite roll: species weight by activity, bait match by season, a bonus for
   fishing the right layer. Returns { rate, weight(id, s) }. */
export function biteFactors({ spotId, season, weather, hour, sunElev, depth = null, bottom = 3, bait = null }) {
  const temp = waterTemp(spotId, season, hour);
  const c = conditions({ spotId, season, weather, hour, sunElev, bottom });
  let rate = 0.55 + c.activity * 0.75;
  // the right layer matters: bait well outside it gets fewer looks
  if (depth != null && bottom > 0.5) {
    const k = clamp(depth / bottom), off = Math.abs(k - c.layer.k);
    rate *= off < 0.2 ? 1.25 : off < 0.4 ? 1 : 0.7;
  }
  if (bait) rate *= bait === c.bait ? 1.2 : 1;
  return {
    rate,
    weight: (id) => activityOf(id, temp)
  };
}
