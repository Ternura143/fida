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
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--sl-ink, #1d3a50);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .arm-sub {
      font-size: 12.5px;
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
      font-size: 12px;
      font-weight: 700;
      color: var(--sl-ink-3, #6b92b8);
      padding: 0 4px;
    }
    .arm-method-pills {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      padding: 3px;
      border-radius: var(--r-pill, 999px);
      background: var(--sl-wash, #e6f0fa);
      border: 1px solid var(--sl-line, #d4e2ef);
    }
    .arm-mpill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 12px;
      border: 0;
      border-radius: var(--r-pill, 999px);
      background: transparent;
      color: var(--sl-ink-2, #3d6487);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color .18s ease, color .18s ease, transform .24s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), box-shadow .18s ease;
    }
    .arm-mpill:hover {
      background: rgba(255, 255, 255, .65);
      color: var(--sl-ink, #1d3a50);
    }
    .arm-mpill.on {
      background: var(--sl-paper, #ffffff);
      color: var(--sl-accent, #2f6fae);
      font-weight: 700;
      box-shadow: 0 2px 8px -2px rgba(29, 58, 80, .14), 0 0 0 1.5px var(--sl-accent-pastel, #b7d9f4);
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
    }
    .arm-maintab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 15px;
      border: 0;
      border-radius: var(--r-pill, 999px);
      background: transparent;
      color: var(--sl-ink-2, #3d6487);
      font-size: 13.5px;
      font-weight: 700;
      cursor: pointer;
      transition: all .22s var(--sl-spring, cubic-bezier(.34,1.56,.64,1));
    }
    .arm-maintab:hover {
      background: rgba(255, 255, 255, .65);
    }
    .arm-maintab.on {
      background: var(--sl-paper, #ffffff);
      color: var(--sl-accent, #2f6fae);
      box-shadow: 0 3px 10px -3px rgba(29, 58, 80, .16), 0 0 0 1.5px var(--sl-accent-fill, #8cbde8);
    }
    .arm-maintab.on.shop-on {
      color: var(--mint-deep, #24806a);
      box-shadow: 0 3px 10px -3px rgba(36, 128, 106, .18), 0 0 0 1.5px var(--mint, #a9dccb);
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
      font-size: 13px;
      font-weight: 700;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-rig-hint {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--sl-ink-3, #6b92b8);
    }
    .arm-health-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 11px;
      border-radius: var(--r-pill, 999px);
      font-size: 12px;
      font-weight: 700;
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
    .arm-rc-step {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      font-size: 11.5px;
      font-weight: 800;
      color: var(--rc-deep);
    }
    .arm-rc-edit {
      font-size: 10.5px;
      font-weight: 700;
      opacity: .72;
    }
    .arm-rc-main {
      font-size: 13px;
      font-weight: 800;
      color: var(--sl-ink, #1d3a50);
      line-height: 1.28;
      word-break: break-word;
    }
    .arm-rc-sub {
      font-size: 11.5px;
      color: var(--sl-ink-2, #3d6487);
      line-height: 1.25;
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
      font-size: 12.5px;
      font-weight: 600;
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
      font-size: 15.5px;
      font-weight: 800;
      color: var(--sl-ink, #1d3a50);
    }
    .arm-sec small {
      font-size: 12px;
      color: var(--sl-ink-3, #6b92b8);
    }
    .arm-jump {
      border: 0;
      border-radius: var(--r-pill, 999px);
      background: var(--sl-accent-soft, #e3f0fb);
      color: var(--sl-accent, #2f6fae);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      padding: 4px 11px;
      transition: transform .2s var(--sl-spring, cubic-bezier(.34,1.56,.64,1)), background-color .18s ease;
    }
    .arm-jump:hover {
      transform: translateX(2px);
      background: var(--sl-accent-pastel, #b7d9f4);
    }
    .arm-card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 9px;
    }
    .arm-wide-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(275px, 1fr));
      gap: 10px;
    }
    .arm-pill-tag {
      display: inline-block;
      font-size: 11px;
      padding: 1.5px 8px;
      border-radius: 999px;
      background: var(--mint-soft, #e2f4ed);
      color: var(--mint-deep, #24806a);
      margin-left: 6px;
      font-weight: 700;
    }
    .arm-pill-tag.warn {
      background: var(--bad-soft, #fbe5e8);
      color: var(--bad, #b83c52);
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
  `;
  document.head.appendChild(st);
}

export function openArmory(ui, game, opts = {}, initialCat = '') {
  initSlimUI();
  ensureArmoryStyles();
  const h = ui.h;
  let tab = 'mine';
  let cat = 'all';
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

        if (tab === 'mine') {
          box.append(
            h('div', { class: 'sec' }, `${L(MODES[mk])} · ${Z('竿长一键切换（短竿频快近岸 · 长竿守深水大物）', 'Select Rod Length')}`),
            h('div', { class: 'seg tkseg', style: { marginBottom: '10px' } }, g.lens.map((len) =>
              h('button', {
                class: Math.abs(len - curLen) < 0.02 ? 'on' : '',
                onclick: () => {
                  sfx.click();
                  setGear(mk, { len });
                  if (mk === game.modeId) refreshLiveRigIfSafe();
                  pendingBounceStep = 'rods';
                  paint();
                }
              }, `${len.toFixed(len < 1 ? 2 : 1)} m`))));
        }

        const list = tab === 'mine'
          ? g.powers.filter((rw) => isDev || ownsRod(mk, rw.id) || rw.id === curPow)
          : g.powers;

        box.append(h('div', { class: 'arm-card-grid' }, list.map((rw) => {
          const count = isDev ? 9 : ((profile.rods && profile.rods[`${mk}:${rw.id}`]) || (ownsRod(mk, rw.id) ? 1 : 0));
          const owned = count > 0;
          const inHand = curPow === rw.id && owned;
          const ratedKg = rodRatingFor(mk, rw.id).toFixed(1);
          return h('div', { class: `cell ${inHand ? 'on' : ''}` },
            h('div', { class: 't' }, L(rw),
              inHand ? h('span', { class: 'arm-pill-tag' }, Z('装备中', 'Equipped')) : null,
              !owned ? h('span', { class: 'arm-pill-tag warn' }, Z('未拥有', 'Unowned')) : null),
            h('div', { class: 's' }, Z(`护竿安全承重 ≈ ${ratedKg} kg · 库存 ×${isDev ? '∞' : count}`, `Safe limit ≈ ${ratedKg} kg · Stock ×${isDev ? '∞' : count}`)),
            h('div', { class: 'row' },
              tab === 'mine'
                ? [
                  h('span', { class: 'price' }, owned ? Z(`持有 ×${isDev ? '∞' : count}`, `Owned ×${isDev ? '∞' : count}`) : Z('已损毁', 'Lost')),
                  owned
                    ? h('button', {
                      class: `btn ${inHand ? '' : 'jade'}`,
                      disabled: inHand,
                      onclick: () => {
                        sfx.click();
                        setGear(mk, { power: rw.id });
                        if (mk === game.modeId) refreshLiveRigIfSafe();
                        pendingBounceStep = 'rods';
                        paint();
                      }
                    }, inHand ? Z('当前在用', 'In Hand') : Z('换上此竿', 'Equip'))
                    : h('button', { class: 'btn seal', onclick: () => { sfx.click(); tab = 'shop'; cat = 'rods'; paint(); } }, Z('去补买', 'Buy'))
                ]
                : [
                  h('span', { class: 'price' }, `${fmt(rw.price)} ${Z('金币', 'coins')}`),
                  h('button', {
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
                      paint();
                    }
                  }, owned ? Z('再买一支备用', 'Buy Spare') : Z('购买并装上', 'Buy & Equip'))
                ]));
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
                return h('div', { class: `cell ${on ? 'on' : ''}` },
                  h('div', { class: 't' }, L(rkDef), on ? h('span', { class: 'arm-pill-tag' }, Z('路亚使用中', 'Active')) : null),
                  h('div', { class: 's' }, L(rkDef, 'noteZh', 'noteEn')),
                  h('div', { class: 'row' },
                    h('span', { class: 'price' }, rk === 'spin' ? Z('顺滑易抛投', 'Easy casting') : Z('精准控饵防炸线', 'Precision brake')),
                    h('button', {
                      class: `btn ${on ? '' : 'jade'}`,
                      disabled: on,
                      onclick: () => {
                        sfx.click();
                        profile.reelPref = { ...(profile.reelPref || {}), [spotId]: rk };
                        save();
                        if (game.modeId === 'lure') refreshLiveRigIfSafe();
                        pendingBounceStep = 'lines';
                        paint();
                      }
                    }, on ? Z('使用中', 'Equipped') : Z('切换此轮', 'Select'))));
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

      const maxBreak = LINES[LINES.length - 1].breakKg;
      const linesList = tab === 'mine' ? LINES.filter((l) => isDev || profile.lines[l.id]) : LINES;

      box.append(h('div', { class: 'arm-card-grid' }, linesList.map((l) => {
        const owned = isDev || !!profile.lines[l.id];
        const using = curLine && curLine.id === l.id;
        const matchOk = l.breakKg <= rodKg * 1.12 && l.breakKg >= rodKg * 0.42;
        const overRod = l.breakKg > rodKg * 1.12;
        return h('div', { class: `cell ${using ? 'on' : ''}` },
          h('div', { class: 't' }, L(l),
            using ? h('span', { class: 'arm-pill-tag' }, Z('已装上', 'Equipped')) : null,
            !using && matchOk ? h('span', { class: 'arm-pill-tag' }, Z('配当前竿舒服', 'Good Match')) : null,
            overRod ? h('span', { class: 'arm-pill-tag warn' }, Z('比当前竿硬', 'Exceeds Rod')) : null),
          h('div', { class: 'bars' },
            h('span', {}, Z('承重', 'Break')), h('span', {}, h('i', { style: { width: `${Math.max(8, Math.sqrt(l.breakKg / maxBreak) * 100)}%` } })),
            h('span', {}, Z('隐蔽', 'Stealth')), h('span', {}, h('i', { class: 'st', style: { width: `${(l.stealth / 1.25) * 100}%` } }))),
          h('div', { class: 's' }, Z(
            `承重 ${l.breakKg} kg · 线径 ${lineDiameter(l.id).toFixed(2)}mm · 直接飞鱼 ≤ ${liftKgFor(targetMode, l.breakKg).toFixed(1)}kg`,
            `${l.breakKg} kg · ${lineDiameter(l.id).toFixed(2)}mm · Swing ≤ ${liftKgFor(targetMode, l.breakKg).toFixed(1)}kg`
          )),
          h('div', { class: 'row' },
            h('span', { class: 'price' }, owned ? Z('已拥有', 'Owned') : `${fmt(l.price)} ${Z('金币', 'coins')}`),
            owned
              ? h('button', {
                class: `btn ${using ? '' : 'jade'}`,
                disabled: using,
                onclick: () => {
                  sfx.click();
                  profile.line[targetMode] = l.id;
                  save();
                  if (targetMode === game.modeId) refreshLiveRigIfSafe();
                  pendingBounceStep = 'lines';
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
                  paint();
                })
              }, Z('购买并装上', 'Buy & Equip'))));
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
          return h('div', { class: `cell ${on ? 'on' : ''}` },
            h('div', { class: 't' }, L(x), on ? h('span', { class: 'arm-pill-tag' }, Z('当前钩号', 'Active')) : null),
            h('div', { class: 's' }, x.sabiki
              ? Z('六本闪光袖钩串钩：专钓小饵鱼直接进活饵桶，遇大鱼秒拉直', '6-hook sabiki rig for catching live baitfish into bucket')
              : Z(`适钓体重：${x.min < 0.05 ? '0.02' : x.min} – ${x.max} kg`, `Target weight: ${x.min}–${x.max} kg`)),
            h('div', { class: 'row' },
              h('span', { class: 'price' }, Z('装备箱免费常备', 'Standard')),
              h('button', {
                class: `btn ${on ? '' : 'jade'}`,
                disabled: on,
                onclick: () => {
                  sfx.click();
                  setGear(targetMode, { hook: x.id });
                  if (targetMode === game.modeId) refreshLiveRigIfSafe();
                  pendingBounceStep = 'rig';
                  paint();
                }
              }, on ? Z('已绑好', 'Tied On') : Z('换此号钩', 'Tie On'))));
        })));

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
        h('h3', {}, Z('🐟 ③ 路亚拟饵、远海水面系与山溪飞蝇', '🐟 ③ Lures, Sea Plugs & Stream Flies')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'lures'; paint(); } }, Z('🏪 去小铺解锁全套拟饵与毛钩 →', '🏪 Buy more lures & flies →'))
          : h('small', {}, Z('配备加强交叉别针与竞技血槽红三本钩，不同泳层专攻对应掠食鱼', 'Fitted with cross-lock snaps & crimson strike-trigger trebles'))));

      const luresList = tab === 'mine' ? LURES.filter((l) => isDev || profile.lures[l.id]) : LURES;
      box.append(
        h('div', { class: 'sec' }, Z('路亚拟饵（米诺 / 波爬 / VIB / 亮片 / 软虫 / 铁板）', 'Lures')),
        h('div', { class: 'arm-card-grid' }, luresList.map((b) => {
          const owned = isDev || !!profile.lures[b.id];
          const using = profile.lure === b.id;
          const layerNote = b.id === 'popper' ? Z('水面炸水激浪', 'Topwater chug') : b.id === 'minnow' ? Z('中上层抽停侧闪', 'Suspending jerkbait') : b.id === 'softbait' ? Z('防挂底跳底搜索', 'Weedless bottom hop') : Z('全泳层高频震颤远投', 'Long-cast vibration');
          return h('div', { class: `cell ${using ? 'on' : ''}` },
            h('div', { class: 't' }, L(b), using ? h('span', { class: 'arm-pill-tag' }, Z('已挂别针', 'Clipped')) : null),
            h('div', { class: 's' }, `${b.g || 10}g · ${layerNote}`),
            h('div', { class: 'row' },
              h('span', { class: 'price' }, owned ? Z('已拥有', 'Owned') : `${fmt(b.price)} ${Z('金币', 'coins')}`),
              owned
                ? h('button', {
                  class: `btn ${using ? '' : 'jade'}`,
                  disabled: using,
                  onclick: () => {
                    sfx.click();
                    profile.lure = b.id;
                    save();
                    if (game.modeId === 'lure') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
                    paint();
                  }
                }, using ? Z('装备中', 'Equipped') : Z('挂上此饵', 'Equip'))
                : h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(b.price, () => {
                    profile.lures[b.id] = true;
                    profile.lure = b.id;
                    if (game.modeId === 'lure') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
                    paint();
                  })
                }, Z('购买并挂上', 'Buy & Equip'))));
        })));

      if (tab === 'mine') {
        const curTop = profile.seaTopLure === 'pencil' ? 'pencil' : 'popper';
        box.append(
          h('div', { class: 'sec' }, Z('远海水面系巨物饵（海鸟饵球沸腾时专攻）', 'Offshore Topwater Plugs')),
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

      const fliesList = tab === 'mine' ? FLIES.filter((f) => isDev || (profile.flies || {})[f.id]) : FLIES;
      const flyNotes = {
        dry: [Z('浮于溪面水膜，虹鳟/红点鲑破水吸食', 'Floats high on film for rising trout')],
        nymph: [Z('顺急流沉底漂流，褐鳟与大红点鲑主食', 'Drifts deep along riverbed stones')],
        streamer: [Z('模仿逃窜小鱼，专攻深潭大褐鳟与大马哈鱼', 'Imitates darting minnow for trophy salmonids')]
      };
      box.append(
        h('div', { class: 'sec' }, Z('山溪飞蝇毛钩', 'Stream Flies')),
        h('div', { class: 'arm-card-grid' }, fliesList.map((f) => {
          const owned = isDev || !!(profile.flies || {})[f.id];
          const using = (profile.fly || 'dry') === f.id;
          return h('div', { class: `cell ${using ? 'on' : ''}` },
            h('div', { class: 't' }, L(f), using ? h('span', { class: 'arm-pill-tag' }, Z('已绑毛钩', 'Tied')) : null),
            h('div', { class: 's' }, (flyNotes[f.id] && flyNotes[f.id][0]) || ''),
            h('div', { class: 'row' },
              h('span', { class: 'price' }, owned ? Z('已拥有', 'Owned') : `${fmt(f.price)} ${Z('金币', 'coins')}`),
              owned
                ? h('button', {
                  class: `btn ${using ? '' : 'jade'}`,
                  disabled: using,
                  onclick: () => {
                    sfx.click();
                    profile.fly = f.id;
                    save();
                    if (game.modeId === 'fly') refreshLiveRigIfSafe();
                    pendingBounceStep = 'rig';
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
                    paint();
                  })
                }, Z('购买并绑上', 'Buy & Tie'))));
        })));
    }

    function renderBaitsAndBucketSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z('🪱 ④ 自然饵料、增氧活饵桶与窝料补给', '🪱 ④ Baits, Live-Bait Bucket & Chum')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('🏪 去小铺买鲜活泥鳅/活虾/窝料 →', '🏪 Buy live bait, seafood & chum →'))
          : h('small', {}, Z('大饵引巨物：活泥鳅钓鳜鱼黑鱼，活竹荚鱼/沙丁鱼远海专钓金枪石斑', 'Live baitfish draw apex predators in fresh & offshore waters'))));

      const baitsList = tab === 'mine' ? BAITS.filter((b) => isDev || profile.baits[b.id]) : BAITS;
      box.append(
        h('div', { class: 'sec' }, Z('基础自然饵与商品搓饵', 'Natural & Dough Baits')),
        h('div', { class: 'arm-card-grid' }, baitsList.map((b) => {
          const owned = isDev || !!profile.baits[b.id];
          const using = !profile.liveBait && profile.bait === b.id;
          return h('div', { class: `cell ${using ? 'on' : ''}` },
            h('div', { class: 't' }, L(b), using ? h('span', { class: 'arm-pill-tag' }, Z('挂钩中', 'On Hook')) : null),
            h('div', { class: 's' }, b.id === 'worm' ? Z('万能荤饵：鲫鲤黄颡鲶鱼通杀', 'Universal earthworm') : b.id === 'corn' ? Z('素饵之王：防小鱼闹窝专守大鲤大草', 'Sweetcorn for big carp & grass carp') : b.id === 'red' ? Z('高蛋白浓腥：冷水冬钓/臭水沟爆护神饵', 'High-protein bloodworm') : Z('雾化诱聚均衡，全水域通用搓饵', 'Balanced scented dough')),
            h('div', { class: 'row' },
              h('span', { class: 'price' }, owned ? Z('无限常备', 'Owned') : `${fmt(b.price)} ${Z('金币', 'coins')}`),
              owned
                ? h('button', {
                  class: `btn ${using ? '' : 'jade'}`,
                  disabled: using,
                  onclick: () => {
                    sfx.click();
                    profile.liveBait = null;
                    profile.bait = b.id;
                    save();
                    if (game.modeId === 'tai') refreshLiveRigIfSafe();
                    pendingBounceStep = 'baits';
                    paint();
                  }
                }, using ? Z('正在挂钩', 'Active') : Z('挂上此饵', 'Use Bait'))
                : h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(b.price, () => {
                    profile.baits[b.id] = true;
                    profile.liveBait = null;
                    profile.bait = b.id;
                    if (game.modeId === 'tai') refreshLiveRigIfSafe();
                    pendingBounceStep = 'baits';
                    paint();
                  })
                }, Z('购买并挂钩', 'Buy & Use'))));
        })));

      if (tab === 'mine') {
        const rows = baitBucket.list();
        const activeLive = profile.liveBait;
        box.append(
          h('div', { class: 'sec', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' } },
            h('span', {}, Z(`🪣 随身活饵增氧桶（共 ${baitBucket.total()} 尾鲜活）`, `🪣 Aerated Live-Bait Bucket (${baitBucket.total()} live)`)),
            h('div', { style: { display: 'inline-flex', gap: '6px' } },
              rows.length > 0 && h('button', {
                class: 'btn sm jade',
                onclick: () => {
                  sfx.click();
                  baitBucket.stir();
                  ui.toast(Z('已免费换水增氧，桶内活饵活力恢复 100%！', 'Fresh water added: bait vigor 100%!'));
                  paint();
                }
              }, Z('💧 免费换水增氧', '💧 Refresh Water')),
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
              }, Z('摘下活饵改用普通饵', 'Switch to normal bait')))));

        if (!rows.length) {
          box.append(h('div', { class: 'cell', style: { marginBottom: '8px' } },
            h('div', { class: 's' }, Z('活饵桶目前空着。你可以换上「串钩·六本」自己钓小鱼入桶，或去渔具小铺买一袋鲜活泥鳅/活虾/竹荚鱼！', 'Your live bucket is empty. Catch baitfish with a Sabiki rig or buy a live bag in the Shop!')),
            h('div', { class: 'row', style: { marginTop: '6px' } },
              h('span'),
              h('button', { class: 'btn seal', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('🏪 去买一袋活饵 →', '🏪 Buy Live Bait →')))));
        } else {
          box.append(h('div', { class: 'arm-card-grid' }, rows.map((r) => {
            const on = activeLive === r.id;
            const bDef = BAITFISH[r.id] || {};
            const wTag = bDef.water === 'sea' ? Z('海钓活饵', 'Saltwater') : bDef.water === 'both' ? Z('淡海通用', 'Fresh & Sea') : Z('淡水活饵', 'Freshwater');
            const targets = (knownEats(r.id).length ? knownEats(r.id) : designedEats(r.id).slice(0, 3).map(([fid]) => fid)).map(spName).join('、');
            return h('div', { class: `cell ${on ? 'on' : ''}` },
              h('div', { class: 't' }, spName(r.id), ` ×${r.n}`, h('span', { class: 'arm-pill-tag' }, wTag)),
              h('div', { class: 'bars' },
                h('span', {}, Z('鲜活度', 'Vigor')),
                h('span', {}, h('i', { style: { width: `${Math.round(r.life * 100)}%`, background: r.life < 0.4 ? 'var(--bad, #b83c52)' : '#48b884' } }))),
              h('div', { class: 's' }, Z(`专诱大物：${targets}`, `Attracts: ${targets}`)),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, on ? Z('已挂钩待命', 'Hooked') : Z('桶内鲜活', 'Ready')),
                h('button', {
                  class: `btn ${on ? 'seal' : 'jade'}`,
                  onclick: () => {
                    sfx.click();
                    if (on) { profile.liveBait = null; save(); }
                    else hookLiveBait(r.id);
                    refreshLiveRigIfSafe();
                    pendingBounceStep = 'baits';
                    paint();
                  }
                }, on ? Z('摘下活饵', 'Unhook') : Z('挂上鱼钩', 'Hook Live'))));
          })));
        }

        box.append(
          h('div', { class: 'sec' }, Z('随身消耗品库存', 'Consumables in Bag')),
          h('div', { class: 'arm-card-grid' },
            h('div', { class: 'cell' },
              h('div', { class: 't' }, Z('秘制打窝料', 'Groundbait Chum')),
              h('div', { class: 's' }, Z(`当前持有：${profile.chum || 0} 团（水边点右侧「打窝」聚鱼提口）`, `Stock: ${profile.chum || 0} balls`)),
              h('div', { class: 'row' }, h('span'), h('button', { class: 'btn', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('补充窝料', 'Buy More')))),
            h('div', { class: 'cell' },
              h('div', { class: 't' }, Z('深水雷管', 'Dynamite')),
              h('div', { class: 's' }, Z(`当前持有：${profile.dynamite || 0} 支（通过右侧「质检台」判卡免费奖励获取）`, `Stock: ${profile.dynamite || 0} sticks (earned at Review Desk)`)))));
      } else {
        box.append(
          h('div', { class: 'sec' }, Z('🪣 鲜活饵鱼与活虾（买下直接进随身增氧饵桶并挂钩）', '🪣 Live Baitfish & Prawns')),
          h('div', { class: 'arm-card-grid' }, Object.entries(BAITFISH).map(([id, b]) => {
            const wTag = b.water === 'sea' ? Z('海钓专供', 'Sea') : b.water === 'both' ? Z('淡海通用', 'Both') : Z('淡水专供', 'Fresh');
            const targets = designedEats(id).slice(0, 3).map(([fid]) => spName(fid)).join('、');
            const have = baitBucket.count(id);
            return h('div', { class: 'cell' },
              h('div', { class: 't' }, spName(id), h('span', { class: 'arm-pill-tag' }, wTag)),
              h('div', { class: 's' }, Z(`每袋 ${b.pack} 尾（桶内现有 ×${have}）· 专诱：${targets}`, `${b.pack}/bag (In bucket: ×${have}) · Brings: ${targets}`)),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, `${fmt(b.price)} ${Z('金币', 'coins')}`),
                h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(b.price, () => {
                    baitBucket.add(id, b.pack);
                    hookLiveBait(id);
                    ui.toast(Z(`已买下 ${b.pack} 尾${spName(id)}放入增氧桶并自动挂钩！`, `Bought ${b.pack} ${spName(id)} into bucket!`));
                    pendingBounceStep = 'baits';
                    paint();
                  })
                }, Z(`买一袋 (+${b.pack})`, `Buy +${b.pack}`))));
          })),
          h('div', { class: 'sec' }, Z('🦀 码头海鲜摊（扇贝仅此有售 · 可下厨做食补名菜）', '🦀 Harbor Seafood Market')),
          h('div', { class: 'arm-card-grid' }, MARKET.map((m) => (
            h('div', { class: 'cell' },
              h('div', { class: 't' }, spName(m.id)),
              h('div', { class: 's' }, L(m) + (m.asBait ? Z(' · 亦可作鲜活钓饵', ' · usable as live bait') : '')),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, `${fmt(m.price)} ${Z('金币', 'coins')}`),
                h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(m.price, () => {
                    if (m.asBait) baitBucket.add(m.id, m.n);
                    for (let i = 0; i < Math.min(m.n, 3); i++) recordMarket(m.id);
                    ui.toast(Z(`已买下${spName(m.id)}！`, `Bought ${spName(m.id)}!`));
                    paint();
                  })
                }, Z('购买', 'Buy'))))))),
          h('div', { class: 'sec' }, Z('🌾 秘制窝料与经费补充', '🌾 Groundbait Chum & Coin Top-Up')),
          h('div', { class: 'arm-card-grid' },
            h('div', { class: 'cell' },
              h('div', { class: 't' }, Z('秘制五谷腥香窝料 ×10 团', 'Chum Pack ×10')),
              h('div', { class: 's' }, Z(`当前持有：${profile.chum || 0} 团 · 打窝聚鱼大幅提升咬口与大鱼率`, `Owned: ${profile.chum || 0} · Boosts bite rate & big fish`)),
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
            ...TOPUPS.map((tp) => h('div', { class: 'cell' },
              h('div', { class: 't' }, `¥${tp.yuan} ${Z('钓资补给包', 'Angler Pack')}`),
              h('div', { class: 's' }, `+${fmt(tp.coins)} ${Z('金币（模拟免付秒到账）', 'Coins (Instant Free Sim)')}`),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, Z('模拟补给', 'Free Sim')),
                h('button', {
                  class: 'btn jade',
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
          return h('div', { class: `cell ${on ? 'on' : ''}` },
            h('div', { class: 't' }, `${item.icon} ${Z(item.zh, item.en)}`, on ? h('span', { class: 'arm-pill-tag' }, Z('当前启用', 'Active')) : null),
            h('div', { class: 's', style: { fontWeight: '700', color: 'var(--sl-ink-2, #3d6487)', marginTop: '3px' } }, Z(item.specZh, item.specEn)),
            h('div', { class: 's', style: { marginTop: '4px' } }, Z(item.descZh, item.descEn)),
            h('div', { class: 'row', style: { marginTop: '8px' } },
              h('span', { class: 'price' }, Z('已配齐入库', 'Unlocked')),
              h('button', {
                class: `btn ${on ? '' : 'jade'}`,
                disabled: on,
                onclick: () => {
                  sfx.click();
                  profile.settings.landingGear = item.id;
                  save();
                  ui.toast(Z(`已切换起鱼策略为：${item.zh}`, `Landing gear set to: ${item.en}`));
                  pendingBounceStep = 'landing';
                  paint();
                }
              }, on ? Z('正在使用', 'Selected') : Z('启用此方案', 'Select'))));
        })));
    }

    function paint() {
      root.innerHTML = '';
      const spotLabel = game.spotDef ? L(game.spotDef) : Z('营地整备', 'Camp');
      const modeLabel = MODES[game.modeId] ? L(MODES[game.modeId]) : '';
      const coinTxt = isDev && profile.coins >= 99999999 ? '∞' : fmt(profile.coins);

      // 1. Top Header with Wallet + 6 × 16px Pastel Theme Picker Dots in top-right corner
      root.append(
        h('div', { class: 'arm-head' },
          h('div', { class: 'arm-title-wrap' },
            h('h2', {}, Z('🎣 渔具中心', '🎣 Tackle & Shop')),
            h('div', { class: 'arm-sub' }, Z(
              `当前钓位：${spotLabel}${modeLabel ? ` · 手持：${modeLabel}` : ''} · 一线到底可视化秒懂配装`,
              `Spot: ${spotLabel}${modeLabel ? ` · Active: ${modeLabel}` : ''} · Visual rig builder & tackle shop`
            ))),
          h('div', { class: 'arm-head-right' },
            h('div', { class: 'arm-wallet' },
              h('span', {}, '🪙'),
              h('b', {}, coinTxt),
              !isDev && h('button', {
                class: 'btn sm jade',
                onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); }
              }, Z('+ 补给', '+ Coins'))),
            renderSlimAccentPicker(h, zh))));

      // 2. Top Capsule Switchers: Method Capsule (auto-selected to game.modeId) + [🎒 我的装备箱 | 🏪 渔具小铺]
      root.append(
        h('div', { class: 'arm-top-capsules' },
          h('div', { class: 'arm-methods-group' },
            h('span', { class: 'arm-methods-lbl' }, Z('钓法：', 'Method:')),
            h('div', { class: 'arm-method-pills', role: 'tablist' }, METHOD_KEYS.map((mk) => {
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
                  paint();
                  const btn = root.querySelector(`.arm-mpill[data-mk="${mk}"]`);
                  if (btn) springPop(btn, 0.93, 1.05);
                }
              },
              h('span', {}, `${METHOD_ICONS[mk] || ''} ${L(MODES[mk])}`),
              isLive ? h('span', { class: 'arm-mpill-live' }, Z('手持', 'Live')) : null);
            }))),
          h('div', { class: 'arm-mode-capsule', role: 'tablist' },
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
                  const b = root.querySelector('.arm-maintab.on');
                  if (b) springPop(b, 0.93, 1.05);
                }
              }
            }, Z('🎒 我的装备箱', '🎒 My Tackle Box')),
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
                  const b = root.querySelector('.arm-maintab.on');
                  if (b) springPop(b, 0.93, 1.05);
                }
              }
            }, Z('🏪 渔具小铺', '🏪 Tackle Shop')))));

      // 3. Interactive Visual Rig Flow Strip ("一线到底 · 可视化钓组装配链路条") + Rod-Line Health Check
      root.append(renderRigFlowStrip());

      // 4. Quick Category Filter Pills (synced with Rig Flow Strip + All Overview)
      root.append(
        h('div', { class: 'arm-cats', role: 'tablist' }, CATEGORIES.map(([cid, zhLbl, enLbl]) =>
          h('button', {
            type: 'button',
            class: `arm-cat ${cat === cid ? 'on' : ''}`,
            onclick: () => { sfx.click(); cat = cid; paint(); }
          }, Z(zhLbl, enLbl)))));

      // 5. Gear Sections ordered in natural 1 -> 2 -> 3 -> 4 -> 5 rig flow
      const content = h('div', { class: 'arm-content' });
      root.append(content);

      if (cat === 'all' || cat === 'rods') renderRodsSection(content);
      if (cat === 'all' || cat === 'lines') renderLinesAndReelsSection(content);
      if (cat === 'all' || cat === 'hooks') renderHooksAndFloatSection(content);
      if (cat === 'all' || cat === 'lures') renderLuresAndFliesSection(content);
      if (cat === 'all' || cat === 'baits') renderBaitsAndBucketSection(content);
      if (cat === 'all' || cat === 'landing') renderLandingGearSection(content);

      root.append(h('div', { class: 'row', style: { marginTop: '16px', justifyContent: 'flex-end' } },
        h('button', { class: 'btn jade', onclick: () => close() }, Z('✓ 完成配装，抛竿下水', '✓ Done & Fish'))));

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
