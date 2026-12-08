/* Photo mode: AAA cinema drone studio — the world keeps breathing (water, mist, wind, birds)
   while fishing pauses. Features second-order inertial drone camera flight with zero per-frame GC,
   Q/E Dutch-angle roll (-25°..+25°) with one-click reset, live composition guides (Rule of Thirds &
   Fibonacci Golden Spiral + AF reticle), non-destructive Live Golden-Hour lighting audition, and
   three master export styles (Hand-carved Cinnabar Stone Seal + Solar-Term Colophon, Hasselblad
   Fine-Art Gallery Matte EXIF Frame, or Pure Clean). */

import * as THREE from 'three';
import { clamp, damp, bus } from './core_slimshi.js';
import { sunTimes } from './sky_slimshi.js';
import { profile } from './profile_slimshi.js';
import { sfx } from './audio_slimshi.js';

const FILMS = {
  none: { zh: '原片', en: 'Natural', stock: 'FIDA NATURAL CHROMA', tint: [1, 1, 1], lift: [0, 0, 0], sat: 1.04, contrast: 1, grain: 0.035 },
  film: { zh: '胶片', en: 'Film',    stock: 'PORTRA 400 WARM',     tint: [1.04, 1.0, 0.92], lift: [0.04, 0.03, 0.05], sat: 0.92, contrast: 1.06, grain: 0.06 },
  mono: { zh: '黑白', en: 'Mono',    stock: 'TRI-X SILVER MONO',   tint: [1, 1, 1], lift: [0.02, 0.02, 0.02], sat: 0, contrast: 1.16, grain: 0.052 },
  cool: { zh: '冷调', en: 'Cool',    stock: 'ETERNA CYAN SLATE',   tint: [0.9, 1.0, 1.1], lift: [0, 0.02, 0.05], sat: 0.95, contrast: 1.04, grain: 0.03 },
  warm: { zh: '暖调', en: 'Warm',    stock: 'GOLD 200 AMBER',      tint: [1.1, 1.0, 0.86], lift: [0.03, 0.01, 0], sat: 1.08, contrast: 1.03, grain: 0.03 },
  ink:  { zh: '水墨', en: 'Ink',     stock: 'XUAN SHANSHUI INK',   tint: [1.0, 0.98, 0.9], lift: [0.1, 0.09, 0.07], sat: 0.12, contrast: 1.35, grain: 0.07 }
};

const LIGHT_PRESETS = [
  { key: 'keep',   zh: '保持当前', en: 'Current' },
  { key: 'dawn',   zh: '破晓晨雾', en: 'Dawn Mist' },
  { key: 'golden', zh: '午后暖金', en: 'Golden' },
  { key: 'dusk',   zh: '晚霞熔金', en: 'Sunset' },
  { key: 'night',  zh: '静谧月夜', en: 'Moonlit' }
];

const GRIDS = [
  { key: 'none',   zh: '无',     en: 'Off' },
  { key: 'thirds', zh: '九宫格', en: 'Thirds' },
  { key: 'spiral', zh: '黄金螺旋', en: 'Golden' }
];

const MARKS = [
  { key: 'seal',       zh: '金石题跋', en: 'Ink Seal' },
  { key: 'hasselblad', zh: '哈苏白边', en: 'Film Frame' },
  { key: 'none',       zh: '纯净无印', en: 'Clean' }
];

const SOLAR_TERMS = [
  [5, '小寒', 'Minor Cold'],     [20, '大寒', 'Major Cold'],
  [35, '立春', 'Start of Spring'], [50, '雨水', 'Rain Water'],
  [65, '惊蛰', 'Awakening'],      [80, '春分', 'Vernal Equinox'],
  [95, '清明', 'Pure Brightness'], [110, '谷雨', 'Grain Rain'],
  [126, '立夏', 'Start of Summer'], [141, '小满', 'Grain Buds'],
  [157, '芒种', 'Grain in Ear'],  [172, '夏至', 'Summer Solstice'],
  [188, '小暑', 'Minor Heat'],    [204, '大暑', 'Major Heat'],
  [220, '立秋', 'Start of Autumn'], [235, '处暑', 'End of Heat'],
  [251, '白露', 'White Dew'],     [266, '秋分', 'Autumn Equinox'],
  [281, '寒露', 'Cold Dew'],      [296, '霜降', 'Frost Descent'],
  [311, '立冬', 'Start of Winter'], [326, '小雪', 'Minor Snow'],
  [341, '大雪', 'Major Snow'],    [356, '冬至', 'Winter Solstice']
];

const TIME_POETRY = {
  dawn:    { zh: '破晓晨岚', en: 'Dawn Mist' },
  morning: { zh: '清晓初阳', en: 'Morning Light' },
  noon:    { zh: '晴昼天光', en: 'High Noon' },
  golden:  { zh: '斜阳暖金', en: 'Golden Hour' },
  dusk:    { zh: '晚霞熔金', en: 'Molten Dusk' },
  night:   { zh: '静夜月华', en: 'Moonlit Night' }
};

/* Module-scope pre-allocated math scratchpad: zero per-frame allocations in P.update() */
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _off = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const D2R = Math.PI / 180;
const PHI = 1.61803398875;

function solarTermForDay(dayOfYear) {
  const d = ((Math.round(dayOfYear || 105) % 365) + 365) % 365;
  let chosen = SOLAR_TERMS[SOLAR_TERMS.length - 1];
  for (let i = 0; i < SOLAR_TERMS.length; i++) {
    if (d >= SOLAR_TERMS[i][0]) chosen = SOLAR_TERMS[i];
  }
  return chosen;
}

/* 35mm full-frame equivalent focal length (mm) from vertical FOV in degrees */
function focalLengthMm(vfovDeg) {
  return Math.round(13.5 / Math.tan(clamp(vfovDeg, 12, 85) * 0.5 * D2R));
}

/* Realistic photographic f-stop mapped from DoF blur aperture slider (0..6) */
function fStopString(aperture) {
  const stops = [
    [0.0, 'f/11'], [0.4, 'f/8.0'], [1.0, 'f/5.6'], [1.8, 'f/4.0'],
    [2.7, 'f/2.8'], [3.6, 'f/2.0'], [4.5, 'f/1.8'], [5.3, 'f/1.4'], [6.0, 'f/1.2']
  ];
  let best = stops[0][1];
  for (let i = 0; i < stops.length; i++) {
    if (aperture >= stops[i][0] - 0.15) best = stops[i][1];
  }
  return best;
}

/* Realistic shutter & ISO string derived from sky brightness & exposure compensation */
function shutterIsoString(timeName, exposureEv) {
  const base = timeName === 'night' ? 30 : timeName === 'dusk' ? 125 : timeName === 'dawn' ? 250 : timeName === 'golden' ? 500 : 1000;
  const iso = timeName === 'night' ? 800 : timeName === 'dusk' ? 200 : 100;
  const speed = Math.max(15, Math.round(base * Math.pow(2, -exposureEv * 0.85) / 5) * 5);
  return { shutter: `1/${speed}s`, iso: `ISO ${iso}` };
}

