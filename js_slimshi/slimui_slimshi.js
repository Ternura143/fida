/* Global light-pastel UI tokens, tactile spring micro-interactions, smooth modal
   entrances, range slider progress fills, thin themed scrollbars, and 6-theme accent
   switching based on slim-web-design. Scoped to UI panels and controls so the 3D
   water canvas and HUD positions stay untouched. */

const ACCENT_KEY = 'fida_slim_accent';
const ACCENT_LOCK_KEY = 'fida_slim_accent_locked';

export const SLIM_ACCENTS = [
  { id: '', key: 'sky', zh: '晴空', en: 'Sky', fill: '#8cbde8', bg: '#f0f6fc', deep: '#164d82' },
  { id: 'lagoon', key: 'lagoon', zh: '青瓷', en: 'Celadon', fill: '#74cbd8', bg: '#edf8f9', deep: '#0f5460' },
  { id: 'periwinkle', key: 'periwinkle', zh: '群青', en: 'Periwinkle', fill: '#96a3eb', bg: '#f1f3fd', deep: '#2c3d96' },
  { id: 'lavender', key: 'lavender', zh: '竹鸢', en: 'Lavender', fill: '#b897ea', bg: '#f5f2fd', deep: '#522d91' },
  { id: 'sakura', key: 'sakura', zh: '荷粉', en: 'Lotus', fill: '#eb9cc0', bg: '#fcf3f7', deep: '#872452' },
  { id: 'peach', key: 'peach', zh: '枫杏', en: 'Apricot', fill: '#f2ad7e', bg: '#fdf5ef', deep: '#7a3a0c' }
];

export const SPOT_ACCENT_MAP = {
  reservoir: 'lagoon',
  ditch: 'lagoon',
  villa: 'sakura',
  stream: 'peach',
  ice: '',
  coast: '',
  harbor: 'periwinkle',
  surge: 'periwinkle',
  neighbor: 'lavender'
};

const VALID_ACCENTS = new Set(SLIM_ACCENTS.map((a) => a.id));
let committedAccent = '';
let accentLocked = false;
let currentSpotId = '';
let themeTimer = 0;

function normalizeAccentId(v) {
  if (v === 'sky') return '';
  return VALID_ACCENTS.has(v) ? v : '';
}

function readSavedAccentState() {
  try {
    const raw = localStorage.getItem(ACCENT_KEY) ?? localStorage.getItem('accent') ?? '';
    const lockRaw = localStorage.getItem(ACCENT_LOCK_KEY);
    return {
      accent: normalizeAccentId(raw),
      locked: lockRaw === '1'
    };
  } catch (_) {
    return { accent: '', locked: false };
  }
}

function applyRootAccent(id, animate = false) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const clean = normalizeAccentId(id);
  const def = SLIM_ACCENTS.find((a) => a.id === clean) || SLIM_ACCENTS[0];
  if (animate) {
    root.classList.add('slim-theming');
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => root.classList.remove('slim-theming'), 360);
  }
  if (clean) root.dataset.accent = clean;
  else delete root.dataset.accent;
  root.dataset.slimAccent = def.key;
  if (currentSpotId) root.dataset.spotTheme = currentSpotId;
}

export function getSlimAccent() {
  return committedAccent;
}

export function isSlimAccentLocked() {
  return accentLocked;
}

export function setSlimAccent(id, { preview = false, manual = true } = {}) {
  const clean = normalizeAccentId(id);
  if (!preview) {
    committedAccent = clean;
    if (manual) {
      accentLocked = true;
      try {
        localStorage.setItem(ACCENT_KEY, clean);
        localStorage.setItem('accent', clean);
        localStorage.setItem(ACCENT_LOCK_KEY, '1');
      } catch (_) { /* ignore storage quota */ }
    }
  }
  applyRootAccent(clean, !preview);
  if (typeof window !== 'undefined' && !preview) {
    window.dispatchEvent(new CustomEvent('slim-accent-change', {
      detail: { accent: clean, key: (SLIM_ACCENTS.find((a) => a.id === clean) || SLIM_ACCENTS[0]).key, locked: accentLocked, spotId: currentSpotId }
    }));
  }
}

export function unlockSlimAccent({ animate = true } = {}) {
  accentLocked = false;
  try {
    localStorage.setItem(ACCENT_LOCK_KEY, '0');
  } catch (_) { /* ignore */ }
  const spotAcc = Object.prototype.hasOwnProperty.call(SPOT_ACCENT_MAP, currentSpotId)
    ? SPOT_ACCENT_MAP[currentSpotId]
    : '';
  committedAccent = normalizeAccentId(spotAcc);
  applyRootAccent(committedAccent, animate);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('slim-accent-change', {
      detail: { accent: committedAccent, key: (SLIM_ACCENTS.find((a) => a.id === committedAccent) || SLIM_ACCENTS[0]).key, locked: false, spotId: currentSpotId }
    }));
  }
}

