/* Global light-pastel UI tokens, tactile spring micro-interactions, smooth modal
   entrances, range slider progress fills, thin themed scrollbars, and 6-theme accent
   switching based on slim-web-design. Scoped to UI panels and controls so the 3D
   water canvas and HUD positions stay untouched. */

const ACCENT_KEY = 'fida_slim_accent';

export const SLIM_ACCENTS = [
  { id: '', key: 'sky', zh: '晴空', en: 'Sky', fill: '#8cbde8', bg: '#f0f6fc', deep: '#2f6fae' },
  { id: 'lagoon', key: 'lagoon', zh: '碧湖', en: 'Lagoon', fill: '#7ccfdb', bg: '#eef8f9', deep: '#1f7383' },
  { id: 'periwinkle', key: 'periwinkle', zh: '矢车菊', en: 'Periwinkle', fill: '#98a4ea', bg: '#f1f3fd', deep: '#3c4fae' },
  { id: 'lavender', key: 'lavender', zh: '薰衣草', en: 'Lavender', fill: '#b897ea', bg: '#f6f2fd', deep: '#6a3fae' },
  { id: 'sakura', key: 'sakura', zh: '樱粉', en: 'Sakura', fill: '#eb9cc0', bg: '#fcf3f7', deep: '#a53a6e' },
  { id: 'peach', key: 'peach', zh: '蜜桃', en: 'Peach', fill: '#f2ad7e', bg: '#fdf5ef', deep: '#a3561f' }
];

const VALID_ACCENTS = new Set(SLIM_ACCENTS.map((a) => a.id));
let committedAccent = '';
let themeTimer = 0;

function readSavedAccent() {
  try {
    const v = localStorage.getItem(ACCENT_KEY) ?? localStorage.getItem('accent') ?? '';
    return VALID_ACCENTS.has(v) ? v : '';
  } catch (_) {
    return '';
  }
}

function applyRootAccent(id, animate = false) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const clean = VALID_ACCENTS.has(id) ? id : '';
  if (animate) {
    root.classList.add('slim-theming');
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => root.classList.remove('slim-theming'), 360);
  }
  if (clean) root.dataset.accent = clean;
  else delete root.dataset.accent;
}

export function getSlimAccent() {
  return committedAccent;
}