/* Deterministic PRNG so hand-carved cinnabar stone texture stays crisp & organic */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Render hand-carved Cinnabar Stone Seal (朱砂金石印章) onto an offscreen canvas with authentic
   chiseled stone edges, broken inner frame, 4-character calligraphy, and xuan-paper fiber pores
   (punched via destination-out so the underlying water/mist photograph breathes through the ink). */
function renderCinnabarSealStamp(size, seed = 20261207) {
  const pad = Math.ceil(size * 0.12);
  const sc = document.createElement('canvas');
  sc.width = size + pad * 2;
  sc.height = size + pad * 2;
  const sx = sc.getContext('2d');
  const rng = mulberry32(seed);
  const x0 = pad, y0 = pad, s = size;

  // 1. Hand-chiseled irregular stone silhouette path (never a sterile digital square)
  sx.save();
  sx.beginPath();
  const steps = 18;
  const rad = s * 0.055;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const u = i / steps;
    pts.push([x0 + rad + (s - rad * 2) * u, y0 + (rng() - 0.5) * s * 0.022]);
  }
  for (let i = 0; i < steps; i++) {
    const u = i / steps;
    pts.push([x0 + s + (rng() - 0.5) * s * 0.022, y0 + rad + (s - rad * 2) * u]);
  }
  for (let i = 0; i < steps; i++) {
    const u = i / steps;
    pts.push([x0 + s - rad - (s - rad * 2) * u, y0 + s + (rng() - 0.5) * s * 0.022]);
  }
  for (let i = 0; i < steps; i++) {
    const u = i / steps;
    pts.push([x0 + (rng() - 0.5) * s * 0.022, y0 + s - rad - (s - rad * 2) * u]);
  }
  sx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sx.lineTo(pts[i][0], pts[i][1]);
  sx.closePath();

  // Rich mineral cinnabar paste gradient (印泥层次: deep vermilion to warm crimson)
  const grad = sx.createLinearGradient(x0, y0, x0 + s, y0 + s);
  grad.addColorStop(0, 'rgba(188, 44, 32, 0.94)');
  grad.addColorStop(0.52, 'rgba(168, 34, 25, 0.92)');
  grad.addColorStop(1, 'rgba(146, 28, 20, 0.95)');
  sx.fillStyle = grad;
  sx.fill();

  // Subtle darker pigment pooling near pressed edges
  sx.strokeStyle = 'rgba(115, 18, 12, 0.45)';
  sx.lineWidth = Math.max(1.5, s * 0.022);
  sx.stroke();

  // 2. Carved inner rim (白文残边) with intentional stone breaks
  const m = s * 0.088;
  const iw = s - m * 2;
  sx.strokeStyle = 'rgba(249, 241, 228, 0.93)';
  sx.lineWidth = Math.max(1.8, s * 0.034);
  sx.lineCap = 'round';
  const segDraw = (ax, ay, bx, by, gapA, gapB) => {
    sx.beginPath();
    sx.moveTo(ax, ay);
    sx.lineTo(ax + (bx - ax) * gapA, ay + (by - ay) * gapA);
    sx.moveTo(ax + (bx - ax) * gapB, ay + (by - ay) * gapB);
    sx.lineTo(bx, by);
    sx.stroke();
  };
  segDraw(x0 + m, y0 + m, x0 + m + iw, y0 + m, 0.62, 0.74);
  segDraw(x0 + m + iw, y0 + m, x0 + m + iw, y0 + m + iw, 0.28, 0.37);
  segDraw(x0 + m + iw, y0 + m + iw, x0 + m, y0 + m + iw, 0.72, 0.82);
  segDraw(x0 + m, y0 + m + iw, x0 + m, y0 + m, 0.44, 0.54);

  // Delicate vertical divider hairline in classical seal style
  sx.lineWidth = Math.max(1.1, s * 0.018);
  sx.strokeStyle = 'rgba(249, 241, 228, 0.72)';
  sx.beginPath();
  sx.moveTo(x0 + s * 0.5, y0 + s * 0.16);
  sx.lineTo(x0 + s * 0.5, y0 + s * 0.84);
  sx.stroke();

  // 3. Classical 4-character carved glyphs (右列: 飞达 / 左列: 钓场 — traditional right-to-left seal order)
  sx.fillStyle = 'rgba(251, 244, 232, 0.96)';
  sx.textAlign = 'center';
  sx.textBaseline = 'middle';
  const glyphPx = Math.round(s * 0.31);
  sx.font = `400 ${glyphPx}px "Ma Shan Zheng", "Noto Serif SC", "STKaiti", "Kaiti SC", serif`;
  // Right column (read first): 飞 / 达
  sx.fillText('飞', x0 + s * 0.70, y0 + s * 0.33);
  sx.fillText('达', x0 + s * 0.70, y0 + s * 0.69);
  // Left column (read second): 钓 / 场
  sx.fillText('钓', x0 + s * 0.30, y0 + s * 0.33);
  sx.fillText('场', x0 + s * 0.30, y0 + s * 0.69);
  sx.restore();

  // 4. Authentic Xuan-paper fiber pores & stone-chip mottling (手工宣纸飞白斑驳)
  sx.save();
  sx.globalCompositeOperation = 'destination-out';
  // Weathered stone edge chips
  const chips = 26;
  for (let i = 0; i < chips; i++) {
    const edge = i % 4;
    const t = rng();
    const cx = edge === 0 ? x0 + t * s : edge === 1 ? x0 + s : edge === 2 ? x0 + t * s : x0;
    const cy = edge === 0 ? y0 : edge === 1 ? y0 + t * s : edge === 2 ? y0 + s : y0 + t * s;
    const rx = s * (0.012 + rng() * 0.032);
    const ry = s * (0.010 + rng() * 0.026);
    sx.fillStyle = `rgba(0,0,0,${(0.35 + rng() * 0.55).toFixed(2)})`;
    sx.beginPath();
    sx.ellipse(cx, cy, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    sx.fill();
  }
  // Fine xuan-paper dry-ink fiber pores across the stamp face
  const pores = 135;
  for (let i = 0; i < pores; i++) {
    const px = x0 + rng() * s;
    const py = y0 + rng() * s;
    const pr = Math.max(0.6, s * (0.004 + rng() * 0.013));
    sx.fillStyle = `rgba(0,0,0,${(0.14 + rng() * 0.42).toFixed(2)})`;
    sx.beginPath();
    sx.ellipse(px, py, pr * (1.2 + rng() * 1.8), pr * 0.7, rng() * Math.PI, 0, Math.PI * 2);
    sx.fill();
  }
  sx.restore();
  return { canvas: sc, pad };
}

