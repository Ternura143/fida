/* Non-blocking loader for high-detail custom PBR & UI textures in assets_slimshi/custom_slimshi/.
   Uses an isolated LoadingManager so optional high-res maps stream in asynchronously without
   blocking boot, and marks every base & cloned texture userData.shared = true so disposeTree()
   keeps them resident in VRAM. */

import * as THREE from 'three';

const DIR = './assets_slimshi/custom_slimshi/';
const mgr = new THREE.LoadingManager();
const loader = new THREE.TextureLoader(mgr);
const CACHE = new Map();

export function customTexRecord(filename, { srgb = true, clampEdge = false } = {}) {
  const key = `${filename}|${srgb ? 1 : 0}|${clampEdge ? 1 : 0}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const rec = { tex: null, clones: [], loaded: false, failed: false };
  const tex = loader.load(
    DIR + filename,
    () => {
      rec.loaded = true;
      tex.needsUpdate = true;
      for (const fn of rec.clones) fn(tex);
      rec.clones.length = 0;
    },
    undefined,
    () => { rec.failed = true; rec.clones.length = 0; }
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

export function backdropFileFor(spotId, timeName = 'morning') {
  if (timeName === 'night' && !['ice', 'harbor', 'coast'].includes(spotId)) return 'backdrop_moonlit_bamboo_hills_slimshi.jpg';
  if ((timeName === 'dusk' || timeName === 'evening') && ['reservoir', 'surge', 'villa'].includes(spotId)) return 'backdrop_sunset_lake_islands_slimshi.jpg';
  return BACKDROP_MAP[spotId] || 'backdrop_mist_mountains_slimshi.jpg';
}

export function backdropTexForSpot(spotId, timeName = 'morning') {
  const f = backdropFileFor(spotId, timeName);
  return f ? customTexRecord(f, { srgb: true, clampEdge: false }) : null;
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

