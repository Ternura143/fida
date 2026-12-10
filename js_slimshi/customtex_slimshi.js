/* Non-blocking loader for high-detail custom PBR & UI textures in assets_slimshi/custom_slimshi/.
   Uses an isolated LoadingManager so optional high-res maps stream in asynchronously without
   blocking boot, and marks every base & cloned texture userData.shared = true so disposeTree()
   keeps them resident in VRAM. */

import * as THREE from 'three';
import { profile } from './profile_slimshi.js';

const DIR = './assets_slimshi/custom_slimshi/';
const mgr = new THREE.LoadingManager();
const loader = new THREE.TextureLoader(mgr);
const CACHE = new Map();
const VARIANT_CACHE = new Map();
const FALLBACK_NORMAL_CACHE = new Map();
const PLACEHOLDER_TEX_CACHE = new Map();
const PLACEHOLDER_SRGB_WHITE = new Uint8Array([255, 255, 255, 255]);
const PLACEHOLDER_LINEAR_GRAY = new Uint8Array([128, 128, 128, 255]);
const INITIAL_CANVAS_CACHE = new Map();
const CUTOUT_WORK_QUEUE = [];
const CUTOUT_WORK_KEYS = new Set();
const gpuUploadQueue = [];
const gpuQueued = new WeakSet();
const gpuNeedsUpdatePending = new WeakSet();
const gpuUploaded = new WeakSet();
const gpuReadyListeners = new WeakMap();
let pendingGpuListenerCount = 0;
const deferredMatMutations = [];
const deferredMatMutationKeys = new Set();
let totalCustomReq = 0, doneCustomReq = 0;
const failedCustomFiles = [];
let deferMatMutations = false;

/* Stems of custom *_slimshi.png RGBA/cutout overlay, seal & emblem assets verified on disk. */
export const OPTIONAL_CUSTOM_PNG_STEMS = new Set([
  'gyotaku_ink_wash_edge_overlay', 'gyotaku_vermilion_seal_pack', 'rare_fish_king_crest',
  'night_bistro_courtyard_signboard', 'night_bistro_lantern_cluster', 'social_alert_scroll_strip',
  'buff_emblem_sheet_premium',
  'gyotaku_seal_hanmo', 'gyotaku_seal_meixiang', 'gyotaku_seal_shijiu', 'gyotaku_seal_qingfeng',
  'gyotaku_seal_chenghuai', 'gyotaku_seal_yixing', 'gyotaku_seal_shanshui', 'gyotaku_seal_songfeng',
  'buff_emblem_calm_float_premium', 'buff_emblem_scale_balance_premium', 'buff_emblem_wealth_bounty_premium',
  'buff_emblem_precision_strike_premium', 'buff_emblem_power_pump_premium', 'buff_emblem_night_feast_premium',
  'buff_emblem_sea_luck_premium',
  'net_mesh_clear_silicone_honeycomb_cutout',
  'cook_garnish_chili_rings_cutout', 'cook_garnish_cilantro_leaves_cutout',
  'cook_garnish_ginger_threads_cutout', 'cook_garnish_scallion_curls_cutout',
  'reel_fly_cnc_arbor_spokes_cutout', 'reel_fly_knurled_rim_palming_normal_map',
  // Pack 17: species fin cutouts (true #000000 black bg, customCutoutAlphaTex)
  'fish_fin_caudal_forked_carp_cutout',
  'fish_fin_caudal_speckled_trout_grouper_cutout',
  'fish_fin_caudal_pelagic_lunate_sickle_cutout',
  'fish_fin_pectoral_gossamer_fan_cutout'
]);
export const KNOWN_PNG_ASSETS = OPTIONAL_CUSTOM_PNG_STEMS;

const customTexPerfHints = {
  mobile: detectCoarseMobile(),
  fastPath: false,
  cutoutCap: 512,
  baseAnisotropy: 8
};
refreshCustomTexPerfHints();

function nowMs() {
  return (typeof performance !== 'undefined' && performance && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function detectCoarseMobile() {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) return true;
  } catch (_) { /* ignore */ }
  const w = typeof window !== 'undefined' ? window.innerWidth || 0 : 0;
  const h = typeof window !== 'undefined' ? window.innerHeight || 0 : 0;
  const shortEdge = Math.min(w || 0, h || 0);
  return shortEdge > 0 && shortEdge < 760;
}

function refreshCustomTexPerfHints() {
  const weak = !!(customTexPerfHints.mobile || customTexPerfHints.fastPath);
  customTexPerfHints.cutoutCap = weak ? 384 : 512;
  customTexPerfHints.baseAnisotropy = weak ? 4 : 8;
}

function lockedQualityPref() {
  const q = profile && profile.settings ? profile.settings.quality : null;
  return q === 'low' || q === 'medium' || q === 'high' || q === 'auto' ? q : 'auto';
}

export function shouldSkipOptionalHDMaps() {
  const g = typeof globalThis !== 'undefined' ? globalThis : null;
  const advisor = g && g.__fida && g.__fida.qualityAdvisor ? g.__fida.qualityAdvisor : null;
  if (advisor) {
    try {
      if (typeof advisor.skipOptionalHDMaps === 'boolean') return advisor.skipOptionalHDMaps;
      if (typeof advisor.getCurrentQuality === 'function') return advisor.getCurrentQuality() === 'low';
    } catch (_) { /* ignore */ }
  }
  const liveQuality = g && g.__fida && g.__fida.engine && g.__fida.engine.quality && g.__fida.engine.quality.name;
  if (liveQuality === 'low') return true;
  return lockedQualityPref() === 'low';
}

