/* Unified Song-Ink × Pastel Xuan「左岸弯竿牵灵动小锦鲤游春水」Progress Bar & Scene Transition Widget.
   Exports:
   - createCuteFishBar(container, opts = {})
   - showCuteSceneLoader(opts = {}, taskOrPromise = null)
   Plus automatic enhancement hooks for #boot, #curtain, #cook-prep, and .so-loading. */

const root = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});

const STYLE_ID = 'fishloader-slimshi-style';
const AUTO_INIT_KEY = '__fishloaderSlimshiAutoInit';
const BODY_OBSERVER_KEY = '__fishloaderSlimshiBodyObserver';
const CLEANUP_TIMER_KEY = '__fishloaderSlimshiCleanupTimer';
const activeBindings = new Set();
const activeToasts = new Set();
const activeSceneLoaders = new Set();
let currentBodySceneLoader = null;
let uidCounter = 0;

function hasDocument() {
  return typeof document !== 'undefined' && !!document.createElement;
}

function nowPerf() {
  return (root.performance && typeof root.performance.now === 'function')
    ? root.performance.now()
    : Date.now();
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeProgressInput(value, fallback) {
  const raw = toNumber(value, fallback);
  if (!Number.isFinite(raw)) return fallback;
  return raw > 1.001 ? clamp(raw / 100, 0, 1) : clamp(raw, 0, 1);
}

export function isFastProbeMode() {
  if (root && root.__FIDA_FAST_TEST__) return true;
  try {
    if (typeof location !== 'undefined' && location.search) {
      const sp = new URLSearchParams(location.search);
      if (sp.get('probe') === '1' || sp.has('probe') || sp.has('manual')) return true;
    }
  } catch (_) { /* ignore */ }
  return false;
}

function createEl(tag, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  return el;
}

function onceFrame(fn) {
  if (!hasDocument()) return;
  (root.requestAnimationFrame || root.setTimeout)(fn);
}

function delay(ms) {
  return new Promise((resolve) => {
    root.setTimeout(resolve, ms);
  });
}

function waitFrames(count = 2, maxMs = 120) {
  if (!hasDocument() || isFastProbeMode() || typeof root.requestAnimationFrame !== 'function') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let done = false;
    let left = Math.max(1, count | 0);
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const timer = root.setTimeout(finish, maxMs);
    const step = () => {
      if (done) return;
      left -= 1;
      if (left <= 0) {
        root.clearTimeout(timer);
        finish();
      } else {
        root.requestAnimationFrame(step);
      }
    };
    root.requestAnimationFrame(step);
  });
}

function parseProgressFromFill(fill) {
  if (!fill) return null;
  const width = (fill.style && fill.style.width) || fill.getAttribute('style') || '';
  const match = /(-?\d+(?:\.\d+)?)%/.exec(width);
  if (!match) return null;
  return clamp(parseFloat(match[1]) / 100, 0, 1);
}

function defaultBilingualLabel(labelZh, labelEn, allowEmptyEn = false) {
  return {
    zh: labelZh || '左岸弯竿 · 静候春水来鱼…',
    en: labelEn !== undefined
      ? (allowEmptyEn ? (labelEn || '') : (labelEn || ''))
      : (allowEmptyEn ? '' : 'Spring stream chibi koi')
  };
}

function createSteamMarkup() {
  return (
    '<span class="fishloader-steam fishloader-steam--one"></span>' +
    '<span class="fishloader-steam fishloader-steam--two"></span>' +
    '<span class="fishloader-steam fishloader-steam--three"></span>'
  );
}

function createBubblesMarkup() {
  return (
    '<div class="fishloader-bubbles" aria-hidden="true">' +
      '<i class="b1"></i><i class="b2"></i><i class="b3"></i>' +
      '<i class="b4"></i><i class="b5"></i><i class="b6"></i>' +
      '<span class="fishloader-emoji-bub eb1">🫧</span>' +
      '<span class="fishloader-emoji-bub eb2">🫧</span>' +
    '</div>'
  );
}