export function setSlimAccent(id, { preview = false } = {}) {
  const clean = VALID_ACCENTS.has(id) ? id : '';
  if (!preview) {
    committedAccent = clean;
    try {
      localStorage.setItem(ACCENT_KEY, clean);
      localStorage.setItem('accent', clean);
    } catch (_) { /* ignore storage quota */ }
  }
  applyRootAccent(clean, !preview);
  if (typeof window !== 'undefined' && !preview) {
    window.dispatchEvent(new CustomEvent('slim-accent-change', { detail: { accent: clean } }));
  }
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
    class: 'sl-accent-picker',
    role: 'group',
    'aria-label': zhFn() ? '界面点缀色' : 'Theme colour',
    onmouseleave: () => applyRootAccent(committedAccent, false)
  });

  const labelEl = h('span', { class: 'sl-accent-lbl' });
  const updateDots = () => {
    const cur = committedAccent;
    const curDef = SLIM_ACCENTS.find((a) => a.id === cur) || SLIM_ACCENTS[0];
    labelEl.textContent = zhFn() ? curDef.zh : curDef.en;
    for (const btn of wrap.querySelectorAll('.sl-accent-dot')) {
      const on = (btn.dataset.acc || '') === cur;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  for (const acc of SLIM_ACCENTS) {
    const title = zhFn() ? `点缀色：${acc.zh}` : `Theme: ${acc.en}`;
    const dot = h('button', {
      type: 'button',
      class: `sl-accent-dot ${acc.id === committedAccent ? 'on' : ''}`,
      'data-acc': acc.id,
      title,
      'aria-label': title,
      'aria-pressed': acc.id === committedAccent ? 'true' : 'false',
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
        setSlimAccent(acc.id, { preview: false });
        springPop(dot, 0.85, 1.24);
        updateDots();
      }
    });
    wrap.append(dot);
  }
  wrap.prepend(labelEl);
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
      --sl-paper-2: #f6f9fd;
      --sl-wash: #e6f0fa;
      --sl-line: #d4e2ef;
      --sl-line-2: #e6eef7;
      --sl-ink: #1d3a50;
      --sl-ink-2: #3d6487;
      --sl-ink-3: #6b92b8;
      --sl-focus: #3a7fc1;
      --sl-accent: #2f6fae;
      --sl-accent-soft: #e3f0fb;
      --sl-accent-pastel: #b7d9f4;
      --sl-accent-fill: #8cbde8;
      --sl-glow: rgba(64, 156, 245, .42);
      --hl-rgb: 64, 156, 245;
      --hl-sel: rgba(64, 156, 245, .11);
      --hl-focus: rgba(64, 156, 245, .17);

      --mint: #a9dccb;
      --mint-soft: #e2f4ed;
      --mint-deep: #24806a;
      --iris: #c9c0ef;
      --iris-soft: #eeebfb;
      --iris-deep: #5a49b5;
      --apricot: #f6cfa8;
      --apricot-soft: #fdf0e2;
      --apricot-deep: #9a5718;
      --sky-soft: #e3f0f9;
      --sky-deep: #2f6f9f;
      --blossom: #f4b8c8;
      --blossom-soft: #fcebec;
      --blossom-deep: #a53a6e;

      --ok: #2c7f50;
      --ok-soft: #e1f3e7;
      --warn: #9d6512;
      --warn-soft: #fbf0d6;
      --bad: #b83c52;
      --bad-soft: #fbe5e8;

      --sl-shadow-1: 0 1px 0 rgba(29, 58, 80, .04), 0 8px 22px -10px rgba(29, 58, 80, .15);
      --sl-shadow-2: 0 18px 46px -18px rgba(29, 58, 80, .28);
      --sl-modal-shadow: 0 2px 0 rgba(255, 255, 255, .92) inset, 0 28px 68px -20px rgba(20, 42, 64, .36);

      --r-xs: 5px;
      --r-s: 8px;
      --r-m: 11px;
      --r-l: 18px;
      --r-xl: 26px;
      --r-pill: 999px;

      --sl-formal-font: var(--formal, "Fida Formal Serif", "Cormorant Garamond", "EB Garamond", "Baskerville", "Palatino Linotype", "Georgia", serif);
      --sl-title-font: var(--brush, var(--sl-formal-font));
      --sl-ui-font: var(--serif, var(--sl-formal-font));
      --sl-num-font: var(--mono, var(--sl-formal-font));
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
      --sl-paper-2: #f5fbfb;
      --sl-wash: #e1f2f4;
      --sl-line: #cfe6ea;
      --sl-line-2: color-mix(in srgb, #cfe6ea 55%, #ffffff);
      --sl-accent: #1f7383;
      --sl-accent-soft: #dff3f5;
      --sl-accent-pastel: #ade3ea;
      --sl-accent-fill: #7ccfdb;
      --sl-focus: #2b8fa0;
      --hl-rgb: 40, 175, 195;
      --hl-sel: rgba(40, 175, 195, .11);
      --hl-focus: rgba(40, 175, 195, .17);
      --sl-glow: rgba(40, 175, 195, .42);
    }

    :root[data-accent="periwinkle"], [data-accent="periwinkle"] {
      --sl-bg: #f1f3fd;
      --sl-paper-2: #f7f8fe;
      --sl-wash: #e7eafb;
      --sl-line: #d6dbf3;
      --sl-line-2: color-mix(in srgb, #d6dbf3 55%, #ffffff);
      --sl-accent: #3c4fae;
      --sl-accent-soft: #e6e9fb;
      --sl-accent-pastel: #c1c8f4;
      --sl-accent-fill: #98a4ea;
      --sl-focus: #5363c9;
      --hl-rgb: 95, 110, 235;
      --hl-sel: rgba(95, 110, 235, .11);
      --hl-focus: rgba(95, 110, 235, .17);
      --sl-glow: rgba(95, 110, 235, .42);
    }

    :root[data-accent="lavender"], [data-accent="lavender"] {
      --sl-bg: #f6f2fd;
      --sl-paper-2: #faf7fe;
      --sl-wash: #efe7fb;
      --sl-line: #e1d6f3;
      --sl-line-2: color-mix(in srgb, #e1d6f3 55%, #ffffff);
      --sl-accent: #6a3fae;
      --sl-accent-soft: #f0e8fb;
      --sl-accent-pastel: #d8c4f4;
      --sl-accent-fill: #b897ea;
      --sl-focus: #8257c9;
      --hl-rgb: 150, 105, 235;
      --hl-sel: rgba(150, 105, 235, .11);
      --hl-focus: rgba(150, 105, 235, .17);
      --sl-glow: rgba(150, 105, 235, .42);
    }

    :root[data-accent="sakura"], [data-accent="sakura"] {
      --sl-bg: #fcf3f7;
      --sl-paper-2: #fdf8fa;
      --sl-wash: #f9e8f0;
      --sl-line: #efd8e3;
      --sl-line-2: color-mix(in srgb, #efd8e3 55%, #ffffff);
      --sl-accent: #a53a6e;
      --sl-accent-soft: #fbe7f0;
      --sl-accent-pastel: #f3c2d8;
      --sl-accent-fill: #eb9cc0;
      --sl-focus: #c4548a;
      --hl-rgb: 236, 110, 160;
      --hl-sel: rgba(236, 110, 160, .11);
      --hl-focus: rgba(236, 110, 160, .17);
      --sl-glow: rgba(236, 110, 160, .42);
    }

    :root[data-accent="peach"], [data-accent="peach"] {
      --sl-bg: #fdf5ef;
      --sl-paper-2: #fef9f5;
      --sl-wash: #fbebdf;
      --sl-line: #f1dccd;
      --sl-line-2: color-mix(in srgb, #f1dccd 55%, #ffffff);
      --sl-accent: #a3561f;
      --sl-accent-soft: #fdeadb;
      --sl-accent-pastel: #f8cfae;
      --sl-accent-fill: #f2ad7e;
      --sl-focus: #c46c2c;
      --hl-rgb: 245, 150, 90;
      --hl-sel: rgba(245, 150, 90, .11);
      --hl-focus: rgba(245, 150, 90, .17);
      --sl-glow: rgba(245, 150, 90, .42);
    }

    html.slim-theming .modal > .paper,
    html.slim-theming .aq-panel,
    html.slim-theming .sl-accent-picker {
      transition: background-color .3s ease, color .3s ease, box-shadow .3s ease;
    }

    /* Thin, rounded, theme-tinted scrollbars inside modals & scrollable panels */
    .modal *, .aq-panel *, .slip *, #map .side * {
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
      background: rgba(18, 36, 54, .36);
      backdrop-filter: blur(8px) saturate(1.06);
      -webkit-backdrop-filter: blur(8px) saturate(1.06);
      animation: slBackdropFade .24s var(--sl-enter) both;
    }

    #ui .modal > .paper {
      --ink: var(--sl-ink);
      --ink-2: var(--sl-ink-2);
      --ink-3: var(--sl-ink-3);
      background: linear-gradient(180deg, #ffffff 0%, var(--sl-bg) 100%);
      color: var(--sl-ink);
      font-family: var(--sl-ui-font);
      border-radius: var(--r-xl);
      box-shadow: var(--sl-modal-shadow);
      animation: slModalSpringIn .34s var(--sl-enter) both;
    }

    #ui .modal > .paper::after {
      display: none;
    }

    #ui .modal > .paper h2 {
      font-family: var(--sl-title-font);
      color: var(--sl-ink);
      font-size: var(--sl-fs-section);
      font-weight: 400;
      line-height: 1.4;
      letter-spacing: .03em;
    }

    #ui .modal > .paper .note,
    #ui .modal > .paper .subnote {
      color: var(--sl-ink-2);
      font-family: var(--sl-ui-font);
      font-size: var(--sl-fs-body);
      font-weight: var(--sl-fw-body);
      line-height: 1.5;
    }

    #ui .modal .x {
      background: var(--sl-wash);
      color: var(--sl-ink-2);
      width: 38px;
      height: 38px;
      border-radius: 999px;
      display: inline-grid;
      place-items: center;
      font-family: var(--sl-ui-font);
      font-size: 21px;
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

    /* Borderless soft-pastel buttons inside modals */
    #ui .modal .btn {
      border: 0;
      border-radius: 10px;
      font-family: var(--sl-ui-font);
      font-weight: 600;
      font-size: var(--sl-fs-body);
      letter-spacing: 0;
      padding: 8px 15px;
      background: var(--sl-wash);
      color: var(--sl-ink);
      box-shadow: 0 1px 0 rgba(255, 255, 255, .8) inset;
    }
    #ui .modal .btn:hover:not([disabled]) {
      background: var(--sl-accent-soft);
      color: var(--sl-accent);
      box-shadow: 0 6px 16px -6px var(--sl-glow);
    }
    #ui .modal .btn.jade {
      background: var(--mint-soft);
      color: var(--mint-deep);
      box-shadow: none;
    }
    #ui .modal .btn.jade:hover:not([disabled]) {
      background: var(--mint);
      color: #165e4c;
      box-shadow: 0 7px 18px -7px rgba(36, 128, 106, .36);
    }
    #ui .modal .btn.seal {
      background: var(--sl-accent-soft);
      color: var(--sl-accent);
      box-shadow: none;
    }
    #ui .modal .btn.seal:hover:not([disabled]) {
      background: var(--sl-accent-pastel);
      color: var(--sl-ink);
      box-shadow: 0 7px 18px -7px var(--sl-glow);
    }
    #ui .modal .btn.sm {
      padding: 5px 11px;
      font-size: var(--sl-fs-meta);
      font-weight: var(--sl-fw-meta);
      border-radius: 8px;
      min-height: 28px;
    }

    /* Segmented capsule tracks with sliding white thumb feel */
    #ui .modal .seg {
      position: relative;
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      background: var(--sl-wash);
      border: 0;
    }
    #ui .modal .seg button {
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
      min-height: 32px;
    }
    #ui .modal .seg button:hover:not(.on):not([disabled]) {
      color: var(--sl-ink);
      background: rgba(255, 255, 255, .52);
      transform: translateY(-1px);
    }
    #ui .modal .seg button.on {
      background: #ffffff;
      color: var(--sl-accent);
      font-weight: 600;
      box-shadow: 0 2px 8px -2px rgba(29, 58, 80, .18);
    }

    /* Soft cards & tables inside modals (no harsh dark borders) */
    #ui .modal .cell,
    #ui .modal .tk-card,
    #ui .modal .rv-item {
      border: 0;
      border-radius: var(--r-l);
      background: #ffffff;
      box-shadow: var(--sl-shadow-1);
      font-family: var(--sl-ui-font);
      transition: transform .26s var(--sl-spring), box-shadow .26s var(--sl-ease), background-color .2s var(--sl-ease);
    }
    #ui .modal .cell:hover,
    #ui .modal .tk-card:hover {
      transform: translateY(-3px);
      box-shadow: var(--sl-shadow-2);
    }
    #ui .modal .cell.on,
    #ui .modal .tk-card.done {
      background: color-mix(in srgb, var(--mint-soft) 72%, #ffffff);
      box-shadow: 0 8px 22px -12px rgba(36, 128, 106, .28);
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
      height: 22px;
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

    /* 6-dot pastel accent picker */
    .sl-accent-picker {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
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

function refreshRangesIn(node) {
  if (!node || node.nodeType !== 1) return;
  if (node.matches && node.matches('input[type="range"]')) syncRangeFill(node);
  if (node.querySelectorAll) {
    for (const r of node.querySelectorAll('input[type="range"]')) syncRangeFill(r);
  }
}

export function initSlimUI() {
  if (typeof document === 'undefined') return;
  committedAccent = readSavedAccent();
  applyRootAccent(committedAccent, false);
  injectSlimStyles();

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
