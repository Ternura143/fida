/* Non-blocking loader for high-detail custom PBR & UI textures in assets_slimshi/custom_slimshi/.
   Uses an isolated LoadingManager so optional high-res maps stream in asynchronously without
   blocking boot, and marks every base & cloned texture userData.shared = true so disposeTree()
   keeps them resident in VRAM. */

import * as THREE from 'three';

const DIR = './assets_slimshi/custom_slimshi/';
const mgr = new THREE.LoadingManager();
const loader = new THREE.TextureLoader(mgr);
const CACHE = new Map();
const gpuUploadQueue = [];
const gpuUploaded = new WeakSet();
let totalCustomReq = 0, doneCustomReq = 0;

export function customTexStatus() {
  return {
    total: totalCustomReq,
    done: doneCustomReq,
    pending: Math.max(0, totalCustomReq - doneCustomReq),
    ready: doneCustomReq >= totalCustomReq
  };
}

export function flushCustomTexGPU(renderer) {
  if (!renderer || !gpuUploadQueue.length) return 0;
  let n = 0;
  while (gpuUploadQueue.length > 0) {
    const t = gpuUploadQueue.shift();
    if (t && !gpuUploaded.has(t)) {
      try { renderer.initTexture(t); } catch (_) { /* ignore */ }
      gpuUploaded.add(t);
      n++;
    }
  }
  return n;
}

export function customTexRecord(filename, { srgb = true, clampEdge = false } = {}) {
  const key = `${filename}|${srgb ? 1 : 0}|${clampEdge ? 1 : 0}`;
  if (CACHE.has(key)) return CACHE.get(key);
  totalCustomReq++;
  const rec = { tex: null, clones: [], loaded: false, failed: false };
  const tex = loader.load(
    DIR + filename,
    () => {
      rec.loaded = true;
      doneCustomReq++;
      tex.needsUpdate = true;
      gpuUploadQueue.push(tex);
      for (const fn of rec.clones) fn(tex);
      rec.clones.length = 0;
    },
    undefined,
    () => { rec.failed = true; doneCustomReq++; rec.clones.length = 0; }
  );
  tex.wrapS = tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  rec.tex = tex;
  CACHE.set(key, rec);
  return rec;
}

/* Bind a custom texture (with independent repeat) onto a material property once loaded,
   falling back cleanly to whatever map the material already has until the image arrives. */
export function applyCustomMap(mat, prop, filename, { repeat = [1, 1], srgb = true, clampEdge = false, onApply = null } = {}) {
  const rec = customTexRecord(filename, { srgb, clampEdge });
  const bind = (baseTex) => {
    const t = (repeat[0] === 1 && repeat[1] === 1) ? baseTex : baseTex.clone();
    t.wrapS = t.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.userData.shared = true;
    t.needsUpdate = true;
    gpuUploadQueue.push(t);
    mat[prop] = t;
    mat.needsUpdate = true;
    if (onApply) onApply(mat, t);
  };
  if (rec.loaded) bind(rec.tex);
  else if (!rec.failed) rec.clones.push(bind);
  return mat;
}

const SPOT_CARD_MAP = {
  ditch: 'spot_ditch_slimshi.jpg',
  reservoir: 'spot_reservoir_slimshi.jpg',
  villa: 'spot_villa_slimshi.jpg',
  surge: 'spot_surge_slimshi.jpg',
  harbor: 'spot_harbor_slimshi.jpg',
  stream: 'spot_stream_slimshi.jpg',
  coast: 'spot_coast_slimshi.jpg',
  ice: 'spot_ice_slimshi.jpg',
  neighbor: 'spot_neighbor_slimshi.jpg'
};
export function spotCardUrl(spotId) {
  const f = SPOT_CARD_MAP[spotId];
  return f ? `${DIR}${f}` : null;
}
export const TITLE_HERO_URL = `${DIR}title_hero_slimshi.jpg`;

export const BACKDROP_MAP = {
  ditch: 'backdrop_jiangnan_watertown_slimshi.jpg',
  reservoir: 'backdrop_mist_mountains_slimshi.jpg',
  villa: 'backdrop_jiangnan_watertown_slimshi.jpg',
  surge: 'backdrop_sunset_lake_islands_slimshi.jpg',
  stream: 'backdrop_autumn_stream_valley_slimshi.jpg',
  neighbor: 'backdrop_moonlit_bamboo_hills_slimshi.jpg',
  ice: 'backdrop_alpine_snow_slimshi.jpg',
  coast: 'backdrop_coastal_cliffs_slimshi.jpg',
  harbor: 'backdrop_offshore_storm_horizon_slimshi.jpg'
};