export function createPhoto(game, engine, ui) {
  const P = {
    on: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0, pitch: 0, roll: 0,
    yawT: 0, pitchT: 0, rollDeg: 0,
    fov: 50,
    film: 'none',
    aperture: 0,
    focus: [0.5, 0.5],
    exposure: 0,
    vig: 0.32,
    bars: 0,
    grid: 'none',
    spiralFlip: 0,
    light: 'keep',
    lightDirty: false,
    watermark: 'seal',
    seal: true
  };

  let saved = null;
  let savedTime = null;
  let savedDrag = null;
  let focusPulse = 0;
  let teleSpan = null, zoomInput = null, rollInput = null, rollReadout = null;

  /* Live viewfinder composition overlay (#photo-guide): strictly preview-only, never exported */
  const guideEl = document.createElement('div');
  guideEl.id = 'photo-guide';
  guideEl.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:35;display:none;overflow:hidden;';
  document.body.appendChild(guideEl);

  const el = document.createElement('div');
  el.id = 'photo';
  el.className = 'paper hidden';
  el.style.maxHeight = 'calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px)';
  el.style.overflowY = 'auto';
  el.style.webkitOverflowScrolling = 'touch';
  el.style.touchAction = 'pan-y';
  el.style.overscrollBehavior = 'contain';
  el.style.boxSizing = 'border-box';
  document.body.appendChild(el);

  const zh = () => profile.settings.lang === 'zh';

  function updateTelemetryBadge() {
    if (!teleSpan) return;
    const mm = focalLengthMm(P.fov);
    const fn = fStopString(P.aperture);
    const rStr = `${P.rollDeg >= 0 ? '+' : ''}${P.rollDeg.toFixed(1)}°`;
    teleSpan.textContent = zh()
      ? `${mm}mm · ${fn} · 倾角 ${rStr} · WASD 惯性巡航 · Q/E 倾斜`
      : `${mm}mm · ${fn} · Roll ${rStr} · WASD glide · Q/E tilt`;
  }

  /* Rebuild crisp SVG composition guides inside active cinema aspect frame */
  function renderGuideOverlay() {
    if (!P.on || (P.grid === 'none' && focusPulse <= 0.01)) {
      guideEl.style.display = 'none';
      return;
    }
    guideEl.style.display = 'block';
    const W = window.innerWidth || engine.width || 1280;
    const H = window.innerHeight || engine.height || 720;
    const barPx = H * (P.bars || 0);
    const x0 = 0, y0 = barPx, fw = W, fh = Math.max(40, H - barPx * 2);
    const fx = clamp(P.focus[0], 0.04, 0.96) * W;
    const fy = clamp(1 - P.focus[1], 0.04, 0.96) * H;
    const strokeHi = 'rgba(255,250,238,0.52)';
    const strokeLo = 'rgba(18,22,26,0.34)';
    const goldStroke = 'rgba(255,222,158,0.68)';

    let parts = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:100%">`;

    if (P.grid === 'thirds') {
      const x1 = x0 + fw / 3, x2 = x0 + (fw * 2) / 3;
      const y1 = y0 + fh / 3, y2 = y0 + (fh * 2) / 3;
      const lines = `M${x1.toFixed(1)},${y0.toFixed(1)} V${(y0 + fh).toFixed(1)} M${x2.toFixed(1)},${y0.toFixed(1)} V${(y0 + fh).toFixed(1)} M${x0.toFixed(1)},${y1.toFixed(1)} H${(x0 + fw).toFixed(1)} M${x0.toFixed(1)},${y2.toFixed(1)} H${(x0 + fw).toFixed(1)}`;
      parts += `<path d="${lines}" stroke="${strokeLo}" stroke-width="2" fill="none"/>`;
      parts += `<path d="${lines}" stroke="${strokeHi}" stroke-width="1" fill="none"/>`;
      // Power-point intersection ticks
      const tk = 7;
      for (const [px, py] of [[x1, y1], [x2, y1], [x1, y2], [x2, y2]]) {
        parts += `<path d="M${(px - tk).toFixed(1)},${py.toFixed(1)} H${(px + tk).toFixed(1)} M${px.toFixed(1)},${(py - tk).toFixed(1)} V${(py + tk).toFixed(1)}" stroke="${goldStroke}" stroke-width="1.5" fill="none"/>`;
      }
      // Subtle center cross
      const cx = x0 + fw * 0.5, cy = y0 + fh * 0.5;
      parts += `<path d="M${(cx - 8).toFixed(1)},${cy.toFixed(1)} H${(cx + 8).toFixed(1)} M${cx.toFixed(1)},${(cy - 8).toFixed(1)} V${(cy + 8).toFixed(1)}" stroke="rgba(255,255,255,0.38)" stroke-width="1" fill="none"/>`;
    } else if (P.grid === 'spiral') {
      // 8-step Fibonacci Golden Spiral subdivision + smooth quarter-ellipse arcs across active frame
      const flipX = (P.spiralFlip & 1) !== 0;
      const flipY = (P.spiralFlip & 2) !== 0;
      const mapPt = (ux, uy) => [
        x0 + (flipX ? 1 - ux : ux) * fw,
        y0 + (flipY ? 1 - uy : uy) * fh
      ];
      let rx = 0, ry = 0, rw = 1, rh = 1;
      let subdiv = '';
      let spiralD = '';
      for (let step = 0; step < 8; step++) {
        const dir = step & 3;
        let ax0, ay0, ax1, ay1, sx0, sy0, sx1, sy1, sweep;
        if (dir === 0) {
          const wS = rw / PHI;
          sx0 = rx + wS; sy0 = ry; sx1 = rx + wS; sy1 = ry + rh;
          ax0 = rx; ay0 = ry + rh; ax1 = rx + wS; ay1 = ry; sweep = 1;
          const radX = wS * fw, radY = rh * fh;
          const [p0x, p0y] = mapPt(ax0, ay0), [p1x, p1y] = mapPt(ax1, ay1);
          const sw = (flipX !== flipY) ? (1 - sweep) : sweep;
          spiralD += (step === 0 ? `M${p0x.toFixed(1)},${p0y.toFixed(1)} ` : '') + `A${radX.toFixed(1)},${radY.toFixed(1)} 0 0 ${sw} ${p1x.toFixed(1)},${p1y.toFixed(1)} `;
          rx += wS; rw -= wS;
        } else if (dir === 1) {
          const hS = rh / PHI;
          sx0 = rx; sy0 = ry + hS; sx1 = rx + rw; sy1 = ry + hS;
          ax0 = rx; ay0 = ry; ax1 = rx + rw; ay1 = ry + hS; sweep = 1;
          const radX = rw * fw, radY = hS * fh;
          const [p0x, p0y] = mapPt(ax0, ay0), [p1x, p1y] = mapPt(ax1, ay1);
          const sw = (flipX !== flipY) ? (1 - sweep) : sweep;
          spiralD += `A${radX.toFixed(1)},${radY.toFixed(1)} 0 0 ${sw} ${p1x.toFixed(1)},${p1y.toFixed(1)} `;
          ry += hS; rh -= hS;
        } else if (dir === 2) {
          const wS = rw / PHI;
          sx0 = rx + rw - wS; sy0 = ry; sx1 = rx + rw - wS; sy1 = ry + rh;
          ax0 = rx + rw; ay0 = ry; ax1 = rx + rw - wS; ay1 = ry + rh; sweep = 1;
          const radX = wS * fw, radY = rh * fh;
          const [p0x, p0y] = mapPt(ax0, ay0), [p1x, p1y] = mapPt(ax1, ay1);
          const sw = (flipX !== flipY) ? (1 - sweep) : sweep;
          spiralD += `A${radX.toFixed(1)},${radY.toFixed(1)} 0 0 ${sw} ${p1x.toFixed(1)},${p1y.toFixed(1)} `;
          rw -= wS;
        } else {
          const hS = rh / PHI;
          sx0 = rx; sy0 = ry + rh - hS; sx1 = rx + rw; sy1 = ry + rh - hS;
          ax0 = rx + rw; ay0 = ry + rh; ax1 = rx; ay1 = ry + rh - hS; sweep = 1;
          const radX = rw * fw, radY = hS * fh;
          const [p0x, p0y] = mapPt(ax0, ay0), [p1x, p1y] = mapPt(ax1, ay1);
          const sw = (flipX !== flipY) ? (1 - sweep) : sweep;
          spiralD += `A${radX.toFixed(1)},${radY.toFixed(1)} 0 0 ${sw} ${p1x.toFixed(1)},${p1y.toFixed(1)} `;
          rh -= hS;
        }
        const [q0x, q0y] = mapPt(sx0, sy0), [q1x, q1y] = mapPt(sx1, sy1);
        subdiv += `M${q0x.toFixed(1)},${q0y.toFixed(1)} L${q1x.toFixed(1)},${q1y.toFixed(1)} `;
      }
      parts += `<path d="${subdiv}" stroke="rgba(255,250,238,0.28)" stroke-width="1" fill="none"/>`;
      parts += `<path d="${spiralD}" stroke="${strokeLo}" stroke-width="2.4" fill="none"/>`;
      parts += `<path d="${spiralD}" stroke="${goldStroke}" stroke-width="1.35" fill="none"/>`;

      // Center golden crosshair
      const cx = x0 + fw * 0.5, cy = y0 + fh * 0.5;
      parts += `<path d="M${(cx - 14).toFixed(1)},${cy.toFixed(1)} H${(cx - 4).toFixed(1)} M${(cx + 4).toFixed(1)},${cy.toFixed(1)} H${(cx + 14).toFixed(1)} M${cx.toFixed(1)},${(cy - 14).toFixed(1)} V${(cy - 4).toFixed(1)} M${cx.toFixed(1)},${(cy + 4).toFixed(1)} V${(cy + 14).toFixed(1)}" stroke="${strokeHi}" stroke-width="1.2" fill="none"/>`;
    }

    // Precision AF focus bracket at P.focus (always shown in spiral/thirds, or briefly on click-focus)
    if (P.grid === 'spiral' || P.grid === 'thirds' || focusPulse > 0.01) {
      const box = P.grid === 'spiral' ? 22 : 16;
      const leg = P.grid === 'spiral' ? 7 : 5;
      const alpha = P.grid === 'none' ? clamp(focusPulse * 1.4, 0, 0.9) : 0.85;
      const col = P.aperture > 0.05 || focusPulse > 0.05
        ? `rgba(255,216,138,${alpha.toFixed(2)})`
        : `rgba(255,250,240,${(alpha * 0.65).toFixed(2)})`;
      const xL = fx - box, xR = fx + box, yT = fy - box, yB = fy + box;
      const afPath = [
        `M${xL.toFixed(1)},${(yT + leg).toFixed(1)} V${yT.toFixed(1)} H${(xL + leg).toFixed(1)}`,
        `M${(xR - leg).toFixed(1)},${yT.toFixed(1)} H${xR.toFixed(1)} V${(yT + leg).toFixed(1)}`,
        `M${xR.toFixed(1)},${(yB - leg).toFixed(1)} V${yB.toFixed(1)} H${(xR - leg).toFixed(1)}`,
        `M${(xL + leg).toFixed(1)},${yB.toFixed(1)} H${xL.toFixed(1)} V${(yB - leg).toFixed(1)}`,
        `M${(fx - 3).toFixed(1)},${fy.toFixed(1)} H${(fx + 3).toFixed(1)} M${fx.toFixed(1)},${(fy - 3).toFixed(1)} V${(fy + 3).toFixed(1)}`
      ].join(' ');
      parts += `<path d="${afPath}" stroke="rgba(15,18,22,${(alpha * 0.45).toFixed(2)})" stroke-width="2.4" fill="none"/>`;
      parts += `<path d="${afPath}" stroke="${col}" stroke-width="1.3" fill="none"/>`;
    }

    parts += '</svg>';
    guideEl.innerHTML = parts;
  }

  /* Restore exact original fishing time, weather, clock & environment saved before auditioning */
  function restoreSavedTime() {
    if (!savedTime) return;
    game.setTime(savedTime.timeName, savedTime.weatherName);
    game.day = savedTime.day;
    game.hour = savedTime.hour;
    if (game.sky) {
      if (savedTime.hadClock) {
        game.sky.setClock(savedTime.clockHour, savedTime.clockDay, savedTime.weatherName);
      } else {
        game.sky.setTime(savedTime.timeName, savedTime.weatherName, true);
      }
      game.timeName = savedTime.timeName;
      game.weatherName = savedTime.weatherName;
      game.sky.envDirty = true;
      game.sky.update(0.016, game.time);
    }
    engine.renderer.shadowMap.needsUpdate = true;
  }

  /* Live Golden-Hour Preview: audition dawn mist, afternoon golden, molten sunset, or moonlit night */
  function applyLightPreset(key) {
    P.light = key;
    if (key === 'keep') {
      if (P.lightDirty) {
        restoreSavedTime();
        P.lightDirty = false;
      }
      return;
    }
    P.lightDirty = true;
    const day = (savedTime && savedTime.day) || game.day || 105;
    const { rise, set } = sunTimes(day);
    const origW = (savedTime && savedTime.weatherName) || game.weatherName || 'clear';
    // Preserve gentle mist for extra Tyndall god-rays at dawn/golden; clear heavy rain/overcast so backlit shafts shine
    const previewWeather = (origW === 'mist' && (key === 'dawn' || key === 'golden')) ? 'mist' : 'clear';

    let targetName = 'morning';
    let targetHour = 9.0;
    if (key === 'dawn') {
      targetName = 'dawn';
      targetHour = rise + 0.30;
    } else if (key === 'golden') {
      targetName = 'golden';
      targetHour = set - 0.90;
    } else if (key === 'dusk') {
      targetName = 'dusk';
      targetHour = set - 0.06; // Molten sun kissing the horizon: golden-crimson sky + crepuscular rays + water fire
    } else if (key === 'night') {
      targetName = 'night';
      targetHour = 22.5;
    }

    game.setTime(targetName, previewWeather);
    game.day = day;
    game.hour = ((targetHour % 24) + 24) % 24;
    if (game.sky) {
      game.sky.setClock(game.hour, day, previewWeather);
      game.timeName = targetName;
      game.sky.envDirty = true;
      game.sky.update(0.016, game.time);
    }
    engine.renderer.shadowMap.needsUpdate = true;
  }

  function row(label, inputEl) {
    const r = document.createElement('div');
    r.className = 'prow';
    const l = document.createElement('label');
    l.textContent = label;
    r.append(l, inputEl);
    return r;
  }

  function slider(min, max, step, val, on) {
    const i = document.createElement('input');
    i.type = 'range';
    i.min = min; i.max = max; i.step = step; i.value = val;
    i.oninput = () => on(+i.value);
    return i;
  }

  function paint() {
    el.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'phead';
    const titleB = document.createElement('b');
    titleB.textContent = zh() ? '电影摄影棚' : 'Photo Studio';
    teleSpan = document.createElement('span');
    head.append(titleB, teleSpan);
    el.append(head);

    // 1. Live Golden-Hour Lighting Audition (试镜光影)
    const lightsSeg = document.createElement('div');
    lightsSeg.className = 'seg';
    for (const lp of LIGHT_PRESETS) {
      const b = document.createElement('button');
      b.textContent = zh() ? lp.zh : lp.en;
      if (P.light === lp.key) b.className = 'on';
      b.onclick = () => { applyLightPreset(lp.key); sfx.click(); paint(); apply(); };
      lightsSeg.append(b);
    }
    el.append(row(zh() ? '试镜光影' : 'Light', lightsSeg));

    // 2. Film Look (滤镜)
    const films = document.createElement('div');
    films.className = 'seg';
    for (const [k, f] of Object.entries(FILMS)) {
      const b = document.createElement('button');
      b.textContent = zh() ? f.zh : f.en;
      if (k === P.film) b.className = 'on';
      b.onclick = () => { P.film = k; sfx.click(); paint(); apply(); };
      films.append(b);
    }
    el.append(row(zh() ? '胶片滤镜' : 'Look', films));

    // 3. Focal Zoom (焦距)
    zoomInput = slider(15, 75, 1, 90 - P.fov, (v) => {
      P.fov = 90 - v;
      updateTelemetryBadge();
    });
    el.append(row(zh() ? '等效焦距' : 'Focal', zoomInput));

    // 4. Aperture Depth of Field (虚化光圈)
    el.append(row(zh() ? '光圈虚化' : 'Depth', slider(0, 6, 0.1, P.aperture, (v) => {
      P.aperture = v;
      apply();
      updateTelemetryBadge();
      renderGuideOverlay();
    })));

    // 5. Dutch-Angle Camera Roll (-25°..+25° + One-click Reset)
    const rollWrap = document.createElement('div');
    rollWrap.style.cssText = 'display:flex;align-items:center;gap:6px;width:100%;';
    rollInput = slider(-25, 25, 0.5, P.rollDeg, (v) => {
      P.rollDeg = clamp(v, -25, 25);
      if (rollReadout) rollReadout.textContent = `${P.rollDeg >= 0 ? '+' : ''}${P.rollDeg.toFixed(0)}°`;
      updateTelemetryBadge();
    });
    rollInput.style.flex = '1';
    const resetRollBtn = document.createElement('button');
    resetRollBtn.className = 'tiny-ok';
    resetRollBtn.style.cssText = 'font:inherit;font-size:11px;padding:2px 7px;border-radius:10px;border:1px solid rgba(31,32,27,.28);background:transparent;color:var(--ink-2);cursor:pointer;white-space:nowrap;';
    rollReadout = document.createElement('span');
    rollReadout.textContent = P.rollDeg === 0 ? (zh() ? '归零' : '0°') : `${P.rollDeg >= 0 ? '+' : ''}${P.rollDeg.toFixed(0)}°`;
    resetRollBtn.title = zh() ? '一键水平归零 (C / 0)' : 'Reset roll to 0° (C / 0)';
    resetRollBtn.append(rollReadout);
    resetRollBtn.onclick = () => {
      P.rollDeg = 0;
      if (rollInput) rollInput.value = 0;
      rollReadout.textContent = zh() ? '归零' : '0°';
      updateTelemetryBadge();
      sfx.tick();
    };
    rollWrap.append(rollInput, resetRollBtn);
    el.append(row(zh() ? '荷兰倾角' : 'Roll', rollWrap));

    // 6. Exposure & Vignette
    el.append(row(zh() ? '曝光补偿' : 'Exposure', slider(-1, 1, 0.05, P.exposure, (v) => { P.exposure = v; apply(); })));
    el.append(row(zh() ? '镜头暗角' : 'Vignette', slider(0, 0.8, 0.02, P.vig, (v) => { P.vig = v; apply(); })));

    // 7. Aspect Frame (画幅)
    el.append(row(zh() ? '电影画幅' : 'Aspect', (() => {
      const s = document.createElement('div');
      s.className = 'seg';
      for (const [v, n] of [[0, zh() ? '全画幅' : 'Full'], [0.06, '1.85:1'], [0.1, '2.35:1']]) {
        const b = document.createElement('button');
        b.textContent = n;
        if (P.bars === v) b.className = 'on';
        b.onclick = () => { P.bars = v; sfx.click(); paint(); apply(); renderGuideOverlay(); };
        s.append(b);
      }
      return s;
    })()));

    // 8. Composition Guides (构图线: 无 / 九宫格 / 黄金螺旋)
    el.append(row(zh() ? '构图辅助' : 'Guides', (() => {
      const s = document.createElement('div');
      s.className = 'seg';
      for (const gDef of GRIDS) {
        const b = document.createElement('button');
        b.textContent = zh() ? gDef.zh : gDef.en;
        if (P.grid === gDef.key) b.className = 'on';
        b.onclick = () => {
          if (gDef.key === 'spiral' && P.grid === 'spiral') {
            P.spiralFlip = (P.spiralFlip + 1) & 3;
          } else {
            P.grid = gDef.key;
          }
          sfx.click();
          paint();
          renderGuideOverlay();
        };
        s.append(b);
      }
      return s;
    })()));

    // 9. Master Watermark / Gallery Border (落款水印)
    el.append(row(zh() ? '落款装裱' : 'Mark', (() => {
      const s = document.createElement('div');
      s.className = 'seg';
      for (const mDef of MARKS) {
        const b = document.createElement('button');
        b.textContent = zh() ? mDef.zh : mDef.en;
        if (P.watermark === mDef.key) b.className = 'on';
        b.onclick = () => {
          P.watermark = mDef.key;
          P.seal = mDef.key !== 'none';
          sfx.click();
          paint();
        };
        s.append(b);
      }
      return s;
    })()));

    // 10. Shutter & Panel Actions
    const act = document.createElement('div');
    act.className = 'pact';
    const shot = document.createElement('button');
    shot.className = 'btn seal';
    shot.textContent = zh() ? '快门保存' : 'Save Photo';
    shot.onclick = () => P.capture();
    const hide = document.createElement('button');
    hide.className = 'btn';
    hide.textContent = zh() ? '收起 (H)' : 'Hide (H)';
    hide.onclick = () => el.classList.toggle('mini');
    const exit = document.createElement('button');
    exit.className = 'btn';
    exit.textContent = zh() ? '退出 (P)' : 'Exit (P)';
    exit.onclick = () => P.toggle(false);
    act.append(shot, hide, exit);
    el.append(act);

    updateTelemetryBadge();
  }

  function apply() {
    const g = engine.grade.uniforms;
    const f = FILMS[P.film] || FILMS.none;
    const sc = game.sky && game.sky.current;
    const expMul = Math.pow(2, P.exposure);
    if (P.film === 'none' && sc) {
      g.uTint.value.setRGB(sc.tint[0], sc.tint[1], sc.tint[2]).multiplyScalar(expMul);
      g.uLift.value.setRGB(sc.lift[0], sc.lift[1], sc.lift[2]);
      g.uSat.value = sc.sat;
    } else if (P.film === 'mono' || P.film === 'ink') {
      g.uTint.value.setRGB(f.tint[0], f.tint[1], f.tint[2]).multiplyScalar(expMul);
      g.uLift.value.setRGB(f.lift[0], f.lift[1], f.lift[2]);
      g.uSat.value = f.sat;
    } else {
      const st = sc ? sc.tint : [1, 1, 1];
      g.uTint.value.setRGB(f.tint[0] * st[0], f.tint[1] * st[1], f.tint[2] * st[2]).multiplyScalar(expMul);
      g.uLift.value.setRGB(f.lift[0], f.lift[1], f.lift[2]);
      g.uSat.value = f.sat;
    }
    g.uContrast.value = f.contrast;
    g.uGrain.value = f.grain;
    g.uVignette.value = P.vig;
    g.uBars.value = P.bars;
    g.uFocus.value.set(P.focus[0], P.focus[1], P.aperture);
  }

  // Ensure film grading & exposure stay authoritative after game.update()'s sky grade pass
  engine.beforeRender.push(() => {
    if (P.on) apply();
  });

  bus.on('resize', () => {
    if (P.on) renderGuideOverlay();
  });

  P.toggle = (on = !P.on) => {
    if (on === P.on) return;
    if (on && (game.state !== 'play' || ui.screen)) return;
    P.on = on;
    const g = engine.grade.uniforms;
    if (on) {
      saved = {
        tint: g.uTint.value.clone(),
        lift: g.uLift.value.clone(),
        sat: g.uSat.value,
        grain: g.uGrain.value,
        vig: g.uVignette.value,
        bars: g.uBars.value,
        contrast: g.uContrast.value
      };
      savedTime = {
        timeName: game.timeName,
        weatherName: game.weatherName,
        hour: game.hour,
        day: game.day,
        hadClock: !!(game.sky && game.sky.clock),
        clockHour: game.sky && game.sky.clock ? game.sky.clock.hour : game.hour,
        clockDay: game.sky && game.sky.clock ? game.sky.clock.day : game.day
      };
      savedDrag = profile.drag && game.modeId ? profile.drag[game.modeId] : undefined;
      P.light = 'keep';
      P.lightDirty = false;

      const cam = game.camera;
      P.pos.copy(cam.position);
      P.vel.set(0, 0, 0);
      _euler.setFromQuaternion(cam.quaternion, 'YXZ');
      P.yaw = P.yawT = _euler.y;
      P.pitch = P.pitchT = _euler.x;
      P.roll = 0;
      P.rollDeg = 0;
      P.fov = clamp(cam.fov, 15, 75);

      game.photo = P;
      game.paused = true;
      document.body.classList.add('photo-on');
      el.classList.remove('hidden', 'mini');
      paint();
      apply();
      renderGuideOverlay();
      sfx.click();
    } else {
      game.photo = null;
      game.paused = false;
      document.body.classList.remove('photo-on');
      el.classList.add('hidden');
      guideEl.style.display = 'none';

      if (P.lightDirty) {
        restoreSavedTime();
        P.lightDirty = false;
      }
      P.light = 'keep';

      if (savedDrag !== undefined && profile.drag && game.modeId) {
        profile.drag[game.modeId] = savedDrag;
      }
      if (saved) {
        g.uTint.value.copy(saved.tint);
        g.uLift.value.copy(saved.lift);
        g.uSat.value = saved.sat;
        g.uGrain.value = saved.grain;
        g.uVignette.value = saved.vig;
        g.uBars.value = saved.bars;
        g.uContrast.value = saved.contrast;
      }
      g.uFocus.value.z = 0;
    }
  };

  /* Second-order inertial drone camera: WASD/Arrows glide, R/F crane up/down, Shift boost,
     Q/E Dutch-angle roll (-25°..+25°), C/0 roll reset, drag pan/tilt, wheel zoom, click AF.
     Zero heap allocations per frame. */
  P.update = (dt, input) => {
    if (!P.on) return;
    const sdt = Math.min(Math.max(dt, 0.0005), 0.05);
    const k = input.keys;

    // 1. Desired drone velocity in horizontal camera basis + vertical crane
    _fwd.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    _right.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    _wish.set(0, 0, 0);
    if (k.has('KeyW') || k.has('ArrowUp')) _wish.add(_fwd);
    if (k.has('KeyS') || k.has('ArrowDown')) _wish.sub(_fwd);
    if (k.has('KeyD') || k.has('ArrowRight')) _wish.add(_right);
    if (k.has('KeyA') || k.has('ArrowLeft')) _wish.sub(_right);
    if (k.has('KeyR')) _wish.y += 1;
    if (k.has('KeyF')) _wish.y -= 1;

    const thrusting = _wish.lengthSq() > 1e-4;
    if (_wish.lengthSq() > 1) _wish.normalize();
    const maxSpd = (k.has('ShiftLeft') || k.has('ShiftRight')) ? 7.6 : 2.6;
    _wish.multiplyScalar(maxSpd);

    // Silky acceleration & natural coasting glide when WASD is released
    const velDamp = thrusting ? 8.8 : 4.8;
    P.vel.x = damp(P.vel.x, _wish.x, velDamp, sdt);
    P.vel.y = damp(P.vel.y, _wish.y, velDamp, sdt);
    P.vel.z = damp(P.vel.z, _wish.z, velDamp, sdt);
    if (!thrusting && P.vel.lengthSq() < 1e-6) P.vel.set(0, 0, 0);

    P.pos.addScaledVector(P.vel, sdt);

    // Soft swim tether (45 m) & terrain/water floor cushion with outward velocity cancellation
    const a = game.spot.angler;
    _off.subVectors(P.pos, a);
    const dist = _off.length();
    if (dist > 45) {
      _off.multiplyScalar(1 / dist);
      P.pos.copy(a).addScaledVector(_off, 45);
      const vOut = P.vel.dot(_off);
      if (vOut > 0) P.vel.addScaledVector(_off, -vOut);
    }
    const groundY = game.spot.heightFn ? game.spot.heightFn(P.pos.x, P.pos.z) : -99;
    const waterY = game.water ? game.water.heightAt(P.pos.x, P.pos.z, game.time) : -99;
    const minY = Math.max(groundY, waterY) + 0.08;
    const maxY = a.y + 28;
    if (P.pos.y < minY) {
      P.pos.y = minY;
      if (P.vel.y < 0) P.vel.y = 0;
    } else if (P.pos.y > maxY) {
      P.pos.y = maxY;
      if (P.vel.y > 0) P.vel.y = 0;
    }

    // 2. Dutch-Angle Roll via Q / E keys (-25° ~ +25°)
    const rollDir = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    if (rollDir !== 0) {
      P.rollDeg = clamp(P.rollDeg + rollDir * 28 * sdt, -25, 25);
      if (rollInput) rollInput.value = P.rollDeg;
      if (rollReadout) rollReadout.textContent = Math.abs(P.rollDeg) < 0.05 ? (zh() ? '归零' : '0°') : `${P.rollDeg >= 0 ? '+' : ''}${P.rollDeg.toFixed(0)}°`;
      updateTelemetryBadge();
    }

    // 3. Gimbal Pan / Tilt & Tap-to-Focus
    if (input.down && !P.dragging) { P.dragging = true; P.moved = 0; }
    if (P.dragging) {
      P.yawT -= input.dx * 0.0038;
      P.pitchT = clamp(P.pitchT - input.dy * 0.0038, -1.42, 1.42);
      P.moved += Math.abs(input.dx) + Math.abs(input.dy);
      if (!input.down) {
        P.dragging = false;
        if (P.moved < 4) {
          P.focus[0] = clamp(input.nx * 0.5 + 0.5, 0.04, 0.96);
          P.focus[1] = clamp(input.ny * 0.5 + 0.5, 0.04, 0.96);
          focusPulse = 0.65;
          apply();
          renderGuideOverlay();
          sfx.tick();
        }
      }
    }

    // 4. Smooth Focal Zoom
    if (input.wheel) {
      P.fov = clamp(P.fov + input.wheel * 2.5, 15, 75);
      if (zoomInput) zoomInput.value = 90 - P.fov;
      updateTelemetryBadge();
    }

    if (focusPulse > 0) {
      focusPulse = Math.max(0, focusPulse - sdt * 1.5);
      if (P.grid === 'none') renderGuideOverlay();
    }

    P.yaw = damp(P.yaw, P.yawT, 18, sdt);
    P.pitch = damp(P.pitch, P.pitchT, 18, sdt);
    P.roll = damp(P.roll, P.rollDeg * D2R, 11, sdt);

    const cam = game.camera;
    cam.position.copy(P.pos);
    cam.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
    cam.fov = damp(cam.fov, P.fov, 10, sdt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    apply();
  };

  /* Render one pristine frame (with HUD & composition guides hidden) and export PNG with the
     selected master watermark style: Cinnabar Stone Seal + Colophon, Hasselblad Matte, or Clean. */
  P.capture = () => {
    el.classList.add('hidden');
    guideEl.style.display = 'none';
    apply();
    game.render();

    const src = engine.renderer.domElement;
    const spotZh = game.spotDef ? game.spotDef.zh : '山水钓场';
    const spotEn = game.spotDef ? game.spotDef.en : 'Fishing Swim';
    const spotTitle = zh() ? spotZh : spotEn;
    const term = solarTermForDay(game.day || 105);
    const termLabel = zh() ? term[1] : term[2];
    const mood = TIME_POETRY[game.timeName] || TIME_POETRY.morning;
    const moodLabel = zh() ? mood.zh : mood.en;
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;

    const c = document.createElement('canvas');
    let x;

    if (P.watermark === 'hasselblad') {
      // Hasselblad / Fine-Art Gallery Matte White Frame: trims letterbox bars cleanly into paper aperture
      const cropY = Math.round(src.height * (P.bars || 0));
      const imgW = src.width;
      const imgH = Math.max(64, src.height - cropY * 2);
      const unit = Math.min(imgW, imgH);
      const pad = Math.max(18, Math.round(unit * 0.038));
      const botH = Math.max(58, Math.round(unit * 0.118));

      c.width = imgW + pad * 2;
      c.height = imgH + pad + botH;
      x = c.getContext('2d');

      // Warm museum cotton-rag baryta white matte
      x.fillStyle = '#faf8f4';
      x.fillRect(0, 0, c.width, c.height);

      // Ultra-subtle fine-art paper fiber grain along border
      const rng = mulberry32(90210);
      x.fillStyle = 'rgba(40, 34, 26, 0.018)';
      for (let i = 0; i < 420; i++) {
        x.fillRect(rng() * c.width, rng() * c.height, 1.5, 1.5);
      }

      // Draw active photograph inside crisp recessed aperture
      x.drawImage(src, 0, cropY, imgW, imgH, pad, pad, imgW, imgH);
      x.strokeStyle = 'rgba(24, 22, 19, 0.14)';
      x.lineWidth = Math.max(1, Math.round(unit * 0.0015));
      x.strokeRect(pad - 0.5, pad - 0.5, imgW + 1, imgH + 1);

      // Footer typography layout
      const footMidY = pad + imgH + botH * 0.52;
      const titlePx = Math.max(13, Math.round(botH * 0.25));
      const subPx = Math.max(10, Math.round(botH * 0.165));

      // Left: Cinnabar emblem dot + Spot & Brand + Solar Term / Time
      const dotR = Math.max(3.5, botH * 0.058);
      const leftX = pad + dotR;
      x.fillStyle = '#b83226';
      x.beginPath();
      x.arc(leftX, footMidY - botH * 0.12, dotR, 0, Math.PI * 2);
      x.fill();

      const textLeftX = leftX + dotR * 2.5;
      x.textAlign = 'left';
      x.textBaseline = 'middle';
      x.fillStyle = '#1b1a17';
      x.font = `400 ${titlePx}px "Ma Shan Zheng", "Noto Serif SC", Georgia, "Times New Roman", serif`;
      x.fillText(`${spotTitle}  ·  FIDA`, textLeftX, footMidY - botH * 0.12);

      x.fillStyle = 'rgba(38, 36, 32, 0.62)';
      x.font = `${subPx}px "Inter", "Noto Serif SC", Georgia, serif`;
      x.fillText(`${termLabel} · ${moodLabel} · ${dateStr}`, textLeftX, footMidY + botH * 0.17);

      // Right: Optical EXIF specs (Focal mm, Aperture f-stop, Shutter, ISO, Film Stock)
      const mm = focalLengthMm(game.camera.fov || P.fov);
      const fn = fStopString(P.aperture);
      const { shutter, iso } = shutterIsoString(game.timeName, P.exposure);
      const fStock = (FILMS[P.film] || FILMS.none).stock;
      const rightX = pad + imgW;

      x.textAlign = 'right';
      x.fillStyle = '#1d1c19';
      x.font = `600 ${Math.max(12, Math.round(botH * 0.22))}px "Inter", "Noto Serif SC", Georgia, serif`;
      x.fillText(`${mm}mm    ${fn}    ${shutter}    ${iso}`, rightX, footMidY - botH * 0.12);

      x.fillStyle = 'rgba(42, 40, 36, 0.54)';
      x.font = `500 ${Math.max(9, Math.round(botH * 0.145))}px "Inter", "Noto Serif SC", serif`;
      x.fillText(fStock, rightX, footMidY + botH * 0.17);

      // Delicate vertical hairline separator between left & right blocks
      const divX = rightX - Math.round(Math.max(185, botH * 3.65));
      if (divX > textLeftX + imgW * 0.34) {
        x.strokeStyle = 'rgba(30, 28, 24, 0.15)';
        x.lineWidth = Math.max(1, unit * 0.0014);
        x.beginPath();
        x.moveTo(divX, footMidY - botH * 0.26);
        x.lineTo(divX, footMidY + botH * 0.28);
        x.stroke();
      }
    } else {
      // Standard full-canvas export ('seal' or 'none')
      c.width = src.width;
      c.height = src.height;
      x = c.getContext('2d');
      x.drawImage(src, 0, 0);

      if (P.watermark === 'seal') {
        const s = Math.max(44, Math.round(c.height * 0.082));
        const m = Math.max(20, Math.round(c.height * 0.038));
        const barOffset = P.bars ? Math.round(c.height * P.bars) : 0;
        const bx = c.width - s - m;
        const by = c.height - s - m - barOffset;

        // Soft localized ink-wash scrim so calligraphic colophon stays legible over snow/mist/glare
        const scrimW = Math.round(s * 4.8);
        const scrimGrad = x.createRadialGradient(
          bx + s * 0.35, by + s * 0.62, s * 0.2,
          bx + s * 0.15, by + s * 0.62, scrimW * 0.78
        );
        scrimGrad.addColorStop(0, 'rgba(10, 12, 14, 0.28)');
        scrimGrad.addColorStop(0.65, 'rgba(10, 12, 14, 0.12)');
        scrimGrad.addColorStop(1, 'rgba(10, 12, 14, 0)');
        x.fillStyle = scrimGrad;
        x.fillRect(Math.max(0, bx - scrimW), Math.max(0, by - m), scrimW + s + m, s + m * 2);

        // Composite hand-carved weathered Cinnabar Stone Seal (photo shines through xuan-paper pores)
        const stamp = renderCinnabarSealStamp(s, (game.day || 105) * 97 + s);
        x.save();
        x.shadowColor = 'rgba(18, 8, 6, 0.28)';
        x.shadowBlur = Math.max(2, s * 0.04);
        x.shadowOffsetY = Math.max(1, s * 0.015);
        x.drawImage(stamp.canvas, bx - stamp.pad, by - stamp.pad);
        x.restore();

        // Poetic Solar-Term & Swim Colophon (节气钓场题跋) to the left of the seal
        const colX = bx - Math.round(m * 0.45);
        const mainFontPx = Math.max(14, Math.round(c.height * 0.025));
        const subFontPx = Math.max(11, Math.round(c.height * 0.0165));

        x.save();
        x.textAlign = 'right';
        x.textBaseline = 'alphabetic';
        x.shadowColor = 'rgba(0, 0, 0, 0.58)';
        x.shadowBlur = Math.max(3, c.height * 0.005);

        x.fillStyle = 'rgba(250, 244, 232, 0.94)';
        x.font = `400 ${mainFontPx}px "Ma Shan Zheng", "Noto Serif SC", "STKaiti", Georgia, serif`;
        x.fillText(`${spotTitle} · ${termLabel}${zh() ? ' · ' : ' · '}${moodLabel}`, colX, by + s * 0.58);

        const mm = focalLengthMm(game.camera.fov || P.fov);
        const fn = fStopString(P.aperture);
        x.fillStyle = 'rgba(238, 230, 216, 0.74)';
        x.font = `${subFontPx}px "Inter", "Noto Serif SC", Georgia, serif`;
        x.fillText(`Fida · ${mm}mm ${fn} · ${dateStr}`, colX, by + s * 0.88);
        x.restore();
      }
    }

    const url = c.toDataURL('image/png');
    P.lastUrl = url;
    const a = document.createElement('a');
    a.href = url;
    a.download = `fida_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    engine.grade.uniforms.uFlash.value = 0.6;
    sfx.click();
    setTimeout(() => sfx.tick(), 60);
    setTimeout(() => {
      if (P.on) {
        el.classList.remove('hidden');
        renderGuideOverlay();
      }
    }, 400);
    bus.emit('toast', 'photoSaved');
    bus.emit('photo');
  };

  window.addEventListener('keydown', (e) => {
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) {
      if (e.code !== 'Escape') return;
    }
    if (e.code === 'KeyP' && !e.repeat) {
      if (game.input && game.input.keyPressed) game.input.keyPressed.delete('KeyP');
      P.toggle();
      return;
    }
    if (!P.on) return;

    // Prevent Photo Mode shortcuts (Q/E roll, 0/C reset, G grid) from triggering fishing HUD actions
    if (game.input && game.input.keyPressed) {
      if (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyG' || e.code === 'KeyC' || e.code.startsWith('Digit')) {
        game.input.keyPressed.delete(e.code);
      }
    }

    if (e.code === 'KeyH' && !e.repeat) el.classList.toggle('mini');
    else if (e.code === 'Escape') P.toggle(false);
    else if ((e.code === 'KeyC' || e.code === 'Digit0') && !e.repeat) {
      P.rollDeg = 0;
      if (rollInput) rollInput.value = 0;
      if (rollReadout) rollReadout.textContent = zh() ? '归零' : '0°';
      updateTelemetryBadge();
      sfx.tick();
    } else if (e.code === 'KeyG' && !e.repeat) {
      const order = ['none', 'thirds', 'spiral'];
      P.grid = order[(order.indexOf(P.grid) + 1) % order.length];
      sfx.click();
      paint();
      renderGuideOverlay();
    }
  });

  return P;
}
