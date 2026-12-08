/* 钓况 & 水文力场: what the season, water temperature, barometric weather, dissolved oxygen,
   light window, AND real-time spot hydrology mean for a swim right now.

   One shared ecological & physical model drives the bite roll, float/lure drift, and the HUD card:
     - thermal guilds (arctic stenotherms, cold-hardy eurytherms like crucian carp, temperate
       cyprinids/basses, and warm-water tropicals/pelagics) set species feeding metabolism;
     - dawn & dusk low-light windows trigger shallow predator blitzes ("晨昏窗口期"), while
       hard summer midday glare drives fish into shaded deep thermoclines ("夏钓潭与早晚");
     - drizzle & mist boost dissolved oxygen and break surface glare so wary fish patrol shallow,
       while pre-storm low barometric pressure locks jaws except air-breathing bottom hunters;
     - fine-line finesse vs heavy-cable line-shyness (rigFit) rewards matching tackle to water;
     - spotHydrology(spotId, zoneIdx, time) supplies each water's unique real-time current vector,
       coastal tidal surge period (6.8s), thermocline drag, and structural ledge / lotus-edge bonuses. */

import { SPECIES } from './content_slimshi.js';
import { rigFit } from './gear_slimshi.js';
import { bus } from './core_slimshi.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const WEATHER_PRESET_LIST = [
  Object.freeze({
    id: 'auto',
    key: 'auto',
    icon: '🔄',
    zh: '🔄 自然流转',
    labelZh: '🔄 自然流转',
    nameZh: '自然流转',
    en: '🔄 Natural Cycle',
    labelEn: '🔄 Natural Cycle',
    nameEn: 'Natural Cycle',
    timeName: null,
    weather: null,
    timeFlow: true,
    tipZh: '随昼夜日照与锋面气压自然流转',
    tipEn: 'Follows live solar path & barometric fronts'
  }),
  Object.freeze({
    id: 'clear',
    key: 'clear',
    icon: '☀️',
    zh: '☀️ 晴空丁达尔',
    labelZh: '☀️ 晴空丁达尔',
    nameZh: '晴空丁达尔',
    en: '☀️ Sunlit Tyndall',
    labelEn: '☀️ Sunlit Tyndall',
    nameEn: 'Sunlit Tyndall',
    timeName: 'morning',
    weather: 'clear',
    timeFlow: false,
    tipZh: '清透晨光穿林丁达尔光束，浅滩焦散粼粼',
    tipEn: 'Crisp morning Tyndall shafts & shallow sun caustics'
  }),
  Object.freeze({
    id: 'rain',
    key: 'rain',
    icon: '🌧️',
    zh: '🌧️ 江南烟雨',
    labelZh: '🌧️ 江南烟雨',
    nameZh: '江南烟雨',
    en: '🌧️ Jiangnan Drizzle',
    labelEn: '🌧️ Jiangnan Drizzle',
    nameEn: 'Jiangnan Drizzle',
    timeName: 'morning',
    weather: 'rain',
    timeFlow: false,
    tipZh: '风斜银丝细雨、水面同心雨纹扩散，表层富氧大鱼巡浅',
    tipEn: 'Wind-sheared silver rain & concentric ripples boost shallow oxygen'
  }),
  Object.freeze({
    id: 'sunset',
    key: 'sunset',
    icon: '🌅',
    zh: '🌅 暮色熔金',
    labelZh: '🌅 暮色熔金',
    nameZh: '暮色熔金',
    en: '🌅 Molten Sunset',
    labelEn: '🌅 Molten Sunset',
    nameEn: 'Molten Sunset',
    timeName: 'golden',
    weather: 'clear',
    timeFlow: false,
    tipZh: '落日浮光跃金长廊，晨昏掠食窗口期全面开启',
    tipEn: 'Golden-hour specular corridor & prime dusk predator blitz'
  }),
  Object.freeze({
    id: 'night',
    key: 'night',
    icon: '🌙',
    zh: '🌙 月华流萤',
    labelZh: '🌙 月华流萤',
    nameZh: '月华流萤',
    en: '🌙 Moonlit Fireflies',
    labelEn: '🌙 Moonlit Fireflies',
    nameEn: 'Moonlit Fireflies',
    timeName: 'night',
    weather: 'clear',
    timeFlow: false,
    tipZh: '清辉月色映水、岸草流萤点点，夜行巨物贴边巡食',
    tipEn: 'Silver moonlight & shore fireflies draw nocturnal giants'
  })
];

const WEATHER_PRESET_BY_ID = Object.create(null);
for (const p of WEATHER_PRESET_LIST) {
  WEATHER_PRESET_BY_ID[p.id] = p;
  Object.defineProperty(WEATHER_PRESET_LIST, p.id, { value: p, enumerable: false });
}
export const WEATHER_PRESETS = Object.freeze(WEATHER_PRESET_LIST);

const PRESET_ALIAS = {
  natural: 'auto',
  cycle: 'auto',
  default: 'auto',
  sunny: 'clear',
  tyndall: 'clear',
  drizzle: 'rain',
  golden: 'sunset',
  dusk: 'sunset',
  moon: 'night',
  moonlight: 'night'
};

let activeWeatherPreset = 'auto';

function normalizeWeatherPresetId(id) {
  if (!id || typeof id !== 'string') return 'auto';
  const k = id.trim().toLowerCase();
  if (WEATHER_PRESET_BY_ID[k]) return k;
  return PRESET_ALIAS[k] || 'auto';
}

export function getWeatherPreset() {
  return activeWeatherPreset;
}

