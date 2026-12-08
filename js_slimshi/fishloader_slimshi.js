(function (root) {
  'use strict';

  var STYLE_ID = 'fishloader-slimshi-style';
  var AUTO_INIT_KEY = '__fishloaderSlimshiAutoInit';
  var BODY_OBSERVER_KEY = '__fishloaderSlimshiBodyObserver';
  var CLEANUP_TIMER_KEY = '__fishloaderSlimshiCleanupTimer';
  var activeBindings = new Set();
  var activeToasts = new Set();
  var uidCounter = 0;

  function hasDocument() {
    return typeof document !== 'undefined' && !!document.createElement;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function toNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function createEl(tag, className) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    return el;
  }

  function onceFrame(fn) {
    if (!hasDocument()) return;
    (root.requestAnimationFrame || root.setTimeout)(fn);
  }

  function delay(ms) {
    return new Promise(function (resolve) {
      root.setTimeout(resolve, ms);
    });
  }

  function parseProgressFromFill(fill) {
    if (!fill) return null;
    var width = (fill.style && fill.style.width) || fill.getAttribute('style') || '';
    var match = /(-?\d+(?:\.\d+)?)%/.exec(width);
    if (!match) return null;
    return clamp(parseFloat(match[1]) / 100, 0, 1);
  }

  function defaultBilingualLabel(labelZh, labelEn) {
    return {
      zh: labelZh || '左岸弯竿 · 静候春水来鱼…',
      en: labelEn || 'Waiting for the spring stream'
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
      '</div>'
    );
  }

  function createSceneSvgMarkup(gradPrefix) {
    var bodyGrad = gradPrefix + '-koi-body';
    var finGrad = gradPrefix + '-koi-fin';
    var rodGrad = gradPrefix + '-rod-blank';
    var spoolGrad = gradPrefix + '-reel-spool';
    return (
      '<svg class="fishloader-scene-svg" viewBox="0 0 400 84" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="' + bodyGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#fffdf9"/>' +
            '<stop offset="56%" stop-color="#fff0e6"/>' +
            '<stop offset="100%" stop-color="#ffd5c2"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + finGrad + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#ff9b76" stop-opacity=".95"/>' +
            '<stop offset="100%" stop-color="#ffe7dc" stop-opacity=".78"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + rodGrad + '" x1="0%" y1="100%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#8b5d33"/>' +
            '<stop offset="38%" stop-color="#c69353"/>' +
            '<stop offset="100%" stop-color="#f2d699"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + spoolGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#f7e1a8"/>' +
            '<stop offset="100%" stop-color="#b98a42"/>' +
          '</linearGradient>' +
        '</defs>' +
        /* Left-bank mossy bluestone & spring reed blades */
        '<g class="fishloader-bank">' +
          '<path d="M2 73 C12 65, 28 65, 42 73 Z" fill="rgba(76,126,112,.38)"/>' +
          '<path d="M8 71 Q6 54 13 44" fill="none" stroke="rgba(116,178,142,.62)" stroke-width="1.6" stroke-linecap="round"/>' +
          '<path d="M13 72 Q15 57 22 49" fill="none" stroke="rgba(134,196,158,.52)" stroke-width="1.3" stroke-linecap="round"/>' +
        '</g>' +
        /* Rod grip, reel seat & spinning reel on the left bank */
        '<g class="fishloader-rod-rig">' +
          '<path class="fishloader-rod-grip" d="M8 70 L25 56" stroke="#6c4526" stroke-width="4.4" stroke-linecap="round"/>' +
          '<path d="M10 68.4 L23 57.6" stroke="#d8ab6c" stroke-width="1.5" stroke-linecap="round" opacity=".78"/>' +
          '<path class="fishloader-rod-blank" d="M24 56.5 Q56 20 96 22" fill="none" stroke="url(#' + rodGrad + ')" stroke-width="2.35" stroke-linecap="round"/>' +
          '<circle class="fishloader-rod-tip" cx="96" cy="22" r="1.75" fill="#f7de9c"/>' +
          /* Spinning reel under rod seat */
          '<g class="fishloader-reel" transform="translate(24, 61.5)">' +
            '<path d="M0 -4.5 L0 0" stroke="#9bb2c0" stroke-width="1.8" stroke-linecap="round"/>' +
            '<circle cx="0" cy="1.5" r="5.3" fill="rgba(26,48,64,.86)" stroke="url(#' + spoolGrad + ')" stroke-width="1.5"/>' +
            '<circle cx="0" cy="1.5" r="2.2" fill="url(#' + spoolGrad + ')"/>' +
            '<g class="fishloader-reel-crank" transform="translate(0, 1.5) rotate(0)">' +
              '<line x1="0" y1="0" x2="5.8" y2="0" stroke="#eef6fa" stroke-width="1.45" stroke-linecap="round"/>' +
              '<circle cx="6.3" cy="0" r="1.55" fill="#f0c97d"/>' +
            '</g>' +
          '</g>' +
        '</g>' +
        /* Dynamic curved fishing line + tiny vermilion float */
        '<path class="fishloader-line" d="M96 22 Q112 46 126 56" fill="none" stroke="rgba(235,250,255,.88)" stroke-width="1.25" stroke-linecap="round"/>' +
        '<g class="fishloader-float" transform="translate(112, 46) rotate(8)">' +
          '<line x1="0" y1="-5.2" x2="0" y2="4.2" stroke="#fff8ee" stroke-width="1.0" stroke-linecap="round"/>' +
          '<line x1="0" y1="-5.2" x2="0" y2="-2.2" stroke="#f25f43" stroke-width="1.5" stroke-linecap="round"/>' +
          '<ellipse cx="0" cy="0.5" rx="1.55" ry="2.8" fill="#f6efe2" stroke="#c84b31" stroke-width=".7"/>' +
        '</g>' +
        /* Splash ring on the water surface right beneath the hopping chibi koi */
        '<ellipse class="fishloader-splash-ring" cx="136" cy="64" rx="12" ry="3.4" fill="none" stroke="rgba(232,251,255,.72)" stroke-width="1.2" opacity="0"/>' +
        /* ONE adorable swimming & playfully hopping chibi kohaku koi (facing RIGHT +X, mouth at local +21, 0) */
        '<g class="fishloader-koi-mover" transform="translate(136, 56)">' +
          '<g class="fishloader-koi-tilt">' +
            /* Swishing tail fin on the left (-X) */
            '<g class="fishloader-koi-tail" transform="translate(-14, 0.5)">' +
              '<path d="M0 0 C-6 -4.5, -11 -8.5, -15 -7 C-13 -2.5, -13 2.5, -15 7 C-11 8.5, -6 4.5, 0 0 Z" fill="url(#' + finGrad + ')"/>' +
              '<path d="M-3 -1.2 L-11 -4.2 M-3 1.2 L-11 4.2" stroke="#fff7f2" stroke-width="1.0" stroke-linecap="round" opacity=".75"/>' +
            '</g>' +
            /* Dorsal ribbon fin */
            '<path d="M-7 -7.8 C-2 -13.2, 6 -12.6, 9 -7.2 C4 -6.4, -2 -6.2, -7 -7.8 Z" fill="#f38b67" opacity=".92"/>' +
            /* Chubby chibi koi body facing right (+X) */
            '<path d="M-15 0 C-15 -7.8, -5 -11.5, 6 -10.8 C14.5 -10.2, 20.5 -5.2, 21.5 0 C20.5 5.6, 14.2 10.2, 5.5 10.6 C-5.5 11.0, -15 7.4, -15 0 Z" fill="url(#' + bodyGrad + ')"/>' +
            /* Kohaku vermilion-orange brocade patches */
            '<path d="M-3 -9.8 C3 -10.6, 10 -8.8, 12.5 -4.4 C8.5 -1.8, 2.5 -2.2, -2.5 -5.2 C-4.2 -6.6, -4.2 -8.6, -3 -9.8 Z" fill="#ec6842" opacity=".92"/>' +
            '<path d="M-11 -2.8 C-7 -5.2, -2.5 -3.6, -2.8 0.8 C-5.8 3.2, -10.5 2.4, -12.2 -0.4 Z" fill="#f2885b" opacity=".88"/>' +
            /* Pectoral fin flutter */
            '<path class="fishloader-koi-pec" d="M3 4.2 C0 8.8, -5.5 11.2, -7.8 8.6 C-6.2 5.4, -2.2 3.8, 3 4.2 Z" fill="url(#' + finGrad + ')"/>' +
            /* Rosy cheek, sparkling chibi eye, happy smile & tiny whisker near line hookup */
            '<circle cx="13.2" cy="2.6" r="2.1" fill="#ff9e8a" opacity=".56"/>' +
            '<circle cx="14.2" cy="-2.0" r="2.25" fill="#1e3340"/>' +
            '<circle cx="14.9" cy="-2.7" r=".82" fill="#ffffff"/>' +
            '<path d="M17.2 2.0 Q19.2 3.1 20.8 1.4" fill="none" stroke="#cf735a" stroke-width="1.25" stroke-linecap="round"/>' +
            /* Playful water droplets above hopping koi */
            '<circle class="fishloader-koi-drop1" cx="6" cy="-14" r="1.45" fill="#e8fbff" opacity="0"/>' +
            '<circle class="fishloader-koi-drop2" cx="-2" cy="-16" r="1.05" fill="#e8fbff" opacity="0"/>' +
          '</g>' +
        '</g>' +
      '</svg>'
    );
  }

  function ensureStyles() {
    if (!hasDocument() || document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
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
        '--fish-progress:.18;' +
        '--fish-lead-x:24%;' +
        '--fish-ink:var(--ink,#1d3a50);' +
        '--fish-ink-soft:var(--ink-2,#38536d);' +
        '--fish-card-a:rgba(251,254,255,.94);' +
        '--fish-card-b:rgba(238,248,251,.9);' +
        '--fish-water-a:rgba(104,196,228,.90);' +
        '--fish-water-b:rgba(116,214,186,.92);' +
        '--fish-water-c:rgba(206,244,255,.88);' +
        '--fish-shadow:0 18px 46px rgba(13,42,64,.18),0 1px 0 rgba(255,255,255,.84) inset;' +
        'position:relative;display:grid;gap:8px;min-width:min(430px,88vw);padding:14px 18px 12px;border-radius:26px;' +
        'background:linear-gradient(180deg,var(--fish-card-a),var(--fish-card-b));box-shadow:var(--fish-shadow);overflow:visible;' +
        'isolation:isolate;color:var(--fish-ink);pointer-events:none;font-family:var(--serif,"PingFang SC","Noto Serif SC",serif);' +
      '}' +
      '.fishloader-widget.is-compact{min-width:min(350px,82vw);padding:6px 8px 8px;border-radius:22px;gap:6px;}' +
      '.fishloader-widget[data-variant="overlay"]{' +
        '--fish-card-a:rgba(255,255,255,.07);--fish-card-b:rgba(255,255,255,.02);--fish-ink:#f6fafc;--fish-ink-soft:rgba(240,247,252,.82);' +
        'background:transparent;box-shadow:none;padding:0;min-width:0;' +
      '}' +
      '.fishloader-widget[data-variant="curtain"]{' +
        '--fish-ink:#162433;--fish-ink-soft:#42586e;' +
        '--fish-water-a:rgba(82,168,204,.92);--fish-water-b:rgba(88,176,150,.92);--fish-water-c:rgba(154,218,238,.90);' +
        'background:transparent;box-shadow:none;padding:0;min-width:0;' +
      '}' +
      '.fishloader-widget[data-variant="cook"]{' +
        '--fish-card-a:rgba(252,248,241,.94);--fish-card-b:rgba(244,237,226,.9);--fish-ink:#302216;--fish-ink-soft:#725b43;' +
        '--fish-water-a:rgba(164,214,238,.88);--fish-water-b:rgba(162,216,184,.88);--fish-water-c:rgba(255,242,214,.82);' +
        'padding:16px 18px 14px;box-shadow:0 22px 58px rgba(61,38,19,.18),0 1px 0 rgba(255,255,255,.72) inset;' +
      '}' +
      '.fishloader-stage-shell{position:relative;display:grid;gap:4px;}' +
      '.fishloader-stage{position:relative;height:84px;overflow:visible;}' +
      '.fishloader-widget.is-compact .fishloader-stage{height:76px;}' +
      '.fishloader-track{' +
        'position:absolute;left:6px;right:6px;bottom:6px;height:22px;border-radius:999px;overflow:hidden;' +
        'background:linear-gradient(180deg,rgba(246,252,255,.46),rgba(214,238,248,.28));' +
        'box-shadow:0 0 0 1px rgba(152,206,228,.28) inset,0 6px 18px rgba(48,116,148,.12);' +
      '}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-track{' +
        'background:linear-gradient(180deg,rgba(244,251,255,.16),rgba(196,232,246,.08));' +
        'box-shadow:0 0 0 1px rgba(210,236,248,.18) inset,0 8px 24px rgba(0,0,0,.22);' +
      '}' +
      '.fishloader-widget[data-variant="curtain"] .fishloader-track{' +
        'background:linear-gradient(180deg,rgba(212,235,246,.66),rgba(188,220,235,.46));' +
        'box-shadow:0 0 0 1px rgba(58,105,134,.22) inset,0 5px 16px rgba(34,74,102,.10);' +
      '}' +
      '.fishloader-fill{' +
        'position:absolute;inset:0;border-radius:inherit;transform-origin:left center;transform:scaleX(var(--fish-progress));' +
        'background:linear-gradient(90deg,var(--fish-water-a) 0%,var(--fish-water-b) 58%,var(--fish-water-c) 100%);' +
        'box-shadow:0 0 20px rgba(112,202,228,.28);will-change:transform;' +
      '}' +
      '.fishloader-wave-strip{' +
        'position:absolute;left:0;top:0;width:200%;height:100%;pointer-events:none;opacity:.58;' +
        'background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0) 0px,rgba(255,255,255,.42) 18px,rgba(255,255,255,0) 36px);' +
        'animation:fishloader-stream-flow 1.65s linear infinite;will-change:transform;' +
      '}' +
      '.fishloader-bubbles{position:absolute;inset:0;overflow:hidden;pointer-events:none;}' +
      '.fishloader-bubbles i{' +
        'position:absolute;bottom:3px;border-radius:999px;background:rgba(248,254,255,.78);' +
        'box-shadow:0 0 4px rgba(255,255,255,.55);animation:fishloader-bubble-drift 2.4s linear infinite;' +
      '}' +
      '.fishloader-bubbles .b1{left:14%;width:4px;height:4px;animation-delay:-.2s;}' +
      '.fishloader-bubbles .b2{left:31%;width:3px;height:3px;bottom:8px;animation-delay:-.9s;}' +
      '.fishloader-bubbles .b3{left:48%;width:4.5px;height:4.5px;animation-delay:-1.5s;}' +
      '.fishloader-bubbles .b4{left:66%;width:3.5px;height:3.5px;bottom:7px;animation-delay:-.5s;}' +
      '.fishloader-bubbles .b5{left:81%;width:4px;height:4px;animation-delay:-1.9s;}' +
      '.fishloader-bubbles .b6{left:92%;width:3px;height:3px;bottom:6px;animation-delay:-1.2s;}' +
      '.fishloader-front-glow{' +
        'position:absolute;left:6px;bottom:1px;width:68px;height:30px;border-radius:999px;' +
        'background:radial-gradient(circle at 50% 55%,rgba(232,251,255,.88),rgba(166,228,242,.42) 56%,rgba(166,228,242,0) 76%);' +
        'transform:translate3d(calc(var(--fish-lead-x) - 34px),0,0);pointer-events:none;will-change:transform;' +
      '}' +
      '.fishloader-scene-svg{' +
        'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:2;' +
      '}' +
      '.fishloader-widget[data-variant="curtain"] .fishloader-line{stroke:rgba(36,92,126,.76);}' +
      '.fishloader-widget[data-variant="curtain"] .fishloader-splash-ring{stroke:rgba(66,138,176,.62);}' +
      '.fishloader-meta{' +
        'position:relative;z-index:3;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;' +
      '}' +
      '.fishloader-copy{min-width:0;display:grid;gap:2px;text-align:left;}' +
      '.fishloader-kicker{' +
        'font:600 10px/1.2 var(--formal,"Inter",serif);letter-spacing:.24em;text-transform:uppercase;color:rgba(73,119,150,.9);' +
      '}' +
      '.fishloader-label-zh{' +
        'font:700 15px/1.24 var(--serif,"PingFang SC","Noto Serif SC",serif);letter-spacing:.02em;color:var(--fish-ink);' +
      '}' +
      '.fishloader-label-en{' +
        'font:500 10.5px/1.3 var(--formal,"Inter",serif);letter-spacing:.08em;color:var(--fish-ink-soft);text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
      '}' +
      '.fishloader-value{' +
        'align-self:center;justify-self:end;padding:6px 12px 5px;border-radius:999px;background:rgba(255,255,255,.58);' +
        'box-shadow:0 0 0 1px rgba(164,212,228,.22) inset;font:700 12px/1 var(--sans,"Inter",sans-serif);letter-spacing:.08em;font-variant-numeric:tabular-nums;color:#2c5e7e;white-space:nowrap;' +
      '}' +
      '.fishloader-widget.is-compact .fishloader-kicker{font-size:9px;}' +
      '.fishloader-widget.is-compact .fishloader-label-zh{font-size:13.5px;}' +
      '.fishloader-widget.is-compact .fishloader-label-en{font-size:9.5px;}' +
      '.fishloader-widget.is-compact .fishloader-value{padding:5px 10px 4px;font-size:11.5px;}' +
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
      '.fishloader-widget[data-variant="cook"] .fishloader-value{background:rgba(255,255,255,.48);color:#8f6c43;}' +
      '.fishloader-cook-decor{position:absolute;right:18px;top:-2px;width:70px;height:48px;pointer-events:none;}' +
      '.fishloader-steam{' +
        'position:absolute;bottom:6px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.68),rgba(255,255,255,.04));opacity:0;will-change:transform,opacity;' +
      '}' +
      '.fishloader-steam--one{left:14px;width:12px;height:34px;animation:fishloader-steam-rise 2.4s ease-in-out infinite;}' +
      '.fishloader-steam--two{left:31px;width:10px;height:28px;animation:fishloader-steam-rise 2.4s ease-in-out -.8s infinite;}' +
      '.fishloader-steam--three{left:48px;width:9px;height:24px;animation:fishloader-steam-rise 2.4s ease-in-out -1.4s infinite;}' +
      '.fishloader-widget:not([data-variant="cook"]) .fishloader-cook-decor{display:none;}' +
      '.fishloader-hook{pointer-events:none;}' +
      '.fishloader-hook--boot{width:min(380px,82vw);margin:14px auto 4px;}' +
      '.fishloader-hook--curtain{width:100%;margin:0 auto 4px;}' +
      '#cook-prep.fishloader-cook-host{' +
        'background:radial-gradient(circle at 50% 22%,rgba(255,250,244,.58),rgba(245,234,217,.16) 52%,rgba(232,214,188,0) 76%);' +
      '}' +
      '#cook-prep.fishloader-cook-host .fishloader-cook-shell{' +
        'display:grid;place-items:center;max-width:min(430px,88vw);padding:20px;' +
      '}' +
      '.fishloader-toast{' +
        'position:fixed;inset:0;z-index:84;display:grid;place-items:center;padding:24px;' +
        'background:radial-gradient(circle at 50% 18%,rgba(239,249,255,.2),rgba(6,16,24,.5) 52%,rgba(5,12,18,.72) 100%);' +
        'backdrop-filter:blur(12px) saturate(1.02);opacity:0;transition:opacity .28s ease;pointer-events:auto;' +
      '}' +
      '.fishloader-toast.is-visible{opacity:1;}' +
      '.fishloader-toast-panel{max-width:min(460px,90vw);}' +
      '@keyframes fishloader-stream-flow{' +
        '0%{transform:translate3d(-50%,0,0);}100%{transform:translate3d(0%,0,0);}' +
      '}' +
      '@keyframes fishloader-bubble-drift{' +
        '0%{transform:translate3d(-10px,4px,0) scale(.65);opacity:0;}' +
        '25%{opacity:.85;}' +
        '80%{opacity:.65;}' +
        '100%{transform:translate3d(18px,-12px,0) scale(1.08);opacity:0;}' +
      '}' +
      '@keyframes fishloader-steam-rise{' +
        '0%{transform:translate3d(0,4px,0) scale(.76,.64);opacity:0;}' +
        '22%{opacity:.44;}' +
        '60%{transform:translate3d(6px,-14px,0) scale(1,.92);opacity:.22;}' +
        '100%{transform:translate3d(12px,-28px,0) scale(1.1,1.08);opacity:0;}' +
      '}' +
      '@media (max-width:640px){' +
        '.fishloader-widget{min-width:min(94vw,420px);padding:12px 12px 10px;}' +
        '.fishloader-stage{height:74px;}' +
        '.fishloader-label-zh{font-size:14px;}' +
        '.fishloader-label-en{letter-spacing:.05em;}' +
        '.fishloader-hook--boot{width:min(92vw,360px);}' +
      '}';
    (document.head || document.documentElement).appendChild(style);
  }

  function createFishProgressWidget(options) {
    if (!hasDocument()) return null;
    ensureStyles();

    var opts = options || {};
    var labels = defaultBilingualLabel(opts.labelZh, opts.labelEn);
    var compact = !!opts.compact;
    var variant = opts.variant || 'card';
    var gradPrefix = 'fls-' + (++uidCounter);
    var rootEl = createEl('section', 'fishloader-widget');
    rootEl.dataset.variant = variant;
    rootEl.setAttribute('role', 'progressbar');
    rootEl.setAttribute('aria-live', 'polite');
    if (compact) rootEl.classList.add('is-compact');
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
          '<div class="fishloader-kicker">' + (opts.kicker || 'LEFT-BANK SPRING STREAM') + '</div>' +
          '<div class="fishloader-label-zh"></div>' +
          '<div class="fishloader-label-en"></div>' +
        '</div>' +
        '<div class="fishloader-value"></div>' +
      '</div>';

    var labelZhEl = rootEl.querySelector('.fishloader-label-zh');
    var labelEnEl = rootEl.querySelector('.fishloader-label-en');
    var valueEl = rootEl.querySelector('.fishloader-value');
    var glowEl = rootEl.querySelector('.fishloader-front-glow');
    var rodBlankEl = rootEl.querySelector('.fishloader-rod-blank');
    var rodTipEl = rootEl.querySelector('.fishloader-rod-tip');
    var reelCrankEl = rootEl.querySelector('.fishloader-reel-crank');
    var lineEl = rootEl.querySelector('.fishloader-line');
    var floatEl = rootEl.querySelector('.fishloader-float');
    var splashEl = rootEl.querySelector('.fishloader-splash-ring');
    var koiMoverEl = rootEl.querySelector('.fishloader-koi-mover');
    var koiTiltEl = rootEl.querySelector('.fishloader-koi-tilt');
    var koiTailEl = rootEl.querySelector('.fishloader-koi-tail');
    var koiDrop1El = rootEl.querySelector('.fishloader-koi-drop1');
    var koiDrop2El = rootEl.querySelector('.fishloader-koi-drop2');

    var state = {
      progress: clamp(toNumber(opts.progress, compact ? 0.15 : 0.18), 0, 1),
      shownProgress: clamp(toNumber(opts.progress, compact ? 0.15 : 0.18), 0, 1),
      indeterminate: !!opts.indeterminate
    };

    var destroyed = false;
    var rafId = 0;
    var wasConnected = false;
    var detachedTicks = 0;
    var t0 = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
    var lastFrameTs = t0;

    function setAttrIfChanged(el, name, val) {
      if (el && el.getAttribute(name) !== val) el.setAttribute(name, val);
    }

    function removeAttrIfPresent(el, name) {
      if (el && el.hasAttribute(name)) el.removeAttribute(name);
    }

    function setTextIfChanged(el, val) {
      if (el && el.textContent !== val) el.textContent = val;
    }

    function renderAria() {
      if (state.indeterminate) {
        removeAttrIfPresent(rootEl, 'aria-valuenow');
        removeAttrIfPresent(rootEl, 'aria-valuemin');
        removeAttrIfPresent(rootEl, 'aria-valuemax');
        setAttrIfChanged(rootEl, 'aria-valuetext', labels.zh);
      } else {
        var pctStr = String(Math.round(state.progress * 100));
        setAttrIfChanged(rootEl, 'aria-valuemin', '0');
        setAttrIfChanged(rootEl, 'aria-valuemax', '100');
        setAttrIfChanged(rootEl, 'aria-valuenow', pctStr);
        setAttrIfChanged(rootEl, 'aria-valuetext', pctStr + '%');
      }
    }

    function renderLabels() {
      setTextIfChanged(labelZhEl, labels.zh);
      setTextIfChanged(labelEnEl, labels.en);
    }

    function renderFishingGeometry(nowMs, dtSec) {
      var t = (nowMs - t0) * 0.001;
      var targetP = state.indeterminate
        ? 0.48 + Math.sin(t * 1.45) * 0.18
        : state.progress;
      state.shownProgress += (targetP - state.shownProgress) * Math.min(1, dtSec * 12);
      var p = clamp(state.shownProgress, 0, 1);

      /* Stream fill matches the chibi koi's rightward journey from left bank (0% -> 100%) */
      var fillScale = state.indeterminate ? (0.30 + p * 0.56) : Math.max(0.04, p);
      var leadPct = (18 + p * 76).toFixed(2) + '%';
      rootEl.style.setProperty('--fish-progress', fillScale.toFixed(4));
      rootEl.style.setProperty('--fish-lead-x', leadPct);
      if (glowEl) glowEl.style.left = (p * 74 + 14).toFixed(1) + '%';

      /* Playful swimming & periodic gentle hop of the single chibi koi */
      var cycle = (t * 0.72) % 1;
      var hopArc = cycle < 0.44 ? Math.sin((cycle / 0.44) * Math.PI) : 0;
      var swimWave = Math.sin(t * 5.2) * 2.1;
      var koiX = 88 + p * 282;
      var koiY = 63.5 - hopArc * 17.5 + swimWave * (1 - hopArc * 0.5);
      var tiltDeg = hopArc > 0.02
        ? ((cycle < 0.22 ? -18 : 15) * Math.sin((cycle / 0.44) * Math.PI))
        : Math.cos(t * 5.2) * 4.2;
      var tailDeg = Math.sin(t * 13.5) * (14 + hopArc * 8);

      setAttrIfChanged(koiMoverEl, 'transform', 'translate(' + koiX.toFixed(1) + ',' + koiY.toFixed(1) + ')');
      setAttrIfChanged(koiTiltEl, 'transform', 'rotate(' + tiltDeg.toFixed(1) + ')');
      setAttrIfChanged(koiTailEl, 'transform', 'translate(-14,0.5) rotate(' + tailDeg.toFixed(1) + ')');

      /* Splash ring & playful water droplets when hopping / touching down */
      var splashPhase = (cycle >= 0.38 && cycle <= 0.66) ? (cycle - 0.38) / 0.28 : -1;
      if (splashPhase >= 0) {
        setAttrIfChanged(splashEl, 'cx', koiX.toFixed(1));
        setAttrIfChanged(splashEl, 'rx', (8 + splashPhase * 14).toFixed(1));
        setAttrIfChanged(splashEl, 'opacity', ((1 - splashPhase) * 0.78).toFixed(2));
      } else {
        setAttrIfChanged(splashEl, 'opacity', '0');
      }
      var dropOp = hopArc > 0.25 ? ((hopArc - 0.25) * 1.15).toFixed(2) : '0';
      setAttrIfChanged(koiDrop1El, 'opacity', dropOp);
      setAttrIfChanged(koiDrop2El, 'opacity', dropOp);

      /* Left-bank elastic bending fishing rod + spinning reel crank */
      var tug = hopArc * 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3.8)) + p * 0.28;
      var tipX = 82 + p * 26 + tug * 5.5;
      var tipY = 17 + tug * 9.5;
      var ctrlRodX = 48 + p * 8;
      var ctrlRodY = 16 - tug * 2.2;
      setAttrIfChanged(
        rodBlankEl,
        'd',
        'M24 56.5 Q' + ctrlRodX.toFixed(1) + ' ' + ctrlRodY.toFixed(1) + ' ' + tipX.toFixed(1) + ' ' + tipY.toFixed(1)
      );
      setAttrIfChanged(rodTipEl, 'cx', tipX.toFixed(1));
      setAttrIfChanged(rodTipEl, 'cy', tipY.toFixed(1));

      var crankDeg = (t * 250 + p * 360) % 360;
      setAttrIfChanged(reelCrankEl, 'transform', 'translate(0,1.5) rotate(' + crankDeg.toFixed(1) + ')');

      /* Live dynamic curved SVG fishing line connecting rod tip to chibi koi mouth */
      var rad = tiltDeg * Math.PI / 180;
      var mouthX = koiX + Math.cos(rad) * 20.5;
      var mouthY = koiY + Math.sin(rad) * 20.5;
      var sag = (1 - hopArc * 0.72) * (10 + (mouthX - tipX) * 0.035);
      var lineCtrlX = tipX + (mouthX - tipX) * 0.44;
      var lineCtrlY = Math.max(tipY, mouthY) * 0.62 + (tipY + mouthY) * 0.19 + sag;
      setAttrIfChanged(
        lineEl,
        'd',
        'M' + tipX.toFixed(1) + ' ' + tipY.toFixed(1) +
        ' Q' + lineCtrlX.toFixed(1) + ' ' + lineCtrlY.toFixed(1) +
        ' ' + mouthX.toFixed(1) + ' ' + mouthY.toFixed(1)
      );

      /* Vermilion float at u = 0.56 along the quadratic Bézier fishing line */
      var uF = 0.56, omt = 1 - uF;
      var fx = omt * omt * tipX + 2 * omt * uF * lineCtrlX + uF * uF * mouthX;
      var fy = omt * omt * tipY + 2 * omt * uF * lineCtrlY + uF * uF * mouthY;
      var floatTilt = (6 + hopArc * 14 + Math.sin(t * 4.4) * 5).toFixed(1);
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
        if (wasConnected || detachedTicks > 3) return;
      }
      var now = typeof nowTs === 'number' ? nowTs : ((root.performance && root.performance.now) ? root.performance.now() : Date.now());
      var dt = clamp((now - lastFrameTs) / 1000, 0.001, 0.08);
      lastFrameTs = now;
      renderFishingGeometry(now, dt);
      if (root.requestAnimationFrame) {
        rafId = root.requestAnimationFrame(stepRaf);
      }
    }

    function ensureRaf() {
      if (destroyed || rafId || !root.requestAnimationFrame) return;
      lastFrameTs = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
      rafId = root.requestAnimationFrame(stepRaf);
    }

    function renderProgress() {
      var nextVal = state.indeterminate ? '...' : Math.round(state.progress * 100) + '%';
      setTextIfChanged(valueEl, nextVal);
      if (rootEl.classList.contains('is-indeterminate') !== state.indeterminate) {
        rootEl.classList.toggle('is-indeterminate', state.indeterminate);
      }
      renderAria();
      if (rootEl.isConnected) ensureRaf();
    }

    var controller = {
      el: rootEl,
      setRafDriven: function (on) {
        rootEl.classList.toggle('is-raf-driven', !!on);
        return controller;
      },
      getProgress: function () {
        return state.progress;
      },
      setProgress: function (progress) {
        state.progress = clamp(toNumber(progress, state.progress), 0, 1);
        state.indeterminate = false;
        renderProgress();
        return controller;
      },
      setIndeterminate: function (indeterminate) {
        state.indeterminate = !!indeterminate;
        renderProgress();
        return controller;
      },
      setLabel: function (labelZh, labelEn) {
        var next = defaultBilingualLabel(labelZh, labelEn);
        labels.zh = next.zh;
        labels.en = next.en;
        renderLabels();
        renderAria();
        return controller;
      },
      mount: function (target, method) {
        if (!target || !target.appendChild) return controller;
        if (method === 'prepend' && target.firstChild) target.insertBefore(rootEl, target.firstChild);
        else if (method === 'before' && target.parentNode) target.parentNode.insertBefore(rootEl, target);
        else if (method === 'after' && target.parentNode) target.parentNode.insertBefore(rootEl, target.nextSibling);
        else target.appendChild(rootEl);
        ensureRaf();
        return controller;
      },
      destroy: function () {
        destroyed = true;
        stopRaf();
        if (controller.__unbindSource) controller.__unbindSource();
        if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      }
    };

    renderLabels();
    renderProgress();
    renderFishingGeometry(t0, 0.016);
    ensureRaf();
    return controller;
  }

  function cleanupDisconnectedBindings() {
    activeBindings.forEach(function (binding) {
      if (!binding.fill || !binding.fill.isConnected || !binding.controller || !binding.controller.el || !binding.controller.el.isConnected) {
        binding.disconnect();
      }
    });
  }

  function scheduleCleanupSweep() {
    if (!hasDocument() || document[CLEANUP_TIMER_KEY]) return;
    document[CLEANUP_TIMER_KEY] = root.setTimeout(function () {
      document[CLEANUP_TIMER_KEY] = 0;
      cleanupDisconnectedBindings();
    }, 240);
  }

  function isInternalFishloaderNode(node) {
    if (!node) return false;
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || typeof el.closest !== 'function') return false;
    return !!el.closest('.fishloader-widget, .fishloader-hook, .fishloader-toast');
  }

  function hasExternalMutation(mutations) {
    if (!mutations || !mutations.length) return true;
    for (var i = 0; i < mutations.length; i++) {
      if (!isInternalFishloaderNode(mutations[i].target)) return true;
    }
    return false;
  }

  function bindSourceProgress(fill, controller) {
    if (!fill || !controller) return;
    if (controller.__sourceFill === fill) return;
    if (controller.__unbindSource) controller.__unbindSource();
    if (controller.setRafDriven) controller.setRafDriven(true);

    var sync = function () {
      var progress = parseProgressFromFill(fill);
      if (progress == null) controller.setIndeterminate(true);
      else controller.setProgress(progress);
    };

    var observer = null;
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(sync);
      observer.observe(fill, { attributes: true, attributeFilter: ['style'] });
    }

    var binding = {
      fill: fill,
      controller: controller,
      disconnect: function () {
        if (observer) observer.disconnect();
        activeBindings.delete(binding);
        if (controller.__sourceFill === fill) controller.__sourceFill = null;
      }
    };

    activeBindings.add(binding);
    controller.__sourceFill = fill;
    controller.__syncFromSource = sync;
    controller.__unbindSource = function () {
      binding.disconnect();
    };
    sync();
  }

  function ensureBootEnhancement() {
    if (!hasDocument()) return null;
    var boot = document.getElementById('boot');
    if (!boot) return null;

    var bar = boot.querySelector('.bar');
    if (!bar) return null;

    var hook = boot.querySelector('.fishloader-hook--boot');
    if (hook && hook.__fishloaderController) {
      var fillExisting = bar.querySelector('i');
      if (fillExisting && hook.__fishloaderController.__sourceFill !== fillExisting) {
        bindSourceProgress(fillExisting, hook.__fishloaderController);
      }
      bar.__fishloaderController = hook.__fishloaderController;
      return hook.__fishloaderController;
    }

    var fill = bar.querySelector('i');
    var initProg = parseProgressFromFill(fill);
    var controller = createFishProgressWidget({
      compact: true,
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
    var cn = bar.parentNode;
    if (cn.__fishloaderCurtainController) {
      var knownFill = bar.querySelector('i');
      if (knownFill && cn.__fishloaderCurtainController.__sourceFill !== knownFill) {
        bindSourceProgress(knownFill, cn.__fishloaderCurtainController);
      }
      bar.__fishloaderController = cn.__fishloaderCurtainController;
      return cn.__fishloaderCurtainController;
    }

    var fill = bar.querySelector('i');
    var initProg = parseProgressFromFill(fill);
    var controller = createFishProgressWidget({
      compact: true,
      labelZh: '地形与水体光影',
      labelEn: 'Terrain & Water Optics',
      indeterminate: initProg == null,
      progress: initProg != null ? initProg : 0.12,
      rafDriven: true,
      variant: 'curtain',
      kicker: 'SPRING STREAM CURTAIN'
    });
    if (!controller) return null;

    var hook = createEl('div', 'fishloader-hook fishloader-hook--curtain');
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
    var curtain = document.getElementById('curtain');
    if (!curtain) return null;
    if (!curtain.__fishloaderObserver && typeof MutationObserver !== 'undefined') {
      var curtainScanQueued = false;
      curtain.__fishloaderObserver = new MutationObserver(function (mutations) {
        if (!hasExternalMutation(mutations) || curtainScanQueued) return;
        curtainScanQueued = true;
        onceFrame(function () {
          curtainScanQueued = false;
          ensureCurtainEnhancement();
          scheduleCleanupSweep();
        });
      });
      curtain.__fishloaderObserver.observe(curtain, { childList: true, subtree: true });
    }

    var bars = curtain.querySelectorAll('.curtain-bar');
    if (!bars.length) return null;
    var last = null;
    bars.forEach(function (bar) {
      last = ensureCurtainBarEnhanced(bar) || last;
    });
    return last;
  }

  function ensureCookPrepEnhancement() {
    if (!hasDocument()) return null;
    var prep = document.getElementById('cook-prep');
    if (!prep) return null;
    if (prep.__fishloaderController) return prep.__fishloaderController;

    prep.classList.add('fishloader-cook-host');
    prep.style.pointerEvents = 'none';
    prep.style.color = 'transparent';
    prep.innerHTML = '';

    var shell = createEl('div', 'fishloader-cook-shell');
    var controller = createFishProgressWidget({
      compact: false,
      labelZh: '正在备料…',
      labelEn: 'Kitchen Mise en Place',
      indeterminate: true,
      variant: 'cook',
      kicker: 'RIVER KITCHEN'
    });
    if (!controller) return null;

    shell.appendChild(controller.el);
    prep.appendChild(shell);
    prep.__fishloaderController = controller;
    return controller;
  }

  function installBodyObserver() {
    if (!hasDocument() || !document.body || document[BODY_OBSERVER_KEY] || typeof MutationObserver === 'undefined') return;
    var bodyScanQueued = false;
    document[BODY_OBSERVER_KEY] = new MutationObserver(function (mutations) {
      if (!hasExternalMutation(mutations) || bodyScanQueued) return;
      bodyScanQueued = true;
      onceFrame(function () {
        bodyScanQueued = false;
        ensureBootEnhancement();
        ensureCurtainEnhancement();
        ensureCookPrepEnhancement();
        scheduleCleanupSweep();
      });
    });
    document[BODY_OBSERVER_KEY].observe(document.body, { childList: true, subtree: true });
  }

  function initJumpingFishLoaders() {
    if (!hasDocument()) return null;
    ensureStyles();
    installBodyObserver();
    ensureBootEnhancement();
    ensureCurtainEnhancement();
    ensureCookPrepEnhancement();
    cleanupDisconnectedBindings();
    return api;
  }

  function showFishLoadingToast(options) {
    if (!hasDocument()) return null;
    ensureStyles();

    var opts = options || {};
    var overlay = createEl('div', 'fishloader-toast');
    var panel = createEl('div', 'fishloader-toast-panel');
    var controller = createFishProgressWidget({
      compact: !!opts.compact,
      labelZh: opts.labelZh || '正在摇醒水面…',
      labelEn: opts.labelEn || 'Calling fish to the surface',
      indeterminate: opts.indeterminate !== false,
      progress: opts.progress,
      variant: opts.variant || 'card',
      kicker: opts.kicker || 'WATER MESSAGE'
    });
    if (!controller) return null;

    overlay.appendChild(panel);
    panel.appendChild(controller.el);
    document.body.appendChild(overlay);
    activeToasts.add(overlay);
    onceFrame(function () {
      overlay.classList.add('is-visible');
    });

    var closed = false;
    var toastApi = {
      el: overlay,
      widget: controller.el,
      setProgress: function (progress) {
        controller.setProgress(progress);
        return toastApi;
      },
      setIndeterminate: function (indeterminate) {
        controller.setIndeterminate(indeterminate);
        return toastApi;
      },
      setLabel: function (labelZh, labelEn) {
        controller.setLabel(labelZh, labelEn);
        return toastApi;
      },
      close: function () {
        if (closed) return;
        closed = true;
        overlay.classList.remove('is-visible');
        root.setTimeout(function () {
          activeToasts.delete(overlay);
          if (controller) controller.destroy();
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }, 280);
      }
    };
    return toastApi;
  }

  async function wrapAsyncWithFishLoader(taskOrPromise, options) {
    var opts = options || {};
    var loader = opts.loader || showFishLoadingToast(opts);
    var startedAt = Date.now();
    try {
      if (typeof taskOrPromise === 'function') return await taskOrPromise(loader);
      return await taskOrPromise;
    } finally {
      var minVisibleMs = clamp(toNumber(opts.minVisibleMs, 420), 0, 8000);
      var remaining = Math.max(0, minVisibleMs - (Date.now() - startedAt));
      if (remaining) await delay(remaining);
      if (loader) loader.close();
    }
  }

  function scheduleAutoInit() {
    if (!hasDocument() || root[AUTO_INIT_KEY]) return;
    root[AUTO_INIT_KEY] = true;
    var run = function () {
      try {
        initJumpingFishLoaders();
      } catch (_) {
        /* keep the host app alive even if the add-on misses an anchor */
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
    else run();
  }

  var api = {
    initJumpingFishLoaders: initJumpingFishLoaders,
    createFishProgressWidget: createFishProgressWidget,
    showFishLoadingToast: showFishLoadingToast,
    wrapAsyncWithFishLoader: wrapAsyncWithFishLoader
  };

  root.FishLoaderSlimshi = Object.assign(root.FishLoaderSlimshi || {}, api);
  if (!root.initJumpingFishLoaders) root.initJumpingFishLoaders = initJumpingFishLoaders;
  if (!root.createFishProgressWidget) root.createFishProgressWidget = createFishProgressWidget;
  if (!root.showFishLoadingToast) root.showFishLoadingToast = showFishLoadingToast;
  if (!root.wrapAsyncWithFishLoader) root.wrapAsyncWithFishLoader = wrapAsyncWithFishLoader;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  scheduleAutoInit();
})(typeof globalThis !== 'undefined' ? globalThis : this);
