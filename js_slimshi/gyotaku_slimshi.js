import { bus, clamp } from './core_slimshi.js';
import { SPECIES, SPOTS } from './content_slimshi.js';
import { profile } from './profile_slimshi.js';
import { sfx } from './audio_slimshi.js';
import {
  GYOTAKU_PAPER_URL,
  GYOTAKU_INK_EDGE_URL,
  GYOTAKU_SEAL_PACK_URL,
  GYOTAKU_SEAL_MAP,
  GYOTAKU_SEAL_URLS,
  RARE_FISH_KING_CREST_URL,
  dexCardUrl
} from './customtex_slimshi.js';

const ALBUM_KEY = 'fida_gyotaku_album_v1_slimshi';
const STYLE_KEY = 'fida_gyotaku_style_v1_slimshi';
const STYLE_TAG_ID = 'fida-gyotaku-style-slimshi';

const STYLE_DEFS = {
  sumi: {
    id: 'sumi',
    zh: '浓墨乾拓',
    en: 'Dry Black Ink',
    ink: '#1f2428',
    wash: 'rgba(28, 33, 39, 0.14)',
    line: 'rgba(16, 20, 25, 0.92)',
    accent: 'rgba(44, 56, 68, 0.4)',
    stamp: '#b63a2b',
    textureAlpha: 0.2
  },
  vermilion: {
    id: 'vermilion',
    zh: '朱砂吉拓',
    en: 'Vermilion Celebration',
    ink: '#8a221d',
    wash: 'rgba(166, 42, 34, 0.16)',
    line: 'rgba(120, 26, 22, 0.9)',
    accent: 'rgba(179, 78, 42, 0.4)',
    stamp: '#b3211a',
    textureAlpha: 0.16
  },
  celadon: {
    id: 'celadon',
    zh: '青绿宋韵微彩拓',
    en: 'Celadon Song Wash',
    ink: '#285553',
    wash: 'rgba(80, 146, 132, 0.16)',
    line: 'rgba(26, 82, 77, 0.9)',
    accent: 'rgba(83, 132, 101, 0.42)',
    stamp: '#ab3d2c',
    textureAlpha: 0.18
  }
};

const textureCache = new Map();
const studioAssetCache = new Map();
let workshop = null;

// Normalized 2048x2048 bounding boxes on GYOTAKU_SEAL_PACK_URL as fallback if individual slice not yet warm
const SEAL_SHEET_BOXES = [
  [96 / 2048, 112 / 2048, 556 / 2048, 548 / 2048],
  [728 / 2048, 88 / 2048, 592 / 2048, 600 / 2048],
  [1392 / 2048, 116 / 2048, 560 / 2048, 544 / 2048],
  [76 / 2048, 740 / 2048, 576 / 2048, 596 / 2048],
  [732 / 2048, 756 / 2048, 560 / 2048, 540 / 2048],
  [1368 / 2048, 740 / 2048, 596 / 2048, 608 / 2048],
  [356 / 2048, 1408 / 2048, 576 / 2048, 560 / 2048],
  [1076 / 2048, 1380 / 2048, 608 / 2048, 616 / 2048]
];

function isKingTrophyCatch(catchItem, species = (catchItem && SPECIES[catchItem.id]) || {}) {
  if (!catchItem) return false;
  const q = Number(catchItem.q) || 0;
  const rar = Math.max(Number(species && species.rarity) || 0, Number(catchItem.rarity) || 0);
  return Boolean(q >= 88 || (species && species.boss) || rar >= 3);
}