export function setWeatherPreset(id, gameOverride = null) {
  const nextId = normalizeWeatherPresetId(id);
  const preset = WEATHER_PRESET_BY_ID[nextId] || WEATHER_PRESET_BY_ID.auto;
  activeWeatherPreset = preset.id;

  const root = typeof globalThis !== 'undefined' ? globalThis : null;
  const fida = root && root.__fida ? root.__fida : null;
  if (fida) {
    fida.WEATHER_PRESETS = WEATHER_PRESETS;
    fida.setWeatherPreset = setWeatherPreset;
    fida.getWeatherPreset = getWeatherPreset;
  }
  const prof = fida && fida.profile ? fida.profile : null;
  if (prof && prof.settings) {
    prof.settings.weatherPreset = preset.id;
    prof.settings.timeOverride = preset.timeName;
    prof.settings.weatherOverride = preset.weather;
  }

  const g = gameOverride || (fida && fida.game) || null;
  if (g && typeof g.setTime === 'function') {
    if (preset.id === 'auto') {
      const natTime = (g.spotDef && g.spotDef.time)
        || (g.spot && g.spot.defaults && g.spot.defaults.time)
        || g.timeName
        || 'morning';
      const natWeather = (g.spotDef && g.spotDef.weather)
        || (g.spot && g.spot.defaults && g.spot.defaults.weather)
        || 'clear';
      g.timeFlow = !(prof && prof.settings && prof.settings.timeFlow === false);
      g.setTime(natTime, natWeather);
    } else {
      g.timeFlow = false;
      g.setTime(preset.timeName, preset.weather);
    }
    if (typeof document !== 'undefined') {
      const condEl = document.getElementById('cond');
      if (condEl) condEl._html = '';
    }
    if (g.ui && typeof g.ui.renderWhere === 'function') {
      try { g.ui.renderWhere(); } catch (_) { /* ignore when panel closed */ }
    }
  }

  bus.emit('weather-preset', { id: preset.id, preset });
  return preset.id;
}

/* Thermal comfort bands (°C) grounded in real ichthyology:
   - burbot / char: true ice-water specialists, peak at 2–14 °C;
   - trout & salmon: cold oxygenated stream fish (6–18 °C);
   - pike / walleye / perch: cool-cold predators active both under winter ice and in spring/autumn;
   - crucian / topmouth / prawn: cold-hardy eurytherms ("冬钓鲫鱼", feeding down to 4 °C);
   - temperate carps, basses & coastal marine species: 12–28 °C;
   - warm-water hunters & tropicals (tilapia, snakehead, bighead, pelagics): 18–32 °C. */
const TEMP_BANDS = [
  { lo: 1,  hi: 13, ids: ['burbot'] },
  { lo: 2,  hi: 15, ids: ['char'] },
  { lo: 6,  hi: 18, ids: ['rainbow', 'browntrout', 'salmon'] },
  { lo: 4,  hi: 22, ids: ['pike', 'walleye'] },
  { lo: 4,  hi: 24, ids: ['perch'] },
  { lo: 4,  hi: 27, ids: ['crucian', 'topmouth', 'prawn'] },
  { lo: 10, hi: 28, ids: ['loach'] },
  { lo: 12, hi: 26, ids: ['mackerel', 'seabass', 'seabream', 'hairtail', 'sardine', 'horsemackerel', 'squid', 'crab', 'scallop'] },
  { lo: 13, hi: 28, ids: ['bass', 'mandarin'] },
  { lo: 12, hi: 29, ids: ['carp', 'koi', 'goldenkoi', 'bream', 'sharpbelly'] },
  { lo: 16, hi: 30, ids: ['grasscarp', 'blackcarp', 'giant', 'culter', 'catfish'] },
  { lo: 18, hi: 31, ids: ['snakehead', 'bighead', 'yellowtail', 'grouper', 'bluefin'] },
  { lo: 20, hi: 32, ids: ['tilapia', 'skipjack', 'marlin'] }
];

const BAND_BY_ID = {};
for (const b of TEMP_BANDS) for (const id of b.ids) BAND_BY_ID[id] = b;
function bandOf(id) { return BAND_BY_ID[id] || { lo: 13, hi: 28 }; }

/* Ecological guilds for dawn/dusk feeding windows, nocturnal foraging, and low-oxygen storm tolerance */
const DAWN_DUSK_HUNTERS = new Set([
  'bass', 'culter', 'mandarin', 'snakehead', 'pike', 'walleye', 'perch', 'catfish',
  'rainbow', 'browntrout', 'salmon', 'seabass', 'yellowtail', 'skipjack', 'bluefin', 'marlin', 'hairtail'
]);
const NIGHT_FEEDERS = new Set([
  'catfish', 'loach', 'burbot', 'walleye', 'mandarin', 'seabass', 'hairtail', 'squid', 'crab', 'prawn', 'blackcarp'
]);
const HYPOXIA_HARDY = new Set(['snakehead', 'loach', 'catfish', 'crucian', 'tilapia']);

export const SEASON_NAMES = { spring: ['春', 'Spring'], summer: ['夏', 'Summer'], autumn: ['秋', 'Autumn'], winter: ['冬', 'Winter'] };
const WATER_T = { spring: 15, summer: 27, autumn: 19, winter: 6 };
const SEA_T = { spring: 17, summer: 26, autumn: 22, winter: 13 };
const STREAM_T = { spring: 11, summer: 16, autumn: 12, winter: 5 };
const WEATHER_ALIAS = { overcast: 'cloudy', drizzle: 'rain', fog: 'mist', haze: 'mist', thunder: 'storm', thunderstorm: 'storm' };

function weatherKey(weather) {
  if (typeof weather === 'string') return WEATHER_ALIAS[weather] || weather;
  if (weather && typeof weather === 'object') {
    const raw = weather.type || weather.id || weather.kind || weather.name || weather.key || weather.weather;
    if (typeof raw === 'string') return WEATHER_ALIAS[raw] || raw;
  }
  return 'clear';
}

function pressurePhaseForSpot(spotId) {
  switch (spotId) {
    case 'harbor': return 0.9;
    case 'coast': return 1.25;
    case 'stream': return -0.55;
    case 'reservoir': return 0.45;
    case 'villa': return -0.9;
    case 'ditch': return 1.6;
    case 'surge': return 0.15;
    case 'ice': return -1.35;
    default: return 0;
  }
}

function makePressureSlot() {
  return {
    state: 'neutral',
    weather: 'clear',
    hPa: 1013,
    trendPerHour: 0,
    trendGlyph: '→',
    labelZh: '',
    labelEn: '',
    shortZh: '',
    shortEn: '',
    biteMul: 1,
    trophyMul: 1,
    feedMul: 1,
    bottomMul: 1,
    midMul: 1,
    topMul: 1,
    frenzyWindow: false,
    lowOxygen: false,
    stableHigh: false
  };
}

/* Continuous barometric evolution (996–1025 hPa):
   blends synoptic front waves, local weather mass, season, and spot exposure into one smooth curve.
   `time` is the live game clock (seconds), so pressure fronts evolve continuously with no step-changes. */
