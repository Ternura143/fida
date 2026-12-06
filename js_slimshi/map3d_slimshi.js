/* map3d_slimshi.js — 3D relief sand-table chart & cinematic depth-of-field dive transition.
   Renders the 16 x 9 Qingxi catchment relief inside a burl-rosewood & engraved-brass diorama
   frame using a dedicated lightweight WebGLRenderer, paired 2K albedo + 16-bit-style heightmap
   displacement, real-time animated water normals & coastal surf foam, drifting mountain mist
   billboards, a bobbing offshore cruiser at Harbor, 9 projected Xuan-paper & gilt landmark
   plaques with 3D light beacons, spring-damped orbit/parallax camera, and zero-VRAM cleanup.

   createMap3D({ SPOTS, spotOpen, lang, initialId, onPick })
     -> { el, svg: el, select(id), refresh(), depart(id), dispose() }
*/

import * as THREE from 'three';

const ASSET_DIR = './assets_slimshi/custom_slimshi/';
const TEX_ALBEDO = `${ASSET_DIR}map_3d_relief_albedo_slimshi.jpg`;
const TEX_HEIGHT = `${ASSET_DIR}map_3d_height_bump_slimshi.jpg`;
const TEX_WOOD_BURL = `${ASSET_DIR}wood_burl_reelseat_slimshi.jpg`;
const TEX_WOOD_BASE = `${ASSET_DIR}kitchen_wood_counter_slimshi.jpg`;
const TEX_BRASS = `${ASSET_DIR}brass_vintage_engraved_slimshi.jpg`;

const BOARD_W = 16.0;
const BOARD_D = 9.0;
const SEG_X = 192;
const SEG_Z = 108;

/* Pixel-verified geographic coordinates (u: West->East 0..1, v: North->South 0..1)
   matching map_3d_relief_albedo_slimshi.jpg & map_3d_height_bump_slimshi.jpg 1:1. */
const SPOT_GEO = {
  ice:       { u: 0.102, v: 0.089, elevHint: 0.47, tagZh: '雪峰冰口', tagEn: 'Caldera Ice',   camYaw:  0.09, camPitch: 0.72, camDist: 13.4 },
  stream:    { u: 0.223, v: 0.289, elevHint: 0.36, tagZh: '林涧飞湍', tagEn: 'Alpine Creek',  camYaw:  0.06, camPitch: 0.73, camDist: 13.6 },
  surge:     { u: 0.336, v: 0.328, elevHint: 0.27, tagZh: '幽峡深潭', tagEn: 'Canyon Pool',   camYaw:  0.03, camPitch: 0.71, camDist: 13.3 },
  reservoir: { u: 0.375, v: 0.502, elevHint: 0.28, tagZh: '翠坝平湖', tagEn: 'Emerald Dam',   camYaw:  0.02, camPitch: 0.74, camDist: 13.8 },
  ditch:     { u: 0.482, v: 0.602, elevHint: 0.37, tagZh: '田畴水渠', tagEn: 'Paddy Canal',   camYaw:  0.00, camPitch: 0.75, camDist: 13.8 },
  villa:     { u: 0.624, v: 0.580, elevHint: 0.36, tagZh: '圆苑锦池', tagEn: 'Courtyard Koi', camYaw: -0.03, camPitch: 0.73, camDist: 13.4 },
  neighbor:  { u: 0.592, v: 0.748, elevHint: 0.34, tagZh: '竹院私塘', tagEn: 'Bamboo Pond',   camYaw: -0.02, camPitch: 0.77, camDist: 13.5 },
  coast:     { u: 0.784, v: 0.415, elevHint: 0.44, tagZh: '玄武惊涛', tagEn: 'Basalt Surf',   camYaw: -0.07, camPitch: 0.72, camDist: 13.6 },
  harbor:    { u: 0.908, v: 0.545, elevHint: 0.05, tagZh: '群青远洋', tagEn: 'Pelagic Blue',  camYaw: -0.10, camPitch: 0.71, camDist: 13.8 }
};

/* ---------- pure math helpers ---------- */

const mClamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mLerp = (a, b, t) => a + (b - a) * t;
const mSmooth = (e0, e1, x) => {
  const t = mClamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
const mDamp = (cur, dst, lambda, dt) => cur + (dst - cur) * (1 - Math.exp(-lambda * dt));
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* Analytic fallback heightfield (0..1) used during the initial ~0.08s before the heightmap
   finishes decoding, and smoothly cross-faded into the real 1024x512 heightmap. */
function procHeightJS(u, v) {
  const g1 = 0.54 * Math.exp(-(((u - 0.10) * (u - 0.10)) / 0.032 + ((v - 0.14) * (v - 0.14)) / 0.058));
  const g2 = 0.30 * Math.exp(-(((u - 0.08) * (u - 0.08)) / 0.024 + ((v - 0.46) * (v - 0.46)) / 0.085));
  const plain = 0.37 * (1 - mSmooth(0.68, 0.85, u));
  const caldera = -0.15 * Math.exp(-(((u - 0.102) * (u - 0.102)) + ((v - 0.089) * (v - 0.089))) / 0.0018);
  const basin = -0.11 * Math.exp(-(((u - 0.375) * (u - 0.375)) / 0.0055 + ((v - 0.502) * (v - 0.502)) / 0.013));
  return mClamp(0.03 + plain + g1 + g2 + caldera + basin, 0, 1);
}

/* Shared relief transfer curve (kept 1:1 identical with vertex shader worldYFromH):
   - Deep ocean (h < 0.22): recessed -0.22 .. -0.02
   - Jiangnan plains, canals & Villa courtyard (0.26..0.46): crisp gentle architectural relief
   - Alpine ridges & snow peaks (h > 0.44): dramatic sculptural elevation up to +1.76 units */
function worldYFromHJS(h, u) {
  const seaSink = -0.22 * (1 - mSmooth(0.03, 0.24, h));
  const baseTable = (h - 0.24) * 0.62;
  const mountain = Math.pow(Math.max(0, h - 0.43) / 0.57, 1.32) * 1.54;
  const coastShelf = -0.05 * mSmooth(0.76, 0.90, u);
  return seaSink + baseTable + mountain + coastShelf;
}

/* ---------- optional idle warm-up ---------- */

let warmed = false;
export function warmMap3D() {
  if (warmed || typeof Image === 'undefined') return;
  warmed = true;
  const run = () => {
    for (const src of [TEX_ALBEDO, TEX_HEIGHT, TEX_WOOD_BURL, TEX_WOOD_BASE, TEX_BRASS]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1200 });
  else setTimeout(run, 120);
}

/* ---------- scoped styles (injected once) ---------- */

function ensureMap3DStyles() {
  if (document.getElementById('m3d-style-slimshi')) return;
  const st = document.createElement('style');
  st.id = 'm3d-style-slimshi';
  st.textContent = `
  .m3d-root {
    position: relative;
    flex: 1 1 auto;
    width: 100%;
    height: 100%;
    min-height: 300px;
    min-width: 0;
    border-radius: 3px;
    overflow: hidden;
    background: radial-gradient(ellipse at 50% 44%, #1a292d 0%, #0d1619 72%, #080e10 100%);
    box-shadow:
      0 0 0 1px rgba(185, 138, 60, .34) inset,
      0 14px 40px rgba(0, 0, 0, .42);
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
  }
  .m3d-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    cursor: grab;
    will-change: filter, transform, opacity;
    transition: opacity .18s ease;
  }
  .m3d-root.is-dragging .m3d-canvas { cursor: grabbing; }
  .m3d-root.is-hover-spot .m3d-canvas { cursor: pointer; }

  /* Subtle museum vignette & gilt inner hairline */
  .m3d-vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    box-shadow:
      0 0 0 1px rgba(236, 205, 140, .20) inset,
      0 0 68px rgba(4, 9, 11, .56) inset;
  }
  .m3d-vignette::before {
    content: '';
    position: absolute;
    inset: 8px;
    border: 1px solid rgba(212, 175, 102, .16);
    border-radius: 2px;
    pointer-events: none;
  }

  /* Top-left cartographic title plate */
  .m3d-head {
    position: absolute;
    top: 14px;
    left: 16px;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 13px 7px 9px;
    background: linear-gradient(165deg, rgba(20, 29, 31, .80), rgba(12, 19, 21, .68));
    border: 1px solid rgba(205, 168, 98, .32);
    border-radius: 3px;
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    box-shadow: 0 6px 20px rgba(0, 0, 0, .34);
    pointer-events: none;
  }
  .m3d-seal {
    width: 28px;
    height: 28px;
    border-radius: 3px;
    background: #b3352a;
    box-shadow: 0 0 0 1px rgba(252, 238, 214, .32) inset, 0 2px 8px rgba(179, 53, 42, .45);
    color: #fbf2e1;
    font-family: var(--brush, 'Ma Shan Zheng', 'STKaiti', serif);
    font-size: 16px;
    line-height: 28px;
    text-align: center;
    letter-spacing: .02em;
    flex: none;
  }
  .m3d-head-txt { display: flex; flex-direction: column; gap: 1px; }
  .m3d-head-title {
    font-family: var(--serif, 'Noto Serif SC', Georgia, serif);
    font-size: 13.5px;
    font-weight: 600;
    letter-spacing: .12em;
    color: #f4ebd8;
    text-shadow: 0 1px 3px rgba(0,0,0,.65);
  }
  .m3d-head-sub {
    font-family: var(--serif, 'Noto Serif SC', Georgia, serif);
    font-size: 10.5px;
    letter-spacing: .16em;
    color: rgba(226, 204, 158, .74);
  }

  /* Top-right live brass compass */
  .m3d-compass {
    position: absolute;
    top: 14px;
    right: 16px;
    z-index: 3;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    background: radial-gradient(circle at 38% 34%, rgba(36, 46, 48, .88), rgba(14, 20, 22, .84));
    border: 1px solid rgba(208, 169, 95, .42);
    box-shadow: 0 4px 16px rgba(0, 0, 0, .4), 0 0 0 2px rgba(208, 169, 95, .10) inset;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .m3d-compass svg { width: 38px; height: 38px; display: block; overflow: visible; }
  .m3d-compass-needle { transform-origin: 24px 24px; will-change: transform; }

  /* Bottom-left controls hint & view reset */
  .m3d-foot {
    position: absolute;
    left: 16px;
    bottom: 14px;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 8px;
    pointer-events: none;
  }
  .m3d-hint {
    padding: 5px 11px;
    border-radius: 20px;
    background: rgba(12, 19, 21, .66);
    border: 1px solid rgba(206, 174, 112, .22);
    backdrop-filter: blur(5px);
    -webkit-backdrop-filter: blur(5px);
    color: rgba(240, 232, 214, .78);
    font-family: var(--serif, 'Noto Serif SC', Georgia, serif);
    font-size: 11.5px;
    letter-spacing: .06em;
  }
  .m3d-reset {
    pointer-events: auto;
    padding: 5px 11px;
    border-radius: 20px;
    border: 1px solid rgba(212, 172, 98, .44);
    background: rgba(24, 34, 36, .82);
    color: #f3e4c3;
    font-family: var(--serif, 'Noto Serif SC', Georgia, serif);
    font-size: 11.5px;
    letter-spacing: .06em;
    opacity: 0;
    transform: translateY(4px);
    transition: opacity .22s ease, transform .22s ease, background .16s ease;
  }
  .m3d-reset.is-vis { opacity: 1; transform: translateY(0); }
  .m3d-reset:hover { background: rgba(46, 62, 64, .92); }

  /* Projected Xuan-paper & gilt landmark plaques */
  .m3d-pins {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
    overflow: hidden;
  }
  @keyframes m3dHaloPulse {
    0%, 100% { transform: scale(1); opacity: .68; }
    50% { transform: scale(1.42); opacity: .16; }
  }
  @keyframes m3dSelFloat {
    0%, 100% { transform: translate(-50%, -100%) translateY(0px); }
    50% { transform: translate(-50%, -100%) translateY(-3px); }
  }
  .m3d-pin {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: auto;
    padding: 0;
    border: 0;
    background: none;
    will-change: transform, opacity;
    transition: opacity .22s ease;
  }
  .m3d-pin-card {
    position: relative;
    transform: translate(-50%, -100%);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px 5px 7px;
    border-radius: 3px;
    background: linear-gradient(175deg, rgba(248, 241, 226, .95), rgba(233, 220, 194, .93));
    border: 1px solid rgba(165, 126, 58, .68);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, .65) inset,
      0 0 0 1px rgba(72, 52, 22, .14),
      0 6px 18px rgba(0, 0, 0, .42);
    color: #201f1a;
    white-space: nowrap;
    transition: transform .2s cubic-bezier(.22, 1, .36, 1), box-shadow .2s ease, border-color .2s ease, background .2s ease;
  }
  /* Gilt corner hairline inside Xuan plaque */
  .m3d-pin-card::before {
    content: '';
    position: absolute;
    inset: 2px;
    border: 1px solid rgba(180, 138, 64, .26);
    border-radius: 2px;
    pointer-events: none;
  }
  /* Pointer stem down to 3D beacon */
  .m3d-pin-stem {
    position: absolute;
    left: 50%;
    bottom: -11px;
    width: 1.5px;
    height: 11px;
    transform: translateX(-50%);
    background: linear-gradient(180deg, rgba(214, 172, 92, .92), rgba(214, 172, 92, .15));
    pointer-events: none;
  }
  .m3d-pin-dot {
    position: absolute;
    left: 50%;
    bottom: -14px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    transform: translateX(-50%);
    background: #d8ad56;
    box-shadow: 0 0 8px rgba(230, 188, 98, .85);
    pointer-events: none;
  }

  .m3d-pin:hover .m3d-pin-card,
  .m3d-pin.is-hover .m3d-pin-card {
    transform: translate(-50%, -100%) translateY(-2px) scale(1.04);
    border-color: #d4a24c;
    box-shadow:
      0 1px 0 rgba(255, 255, 255, .8) inset,
      0 0 16px rgba(218, 172, 86, .36),
      0 9px 22px rgba(0, 0, 0, .5);
  }

  /* Badge inside plaque: jade/gold breathing orb (open), vermilion seal (selected), or brass lock (locked) */
  .m3d-badge {
    position: relative;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    flex: none;
  }
  .m3d-pin.is-open .m3d-badge {
    background: radial-gradient(circle at 36% 35%, #49a58d, #235c4e);
    box-shadow: 0 0 0 1px rgba(212, 172, 92, .75), 0 0 8px rgba(62, 168, 140, .45);
  }
  .m3d-pin.is-open .m3d-badge::after {
    content: '';
    position: absolute;
    inset: -3px;
    border-radius: 50%;
    border: 1.2px solid rgba(102, 206, 176, .75);
    animation: m3dHaloPulse 2.6s ease-in-out infinite;
    pointer-events: none;
  }
  .m3d-badge-core {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f8e7bc;
  }

  /* Locked state: antique burnished brass padlock */
  .m3d-pin.is-locked .m3d-pin-card {
    background: linear-gradient(175deg, rgba(228, 220, 204, .86), rgba(208, 198, 178, .84));
    border-color: rgba(138, 112, 68, .52);
    color: #575246;
  }
  .m3d-pin.is-locked .m3d-badge {
    border-radius: 3px;
    background: linear-gradient(160deg, #c99d4e, #7f5c22);
    box-shadow: 0 0 0 1px rgba(255, 232, 182, .45) inset, 0 1px 4px rgba(0, 0, 0, .35);
    color: #fff3d4;
  }
  .m3d-pin.is-locked .m3d-pin-dot {
    background: #9e824c;
    box-shadow: none;
  }
  .m3d-lock-svg { width: 11px; height: 11px; display: block; }

  /* Selected state: vermilion cinnabar & gilt sovereign plaque */
  .m3d-pin.is-sel .m3d-pin-card {
    animation: m3dSelFloat 2.8s ease-in-out infinite;
    padding: 6px 12px 6px 8px;
    background: linear-gradient(175deg, #fcf6e8, #f1e1be);
    border-color: #c83d2e;
    box-shadow:
      0 1px 0 rgba(255, 255, 255, .9) inset,
      0 0 0 1.5px rgba(226, 178, 84, .62),
      0 0 22px rgba(208, 78, 52, .42),
      0 10px 26px rgba(0, 0, 0, .52);
    color: #191712;
  }
  .m3d-pin.is-sel .m3d-badge {
    border-radius: 3px;
    width: 20px;
    height: 20px;
    background: linear-gradient(155deg, #cc3f31, #98241a);
    box-shadow: 0 0 0 1px rgba(255, 236, 206, .5) inset, 0 0 10px rgba(204, 63, 49, .55);
    color: #fdf3e1;
    font-family: var(--brush, 'Ma Shan Zheng', serif);
    font-size: 13px;
  }
  .m3d-pin.is-sel .m3d-badge::after {
    inset: -4px;
    border-radius: 5px;
    border: 1.4px solid rgba(234, 178, 78, .88);
    animation: m3dHaloPulse 1.9s ease-in-out infinite;
  }
  .m3d-pin.is-sel .m3d-pin-stem {
    height: 14px;
    bottom: -14px;
    width: 2px;
    background: linear-gradient(180deg, #e8b85c, #c83d2e);
  }
  .m3d-pin.is-sel .m3d-pin-dot {
    bottom: -17px;
    width: 8px;
    height: 8px;
    background: #f4c668;
    box-shadow: 0 0 0 2px #b3352a, 0 0 12px rgba(244, 198, 104, .95);
  }

  .m3d-pin-txt { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.12; }
  .m3d-pin-name {
    font-family: var(--serif, 'Noto Serif SC', Georgia, serif);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: .04em;
  }
  .m3d-pin.is-sel .m3d-pin-name { font-size: 14px; color: #16140f; }
  .m3d-pin-tag {
    display: none;
    font-family: var(--serif, 'Noto Serif SC', Georgia, serif);
    font-size: 10px;
    letter-spacing: .08em;
    color: #8c5a20;
    margin-top: 2px;
  }
  .m3d-pin.is-sel .m3d-pin-tag { display: block; }

  /* Morning mist & depth-of-field veil during 0.78s depart() dive */
  .m3d-veil {
    position: absolute;
    inset: 0;
    z-index: 5;
    pointer-events: none;
    opacity: 0;
    background:
      radial-gradient(circle at var(--m3d-fx, 50%) var(--m3d-fy, 50%),
        rgba(252, 246, 232, .92) 0%,
        rgba(238, 231, 214, .95) 42%,
        rgba(214, 216, 208, .98) 100%);
    will-change: opacity;
  }

  @media (max-width: 760px) {
    .m3d-head { top: 8px; left: 8px; padding: 5px 9px 5px 7px; gap: 7px; }
    .m3d-head-title { font-size: 12px; }
    .m3d-head-sub { display: none; }
    .m3d-compass { top: 8px; right: 8px; width: 38px; height: 38px; }
    .m3d-compass svg { width: 31px; height: 31px; }
    .m3d-foot { left: 8px; bottom: 8px; }
    .m3d-hint { font-size: 10.5px; padding: 4px 8px; }
    .m3d-pin-card { padding: 4px 8px 4px 6px; gap: 5px; }
    .m3d-pin-name { font-size: 11.5px; }
    .m3d-pin.is-sel .m3d-pin-name { font-size: 12.5px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .m3d-pin.is-open .m3d-badge::after,
    .m3d-pin.is-sel .m3d-pin-card { animation: none !important; }
  }`;
  document.head.append(st);
}

/* ---------- procedural soft mountain mist texture ---------- */

function buildMistTexture() {
  const w = 256, h = 128;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const puffs = [
    [0.50, 0.54, 0.44, 0.36, 0.42],
    [0.31, 0.56, 0.30, 0.28, 0.34],
    [0.69, 0.52, 0.32, 0.30, 0.34],
    [0.20, 0.60, 0.20, 0.20, 0.22],
    [0.81, 0.58, 0.21, 0.20, 0.22],
    [0.46, 0.42, 0.26, 0.24, 0.28],
    [0.58, 0.62, 0.28, 0.22, 0.26]
  ];
  for (const [cx, cy, rx, ry, alpha] of puffs) {
    ctx.save();
    ctx.translate(cx * w, cy * h);
    ctx.scale(rx * w, ry * h);
    const g = ctx.createRadialGradient(0, -0.08, 0.04, 0, 0, 1.0);
    g.addColorStop(0.0, `rgba(255, 252, 244, ${alpha})`);
    g.addColorStop(0.45, `rgba(248, 245, 238, ${(alpha * 0.62).toFixed(3)})`);
    g.addColorStop(0.78, `rgba(236, 238, 236, ${(alpha * 0.20).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(236, 238, 236, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/* ---------- GLSL shaders: terrain relief + animated water + surf foam ---------- */

const GLSL_HEIGHT_COMMON = /* glsl */`
float procHeightGL(float u, float vTop) {
  float g1 = 0.54 * exp(-(((u - 0.10) * (u - 0.10)) / 0.032 + ((vTop - 0.14) * (vTop - 0.14)) / 0.058));
  float g2 = 0.30 * exp(-(((u - 0.08) * (u - 0.08)) / 0.024 + ((vTop - 0.46) * (vTop - 0.46)) / 0.085));
  float plain = 0.37 * (1.0 - smoothstep(0.68, 0.85, u));
  float caldera = -0.15 * exp(-(((u - 0.102) * (u - 0.102)) + ((vTop - 0.089) * (vTop - 0.089))) / 0.0018);
  float basin = -0.11 * exp(-(((u - 0.375) * (u - 0.375)) / 0.0055 + ((vTop - 0.502) * (vTop - 0.502)) / 0.013));
  return clamp(0.03 + plain + g1 + g2 + caldera + basin, 0.0, 1.0);
}

float sampleSmoothH(sampler2D hMap, vec2 uv, float ready) {
  float u = clamp(uv.x, 0.0, 1.0);
  float vTop = clamp(1.0 - uv.y, 0.0, 1.0);
  float ph = procHeightGL(u, vTop);
  if (ready <= 0.001) return ph;
  vec2 tx = vec2(1.0 / 1024.0, 1.0 / 512.0) * 1.45;
  float c = texture2D(hMap, uv).r;
  float n = texture2D(hMap, clamp(uv + vec2(0.0, tx.y), 0.001, 0.999)).r;
  float s = texture2D(hMap, clamp(uv - vec2(0.0, tx.y), 0.001, 0.999)).r;
  float e = texture2D(hMap, clamp(uv + vec2(tx.x, 0.0), 0.001, 0.999)).r;
  float w = texture2D(hMap, clamp(uv - vec2(tx.x, 0.0), 0.001, 0.999)).r;
  float mh = c * 0.40 + (n + s + e + w) * 0.15;
  return mix(ph, mh, ready);
}

float worldYFromH(float h, float u) {
  float seaSink = -0.22 * (1.0 - smoothstep(0.03, 0.24, h));
  float baseTable = (h - 0.24) * 0.62;
  float mountain = pow(max(0.0, h - 0.43) / 0.57, 1.32) * 1.54;
  float coastShelf = -0.05 * smoothstep(0.76, 0.90, u);
  return seaSink + baseTable + mountain + coastShelf;
}
`;

const TERRAIN_VERT = /* glsl */`
uniform sampler2D tHeight;
uniform float uHeightReady;
varying vec2 vUv;
varying vec3 vWorldPos;
varying float vRawH;

${GLSL_HEIGHT_COMMON}

void main() {
  vUv = uv;
  float h = sampleSmoothH(tHeight, uv, uHeightReady);
  vRawH = h;
  vec3 pos = position;
  pos.y += worldYFromH(h, uv.x);
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const TERRAIN_FRAG = /* glsl */`
uniform sampler2D tAlbedo;
uniform sampler2D tHeight;
uniform float uAlbedoReady;
uniform float uHeightReady;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec2 uFocusXZ;
uniform float uFocusBoost;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vRawH;

${GLSL_HEIGHT_COMMON}

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  float u = vUv.x;
  float vTop = 1.0 - vUv.y;
  float h = vRawH;

  /* Fallback mineral-pigment cartographic tint before 2K albedo finishes loading */
  vec3 fallbackCol = mix(vec3(0.04, 0.16, 0.34), vec3(0.24, 0.38, 0.24), smoothstep(0.08, 0.34, h));
  fallbackCol = mix(fallbackCol, vec3(0.36, 0.34, 0.28), smoothstep(0.45, 0.68, h));
  fallbackCol = mix(fallbackCol, vec3(0.88, 0.91, 0.94), smoothstep(0.70, 0.88, h));
  vec3 alb = uAlbedoReady > 0.001
    ? mix(fallbackCol, texture2D(tAlbedo, vUv).rgb, uAlbedoReady)
    : fallbackCol;

  /* Fine relief normal from heightmap finite differences */
  vec2 eps = vec2(1.0 / 768.0, 1.0 / 384.0);
  float hL = worldYFromH(sampleSmoothH(tHeight, clamp(vUv - vec2(eps.x, 0.0), 0.001, 0.999), uHeightReady), max(0.0, u - eps.x));
  float hR = worldYFromH(sampleSmoothH(tHeight, clamp(vUv + vec2(eps.x, 0.0), 0.001, 0.999), uHeightReady), min(1.0, u + eps.x));
  float hD = worldYFromH(sampleSmoothH(tHeight, clamp(vUv - vec2(0.0, eps.y), 0.001, 0.999), uHeightReady), u);
  float hU = worldYFromH(sampleSmoothH(tHeight, clamp(vUv + vec2(0.0, eps.y), 0.001, 0.999), uHeightReady), u);
  float dx = (hR - hL) / (2.0 * eps.x * 16.0);
  float dz = (hD - hU) / (2.0 * eps.y * 9.0);
  vec3 N = normalize(vec3(-dx * 1.18, 1.0, -dz * 1.18));

  /* Detect liquid water vs frozen caldera ice vs dry land */
  float lum = dot(alb, vec3(0.299, 0.587, 0.114));
  float snow = smoothstep(0.60, 0.82, lum) * smoothstep(0.48, 0.68, h);
  float iceCaldera = exp(-(((u - 0.102) * (u - 0.102)) / 0.0022 + ((vTop - 0.089) * (vTop - 0.089)) / 0.0022))
                     * smoothstep(0.04, 0.14, alb.b - alb.r);

  float blueGreenDom = max(alb.b - alb.r, (alb.g - alb.r) * 0.72 + (alb.b - alb.r) * 0.55);
  float seaWater = smoothstep(0.72, 0.80, u) * (1.0 - smoothstep(0.20, 0.44, h) * (1.0 - smoothstep(0.05, 0.18, alb.b - alb.r)));
  float inlandWater = smoothstep(0.032, 0.115, blueGreenDom) * (1.0 - smoothstep(0.37, 0.49, h)) * (1.0 - snow) * (1.0 - iceCaldera * 0.85);
  float waterMask = clamp(max(seaWater, inlandWater), 0.0, 1.0);

  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);

  /* Animated multi-ripple water normal & shoreline surf foam */
  if (waterMask > 0.01) {
    vec2 wp = vWorldPos.xz;
    float w1 = vnoise2(wp * 3.6 + vec2(uTime * 0.42, -uTime * 0.28));
    float w2 = vnoise2(wp * 7.8 + vec2(-uTime * 0.34, uTime * 0.51));
    float w3 = sin(wp.x * 5.2 - uTime * 1.65 + w1 * 2.4) * 0.5 + 0.5;
    vec3 wN = normalize(vec3(
      (w1 - 0.5) * 0.16 + (w2 - 0.5) * 0.10 + (w3 - 0.5) * 0.06,
      1.0,
      (w2 - 0.5) * 0.16 - (w1 - 0.5) * 0.10
    ));
    N = normalize(mix(N, wN, waterMask * 0.86));

    /* Subtle aquatic depth enrichment */
    vec3 deepTint = mix(vec3(0.03, 0.20, 0.19), vec3(0.02, 0.11, 0.28), smoothstep(0.66, 0.86, u));
    alb = mix(alb, mix(alb, deepTint, 0.22), waterMask);
  }

  /* Breathing coastal surf foam along the eastern volcanic reef & shallow turquoise shelf */
  float surfZone = smoothstep(0.71, 0.76, u) * (1.0 - smoothstep(0.87, 0.93, u))
                   * smoothstep(0.04, 0.14, h) * (1.0 - smoothstep(0.30, 0.46, h));
  if (surfZone > 0.005) {
    float nFoam = vnoise2(vWorldPos.xz * 4.2 + vec2(0.0, uTime * 0.22));
    float wavePhase = sin(h * 52.0 + uTime * 2.35 + nFoam * 3.4);
    float pulse = 0.55 + 0.45 * sin(uTime * 1.55 + vWorldPos.z * 0.9);
    float foam = surfZone * smoothstep(0.32, 0.92, wavePhase) * pulse * waterMask;
    alb = mix(alb, vec3(0.93, 0.97, 0.99), clamp(foam * 0.58, 0.0, 0.65));
  }

  /* Warm golden morning-dusk directional sun + cool mountain sky hemisphere + ridge rim */
  float ndl = max(dot(N, sunDir), 0.0);
  float hemi = 0.5 + 0.5 * N.y;
  float valleyCavity = smoothstep(0.10, 0.52, N.y);

  vec3 skyAmb = mix(vec3(0.30, 0.37, 0.44), vec3(0.56, 0.57, 0.54), hemi) * mix(0.78, 1.0, valleyCavity);
  vec3 sunLight = vec3(1.08, 0.93, 0.74) * (0.34 + 0.82 * ndl);

  /* Golden grazing ridge highlight on elevated slopes */
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(0.34, 0.78, h);
  vec3 rimCol = vec3(1.0, 0.80, 0.48) * rim * 0.24;

  vec3 col = alb * (skyAmb * 0.62 + sunLight * 0.72) + rimCol;

  /* Specular sun glint on water & crystalline sheen on frozen caldera lake */
  vec3 H = normalize(sunDir + V);
  if (waterMask > 0.01) {
    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    float specTight = pow(max(dot(N, H), 0.0), 92.0);
    float specSoft = pow(max(dot(N, H), 0.0), 20.0);
    col += vec3(1.0, 0.92, 0.74) * (specTight * 0.72 + specSoft * 0.15) * waterMask;
    col = mix(col, vec3(0.58, 0.74, 0.82), fres * 0.24 * waterMask);
  }
  if (iceCaldera > 0.02) {
    float iceSpec = pow(max(dot(N, H), 0.0), 56.0);
    float sparkle = pow(vnoise2(vWorldPos.xz * 26.0 + uTime * 0.15), 7.0);
    col += vec3(0.78, 0.94, 1.0) * (iceSpec * 0.45 + sparkle * 0.35) * iceCaldera;
  }

  /* Subtle warm lantern/seal illumination around the currently selected fishing spot */
  float dFocus = length(vWorldPos.xz - uFocusXZ);
  float focusHalo = exp(-(dFocus * dFocus) / 1.45) * uFocusBoost;
  col += vec3(0.24, 0.17, 0.07) * focusHalo;

  /* Delicate aerial mountain mist in high valleys & far horizon */
  float distCam = length(cameraPosition - vWorldPos);
  float mist = smoothstep(14.5, 29.0, distCam) * 0.22;
  col = mix(col, vec3(0.76, 0.80, 0.79), mist);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* Geological cross-section skirt shader so elevated NW peaks & eastern ocean meet the
   rosewood tray cleanly with zero gaps from any orbit angle. */
const SKIRT_VERT = /* glsl */`
uniform sampler2D tHeight;
uniform float uHeightReady;
attribute float aTop;
varying vec2 vUv;
varying float vTop;
varying float vRawH;
varying vec3 vNormalW;

${GLSL_HEIGHT_COMMON}

void main() {
  vUv = uv;
  vTop = aTop;
  float h = sampleSmoothH(tHeight, uv, uHeightReady);
  vRawH = h;
  vec3 pos = position;
  if (aTop > 0.5) {
    pos.y = worldYFromH(h, uv.x) + 0.004;
  } else {
    pos.y = -0.42;
  }
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const SKIRT_FRAG = /* glsl */`
varying vec2 vUv;
varying float vTop;
varying float vRawH;
varying vec3 vNormalW;

void main() {
  float shade = 0.62 + 0.38 * abs(dot(vNormalW, normalize(vec3(-0.55, 0.5, 0.65))));
  float strata = 0.90 + 0.10 * sin(vTop * 22.0 + vUv.x * 9.0);
  vec3 rock = mix(vec3(0.11, 0.10, 0.09), vec3(0.24, 0.21, 0.18), vTop) * strata;
  /* Eastern ocean cross-section gets a deep sapphire water-table slice */
  float isSeaEdge = smoothstep(0.76, 0.88, vUv.x) * (1.0 - smoothstep(0.08, 0.28, vRawH));
  vec3 seaSlice = mix(vec3(0.02, 0.08, 0.18), vec3(0.05, 0.24, 0.38), vTop);
  vec3 col = mix(rock, seaSlice, isSeaEdge) * shade;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/* Additive vertical light beacon shader for the 9 fishing spots */
const BEACON_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BEACON_FRAG = /* glsl */`
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uAlpha;
uniform float uTime;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float edgeSoft = pow(abs(dot(normalize(vN), normalize(vV))), 0.85);
  float vFade = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.65);
  float shimmer = 0.86 + 0.14 * sin(vUv.y * 18.0 - uTime * 3.4);
  vec3 col = mix(uColorA, uColorB, vUv.y) * shimmer;
  gl_FragColor = vec4(col, vFade * edgeSoft * uAlpha);
}
`;

/* ---------- geometry builders ---------- */

function buildSkirtGeometry() {
  const cols = (SEG_X + SEG_Z) * 2;
  const vCount = (cols + 4) * 2;
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const aTop = new Float32Array(vCount);
  const indices = [];

  let vi = 0;
  const addEdge = (steps, sampleFn, nx, nz) => {
    const startVi = vi;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [x, z, u, v] = sampleFn(t);
      for (let row = 0; row < 2; row++) {
        positions[vi * 3] = x;
        positions[vi * 3 + 1] = row === 0 ? 0 : -0.42;
        positions[vi * 3 + 2] = z;
        normals[vi * 3] = nx;
        normals[vi * 3 + 1] = 0;
        normals[vi * 3 + 2] = nz;
        uvs[vi * 2] = u;
        uvs[vi * 2 + 1] = v;
        aTop[vi] = row === 0 ? 1 : 0;
        vi++;
      }
    }
    for (let i = 0; i < steps; i++) {
      const a = startVi + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, c, b, d);
    }
  };

  const hw = BOARD_W * 0.5, hd = BOARD_D * 0.5;
  // South front (+Z, vTop = 1 -> uv.y = 0)
  addEdge(SEG_X, (t) => [-hw + t * BOARD_W, hd, t, 0], 0, 1);
  // East right (+X, u = 1)
  addEdge(SEG_Z, (t) => [hw, hd - t * BOARD_D, 1, t], 1, 0);
  // North back (-Z, vTop = 0 -> uv.y = 1)
  addEdge(SEG_X, (t) => [hw - t * BOARD_W, -hd, 1 - t, 1], 0, -1);
  // West left (-X, u = 0)
  addEdge(SEG_Z, (t) => [-hw, -hd + t * BOARD_D, 0, 1 - t], -1, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aTop', new THREE.BufferAttribute(aTop, 1));
  geo.setIndex(indices);
  return geo;
}

/* Build the burl-rosewood & vintage-brass museum sand-table frame */
function buildSandboxFrame(woodBurlTex, woodBaseTex, brassTex) {
  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3a24,
    map: woodBurlTex,
    roughness: 0.36,
    metalness: 0.06
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x3b2115,
    map: woodBaseTex,
    roughness: 0.52,
    metalness: 0.05
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad5b,
    map: brassTex,
    roughness: 0.28,
    metalness: 0.84
  });

  const rimW = 0.52;
  const rimH = 0.64;
  const rimY = -0.10;
  const hw = BOARD_W * 0.5;
  const hd = BOARD_D * 0.5;

  // 4 outer rosewood rails
  const nsGeo = new THREE.BoxGeometry(BOARD_W + rimW * 2, rimH, rimW);
  const ewGeo = new THREE.BoxGeometry(rimW, rimH, BOARD_D);

  const northRail = new THREE.Mesh(nsGeo, woodMat);
  northRail.position.set(0, rimY, -(hd + rimW * 0.5));
  const southRail = new THREE.Mesh(nsGeo, woodMat);
  southRail.position.set(0, rimY, hd + rimW * 0.5);
  const westRail = new THREE.Mesh(ewGeo, woodMat);
  westRail.position.set(-(hw + rimW * 0.5), rimY, 0);
  const eastRail = new THREE.Mesh(ewGeo, woodMat);
  eastRail.position.set(hw + rimW * 0.5, rimY, 0);
  group.add(northRail, southRail, westRail, eastRail);

  // Stepped dark walnut base plinth + floor tray
  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_W + rimW * 2 + 0.36, 0.28, BOARD_D + rimW * 2 + 0.36),
    plinthMat
  );
  baseSlab.position.set(0, -0.52, 0);
  group.add(baseSlab);

  // Thin inner inlaid brass fillet framing the 16 x 9 terrain opening
  const trimT = 0.055, trimH = 0.06, trimY = 0.225;
  const trimNS = new THREE.BoxGeometry(BOARD_W + trimT * 2, trimH, trimT);
  const trimEW = new THREE.BoxGeometry(trimT, trimH, BOARD_D);
  const tN = new THREE.Mesh(trimNS, brassMat); tN.position.set(0, trimY, -(hd + trimT * 0.5));
  const tS = new THREE.Mesh(trimNS, brassMat); tS.position.set(0, trimY, hd + trimT * 0.5);
  const tW = new THREE.Mesh(trimEW, brassMat); tW.position.set(-(hw + trimT * 0.5), trimY, 0);
  const tE = new THREE.Mesh(trimEW, brassMat); tE.position.set(hw + trimT * 0.5, trimY, 0);
  group.add(tN, tS, tW, tE);

  // 4 engraved L-shaped vintage brass corner brackets + decorative rivets
  const armLen = 1.28, armThick = 0.58, armCapH = 0.065;
  const armXGeo = new THREE.BoxGeometry(armLen, armCapH, armThick);
  const armZGeo = new THREE.BoxGeometry(armThick, armCapH, armLen);
  const cornerPostGeo = new THREE.BoxGeometry(0.12, rimH + 0.05, 0.12);
  const rivetGeo = new THREE.SphereGeometry(0.032, 8, 6);

  const corners = [
    [-1, -1], [1, -1], [-1, 1], [1, 1]
  ];
  for (const [sx, sz] of corners) {
    const cx = sx * (hw + rimW);
    const cz = sz * (hd + rimW);

    const ax = new THREE.Mesh(armXGeo, brassMat);
    ax.position.set(cx - sx * (armLen * 0.5 - 0.03), 0.232, cz - sz * (armThick * 0.5 - 0.03));

    const az = new THREE.Mesh(armZGeo, brassMat);
    az.position.set(cx - sx * (armThick * 0.5 - 0.03), 0.232, cz - sz * (armLen * 0.5 - 0.03));

    const post = new THREE.Mesh(cornerPostGeo, brassMat);
    post.position.set(cx, rimY + 0.01, cz);

    const rv1 = new THREE.Mesh(rivetGeo, brassMat);
    rv1.position.set(cx - sx * (armLen - 0.18), 0.265, cz - sz * 0.26);
    const rv2 = new THREE.Mesh(rivetGeo, brassMat);
    rv2.position.set(cx - sx * 0.26, 0.265, cz - sz * (armLen - 0.18));

    group.add(ax, az, post, rv1, rv2);
  }

  // Front brass nameplate centered on the South rail
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.20, 0.06), brassMat);
  plate.position.set(0, -0.06, hd + rimW + 0.02);
  group.add(plate);

  return group;
}

/* Build the miniature white offshore sportfishing boat at Harbor */
function buildHarborBoat() {
  const root = new THREE.Group();
  const hullWhite = new THREE.MeshStandardMaterial({ color: 0xf6f5ef, roughness: 0.28, metalness: 0.08 });
  const stripeRed = new THREE.MeshStandardMaterial({ color: 0xb3352a, roughness: 0.42, metalness: 0.08 });
  const deckTeak = new THREE.MeshStandardMaterial({ color: 0xa67244, roughness: 0.62, metalness: 0.04 });
  const glassDark = new THREE.MeshStandardMaterial({ color: 0x182b38, roughness: 0.12, metalness: 0.65 });
  const mastBrass = new THREE.MeshStandardMaterial({ color: 0xd8b164, roughness: 0.3, metalness: 0.8 });

  // Tapered cruiser hull
  const hullGeo = new THREE.CylinderGeometry(0.11, 0.075, 0.52, 10);
  hullGeo.rotateZ(Math.PI * 0.5);
  hullGeo.scale(1.0, 0.52, 0.68);
  const hull = new THREE.Mesh(hullGeo, hullWhite);
  hull.position.y = 0.035;

  // Bow flare cone
  const bowGeo = new THREE.ConeGeometry(0.082, 0.22, 8);
  bowGeo.rotateZ(-Math.PI * 0.5);
  bowGeo.scale(1.0, 0.58, 0.85);
  const bow = new THREE.Mesh(bowGeo, hullWhite);
  bow.position.set(0.30, 0.048, 0);

  // Waterline vermilion stripe
  const wl = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.022, 0.145), stripeRed);
  wl.position.set(0.02, 0.014, 0);

  // Teak aft cockpit deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.125), deckTeak);
  deck.position.set(-0.02, 0.068, 0);

  // Cabin + bridge windshield
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.095, 0.105), hullWhite);
  cabin.position.set(0.05, 0.115, 0);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.11), glassDark);
  glass.position.set(0.125, 0.126, 0);

  // Tuna tower mast & twin outrigger rods
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.22, 6), mastBrass);
  mast.position.set(0.04, 0.22, 0);

  const rodGeo = new THREE.CylinderGeometry(0.004, 0.006, 0.24, 5);
  const rodL = new THREE.Mesh(rodGeo, mastBrass);
  rodL.position.set(-0.06, 0.17, 0.07);
  rodL.rotation.set(0.48, 0, 0.55);
  const rodR = new THREE.Mesh(rodGeo, mastBrass);
  rodR.position.set(-0.06, 0.17, -0.07);
  rodR.rotation.set(-0.48, 0, 0.55);

  // Subtle white sea-wake ring beneath hull
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xdff4ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const wake = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.25, 24), wakeMat);
  wake.rotation.x = -Math.PI * 0.5;
  wake.scale.set(1.55, 0.72, 1);
  wake.position.set(-0.03, 0.008, 0);

  const ship = new THREE.Group();
  ship.add(hull, bow, wl, deck, cabin, glass, mast, rodL, rodR);
  root.add(ship, wake);
  root.rotation.y = -0.42; // angled gracefully toward the open horizon
  root.scale.setScalar(1.22);
  return { root, ship, wake, wakeMat };
}

/* ---------- main factory ---------- */

export function createMap3D({
  SPOTS = [],
  spotOpen = () => true,
  lang = 'zh',
  initialId = 'reservoir',
  onPick = () => {}
} = {}) {
  ensureMap3DStyles();

  const isZh = lang !== 'en';
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- DOM tree ---------- */
  const el = document.createElement('div');
  el.className = 'm3d-root';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', isZh ? '青溪山海 3D 沙盘地图' : 'Qingxi 3D Sand-Table Map');

  const canvas = document.createElement('canvas');
  canvas.className = 'm3d-canvas';

  const vignette = document.createElement('div');
  vignette.className = 'm3d-vignette';

  const head = document.createElement('div');
  head.className = 'm3d-head';
  head.innerHTML = `
    <div class="m3d-seal" aria-hidden="true">山</div>
    <div class="m3d-head-txt">
      <div class="m3d-head-title">${isZh ? '青溪山海 · 立体沙盘' : 'QINGXI 3D RELIEF DIORAMA'}</div>
      <div class="m3d-head-sub">${isZh ? '九大水域实测高程模型' : 'SURVEYED HYPSOMETRIC BASIN'}</div>
    </div>`;

  const compass = document.createElement('div');
  compass.className = 'm3d-compass';
  compass.setAttribute('aria-hidden', 'true');
  compass.innerHTML = `
    <svg viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(218,178,102,.38)" stroke-width="1"/>
      <path d="M24 5v4M24 39v4M5 24h4M39 24h4" stroke="rgba(218,178,102,.55)" stroke-width="1.1"/>
      <g class="m3d-compass-needle">
        <polygon points="24,8 27.2,24 24,21.5 20.8,24" fill="#d34737"/>
        <polygon points="24,40 27.2,24 24,26.5 20.8,24" fill="#e5c888"/>
        <circle cx="24" cy="24" r="2.3" fill="#f9ecd0" stroke="#785620" stroke-width="1"/>
        <text x="24" y="6.8" text-anchor="middle" font-size="5.5" font-weight="700" fill="#f5dfb2" font-family="Georgia, serif">${isZh ? '北' : 'N'}</text>
      </g>
    </svg>`;
  const compassNeedle = compass.querySelector('.m3d-compass-needle');

  const pinsLayer = document.createElement('div');
  pinsLayer.className = 'm3d-pins';

  const foot = document.createElement('div');
  foot.className = 'm3d-foot';
  const hintEl = document.createElement('div');
  hintEl.className = 'm3d-hint';
  hintEl.textContent = isZh
    ? '拖拽环视 · 滚轮缩放 · 点击地标选钓位'
    : 'Drag to orbit · Scroll to zoom · Click landmark';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'm3d-reset';
  resetBtn.textContent = isZh ? '复位视角' : 'Reset View';
  foot.append(hintEl, resetBtn);

  const veil = document.createElement('div');
  veil.className = 'm3d-veil';

  el.append(canvas, vignette, pinsLayer, head, compass, foot, veil);

  /* ---------- Dedicated WebGLRenderer & resource registry ---------- */
  const ownedTextures = new Set();
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x0f181b, 1);
  } catch (_) {
    renderer = null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.25, 80);

  // Warm museum gallery lighting for the rosewood frame, brass brackets, 3D markers & boat
  const hemiLight = new THREE.HemisphereLight(0xfaf0dc, 0x263438, 1.35);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xffe7bd, 2.25);
  sunLight.position.set(-7.8, 10.2, 7.6);
  scene.add(sunLight);
  const rimLight = new THREE.DirectionalLight(0x8ec4d8, 0.72);
  rimLight.position.set(8.5, 5.5, -7.0);
  scene.add(rimLight);

  /* ---------- Isolated texture loader (100% disposed with sand table) ---------- */
  const texLoader = new THREE.TextureLoader();
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4) : 4;

  const trackTex = (t) => {
    if (t) ownedTextures.add(t);
    return t;
  };

  function loadDedicatedTex(url, { srgb = true, repeat = null, onDone = null } = {}) {
    const tex = trackTex(texLoader.load(url, (loaded) => {
      loaded.needsUpdate = true;
      if (onDone) onDone(loaded);
    }));
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    if (repeat) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat[0], repeat[1]);
    } else {
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    return tex;
  }

  /* CPU heightmap sampler (256 x 128 Float32Array extracted once when heightmap arrives)
     so 3D spot anchors, ripples, beacons, and boat track true displaced terrain height. */
  const H_GW = 256, H_GH = 128;
  let cpuHeightGrid = null;
  let albedoFadeTarget = 0;
  let heightFadeTarget = 0;
  let albedoFade = 0;
  let heightFade = 0;

  const albedoTex = loadDedicatedTex(TEX_ALBEDO, {
    srgb: true,
    onDone: () => { albedoFadeTarget = 1; }
  });
  const heightTex = loadDedicatedTex(TEX_HEIGHT, {
    srgb: false,
    onDone: (tex) => {
      heightFadeTarget = 1;
      try {
        const img = tex.image;
        if (img && img.width) {
          const cv = document.createElement('canvas');
          cv.width = H_GW; cv.height = H_GH;
          const g = cv.getContext('2d', { willReadFrequently: true });
          g.drawImage(img, 0, 0, H_GW, H_GH);
          const data = g.getImageData(0, 0, H_GW, H_GH).data;
          const grid = new Float32Array(H_GW * H_GH);
          for (let i = 0; i < H_GW * H_GH; i++) grid[i] = data[i * 4] / 255;
          cpuHeightGrid = grid;
          cv.width = cv.height = 1;
        }
      } catch (_) { /* fallback stays active */ }
    }
  });
  const woodBurlTex = loadDedicatedTex(TEX_WOOD_BURL, { srgb: true, repeat: [3, 1] });
  const woodBaseTex = loadDedicatedTex(TEX_WOOD_BASE, { srgb: true, repeat: [2, 2] });
  const brassTex = loadDedicatedTex(TEX_BRASS, { srgb: true, repeat: [2, 2] });
  const mistTex = trackTex(buildMistTexture());

  function sampleHeightCPU(u, vTop) {
    const cu = mClamp(u, 0, 1);
    const cv = mClamp(vTop, 0, 1);
    const ph = procHeightJS(cu, cv);
    if (!cpuHeightGrid || heightFade <= 0.001) return ph;

    const fx = cu * (H_GW - 1);
    const fy = cv * (H_GH - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const x1 = Math.min(H_GW - 1, x0 + 1), y1 = Math.min(H_GH - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0;
    const h00 = cpuHeightGrid[y0 * H_GW + x0];
    const h10 = cpuHeightGrid[y0 * H_GW + x1];
    const h01 = cpuHeightGrid[y1 * H_GW + x0];
    const h11 = cpuHeightGrid[y1 * H_GW + x1];
    const mh = mLerp(mLerp(h00, h10, tx), mLerp(h01, h11, tx), ty);
    return mLerp(ph, mh, heightFade);
  }

  function sampleWorldYCPU(u, vTop) {
    // 5-tap smooth matching vertex shader kernel
    const du = 1.45 / 1024, dv = 1.45 / 512;
    const c = sampleHeightCPU(u, vTop);
    const n = sampleHeightCPU(u, vTop - dv);
    const s = sampleHeightCPU(u, vTop + dv);
    const e = sampleHeightCPU(u + du, vTop);
    const w = sampleHeightCPU(u - du, vTop);
    return worldYFromHJS(c * 0.4 + (n + s + e + w) * 0.15, u);
  }

  /* ---------- 16 x 9 Relief Mesh (192 x 108 subdivisions) + Strata Skirt + Frame ---------- */
  const dioramaGroup = new THREE.Group();
  scene.add(dioramaGroup);

  const terrainUniforms = {
    tAlbedo: { value: albedoTex },
    tHeight: { value: heightTex },
    uAlbedoReady: { value: 0 },
    uHeightReady: { value: 0 },
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.52, 0.68, 0.51).normalize() },
    uFocusXZ: { value: new THREE.Vector2(-2.0, 0.02) },
    uFocusBoost: { value: 1.0 }
  };

  const terrainGeo = new THREE.PlaneGeometry(BOARD_W, BOARD_D, SEG_X, SEG_Z);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: terrainUniforms,
    vertexShader: TERRAIN_VERT,
    fragmentShader: TERRAIN_FRAG
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  dioramaGroup.add(terrainMesh);

  const skirtGeo = buildSkirtGeometry();
  const skirtMat = new THREE.ShaderMaterial({
    uniforms: {
      tHeight: terrainUniforms.tHeight,
      uHeightReady: terrainUniforms.uHeightReady
    },
    vertexShader: SKIRT_VERT,
    fragmentShader: SKIRT_FRAG,
    side: THREE.DoubleSide
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  dioramaGroup.add(skirtMesh);

  const frameGroup = buildSandboxFrame(woodBurlTex, woodBaseTex, brassTex);
  dioramaGroup.add(frameGroup);

  /* Soft dark contact shadow plane underneath the plinth */
  const tableFloorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1214,
    roughness: 0.92,
    metalness: 0.05
  });
  const tableFloor = new THREE.Mesh(new THREE.PlaneGeometry(42, 30), tableFloorMat);
  tableFloor.rotation.x = -Math.PI * 0.5;
  tableFloor.position.y = -0.68;
  scene.add(tableFloor);

  /* ---------- Drifting Mountain Mist Billboards ---------- */
  const mistClouds = [];
  const mistConfigs = [
    { x: -6.1, y: 1.72, z: -3.2, sx: 3.4, sy: 1.25, spd: 0.14, op: 0.44, ph: 0.2 },
    { x: -4.2, y: 1.48, z: -1.6, sx: 3.1, sy: 1.15, spd: 0.18, op: 0.38, ph: 1.5 },
    { x: -2.4, y: 1.22, z: -0.2, sx: 3.6, sy: 1.30, spd: 0.15, op: 0.34, ph: 2.8 },
    { x: -5.4, y: 1.56, z:  0.9, sx: 2.8, sy: 1.05, spd: 0.12, op: 0.32, ph: 4.1 },
    { x:  0.8, y: 1.16, z: -2.2, sx: 3.2, sy: 1.12, spd: 0.19, op: 0.26, ph: 5.0 },
    { x:  3.6, y: 1.24, z: -1.1, sx: 2.9, sy: 1.04, spd: 0.16, op: 0.28, ph: 3.4 },
    { x: -1.2, y: 1.36, z: -2.9, sx: 3.3, sy: 1.18, spd: 0.13, op: 0.35, ph: 0.9 },
    { x:  5.2, y: 1.12, z:  1.4, sx: 2.7, sy: 0.96, spd: 0.17, op: 0.22, ph: 2.1 }
  ];
  const mistPlaneGeo = new THREE.PlaneGeometry(1, 1);
  for (const cfg of mistConfigs) {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      transparent: true,
      opacity: cfg.op,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    const mesh = new THREE.Mesh(mistPlaneGeo, mat);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    mesh.scale.set(cfg.sx, cfg.sy, 1);
    mesh.renderOrder = 4;
    dioramaGroup.add(mesh);
    mistClouds.push({ mesh, mat, ...cfg });
  }

  /* ---------- Miniature Bobbing Boat at Harbor ---------- */
  const harborGeo = SPOT_GEO.harbor;
  const harborBoat = buildHarborBoat();
  const boatU = harborGeo.u - 0.022;
  const boatV = harborGeo.v - 0.045;
  const boatWX = (boatU - 0.5) * BOARD_W;
  const boatWZ = (boatV - 0.5) * BOARD_D;
  harborBoat.root.position.set(boatWX, -0.18, boatWZ);
  dioramaGroup.add(harborBoat.root);

  /* ---------- 9 Fishing Spot 3D Beacons & Projected DOM Plaques ---------- */
  const lockSvgMarkup = `
    <svg class="m3d-lock-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3.5" y="7.2" width="9" height="6.8" rx="1.4" fill="rgba(40,26,8,.28)"/>
      <path d="M5.4 7.2V5.1a2.6 2.6 0 0 1 5.2 0v2.1"/>
      <circle cx="8" cy="10.6" r=".9" fill="currentColor" stroke="none"/>
    </svg>`;

  const baseDiscGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.045, 24);
  const coreOrbGeo = new THREE.OctahedronGeometry(0.085, 0);
  const rippleGeo = new THREE.RingGeometry(0.20, 0.265, 32);
  rippleGeo.rotateX(-Math.PI * 0.5);
  const pillarGeo = new THREE.CylinderGeometry(0.055, 0.145, 1.55, 20, 1, true);
  pillarGeo.translate(0, 0.775, 0);
  const hitGeo = new THREE.CylinderGeometry(0.46, 0.52, 1.45, 12);
  hitGeo.translate(0, 0.55, 0);
  const hitInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });

  const hitMeshes = [];
  const spotRecords = new Map();

  // Also allow clicking the boat to select harbor
  const boatHit = new THREE.Mesh(hitGeo, hitInvisibleMat);
  boatHit.position.set(boatWX, -0.18, boatWZ);
  boatHit.userData.spotId = 'harbor';
  dioramaGroup.add(boatHit);
  hitMeshes.push(boatHit);

  for (const sp of SPOTS) {
    const geoInfo = SPOT_GEO[sp.id] || {
      u: mClamp((sp.map ? sp.map[0] : 50) / 100, 0.06, 0.94),
      v: mClamp((sp.map ? sp.map[1] : 50) / 100, 0.08, 0.92),
      elevHint: 0.34,
      tagZh: '垂钓水域',
      tagEn: 'Angling Swim',
      camYaw: 0,
      camPitch: 0.74,
      camDist: 13.8
    };
    const wx = (geoInfo.u - 0.5) * BOARD_W;
    const wz = (geoInfo.v - 0.5) * BOARD_D;
    const wy = sampleWorldYCPU(geoInfo.u, geoInfo.v);

    const anchor = new THREE.Group();
    anchor.position.set(wx, wy, wz);
    dioramaGroup.add(anchor);

    const discMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44c,
      roughness: 0.3,
      metalness: 0.78,
      emissive: new THREE.Color(0x281808),
      emissiveIntensity: 0.35
    });
    const disc = new THREE.Mesh(baseDiscGeo, discMat);
    disc.position.y = 0.025;
    anchor.add(disc);

    const finialMat = new THREE.MeshStandardMaterial({
      color: 0xfbe2a2,
      roughness: 0.2,
      metalness: 0.4,
      emissive: new THREE.Color(0xc84532),
      emissiveIntensity: 0.6
    });
    const finial = new THREE.Mesh(coreOrbGeo, finialMat);
    finial.position.y = 0.24;
    anchor.add(finial);

    const ripMat1 = new THREE.MeshBasicMaterial({
      color: 0x62d6b4,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const ripMat2 = new THREE.MeshBasicMaterial({
      color: 0xf4c466,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const rip1 = new THREE.Mesh(rippleGeo, ripMat1);
    const rip2 = new THREE.Mesh(rippleGeo, ripMat2);
    rip1.position.y = 0.032;
    rip2.position.y = 0.036;
    rip1.renderOrder = 2;
    rip2.renderOrder = 2;
    anchor.add(rip1, rip2);

    const beaconMat = new THREE.ShaderMaterial({
      uniforms: {
        uColorA: { value: new THREE.Color(0xd8432e) },
        uColorB: { value: new THREE.Color(0xf8cf78) },
        uAlpha: { value: 0.18 },
        uTime: { value: 0 }
      },
      vertexShader: BEACON_VERT,
      fragmentShader: BEACON_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const pillar = new THREE.Mesh(pillarGeo, beaconMat);
    pillar.position.y = 0.02;
    pillar.renderOrder = 3;
    anchor.add(pillar);

    const hit = new THREE.Mesh(hitGeo, hitInvisibleMat);
    hit.userData.spotId = sp.id;
    anchor.add(hit);
    hitMeshes.push(hit);

    // Build projected Xuan-paper DOM plaque
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'm3d-pin';
    btn.dataset.spot = sp.id;

    const card = document.createElement('div');
    card.className = 'm3d-pin-card';

    const badge = document.createElement('span');
    badge.className = 'm3d-badge';

    const txtWrap = document.createElement('span');
    txtWrap.className = 'm3d-pin-txt';
    const nameEl = document.createElement('span');
    nameEl.className = 'm3d-pin-name';
    nameEl.textContent = isZh ? sp.zh : sp.en;
    const tagEl = document.createElement('span');
    tagEl.className = 'm3d-pin-tag';
    tagEl.textContent = isZh ? geoInfo.tagZh : geoInfo.tagEn;
    txtWrap.append(nameEl, tagEl);

    const stem = document.createElement('i');
    stem.className = 'm3d-pin-stem';
    const dot = document.createElement('i');
    dot.className = 'm3d-pin-dot';

    card.append(badge, txtWrap, stem, dot);
    btn.append(card);
    pinsLayer.append(btn);

    const rec = {
      id: sp.id,
      sp,
      geoInfo,
      wx,
      wy,
      wz,
      open: false,
      anchor,
      disc,
      discMat,
      finial,
      finialMat,
      rip1,
      rip2,
      ripMat1,
      ripMat2,
      pillar,
      beaconMat,
      pillarScale: 0.25,
      departPing: 0,
      btn,
      badge,
      sx: 0,
      sy: 0,
      ndcZ: 0
    };

    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (departing || disposed) return;
      triggerPick(sp.id);
    });
    btn.addEventListener('pointerenter', () => {
      hoveredId = sp.id;
      btn.classList.add('is-hover');
    });
    btn.addEventListener('pointerleave', () => {
      if (hoveredId === sp.id) hoveredId = null;
      btn.classList.remove('is-hover');
    });

    spotRecords.set(sp.id, rec);
  }

  /* ---------- Camera state & spring-damped controls ---------- */
  let selectedId = spotRecords.has(initialId)
    ? initialId
    : (SPOTS[0] ? SPOTS[0].id : 'reservoir');
  let hoveredId = null;
  let departing = false;
  let disposed = false;
  let everMounted = false;

  let viewW = 960;
  let viewH = 620;
  let aspectScale = 1.0;

  const camCtrl = {
    // Current smoothed state
    fx: 0, fy: 0.15, fz: 0.15,
    yaw: 0,
    pitch: 0.78,
    dist: 15.2,
    // Target from selected spot
    tfx: 0, tfy: 0.15, tfz: 0.15,
    tyaw: 0,
    tpitch: 0.74,
    tdist: 13.8,
    // User interactive offsets (drag orbit + wheel zoom + hover parallax)
    userYaw: 0,
    userPitch: 0,
    userZoom: 1.0,
    parX: 0,
    parY: 0,
    parTX: 0,
    parTY: 0
  };

  function syncResetVisibility() {
    const moved = Math.abs(camCtrl.userYaw) > 0.04
      || Math.abs(camCtrl.userPitch) > 0.04
      || Math.abs(camCtrl.userZoom - 1.0) > 0.04;
    resetBtn.classList.toggle('is-vis', moved && !departing);
  }

  resetBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    camCtrl.userYaw = 0;
    camCtrl.userPitch = 0;
    camCtrl.userZoom = 1.0;
    syncResetVisibility();
  });

  function updateSpotAppearance(rec) {
    const isSel = rec.id === selectedId;
    rec.btn.classList.toggle('is-sel', isSel);
    rec.btn.classList.toggle('is-open', rec.open && !isSel);
    rec.btn.classList.toggle('is-locked', !rec.open && !isSel);
    rec.btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');

    if (isSel) {
      rec.badge.textContent = isZh ? '钓' : '✦';
      rec.discMat.color.setHex(0xf2be5c);
      rec.discMat.emissive.setHex(0xb3352a);
      rec.discMat.emissiveIntensity = 0.75;
      rec.finial.visible = true;
      rec.finialMat.color.setHex(0xffdf9a);
      rec.finialMat.emissive.setHex(0xd43f2f);
      rec.beaconMat.uniforms.uColorA.value.setHex(0xd43b2c);
      rec.beaconMat.uniforms.uColorB.value.setHex(0xfbe094);
    } else if (rec.open) {
      rec.badge.innerHTML = '<i class="m3d-badge-core"></i>';
      rec.discMat.color.setHex(0xcfa352);
      rec.discMat.emissive.setHex(0x1f6b58);
      rec.discMat.emissiveIntensity = 0.45;
      rec.finial.visible = true;
      rec.finialMat.color.setHex(0x88e2c4);
      rec.finialMat.emissive.setHex(0x1f6b58);
      rec.beaconMat.uniforms.uColorA.value.setHex(0x2d9c82);
      rec.beaconMat.uniforms.uColorB.value.setHex(0xe8c97a);
    } else {
      rec.badge.innerHTML = lockSvgMarkup;
      rec.discMat.color.setHex(0x8a7248);
      rec.discMat.emissive.setHex(0x18130a);
      rec.discMat.emissiveIntensity = 0.2;
      rec.finial.visible = false;
      rec.beaconMat.uniforms.uColorA.value.setHex(0x7c6844);
      rec.beaconMat.uniforms.uColorB.value.setHex(0xa88c5a);
    }
  }

  function refresh() {
    for (const rec of spotRecords.values()) {
      rec.open = !!spotOpen(rec.sp);
      updateSpotAppearance(rec);
    }
  }

  function select(id) {
    if (!spotRecords.has(id)) return;
    selectedId = id;
    const rec = spotRecords.get(id);
    // Gently pull focus & angle toward target swim while keeping entire basin readable
    camCtrl.tfx = rec.wx * 0.36;
    camCtrl.tfy = rec.wy * 0.55 + 0.10;
    camCtrl.tfz = rec.wz * 0.34 + 0.20;
    camCtrl.tyaw = rec.geoInfo.camYaw;
    camCtrl.tpitch = rec.geoInfo.camPitch;
    camCtrl.tdist = rec.geoInfo.camDist;
    terrainUniforms.uFocusXZ.value.set(rec.wx, rec.wz);
    for (const r of spotRecords.values()) updateSpotAppearance(r);
  }

  function triggerPick(id) {
    select(id);
    onPick(id);
  }

  /* ---------- Pointer orbit, parallax, wheel zoom & 3D base raycast ---------- */
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
  const hitPoint3D = new THREE.Vector3();

  let dragging = false;
  let dragStartX = 0, dragStartY = 0;
  let lastPtrX = 0, lastPtrY = 0;
  let dragMoved = 0;
  let activePointerId = null;

  function pickSpotFromClient(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length > 0 && hits[0].object.userData.spotId) {
      return hits[0].object.userData.spotId;
    }
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint3D)) {
      let bestId = null, bestD = 0.72;
      for (const rec of spotRecords.values()) {
        const d = Math.hypot(hitPoint3D.x - rec.wx, hitPoint3D.z - rec.wz);
        if (d < bestD) { bestD = d; bestId = rec.id; }
      }
      return bestId;
    }
    return null;
  }

  const onPointerDown = (ev) => {
    if (departing || disposed || ev.button === 2) return;
    dragging = true;
    activePointerId = ev.pointerId;
    dragStartX = lastPtrX = ev.clientX;
    dragStartY = lastPtrY = ev.clientY;
    dragMoved = 0;
    try { canvas.setPointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
  };

  const onPointerMove = (ev) => {
    if (departing || disposed) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      camCtrl.parTX = mClamp(((ev.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      camCtrl.parTY = mClamp(((ev.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    }

    if (dragging && ev.pointerId === activePointerId) {
      const dx = ev.clientX - lastPtrX;
      const dy = ev.clientY - lastPtrY;
      lastPtrX = ev.clientX;
      lastPtrY = ev.clientY;
      dragMoved += Math.hypot(dx, dy);
      if (dragMoved > 4) el.classList.add('is-dragging');

      camCtrl.userYaw = mClamp(camCtrl.userYaw - dx * 0.0042, -0.58, 0.58);
      camCtrl.userPitch = mClamp(camCtrl.userPitch + dy * 0.0034, -0.28, 0.36);
      syncResetVisibility();
      return;
    }

    const over = pickSpotFromClient(ev.clientX, ev.clientY);
    if (over !== hoveredId) {
      if (hoveredId && spotRecords.has(hoveredId)) {
        spotRecords.get(hoveredId).btn.classList.remove('is-hover');
      }
      hoveredId = over;
      if (hoveredId && spotRecords.has(hoveredId)) {
        spotRecords.get(hoveredId).btn.classList.add('is-hover');
      }
      el.classList.toggle('is-hover-spot', !!hoveredId);
    }
  };

  const endDrag = (ev) => {
    if (!dragging) return;
    const wasClick = dragMoved < 6;
    dragging = false;
    activePointerId = null;
    el.classList.remove('is-dragging');
    if (wasClick && !departing && !disposed && ev && ev.type === 'pointerup') {
      const hitId = pickSpotFromClient(ev.clientX, ev.clientY);
      if (hitId) triggerPick(hitId);
    }
  };

  const onPointerLeave = () => {
    camCtrl.parTX = 0;
    camCtrl.parTY = 0;
    if (!dragging && hoveredId && spotRecords.has(hoveredId)) {
      spotRecords.get(hoveredId).btn.classList.remove('is-hover');
      hoveredId = null;
      el.classList.remove('is-hover-spot');
    }
  };

  const onWheel = (ev) => {
    if (departing || disposed) return;
    ev.preventDefault();
    const step = Math.sign(ev.deltaY) * 0.065;
    camCtrl.userZoom = mClamp(camCtrl.userZoom + step, 0.72, 1.28);
    syncResetVisibility();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  el.addEventListener('pointerleave', onPointerLeave);
  el.addEventListener('wheel', onWheel, { passive: false });

  /* ---------- Responsive sizing ---------- */
  function handleResize() {
    if (disposed || !renderer) return;
    const rect = el.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width || el.clientWidth || 960));
    const h = Math.max(2, Math.floor(rect.height || el.clientHeight || 620));
    viewW = w;
    viewH = h;
    const aspect = w / h;
    aspectScale = Math.max(1.0, 1.44 / Math.max(0.62, aspect));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
  }

  let resizeObs = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(() => handleResize());
    resizeObs.observe(el);
  }
  window.addEventListener('resize', handleResize);

  /* ---------- Projection & anti-overlap placement of the 9 Xuan plaques ---------- */
  const projVec = new THREE.Vector3();
  const orderedRecs = Array.from(spotRecords.values());

  function projectPlaques() {
    for (const rec of orderedRecs) {
      const lift = rec.id === selectedId ? 0.44 : 0.34;
      projVec.set(rec.wx, rec.wy + lift, rec.wz);
      projVec.project(camera);
      rec.sx = (projVec.x * 0.5 + 0.5) * viewW;
      rec.sy = (-projVec.y * 0.5 + 0.5) * viewH;
      rec.ndcZ = projVec.z;
    }

    // Gentle screen-space separation pass so plaques stay legible even at low orbit angles
    const minDx = viewW < 640 ? 74 : 96;
    const minDy = viewW < 640 ? 28 : 34;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < orderedRecs.length; i++) {
        for (let j = i + 1; j < orderedRecs.length; j++) {
          const a = orderedRecs[i], b = orderedRecs[j];
          const dx = b.sx - a.sx;
          const dy = b.sy - a.sy;
          if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
            const pushY = (minDy - Math.abs(dy)) * 0.48 * (dy >= 0 ? 1 : -1);
            const pushX = (minDx - Math.abs(dx)) * 0.14 * (dx >= 0 ? 1 : -1);
            if (a.id === selectedId) { b.sy += pushY * 1.6; b.sx += pushX * 1.4; }
            else if (b.id === selectedId) { a.sy -= pushY * 1.6; a.sx -= pushX * 1.4; }
            else {
              a.sy -= pushY; b.sy += pushY;
              a.sx -= pushX; b.sx += pushX;
            }
          }
        }
      }
    }

    const padX = 56, padTop = 56, padBot = 28;
    for (const rec of orderedRecs) {
      const cx = mClamp(rec.sx, padX, Math.max(padX, viewW - padX));
      const cy = mClamp(rec.sy, padTop, Math.max(padTop, viewH - padBot));
      rec.btn.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      const zOrder = rec.id === selectedId
        ? 400
        : (rec.id === hoveredId ? 380 : Math.round((1 - mClamp(rec.ndcZ, 0, 1)) * 200) + 10);
      rec.btn.style.zIndex = String(zOrder);
    }
  }

  /* ---------- Cinematic 0.78s depart(id) dive & DoF blur transition ---------- */
  const diveState = {
    active: false,
    t0: 0,
    dur: 780,
    targetId: null,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startLook: new THREE.Vector3(),
    endLook: new THREE.Vector3(),
    resolve: null
  };
  const curLookAt = new THREE.Vector3(0, 0.15, 0.15);

  function depart(id) {
    const targetId = spotRecords.has(id) ? id : selectedId;
    if (disposed) return Promise.resolve();
    if (diveState.active) {
      return new Promise((res) => {
        const prev = diveState.resolve;
        diveState.resolve = () => { if (prev) prev(); res(); };
      });
    }

    select(targetId);
    departing = true;
    syncResetVisibility();
    head.style.transition = 'opacity .28s ease';
    foot.style.transition = 'opacity .28s ease';
    compass.style.transition = 'opacity .28s ease';
    head.style.opacity = '0';
    foot.style.opacity = '0';
    compass.style.opacity = '0';

    const rec = spotRecords.get(targetId);
    if (rec) {
      rec.departPing = 0.001;
      const fxPct = viewW > 0 ? mClamp((rec.sx / viewW) * 100, 15, 85) : 50;
      const fyPct = viewH > 0 ? mClamp((rec.sy / viewH) * 100, 15, 85) : 50;
      veil.style.setProperty('--m3d-fx', `${fxPct.toFixed(1)}%`);
      veil.style.setProperty('--m3d-fy', `${fyPct.toFixed(1)}%`);
    }

    if (reduceMotion || !el.isConnected || !renderer) {
      veil.style.transition = 'opacity .2s ease';
      veil.style.opacity = '1';
      return new Promise((resolve) => {
        setTimeout(() => {
          dispose();
          resolve();
        }, 180);
      });
    }

    const yawNow = camCtrl.yaw;
    diveState.active = true;
    diveState.t0 = performance.now();
    diveState.dur = 780;
    diveState.targetId = targetId;
    diveState.startPos.copy(camera.position);
    diveState.startLook.copy(curLookAt);

    if (rec) {
      diveState.endLook.set(rec.wx, rec.wy + 0.04, rec.wz);
      diveState.endPos.set(
        rec.wx + Math.sin(yawNow) * 1.42,
        rec.wy + 0.78,
        rec.wz + Math.cos(yawNow) * 1.62
      );
    } else {
      diveState.endLook.set(0, 0, 0);
      diveState.endPos.set(0, 1.2, 2.0);
    }

    return new Promise((resolve) => {
      diveState.resolve = resolve;
    });
  }

  /* ---------- Animation loop ---------- */
  let rafId = 0;
  let lastT = performance.now();
  let elapsed = 0;

  function tick(now) {
    if (disposed) return;

    if (el.isConnected) {
      everMounted = true;
      if (viewW <= 4 || (canvas.width <= 4 && el.clientWidth > 10)) handleResize();
    } else if (everMounted) {
      // Automatically release GPU memory if parent screen unmounted without calling depart()
      dispose();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) * 0.001));
    lastT = now;
    if (!reduceMotion) elapsed += dt;

    // Smooth cross-fade as 2K albedo & 1K heightmap finish streaming in
    albedoFade = mDamp(albedoFade, albedoFadeTarget, 9.0, dt);
    heightFade = mDamp(heightFade, heightFadeTarget, 7.5, dt);
    terrainUniforms.uAlbedoReady.value = albedoFade;
    terrainUniforms.uHeightReady.value = heightFade;
    terrainUniforms.uTime.value = elapsed;

    // Sync 3D spot anchors & Harbor boat with displaced terrain elevation
    const boatSurfY = sampleWorldYCPU(boatU, boatV);
    harborBoat.root.position.y = boatSurfY + 0.015 + Math.sin(elapsed * 2.1) * 0.014;
    harborBoat.ship.rotation.z = Math.sin(elapsed * 1.85 + 0.6) * 0.065;
    harborBoat.ship.rotation.x = Math.cos(elapsed * 1.45) * 0.042;
    const wakePulse = 0.92 + 0.14 * Math.sin(elapsed * 2.4);
    harborBoat.wake.scale.set(1.55 * wakePulse, 0.72 * wakePulse, 1);
    harborBoat.wakeMat.opacity = 0.26 + 0.10 * Math.cos(elapsed * 2.4);
    boatHit.position.y = harborBoat.root.position.y;

    for (const rec of orderedRecs) {
      rec.wy = sampleWorldYCPU(rec.geoInfo.u, rec.geoInfo.v);
      rec.anchor.position.y = rec.wy;

      const isSel = rec.id === selectedId;
      const isHov = rec.id === hoveredId;
      const targetPillar = isSel ? 1.0 : (rec.open ? (isHov ? 0.56 : 0.30) : 0.08);
      rec.pillarScale = mDamp(rec.pillarScale, targetPillar, 9.5, dt);
      rec.pillar.scale.set(isSel ? 1.08 : 0.72, Math.max(0.02, rec.pillarScale), isSel ? 1.08 : 0.72);
      rec.beaconMat.uniforms.uTime.value = elapsed;
      rec.beaconMat.uniforms.uAlpha.value = isSel ? 0.76 : (rec.open ? (isHov ? 0.42 : 0.22) : 0.06);

      if (rec.finial.visible) {
        rec.finial.rotation.y = elapsed * (isSel ? 1.8 : 0.9);
        rec.finial.position.y = (isSel ? 0.28 : 0.20) + Math.sin(elapsed * 2.6 + rec.wx) * 0.025;
      }

      // Expanding water surface ripple rings
      if (isSel || rec.departPing > 0) {
        const cyc1 = (elapsed * 0.68) % 1;
        const cyc2 = (elapsed * 0.68 + 0.5) % 1;
        const boost = rec.departPing > 0 ? 1.65 : 1.0;
        rec.rip1.scale.setScalar((0.85 + cyc1 * 1.95) * boost);
        rec.rip2.scale.setScalar((0.85 + cyc2 * 1.95) * boost);
        rec.ripMat1.color.setHex(0xf6c464);
        rec.ripMat2.color.setHex(0xd84632);
        rec.ripMat1.opacity = (1 - cyc1) * 0.72;
        rec.ripMat2.opacity = (1 - cyc2) * 0.58;
        if (rec.departPing > 0) rec.departPing += dt;
      } else if (rec.open) {
        const cyc = (elapsed * 0.42 + (rec.wx + 8) * 0.13) % 1;
        rec.rip1.scale.setScalar(0.8 + cyc * 1.25);
        rec.ripMat1.color.setHex(0x5ed2b0);
        rec.ripMat1.opacity = (1 - cyc) * 0.36;
        rec.ripMat2.opacity = 0;
      } else {
        rec.ripMat1.opacity = 0;
        rec.ripMat2.opacity = 0;
      }
    }

    // Update camera pose: either spring-damped sand-table orbit OR 0.78s cinematic dive
    if (diveState.active) {
      const rawT = mClamp((now - diveState.t0) / diveState.dur, 0, 1);
      const k = easeInOutCubic(rawT);
      const kLook = mSmooth(0.0, 0.82, rawT);

      camera.position.lerpVectors(diveState.startPos, diveState.endPos, k);
      // Slight graceful arc before plunging toward the water surface
      camera.position.y += Math.sin(rawT * Math.PI) * 0.65;
      curLookAt.lerpVectors(diveState.startLook, diveState.endLook, kLook);
      camera.fov = mLerp(34, 28.5, k);
      camera.updateProjectionMatrix();
      camera.lookAt(curLookAt);

      terrainUniforms.uFocusBoost.value = 1.0 + k * 0.9;

      // Progressive DoF blur up to 14px + warm morning-mist veil
      const blurPx = mSmooth(0.08, 0.96, rawT) * 14.0;
      const bright = 1.0 + mSmooth(0.2, 1.0, rawT) * 0.08;
      canvas.style.filter = `blur(${blurPx.toFixed(2)}px) brightness(${bright.toFixed(3)})`;
      veil.style.opacity = mSmooth(0.22, 0.97, rawT).toFixed(3);

      for (const rec of orderedRecs) {
        const fade = rec.id === diveState.targetId
          ? Math.max(0, 1 - rawT * 2.1)
          : Math.max(0, 1 - rawT * 3.6);
        rec.btn.style.opacity = fade.toFixed(3);
      }

      // Update drifting clouds billboarded toward camera
      updateMist(dt);
      if (renderer) renderer.render(scene, camera);

      if (rawT >= 1) {
        diveState.active = false;
        veil.style.opacity = '1';
        canvas.style.opacity = '0';
        const done = diveState.resolve;
        diveState.resolve = null;
        dispose();
        if (done) done();
        return;
      }
    } else {
      camCtrl.parX = mDamp(camCtrl.parX, camCtrl.parTX, 5.5, dt);
      camCtrl.parY = mDamp(camCtrl.parY, camCtrl.parTY, 5.5, dt);

      const goalYaw = mClamp(camCtrl.tyaw + camCtrl.userYaw + camCtrl.parX * 0.045, -0.72, 0.72);
      const goalPitch = mClamp(camCtrl.tpitch + camCtrl.userPitch + camCtrl.parY * 0.032, 0.42, 1.18);
      const goalDist = camCtrl.tdist * camCtrl.userZoom * aspectScale;

      camCtrl.fx = mDamp(camCtrl.fx, camCtrl.tfx, 6.2, dt);
      camCtrl.fy = mDamp(camCtrl.fy, camCtrl.tfy, 6.2, dt);
      camCtrl.fz = mDamp(camCtrl.fz, camCtrl.tfz, 6.2, dt);
      camCtrl.yaw = mDamp(camCtrl.yaw, goalYaw, 7.2, dt);
      camCtrl.pitch = mDamp(camCtrl.pitch, goalPitch, 7.2, dt);
      camCtrl.dist = mDamp(camCtrl.dist, goalDist, 6.8, dt);

      const horiz = Math.cos(camCtrl.pitch) * camCtrl.dist;
      camera.position.set(
        camCtrl.fx + Math.sin(camCtrl.yaw) * horiz,
        camCtrl.fy + Math.sin(camCtrl.pitch) * camCtrl.dist,
        camCtrl.fz + Math.cos(camCtrl.yaw) * horiz
      );
      curLookAt.set(camCtrl.fx, camCtrl.fy, camCtrl.fz);
      camera.lookAt(curLookAt);

      if (compassNeedle) {
        compassNeedle.style.transform = `rotate(${(camCtrl.yaw * 180 / Math.PI).toFixed(1)}deg)`;
      }

      updateMist(dt);
      if (renderer) renderer.render(scene, camera);
      projectPlaques();
    }

    rafId = requestAnimationFrame(tick);
  }

  function updateMist(dt) {
    for (const c of mistClouds) {
      if (!reduceMotion) {
        c.x += c.spd * dt;
        if (c.x > 8.2) c.x = -8.2;
      }
      const edgeFade = mSmooth(-8.2, -6.4, c.x) * (1 - mSmooth(6.4, 8.2, c.x));
      c.mesh.position.x = c.x;
      c.mesh.position.y = c.y + Math.sin(elapsed * 0.55 + c.ph) * 0.05;
      c.mat.opacity = c.op * edgeFade;
      c.mesh.quaternion.copy(camera.quaternion);
    }
  }

  /* ---------- Complete zero-VRAM teardown ---------- */
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (resizeObs) {
      resizeObs.disconnect();
      resizeObs = null;
    }
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('pagehide', dispose);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', endDrag);
    canvas.removeEventListener('pointercancel', endDrag);
    el.removeEventListener('pointerleave', onPointerLeave);
    el.removeEventListener('wheel', onWheel);

    const geometries = new Set();
    const materials = new Set();
    scene.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) if (m) materials.add(m);
        } else {
          materials.add(obj.material);
        }
      }
    });
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of ownedTextures) t.dispose();
    ownedTextures.clear();
    cpuHeightGrid = null;

    if (renderer) {
      try {
        if (renderer.renderLists) renderer.renderLists.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      } catch (_) { /* context already released */ }
      renderer = null;
    }
  }

  window.addEventListener('pagehide', dispose);

  // Initialize pin unlock states, initial selection, sizing, and start loop
  refresh();
  select(selectedId);
  // Seed initial camera focus close to target so opening frame feels poised & intentional
  camCtrl.fx = camCtrl.tfx * 0.5;
  camCtrl.fz = camCtrl.tfz * 0.5;
  handleResize();
  rafId = requestAnimationFrame(tick);

  return {
    el,
    svg: el,
    select,
    refresh,
    depart,
    dispose
  };
}
