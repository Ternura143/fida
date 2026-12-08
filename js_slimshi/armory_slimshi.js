/* Unified Gear & Tackle Hub ("渔具中心": [🎒 我的装备箱 | 🏪 渔具小铺] × Visual Rig Flow Strip).
   Features:
   - Slim-UI light-pastel theme integration + 6 × 16px accent dots in header
   - Top Method Capsule Switcher (auto-synced to game.modeId) + [我的装备箱 | 渔具小铺] capsule
   - Interactive Visual Rig Flow Strip ("一线到底 · 可视化钓组装配链路条") with 5 pastel cards,
     plain-language summaries, Q-bounce spring micro-interactions, and Rod-Line Health Check pill
   - Crystal Sky-Blue Water Column Float Tuning Bench with 3 one-click presets & live underwater bait preview
   - 100% compatible data & equip/buy logic for rods, reels, lines, hooks, floats, lures, flies,
     live-bait bucket, seafood market, chum, top-ups, and big-game landing weapons. */

import {
  TEXT, MODES, SPECIES, LINES, BAITS, LURES, FLIES, REEL_KINDS,
  ROD_POWERS, rodPowerNear, BAITFISH, MARKET, TOPUPS, tackleFor
} from './content_slimshi.js';
import {
  GEAR, setGear, hookFor, lineDiameter, liftKgFor,
  ownsRod, buyRod, rodRatingFor
} from './gear_slimshi.js';
import { FLOAT_SKINS } from './tackle_slimshi.js';
import {
  profile, save, isDev, lineFor, recordMarket
} from './profile_slimshi.js';
import {
  baitBucket, hookLiveBait, designedEats, knownEats
} from './bait_slimshi.js';
import { sfx } from './audio_slimshi.js';
import {
  initSlimUI, renderSlimAccentPicker, springPop, syncRangeFill
} from './slimui_slimshi.js';
import {
  createGearPreviewStudio, descriptorBadges, buildCurveBadge, stillAssetForDescriptor
} from './gearpreview3d_slimshi.js';
import { gearCoutureCardUrl } from './customtex_slimshi.js';

initSlimUI();

const METHOD_KEYS = ['tai', 'lure', 'sea', 'fly', 'ice'];

const METHOD_ICONS = {
  tai: '🎐',
  lure: '🐟',
  sea: '🌊',
  fly: '🪶',
  ice: '❄️'
};

const CATEGORIES = [
  ['all', '✨ 全部总览', '✨ All Gear'],
  ['rods', '① 鱼竿', '① Rods'],
  ['lines', '② 渔轮与主线', '② Reels & Lines'],
  ['hooks', '③ 钩组与调漂', '③ Hooks & Float'],
  ['lures', '③ 拟饵与飞蝇', '③ Lures & Flies'],
  ['baits', '④ 饵料·活饵桶', '④ Baits & Bucket'],
  ['landing', '⑤ 起鱼利器', '⑤ Landing Gear']
];

function rigStepCategoryForMode(modeId) {
  return modeId === 'lure' || modeId === 'fly' ? 'lures' : 'hooks';
}

function normalizeWorkbenchCategory(modeId, rawCat) {
  const cat = rawCat || '';
  if (cat === 'hooks' || cat === 'lures') return rigStepCategoryForMode(modeId);
  const allowed = new Set(['rods', 'lines', rigStepCategoryForMode(modeId), 'baits', 'landing']);
  return allowed.has(cat) ? cat : 'rods';
}

const FLOAT_PRESETS = [
  {
    id: 'sensitive',
    tiao: 5,
    diao: 4,
    zh: '✨ 调灵·抓轻口',
    en: '✨ Sensitive · Light Bites',
    tipZh: '双饵轻触水底，鲫鱼/翘嘴轻吸一口立刻出干脆顿口',
    tipEn: 'Baits kiss bottom lightly — instant crisp drop on light bites'
  },
  {
    id: 'balanced',
    tiao: 4,
    diao: 2,
    zh: '⚖️ 万金油·通杀',
    en: '⚖️ All-Round · Classic 4-2',
    tipZh: '下饵躺底、上饵轻触，大小鱼通杀，新手老手最省心',
    tipEn: 'Classic 4-2 balance: one resting, one touching — catches everything'
  },
  {
    id: 'heavy',
    tiao: 6,
    diao: 2,
    zh: '⚓ 跑铅·防走水闹小鱼',
    en: '⚓ Heavy Bottom · Anti-Minnow',
    tipZh: '双饵稳稳躺底滤除小杂鱼碎口，专守鲤鱼/青鱼等谨慎大物',
    tipEn: 'Baits & lead anchored on bottom — filters minnows, targets big carp'
  }
];

const LANDING_MODES = [
  {
    id: 'auto',
    icon: '⚖️',
    shortZh: '智能分级起鱼',
    shortEn: 'Smart Auto-Select',
    subZh: '小鱼抄网 · 中鱼搭钩 · 巨物鱼叉',
    subEn: 'Net <5.5kg · Gaff 5.5–16kg · Harpoon ≥16kg',
    zh: '智能分级起鱼（推荐）',
    en: 'Smart Auto-Select (Recommended)',
    specZh: '<5.5kg 自适应抄网 · 5.5–16kg 316海钓搭钩 · ≥16kg 青铜脱镖重型鱼叉',
    specEn: '<5.5kg Landing Net · 5.5–16kg 316 Sea Gaff · ≥16kg Bronze-Dart Harpoon',
    descZh: '根据鱼体吨位自动派出最趁手的起鱼装备：中小鱼轻柔抄网入护，中大凶猛掠食鱼下 316 不锈钢搭钩，巨物翻白直接祭出青铜脱镖鱼叉锁鱼！',
    descEn: 'Automatically dispatches the ideal landing tool by catch weight: net for standard fish, 316 stainless gaff for mid-size predators, and bronze toggle-dart harpoon for ≥16kg giants.'
  },
  {
    id: 'harpoon',
    icon: '🔱',
    shortZh: '青铜重型鱼叉',
    shortEn: 'Bronze Harpoon',
    subZh: '≥5.0kg 大鱼翻白按空格投刺',
    subEn: 'Thrust bronze dart on ≥5.0kg trophies',
    zh: '青铜脱镖重型鱼叉优先',
    en: 'Bronze-Dart Harpoon Priority',
    specZh: '梣木碳纤复合长柄 · 四棱磷青铜倒刺脱镖 · 凯夫拉主绳 + 麻编尾绳（≥5.0kg 即可投刺！）',
    specEn: 'Ash/Carbon Shaft · Phosphor-Bronze Toggle Dart · Kevlar Line & Tail Noose (≥5.0kg)',
    descZh: '开启后，无论远海船钓还是水库/礁石岸钓，凡单尾 ≥5.0 kg 的大鱼翻白时，按【空格】即可亲手刺出青铜脱镖鱼叉，体验破水嵌背与绷绳锁鱼的震撼手感！',
    descEn: 'Unlocks the heavy bronze toggle-dart harpoon on any ≥5.0 kg trophy catch across boat and shore swims—thrust, detach shaft, and haul in on Kevlar rope!'
  },
  {
    id: 'gaff',
    icon: '🪝',
    shortZh: '316海钓搭钩',
    shortEn: '316 Sea Gaff',
    subZh: '4.5–25kg 鹰嘴钩利落提鱼',
    subEn: 'Crisp hoist for 4.5–25kg fish',
    zh: '316 不锈钢海钓搭钩优先',
    en: '316 Forged Sea Gaff Priority',
    specZh: '阳极氧化复合长柄 · 防滑 EVA 双握把 · 316 冷锻鹰嘴倒刺钩（4.5–25kg 利落提鱼）',
    specEn: 'Anodized Composite Shaft · Dual X-Flock Grips · Cold-Forged 316 Hook (4.5–25kg)',
    descZh: '4.5–25 kg 中大型鱼统一采用 316 不锈钢海钓搭钩精准挂腮利落提上甲板/岸台；超过 25 kg 超巨物自动升级为青铜脱镖鱼叉。',
    descEn: 'Uses the forged 316 stainless offshore gaff on 4.5–25 kg catches for crisp boatside/shore hoists, escalating to the harpoon above 25 kg.'
  },
  {
    id: 'net',
    icon: '🕸️',
    shortZh: '深兜护鱼抄网',
    shortEn: 'Safe Deep Net',
    subZh: '<40kg 全程无伤护鳞入塘',
    subEn: 'Gentle scale-safe net up to 40kg',
    zh: '特大号护鱼深兜抄网优先',
    en: 'Safe Deep-Cradle Net Priority',
    specZh: '铝合金水滴大网圈 · 5站点防穿模软胶深网兜（<40kg 全程无伤抄鱼）',
    specEn: 'Teardrop Alloy Hoop · Deep Fish-Safe Mesh Cradle (<40kg Non-Lethal)',
    descZh: '40 kg 以下大鱼全程使用自适应放大深兜软网起鱼，温和不伤鱼鳞，最适合准备放进自家庭院鱼塘长期观赏留养的名贵锦鲤与大鱼。',
    descEn: 'Uses the dynamically scaled deep-cradle landing net up to 40 kg—ideal when keeping prized koi and trophies unharmed for your courtyard pond.'
  }
];