export function pressureNow({ spotId = 'villa', weather = 'clear', season = 'summer', hour = 12, time = 0, out = null } = {}) {
  const p = out || makePressureSlot();
  const w = weatherKey(weather);
  const phase = pressurePhaseForSpot(spotId);
  const t = Number.isFinite(time) ? time : 0;
  const h = Number.isFinite(hour) ? hour : 12;

  const seasonBias = { spring: 0.5, summer: -0.8, autumn: 0.2, winter: 1.5 }[season] ?? 0;
  const weatherBias = { clear: 3.2, cloudy: 0.9, mist: 1.7, rain: -1.8, snow: 0.6, storm: -5.8 }[w] ?? 0;
  const spotBias = { harbor: -0.7, coast: -0.5, stream: 0.5, reservoir: 0.2, villa: 0.6, ditch: -0.4, surge: 0.1, ice: 0.9 }[spotId] ?? 0;
  const diurnal = 0.9 * Math.sin(((h - 15) / 24) * Math.PI * 2 + phase * 0.35);

  // Multi-scale moving front: a strong long wave carries the system, shorter ripples sharpen the falling edge.
  const frontA = Math.sin(t * 0.00042 + phase);
  const frontB = Math.sin(t * 0.00112 + phase * 1.7 + 0.8);
  const frontC = Math.sin(t * 0.00017 + phase * 0.55 - 1.1);
  let hPa = 1013.4 + seasonBias + weatherBias + spotBias + diurnal + frontA * 8.2 + frontB * 2.9 + frontC * 1.1;
  hPa = 996 + clamp((hPa - 996) / 29, 0, 1) * 29;

  const trendPerSec =
    Math.cos(t * 0.00042 + phase) * 8.2 * 0.00042 +
    Math.cos(t * 0.00112 + phase * 1.7 + 0.8) * 2.9 * 0.00112 +
    Math.cos(t * 0.00017 + phase * 0.55 - 1.1) * 1.1 * 0.00017;
  let trendPerHour = trendPerSec * 3600;
  if (w === 'storm') trendPerHour -= 1.1;
  else if (w === 'rain') trendPerHour -= 0.35;
  else if (w === 'clear') trendPerHour += 0.16;

  const trendGlyph = trendPerHour > 0.18 ? '↗' : trendPerHour < -0.18 ? '↘' : '→';
  const rounded = Math.round(hPa);

  p.state = 'neutral';
  p.weather = w;
  p.hPa = hPa;
  p.trendPerHour = trendPerHour;
  p.trendGlyph = trendGlyph;
  p.biteMul = 1;
  p.trophyMul = 1;
  p.feedMul = 1;
  p.bottomMul = 1;
  p.midMul = 1;
  p.topMul = 1;
  p.frenzyWindow = false;
  p.lowOxygen = false;
  p.stableHigh = false;

  if (rounded >= 1021 && trendPerHour > -0.22 && (w === 'clear' || w === 'mist' || w === 'cloudy')) {
    p.state = 'highstable';
    p.biteMul = 1.08;
    p.trophyMul = 1.05;
    p.feedMul = 1.05;
    p.bottomMul = 1.03;
    p.midMul = 1.06;
    p.topMul = 1.04;
    p.stableHigh = true;
    p.labelZh = `📈 高压稳晴 (${rounded} hPa)`;
    p.labelEn = `📈 Stable High Pressure (${rounded} hPa)`;
    p.shortZh = `📈 高压稳晴 ${rounded}hPa · 全水层稳口`;
    p.shortEn = `📈 High ${rounded}hPa · Stable all layers`;
  } else if (rounded >= 1001 && rounded <= 1008 && trendPerHour <= -0.75 && w !== 'storm') {
    p.state = 'frontdrop';
    p.biteMul = 1.55;
    p.trophyMul = 1.35;
    p.feedMul = 1.22;
    p.bottomMul = 1.18;
    p.midMul = 1.22;
    p.topMul = 1.16;
    p.frenzyWindow = true;
    p.labelZh = `⚡ 锋面过境·气压骤降前夕 (${rounded}${trendGlyph} hPa)`;
    p.labelEn = `⚡ Pre-Front Pressure Crash (${rounded}${trendGlyph} hPa)`;
    p.shortZh = `⚡ 变天狂口窗 ${rounded}${trendGlyph}hPa · 咬口×1.55`;
    p.shortEn = `⚡ Frenzy window ${rounded}${trendGlyph}hPa · Bite ×1.55`;
  } else if (rounded <= 999 || (w === 'storm' && rounded <= 1004)) {
    p.state = 'low';
    p.biteMul = 0.84;
    p.trophyMul = 0.94;
    p.feedMul = 0.90;
    p.bottomMul = 0.72;
    p.midMul = 1.22;
    p.topMul = 1.28;
    p.lowOxygen = true;
    p.labelZh = `📉 低压闷水 (${rounded} hPa)`;
    p.labelEn = `📉 Low-Pressure Sultry Water (${rounded} hPa)`;
    p.shortZh = `📉 低压闷水 ${rounded}hPa · 离底/中上层更优`;
    p.shortEn = `📉 Low ${rounded}hPa · Off-bottom wins`;
  } else {
    p.labelZh = `〰️ 气压缓变 (${rounded}${trendGlyph} hPa)`;
    p.labelEn = `〰️ Transitional Pressure (${rounded}${trendGlyph} hPa)`;
    p.shortZh = `〰️ 气压缓变 ${rounded}${trendGlyph}hPa`;
    p.shortEn = `〰️ Transitional ${rounded}${trendGlyph}hPa`;
  }
  return p;
}

function makeWindSlot() {
  return { x: 0.42, z: 0.18, speed: 0.46, gust: 1, dirRad: 0.4 };
}

const WIND_SPEED_BY_WEATHER = { clear: 0.62, cloudy: 0.94, mist: 0.28, rain: 1.32, snow: 1.02, storm: 2.12 };
const RAIN_BY_WEATHER = { clear: 0, cloudy: 0, mist: 0, rain: 1.0, snow: 0, storm: 1.4 };

/* Real-time 2D surface & canopy wind vector (world xz):
   Supplies gentle valley/courtyard breeze veer & organic gusts for rain streaks, clouds & drifting petals. */