function configureSharedTexture(tex, {
  srgb = true,
  clampEdge = false,
  wrapS = null,
  wrapT = null
} = {}) {
  tex.wrapS = wrapS !== null ? wrapS : (clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  tex.wrapT = wrapT !== null ? wrapT : (clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = customTexPerfHints.baseAnisotropy;
  tex.userData = tex.userData || {};
  tex.userData.shared = true;
  return tex;
}

function fallbackNormalCacheKey({
  repeat = [1, 1],
  offset = null,
  clampEdge = false,
  clampS = null,
  clampT = null,
  wrapS = null,
  wrapT = null,
  rotation = 0
} = {}) {
  const rx = Number.isFinite(repeat && repeat[0]) ? repeat[0] : 1;
  const ry = Number.isFinite(repeat && repeat[1]) ? repeat[1] : 1;
  const ox = Array.isArray(offset) && Number.isFinite(offset[0]) ? offset[0] : 0;
  const oy = Array.isArray(offset) && Number.isFinite(offset[1]) ? offset[1] : 0;
  const rot = Number.isFinite(rotation) ? rotation : 0;
  return `${clampEdge ? 1 : 0}|${clampS === null ? 'n' : (clampS ? 1 : 0)}|${clampT === null ? 'n' : (clampT ? 1 : 0)}|${wrapS === null ? 'd' : wrapS}|${wrapT === null ? 'd' : wrapT}|${rx}|${ry}|${ox}|${oy}|${rot}`;
}

function fallbackNormalTex({
  repeat = [1, 1],
  offset = null,
  clampEdge = false,
  clampS = null,
  clampT = null,
  wrapS = null,
  wrapT = null,
  rotation = 0,
  center = null
} = {}) {
  const key = fallbackNormalCacheKey({ repeat, offset, clampEdge, clampS, clampT, wrapS, wrapT, rotation });
  if (FALLBACK_NORMAL_CACHE.has(key)) return FALLBACK_NORMAL_CACHE.get(key);
  const data = new Uint8Array([128, 128, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  const useClampS = clampS !== null ? !!clampS : !!clampEdge;
  const useClampT = clampT !== null ? !!clampT : !!clampEdge;
  const wantWrapS = wrapS !== null ? wrapS : (useClampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  const wantWrapT = wrapT !== null ? wrapT : (useClampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  configureSharedTexture(tex, { srgb: false, clampEdge, wrapS: wantWrapS, wrapT: wantWrapT });
  tex.repeat.set(
    Number.isFinite(repeat && repeat[0]) ? repeat[0] : 1,
    Number.isFinite(repeat && repeat[1]) ? repeat[1] : 1
  );
  const ox = Array.isArray(offset) && Number.isFinite(offset[0]) ? offset[0] : 0;
  const oy = Array.isArray(offset) && Number.isFinite(offset[1]) ? offset[1] : 0;
  if (ox !== 0 || oy !== 0) tex.offset.set(ox, oy);
  const rot = Number.isFinite(rotation) ? rotation : 0;
  if (Array.isArray(center) && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
    tex.center.set(center[0], center[1]);
  } else if (rot !== 0) {
    tex.center.set(0.5, 0.5);
  }
  tex.rotation = rot;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  tex.userData.fallbackNormal = true;
  tex.userData.isPlaceholder = true;
  gpuUploaded.delete(tex);
  queueGPUUpload(tex);
  FALLBACK_NORMAL_CACHE.set(key, tex);
  return tex;
}

function initial1x1Canvas(kind = 'white') {
  if (INITIAL_CANVAS_CACHE.has(kind)) return INITIAL_CANVAS_CACHE.get(kind);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 1;
  cv.height = 1;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = kind === 'normal' ? '#8080ff' : kind === 'gray' ? '#808080' : '#ffffff';
    ctx.fillRect(0, 0, 1, 1);
  }
  INITIAL_CANVAS_CACHE.set(kind, cv);
  return cv;
}

function placeholderCustomTex(prop, {
  repeat = [1, 1],
  offset = null,
  srgb = true,
  clampEdge = false,
  clampS = null,
  clampT = null,
  wrapS = null,
  wrapT = null,
  rotation = 0,
  center = null
} = {}) {
  if (prop === 'normalMap' || prop === 'clearcoatNormalMap') {
    return fallbackNormalTex({ repeat, offset, clampEdge, clampS, clampT, wrapS, wrapT, rotation, center });
  }
  const rx = Number.isFinite(repeat && repeat[0]) ? repeat[0] : 1;
  const ry = Number.isFinite(repeat && repeat[1]) ? repeat[1] : 1;
  const ox = Array.isArray(offset) && Number.isFinite(offset[0]) ? offset[0] : 0;
  const oy = Array.isArray(offset) && Number.isFinite(offset[1]) ? offset[1] : 0;
  const rot = Number.isFinite(rotation) ? rotation : 0;
  const useClampS = clampS !== null ? !!clampS : !!clampEdge;
  const useClampT = clampT !== null ? !!clampT : !!clampEdge;
  const wantWrapS = wrapS !== null ? wrapS : (useClampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  const wantWrapT = wrapT !== null ? wrapT : (useClampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  const cx = Array.isArray(center) && Number.isFinite(center[0]) ? center[0] : null;
  const cy = Array.isArray(center) && Number.isFinite(center[1]) ? center[1] : null;
  const key = `${srgb ? 1 : 0}|${wantWrapS}|${wantWrapT}|${rx}|${ry}|${ox}|${oy}|${rot}|${cx === null ? 'n' : cx}|${cy === null ? 'n' : cy}`;
  if (PLACEHOLDER_TEX_CACHE.has(key)) return PLACEHOLDER_TEX_CACHE.get(key);
  const bytes = srgb ? PLACEHOLDER_SRGB_WHITE : PLACEHOLDER_LINEAR_GRAY;
  const tex = new THREE.DataTexture(bytes, 1, 1, THREE.RGBAFormat);
  configureSharedTexture(tex, { srgb, clampEdge, wrapS: wantWrapS, wrapT: wantWrapT });
  tex.repeat.set(rx, ry);
  if (ox !== 0 || oy !== 0) tex.offset.set(ox, oy);
  if (cx !== null && cy !== null) tex.center.set(cx, cy);
  else if (rot !== 0) tex.center.set(0.5, 0.5);
  tex.rotation = rot;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  tex.userData.isPlaceholder = true;
  queueGPUUpload(tex);
  PLACEHOLDER_TEX_CACHE.set(key, tex);
  return tex;
}

export function setCustomTexPerfHints({ mobile = null, fastPath = null } = {}) {
  if (mobile != null) customTexPerfHints.mobile = !!mobile;
  if (fastPath != null) customTexPerfHints.fastPath = !!fastPath;
  refreshCustomTexPerfHints();
  return { ...customTexPerfHints };
}

function resolveCutoutSize(size = 512) {
  const want = Number.isFinite(size) ? Math.round(size) : 512;
  return Math.max(64, Math.min(customTexPerfHints.cutoutCap, want));
}

function applyTexturePerfBudget(tex, image, { isCutout = false } = {}) {
  if (!tex) return tex;
  const maxDim = Math.max(
    image && Number.isFinite(image.width) ? image.width : 0,
    image && Number.isFinite(image.height) ? image.height : 0,
    image && Number.isFinite(image.naturalWidth) ? image.naturalWidth : 0,
    image && Number.isFinite(image.naturalHeight) ? image.naturalHeight : 0
  );
  const weak = !!(customTexPerfHints.mobile || customTexPerfHints.fastPath);
  const anisoCap = weak
    ? (maxDim > 1024 ? 2 : customTexPerfHints.baseAnisotropy)
    : customTexPerfHints.baseAnisotropy;
  tex.anisotropy = Math.min(Math.max(1, tex.anisotropy || 1), anisoCap);
  if (!isCutout && weak && maxDim > 1024) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }
  return tex;
}

function enqueueCutoutWork(key, step) {
  if (key && CUTOUT_WORK_KEYS.has(key)) return false;
  if (key) CUTOUT_WORK_KEYS.add(key);
  CUTOUT_WORK_QUEUE.push({ key, step });
  return true;
}

export function flushCustomTexDecodeWork({ budgetMs = 7, maxTasks = Infinity } = {}) {
  const limit = Number.isFinite(maxTasks) ? Math.max(0, Math.floor(maxTasks)) : Number.POSITIVE_INFINITY;
  const budget = Number.isFinite(budgetMs) ? Math.max(0, budgetMs) : Number.POSITIVE_INFINITY;
  if (!CUTOUT_WORK_QUEUE.length || limit <= 0 || budget <= 0) return 0;
  const deadline = nowMs() + budget;
  let n = 0;
  while (CUTOUT_WORK_QUEUE.length > 0 && n < limit && nowMs() < deadline) {
    const task = CUTOUT_WORK_QUEUE.shift();
    if (!task || typeof task.step !== 'function') continue;
    let done = true;
    try {
      done = task.step(deadline) !== false;
    } catch (_) {
      done = true;
    }
    if (done) {
      if (task.key) CUTOUT_WORK_KEYS.delete(task.key);
    } else {
      CUTOUT_WORK_QUEUE.push(task);
    }
    n++;
  }
  return n;
}

export function customTexStatus() {
  const pending = Math.max(0, totalCustomReq - doneCustomReq);
  const gpuPending = gpuUploadQueue.length;
  const deferred = deferredMatMutations.length + pendingGpuListenerCount;
  const decodePending = CUTOUT_WORK_QUEUE.length;
  return {
    total: totalCustomReq,
    done: doneCustomReq,
    failed: failedCustomFiles.length,
    failedFiles: failedCustomFiles.map(({ filename, reason }) => ({ filename, reason })),
    pending,
    gpuPending,
    deferred,
    decodePending,
    ready: pending <= 0 && gpuPending <= 0 && deferred <= 0 && decodePending <= 0
  };
}

export function setCustomTexMutationDefer(defer) {
  deferMatMutations = !!defer;
}

export function flushDeferredCustomTexMutations(limit = Infinity) {
  const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : Number.POSITIVE_INFINITY;
  let n = 0;
  while (deferredMatMutations.length > 0 && n < max) {
    const task = deferredMatMutations.shift();
    if (!task) continue;
    if (task.key) deferredMatMutationKeys.delete(task.key);
    try { task.fn(); } catch (_) { /* ignore */ }
    n++;
  }
  return n;
}

function runOrDeferMatMutation(key, fn) {
  if (!deferMatMutations) {
    fn();
    return true;
  }
  if (key && deferredMatMutationKeys.has(key)) return false;
  if (key) deferredMatMutationKeys.add(key);
  deferredMatMutations.push({ key, fn });
  return false;
}

function queueGPUUpload(tex, { armNeedsUpdate = false } = {}) {
  if (!tex) return false;
  if (armNeedsUpdate) {
    gpuUploaded.delete(tex);
    gpuNeedsUpdatePending.add(tex);
  }
  if (gpuUploaded.has(tex) || gpuQueued.has(tex)) return false;
  gpuQueued.add(tex);
  gpuUploadQueue.push(tex);
  return true;
}

function whenGPUUploaded(tex, cb) {
  if (!tex || typeof cb !== 'function') return;
  if (gpuUploaded.has(tex) && !gpuNeedsUpdatePending.has(tex)) {
    cb(tex);
    return;
  }
  queueGPUUpload(tex);
  let list = gpuReadyListeners.get(tex);
  if (!list) {
    list = [];
    gpuReadyListeners.set(tex, list);
  }
  list.push(cb);
  pendingGpuListenerCount++;
}

export function flushCustomTexGPU(renderer, maxPerFrame = 8) {
  if (!renderer || !gpuUploadQueue.length) return 0;
  const limit = Math.max(0, Number.isFinite(maxPerFrame) ? Math.floor(maxPerFrame) : 8);
  if (limit <= 0) return 0;
  let n = 0;
  while (gpuUploadQueue.length > 0 && n < limit) {
    const t = gpuUploadQueue.shift();
    if (!t) continue;
    gpuQueued.delete(t);
    if (gpuNeedsUpdatePending.has(t)) {
      gpuNeedsUpdatePending.delete(t);
      t.needsUpdate = true;
    }
    if (!gpuUploaded.has(t)) {
      try { renderer.initTexture(t); } catch (_) { /* ignore */ }
      gpuUploaded.add(t);
      n++;
    }
    const listeners = gpuReadyListeners.get(t);
    if (listeners && listeners.length) {
      gpuReadyListeners.delete(t);
      pendingGpuListenerCount = Math.max(0, pendingGpuListenerCount - listeners.length);
      for (const fn of listeners) {
        try { fn(t); } catch (_) { /* ignore */ }
      }
    }
  }
  return n;
}

export function customTexRecord(rawFilename, { srgb = true, clampEdge = false } = {}) {
  const filename = normalizeCustomFilename(rawFilename);
  const key = `${filename}|${srgb ? 1 : 0}|${clampEdge ? 1 : 0}`;
  if (CACHE.has(key)) return CACHE.get(key);
  totalCustomReq++;
  const rec = { tex: null, clones: [], loaded: false, failed: false };
  const isNormFile = /normal/i.test(filename) && !srgb;
  const initCv = initial1x1Canvas(isNormFile ? 'normal' : srgb ? 'white' : 'gray');
  const tex = new THREE.Texture(initCv || undefined);
  configureSharedTexture(tex, { srgb, clampEdge });
  if (initCv) {
    tex.needsUpdate = true;
    queueGPUUpload(tex);
  }
  const finish = (image, { flipY = true } = {}) => {
    if (rec.loaded || rec.failed) return;
    rec.loaded = true;
    doneCustomReq++;
    tex.dispose();
    if (typeof THREE.Source === 'function') tex.source = new THREE.Source(image);
    else {
      tex.image = image;
      if (tex.source && typeof tex.source === 'object') {
        tex.source.data = image;
        tex.source.needsUpdate = true;
      }
    }
    tex.userData.isPlaceholder = false;
    tex.flipY = !!flipY;
    applyTexturePerfBudget(tex, image);
    queueGPUUpload(tex, { armNeedsUpdate: true });
    for (const fn of rec.clones) fn(tex);
    rec.clones.length = 0;
  };
  const fail = (reason) => {
    if (rec.loaded || rec.failed) return;
    rec.failed = true;
    doneCustomReq++;
    failedCustomFiles.push({ filename, reason });
    rec.clones.length = 0;
  };
  const startLoaderFallback = () => {
    const fallbackTex = loader.load(
      DIR + filename,
      () => {
        tex.premultiplyAlpha = fallbackTex.premultiplyAlpha;
        tex.unpackAlignment = fallbackTex.unpackAlignment;
        finish(fallbackTex.image, { flipY: fallbackTex.flipY });
      },
      undefined,
      () => fail('Image load or decode failed')
    );
    fallbackTex.wrapS = tex.wrapS;
    fallbackTex.wrapT = tex.wrapT;
    fallbackTex.colorSpace = tex.colorSpace;
    fallbackTex.anisotropy = tex.anisotropy;
  };
  const startBitmapLoad = () => {
    if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
      startLoaderFallback();
      return;
    }
    (async () => {
      let blob = null;
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 4800) : 0;
      try {
        const resp = await fetch(DIR + filename, ctrl ? { signal: ctrl.signal } : undefined);
        if (!resp.ok) {
          if ([408, 425, 429].includes(resp.status) || resp.status >= 500) startLoaderFallback();
          else fail(`HTTP ${resp.status}`);
          return;
        }
        blob = await resp.blob();
      } catch {
        // A busy frame can let the timeout fire before fetch or blob completion runs.
        // The image loader gets a second chance without the short client deadline.
        startLoaderFallback();
        return;
      } finally {
        if (timer) clearTimeout(timer);
      }
      try {
        const bitmap = await createImageBitmap(blob, {
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none'
        });
        tex.premultiplyAlpha = false;
        finish(bitmap, { flipY: false });
      } catch (_) {
        startLoaderFallback();
      }
    })();
  };
  rec.tex = tex;
  CACHE.set(key, rec);
  startBitmapLoad();
  return rec;
}

function variantCacheKey(rawFilename, {
  srgb = true,
  clampEdge = false,
  clampS = null,
  clampT = null,
  wrapS = null,
  wrapT = null,
  repeat = [1, 1],
  offset = null,
  rotation = 0,
  center = null
} = {}) {
  const filename = normalizeCustomFilename(rawFilename);
  const rx = Number.isFinite(repeat && repeat[0]) ? repeat[0] : 1;
  const ry = Number.isFinite(repeat && repeat[1]) ? repeat[1] : 1;
  const ox = Array.isArray(offset) && Number.isFinite(offset[0]) ? offset[0] : 0;
  const oy = Array.isArray(offset) && Number.isFinite(offset[1]) ? offset[1] : 0;
  const rot = Number.isFinite(rotation) ? rotation : 0;
  const cx = Array.isArray(center) && Number.isFinite(center[0]) ? center[0] : 'n';
  const cy = Array.isArray(center) && Number.isFinite(center[1]) ? center[1] : 'n';
  return `${filename}|${srgb ? 1 : 0}|${clampEdge ? 1 : 0}|${clampS === null ? 'n' : (clampS ? 1 : 0)}|${clampT === null ? 'n' : (clampT ? 1 : 0)}|${wrapS === null ? 'd' : wrapS}|${wrapT === null ? 'd' : wrapT}|${rx}|${ry}|${ox}|${oy}|${rot}|${cx}|${cy}`;
}

function getSharedVariantTexture(rec, rawFilename, {
  srgb = true,
  clampEdge = false,
  clampS = null,
  clampT = null,
  wrapS = null,
  wrapT = null,
  repeat = [1, 1],
  offset = null,
  rotation = 0,
  center = null
} = {}) {
  const filename = normalizeCustomFilename(rawFilename);
  const rx = Number.isFinite(repeat && repeat[0]) ? repeat[0] : 1;
  const ry = Number.isFinite(repeat && repeat[1]) ? repeat[1] : 1;
  const ox = Array.isArray(offset) && Number.isFinite(offset[0]) ? offset[0] : 0;
  const oy = Array.isArray(offset) && Number.isFinite(offset[1]) ? offset[1] : 0;
  const rot = Number.isFinite(rotation) ? rotation : 0;
  const useClampS = clampS !== null ? !!clampS : !!clampEdge;
  const useClampT = clampT !== null ? !!clampT : !!clampEdge;
  const wantWrapS = wrapS !== null ? wrapS : (useClampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  const wantWrapT = wrapT !== null ? wrapT : (useClampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  const wantColorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const centerX = Array.isArray(center) && Number.isFinite(center[0]) ? center[0] : null;
  const centerY = Array.isArray(center) && Number.isFinite(center[1]) ? center[1] : null;
  const needsVariant = rx !== 1 || ry !== 1 || ox !== 0 || oy !== 0 || rot !== 0 || centerX !== null || centerY !== null
    || rec.tex.wrapS !== wantWrapS
    || rec.tex.wrapT !== wantWrapT
    || rec.tex.colorSpace !== wantColorSpace;
  if (!needsVariant) return rec.tex;

  const key = variantCacheKey(filename, { srgb, clampEdge, clampS, clampT, wrapS, wrapT, repeat: [rx, ry], offset: [ox, oy], rotation: rot, center });
  if (VARIANT_CACHE.has(key)) return VARIANT_CACHE.get(key);

  const t = rec.tex.clone();
  t.wrapS = wantWrapS;
  t.wrapT = wantWrapT;
  t.repeat.set(rx, ry);
  if (ox !== 0 || oy !== 0) t.offset.set(ox, oy);
  if (centerX !== null && centerY !== null) t.center.set(centerX, centerY);
  else if (rot !== 0) t.center.set(0.5, 0.5);
  t.rotation = rot;
  t.colorSpace = wantColorSpace;
  t.anisotropy = customTexPerfHints.baseAnisotropy;
  t.userData.shared = true;
  if (t.image) {
    t.needsUpdate = true;
    queueGPUUpload(t);
  }
  const markReady = () => {
    t.source = rec.tex.source;
    t.flipY = rec.tex.flipY;
    t.premultiplyAlpha = rec.tex.premultiplyAlpha;
    t.unpackAlignment = rec.tex.unpackAlignment;
    applyTexturePerfBudget(t, rec.tex.image);
    queueGPUUpload(t, { armNeedsUpdate: true });
  };
  if (rec.loaded) markReady();
  else if (!rec.failed) rec.clones.push(markReady);
  VARIANT_CACHE.set(key, t);
  return t;
}

/* Bind a custom texture (with independent repeat) onto a material property once loaded AND
   GPU-uploaded via renderer.initTexture(t). Assigns a matching 1x1 placeholder DataTexture
   synchronously when mat[prop] is null/undefined so shader #defines never change mid-fight! */
export function applyCustomMap(mat, prop, rawFilename, {
  repeat = [1, 1], offset = null, srgb = true, clampEdge = false, clampS = null, clampT = null, wrapS = null, wrapT = null, rotation = 0, center = null, onApply = null
} = {}) {
  if (!mat || !prop) return mat;
  const filename = normalizeCustomFilename(rawFilename);
  if (!filename) return mat;
  if (mat[prop] === null || mat[prop] === undefined) {
    mat[prop] = placeholderCustomTex(prop, { repeat, offset, srgb, clampEdge, clampS, clampT, wrapS, wrapT, rotation, center });
  }
  const wrapEdgeAll = clampEdge && clampS === null && clampT === null;
  const rec = customTexRecord(filename, { srgb, clampEdge: wrapEdgeAll });
  const bind = () => {
    const t = getSharedVariantTexture(rec, filename, { repeat, offset, srgb, clampEdge, clampS, clampT, wrapS, wrapT, rotation, center });
    whenGPUUploaded(t, (readyTex) => {
      const key = mat && mat.uuid ? `${mat.uuid}|${prop}|${filename}|${srgb ? 1 : 0}` : null;
      runOrDeferMatMutation(key, () => {
        const g = typeof globalThis !== 'undefined' ? globalThis : null;
        const liveRenderer = g && g.__fida && g.__fida.engine && g.__fida.engine.renderer;
        if (liveRenderer && !gpuUploaded.has(readyTex)) {
          try { liveRenderer.initTexture(readyTex); gpuUploaded.add(readyTex); } catch (_) { /* ignore */ }
        }
        const prevTex = mat[prop];
        const hadCompatibleTex = !!(
          prevTex
          && prevTex.isTexture
          && prevTex.colorSpace === readyTex.colorSpace
          && prevTex.matrixAutoUpdate === readyTex.matrixAutoUpdate
          && prevTex.channel === readyTex.channel
        );
        mat[prop] = readyTex;
        if (onApply) onApply(mat, readyTex);
        if (!hadCompatibleTex && mat.isMaterial) {
          mat.needsUpdate = true;
        }
      });
    });
  };
  if (rec.loaded) bind();
  else if (!rec.failed) rec.clones.push(bind);
  return mat;
}

function normalizeCustomFilename(stemOrFile) {
  if (!stemOrFile) return '';
  let s = String(stemOrFile).trim();
  const slashIdx = s.lastIndexOf('/');
  if (slashIdx >= 0) s = s.slice(slashIdx + 1);
  const explicitPng = /\.png$/i.test(s);
  const explicitJpg = /\.jpg$/i.test(s);
  if (explicitJpg || explicitPng) s = s.slice(0, -4);
  const clean = s.replace(/_slimshi$/i, '');
  const stem = CUSTOM_STEM_REDIRECTS[clean] || clean;
  if (!stem) return '';
  const ext = explicitPng ? 'png' : explicitJpg ? 'jpg' : (OPTIONAL_CUSTOM_PNG_STEMS.has(stem) ? 'png' : 'jpg');
  return `${stem}_slimshi.${ext}`;
}

function drawCutoutFallback(ctx, sz, kind) {
  ctx.clearRect(0, 0, sz, sz);
  if (kind === 'lotus') {
    const r = sz * 0.44, cx = sz * 0.5, cy = sz * 0.5;
    ctx.fillStyle = 'rgba(54,114,76,1)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0.08, Math.PI * 2 - 0.08);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'willow') {
    ctx.strokeStyle = 'rgba(92,118,34,0.95)';
    ctx.lineWidth = Math.max(2, sz * 0.012);
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(sz * (0.5 + k * 0.06), sz * 0.04);
      ctx.quadraticCurveTo(sz * (0.5 + k * 0.14), sz * 0.48, sz * (0.5 + k * 0.11), sz * 0.88);
      ctx.stroke();
    }
  } else if (kind === 'bamboo') {
    ctx.fillStyle = 'rgba(68,118,36,0.95)';
    for (const [ox, oy, ang] of [[0.5, 0.45, -0.4], [0.5, 0.45, 0.4], [0.42, 0.62, -0.7], [0.58, 0.62, 0.7], [0.5, 0.28, 0.08]]) {
      ctx.save();
      ctx.translate(sz * ox, sz * oy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, sz * 0.045, sz * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'reed') {
    ctx.strokeStyle = 'rgba(116,104,54,0.95)';
    ctx.lineWidth = Math.max(2, sz * 0.014);
    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.moveTo(sz * (0.5 + k * 0.05), sz * 0.98);
      ctx.quadraticCurveTo(sz * (0.5 + k * 0.09), sz * 0.52, sz * (0.5 + k * 0.13), sz * 0.08);
      ctx.stroke();
    }
  } else if (kind === 'net') {
    const step = sz / 6;
    ctx.strokeStyle = 'rgba(156,128,84,0.86)';
    ctx.lineWidth = Math.max(2.5, sz * 0.022);
    for (let k = -sz; k <= sz * 2; k += step) {
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + sz, sz); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k, sz); ctx.lineTo(k - sz, sz); ctx.stroke();
    }
  } else if (kind === 'fin') {
    ctx.fillStyle = 'rgba(176,134,92,0.82)';
    ctx.fillRect(sz * 0.08, sz * 0.08, sz * 0.84, sz * 0.88);
  }
}

function createCutoutDecodeTask(entry, srcTex, {
  ctx,
  size,
  low,
  high,
  chromaWeight,
  bgRGB,
  feather,
  translucency
} = {}) {
  const state = {
    stage: 'init',
    y: 0,
    pass: 0,
    imData: null,
    data: null,
    alphaBuf: null,
    tmpA: null,
    solidMask: null,
    fgCount: 0,
    sumR: 0,
    sumG: 0,
    sumB: 0,
    bgR: 0,
    bgG: 0,
    bgB: 0,
    bgChroma: 0,
    hasSourceAlpha: false,
    invSpan: 1 / Math.max(1, high - low),
    rowStride: size * 4
  };
  const rowBudget = () => Math.max(2, Math.floor(size / 28));
  const finish = () => {
    ctx.putImageData(state.imData, 0, 0);
    entry.ready = true;
    entry.decodeQueued = false;
    applyTexturePerfBudget(entry.baseTex, entry.canvas, { isCutout: true });
    queueGPUUpload(entry.baseTex, { armNeedsUpdate: true });
    for (const fn of entry.listeners) fn(entry.baseTex);
    entry.listeners.length = 0;
  };
  return (deadline) => {
    const img = srcTex && srcTex.image;
    if (!img || !(img.width || img.naturalWidth)) {
      entry.decodeQueued = false;
      return true;
    }
    while (nowMs() < deadline - 0.2) {
      if (state.stage === 'init') {
        ctx.clearRect(0, 0, size, size);
        // Bitmap uploads are already flipped. Draw them upright into the cutout canvas.
        ctx.save();
        if (!srcTex.flipY) {
          ctx.translate(0, size);
          ctx.scale(1, -1);
        }
        ctx.drawImage(img, 0, 0, size, size);
        ctx.restore();
        state.imData = ctx.getImageData(0, 0, size, size);
        state.data = state.imData.data;
        state.alphaBuf = new Float32Array(size * size);
        const d = state.data;
        let minAlpha = 255;
        for (const [cx, cy] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
          const ca = d[(cy * size + cx) * 4 + 3];
          if (ca < minAlpha) minAlpha = ca;
        }
        const step = Math.max(1, Math.floor(size / 48));
        if (Array.isArray(bgRGB) && bgRGB.length >= 3) {
          state.bgR = bgRGB[0]; state.bgG = bgRGB[1]; state.bgB = bgRGB[2];
          for (let y = 0; y < size && minAlpha >= 240; y += step) {
            for (let x = 0; x < size; x += step) {
              const ca = d[(y * size + x) * 4 + 3];
              if (ca < minAlpha) minAlpha = ca;
            }
          }
        } else {
          const samples = [];
          for (let y = 0; y < size; y += step) {
            for (let x = 0; x < size; x += step) {
              const idx = (y * size + x) * 4;
              const ca = d[idx + 3];
              if (ca < minAlpha) minAlpha = ca;
              const r = d[idx], g = d[idx + 1], b = d[idx + 2];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              samples.push([lum, r, g, b]);
            }
          }
          samples.sort((a, b) => a[0] - b[0]);
          const pick = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.05))];
          if (pick && pick[0] <= 58) {
            state.bgR = pick[1];
            state.bgG = pick[2];
            state.bgB = pick[3];
          }
        }
        state.hasSourceAlpha = minAlpha < 240;
        state.bgChroma = Math.max(state.bgR, state.bgG, state.bgB) - Math.min(state.bgR, state.bgG, state.bgB);
        state.stage = 'alpha';
        state.y = 0;
      } else if (state.stage === 'alpha') {
        const d = state.data;
        const rowStop = Math.min(size, state.y + rowBudget());
        for (; state.y < rowStop; state.y++) {
          const yOff = state.y * state.rowStride;
          for (let x = 0; x < size; x++) {
            const p = state.y * size + x;
            const i = yOff + x * 4;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            let a;
            if (state.hasSourceAlpha) {
              a = d[i + 3] / 255;
              if (translucency > 0 && a > 0.05) {
                const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                const rayDensity = Math.max(0, Math.min(1, (lum - 75) / 85));
                a *= (1 - translucency * (1 - rayDensity) * 0.65);
              }
              state.alphaBuf[p] = a;
            } else {
              const dr = Math.max(0, r - state.bgR);
              const dg = Math.max(0, g - state.bgG);
              const db = Math.max(0, b - state.bgB);
              const lumDiff = 0.299 * dr + 0.587 * dg + 0.114 * db;
              const maxDiff = Math.max(dr, dg, db);
              const chrDiff = Math.max(0, (Math.max(r, g, b) - Math.min(r, g, b)) - state.bgChroma);
              const sig = Math.max(lumDiff, maxDiff * 0.85) + chrDiff * chromaWeight;
              const t = Math.max(0, Math.min(1, (sig - low) * state.invSpan));
              a = t * t * (3 - 2 * t);
              if (translucency > 0 && a > 0.05) {
                const rayDensity = Math.max(0, Math.min(1, (lumDiff - 75) / 85));
                a *= (1 - translucency * (1 - rayDensity));
              }
              state.alphaBuf[p] = a;
              if (a > 0.02 && a < 0.98) {
                const denom = Math.max(a, 0.38);
                d[i] = Math.min(255, Math.max(0, Math.round((r - (1 - a) * state.bgR) / denom)));
                d[i + 1] = Math.min(255, Math.max(0, Math.round((g - (1 - a) * state.bgG) / denom)));
                d[i + 2] = Math.min(255, Math.max(0, Math.round((b - (1 - a) * state.bgB) / denom)));
              }
            }
            if (a > 0.55) {
              state.sumR += d[i];
              state.sumG += d[i + 1];
              state.sumB += d[i + 2];
              state.fgCount++;
            }
          }
        }
        if (state.y >= size) {
          if (feather > 0) {
            state.tmpA = new Float32Array(state.alphaBuf);
            state.stage = 'feather';
            state.y = 1;
          } else {
            state.solidMask = new Uint8Array(size * size);
            state.stage = 'alpha-finalize';
            state.y = 0;
          }
        }
      } else if (state.stage === 'feather') {
        const rowStop = Math.min(size - 1, state.y + rowBudget());
        for (; state.y < rowStop; state.y++) {
          for (let x = 1; x < size - 1; x++) {
            const p = state.y * size + x;
            state.alphaBuf[p] = (
              state.tmpA[p] * 4 +
              state.tmpA[p - 1] + state.tmpA[p + 1] +
              state.tmpA[p - size] + state.tmpA[p + size]
            ) / 8;
          }
        }
        if (state.y >= size - 1) {
          state.tmpA = null;
          state.solidMask = new Uint8Array(size * size);
          state.stage = 'alpha-finalize';
          state.y = 0;
        }
      } else if (state.stage === 'alpha-finalize') {
        const d = state.data;
        const meanR = state.fgCount ? Math.round(state.sumR / state.fgCount) : 76;
        const meanG = state.fgCount ? Math.round(state.sumG / state.fgCount) : 108;
        const meanB = state.fgCount ? Math.round(state.sumB / state.fgCount) : 52;
        const rowStop = Math.min(size, state.y + rowBudget());
        for (; state.y < rowStop; state.y++) {
          const yOff = state.y * state.rowStride;
          for (let x = 0; x < size; x++) {
            const p = state.y * size + x;
            const i = yOff + x * 4;
            const a = state.alphaBuf[p];
            d[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
            if (a >= 0.32) {
              state.solidMask[p] = 1;
            } else if (a <= 0.03) {
              d[i] = meanR;
              d[i + 1] = meanG;
              d[i + 2] = meanB;
            }
          }
        }
        if (state.y >= size) {
          state.stage = 'dilate';
          state.pass = 0;
          state.y = 1;
        }
      } else if (state.stage === 'dilate') {
        const d = state.data;
        const rowStop = Math.min(size - 1, state.y + Math.max(1, Math.floor(rowBudget() * 0.75)));
        for (; state.y < rowStop; state.y++) {
          for (let x = 1; x < size - 1; x++) {
            const p = state.y * size + x;
            if (state.solidMask[p]) continue;
            let nr = 0, ng = 0, nb = 0, nc = 0;
            const nbs = [p - 1, p + 1, p - size, p + size];
            for (let k = 0; k < 4; k++) {
              const q = nbs[k];
              if (!state.solidMask[q]) continue;
              const qi = q * 4;
              nr += d[qi];
              ng += d[qi + 1];
              nb += d[qi + 2];
              nc++;
            }
            if (nc > 0) {
              const i = p * 4;
              d[i] = Math.round(nr / nc);
              d[i + 1] = Math.round(ng / nc);
              d[i + 2] = Math.round(nb / nc);
              state.solidMask[p] = 2;
            }
          }
        }
        if (state.y >= size - 1) {
          for (let p = 0; p < state.solidMask.length; p++) {
            if (state.solidMask[p] === 2) state.solidMask[p] = 1;
          }
          state.pass++;
          if (state.pass >= 2) {
            finish();
            return true;
          }
          state.y = 1;
        }
      } else {
        finish();
        return true;
      }
    }
    return false;
  };
}

/* Convert a black-backed (or dark-recessed) RGB .jpg into an anti-aliased RGBA CanvasTexture
   with full Color Decontamination (unpremultiplies dark edge fringes + dilates foreground RGB
   into transparent texels so WebGL mipmaps never produce dark outlines under alphaTest: 0.32~0.35). */
const CUTOUT_CACHE = new Map();
export function customCutoutAlphaTex(stem, {
  size = 512,
  low = 8,
  high = 36,
  chromaWeight = 0.55,
  bgRGB = null,
  feather = 0,
  translucency = 0,
  clampEdge = true,
  repeat = [1, 1],
  srgb = true,
  fallbackKind = null,
  onReady = null
} = {}) {
  const filename = normalizeCustomFilename(stem);
  const workSize = resolveCutoutSize(size);
  const bgKey = bgRGB ? bgRGB.join(',') : 'auto';
  const baseKey = `${filename}|${workSize}|${low}|${high}|${chromaWeight}|${bgKey}|${feather}|${translucency}`;

  let entry = CUTOUT_CACHE.get(baseKey);
  if (!entry) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = workSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const autoKind = fallbackKind || (
      filename.includes('lotus') ? 'lotus' :
      filename.includes('willow') ? 'willow' :
      filename.includes('bamboo') ? 'bamboo' :
      filename.includes('reed') ? 'reed' :
      filename.includes('net_') ? 'net' :
      filename.includes('fin_') ? 'fin' : null
    );
    if (autoKind) drawCutoutFallback(ctx, workSize, autoKind);

    const baseTex = new THREE.CanvasTexture(canvas);
    baseTex.wrapS = baseTex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    baseTex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    baseTex.minFilter = THREE.LinearMipmapLinearFilter;
    baseTex.magFilter = THREE.LinearFilter;
    baseTex.generateMipmaps = true;
    baseTex.anisotropy = customTexPerfHints.baseAnisotropy;
    baseTex.userData.shared = true;
    applyTexturePerfBudget(baseTex, canvas, { isCutout: true });

    entry = { canvas, baseTex, ready: false, listeners: [], decodeQueued: false };
    CUTOUT_CACHE.set(baseKey, entry);

    const rec = customTexRecord(filename, { srgb: true, clampEdge });
    const decodeIntoRGBA = (srcTex) => {
      if (entry.ready || entry.decodeQueued || !srcTex) return;
      entry.decodeQueued = true;
      enqueueCutoutWork(`cutout:${baseKey}`, createCutoutDecodeTask(entry, srcTex, {
        ctx,
        size: workSize,
        low,
        high,
        chromaWeight,
        bgRGB,
        feather,
        translucency
      }));
    };

    if (rec.loaded) decodeIntoRGBA(rec.tex);
    else if (!rec.failed) rec.clones.push(decodeIntoRGBA);
  }

  const needClone = repeat[0] !== 1 || repeat[1] !== 1 ||
    (entry.baseTex.wrapS === THREE.ClampToEdgeWrapping) !== clampEdge ||
    (entry.baseTex.colorSpace === THREE.SRGBColorSpace) !== srgb;

  if (!needClone) {
    if (onReady) {
      if (entry.ready) onReady(entry.baseTex);
      else entry.listeners.push(onReady);
    }
    return entry.baseTex;
  }

  const outTex = entry.baseTex.clone();
  outTex.wrapS = outTex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  outTex.repeat.set(repeat[0], repeat[1]);
  outTex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  outTex.minFilter = THREE.LinearMipmapLinearFilter;
  outTex.magFilter = THREE.LinearFilter;
  outTex.generateMipmaps = true;
  outTex.anisotropy = customTexPerfHints.baseAnisotropy;
  outTex.userData.shared = true;
  outTex.needsUpdate = true;
  const syncClone = () => {
    applyTexturePerfBudget(outTex, entry.canvas, { isCutout: true });
    queueGPUUpload(outTex, { armNeedsUpdate: true });
    if (onReady) whenGPUUploaded(outTex, () => onReady(outTex));
  };
  if (entry.ready) syncClone();
  else entry.listeners.push(syncClone);
  return outTex;
}

export function customCutoutTex(stem, opts = {}) {
  return customCutoutAlphaTex(stem, opts);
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
  surge: 'sky_surge_foggy_dawn_slimshi.jpg',
  stream: 'backdrop_autumn_stream_valley_slimshi.jpg',
  neighbor: 'backdrop_moonlit_bamboo_hills_slimshi.jpg',
  ice: 'backdrop_alpine_snow_slimshi.jpg',
  coast: 'backdrop_coastal_cliffs_slimshi.jpg',
  harbor: 'backdrop_offshore_storm_horizon_slimshi.jpg'
};

export function backdropFileFor(spotId, timeName = 'morning', weatherName = 'clear') {
  if ((weatherName === 'storm' || weatherName === 'rain') && spotId === 'coast') return 'sky_coast_storm_surf_slimshi.jpg';
  if (weatherName === 'storm' && spotId === 'harbor') return 'backdrop_storm_thunderhead_sea_slimshi.jpg';
  if ((weatherName === 'fog' || weatherName === 'mist') && spotId === 'surge') return 'sky_surge_foggy_dawn_slimshi.jpg';
  if ((weatherName === 'fog' || weatherName === 'mist') && spotId === 'stream') return 'sky_stream_morning_mist_slimshi.jpg';
  if ((weatherName === 'rain' || weatherName === 'storm') && !['ice', 'harbor', 'coast'].includes(spotId)) return 'backdrop_rainy_mist_lake_slimshi.jpg';
  if (timeName === 'night' && spotId === 'ice') return 'backdrop_starry_aurora_ice_slimshi.jpg';
  if (timeName === 'night' && spotId === 'villa') return 'sky_villa_night_lanterns_slimshi.jpg';
  if (timeName === 'night' && !['ice', 'harbor', 'coast'].includes(spotId)) return 'backdrop_moonlit_bamboo_hills_slimshi.jpg';
  if ((timeName === 'dawn' || timeName === 'morning') && spotId === 'harbor') return 'backdrop_golden_dawn_sea_slimshi.jpg';
  if ((timeName === 'dawn' || timeName === 'morning') && spotId === 'stream') return 'sky_stream_morning_mist_slimshi.jpg';
  if ((timeName === 'dawn' || timeName === 'morning') && spotId === 'surge') return 'sky_surge_foggy_dawn_slimshi.jpg';
  if ((timeName === 'dusk' || timeName === 'evening') && spotId === 'ditch') return 'sky_ditch_dusk_slimshi.jpg';
  if ((timeName === 'dusk' || timeName === 'evening') && ['reservoir', 'surge', 'villa'].includes(spotId)) return 'backdrop_sunset_lake_islands_slimshi.jpg';
  return BACKDROP_MAP[spotId] || 'backdrop_mist_mountains_slimshi.jpg';
}

export function backdropTexForSpot(spotId, timeName = 'morning', weatherName = 'clear') {
  const f = backdropFileFor(spotId, timeName, weatherName);
  return f ? customTexRecord(f, { srgb: true, clampEdge: false }) : null;
}

export const DISH_CARD_MAP = {
  qingzheng: 'dish_card_steamed_whole_fish_premium_slimshi.jpg',
  yutang: 'dish_card_milky_soup_slimshi.jpg',
  hongshao: 'dish_card_red_braised_fish_premium_slimshi.jpg',
  cishen: 'dish_card_sashimi_boat_slimshi.jpg',
  shanbei: 'dish_card_garlic_scallops_slimshi.jpg',
  suanrong: 'dish_card_garlic_scallops_slimshi.jpg',
  suanrongshanbei: 'dish_card_garlic_scallops_slimshi.jpg',
  suancai: 'dish_card_pickled_mustard_fish_premium_slimshi.jpg',
  shuizhu: 'dish_card_pickled_mustard_fish_premium_slimshi.jpg',
  kaoyu: 'dish_card_kaoyu_slimshi.jpg',
  grilled: 'dish_card_grilled_charcoal_fish_slimshi.jpg',
  youmen: 'dish_card_braised_prawns_slimshi.jpg',
  youmenxia: 'dish_card_braised_prawns_slimshi.jpg',
  songshu: 'dish_card_squirrel_cut_fish_premium_slimshi.jpg',
  tangcu: 'dish_card_squirrel_cut_fish_premium_slimshi.jpg',
  tieban: 'dish_card_takoyaki_squid_slimshi.jpg',
  tiebanyouyu: 'dish_card_takoyaki_squid_slimshi.jpg',
  duojiao: 'dish_card_duojiao_slimshi.jpg',
  duojiaoyutou: 'dish_card_duojiao_slimshi.jpg',
  zha: 'dish_card_zha_slimshi.jpg',
  ganzha: 'dish_card_zha_slimshi.jpg',
  xiangjian: 'dish_card_pan_seared_fish_premium_slimshi.jpg',
  baizhuo: 'dish_card_baizhuo_slimshi.jpg',
  baizhuoxia: 'dish_card_baizhuo_slimshi.jpg',
  jiaoyanxia: 'dish_card_jiaoyanxia_slimshi.jpg',
  jiaoyan: 'dish_card_jiaoyanxia_slimshi.jpg',
  xiangjianxia: 'dish_card_xiangjianxia_slimshi.jpg',
  qingzhengxie: 'dish_card_qingzhengxie_slimshi.jpg',
  zhengxie: 'dish_card_qingzhengxie_slimshi.jpg',
  baochao: 'dish_card_baochao_slimshi.jpg',
  baochaoyouyu: 'dish_card_baochao_slimshi.jpg',
  xiangjiandaizi: 'dish_card_xiangjiandaizi_slimshi.jpg',
  daizi: 'dish_card_xiangjiandaizi_slimshi.jpg'
};

/* Stems of all 560 custom *_slimshi.jpg textures verified on disk (zero unbacked 404 requests). */
export const OPTIONAL_CUSTOM_STEMS = new Set([
  'academy_fly_loop_cast', 'academy_ice_hole_underwater', 'academy_lure_water_columns', 'academy_pump_and_wind',
  'academy_sea_sonar_layers', 'academy_tai_float_tuning', 'ach_allwater', 'ach_aquarium',
  'ach_boom', 'ach_champ', 'ach_first', 'ach_flag',
  'ach_fly', 'ach_giant', 'ach_heipiao', 'ach_ice',
  'ach_junk', 'ach_lurker', 'ach_master', 'ach_photo',
  'ach_reviewer', 'ach_rich', 'ach_shiba', 'ach_slacker',
  'ach_storm', 'ach_surf', 'angler_glove_palm_suede', 'aquarium_rock_root_bg',
  'arch_cabin_marine_teak_slats', 'arch_jiangnan_grey_clay_roof_tiles', 'arch_stone_lantern_carved_granite', 'arch_weathered_boardwalk_planks',
  'arch_whitewashed_stucco_damp_base',
  'backdrop_alpine_snow', 'backdrop_autumn_stream_valley', 'backdrop_coastal_cliffs', 'backdrop_golden_dawn_sea',
  'bed_stream_wet_cobblestones',
  'backdrop_jiangnan_watertown', 'backdrop_mist_mountains', 'backdrop_moonlit_bamboo_hills', 'backdrop_offshore_storm_horizon',
  'backdrop_rainy_mist_lake', 'backdrop_starry_aurora_ice', 'backdrop_storm_thunderhead_sea', 'backdrop_sunset_lake_islands',
  'bait_dough_grain', 'bait_earthworm_cuticle', 'bait_sweetcorn_gloss', 'bamboo_mat',
  'blade_damascus_forged_steel', 'boat_fiberglass_diamond_nonskid', 'boat_marine_vinyl_leather', 'boat_teak_caulked_deck',
  'braid_pe8_normal', 'braided_rope_hemp_nylon', 'brass_vintage_engraved', 'broth_braised_amber_gloss',
  'buff_emblem_calm_float', 'buff_emblem_power_pump', 'buff_emblem_sea_luck', 'buff_emblem_wealth_bounty',
  'carbon_3k_twill', 'camp_chair_ripstop_canvas_olive', 'cast_iron_wok_patina', 'ceramic_soup_bowl_glaze', 'chum_pellet_groundbait',
  'concrete_canal_moss_waterline', 'cook_blue_white_floral_border', 'cook_clay_casserole_glaze', 'cook_red_lacquer_tray',
  'cork_grip', 'courtyard_bluestone_slab', 'crab_carapace_calcified_bumps', 'crab_carapace_mottled', 'critter_heron_slate_feather_vane',
  'critter_shiba_sesame_red_fur', 'dex_bass',
  'foliage_lotus_blossom_petals_cutout', 'foliage_maple_autumn_branch_cutout', 'foliage_pine_bough_snow_dusted_cutout',
  'foliage_shore_wildflower_sedge_cutout',
  'glove_hex_knit_normal_map', 'hand_fingernail_keratin_lunula', 'ice_auger_slush_snow_ring_cutout',
  'lure_feathered_tail_hackle_cutout', 'lure_popper_cup_crimson_gill', 'lure_scale_gill_plate_emboss',
  'lure_silicone_skirt_chartreuse_cutout', 'marine_braided_gold_mooring_line', 'marine_naval_bronze_machined_patina',
  'prop_thermos_brushed_steel_condensation', 'prop_wooden_dock_wet_moss_edge',
  'reel_cnc_brushed_metal_aniso', 'reel_diamond_knurl_normal_map',
  'rock_granite_lichen_moss_boulder', 'rod_blank_xwrap_toray_carbon', 'rod_butt_anodized_winding_check',
  'rod_cork_pits_normal_map', 'rod_reelseat_fuji_woven_hood', 'rod_xwrap_carbon_normal_map',
  'terrain_wet_mud_pebble_shoreline', 'vfx_splash_droplet_crown_cutout',
  'dex_bighead', 'dex_blackcarp', 'dex_bluefin', 'dex_bream',
  'dex_browntrout', 'dex_burbot', 'dex_carp', 'dex_catfish',
  'dex_char', 'dex_crab', 'dex_crucian', 'dex_culter',
  'dex_giant', 'dex_goldenkoi', 'dex_grasscarp', 'dex_grouper',
  'dex_hairtail', 'dex_header_freshwater_scroll', 'dex_header_saltwater_scroll', 'dex_horsemackerel',
  'dex_koi', 'dex_loach', 'dex_mackerel', 'dex_mandarin',
  'dex_marlin', 'dex_perch', 'dex_pike', 'dex_prawn',
  'dex_rainbow', 'dex_salmon', 'dex_sardine', 'dex_scallop',
  'dex_seabass', 'dex_seabream', 'dex_sharpbelly', 'dex_skipjack',
  'dex_snakehead', 'dex_squid', 'dex_tilapia', 'dex_topmouth',
  'dex_walleye', 'dex_yellowtail', 'dish_card_baizhuo', 'dish_card_baochao',
  'dish_card_braised_fish', 'dish_card_braised_prawns', 'dish_card_duojiao', 'dish_card_garlic_scallops',
  'dish_card_grilled_charcoal_fish', 'dish_card_jiaoyanxia', 'dish_card_kaoyu', 'dish_card_milky_soup',
  'dish_card_qingzhengxie', 'dish_card_sashimi_boat', 'dish_card_spicy_boiled_fish', 'dish_card_steamed_fish',
  'dish_card_sweet_sour_squirrel', 'dish_card_takoyaki_squid', 'dish_card_xiangjian', 'dish_card_xiangjiandaizi',
  'dish_card_xiangjianxia', 'dish_card_zha', 'eva_camo_foam_grip', 'fish_belly_pearlescent_ventral',
  'fish_eye_gold_iris_crystalline', 'fish_fin_membrane_rays', 'fish_mouth_palate_cartilage',
  'fish_operculum_gill_plate', 'fish_scales_normal_diamond', 'float_peacock_quill_body', 'float_tail_fluorescent_segments',
  'fish_mouth_cyprinid_protrusible_lips_uv', 'fish_mouth_predator_toothed_jaw_gill_uv',
  'fish_head_operculum_nacreous_cheek_uv', 'fish_mouth_lips_palate_normal_map',
  'fish_eye_iris_koi_carp_rubygold', 'fish_eye_iris_pelagic_silver_sapphire',
  'fish_eye_iris_predator_emerald_amber', 'fish_head_operculum_sensory_pores_normal_map',
  'floating_duckweed_carpet',
  'fly_peacock_herl_dubbing', 'fly_reel_perforated_face', 'foliage_bamboo_leaves_cutout', 'foliage_lotus_pad_veined',
  'foliage_reed_plume_cutout', 'foliage_underwater_vallisneria_cutout', 'foliage_willow_branch_cutout',
  'food_crispy_fried_golden_crust', 'food_fish_fillet_translucent_myomere', 'food_steamed_fish_scallion_ginger',
  'boat_console_radar_gauge_panel', 'gear_card_bait_live_bucket', 'gear_card_float_herabuna_set', 'gear_card_fly_dry_nymph',
  'gear_card_ice_jig_mormyshka',
  'gear_card_line_fluorocarbon_leader', 'gear_card_line_nylon_monofilament', 'gear_card_line_pe_8braid_spool',
  'gear_card_lure_minnow_jerkbait', 'gear_card_lure_popper_topwater', 'gear_card_lure_spinner_spoon',
  'gear_card_lure_vib_softbait', 'gear_card_reel_baitcast_antares', 'gear_card_reel_fly_large_arbor',
  'gear_card_reel_sea_saltiga_drum', 'gear_card_reel_spinning_stella', 'gear_card_rod_fly_ice',
  'gear_card_rod_lure_custom', 'gear_card_rod_sea_heavy', 'gear_card_rod_tai_master', 'gear_card_sea_circle_rig',
  'gear_card_sea_knife_jig', 'gear_card_tool_gaff_316', 'gear_card_tool_silicone_net', 'glove_back_breathable_hex_knit',
  'hand_skin_subsurface', 'harpoon_bronze_patina',
  'harpoon_shaft_grip_cord_wrap', 'ice_auger_painted_steel', 'ice_cracked_sapphire', 'jade_carved_medallion_tex',
  'kitchen_room_jiahua', 'kitchen_room_niuti', 'kitchen_room_siji', 'kitchen_room_taomilao',
  'kitchen_wood_counter', 'hook_black_nickel_forged_wire', 'ice_blue_glacier_deep_cracks',
  'line_pe_8braid_multicolor_macro', 'lure_ayu_sweetfish', 'lure_firetiger_chartreuse', 'lure_holo_scale',
  'lure_jig_zebra_luminous_foil', 'lure_laser_sardine_flank', 'lure_minnow_laser_hologram_foil', 'lure_pink_glow_jig',
  'lure_softplastic_ribbed_grub', 'lure_spinnerbait_hammered_blade', 'map_3d_height_bump',
  'map_3d_relief_albedo', 'metal_cnc_anodized', 'net_rubber_mesh_closeup', 'outdoor_sleeve_fabric',
  'pier_pilings_barnacle_timber', 'plate_qinghua', 'pond_banquet_lantern_fabric',
  'prop_aerated_bucket_frosted_eva', 'prop_bamboo_woven_creel', 'prop_tacklebox_molded_abs_carbon',
  'raid_night_courtyard_mood',
  'rank_badge_bronze', 'rank_badge_diamond', 'rank_badge_gold', 'rank_badge_master_jade',
  'rank_badge_silver', 'reel_baitcaster_carbon_handle', 'reel_baitcaster_dc_brake_dial',
  'reel_baitcaster_gunmetal_pearl_coat', 'reel_machined_knurl_tension_cap', 'reel_paddle_knob_eva_softtouch',
  'reel_spool_anodized_cnc_gold',
  'riverbed_pebbles_sand', 'rock_coastal_wet_basalt_barnacles', 'rod_cork_grip_aaaa_pitted',
  'rod_eva_camo_highdensity', 'rod_fuji_sic_guide_ceramic', 'rod_guide_epoxy_silk_wrap',
  'rod_pole_bamboo_lacquer_urushi', 'rod_xwrap_carbon_butt', 'scale_freshwater_macro', 'scale_pelagic_silver',
  'seabed_coral_reef_rock',
  'shore_mud_reeds_footprints', 'sinker_lead_oxidized_dimpled', 'skin_bass_pike_olive',
  'skin_bighead_marble_mottled', 'skin_blackcarp_obsidian', 'skin_bluefin_pelagic_indigo',
  'skin_bream_silver_slate', 'skin_burbot_leopard_amber', 'skin_carp_yellowriver_bronze',
  'skin_catfish_eel_mucus', 'skin_char_arctic_crimson', 'skin_crucian_wild_gold',
  'skin_culter_mirror_chrome', 'skin_giant_ancient_obsidian', 'skin_grasscarp_brass',
  'skin_grouper_coral_bars', 'skin_hairtail_mirror_chrome', 'skin_horsemackerel_scute_lateral',
  'skin_koi_kohaku_calico',
  'skin_mahi_dorado_gold', 'skin_mandarin_leopard', 'skin_marlin_cobalt_bars', 'skin_perch_tiger_bars',
  'skin_mackerel_emerald_tiger', 'skin_pike_spotted_green', 'skin_prawn_translucent_amber',
  'skin_salmon_silver_atlantic', 'skin_scallop_ribbed_coral', 'skin_seabass_sevenstar_spotted',
  'skin_sharpbelly_silver_flash', 'skin_skipjack_belly_stripes', 'skin_snakehead_python',
  'skin_snapper_red_gold', 'skin_squid_chromatophore', 'skin_squid_chromatophore_mantle',
  'skin_lobster_crimson_mottled_shell', 'skin_tilapia_banded', 'skin_topmouth_nuptial_rainbow',
  'skin_trout_speckled', 'skin_walleye_gold_olive', 'sky_coast_storm_surf',
  'sky_ditch_dusk', 'sky_stream_morning_mist', 'sky_surge_foggy_dawn', 'sky_villa_night_lanterns',
  'slate_platter', 'spinning_spool_gold_knurl', 'spot_coast', 'spot_ditch',
  'spot_harbor', 'spot_ice', 'spot_neighbor', 'spot_reservoir',
  'spot_stream', 'spot_surge', 'spot_villa', 'submerged_kelp_frond',
  'tacklebox_velvet_foam_slit', 'title_hero', 'title_ink_scroll_parchment', 'tool_gaff_brushed_316_steel',
  'tourney_banner_champion', 'vfx_caustics_chromatic_shimmer', 'vfx_wake_seafoam_lace_cutout',
  'water_caustics_tile', 'water_normal_micro_wave', 'weathered_dock_wood', 'wet_moss_rock', 'wood_burl_reelseat',
  'aqua_driftwood_sunken_bogwood', 'aqua_seiryu_dragon_stone_veins',
  'arch_clay_roof_tiles_normal_map', 'arch_courtyard_curving_stone_path', 'arch_courtyard_stone_normal_map', 'arch_weathered_planks_normal_map',
  'boat_hull_gelcoat_salt_waterline', 'boat_outboard_cowling_metallic', 'boat_upholstery_diamond_stitched_vinyl',
  'cook_bamboo_steamer_weave_rim', 'cook_charcoal_ember_glow_bed', 'cook_endgrain_butcher_block_wet', 'cook_seasoned_carbon_wok_hammered',
  'coral_staghorn_biolum_polyps',
  'fish_fin_rays_normal_map', 'fish_scales_fine_trout_normal_map', 'fish_scales_large_carp_normal_map',
  'foliage_drowned_cedar_snag_branch_cutout', 'foliage_hornwort_feathery_weed_cutout', 'foliage_kelp_seaweed_frond_cutout', 'foliage_lily_stem_underwater_cutout',
  'harbor_rusted_mooring_bollard_iron', 'line_pe8_braided_weave_normal_map',
  'lure_diamond_scale_gill_normal_map', 'lure_hammered_spoon_dimple_normal_map',
  'prop_bait_bowl_frosted_graduated', 'prop_fishing_umbrella_uv_fabric', 'prop_keepnet_rubber_hex_ring_cutout', 'prop_pole_turret_anodized_blue_gold',
  'reel_honeycomb_spool_normal_map', 'rock_coastal_barnacle_normal_map',
  'rod_finish_crimson_gold_urushi', 'rod_finish_emerald_bamboo_chameleon', 'rod_finish_sapphire_cobalt_weave', 'rod_walnut_burl_reelseat_spacer',
  'shellfish_ribbed_carapace_normal_map',
  'vfx_chum_cloud_underwater_particles_cutout', 'vfx_ice_crack_frost_crystals_cutout', 'vfx_kitchen_rising_steam_wisp_cutout', 'vfx_stream_whitewater_foam_cascade_cutout',
  'gyotaku_xuan_paper_fiber_base', 'indoor_giant_tank_backwall_mural', 'private_pond_moon_gate_scene', 'dex_header_naturalist_scroll',
  'dish_card_steamed_whole_fish_premium', 'dish_card_red_braised_fish_premium', 'dish_card_pickled_mustard_fish_premium',
  'dish_card_squirrel_cut_fish_premium', 'dish_card_pan_seared_fish_premium',
  'gear_rod_tai_master_bamboo_gold_36m', 'gear_rod_tai_master_inkjade_45m', 'gear_rod_tai_master_crane_silver_54m',
  'gear_rod_tai_master_autumn_red_63m', 'gear_rod_tai_master_midnight_blue_72m', 'gear_rod_lure_bassgraphite_mh',
  'gear_rod_lure_troutfinesse_ul', 'gear_rod_lure_lightgame_l', 'gear_rod_lure_versatile_ml', 'gear_rod_lure_allround_m',
  'gear_rod_lure_monster_h',
  'gear_rod_sea_slowpitch_ml', 'gear_rod_sea_popping_gt_mh', 'gear_rod_sea_tuna_standup_h',
  'gear_rod_fly_emerald_spey', 'gear_rod_ice_custom_carbon',
  'gear_reel_spinning_champagne_2500', 'gear_reel_baitcast_lowprofile_dc', 'gear_reel_sea_cnc_gold_drum',
  'gear_reel_fly_cnc_largearbor', 'gear_reel_inline_ice_freefall',
  'gear_line_ultralight_nylon_clear', 'gear_line_nylon_10_emerald_spool', 'gear_line_fluorocarbon_pro_pinkgold',
  'gear_line_pe4_multicolor_8braid', 'gear_line_pe8_offshore_gold_spool', 'gear_line_pe12_hollowcore_monster',
  'gear_hook_gold_sode_finesse', 'gear_hook_iseama_blacknickel_heavy', 'gear_hook_sabiki_aurora_skin_rig',
  'gear_hook_sea_circle_lume_rig', 'gear_hook_ice_spring_tungsten_jig',
  'gear_float_peacock_urushi_trio', 'gear_float_night_luminous_crystal',
  'gear_lure_minnow_holo_ayu', 'gear_lure_vib_lipless_goldcraw', 'gear_lure_spinnerbait_hammered_gold',
  'gear_lure_sea_popper_pencil_duo', 'gear_lure_raigyo_frog_blackgold', 'gear_lure_texas_softbait_greenpumpkin',
  'gear_fly_artisan_trio_box', 'gear_sea_luminous_zebra_jig_set',
  'gear_bait_nightcrawler_macro', 'gear_bait_bloodworm_cluster_macro', 'gear_bait_corn_dough_pair_macro',
  'gear_bait_sweetcorn_golden_macro', 'gear_bait_scented_dough_ball_macro',
  'gear_bait_live_crystal_shrimp', 'gear_bait_live_silver_sardine_mackerel', 'gear_bait_live_freshwater_loach_minnow',
  'gear_bait_market_seafood_ice_trio', 'gear_chum_artisan_grain_pellets',
  'gear_trident_tigold_carbon', 'gear_landing_silicone_cradle_net', 'gear_landing_316_marine_hook_pole',
  'hook_forged_gold_platinum_wire_uv', 'hook_forged_flatbend_microbarb_normal_map',
  'tackle_snell_knot_crimson_gold_whip_uv',
  'tackle_snell_knot_whip_normal_map',
  'tackle_barrel_swivel_brass_stainless_uv', 'tackle_sinker_rolled_copper_leadsheet_uv',
  'tackle_spacebean_translucent_silicone_uv', 'tackle_terminal_rig_swivel_leadsheet_normal_map',
  'line_pe12_braided_helical_weave_albedo', 'line_pe12_braided_helical_normal_map',
  'line_fluorocarbon_wet_waterbead_roughness', 'line_fluorocarbon_waterbead_meniscus_normal_map',
  'rod_guide_whipping_epoxy_sic_atlas', 'rod_guide_whipping_epoxy_normal_map',
  'rod_pole_joint_antilock_tamakuchi_uv', 'reel_titanium_bail_roller_rotor_uv',
  'reel_spool_lip_stepped_grooves_normal_map', 'reel_drag_dial_knurl_ticks_uv',
  'reel_drag_dial_knurl_ticks_normal_map', 'reel_carbon_drag_washer_rivet_atlas',
  // Pack K1 ~ K4: 3D Culinary PBR UV & Tangent Normal Maps
  'cook_skin_steamed_jade_soy_uv', 'cook_skin_braised_mahogany_glaze_uv',
  'cook_skin_panseared_golden_crisp_uv', 'cook_skin_grilled_spice_blister_normal_map',
  'cook_flesh_sashimi_translucent_myomere_uv', 'cook_flesh_salmon_trout_marbled_uv',
  'cook_fillet_squirrel_golden_sweet_sour_uv', 'cook_crosssection_cooked_white_flake_uv',
  'cook_paste_duojiao_redgreen_garlic_uv', 'cook_paste_duojiao_chopped_normal_map',
  'cook_sauce_kaoyu_mala_chili_oil_uv', 'cook_tofu_silken_golden_sear_uv',
  'cook_liquid_milky_carp_soup_oilbeads_uv', 'cook_liquid_amber_steamed_soy_scallion_oil_uv',
  'cook_ice_crushed_shaved_crystal_bed_uv', 'cook_ice_crushed_crystal_normal_map',
  // Pack K5: 3D Landing Net Silicone Honeycomb Normal & Trident Ti-Gold / Sapphire Knurl Maps
  'net_mesh_silicone_honeycomb_normal_map',
  'trident_tigold_fluted_prong_metal_uv', 'trident_collar_sapphire_diamond_knurl_normal_map',
  // Pack K6: Water-Edge Foreground Wet Cedar, Mossy Bluestone Curb & Stream Cobble Maps
  'shore_wet_weathered_cedar_plank_albedo', 'shore_wet_weathered_cedar_plank_normal_map',
  'shore_wet_mossy_bluestone_curb_albedo', 'shore_wet_stream_cobble_moss_normal_map',
  // Bedtime Pack 1 ~ 3: Underwater Curios, Legendary Encounters, Social Feast/Co-op/Chronicle & Curios Header
  'curio_junk_checkered_rag', 'curio_junk_striped_sock',
  'curio_junk_translucent_bag', 'curio_junk_summer_slipper',
  'curio_junk_dented_soda_can', 'curio_junk_clean_fish_bones',
  'curio_special_ocean_shiba_buoy', 'curio_special_abyssal_lurker_shadow',
  'social_courtyard_feast_table_banner', 'social_coop_friends_angling_banner',
  'social_pond_raid_chronicle_banner', 'dex_curios_medal_cabinet_header',
  // Pack Pet1~3: portraits + fur UVs + shared fur normal
  'pet_card_shiba_lifebuoy', 'pet_card_calico_cat_omamori', 'pet_card_corgi_honey_scarf',
  'pet_card_orange_tabby_strawhat', 'pet_card_samoyed_snow_scarf', 'pet_card_siamese_ragdoll_sapphire',
  'pet_fur_calico_tricolor_seamless_uv', 'pet_fur_ginger_mackerel_tabby_uv',
  'pet_fur_corgi_sable_fawn_uv', 'pet_fur_samoyed_cloud_white_uv',
  'pet_fur_siamese_cream_seal_uv', 'pet_fur_plush_shortcoat_normal_map',
  // Mount 48 staging drop: armory singles, culinary finish maps, reel/rod/lure/spool UVs
  'cook_fin_caudal_crispy_amber_uv', 'cook_fin_caudal_crispy_normal_map',
  'cook_glaze_braised_caramelized_uv', 'cook_glaze_hot_oil_meniscus_normal_map',
  'gear_bait_cut_crab_chunk', 'gear_bait_live_chub_mackerel_saba', 'gear_bait_live_horse_mackerel_aji',
  'gear_bait_live_pilchard_sardine', 'gear_bait_live_pond_loach', 'gear_bait_live_silver_minnow',
  'gear_bait_scallop_meat_fresh', 'gear_bait_squid_strip_fresh',
  'gear_fly_dry_adams_single', 'gear_fly_nymph_beadhead_single', 'gear_fly_streamer_bucktail_single',
  'gear_float_herabuna_ry_single', 'gear_float_herabuna_rw_single', 'gear_float_herabuna_ro_single',
  'gear_float_herabuna_rg_single', 'gear_float_herabuna_rb_single',
  'gear_hook_chinu_black_bream', 'gear_hook_lure_offset_widegap',
  'gear_hook_lure_treble_highcarbon', 'gear_hook_fly_dry_finewire', 'gear_hook_fly_streamer_longshank',
  'gear_landing_swing_lift_carbon',
  'gear_rod_fly_w3_creek_bamboo', 'gear_rod_fly_w5_emerald_trout', 'gear_rod_fly_w8_bluewater_salt',
  'gear_rod_ice_ul_softtip', 'gear_rod_ice_l_allround', 'gear_rod_ice_m_walleye',
  'gear_line_fly_wf5f_chartreuse_spool',
  'gear_lure_sea_gt_cup_popper', 'gear_lure_sea_walking_pencil',
  'line_braided_spool_micro_normal_map', 'line_braided_spool_micro_weave_uv',
  'lure_holofoil_microfacet_normal_map', 'lure_holofoil_scale_flash_uv',
  'reel_baitcast_swept_3k_carbon_arm_uv', 'reel_drum_offshore_cnc_champagne_anodized_uv',
  'rod_blank_1k_spiral_x_carbon_normal_map', 'rod_fly_burled_walnut_reelseat_uv',
  'rod_fly_emerald_graphite_silk_wrap_uv', 'rod_taipole_mottled_bamboo_urushi_section_uv'
]);
export const KNOWN_JPG_ASSETS = OPTIONAL_CUSTOM_STEMS;

export const GYOTAKU_PAPER_URL = `${DIR}gyotaku_xuan_paper_fiber_base_slimshi.jpg`;
export const GYOTAKU_INK_EDGE_URL = `${DIR}gyotaku_ink_wash_edge_overlay_slimshi.png`;
export const GYOTAKU_SEAL_PACK_URL = `${DIR}gyotaku_vermilion_seal_pack_slimshi.png`;
export const GYOTAKU_SEAL_MAP = {
  hanmo: `${DIR}gyotaku_seal_hanmo_slimshi.png`,
  meixiang: `${DIR}gyotaku_seal_meixiang_slimshi.png`,
  shijiu: `${DIR}gyotaku_seal_shijiu_slimshi.png`,
  qingfeng: `${DIR}gyotaku_seal_qingfeng_slimshi.png`,
  chenghuai: `${DIR}gyotaku_seal_chenghuai_slimshi.png`,
  yixing: `${DIR}gyotaku_seal_yixing_slimshi.png`,
  shanshui: `${DIR}gyotaku_seal_shanshui_slimshi.png`,
  songfeng: `${DIR}gyotaku_seal_songfeng_slimshi.png`
};
export const GYOTAKU_SEAL_URLS = Object.values(GYOTAKU_SEAL_MAP);
export function gyotakuSealUrl(keyOrIndex) {
  if (typeof keyOrIndex === 'number' && Number.isFinite(keyOrIndex)) {
    const n = GYOTAKU_SEAL_URLS.length;
    return n ? GYOTAKU_SEAL_URLS[((Math.trunc(keyOrIndex) % n) + n) % n] : null;
  }
  if (typeof keyOrIndex === 'string' && keyOrIndex) {
    const clean = keyOrIndex.trim().replace(/^gyotaku_seal_/i, '').replace(/_slimshi(\.png)?$/i, '');
    return GYOTAKU_SEAL_MAP[clean] || null;
  }
  return null;
}

export const RARE_FISH_KING_CREST_URL = `${DIR}rare_fish_king_crest_slimshi.png`;
export const NIGHT_BISTRO_SIGNBOARD_URL = `${DIR}night_bistro_courtyard_signboard_slimshi.png`;
export const NIGHT_BISTRO_LANTERNS_URL = `${DIR}night_bistro_lantern_cluster_slimshi.png`;
export const INDOOR_GIANT_TANK_MURAL_URL = `${DIR}indoor_giant_tank_backwall_mural_slimshi.jpg`;
export const PRIVATE_POND_MOON_GATE_URL = `${DIR}private_pond_moon_gate_scene_slimshi.jpg`;
export const DEX_HEADER_NATURALIST_URL = `${DIR}dex_header_naturalist_scroll_slimshi.jpg`;
export const DEX_CURIOS_HEADER_URL = `${DIR}dex_curios_medal_cabinet_header_slimshi.jpg`;
export const SOCIAL_ALERT_SCROLL_URL = `${DIR}social_alert_scroll_strip_slimshi.png`;
export const SOCIAL_FEAST_BANNER_URL = `${DIR}social_courtyard_feast_table_banner_slimshi.jpg`;
export const SOCIAL_COOP_BANNER_URL = `${DIR}social_coop_friends_angling_banner_slimshi.jpg`;
export const SOCIAL_CHRONICLE_BANNER_URL = `${DIR}social_pond_raid_chronicle_banner_slimshi.jpg`;
export const BUFF_EMBLEM_SHEET_URL = `${DIR}buff_emblem_sheet_premium_slimshi.png`;

export const CURIO_ART_MAP = Object.freeze({
  rag: `${DIR}curio_junk_checkered_rag_slimshi.jpg`,
  sock: `${DIR}curio_junk_striped_sock_slimshi.jpg`,
  bag: `${DIR}curio_junk_translucent_bag_slimshi.jpg`,
  slipper: `${DIR}curio_junk_summer_slipper_slimshi.jpg`,
  can: `${DIR}curio_junk_dented_soda_can_slimshi.jpg`,
  bones: `${DIR}curio_junk_clean_fish_bones_slimshi.jpg`,
  shiba: `${DIR}curio_special_ocean_shiba_buoy_slimshi.jpg`,
  lurker: `${DIR}curio_special_abyssal_lurker_shadow_slimshi.jpg`
});

const CURIO_STEM_ALIASES = Object.freeze({
  curio_junk_rag: 'rag',
  curio_junk_checkered_rag: 'rag',
  curio_junk_sock: 'sock',
  curio_junk_striped_sock: 'sock',
  curio_junk_bag: 'bag',
  curio_junk_translucent_bag: 'bag',
  curio_junk_slipper: 'slipper',
  curio_junk_summer_slipper: 'slipper',
  curio_junk_can: 'can',
  curio_junk_dented_soda_can: 'can',
  curio_junk_bones: 'bones',
  curio_junk_clean_fish_bones: 'bones',
  curio_special_shiba: 'shiba',
  curio_special_ocean_shiba_buoy: 'shiba',
  curio_special_lurker: 'lurker',
  curio_special_abyssal_lurker_shadow: 'lurker'
});

export function curioArtUrl(id) {
  if (!id) return null;
  if (typeof id === 'object') {
    return curioArtUrl(id.id || id.stem || id.kind || null);
  }
  const raw = String(id).trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (CURIO_ART_MAP[lower]) return CURIO_ART_MAP[lower];
  const clean = normalizeOptionalStem(lower);
  const aliasKey = CURIO_STEM_ALIASES[clean];
  if (aliasKey && CURIO_ART_MAP[aliasKey]) return CURIO_ART_MAP[aliasKey];
  if (clean.startsWith('curio_')) return stemUrl(clean);
  return null;
}

const OPTIONAL_CUSTOM_STEM_ALLOWLIST = new Set();
const CUSTOM_STEM_REDIRECTS = Object.freeze({
  fly_reel_perforated_face: 'reel_fly_cnc_arbor_spokes_cutout',
  line_pe12_braided_helical_weave_albedo: 'line_braided_spool_micro_weave_uv',
  line_pe12_braided_helical_normal_map: 'line_braided_spool_micro_normal_map',
  reel_baitcaster_carbon_handle: 'reel_baitcast_swept_3k_carbon_arm_uv',
  reel_diamond_knurl_normal_map: 'reel_fly_knurled_rim_palming_normal_map',
  reel_spool_anodized_cnc_gold: 'reel_drum_offshore_cnc_champagne_anodized_uv',
  rod_pole_bamboo_lacquer_urushi: 'rod_taipole_mottled_bamboo_urushi_section_uv',
  rod_walnut_burl_reelseat_spacer: 'rod_fly_burled_walnut_reelseat_uv'
});

function normalizeOptionalStem(stem) {
  if (!stem) return '';
  return String(stem).trim().replace(/\.jpg$/i, '').replace(/\.png$/i, '').replace(/_slimshi$/i, '');
}

function resolveOptionalStem(stem) {
  const clean = normalizeOptionalStem(stem);
  return CUSTOM_STEM_REDIRECTS[clean] || clean;
}

export function registerOptionalCustomStem(stem) {
  if (Array.isArray(stem)) {
    let n = 0;
    for (const it of stem) n += registerOptionalCustomStem(it);
    return n;
  }
  const clean = normalizeOptionalStem(stem);
  if (!clean) return 0;
  OPTIONAL_CUSTOM_STEM_ALLOWLIST.add(clean);
  return 1;
}

export function hasOptionalCustomStem(stem) {
  const clean = normalizeOptionalStem(stem);
  const resolved = resolveOptionalStem(clean);
  const hit = (s) => !!(s && (OPTIONAL_CUSTOM_STEMS.has(s) || OPTIONAL_CUSTOM_PNG_STEMS.has(s) || OPTIONAL_CUSTOM_STEM_ALLOWLIST.has(s)));
  return hit(clean) || hit(resolved);
}

if (typeof globalThis !== 'undefined' && Array.isArray(globalThis.__SLIMSHI_OPTIONAL_CUSTOM_STEMS)) {
  registerOptionalCustomStem(globalThis.__SLIMSHI_OPTIONAL_CUSTOM_STEMS);
}

/* Pack Pet1~3: portraits + fur UVs + fur normal. Registered on the allowlist so they
   auto-upgrade when the owner drops the JPEGs in, without packing as required assets. */
export const PET_OPTIONAL_STEMS = [
  'pet_card_shiba_lifebuoy', 'pet_card_calico_cat_omamori', 'pet_card_corgi_honey_scarf',
  'pet_card_orange_tabby_strawhat', 'pet_card_samoyed_snow_scarf', 'pet_card_siamese_ragdoll_sapphire',
  'pet_fur_calico_tricolor_seamless_uv', 'pet_fur_ginger_mackerel_tabby_uv',
  'pet_fur_corgi_sable_fawn_uv', 'pet_fur_samoyed_cloud_white_uv', 'pet_fur_siamese_cream_seal_uv',
  'pet_fur_plush_shortcoat_normal_map'
];
/* Do not allowlist these until the JPEGs exist on disk — otherwise TextureLoader 404s
   on every pet spawn. applyOptionalCustomStem still upgrades automatically the moment
   they are added to OPTIONAL_CUSTOM_STEMS after Pack Pet1~3 is dropped in. */

const PET_FUR_CANVAS = new Map();
function petSeeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function paintPetFur(ctx, w, h, kind) {
  const rnd = petSeeded(kind === 'calico' ? 91 : kind === 'ginger' ? 44 : kind === 'corgi' ? 17 : kind === 'samoyed' ? 62 : kind === 'siamese' ? 28 : kind === 'normal' ? 7 : 13);
  const speckle = (n, a, b, alpha) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `rgba(${a},${b},${Math.round((a + b) * 0.18)},${alpha * rnd()})`;
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.2, 1 + rnd() * 1.6);
    }
  };
  if (kind === 'normal') {
    ctx.fillStyle = '#8080ff';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      const dir = Math.sin(y * 0.11) * 0.35;
      for (let x = 0; x < w; x += 3) {
        const nx = 128 + Math.round(Math.sin(x * 0.17 + dir) * 10);
        const ny = 128 + Math.round(Math.cos(y * 0.19 + x * 0.04) * 8);
        ctx.fillStyle = `rgb(${nx},${ny},255)`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    return;
  }
  if (kind === 'calico') {
    ctx.fillStyle = '#f6f0e8'; ctx.fillRect(0, 0, w, h);
    const blobs = [[0.22, 0.28, 0.24, '#e39a4a'], [0.68, 0.22, 0.2, '#d4782c'], [0.55, 0.62, 0.26, '#2a2422'], [0.18, 0.7, 0.18, '#1c1816'], [0.8, 0.72, 0.16, '#c96a28']];
    for (const [cx, cy, rad, col] of blobs) {
      const g = ctx.createRadialGradient(cx * w, cy * h, 2, cx * w, cy * h, rad * w);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(246,240,232,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    speckle(4200, 210, 150, 0.18);
    return;
  }
  if (kind === 'ginger') {
    ctx.fillStyle = '#e8a24a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(176,86,22,0.55)'; ctx.lineWidth = 7;
    for (let i = 0; i < 9; i++) {
      const x0 = (i / 9) * w;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.quadraticCurveTo(x0 + 18, h * 0.5, x0 - 8, h);
      ctx.stroke();
    }
    speckle(3800, 255, 180, 0.16);
    return;
  }
  if (kind === 'corgi') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e8b15a'); g.addColorStop(0.55, '#d4923a'); g.addColorStop(1, '#f3d7a4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    speckle(3600, 240, 190, 0.14);
    return;
  }
  if (kind === 'samoyed') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#f0ebe3');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    speckle(2800, 230, 220, 0.1);
    return;
  }
  if (kind === 'siamese') {
    ctx.fillStyle = '#f0e0c8'; ctx.fillRect(0, 0, w, h);
    speckle(3200, 210, 170, 0.12);
    return;
  }
  ctx.fillStyle = '#c97a3a'; ctx.fillRect(0, 0, w, h);
  const ug = ctx.createRadialGradient(w * 0.5, h * 0.7, 8, w * 0.5, h * 0.7, w * 0.55);
  ug.addColorStop(0, '#f2e6d0'); ug.addColorStop(1, 'rgba(201,122,58,0)');
  ctx.fillStyle = ug; ctx.fillRect(0, 0, w, h);
  speckle(4000, 160, 80, 0.16);
}