function ensureArmoryStyles() {
  if (typeof document === 'undefined' || document.getElementById('fida-armory-styles')) return;
  const st = document.createElement('style');
  st.id = 'fida-armory-styles';
  st.textContent = `
    .arm-root {
      font-family: var(--sl-ui-font, system-ui, sans-serif);
      color: var(--sl-ink, #1d3a50);
    }
    .arm-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding-right: 36px;
      margin-bottom: 12px;
    }
    .arm-title-wrap h2 {
      margin: 0;
      font-size: var(--sl-fs-section, 17px);
      font-weight: var(--sl-fw-section, 650);
      line-height: 1.4;
      letter-spacing: -0.01em;
      color: var(--sl-ink, #1d3a50);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .arm-sub {
      font-size: var(--sl-fs-body, 13px);
      font-weight: var(--sl-fw-body, 500);
      line-height: 1.5;
      color: var(--sl-ink-2, #3d6487);
      margin-top: 3px;
    }
    .arm-head-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .arm-head-right .sl-accent-dot {
      width: 16px;
      height: 16px;
    }
    .arm-wallet {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 5px 12px;
      border-radius: var(--r-pill, 999px);
      background: var(--apricot-soft, #fdf0e2);
      border: 1px solid color-mix(in srgb, var(--apricot, #f6cfa8) 65%, #ffffff);
      color: var(--apricot-deep, #9a5718);
      font-weight: 700;
      font-size: 13.5px;
      box-shadow: 0 2px 8px -4px rgba(154, 87, 24, .18);
    }
    .arm-wallet b {
      font-variant-numeric: tabular-nums;
      font-size: 14.5px;
      color: var(--apricot-deep, #9a5718);
    }

    /* Top Dual Bar: Method Capsules + [My Tackle Box | Tackle Shop] Capsule */
    .arm-top-capsules {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 12px;
      padding: 8px 10px;
      border-radius: var(--r-l, 18px);
      background: var(--sl-paper-2, #f6f9fd);
      border: 1px solid var(--sl-line, #d4e2ef);
    }
    .arm-methods-group {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .arm-methods-lbl {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      color: var(--sl-ink-3, #6b92b8);
      padding: 0 4px;
    }
    .arm-method-pills {
      display: grid;
      grid-template-columns: repeat(var(--caps-count, 5), minmax(0, 1fr));
      gap: 4px;
      padding: 3px;
      border-radius: var(--r-pill, 999px);
      background: var(--sl-wash, #e6f0fa);
      border: 1px solid var(--sl-line, #d4e2ef);
      position: relative;
      isolation: isolate;
      overflow: hidden;
    }
    .arm-method-slider,
    .arm-mode-slider {
      position: absolute;
      top: 3px;
      bottom: 3px;
      left: 3px;
      width: calc((100% - 6px - (var(--caps-count, 2) - 1) * 4px) / var(--caps-count, 2));
      border-radius: var(--r-pill, 999px);
      background: var(--sl-paper, #ffffff);
      box-shadow: 0 3px 12px -4px rgba(29, 58, 80, .16), 0 0 0 1px rgba(183, 217, 244, .72);
      transform: translateX(calc(var(--caps-index, 0) * (100% + 4px)));
      transition: transform .26s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), opacity .18s ease;
      pointer-events: none;
      z-index: 0;
    }
    .arm-mpill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 5px 12px;
      border: 0;
      border-radius: var(--r-pill, 999px);
      background: transparent;
      color: var(--sl-ink-2, #3d6487);
      font-size: var(--sl-fs-meta, 12px);
      font-weight: var(--sl-fw-meta, 550);
      cursor: pointer;
      transition: background-color .18s ease, color .18s ease, transform .24s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), box-shadow .18s ease;
      position: relative;
      z-index: 1;
    }
    .arm-mpill:hover {
      background: rgba(255, 255, 255, .65);
      color: var(--sl-ink, #1d3a50);
    }
    .arm-mpill.on {
      background: transparent;
      color: var(--sl-accent, #2f6fae);
      font-weight: 700;
      box-shadow: none;
    }
    .arm-mpill-live {
      font-size: 10.5px;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--mint-soft, #e2f4ed);
      color: var(--mint-deep, #24806a);
      font-weight: 700;
    }

    .arm-mode-capsule {
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      border-radius: var(--r-pill, 999px);
      background: var(--sl-wash, #e6f0fa);
      border: 1px solid var(--sl-line, #d4e2ef);
      position: relative;
      isolation: isolate;
      overflow: hidden;
    }
    .arm-maintab {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 6px 15px;
      border: 0;
      border-radius: var(--r-pill, 999px);
      background: transparent;
      color: var(--sl-ink-2, #3d6487);
      font-size: var(--sl-fs-body, 13px);
      font-weight: 650;
      cursor: pointer;
      transition: all .22s var(--sl-spring, cubic-bezier(.34,1.56,.64,1));
      position: relative;
      z-index: 1;
    }
    .arm-maintab:hover {
      background: rgba(255, 255, 255, .65);
    }
    .arm-maintab.on {
      background: transparent;
      color: var(--sl-accent, #2f6fae);
      box-shadow: none;
    }
    .arm-maintab.on.shop-on {
      color: var(--mint-deep, #24806a);
      box-shadow: none;
    }

    /* Interactive Visual Rig Flow Strip ("一线到底 · 可视化钓组装配链路条") */
    .arm-rig-panel {
      padding: 11px 13px 12px;
      margin-bottom: 12px;
      border-radius: var(--r-l, 18px);
      background: linear-gradient(180deg, var(--sl-paper, #ffffff) 0%, var(--sl-paper-2, #f6f9fd) 100%);
      border: 1.5px solid var(--sl-line, #d4e2ef);
      box-shadow: var(--sl-shadow-1, 0 8px 22px -10px rgba(29,58,80,.12));
    }
    .arm-rig-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 9px;
    }
    .arm-rig-heading {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      font-size: var(--sl-fs-body, 13px);
      font-weight: 650;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-rig-hint {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 500;
      color: var(--sl-ink-3, #6b92b8);
    }
    .arm-health-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 11px;
      border-radius: var(--r-pill, 999px);
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      border: 1px solid transparent;
      transition: transform .24s var(--sl-spring, cubic-bezier(.34,1.56,.64,1));
    }
    .arm-health-pill.clickable {
      cursor: pointer;
    }
    .arm-health-pill.clickable:hover {
      transform: translateY(-1px) scale(1.02);
    }
    .arm-health-pill.ok {
      background: var(--ok-soft, #e1f3e7);
      color: var(--ok, #2c7f50);
      border-color: color-mix(in srgb, var(--ok, #2c7f50) 24%, transparent);
    }
    .arm-health-pill.warn {
      background: var(--warn-soft, #fbf0d6);
      color: var(--warn, #9d6512);
      border-color: color-mix(in srgb, var(--warn, #9d6512) 32%, transparent);
    }
    .arm-health-pill.bad {
      background: var(--bad-soft, #fbe5e8);
      color: var(--bad, #b83c52);
      border-color: color-mix(in srgb, var(--bad, #b83c52) 32%, transparent);
    }

    .arm-rig-chain {
      display: flex;
      align-items: stretch;
      gap: 0;
      overflow-x: auto;
      padding: 2px 2px 4px;
    }
    .arm-rig-card {
      flex: 1 1 136px;
      min-width: 128px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 4px;
      text-align: left;
      padding: 9px 11px;
      border-radius: 14px;
      border: 1.5px solid rgba(255, 255, 255, .85);
      cursor: pointer;
      position: relative;
      transition: transform .28s cubic-bezier(.34, 1.56, .64, 1), box-shadow .2s ease, border-color .2s ease;
      box-shadow: 0 3px 10px -5px rgba(29, 58, 80, .14);
    }
    .arm-rig-card:hover {
      transform: translateY(-2px) scale(1.02);
      box-shadow: 0 8px 18px -8px rgba(29, 58, 80, .24);
    }
    .arm-rig-card:active {
      transform: scale(.95);
    }
    .arm-rig-card.sky {
      background: var(--sky-soft, #e3f0f9);
      --rc-deep: var(--sky-deep, #2f6f9f);
    }
    .arm-rig-card.mint {
      background: var(--mint-soft, #e2f4ed);
      --rc-deep: var(--mint-deep, #24806a);
    }
    .arm-rig-card.apricot {
      background: var(--apricot-soft, #fdf0e2);
      --rc-deep: var(--apricot-deep, #9a5718);
    }
    .arm-rig-card.iris {
      background: var(--iris-soft, #eeebfb);
      --rc-deep: var(--iris-deep, #5a49b5);
    }
    .arm-rig-card.blossom {
      background: var(--blossom-soft, #fcebec);
      --rc-deep: var(--blossom-deep, #a53a6e);
    }
    .arm-rig-card.active {
      border-color: var(--rc-deep);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--rc-deep) 24%, transparent), 0 8px 18px -8px rgba(29, 58, 80, .26);
    }
    .arm-preview-stage {
      display: grid;
      grid-template-columns: minmax(260px, 1.05fr) minmax(0, .95fr);
      gap: 16px;
      align-items: stretch;
      margin: 2px 0 14px;
      padding: 14px;
      border-radius: 20px;
      background: linear-gradient(180deg, rgba(255,255,255,.98) 0%, rgba(241,248,255,.94) 100%);
      border: 1px solid var(--sl-line, #d4e2ef);
      box-shadow: var(--sl-shadow-1, 0 8px 22px -10px rgba(29,58,80,.12));
    }
    .arm-preview-canvas-wrap {
      min-height: 228px;
      border-radius: 18px;
      overflow: hidden;
      position: relative;
      isolation: isolate;
      background:
        radial-gradient(circle at 50% 14%, rgba(255,255,255,.18), rgba(255,255,255,0) 28%),
        radial-gradient(circle at 15% 16%, rgba(255, 215, 164, .14), rgba(255, 215, 164, 0) 22%),
        linear-gradient(180deg, rgba(12, 21, 31, .98) 0%, rgba(18, 30, 42, .94) 52%, rgba(10, 18, 28, .98) 100%);
      border: 1px solid color-mix(in srgb, var(--sl-accent-fill, #8cbde8) 28%, rgba(255,255,255,.38));
      box-shadow: inset 0 1px 0 rgba(255,255,255,.1), inset 0 0 0 1px rgba(255,255,255,.03), 0 18px 34px -18px rgba(9, 20, 32, .58);
    }
    .arm-preview-canvas-wrap::before {
      content: '';
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 50% 12%, rgba(255,255,255,.22), rgba(255,255,255,0) 26%),
        radial-gradient(circle at 50% 72%, rgba(0,0,0,0), rgba(0,0,0,.34) 86%);
      pointer-events: none;
      z-index: 1;
    }
    .arm-preview-canvas-wrap::after {
      content: '';
      position: absolute;
      inset: auto 18px 14px;
      height: 28px;
      border-radius: 999px;
      background: radial-gradient(circle, rgba(219, 180, 103, .3), rgba(95, 144, 190, 0) 72%);
      pointer-events: none;
      filter: blur(5px);
      z-index: 1;
    }
    .arm-stage-viewport {
      position: absolute;
      inset: 0;
    }
    .arm-preview-canvas-wrap[data-preview-view="still"] .arm-preview-canvas,
    .arm-preview-canvas-wrap[data-preview-view="still"] .arm-preview-canvas:active {
      opacity: 0;
      pointer-events: none;
      cursor: default;
    }
    .arm-preview-canvas-wrap[data-preview-view="3d"] .arm-preview-still {
      opacity: 0;
      pointer-events: none;
    }
    .arm-preview-still,
    .arm-preview-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      transition: opacity .22s ease;
      z-index: 0;
    }
    .arm-preview-still {
      display: block;
    }
    .arm-preview-still-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transform: scale(1.02);
      filter: saturate(1.04) contrast(1.02) brightness(.98);
    }
    .arm-preview-still-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      padding: 14px;
      pointer-events: none;
      background:
        linear-gradient(180deg, rgba(6, 12, 18, .16) 0%, rgba(6, 12, 18, 0) 34%),
        linear-gradient(180deg, rgba(6, 12, 18, 0) 52%, rgba(6, 12, 18, .72) 100%);
      z-index: 2;
    }
    .arm-preview-stage-badges {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      flex-wrap: wrap;
    }
    .arm-preview-stage-badge,
    .arm-preview-stage-curve {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 28px;
      padding: 0 12px;
      border-radius: 999px;
      background: rgba(8, 16, 24, .72);
      color: #eef6ff;
      border: 1px solid rgba(255,255,255,.16);
      box-shadow: 0 10px 24px -16px rgba(0,0,0,.6);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: .04em;
    }
    .arm-preview-stage-badge.eyebrow {
      color: #d7ecff;
    }
    .arm-preview-stage-badge.primary {
      color: #ffe2a8;
    }
    .arm-preview-stage-curve {
      padding: 4px 8px;
    }
    .arm-preview-stage-curve svg {
      width: 58px;
      height: 24px;
      display: block;
    }
    .arm-preview-stage-copy {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-width: min(78%, 360px);
      color: #f4f8fc;
      text-shadow: 0 2px 12px rgba(0,0,0,.45);
    }
    .arm-preview-stage-copy b {
      font-size: 17px;
      line-height: 1.2;
      font-weight: 700;
    }
    .arm-preview-stage-copy span {
      font-size: 12px;
      line-height: 1.4;
      color: rgba(233, 241, 250, .88);
    }
    .arm-preview-info {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }
    .arm-preview-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .arm-preview-head-main {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      flex: 1 1 240px;
    }
    .arm-preview-mode-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px;
      border-radius: 999px;
      background: rgba(229, 238, 248, .9);
      border: 1px solid rgba(179, 197, 216, .5);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.85);
    }
    .arm-preview-mode {
      border: 0;
      border-radius: 999px;
      min-height: 34px;
      padding: 0 12px;
      background: transparent;
      color: var(--sl-ink-2, #3d6487);
      font-size: 12px;
      font-weight: 650;
      cursor: pointer;
      transition: background-color .18s ease, color .18s ease, box-shadow .18s ease, transform .2s var(--sl-spring, cubic-bezier(.34,1.56,.64,1));
    }
    .arm-preview-mode:hover {
      transform: translateY(-1px);
      color: var(--sl-ink, #1d3a50);
    }
    .arm-preview-mode.on {
      background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(246, 250, 254, .96));
      color: var(--sl-ink, #1d3a50);
      box-shadow: 0 8px 18px -14px rgba(29,58,80,.44), inset 0 0 0 1px rgba(163, 183, 205, .4);
    }
    .arm-preview-kicker {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      color: var(--sl-accent, #2f6fae);
      background: var(--sl-accent-soft, #e3f0fb);
      padding: 5px 10px;
      border-radius: 999px;
      font-variant-numeric: tabular-nums;
    }
    .arm-preview-head h3 {
      margin: 0;
      font-size: var(--sl-fs-section, 17px);
      font-weight: var(--sl-fw-section, 650);
      line-height: 1.35;
      color: var(--sl-ink, #1d3a50);
      overflow-wrap: anywhere;
    }
    .arm-preview-sub {
      font-size: var(--sl-fs-body, 13px);
      font-weight: var(--sl-fw-body, 500);
      line-height: 1.5;
      color: var(--sl-ink-2, #3d6487);
    }
    .arm-preview-callouts {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .arm-preview-callouts:empty {
      display: none;
    }
    .arm-preview-callout {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      padding: 10px 11px;
      border-radius: 14px;
      background: rgba(255,255,255,.84);
      border: 1px solid color-mix(in srgb, var(--sl-line, #d4e2ef) 82%, #ffffff);
    }
    .arm-preview-callout b {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-preview-callout span {
      font-size: var(--sl-fs-body, 13px);
      font-weight: var(--sl-fw-body, 500);
      line-height: 1.45;
      color: var(--sl-ink-2, #3d6487);
    }
    .arm-preview-tip {
      padding: 10px 12px;
      border-radius: 14px;
      background: rgba(227, 240, 251, .78);
      color: var(--sl-ink-2, #3d6487);
      font-size: var(--sl-fs-body, 13px);
      line-height: 1.5;
    }
    .arm-preview-tip:empty {
      display: none;
    }
    .arm-preview-canvas {
      cursor: grab;
      display: block;
    }
    .arm-preview-canvas:active {
      cursor: grabbing;
    }
    .arm-rc-step {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      color: var(--rc-deep);
    }
    .arm-rc-edit {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 700;
      opacity: .72;
    }
    .arm-rc-main {
      font-size: var(--sl-fs-title, 14.5px);
      font-weight: var(--sl-fw-title, 650);
      color: var(--sl-ink, #1d3a50);
      line-height: 1.35;
      word-break: break-word;
    }
    .arm-rc-sub {
      font-size: var(--sl-fs-body, 13px);
      color: var(--sl-ink-2, #3d6487);
      line-height: 1.5;
    }
    .arm-rig-arrow {
      flex: 0 0 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--sl-ink-3, #6b92b8);
      font-size: 11px;
      user-select: none;
      opacity: .78;
    }
    .arm-rig-arrow span {
      display: inline-flex;
      align-items: center;
      letter-spacing: -1px;
      font-weight: 700;
    }

    /* Category Pills */
    .arm-cats {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 12px;
      padding-bottom: 9px;
      border-bottom: 1px solid var(--sl-line-2, #e6eef7);
    }
    .arm-cat {
      padding: 5px 12px;
      border-radius: var(--r-pill, 999px);
      border: 1px solid var(--sl-line, #d4e2ef);
      background: var(--sl-paper, #ffffff);
      font-size: var(--sl-fs-meta, 12px);
      font-weight: var(--sl-fw-meta, 550);
      color: var(--sl-ink-2, #3d6487);
      cursor: pointer;
      transition: all .18s var(--sl-spring, cubic-bezier(.34,1.56,.64,1));
    }
    .arm-cat:hover {
      background: var(--sl-accent-soft, #e3f0fb);
      border-color: var(--sl-accent-pastel, #b7d9f4);
      color: var(--sl-accent, #2f6fae);
    }
    .arm-cat.on {
      background: var(--sl-accent, #2f6fae);
      color: #ffffff;
      border-color: var(--sl-accent, #2f6fae);
      font-weight: 700;
      box-shadow: 0 3px 10px -3px var(--sl-glow, rgba(64,156,245,.42));
    }

    /* Section Headers & Grids */
    .arm-sec {
      margin: 14px 0 8px;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .arm-sec h3 {
      margin: 0;
      font-size: var(--sl-fs-section, 17px);
      font-weight: var(--sl-fw-section, 650);
      line-height: 1.4;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-sec small {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: var(--sl-fw-meta, 550);
      color: var(--sl-ink-3, #6b92b8);
    }
    .arm-jump {
      border: 0;
      border-radius: var(--r-pill, 999px);
      background: var(--sl-accent-soft, #e3f0fb);
      color: var(--sl-accent, #2f6fae);
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      cursor: pointer;
      padding: 4px 11px;
      transition: transform .2s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), background-color .18s ease;
    }
    .arm-jump:hover {
      transform: translateX(2px);
      background: var(--sl-accent-pastel, #b7d9f4);
    }
    .arm-card-grid,
    .arm-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 11px;
    }
    .arm-wide-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(275px, 1fr));
      gap: 11px;
    }
    .arm-pill-tag {
      display: inline-flex;
      align-items: center;
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      line-height: 1;
      padding: 4px 8px;
      border-radius: 999px;
      background: var(--mint-soft, #e2f4ed);
      color: var(--mint-deep, #24806a);
      margin-left: 6px;
      font-variant-numeric: tabular-nums;
    }
    .arm-pill-tag.warn {
      background: var(--bad-soft, #fbe5e8);
      color: var(--bad, #b83c52);
    }
    .arm-gear-card {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      min-height: 314px;
      padding: 12px;
      overflow: hidden;
      transition: transform .26s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), box-shadow .18s ease, border-color .18s ease, background-color .18s ease;
      will-change: transform, opacity;
      box-shadow: 0 10px 24px -16px rgba(29, 58, 80, .22);
    }
    .arm-gear-card:hover {
      transform: translateY(-4px) scale(1.012);
      box-shadow: 0 18px 36px -18px rgba(29, 58, 80, .34);
    }
    .arm-gear-card.on {
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--sl-accent-fill, #8cbde8) 52%, transparent), 0 18px 36px -18px rgba(29, 58, 80, .32);
    }
    .arm-gear-visual {
      position: relative;
      min-height: 126px;
      aspect-ratio: 16 / 10;
      border-radius: 16px;
      overflow: hidden;
      background:
        radial-gradient(circle at 50% 18%, rgba(255,255,255,.14), rgba(255,255,255,0) 30%),
        linear-gradient(180deg, rgba(10, 18, 28, .98) 0%, rgba(20, 33, 46, .96) 100%);
      border: 1px solid color-mix(in srgb, var(--arm-preview-accent, #8cbde8) 18%, rgba(255,255,255,.18));
    }
    .arm-gear-visual::after {
      content: '';
      position: absolute;
      left: 14px;
      right: 14px;
      bottom: 8px;
      height: 18px;
      border-radius: 999px;
      background: radial-gradient(circle, rgba(216, 173, 90, .28), rgba(80, 130, 174, 0) 72%);
      filter: blur(4px);
      pointer-events: none;
    }
    .arm-gear-art {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transform: scale(1.03);
      filter: saturate(1.04) contrast(1.03) brightness(.97);
    }
    .arm-gear-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 8px;
      padding: 10px;
      background:
        linear-gradient(180deg, rgba(6,12,18,.18), rgba(6,12,18,0) 36%),
        linear-gradient(180deg, rgba(6,12,18,0) 52%, rgba(6,12,18,.72) 100%);
      pointer-events: none;
    }
    .arm-gear-badges {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      flex-wrap: wrap;
    }
    .arm-gear-badge,
    .arm-gear-curve-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 22px;
      padding: 0 9px;
      border-radius: 999px;
      background: rgba(8, 16, 24, .7);
      border: 1px solid rgba(255,255,255,.12);
      color: #f1f7fd;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: .04em;
      box-shadow: 0 8px 18px -14px rgba(0,0,0,.62);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }
    .arm-gear-badge.primary {
      color: #ffe2a8;
    }
    .arm-gear-curve-badge {
      padding: 4px 7px;
    }
    .arm-gear-curve-badge svg {
      width: 46px;
      height: 18px;
      display: block;
    }
    .arm-gear-foot {
      display: flex;
      flex-direction: column;
      gap: 2px;
      max-width: 86%;
      color: #f4f8fc;
      text-shadow: 0 2px 10px rgba(0,0,0,.42);
    }
    .arm-gear-foot b {
      font-size: 13px;
      line-height: 1.2;
      font-weight: 700;
    }
    .arm-gear-foot span {
      font-size: 10.5px;
      line-height: 1.35;
      color: rgba(233, 241, 250, .84);
    }
    .arm-gear-card .t {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      flex-wrap: wrap;
      font-size: var(--sl-fs-title, 14.5px);
      font-weight: var(--sl-fw-title, 650);
      line-height: 1.35;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-card-metrics {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .arm-metric {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      padding: 8px 10px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--sl-paper-2, #f6f9fd) 92%, #ffffff);
      border: 1px solid color-mix(in srgb, var(--sl-line, #d4e2ef) 78%, #ffffff);
    }
    .arm-metric-lbl {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      color: var(--sl-ink-3, #6b92b8);
      font-variant-numeric: tabular-nums;
    }
    .arm-metric-val {
      font-size: var(--sl-fs-body, 13px);
      font-weight: 650;
      line-height: 1.35;
      color: var(--sl-ink, #1d3a50);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .arm-gear-card .s {
      font-size: var(--sl-fs-body, 13px);
      font-weight: var(--sl-fw-body, 500);
      line-height: 1.5;
      color: var(--sl-ink-2, #3d6487);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      min-height: calc(var(--sl-fs-body, 13px) * 1.5 * 2);
    }
    .arm-gear-card .row {
      margin-top: auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .arm-gear-card .price {
      font-size: var(--sl-fs-meta, 12px);
      font-weight: 650;
      color: var(--sl-ink-3, #6b92b8);
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 860px) {
      .arm-preview-stage {
        grid-template-columns: 1fr;
      }
      .arm-preview-canvas-wrap {
        min-height: 192px;
      }
      .arm-preview-callouts {
        grid-template-columns: 1fr;
      }
    }

    /* Crystal Sky-Blue Water Column Float Tuning Bench */
    .arm-tune-card {
      margin-top: 10px;
      padding: 14px;
      border-radius: var(--r-l, 18px);
      background: linear-gradient(180deg, #f4faff 0%, #eaf5fe 100%);
      border: 1.5px solid #c9e3f8;
      box-shadow: 0 8px 24px -12px rgba(47, 111, 174, .2);
    }
    .arm-tune-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
    }
    .arm-preset-pill {
      flex: 1 1 180px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      padding: 8px 12px;
      border-radius: 13px;
      border: 1.5px solid #cbe2f6;
      background: rgba(255, 255, 255, .88);
      color: var(--sl-ink, #1d3a50);
      cursor: pointer;
      text-align: left;
      transition: transform .26s cubic-bezier(.34, 1.56, .64, 1), box-shadow .2s ease, border-color .2s ease, background-color .2s ease;
    }
    .arm-preset-pill:hover {
      transform: translateY(-2px);
      background: #ffffff;
      border-color: #8cc4f0;
    }
    .arm-preset-pill.on {
      background: #ffffff;
      border-color: #3a89c9;
      box-shadow: 0 0 0 2px rgba(58, 137, 201, .2), 0 6px 16px -6px rgba(47, 111, 174, .25);
    }
    .arm-preset-pill b {
      font-size: 13px;
      color: #1e5b94;
    }
    .arm-preset-pill span {
      font-size: 11.5px;
      color: var(--sl-ink-2, #3d6487);
      line-height: 1.3;
    }
    .arm-tune-wrap {
      display: flex;
      align-items: center;
      gap: 18px;
      flex-wrap: wrap;
    }
    .arm-tune-svg {
      border-radius: 14px;
      overflow: hidden;
      border: 1.5px solid #b6daf6;
      box-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 6px 18px -8px rgba(34, 98, 158, .28);
      background: #e8f5ff;
    }
    .arm-tune-svg svg {
      display: block;
      max-width: 280px;
      height: auto;
    }
    .arm-tune-controls {
      flex: 1 1 230px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .arm-slider-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 4px 0;
      font-size: 13px;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-slider-row input[type=range] {
      flex: 1;
      max-width: 220px;
    }
    .arm-tune-badge {
      padding: 9px 12px;
      border-radius: 12px;
      background: rgba(255, 255, 255, .82);
      border: 1px solid #cde3f6;
      font-size: 12.5px;
      line-height: 1.45;
      color: var(--sl-ink-2, #3d6487);
    }
    .arm-paper {
      width: min(1360px, calc(100vw - 40px));
      max-width: 1360px;
      height: min(812px, calc(100vh - 34px));
      max-height: min(812px, calc(100vh - 34px));
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 18px 18px 16px;
    }
    .arm-root {
      height: 100%;
      padding-right: 34px;
      display: flex;
      flex-direction: column;
    }
    .arm-shell {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 236px minmax(0, 1fr);
      gap: 14px;
    }
    .arm-sidebar {
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 14px 14px 12px;
      border-radius: 22px;
      background: linear-gradient(180deg, color-mix(in srgb, var(--sl-paper-2, #f6f9fd) 92%, #ffffff) 0%, #f4f8fc 100%);
      box-shadow: var(--sl-shadow-1, 0 8px 22px -10px rgba(29,58,80,.12));
    }
    .arm-side-top {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .arm-side-brand h2 {
      margin: 0;
      font-size: 20px;
      line-height: 1.15;
      font-weight: 700;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-side-note {
      margin-top: 5px;
      font-size: 12px;
      line-height: 1.45;
      color: var(--sl-ink-2, #3d6487);
    }
    .arm-side-top .arm-mode-capsule {
      width: 100%;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 4px;
    }
    .arm-side-top .arm-maintab {
      justify-content: center;
      padding: 7px 10px;
      min-height: 32px;
      font-size: 12.5px;
    }
    .arm-side-top .arm-wallet {
      width: 100%;
      justify-content: space-between;
      padding: 6px 11px;
    }
    .arm-side-nav {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .arm-side-step {
      display: flex;
      flex-direction: column;
      gap: 5px;
      text-align: left;
      padding: 10px 12px;
      border: 0;
      border-radius: 16px;
      cursor: pointer;
      box-shadow: 0 6px 18px -14px rgba(29, 58, 80, .24);
      transition: transform .24s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), box-shadow .18s ease, background-color .18s ease;
    }
    .arm-side-step:hover {
      transform: translateY(-1px);
      box-shadow: 0 10px 24px -16px rgba(29, 58, 80, .3);
    }
    .arm-side-step.active {
      box-shadow: 0 0 0 2px rgba(255,255,255,.82) inset, 0 10px 24px -14px rgba(29, 58, 80, .3);
    }
    .arm-side-step.sky { background: var(--sky-soft, #e3f0f9); }
    .arm-side-step.mint { background: var(--mint-soft, #e2f4ed); }
    .arm-side-step.apricot { background: var(--apricot-soft, #fdf0e2); }
    .arm-side-step.iris { background: var(--iris-soft, #eeebfb); }
    .arm-side-step.blossom { background: var(--blossom-soft, #fcebec); }
    .arm-side-step .arm-rc-step {
      font-size: 12px;
    }
    .arm-side-step .arm-rc-main {
      font-size: 14.5px;
    }
    .arm-side-step .arm-rc-sub {
      font-size: 12px;
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .arm-side-bottom {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 2px;
    }
    .arm-side-bottom .arm-health-pill {
      width: 100%;
      justify-content: flex-start;
      text-align: left;
      line-height: 1.35;
    }
    .arm-side-bottom .sl-accent-picker {
      width: 100%;
      justify-content: space-between;
      padding: 7px 10px;
    }
    .arm-side-bottom .sl-accent-lbl {
      min-width: auto;
      font-size: 12px;
      text-align: left;
      margin-right: 0;
    }
    .arm-side-actions {
      display: flex;
      justify-content: flex-end;
    }
    .arm-mobile-footer {
      display: none;
    }
    .arm-main {
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .arm-method-rail {
      margin-bottom: 0;
      min-height: 42px;
      height: 42px;
      padding: 5px 8px;
      justify-content: flex-start;
    }
    .arm-method-rail .arm-methods-group {
      width: 100%;
      flex-wrap: nowrap;
    }
    .arm-method-rail .arm-methods-lbl {
      display: none;
    }
    .arm-method-rail .arm-method-pills {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
    .arm-method-rail .arm-mpill {
      justify-content: center;
      padding: 6px 8px;
      min-height: 30px;
      font-size: 12px;
    }
    .arm-preview-stage {
      grid-template-columns: minmax(220px, .95fr) minmax(0, 1fr);
      align-items: stretch;
      gap: 14px;
      min-height: 186px;
      height: auto;
      margin: 0;
      padding: 14px;
    }
    .arm-preview-canvas-wrap {
      min-height: 182px;
      height: auto;
      border-radius: 16px;
    }
    .arm-preview-canvas-wrap::after {
      inset: auto 14px 10px;
      height: 16px;
    }
    .arm-preview-info {
      gap: 10px;
      min-width: 0;
    }
    .arm-preview-head h3,
    .arm-preview-info h3 {
      font-size: 15px;
      line-height: 1.3;
      white-space: normal;
      overflow: visible;
    }
    .arm-preview-kicker {
      align-self: flex-start;
      padding: 4px 8px;
      font-size: 11px;
    }
    .arm-preview-sub {
      font-size: 12px;
      line-height: 1.45;
      white-space: normal;
    }
    .arm-preview-lines {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
    }
    .arm-preview-line {
      font-size: 12.5px;
      line-height: 1.4;
      color: var(--sl-ink, #1d3a50);
      white-space: normal;
    }
    .arm-preview-line.muted {
      color: var(--sl-ink-2, #3d6487);
    }
    .arm-content {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 2px;
    }
    .arm-content .arm-sec {
      margin: 2px 0 0;
    }
    .arm-content .sec {
      margin: 0;
      font-size: 12px;
      line-height: 1.4;
      color: var(--sl-ink-3, #6b92b8);
    }
    .arm-card-grid,
    .arm-grid,
    .arm-wide-grid {
      grid-template-columns: repeat(auto-fill, minmax(245px, 1fr));
      gap: 10px;
    }
    .arm-gear-card {
      display: grid;
      grid-template-columns: 112px minmax(0, 1fr);
      grid-template-rows: auto auto auto;
      grid-template-areas:
        "visual title"
        "visual metrics"
        "visual row";
      column-gap: 10px;
      row-gap: 6px;
      align-items: center;
      min-height: 104px;
      padding: 10px 12px;
    }
    .arm-gear-visual {
      grid-area: visual;
      width: 112px;
      min-width: 112px;
      min-height: 70px;
      height: 70px;
      border-radius: 14px;
    }
    .arm-gear-card .t {
      grid-area: title;
      min-width: 0;
      flex-wrap: nowrap;
      font-size: 14.5px;
      line-height: 1.2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .arm-gear-card .t .arm-pill-tag {
      margin-left: 0;
      font-size: 11px;
      padding: 4px 7px;
    }
    .arm-card-metrics {
      grid-area: metrics;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 10px;
      min-height: 26px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--sl-paper-2, #f6f9fd) 94%, #ffffff);
    }
    .arm-metric {
      padding: 0;
      border: 0;
      background: transparent;
      flex-direction: row;
      align-items: center;
      gap: 4px;
    }
    .arm-metric-lbl,
    .arm-metric-val {
      font-size: 12.5px;
      line-height: 1.2;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .arm-metric-val {
      font-weight: 650;
    }
    .arm-gear-card .s {
      display: none;
    }
    .arm-gear-card .row {
      grid-area: row;
      margin-top: 0;
      min-width: 0;
    }
    .arm-gear-card .price {
      font-size: 12px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .arm-gear-card .row .btn {
      min-height: 28px;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12px;
    }
    .arm-tune-card {
      margin-top: 8px;
      padding: 10px 12px;
      border-radius: 16px;
    }
    .arm-tune-presets {
      gap: 6px;
      margin-bottom: 8px;
    }
    .arm-preset-pill {
      flex: 1 1 132px;
      padding: 7px 10px;
      border-radius: 12px;
    }
    .arm-preset-pill span {
      font-size: 11px;
    }
    .arm-tune-wrap {
      gap: 12px;
      align-items: flex-start;
    }
    .arm-tune-svg svg {
      max-width: 224px;
    }
    .arm-tune-controls {
      gap: 6px;
    }
    .arm-slider-row {
      gap: 8px;
      margin: 0;
      flex-wrap: wrap;
      font-size: 12px;
    }
    .arm-slider-row input[type=range] {
      max-width: 170px;
    }
    .arm-tune-badge {
      padding: 8px 10px;
      font-size: 12px;
    }
    @media (max-width: 1180px) {
      .arm-paper {
        height: min(860px, calc(100vh - 24px));
        max-height: min(860px, calc(100vh - 24px));
      }
      .arm-root {
        padding-right: 0;
      }
      .arm-shell {
        grid-template-columns: 1fr;
      }
      .arm-method-rail {
        height: auto;
      }
      .arm-preview-stage {
        grid-template-columns: minmax(220px, 1fr) minmax(0, 1fr);
        height: auto;
        min-height: 176px;
      }
      .arm-content {
        overflow-y: auto;
      }
    }
    @media (max-width: 760px) {
      .arm-paper {
        width: 100%;
        max-width: 100%;
        height: auto;
        max-height: 94dvh;
        align-self: end;
        padding: 12px 12px calc(88px + env(safe-area-inset-bottom, 0px));
        border-radius: 22px 22px 0 0;
        overflow-x: hidden;
        overflow-y: auto;
      }
      .arm-paper::after {
        inset: 5px 5px calc(5px + env(safe-area-inset-bottom, 0px));
        border-radius: 18px 18px 0 0;
      }
      .arm-root {
        height: auto;
        min-height: 0;
        padding-right: 0;
        gap: 8px;
      }
      .arm-shell {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .arm-sidebar {
        position: sticky;
        top: 0;
        z-index: 3;
        gap: 8px;
        max-height: min(40dvh, 320px);
        padding: 10px 10px 8px;
        border-radius: 18px;
      }
      .arm-side-top {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 8px;
        align-items: start;
      }
      .arm-side-brand h2 {
        font-size: 17px;
      }
      .arm-side-note {
        display: none;
      }
      .arm-side-top .arm-mode-capsule {
        width: auto;
        display: inline-grid;
        grid-template-columns: 1fr 1fr;
        min-width: 148px;
      }
      .arm-side-top .arm-maintab {
        min-height: 34px;
        padding: 7px 10px;
      }
      .arm-side-top .arm-wallet {
        grid-column: 1 / -1;
        width: 100%;
        padding: 6px 10px;
      }
      .arm-side-nav {
        display: flex;
        flex-direction: row;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 2px;
        scroll-snap-type: x proximity;
        -webkit-overflow-scrolling: touch;
      }
      .arm-side-nav::-webkit-scrollbar {
        display: none;
      }
      .arm-side-step {
        flex: 0 0 auto;
        min-width: max-content;
        padding: 8px 11px;
        border-radius: 999px;
        align-items: center;
        gap: 6px;
        scroll-snap-align: start;
      }
      .arm-side-step .arm-rc-step {
        gap: 6px;
        font-size: 11px;
      }
      .arm-side-step .arm-rc-main {
        font-size: 13px;
        line-height: 1.15;
        white-space: nowrap;
      }
      .arm-side-step .arm-rc-edit,
      .arm-side-step .arm-rc-sub,
      .arm-method-rail {
        display: none;
      }
      .arm-side-bottom {
        display: none;
      }
      .arm-main {
        gap: 8px;
      }
      .arm-preview-stage {
        grid-template-columns: 1fr;
        gap: 10px;
        min-height: 0;
        height: auto;
        padding: 8px 10px;
        border-radius: 18px;
      }
      .arm-preview-canvas-wrap {
        min-height: 160px;
        height: auto;
        border-radius: 16px;
      }
      .arm-preview-canvas-wrap::after {
        inset: auto 10px 8px;
        height: 12px;
      }
      .arm-preview-info {
        gap: 8px;
        justify-content: flex-start;
      }
      .arm-preview-head {
        flex-direction: column;
        align-items: stretch;
      }
      .arm-preview-head-main,
      .arm-preview-mode-toggle {
        width: 100%;
      }
      .arm-preview-kicker {
        font-size: 10.5px;
        padding: 4px 8px;
      }
      .arm-preview-head h3,
      .arm-preview-info h3 {
        font-size: 14px;
      }
      .arm-preview-sub {
        font-size: 11.5px;
        line-height: 1.3;
      }
      .arm-preview-callouts {
        grid-template-columns: 1fr;
      }
      .arm-preview-tip {
        font-size: 11.5px;
      }
      .arm-content {
        overflow-y: auto;
        padding-bottom: 12px;
      }
      .arm-sec {
        margin-top: 4px;
      }
      .arm-card-grid,
      .arm-grid,
      .arm-wide-grid {
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 8px;
      }
      .arm-gear-card {
        grid-template-columns: 76px minmax(0, 1fr);
        min-height: 98px;
        padding: 9px 10px;
      }
      .arm-gear-visual {
        width: 76px;
        min-width: 76px;
        height: 68px;
      }
      .arm-card-metrics {
        gap: 6px;
        padding: 0 8px;
      }
      .arm-metric-lbl,
      .arm-metric-val,
      .arm-gear-card .price,
      .arm-gear-card .row .btn {
        font-size: 11.5px;
      }
      .arm-gear-card .row .btn {
        min-height: 36px;
      }
      .arm-mobile-footer {
        position: sticky;
        bottom: calc(-12px - env(safe-area-inset-bottom, 0px));
        z-index: 4;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-top: 8px;
        padding: 10px 2px calc(2px + env(safe-area-inset-bottom, 0px));
        background: linear-gradient(180deg, rgba(247, 250, 253, 0), rgba(247, 250, 253, 0.96) 24%, rgba(247, 250, 253, 0.99) 100%);
      }
      .arm-mobile-footer .arm-health-pill {
        margin-right: auto;
        white-space: nowrap;
      }
      .arm-mobile-footer .btn {
        min-height: 44px;
        padding: 10px 18px;
        border-radius: 999px;
        box-shadow: 0 10px 22px -14px rgba(29, 58, 80, .38);
      }
    }
    @media (max-height: 500px) and (min-width: 761px) {
      .arm-paper {
        height: min(96dvh, calc(100vh - 18px));
        max-height: min(96dvh, calc(100vh - 18px));
        padding: 12px;
      }
      .arm-shell {
        grid-template-columns: 176px minmax(0, 1fr);
        gap: 10px;
      }
      .arm-sidebar {
        gap: 8px;
        padding: 11px 10px 10px;
      }
      .arm-side-brand h2 {
        font-size: 18px;
      }
      .arm-side-note,
      .arm-methods-lbl {
        display: none;
      }
      .arm-side-step {
        padding: 8px 9px;
      }
      .arm-side-step .arm-rc-sub {
        display: none;
      }
      .arm-preview-stage {
        grid-template-columns: 160px minmax(0, 1fr);
        min-height: 148px;
        height: auto;
      }
      .arm-preview-canvas-wrap {
        min-height: 140px;
        height: auto;
      }
      .arm-card-grid,
      .arm-grid,
      .arm-wide-grid {
        grid-template-columns: repeat(auto-fit, minmax(212px, 1fr));
        gap: 8px;
      }
      .arm-gear-card {
        min-height: 90px;
        padding: 8px 10px;
      }
      .arm-gear-card .row .btn {
        min-height: 30px;
      }
    }
    @media (pointer: coarse) {
      #ui .arm-paper .arm-maintab,
      #ui .arm-paper .arm-mpill,
      #ui .arm-paper .arm-preview-mode,
      #ui .arm-paper .arm-jump,
      #ui .arm-paper .arm-preset-btn,
      #ui .arm-paper .arm-side-step,
      #ui .arm-paper .arm-gear-card .row .btn,
      #ui .arm-paper button:not(.sl-accent-dot):not(.sl-accent-auto) {
        min-height: 40px;
        min-width: 44px;
      }
    }
    .arm-paper,
    .arm-sidebar,
    .arm-content {
      scrollbar-width: thin;
      scrollbar-color: rgba(123, 153, 182, .42) rgba(227, 237, 247, .6);
    }
    .arm-paper::-webkit-scrollbar,
    .arm-sidebar::-webkit-scrollbar,
    .arm-content::-webkit-scrollbar {
      width: 10px;
      height: 10px;
    }
    .arm-paper::-webkit-scrollbar-track,
    .arm-sidebar::-webkit-scrollbar-track,
    .arm-content::-webkit-scrollbar-track {
      background: rgba(227, 237, 247, .52);
      border-radius: 999px;
    }
    .arm-paper::-webkit-scrollbar-thumb,
    .arm-sidebar::-webkit-scrollbar-thumb,
    .arm-content::-webkit-scrollbar-thumb {
      background: linear-gradient(180deg, rgba(142, 175, 206, .68), rgba(113, 147, 181, .54));
      border-radius: 999px;
      border: 2px solid rgba(255,255,255,.5);
    }
  `;
  document.head.appendChild(st);
}