export function windNow({ spotId = 'villa', weather = 'clear', hour = 12, time = 0, out = null } = {}) {
  const w = out || makeWindSlot();
  const wk = weatherKey(weather);
  const t = Number.isFinite(time) ? time : 0;
  const h = Number.isFinite(hour) ? hour : 12;
  const phase = pressurePhaseForSpot(spotId);

  const baseDir = spotId === 'villa' ? 0.58
    : spotId === 'stream' ? 0.22
    : spotId === 'reservoir' ? 0.88
    : (spotId === 'coast' || spotId === 'harbor') ? 1.28
    : spotId === 'ice' ? -0.72
    : 0.46;
  const shelter = spotId === 'villa' ? 0.76
    : spotId === 'ditch' ? 0.80
    : spotId === 'stream' ? 0.88
    : (spotId === 'coast' || spotId === 'harbor') ? 1.22
    : 1.0;

  const diurnal = 0.82 + 0.24 * clamp(Math.sin(((h - 7) / 13) * Math.PI), 0, 1);
  const gust = 0.84 + 0.16 * Math.sin(t * 0.31 + phase) + 0.09 * Math.sin(t * 0.79 + phase * 1.7 + 0.6);
  const veer = 0.14 * Math.sin(t * 0.11 + phase * 0.8) + 0.06 * Math.cos(t * 0.27 - phase);
  const dirRad = baseDir + veer;
  const speed = (WIND_SPEED_BY_WEATHER[wk] ?? 0.62) * shelter * diurnal * gust;

  w.x = Math.cos(dirRad) * speed;
  w.z = Math.sin(dirRad) * speed;
  w.speed = speed;
  w.gust = gust;
  w.dirRad = dirRad;
  return w;
}

/* Pre-allocated default hydrology return slot for zero-GC hot-loop queries when `out` is passed */
function makeHydroSlot() {
  return {
    zoneId: 'default',
    currentX: 0,
    currentZ: 0,
    surgeAmp: 0,
    surgeFreq: 0,
    surgePhase: 0,
    dragMul: 1,
    thermoclineY: -3,
    ledgeBonusAt: 0,
    labelZh: '',
    labelEn: '',
    shortZh: '',
    shortEn: ''
  };
}

function resolveHarborZone(zoneIdx) {
  if (zoneIdx === 'reef' || zoneIdx === 0) return 'reef';
  if (zoneIdx === 'trench' || zoneIdx === 2) return 'trench';
  return 'kuroshio';
}

/* Real-time spot hydrology force field:
   Returns { currentX, currentZ, surgeAmp, surgeFreq, dragMul, thermoclineY, ledgeBonusAt, labelZh, labelEn, shortZh, shortEn }.
   Pass a pre-allocated `out` object in 60fps update loops for 100% zero-GC execution. */