export function petFurCanvasTex(kind = 'shiba') {
  const key = String(kind || 'shiba');
  if (PET_FUR_CANVAS.has(key)) return PET_FUR_CANVAS.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  paintPetFur(c.getContext('2d'), 256, 256, key);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = key === 'normal' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.shared = true;
  PET_FUR_CANVAS.set(key, t);
  return t;
}

export function petCardCanvasUrl(kind = 'shiba') {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 200;
  const x = c.getContext('2d');
  const bg = { shiba: '#f3d5a8', calico: '#f7efe6', corgi: '#f6e1b8', ginger: '#f4c07a', orangecat: '#f4c07a', samoyed: '#eef4fa', siamese: '#ebe0d2' };
  x.fillStyle = bg[kind] || '#f0e6d8';
  x.fillRect(0, 0, 320, 200);
  paintPetFur(x, 320, 200, kind === 'orangecat' ? 'ginger' : kind);
  x.fillStyle = 'rgba(255,255,255,0.22)';
  x.beginPath(); x.ellipse(160, 118, 78, 62, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(40,28,16,0.55)';
  x.beginPath(); x.ellipse(160, 108, 36, 32, 0, 0, Math.PI * 2); x.fill();
  return c.toDataURL('image/png');
}

const PET_CARD_STEM_BY_ID = Object.freeze({
  shiba: 'pet_card_shiba_lifebuoy',
  calico: 'pet_card_calico_cat_omamori',
  corgi: 'pet_card_corgi_honey_scarf',
  orangecat: 'pet_card_orange_tabby_strawhat',
  samoyed: 'pet_card_samoyed_snow_scarf',
  siamese: 'pet_card_siamese_ragdoll_sapphire'
});

export function petPortraitCardUrl(petId = 'shiba') {
  const stem = PET_CARD_STEM_BY_ID[String(petId || 'shiba').toLowerCase()];
  return stem ? stemUrl(stem) : null;
}

function stemUrl(stem) {
  const resolved = resolveOptionalStem(stem);
  if (!hasOptionalCustomStem(resolved)) return null;
  const ext = OPTIONAL_CUSTOM_PNG_STEMS.has(resolved) ? 'png' : 'jpg';
  return `${DIR}${resolved}_slimshi.${ext}`;
}

function usesNormalLikeProp(prop) {
  return prop === 'normalMap' || prop === 'clearcoatNormalMap';
}

function normalizeOptionalBinding(prop, stem, opts) {
  if (arguments.length < 3 || (stem && typeof stem === 'object' && !Array.isArray(stem))) {
    return {
      prop: 'map',
      stem: prop,
      opts: stem && typeof stem === 'object' ? stem : (opts || {})
    };
  }
  return { prop, stem, opts: opts || {} };
}

export function applyOptionalCustomStem(mat, prop, stem, opts = {}) {
  if (!mat) return mat;
  const binding = normalizeOptionalBinding(prop, stem, opts);
  const resolved = resolveOptionalStem(binding.stem);
  if (!hasOptionalCustomStem(resolved)) return mat;
  if (shouldSkipOptionalHDMaps() && (binding.prop === 'bumpMap' || binding.prop === 'displacementMap' || usesNormalLikeProp(binding.prop))) {
    if (usesNormalLikeProp(binding.prop) && !mat[binding.prop]) {
      mat[binding.prop] = fallbackNormalTex(binding.opts);
    }
    return mat;
  }
  const ext = OPTIONAL_CUSTOM_PNG_STEMS.has(resolved) ? 'png' : 'jpg';
  return applyCustomMap(mat, binding.prop, `${resolved}_slimshi.${ext}`, binding.opts);
}

export function dishCardUrl(dishId) {
  if (!dishId) return null;
  const mapped = DISH_CARD_MAP[dishId];
  if (mapped) return `${DIR}${mapped}`;
  const stem = dishId.startsWith('dish_card_') ? dishId : `dish_card_${dishId}`;
  return stemUrl(stem);
}

export function dexCardUrl(speciesId) {
  if (!speciesId) return null;
  const stem = speciesId.startsWith('dex_') ? speciesId : `dex_${speciesId}`;
  return stemUrl(stem);
}

export function achBadgeUrl(achId) {
  if (!achId) return null;
  const stem = achId.startsWith('ach_') ? achId : `ach_${achId}`;
  return stemUrl(stem);
}

const RANK_BADGE_STEMS = [
  'rank_badge_bronze',
  'rank_badge_silver',
  'rank_badge_gold',
  'rank_badge_diamond',
  'rank_badge_master_jade'
];
const RANK_NAME_ALIASES = {
  bronze: 'rank_badge_bronze',
  silver: 'rank_badge_silver',
  gold: 'rank_badge_gold',
  diamond: 'rank_badge_diamond',
  master: 'rank_badge_master_jade',
  master_jade: 'rank_badge_master_jade'
};
export function rankBadgeUrl(rankIdx) {
  if (typeof rankIdx === 'number' && Number.isFinite(rankIdx)) {
    const idx = Math.trunc(rankIdx);
    if (idx < 0 || idx >= RANK_BADGE_STEMS.length) return null;
    return stemUrl(RANK_BADGE_STEMS[idx]);
  }
  if (typeof rankIdx === 'string' && rankIdx) {
    const key = rankIdx.startsWith('rank_badge_') ? rankIdx : (RANK_NAME_ALIASES[rankIdx] || `rank_badge_${rankIdx}`);
    return stemUrl(key);
  }
  return null;
}

const BUFF_EMBLEM_MAP = {
  calm: 'buff_emblem_calm_float_premium',
  focus: 'buff_emblem_calm_float_premium',
  float: 'buff_emblem_calm_float_premium',
  calm_float: 'buff_emblem_calm_float_premium',
  power: 'buff_emblem_power_pump_premium',
  pump: 'buff_emblem_power_pump_premium',
  strength: 'buff_emblem_power_pump_premium',
  power_pump: 'buff_emblem_power_pump_premium',
  sea: 'buff_emblem_sea_luck_premium',
  luck: 'buff_emblem_sea_luck_premium',
  rare: 'buff_emblem_sea_luck_premium',
  sea_luck: 'buff_emblem_sea_luck_premium',
  wealth: 'buff_emblem_wealth_bounty_premium',
  gold: 'buff_emblem_wealth_bounty_premium',
  coin: 'buff_emblem_wealth_bounty_premium',
  bounty: 'buff_emblem_wealth_bounty_premium',
  wealth_bounty: 'buff_emblem_wealth_bounty_premium',
  scale: 'buff_emblem_scale_balance_premium',
  balance: 'buff_emblem_scale_balance_premium',
  weight: 'buff_emblem_scale_balance_premium',
  scale_balance: 'buff_emblem_scale_balance_premium',
  precision: 'buff_emblem_precision_strike_premium',
  strike: 'buff_emblem_precision_strike_premium',
  accuracy: 'buff_emblem_precision_strike_premium',
  precision_strike: 'buff_emblem_precision_strike_premium',
  feast: 'buff_emblem_night_feast_premium',
  night_feast: 'buff_emblem_night_feast_premium',
  bistro: 'buff_emblem_night_feast_premium',
  izakaya: 'buff_emblem_night_feast_premium',
  meal: 'buff_emblem_night_feast_premium',
  sheet: 'buff_emblem_sheet_premium'
};
export function buffEmblemUrl(buffKey) {
  if (!buffKey) return null;
  const stem = BUFF_EMBLEM_MAP[buffKey] || (buffKey.startsWith('buff_emblem_') ? buffKey : `buff_emblem_${buffKey}`);
  return stemUrl(stem);
}

export const GEAR_COUTURE_MAP = {
  // Tai master poles (5 lengths)
  'tai:3.6': 'gear_rod_tai_master_bamboo_gold_36m_slimshi.jpg',
  'rod:tai:3.6': 'gear_rod_tai_master_bamboo_gold_36m_slimshi.jpg',
  '3.6m': 'gear_rod_tai_master_bamboo_gold_36m_slimshi.jpg',
  '36m': 'gear_rod_tai_master_bamboo_gold_36m_slimshi.jpg',
  'tai:4.5': 'gear_rod_tai_master_inkjade_45m_slimshi.jpg',
  'rod:tai:4.5': 'gear_rod_tai_master_inkjade_45m_slimshi.jpg',
  '4.5m': 'gear_rod_tai_master_inkjade_45m_slimshi.jpg',
  '45m': 'gear_rod_tai_master_inkjade_45m_slimshi.jpg',
  'tai:5.4': 'gear_rod_tai_master_crane_silver_54m_slimshi.jpg',
  'rod:tai:5.4': 'gear_rod_tai_master_crane_silver_54m_slimshi.jpg',
  '5.4m': 'gear_rod_tai_master_crane_silver_54m_slimshi.jpg',
  '54m': 'gear_rod_tai_master_crane_silver_54m_slimshi.jpg',
  'tai:6.3': 'gear_rod_tai_master_autumn_red_63m_slimshi.jpg',
  'rod:tai:6.3': 'gear_rod_tai_master_autumn_red_63m_slimshi.jpg',
  '6.3m': 'gear_rod_tai_master_autumn_red_63m_slimshi.jpg',
  '63m': 'gear_rod_tai_master_autumn_red_63m_slimshi.jpg',
  'tai:7.2': 'gear_rod_tai_master_midnight_blue_72m_slimshi.jpg',
  'rod:tai:7.2': 'gear_rod_tai_master_midnight_blue_72m_slimshi.jpg',
  '7.2m': 'gear_rod_tai_master_midnight_blue_72m_slimshi.jpg',
  '72m': 'gear_rod_tai_master_midnight_blue_72m_slimshi.jpg',

  // Lure rods (all 6 power tiers: UL / L / ML / M / MH / H)
  'lure:UL': 'gear_rod_lure_troutfinesse_ul_slimshi.jpg',
  'rod:lure:UL': 'gear_rod_lure_troutfinesse_ul_slimshi.jpg',
  'rod:lure:ul': 'gear_rod_lure_troutfinesse_ul_slimshi.jpg',
  'lure:L': 'gear_rod_lure_lightgame_l_slimshi.jpg',
  'rod:lure:L': 'gear_rod_lure_lightgame_l_slimshi.jpg',
  'rod:lure:l': 'gear_rod_lure_lightgame_l_slimshi.jpg',
  'lure:ML': 'gear_rod_lure_versatile_ml_slimshi.jpg',
  'rod:lure:ML': 'gear_rod_lure_versatile_ml_slimshi.jpg',
  'rod:lure:ml': 'gear_rod_lure_versatile_ml_slimshi.jpg',
  'lure:M': 'gear_rod_lure_allround_m_slimshi.jpg',
  'rod:lure:M': 'gear_rod_lure_allround_m_slimshi.jpg',
  'rod:lure:m': 'gear_rod_lure_allround_m_slimshi.jpg',
  'lure:MH': 'gear_rod_lure_bassgraphite_mh_slimshi.jpg',
  'rod:lure:MH': 'gear_rod_lure_bassgraphite_mh_slimshi.jpg',
  'rod:lure:mh': 'gear_rod_lure_bassgraphite_mh_slimshi.jpg',
  MH: 'gear_rod_lure_bassgraphite_mh_slimshi.jpg',
  mh: 'gear_rod_lure_bassgraphite_mh_slimshi.jpg',
  'lure:H': 'gear_rod_lure_monster_h_slimshi.jpg',
  'rod:lure:H': 'gear_rod_lure_monster_h_slimshi.jpg',
  'rod:lure:h': 'gear_rod_lure_monster_h_slimshi.jpg',

  // Offshore sea rods (M / H / XH) + Fly & Ice specialty rods
  'sea:M': 'gear_rod_sea_slowpitch_ml_slimshi.jpg',
  'rod:sea:M': 'gear_rod_sea_slowpitch_ml_slimshi.jpg',
  'rod:sea:m': 'gear_rod_sea_slowpitch_ml_slimshi.jpg',
  'sea:H': 'gear_rod_sea_popping_gt_mh_slimshi.jpg',
  'rod:sea:H': 'gear_rod_sea_popping_gt_mh_slimshi.jpg',
  'rod:sea:h': 'gear_rod_sea_popping_gt_mh_slimshi.jpg',
  'sea:XH': 'gear_rod_sea_tuna_standup_h_slimshi.jpg',
  'rod:sea:XH': 'gear_rod_sea_tuna_standup_h_slimshi.jpg',
  'rod:sea:xh': 'gear_rod_sea_tuna_standup_h_slimshi.jpg',
  'rod:fly': 'gear_rod_fly_w5_emerald_trout_slimshi.jpg',
  'rod:fly:w3': 'gear_rod_fly_w3_creek_bamboo_slimshi.jpg',
  'rod:fly:W3': 'gear_rod_fly_w3_creek_bamboo_slimshi.jpg',
  'rod:fly:w5': 'gear_rod_fly_w5_emerald_trout_slimshi.jpg',
  'rod:fly:W5': 'gear_rod_fly_w5_emerald_trout_slimshi.jpg',
  'rod:fly:w8': 'gear_rod_fly_w8_bluewater_salt_slimshi.jpg',
  'rod:fly:W8': 'gear_rod_fly_w8_bluewater_salt_slimshi.jpg',
  'rod:ice': 'gear_rod_ice_l_allround_slimshi.jpg',
  'rod:ice:UL': 'gear_rod_ice_ul_softtip_slimshi.jpg',
  'rod:ice:L': 'gear_rod_ice_l_allround_slimshi.jpg',
  'rod:ice:M': 'gear_rod_ice_m_walleye_slimshi.jpg',
  'rod:ice:ul': 'gear_rod_ice_ul_softtip_slimshi.jpg',
  'rod:ice:l': 'gear_rod_ice_l_allround_slimshi.jpg',
  'rod:ice:m': 'gear_rod_ice_m_walleye_slimshi.jpg',

  // Five flagship reels
  'reel:spin': 'gear_reel_spinning_champagne_2500_slimshi.jpg',
  'reel:lure:spin': 'gear_reel_spinning_champagne_2500_slimshi.jpg',
  'reel:tai:spin': 'gear_reel_spinning_champagne_2500_slimshi.jpg',
  'reel:bait': 'gear_reel_baitcast_lowprofile_dc_slimshi.jpg',
  'reel:lure:bait': 'gear_reel_baitcast_lowprofile_dc_slimshi.jpg',
  'reel:conv': 'gear_reel_sea_cnc_gold_drum_slimshi.jpg',
  'reel:sea:conv': 'gear_reel_sea_cnc_gold_drum_slimshi.jpg',
  'reel:fly': 'gear_reel_fly_cnc_largearbor_slimshi.jpg',
  'reel:fly:fly': 'gear_reel_fly_cnc_largearbor_slimshi.jpg',
  'reel:inline': 'gear_reel_inline_ice_freefall_slimshi.jpg',
  'reel:ice': 'gear_reel_inline_ice_freefall_slimshi.jpg',
  'reel:ice:inline': 'gear_reel_inline_ice_freefall_slimshi.jpg',
  'reel:ice:spin': 'gear_reel_inline_ice_freefall_slimshi.jpg',

  // Six-tier line spools (1-to-1)
  'line:l06': 'gear_line_ultralight_nylon_clear_slimshi.jpg',
  l06: 'gear_line_ultralight_nylon_clear_slimshi.jpg',
  'line:l10': 'gear_line_nylon_10_emerald_spool_slimshi.jpg',
  l10: 'gear_line_nylon_10_emerald_spool_slimshi.jpg',
  'line:l20': 'gear_line_fluorocarbon_pro_pinkgold_slimshi.jpg',
  l20: 'gear_line_fluorocarbon_pro_pinkgold_slimshi.jpg',
  'line:l40': 'gear_line_pe4_multicolor_8braid_slimshi.jpg',
  l40: 'gear_line_pe4_multicolor_8braid_slimshi.jpg',
  'line:l80': 'gear_line_pe8_offshore_gold_spool_slimshi.jpg',
  l80: 'gear_line_pe8_offshore_gold_spool_slimshi.jpg',
  'line:l200': 'gear_line_pe12_hollowcore_monster_slimshi.jpg',
  l200: 'gear_line_pe12_hollowcore_monster_slimshi.jpg',
  'line:fly': 'gear_line_fly_wf5f_chartreuse_spool_slimshi.jpg',
  'line:wf5f': 'gear_line_fly_wf5f_chartreuse_spool_slimshi.jpg',
  wf5f: 'gear_line_fly_wf5f_chartreuse_spool_slimshi.jpg',

  // Pure bare metal hooks & rigs
  'hook:sode': 'gear_hook_gold_sode_finesse_slimshi.jpg',
  'hook:tai:h1': 'gear_hook_gold_sode_finesse_slimshi.jpg',
  'hook:tai:h3': 'gear_hook_gold_sode_finesse_slimshi.jpg',
  'hook:tai:h5': 'gear_hook_gold_sode_finesse_slimshi.jpg',
  'hook:lure:h8': 'gear_hook_lure_treble_highcarbon_slimshi.jpg',
  'hook:lure:h4': 'gear_hook_lure_treble_highcarbon_slimshi.jpg',
  'hook:lure:h30': 'gear_hook_lure_treble_highcarbon_slimshi.jpg',
  'hook:lure:treble': 'gear_hook_lure_treble_highcarbon_slimshi.jpg',
  'hook:fly:h18': 'gear_hook_fly_dry_finewire_slimshi.jpg',
  'hook:fly:h14': 'gear_hook_fly_dry_finewire_slimshi.jpg',
  'hook:fly:h10': 'gear_hook_fly_dry_finewire_slimshi.jpg',
  'hook:iseama': 'gear_hook_iseama_blacknickel_heavy_slimshi.jpg',
  'hook:tai:h8': 'gear_hook_chinu_black_bream_slimshi.jpg',
  'hook:tai:h12': 'gear_hook_chinu_black_bream_slimshi.jpg',
  'hook:lure:h1': 'gear_hook_lure_offset_widegap_slimshi.jpg',
  'hook:lure:offset': 'gear_hook_lure_offset_widegap_slimshi.jpg',
  'hook:fly:h6': 'gear_hook_fly_streamer_longshank_slimshi.jpg',
  'hook:sabiki': 'gear_hook_sabiki_aurora_skin_rig_slimshi.jpg',
  'hook:tai:sabiki': 'gear_hook_sabiki_aurora_skin_rig_slimshi.jpg',
  'hook:lure:sabiki': 'gear_hook_sabiki_aurora_skin_rig_slimshi.jpg',
  'hook:sea:sabiki': 'gear_hook_sabiki_aurora_skin_rig_slimshi.jpg',
  sabiki: 'gear_hook_sabiki_aurora_skin_rig_slimshi.jpg',
  'sea-rig': 'gear_hook_sea_circle_lume_rig_slimshi.jpg',
  'hook:sea': 'gear_hook_sea_circle_lume_rig_slimshi.jpg',
  'hook:sea:h20': 'gear_hook_sea_circle_lume_rig_slimshi.jpg',
  'hook:sea:h50': 'gear_hook_sea_circle_lume_rig_slimshi.jpg',
  'hook:sea:h80': 'gear_hook_sea_circle_lume_rig_slimshi.jpg',
  'ice-rig': 'gear_hook_ice_spring_tungsten_jig_slimshi.jpg',
  'hook:ice': 'gear_hook_ice_spring_tungsten_jig_slimshi.jpg',
  'hook:ice:h12': 'gear_hook_ice_spring_tungsten_jig_slimshi.jpg',
  'hook:ice:h8': 'gear_hook_ice_spring_tungsten_jig_slimshi.jpg',
  'hook:ice:h4': 'gear_hook_ice_spring_tungsten_jig_slimshi.jpg',

  // True 35:1 slender Herabuna floats (day peacock quill vs night fiber-optic)
  'float:ry': 'gear_float_herabuna_ry_single_slimshi.jpg',
  'float:rw': 'gear_float_herabuna_rw_single_slimshi.jpg',
  'float:ro': 'gear_float_herabuna_ro_single_slimshi.jpg',
  'float:day': 'gear_float_peacock_urushi_trio_slimshi.jpg',
  'float:rg': 'gear_float_herabuna_rg_single_slimshi.jpg',
  'float:rb': 'gear_float_herabuna_rb_single_slimshi.jpg',
  'float:night': 'gear_float_night_luminous_crystal_slimshi.jpg',

  // Hardbaits, softbaits, spinnerbait, sea topwater duo, metal jig & artisan flies
  minnow: 'gear_lure_minnow_holo_ayu_slimshi.jpg',
  'lure:minnow': 'gear_lure_minnow_holo_ayu_slimshi.jpg',
  vib: 'gear_lure_vib_lipless_goldcraw_slimshi.jpg',
  'lure:vib': 'gear_lure_vib_lipless_goldcraw_slimshi.jpg',
  spinner: 'gear_lure_spinnerbait_hammered_gold_slimshi.jpg',
  'lure:spinner': 'gear_lure_spinnerbait_hammered_gold_slimshi.jpg',
  frog: 'gear_lure_raigyo_frog_blackgold_slimshi.jpg',
  raigyo: 'gear_lure_raigyo_frog_blackgold_slimshi.jpg',
  'lure:popper': 'gear_card_lure_popper_topwater_slimshi.jpg',
  popper: 'gear_card_lure_popper_topwater_slimshi.jpg',
  'lure:sea:popper': 'gear_lure_sea_gt_cup_popper_slimshi.jpg',
  'lure:sea:pencil': 'gear_lure_sea_walking_pencil_slimshi.jpg',
  'lure:pencil': 'gear_lure_sea_walking_pencil_slimshi.jpg',
  pencil: 'gear_lure_sea_walking_pencil_slimshi.jpg',
  'seaTopLure:popper': 'gear_lure_sea_gt_cup_popper_slimshi.jpg',
  'seaTopLure:pencil': 'gear_lure_sea_walking_pencil_slimshi.jpg',
  'seatoplure:popper': 'gear_lure_sea_gt_cup_popper_slimshi.jpg',
  'seatoplure:pencil': 'gear_lure_sea_walking_pencil_slimshi.jpg',
  softbait: 'gear_lure_texas_softbait_greenpumpkin_slimshi.jpg',
  'lure:softbait': 'gear_lure_texas_softbait_greenpumpkin_slimshi.jpg',
  texas: 'gear_lure_texas_softbait_greenpumpkin_slimshi.jpg',
  jig: 'gear_sea_luminous_zebra_jig_set_slimshi.jpg',
  'lure:jig': 'gear_sea_luminous_zebra_jig_set_slimshi.jpg',
  fly: 'gear_fly_artisan_trio_box_slimshi.jpg',
  'fly:dry': 'gear_fly_dry_adams_single_slimshi.jpg',
  'fly:nymph': 'gear_fly_nymph_beadhead_single_slimshi.jpg',
  'fly:streamer': 'gear_fly_streamer_bucktail_single_slimshi.jpg',

  // Natural baits, live-bait aerated tanks, seafood market & groundbait chum
  worm: 'gear_bait_nightcrawler_macro_slimshi.jpg',
  'bait:worm': 'gear_bait_nightcrawler_macro_slimshi.jpg',
  nightcrawler: 'gear_bait_nightcrawler_macro_slimshi.jpg',
  red: 'gear_bait_bloodworm_cluster_macro_slimshi.jpg',
  'bait:red': 'gear_bait_bloodworm_cluster_macro_slimshi.jpg',
  bloodworm: 'gear_bait_bloodworm_cluster_macro_slimshi.jpg',
  corn: 'gear_bait_sweetcorn_golden_macro_slimshi.jpg',
  'bait:corn': 'gear_bait_sweetcorn_golden_macro_slimshi.jpg',
  sweetcorn: 'gear_bait_sweetcorn_golden_macro_slimshi.jpg',
  dough: 'gear_bait_scented_dough_ball_macro_slimshi.jpg',
  'bait:dough': 'gear_bait_scented_dough_ball_macro_slimshi.jpg',
  corn_dough: 'gear_bait_corn_dough_pair_macro_slimshi.jpg',
  'live:prawn': 'gear_bait_live_crystal_shrimp_slimshi.jpg',
  'market:prawn': 'gear_bait_live_crystal_shrimp_slimshi.jpg',
  'live:sardine': 'gear_bait_live_pilchard_sardine_slimshi.jpg',
  'live:horsemackerel': 'gear_bait_live_horse_mackerel_aji_slimshi.jpg',
  'live:mackerel': 'gear_bait_live_chub_mackerel_saba_slimshi.jpg',
  'live:sea': 'gear_bait_live_silver_sardine_mackerel_slimshi.jpg',
  'live:loach': 'gear_bait_live_pond_loach_slimshi.jpg',
  'live:crucian': 'dex_crucian_slimshi.jpg',
  'live:sharpbelly': 'gear_bait_live_silver_minnow_slimshi.jpg',
  'live:topmouth': 'dex_topmouth_slimshi.jpg',
  'live:fresh': 'gear_bait_live_freshwater_loach_minnow_slimshi.jpg',
  'bait:bucket': 'gear_bait_live_freshwater_loach_minnow_slimshi.jpg',
  'market:crab': 'gear_bait_cut_crab_chunk_slimshi.jpg',
  'market:squid': 'gear_bait_squid_strip_fresh_slimshi.jpg',
  'market:scallop': 'gear_bait_scallop_meat_fresh_slimshi.jpg',
  market: 'gear_bait_market_seafood_ice_trio_slimshi.jpg',
  chum: 'gear_chum_artisan_grain_pellets_slimshi.jpg',
  'bait:chum': 'gear_chum_artisan_grain_pellets_slimshi.jpg',

  // Four landing strategies / tools
  'landing:harpoon': 'gear_trident_tigold_carbon_slimshi.jpg',
  harpoon: 'gear_trident_tigold_carbon_slimshi.jpg',
  trident: 'gear_trident_tigold_carbon_slimshi.jpg',
  'landing:net': 'gear_landing_silicone_cradle_net_slimshi.jpg',
  'landing:auto': 'gear_landing_swing_lift_carbon_slimshi.jpg',
  net: 'gear_landing_silicone_cradle_net_slimshi.jpg',
  'landing:gaff': 'gear_landing_316_marine_hook_pole_slimshi.jpg',
  gaff: 'gear_landing_316_marine_hook_pole_slimshi.jpg'
};

export function gearCoutureCardUrl(itemKeyOrSpec) {
  if (!itemKeyOrSpec) return null;
  if (typeof itemKeyOrSpec === 'string') {
    const raw = itemKeyOrSpec.trim();
    if (GEAR_COUTURE_MAP[raw]) return `${DIR}${GEAR_COUTURE_MAP[raw]}`;
    const lower = raw.toLowerCase();
    if (GEAR_COUTURE_MAP[lower]) return `${DIR}${GEAR_COUTURE_MAP[lower]}`;
    if (raw.startsWith('gear_')) return stemUrl(raw);
    return null;
  }
  if (typeof itemKeyOrSpec === 'object') {
    const meta = itemKeyOrSpec.meta && typeof itemKeyOrSpec.meta === 'object'
      ? { ...itemKeyOrSpec, ...itemKeyOrSpec.meta }
      : itemKeyOrSpec;
    if (meta.key && GEAR_COUTURE_MAP[meta.key]) {
      return `${DIR}${GEAR_COUTURE_MAP[meta.key]}`;
    }
    const family = String(meta.family || '');
    const mode = String(meta.mode || '');

    if (family === 'rod' || meta.rodSpec || meta.length != null || meta.len != null || meta.powerId || meta.actionId) {
      if (mode === 'tai') {
        const rawLen = Number(meta.length ?? meta.len ?? (meta.rodSpec && meta.rodSpec.length));
        if (Number.isFinite(rawLen) && rawLen > 0) {
          const snapped = [3.6, 4.5, 5.4, 6.3, 7.2].reduce(
            (best, v) => (Math.abs(v - rawLen) < Math.abs(best - rawLen) ? v : best),
            5.4
          );
          const f = GEAR_COUTURE_MAP[`tai:${snapped.toFixed(1)}`];
          if (f) return `${DIR}${f}`;
        }
        return `${DIR}${GEAR_COUTURE_MAP['tai:5.4']}`;
      }
      const act = String(meta.powerId || meta.actionId || meta.power || (meta.rodSpec && meta.rodSpec.actionId) || 'M').toUpperCase();
      if (mode === 'fly') {
        const flyFile = GEAR_COUTURE_MAP[`rod:fly:${act.toLowerCase()}`] || GEAR_COUTURE_MAP[`rod:fly:${act}`] || GEAR_COUTURE_MAP['rod:fly'];
        return `${DIR}${flyFile}`;
      }
      if (mode === 'ice') {
        const iceFile = GEAR_COUTURE_MAP[`rod:ice:${act.toLowerCase()}`] || GEAR_COUTURE_MAP[`rod:ice:${act}`] || GEAR_COUTURE_MAP['rod:ice'];
        return `${DIR}${iceFile}`;
      }
      if (mode === 'sea') {
        const seaFile = GEAR_COUTURE_MAP[`rod:sea:${act}`] || GEAR_COUTURE_MAP['rod:sea:M'];
        return `${DIR}${seaFile}`;
      }
      const lureFile = GEAR_COUTURE_MAP[`rod:lure:${act}`] || GEAR_COUTURE_MAP['rod:lure:M'];
      return `${DIR}${lureFile}`;
    }

    if (family === 'reel' || family === 'line') {
      if (family === 'line' || meta.stage === 'line') {
        const lid = String(meta.lineId || meta.id || '').toLowerCase();
        if (mode === 'fly' || lid === 'wf5f' || lid === 'fly') {
          return `${DIR}${GEAR_COUTURE_MAP['line:fly']}`;
        }
        if (GEAR_COUTURE_MAP[`line:${lid}`]) return `${DIR}${GEAR_COUTURE_MAP[`line:${lid}`]}`;
        const kg = Number(meta.lineStrength || 0);
        if (kg >= 120) return `${DIR}${GEAR_COUTURE_MAP['line:l200']}`;
        if (kg >= 35) return `${DIR}${GEAR_COUTURE_MAP['line:l80']}`;
        if (kg >= 16) return `${DIR}${GEAR_COUTURE_MAP['line:l40']}`;
        if (kg >= 8) return `${DIR}${GEAR_COUTURE_MAP['line:l20']}`;
        if (kg >= 4) return `${DIR}${GEAR_COUTURE_MAP['line:l10']}`;
        return `${DIR}${GEAR_COUTURE_MAP['line:l06']}`;
      }
      const rStyle = String(meta.reelStyle || meta.kind || '').toLowerCase();
      if (mode === 'ice' || rStyle === 'inline') return `${DIR}${GEAR_COUTURE_MAP['reel:ice:inline']}`;
      if (rStyle === 'conv' || mode === 'sea') return `${DIR}${GEAR_COUTURE_MAP['reel:sea:conv']}`;
      if (rStyle === 'fly' || mode === 'fly') return `${DIR}${GEAR_COUTURE_MAP['reel:fly:fly']}`;
      if (rStyle === 'bait') return `${DIR}${GEAR_COUTURE_MAP['reel:lure:bait']}`;
      return `${DIR}${GEAR_COUTURE_MAP['reel:lure:spin']}`;
    }

    if (family === 'float' || (family === 'float-rig' && !meta.preferBareHook)) {
      if (meta.sabiki || String(meta.hookId || '').toLowerCase() === 'sabiki') {
        return `${DIR}${GEAR_COUTURE_MAP['hook:sabiki']}`;
      }
      const skinId = String(meta.skinId || meta.id || 'ry').toLowerCase();
      const f = GEAR_COUTURE_MAP[`float:${skinId}`] || GEAR_COUTURE_MAP['float:ry'];
      return `${DIR}${f}`;
    }

    if (family === 'hook' || family === 'sea-rig' || family === 'ice-rig' || (family === 'float-rig' && meta.preferBareHook)) {
      const hid = String(meta.hookId || meta.id || '').toLowerCase();
      if (meta.sabiki || hid === 'sabiki') return `${DIR}${GEAR_COUTURE_MAP['hook:sabiki']}`;
      if (family === 'sea-rig' || mode === 'sea') return `${DIR}${GEAR_COUTURE_MAP['sea-rig']}`;
      if (family === 'ice-rig' || mode === 'ice') return `${DIR}${GEAR_COUTURE_MAP['ice-rig']}`;
      const directHook = GEAR_COUTURE_MAP[`hook:${mode}:${hid}`];
      if (directHook) return `${DIR}${directHook}`;
      if (hid === 'h12' || hid === 'h30' || hid === 'h1' || (Number(meta.hookMax || 0) >= 12)) {
        return `${DIR}${GEAR_COUTURE_MAP['hook:iseama']}`;
      }
      return `${DIR}${GEAR_COUTURE_MAP['hook:sode']}`;
    }

    if (family === 'fly' || meta.flyId) {
      const fid = String(meta.flyId || meta.id || '').toLowerCase();
      return `${DIR}${GEAR_COUTURE_MAP[`fly:${fid}`] || GEAR_COUTURE_MAP.fly}`;
    }

    if (family === 'lure' || meta.lureId) {
      const lid = String(meta.lureId || meta.id || '').toLowerCase();
      if (lid === 'pencil') {
        return `${DIR}${GEAR_COUTURE_MAP['lure:sea:pencil'] || GEAR_COUTURE_MAP['lure:pencil']}`;
      }
      if (lid === 'sea-popper' || (lid === 'popper' && mode === 'sea')) {
        return `${DIR}${GEAR_COUTURE_MAP['lure:sea:popper']}`;
      }
      if (lid === 'popper') {
        return `${DIR}${GEAR_COUTURE_MAP['lure:popper'] || GEAR_COUTURE_MAP.popper}`;
      }
      if (lid === 'frog' || lid === 'raigyo') {
        return `${DIR}${GEAR_COUTURE_MAP.frog}`;
      }
      if (lid === 'softbait' || lid === 'texas') {
        return `${DIR}${GEAR_COUTURE_MAP.softbait}`;
      }
      if (lid === 'spinner' || lid === 'spoon') {
        return `${DIR}${GEAR_COUTURE_MAP['lure:spinner']}`;
      }
      if (lid === 'vib') {
        return `${DIR}${GEAR_COUTURE_MAP['lure:vib']}`;
      }
      if (lid === 'jig') {
        return `${DIR}${GEAR_COUTURE_MAP['lure:jig']}`;
      }
      return `${DIR}${GEAR_COUTURE_MAP['lure:minnow']}`;
    }

    if (family === 'chum' || meta.baitId === 'chum') {
      return `${DIR}${GEAR_COUTURE_MAP.chum}`;
    }

    if (family === 'market' || meta.market) {
      const mid = String(meta.marketId || meta.baitId || meta.id || '').toLowerCase();
      return `${DIR}${GEAR_COUTURE_MAP[`market:${mid}`] || (mid === 'prawn' ? GEAR_COUTURE_MAP['market:prawn'] : GEAR_COUTURE_MAP.market)}`;
    }

    if (family === 'live-bait' || meta.live || meta.liveId || meta.bucket || meta.baitId === 'bucket') {
      const lv = String(meta.liveId || (meta.baitId !== 'bucket' ? meta.baitId : '') || meta.id || '').toLowerCase();
      if (GEAR_COUTURE_MAP[`live:${lv}`]) return `${DIR}${GEAR_COUTURE_MAP[`live:${lv}`]}`;
      if (lv === 'prawn') return `${DIR}${GEAR_COUTURE_MAP['live:prawn']}`;
      if (lv === 'sardine' || lv === 'horsemackerel' || lv === 'mackerel' || (!lv && mode === 'sea')) {
        return `${DIR}${GEAR_COUTURE_MAP['live:sea']}`;
      }
      return `${DIR}${GEAR_COUTURE_MAP['live:fresh']}`;
    }

    if (family === 'bait' || meta.baitId) {
      const bid = String(meta.baitId || meta.id || '').toLowerCase();
      if (GEAR_COUTURE_MAP[`bait:${bid}`]) {
        return `${DIR}${GEAR_COUTURE_MAP[`bait:${bid}`]}`;
      }
    }

    if (family === 'landing') {
      const lk = String(meta.kind || meta.id || 'auto').toLowerCase();
      const lf = GEAR_COUTURE_MAP[`landing:${lk}`] || GEAR_COUTURE_MAP['landing:auto'];
      return `${DIR}${lf}`;
    }

    if (meta.id && GEAR_COUTURE_MAP[meta.id]) {
      return `${DIR}${GEAR_COUTURE_MAP[meta.id]}`;
    }
  }
  return null;
}

export function kitchenRoomUrl(kitchenKey) {
  if (!kitchenKey) return null;
  const stem = kitchenKey.startsWith('kitchen_room_') ? kitchenKey : `kitchen_room_${kitchenKey}`;
  return stemUrl(stem);
}

const ACADEMY_TOPIC_ALIASES = {
  tai: 'academy_tai_float_tuning',
  float: 'academy_tai_float_tuning',
  tai_float_tuning: 'academy_tai_float_tuning',
  lure: 'academy_lure_water_columns',
  lure_water_columns: 'academy_lure_water_columns',
  sea: 'academy_sea_sonar_layers',
  sonar: 'academy_sea_sonar_layers',
  sea_sonar_layers: 'academy_sea_sonar_layers',
  fly: 'academy_fly_loop_cast',
  fly_loop_cast: 'academy_fly_loop_cast',
  ice: 'academy_ice_hole_underwater',
  ice_hole_underwater: 'academy_ice_hole_underwater',
  pump: 'academy_pump_and_wind',
  fight: 'academy_pump_and_wind',
  pump_and_wind: 'academy_pump_and_wind'
};
export function academyCardUrl(topicKey) {
  if (!topicKey) return null;
  const stem = ACADEMY_TOPIC_ALIASES[topicKey] || (topicKey.startsWith('academy_') ? topicKey : `academy_${topicKey}`);
  return stemUrl(stem);
}

export function dexHeaderUrl(waterType) {
  if (waterType === 'curios' || waterType === 'curio' || waterType === 'medals' || waterType === 'achievements') {
    return DEX_CURIOS_HEADER_URL;
  }
  if (!waterType || waterType === 'naturalist' || waterType === 'all' || waterType === 'scroll' || waterType === 'default') {
    return stemUrl('dex_header_naturalist_scroll');
  }
  if (waterType === 'salt' || waterType === 'saltwater' || waterType === 'sea') {
    return stemUrl('dex_header_saltwater_scroll');
  }
  if (waterType === 'fresh_legacy' || waterType === 'freshwater_scroll') {
    return stemUrl('dex_header_freshwater_scroll');
  }
  if (waterType === 'fresh' || waterType === 'freshwater') {
    return stemUrl('dex_header_naturalist_scroll') || stemUrl('dex_header_freshwater_scroll');
  }
  return stemUrl('dex_header_naturalist_scroll');
}

export function tourneyBannerUrl() {
  return stemUrl('tourney_banner_champion');
}

export function raidMoodUrl() {
  return stemUrl('raid_night_courtyard_mood');
}

export const FISH_SKIN_MAP = {
  carp: 'scale_freshwater_macro_slimshi.jpg',
  pelagic: 'scale_pelagic_silver_slimshi.jpg',
  trout: 'skin_trout_speckled_slimshi.jpg',
  predator: 'skin_bass_pike_olive_slimshi.jpg',
  snapper: 'skin_snapper_red_gold_slimshi.jpg',
  mucus: 'skin_catfish_eel_mucus_slimshi.jpg',
  crab: 'crab_carapace_mottled_slimshi.jpg',
  blackcarp: 'skin_blackcarp_obsidian_slimshi.jpg',
  bream: 'skin_bream_silver_slate_slimshi.jpg',
  burbot: 'skin_burbot_leopard_amber_slimshi.jpg',
  char: 'skin_char_arctic_crimson_slimshi.jpg',
  grasscarp: 'skin_grasscarp_brass_slimshi.jpg',
  grouper: 'skin_grouper_coral_bars_slimshi.jpg',
  marlin: 'skin_marlin_cobalt_bars_slimshi.jpg',
  perch: 'skin_perch_tiger_bars_slimshi.jpg',
  pike: 'skin_pike_spotted_green_slimshi.jpg',
  salmon: 'skin_salmon_silver_atlantic_slimshi.jpg',
  skipjack: 'skin_skipjack_belly_stripes_slimshi.jpg',
  snakehead: 'skin_snakehead_python_slimshi.jpg',
  tilapia: 'skin_tilapia_banded_slimshi.jpg',
  walleye: 'skin_walleye_gold_olive_slimshi.jpg',
  prawn: 'skin_prawn_translucent_amber_slimshi.jpg',
  scallop: 'skin_scallop_ribbed_coral_slimshi.jpg'
};

/* ---------- Vol.6 Pre-Exported Fish Anatomy & Water Micro-Wave Normal Accessors ---------- */
export const FISH_ANATOMY_MAPS = {
  finMembrane: 'fish_fin_membrane_rays_slimshi.jpg',
  operculum: 'fish_operculum_gill_plate_slimshi.jpg',
  mouthPalate: 'fish_mouth_palate_cartilage_slimshi.jpg',
  finCaudalCarp: 'fish_fin_caudal_forked_carp_cutout_slimshi.png',
  finCaudalTrout: 'fish_fin_caudal_speckled_trout_grouper_cutout_slimshi.png',
  finCaudalPelagic: 'fish_fin_caudal_pelagic_lunate_sickle_cutout_slimshi.png',
  finPectoralGossamer: 'fish_fin_pectoral_gossamer_fan_cutout_slimshi.png',
  mouthCyprinid: 'fish_mouth_cyprinid_protrusible_lips_uv_slimshi.jpg',
  mouthPredator: 'fish_mouth_predator_toothed_jaw_gill_uv_slimshi.jpg',
  operculumNacre: 'fish_head_operculum_nacreous_cheek_uv_slimshi.jpg',
  mouthPalateNormal: 'fish_mouth_lips_palate_normal_map_slimshi.jpg',
  irisKoiGold: 'fish_eye_iris_koi_carp_rubygold_slimshi.jpg',
  irisPelagic: 'fish_eye_iris_pelagic_silver_sapphire_slimshi.jpg',
  irisPredator: 'fish_eye_iris_predator_emerald_amber_slimshi.jpg',
  operculumPoresNormal: 'fish_head_operculum_sensory_pores_normal_map_slimshi.jpg'
};

/* Back-lit semi-translucent fin membrane with dichotomous bony rays & clean decontaminated RGBA alpha */
export function fishFinMembraneTex(opts = {}) {
  return customCutoutAlphaTex('fish_fin_membrane_rays', {
    size: 512,
    low: 8,
    high: 36,
    chromaWeight: 0.45,
    translucency: 0.24,
    clampEdge: true,
    fallbackKind: 'fin',
    ...opts
  });
}

/* Pack 17 species fin cutouts: gossamer-rayed RGBA with true black-bg decontamination */
export function fishSpeciesFinCutoutTex(stem, opts = {}) {
  return customCutoutAlphaTex(stem, {
    size: 512,
    low: 6,
    high: 28,
    chromaWeight: 0.42,
    translucency: 0.26,
    clampEdge: true,
    fallbackKind: 'fin',
    ...opts
  });
}

/* Pearlescent guanine fish operculum (gill-plate) bone surface texture & micro-relief */
export function fishOperculumTex({ srgb = true, clampEdge = false } = {}) {
  return customTexRecord(FISH_ANATOMY_MAPS.operculum, { srgb, clampEdge }).tex;
}
export function applyFishOperculumMaterial(mat, { repeat = [1, 1], bumpScale = 0.0012 } = {}) {
  applyCustomMap(mat, 'map', FISH_ANATOMY_MAPS.operculum, { repeat, srgb: true });
  applyCustomMap(mat, 'bumpMap', FISH_ANATOMY_MAPS.operculum, {
    repeat, srgb: false, onApply: (m) => { m.bumpScale = bumpScale; }
  });
  return mat;
}

/* Wet inner-mouth palate cartilage & raspy villiform tooth-pad texture */
export function fishMouthPalateTex({ srgb = true, clampEdge = false } = {}) {
  return customTexRecord(FISH_ANATOMY_MAPS.mouthPalate, { srgb, clampEdge }).tex;
}
export function applyFishMouthPalateMaterial(mat, { repeat = [1, 1], bumpScale = 0.0009 } = {}) {
  applyCustomMap(mat, 'map', FISH_ANATOMY_MAPS.mouthPalate, { repeat, srgb: true });
  applyCustomMap(mat, 'bumpMap', FISH_ANATOMY_MAPS.mouthPalate, {
    repeat, srgb: false, onApply: (m) => { m.bumpScale = bumpScale; }
  });
  return mat;
}

export function customNormalTex(stem, {
  repeat = [1, 1], offset = null, clampEdge = false, clampS = null, clampT = null, wrapS = null, wrapT = null, rotation = 0, center = null
} = {}) {
  const clean = normalizeOptionalStem(stem);
  if (clean && hasOptionalCustomStem(clean) && shouldSkipOptionalHDMaps()) {
    return fallbackNormalTex({ repeat, offset, clampEdge, clampS, clampT, wrapS, wrapT, rotation, center });
  }
  const filename = normalizeCustomFilename(stem);
  const wrapEdgeAll = clampEdge && clampS === null && clampT === null;
  const rec = customTexRecord(filename, { srgb: false, clampEdge: wrapEdgeAll });
  return getSharedVariantTexture(rec, filename, { srgb: false, clampEdge, clampS, clampT, wrapS, wrapT, repeat, offset, rotation, center });
}

/* Seamless tangent-space capillary micro-wave normal map (linear NoColorSpace + RepeatWrapping) */
export function waterMicroWaveNormalTex({ repeat = [1, 1] } = {}) {
  return customNormalTex('water_normal_micro_wave', { repeat, clampEdge: false });
}

/* ---------- Pack K1 ~ K6 3D Culinary, Landing Gear & Water-Edge PBR Helpers ---------- */
export const PACK_K_MAPS = {
  // Pack K1: Cooked fish skins
  cookSkinSteamed: 'cook_skin_steamed_jade_soy_uv_slimshi.jpg',
  cookSkinBraised: 'cook_skin_braised_mahogany_glaze_uv_slimshi.jpg',
  cookSkinPanseared: 'cook_skin_panseared_golden_crisp_uv_slimshi.jpg',
  cookSkinGrilledNormal: 'cook_skin_grilled_spice_blister_normal_map_slimshi.jpg',
  cookFinCrispyAlbedo: 'cook_fin_caudal_crispy_amber_uv_slimshi.jpg',
  cookFinCrispyNormal: 'cook_fin_caudal_crispy_normal_map_slimshi.jpg',
  // Pack K2: Flesh cuts, sashimi & squirrel fish
  cookFleshSashimi: 'cook_flesh_sashimi_translucent_myomere_uv_slimshi.jpg',
  cookFleshSalmon: 'cook_flesh_salmon_trout_marbled_uv_slimshi.jpg',
  cookFilletSquirrel: 'cook_fillet_squirrel_golden_sweet_sour_uv_slimshi.jpg',
  cookCrossSectionWhite: 'cook_crosssection_cooked_white_flake_uv_slimshi.jpg',
  // Pack K3: Toppings, duojiao, kaoyu & silken tofu
  cookPasteDuojiao: 'cook_paste_duojiao_redgreen_garlic_uv_slimshi.jpg',
  cookPasteDuojiaoNormal: 'cook_paste_duojiao_chopped_normal_map_slimshi.jpg',
  cookSauceKaoyu: 'cook_sauce_kaoyu_mala_chili_oil_uv_slimshi.jpg',
  cookTofuSilken: 'cook_tofu_silken_golden_sear_uv_slimshi.jpg',
  // Pack K4: Broths, sauces & crushed ice crystal bed
  cookLiquidMilkySoup: 'cook_liquid_milky_carp_soup_oilbeads_uv_slimshi.jpg',
  cookLiquidAmberSoy: 'cook_liquid_amber_steamed_soy_scallion_oil_uv_slimshi.jpg',
  cookGlazeBraised: 'cook_glaze_braised_caramelized_uv_slimshi.jpg',
  cookGlazeHotOilNormal: 'cook_glaze_hot_oil_meniscus_normal_map_slimshi.jpg',
  cookIceCrushedAlbedo: 'cook_ice_crushed_shaved_crystal_bed_uv_slimshi.jpg',
  cookIceCrushedNormal: 'cook_ice_crushed_crystal_normal_map_slimshi.jpg',
  cookGarnishScallionCutout: 'cook_garnish_scallion_curls_cutout_slimshi.png',
  cookGarnishGingerCutout: 'cook_garnish_ginger_threads_cutout_slimshi.png',
  cookGarnishChiliCutout: 'cook_garnish_chili_rings_cutout_slimshi.png',
  cookGarnishCilantroCutout: 'cook_garnish_cilantro_leaves_cutout_slimshi.png',
  // Pack K5: Knotless clear silicone honeycomb net & Ti-Gold trident
  netSiliconeCutout: 'net_mesh_clear_silicone_honeycomb_cutout_slimshi.png',
  netSiliconeNormal: 'net_mesh_silicone_honeycomb_normal_map_slimshi.jpg',
  tridentProngMetal: 'trident_tigold_fluted_prong_metal_uv_slimshi.jpg',
  tridentCollarKnurlNormal: 'trident_collar_sapphire_diamond_knurl_normal_map_slimshi.jpg',
  // Pack K6: Water-edge foreground micro-textures
  shoreWetCedarAlbedo: 'shore_wet_weathered_cedar_plank_albedo_slimshi.jpg',
  shoreWetCedarNormal: 'shore_wet_weathered_cedar_plank_normal_map_slimshi.jpg',
  shoreWetBluestoneCurb: 'shore_wet_mossy_bluestone_curb_albedo_slimshi.jpg',
  shoreWetStreamCobbleNormal: 'shore_wet_stream_cobble_moss_normal_map_slimshi.jpg'
};

/* Knotless clear-silicone honeycomb landing-net cutout RGBA texture (#000000 decontaminated) */
export function packKSiliconeNetCutoutTex(opts = {}) {
  return customCutoutAlphaTex(PACK_K_MAPS.netSiliconeCutout, {
    size: 512,
    low: 8,
    high: 36,
    chromaWeight: 0.45,
    bgRGB: [0, 0, 0],
    clampEdge: false,
    fallbackKind: 'net',
    ...opts
  });
}

/* Linear tangent-space normal map for tubular silicone honeycomb landing-net strands */
export function packKSiliconeNetNormalTex({ repeat = [1, 1], clampEdge = false, ...rest } = {}) {
  return customNormalTex(PACK_K_MAPS.netSiliconeNormal, { repeat, clampEdge, ...rest });
}

/* Bind Pack K6 weathered wet cedar plank albedo + tangent normal map with 1x1 DataTexture placeholders (zero NewProg) */
export function applyPackK6WetCedarPlank(mat, {
  repeat = [1, 1],
  offset = null,
  normalScale = 0.88,
  onApply = null
} = {}) {
  if (!mat) return mat;
  applyCustomMap(mat, 'map', PACK_K_MAPS.shoreWetCedarAlbedo, {
    repeat,
    offset,
    srgb: true,
    onApply
  });
  if (mat.normalScale) mat.normalScale.set(normalScale, normalScale);
  else mat.normalScale = new THREE.Vector2(normalScale, normalScale);
  applyCustomMap(mat, 'normalMap', PACK_K_MAPS.shoreWetCedarNormal, {
    repeat,
    offset,
    srgb: false
  });
  return mat;
}

/* Bind Pack K6 mossy bluestone water-edge curb albedo (+ optional bump relief) with 1x1 DataTexture placeholders */
export function applyPackK6BluestoneCurb(mat, {
  repeat = [1, 1],
  clampS = null,
  clampT = null,
  bumpScale = 0.012,
  onApply = null
} = {}) {
  if (!mat) return mat;
  applyCustomMap(mat, 'map', PACK_K_MAPS.shoreWetBluestoneCurb, {
    repeat,
    srgb: true,
    clampS,
    clampT,
    onApply
  });
  if (bumpScale > 0) {
    applyCustomMap(mat, 'bumpMap', PACK_K_MAPS.shoreWetBluestoneCurb, {
      repeat,
      srgb: false,
      clampS,
      clampT,
      onApply: (m) => { m.bumpScale = bumpScale; }
    });
  }
  return mat;
}

/* Linear tangent-space normal map for wet mossy stream cobblestones along the waterline bank */
export function packK6StreamCobbleNormalTex({ repeat = [1, 1], clampEdge = false, ...rest } = {}) {
  return customNormalTex(PACK_K_MAPS.shoreWetStreamCobbleNormal, { repeat, clampEdge, ...rest });
}

if (typeof globalThis !== 'undefined') {
  globalThis.registerOptionalCustomStem = registerOptionalCustomStem;
  globalThis.customCutoutAlphaTex = customCutoutAlphaTex;
  globalThis.customCutoutTex = customCutoutTex;
  globalThis.customNormalTex = customNormalTex;
}


