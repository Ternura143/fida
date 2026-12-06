/* 钓况: what the season, water temperature, barometric weather, dissolved oxygen and light
   window mean for a swim right now.

   One shared ecological model drives both the bite roll and the HUD card, so every proverb
   and tip the angler reads reflects the real math underneath:
     - thermal guilds (arctic stenotherms, cold-hardy eurytherms like crucian carp, temperate
       cyprinids/basses, and warm-water tropicals/pelagics) set species feeding metabolism;
     - dawn & dusk low-light windows trigger shallow predator blitzes ("晨昏窗口期"), while
       hard summer midday glare drives fish into shaded deep thermoclines ("夏钓潭与早晚");
     - drizzle & mist boost dissolved oxygen and break surface glare so wary fish patrol shallow,
       while pre-storm low barometric pressure locks jaws except air-breathing bottom hunters;
     - fine-line finesse vs heavy-cable line-shyness (rigFit) rewards matching tackle to water. */

import { SPECIES } from './content_slimshi.js';
import { rigFit } from './gear_slimshi.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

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

/* Full condition card for HUD & gameplay: activity, layer, recommended method/bait/lure, top species, veteran advice */
export function conditions({ spotId, modes = [], season, weather, hour, sunElev, bottom = 3 }) {
  const temp = waterTemp(spotId, season, hour);
  const layer = layerNow({ spotId, season, weather, hour, sunElev, bottom });
  const light = lightNow(sunElev, weather);
  const isDawnDusk = sunElev > -6 && sunElev < 14;
  const dawnDusk = isDawnDusk ? 1.32 : 1;
  const noonLull = light > 0.72 && temp > 23 ? 0.74 : 1;
  const night = sunElev <= -6 ? 0.88 : 1;

  const pool = Object.entries(SPECIES).filter(([, s]) => (s.where[spotId] || 0) > 0 && !s.boss);
  const ranked = pool.map(([id, s]) => {
    const act = clamp(activityOf(id, temp) * windowBoost(id, sunElev, weather), 0.1, 1);
    const dMid = (layer.from + layer.to) / 2;
    const overlap = dMid >= s.depth[0] - 0.6 && dMid <= s.depth[1] + 0.6 ? 1 : 0.62;
    return { id, zh: s.zh, en: s.en, score: (s.where[spotId] || 0) * act * overlap, act };
  }).sort((a, b) => b.score - a.score);

  const meanAct = ranked.length ? ranked.slice(0, 4).reduce((a, r) => a + r.act, 0) / Math.min(4, ranked.length) : 1;
  const activity = clamp(meanAct * (WEATHER_K[weather] ?? 1) * dawnDusk * noonLull * night / 1.32);

  let method = modes[0];
  if (modes.includes('lure') && (layer.name === 'top' || isDawnDusk) && temp > 13) method = 'lure';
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
    if (weather === 'storm') return [
      '雷暴低压闷热导致水体溶氧骤降，草鱼鲢鳙浮头闭口，唯黑鱼、鲶鱼、泥鳅耐低氧偶有咬口，安全第一宜先避雨。',
      'Stormy low pressure starves dissolved oxygen and locks most jaws; only air-breathing snakehead, catfish and loach still feed—take cover first.'
    ];
    if (spotId === 'harbor') {
      if (isDawnDusk || weather === 'cloudy' || weather === 'rain') return [
        '海面弱光窗口期，沙丁鱼群上浮引来海鸟盘旋与鲣鱼金枪炸水，可切波爬远投饵球，或落铁板搜深礁石斑真鲷。',
        'Prime offshore low-light window: baitballs push up under diving birds—cast poppers into boils, or drop jigs and live bait to deep reef arches.'
      ];
      return [
        '晴朗外海光线穿透深，上层鱼群下压；紧盯探鱼器弧线深度放铁板快抽落底，大物层挂活鲭鱼默数两秒坐稳圆钩。',
        'Bright offshore sun pushes schools deeper; match your jig depth to sonar arches, or soak a live mackerel and count two on the take.'
      ];
    }
    if (spotId === 'stream') return [
      '山溪冷水富氧但清澈见底，褐鳟与虹鳟极度警觉；务必配细线顺流自然漂（右键补线防拖漂），急流石后最藏大鱼。',
      'Cold oxygenated stream water is gin-clear and trout are line-shy; use fine tippet and mend upstream for a drag-free drift behind boulders.'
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
      '水温与溶氧俱佳，鱼群随日照强弱在推荐水层稳健觅食；细线求口多，粗线防巨物，按目标鱼习性选饵即可。',
      'Comfortable water temperature and oxygen; fish feed steadily along the suggested depth band—match your line, hook and bait to your quarry.'
    ];
  })();

  return {
    temp, light, activity, layer, method, bait, lure,
    species: ranked.slice(0, 3),
    sayingZh: sz[0], sayingEn: sz[1],
    layerZh: LAYER_ZH[layer.name], layerEn: LAYER_EN[layer.name],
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
    weight: (id) => activityOf(id, temp) * windowBoost(id, sunElev, weather)
  };
}