export function spotHydrology(spotId, zoneIdx = 0, time = 0, out = null) {
  const h = out || makeHydroSlot();
  const t = Number.isFinite(time) ? time : 0;

  if (spotId === 'harbor') {
    const zn = resolveHarborZone(zoneIdx);
    h.zoneId = zn;
    if (zn === 'reef') {
      const pulse = 1 + 0.12 * Math.sin(t * 0.24);
      h.currentX = -0.145 * pulse;
      h.currentZ = -0.068 * pulse;
      h.surgeAmp = 0.06;
      h.surgeFreq = 0.14;
      h.surgePhase = Math.sin(t * 0.88);
      h.dragMul = 1.08;
      h.thermoclineY = -24;
      h.ledgeBonusAt = 34;
      h.shortZh = '🌊 暗礁缓潮 0.16m/s · 贴底慢摇×1.6';
      h.shortEn = '🌊 Reef 0.16m/s · Bottom ×1.6';
      h.labelZh = '🌊 近海暗礁缓潮 0.16m/s · 礁盘起伏大（触底速抬竿防挂礁，贴底慢摇石斑/真鲷咬口×1.6）';
      h.labelEn = '🌊 Reef Slow Tide 0.16m/s · Rugged pinnacles (lift on bottom to avoid snags; slow-pitch grouper/bream ×1.6)';
    } else if (zn === 'trench') {
      const deepShear = 1 + 0.10 * Math.cos(t * 0.16);
      h.currentX = -0.26 * deepShear;
      h.currentZ = -0.14 * deepShear;
      h.surgeAmp = 0.08;
      h.surgeFreq = 0.11;
      h.surgePhase = Math.sin(t * 0.69);
      h.dragMul = 1.58;
      h.thermoclineY = -62;
      h.ledgeBonusAt = 105;
      h.shortZh = '🌊 海沟跃温高阻 · 巨物狂钻海底';
      h.shortEn = '🌊 Trench High Drag · Deep Dives';
      h.labelZh = '🌊 深海跃温层高水阻 (-62m) · 抽铁板水阻厚重，巨物咬钩后特有的垂直狂钻千钧冲力';
      h.labelEn = '🌊 Abyssal Thermocline Drag (-62m) · Heavy deep water resistance & vertical monster power-dives';
    } else {
      // 'kuroshio' (70m): strong 0.62 m/s cross-current pushing rigs down-current at a diagonal angle
      const frontMod = 1 + 0.08 * Math.sin(t * 0.19);
      h.currentX = -0.58 * frontMod;
      h.currentZ = -0.22 * frontMod;
      h.surgeAmp = 0.12;
      h.surgeFreq = 0.18;
      h.surgePhase = Math.sin(t * 1.13);
      h.dragMul = 1.32;
      h.thermoclineY = -36;
      h.ledgeBonusAt = 58;
      h.shortZh = '🌊 黑潮暖流 0.6m/s · 宜重铁板控底';
      h.shortEn = '🌊 Kuroshio 0.6m/s · Heavy Jig';
      h.labelZh = '🌊 黑潮强劲横流 0.62m/s · 鱼线斜拉走水明显，宜换H/XH重铁板顶流控底精准命中金框鱼群';
      h.labelEn = '🌊 Strong Kuroshio 0.62m/s · Steep line scope drift—use heavy H/XH jigging tackle to hold sonar schools';
    }
    return h;
  }

  h.zoneId = typeof zoneIdx === 'string' ? zoneIdx : 'main';
  switch (spotId) {
    case 'stream': {
      // Fast cold mountain riffle flowing downstream (+x)
      const riffle = 0.78 + 0.06 * Math.sin(t * 0.75);
      h.currentX = riffle;
      h.currentZ = 0.045 * Math.cos(t * 0.52);
      h.surgeAmp = 0.05;
      h.surgeFreq = 0.85;
      h.surgePhase = Math.sin(t * 5.34);
      h.dragMul = 1.48;
      h.thermoclineY = -1.8;
      h.ledgeBonusAt = 9.5;
      h.shortZh = '🌀 山溪急流 · 顺流漂流诱鳟';
      h.shortEn = '🌀 Mountain Riffle · Drift Trout';
      h.labelZh = '🌀 山溪急流 0.8m/s · 溪水推漂/拟饵顺流走水，逆流收米诺水阻与泳姿震频翻倍';
      h.labelEn = '🌀 Fast Riffle 0.8m/s · Pushes flies & lures downstream; retrieving upstream doubles drag & minnow vibe';
      break;
    }
    case 'coast': {
      // Authentic 6.8s coastal swell surge: wave crest pushes shoreward (+z), rip undertow pulls seaward (-z)
      const freq = 1 / 6.8;
      const omega = Math.PI * 2 * freq;
      const ph = t * omega;
      const crest = Math.sin(ph) + 0.24 * Math.sin(ph * 2);
      h.surgeAmp = 0.54;
      h.surgeFreq = freq;
      h.surgePhase = crest;
      h.currentX = 0.09 * Math.cos(ph * 0.5);
      h.currentZ = h.surgeAmp * crest - 0.065;
      h.dragMul = 1.26 + 0.26 * Math.abs(crest);
      h.thermoclineY = -8.5;
      h.ledgeBonusAt = 15.0;
      h.shortZh = '🌊 海岸涌浪推吸 · 白水海鲈×2';
      h.shortEn = '🌊 6.8s Swell Surge · Surf Bass ×2';
      h.labelZh = '🌊 海岸涌浪推吸 (6.8s周期) · 波峰推向岸礁、退潮暗流外吸，浪沫白水区海鲈咬口翻倍';
      h.labelEn = '🌊 Coastal Tidal Surge (6.8s) · Crests push shoreward & rip undertow pulls out; 2× seabass in whitewater';
      break;
    }
    case 'reservoir': {
      h.currentX = 0.042 * Math.sin(t * 0.11 + 0.6);
      h.currentZ = -0.018 * Math.cos(t * 0.09);
      h.surgeAmp = 0.02;
      h.surgeFreq = 0.20;
      h.surgePhase = Math.sin(t * 1.25);
      h.dragMul = 1.0;
      h.thermoclineY = -3.2;
      h.ledgeBonusAt = 22.0; // 18~26m submerged drop-off ledge band
      h.shortZh = '🏞️ 库湾缓流 · 18–26m桦尖深浅坎加成';
      h.shortEn = '🏞️ Reservoir · 18–26m Drop-off Bonus';
      h.labelZh = '🏞️ 野水库深浅交界坎位 · 距岸 18–26m 水深陡降带巡游大鱼密集，精准落坎享巨物截杀加成';
      h.labelEn = '🏞️ Submerged Drop-off Ledge · Cast 18–26m off the bank onto the steep depth break for trophy ambushes';
      break;
    }
    case 'villa': {
      h.currentX = 0.010 * Math.sin(t * 0.14);
      h.currentZ = 0.008 * Math.cos(t * 0.11);
      h.surgeAmp = 0.006;
      h.surgeFreq = 0.18;
      h.surgePhase = Math.sin(t * 1.1);
      h.dragMul = 0.94;
      h.thermoclineY = -1.6;
      h.ledgeBonusAt = 1.2; // Within 1.2m of lotus pad edge ("打草洞")
      h.shortZh = '🪷 庭院静水 · 贴荷叶1.2m打草洞加成';
      h.shortEn = '🪷 Still Pond · 1.2m Lotus Edge Bonus';
      h.labelZh = '🪷 江南院落静水 · 紧贴荷叶睡莲边缘 1.2m 内「打草洞」享极品锦鲤与大板鲫咬口加成';
      h.labelEn = '🪷 Tranquil Villa Pond · Pitch within 1.2m of lotus pad edges for prime Koi and big Crucian';
      break;
    }
    case 'ditch': {
      // Slow murky culvert flow downstream along -z (~0.11 m/s)
      h.currentX = 0.006 * Math.sin(t * 0.28);
      h.currentZ = -0.115 - 0.022 * Math.sin(t * 0.21);
      h.surgeAmp = 0.014;
      h.surgeFreq = 0.28;
      h.surgePhase = Math.sin(t * 1.75);
      h.dragMul = 1.08;
      h.thermoclineY = -0.85;
      h.ledgeBonusAt = 3.2;
      h.shortZh = '〰️ 浑水微走漂 · 宜重铅跑铅抓轻顿';
      h.shortEn = '〰️ Slow Canal Drift · Anchor Lead';
      h.labelZh = '〰️ 浅水浑浊微走水 (0.11m/s) · 老滑口多轻小顿口，调钝/重铅躺底可稳漂抗走水';
      h.labelEn = '〰️ Murky Canal Drift (0.11m/s) · Wary fish give tiny dips—fish over-depth anchored lead to hold steady';
      break;
    }
    case 'surge': {
      h.currentX = 0.058 * Math.cos(t * 0.08);
      h.currentZ = 0.034 * Math.sin(t * 0.07);
      h.surgeAmp = 0.028;
      h.surgeFreq = 0.16;
      h.surgePhase = Math.sin(t * 1.0);
      h.dragMul = 1.14;
      h.thermoclineY = -4.4;
      h.ledgeBonusAt = 24.0;
      h.shortZh = '🌀 深潭暗涌 · 深坑重窝守巨物';
      h.shortEn = '🌀 Deep Eddy · Heavy Chum Basin';
      h.labelZh = '🌀 深潭老坑暗涌 · 底部温跃层水流沉稳，距岸 20–28m 深坑重窝守钓百斤巨物';
      h.labelEn = '🌀 Deep Pit Undercurrent · Heavy chum at the 20–28m deep basin draws leviathans';
      break;
    }
    case 'ice': {
      h.currentX = 0.015 * Math.sin(t * 0.09);
      h.currentZ = 0.012 * Math.cos(t * 0.08);
      h.surgeAmp = 0.004;
      h.surgeFreq = 0.10;
      h.surgePhase = 0;
      h.dragMul = 1.06;
      h.thermoclineY = -3.8;
      h.ledgeBonusAt = 5.5;
      h.shortZh = '❄️ 冰下4°C静水层 · 轻逗多停顿';
      h.shortEn = '❄️ Sub-ice 4°C Layer · Long Pause';
      h.labelZh = '❄️ 冰封逆温层 (底层恒温 4°C) · 水体极静，微挑铁板颤沉后多停顿诱发轻点口';
      h.labelEn = '❄️ Sub-ice 4°C Density Layer · Still water—flutter your jig and hold dead-still for light taps';
      break;
    }
    default: {
      const salt = zoneIdx === 'salt' || zoneIdx === 1;
      h.currentX = (salt ? 0.045 : 0.018) * Math.cos(t * 0.25);
      h.currentZ = (salt ? 0.035 : 0.014) * Math.sin(t * 0.22);
      h.surgeAmp = salt ? 0.015 : 0.006;
      h.surgeFreq = 0.22;
      h.surgePhase = 0;
      h.dragMul = 1.0;
      h.thermoclineY = -1.2;
      h.ledgeBonusAt = 4.0;
      h.shortZh = salt ? '🌊 海水循环活水池' : '🪷 私家活水锦鲤塘';
      h.shortEn = salt ? '🌊 Aerated Marine Pool' : '🪷 Spring Koi Pond';
      h.labelZh = salt ? '🌊 增氧循环海鲜池 · 海水清透视野佳' : '🪷 庭院微循环锦鲤池 · 静水清波';
      h.labelEn = salt ? '🌊 Aerated Saltwater Pool · Crystal visibility' : '🪷 Courtyard Koi Pond · Calm clear water';
      break;
    }
  }
  return h;
}