export function openArmory(ui, game, opts = {}, initialCat = '') {
  initSlimUI();
  ensureArmoryStyles();
  const h = ui.h;
  let tab = 'mine';
  let cat = 'rods';
  if (typeof opts === 'string') {
    if (opts === 'shop' || opts === 'mine') {
      tab = opts;
      if (initialCat) cat = initialCat;
    } else {
      cat = opts;
    }
  } else if (opts && typeof opts === 'object') {
    if (opts.tab === 'shop' || opts.tab === 'mine') tab = opts.tab;
    if (opts.cat) cat = opts.cat;
  }

  let targetMode = METHOD_KEYS.includes(game.modeId) ? game.modeId : 'tai';
  cat = normalizeWorkbenchCategory(targetMode, cat);
  let pendingBounceStep = null;
  let pendingBouncePreset = null;

  const zh = () => profile.settings.lang !== 'en';
  const Z = (a, b) => (zh() ? a : b);
  const L = (o, kZh = 'zh', kEn = 'en') => (!o ? '' : zh() ? (o[kZh] ?? o.zh ?? '') : (o[kEn] ?? o.en ?? ''));
  const fmt = (n) => Math.round(n || 0).toLocaleString(zh() ? 'zh-CN' : 'en-US');
  const spName = (id) => (SPECIES[id] ? L(SPECIES[id]) : id);

  const snapshotSig = () => JSON.stringify({
    gear: profile.gear,
    line: profile.line,
    bait: profile.bait,
    liveBait: profile.liveBait,
    lure: profile.lure,
    fly: profile.fly,
    floatSkin: profile.settings.floatSkin,
    floatTune: profile.floatTune,
    reelPref: profile.reelPref,
    seaTopLure: profile.seaTopLure,
    landingGear: profile.settings.landingGear
  });
  const initialSig = snapshotSig();
  let dirtyLive = false;
  const previewStudio = createGearPreviewStudio(game);
  let previewStage = null;
  let previewChrome = null;
  let featuredPreview = null;
  let previewContextSig = '';
  let previewViewMode = '3d';

  const deriveLineColor = (line) => {
    const kg = line && line.breakKg ? line.breakKg : 10;
    if (kg >= 120) return '#86e8ff';
    if (kg >= 80) return '#ffd86d';
    if (kg >= 40) return '#58d39f';
    if (kg >= 20) return '#6ab7ff';
    return '#f4a7b8';
  };

  const activeReelKind = (mk) => {
    if (mk === 'sea') return 'conv';
    if (mk === 'fly') return 'fly';
    if (mk === 'ice') return 'spin';
    if (mk !== 'lure') return 'spin';
    const spotId = (game.spotDef && game.spotDef.id) || 'coast';
    return ((profile.reelPref || {})[spotId]) || 'spin';
  };

  const deriveRodSpec = (base, len, powerObj) => {
    const baseLen = (base && base.length) || len || 2.1;
    const nextLen = len || baseLen;
    return {
      ...(base || {}),
      length: nextLen,
      stiffness: powerObj && powerObj.k != null ? powerObj.k : ((base && base.stiffness) || 1),
      butt: ((base && base.butt) || 0.01) * Math.pow(nextLen / baseLen, 0.35),
      decalSub: `${nextLen.toFixed(nextLen < 1 ? 2 : 1)} m  ${(powerObj && powerObj.id) || ''}`.trim()
    };
  };

  const resolveCoutureHref = (rawUrl) => {
    if (!rawUrl) return null;
    try {
      return new URL(String(rawUrl).replace(/^\.\//, '../'), import.meta.url).href;
    } catch (_) {
      return rawUrl;
    }
  };

  const syncCoutureImgInHost = (hostEl, coutureUrl, selector, fallbackClass, altText = '') => {
    if (!hostEl || !coutureUrl) return;
    const existing = hostEl.querySelector(selector);
    if (existing) {
      existing.src = coutureUrl;
      return;
    }
    if (!hostEl.querySelector('img, canvas')) {
      hostEl.innerHTML = '';
      const img = document.createElement('img');
      img.className = fallbackClass;
      img.alt = altText || '';
      img.decoding = 'async';
      img.src = coutureUrl;
      hostEl.append(img);
    }
  };

  const makePreview = (family, key, title, subtitle, callouts, tip, accent, meta = {}, extra = {}) => {
    const rawCouture = extra.coutureUrl || gearCoutureCardUrl({ family, key, ...(meta || {}) });
    return {
      family,
      key,
      title,
      subtitle,
      callouts,
      tip,
      accent,
      meta,
      coutureUrl: resolveCoutureHref(rawCouture),
      ...extra
    };
  };

  const previewNarrative = (desc = {}) => {
    if (!desc) return ['', ''];
    const bits = (desc.callouts || []).map((item) => item && item.text).filter(Boolean);
    const feel = desc.heroFeel || bits.slice(0, 2).join(' · ') || desc.subtitle || '';
    const scene = desc.heroScene || bits.slice(2, 4).join(' · ') || desc.tip || '';
    return [feel, scene];
  };

  const applyFeaturedPreview = (desc) => {
    featuredPreview = desc;
    if (!desc) return;
    if (previewStage) previewStage.setDescriptor(desc);
    if (previewStage && previewStage.setView) previewStage.setView(previewViewMode);
    if (desc.coutureUrl && previewChrome && previewChrome.canvasWrap) {
      syncCoutureImgInHost(previewChrome.canvasWrap, desc.coutureUrl, 'img.arm-preview-still-img', 'arm-preview-still-img', desc.title);
    }
    if (previewChrome) {
      const [feel, scene] = previewNarrative(desc);
      previewChrome.title.textContent = desc.title || '';
      previewChrome.subtitle.textContent = desc.subtitle || '';
      previewChrome.line1.textContent = feel || '';
      previewChrome.line2.textContent = scene || desc.tip || '';
      if (previewChrome.callouts) {
        previewChrome.callouts.innerHTML = '';
        (desc.callouts || []).slice(0, 4).forEach((item) => {
          previewChrome.callouts.append(
            h('div', { class: 'arm-preview-callout' },
              h('b', {}, item && item.label ? item.label : Z('细节', 'Detail')),
              h('span', {}, item && item.text ? item.text : ''))
          );
        });
      }
      if (previewChrome.tip) previewChrome.tip.textContent = desc.tip || '';
      if (previewChrome.viewBtns) {
        previewChrome.viewBtns.still.classList.toggle('on', previewViewMode === 'still');
        previewChrome.viewBtns.spin.classList.toggle('on', previewViewMode === '3d');
      }
    }
  };

  const setPreviewViewMode = (mode) => {
    previewViewMode = mode === 'still' ? 'still' : '3d';
    if (previewStage && previewStage.setView) previewStage.setView(previewViewMode);
    if (previewChrome && previewChrome.viewBtns) {
      previewChrome.viewBtns.still.classList.toggle('on', previewViewMode === 'still');
      previewChrome.viewBtns.spin.classList.toggle('on', previewViewMode === '3d');
    }
  };

  const bindPreview = (attrs = {}, desc = null) => {
    if (!desc) return attrs;
    return {
      ...attrs,
      onmouseenter: (e) => {
        if (attrs.onmouseenter) attrs.onmouseenter(e);
        applyFeaturedPreview(desc);
      },
      onfocusin: (e) => {
        if (attrs.onfocusin) attrs.onfocusin(e);
        applyFeaturedPreview(desc);
      }
    };
  };

  const TAI_COUTURE_FINISH = {
    '3.6': { zh: '竹金段涂 3.6m', en: '3.6m Bamboo-Gold', subZh: '近岸高频抽鲫 · 竹金大漆握把', subEn: 'Near-bank fast pole · bamboo-gold lacquer' },
    '4.5': { zh: '墨玉青瓷 4.5m', en: '4.5m Ink-Jade', subZh: '山庄清波细线 · 墨玉漆饰竿节', subEn: 'Estate finesse · ink-jade lacquer trim' },
    '5.4': { zh: '鹤银莳绘 5.4m', en: '5.4m Silver-Crane', subZh: '水库综合主战 · 银鹤云纹节口', subEn: 'All-round flagship · silver crane motif' },
    '6.3': { zh: '秋枫朱漆 6.3m', en: '6.3m Autumn-Red', subZh: '深坎远投守大鲤 · 秋红高碳竿身', subEn: 'Deep drop-off reach · autumn crimson carbon' },
    '7.2': { zh: '霁夜星蓝 7.2m', en: '7.2m Midnight-Blue', subZh: '老坑百斤镇场 · 午夜金星蓝涂装', subEn: 'Monster tamer · midnight metallic blue' }
  };

  const buildRodPreview = (mk, base, len, powerObj) => {
    const line = lineFor(mk) || LINES[0];
    const prettyMode = L(MODES[mk]);
    const taiMeta = mk === 'tai' ? TAI_COUTURE_FINISH[len.toFixed(1)] : null;
    const isMhBass = mk === 'lure' && String(powerObj.id).toUpperCase() === 'MH';
    return makePreview(
      'rod',
      `rod:${mk}:${powerObj.id}:${len.toFixed(2)}`,
      taiMeta
        ? Z(`${taiMeta.zh} · ${L(powerObj)}`, `${taiMeta.en} · ${L(powerObj)}`)
        : Z(`${prettyMode} ${L(powerObj)}`, `${prettyMode} ${L(powerObj)}`),
      taiMeta
        ? Z(taiMeta.subZh, taiMeta.subEn)
        : isMhBass
          ? Z(`${len.toFixed(1)}m 哑光石墨碳布 · MH 全能黑鲈主战竿`, `${len.toFixed(1)}m matte graphite MH bass rod`)
          : Z(`${len.toFixed(len < 1 ? 2 : 1)}m 手持同源 3D 检视`, `${len.toFixed(len < 1 ? 2 : 1)}m in-engine rod showcase`),
      [
        { label: Z('握把', 'Grip'), text: mk === 'sea' ? Z('EVA 重载握把', 'Heavy EVA rear grip') : isMhBass ? Z('分体 EVA + 阳极轮座', 'Split EVA & anodized seat') : Z('软木 / 大漆复合握把', 'Cork/lacquer blended grip') },
        { label: Z('导环', 'Guides'), text: Z('红金环氧导环斜切特写', 'Red-gold guide wraps & inserts') },
        { label: Z('竿身', 'Blank'), text: taiMeta ? Z(`${taiMeta.zh} · ${powerObj.id}`, `${taiMeta.en} · ${powerObj.id}`) : Z(`调性 ${powerObj.id} · 碳布涂装`, `${powerObj.id} action carbon blank`) },
        { label: Z('主线', 'Line'), text: Z(`${line.breakKg}kg 主线实装`, `${line.breakKg}kg line dressed`) }
      ],
      Z('可切换「高清精拍」鉴赏单品棚拍图，或「3D 细节把玩」360° 旋看竿身涂装。', 'Toggle Still Shot for luxury catalog photography or 3D Inspect to orbit the blank.'),
      '#8cbde8',
      {
        mode: mk,
        length: len,
        powerId: powerObj.id,
        rodSpec: { ...deriveRodSpec(base, len, powerObj), actionId: mk === 'tai' ? null : powerObj.id },
        actionId: mk === 'tai' ? null : powerObj.id,
        reelKind: activeReelKind(mk),
        lineStrength: line.breakKg,
        lineColor: deriveLineColor(line),
        handle: mk === 'sea' ? 0.34 : mk === 'fly' ? 0.17 : mk === 'ice' ? 0.16 : 0.26 + Math.max(0, len - 2.1) * 0.12
      }
    );
  };

  const buildReelPreview = (mk, line, reelKind = activeReelKind(mk), stage = 'reel') => makePreview(
    'reel',
    `${stage}:${mk}:${reelKind}:${line.id}`,
    Z(
      `${reelKind === 'conv' ? '海钓鼓轮' : reelKind === 'bait' ? '水滴轮' : reelKind === 'fly' ? '飞钓轮' : '纺车轮'} · ${line.breakKg}kg`,
      `${reelKind === 'conv' ? 'Conventional' : reelKind === 'bait' ? 'Baitcaster' : reelKind === 'fly' ? 'Fly Reel' : 'Spinning Reel'} · ${line.breakKg}kg`
    ),
    Z('金属线杯 + 缠线细节真实 3D 棚拍', 'In-engine spool and line-lay close-up'),
    [
      { label: Z('线杯', 'Spool'), text: Z('CNC 金属线杯层层缠线', 'CNC spool with stacked wraps') },
      { label: Z('线色', 'Line'), text: Z(`${line.breakKg}kg ${L(line)}`, `${line.breakKg}kg ${L(line)}`) },
      { label: Z('轮型', 'Style'), text: reelKind === 'bait' ? Z('精准刹车控饵', 'Brake-tuned baitcaster') : reelKind === 'conv' ? Z('远海重载鼓轮', 'Heavy offshore conventional') : reelKind === 'fly' ? Z('大 Arbor 飞轮', 'Large-arbor fly reel') : Z('顺滑纺车出线', 'Smooth spinning layout') },
      { label: Z('线径', 'Diameter'), text: `${lineDiameter(line.id).toFixed(2)}mm` }
    ],
    Z('卡片与顶部橱窗共用同一套真 3D 模型，可继续拖拽旋看轮臂、摇柄与线杯。', 'Cards and showroom share the same 3D model, with drag-to-inspect rotor, handle, and spool.'),
    '#9dd7c7',
    {
      stage,
      kind: reelKind,
      lineStrength: line.breakKg,
      lineColor: deriveLineColor(line),
      lineId: line.id
    }
  );

  const buildHookPreview = (mk, hookDef) => {
    if (mk === 'tai') {
      return makePreview(
        'float-rig',
        `float:${profile.settings.floatSkin || 'ry'}:${hookDef.id}`,
        Z('孔雀羽立漂 · 双钩实装', 'Float rig with twin-hook balance'),
        Z(`${L(hookDef)} 与清透水柱调漂联动`, `${L(hookDef)} tied into the float rig`),
        [
          { label: Z('漂尾', 'Tip'), text: Z('高亮目数尾段', 'High-visibility tip bands') },
          { label: Z('钩型', 'Hook'), text: L(hookDef) },
          { label: Z('状态', 'Tune'), text: Z(`调${(profile.floatTune || { tiao: 4 }).tiao} 钓${(profile.floatTune || { diao: 2 }).diao}`, `Set ${(profile.floatTune || { tiao: 4 }).tiao} / Fish ${(profile.floatTune || { diao: 2 }).diao}`) },
          { label: Z('焦点', 'Focus'), text: Z('浮漂、子线、钩尖一眼看懂', 'Float, leader and hook in one glance') }
        ],
        Z('台钓卡悬停时会同步切到这套立漂小景。', 'Hovering float cards sends the showroom to this tuned float rig.'),
        '#f3c998',
        {
          skinId: profile.settings.floatSkin || 'ry',
          hookScale: hookDef.sabiki ? 0.58 : hookDef.max > 10 ? 0.98 : hookDef.max > 3 ? 0.86 : 0.74,
          hookId: hookDef.id,
          hookName: L(hookDef),
          mode: mk
        }
      );
    }
    if (mk === 'sea') {
      return makePreview(
        'sea-rig',
        `sea-rig:${hookDef.id}`,
        Z(`活饵圆钩组 · ${L(hookDef)}`, `Live-bait circle rig · ${L(hookDef)}`),
        Z('圆钩、夜光珠、活饵前导实景', 'Circle hook, bead and leader detail'),
        [
          { label: Z('钩号', 'Hook'), text: L(hookDef) },
          { label: Z('适口', 'Target'), text: `${hookDef.min < 0.05 ? '0.02' : hookDef.min}–${hookDef.max}kg` },
          { label: Z('组件', 'Components'), text: Z('夜光珠 + 活饵前导', 'Lume bead + live-bait leader') },
          { label: Z('用途', 'Use'), text: Z('铁板 / 活饵 / 串钩兼容', 'Jig, live bait, or sabiki-ready') }
        ],
        Z('当切换海钓钩组时，顶部橱窗会切到重型前导和圆钩视角。', 'Sea-hook cards switch the showroom to a heavy offshore rig angle.'),
        '#f3c998',
        { hookId: hookDef.id, hookName: L(hookDef), mode: mk, sabiki: !!hookDef.sabiki }
      );
    }
    if (mk === 'ice') {
      return makePreview(
        'ice-rig',
        `ice-rig:${hookDef.id}`,
        Z(`冰钓弹簧梢 · ${L(hookDef)}`, `Ice spring-bobber rig · ${L(hookDef)}`),
        Z('弹簧梢与小铁板微景合体', 'Spring bobber and micro jig mini-stage'),
        [
          { label: Z('梢尖', 'Tip'), text: Z('细灵弹簧梢信号', 'Sensitive spring strike signal') },
          { label: Z('钩号', 'Hook'), text: L(hookDef) },
          { label: Z('控层', 'Depth'), text: Z('冰洞垂直细抖', 'Vertical ice cadence') },
          { label: Z('亮点', 'Focus'), text: Z('停顿瞬间的轻口识别', 'Pause-bite visibility') }
        ],
        Z('冰钓卡片会把顶部橱窗切到弹簧梢和小铁板组合。', 'Ice cards highlight the spring tip and micro jig pairing.'),
        '#d0d7ff',
        { hookId: hookDef.id, hookName: L(hookDef), mode: mk }
      );
    }
    return makePreview(
      'hook',
      `hook:${mk}:${hookDef.id}`,
      Z(`${L(hookDef)} 钩型特写`, `${L(hookDef)} hook detail`),
      Z('钩门、钩尖与线结角度预览', 'Gap, point and knot angle preview'),
      [
        { label: Z('钩号', 'Size'), text: L(hookDef) },
        { label: Z('适口', 'Target'), text: `${hookDef.min < 0.05 ? '0.02' : hookDef.min}–${hookDef.max}kg` },
        { label: Z('用途', 'Use'), text: hookDef.sabiki ? Z('成串诱小鱼入桶', 'Sabiki for baitfish') : Z('单钩直观展示', 'Single-hook clean view') },
        { label: Z('结构', 'Build'), text: Z('弯门与刺点便于对比', 'Easy hook-gap comparison') }
      ],
      Z('不同钩号会在顶部橱窗保持同视角切换，便于直接比大小。', 'Switching hook sizes keeps the same showroom angle for easy size comparison.'),
      '#f3c998',
      {
        mode: mk,
        hookScale: hookDef.sabiki ? 0.65 : hookDef.max > 10 ? 1.15 : hookDef.max > 4 ? 0.94 : 0.78,
        hookId: hookDef.id,
        hookName: L(hookDef),
        sabiki: !!hookDef.sabiki
      }
    );
  };

  const buildLurePreview = (item, kind = 'lure') => {
    const id = item.id;
    const family = kind === 'fly' ? 'fly' : 'lure';
    const key = `${family}:${id}`;
    const callouts = family === 'fly'
      ? [
        { label: Z('羽材', 'Fibres'), text: id === 'dry' ? Z('干毛翅与鹿毛尾', 'Dry-fly wing & tail') : id === 'nymph' ? Z('若虫金头与配重', 'Weighted bead-head nymph') : Z('飘带与拟小鱼轮廓', 'Streamer profile & tail') },
        { label: Z('目标层', 'Layer'), text: id === 'dry' ? Z('水膜表层', 'Surface film') : id === 'nymph' ? Z('贴底漂流', 'Near-bottom drift') : Z('深潭掠食层', 'Predator depth lane') },
        { label: Z('亮点', 'Focus'), text: Z('纤维、金葱与钩型细节', 'Fibres, flash, and hook detail') },
        { label: Z('手感', 'Feel'), text: Z('顶部橱窗支持 360° 看羽材层次', 'Drag the showroom to inspect layered materials') }
      ]
      : [
        { label: Z('本体', 'Body'), text: id === 'minnow' ? Z('米诺侧闪反光体', 'Minnow flash flank') : id === 'popper' ? (targetMode === 'sea' ? Z('海钓撞水凹杯波爬', 'Offshore chugger cup') : Z('黑金雷强蛙 / 水面激浪体', 'Black-gold Raigyo frog / topwater body')) : id === 'spinner' ? Z('旋转亮片刀叶', 'Spinner blade & wire arm') : id === 'softbait' ? Z('德州钓组绿南瓜软虫 + 子弹铅', 'Texas-rig green pumpkin worm & bullet weight') : id === 'vib' ? Z('VIB 高频震颤体', 'VIB vibration body') : id === 'jig' ? Z('海钓铁板全息涂层', 'Metal jig holo finish') : Z('立体拟饵局部', '3D lure detail') },
        { label: Z('钩组', 'Hooks'), text: id === 'softbait' ? Z('曲柄防挂钩藏尖配装', 'Weedless offset worm hook') : id === 'popper' && targetMode !== 'sea' ? Z('贴身双钩专克荷叶草洞黑鱼', 'Twin weedless hooks for snakehead pads') : Z('别针 / 分环 / 三本钩清晰可见', 'Snap, rings, and trebles clearly staged') },
        { label: Z('泳层', 'Lane'), text: id === 'popper' ? Z('水面草区炸水', 'Topwater strike') : id === 'softbait' ? Z('乱石草底精细跳底', 'Bottom Texas hop') : Z('中层到全层', 'Mid to all water columns') },
        { label: Z('涂装', 'Finish'), text: Z('高定棚拍精图与 3D 模组双检视', 'Couture still shot & live 3D inspect') }
      ];
    return makePreview(
      family,
      `${key}:${targetMode}`,
      id === 'popper' && targetMode !== 'sea'
        ? Z(`${L(item)} · 黑金雷强蛙特装`, `${L(item)} · Raigyo Frog Couture`)
        : id === 'softbait'
          ? Z(`${L(item)} · 德州绿南瓜钓组`, `${L(item)} · Green-Pumpkin Texas Rig`)
          : L(item),
      family === 'fly'
        ? Z('山溪毛钩微距拆解', 'Stream-fly macro breakdown')
        : Z('单品高定精拍 / 3D 拟饵双视角', 'Couture macro still & 3D lure showcase'),
      callouts,
      Z('悬停不同拟饵时，顶部橱窗会保留同一舞台方便横向比较。', 'Hovering different lures keeps the same showroom stage for fast side-by-side comparison.'),
      family === 'fly' ? '#d8c4f4' : '#9fd8ef',
      family === 'fly'
        ? { flyId: id, mode: targetMode }
        : { lureId: id, mode: targetMode }
    );
  };

  const buildBaitPreview = (id, title, extra = {}) => makePreview(
    extra.live ? 'live-bait' : 'bait',
    `${extra.live ? 'live' : 'bait'}:${id}:${extra.bucket ? 'bucket' : 'item'}`,
    title,
    extra.bucket
      ? Z('增氧桶与鲜活饵料真实 3D 微景', 'Aerated live-bait 3D micro-scene')
      : Z('真实 3D 饵料转台缩略图', 'True 3D bait turntable thumbnail'),
    [
      { label: Z('形态', 'Form'), text: extra.bucket ? Z('桶身半透 + 内部活体', 'Translucent bucket + live contents') : Z('拟真实体质感', 'Physical material fidelity') },
      { label: Z('用途', 'Use'), text: extra.note || Z('钩饵 / 活饵 / 诱鱼展示', 'Hook bait, live bait, or attractor display') },
      { label: Z('查看', 'Inspect'), text: Z('橱窗可拖拽 360° 观看', 'The showroom supports 360° drag inspection') },
      { label: Z('细节', 'Detail'), text: extra.detail || Z('局部纹理更直观', 'Texture reads far more clearly') }
    ],
    Z('卡片里的 3D 缩略图会缓存，二次打开小铺也能立刻出现。', 'Rendered 3D thumbnails are cached so reopening the shop stays instant.'),
    extra.live ? '#c6dfb2' : '#f3d0aa',
    {
      baitId: extra.bucket ? 'bucket' : id,
      liveId: extra.live ? id : null,
      liveLook: extra.live && SPECIES[id] ? SPECIES[id].look : null,
      bucket: !!extra.bucket
    }
  );

  const buildLandingPreview = (item) => makePreview(
    'landing',
    `landing:${item.id}`,
    `${item.icon} ${Z(item.zh, item.en)}`,
    Z('起鱼器械 3D 装备检视', 'Landing tool 3D inspection'),
    [
      { label: Z('器械', 'Tool'), text: Z(item.shortZh, item.shortEn) },
      { label: Z('重点', 'Focus'), text: item.id === 'net' ? Z('软胶抄网与深兜轮廓', 'Rubber net and deep cradle') : item.id === 'gaff' ? Z('316 鹰嘴钩与 EVA 握把', 'Forged 316 hook and EVA grips') : Z('青铜脱镖鱼叉与尾绳', 'Bronze dart, shaft, and tail rope') },
      { label: Z('策略', 'Strategy'), text: Z(item.subZh, item.subEn) },
      { label: Z('质感', 'Finish'), text: Z('金属、木柄与织带层次分明', 'Metal, shaft, and wrap textures separated') }
    ],
    Z('当你切换起鱼方案时，顶部橱窗会同步换成对应利器的大图。', 'Changing landing strategy swaps the showroom to the matching weapon immediately.'),
    '#f0bad0',
    { kind: item.id }
  );

  const fallbackPreviewForState = () => {
    const g = GEAR[targetMode] || GEAR.tai;
    const spotId = (game.spotDef && game.spotDef.id) || (targetMode === 'sea' ? 'coast' : 'reservoir');
    const base = (tackleFor(spotId, targetMode) || {}).rod || { length: g.lens[1] || g.lens[0], stiffness: 1 };
    const pk = (profile.gear && profile.gear[targetMode]) || {};
    const curLen = pk.len || base.length;
    const curPowObj = g.powers.find((p) => p.id === pk.power) || rodPowerNear(targetMode, base.stiffness || 1) || g.powers[0];
    const curLine = lineFor(targetMode) || LINES[0];
    const curHook = hookFor(targetMode);
    const curLandId = (profile.settings && profile.settings.landingGear) || 'auto';
    const curLand = LANDING_MODES.find((x) => x.id === curLandId) || LANDING_MODES[0];
    if (cat === 'lines') return buildReelPreview(targetMode, curLine, activeReelKind(targetMode), 'line');
    if (cat === 'hooks') return buildHookPreview(targetMode, curHook);
    if (cat === 'lures') {
      if (targetMode === 'fly') return buildLurePreview(FLIES.find((f) => f.id === (profile.fly || 'dry')) || FLIES[0], 'fly');
      if (targetMode === 'sea' && profile.seaTopLure === 'pencil') return buildLurePreview({ id: 'pencil', zh: '沙丁全息铅笔', en: 'Sardine Pencil' }, 'lure');
      return buildLurePreview(LURES.find((x) => x.id === profile.lure) || LURES[0], 'lure');
    }
    if (cat === 'baits') {
      if (profile.liveBait) return buildBaitPreview(profile.liveBait, spName(profile.liveBait), { live: true, bucket: true, note: Z('当前挂活饵', 'Current live bait'), detail: Z('增氧桶视角', 'Bucket view') });
      const bait = BAITS.find((x) => x.id === profile.bait) || BAITS[0];
      return buildBaitPreview(bait.id, L(bait), { note: Z('当前鱼饵', 'Current bait'), detail: Z('钩饵实物近看', 'Macro bait close-up') });
    }
    if (cat === 'landing') return buildLandingPreview(curLand);
    return buildRodPreview(targetMode, base, curLen, curPowObj);
  };

  function renderMetricCell(metric) {
    if (!metric) return null;
    return h('div', { class: 'arm-metric' },
      h('span', { class: 'arm-metric-lbl' }, metric.label),
      h('span', { class: 'arm-metric-val' }, metric.value));
  }

  function renderGearCard({ preview, active = false, title, badges = [], summary = '', metrics = [], price, action }) {
    const visual = h('div', { class: 'arm-gear-visual', tabindex: 0 });
    if (preview) {
      previewStudio.attachThumbnail(visual, preview);
      if (preview.coutureUrl) {
        syncCoutureImgInHost(visual, preview.coutureUrl, 'img.arm-gear-art', 'arm-gear-art', preview.title || String(title || ''));
      }
    }
    return h('div', bindPreview({ class: `cell arm-gear-card ${active ? 'on' : ''}`, title: summary || String(title || '') }, preview),
      visual,
      h('div', { class: 't' }, title, ...badges),
      h('div', { class: 'arm-card-metrics' }, metrics.slice(0, 2).map(renderMetricCell)),
      h('div', { class: 's' }, summary),
      h('div', { class: 'row' }, price, action));
  }

  function renderPreviewShowcase() {
    const desc = featuredPreview || fallbackPreviewForState();
    featuredPreview = desc;
    const [feel, scene] = previewNarrative(desc);

    const canvasWrap = h('div', { class: 'arm-preview-canvas-wrap' });
    const titleEl = h('h3', {}, desc.title);
    const subtitleEl = h('div', { class: 'arm-preview-sub' }, desc.subtitle || '');
    const line1El = h('div', { class: 'arm-preview-line' }, feel || '');
    const line2El = h('div', { class: 'arm-preview-line muted' }, scene || desc.tip || '');
    const calloutsEl = h('div', { class: 'arm-preview-callouts' });
    const tipEl = h('div', { class: 'arm-preview-tip' }, desc.tip || '');
    const stillBtn = h('button', {
      type: 'button',
      class: `arm-preview-mode ${previewViewMode === 'still' ? 'on' : ''}`,
      onclick: () => { sfx.click(); setPreviewViewMode('still'); }
    }, Z('🖼️ 高清精拍', '🖼️ Still Shot'));
    const spinBtn = h('button', {
      type: 'button',
      class: `arm-preview-mode ${previewViewMode === '3d' ? 'on' : ''}`,
      onclick: () => { sfx.click(); setPreviewViewMode('3d'); }
    }, Z('🔄 3D 细节把玩', '🔄 3D Inspect'));
    const info = h('div', { class: 'arm-preview-info' },
      h('div', { class: 'arm-preview-head' },
        h('div', { class: 'arm-preview-head-main' },
          h('div', { class: 'arm-preview-kicker' }, '🔍 ', Z('微距名匠视角 / 滚轮可缩放', 'Macro craftsman framing / wheel to zoom')),
          titleEl,
          subtitleEl),
        h('div', { class: 'arm-preview-mode-toggle', role: 'tablist' }, stillBtn, spinBtn)),
      h('div', { class: 'arm-preview-lines' }, line1El, line2El),
      calloutsEl,
      tipEl);

    const shell = h('div', { class: 'arm-preview-stage' }, canvasWrap, info);
    previewChrome = {
      canvasWrap,
      title: titleEl,
      subtitle: subtitleEl,
      line1: line1El,
      line2: line2El,
      callouts: calloutsEl,
      tip: tipEl,
      viewBtns: { still: stillBtn, spin: spinBtn }
    };
    applyFeaturedPreview(desc);
    requestAnimationFrame(() => {
      if (!canvasWrap.isConnected) return;
      previewStage = previewStudio.mountStage(canvasWrap, featuredPreview || desc);
      if (previewStage && previewStage.setView) previewStage.setView(previewViewMode);
      const activeDesc = featuredPreview || desc;
      if (activeDesc && activeDesc.coutureUrl) {
        syncCoutureImgInHost(canvasWrap, activeDesc.coutureUrl, 'img.arm-preview-still-img', 'arm-preview-still-img', activeDesc.title);
      }
    });
    return shell;
  };

  const refreshLiveRigIfSafe = () => {
    dirtyLive = true;
    const m = game.mode;
    if (game.state === 'play' && m && ['ready', 'waiting', 'settling', 'retrieve', 'drift', 'jig'].includes(m.state)) {
      if (METHOD_KEYS.includes(game.modeId)) {
        game.setMode(game.modeId);
      }
    }
    if (ui.refresh) ui.refresh();
  };

  const spendCoins = (price, onOk) => {
    if (!isDev && (profile.coins || 0) < price) {
      sfx.wrong && sfx.wrong();
      ui.toast(Z('金币不足，可先卖鱼、做质检任务或在小铺底部领模拟补给。', 'Not enough coins.'));
      return false;
    }
    if (!isDev) profile.coins -= price;
    onOk();
    save();
    sfx.coin && sfx.coin();
    if (ui.refresh) ui.refresh();
    return true;
  };

  // Ensure existing open modals close cleanly before opening the unified hub
  document.querySelectorAll('#ui .modal').forEach((m) => {
    const x = m.querySelector(':scope > .paper > .x');
    if (x) x.click();
  });

  ui.modal((paper, close) => {
    paper.classList.add('arm-paper');
    const root = h('div', { class: 'arm-root' });
    paper.append(root);

    function getRigSummary(mk) {
      const g = GEAR[mk] || GEAR.tai;
      const spotId = (game.spotDef && game.spotDef.id) || 'reservoir';
      const base = (tackleFor(spotId, mk) || {}).rod || { length: g.lens[1] || g.lens[0], stiffness: 1 };
      const pk = (profile.gear && profile.gear[mk]) || {};
      const curLen = pk.len || base.length;
      const curPowId = pk.power || rodPowerNear(mk, base.stiffness || 1).id;
      const curPowObj = g.powers.find((p) => p.id === curPowId) || rodPowerNear(mk, base.stiffness || 1);
      const rodKg = rodRatingFor(mk, curPowObj.id);

      const curLine = lineFor(mk) || LINES[0];
      const lineKg = curLine.breakKg;
      const liftKg = liftKgFor(mk, lineKg);
      const reelSpot = (game.spotDef && game.spotDef.id) || 'coast';
      const curReel = ((profile.reelPref || {})[reelSpot]) || 'spin';
      const curDragPct = Math.round(((profile.drag && profile.drag[mk]) || 0.55) * 100);

      const hk = hookFor(mk);
      const hkMinTxt = hk.min < 0.05 ? '0.02' : String(hk.min);
      const tn = profile.floatTune || (profile.floatTune = { tiao: 4, diao: 2 });
      const diff = tn.tiao - tn.diao;
      const diffTag = diff <= 1 ? Z('灵', 'Sens') : diff >= 4 ? Z('钝', 'Heavy') : Z('稳', 'Bal');

      const curLure = LURES.find((b) => b.id === profile.lure) || LURES[0];
      const curFly = FLIES.find((f) => f.id === (profile.fly || 'dry')) || FLIES[0];
      const curBait = BAITS.find((b) => b.id === profile.bait) || BAITS[0];
      const seaTop = profile.seaTopLure === 'pencil' ? Z('铅笔饵', 'Pencil') : Z('波爬', 'Popper');

      const curLandId = (profile.settings && profile.settings.landingGear) || 'auto';
      const curLand = LANDING_MODES.find((x) => x.id === curLandId) || LANDING_MODES[0];

      // Step 3 adapts naturally to the target fishing method
      let step3;
      if (mk === 'tai') {
        step3 = {
          key: 'rig',
          cat: 'hooks',
          pastel: 'apricot',
          stepLbl: Z('③ 浮漂与鱼钩', '③ Float & Hook'),
          main: Z(`调${tn.tiao}钓${tn.diao}(${diffTag}) · ${L(hk)}`, `Set ${tn.tiao}/Fish ${tn.diao} · ${L(hk)}`),
          sub: hk.sabiki
            ? Z('六本串钩 · 专钓小鱼入桶', '6-hook sabiki for baitfish')
            : Z(`适钓 ${hkMinTxt}–${hk.max} kg`, `Target ${hkMinTxt}–${hk.max} kg`)
        };
      } else if (mk === 'lure') {
        step3 = {
          key: 'rig',
          cat: 'lures',
          pastel: 'apricot',
          stepLbl: Z('③ 路亚拟饵', '③ Lure'),
          main: `${L(curLure)} · ${curLure.g || 10}g`,
          sub: Z('加强别针 + 血槽三本钩', 'Cross-lock snap & trebles')
        };
      } else if (mk === 'fly') {
        step3 = {
          key: 'rig',
          cat: 'lures',
          pastel: 'apricot',
          stepLbl: Z('③ 飞蝇毛钩', '③ Stream Fly'),
          main: L(curFly),
          sub: curFly.id === 'dry'
            ? Z('浮水膜 · 诱鳟破水吸食', 'Floats on surface film')
            : curFly.id === 'nymph'
              ? Z('沉底漂流 · 攻急流大鳟', 'Drifts deep in current')
              : Z('仿逃窜小鱼 · 攻深潭巨物', 'Darting minnow streamer')
        };
      } else if (mk === 'sea') {
        step3 = {
          key: 'rig',
          cat: 'hooks',
          pastel: 'apricot',
          stepLbl: Z('③ 海钓钩组', '③ Sea Rig'),
          main: L(hk),
          sub: hk.sabiki
            ? Z(`串钩钓活饵 · 水面备${seaTop}`, `Sabiki · Topwater ${seaTop}`)
            : Z(`适钓 ${hkMinTxt}–${hk.max}kg · 备${seaTop}`, `${hkMinTxt}–${hk.max}kg · ${seaTop}`)
        };
      } else {
        step3 = {
          key: 'rig',
          cat: 'hooks',
          pastel: 'apricot',
          stepLbl: Z('③ 冰钓钩组', '③ Ice Rig'),
          main: L(hk),
          sub: hk.sabiki
            ? Z('串钩群钓小饵鱼入桶', 'Sabiki for live baitfish')
            : Z(`冰洞适钓 ${hkMinTxt}–${hk.max} kg`, `Ice hole ${hkMinTxt}–${hk.max} kg`)
        };
      }

      // Step 4: Bait / Live-Bait Bucket
      let baitMain;
      if (profile.liveBait && (mk === 'tai' || mk === 'sea' || mk === 'ice')) {
        baitMain = Z(`鲜活${spName(profile.liveBait)} ×${baitBucket.count(profile.liveBait)}`, `Live ${spName(profile.liveBait)} ×${baitBucket.count(profile.liveBait)}`);
      } else if (mk === 'lure') {
        baitMain = Z('拟饵直钓（免挂真饵）', 'Artificial lure (no bait)');
      } else if (mk === 'fly') {
        baitMain = Z('毛钩拟虫（免挂真饵）', 'Feathered fly (no bait)');
      } else {
        baitMain = L(curBait);
      }

      const steps = [
        {
          key: 'rods',
          cat: 'rods',
          pastel: 'sky',
          stepLbl: Z('① 鱼竿', '① Rod'),
          main: `${curLen.toFixed(curLen < 1 ? 2 : 1)}m · ${L(curPowObj)}`,
          sub: Z(`护竿上限 ≈ ${rodKg.toFixed(1)} kg`, `Safe limit ≈ ${rodKg.toFixed(1)} kg`)
        },
        {
          key: 'lines',
          cat: 'lines',
          pastel: 'mint',
          stepLbl: mk === 'lure' ? Z('② 主线·渔轮', '② Line & Reel') : Z('② 主线', '② Main Line'),
          main: Z(`${L(curLine)} · 承重 ${lineKg} kg`, `${L(curLine)} · ${lineKg} kg`),
          sub: mk === 'lure'
            ? Z(`${curReel === 'bait' ? '水滴轮' : '纺车轮'} · 泄力 ${curDragPct}%`, `${curReel === 'bait' ? 'Baitcast' : 'Spinning'} · Drag ${curDragPct}%`)
            : mk === 'tai'
              ? Z(`直接飞鱼 ≤ ${liftKg.toFixed(1)} kg`, `Swing lift ≤ ${liftKg.toFixed(1)} kg`)
              : Z(`泄力 ${curDragPct}% · 飞鱼 ≤ ${liftKg.toFixed(1)} kg`, `Drag ${curDragPct}% · Lift ≤ ${liftKg.toFixed(1)} kg`)
        },
        step3,
        {
          key: 'baits',
          cat: 'baits',
          pastel: 'iris',
          stepLbl: Z('④ 鱼饵·活饵桶', '④ Bait & Bucket'),
          main: baitMain,
          sub: Z(`活饵桶 ${baitBucket.total()} 尾 · 窝料 ×${profile.chum || 0}`, `Bucket ${baitBucket.total()} · Chum ×${profile.chum || 0}`)
        },
        {
          key: 'landing',
          cat: 'landing',
          pastel: 'blossom',
          stepLbl: Z('⑤ 起鱼利器', '⑤ Landing'),
          main: `${curLand.icon} ${Z(curLand.shortZh, curLand.shortEn)}`,
          sub: Z(curLand.subZh, curLand.subEn)
        }
      ];

      // Rod-Line Health Check
      let health;
      if (lineKg > rodKg * 1.12) {
        const severe = lineKg > rodKg * 1.55;
        health = {
          tone: severe ? 'bad' : 'warn',
          jumpCat: 'lines',
          bounceKey: 'lines',
          text: Z(
            `💡 主线(${lineKg}kg)比竿子(${rodKg.toFixed(1)}kg)硬，中大鱼易断竿，点 ② 主线换细一号`,
            `💡 Line (${lineKg}kg) > Rod (${rodKg.toFixed(1)}kg) — snap risk! Tap ② for lighter line`
          )
        };
      } else if (lineKg < rodKg * 0.42) {
        health = {
          tone: 'warn',
          jumpCat: 'lines',
          bounceKey: 'lines',
          text: Z(
            `💡 主线(${lineKg}kg)偏细，遇大鱼易切线，点 ② 主线换粗一号更能发挥硬竿实力`,
            `💡 Line (${lineKg}kg) is light for ${rodKg.toFixed(1)}kg rod — tap ② to spool heavier line`
          )
        };
      } else {
        health = {
          tone: 'ok',
          jumpCat: null,
          bounceKey: null,
          text: Z(
            `✓ 竿线搭配很舒服（竿护 ${rodKg.toFixed(1)}kg · 线承 ${lineKg}kg）`,
            `✓ Balanced rig (Rod ${rodKg.toFixed(1)}kg · Line ${lineKg}kg)`
          )
        };
      }

      return { steps, health };
    }

    function renderRigFlowStrip() {
      const { steps, health } = getRigSummary(targetMode);
      const chainNodes = [];
      steps.forEach((st, idx) => {
        if (idx > 0) {
          chainNodes.push(
            h('div', { class: 'arm-rig-arrow', 'aria-hidden': 'true' },
              h('span', {}, '┄▶'))
          );
        }
        const isActive = cat === st.cat;
        chainNodes.push(
          h('button', {
            type: 'button',
            class: `arm-rig-card ${st.pastel} ${isActive ? 'active' : ''}`,
            'data-rig-step': st.key,
            onclick: () => {
              sfx.click();
              cat = st.cat;
              pendingBounceStep = st.key;
              paint();
            }
          },
          h('div', { class: 'arm-rc-step' },
            h('span', {}, st.stepLbl),
            h('span', { class: 'arm-rc-edit' }, isActive ? Z('查看中', 'Viewing') : Z('点此换 ›', 'Change ›'))),
          h('div', { class: 'arm-rc-main' }, st.main),
          h('div', { class: 'arm-rc-sub' }, st.sub))
        );
      });

      const healthEl = h(health.jumpCat ? 'button' : 'div', {
        type: health.jumpCat ? 'button' : undefined,
        class: `arm-health-pill ${health.tone} ${health.jumpCat ? 'clickable' : ''}`,
        onclick: health.jumpCat ? () => {
          sfx.click();
          cat = health.jumpCat;
          pendingBounceStep = health.bounceKey;
          paint();
        } : undefined
      }, health.text);

      return h('div', { class: 'arm-rig-panel' },
        h('div', { class: 'arm-rig-top' },
          h('div', { class: 'arm-rig-heading' },
            h('span', {}, Z(`✨ 一线到底 · ${L(MODES[targetMode])}装配链路`, `✨ Visual Rig Flow · ${L(MODES[targetMode])}`)),
            h('span', { class: 'arm-rig-hint' }, Z('点击任意环节卡立刻定位换装', 'Click any card to jump & equip'))),
          healthEl),
        h('div', { class: 'arm-rig-chain' }, chainNodes));
    }

    function renderSidebar(spotLabel, modeLabel, coinTxt, close) {
      const { steps, health } = getRigSummary(targetMode);
      const healthEl = h(health.jumpCat ? 'button' : 'div', {
        type: health.jumpCat ? 'button' : undefined,
        class: `arm-health-pill ${health.tone} ${health.jumpCat ? 'clickable' : ''}`,
        onclick: health.jumpCat ? () => {
          sfx.click();
          cat = health.jumpCat;
          pendingBounceStep = health.bounceKey;
          paint();
        } : undefined
      }, health.text);

      const nav = h('div', { class: 'arm-side-nav' }, steps.map((st) => {
        const isActive = cat === st.cat;
        return h('button', {
          type: 'button',
          class: `arm-side-step ${st.pastel} ${isActive ? 'active' : ''}`,
          'data-rig-step': st.key,
          onclick: () => {
            sfx.click();
            cat = st.cat;
            pendingBounceStep = st.key;
            paint();
          }
        },
        h('div', { class: 'arm-rc-step' },
          h('span', {}, st.stepLbl),
          h('span', { class: 'arm-rc-edit' }, isActive ? Z('查看中', 'Viewing') : Z('点此换', 'Open'))),
        h('div', { class: 'arm-rc-main' }, st.main),
        h('div', { class: 'arm-rc-sub' }, st.sub));
      }));

      return h('aside', { class: 'arm-sidebar' },
        h('div', { class: 'arm-side-top' },
          h('div', { class: 'arm-side-brand' },
            h('h2', {}, Z('🎣 渔具中心', '🎣 Tackle Hub')),
            h('div', { class: 'arm-side-note' }, Z(
              `当前钓位：${spotLabel}${modeLabel ? ` · 手持 ${modeLabel}` : ''}`,
              `Spot: ${spotLabel}${modeLabel ? ` · ${modeLabel}` : ''}`
            ))),
          h('div', { class: 'arm-mode-capsule', role: 'tablist', style: { '--caps-count': 2, '--caps-index': tab === 'shop' ? 1 : 0 } },
            h('span', { class: 'arm-mode-slider', 'aria-hidden': 'true' }),
            h('button', {
              type: 'button',
              class: `arm-maintab ${tab === 'mine' ? 'on' : ''}`,
              role: 'tab',
              'aria-selected': tab === 'mine' ? 'true' : 'false',
              onclick: () => {
                if (tab !== 'mine') {
                  sfx.click();
                  tab = 'mine';
                  paint();
                }
              }
            }, Z('🎒 装备箱', '🎒 Gear')),
            h('button', {
              type: 'button',
              class: `arm-maintab ${tab === 'shop' ? 'on shop-on' : ''}`,
              role: 'tab',
              'aria-selected': tab === 'shop' ? 'true' : 'false',
              onclick: () => {
                if (tab !== 'shop') {
                  sfx.click();
                  tab = 'shop';
                  paint();
                }
              }
            }, Z('🏪 商店', '🏪 Shop'))),
          h('div', { class: 'arm-wallet' },
            h('span', {}, Z('当前金币', 'Coins')),
            h('b', {}, `🪙 ${coinTxt}`))),
        nav,
        h('div', { class: 'arm-side-bottom' },
          healthEl,
          renderSlimAccentPicker(h, zh),
          h('div', { class: 'arm-side-actions' },
            h('button', { class: 'btn sm jade', onclick: () => close() }, Z('完成配装', 'Done')))));
    }

    function renderMethodRail() {
      return h('div', { class: 'arm-top-capsules arm-method-rail' },
        h('div', { class: 'arm-methods-group' },
          h('span', { class: 'arm-methods-lbl' }, Z('钓法：', 'Method:')),
          h('div', {
            class: 'arm-method-pills',
            role: 'tablist',
            style: { '--caps-count': METHOD_KEYS.length, '--caps-index': Math.max(0, METHOD_KEYS.indexOf(targetMode)) }
          },
          h('span', { class: 'arm-method-slider', 'aria-hidden': 'true' }),
          METHOD_KEYS.map((mk) => {
            const isCur = mk === targetMode;
            const isLive = mk === game.modeId;
            return h('button', {
              type: 'button',
              role: 'tab',
              'aria-selected': isCur ? 'true' : 'false',
              class: `arm-mpill ${isCur ? 'on' : ''}`,
              'data-mk': mk,
              onclick: () => {
                sfx.click();
                targetMode = mk;
                cat = normalizeWorkbenchCategory(mk, cat);
                paint();
                const btn = root.querySelector(`.arm-mpill[data-mk="${mk}"]`);
                if (btn) springPop(btn, 0.93, 1.05);
              }
            },
            h('span', {}, `${METHOD_ICONS[mk] || ''} ${L(MODES[mk])}`),
            isLive ? h('span', { class: 'arm-mpill-live' }, Z('手持', 'Live')) : null);
          }))));
    }

    function renderMobileFooter() {
      const { health } = getRigSummary(targetMode);
      return h('div', { class: 'arm-mobile-footer' },
        h('div', { class: `arm-health-pill ${health.tone}` }, health.text),
        h('button', { class: 'btn jade', onclick: () => close() }, Z('完成配装', 'Done')));
    }

    function renderRodsSection(box) {
      const modesToShow = [targetMode];
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z(`🎣 ① ${L(MODES[targetMode])}鱼竿（竿长与硬度调性）`, `🎣 ① ${L(MODES[targetMode])} Rods (Length & Power)`)),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'rods'; paint(); } }, Z('🏪 去小铺挑新竿/备用竿 →', '🏪 Buy new or spare rods →'))
          : h('small', {}, Z('买下的鱼竿永久入库；若硬拔巨物断竿会消耗一支同硬度竿，建议常备替补竿', 'Keep spare rods against monster break-offs'))));

      for (const mk of modesToShow) {
        const g = GEAR[mk];
        if (!g) continue;
        const spotId = (game.spotDef && game.spotDef.id) || 'reservoir';
        const base = (tackleFor(spotId, mk) || {}).rod || { length: g.lens[1] || g.lens[0], stiffness: 1 };
        const pk = (profile.gear && profile.gear[mk]) || {};
        const curLen = pk.len || base.length;
        const curPow = pk.power || rodPowerNear(mk, base.stiffness || 1).id;

        const curPowObj = g.powers.find((rw) => rw.id === curPow) || rodPowerNear(mk, base.stiffness || 1) || g.powers[0];

        if (mk === 'tai') {
          box.append(
            h('div', { class: 'sec' }, `${L(MODES[mk])} · ${Z('五尺段高定名竿货架（竹金 3.6m · 墨玉 4.5m · 鹤银 5.4m · 秋红 6.3m · 夜蓝 7.2m）', 'Tai Master Couture Pole Shelf (3.6m – 7.2m)')}`),
            h('div', { class: 'arm-card-grid', style: { marginBottom: '10px' } }, g.lens.map((len) => {
              const onLen = Math.abs(len - curLen) < 0.02;
              const fMeta = TAI_COUTURE_FINISH[len.toFixed(1)] || {};
              const lenPreview = buildRodPreview(mk, base, len, curPowObj);
              return renderGearCard({
                preview: lenPreview,
                active: onLen,
                title: Z(fMeta.zh || `${len.toFixed(1)}m 台钓竿`, fMeta.en || `${len.toFixed(1)}m Tai Pole`),
                badges: [onLen ? h('span', { class: 'arm-pill-tag' }, Z('当前尺段', 'Selected')) : null],
                summary: Z(fMeta.subZh || '', fMeta.subEn || ''),
                metrics: [
                  { label: Z('尺段', 'Length'), value: `${len.toFixed(1)} m` },
                  { label: Z('配调', 'Action'), value: L(curPowObj) }
                ],
                price: h('span', { class: 'price' }, Z('全尺段自由切换', 'Included Lengths')),
                action: h('button', {
                  class: `btn ${onLen ? '' : 'jade'}`,
                  disabled: onLen,
                  onclick: () => {
                    sfx.click();
                    setGear(mk, { len });
                    if (mk === game.modeId) refreshLiveRigIfSafe();
                    pendingBounceStep = 'rods';
                    featuredPreview = lenPreview;
                    paint();
                  }
                }, onLen ? Z('在用尺段', 'Active') : Z('选此尺段', 'Select'))
              });
            }))
          );
          box.append(h('div', { class: 'sec' }, `${L(MODES[mk])} · ${Z('竿身调性（决定护线缓冲与回鱼速度）', 'Blank Action & Power')}`));
        } else {
          box.append(
            h('div', { class: 'sec' }, `${L(MODES[mk])} · ${Z('竿长一键切换（短竿频快近岸 · 长竿远投守大物）', 'Select Rod Length')}`),
            h('div', { class: 'seg tkseg', style: { marginBottom: '10px' } }, g.lens.map((len) => {
              const lenPreview = buildRodPreview(mk, base, len, curPowObj);
              return h('button', bindPreview({
                class: Math.abs(len - curLen) < 0.02 ? 'on' : '',
                onclick: () => {
                  sfx.click();
                  setGear(mk, { len });
                  if (mk === game.modeId) refreshLiveRigIfSafe();
                  pendingBounceStep = 'rods';
                  featuredPreview = lenPreview;
                  paint();
                }
              }, lenPreview), `${len.toFixed(len < 1 ? 2 : 1)} m`);
            }))
          );
        }

        const list = tab === 'mine'
          ? g.powers.filter((rw) => isDev || ownsRod(mk, rw.id) || rw.id === curPow)
          : g.powers;

        box.append(h('div', { class: 'arm-card-grid' }, list.map((rw) => {
          const count = isDev ? 9 : ((profile.rods && profile.rods[`${mk}:${rw.id}`]) || (ownsRod(mk, rw.id) ? 1 : 0));
          const owned = count > 0;
          const inHand = curPow === rw.id && owned;
          const ratedKg = rodRatingFor(mk, rw.id).toFixed(1);
          const preview = buildRodPreview(mk, base, curLen, rw);
          return renderGearCard({
            preview,
            active: inHand,
            title: L(rw),
            badges: [
              inHand ? h('span', { class: 'arm-pill-tag' }, Z('装备中', 'Equipped')) : null,
              !owned ? h('span', { class: 'arm-pill-tag warn' }, Z('未拥有', 'Unowned')) : null
            ],
            summary: Z(
              `${L(rw)} 调性更直观，长度 ${curLen.toFixed(curLen < 1 ? 2 : 1)}m 的竿身、导环与握把比例已同步到上方橱窗。`,
              `${L(rw)} action with a ${curLen.toFixed(curLen < 1 ? 2 : 1)}m build shown in the preview showroom.`
            ),
            metrics: [
              { label: Z('护竿承重', 'Safe Load'), value: `${ratedKg} kg` },
              { label: Z('库存', 'Stock'), value: `×${owned ? (isDev ? '∞' : count) : 0}` }
            ],
            price: tab === 'mine'
              ? h('span', { class: 'price' }, owned ? Z(`持有 ×${isDev ? '∞' : count}`, `Owned ×${isDev ? '∞' : count}`) : Z('已损毁', 'Lost'))
              : h('span', { class: 'price' }, `${fmt(rw.price)} ${Z('金币', 'coins')}`),
            action: tab === 'mine'
              ? (owned
                ? h('button', {
                  class: `btn ${inHand ? '' : 'jade'}`,
                  disabled: inHand,
                  onclick: () => {
                    sfx.click();
                    setGear(mk, { power: rw.id });
                    if (mk === game.modeId) refreshLiveRigIfSafe();
                    pendingBounceStep = 'rods';
                    featuredPreview = preview;
                    paint();
                  }
                }, inHand ? Z('当前在用', 'In Hand') : Z('换上此竿', 'Equip'))
                : h('button', { class: 'btn seal', onclick: () => { sfx.click(); tab = 'shop'; cat = 'rods'; featuredPreview = preview; paint(); } }, Z('去补买', 'Buy')))
              : h('button', {
                class: 'btn seal',
                onclick: () => {
                  if (isDev) {
                    profile.rods = profile.rods || {};
                    profile.rods[`${mk}:${rw.id}`] = (profile.rods[`${mk}:${rw.id}`] || 1) + 1;
                    setGear(mk, { power: rw.id });
                    sfx.coin && sfx.coin();
                  } else if (!buyRod(mk, rw.id)) {
                    sfx.wrong && sfx.wrong();
                    ui.toast(Z('金币不足。', 'Not enough coins.'));
                    return;
                  } else {
                    setGear(mk, { power: rw.id });
                    sfx.coin && sfx.coin();
                  }
                  if (mk === game.modeId) refreshLiveRigIfSafe();
                  pendingBounceStep = 'rods';
                  featuredPreview = preview;
                  paint();
                }
              }, owned ? Z('再买一支备用', 'Buy Spare') : Z('购买并装上', 'Buy & Equip'))
          });
        })));
      }
    }

    function renderLinesAndReelsSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z(`⚙️ ② ${L(MODES[targetMode])}渔轮与主线`, `⚙️ ② ${L(MODES[targetMode])} Reels & Main Lines`)),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'lines'; paint(); } }, Z('🏪 去小铺解锁更强主线 →', '🏪 Unlock stronger lines →'))
          : h('small', {}, Z('细线隐蔽性高更易连竿咬口；粗主线抗大鱼冲击，注意别超过鱼竿承重上限', 'Thin line draws more bites; match line strength to your rod rating'))));

      if (tab === 'mine') {
        const spotId = (game.spotDef && game.spotDef.id) || 'coast';
        const curReel = ((profile.reelPref || {})[spotId]) || 'spin';
        const curDragFrac = Math.round(((profile.drag && profile.drag[targetMode]) || 0.55) * 100);
        const dragLabel = h('b', {}, `${curDragFrac}%`);

        if (targetMode === 'lure') {
          box.append(
            h('div', { class: 'arm-card-grid', style: { marginBottom: '10px' } },
              ['spin', 'bait'].map((rk) => {
                const rkDef = REEL_KINDS[rk];
                const on = curReel === rk;
                const preview = buildReelPreview(targetMode, lineFor(targetMode) || LINES[0], rk, 'reel');
                return renderGearCard({
                  preview,
                  active: on,
                  title: L(rkDef),
                  badges: [on ? h('span', { class: 'arm-pill-tag' }, Z('路亚使用中', 'Active')) : null],
                  summary: L(rkDef, 'noteZh', 'noteEn'),
                  metrics: [
                    { label: Z('轮型', 'Type'), value: rk === 'spin' ? Z('纺车轮', 'Spinning') : Z('水滴轮', 'Baitcaster') },
                    { label: Z('手感', 'Feel'), value: rk === 'spin' ? Z('顺滑抛投', 'Easy casting') : Z('精准刹车', 'Brake control') }
                  ],
                  price: h('span', { class: 'price' }, rk === 'spin' ? Z('顺滑易抛投', 'Easy casting') : Z('精准控饵防炸线', 'Precision brake')),
                  action: h('button', {
                    class: `btn ${on ? '' : 'jade'}`,
                    disabled: on,
                    onclick: () => {
                      sfx.click();
                      profile.reelPref = { ...(profile.reelPref || {}), [spotId]: rk };
                      save();
                      if (game.modeId === 'lure') refreshLiveRigIfSafe();
                      pendingBounceStep = 'lines';
                      featuredPreview = preview;
                      paint();
                    }
                  }, on ? Z('使用中', 'Equipped') : Z('切换此轮', 'Select'))
                });
              })));
        }

        if (targetMode !== 'tai') {
          const dragRange = h('input', {
            type: 'range',
            min: 20,
            max: 85,
            step: 5,
            value: curDragFrac,
            oninput: (e) => {
              const f = (+e.target.value) / 100;
              profile.drag = { ...(profile.drag || {}), [targetMode]: f };
              dragLabel.textContent = `${Math.round(f * 100)}%`;
              syncRangeFill(e.target);
              save();
            }
          });
          syncRangeFill(dragRange);
          box.append(h('div', { class: 'arm-slider-row' },
            h('span', {}, Z(`${L(MODES[targetMode])} 默认泄力预设（出线护线阈值）：`, `${L(MODES[targetMode])} Drag Preset:`)),
            dragRange,
            dragLabel));
        }
      }

      const curLine = lineFor(targetMode);
      const g = GEAR[targetMode] || GEAR.tai;
      const spotId = (game.spotDef && game.spotDef.id) || 'reservoir';
      const base = (tackleFor(spotId, targetMode) || {}).rod || { length: g.lens[1] || g.lens[0], stiffness: 1 };
      const pk = (profile.gear && profile.gear[targetMode]) || {};
      const curPowId = pk.power || rodPowerNear(targetMode, base.stiffness || 1).id;
      const rodKg = rodRatingFor(targetMode, curPowId);

      const linesList = tab === 'mine' ? LINES.filter((l) => isDev || profile.lines[l.id]) : LINES;

      box.append(h('div', { class: 'arm-card-grid' }, linesList.map((l) => {
        const owned = isDev || !!profile.lines[l.id];
        const using = curLine && curLine.id === l.id;
        const matchOk = l.breakKg <= rodKg * 1.12 && l.breakKg >= rodKg * 0.42;
        const overRod = l.breakKg > rodKg * 1.12;
        const preview = buildReelPreview(targetMode, l, targetMode === 'lure' ? curReel : activeReelKind(targetMode), 'line');
        return renderGearCard({
          preview,
          active: using,
          title: L(l),
          badges: [
            using ? h('span', { class: 'arm-pill-tag' }, Z('已装上', 'Equipped')) : null,
            !using && matchOk ? h('span', { class: 'arm-pill-tag' }, Z('配当前竿舒服', 'Good Match')) : null,
            overRod ? h('span', { class: 'arm-pill-tag warn' }, Z('比当前竿硬', 'Exceeds Rod')) : null
          ],
          summary: Z(
            `线径 ${lineDiameter(l.id).toFixed(2)}mm，直接飞鱼 ≤ ${liftKgFor(targetMode, l.breakKg).toFixed(1)}kg。`,
            `${lineDiameter(l.id).toFixed(2)}mm diameter with swing lift ≤ ${liftKgFor(targetMode, l.breakKg).toFixed(1)}kg.`
          ),
          metrics: [
            { label: Z('承重', 'Break'), value: `${l.breakKg} kg` },
            { label: Z('隐蔽', 'Stealth'), value: `${Math.round(l.stealth * 100)}%` }
          ],
          price: h('span', { class: 'price' }, owned ? Z('已拥有', 'Owned') : `${fmt(l.price)} ${Z('金币', 'coins')}`),
          action: owned
            ? h('button', {
              class: `btn ${using ? '' : 'jade'}`,
              disabled: using,
              onclick: () => {
                sfx.click();
                profile.line[targetMode] = l.id;
                save();
                if (targetMode === game.modeId) refreshLiveRigIfSafe();
                pendingBounceStep = 'lines';
                featuredPreview = preview;
                paint();
              }
            }, using ? Z('正在使用', 'Equipped') : Z(`装到${L(MODES[targetMode])}`, 'Equip'))
            : h('button', {
              class: 'btn seal',
              onclick: () => spendCoins(l.price, () => {
                profile.lines[l.id] = true;
                profile.line[targetMode] = l.id;
                if (targetMode === game.modeId) refreshLiveRigIfSafe();
                pendingBounceStep = 'lines';
                featuredPreview = preview;
                paint();
              })
            }, Z('购买并装上', 'Buy & Equip'))
        });
      })));
    }

    function renderHooksAndFloatSection(box) {
      const g = GEAR[targetMode] || GEAR.tai;
      const hk = hookFor(targetMode);
      box.append(
        h('div', { class: 'arm-sec' },
          h('h3', {}, Z(`🪝 ③ ${L(MODES[targetMode])}鱼钩与清透水柱调漂台`, `🪝 ③ ${L(MODES[targetMode])} Hooks & Crystal Water Float Bench`)),
          h('small', {}, Z('全号数鱼钩免费换绑；台钓配有一键傻瓜调漂预设与水下双饵实时状态预览', 'All hook sizes free; one-click float presets & live underwater bait preview'))),
        h('div', { class: 'sec' }, `${L(MODES[targetMode])} · ${Z('鱼钩号数（小钩适口好 · 大钩抗巨物防拉直）', 'Hook Size')}`),
        h('div', { class: 'arm-card-grid' }, g.hooks.map((x) => {
          const on = hk.id === x.id;
          const preview = buildHookPreview(targetMode, x);
          return renderGearCard({
            preview,
            active: on,
            title: L(x),
            badges: [on ? h('span', { class: 'arm-pill-tag' }, Z('当前钩号', 'Active')) : null],
            summary: x.sabiki
              ? Z('六本闪光串钩，专门把小饵鱼高效收进活饵桶。', 'Six-hook sabiki rig tuned for efficiently loading your live-bait bucket.')
              : Z(`适钓体重 ${x.min < 0.05 ? '0.02' : x.min} – ${x.max} kg，钩门与钩尖结构已同步进上方橱窗。`, `Targets ${x.min < 0.05 ? '0.02' : x.min}–${x.max} kg and syncs its hook profile to the showroom.`),
            metrics: [
              { label: Z('最小鱼重', 'Min Fish'), value: `${x.min < 0.05 ? '0.02' : x.min} kg` },
              { label: Z('最大鱼重', 'Max Fish'), value: `${x.max} kg` }
            ],
            price: h('span', { class: 'price' }, Z('装备箱免费常备', 'Standard')),
            action: h('button', {
              class: `btn ${on ? '' : 'jade'}`,
              disabled: on,
              onclick: () => {
                sfx.click();
                setGear(targetMode, { hook: x.id });
                if (targetMode === game.modeId) refreshLiveRigIfSafe();
                pendingBounceStep = 'rig';
                featuredPreview = preview;
                paint();
              }
            }, on ? Z('已绑好', 'Tied On') : Z('换此号钩', 'Tie On'))
          });
        })));

      if (targetMode !== 'tai') return;

      // Crystal Sky-Blue Water Column Float Tuning Bench
      const tn = profile.floatTune || (profile.floatTune = { tiao: 4, diao: 2 });
      const curSkin = FLOAT_SKINS.find((s) => s.id === (profile.settings.floatSkin || 'ry')) || FLOAT_SKINS[0];
      const hexC = (c, fb) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : fb);
      const cA = hexC(curSkin && curSkin.a, '#ff5242');
      const cB = hexC(curSkin && curSkin.b, '#ffd93b');
      const COLS = [cA, cA, '#1e293b', cB, cB, '#1e293b', cA, cA, '#1e293b', cB];
      const diff = tn.tiao - tn.diao;

      const drawFloatSvg = () => {
        const W = 276;
        const H = 248;
        const waterY = 74;
        const bedY = 216;
        const segH = 9.5;

        const drawCol = (cx, showBands, topLabel, isBaited) => {
          const tipTop = waterY - showBands * segH;
          const bodyTop = tipTop + 10 * segH;
          const bodyBot = bodyTop + 38;
          let gSvg = `<g transform="translate(${cx},0)">`;
          // Main line from rod tip above down into water
          const sinkerY = isBaited
            ? (diff >= 4 ? bedY - 5 : bedY - 28)
            : 176;
          gSvg += `<line x1="0" y1="6" x2="0" y2="${tipTop}" stroke="rgba(47,111,174,.38)" stroke-width="1" stroke-dasharray="2 2"/>`;
          gSvg += `<line x1="0" y1="${bodyBot}" x2="0" y2="${sinkerY}" stroke="rgba(35,88,138,.65)" stroke-width="1.2"/>`;

          // Float 10-band tail
          for (let i = 0; i < 10; i++) {
            gSvg += `<rect x="-3.5" y="${(tipTop + i * segH).toFixed(1)}" width="7" height="${segH}" rx="1.2" fill="${COLS[i]}" stroke="rgba(15,23,42,.35)" stroke-width=".45"/>`;
          }
          // Streamlined nano/balsa float body
          gSvg += `<path d="M-3.5 ${bodyTop.toFixed(1)} C -11 ${(bodyTop + 10).toFixed(1)}, -8 ${(bodyTop + 28).toFixed(1)}, 0 ${bodyBot.toFixed(1)} C 8 ${(bodyTop + 28).toFixed(1)}, 11 ${(bodyTop + 10).toFixed(1)}, 3.5 ${bodyTop.toFixed(1)} Z" fill="#fffdf8" stroke="#3b6e9c" stroke-width="1.2"/>`;
          gSvg += `<path d="M-5.5 ${(bodyTop + 14).toFixed(1)} Q 0 ${(bodyTop + 17).toFixed(1)} 5.5 ${(bodyTop + 14).toFixed(1)}" fill="none" stroke="${cA}" stroke-width="1.6"/>`;

          // Lead sinker (铅皮座)
          gSvg += `<rect x="-4" y="${sinkerY - 5}" width="8" height="10" rx="3" fill="#64748b" stroke="#334155" stroke-width=".9"/>`;

          // Twin sub-lines & hooks/baits
          if (!isBaited) {
            gSvg += `<path d="M0 ${sinkerY + 5} Q -9 ${sinkerY + 15} -8 ${sinkerY + 24}" fill="none" stroke="rgba(35,88,138,.65)" stroke-width="1"/>`;
            gSvg += `<path d="M0 ${sinkerY + 5} Q 9 ${sinkerY + 18} 8 ${sinkerY + 30}" fill="none" stroke="rgba(35,88,138,.65)" stroke-width="1"/>`;
            gSvg += `<circle cx="-8" cy="${sinkerY + 25}" r="2.2" fill="none" stroke="#475569" stroke-width="1.2"/>`;
            gSvg += `<circle cx="8" cy="${sinkerY + 31}" r="2.2" fill="none" stroke="#475569" stroke-width="1.2"/>`;
          } else if (diff <= 1) {
            // Sensitive: upper bait slightly suspended, lower bait lightly kissing lakebed
            const b1y = bedY - 10;
            const b2y = bedY - 3.5;
            gSvg += `<path d="M0 ${sinkerY + 5} Q -10 ${sinkerY + 13} -9 ${b1y}" fill="none" stroke="rgba(35,88,138,.7)" stroke-width="1"/>`;
            gSvg += `<path d="M0 ${sinkerY + 5} Q 10 ${sinkerY + 15} 9 ${b2y}" fill="none" stroke="rgba(35,88,138,.7)" stroke-width="1"/>`;
            gSvg += `<circle cx="-9" cy="${b1y}" r="4.5" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>`;
            gSvg += `<circle cx="9" cy="${b2y}" r="4.5" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>`;
          } else if (diff >= 4) {
            // Heavy / Running lead: lead & both baits resting firmly on lakebed
            const b1y = bedY - 3.5;
            const b2y = bedY - 3.5;
            gSvg += `<path d="M0 ${sinkerY + 4} Q -11 ${bedY - 2} -14 ${b1y}" fill="none" stroke="rgba(35,88,138,.7)" stroke-width="1"/>`;
            gSvg += `<path d="M0 ${sinkerY + 4} Q 11 ${bedY - 2} 14 ${b2y}" fill="none" stroke="rgba(35,88,138,.7)" stroke-width="1"/>`;
            gSvg += `<circle cx="-14" cy="${b1y}" r="4.6" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>`;
            gSvg += `<circle cx="14" cy="${b2y}" r="4.6" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>`;
          } else {
            // Balanced: one touching, one resting
            const b1y = bedY - 5;
            const b2y = bedY - 3.2;
            gSvg += `<path d="M0 ${sinkerY + 5} Q -9 ${sinkerY + 15} -10 ${b1y}" fill="none" stroke="rgba(35,88,138,.7)" stroke-width="1"/>`;
            gSvg += `<path d="M0 ${sinkerY + 5} Q 12 ${sinkerY + 18} 12 ${b2y}" fill="none" stroke="rgba(35,88,138,.7)" stroke-width="1"/>`;
            gSvg += `<circle cx="-10" cy="${b1y}" r="4.5" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>`;
            gSvg += `<circle cx="12" cy="${b2y}" r="4.5" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>`;
          }

          // Waterline meniscus glow ring around float tip
          gSvg += `<ellipse cx="0" cy="${waterY}" rx="14" ry="2.6" fill="rgba(255,255,255,.72)"/>`;
          gSvg += `<text x="0" y="238" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1d3a50">${topLabel}</text>`;
          gSvg += '</g>';
          return gSvg;
        };

        return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
          <defs>
            <linearGradient id="armSkyAir" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f5fbff"/>
              <stop offset="100%" stop-color="#e1f2ff"/>
            </linearGradient>
            <linearGradient id="armWaterCol" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#b5e2ff" stop-opacity="0.78"/>
              <stop offset="55%" stop-color="#7ec4f2" stop-opacity="0.82"/>
              <stop offset="100%" stop-color="#53a4dc" stop-opacity="0.88"/>
            </linearGradient>
            <linearGradient id="armSandBed" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f2dfc1"/>
              <stop offset="100%" stop-color="#dfc396"/>
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="${W}" height="${waterY}" fill="url(#armSkyAir)"/>
          <rect x="0" y="${waterY}" width="${W}" height="${bedY - waterY}" fill="url(#armWaterCol)"/>
          <polygon points="34,${waterY} 72,${waterY} 102,${bedY} 48,${bedY}" fill="rgba(255,255,255,.16)"/>
          <polygon points="165,${waterY} 198,${waterY} 226,${bedY} 182,${bedY}" fill="rgba(255,255,255,.13)"/>
          <rect x="0" y="${bedY}" width="${W}" height="${H - bedY}" fill="url(#armSandBed)"/>
          <line x1="0" y1="${bedY}" x2="${W}" y2="${bedY}" stroke="#c5a472" stroke-width="1.4"/>
          <path d="M0 ${waterY} Q 35 ${waterY - 2.5} 70 ${waterY} T 140 ${waterY} T 210 ${waterY} T ${W} ${waterY}" fill="none" stroke="#ffffff" stroke-width="2.2"/>
          <path d="M0 ${waterY} Q 35 ${waterY - 2.5} 70 ${waterY} T 140 ${waterY} T 210 ${waterY} T ${W} ${waterY}" fill="none" stroke="#3988c9" stroke-width="1.2"/>
          <circle cx="136" cy="128" r="2.2" fill="rgba(255,255,255,.55)"/>
          <circle cx="142" cy="158" r="1.6" fill="rgba(255,255,255,.5)"/>
          <circle cx="133" cy="186" r="2.6" fill="rgba(255,255,255,.45)"/>
          <line x1="138" y1="14" x2="138" y2="${bedY - 6}" stroke="rgba(255,255,255,.45)" stroke-dasharray="3 3"/>
          ${drawCol(70, tn.tiao, Z(`空钩调 ${tn.tiao} 目`, `Empty: ${tn.tiao}`), false)}
          ${drawCol(206, tn.diao, Z(`挂饵钓 ${tn.diao} 目`, `Baited: ${tn.diao}`), true)}
        </svg>`;
      };

      const activePresetId = diff <= 1 ? 'sensitive' : diff >= 4 ? 'heavy' : 'balanced';
      const tuneNote = diff >= 4
        ? Z('⚓ 当前【偏钝 / 跑铅躺底】：双饵与铅坠稳稳贴底，小杂鱼拖不动，专抓鲤鱼、青鱼等稳重黑漂大口！', '⚓ Heavy Bottom: baits rest solidly on lakebed, filtering minnow pecks for big carp.')
        : diff <= 1
          ? Z('✨ 当前【极灵 / 轻触水底】：水线绷直，双饵轻吻水底，冬天轻口鲫鱼或翘嘴轻吸半口立刻顿漂！', '✨ Ultra-Sensitive: taut line & kissing baits give crisp drop signals on the lightest bites!')
          : Z('⚖️ 当前【灵钝适中 · 万金油】：下饵躺底、上饵轻触底，顿口与顶漂清晰稳健，全鱼种通杀！', '⚖️ Balanced Classic: one bait resting, one lightly touching — versatile for all species.');

      box.append(
        h('div', { class: 'sec' }, Z('清透天空蓝水柱可视化调漂台（台钓核心）', 'Crystal Sky-Blue Water Float Tuning Bench')),
        h('div', { class: 'seg tkseg', style: { marginBottom: '8px' } }, FLOAT_SKINS.map((s) => {
          const hex = (c) => '#' + c.toString(16).padStart(6, '0');
          const sw = h('span', { class: 'fskin' }, ...Array.from({ length: 6 }, (_, i) => h('i', { style: { background: hex(i % 2 ? s.b : s.a) } })));
          const on = (profile.settings.floatSkin || 'ry') === s.id;
          return h('button', {
            class: on ? 'on' : '',
            onclick: () => {
              sfx.click();
              profile.settings.floatSkin = s.id;
              save();
              if (game.modeId === 'tai') refreshLiveRigIfSafe();
              paint();
            }
          }, sw, h('b', {}, L(s)));
        })),
        h('div', { class: 'arm-tune-card' },
          h('div', { class: 'arm-tune-presets' }, FLOAT_PRESETS.map((pr) => {
            const isOn = activePresetId === pr.id;
            return h('button', {
              type: 'button',
              class: `arm-preset-pill ${isOn ? 'on' : ''}`,
              'data-float-preset': pr.id,
              onclick: () => {
                sfx.click();
                tn.tiao = pr.tiao;
                tn.diao = pr.diao;
                save();
                refreshLiveRigIfSafe();
                pendingBouncePreset = pr.id;
                pendingBounceStep = 'rig';
                paint();
              }
            },
            h('b', {}, Z(pr.zh, pr.en)),
            h('span', {}, Z(pr.tipZh, pr.tipEn)));
          })),
          h('div', { class: 'arm-tune-wrap' },
            h('div', { class: 'arm-tune-svg', html: drawFloatSvg() }),
            h('div', { class: 'arm-tune-controls' },
              h('div', { class: 'arm-slider-row' },
                h('span', {}, Z('✂️ 修剪铅皮（空钩调目）：', '✂️ Trim Lead (Set):')),
                h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.tiao = Math.max(1, tn.tiao - 1); save(); refreshLiveRigIfSafe(); pendingBounceStep = 'rig'; paint(); } }, '−'),
                h('b', {}, `${tn.tiao} ${Z('目', 'bands')}`),
                h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.tiao = Math.min(8, tn.tiao + 1); save(); refreshLiveRigIfSafe(); pendingBounceStep = 'rig'; paint(); } }, '+')),
              h('div', { class: 'arm-slider-row' },
                h('span', {}, Z('↕️ 上推浮漂（挂饵钓目）：', '↕️ Slide Float (Fish):')),
                h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.diao = Math.max(0, tn.diao - 1); save(); refreshLiveRigIfSafe(); pendingBounceStep = 'rig'; paint(); } }, '−'),
                h('b', {}, `${tn.diao} ${Z('目', 'bands')}`),
                h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.diao = Math.min(6, tn.diao + 1); save(); refreshLiveRigIfSafe(); pendingBounceStep = 'rig'; paint(); } }, '+')),
              h('div', { class: 'arm-tune-badge' }, tuneNote)))));
    }

    function renderLuresAndFliesSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, targetMode === 'fly'
          ? Z('🪶 ③ 山溪飞蝇毛钩', '🪶 ③ Stream Flies')
          : targetMode === 'sea'
            ? Z('🐟 ③ 海钓拟饵与水面系', '🐟 ③ Sea Lures & Topwater')
            : Z('🐟 ③ 路亚拟饵', '🐟 ③ Lures')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'lures'; paint(); } }, Z('🏪 去小铺解锁全套拟饵与毛钩 →', '🏪 Buy more lures & flies →'))
          : h('small', {}, Z('配备加强交叉别针与竞技血槽红三本钩，不同泳层专攻对应掠食鱼', 'Fitted with cross-lock snaps & crimson strike-trigger trebles'))));

      if (targetMode !== 'fly') {
        const luresList = tab === 'mine' ? LURES.filter((l) => isDev || profile.lures[l.id]) : LURES;
        box.append(
          h('div', { class: 'arm-card-grid' }, luresList.map((b) => {
            const owned = isDev || !!profile.lures[b.id];
            const using = profile.lure === b.id;
            const layerNote = b.id === 'popper' ? Z('水面炸水激浪', 'Topwater chug') : b.id === 'minnow' ? Z('中上层抽停侧闪', 'Suspending jerkbait') : b.id === 'softbait' ? Z('防挂底跳底搜索', 'Weedless bottom hop') : Z('全泳层高频震颤远投', 'Long-cast vibration');
            const preview = buildLurePreview(b, 'lure');
            return renderGearCard({
              preview,
              active: using,
              title: L(b),
              badges: [using ? h('span', { class: 'arm-pill-tag' }, Z('已挂别针', 'Clipped')) : null],
              summary: `${b.g || 10}g · ${layerNote}`,
              metrics: [
                { label: Z('重量', 'Weight'), value: `${b.g || 10}g` },
                { label: Z('泳层', 'Swim Lane'), value: b.id === 'popper' ? Z('表层', 'Top') : b.id === 'softbait' ? Z('底层', 'Bottom') : Z('中层', 'Mid') }
              ],
              price: h('span', { class: 'price' }, owned ? Z('已拥有', 'Owned') : `${fmt(b.price)} ${Z('金币', 'coins')}`),
              action: owned
                ? h('button', {
                  class: `btn ${using ? '' : 'jade'}`,
                  disabled: using,
                  onclick: () => {
                    sfx.click();
                    profile.lure = b.id;
                    save();
                    if (game.modeId === 'lure' || game.modeId === 'sea') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
                    featuredPreview = preview;
                    paint();
                  }
                }, using ? Z('装备中', 'Equipped') : Z('挂上此饵', 'Equip'))
                : h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(b.price, () => {
                    profile.lures[b.id] = true;
                    profile.lure = b.id;
                    if (game.modeId === 'lure' || game.modeId === 'sea') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
                    featuredPreview = preview;
                    paint();
                  })
                }, Z('购买并挂上', 'Buy & Equip'))
            });
          })));
      }

      if (tab === 'mine' && targetMode === 'sea') {
        const curTop = profile.seaTopLure === 'pencil' ? 'pencil' : 'popper';
        box.append(
          h('div', { class: 'seg tkseg', style: { marginBottom: '8px' } },
            [['popper', Z('16cm 撞水巨物波爬（大水花诱金枪）', '16cm GT/Tuna Chugger Popper')],
             ['pencil', Z('19cm 沙丁全息铅笔（之字走狗诱黄条鰤）', '19cm Sardine Stickbait Pencil')]].map(([id, label]) =>
              h('button', {
                class: curTop === id ? 'on' : '',
                onclick: () => {
                  sfx.click();
                  profile.seaTopLure = id;
                  save();
                  if (game.modeId === 'sea') refreshLiveRigIfSafe();
                  pendingBounceStep = 'rig';
                  paint();
                }
              }, label))));
      }

      if (targetMode === 'fly') {
        const fliesList = tab === 'mine' ? FLIES.filter((f) => isDev || (profile.flies || {})[f.id]) : FLIES;
        const flyNotes = {
          dry: [Z('浮于溪面水膜，虹鳟/红点鲑破水吸食', 'Floats high on film for rising trout')],
          nymph: [Z('顺急流沉底漂流，褐鳟与大红点鲑主食', 'Drifts deep along riverbed stones')],
          streamer: [Z('模仿逃窜小鱼，专攻深潭大褐鳟与大马哈鱼', 'Imitates darting minnow for trophy salmonids')]
        };
        box.append(
          h('div', { class: 'arm-card-grid' }, fliesList.map((f) => {
            const owned = isDev || !!(profile.flies || {})[f.id];
            const using = (profile.fly || 'dry') === f.id;
            const preview = buildLurePreview(f, 'fly');
            return renderGearCard({
              preview,
              active: using,
              title: L(f),
              badges: [using ? h('span', { class: 'arm-pill-tag' }, Z('已绑毛钩', 'Tied')) : null],
              summary: (flyNotes[f.id] && flyNotes[f.id][0]) || '',
              metrics: [
                { label: Z('层位', 'Layer'), value: f.id === 'dry' ? Z('表层水膜', 'Surface film') : f.id === 'nymph' ? Z('贴底漂流', 'Near bottom') : Z('深潭追猎', 'Deep run') },
                { label: Z('材质', 'Material'), value: f.id === 'dry' ? Z('羽翅 / 鹿毛', 'Wing / hair') : f.id === 'nymph' ? Z('金头 / 配重', 'Bead / weight') : Z('飘带 / 亮丝', 'Feather / flash') }
              ],
              price: h('span', { class: 'price' }, owned ? Z('已拥有', 'Owned') : `${fmt(f.price)} ${Z('金币', 'coins')}`),
              action: owned
                ? h('button', {
                  class: `btn ${using ? '' : 'jade'}`,
                  disabled: using,
                  onclick: () => {
                    sfx.click();
                    profile.fly = f.id;
                    save();
                    if (game.modeId === 'fly') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
                    featuredPreview = preview;
                    paint();
                  }
                }, using ? Z('装备中', 'Equipped') : Z('换上毛钩', 'Equip'))
                : h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(f.price, () => {
                    profile.flies = { ...(profile.flies || {}), [f.id]: true };
                    profile.fly = f.id;
                    if (game.modeId === 'fly') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
                    featuredPreview = preview;
                    paint();
                  })
                }, Z('购买并绑上', 'Buy & Tie'))
            });
          })));
      }
    }

    function renderBaitsAndBucketSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z('🪱 ④ 自然饵料、增氧活饵桶与窝料补给', '🪱 ④ Baits, Live-Bait Bucket & Chum')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('🏪 去小铺买鲜活泥鳅/活虾/窝料 →', '🏪 Buy live bait, seafood & chum →'))
          : h('small', {}, Z('大饵引巨物：活泥鳅钓鳜鱼黑鱼，活竹荚鱼/沙丁鱼远海专钓金枪石斑', 'Live baitfish draw apex predators in fresh & offshore waters'))));
      const supportsNatural = targetMode !== 'lure' && targetMode !== 'fly';
      const baitSummary = (id) => (
        id === 'worm'
          ? Z('万能荤饵：鲫鲤黄颡鲶鱼通杀', 'Universal earthworm')
          : id === 'corn'
            ? Z('素饵之王：防小鱼闹窝专守大鲤大草', 'Sweetcorn for big carp & grass carp')
            : id === 'red'
              ? Z('高蛋白浓腥：冷水冬钓/臭水沟爆护神饵', 'High-protein bloodworm')
              : Z('雾化诱聚均衡，全水域通用搓饵', 'Balanced scented dough')
      );

      if (supportsNatural) {
        const baitsList = tab === 'mine' ? BAITS.filter((b) => isDev || profile.baits[b.id]) : BAITS;
        box.append(h('div', { class: 'arm-card-grid' }, baitsList.map((b) => {
          const owned = isDev || !!profile.baits[b.id];
          const using = !profile.liveBait && profile.bait === b.id;
          const summary = baitSummary(b.id);
          const preview = buildBaitPreview(b.id, L(b), { note: Z('真饵微距', 'Macro bait view'), detail: summary });
          return renderGearCard({
            preview,
            active: using,
            title: L(b),
            badges: [using ? h('span', { class: 'arm-pill-tag' }, Z('挂钩中', 'On Hook')) : null],
            summary,
            metrics: [
              { label: Z('类型', 'Type'), value: b.id === 'corn' ? Z('素饵', 'Plant') : Z('荤 / 腥饵', 'Protein') },
              { label: Z('模式', 'Mode'), value: Z('底层 / 台钓', 'Bottom / float') }
            ],
            price: h('span', { class: 'price' }, owned ? Z('无限常备', 'Owned') : `${fmt(b.price)} ${Z('金币', 'coins')}`),
            action: owned
              ? h('button', {
                class: `btn ${using ? '' : 'jade'}`,
                disabled: using,
                onclick: () => {
                  sfx.click();
                  profile.liveBait = null;
                  profile.bait = b.id;
                  save();
                  if (['tai', 'sea', 'ice'].includes(game.modeId)) refreshLiveRigIfSafe();
                  pendingBounceStep = 'baits';
                  featuredPreview = preview;
                  paint();
                }
              }, using ? Z('正在挂钩', 'Active') : Z('挂上此饵', 'Use Bait'))
              : h('button', {
                class: 'btn seal',
                onclick: () => spendCoins(b.price, () => {
                  profile.baits[b.id] = true;
                  profile.liveBait = null;
                  profile.bait = b.id;
                  if (['tai', 'sea', 'ice'].includes(game.modeId)) refreshLiveRigIfSafe();
                  pendingBounceStep = 'baits';
                  featuredPreview = preview;
                  paint();
                })
              }, Z('购买并挂钩', 'Buy & Use'))
          });
        })));
      } else {
        box.append(
          h('div', { class: 'arm-card-grid' },
            h('div', { class: 'cell' },
              h('div', { class: 't' }, Z('免挂真饵模式', 'No Natural Bait Needed')),
              h('div', { class: 's' }, targetMode === 'fly'
                ? Z('飞蝇钓主要看毛钩层位与漂流姿态，右侧这一栏主要留给活饵桶和补给。', 'Fly fishing focuses on drift and fly choice, so this panel mainly becomes bucket and supplies.')
                : Z('路亚直感操控为主，不必上下翻真饵页面；这里只保留活饵桶与补给。', 'Lure fishing stays artificial-first, so this panel focuses on live bait bucket and supplies.')))));
      }

      if (tab === 'mine') {
        const rows = baitBucket.list();
        const activeLive = profile.liveBait;

        if (rows.length || activeLive) {
          box.append(h('div', { class: 'row', style: { gap: '8px', marginTop: '0' } },
            rows.length > 0 && h('button', {
              class: 'btn sm jade',
              onclick: () => {
                sfx.click();
                baitBucket.stir();
                ui.toast(Z('已免费换水增氧，桶内活饵活力恢复 100%！', 'Fresh water added: bait vigor 100%!'));
                paint();
              }
            }, Z('💧 换水增氧', '💧 Refresh')),
            activeLive && h('button', {
              class: 'btn sm',
              onclick: () => {
                sfx.click();
                profile.liveBait = null;
                save();
                refreshLiveRigIfSafe();
                pendingBounceStep = 'baits';
                paint();
              }
            }, Z('摘下活饵', 'Unhook'))));
        }

        if (!rows.length) {
          box.append(h('div', { class: 'cell' },
            h('div', { class: 't' }, Z('🪣 活饵桶空着', '🪣 Bucket Empty')),
            h('div', { class: 's' }, Z('你可以去小铺买一袋活虾、泥鳅或竹荚鱼，回来一键挂钩。', 'Grab a bag of live bait from the shop, then hook it here in one tap.')),
            h('div', { class: 'row', style: { marginTop: '8px' } },
              h('span'),
              h('button', { class: 'btn seal', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('🏪 去买活饵', '🏪 Buy Live Bait')))));
        } else {
          box.append(h('div', { class: 'arm-card-grid' }, rows.slice(0, 6).map((r) => {
            const on = activeLive === r.id;
            const bDef = BAITFISH[r.id] || {};
            const wTag = bDef.water === 'sea' ? Z('海钓活饵', 'Saltwater') : bDef.water === 'both' ? Z('淡海通用', 'Fresh & Sea') : Z('淡水活饵', 'Freshwater');
            const targets = (knownEats(r.id).length ? knownEats(r.id) : designedEats(r.id).slice(0, 3).map(([fid]) => fid)).map(spName).join('、');
            const preview = buildBaitPreview(r.id, spName(r.id), {
              live: true,
              bucket: true,
              note: wTag,
              detail: Z(`桶内 ×${r.n}，专诱 ${targets}`, `Bucket ×${r.n}, attracts ${targets}`)
            });
            return renderGearCard({
              preview,
              active: on,
              title: `${spName(r.id)} ×${r.n}`,
              badges: [h('span', { class: 'arm-pill-tag' }, wTag)],
              summary: Z(`专诱大物：${targets}`, `Attracts: ${targets}`),
              metrics: [
                { label: Z('鲜活度', 'Vigor'), value: `${Math.round(r.life * 100)}%` },
                { label: Z('桶内数量', 'Bucket'), value: `×${r.n}` }
              ],
              price: h('span', { class: 'price' }, on ? Z('已挂钩待命', 'Hooked') : Z('桶内鲜活', 'Ready')),
              action: h('button', {
                class: `btn ${on ? 'seal' : 'jade'}`,
                onclick: () => {
                  sfx.click();
                  if (on) {
                    profile.liveBait = null;
                    save();
                  } else {
                    hookLiveBait(r.id);
                  }
                  refreshLiveRigIfSafe();
                  pendingBounceStep = 'baits';
                  featuredPreview = preview;
                  paint();
                }
              }, on ? Z('摘下活饵', 'Unhook') : Z('挂上鱼钩', 'Hook Live'))
            });
          })));
        }

        box.append(h('div', { class: 'arm-card-grid' },
          h('div', { class: 'cell' },
            h('div', { class: 't' }, Z('秘制打窝料', 'Groundbait Chum')),
            h('div', { class: 's' }, Z(`当前持有：${profile.chum || 0} 团，岸边右侧可直接打窝聚鱼。`, `Owned: ${profile.chum || 0} balls, ready for quick chumming.`)),
            h('div', { class: 'row' }, h('span'), h('button', { class: 'btn', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('补充窝料', 'Buy More')))),
          h('div', { class: 'cell' },
            h('div', { class: 't' }, Z('深水雷管', 'Dynamite')),
            h('div', { class: 's' }, Z(`当前持有：${profile.dynamite || 0} 支，主要通过质检奖励补给。`, `Owned: ${profile.dynamite || 0}, mainly earned from review rewards.`)))));
      } else {
        const liveShopEntries = Object.entries(BAITFISH).filter(([, b]) => (
          targetMode === 'sea' ? (b.water === 'sea' || b.water === 'both') : b.water !== 'sea'
        ));

        if (liveShopEntries.length) {
          box.append(h('div', { class: 'arm-card-grid' }, liveShopEntries.map(([id, b]) => {
            const wTag = b.water === 'sea' ? Z('海钓专供', 'Sea') : b.water === 'both' ? Z('淡海通用', 'Both') : Z('淡水专供', 'Fresh');
            const targets = designedEats(id).slice(0, 3).map(([fid]) => spName(fid)).join('、');
            const have = baitBucket.count(id);
            const preview = buildBaitPreview(id, spName(id), {
              live: true,
              bucket: true,
              note: wTag,
              detail: Z(`每袋 ${b.pack} 尾 · 专诱 ${targets}`, `${b.pack}/bag · attracts ${targets}`)
            });
            return renderGearCard({
              preview,
              title: spName(id),
              badges: [h('span', { class: 'arm-pill-tag' }, wTag)],
              summary: Z(`每袋 ${b.pack} 尾（桶内现有 ×${have}）· 专诱：${targets}`, `${b.pack}/bag (In bucket: ×${have}) · Brings: ${targets}`),
              metrics: [
                { label: Z('每袋', 'Per Bag'), value: `+${b.pack}` },
                { label: Z('现有', 'In Bucket'), value: `×${have}` }
              ],
              price: h('span', { class: 'price' }, `${fmt(b.price)} ${Z('金币', 'coins')}`),
              action: h('button', {
                class: 'btn seal',
                onclick: () => spendCoins(b.price, () => {
                  baitBucket.add(id, b.pack);
                  hookLiveBait(id);
                  ui.toast(Z(`已买下 ${b.pack} 尾${spName(id)}放入增氧桶并自动挂钩！`, `Bought ${b.pack} ${spName(id)} into bucket!`));
                  pendingBounceStep = 'baits';
                  featuredPreview = preview;
                  paint();
                })
              }, Z(`买一袋 (+${b.pack})`, `Buy +${b.pack}`))
            });
          })));
        }

        if (targetMode === 'sea') {
          box.append(h('div', { class: 'arm-card-grid' }, MARKET.map((m) => {
            const preview = buildBaitPreview(m.id, spName(m.id), {
              note: m.asBait ? Z('海鲜兼活饵', 'Seafood & bait') : Z('食材展示', 'Seafood display'),
              detail: L(m) + (m.asBait ? Z(' · 亦可作鲜活钓饵', ' · usable as live bait') : '')
            });
            return renderGearCard({
              preview,
              title: spName(m.id),
              summary: L(m) + (m.asBait ? Z(' · 亦可作鲜活钓饵', ' · usable as live bait') : ''),
              metrics: [
                { label: Z('数量', 'Qty'), value: `×${m.n}` },
                { label: Z('用途', 'Use'), value: m.asBait ? Z('料理 / 饵用', 'Cook / bait') : Z('料理 / 图鉴', 'Cook / log') }
              ],
              price: h('span', { class: 'price' }, `${fmt(m.price)} ${Z('金币', 'coins')}`),
              action: h('button', {
                class: 'btn seal',
                onclick: () => spendCoins(m.price, () => {
                  if (m.asBait) baitBucket.add(m.id, m.n);
                  for (let i = 0; i < Math.min(m.n, 3); i++) recordMarket(m.id);
                  ui.toast(Z(`已买下${spName(m.id)}！`, `Bought ${spName(m.id)}!`));
                  featuredPreview = preview;
                  paint();
                })
              }, Z('购买', 'Buy'))
            });
          })));
        }

        box.append(h('div', { class: 'arm-card-grid' },
          h('div', { class: 'cell' },
            h('div', { class: 't' }, Z('秘制五谷腥香窝料 ×10', 'Chum Pack ×10')),
            h('div', { class: 's' }, Z(`当前持有：${profile.chum || 0} 团，补一包就能继续打窝提口。`, `Owned: ${profile.chum || 0}, restock for instant chumming.`)),
            h('div', { class: 'row' },
              h('span', { class: 'price' }, `1,500 ${Z('金币', 'coins')}`),
              h('button', {
                class: 'btn seal',
                onclick: () => spendCoins(1500, () => {
                  profile.chum = (profile.chum || 0) + 10;
                  pendingBounceStep = 'baits';
                  paint();
                })
              }, Z('买 10 团', 'Buy ×10')))),
          h('div', { class: 'cell' },
            h('div', { class: 't' }, Z('模拟钓资补给', 'Free Coin Supply')),
            h('div', { class: 's' }, Z('一键补充金币测试不同渔具组合，无需离开工作台。', 'Top up test coins without leaving the workbench.')),
            h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
              ...TOPUPS.map((tp) => h('button', {
                class: 'btn jade sm',
                onclick: () => {
                  profile.coins = (profile.coins || 0) + tp.coins;
                  save();
                  sfx.coin && sfx.coin();
                  if (ui.refresh) ui.refresh();
                  paint();
                }
              }, `+${fmt(tp.coins)}`))))));
      }
    }

    function renderLandingGearSection(box) {
      const cur = (profile.settings && profile.settings.landingGear) || 'auto';
      box.append(
        h('div', { class: 'arm-sec' },
          h('h3', {}, Z('🔱 ⑤ 起鱼利器（抄网 · 316海钓搭钩 · 青铜脱镖鱼叉）', '🔱 ⑤ Landing Weapons (Net · 316 Gaff · Bronze Harpoon)')),
          h('small', {}, Z('三大起鱼重器已为您免费配齐入库！自由指定大鱼翻白后按【空格】使用的起鱼器械', 'All 3 landing rigs unlocked! Choose how big fish are landed on Space'))),
        h('div', { class: 'arm-wide-grid' }, LANDING_MODES.map((item) => {
          const on = cur === item.id;
          const preview = buildLandingPreview(item);
          return renderGearCard({
            preview,
            active: on,
            title: `${item.icon} ${Z(item.zh, item.en)}`,
            badges: [on ? h('span', { class: 'arm-pill-tag' }, Z('当前启用', 'Active')) : null],
            summary: Z(item.descZh, item.descEn),
            metrics: [
              { label: Z('策略', 'Strategy'), value: Z(item.shortZh, item.shortEn) },
              { label: Z('适用', 'Range'), value: item.id === 'net' ? '<40kg' : item.id === 'gaff' ? '4.5-25kg' : '5kg+' }
            ],
            price: h('span', { class: 'price' }, Z('已配齐入库', 'Unlocked')),
            action: h('button', {
              class: `btn ${on ? '' : 'jade'}`,
              disabled: on,
              onclick: () => {
                sfx.click();
                profile.settings.landingGear = item.id;
                save();
                ui.toast(Z(`已切换起鱼策略为：${item.zh}`, `Landing gear set to: ${item.en}`));
                pendingBounceStep = 'landing';
                featuredPreview = preview;
                paint();
              }
            }, on ? Z('正在使用', 'Selected') : Z('启用此方案', 'Select'))
          });
        })));
    }

    function paint() {
      if (previewStage) {
        previewStage.destroy();
        previewStage = null;
      }
      previewChrome = null;
      const nextPreviewContextSig = `${tab}|${cat}|${targetMode}`;
      if (previewContextSig !== nextPreviewContextSig) {
        previewContextSig = nextPreviewContextSig;
        featuredPreview = null;
      }
      root.innerHTML = '';
      const spotLabel = game.spotDef ? L(game.spotDef) : Z('营地整备', 'Camp');
      const modeLabel = MODES[game.modeId] ? L(MODES[game.modeId]) : '';
      const coinTxt = isDev && profile.coins >= 99999999 ? '∞' : fmt(profile.coins);
      cat = normalizeWorkbenchCategory(targetMode, cat);

      const shell = h('div', { class: 'arm-shell' });
      const main = h('div', { class: 'arm-main' });
      const content = h('div', { class: 'arm-content' });

      main.append(renderMethodRail());
      main.append(renderPreviewShowcase());

      if (cat === 'rods') renderRodsSection(content);
      else if (cat === 'lines') renderLinesAndReelsSection(content);
      else if (cat === 'hooks') renderHooksAndFloatSection(content);
      else if (cat === 'lures') renderLuresAndFliesSection(content);
      else if (cat === 'baits') renderBaitsAndBucketSection(content);
      else renderLandingGearSection(content);

      main.append(content);
      shell.append(renderSidebar(spotLabel, modeLabel, coinTxt, close), main);
      root.append(shell);
      root.append(renderMobileFooter());

      // Post-render tactile spring micro-interactions
      if (pendingBounceStep) {
        const key = pendingBounceStep;
        pendingBounceStep = null;
        const el = root.querySelector(`[data-rig-step="${key}"]`);
        if (el) springPop(el, 0.92, 1.06);
      }
      if (pendingBouncePreset) {
        const pid = pendingBouncePreset;
        pendingBouncePreset = null;
        const pel = root.querySelector(`[data-float-preset="${pid}"]`);
        if (pel) springPop(pel, 0.93, 1.05);
      }
    }

    paint();
  }, {
    wide: true,
    onClose: () => {
      if (snapshotSig() !== initialSig && !dirtyLive && game.mode && ['ready', 'retrieve', 'waiting', 'settling', 'jig', 'drift'].includes(game.mode.state)) {
        if (METHOD_KEYS.includes(game.modeId)) game.setMode(game.modeId);
      }
      if (ui.refresh) ui.refresh();
    }
  });
}