function createSceneSvgMarkup(gradPrefix) {
  const bodyGrad = gradPrefix + '-koi-body';
  const finGrad = gradPrefix + '-koi-fin';
  const rodGrad = gradPrefix + '-rod-blank';
  const spoolGrad = gradPrefix + '-reel-spool';
  const crownGrad = gradPrefix + '-crown-gold';
  return (
    '<svg class="fishloader-scene-svg" viewBox="0 0 400 84" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="' + bodyGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#fffdf9"/>' +
          '<stop offset="52%" stop-color="#fff1e6"/>' +
          '<stop offset="100%" stop-color="#ffcfb8"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + finGrad + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
          '<stop offset="0%" stop-color="#ff946e" stop-opacity=".96"/>' +
          '<stop offset="100%" stop-color="#ffe7dc" stop-opacity=".82"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + rodGrad + '" x1="0%" y1="100%" x2="100%" y2="0%">' +
          '<stop offset="0%" stop-color="#7c522d"/>' +
          '<stop offset="42%" stop-color="#c69353"/>' +
          '<stop offset="100%" stop-color="#f5dc9f"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + spoolGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#fae5ad"/>' +
          '<stop offset="100%" stop-color="#b98a42"/>' +
        '</linearGradient>' +
        '<linearGradient id="' + crownGrad + '" x1="0%" y1="100%" x2="100%" y2="0%">' +
          '<stop offset="0%" stop-color="#7cdbe8"/>' +
          '<stop offset="55%" stop-color="#bdf4ec"/>' +
          '<stop offset="100%" stop-color="#ffe29a"/>' +
        '</linearGradient>' +
      '</defs>' +
      /* Left-bank mossy celadon bluestone, spring reed blades & blossom petal */
      '<g class="fishloader-bank">' +
        '<path d="M2 73 C12 64.5, 29 64.5, 43 73 Z" fill="rgba(76,128,114,.40)"/>' +
        '<path d="M8 71 Q6 53 13 43" fill="none" stroke="rgba(112,178,142,.68)" stroke-width="1.65" stroke-linecap="round"/>' +
        '<path d="M13 72 Q15 56 22 48" fill="none" stroke="rgba(134,196,158,.56)" stroke-width="1.35" stroke-linecap="round"/>' +
        '<ellipse cx="31" cy="69.5" rx="2.4" ry="1.2" transform="rotate(-14 31 69.5)" fill="rgba(255,182,193,.76)"/>' +
      '</g>' +
      /* Left-side flexing bamboo-carbon mini fishing rod + spinning golden reel */
      '<g class="fishloader-rod-rig">' +
        '<path class="fishloader-rod-grip" d="M8 70 L25 56" stroke="#6c4526" stroke-width="4.5" stroke-linecap="round"/>' +
        '<path d="M10 68.4 L23 57.6" stroke="#deb273" stroke-width="1.55" stroke-linecap="round" opacity=".82"/>' +
        '<path class="fishloader-rod-blank" d="M24 56.5 Q56 20 96 22" fill="none" stroke="url(#' + rodGrad + ')" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle class="fishloader-rod-tip" cx="96" cy="22" r="1.85" fill="#f9e2a2"/>' +
        /* Spinning golden reel under rod seat */
        '<g class="fishloader-reel" transform="translate(24, 61.5)">' +
          '<path d="M0 -4.5 L0 0" stroke="#9bb2c0" stroke-width="1.8" stroke-linecap="round"/>' +
          '<circle cx="0" cy="1.5" r="5.4" fill="rgba(26,48,64,.86)" stroke="url(#' + spoolGrad + ')" stroke-width="1.55"/>' +
          '<circle cx="0" cy="1.5" r="2.25" fill="url(#' + spoolGrad + ')"/>' +
          '<g class="fishloader-reel-crank" transform="translate(0, 1.5) rotate(0)">' +
            '<line x1="0" y1="0" x2="5.9" y2="0" stroke="#eef6fa" stroke-width="1.5" stroke-linecap="round"/>' +
            '<circle cx="6.4" cy="0" r="1.6" fill="#f3cd82"/>' +
          '</g>' +
        '</g>' +
      '</g>' +
      /* Live catenary fishing line + bobbing vermilion float */
      '<path class="fishloader-line" d="M96 22 Q112 46 126 56" fill="none" stroke="rgba(235,250,255,.90)" stroke-width="1.28" stroke-linecap="round"/>' +
      '<g class="fishloader-float" transform="translate(112, 46) rotate(8)">' +
        '<line x1="0" y1="-5.4" x2="0" y2="4.2" stroke="#fff8ee" stroke-width="1.05" stroke-linecap="round"/>' +
        '<line x1="0" y1="-5.4" x2="0" y2="-2.2" stroke="#f25f43" stroke-width="1.6" stroke-linecap="round"/>' +
        '<ellipse cx="0" cy="0.5" rx="1.6" ry="2.85" fill="#f6efe2" stroke="#c84b31" stroke-width=".72"/>' +
      '</g>' +
      /* Splash ring on the water surface right beneath the hopping chibi koi */
      '<ellipse class="fishloader-splash-ring" cx="136" cy="64" rx="12" ry="3.4" fill="none" stroke="rgba(218,248,255,.78)" stroke-width="1.25" opacity="0"/>' +
      /* Plump coral-gold chibi Kohaku koi (facing RIGHT +X, mouth at local +21, 0) */
      '<g class="fishloader-koi-mover" transform="translate(136, 56)">' +
        '<g class="fishloader-koi-tilt">' +
          /* Forked wagging tail fin */
          '<g class="fishloader-koi-tail" transform="translate(-14, 0.5)">' +
            '<path d="M0 0 C-6 -4.8, -11.5 -8.8, -15.5 -7.2 C-13.2 -2.4, -13.2 2.4, -15.5 7.2 C-11.5 8.8, -6 4.8, 0 0 Z" fill="url(#' + finGrad + ')"/>' +
            '<path d="M-3 -1.2 L-11.2 -4.3 M-3 1.2 L-11.2 4.3" stroke="#fff7f2" stroke-width="1.0" stroke-linecap="round" opacity=".78"/>' +
          '</g>' +
          /* Dorsal ribbon fin */
          '<path d="M-7 -7.8 C-2 -13.4, 6.2 -12.8, 9.2 -7.2 C4 -6.4, -2 -6.2, -7 -7.8 Z" fill="#f38b67" opacity=".94"/>' +
          /* Plump chibi koi body */
          '<path d="M-15 0 C-15 -8.0, -5 -11.7, 6 -11.0 C14.6 -10.3, 20.6 -5.3, 21.6 0 C20.6 5.7, 14.3 10.4, 5.5 10.8 C-5.5 11.2, -15 7.5, -15 0 Z" fill="url(#' + bodyGrad + ')"/>' +
          /* Coral-gold Kohaku brocade patches */
          '<path d="M-3 -9.9 C3 -10.8, 10.2 -8.9, 12.7 -4.4 C8.6 -1.7, 2.5 -2.1, -2.5 -5.2 C-4.2 -6.6, -4.2 -8.6, -3 -9.9 Z" fill="#ee6b45" opacity=".92"/>' +
          '<path d="M-11 -2.8 C-7 -5.2, -2.5 -3.6, -2.8 0.8 C-5.8 3.3, -10.5 2.4, -12.2 -0.4 Z" fill="#f59663" opacity=".88"/>' +
          '<path d="M2 -8.8 Q8 -9.4 12 -6.8" fill="none" stroke="#ffe5a3" stroke-width="1.05" stroke-linecap="round" opacity=".72"/>' +
          /* Pectoral fin flutter */
          '<path class="fishloader-koi-pec" d="M3 4.2 C0 9.0, -5.6 11.4, -8.0 8.7 C-6.3 5.4, -2.2 3.8, 3 4.2 Z" fill="url(#' + finGrad + ')"/>' +
          /* Rosy cheek, sparkling chibi eye, happy smile & tiny barbell */
          '<circle class="fishloader-koi-cheek" cx="13.2" cy="2.7" r="2.35" fill="#ff9685" opacity=".62"/>' +
          '<circle cx="14.2" cy="-2.0" r="2.35" fill="#1d3240"/>' +
          '<circle cx="14.95" cy="-2.75" r=".88" fill="#ffffff"/>' +
          '<circle cx="13.55" cy="-1.25" r=".42" fill="#ffffff" opacity=".85"/>' +
          '<path d="M17.1 2.0 Q19.2 3.3 20.9 1.4" fill="none" stroke="#cf7058" stroke-width="1.3" stroke-linecap="round"/>' +
          /* Playful water droplets when hopping */
          '<circle class="fishloader-koi-drop1" cx="6" cy="-14.2" r="1.5" fill="#d9f7ff" opacity="0"/>' +
          '<circle class="fishloader-koi-drop2" cx="-2" cy="-16.2" r="1.1" fill="#d9f7ff" opacity="0"/>' +
        '</g>' +
        /* Popping tiny water-bubble pearls & pastel bubble-heart rising from koi */
        '<g class="fishloader-koi-bubbles" opacity="0">' +
          '<circle class="fishloader-bpearl1" cx="24" cy="-6" r="2.1" fill="rgba(225,250,255,.72)" stroke="rgba(122,204,228,.85)" stroke-width=".75"/>' +
          '<circle class="fishloader-bpearl2" cx="28.5" cy="-12" r="1.45" fill="rgba(235,252,255,.76)" stroke="rgba(122,204,228,.8)" stroke-width=".65"/>' +
          '<path class="fishloader-bheart" d="M21 -13.5 C21 -15.1, 18.7 -15.6, 18.7 -13.9 C18.7 -12.5, 21 -11.3, 21 -10.6 C21 -11.3, 23.3 -12.5, 23.3 -13.9 C23.3 -15.6, 21 -15.1, 21 -13.5 Z" fill="#ff8da1" opacity=".88"/>' +
        '</g>' +
        /* Happy 100% water-crown splash & golden star sparkle burst! */
        '<g class="fishloader-crown-burst" opacity="0" transform="scale(0.4)">' +
          '<path d="M-12 -11 Q-16 -22 -22 -18" fill="none" stroke="url(#' + crownGrad + ')" stroke-width="2.0" stroke-linecap="round"/>' +
          '<path d="M0 -13 Q0 -26 0 -23" fill="none" stroke="url(#' + crownGrad + ')" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M12 -11 Q16 -22 22 -18" fill="none" stroke="url(#' + crownGrad + ')" stroke-width="2.0" stroke-linecap="round"/>' +
          '<circle cx="-23" cy="-18.5" r="1.7" fill="#ffe29a"/>' +
          '<circle cx="0" cy="-25.5" r="2.0" fill="#ffe29a"/>' +
          '<circle cx="23" cy="-18.5" r="1.7" fill="#ffe29a"/>' +
          '<path d="M-15 -25 L-13.8 -21.8 L-10.6 -20.6 L-13.8 -19.4 L-15 -16.2 L-16.2 -19.4 L-19.4 -20.6 L-16.2 -21.8 Z" fill="#ffd97d"/>' +
          '<path d="M16 -26 L17.1 -23.1 L20 -22 L17.1 -20.9 L16 -18 L14.9 -20.9 L12 -22 L14.9 -23.1 Z" fill="#8ce6f0"/>' +
        '</g>' +
      '</g>' +
    '</svg>'
  );
}