export function applySpotSlimAccent(spotId, { animate = true } = {}) {
  if (spotId) currentSpotId = String(spotId);
  if (accentLocked) {
    applyRootAccent(committedAccent, false);
    return committedAccent;
  }
  const target = Object.prototype.hasOwnProperty.call(SPOT_ACCENT_MAP, currentSpotId)
    ? SPOT_ACCENT_MAP[currentSpotId]
    : '';
  committedAccent = normalizeAccentId(target);
  applyRootAccent(committedAccent, animate);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('slim-accent-change', {
      detail: { accent: committedAccent, key: (SLIM_ACCENTS.find((a) => a.id === committedAccent) || SLIM_ACCENTS[0]).key, locked: false, spotId: currentSpotId }
    }));
  }
  return committedAccent;
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function springPop(el, scaleDown = 0.94, scaleUp = 1.035) {
  if (!el || typeof el.animate !== 'function' || prefersReducedMotion()) return;
  try {
    el.animate([
      { transform: `scale(${scaleDown})` },
      { transform: `scale(${scaleUp})`, offset: 0.55 },
      { transform: 'scale(1)' }
    ], {
      duration: 320,
      easing: 'cubic-bezier(.34, 1.56, .64, 1)'
    });
  } catch (_) { /* ignore animation errors */ }
}

export function syncRangeFill(input) {
  if (!input || input.type !== 'range') return;
  const min = parseFloat(input.min || '0');
  const max = parseFloat(input.max || '100');
  const val = parseFloat(input.value || '0');
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 50;
  input.style.setProperty('--sl-range-p', `${pct.toFixed(1)}%`);
}