function loadStudioAsset(url) {
  if (!url) return Promise.resolve(null);
  if (studioAssetCache.has(url)) return studioAssetCache.get(url);
  const candidates = [url];
  try {
    const clean = String(url).replace(/^\.\//, '');
    candidates.unshift(new URL(`../${clean}`, import.meta.url).href);
  } catch (_) {}
  const task = (async () => {
    for (const src of candidates) {
      const img = await tryLoad(src);
      if (img) return img;
    }
    return null;
  })();
  studioAssetCache.set(url, task);
  return task;
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function openGyotakuModal(catchItem) {
  return workshop ? workshop.open(catchItem) : null;
}

export function initGyotakuWorkshop(game, ui) {
  if (workshop) {
    workshop.setContext(game, ui);
    return workshop.publicApi;
  }
  workshop = createWorkshop(game, ui);
  return workshop.publicApi;
}

function createWorkshop(game, ui) {
  const ctxRef = { game, ui };
  let lastFish = null;

  ensureStyleTag();

  function zh() {
    return !profile.settings || profile.settings.lang !== 'en';
  }

  function tr(a, b) {
    return zh() ? a : b;
  }

  function fallbackCatch() {
    const species = SPECIES.mandarin || SPECIES.koi || Object.values(SPECIES)[0];
    const id = species === SPECIES.koi ? 'koi' : species === SPECIES.mandarin ? 'mandarin' : Object.keys(SPECIES)[0];
    const lengthCm = Math.round(((species && species.len ? species.len[0] + species.len[1] : 80) || 80) / 2);
    const weightKg = species ? round((species.a * Math.pow(lengthCm, species.b)) / 1000, 2) : 3.2;
    return {
      kind: 'fish',
      id,
      q: 92,
      lengthCm,
      weightKg,
      at: Date.now()
    };
  }

  function normalizeCatch(catchItem) {
    const base = catchItem && catchItem.kind === 'fish' ? catchItem : (lastFish || fallbackCatch());
    const species = SPECIES[base.id] || {};
    const lenRange = Array.isArray(species.len) ? species.len : [28, 92];
    const lengthCm = round(base.lengthCm || ((lenRange[0] + lenRange[1]) / 2), 0);
    const weightKg = round(base.weightKg || ((species.a && species.b) ? ((species.a * Math.pow(lengthCm, species.b)) / 1000) : 2.8), 2);
    return {
      ...base,
      kind: 'fish',
      id: base.id || 'mandarin',
      q: round(base.q != null ? base.q : 90, 0),
      lengthCm,
      weightKg,
      at: base.at || Date.now()
    };
  }

  function setContext(nextGame, nextUi) {
    ctxRef.game = nextGame;
    ctxRef.ui = nextUi;
  }

  function currentStyleId(catchItem) {
    const saved = safeStorageGet(STYLE_KEY, '');
    if (STYLE_DEFS[saved]) return saved;
    const id = String(catchItem && catchItem.id || '');
    if (/koi|goldenkoi|red|carp/.test(id) || (catchItem && catchItem.weightKg >= 18)) return 'vermilion';
    if (/seabass|seabream|grouper|bluefin|mackerel/.test(id)) return 'celadon';
    return 'sumi';
  }

  function getSpotLabel() {
    const spotId = ctxRef.game && ctxRef.game.spotDef ? ctxRef.game.spotDef.id : '';
    const spot = SPOTS.find((x) => x.id === spotId);
    if (!spot) return zh() ? '江湖无名处' : 'Unnamed Water';
    return zh() ? spot.zh : spot.en;
  }

  function getSpeciesLabel(catchItem) {
    const species = SPECIES[catchItem.id];
    if (!species) return catchItem.id || (zh() ? '无名鱼' : 'Unknown Fish');
    return zh() ? species.zh : species.en;
  }

  function getPressureLabel() {
    const gameRef = ctxRef.game || {};
    const hpa = Number(gameRef.pressureHpa);
    if (Number.isFinite(hpa)) {
      const trend = hpa >= 1015 ? tr('高压清朗', 'High Pressure')
        : hpa <= 1002 ? tr('低压将雨', 'Low Pressure')
          : tr('平压微动', 'Steady Pressure');
      return zh() ? `${trend} ${Math.round(hpa)}hPa` : `${trend} ${Math.round(hpa)} hPa`;
    }
    const weather = String(gameRef.weatherName || '');
    if (weather === 'storm') return tr('低压雷雨', 'Low-Pressure Storm');
    if (weather === 'overcast') return tr('平压阴翳', 'Steady Overcast');
    if (weather === 'rain') return tr('低压细雨', 'Low-Pressure Rain');
    return tr('高压晴和', 'High-Pressure Clear');
  }

  function getSeasonalLine(ts) {
    const d = new Date(ts || Date.now());
    const md = Number(`${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);
    const table = [
      [106, '小寒'], [120, '大寒'], [204, '立春'], [219, '雨水'], [305, '惊蛰'], [320, '春分'],
      [404, '清明'], [420, '谷雨'], [506, '立夏'], [521, '小满'], [606, '芒种'], [621, '夏至'],
      [707, '小暑'], [723, '大暑'], [808, '立秋'], [823, '处暑'], [908, '白露'], [923, '秋分'],
      [1008, '寒露'], [1023, '霜降'], [1107, '立冬'], [1122, '小雪'], [1207, '大雪'], [1222, '冬至']
    ];
    let term = '冬至';
    for (const [edge, label] of table) {
      if (md >= edge) term = label;
    }
    if (!zh()) {
      const map = {
        小寒: 'Minor Cold', 大寒: 'Major Cold', 立春: 'Beginning of Spring', 雨水: 'Rain Water',
        惊蛰: 'Awakening', 春分: 'Spring Equinox', 清明: 'Pure Brightness', 谷雨: 'Grain Rain',
        立夏: 'Beginning of Summer', 小满: 'Grain Full', 芒种: 'Grain in Ear', 夏至: 'Summer Solstice',
        小暑: 'Minor Heat', 大暑: 'Major Heat', 立秋: 'Beginning of Autumn', 处暑: 'Limit of Heat',
        白露: 'White Dew', 秋分: 'Autumn Equinox', 寒露: 'Cold Dew', 霜降: 'Frost Descent',
        立冬: 'Beginning of Winter', 小雪: 'Minor Snow', 大雪: 'Major Snow', 冬至: 'Winter Solstice'
      };
      return map[term] || term;
    }
    return term;
  }

  function getSignature() {
    const raw = String(profile.identity || profile.name || (zh() ? '渔者' : 'Angler')).trim();
    return raw ? raw.slice(0, 4) : (zh() ? '渔者' : 'A');
  }

  function getMetaLine(catchItem) {
    const jin = round(catchItem.weightKg * 2, 1);
    const date = formatDate(catchItem.at);
    if (zh()) {
      return `${getSpeciesLabel(catchItem)} · ${jin} 斤 · ${catchItem.lengthCm} cm · ${getSpotLabel()} · ${getSeasonalLine(catchItem.at)} · ${getPressureLabel()} · ${date}`;
    }
    return `${getSpeciesLabel(catchItem)} · ${catchItem.weightKg} kg · ${catchItem.lengthCm} cm · ${getSpotLabel()} · ${getSeasonalLine(catchItem.at)} · ${getPressureLabel()} · ${date}`;
  }

  function open(catchItem) {
    const uiRef = ctxRef.ui;
    if (!uiRef || typeof uiRef.modal !== 'function') return null;
    const initialCatch = normalizeCatch(catchItem);
    const modalState = {
      catchItem: initialCatch,
      styleId: currentStyleId(initialCatch),
      sealVariant: 0,
      renderSeq: 0
    };

    uiRef.modal((panel) => {
      ensureStyleTag();

      const title = document.createElement('h2');
      title.className = 'brush';
      title.textContent = tr('📜 宣纸水墨鱼拓长卷工坊', '📜 Xuan-Paper Gyotaku Studio');

      const note = document.createElement('p');
      note.className = 'note';
      note.textContent = tr(
        '手工宣纸纤维底纹 × 水墨晕染边栏 × 朱砂石刻闲章：秒成可收藏、可导出的馆藏级宣纸鱼拓。',
        'Handmade Xuan-paper fibers, sumi-e ink wash border & carved cinnabar seals, ready to archive or export.'
      );

      const wrap = document.createElement('div');
      wrap.className = 'gyo-wrap';

      const controls = document.createElement('div');
      controls.className = 'gyo-controls';

      const styleWrap = document.createElement('div');
      styleWrap.className = 'gyo-style-wrap';

      const kingPill = document.createElement('span');
      kingPill.className = 'gyo-king-pill';
      kingPill.hidden = true;
      const kingPillImg = document.createElement('img');
      kingPillImg.src = RARE_FISH_KING_CREST_URL;
      kingPillImg.alt = '';
      const kingPillTxt = document.createElement('span');
      kingPill.append(kingPillImg, kingPillTxt);

      const toolbar = document.createElement('div');
      toolbar.className = 'gyo-toolbar';

      const sheetFrame = document.createElement('div');
      sheetFrame.className = 'gyo-sheet-frame';

      const canvas = document.createElement('canvas');
      canvas.className = 'gyo-canvas';
      canvas.width = 2200;
      canvas.height = 1480;
      sheetFrame.append(canvas);

      const meta = document.createElement('div');
      meta.className = 'gyo-meta';

      const galleryWrap = document.createElement('div');
      galleryWrap.className = 'gyo-gallery-wrap';

      const galleryHead = document.createElement('div');
      galleryHead.className = 'gyo-gallery-head';
      const galleryTitle = document.createElement('b');
      galleryTitle.textContent = tr('书斋鱼拓集', 'Study Album');
      const galleryHint = document.createElement('span');
      galleryHint.textContent = tr('本地预览存档，可随时重开重绘。', 'Local previews, ready to reopen and redraw.');
      galleryHead.append(galleryTitle, galleryHint);

      const galleryGrid = document.createElement('div');
      galleryGrid.className = 'gyo-gallery';
      galleryWrap.append(galleryHead, galleryGrid);

      const saveBtn = actionButton(tr('📚 收入书斋鱼拓集', '📚 Save to Album'));
      const exportBtn = actionButton(tr('📥 导出高清 PNG', '📥 Export PNG'));
      const redrawBtn = actionButton(tr('↺ 重绘笔墨层次', '↺ Re-render Wash'));

      const renderNow = async () => {
        const seq = ++modalState.renderSeq;
        const result = await paintGyotaku(
          canvas,
          modalState.catchItem,
          STYLE_DEFS[modalState.styleId],
          ctxRef.game,
          zh,
          modalState.sealVariant
        );
        if (seq !== modalState.renderSeq) return;
        meta.textContent = getMetaLine(modalState.catchItem);
        if (result && result.textureUsed) {
          meta.textContent += tr(' · 已融入博物插画鳞理', ' · naturalist scale texture fused');
        }
        if (result && result.sealsStamped) {
          meta.textContent += tr(' · 已钤朱砂斋印', ' · cinnabar seals stamped');
        }
        const crowned = Boolean(result && result.kingCrested);
        kingPill.hidden = !crowned;
        if (crowned) {
          kingPillTxt.textContent = tr('鱼王御印加冕', 'Fish King Crest');
          meta.textContent += tr(' · 已加盖极品鱼王徽记', ' · crowned with Fish King crest');
        }
      };

      const renderGallery = () => {
        const album = loadAlbum();
        galleryGrid.innerHTML = '';
        if (!album.length) {
          const empty = document.createElement('div');
          empty.className = 'gyo-empty';
          empty.textContent = tr('尚未收入鱼拓。先拓一尾得意之鱼吧。', 'No scrolls yet. Save your first fish rubbing.');
          galleryGrid.append(empty);
          return;
        }
        album.forEach((entry) => {
          const card = document.createElement('div');
          card.className = 'gyo-card';

          const img = document.createElement('img');
          img.className = 'gyo-thumb';
          img.alt = '';
          img.src = entry.preview;

          const ttl = document.createElement('b');
          ttl.textContent = entry.title;

          const sub = document.createElement('span');
          sub.textContent = entry.subtitle;

          const miniBar = document.createElement('div');
          miniBar.className = 'gyo-mini-bar';
          const openBtn = actionButton(tr('重开', 'Load'), 'mini');
          const removeBtn = actionButton(tr('移除', 'Delete'), 'mini soft');
          openBtn.onclick = () => {
            tap();
            modalState.catchItem = normalizeCatch(entry.catchItem);
            modalState.styleId = STYLE_DEFS[entry.styleId] ? entry.styleId : currentStyleId(modalState.catchItem);
            safeStorageSet(STYLE_KEY, modalState.styleId);
            refreshStyleButtons();
            renderNow();
          };
          removeBtn.onclick = () => {
            tap();
            saveAlbum(loadAlbum().filter((x) => x.id !== entry.id));
            renderGallery();
          };
          miniBar.append(openBtn, removeBtn);

          card.append(img, ttl, sub, miniBar);
          galleryGrid.append(card);
        });
      };

      const styleButtons = {};
      function refreshStyleButtons() {
        Object.values(styleButtons).forEach((btn) => {
          btn.classList.toggle('on', btn.dataset.styleId === modalState.styleId);
        });
      }

      Object.values(STYLE_DEFS).forEach((style) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gyo-style-btn';
        btn.dataset.styleId = style.id;
        btn.textContent = zh() ? style.zh : style.en;
        btn.onclick = () => {
          tap();
          modalState.styleId = style.id;
          safeStorageSet(STYLE_KEY, style.id);
          refreshStyleButtons();
          renderNow();
        };
        styleButtons[style.id] = btn;
        styleWrap.append(btn);
      });

      saveBtn.onclick = () => {
        tap();
        const entry = buildAlbumEntry(canvas, modalState.catchItem, modalState.styleId, getMetaLine(modalState.catchItem), getSpeciesLabel(modalState.catchItem));
        const next = [entry, ...loadAlbum().filter((x) => x.id !== entry.id)].slice(0, 12);
        saveAlbum(next);
        renderGallery();
        bus.emit('toast', tr('📚 已收入书斋鱼拓集。', '📚 Saved to album.'));
      };

      exportBtn.onclick = () => {
        tap();
        exportCanvas(canvas, modalState.catchItem, modalState.styleId);
      };

      redrawBtn.onclick = () => {
        tap();
        modalState.sealVariant = (modalState.sealVariant + 1) % 8;
        renderNow();
      };

      controls.append(styleWrap, kingPill);
      toolbar.append(saveBtn, exportBtn, redrawBtn);
      wrap.append(controls, toolbar, sheetFrame, meta, galleryWrap);
      panel.append(title, note, wrap);

      renderGallery();
      refreshStyleButtons();
      renderNow();
    }, { wide: true });

    return true;
  }

  function queueInject() {
    if (typeof document === 'undefined') return;
    const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : setTimeout;
    schedule(() => {
      document.querySelectorAll('#card, #catch').forEach((host) => {
        if (!host || host.querySelector('.fida-gyotaku-entry, .fida-gyotaku-btn, .card-gyotaku, [data-gyotaku-entry]')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn seal fida-gyotaku-btn';
        btn.setAttribute('data-gyotaku-entry', 'auto');
        btn.textContent = tr('📜 拓印水墨鱼拓', '📜 Gyotaku Scroll');
        btn.onclick = () => {
          tap();
          open(lastFish || fallbackCatch());
        };

        const holder = document.createElement('div');
        holder.className = 'fida-gyotaku-entry';
        holder.setAttribute('data-gyotaku-entry', 'auto');
        holder.append(btn);
        const actions = host.querySelector('.actions, .card-actions, .reveal-actions, .btns, .ops, footer') || host;
        actions.append(holder);
      });
    });
  }

  const offLanded = bus.on('landed', (c) => {
    if (!c || c.kind !== 'fish') return;
    lastFish = normalizeCatch(c);
    queueInject();
  });
  const offReveal = bus.on('reveal-ready', () => queueInject());
  const offOpen = bus.on('open-gyotaku', (c) => open(c || lastFish || fallbackCatch()));

  if (typeof window !== 'undefined') {
    window.__fidaOpenGyotaku = (catchItem) => open(catchItem || lastFish || fallbackCatch());
  }

  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.body) {
    new MutationObserver(() => queueInject()).observe(document.body, {
      childList: true,
      subtree: true
    });
  }
  queueInject();

  return {
    setContext,
    open,
    publicApi: {
      openGyotakuModal: open
    },
    destroy() {
      try { offLanded && offLanded(); } catch (_) {}
      try { offReveal && offReveal(); } catch (_) {}
      try { offOpen && offOpen(); } catch (_) {}
    }
  };
}

function paintGyotaku(canvas, catchItem, style, game, zhFn, sealVariant = 0) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const width = canvas.width;
  const height = canvas.height;
  const species = SPECIES[catchItem.id] || {};
  const morph = buildMorphology(catchItem, species, width, height);
  const king = isKingTrophyCatch(catchItem, species);

  const seed = hashSeed(`${catchItem.id}|${catchItem.lengthCm}|${catchItem.q}|${sealVariant}`);
  const roundKeys = ['meixiang', 'qingfeng', 'yixing', 'songfeng'];
  const squareKeys = ['chenghuai', 'hanmo', 'shijiu', 'shanshui'];
  const leadKey = roundKeys[seed % roundKeys.length];
  const mainKey = squareKeys[(seed >>> 3) % squareKeys.length];
  const subKey = roundKeys[(seed + 1 + ((seed >>> 5) % 3)) % roundKeys.length];
  const cornerKey = 'shanshui';

  return Promise.all([
    loadTextureImage(catchItem.id),
    loadStudioAsset(GYOTAKU_PAPER_URL),
    loadStudioAsset(GYOTAKU_INK_EDGE_URL),
    loadStudioAsset(GYOTAKU_SEAL_MAP[leadKey]),
    loadStudioAsset(GYOTAKU_SEAL_MAP[mainKey]),
    loadStudioAsset(GYOTAKU_SEAL_MAP[subKey]),
    loadStudioAsset(GYOTAKU_SEAL_MAP[cornerKey]),
    loadStudioAsset(GYOTAKU_SEAL_PACK_URL),
    king ? loadStudioAsset(RARE_FISH_KING_CREST_URL) : Promise.resolve(null)
  ]).then(([texture, paperImg, inkEdgeImg, leadSeal, mainSeal, subSeal, cornerSeal, sealSheetImg, kingCrestImg]) => {
    drawPaper(ctx, width, height, style, paperImg);
    drawMounting(ctx, width, height, inkEdgeImg, style);
    drawMistWash(ctx, width, height, style);
    drawFishShadow(ctx, morph, style);
    drawFishBody(ctx, morph, style, texture);
    drawFishDetails(ctx, morph, style);
    drawCalligraphy(ctx, catchItem, style, game, zhFn);
    const sealsStamped = drawSeals(ctx, style, catchItem, zhFn, {
      leadSeal,
      mainSeal,
      subSeal,
      cornerSeal,
      sealSheetImg,
      seed,
      kingCrestImg: king ? kingCrestImg : null
    });
    return {
      textureUsed: !!texture,
      sealsStamped,
      kingCrested: Boolean(king && kingCrestImg)
    };
  });
}

function buildMorphology(catchItem, species, width, height) {
  const id = String(catchItem.id || '');
  const avgLen = species && Array.isArray(species.len) ? (species.len[0] + species.len[1]) / 2 : catchItem.lengthCm || 60;
  let bodyDepth = 0.31;
  let tail = 'fork';
  let scales = 0.8;
  let dorsal = 'spiny';
  let lateralCurve = 0.08;

  if (/koi|carp|crucian|blackcarp|grasscarp/.test(id)) {
    bodyDepth = 0.4; tail = 'fork'; scales = 1.15; dorsal = 'carp'; lateralCurve = 0.1;
  } else if (/bluefin|tuna|mackerel|bonito/.test(id)) {
    bodyDepth = 0.22; tail = 'crescent'; scales = 0.18; dorsal = 'pelagic'; lateralCurve = 0.03;
  } else if (/grouper|perch|mandarin/.test(id)) {
    bodyDepth = 0.36; tail = 'round'; scales = 0.55; dorsal = 'spiny'; lateralCurve = 0.05;
  } else if (/bass|seabass|seabream|bream|trout|rainbow|salmon/.test(id)) {
    bodyDepth = 0.29; tail = 'fork'; scales = 0.62; dorsal = 'spiny'; lateralCurve = 0.06;
  } else if (/eel/.test(id)) {
    bodyDepth = 0.15; tail = 'round'; scales = 0.06; dorsal = 'eel'; lateralCurve = 0.02;
  }

  const sizeScale = clamp((catchItem.lengthCm || avgLen) / Math.max(1, avgLen), 0.78, 1.24);
  const fishW = width * 0.62 * sizeScale;
  const fishH = height * (0.28 + bodyDepth * 0.22);
  const x0 = width * 0.12;
  const cy = height * 0.58;
  const samples = 72;
  const top = [];
  const bottom = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = x0 + fishW * t;
    const body = Math.sin(Math.PI * Math.pow(clamp((t - 0.04) / 0.88, 0, 1), 0.95));
    const noseTaper = t < 0.08 ? 0.42 + t * 7 : 1;
    const tailTaper = t > 0.82 ? 1 - ((t - 0.82) / 0.18) * 0.82 : 1;
    let half = fishH * (0.08 + body * bodyDepth) * noseTaper * tailTaper;
    if (t < 0.015) half *= 0.45;
    const backArch = -fishH * (0.035 + 0.03 * Math.sin((t + 0.12) * Math.PI));
    const bellySag = fishH * (0.012 + 0.018 * Math.sin((t + 0.18) * Math.PI));
    top.push({ x, y: cy - half + backArch });
    bottom.push({ x, y: cy + half + bellySag });
  }

  const tailTop = top[top.length - 1];
  const tailBottom = bottom[bottom.length - 1];
  const tailMidY = (tailTop.y + tailBottom.y) / 2;
  const tailLen = fishW * (tail === 'crescent' ? 0.14 : tail === 'round' ? 0.09 : 0.11);
  const tailLift = fishH * (tail === 'crescent' ? 0.22 : tail === 'round' ? 0.12 : 0.17);

  const tailPoints = tail === 'crescent'
    ? [
      { x: tailTop.x + tailLen * 0.22, y: tailMidY - fishH * 0.06 },
      { x: tailTop.x + tailLen, y: tailMidY - tailLift },
      { x: tailTop.x + tailLen * 0.36, y: tailMidY },
      { x: tailTop.x + tailLen, y: tailMidY + tailLift },
      { x: tailTop.x + tailLen * 0.22, y: tailMidY + fishH * 0.06 }
    ]
    : tail === 'round'
      ? [
        { x: tailTop.x + tailLen * 0.48, y: tailMidY - tailLift * 0.78 },
        { x: tailTop.x + tailLen, y: tailMidY },
        { x: tailTop.x + tailLen * 0.48, y: tailMidY + tailLift * 0.78 }
      ]
      : [
        { x: tailTop.x + tailLen * 0.36, y: tailMidY - fishH * 0.04 },
        { x: tailTop.x + tailLen, y: tailMidY - tailLift },
        { x: tailTop.x + tailLen * 0.42, y: tailMidY },
        { x: tailTop.x + tailLen, y: tailMidY + tailLift },
        { x: tailTop.x + tailLen * 0.36, y: tailMidY + fishH * 0.04 }
      ];

  return {
    id,
    top,
    bottom,
    tailPoints,
    x0,
    fishW,
    fishH,
    cy,
    headX: x0,
    headY: cy,
    scales,
    dorsal,
    lateralCurve
  };
}

function drawPaper(ctx, width, height, style, paperImg = null) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#f7f0e2');
  bg.addColorStop(0.48, '#fbf6eb');
  bg.addColorStop(1, '#f0e5d2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  if (paperImg && (paperImg.naturalWidth || paperImg.width)) {
    const srcW = paperImg.naturalWidth || paperImg.width;
    const srcH = paperImg.naturalHeight || paperImg.height;
    const cover = fitCover(srcW, srcH, width, height);
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(paperImg, (width - cover.w) * 0.5, (height - cover.h) * 0.5, cover.w, cover.h);
    // Soft ivory sizing glaze so ink contrast stays crisp across natural mulberry fibers
    ctx.globalAlpha = 1;
    const glaze = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.08, width * 0.5, height * 0.5, width * 0.68);
    glaze.addColorStop(0, 'rgba(253, 249, 240, 0.30)');
    glaze.addColorStop(1, 'rgba(244, 233, 212, 0.14)');
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else {
    for (let i = 0; i < 1450; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const len = 6 + Math.random() * 18;
      ctx.strokeStyle = `rgba(124, 101, 75, ${0.015 + Math.random() * 0.03})`;
      ctx.lineWidth = 0.4 + Math.random() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (-2 + Math.random() * 4));
      ctx.stroke();
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = `rgba(88, 74, 56, ${0.01 + Math.random() * 0.018})`;
      ctx.fillRect(Math.random() * width, Math.random() * height, 1, 1);
    }
  }

  ctx.save();
  ctx.globalAlpha = paperImg ? 0.58 : 1;
  ctx.fillStyle = style.wash;
  ctx.fillRect(42, 42, width - 84, height - 84);
  ctx.restore();
}

function drawMounting(ctx, width, height, inkEdgeImg = null, style = null) {
  if (inkEdgeImg && (inkEdgeImg.naturalWidth || inkEdgeImg.width)) {
    ctx.save();
    ctx.globalAlpha = style && style.id === 'vermilion' ? 0.52 : style && style.id === 'celadon' ? 0.62 : 0.70;
    ctx.drawImage(inkEdgeImg, 24, 24, width - 48, height - 48);
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 63, 31, 0.20)';
  ctx.lineWidth = 24;
  ctx.strokeRect(26, 26, width - 52, height - 52);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(133, 97, 63, 0.26)';
  ctx.strokeRect(54, 54, width - 108, height - 108);
  ctx.restore();
}

function drawMistWash(ctx, width, height, style) {
  for (let i = 0; i < 8; i++) {
    const x = width * (0.16 + Math.random() * 0.72);
    const y = height * (0.18 + Math.random() * 0.68);
    const r = 120 + Math.random() * 210;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, style.wash);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFishShadow(ctx, morph, style) {
  ctx.save();
  ctx.translate(24, 28);
  traceFish(ctx, morph);
  ctx.fillStyle = style.accent;
  ctx.filter = 'blur(18px)';
  ctx.fill();
  ctx.restore();
}

function drawFishBody(ctx, morph, style, texture) {
  ctx.save();
  traceFish(ctx, morph);
  ctx.clip();

  const bodyFill = ctx.createLinearGradient(morph.x0, morph.cy - morph.fishH * 0.6, morph.x0 + morph.fishW, morph.cy + morph.fishH * 0.4);
  bodyFill.addColorStop(0, 'rgba(255,255,255,0.12)');
  bodyFill.addColorStop(0.12, style.ink);
  bodyFill.addColorStop(0.56, style.line);
  bodyFill.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = bodyFill;
  ctx.fillRect(morph.x0 - 20, morph.cy - morph.fishH, morph.fishW + 220, morph.fishH * 2);

  if (texture) {
    const cover = fitCover(texture.width, texture.height, morph.fishW * 0.88, morph.fishH * 1.12);
    ctx.save();
    ctx.globalAlpha = style.textureAlpha;
    ctx.filter = 'grayscale(1) contrast(1.18) brightness(0.78)';
    ctx.drawImage(
      texture,
      morph.x0 + morph.fishW * 0.08,
      morph.cy - cover.h * 0.48,
      cover.w,
      cover.h
    );
    ctx.restore();
  }

  for (let i = 0; i < 54; i++) {
    const t = Math.random();
    const x = morph.x0 + morph.fishW * (0.12 + t * 0.76);
    const y = morph.cy + (-0.12 + Math.random() * 0.24) * morph.fishH;
    ctx.strokeStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.05})`;
    ctx.lineWidth = 1 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x - morph.fishW * 0.04, y - morph.fishH * 0.02);
    ctx.bezierCurveTo(
      x,
      y - morph.fishH * 0.05,
      x + morph.fishW * 0.05,
      y + morph.fishH * 0.05,
      x + morph.fishW * 0.1,
      y + morph.fishH * 0.01
    );
    ctx.stroke();
  }

  ctx.restore();

  ctx.save();
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = style.line;
  traceFish(ctx, morph);
  ctx.stroke();
  ctx.restore();
}

function drawFishDetails(ctx, morph, style) {
  ctx.save();
  traceFish(ctx, morph);
  ctx.clip();

  const rows = Math.round(8 + morph.scales * 9);
  const cols = Math.round(20 + morph.scales * 18);
  ctx.strokeStyle = `rgba(255,255,255,${0.08 + morph.scales * 0.06})`;
  ctx.lineWidth = 1.2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = morph.x0 + morph.fishW * (0.16 + c / (cols + 4) * 0.62) + (r % 2) * 5;
      const y = morph.cy - morph.fishH * 0.22 + r * (morph.fishH * 0.44 / rows);
      const rr = morph.fishH * (0.025 + morph.scales * 0.008);
      ctx.beginPath();
      ctx.arc(x, y, rr, Math.PI * 0.12, Math.PI * 0.9);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = `rgba(0,0,0,${0.14 + morph.scales * 0.08})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(morph.x0 + morph.fishW * 0.18, morph.cy + morph.fishH * 0.02);
  ctx.bezierCurveTo(
    morph.x0 + morph.fishW * 0.38, morph.cy + morph.fishH * morph.lateralCurve,
    morph.x0 + morph.fishW * 0.62, morph.cy + morph.fishH * (morph.lateralCurve * 0.25),
    morph.x0 + morph.fishW * 0.86, morph.cy + morph.fishH * 0.03
  );
  ctx.stroke();

  ctx.restore();

  drawFin(ctx, morph, style);
  drawHeadDetail(ctx, morph, style);
}

function drawFin(ctx, morph, style) {
  const top = morph.top;
  const bottom = morph.bottom;
  const dorsalA = top[Math.round(top.length * 0.28)];
  const dorsalB = top[Math.round(top.length * 0.52)];
  const analA = bottom[Math.round(bottom.length * 0.46)];
  const analB = bottom[Math.round(bottom.length * 0.66)];
  const pectoral = bottom[Math.round(bottom.length * 0.28)];
  const pelvic = bottom[Math.round(bottom.length * 0.39)];

  ctx.save();
  ctx.fillStyle = `${style.line}cc`;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.2;

  ctx.beginPath();
  ctx.moveTo(dorsalA.x, dorsalA.y + 2);
  if (morph.dorsal === 'pelagic') {
    ctx.quadraticCurveTo(dorsalA.x + morph.fishW * 0.06, dorsalA.y - morph.fishH * 0.12, dorsalB.x - morph.fishW * 0.04, dorsalB.y - morph.fishH * 0.07);
  } else if (morph.dorsal === 'eel') {
    ctx.quadraticCurveTo(dorsalA.x + morph.fishW * 0.08, dorsalA.y - morph.fishH * 0.08, dorsalB.x, dorsalB.y - morph.fishH * 0.03);
  } else {
    ctx.quadraticCurveTo(dorsalA.x + morph.fishW * 0.08, dorsalA.y - morph.fishH * 0.32, dorsalB.x, dorsalB.y - morph.fishH * 0.1);
  }
  ctx.lineTo(dorsalB.x, dorsalB.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(analA.x, analA.y - 2);
  ctx.quadraticCurveTo(analA.x + morph.fishW * 0.06, analA.y + morph.fishH * 0.18, analB.x, analB.y + morph.fishH * 0.06);
  ctx.lineTo(analB.x, analB.y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(pectoral.x - morph.fishW * 0.04, pectoral.y - morph.fishH * 0.1);
  ctx.quadraticCurveTo(pectoral.x - morph.fishW * 0.01, pectoral.y + morph.fishH * 0.15, pectoral.x + morph.fishW * 0.08, pectoral.y + morph.fishH * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(pelvic.x - morph.fishW * 0.015, pelvic.y - morph.fishH * 0.02);
  ctx.quadraticCurveTo(pelvic.x + morph.fishW * 0.02, pelvic.y + morph.fishH * 0.16, pelvic.x + morph.fishW * 0.07, pelvic.y + morph.fishH * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawHeadDetail(ctx, morph, style) {
  ctx.save();
  const eyeX = morph.x0 + morph.fishW * 0.1;
  const eyeY = morph.cy - morph.fishH * 0.08;
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(eyeX, eyeY, morph.fishH * 0.03, morph.fishH * 0.02, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.line;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, morph.fishH * 0.013, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(morph.x0 + morph.fishW * 0.16, morph.cy - morph.fishH * 0.22);
  ctx.quadraticCurveTo(morph.x0 + morph.fishW * 0.08, morph.cy - morph.fishH * 0.02, morph.x0 + morph.fishW * 0.15, morph.cy + morph.fishH * 0.16);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(morph.x0 + 8, morph.cy + morph.fishH * 0.04);
  ctx.quadraticCurveTo(morph.x0 + morph.fishW * 0.04, morph.cy + morph.fishH * 0.08, morph.x0 + morph.fishW * 0.07, morph.cy + morph.fishH * 0.02);
  ctx.stroke();
  ctx.restore();
}

function drawCalligraphy(ctx, catchItem, style, game, zhFn) {
  const zh = typeof zhFn === 'function' ? zhFn() : true;
  const species = SPECIES[catchItem.id] || {};
  const name = zh ? (species.zh || catchItem.id) : (species.en || catchItem.id);
  const jin = round(catchItem.weightKg * 2, 1);
  const columns = zh
    ? [
      name,
      `${jin}斤`,
      `${catchItem.lengthCm}公分`,
      getSpotNameForCanvas(game, true),
      `${getSeasonForCanvas(catchItem.at, true)} ${getPressureForCanvas(game, true)}`,
      formatDate(catchItem.at)
    ]
    : [
      name,
      `${catchItem.weightKg}kg`,
      `${catchItem.lengthCm}cm`,
      getSpotNameForCanvas(game, false),
      `${getSeasonForCanvas(catchItem.at, false)} ${getPressureForCanvas(game, false)}`,
      formatDate(catchItem.at)
    ];

  ctx.save();
  ctx.fillStyle = style.line;
  ctx.font = zh ? '600 52px serif' : '600 42px serif';
  let x = ctx.canvas.width * 0.9;
  columns.forEach((line, idx) => {
    drawVerticalText(ctx, line, x - idx * 62, ctx.canvas.height * 0.18, zh ? 56 : 48);
  });
  ctx.restore();
}

function stampCinnabarImage(ctx, img, sheetImg, sheetIdx, x, y, size, angleDeg = 0, alpha = 0.90) {
  const hasSlice = img && (img.naturalWidth || img.width);
  const hasSheet = !hasSlice && sheetImg && (sheetImg.naturalWidth || sheetImg.width);
  if (!hasSlice && !hasSheet) return false;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = alpha;
  if (hasSlice) {
    ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
  } else {
    const sw = sheetImg.naturalWidth || sheetImg.width;
    const sh = sheetImg.naturalHeight || sheetImg.height;
    const box = SEAL_SHEET_BOXES[sheetIdx % SEAL_SHEET_BOXES.length];
    ctx.drawImage(
      sheetImg,
      box[0] * sw,
      box[1] * sh,
      box[2] * sw,
      box[3] * sh,
      -size * 0.5,
      -size * 0.5,
      size,
      size
    );
  }
  ctx.restore();
  return true;
}

function drawSeals(ctx, style, catchItem, zhFn, assets = {}) {
  const zh = typeof zhFn === 'function' ? zhFn() : true;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const { leadSeal, mainSeal, subSeal, cornerSeal, sealSheetImg, seed = 0, kingCrestImg } = assets;
  const jitter = (n) => (((((seed >>> n) & 15) / 15) - 0.5) * 7.5);

  let usedReal = false;
  // Upper-right lead seal (引首闲章)
  usedReal = stampCinnabarImage(ctx, leadSeal, sealSheetImg, 1, w * 0.945, h * 0.145, 96, jitter(1), 0.86) || usedReal;
  // Lower-right colophon pair (压角斋印 + 雅集圆印)
  const s1 = stampCinnabarImage(ctx, mainSeal, sealSheetImg, 4, w * 0.845, h * 0.815, 134, jitter(3), 0.92);
  const s2 = stampCinnabarImage(ctx, subSeal, sealSheetImg, 7, w * 0.742, h * 0.838, 122, jitter(6), 0.88);
  usedReal = s1 || s2 || usedReal;
  if (!s1) drawSeal(ctx, w * 0.84, h * 0.82, 88, zh ? '渔隐' : 'YU');
  if (!s2) drawSeal(ctx, w * 0.73, h * 0.84, 106, zh ? '得鱼忘筌' : 'CATCH');

  // Lower-left angler personal signature seal + landscape leisure chop
  stampCinnabarImage(ctx, cornerSeal, sealSheetImg, 6, w * 0.258, h * 0.835, 110, jitter(9), 0.86);
  drawSeal(ctx, w * 0.172, h * 0.825, 90, getSignatureText(zhFn, catchItem), style.stamp);

  // Crown trophy / king catches (q >= 88 or boss/rare species) with rare_fish_king_crest_slimshi.png
  if (kingCrestImg && (kingCrestImg.naturalWidth || kingCrestImg.width)) {
    const crestSize = 218;
    ctx.save();
    ctx.shadowColor = 'rgba(72, 34, 14, 0.24)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(kingCrestImg, w * 0.068, h * 0.072, crestSize, crestSize);
    ctx.restore();
  }

  return usedReal;
}

function drawSeal(ctx, x, y, size, text, color = '#b63a2b') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-8 + Math.random() * 16) * Math.PI / 180);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = `${color}22`;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = color;
  ctx.font = `${Math.max(20, size * 0.22)}px serif`;
  const chars = String(text).slice(0, 4).split('');
  chars.forEach((ch, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    ctx.fillText(ch, -size * 0.2 + col * size * 0.28, -size * 0.02 + row * size * 0.3);
  });
  ctx.restore();
}

function drawVerticalText(ctx, text, x, startY, step) {
  let y = startY;
  for (const ch of String(text)) {
    if (ch === '\n') {
      y += step;
      continue;
    }
    ctx.fillText(ch, x, y);
    y += step;
  }
}

function traceFish(ctx, morph) {
  ctx.beginPath();
  const top = morph.top;
  const bottom = morph.bottom;
  ctx.moveTo(top[0].x, top[0].y);
  for (let i = 1; i < top.length; i++) ctx.lineTo(top[i].x, top[i].y);
  morph.tailPoints.forEach((pt) => ctx.lineTo(pt.x, pt.y));
  for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i].x, bottom[i].y);
  ctx.closePath();
}

function actionButton(label, extraClass = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `gyo-action ${extraClass}`.trim();
  btn.textContent = label;
  return btn;
}

function tap() {
  try { sfx.click && sfx.click(); } catch (_) {}
}

function safeStorageGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {}
}

function loadAlbum() {
  const value = safeStorageGet(ALBUM_KEY, []);
  return Array.isArray(value) ? value : [];
}

function saveAlbum(value) {
  safeStorageSet(ALBUM_KEY, Array.isArray(value) ? value : []);
}

function buildAlbumEntry(canvas, catchItem, styleId, subtitle, title) {
  const preview = document.createElement('canvas');
  preview.width = 560;
  preview.height = Math.round(canvas.height * (560 / canvas.width));
  const pctx = preview.getContext('2d');
  pctx.drawImage(canvas, 0, 0, preview.width, preview.height);
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    subtitle,
    styleId,
    catchItem,
    preview: preview.toDataURL('image/png')
  };
}

function exportCanvas(canvas, catchItem, styleId) {
  const a = document.createElement('a');
  const slug = String(catchItem.id || 'fish').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'fish';
  a.href = canvas.toDataURL('image/png');
  a.download = `gyotaku_${slug}_${styleId}_${Date.now()}.png`;
  a.click();
  bus.emit('toast', profile.settings && profile.settings.lang === 'en' ? 'PNG exported.' : '已导出高清 PNG。');
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

function formatDate(ts) {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function fitCover(srcW, srcH, dstW, dstH) {
  const ratio = Math.max(dstW / Math.max(1, srcW), dstH / Math.max(1, srcH));
  return { w: srcW * ratio, h: srcH * ratio };
}

function ensureStyleTag() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_TAG_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_TAG_ID;
  style.textContent = `
.gyo-wrap { display: grid; gap: 12px; min-height: 0; }
.gyo-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.gyo-style-wrap { display: flex; flex-wrap: wrap; gap: 8px; }
.gyo-style-btn, .gyo-action {
  border: 0;
  border-radius: 999px;
  padding: 8px 14px;
  font: 600 12px/1.2 inherit;
  cursor: pointer;
  background: rgba(243, 232, 214, 0.95);
  color: #5b4530;
  box-shadow: 0 6px 18px -12px rgba(48, 34, 18, 0.35);
}
.gyo-style-btn.on {
  background: rgba(126, 87, 52, 0.96);
  color: #fff5ec;
}
.gyo-toolbar { display: flex; flex-wrap: wrap; gap: 8px; }
.gyo-action.soft { background: rgba(240, 240, 240, 0.96); color: #5a5a5a; }
.gyo-action.mini { padding: 6px 10px; font-size: 11px; }
.gyo-king-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px 5px 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(252, 241, 214, 0.96), rgba(246, 224, 178, 0.96));
  color: #6e3b12;
  font: 700 12px/1.2 inherit;
  box-shadow: 0 6px 18px -10px rgba(122, 62, 18, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.82);
}
.gyo-king-pill img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  display: block;
}
.gyo-sheet-frame {
  position: relative;
  border-radius: 20px;
  padding: 6px;
  background-color: #f3e8d4;
  background-image:
    linear-gradient(180deg, rgba(252, 247, 237, 0.36), rgba(238, 225, 201, 0.48)),
    url("${GYOTAKU_PAPER_URL}");
  background-size: cover;
  background-position: center;
  box-shadow: inset 0 0 0 1px rgba(121, 93, 60, 0.14), 0 22px 48px -26px rgba(61, 43, 26, 0.42);
}
.gyo-canvas {
  display: block;
  width: 100%;
  max-height: min(72dvh, 760px);
  object-fit: contain;
  border-radius: 15px;
  background-color: #f5ebd8;
  background-image: url("${GYOTAKU_PAPER_URL}");
  background-size: cover;
  background-position: center;
  box-shadow: inset 0 0 0 1px rgba(121, 93, 60, 0.10);
}
.gyo-meta { color: #5d4a36; font-size: 12px; line-height: 1.6; }
.gyo-gallery-wrap {
  display: grid;
  gap: 10px;
  max-height: min(28dvh, 280px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-top: 6px;
  border-top: 1px solid rgba(152, 126, 92, 0.18);
}
.gyo-gallery-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: baseline;
  color: #5d4a36;
  font-size: 12px;
}
.gyo-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px;
}
.gyo-card {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: 16px;
  background: rgba(250, 245, 236, 0.96);
  box-shadow: 0 10px 24px -16px rgba(61, 43, 26, 0.36);
}
.gyo-card b { color: #47321f; font-size: 12px; }
.gyo-card span { color: #78624c; font-size: 11px; line-height: 1.45; }
.gyo-thumb {
  width: 100%;
  aspect-ratio: 1.4 / 1;
  object-fit: cover;
  border-radius: 12px;
  background: #f1e7d6;
}
.gyo-mini-bar { display: flex; gap: 6px; flex-wrap: wrap; }
.gyo-empty {
  padding: 16px;
  border-radius: 14px;
  background: rgba(248, 242, 231, 0.92);
  color: #705842;
  font-size: 12px;
}
.fida-gyotaku-entry { margin-top: 10px; display: flex; justify-content: flex-end; }
@media (max-height: 620px) {
  .gyo-canvas { max-height: min(56dvh, 520px); }
  .gyo-gallery-wrap { max-height: min(24dvh, 220px); }
}
  `;
  document.head.append(style);
}

function textureCandidates(id) {
  const dexUrl = dexCardUrl(id);
  const file = `fish_card_${id}_slimshi.png`;
  const list = [
    new URL(`../art_slimshi/${file}`, import.meta.url).href,
    new URL(`../img_slimshi/${file}`, import.meta.url).href,
    new URL(`../tex_slimshi/${file}`, import.meta.url).href,
    new URL(`./${file}`, import.meta.url).href,
    file
  ];
  if (dexUrl) {
    try {
      list.unshift(new URL(`../${String(dexUrl).replace(/^\.\//, '')}`, import.meta.url).href);
    } catch (_) {}
    list.unshift(dexUrl);
  }
  return list;
}

function loadTextureImage(id) {
  if (!id) return Promise.resolve(null);
  if (textureCache.has(id)) return textureCache.get(id);
  const task = (async () => {
    for (const src of textureCandidates(id)) {
      const img = await tryLoad(src);
      if (img) return img;
    }
    return null;
  })();
  textureCache.set(id, task);
  return task;
}

function tryLoad(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getSpotNameForCanvas(game, zh) {
  const spotId = game && game.spotDef ? game.spotDef.id : '';
  const spot = SPOTS.find((x) => x.id === spotId);
  if (!spot) return zh ? '静夜水边' : 'Quiet Water';
  return zh ? spot.zh : spot.en;
}

function getSeasonForCanvas(ts, zh) {
  const d = new Date(ts || Date.now());
  const md = Number(`${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);
  const terms = [
    [106, ['小寒', 'Minor Cold']], [120, ['大寒', 'Major Cold']], [204, ['立春', 'Beginning Spring']],
    [219, ['雨水', 'Rain Water']], [305, ['惊蛰', 'Awakening']], [320, ['春分', 'Spring Equinox']],
    [404, ['清明', 'Pure Brightness']], [420, ['谷雨', 'Grain Rain']], [506, ['立夏', 'Beginning Summer']],
    [521, ['小满', 'Grain Full']], [606, ['芒种', 'Grain in Ear']], [621, ['夏至', 'Summer Solstice']],
    [707, ['小暑', 'Minor Heat']], [723, ['大暑', 'Major Heat']], [808, ['立秋', 'Beginning Autumn']],
    [823, ['处暑', 'Limit of Heat']], [908, ['白露', 'White Dew']], [923, ['秋分', 'Autumn Equinox']],
    [1008, ['寒露', 'Cold Dew']], [1023, ['霜降', 'Frost Descent']], [1107, ['立冬', 'Beginning Winter']],
    [1122, ['小雪', 'Minor Snow']], [1207, ['大雪', 'Major Snow']], [1222, ['冬至', 'Winter Solstice']]
  ];
  let out = terms[terms.length - 1][1];
  for (const [edge, label] of terms) if (md >= edge) out = label;
  return zh ? out[0] : out[1];
}

function getPressureForCanvas(game, zh) {
  const hpa = Number(game && game.pressureHpa);
  if (Number.isFinite(hpa)) return zh ? `${Math.round(hpa)}百帕` : `${Math.round(hpa)}hPa`;
  const weather = String(game && game.weatherName || '');
  if (weather === 'storm') return zh ? '低压' : 'Low Pressure';
  if (weather === 'overcast') return zh ? '平压' : 'Steady Pressure';
  return zh ? '高压' : 'High Pressure';
}

function getSignatureText(zhFn, catchItem) {
  const zh = typeof zhFn === 'function' ? zhFn() : true;
  const base = String(profile.identity || profile.name || (zh ? '渔者' : 'Angler')).trim().slice(0, 4);
  if (base) return base;
  return catchItem && catchItem.id ? String(catchItem.id).slice(0, 4) : (zh ? '渔者' : 'A');
}