/* Water temperature now (°C): thermal inertia makes deep sea & spring-fed mountain streams steadier
   than shallow ponds, while under lake ice the bottom holds near 2.5–3.8 °C. */
export function waterTemp(spotId, season, hour) {
  if (spotId === 'ice') return 2.8;
  const sea = spotId === 'harbor' || spotId === 'coast';
  const stream = spotId === 'stream';
  const base = (sea ? SEA_T : stream ? STREAM_T : WATER_T)[season] ?? 18;
  const swing = sea ? 0.8 : stream ? 1.4 : 2.3;
  const d = Math.cos((hour - 15) / 24 * Math.PI * 2);     // warmest mid-afternoon (~15:00)
  return base + swing * d;
}

/* 0..1: metabolic feeding intensity of a species at this water temperature */
export function activityOf(id, temp) {
  const b = bandOf(id);
  if (temp >= b.lo && temp <= b.hi) return 1;
  const d = temp < b.lo ? b.lo - temp : temp - b.hi;
  // cold snap slows warm-water tropicals faster than mild cooling slows temperate fish
  const span = b.lo >= 18 && temp < b.lo ? 7.5 : 9.5;
  return clamp(1 - d / span, 0.12, 1);
}

/* Weather & dissolved oxygen / barometric stability multiplier:
   drizzle (rain) oxygenates surface water and ripples away rod shadows; morning mist & overcast
   keep fish confident shallow; thunderstorms drop barometric pressure and dissolved oxygen. */
const WEATHER_K = { clear: 1.0, cloudy: 1.18, mist: 1.20, rain: 1.22, snow: 0.84, storm: 0.52 };

/* Surface illumination 0..1: bright overhead sun vs dim dawn/dusk/overcast */
function lightNow(sunElev, weather) {
  const sun = clamp(Math.sin(Math.max(0, sunElev) * Math.PI / 180) * 1.1);
  const cover = { clear: 1, cloudy: 0.58, mist: 0.48, rain: 0.42, snow: 0.55, storm: 0.28 }[weather] ?? 1;
  return sun * cover;
}

/* The holding layer ('top' | 'mid' | 'bottom') and depth band (m) for this swim right now */
export function layerNow({ spotId, season, weather, hour, sunElev, bottom = 3 }) {
  const temp = waterTemp(spotId, season, hour);
  const light = lightNow(sunElev, weather);
  let k;    // 0 = surface .. 1 = bottom
  if (spotId === 'ice') k = 0.82;                                               // 4 °C densest water hugs lake bottom under ice
  else if (temp < 10) k = 0.86 - (hour >= 12 && hour <= 16 ? 0.18 : 0);         // winter: deep holes, rising slightly in afternoon sun
  else if (temp > 25) k = light > 0.55 ? 0.80 : light < 0.22 ? 0.16 : 0.46;     // summer: deep shade at bright noon, shallow at dawn/dusk
  else if (weather === 'rain' || weather === 'mist') k = 0.22 + light * 0.35;   // oxygenated drizzle/mist draws fish up & shallow
  else k = 0.26 + light * 0.44;                                                 // comfortable mild water: follows light penetration
  if (weather === 'storm') k = Math.max(k, 0.72);
  const name = k < 0.34 ? 'top' : k < 0.67 ? 'mid' : 'bottom';
  const from = bottom * Math.max(0, k - 0.22), to = bottom * Math.min(1, k + 0.22);
  return { k, name, from, to };
}

const BAIT_BY_SEASON = { spring: 'worm', summer: 'corn', autumn: 'dough', winter: 'red' };
const BAIT_SAYING = {
  spring: ['春钓滩 · 惊蛰鱼寻荤（蚯蚓红虫）', 'Spring shallows · warming water wants worms'],
  summer: ['夏钓潭与早晚 · 暑天重素（甜玉米清香）', 'Summer deep & dawn/dusk · heat wants sweetcorn'],
  autumn: ['秋钓阴与边 · 贴秋膘（雾化香饵）', 'Autumn edges · fattening fish hit rich dough'],
  winter: ['冬钓阳与深 · 冰水唯认鲜活红虫', 'Winter sun & deep holes · cold water wants bloodworm']
};