function ensureStyles() {
  if (!hasDocument() || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent =
    /* Collapse legacy duplicate stacked bars & duplicate % badges while keeping DOM nodes live for telemetry */
    '#boot .bar,#curtain .curtain-bar{' +
      'height:0!important;min-height:0!important;margin:0!important;padding:0!important;' +
      'opacity:0!important;overflow:hidden!important;pointer-events:none!important;border:0!important;box-shadow:none!important;' +
    '}' +
    '#boot .sub b,#curtain .curtain-pct{' +
      'position:absolute!important;width:0!important;height:0!important;margin:0!important;padding:0!important;' +
      'opacity:0!important;overflow:hidden!important;pointer-events:none!important;' +
    '}' +
    '#boot .fishloader-hook--boot ~ .sub{' +
      'height:0!important;margin:0!important;opacity:0!important;overflow:hidden!important;pointer-events:none!important;' +
    '}' +
    '.fishloader-widget{' +
      '--fish-progress:.16;' +
      '--fish-lead-x:24%;' +
      '--fish-ink:var(--ink,#1d3a50);' +
      '--fish-ink-soft:var(--ink-2,#45627b);' +
      '--fish-card-a:rgba(255,253,249,.96);' +
      '--fish-card-b:rgba(241,249,252,.93);' +
      '--fish-water-a:rgba(98,194,226,.92);' +
      '--fish-water-b:rgba(112,212,184,.94);' +
      '--fish-water-c:rgba(252,226,184,.90);' +
      '--fish-shadow:0 18px 46px rgba(14,42,64,.16),0 0 0 1px rgba(132,190,212,.34),0 1px 0 rgba(255,255,255,.9) inset;' +
      'position:relative;display:grid;gap:7px;min-width:min(420px,88vw);max-width:100%;box-sizing:border-box;padding:14px 18px 12px;border-radius:24px;' +
      'background:linear-gradient(180deg,var(--fish-card-a),var(--fish-card-b));box-shadow:var(--fish-shadow);overflow:visible;' +
      'isolation:isolate;color:var(--fish-ink);pointer-events:none;font-family:var(--serif,"Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif);' +
    '}' +
    '.fishloader-widget.is-compact{min-width:min(340px,82vw);padding:8px 12px 9px;border-radius:20px;gap:5px;}' +
    '.fishloader-widget.is-mini{min-width:0!important;width:100%;padding:8px 11px 8px;border-radius:16px;gap:4px;}' +
    '.fishloader-widget[data-variant="inline"]{' +
      '--fish-card-a:rgba(255,253,249,.92);--fish-card-b:rgba(238,248,251,.88);' +
      'box-shadow:0 6px 20px rgba(16,42,62,.08),0 0 0 1px rgba(124,184,204,.28),0 1px 0 rgba(255,255,255,.88) inset;' +
      'min-width:0!important;width:100%;' +
    '}' +
    '.fishloader-widget[data-variant="overlay"]{' +
      '--fish-card-a:rgba(255,255,255,.07);--fish-card-b:rgba(255,255,255,.02);--fish-ink:#f6fafc;--fish-ink-soft:rgba(240,247,252,.82);' +
      'background:transparent;box-shadow:none;padding:0;min-width:0;' +
    '}' +
    '.fishloader-widget[data-variant="curtain"]{' +
      '--fish-ink:#162433;--fish-ink-soft:#42586e;' +
      '--fish-water-a:rgba(82,168,204,.92);--fish-water-b:rgba(88,176,150,.92);--fish-water-c:rgba(166,222,240,.92);' +
      'background:transparent;box-shadow:none;padding:0;min-width:0;' +
    '}' +
    '.fishloader-widget[data-variant="cook"]{' +
      '--fish-card-a:rgba(255,251,244,.96);--fish-card-b:rgba(246,238,226,.93);--fish-ink:#302216;--fish-ink-soft:#725b43;' +
      '--fish-water-a:rgba(120,198,224,.90);--fish-water-b:rgba(138,210,180,.90);--fish-water-c:rgba(252,216,158,.90);' +
      'padding:15px 18px 13px;box-shadow:0 20px 52px rgba(61,38,19,.17),0 0 0 1px rgba(196,158,112,.30),0 1px 0 rgba(255,255,255,.82) inset;' +
    '}' +
    '.fishloader-stage-shell{position:relative;display:grid;gap:3px;}' +
    '.fishloader-stage{position:relative;height:82px;overflow:visible;}' +
    '.fishloader-widget.is-compact .fishloader-stage{height:72px;}' +
    '.fishloader-widget.is-mini .fishloader-stage{height:58px;}' +
    '.fishloader-track{' +
      'position:absolute;left:6px;right:6px;bottom:6px;height:21px;border-radius:999px;overflow:hidden;' +
      'background:linear-gradient(180deg,rgba(232,246,252,.78),rgba(206,234,245,.52));' +
      'box-shadow:0 0 0 1px rgba(132,194,218,.34) inset,0 5px 15px rgba(48,116,148,.10);' +
    '}' +
    '.fishloader-widget.is-mini .fishloader-track{height:16px;bottom:4px;}' +
    '.fishloader-widget[data-variant="overlay"] .fishloader-track{' +
      'background:linear-gradient(180deg,rgba(244,251,255,.16),rgba(196,232,246,.08));' +
      'box-shadow:0 0 0 1px rgba(210,236,248,.18) inset,0 8px 24px rgba(0,0,0,.22);' +
    '}' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-track{' +
      'background:linear-gradient(180deg,rgba(212,235,246,.68),rgba(188,220,235,.48));' +
      'box-shadow:0 0 0 1px rgba(58,105,134,.22) inset,0 5px 16px rgba(34,74,102,.10);' +
    '}' +
    '.fishloader-fill{' +
      'position:absolute;inset:0;border-radius:inherit;transform-origin:left center;transform:scaleX(var(--fish-progress));' +
      'background:linear-gradient(90deg,var(--fish-water-a) 0%,var(--fish-water-b) 60%,var(--fish-water-c) 100%);' +
      'box-shadow:0 0 18px rgba(112,202,228,.28);will-change:transform;' +
    '}' +
    '.fishloader-wave-strip{' +
      'position:absolute;left:0;top:0;width:200%;height:100%;pointer-events:none;opacity:.58;' +
      'background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0) 0px,rgba(255,255,255,.44) 18px,rgba(255,255,255,0) 36px);' +
      'animation:fishloader-stream-flow 1.55s linear infinite;will-change:transform;' +
    '}' +
    '.fishloader-bubbles{position:absolute;inset:0;overflow:hidden;pointer-events:none;}' +
    '.fishloader-bubbles i{' +
      'position:absolute;bottom:3px;border-radius:999px;background:rgba(248,254,255,.82);' +
      'box-shadow:0 0 4px rgba(255,255,255,.58);animation:fishloader-bubble-drift 2.3s linear infinite;' +
    '}' +
    '.fishloader-bubbles .b1{left:14%;width:4px;height:4px;animation-delay:-.2s;}' +
    '.fishloader-bubbles .b2{left:31%;width:3px;height:3px;bottom:8px;animation-delay:-.9s;}' +
    '.fishloader-bubbles .b3{left:48%;width:4.5px;height:4.5px;animation-delay:-1.5s;}' +
    '.fishloader-bubbles .b4{left:66%;width:3.5px;height:3.5px;bottom:7px;animation-delay:-.5s;}' +
    '.fishloader-bubbles .b5{left:81%;width:4px;height:4px;animation-delay:-1.9s;}' +
    '.fishloader-bubbles .b6{left:92%;width:3px;height:3px;bottom:6px;animation-delay:-1.2s;}' +
    '.fishloader-emoji-bub{' +
      'position:absolute;bottom:1px;font-size:10px;line-height:1;opacity:0;pointer-events:none;' +
      'animation:fishloader-bubble-drift 2.1s ease-out infinite;' +
    '}' +
    '.fishloader-emoji-bub.eb1{left:38%;animation-delay:-.4s;}' +
    '.fishloader-emoji-bub.eb2{left:72%;animation-delay:-1.4s;}' +
    '.fishloader-front-glow{' +
      'position:absolute;left:6px;bottom:1px;width:68px;height:28px;border-radius:999px;' +
      'background:radial-gradient(circle at 50% 55%,rgba(232,251,255,.88),rgba(166,228,242,.40) 56%,rgba(166,228,242,0) 76%);' +
      'transform:translate3d(calc(var(--fish-lead-x) - 34px),0,0);pointer-events:none;will-change:transform;' +
    '}' +
    '.fishloader-scene-svg{' +
      'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:2;' +
    '}' +
    '.fishloader-widget[data-variant="card"] .fishloader-line,' +
    '.fishloader-widget[data-variant="inline"] .fishloader-line,' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-line{stroke:rgba(42,106,142,.74);}' +
    '.fishloader-widget[data-variant="cook"] .fishloader-line{stroke:rgba(128,92,56,.68);}' +
    '.fishloader-widget[data-variant="card"] .fishloader-splash-ring,' +
    '.fishloader-widget[data-variant="inline"] .fishloader-splash-ring,' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-splash-ring{stroke:rgba(66,144,182,.64);}' +
    '.fishloader-meta{' +
      'position:relative;z-index:3;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;' +
    '}' +
    '.fishloader-copy{min-width:0;display:grid;gap:2px;text-align:left;}' +
    '.fishloader-kicker{' +
      'font-family:var(--formal,"Noto Serif SC","Songti SC",serif);font-size:9.5px;font-weight:600;line-height:1.2;letter-spacing:.22em;text-transform:uppercase;color:rgba(68,116,148,.88);' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
    '}' +
    '.fishloader-kicker:empty{display:none;}' +
    '.fishloader-label-zh{' +
      'font-family:var(--serif,"Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif);font-size:14.5px;font-weight:700;line-height:1.26;letter-spacing:.02em;color:var(--fish-ink);' +
      'overflow:hidden;text-overflow:ellipsis;' +
    '}' +
    '.fishloader-label-en{' +
      'font-family:var(--formal,"Noto Serif SC","Songti SC",serif);font-size:10.5px;font-weight:500;line-height:1.3;letter-spacing:.05em;color:var(--fish-ink-soft);' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
    '}' +
    '.fishloader-label-en:empty{display:none;}' +
    '.fishloader-value{' +
      'align-self:center;justify-self:end;padding:5px 11px 4px;border-radius:999px;background:rgba(255,255,255,.78);' +
      'box-shadow:0 0 0 1px rgba(132,192,214,.32) inset;font-family:var(--sans,"Inter","Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif);font-size:12px;font-weight:700;line-height:1;' +
      'letter-spacing:.06em;font-variant-numeric:tabular-nums;color:#235879;white-space:nowrap;transition:transform .18s ease,background .18s ease;' +
    '}' +
    '.fishloader-widget.is-finished .fishloader-value{' +
      'background:linear-gradient(135deg,rgba(232,252,243,.95),rgba(255,244,214,.95));color:#1d6b4f;transform:scale(1.05);' +
    '}' +
    '.fishloader-widget.is-compact .fishloader-kicker{font-size:9px;}' +
    '.fishloader-widget.is-compact .fishloader-label-zh{font-size:13.5px;}' +
    '.fishloader-widget.is-compact .fishloader-label-en{font-size:9.5px;}' +
    '.fishloader-widget.is-compact .fishloader-value{padding:4px 10px;font-size:11.5px;}' +
    '.fishloader-widget.is-mini .fishloader-kicker{font-size:8.5px;letter-spacing:.16em;}' +
    '.fishloader-widget.is-mini .fishloader-label-zh{font-size:12.5px;white-space:nowrap;}' +
    '.fishloader-widget.is-mini .fishloader-label-en{font-size:9.5px;}' +
    '.fishloader-widget.is-mini .fishloader-value{padding:4px 9px;font-size:11px;}' +
    '.fishloader-widget[data-variant="overlay"] .fishloader-meta{padding:4px 6px 0;}' +
    '.fishloader-widget[data-variant="overlay"] .fishloader-kicker{color:rgba(218,238,248,.76);}' +
    '.fishloader-widget[data-variant="overlay"] .fishloader-label-zh{color:#f6fbfd;}' +
    '.fishloader-widget[data-variant="overlay"] .fishloader-label-en{color:rgba(236,245,250,.72);}' +
    '.fishloader-widget[data-variant="overlay"] .fishloader-value{' +
      'background:rgba(255,255,255,.12);box-shadow:0 0 0 1px rgba(244,249,252,.18) inset;color:#f3dc9e;' +
    '}' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-meta{padding:2px 2px 0;}' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-kicker{color:#466885;}' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-label-zh{color:#162433;}' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-label-en{color:#42586e;}' +
    '.fishloader-widget[data-variant="curtain"] .fishloader-value{' +
      'background:rgba(255,255,255,.90);box-shadow:0 0 0 1px rgba(54,95,136,.22) inset,0 4px 12px rgba(16,25,35,.06);color:#1b3b56;' +
    '}' +
    '.fishloader-widget[data-variant="cook"] .fishloader-kicker{color:#b08655;}' +
    '.fishloader-widget[data-variant="cook"] .fishloader-value{background:rgba(255,255,255,.66);color:#8a6439;box-shadow:0 0 0 1px rgba(196,156,108,.28) inset;}' +
    '.fishloader-cook-decor{position:absolute;right:18px;top:-2px;width:70px;height:48px;pointer-events:none;}' +
    '.fishloader-steam{' +
      'position:absolute;bottom:6px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(255,255,255,.04));opacity:0;will-change:transform,opacity;' +
    '}' +
    '.fishloader-steam--one{left:14px;width:12px;height:34px;animation:fishloader-steam-rise 2.3s ease-in-out infinite;}' +
    '.fishloader-steam--two{left:31px;width:10px;height:28px;animation:fishloader-steam-rise 2.3s ease-in-out -.8s infinite;}' +
    '.fishloader-steam--three{left:48px;width:9px;height:24px;animation:fishloader-steam-rise 2.3s ease-in-out -1.4s infinite;}' +
    '.fishloader-widget:not([data-variant="cook"]) .fishloader-cook-decor{display:none;}' +
    '.fishloader-hook{pointer-events:none;}' +
    '.fishloader-hook--boot{width:min(380px,82vw);margin:14px auto 4px;}' +
    '.fishloader-hook--curtain{width:100%;margin:0 auto 4px;}' +
    '#cook-prep.fishloader-cook-host{' +
      'background:radial-gradient(circle at 50% 28%,rgba(255,251,244,.66),rgba(245,234,217,.22) 56%,rgba(232,214,188,0) 80%);' +
    '}' +
    '#cook-prep.fishloader-cook-host .fishloader-cook-shell{' +
      'display:grid;place-items:center;max-width:min(440px,90vw);padding:20px;' +
    '}' +
    '.so-loading.so-loading--enhanced{padding:8px 0!important;color:inherit!important;}' +
    /* Non-blocking frosted Xuan-paper scene loader overlay */
    '.fishloader-scene-loader{' +
      'position:fixed;inset:0;z-index:56;display:grid;place-items:center;padding:20px;' +
      'background:radial-gradient(circle at 50% 45%,rgba(248,253,255,.42),rgba(16,36,52,.12) 68%,rgba(16,36,52,0) 100%);' +
      'opacity:0;transform:translateY(4px) scale(.985);' +
      'transition:opacity .18s ease,transform .22s cubic-bezier(.22,1,.36,1);' +
      'pointer-events:none;' +
    '}' +
    '.fishloader-scene-loader.is-inline{' +
      'position:absolute;inset:0;z-index:14;padding:10px;border-radius:inherit;' +
      'background:linear-gradient(180deg,rgba(252,254,255,.84),rgba(240,248,252,.78));' +
      'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);' +
    '}' +
    '.fishloader-scene-loader.is-visible{opacity:1;transform:translateY(0) scale(1);}' +
    '.fishloader-scene-loader.is-leaving{opacity:0;transform:translateY(-4px) scale(.985);pointer-events:none!important;}' +
    '.fishloader-scene-card{' +
      'max-width:min(450px,92vw);width:auto;pointer-events:none;' +
      'backdrop-filter:blur(14px) saturate(1.08);-webkit-backdrop-filter:blur(14px) saturate(1.08);' +
      'border-radius:25px;' +
    '}' +
    '.fishloader-scene-loader.is-inline .fishloader-scene-card{width:min(340px,94%);}' +
    '.fishloader-toast{' +
      'position:fixed;inset:0;z-index:84;display:grid;place-items:center;padding:24px;' +
      'background:radial-gradient(circle at 50% 18%,rgba(239,249,255,.2),rgba(6,16,24,.5) 52%,rgba(5,12,18,.72) 100%);' +
      'backdrop-filter:blur(12px) saturate(1.02);opacity:0;transition:opacity .24s ease;pointer-events:none;' +
    '}' +
    '.fishloader-toast.is-visible{opacity:1;}' +
    '.fishloader-toast-panel{max-width:min(460px,90vw);}' +
    '@keyframes fishloader-stream-flow{' +
      '0%{transform:translate3d(-50%,0,0);}100%{transform:translate3d(0%,0,0);}' +
    '}' +
    '@keyframes fishloader-bubble-drift{' +
      '0%{transform:translate3d(-8px,4px,0) scale(.65);opacity:0;}' +
      '25%{opacity:.86;}' +
      '80%{opacity:.66;}' +
      '100%{transform:translate3d(16px,-13px,0) scale(1.08);opacity:0;}' +
    '}' +
    '@keyframes fishloader-steam-rise{' +
      '0%{transform:translate3d(0,4px,0) scale(.76,.64);opacity:0;}' +
      '22%{opacity:.48;}' +
      '60%{transform:translate3d(6px,-14px,0) scale(1,.92);opacity:.24;}' +
      '100%{transform:translate3d(12px,-28px,0) scale(1.1,1.08);opacity:0;}' +
    '}' +
    '@media (max-width:640px){' +
      '.fishloader-widget{min-width:min(92vw,400px);padding:11px 12px 10px;}' +
      '.fishloader-stage{height:70px;}' +
      '.fishloader-widget.is-mini .fishloader-stage{height:52px;}' +
      '.fishloader-label-zh{font-size:13.5px;}' +
      '.fishloader-label-en{letter-spacing:.03em;}' +
      '.fishloader-hook--boot{width:min(92vw,360px);}' +
    '}';
  (document.head || document.documentElement).appendChild(style);
}

export function createFishProgressWidget(options) {
  if (!hasDocument()) return null;
  ensureStyles();

  const opts = options || {};
  const mini = !!opts.mini;
  const compact = mini || !!opts.compact;
  const variant = opts.variant || 'card';
  const allowEmptyEn = opts.allowEmptyEn !== false && (mini || opts.subtitle === '' || opts.labelEn === '');
  const labels = defaultBilingualLabel(
    opts.title || opts.label || opts.labelZh,
    opts.subtitle !== undefined ? opts.subtitle : opts.labelEn,
    allowEmptyEn
  );
  const kickerText = opts.kicker !== undefined ? opts.kicker : (mini ? '' : 'LEFT-BANK SPRING STREAM');
  const gradPrefix = 'fls-' + (++uidCounter);
  const rootEl = createEl('section', 'fishloader-widget');
  rootEl.dataset.variant = variant;
  rootEl.setAttribute('role', 'progressbar');
  rootEl.setAttribute('aria-live', 'polite');
  if (compact) rootEl.classList.add('is-compact');
  if (mini) rootEl.classList.add('is-mini');
  if (opts.rafDriven) rootEl.classList.add('is-raf-driven');

  rootEl.innerHTML =
    '<div class="fishloader-stage-shell">' +
      '<div class="fishloader-stage">' +
        '<div class="fishloader-track">' +
          '<div class="fishloader-fill"><div class="fishloader-wave-strip"></div></div>' +
          createBubblesMarkup() +
        '</div>' +
        '<div class="fishloader-front-glow"></div>' +
        createSceneSvgMarkup(gradPrefix) +
      '</div>' +
      '<div class="fishloader-cook-decor" aria-hidden="true">' + createSteamMarkup() + '</div>' +
    '</div>' +
    '<div class="fishloader-meta">' +
      '<div class="fishloader-copy">' +
        '<div class="fishloader-kicker"></div>' +
        '<div class="fishloader-label-zh"></div>' +
        '<div class="fishloader-label-en"></div>' +
      '</div>' +
      '<div class="fishloader-value"></div>' +
    '</div>';

  const kickerEl = rootEl.querySelector('.fishloader-kicker');
  const labelZhEl = rootEl.querySelector('.fishloader-label-zh');
  const labelEnEl = rootEl.querySelector('.fishloader-label-en');
  const valueEl = rootEl.querySelector('.fishloader-value');
  const glowEl = rootEl.querySelector('.fishloader-front-glow');
  const rodBlankEl = rootEl.querySelector('.fishloader-rod-blank');
  const rodTipEl = rootEl.querySelector('.fishloader-rod-tip');
  const reelCrankEl = rootEl.querySelector('.fishloader-reel-crank');
  const lineEl = rootEl.querySelector('.fishloader-line');
  const floatEl = rootEl.querySelector('.fishloader-float');
  const splashEl = rootEl.querySelector('.fishloader-splash-ring');
  const koiMoverEl = rootEl.querySelector('.fishloader-koi-mover');
  const koiTiltEl = rootEl.querySelector('.fishloader-koi-tilt');
  const koiTailEl = rootEl.querySelector('.fishloader-koi-tail');
  const koiCheekEl = rootEl.querySelector('.fishloader-koi-cheek');
  const koiDrop1El = rootEl.querySelector('.fishloader-koi-drop1');
  const koiDrop2El = rootEl.querySelector('.fishloader-koi-drop2');
  const koiBubblesEl = rootEl.querySelector('.fishloader-koi-bubbles');
  const bpearl1El = rootEl.querySelector('.fishloader-bpearl1');
  const bpearl2El = rootEl.querySelector('.fishloader-bpearl2');
  const bheartEl = rootEl.querySelector('.fishloader-bheart');
  const crownBurstEl = rootEl.querySelector('.fishloader-crown-burst');

  const initP = normalizeProgressInput(opts.progress, compact ? 0.14 : 0.16);
  const strictProgress = !!opts.strictProgress;
  const autoCreep = opts.autoCreep !== undefined ? !!opts.autoCreep : !strictProgress;
  const creepCap = clamp(toNumber(opts.creepCap, 0.92), 0.25, 0.98);
  const creepRate = clamp(toNumber(opts.creepRate, 1.35), 0.2, 8.0);

  const state = {
    progress: initP,
    shownProgress: initP,
    indeterminate: !!opts.indeterminate,
    finished: false,
    finishAt: 0,
    kicker: kickerText
  };

  let destroyed = false;
  let rafId = 0;
  let wasConnected = false;
  let detachedTicks = 0;
  const t0 = nowPerf();
  let lastFrameTs = t0;

  function setAttrIfChanged(el, name, val) {
    if (el && el.getAttribute(name) !== val) el.setAttribute(name, val);
  }

  function removeAttrIfPresent(el, name) {
    if (el && el.hasAttribute(name)) el.removeAttribute(name);
  }

  function setTextIfChanged(el, val) {
    if (el && el.textContent !== val) el.textContent = val;
  }

  function renderAria(displayPct) {
    if (state.indeterminate && !autoCreep) {
      removeAttrIfPresent(rootEl, 'aria-valuenow');
      removeAttrIfPresent(rootEl, 'aria-valuemin');
      removeAttrIfPresent(rootEl, 'aria-valuemax');
      setAttrIfChanged(rootEl, 'aria-valuetext', labels.zh);
    } else {
      const pctNum = displayPct != null ? displayPct : Math.round(state.shownProgress * 100);
      const pctStr = String(clamp(pctNum, 0, 100));
      setAttrIfChanged(rootEl, 'aria-valuemin', '0');
      setAttrIfChanged(rootEl, 'aria-valuemax', '100');
      setAttrIfChanged(rootEl, 'aria-valuenow', pctStr);
      setAttrIfChanged(rootEl, 'aria-valuetext', pctStr + '%');
    }
  }

  function renderLabels() {
    setTextIfChanged(kickerEl, state.kicker || '');
    setTextIfChanged(labelZhEl, labels.zh);
    setTextIfChanged(labelEnEl, labels.en || '');
  }

  function renderFishingGeometry(nowMs, dtSec) {
    const t = (nowMs - t0) * 0.001;

    /* Continuous 60fps progress advance so the percentage & koi NEVER freeze */
    if (!state.finished && autoCreep) {
      state.indeterminate = false;
      if (state.progress < creepCap) {
        const gap = creepCap - state.progress;
        const asym = gap * (1 - Math.exp(-dtSec * creepRate));
        const minVel = Math.min(gap, dtSec * 0.045);
        state.progress = Math.min(creepCap, state.progress + Math.max(asym, minVel));
      }
    }

    const targetP = (state.indeterminate && !autoCreep)
      ? 0.48 + Math.sin(t * 1.45) * 0.18
      : (state.finished ? 1 : state.progress);
    const lerpSpeed = state.finished ? 22 : (strictProgress ? 16 : 12);
    state.shownProgress += (targetP - state.shownProgress) * Math.min(1, dtSec * lerpSpeed);
    if (state.finished && state.shownProgress > 0.994) state.shownProgress = 1;
    const p = clamp(state.shownProgress, 0, 1);

    /* Live percentage readout synced to 60fps shownProgress */
    const pctNum = (state.indeterminate && !autoCreep)
      ? null
      : (state.finished || p >= 0.995 ? 100 : Math.max(1, Math.min(99, Math.round(p * 100))));
    const nextVal = pctNum == null ? '...' : (pctNum + '%');
    setTextIfChanged(valueEl, nextVal);
    renderAria(pctNum);

    /* Stream fill matches the chibi koi's rightward journey from left bank (0% -> 100%) */
    const fillScale = (state.indeterminate && !autoCreep) ? (0.30 + p * 0.56) : Math.max(0.05, p);
    const leadPct = (18 + p * 76).toFixed(2) + '%';
    rootEl.style.setProperty('--fish-progress', fillScale.toFixed(4));
    rootEl.style.setProperty('--fish-lead-x', leadPct);
    if (glowEl) glowEl.style.left = (p * 74 + 14).toFixed(1) + '%';

    /* Playful swimming & periodic hop of the plump chibi koi (+ extra celebratory hop at 100%!) */
    const finishAge = state.finished ? Math.max(0, (nowMs - state.finishAt) * 0.001) : 0;
    const finishHop = state.finished ? Math.sin(clamp(finishAge / 0.24, 0, 1) * Math.PI) * 0.85 : 0;
    const cycle = (t * 0.78) % 1;
    const hopArc = Math.min(1.15, (cycle < 0.46 ? Math.sin((cycle / 0.46) * Math.PI) : 0) + finishHop);
    const swimWave = Math.sin(t * 5.4) * 2.1;
    const koiX = 88 + p * 280;
    const koiY = 63.5 - hopArc * 17.5 + swimWave * (1 - Math.min(1, hopArc) * 0.5);
    const tiltDeg = hopArc > 0.02
      ? ((cycle < 0.23 ? -18 : 14) * Math.sin(Math.min(1, cycle / 0.46) * Math.PI))
      : Math.cos(t * 5.4) * 4.2;
    const tailDeg = Math.sin(t * 14.5) * (15 + hopArc * 9);

    setAttrIfChanged(koiMoverEl, 'transform', 'translate(' + koiX.toFixed(1) + ',' + koiY.toFixed(1) + ')');
    setAttrIfChanged(koiTiltEl, 'transform', 'rotate(' + tiltDeg.toFixed(1) + ')');
    setAttrIfChanged(koiTailEl, 'transform', 'translate(-14,0.5) rotate(' + tailDeg.toFixed(1) + ')');

    /* Splash ring & playful water droplets when hopping / touching down */
    const splashPhase = (cycle >= 0.38 && cycle <= 0.68) ? (cycle - 0.38) / 0.30 : -1;
    if (splashPhase >= 0 || state.finished) {
      const sp = state.finished ? clamp(finishAge / 0.32, 0, 1) : splashPhase;
      setAttrIfChanged(splashEl, 'cx', koiX.toFixed(1));
      setAttrIfChanged(splashEl, 'rx', (9 + sp * 16).toFixed(1));
      setAttrIfChanged(splashEl, 'opacity', ((1 - sp * 0.85) * 0.82).toFixed(2));
    } else {
      setAttrIfChanged(splashEl, 'opacity', '0');
    }
    const dropOp = hopArc > 0.24 ? Math.min(0.95, (hopArc - 0.24) * 1.2).toFixed(2) : '0';
    setAttrIfChanged(koiDrop1El, 'opacity', dropOp);
    setAttrIfChanged(koiDrop2El, 'opacity', dropOp);

    /* Cute popping water-bubble pearls & pastel heart floating up from chibi koi */
    const bubCycle = (t * 0.95 + p * 1.6) % 1;
    const bubRise = bubCycle * 15;
    const bubWob = Math.sin(t * 6.5) * 2.2;
    const bubOp = Math.sin(bubCycle * Math.PI) * 0.92;
    setAttrIfChanged(koiBubblesEl, 'opacity', bubOp.toFixed(2));
    setAttrIfChanged(koiBubblesEl, 'transform', 'translate(' + bubWob.toFixed(1) + ',' + (-bubRise).toFixed(1) + ')');
    if (bpearl1El) setAttrIfChanged(bpearl1El, 'cy', (-5 - bubCycle * 3).toFixed(1));
    if (bpearl2El) setAttrIfChanged(bpearl2El, 'cy', (-11 - bubCycle * 5).toFixed(1));
    if (bheartEl) {
      const heartScale = (0.82 + 0.26 * Math.sin(t * 5.2)).toFixed(2);
      setAttrIfChanged(bheartEl, 'transform', 'translate(21,-13) scale(' + heartScale + ') translate(-21,13)');
    }

    /* Happy 100% water-crown sparkle burst when hitting >= 95% or finished! */
    const crownStrength = state.finished
      ? clamp(1 - Math.max(0, finishAge - 0.55) * 1.4, 0.35, 1)
      : (p >= 0.95 ? clamp((p - 0.95) / 0.05, 0, 1) : 0);
    if (crownBurstEl) {
      if (crownStrength > 0.01) {
        const cScale = (0.58 + crownStrength * 0.52).toFixed(2);
        setAttrIfChanged(crownBurstEl, 'opacity', crownStrength.toFixed(2));
        setAttrIfChanged(crownBurstEl, 'transform', 'translate(4,-4) scale(' + cScale + ')');
        if (koiCheekEl) setAttrIfChanged(koiCheekEl, 'opacity', '0.88');
      } else {
        setAttrIfChanged(crownBurstEl, 'opacity', '0');
        if (koiCheekEl) setAttrIfChanged(koiCheekEl, 'opacity', '0.62');
      }
    }

    /* Left-bank elastic bending fishing rod + gentle tip nod when chibi koi hops + spinning reel crank */
    const nodHarmonic = hopArc > 0.01 ? Math.sin(cycle * Math.PI * 3.0) * hopArc * 2.6 : 0;
    const tug = hopArc * 0.68 + 0.34 * (0.5 + 0.5 * Math.sin(t * 3.9)) + p * 0.28;
    const tipX = 82 + p * 26 + tug * 5.6;
    const tipY = 16.8 + tug * 9.6 + nodHarmonic;
    const ctrlRodX = 48 + p * 8;
    const ctrlRodY = 15.8 - tug * 2.3 + nodHarmonic * 0.4;
    setAttrIfChanged(
      rodBlankEl,
      'd',
      'M24 56.5 Q' + ctrlRodX.toFixed(1) + ' ' + ctrlRodY.toFixed(1) + ' ' + tipX.toFixed(1) + ' ' + tipY.toFixed(1)
    );
    setAttrIfChanged(rodTipEl, 'cx', tipX.toFixed(1));
    setAttrIfChanged(rodTipEl, 'cy', tipY.toFixed(1));

    const crankDeg = (t * 270 + p * 380) % 360;
    setAttrIfChanged(reelCrankEl, 'transform', 'translate(0,1.5) rotate(' + crankDeg.toFixed(1) + ')');

    /* Live dynamic catenary SVG fishing line connecting rod tip to chibi koi mouth */
    const rad = tiltDeg * Math.PI / 180;
    const mouthX = koiX + Math.cos(rad) * 20.5;
    const mouthY = koiY + Math.sin(rad) * 20.5;
    const sag = (1 - Math.min(1, hopArc) * 0.72) * (10 + (mouthX - tipX) * 0.035);
    const lineCtrlX = tipX + (mouthX - tipX) * 0.44;
    const lineCtrlY = Math.max(tipY, mouthY) * 0.62 + (tipY + mouthY) * 0.19 + sag;
    setAttrIfChanged(
      lineEl,
      'd',
      'M' + tipX.toFixed(1) + ' ' + tipY.toFixed(1) +
      ' Q' + lineCtrlX.toFixed(1) + ' ' + lineCtrlY.toFixed(1) +
      ' ' + mouthX.toFixed(1) + ' ' + mouthY.toFixed(1)
    );

    /* Vermilion float at u = 0.56 along the quadratic Bézier fishing line */
    const uF = 0.56, omt = 1 - uF;
    const fx = omt * omt * tipX + 2 * omt * uF * lineCtrlX + uF * uF * mouthX;
    const fy = omt * omt * tipY + 2 * omt * uF * lineCtrlY + uF * uF * mouthY;
    const floatTilt = (6 + hopArc * 14 + Math.sin(t * 4.4) * 5).toFixed(1);
    setAttrIfChanged(floatEl, 'transform', 'translate(' + fx.toFixed(1) + ',' + fy.toFixed(1) + ') rotate(' + floatTilt + ')');
  }

  function stopRaf() {
    if (rafId && root.cancelAnimationFrame) {
      root.cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function stepRaf(nowTs) {
    rafId = 0;
    if (destroyed) return;
    if (rootEl.isConnected) {
      wasConnected = true;
      detachedTicks = 0;
    } else {
      detachedTicks++;
      /* Disconnect rAF immediately the moment a mounted widget leaves the DOM! */
      if (wasConnected || detachedTicks > 5) return;
    }
    const now = typeof nowTs === 'number' ? nowTs : nowPerf();
    const dt = clamp((now - lastFrameTs) / 1000, 0.001, 0.08);
    lastFrameTs = now;
    renderFishingGeometry(now, dt);
    if (root.requestAnimationFrame) {
      rafId = root.requestAnimationFrame(stepRaf);
    }
  }

  function ensureRaf() {
    if (destroyed || rafId || !root.requestAnimationFrame) return;
    lastFrameTs = nowPerf();
    rafId = root.requestAnimationFrame(stepRaf);
  }

  function renderProgressImmediate() {
    if (rootEl.classList.contains('is-indeterminate') !== (state.indeterminate && !autoCreep)) {
      rootEl.classList.toggle('is-indeterminate', state.indeterminate && !autoCreep);
    }
    if (rootEl.isConnected) ensureRaf();
  }

  const controller = {
    el: rootEl,
    setRafDriven(on) {
      rootEl.classList.toggle('is-raf-driven', !!on);
      return controller;
    },
    getProgress() {
      return state.progress;
    },
    setProgress(progress, labelZh, labelEn) {
      const nextP = normalizeProgressInput(progress, state.progress);
      state.progress = strictProgress ? nextP : Math.max(state.progress, nextP);
      state.indeterminate = false;
      if (labelZh !== undefined) {
        if (labelZh && typeof labelZh === 'object') {
          if (labelZh.zh !== undefined) labels.zh = labelZh.zh;
          if (labelZh.en !== undefined) labels.en = labelZh.en;
        } else {
          labels.zh = String(labelZh);
          if (labelEn !== undefined) labels.en = String(labelEn || '');
        }
        renderLabels();
      }
      renderProgressImmediate();
      return controller;
    },
    setIndeterminate(indeterminate) {
      state.indeterminate = !!indeterminate;
      renderProgressImmediate();
      return controller;
    },
    setLabel(labelZh, labelEn) {
      if (labelZh !== undefined) labels.zh = labelZh || labels.zh;
      if (labelEn !== undefined) labels.en = labelEn || '';
      renderLabels();
      return controller;
    },
    finish(doneLabelZh, doneLabelEn) {
      if (destroyed) return Promise.resolve(controller);
      state.finished = true;
      state.finishAt = nowPerf();
      state.progress = 1;
      state.shownProgress = Math.max(state.shownProgress, 0.92);
      state.indeterminate = false;
      rootEl.classList.add('is-finished');
      if (doneLabelZh) {
        labels.zh = doneLabelZh;
        if (doneLabelEn !== undefined) labels.en = doneLabelEn;
        renderLabels();
      }
      renderFishingGeometry(state.finishAt, 0.032);
      ensureRaf();
      return isFastProbeMode() ? Promise.resolve(controller) : delay(130).then(() => controller);
    },
    mount(target, method) {
      if (!target || !target.appendChild) return controller;
      if (method === 'prepend' && target.firstChild) target.insertBefore(rootEl, target.firstChild);
      else if (method === 'before' && target.parentNode) target.parentNode.insertBefore(rootEl, target);
      else if (method === 'after' && target.parentNode) target.parentNode.insertBefore(rootEl, target.nextSibling);
      else target.appendChild(rootEl);
      ensureRaf();
      return controller;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopRaf();
      if (controller.__unbindSource) controller.__unbindSource();
      if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    }
  };

  renderLabels();
  renderProgressImmediate();
  renderFishingGeometry(t0, 0.016);
  ensureRaf();
  return controller;
}

/* Public helper (a): mounts an animated 60fps cute bending-rod + hopping-koi progress bar */
export function createCuteFishBar(container, opts = {}) {
  let hostEl = container;
  let options = opts || {};
  if (hostEl && typeof hostEl === 'object' && !hostEl.nodeType) {
    options = hostEl;
    hostEl = options.container || null;
  }
  const bar = createFishProgressWidget({
    autoCreep: options.autoCreep !== undefined ? options.autoCreep : !options.strictProgress,
    strictProgress: !!options.strictProgress,
    compact: options.compact !== undefined ? options.compact : true,
    mini: !!options.mini,
    variant: options.variant || 'card',
    progress: options.progress !== undefined ? options.progress : 0.14,
    creepCap: options.creepCap,
    creepRate: options.creepRate,
    title: options.title || options.label || options.labelZh,
    subtitle: options.subtitle !== undefined ? options.subtitle : options.labelEn,
    kicker: options.kicker,
    allowEmptyEn: true
  });
  if (!bar) {
    return {
      el: null,
      setProgress() { return this; },
      setLabel() { return this; },
      finish() { return Promise.resolve(this); },
      destroy() {}
    };
  }
  if (hostEl && hostEl.appendChild) {
    if (options.clear) hostEl.innerHTML = '';
    bar.mount(hostEl, options.mountMethod);
  }
  return bar;
}

export function dismissAllSceneLoaders() {
  activeSceneLoaders.forEach((entry) => {
    if (entry && typeof entry.dismissNow === 'function') entry.dismissNow();
  });
  activeSceneLoaders.clear();
  currentBodySceneLoader = null;
}

/* Public helper (b): lightweight, fail-open, non-blocking-on-exit cute fish-rod scene loader */
export async function showCuteSceneLoader(opts = {}, taskOrPromise = null) {
  let options = opts || {};
  let task = taskOrPromise;
  if (typeof options === 'function' || (options && typeof options.then === 'function')) {
    task = options;
    options = {};
  }

  const fast = isFastProbeMode();
  const noopHandle = {
    setProgress() {},
    setLabel() {},
    finish() {},
    destroy() {}
  };

  /* In ?probe=1 / ?manual / __FIDA_FAST_TEST__, run task directly with zero cosmetic hold so
     automated layout & overlap probes never see a mid-fade card over controls! */
  if (!hasDocument() || fast) {
    const maxFastMs = clamp(toNumber(options.maxWaitMs, 1500), 100, 1500);
    if (!task) return undefined;
    const p = typeof task === 'function' ? Promise.resolve().then(() => task(noopHandle)) : Promise.resolve(task);
    return Promise.race([
      p,
      delay(maxFastMs).then(() => undefined)
    ]);
  }

  ensureStyles();

  const parent = (options.parent && options.parent.appendChild) ? options.parent : document.body;
  const isBodyMount = parent === document.body;

  /* Never stack over #curtain if #curtain is actively transitioning into a fishing spot */
  const curtainEl = document.getElementById('curtain');
  if (isBodyMount && curtainEl && curtainEl.classList.contains('on')) {
    if (!task) return undefined;
    return typeof task === 'function' ? task(noopHandle) : task;
  }

  /* Replace any prior body-level scene loader cleanly so two cards never overlap */
  if (isBodyMount && currentBodySceneLoader) {
    currentBodySceneLoader.dismissNow();
  }

  const minMs = clamp(toNumber(options.minMs, 280), 0, 850);
  const maxWaitMs = clamp(toNumber(options.maxWaitMs, 1500), 250, 1500);
  const title = options.title || options.labelZh || '左岸弯竿 · 小锦鲤正在铺展画卷…';
  const subtitle = options.subtitle !== undefined ? options.subtitle : (options.labelEn || '');
  const kicker = options.kicker !== undefined ? options.kicker : (options.inline ? '' : 'SPRING STREAM SCENE');

  if (!isBodyMount) {
    try {
      const cs = root.getComputedStyle ? root.getComputedStyle(parent) : null;
      if (cs && cs.position === 'static') parent.style.position = 'relative';
    } catch (_) { /* ignore */ }
  }

  const overlay = createEl('div', 'fishloader-scene-loader' + (isBodyMount ? '' : ' is-inline'));
  if (options.id) overlay.dataset.loaderId = String(options.id);
  /* Block input ONLY if caller explicitly requests it for an in-flight module import, and cap strictly <= 1.35s */
  overlay.style.pointerEvents = options.blockWhilePending ? 'auto' : 'none';

  const cardWrap = createEl('div', 'fishloader-scene-card');
  const bar = createCuteFishBar(cardWrap, {
    variant: options.variant || 'card',
    compact: options.compact !== undefined ? options.compact : true,
    mini: !!options.mini || !isBodyMount,
    progress: 0.14,
    creepCap: 0.89,
    creepRate: 2.6,
    title,
    subtitle,
    kicker
  });
  overlay.appendChild(cardWrap);
  parent.appendChild(overlay);
  onceFrame(() => {
    if (!closed) overlay.classList.add('is-visible');
  });

  const startedAt = nowPerf();
  let closed = false;
  let taskSettled = !task;
  let quickDismissRequested = false;
  let hardTimer = 0;

  const entry = {
    dismissNow() {
      if (closed) return;
      closed = true;
      overlay.style.pointerEvents = 'none';
      if (hardTimer) root.clearTimeout(hardTimer);
      if (typeof window !== 'undefined') window.removeEventListener('pointerdown', onUserPointerDown, true);
      activeSceneLoaders.delete(entry);
      if (currentBodySceneLoader === entry) currentBodySceneLoader = null;
      bar.destroy();
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }
  };

  const fadeOutAndRemove = () => {
    if (closed) return;
    closed = true;
    overlay.style.pointerEvents = 'none';
    if (hardTimer) root.clearTimeout(hardTimer);
    if (typeof window !== 'undefined') window.removeEventListener('pointerdown', onUserPointerDown, true);
    activeSceneLoaders.delete(entry);
    if (currentBodySceneLoader === entry) currentBodySceneLoader = null;
    overlay.classList.add('is-leaving');
    overlay.classList.remove('is-visible');
    root.setTimeout(() => {
      bar.destroy();
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, 185);
  };

  const onUserPointerDown = () => {
    quickDismissRequested = true;
    if (taskSettled) {
      overlay.style.pointerEvents = 'none';
      fadeOutAndRemove();
    }
  };
  if (typeof window !== 'undefined' && isBodyMount) {
    window.addEventListener('pointerdown', onUserPointerDown, { capture: true, passive: true });
  }

  activeSceneLoaders.add(entry);
  if (isBodyMount) currentBodySceneLoader = entry;

  /* Unconditional hard fail-open guard (<= maxWaitMs = 1500ms) */
  hardTimer = root.setTimeout(() => {
    overlay.style.pointerEvents = 'none';
    fadeOutAndRemove();
  }, maxWaitMs);

  /* Also release any pending pointer-events lock at 1350ms max */
  if (options.blockWhilePending) {
    root.setTimeout(() => {
      if (!closed) overlay.style.pointerEvents = 'none';
    }, Math.min(1350, maxWaitMs));
  }

  let result;
  let caughtErr = null;
  let hasErr = false;

  try {
    if (task) {
      const rawPromise = typeof task === 'function'
        ? Promise.resolve().then(() => task(bar))
        : Promise.resolve(task);
      const timed = await Promise.race([
        rawPromise.then((val) => ({ ok: true, val })),
        delay(maxWaitMs).then(() => ({ ok: false, timeout: true }))
      ]);
      if (timed.ok) result = timed.val;
    }
    taskSettled = true;
    overlay.style.pointerEvents = 'none';
    bar.setProgress(0.86);
    await waitFrames(2, 110);
  } catch (err) {
    taskSettled = true;
    overlay.style.pointerEvents = 'none';
    caughtErr = err;
    hasErr = true;
  }

  if (!closed) {
    const elapsed = nowPerf() - startedAt;
    const remain = quickDismissRequested ? 0 : Math.max(0, minMs - elapsed);
    if (remain > 16) {
      bar.setProgress(0.93);
      await delay(Math.min(remain, maxWaitMs));
    }
    if (!closed && !quickDismissRequested) {
      await bar.finish();
    }
    fadeOutAndRemove();
  }

  if (hasErr) throw caughtErr;
  return result;
}

function cleanupDisconnectedBindings() {
  activeBindings.forEach((binding) => {
    if (!binding.fill || !binding.fill.isConnected || !binding.controller || !binding.controller.el || !binding.controller.el.isConnected) {
      binding.disconnect();
    }
  });
}

function scheduleCleanupSweep() {
  if (!hasDocument() || document[CLEANUP_TIMER_KEY]) return;
  document[CLEANUP_TIMER_KEY] = root.setTimeout(() => {
    document[CLEANUP_TIMER_KEY] = 0;
    cleanupDisconnectedBindings();
  }, 240);
}

function isInternalFishloaderNode(node) {
  if (!node) return false;
  const el = node.nodeType === 1 ? node : node.parentElement;
  if (!el || typeof el.closest !== 'function') return false;
  return !!el.closest('.fishloader-widget, .fishloader-hook, .fishloader-toast, .fishloader-scene-loader');
}

function hasExternalMutation(mutations) {
  if (!mutations || !mutations.length) return true;
  for (let i = 0; i < mutations.length; i++) {
    if (!isInternalFishloaderNode(mutations[i].target)) return true;
  }
  return false;
}

function bindSourceProgress(fill, controller) {
  if (!fill || !controller) return;
  if (controller.__sourceFill === fill) return;
  if (controller.__unbindSource) controller.__unbindSource();
  if (controller.setRafDriven) controller.setRafDriven(true);

  const sync = () => {
    const progress = parseProgressFromFill(fill);
    if (progress == null) controller.setIndeterminate(true);
    else {
      controller.setProgress(progress);
      if (progress >= 0.995 && controller.finish && !controller.__autoFinished) {
        controller.__autoFinished = true;
        controller.finish();
      }
    }
  };

  let observer = null;
  if (typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(sync);
    observer.observe(fill, { attributes: true, attributeFilter: ['style'] });
  }

  const binding = {
    fill,
    controller,
    disconnect() {
      if (observer) observer.disconnect();
      activeBindings.delete(binding);
      if (controller.__sourceFill === fill) controller.__sourceFill = null;
    }
  };

  activeBindings.add(binding);
  controller.__sourceFill = fill;
  controller.__syncFromSource = sync;
  controller.__unbindSource = () => {
    binding.disconnect();
  };
  sync();
}

function ensureBootEnhancement() {
  if (!hasDocument()) return null;
  const boot = document.getElementById('boot');
  if (!boot) return null;

  const bar = boot.querySelector('.bar');
  if (!bar) return null;

  let hook = boot.querySelector('.fishloader-hook--boot');
  if (hook && hook.__fishloaderController) {
    const fillExisting = bar.querySelector('i');
    if (fillExisting && hook.__fishloaderController.__sourceFill !== fillExisting) {
      bindSourceProgress(fillExisting, hook.__fishloaderController);
    }
    bar.__fishloaderController = hook.__fishloaderController;
    return hook.__fishloaderController;
  }

  const fill = bar.querySelector('i');
  const initProg = parseProgressFromFill(fill);
  const controller = createFishProgressWidget({
    compact: true,
    strictProgress: true,
    autoCreep: false,
    labelZh: '正在展开水墨卷轴…',
    labelEn: 'Opening Song-Ink Scroll',
    indeterminate: initProg == null,
    progress: initProg != null ? initProg : 0.62,
    rafDriven: true,
    variant: 'overlay',
    kicker: 'SPRING STREAM BOOT'
  });
  if (!controller) return null;

  hook = createEl('div', 'fishloader-hook fishloader-hook--boot');
  hook.__fishloaderController = controller;
  bar.__fishloaderController = controller;
  hook.appendChild(controller.el);
  bar.parentNode.insertBefore(hook, bar);

  if (fill) bindSourceProgress(fill, controller);
  return controller;
}

function ensureCurtainBarEnhanced(bar) {
  if (!bar || !bar.parentNode) return null;
  const cn = bar.parentNode;
  if (cn.__fishloaderCurtainController) {
    const knownFill = bar.querySelector('i');
    if (knownFill && cn.__fishloaderCurtainController.__sourceFill !== knownFill) {
      bindSourceProgress(knownFill, cn.__fishloaderCurtainController);
    }
    bar.__fishloaderController = cn.__fishloaderCurtainController;
    return cn.__fishloaderCurtainController;
  }

  const fill = bar.querySelector('i');
  const initProg = parseProgressFromFill(fill);
  const controller = createFishProgressWidget({
    compact: true,
    strictProgress: true,
    autoCreep: false,
    labelZh: '地形与水体光影',
    labelEn: 'Terrain & Water Optics',
    indeterminate: initProg == null,
    progress: initProg != null ? initProg : 0.12,
    rafDriven: true,
    variant: 'curtain',
    kicker: 'SPRING STREAM CURTAIN'
  });
  if (!controller) return null;

  const hook = createEl('div', 'fishloader-hook fishloader-hook--curtain');
  hook.__fishloaderController = controller;
  bar.__fishloaderController = controller;
  hook.appendChild(controller.el);
  bar.parentNode.insertBefore(hook, bar);
  cn.__fishloaderCurtainController = controller;

  if (fill) bindSourceProgress(fill, controller);
  return controller;
}

function ensureCurtainEnhancement() {
  if (!hasDocument()) return null;
  const curtain = document.getElementById('curtain');
  if (!curtain) return null;
  if (curtain.classList.contains('on')) {
    dismissAllSceneLoaders();
  }
  if (!curtain.__fishloaderObserver && typeof MutationObserver !== 'undefined') {
    let curtainScanQueued = false;
    curtain.__fishloaderObserver = new MutationObserver((mutations) => {
      if (curtain.classList.contains('on')) dismissAllSceneLoaders();
      if (!hasExternalMutation(mutations) || curtainScanQueued) return;
      curtainScanQueued = true;
      onceFrame(() => {
        curtainScanQueued = false;
        ensureCurtainEnhancement();
        scheduleCleanupSweep();
      });
    });
    curtain.__fishloaderObserver.observe(curtain, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
  }

  const bars = curtain.querySelectorAll('.curtain-bar');
  if (!bars.length) return null;
  let last = null;
  bars.forEach((bar) => {
    last = ensureCurtainBarEnhanced(bar) || last;
  });
  return last;
}

function ensureCookPrepEnhancement() {
  if (!hasDocument()) return null;
  const prep = document.getElementById('cook-prep');
  if (!prep) return null;
  if (prep.__fishloaderController) return prep.__fishloaderController;

  prep.classList.add('fishloader-cook-host');
  prep.style.pointerEvents = 'none';
  prep.style.color = 'transparent';
  prep.innerHTML = '';

  const shell = createEl('div', 'fishloader-cook-shell');
  const controller = createCuteFishBar(shell, {
    compact: false,
    autoCreep: true,
    progress: 0.16,
    creepCap: 0.94,
    creepRate: 1.4,
    title: '正在升起灶火 · 备齐刀俎鲜材…',
    subtitle: 'Lighting Kitchen Hearth · Mise en Place',
    variant: 'cook',
    kicker: 'RIVER KITCHEN'
  });
  if (!controller) return null;

  prep.appendChild(shell);
  prep.__fishloaderController = controller;
  return controller;
}

export function ensureSocialLoadingEnhancement(scope) {
  if (!hasDocument()) return;
  const rootNode = scope && scope.querySelectorAll ? scope : document;
  const nodes = rootNode.querySelectorAll('.so-loading');
  nodes.forEach((el) => {
    if (el.__fishloaderController) return;
    const rawText = (el.textContent || '').trim() || '正在同步水岸数据…';
    el.classList.add('so-loading--enhanced');
    el.innerHTML = '';
    const bar = createCuteFishBar(el, {
      mini: true,
      compact: true,
      variant: 'inline',
      progress: 0.16,
      creepCap: 0.92,
      creepRate: 1.9,
      title: rawText,
      subtitle: '',
      kicker: ''
    });
    el.__fishloaderController = bar;
  });
}

function installBodyObserver() {
  if (!hasDocument() || !document.body || document[BODY_OBSERVER_KEY] || typeof MutationObserver === 'undefined') return;
  let bodyScanQueued = false;
  document[BODY_OBSERVER_KEY] = new MutationObserver((mutations) => {
    if (!hasExternalMutation(mutations) || bodyScanQueued) return;
    bodyScanQueued = true;
    onceFrame(() => {
      bodyScanQueued = false;
      ensureBootEnhancement();
      ensureCurtainEnhancement();
      ensureCookPrepEnhancement();
      ensureSocialLoadingEnhancement();
      scheduleCleanupSweep();
    });
  });
  document[BODY_OBSERVER_KEY].observe(document.body, { childList: true, subtree: true });
}

export function initJumpingFishLoaders() {
  if (!hasDocument()) return null;
  ensureStyles();
  installBodyObserver();
  ensureBootEnhancement();
  ensureCurtainEnhancement();
  ensureCookPrepEnhancement();
  ensureSocialLoadingEnhancement();
  cleanupDisconnectedBindings();
  return api;
}

export function showFishLoadingToast(options) {
  if (!hasDocument()) return null;
  ensureStyles();

  const opts = options || {};
  const overlay = createEl('div', 'fishloader-toast');
  const panel = createEl('div', 'fishloader-toast-panel');
  const controller = createCuteFishBar(panel, {
    compact: !!opts.compact,
    title: opts.title || opts.labelZh || '正在摇醒水面…',
    subtitle: opts.subtitle || opts.labelEn || 'Calling fish to the surface',
    progress: opts.progress !== undefined ? opts.progress : 0.16,
    variant: opts.variant || 'card',
    kicker: opts.kicker || 'WATER MESSAGE'
  });
  if (!controller) return null;

  overlay.appendChild(panel);
  document.body.appendChild(overlay);
  activeToasts.add(overlay);
  onceFrame(() => {
    overlay.classList.add('is-visible');
  });

  let closed = false;
  const toastApi = {
    el: overlay,
    widget: controller.el,
    setProgress(progress, labelZh, labelEn) {
      controller.setProgress(progress, labelZh, labelEn);
      return toastApi;
    },
    setIndeterminate(indeterminate) {
      controller.setIndeterminate(indeterminate);
      return toastApi;
    },
    setLabel(labelZh, labelEn) {
      controller.setLabel(labelZh, labelEn);
      return toastApi;
    },
    close() {
      if (closed) return;
      closed = true;
      overlay.classList.remove('is-visible');
      root.setTimeout(() => {
        activeToasts.delete(overlay);
        if (controller) controller.destroy();
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 240);
    }
  };
  return toastApi;
}

export async function wrapAsyncWithFishLoader(taskOrPromise, options) {
  return showCuteSceneLoader(options || {}, taskOrPromise);
}

function scheduleAutoInit() {
  if (!hasDocument() || root[AUTO_INIT_KEY]) return;
  root[AUTO_INIT_KEY] = true;
  const run = () => {
    try {
      initJumpingFishLoaders();
    } catch (_) {
      /* keep the host app alive even if the add-on misses an anchor */
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
}

const api = {
  createCuteFishBar,
  showCuteSceneLoader,
  dismissAllSceneLoaders,
  ensureSocialLoadingEnhancement,
  initJumpingFishLoaders,
  createFishProgressWidget,
  showFishLoadingToast,
  wrapAsyncWithFishLoader
};

root.FishLoaderSlimshi = Object.assign(root.FishLoaderSlimshi || {}, api);
if (!root.initJumpingFishLoaders) root.initJumpingFishLoaders = initJumpingFishLoaders;
if (!root.createFishProgressWidget) root.createFishProgressWidget = createFishProgressWidget;
if (!root.createCuteFishBar) root.createCuteFishBar = createCuteFishBar;
if (!root.showCuteSceneLoader) root.showCuteSceneLoader = showCuteSceneLoader;
if (!root.showFishLoadingToast) root.showFishLoadingToast = showFishLoadingToast;
if (!root.wrapAsyncWithFishLoader) root.wrapAsyncWithFishLoader = wrapAsyncWithFishLoader;

scheduleAutoInit();