export function renderSlimAccentPicker(h, zhFn = () => true) {
  const wrap = h('div', {
    class: 'sl-accent-picker tiny-ok',
    role: 'group',
    'aria-label': zhFn() ? '界面配色' : 'UI theme',
    onmouseleave: () => applyRootAccent(committedAccent, false)
  });

  const labelEl = h('span', { class: 'sl-accent-lbl' });
  const autoBtn = h('button', {
    type: 'button',
    class: 'sl-accent-auto',
    title: zhFn() ? '随当前钓场水色自动调和' : 'Harmonize theme with current fishing spot',
    onclick: (e) => {
      e.stopPropagation();
      unlockSlimAccent({ animate: true });
      springPop(autoBtn, 0.92, 1.08);
      updateDots();
    }
  }, zhFn() ? '随景' : 'Auto');

  const updateDots = () => {
    const cur = committedAccent;
    const curDef = SLIM_ACCENTS.find((a) => a.id === cur) || SLIM_ACCENTS[0];
    labelEl.textContent = zhFn()
      ? (accentLocked ? curDef.zh : `随景·${curDef.zh}`)
      : (accentLocked ? curDef.en : `Auto·${curDef.en}`);
    autoBtn.textContent = zhFn() ? '随景' : 'Auto';
    autoBtn.classList.toggle('on', !accentLocked);
    autoBtn.setAttribute('aria-pressed', !accentLocked ? 'true' : 'false');
    for (const btn of wrap.querySelectorAll('.sl-accent-dot')) {
      const on = accentLocked && (btn.dataset.acc || '') === cur;
      const activeTheme = (btn.dataset.acc || '') === cur;
      btn.classList.toggle('on', activeTheme);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  wrap.append(labelEl, autoBtn);
  for (const acc of SLIM_ACCENTS) {
    const title = zhFn() ? `锁定配色：${acc.zh}` : `Lock theme: ${acc.en}`;
    const dot = h('button', {
      type: 'button',
      class: `sl-accent-dot ${acc.id === committedAccent ? 'on' : ''}`,
      'data-acc': acc.id,
      title,
      'aria-label': title,
      'aria-pressed': (accentLocked && acc.id === committedAccent) ? 'true' : 'false',
      style: {
        '--dot-fill': acc.fill,
        '--dot-bg': acc.bg
      },
      onmouseenter: () => {
        applyRootAccent(acc.id, false);
        labelEl.textContent = zhFn() ? acc.zh : acc.en;
      },
      onclick: (e) => {
        e.stopPropagation();
        setSlimAccent(acc.id, { preview: false, manual: true });
        springPop(dot, 0.85, 1.24);
        updateDots();
      }
    });
    wrap.append(dot);
  }
  if (typeof window !== 'undefined') {
    const sync = () => {
      if (!wrap.isConnected) return;
      updateDots();
    };
    window.addEventListener('slim-accent-change', sync);
  }
  updateDots();
  return wrap;
}

function injectSlimStyles() {
  if (typeof document === 'undefined' || document.getElementById('fida-slimui-styles')) return;
  const st = document.createElement('style');
  st.id = 'fida-slimui-styles';
  st.textContent = `
    :root {
      --sl-bg: #f0f6fc;
      --sl-paper: #ffffff;
      --sl-paper-2: #f5f9fd;
      --sl-wash: #e5effa;
      --sl-line: #d4e2ef;
      --sl-line-2: #e6eef7;
      --sl-ink: #13283b;
      --sl-ink-2: #244562;
      --sl-ink-3: #385b7a;
      --sl-focus: #2b6dad;
      --sl-accent: #164d82;
      --sl-accent-soft: #e3f0fb;
      --sl-accent-pastel: #b7d9f4;
      --sl-accent-fill: #8cbde8;
      --sl-glow: rgba(64, 156, 245, .36);
      --hl-rgb: 64, 156, 245;
      --hl-sel: rgba(64, 156, 245, .11);
      --hl-focus: rgba(64, 156, 245, .17);

      --hud-accent: var(--sl-accent);
      --hud-accent-soft: var(--sl-accent-soft);
      --hud-accent-pastel: var(--sl-accent-pastel);
      --hud-accent-fill: var(--sl-accent-fill);

      --mint: #a9dccb;
      --mint-soft: #e2f4ed;
      --mint-deep: #135847;
      --iris: #c9c0ef;
      --iris-soft: #eeebfb;
      --iris-deep: #463294;
      --apricot: #f6cfa8;
      --apricot-soft: #fdf0e2;
      --apricot-deep: #783a0b;
      --sky-soft: #e3f0f9;
      --sky-deep: #164d82;
      --blossom: #f4b8c8;
      --blossom-soft: #fcebec;
      --blossom-deep: #872452;

      --ok: #195e3a;
      --ok-soft: #e1f3e7;
      --warn: #784808;
      --warn-soft: #fbf0d6;
      --bad: #962338;
      --bad-soft: #fbe5e8;

      --sl-shadow-1: 0 1px 0 rgba(20, 42, 64, .03), 0 8px 22px -10px rgba(20, 42, 64, .14);
      --sl-shadow-2: 0 18px 46px -18px rgba(20, 42, 64, .24);
      --sl-modal-shadow: 0 2px 0 rgba(255, 255, 255, .94) inset, 0 28px 68px -20px rgba(16, 36, 56, .30);

      --r-xs: 5px;
      --r-s: 8px;
      --r-m: 11px;
      --r-l: 18px;
      --r-xl: 26px;
      --r-pill: 999px;

      --formal: 'Fida Formal Serif', 'Cormorant Garamond', 'EB Garamond', 'Cinzel', 'Baskerville', 'Palatino', 'Palatino Linotype', 'Book Antiqua', 'Georgia', 'Times New Roman', serif;
      --brush: 'Fida Formal Serif', 'Ma Shan Zheng', 'Noto Serif SC', 'STKaiti', 'Kaiti SC', 'Songti SC', 'STSong', 'PingFang SC', 'Microsoft YaHei', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', serif;
      --serif: 'Fida Formal Serif', 'Noto Serif SC', 'Songti SC', 'STSong', 'PingFang SC', 'Microsoft YaHei', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', serif;
      --sans: 'Inter', 'Fida Formal Serif', 'Noto Serif SC', 'Songti SC', 'STSong', 'PingFang SC', 'Microsoft YaHei', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', serif;
      --mono: 'Inter', 'Fida Formal Serif', 'Noto Serif SC', 'Songti SC', 'STSong', 'PingFang SC', 'Microsoft YaHei', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', serif;
      --sl-formal-font: var(--formal);
      --sl-title-font: var(--brush);
      --sl-ui-font: var(--serif);
      --sl-num-font: 'Inter', var(--serif);
      --sl-ease: cubic-bezier(.22, .8, .24, 1);
      --sl-spring: cubic-bezier(.34, 1.56, .64, 1);
      --sl-enter: cubic-bezier(.22, 1, .36, 1);
      --sl-fs-section: 17px;
      --sl-fw-section: 650;
      --sl-fs-title: 14.5px;
      --sl-fw-title: 650;
      --sl-fs-body: 13px;
      --sl-fw-body: 500;
      --sl-fs-meta: 12px;
      --sl-fw-meta: 550;
    }

    :root[data-accent="lagoon"], [data-accent="lagoon"] {
      --sl-bg: #eef8f9;
      --sl-paper-2: #f4fbfb;
      --sl-wash: #dff2f4;
      --sl-line: #cfe6ea;
      --sl-line-2: color-mix(in srgb, #cfe6ea 55%, #ffffff);
      --sl-accent: #0f5460;
      --sl-accent-soft: #def3f5;
      --sl-accent-pastel: #ade3ea;
      --sl-accent-fill: #74cbd8;
      --sl-focus: #1f7b8b;
      --hl-rgb: 40, 175, 195;
      --hl-sel: rgba(40, 175, 195, .11);
      --hl-focus: rgba(40, 175, 195, .17);
      --sl-glow: rgba(40, 175, 195, .36);
    }

    :root[data-accent="periwinkle"], [data-accent="periwinkle"] {
      --sl-bg: #f1f3fd;
      --sl-paper-2: #f6f8fe;
      --sl-wash: #e6eafb;
      --sl-line: #d6dbf3;
      --sl-line-2: color-mix(in srgb, #d6dbf3 55%, #ffffff);
      --sl-accent: #2c3d96;
      --sl-accent-soft: #e5e8fb;
      --sl-accent-pastel: #c1c8f4;
      --sl-accent-fill: #96a3eb;
      --sl-focus: #4757bf;
      --hl-rgb: 95, 110, 235;
      --hl-sel: rgba(95, 110, 235, .11);
      --hl-focus: rgba(95, 110, 235, .17);
      --sl-glow: rgba(95, 110, 235, .36);
    }

    :root[data-accent="lavender"], [data-accent="lavender"] {
      --sl-bg: #f6f2fd;
      --sl-paper-2: #faf7fe;
      --sl-wash: #efe7fb;
      --sl-line: #e1d6f3;
      --sl-line-2: color-mix(in srgb, #e1d6f3 55%, #ffffff);
      --sl-accent: #522d91;
      --sl-accent-soft: #f0e8fb;
      --sl-accent-pastel: #d8c4f4;
      --sl-accent-fill: #b897ea;
      --sl-focus: #7449bd;
      --hl-rgb: 150, 105, 235;
      --hl-sel: rgba(150, 105, 235, .11);
      --hl-focus: rgba(150, 105, 235, .17);
      --sl-glow: rgba(150, 105, 235, .36);
    }

    :root[data-accent="sakura"], [data-accent="sakura"] {
      --sl-bg: #fcf3f7;
      --sl-paper-2: #fdf8fa;
      --sl-wash: #f9e8f0;
      --sl-line: #efd8e3;
      --sl-line-2: color-mix(in srgb, #efd8e3 55%, #ffffff);
      --sl-accent: #872452;
      --sl-accent-soft: #fbe7f0;
      --sl-accent-pastel: #f3c2d8;
      --sl-accent-fill: #eb9cc0;
      --sl-focus: #b34278;
      --hl-rgb: 236, 110, 160;
      --hl-sel: rgba(236, 110, 160, .11);
      --hl-focus: rgba(236, 110, 160, .17);
      --sl-glow: rgba(236, 110, 160, .36);
    }

    :root[data-accent="peach"], [data-accent="peach"] {
      --sl-bg: #fdf5ef;
      --sl-paper-2: #fef9f5;
      --sl-wash: #fbebdf;
      --sl-line: #f1dccd;
      --sl-line-2: color-mix(in srgb, #f1dccd 55%, #ffffff);
      --sl-accent: #7a3a0c;
      --sl-accent-soft: #fdeadb;
      --sl-accent-pastel: #f8cfae;
      --sl-accent-fill: #f2ad7e;
      --sl-focus: #b35c1e;
      --hl-rgb: 245, 150, 90;
      --hl-sel: rgba(245, 150, 90, .11);
      --hl-focus: rgba(245, 150, 90, .17);
      --sl-glow: rgba(245, 150, 90, .36);
    }

    html, body {
      font-synthesis: style;
      font-synthesis-weight: none;
    }

    html.slim-theming .modal > .paper,
    html.slim-theming .aq-panel,
    html.slim-theming #map .side,
    html.slim-theming #map .sheet,
    html.slim-theming #card,
    html.slim-theming #where,
    html.slim-theming #cond,
    html.slim-theming #ledger,
    html.slim-theming .sl-accent-picker {
      transition: background-color .3s ease, color .3s ease, box-shadow .3s ease;
    }

    /* Thin, rounded, theme-tinted scrollbars inside modals & scrollable panels */
    .modal *, .aq-panel *, .slip *, #map .side *, #title *, #card * {
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, var(--sl-accent-fill) 58%, transparent) transparent;
    }
    .modal *::-webkit-scrollbar,
    .modal > .paper::-webkit-scrollbar,
    .aq-panel *::-webkit-scrollbar,
    .slip::-webkit-scrollbar,
    #map .side .scroll::-webkit-scrollbar {
      width: 9px;
      height: 9px;
    }
    .modal *::-webkit-scrollbar-track,
    .modal > .paper::-webkit-scrollbar-track,
    .aq-panel *::-webkit-scrollbar-track,
    .slip::-webkit-scrollbar-track {
      background: transparent;
    }
    .modal *::-webkit-scrollbar-thumb,
    .modal > .paper::-webkit-scrollbar-thumb,
    .aq-panel *::-webkit-scrollbar-thumb,
    .slip::-webkit-scrollbar-thumb {
      background: color-mix(in srgb, var(--sl-accent-fill) 52%, transparent);
      border-radius: 999px;
      border: 2.5px solid transparent;
      background-clip: padding-box;
    }
    .modal *::-webkit-scrollbar-thumb:hover,
    .modal > .paper::-webkit-scrollbar-thumb:hover,
    .aq-panel *::-webkit-scrollbar-thumb:hover {
      background-color: color-mix(in srgb, var(--sl-accent-fill) 82%, transparent);
    }

    /* Smooth modal backdrop & springy paper entrance */
    @keyframes slBackdropFade {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes slModalSpringIn {
      from { opacity: 0; transform: translateY(12px) scale(.965); }
      to { opacity: 1; transform: none; }
    }

    #ui .modal {
      z-index: 180;
      background: rgba(16, 34, 52, .34);
      backdrop-filter: blur(8px) saturate(1.06);
      -webkit-backdrop-filter: blur(8px) saturate(1.06);
      animation: slBackdropFade .24s var(--sl-enter) both;
    }

    #ui .modal > .paper,
    .sl-modal {
      --ink: var(--sl-ink);
      --ink-2: var(--sl-ink-2);
      --ink-3: var(--sl-ink-3);
      min-height: 0;
      min-width: 0;
      max-height: calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px);
      overflow-y: auto;
      overflow-x: hidden;
      -webkit-overflow-scrolling: touch;
      touch-action: pan-y;
      overscroll-behavior: contain;
      padding-bottom: max(18px, calc(12px + env(safe-area-inset-bottom, 0px)));
      background: linear-gradient(180deg, #ffffff 0%, var(--sl-bg) 100%);
      color: var(--sl-ink);
      font-family: var(--sl-ui-font);
      border-radius: var(--r-xl);
      box-shadow: var(--sl-modal-shadow);
      animation: slModalSpringIn .34s var(--sl-enter) both;
      font-variant-numeric: tabular-nums lining-nums;
    }

    .sl-modal-body {
      flex: 1 1 auto;
      min-height: 0;
      min-width: 0;
      overflow-y: auto;
      overflow-x: hidden;
      -webkit-overflow-scrolling: touch;
      touch-action: pan-y;
      overscroll-behavior: contain;
      padding-bottom: max(16px, env(safe-area-inset-bottom, 0px));
    }

    #ui .modal > .paper::after {
      display: none;
    }

    #ui .modal > .paper h2 {
      font-family: var(--sl-title-font);
      color: var(--sl-ink);
      font-size: 26px;
      font-weight: 400;
      line-height: 1.3;
      letter-spacing: .03em;
    }

    #ui .modal > .paper .note,
    #ui .modal > .paper .subnote {
      color: var(--sl-ink-2);
      font-family: var(--sl-ui-font);
      font-size: var(--sl-fs-body);
      font-weight: var(--sl-fw-body);
      line-height: 1.55;
    }

    #ui .modal .x {
      background: var(--sl-wash);
      color: var(--sl-ink-2);
      width: 40px;
      height: 40px;
      border-radius: 999px;
      display: inline-grid;
      place-items: center;
      font-family: var(--sl-ui-font);
      font-size: 22px;
      transition: transform .24s var(--sl-spring), background-color .18s var(--sl-ease), color .18s var(--sl-ease), box-shadow .2s var(--sl-ease);
    }
    #ui .modal .x:hover {
      background: var(--sl-accent-soft);
      color: var(--sl-accent);
      transform: translateY(-1.5px) scale(1.06);
      box-shadow: 0 6px 16px -6px var(--sl-glow);
    }
    #ui .modal .x:active {
      transform: scale(.92);
    }

    /* Tactile jelly spring buttons across UI surfaces */
    .btn, .top-pill, .seg button, .dock .act {
      transition:
        transform .26s var(--sl-spring),
        background-color .18s var(--sl-ease),
        box-shadow .2s var(--sl-ease),
        color .18s var(--sl-ease);
    }
    .btn:hover:not([disabled]),
    .top-pill:hover:not([disabled]) {
      transform: translateY(-1.5px);
    }
    .btn:active:not([disabled]),
    .top-pill:active:not([disabled]),
    .seg button:active:not([disabled]) {
      transform: scale(.95) !important;
      transition-duration: .08s;
    }

    /* Borderless soft-pastel buttons inside modals & aquarium slip */
    #ui .modal .btn,
    #ui .aq-panel .btn {
      border: 0;
      border-radius: 11px;
      font-family: var(--sl-ui-font);
      font-weight: 600;
      font-size: var(--sl-fs-body);
      letter-spacing: 0;
      padding: 8px 15px;
      background: var(--sl-wash);
      color: var(--sl-ink);
      box-shadow: 0 1px 0 rgba(255, 255, 255, .85) inset;
      font-variant-numeric: tabular-nums;
    }
    #ui .modal .btn:hover:not([disabled]),
    #ui .aq-panel .btn:hover:not([disabled]) {
      background: var(--sl-accent-soft);
      color: var(--sl-accent);
      box-shadow: 0 6px 16px -6px var(--sl-glow);
    }
    #ui .modal .btn.jade,
    #ui .aq-panel .btn.jade {
      background: var(--mint-soft);
      color: var(--mint-deep);
      box-shadow: none;
    }
    #ui .modal .btn.jade:hover:not([disabled]),
    #ui .aq-panel .btn.jade:hover:not([disabled]) {
      background: var(--mint);
      color: #0e4a3b;
      box-shadow: 0 7px 18px -7px rgba(36, 128, 106, .34);
    }
    #ui .modal .btn.seal,
    #ui .aq-panel .btn.seal {
      background: var(--sl-accent-soft);
      color: var(--sl-accent);
      box-shadow: none;
    }
    #ui .modal .btn.seal:hover:not([disabled]),
    #ui .aq-panel .btn.seal:hover:not([disabled]) {
      background: var(--sl-accent-pastel);
      color: var(--sl-ink);
      box-shadow: 0 7px 18px -7px var(--sl-glow);
    }
    #ui .modal .btn[disabled],
    #ui .aq-panel .btn[disabled] {
      background: var(--sl-paper-2);
      color: var(--sl-ink-3);
      box-shadow: none;
      filter: none;
    }
    #ui .modal .btn.sm,
    #ui .aq-panel .btn.sm {
      padding: 6px 12px;
      font-size: var(--sl-fs-meta);
      font-weight: var(--sl-fw-meta);
      border-radius: 9px;
      min-height: 30px;
    }

    /* Segmented capsule tracks with crisp white thumb feel */
    #ui .modal .seg,
    #ui .aq-panel .seg,
    #map .modes,
    .sl-tabs,
    .sl-seg {
      position: relative;
      display: inline-flex;
      flex-wrap: wrap;
      max-width: 100%;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      background: var(--sl-wash);
      border: 0;
    }
    #ui .modal .seg button,
    #ui .aq-panel .seg button,
    #map .modes button,
    .sl-tabs button,
    .sl-seg button {
      position: relative;
      z-index: 1;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--sl-ink-2);
      font-family: var(--sl-ui-font);
      font-size: var(--sl-fs-meta);
      font-weight: var(--sl-fw-meta);
      font-variant-numeric: tabular-nums;
      padding: 6px 14px;
      min-height: 34px;
      white-space: nowrap;
    }
    #ui .modal .seg button:hover:not(.on):not([disabled]),
    #ui .aq-panel .seg button:hover:not(.on):not([disabled]),
    #map .modes button:hover:not(.on):not([disabled]),
    .sl-tabs button:hover:not(.on):not([disabled]),
    .sl-seg button:hover:not(.on):not([disabled]) {
      color: var(--sl-ink);
      background: rgba(255, 255, 255, .6);
      transform: translateY(-1px);
    }
    #ui .modal .seg button.on,
    #ui .aq-panel .seg button.on,
    #map .modes button.on,
    .sl-tabs button.on,
    .sl-seg button.on {
      background: #ffffff;
      color: var(--sl-accent);
      font-weight: 600;
      box-shadow: 0 2px 8px -2px rgba(20, 42, 64, .18);
    }
    @media (max-width: 680px), (max-height: 500px) {
      .sl-tabs,
      .sl-seg,
      #map .modes,
      #photo .seg {
        display: flex;
        flex-wrap: nowrap;
        width: fit-content;
        max-width: 100%;
        overflow-x: auto;
        overflow-y: hidden;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-x;
        scrollbar-width: none;
        gap: 6px;
        padding-bottom: 4px;
        flex-shrink: 0;
      }
      .sl-tabs::-webkit-scrollbar,
      .sl-seg::-webkit-scrollbar,
      #map .modes::-webkit-scrollbar,
      #photo .seg::-webkit-scrollbar {
        display: none;
      }
      .sl-tabs > *,
      .sl-seg > *,
      #map .modes button,
      #photo .seg button {
        flex: 0 0 auto;
        white-space: nowrap;
      }
    }

    /* Soft cards & tables inside modals (no harsh dark borders) */
    #ui .modal .cell,
    #ui .modal .tk-card,
    #ui .modal .rv-item,
    #ui .aq-panel .aq-row,
    #ui .aq-panel .cell {
      border: 0;
      border-radius: var(--r-l);
      background: #ffffff;
      box-shadow: var(--sl-shadow-1);
      font-family: var(--sl-ui-font);
      transition: transform .26s var(--sl-spring), box-shadow .26s var(--sl-ease), background-color .2s var(--sl-ease);
    }
    #ui .modal .cell:hover,
    #ui .modal .tk-card:hover,
    #ui .aq-panel .aq-row:hover {
      transform: translateY(-2.5px);
      box-shadow: var(--sl-shadow-2);
    }
    #ui .modal .cell.on,
    #ui .modal .tk-card.done,
    #ui .aq-panel .aq-row.focused {
      background: color-mix(in srgb, var(--mint-soft) 72%, #ffffff);
      box-shadow: 0 8px 22px -12px rgba(36, 128, 106, .28);
    }
    #ui .modal .cell.unknown {
      background: var(--sl-paper-2);
      color: var(--sl-ink-2);
    }
    #ui .modal .tr-card {
      border: 0;
      border-radius: var(--r-l);
      box-shadow: var(--sl-shadow-1);
      transition: transform .28s var(--sl-spring), box-shadow .28s var(--sl-ease);
    }
    #ui .modal .tr-card:hover {
      transform: translateY(-3px);
      box-shadow: var(--sl-shadow-2);
    }
    #ui .modal table {
      border-collapse: separate;
      border-spacing: 0;
      width: 100%;
    }
    #ui .modal th {
      background: var(--sl-wash);
      color: var(--sl-ink-2);
      border: 0;
      font-size: var(--sl-fs-meta);
      font-weight: 600;
      padding: 8px 12px;
    }
    #ui .modal td {
      border: 0;
      font-size: var(--sl-fs-body);
      padding: 8px 12px;
    }
    #ui .modal tbody tr:nth-child(even) td {
      background: var(--sl-paper-2);
    }

    /* Range sliders: pastel progress track + round white porcelain 3D knob */
    input[type="range"] {
      -webkit-appearance: none;
      appearance: none;
      height: 24px;
      background: transparent;
      cursor: pointer;
    }
    input[type="range"]:focus-visible {
      outline: none;
    }
    input[type="range"]::-webkit-slider-runnable-track {
      height: 6px;
      border-radius: 999px;
      background: linear-gradient(
        90deg,
        var(--sl-accent-fill) 0%,
        var(--sl-accent-fill) var(--sl-range-p, 50%),
        var(--sl-accent-pastel) var(--sl-range-p, 50%),
        var(--sl-accent-pastel) 100%
      );
    }
    input[type="range"]::-moz-range-track {
      height: 6px;
      border-radius: 999px;
      background: var(--sl-accent-pastel);
    }
    input[type="range"]::-moz-range-progress {
      height: 6px;
      border-radius: 999px;
      background: var(--sl-accent-fill);
    }
    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 18px;
      height: 18px;
      margin-top: -6px;
      border-radius: 50%;
      border: 2px solid var(--sl-accent-fill);
      background: radial-gradient(circle at 35% 30%, #ffffff 0%, #f1f7fd 75%, #e3effb 100%);
      box-shadow: 0 2px 6px rgba(29, 58, 80, .24), 0 0 0 3px rgba(var(--hl-rgb), .08);
      transition: transform .22s var(--sl-spring), box-shadow .2s var(--sl-ease);
    }
    input[type="range"]::-moz-range-thumb {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      border: 2px solid var(--sl-accent-fill);
      background: radial-gradient(circle at 35% 30%, #ffffff 0%, #f1f7fd 80%);
      box-shadow: 0 2px 6px rgba(29, 58, 80, .24);
      transition: transform .22s var(--sl-spring), box-shadow .2s var(--sl-ease);
    }
    input[type="range"]:hover::-webkit-slider-thumb,
    input[type="range"]:active::-webkit-slider-thumb {
      transform: scale(1.16);
      box-shadow: 0 3px 10px rgba(29, 58, 80, .28), 0 0 0 5px rgba(var(--hl-rgb), .18);
    }
    input[type="range"]:hover::-moz-range-thumb,
    input[type="range"]:active::-moz-range-thumb {
      transform: scale(1.16);
    }

    /* Spot-adaptive + 6-dot pastel accent picker */
    .sl-accent-picker {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--sl-wash);
    }
    .sl-accent-lbl {
      font-family: var(--sl-ui-font);
      font-size: 11.5px;
      font-weight: 600;
      color: var(--sl-accent);
      min-width: 3em;
      text-align: right;
      margin-right: 2px;
      user-select: none;
    }
    .sl-accent-auto {
      border: 0;
      border-radius: 999px;
      padding: 3px 9px;
      font-family: var(--sl-ui-font);
      font-size: 11.5px;
      font-weight: 600;
      background: rgba(255, 255, 255, .58);
      color: var(--sl-ink-2);
      cursor: pointer;
      transition: transform .22s var(--sl-spring), background-color .18s ease, color .18s ease, box-shadow .18s ease;
    }
    .sl-accent-auto.on {
      background: #ffffff;
      color: var(--sl-accent);
      box-shadow: 0 2px 6px -2px rgba(20, 42, 64, .18);
    }
    .sl-accent-dot {
      width: 16px;
      height: 16px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--dot-fill);
      box-shadow: 0 1px 3px rgba(29, 58, 80, .18), inset 0 1px 1px rgba(255, 255, 255, .65);
      cursor: pointer;
      transition: transform .24s var(--sl-spring), box-shadow .2s var(--sl-ease);
    }
    .sl-accent-dot:hover {
      transform: translateY(-1.5px) scale(1.18);
    }
    .sl-accent-dot.on {
      transform: translateY(-1.5px) scale(1.22);
      box-shadow: 0 4px 10px -2px var(--dot-fill), 0 0 0 2.5px #ffffff, 0 0 0 4.5px var(--dot-fill);
    }

    /* Reusable clip-path progress meter (slim-web-design §Bars) */
    .sl-meter {
      height: 8px;
      border-radius: 4px;
      background: var(--sl-wash);
      overflow: hidden;
    }
    .sl-meter > i {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: 4px;
      background: var(--sl-accent-fill);
      clip-path: inset(0 calc(100% - var(--p, 0) * 1%) 0 0 round 4px);
      transition: clip-path .48s var(--sl-ease);
    }
    .sl-meter > i.mint { background: var(--mint); }
    .sl-meter > i.apricot { background: var(--apricot); }
    .sl-meter > i.iris { background: var(--iris); }

    @media (pointer: coarse) {
      #ui .modal .x {
        width: 44px;
        height: 44px;
      }
      #ui .modal .btn,
      #ui .modal .btn.sm,
      #ui .aq-panel .btn,
      #ui .aq-panel .btn.sm,
      #ui .modal .seg button,
      #ui .aq-panel .seg button,
      #map .modes button {
        min-height: 40px;
        min-width: 44px;
      }
      input[type="range"] {
        min-height: 40px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: .01ms !important;
        transition-duration: .01ms !important;
      }
    }
  `;
  document.head.appendChild(st);
}

let slimObserverInstalled = false;
let coreFontsWarmed = false;

export function warmCoreGameFonts() {
  if (coreFontsWarmed || typeof document === 'undefined' || !document.fonts || typeof document.fonts.load !== 'function') return;
  coreFontsWarmed = true;
  const cjkSample = '的钓鱼一中新日月有点网';
  const specs = [
    ['400 24px "Ma Shan Zheng"', cjkSample],
    ['400 16px "Noto Serif SC"', cjkSample],
    ['600 16px "Noto Serif SC"', cjkSample],
    ['600 14px "Inter"', '0123456789']
  ];
  for (const [spec, sample] of specs) {
    try {
      const p = document.fonts.load(spec, sample);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) { /* fail-open: never block boot */ }
  }
}

function refreshRangesIn(node) {
  if (!node || node.nodeType !== 1) return;
  if (node.matches && node.matches('input[type="range"]')) syncRangeFill(node);
  if (node.querySelectorAll) {
    for (const r of node.querySelectorAll('input[type="range"]')) syncRangeFill(r);
  }
}

export function initSlimUI() {
  if (typeof document === 'undefined') return;
  const saved = readSavedAccentState();
  committedAccent = saved.accent;
  accentLocked = saved.locked;
  applyRootAccent(committedAccent, false);
  injectSlimStyles();
  warmCoreGameFonts();

  if (slimObserverInstalled) return;
  slimObserverInstalled = true;

  // Keep range track fills accurate as sliders move or appear
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t && t.type === 'range') syncRangeFill(t);
  }, { passive: true });

  // Gentle spring pop when clicking segmented pills inside modals
  document.addEventListener('click', (e) => {
    const segBtn = e.target && e.target.closest && e.target.closest('#ui .modal .seg button');
    if (segBtn && !segBtn.disabled) {
      springPop(segBtn, 0.94, 1.04);
    }
  }, { passive: true });

  const bootBody = () => {
    if (!document.body) return;
    refreshRangesIn(document.body);
    const mo = new MutationObserver((records) => {
      for (const rec of records) {
        for (const n of rec.addedNodes) {
          if (n.nodeType === 1) refreshRangesIn(n);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  };

  if (document.body) bootBody();
  else window.addEventListener('DOMContentLoaded', bootBody, { once: true });
}

initSlimUI();