/* Species-specific window modifier (dawn/dusk predator blitz, nocturnal feeders, storm hypoxia) */
function windowBoost(id, sunElev, weather) {
  let m = 1;
  const isDawnDusk = sunElev > -6 && sunElev < 14;
  const isNight = sunElev <= -6;
  if (isDawnDusk && DAWN_DUSK_HUNTERS.has(id)) m *= 1.28;
  if (isNight) m *= NIGHT_FEEDERS.has(id) ? 1.32 : 0.72;
  if (weather === 'storm') m *= HYPOXIA_HARDY.has(id) ? 1.35 : 0.78;
  return m;
}

/* Full condition card for HUD & gameplay: activity, layer, hydrology, recommended method/bait/lure, top species, veteran advice */
export function conditions({ spotId, modes = [], season, weather, hour, sunElev, bottom = 3, zoneIdx = 0, time = 0 }) {
  const temp = waterTemp(spotId, season, hour);
  let layer = layerNow({ spotId, season, weather, hour, sunElev, bottom });
  const hydro = spotHydrology(spotId, zoneIdx, time);
  const pressure = pressureNow({ spotId, weather, season, hour, time });
  const wind = windNow({ spotId, weather, hour, time });
  const rain = RAIN_BY_WEATHER[weatherKey(weather)] ?? 0;
  const light = lightNow(sunElev, weather);
  const isDawnDusk = sunElev > -6 && sunElev < 14;
  const dawnDusk = isDawnDusk ? 1.32 : 1;
  const noonLull = light > 0.72 && temp > 23 ? 0.74 : 1;
  const night = sunElev <= -6 ? 0.88 : 1;

  if (pressure.lowOxygen || pressure.frenzyWindow) {
    const kShift = pressure.lowOxygen ? -0.24 : -0.05;
    const nextK = clamp(layer.k + kShift, 0.12, 0.92);
    layer = {
      k: nextK,
      name: nextK < 0.34 ? 'top' : nextK < 0.67 ? 'mid' : 'bottom',
      from: bottom * Math.max(0, nextK - 0.22),
      to: bottom * Math.min(1, nextK + 0.22)
    };
  }

  const pool = Object.entries(SPECIES).filter(([, s]) => (s.where[spotId] || 0) > 0 && !s.boss);
  const ranked = pool.map(([id, s]) => {
    const bandMul = layer.name === 'top' ? pressure.topMul : layer.name === 'mid' ? pressure.midMul : pressure.bottomMul;
    const act = clamp(activityOf(id, temp) * windowBoost(id, sunElev, weather) * pressure.feedMul * bandMul, 0.1, 1);
    const dMid = (layer.from + layer.to) / 2;
    const overlap = dMid >= s.depth[0] - 0.6 && dMid <= s.depth[1] + 0.6 ? 1 : 0.62;
    const trophyBias = pressure.frenzyWindow && s.rarity >= 2 ? pressure.trophyMul : 1;
    return { id, zh: s.zh, en: s.en, score: (s.where[spotId] || 0) * act * overlap * trophyBias, act };
  }).sort((a, b) => b.score - a.score);

  const meanAct = ranked.length ? ranked.slice(0, 4).reduce((a, r) => a + r.act, 0) / Math.min(4, ranked.length) : 1;
  const activity = clamp(meanAct * (WEATHER_K[weather] ?? 1) * dawnDusk * noonLull * night * pressure.feedMul / 1.32);

  let method = modes[0];
  if (pressure.lowOxygen && modes.includes('fly') && spotId === 'stream') method = 'fly';
  else if (pressure.lowOxygen && modes.includes('lure') && temp > 10) method = 'lure';
  else if (modes.includes('lure') && (layer.name === 'top' || isDawnDusk) && temp > 13) method = 'lure';
  else if (modes.includes('fly') && spotId === 'stream' && light < 0.75) method = 'fly';
  else if (modes.includes('tai') && (layer.name !== 'top' || temp <= 13)) method = 'tai';

  const bait = BAIT_BY_SEASON[season] || 'dough';
  // NOTE: ui_slimshi.js LUREN maps exactly ['popper', 'vib', 'minnow', 'softbait']
  const lure = layer.name === 'top' ? 'popper' : layer.name === 'mid' ? (temp > 20 ? 'vib' : 'minnow') : 'softbait';
  const LAYER_ZH = { top: '上层', mid: '中层', bottom: '底层' }, LAYER_EN = { top: 'top', mid: 'mid-water', bottom: 'bottom' };
  const sz = BAIT_SAYING[season] || ['', ''];

  const why = (() => {
    if (spotId === 'ice') return [
      '冰封湖底恒温约 3–4°C（水密度最大层），鱼贴底慢游；用细线小铁板轻挑飘落后多停顿，等声呐回波重合再抓轻点口。',
      'Under ice the densest 3–4 °C water hugs the bottom; use light line and a tiny jig—lift, flutter, then hold still until flasher marks merge.'
    ];
    if (pressure.frenzyWindow) return [
      `锋面正在压境、气压急坠到 ${Math.round(pressure.hPa)} hPa：鱼类会在变天前本能“抢最后一顿”，这就是变天狂口黄金窗！全泳层追口明显加快，巨物截口率额外抬升 35%。`,
      `A sharp pre-front pressure crash has dropped the barometer to ${Math.round(pressure.hPa)} hPa: fish instinctively binge before the weather breaks, opening a true frenzy window with 1.55× bites and a 35% trophy boost.`
    ];
    if (pressure.lowOxygen) return [
      `低压闷水仅 ${Math.round(pressure.hPa)} hPa，底层溶氧被闷住，死守到底会显得发木发慢；把浮漂调灵钓离底，或改打中上层米诺/波爬/飞蝇，反而能接住上浮巡食口。`,
      `Low sultry pressure at ${Math.round(pressure.hPa)} hPa squeezes oxygen out of the lower layer, so bottom-locking turns dull and slow; fish off-bottom, or shift minnows/topwaters/flies into mid-high water to intercept rising fish.`
    ];
    if (weather === 'storm') return [
      '雷暴低压闷热导致水体溶氧骤降，草鱼鲢鳙浮头闭口，唯黑鱼、鲶鱼、泥鳅耐低氧偶有咬口，安全第一宜先避雨。',
      'Stormy low pressure starves dissolved oxygen and locks most jaws; only air-breathing snakehead, catfish and loach still feed—take cover first.'
    ];
    if (spotId === 'harbor') {
      if (isDawnDusk || weather === 'cloudy' || weather === 'rain') return [
        '海面弱光窗口期，沙丁鱼群上浮引来海鸟盘旋与鲣鱼金枪炸水：船头迎风打波爬+45%，左舷慢摇铁板滞留久，船尾顺流放活饵诱旗鱼+40%！',
        'Prime offshore window: Bow topwater +45% for tuna/skipjack, Port rail holds slow-pitch jigs in sonar cone, Stern live-bait slick +40% for marlin!'
      ];
      return [
        '外海晴朗鱼群偏深：船头迎风远投水面系+45%，左舷横流慢摇铁板控金框，船尾顺窝流放活鲭鱼引旗鱼/黄条鰤+40%。',
        'Bright sun pushes schools deeper: Bow casts boost topwater +45%, Port rail maximizes sonar jig time, Stern slick boosts live-bait marlin/amberjack +40%.'
      ];
    }
    if (spotId === 'stream') return [
      '山溪冷水富氧但清澈见底，溪流推饵顺水漂流；飞蝇宜右键补线自然漂，路亚逆流收米诺水阻与泳姿震频翻倍，急流石后最藏大鳟！',
      'Cold clear stream current pushes baits downstream; mend fly line for drag-free drifts, or work minnows upstream for 2× vibration behind boulders.'
    ];
    if (spotId === 'coast') return [
      '礁石海岸每 6.8 秒涌浪往复推吸：波峰推饵靠礁、退潮暗流外吸，紧盯礁边翻滚的浪沫白水区抽停米诺，海鲈咬口翻倍！',
      'Coastal 6.8s tidal surge pushes lures shoreward on crests and sucks out on the ebb—work minnows through whitewater foam for 2× seabass strikes!'
    ];
    if (weather === 'rain') return [
      '蒙蒙细雨为表层注入鲜活溶氧，雨点打碎水面反光更遮住竿影，大鱼放心靠岸巡浅——正是“小雨钓浅滩”的黄金口！',
      'Gentle rain boosts surface dissolved oxygen and ripples away rod shadows, bringing wary fish into shallow margins—prime feeding conditions!'
    ];
    if (weather === 'mist') return [
      '晨雾柔光气压稳，近岸芦苇荷叶边安静无惊扰；无论轻铅细线守大鲫鲤，还是贴障抽停路亚米诺波爬都极易爆护。',
      'Calm morning mist softens glare and steadies pressure; trophy carp cruise reed edges and predators ambush shallow cover.'
    ];
    if (isDawnDusk && temp >= 13) return [
      '破晓与黄昏“掠食窗口期”开启！白条靠边、弱光掩护下翘嘴黑鲈黑鱼疯狂炸水，路亚水面系与米诺效率翻倍。',
      'Dawn/dusk predator window is wide open! Baitfish crowd the shallows while bass, culter and snakehead blitz topwaters and minnows.'
    ];
    if (temp > 25 && light > 0.55) return [
      '盛夏日头毒辣、表水温烫，鱼群退入深水阴凉温跃层“午休”；宜钓深底素甜玉米，或耐心等傍晚起风降温再战。',
      'Scorching midday sun heats the surface and drives fish into cool deep shade; fish sweetcorn on the bottom or wait for the dusk cool-down.'
    ];
    if (temp < 10) return [
      '寒水鱼骨硬、开口极轻，唯耐寒鲫鱼与河鲈活跃；趁午后暖阳钓向阳深水，换 0.6–1.0 细线小袖钩挂红虫专抓小顿口。',
      'Frigid water slows metabolism to whisper-soft bites; target sunny deep pockets at midday with 0.6–1.0 fine line, small Sode hooks and bloodworms.'
    ];
    if (weather === 'cloudy') return [
      '多云阴天光线柔和、水温恒定，全天无午休停口，鱼群敢在中上层与岸边大方巡游觅食。',
      'Soft overcast sky prevents midday glare shutdowns, keeping fish cruising confidently across mid-water and bankside cover all day.'
    ];
    return [
      '水温与溶氧俱佳，鱼群随日照强弱在推荐水层稳健觅食；细线求口多，粗线防巨物，结合当前水文流向控饵即可。',
      'Comfortable water temperature and oxygen; fish feed steadily along the suggested depth band—work with the local current and structure.'
    ];
  })();

  return {
    temp, light, activity, layer, hydro, pressure, wind, rain, method, bait, lure,
    weatherPreset: activeWeatherPreset,
    weatherPresetDef: WEATHER_PRESET_BY_ID[activeWeatherPreset] || WEATHER_PRESET_BY_ID.auto,
    species: ranked.slice(0, 3),
    sayingZh: sz[0], sayingEn: sz[1],
    layerZh: LAYER_ZH[layer.name], layerEn: LAYER_EN[layer.name],
    pressureZh: pressure.labelZh, pressureEn: pressure.labelEn,
    whyZh: why[0], whyEn: why[1]
  };
}