export function backdropFileFor(spotId, timeName = 'morning', weatherName = 'clear') {
  if (weatherName === 'storm' && (spotId === 'harbor' || spotId === 'coast')) return 'backdrop_storm_thunderhead_sea_slimshi.jpg';
  if ((weatherName === 'rain' || weatherName === 'storm') && !['ice', 'harbor', 'coast'].includes(spotId)) return 'backdrop_rainy_mist_lake_slimshi.jpg';
  if (timeName === 'night' && spotId === 'ice') return 'backdrop_starry_aurora_ice_slimshi.jpg';
  if (timeName === 'night' && !['ice', 'harbor', 'coast'].includes(spotId)) return 'backdrop_moonlit_bamboo_hills_slimshi.jpg';
  if ((timeName === 'dawn' || timeName === 'morning') && spotId === 'harbor') return 'backdrop_golden_dawn_sea_slimshi.jpg';
  if ((timeName === 'dusk' || timeName === 'evening') && ['reservoir', 'surge', 'villa'].includes(spotId)) return 'backdrop_sunset_lake_islands_slimshi.jpg';
  return BACKDROP_MAP[spotId] || 'backdrop_mist_mountains_slimshi.jpg';
}

export function backdropTexForSpot(spotId, timeName = 'morning', weatherName = 'clear') {
  const f = backdropFileFor(spotId, timeName, weatherName);
  return f ? customTexRecord(f, { srgb: true, clampEdge: false }) : null;
}

export const DISH_CARD_MAP = {
  qingzheng: 'dish_card_steamed_fish_slimshi.jpg',
  yutang: 'dish_card_milky_soup_slimshi.jpg',
  hongshao: 'dish_card_braised_fish_slimshi.jpg',
  cishen: 'dish_card_sashimi_boat_slimshi.jpg',
  shanbei: 'dish_card_garlic_scallops_slimshi.jpg',
  suancai: 'dish_card_spicy_boiled_fish_slimshi.jpg',
  kaoyu: 'dish_card_grilled_charcoal_fish_slimshi.jpg',
  grilled: 'dish_card_grilled_charcoal_fish_slimshi.jpg',
  youmen: 'dish_card_braised_prawns_slimshi.jpg',
  songshu: 'dish_card_sweet_sour_squirrel_slimshi.jpg',
  tieban: 'dish_card_takoyaki_squid_slimshi.jpg'
};

/* Stems of optional Batch-6+ textures currently ingested on disk (add stems here as new batches land
   so neither DevTools Network nor pack_slimshi.py ever sees unbacked 404 requests). */
export const OPTIONAL_CUSTOM_STEMS = new Set([
  'dish_card_steamed_fish',
  'dish_card_milky_soup',
  'dish_card_braised_fish',
  'dish_card_sashimi_boat',
  'dish_card_garlic_scallops',
  'dish_card_spicy_boiled_fish',
  'dish_card_grilled_charcoal_fish',
  'dish_card_braised_prawns',
  'dish_card_sweet_sour_squirrel',
  'dish_card_takoyaki_squid'
]);

export function applyOptionalCustomStem(mat, prop, stem, opts = {}) {
  if (!OPTIONAL_CUSTOM_STEMS.has(stem)) return mat;
  return applyCustomMap(mat, prop, `${stem}_slimshi.jpg`, opts);
}

export function dishCardUrl(dishId) {
  const mapped = DISH_CARD_MAP[dishId];
  if (mapped) return `${DIR}${mapped}`;
  const stem = `dish_card_${dishId}`;
  return OPTIONAL_CUSTOM_STEMS.has(stem) ? `${DIR}${stem}_slimshi.jpg` : null;
}
export function dexCardUrl(speciesId) {
  const stem = `dex_${speciesId}`;
  return OPTIONAL_CUSTOM_STEMS.has(stem) ? `${DIR}${stem}_slimshi.jpg` : null;
}

export const FISH_SKIN_MAP = {
  carp: 'scale_freshwater_macro_slimshi.jpg',
  pelagic: 'scale_pelagic_silver_slimshi.jpg',
  trout: 'skin_trout_speckled_slimshi.jpg',
  predator: 'skin_bass_pike_olive_slimshi.jpg',
  snapper: 'skin_snapper_red_gold_slimshi.jpg',
  mucus: 'skin_catfish_eel_mucus_slimshi.jpg',
  crab: 'crab_carapace_mottled_slimshi.jpg'
};