/* Multipliers for the bite roll & frequency:
   combines weather/window activity, depth-layer accuracy, seasonal bait preference,
   fine-line vs heavy-tackle shyness (rigFit), and species thermal + window activity. */
export function biteFactors({ spotId, season, weather, hour, sunElev, depth = null, bottom = 3, bait = null }) {
  const temp = waterTemp(spotId, season, hour);
  const c = conditions({ spotId, season, weather, hour, sunElev, bottom });
  let rate = 0.55 + c.activity * 0.78;
  // fishing inside today's active holding layer gets markedly more looks
  if (depth != null && bottom > 0.5) {
    const k = clamp(depth / bottom), off = Math.abs(k - c.layer.k);
    rate *= off < 0.2 ? 1.26 : off < 0.4 ? 1 : 0.68;
  }
  if (bait) rate *= bait === c.bait ? 1.22 : 1;
  // tackle finesse vs line-shyness ("细线轻灵 vs 粗线大钩挡口")
  const inferredMode = bait ? 'tai' : spotId === 'harbor' ? 'sea' : spotId === 'ice' ? 'ice' : null;
  rate *= rigFit(spotId, inferredMode);
  return {
    rate,
    weight: (id) => activityOf(id, temp) * windowBoost(id, sunElev, weather) * (c.pressure ? c.pressure.feedMul : 1)
  };
}
